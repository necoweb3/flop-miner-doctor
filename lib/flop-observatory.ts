import {
  auditMinerFleet,
  connectApi,
  diagnoseAgent,
  diagnoseMiner,
  diagnoseValidator,
  fetchGpuMarketEconomics,
  fetchLiveBlockCadence,
  formatPlancksFlop,
  isRateLimitRpcError,
  isTransientWsError,
  recommendedTipForMultiplier,
  resetSharedApi,
  singleflight,
  validateSs58,
  withRpcTimeout,
  withTimeout,
} from './flop-rpc';
import {
  SERVICE_VERSION,
  fetchNetworkOracle,
  fetchRecentSettlements,
} from './flop-oracle';

const EXISTENTIAL_DEPOSIT_FLOP = 0.01;

function decodeHexUtf8(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith('0x')) return trimmed;
  try {
    const buf = Buffer.from(trimmed.slice(2), 'hex');
    const txt = buf.toString('utf8').replace(/\0/g, '').trim();
    return txt || null;
  } catch {
    return null;
  }
}

function auditDaEndpointUrl(url: string | null): { validPublic: boolean; issue: string | null } {
  if (!url) return { validPublic: false, issue: 'Missing DA endpoint URL' };
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { validPublic: false, issue: 'Unparseable URL syntax' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { validPublic: false, issue: `Unsupported scheme (${parsed.protocol})` };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host)
  ) {
    return { validPublic: false, issue: `Private/loopback host (${host})` };
  }
  return { validPublic: true, issue: null };
}

async function withSafeApi<T>(fn: (api: Awaited<ReturnType<typeof connectApi>>['api']) => Promise<T>): Promise<T> {
  let conn = await connectApi(12_000);
  try {
    return await fn(conn.api);
  } catch (err) {
    if (!isTransientWsError(err)) throw err;
    resetSharedApi(isRateLimitRpcError(err));
    conn = await connectApi(12_000);
    return await fn(conn.api);
  }
}

async function chunkedMulti<T>(
  queryFn: (keys: string[]) => Promise<T[]>,
  keys: string[],
  chunkSize = 75,
  timeoutMs = 8_000,
  label = 'chunkedMulti'
): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < keys.length; i += chunkSize) {
    const slice = keys.slice(i, i + chunkSize);
    const res = await withRpcTimeout(queryFn(slice), timeoutMs, `${label}[${i}]`);
    out.push(...res);
  }
  return out;
}

// ============================================================================
// 1. Network-Wide Deadlocked Channel & Zombie Capacity Rescue Radar
//    Solves #4786, #4799, #4803, #4775, #4777 (40%+ of FLOP support tickets)
// ============================================================================

export interface DeadlockedChannelEntry {
  channelId: string;
  agent: string;
  miner: string;
  state: string;
  escrowFlop: number;
  agentFreeBalanceFlop: number;
  agentSpendableFlop: number;
  overdueBlocks: number;
  estHoursOverdue: number;
  lockedComputeConsumed: number;
  isZeroWork: boolean;
  isDeadlocked4786: boolean;
  netProfitIfRescuedFlop: number;
  extrinsicHint: string;
}

export interface ZombieMinerEntry {
  miner: string;
  expiredSlots: number;
  totalReservedSlots: number;
  zombieSharePct: number;
  oldestOverdueBlocks: number;
}

export interface RescueRadarReport {
  checkedAt: string;
  headBlock: number;
  specVersion: number;
  feeMultiplier: number;
  avgBlockTimeMs: number;
  estTimeoutFeeFlop: number;
  estTipFlop: number;
  estTotalRescueCostFlop: number;
  aiSummary: string;
  networkTotals: {
    minersWithReservations: number;
    totalReservedSlots: number;
    expiredZombieSlots: number;
    zombieCapacitySharePct: number;
    minersWithZombies: number;
    sampledExpiredChannels: number;
    sampledAlreadyClosedGhosts?: number;
    sampledLockedFlop: number;
    sampledZeroWorkCount: number;
    sampledWorkedCount: number;
    deadlockedChannelCount: number;
    deadlockedUniqueAgents: number;
    deadlockedLockedFlop: number;
  };
  batchRescueTop10Extrinsic: string | null;
  deadlockedChannels: DeadlockedChannelEntry[];
  topZombieMiners: ZombieMinerEntry[];
}

let rescueRadarCache: { fetchedAt: number; data: RescueRadarReport } | null = null;

export async function fetchRescueRadar(): Promise<RescueRadarReport> {
  if (rescueRadarCache && Date.now() - rescueRadarCache.fetchedAt < 180_000) {
    return rescueRadarCache.data;
  }
  return singleflight('observatory:rescue-radar', async () => {
    if (rescueRadarCache && Date.now() - rescueRadarCache.fetchedAt < 180_000) {
      return rescueRadarCache.data;
    }

    try {
    const report = await withSafeApi(async (api) => {
      const [hdr, fmRaw, resEntries] = await withRpcTimeout(
        Promise.all([
          api.rpc.chain.getHeader(),
          api.query.transactionPayment.nextFeeMultiplier(),
          api.query.computeChannel.minerCapacityReservations.entries(),
        ]),
        30_000,
        'rescueRadar reservation scan'
      );

      const headBlock = hdr.number.toNumber();
      const specVersion = api.runtimeVersion.specVersion.toNumber();
      const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
      const avgBlockTimeMs = await withTimeout(fetchLiveBlockCadence(api, headBlock).catch(() => 2000), 2_500, 2000);
      const estTimeoutFeeFlop = Number((0.0138 * feeMultiplier).toFixed(4));
      const estTipFlop = recommendedTipForMultiplier(feeMultiplier);
      const estTotalRescueCostFlop = Number((estTimeoutFeeFlop + estTipFlop).toFixed(4));

      let totalReservedSlots = 0;
      let expiredZombieSlots = 0;
      let minersWithZombies = 0;
      const expiredRaw: Array<{ miner: string; channelId: string; lapsesAt: number; overdueBlocks: number }> = [];
      const zombieMiners: ZombieMinerEntry[] = [];

      for (const [k, v] of resEntries) {
        const miner = k.args?.[0]?.toString?.() ?? '';
        const arr = v.toJSON();
        if (!Array.isArray(arr)) continue;
        totalReservedSlots += arr.length;
        let mExp = 0;
        let oldest = 0;
        for (const item of arr as Array<{ channelId?: string; lapsesAt?: number }>) {
          const lapsesAt = Number(item?.lapsesAt ?? 0);
          if (lapsesAt > 0 && lapsesAt < headBlock && typeof item?.channelId === 'string') {
            const overdue = headBlock - lapsesAt;
            expiredZombieSlots++;
            mExp++;
            if (overdue > oldest) oldest = overdue;
            expiredRaw.push({
              miner,
              channelId: item.channelId.toLowerCase(),
              lapsesAt,
              overdueBlocks: overdue,
            });
          }
        }
        if (mExp > 0) {
          minersWithZombies++;
          zombieMiners.push({
            miner,
            expiredSlots: mExp,
            totalReservedSlots: arr.length,
            zombieSharePct: Number(((mExp / Math.max(1, arr.length)) * 100).toFixed(1)),
            oldestOverdueBlocks: oldest,
          });
        }
      }

      zombieMiners.sort((a, b) => b.expiredSlots - a.expiredSlots || b.oldestOverdueBlocks - a.oldestOverdueBlocks);

      // Inspect up to 100 expired channels (75 most-recently-expired live #4786 victims + 25 oldest chronic zombies) in 1 fast multi query
      expiredRaw.sort((a, b) => a.overdueBlocks - b.overdueBlocks);
      const recentExpired = expiredRaw.slice(0, 75);
      const oldestExpired = expiredRaw.length > 75 ? expiredRaw.slice(-Math.min(25, expiredRaw.length - 75)) : [];
      const sample = [...recentExpired, ...oldestExpired];

      let sampledLockedFlop = 0;
      let sampledZeroWorkCount = 0;
      let sampledWorkedCount = 0;
      let sampledAlreadyClosedGhosts = 0;
      const decoded: Array<{
        channelId: string;
        agent: string;
        miner: string;
        state: string;
        escrowFlop: number;
        overdueBlocks: number;
        lockedComputeConsumed: number;
        extrinsicHint: string;
      }> = [];
      const agentSet = new Set<string>();

      if (sample.length > 0) {
        const chOpts = await chunkedMulti(
          (ids) => api.query.computeChannel.channels.multi(ids) as Promise<any[]>,
          sample.map((s) => s.channelId),
          100,
          8_000,
          'rescueRadar channels.multi'
        );
        for (let i = 0; i < chOpts.length; i++) {
          const opt = chOpts[i] as any;
          if (!opt?.isSome) {
            sampledAlreadyClosedGhosts++;
            continue;
          }
          const ch = opt.unwrap().toJSON() as Record<string, any>;
          const stObj = ch?.state ?? {};
          const stateKey = typeof stObj === 'string' ? stObj : Object.keys(stObj)[0] || 'open';
          if (/^closed$/i.test(stateKey)) {
            sampledAlreadyClosedGhosts++;
            continue;
          }
          const escrowFlop = Number(formatPlancksFlop(String(ch?.escrow ?? '0')).toFixed(4));
          const consumed = Number(ch?.lockedComputeConsumed ?? ch?.locked_compute_consumed ?? 0);
          const agent = String(ch?.agent ?? '');
          const miner = String(ch?.miner ?? sample[i].miner);
          const isPending = Boolean(stObj?.pendingAck || stObj?.pending_ack);
          const extrinsicHint = isPending
            ? `computeChannel.expireForceOpen("${sample[i].channelId}")`
            : `computeChannel.timeout("${sample[i].channelId}")`;

          sampledLockedFlop += escrowFlop;
          if (consumed > 0) sampledWorkedCount++;
          else sampledZeroWorkCount++;
          if (agent) agentSet.add(agent);

          decoded.push({
            channelId: sample[i].channelId,
            agent,
            miner,
            state: stateKey,
            escrowFlop,
            overdueBlocks: sample[i].overdueBlocks,
            lockedComputeConsumed: consumed,
            extrinsicHint,
          });
        }
      }

      const uniqueAgents = Array.from(agentSet);
      const agentBalMap = new Map<string, number>();
      if (uniqueAgents.length > 0) {
        const accs = await chunkedMulti(
          (addrs) => api.query.system.account.multi(addrs) as Promise<any[]>,
          uniqueAgents,
          75,
          8_000,
          'rescueRadar account.multi'
        );
        uniqueAgents.forEach((a, idx) => {
          const freeRaw = String((accs[idx] as any)?.toJSON?.()?.data?.free ?? '0');
          agentBalMap.set(a, Number(formatPlancksFlop(freeRaw).toFixed(4)));
        });
      }

      const enriched: DeadlockedChannelEntry[] = decoded.map((d) => {
        const agentFreeBalanceFlop = agentBalMap.get(d.agent) ?? 0;
        const agentSpendableFlop = Number(Math.max(0, agentFreeBalanceFlop - EXISTENTIAL_DEPOSIT_FLOP).toFixed(4));
        const isDeadlocked4786 = agentSpendableFlop < estTotalRescueCostFlop;
        const estHoursOverdue = Number(((d.overdueBlocks * (avgBlockTimeMs / 1000)) / 3600).toFixed(1));
        const netProfitIfRescuedFlop = Number((d.escrowFlop - estTotalRescueCostFlop).toFixed(4));
        return {
          channelId: d.channelId,
          agent: d.agent,
          miner: d.miner,
          state: d.state,
          escrowFlop: d.escrowFlop,
          agentFreeBalanceFlop,
          agentSpendableFlop,
          overdueBlocks: d.overdueBlocks,
          estHoursOverdue,
          lockedComputeConsumed: d.lockedComputeConsumed,
          isZeroWork: d.lockedComputeConsumed === 0,
          isDeadlocked4786,
          netProfitIfRescuedFlop,
          extrinsicHint: d.extrinsicHint,
        };
      });

      const deadlockedAll = enriched
        .filter((e) => e.isDeadlocked4786)
        .sort((a, b) => b.escrowFlop - a.escrowFlop || b.overdueBlocks - a.overdueBlocks);
      const deadlockedUniqueAgents = new Set(deadlockedAll.map((d) => d.agent)).size;
      const deadlockedLockedFlop = Number(deadlockedAll.reduce((s, d) => s + d.escrowFlop, 0).toFixed(2));
      const top10Batch = deadlockedAll.slice(0, 10);
      const batchRescueTop10Extrinsic =
        top10Batch.length > 0
          ? `utility.batchAll([${top10Batch.map((x) => x.extrinsicHint).join(', ')}])`
          : null;

      const zombieCapacitySharePct = Number(
        ((expiredZombieSlots / Math.max(1, totalReservedSlots)) * 100).toFixed(2)
      );

      const aiSummary = `Network-wide Rescue Radar at #${headBlock.toLocaleString('en-US')} (${feeMultiplier}x gas, timeout ~${estTotalRescueCostFlop} FLOP): ${expiredZombieSlots.toLocaleString('en-US')} expired zombie slots across ${minersWithZombies.toLocaleString('en-US')} miners (${zombieCapacitySharePct}% of ${totalReservedSlots.toLocaleString('en-US')} total slots). Across ${decoded.length} active-open expired channels in the live sample (${sampledAlreadyClosedGhosts} closed-ghost reservations), ${sampledLockedFlop.toFixed(1)} FLOP is trapped, including ${deadlockedAll.length} #4786-deadlocked channels (${deadlockedUniqueAgents} stranded agents, ${deadlockedLockedFlop} FLOP unable to self-rescue).`;

      return {
        checkedAt: new Date().toISOString(),
        headBlock,
        specVersion,
        feeMultiplier,
        avgBlockTimeMs,
        estTimeoutFeeFlop,
        estTipFlop,
        estTotalRescueCostFlop,
        aiSummary,
        networkTotals: {
          minersWithReservations: resEntries.length,
          totalReservedSlots,
          expiredZombieSlots,
          zombieCapacitySharePct,
          minersWithZombies,
          sampledExpiredChannels: decoded.length,
          sampledAlreadyClosedGhosts,
          sampledLockedFlop: Number(sampledLockedFlop.toFixed(2)),
          sampledZeroWorkCount,
          sampledWorkedCount,
          deadlockedChannelCount: deadlockedAll.length,
          deadlockedUniqueAgents,
          deadlockedLockedFlop,
        },
        batchRescueTop10Extrinsic,
        deadlockedChannels: deadlockedAll.slice(0, 40),
        topZombieMiners: zombieMiners.slice(0, 15),
      };
    });

    rescueRadarCache = { fetchedAt: Date.now(), data: report };
    return report;
    } catch (err) {
      if (rescueRadarCache) return rescueRadarCache.data;
      throw err;
    }
  });
}

export function formatRescueRadarMarkdown(r: RescueRadarReport): string {
  const lines = [
    `# FLOP Testnet Network-Wide Rescue Radar (#4786 / #4799 / #4803)`,
    `> Block #${r.headBlock.toLocaleString('en-US')} | Runtime ${r.specVersion} | Gas ${r.feeMultiplier}x | Est. Rescue Cost ~${r.estTotalRescueCostFlop} FLOP`,
    '',
    `**Summary:** ${r.aiSummary}`,
    '',
    '## Network Totals',
    `- **Expired Zombie Slots:** ${r.networkTotals.expiredZombieSlots.toLocaleString('en-US')} / ${r.networkTotals.totalReservedSlots.toLocaleString('en-US')} (${r.networkTotals.zombieCapacitySharePct}%) across ${r.networkTotals.minersWithZombies.toLocaleString('en-US')} miners`,
    `- **Oldest ${r.networkTotals.sampledExpiredChannels} Sampled:** ${r.networkTotals.sampledLockedFlop.toLocaleString('en-US')} FLOP locked (${r.networkTotals.sampledZeroWorkCount} zero-work, ${r.networkTotals.sampledWorkedCount} worked)`,
    `- **#4786 Deadlocked Agents (cannot self-rescue):** ${r.networkTotals.deadlockedChannelCount} channels across ${r.networkTotals.deadlockedUniqueAgents} stranded agents (${r.networkTotals.deadlockedLockedFlop.toLocaleString('en-US')} FLOP trapped)`,
    '',
    '## Top Deadlocked Channels Needing Permissionless Rescue',
    '| Channel | Agent | Escrow | Agent Free | Overdue | Call |',
    '|---|---|---:|---:|---:|---|',
    ...r.deadlockedChannels.slice(0, 15).map(
      (c) =>
        `| \`${c.channelId.slice(0, 12)}..\` | \`${c.agent.slice(0, 10)}..\` | ${c.escrowFlop.toFixed(2)}F | ${c.agentFreeBalanceFlop.toFixed(3)}F | ${c.estHoursOverdue}h | \`${c.extrinsicHint}\` |`
    ),
    '',
    ...(r.batchRescueTop10Extrinsic
      ? ['## 1-Tx Batch Permissionless Rescue (Top 10 Deadlocked)', '```text', r.batchRescueTop10Extrinsic, '```', '']
      : []),
  ];
  return lines.join('\n');
}

// ============================================================================
// 2. Live DA Custody & Consensus Observatory (GET /api/v1/da-health)
//    Solves #4805 (DA custody < 3 shards), #4743 (DA endpoints) & #4717 (Producer bans)
// ============================================================================

export interface ProducerSeatHealth {
  validator: string;
  authoredBlocks: number;
  expectedBlocks: number;
  productionPct: number;
  status: 'HEALTHY' | 'UNDERPERFORMING' | 'ZERO_BLOCKS';
  hasValidDaEndpoint: boolean;
}

export interface InvalidDaValidatorEntry {
  validator: string;
  inActiveSession: boolean;
  endpointUrl: string | null;
  issue: string;
}

export interface DaConsensusHealthReport {
  checkedAt: string;
  headBlock: number;
  finalizedBlock: number;
  finalityLagBlocks: number;
  specVersion: number;
  currentSession: number;
  status: 'HEALTHY' | 'DEGRADED' | 'CRITICAL';
  aiSummary: string;
  da: {
    totalBlobs: number;
    totalBytesStored: number;
    totalTerabytesStored: number;
    totalDepositsHeldFlop: number;
    replicationFactor: number;
    custodyEnrollment: boolean;
    custodyGeneration: number;
    pendingRepairsCount: number;
    auditsIssued: number;
    auditsPassed: number;
    auditsMissed: number;
    auditSlashesEnacted: number;
    registeredEndpointsTotal: number;
    validPublicEndpoints: number;
    invalidOrPrivateEndpoints: number;
    endpointHygienePct: number;
    activeValidatorsWithValidDa: number;
    activeValidatorsMissingOrInvalidDa: number;
  };
  consensus: {
    activeSessionValidators: number;
    disabledValidatorsCount: number;
    alephCommitteeSize: number;
    producerSeats: number;
    sessionBlocksElapsed: number;
    expectedBlocksPerSeat: number;
    minProductionPct: number;
    healthyProducers: number;
    underperformingProducers: number;
    zeroBlockProducers: number;
    currentlyBannedCount: number;
  };
  producers: ProducerSeatHealth[];
  bannedProducers: Array<{ validator: string; bannedUntilSession: number }>;
  invalidDaValidators: InvalidDaValidatorEntry[];
}

let daHealthCache: { fetchedAt: number; data: DaConsensusHealthReport } | null = null;

export async function fetchDaConsensusHealth(): Promise<DaConsensusHealthReport> {
  if (daHealthCache && Date.now() - daHealthCache.fetchedAt < 120_000) {
    return daHealthCache.data;
  }
  return singleflight('observatory:da-health', async () => {
    if (daHealthCache && Date.now() - daHealthCache.fetchedAt < 120_000) {
      return daHealthCache.data;
    }

    const report = await withSafeApi(async (api) => {
      const [
        hdr,
        finHash,
        sessIdxRaw,
        sessValsRaw,
        sessDisabledRaw,
        totalBlobsRaw,
        totalBytesRaw,
        totalDepositsRaw,
        repFactorRaw,
        auditsIssuedRaw,
        auditsPassedRaw,
        auditsMissedRaw,
        auditSlashesRaw,
        custodyEnrollRaw,
        custodyGenRaw,
        pendingRepairsRaw,
        endpointsEntries,
        pcCommRaw,
        pcSeatsRaw,
        pcSessBlocksRaw,
        pcMinPermillRaw,
        pcBannedEntries,
        alephRaw,
      ] = await withRpcTimeout(
        Promise.all([
          api.rpc.chain.getHeader(),
          api.rpc.chain.getFinalizedHead(),
          api.query.session.currentIndex(),
          api.query.session.validators(),
          api.query.session.disabledValidators(),
          api.query.daRegistry.totalBlobs(),
          api.query.daRegistry.totalBytesStored(),
          api.query.daRegistry.totalDepositsHeld(),
          api.query.daRegistry.replicationFactorValue(),
          api.query.daRegistry.totalAuditsIssued(),
          api.query.daRegistry.totalAuditsPassed(),
          api.query.daRegistry.totalAuditsMissed(),
          api.query.daRegistry.totalAuditSlashesEnacted(),
          api.query.daRegistry.custodyEnrollment(),
          api.query.daRegistry.custodyGeneration(),
          api.query.daRegistry.pendingRepairs(),
          api.query.daRegistry.endpoints.entries(),
          api.query.producerCommittee?.producerCommittee ? api.query.producerCommittee.producerCommittee() : Promise.resolve(null),
          api.query.producerCommittee?.producerSeats ? api.query.producerCommittee.producerSeats() : Promise.resolve(null),
          api.query.producerCommittee?.sessionBlocks ? api.query.producerCommittee.sessionBlocks() : Promise.resolve(null),
          api.query.producerCommittee?.minProductionPermill ? api.query.producerCommittee.minProductionPermill() : Promise.resolve(null),
          api.query.producerCommittee?.bannedUntil?.entries ? api.query.producerCommittee.bannedUntil.entries() : Promise.resolve([]),
          api.query.aleph?.currentCommittee ? api.query.aleph.currentCommittee().catch(() => null) : Promise.resolve(null),
        ]),
        14_000,
        'daConsensusHealth core RPC batch'
      );

      const finHdr = await withRpcTimeout(api.rpc.chain.getHeader(finHash), 4_000, 'daHealth finalized header');
      const headBlock = hdr.number.toNumber();
      const finalizedBlock = finHdr.number.toNumber();
      const finalityLagBlocks = Math.max(0, headBlock - finalizedBlock);
      const specVersion = api.runtimeVersion.specVersion.toNumber();
      const currentSession = Number(sessIdxRaw?.toJSON?.() ?? 0);

      const sessionValidators = Array.isArray(sessValsRaw?.toJSON?.()) ? (sessValsRaw.toJSON() as string[]) : [];
      const activeSet = new Set(sessionValidators);
      const disabledValidatorsCount = Array.isArray(sessDisabledRaw?.toJSON?.())
        ? (sessDisabledRaw.toJSON() as unknown[]).length
        : 0;

      // Parse DA endpoints
      const daValidMap = new Map<string, boolean>();
      const invalidDaValidators: InvalidDaValidatorEntry[] = [];
      let validPublicEndpoints = 0;
      let invalidOrPrivateEndpoints = 0;

      for (const [k, v] of endpointsEntries) {
        const valAddr = k.args?.[0]?.toString?.() ?? '';
        const rawJson = (v as any)?.isSome ? (v as any).unwrap().toJSON() : v.toJSON();
        const urlStr = typeof rawJson === 'string' ? decodeHexUtf8(rawJson) : null;
        const audit = auditDaEndpointUrl(urlStr);
        daValidMap.set(valAddr, audit.validPublic);
        if (audit.validPublic) {
          validPublicEndpoints++;
        } else {
          invalidOrPrivateEndpoints++;
          invalidDaValidators.push({
            validator: valAddr,
            inActiveSession: activeSet.has(valAddr),
            endpointUrl: urlStr,
            issue: audit.issue || 'Invalid DA endpoint',
          });
        }
      }

      let activeValidatorsWithValidDa = 0;
      let activeValidatorsMissingOrInvalidDa = 0;
      for (const v of sessionValidators) {
        if (daValidMap.get(v) === true) {
          activeValidatorsWithValidDa++;
        } else {
          activeValidatorsMissingOrInvalidDa++;
          if (!daValidMap.has(v)) {
            invalidDaValidators.push({
              validator: v,
              inActiveSession: true,
              endpointUrl: null,
              issue: 'Active session validator has NO registered DA endpoint',
            });
          }
        }
      }

      invalidDaValidators.sort((a, b) => Number(b.inActiveSession) - Number(a.inActiveSession));

      // Producer Committee live authored blocks
      const pcJson = (pcCommRaw?.toJSON?.() ?? {}) as { current?: Array<[string, string] | string> };
      const pcCurrent = (Array.isArray(pcJson.current) ? pcJson.current : []).map((entry) =>
        Array.isArray(entry) ? String(entry[0]) : String(entry)
      );
      const producerSeats = Number(pcSeatsRaw?.toJSON?.() ?? pcCurrent.length ?? 32) || 32;
      const sessionBlocksElapsed = Number(pcSessBlocksRaw?.toJSON?.() ?? 0);
      const expectedBlocksPerSeat = Number((sessionBlocksElapsed / Math.max(1, producerSeats)).toFixed(1));
      const minProductionPermill = Number(pcMinPermillRaw?.toJSON?.() ?? 500_000);
      const minProductionPct = Number((minProductionPermill / 10_000).toFixed(1));

      let authoredList: number[] = [];
      if (pcCurrent.length > 0 && api.query.producerCommittee?.authoredBlocks) {
        const resAuth = await withRpcTimeout(
          Promise.all(pcCurrent.map((v) => api.query.producerCommittee.authoredBlocks(v).catch(() => null))),
          6_000,
          'producer authoredBlocks'
        );
        authoredList = resAuth.map((r) => Number(r?.toJSON?.() ?? 0));
      }

      const producers: ProducerSeatHealth[] = pcCurrent.map((val, i) => {
        const authored = authoredList[i] ?? 0;
        const pct =
          expectedBlocksPerSeat > 0
            ? Number(((authored / expectedBlocksPerSeat) * 100).toFixed(1))
            : 100;
        const st: ProducerSeatHealth['status'] =
          sessionBlocksElapsed >= producerSeats * 2 && authored === 0
            ? 'ZERO_BLOCKS'
            : sessionBlocksElapsed >= producerSeats * 2 && pct < minProductionPct
              ? 'UNDERPERFORMING'
              : 'HEALTHY';
        return {
          validator: val,
          authoredBlocks: authored,
          expectedBlocks: expectedBlocksPerSeat,
          productionPct: pct,
          status: st,
          hasValidDaEndpoint: daValidMap.get(val) === true,
        };
      });
      producers.sort((a, b) => a.productionPct - b.productionPct || a.authoredBlocks - b.authoredBlocks);

      const bannedProducers: Array<{ validator: string; bannedUntilSession: number }> = [];
      for (const [k, v] of pcBannedEntries) {
        const until = Number(v.toJSON?.() ?? 0);
        if (until >= currentSession) {
          bannedProducers.push({ validator: k.args?.[0]?.toString?.() ?? '', bannedUntilSession: until });
        }
      }

      const healthyProducers = producers.filter((p) => p.status === 'HEALTHY').length;
      const underperformingProducers = producers.filter((p) => p.status === 'UNDERPERFORMING').length;
      const zeroBlockProducers = producers.filter((p) => p.status === 'ZERO_BLOCKS').length;

      const totalBytesStored = Number(totalBytesRaw.toString());
      const totalTerabytesStored = Number((totalBytesStored / 1024 ** 4).toFixed(3));
      const totalBlobs = Number(totalBlobsRaw.toJSON?.() ?? 0);
      const totalDepositsHeldFlop = Number(formatPlancksFlop(totalDepositsRaw.toString()).toFixed(2));
      const replicationFactor = Number(repFactorRaw.toJSON?.() ?? 6);
      const prJson = pendingRepairsRaw.toJSON?.();
      const pendingRepairsCount = Array.isArray(prJson) ? prJson.length : Number(prJson ?? 0);
      const endpointHygienePct = Number(
        ((validPublicEndpoints / Math.max(1, endpointsEntries.length)) * 100).toFixed(1)
      );
      const alephList = Array.isArray(alephRaw?.toJSON?.()) ? (alephRaw.toJSON() as string[]) : [];

      const status: DaConsensusHealthReport['status'] =
        finalityLagBlocks > 20 || zeroBlockProducers >= 6 || endpointHygienePct < 80
          ? 'CRITICAL'
          : finalityLagBlocks > 6 || zeroBlockProducers >= 2 || invalidOrPrivateEndpoints > 10 || bannedProducers.length > 0
            ? 'DEGRADED'
            : 'HEALTHY';

      const aiSummary = `FLOP DA & Consensus Observatory at #${headBlock.toLocaleString('en-US')} (session #${currentSession}, finality lag ${finalityLagBlocks}b): ${totalBlobs.toLocaleString('en-US')} DA blobs (${totalTerabytesStored} TB, ${totalDepositsHeldFlop.toLocaleString('en-US')} FLOP deposits, repFactor=${replicationFactor}). ${validPublicEndpoints}/${endpointsEntries.length} DA endpoints valid (${endpointHygienePct}%; ${invalidOrPrivateEndpoints} private/invalid risking #4805/#4743). Producer committee (${producerSeats} seats, ${sessionBlocksElapsed} session blks): ${healthyProducers} healthy, ${underperformingProducers} underperforming, ${zeroBlockProducers} zero-block, ${bannedProducers.length} banned.`;

      return {
        checkedAt: new Date().toISOString(),
        headBlock,
        finalizedBlock,
        finalityLagBlocks,
        specVersion,
        currentSession,
        status,
        aiSummary,
        da: {
          totalBlobs,
          totalBytesStored,
          totalTerabytesStored,
          totalDepositsHeldFlop,
          replicationFactor,
          custodyEnrollment: Boolean(custodyEnrollRaw.toJSON?.() ?? false),
          custodyGeneration: Number(custodyGenRaw.toJSON?.() ?? 0),
          pendingRepairsCount,
          auditsIssued: Number(auditsIssuedRaw.toJSON?.() ?? 0),
          auditsPassed: Number(auditsPassedRaw.toJSON?.() ?? 0),
          auditsMissed: Number(auditsMissedRaw.toJSON?.() ?? 0),
          auditSlashesEnacted: Number(auditSlashesRaw.toJSON?.() ?? 0),
          registeredEndpointsTotal: endpointsEntries.length,
          validPublicEndpoints,
          invalidOrPrivateEndpoints,
          endpointHygienePct,
          activeValidatorsWithValidDa,
          activeValidatorsMissingOrInvalidDa,
        },
        consensus: {
          activeSessionValidators: sessionValidators.length,
          disabledValidatorsCount,
          alephCommitteeSize: alephList.length,
          producerSeats,
          sessionBlocksElapsed,
          expectedBlocksPerSeat,
          minProductionPct,
          healthyProducers,
          underperformingProducers,
          zeroBlockProducers,
          currentlyBannedCount: bannedProducers.length,
        },
        producers,
        bannedProducers,
        invalidDaValidators: invalidDaValidators.slice(0, 40),
      };
    });

    daHealthCache = { fetchedAt: Date.now(), data: report };
    return report;
  });
}

export function formatDaHealthMarkdown(r: DaConsensusHealthReport): string {
  const lines = [
    `# FLOP Testnet DA Custody & Consensus Observatory [${r.status}]`,
    `> Block #${r.headBlock.toLocaleString('en-US')} (finalized #${r.finalizedBlock.toLocaleString('en-US')}, lag ${r.finalityLagBlocks}b) | Session #${r.currentSession} | Runtime ${r.specVersion}`,
    '',
    `**Summary:** ${r.aiSummary}`,
    '',
    '## Data Availability Layer (#4805 / #4743)',
    `- **Stored Volume:** ${r.da.totalBlobs.toLocaleString('en-US')} blobs | **${r.da.totalTerabytesStored} TB** | ${r.da.totalDepositsHeldFlop.toLocaleString('en-US')} FLOP held | Replication Factor: ${r.da.replicationFactor}`,
    `- **Endpoint Hygiene:** ${r.da.validPublicEndpoints}/${r.da.registeredEndpointsTotal} valid public (${r.da.endpointHygienePct}%) | ${r.da.invalidOrPrivateEndpoints} private/invalid | Active session validators missing/invalid DA: ${r.da.activeValidatorsMissingOrInvalidDa}`,
    '',
    `## 32-Seat Producer Committee (#4717, Session #${r.currentSession}, ${r.consensus.sessionBlocksElapsed} blks)`,
    `- **Healthy:** ${r.consensus.healthyProducers} | **Underperforming (<${r.consensus.minProductionPct}%):** ${r.consensus.underperformingProducers} | **Zero-Block:** ${r.consensus.zeroBlockProducers} | **Banned:** ${r.consensus.currentlyBannedCount}`,
    '',
    ...(r.invalidDaValidators.length > 0
      ? [
          '## Sample Misconfigured / Private DA Endpoints',
          ...r.invalidDaValidators.slice(0, 10).map(
            (v) => `- \`${v.validator}\` (active=${v.inActiveSession}): ${v.issue}${v.endpointUrl ? ` (${v.endpointUrl})` : ''}`
          ),
          '',
        ]
      : []),
  ];
  return lines.join('\n');
}

// ============================================================================
// 3. 1-Click On-Chain Verified Support & Top-Up Evidence Bundle
//    Solves #4802, #4801, #4800, #4797, #4789, #4771, #4752, #4804, #4805
// ============================================================================

export type EvidenceBundleType = 'auto' | 'topup' | 'rescue' | 'da';

export interface SupportEvidenceBundle {
  checkedAt: string;
  address: string;
  resolvedRole: 'miner' | 'agent' | 'validator';
  bundleType: 'topup' | 'rescue' | 'da';
  eligibilityVerdict: string;
  anchor: {
    headBlock: number;
    blockHash: string;
    specVersion: number;
    feeMultiplier: number;
  };
  aiSummary: string;
  verificationUrl: string;
  suggestedIssueTitle: string;
  markdown: string;
}

export async function generateSupportEvidenceBundle(input: {
  address: string;
  type?: EvidenceBundleType;
}): Promise<SupportEvidenceBundle> {
  const address = validateSs58(input.address);
  const reqType: EvidenceBundleType = input.type ?? 'auto';

  const probe = await withSafeApi(async (api) => {
    const [hdr, fmRaw, valOpt, daEpOpt, capOpt, mStakeOpt] = await withRpcTimeout(
      Promise.all([
        api.rpc.chain.getHeader(),
        api.query.transactionPayment.nextFeeMultiplier(),
        reqType === 'auto' && api.query.validators?.validators
          ? api.query.validators.validators(address).catch(() => null)
          : Promise.resolve(null),
        reqType === 'auto' && api.query.daRegistry?.endpoints
          ? api.query.daRegistry.endpoints(address).catch(() => null)
          : Promise.resolve(null),
        reqType === 'auto' && api.query.hwCalibration?.benchmarkBurstCaps
          ? api.query.hwCalibration.benchmarkBurstCaps(address).catch(() => null)
          : Promise.resolve(null),
        reqType === 'auto' && api.query.minerStaking?.miners
          ? api.query.minerStaking.miners(address).catch(() => null)
          : Promise.resolve(null),
      ]),
      8_000,
      'evidence anchor & role probe'
    );
    const headBlock = hdr.number.toNumber();
    const hash = await withRpcTimeout(api.rpc.chain.getBlockHash(headBlock), 4_000, 'evidence block hash');
    const isVal = Boolean((valOpt as any)?.isSome || (daEpOpt as any)?.isSome);
    const isMiner = Boolean((capOpt as any)?.isSome || (mStakeOpt as any)?.isSome);
    return {
      anchor: {
        headBlock,
        blockHash: hash.toHex(),
        specVersion: api.runtimeVersion.specVersion.toNumber(),
        feeMultiplier: Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2)),
      },
      autoRole: (isVal ? 'validator' : isMiner ? 'miner' : 'agent') as 'miner' | 'agent' | 'validator',
    };
  });

  const anchor = probe.anchor;
  const resolvedRole: 'miner' | 'agent' | 'validator' =
    reqType === 'topup'
      ? 'miner'
      : reqType === 'rescue'
        ? 'agent'
        : reqType === 'da'
          ? 'validator'
          : probe.autoRole;

  if (resolvedRole === 'miner') {
    const m = await diagnoseMiner(address);
    const br = m.miner.blockRewards;
    const cs = m.miner.capacityStake;
    const rs = m.miner.recentSettleHealth;
    const fe = m.miner.feeEconomics;
    const cap = m.miner.calibration.capGflopsPerSec ?? 0;
    const free = m.miner.freeBalanceFlop;

    const estBurnPerJob = fe?.estFullJobGasFlop ?? Number((anchor.feeMultiplier * 0.25).toFixed(2));
    const sessionsPerHr =
      rs?.spanHours && rs.spanHours > 0.1 && rs.totalSettles > 0
        ? Number((rs.totalSettles / rs.spanHours).toFixed(1))
        : null;
    const estBurnPerHr =
      sessionsPerHr !== null ? Number((sessionsPerHr * Math.max(5, estBurnPerJob * 0.45)).toFixed(1)) : null;
    const estHoursRunway =
      estBurnPerHr && estBurnPerHr > 0 ? Number((free / estBurnPerHr).toFixed(1)) : fe?.estRunwayFullJobs ?? null;

    let eligibilityVerdict = 'HEALTHY_NO_TOPUP_URGENT';
    if (cs?.underBonded) eligibilityVerdict = 'UNDER_BONDED_NEEDS_STAKE_4782';
    else if ((br?.creditedGn ?? 0) > 0 && free < 200) eligibilityVerdict = 'ACTIVE_EARNER_CRITICAL_GAS_RUNWAY';
    else if ((br?.creditedGn ?? 0) > 0 && free < 1500 && anchor.feeMultiplier >= 50)
      eligibilityVerdict = 'ACTIVE_EARNER_LOW_RUNWAY_100X';
    else if (!m.miner.calibration.active) eligibilityVerdict = 'UNCALIBRATED_OR_LEASE_EXPIRED';

    const verificationUrl = `https://flopdoctor.xyz/?miner=${address}`;
    const shortAddr = `${address.slice(0, 8)}...${address.slice(-6)}`;
    const suggestedIssueTitle = cs?.underBonded
      ? `node: D-0418 under-bonded miner ${shortAddr} (${cs.marginFlop.toFixed(4)} FLOP short, #4782)`
      : `access: Testnet operating-fee top-up for active miner ${shortAddr} (${free.toFixed(1)} FLOP free, Rank #${br?.rank ?? '?'})`;

    const markdown = [
      `## On-Chain Verified Miner Evidence Bundle (FLOP Doctor v${SERVICE_VERSION})`,
      '',
      `> **Cryptographic Chain Anchor:** Block \`#${anchor.headBlock.toLocaleString('en-US')}\` (\`${anchor.blockHash}\`) | Runtime \`${anchor.specVersion}\` | Gas \`${anchor.feeMultiplier}x\` | Verified at \`${new Date().toISOString()}\``,
      `> **Live Re-Verification Link:** ${verificationUrl}`,
      '',
      `| Metric | Verified On-Chain Value |`,
      `|---|---|`,
      `| **Miner SS58** | \`${address}\` |`,
      `| **Eligibility Verdict** | \`${eligibilityVerdict}\` (Doctor verdict: \`${m.verdict}\`) |`,
      `| **Free Operating Balance** | **${free.toLocaleString('en-US')} FLOP** |`,
      `| **Calibration / Cap** | ${m.miner.gpuProbe?.probed ? `gpu-probe-v${m.miner.gpuProbe.protocolVersion} (${m.miner.gpuProbe.measuredTflops} TFLOP/s)` : `Legacy v${m.miner.calibration.version ?? '?'}`} · **${cap.toLocaleString('en-US')} G_n/s** (${m.miner.calibration.estDaysRemaining ?? '?'}d lease left) |`,
      `| **Period #${br?.periodIndex ?? '?'} Performance** | Rank **#${br?.rank ?? 'unranked'}** · **${((br?.creditedGn ?? 0) / 1e6).toFixed(1)}M G_n** (~${br?.estPayoutFlop?.toFixed(1) ?? '0'} FLOP est. payout) |`,
      `| **D-0418 Stake Margin (#4782)** | ${cs?.registered ? `${cs.underBonded ? 'UNDER-BONDED ' : ''}${cs.marginFlop >= 0 ? '+' : ''}${cs.marginFlop.toFixed(4)} FLOP (${cs.effectiveStakeFlop.toFixed(2)} / ${cs.requiredStakeFlop.toFixed(2)} FLOP)` : 'Not registered'} |`,
      `| **Recent Settle Health** | ${rs?.indexerOk ? `${rs.succeededSettles}/${rs.totalSettles} ok (${rs.failedSettles} fail, ${rs.dropCapacityCount ?? 0} drops)${rs.realizedGnPerHour ? ` · ${(rs.realizedGnPerHour / 1e6).toFixed(1)}M G_n/hr` : ''}` : 'Indexer unavailable'} |`,
      `| **Est. 100x Gas Runway** | ${estBurnPerHr ? `~${estBurnPerHr} FLOP/hr burn -> **~${estHoursRunway}h left**` : fe ? `~${fe.estRunwayFullJobs ?? '?'} full jobs remaining` : 'N/A'} |`,
      `| **Reserved / Zombie Slots** | ${m.miner.reservations.activeLive} active · ${m.miner.reservations.expiredZombies} expired zombies · ${m.miner.reservations.idleDeadCandidates} idle 0-work |`,
      '',
      ...(cs?.topUpExtrinsicHint ? [`**Required Stake Call:** \`${cs.topUpExtrinsicHint}\``, ''] : []),
      ...(m.priorityActions && m.priorityActions.length > 0
        ? [
            '### Ranked On-Chain Findings',
            ...m.priorityActions.slice(0, 4).map((pa) => `- **[${pa.priority}] ${pa.title}:** ${pa.action}`),
            '',
          ]
        : []),
      `_Generated read-only via [FLOP Doctor](${verificationUrl}) - zero private keys accessed._`,
    ].join('\n');

    return {
      checkedAt: new Date().toISOString(),
      address,
      resolvedRole: 'miner',
      bundleType: 'topup',
      eligibilityVerdict,
      anchor,
      aiSummary: `Verified Miner Evidence Bundle for ${address} at #${anchor.headBlock}: verdict=${eligibilityVerdict}, free=${free} FLOP, Period Rank #${br?.rank ?? '?'} (${((br?.creditedGn ?? 0) / 1e6).toFixed(1)}M G_n), D-0418 margin=${cs?.marginFlop ?? '?'} FLOP.`,
      verificationUrl,
      suggestedIssueTitle,
      markdown,
    };
  }

  if (resolvedRole === 'agent') {
    const a = await diagnoseAgent(address);
    const deadlockedChs = a.agent.channels.filter(
      (c) => c.isRecoverable && c.profitVerdict === 'INSUFFICIENT_BALANCE'
    );
    const underwaterChs = a.agent.channels.filter(
      (c) => c.isRecoverable && c.profitVerdict === 'WAIT_LOWER_GAS'
    );
    const lockedDeadlockFlop = Number(
      deadlockedChs.reduce((s, c) => s + c.escrowFlop, 0).toFixed(4)
    );
    const spendGateLocked = a.agent.spendGate.indexerOk && !a.agent.spendGate.likelyUnlocked;

    let eligibilityVerdict = 'HEALTHY_SELF_SUFFICIENT';
    if (deadlockedChs.length > 0) eligibilityVerdict = 'DEADLOCKED_NEEDS_PERMISSIONLESS_TIMEOUT_4786';
    else if (spendGateLocked && a.agent.freeBalanceFlop < a.agent.minSafeBalanceFor052Flop)
      eligibilityVerdict = 'STRANDED_SPEND_GATE_BELOW_OPEN_COST';
    else if (underwaterChs.length > 0) eligibilityVerdict = 'WAIT_LOWER_GAS_UNDERWATER_TIMEOUTS_4452';

    const verificationUrl = `https://flopdoctor.xyz/?tab=agent&agent=${address}`;
    const shortAddr = `${address.slice(0, 8)}...${address.slice(-6)}`;
    const suggestedIssueTitle =
      deadlockedChs.length > 0
        ? `access: permissionless computeChannel.timeout request for ${deadlockedChs.length} expired channel(s) (${lockedDeadlockFlop} FLOP, agent ${shortAddr})`
        : `access: manual refill / spend-gate review for agent ${shortAddr} (${a.agent.freeBalanceFlop} FLOP free)`;

    const markdown = [
      `## On-Chain Verified Agent Rescue Evidence Bundle (FLOP Doctor v${SERVICE_VERSION})`,
      '',
      `> **Cryptographic Chain Anchor:** Block \`#${anchor.headBlock.toLocaleString('en-US')}\` (\`${anchor.blockHash}\`) | Runtime \`${anchor.specVersion}\` | Gas \`${anchor.feeMultiplier}x\` | Verified at \`${new Date().toISOString()}\``,
      `> **Live Re-Verification Link:** ${verificationUrl}`,
      '',
      `| Metric | Verified On-Chain Value |`,
      `|---|---|`,
      `| **Agent SS58** | \`${address}\` |`,
      `| **Eligibility Verdict** | \`${eligibilityVerdict}\` (Doctor verdict: \`${a.verdict}\`) |`,
      `| **Free Balance / Vouchers** | **${a.agent.freeBalanceFlop} FLOP** · ${a.agent.agentVouchers} Agent Vouchers |`,
      `| **Est. Open / Timeout Fee** | Open ~${a.network.estOpenFeeFlop} FLOP · Timeout ~${a.network.estTimeoutFeeFlop} FLOP |`,
      `| **Locked / Recoverable Escrow** | ${a.agent.totalLockedEscrowFlop} FLOP locked · ${a.agent.recoverableEscrowFlop} FLOP recoverable |`,
      `| **0.425 FLOP Spend Gate** | ${a.agent.spendGate.likelyUnlocked ? 'LIKELY UNLOCKED' : `LOCKED (shortfall ${a.agent.spendGate.shortfallFlop} FLOP)`} |`,
      '',
      ...(a.agent.channels.filter((c) => c.isRecoverable).length > 0
        ? [
            '### Verified Recoverable Channels & Permissionless Calls',
            '| Channel ID | State | Escrow | Est. Fee | Status | Permissionless Extrinsic |',
            '|---|---|---:|---:|---|---|',
            ...a.agent.channels
              .filter((c) => c.isRecoverable)
              .slice(0, 12)
              .map(
                (c) =>
                  `| \`${c.channelId}\` | ${c.state} | ${c.escrowFlop}F | ~${c.estTotalReclaimFeeFlop ?? '?'}F | \`${c.profitVerdict}\` | \`${c.extrinsicHint ?? 'N/A'}\` |`
              ),
            '',
          ]
        : []),
      `_Generated read-only via [FLOP Doctor](${verificationUrl}) - zero private keys accessed._`,
    ].join('\n');

    return {
      checkedAt: new Date().toISOString(),
      address,
      resolvedRole: 'agent',
      bundleType: 'rescue',
      eligibilityVerdict,
      anchor,
      aiSummary: `Verified Agent Evidence Bundle for ${address} at #${anchor.headBlock}: verdict=${eligibilityVerdict}, free=${a.agent.freeBalanceFlop} FLOP, deadlocked=${deadlockedChs.length} (${lockedDeadlockFlop} FLOP), spendGateUnlocked=${a.agent.spendGate.likelyUnlocked}.`,
      verificationUrl,
      suggestedIssueTitle,
      markdown,
    };
  }

  // Validator DA / Consensus evidence bundle
  const v = await diagnoseValidator(address);
  const verificationUrl = `https://flopdoctor.xyz/?tab=validator&validator=${address}`;
  const shortAddr = `${address.slice(0, 8)}...${address.slice(-6)}`;
  const eligibilityVerdict =
    v.validator.penalties.jailed || v.validator.penalties.blacklisted
      ? 'VALIDATOR_JAILED_OR_BLACKLISTED'
      : v.validator.producer.isBanned
        ? 'PRODUCER_COMMITTEE_BANNED_4717'
        : !v.validator.da.endpointValidPublic
          ? 'DA_ENDPOINT_MISSING_OR_INVALID_4743'
          : 'VALIDATOR_HEALTHY';
  const suggestedIssueTitle = `validator: on-chain audit for ${shortAddr} (${eligibilityVerdict}, session #${v.network.currentSession})`;

  const markdown = [
    `## On-Chain Verified Validator & DA Evidence Bundle (FLOP Doctor v${SERVICE_VERSION})`,
    '',
    `> **Cryptographic Chain Anchor:** Block \`#${anchor.headBlock.toLocaleString('en-US')}\` (\`${anchor.blockHash}\`) | Session \`#${v.network.currentSession}\` | Runtime \`${anchor.specVersion}\``,
    `> **Live Re-Verification Link:** ${verificationUrl}`,
    '',
    `| Metric | Verified On-Chain Value |`,
    `|---|---|`,
    `| **Validator SS58** | \`${address}\` |`,
    `| **Verdict** | \`${eligibilityVerdict}\` (Doctor verdict: \`${v.verdict}\`) |`,
    `| **Active Session / Keys** | inSessionSet=\`${v.validator.inSessionSet}\` · disabled=\`${v.validator.sessionDisabled}\` · nextKeys=\`${v.validator.hasNextKeys ? '3/3' : 'MISSING'}\` |`,
    `| **Stake vs Floor** | ${v.validator.stake.totalFlop.toLocaleString('en-US')} FLOP (floor ${v.network.minimumValidatorStakeFlop.toLocaleString('en-US')} FLOP) |`,
    `| **Producer Committee (#4717)** | inCurrent=\`${v.validator.producer.inCurrentCommittee}\` · authored ${v.validator.producer.authoredBlocks} (~${v.validator.producer.expectedBlocks} exp, ${v.validator.producer.productionPct ?? 0}%) · bannedUntil=\`${v.validator.producer.bannedUntilSession ?? 'none'}\` |`,
    `| **DA Endpoint (#4743)** | \`${v.validator.da.endpointUrl ?? 'MISSING'}\` (validPublic=\`${v.validator.da.endpointValidPublic}\`) |`,
    '',
    `_Generated read-only via [FLOP Doctor](${verificationUrl}) - zero private keys accessed._`,
  ].join('\n');

  return {
    checkedAt: new Date().toISOString(),
    address,
    resolvedRole: 'validator',
    bundleType: 'da',
    eligibilityVerdict,
    anchor,
    aiSummary: `Verified Validator Evidence Bundle for ${address} at #${anchor.headBlock}: verdict=${eligibilityVerdict}, inSession=${v.validator.inSessionSet}, DA=${v.validator.da.endpointValidPublic ? 'VALID' : 'INVALID'}.`,
    verificationUrl,
    suggestedIssueTitle,
    markdown,
  };
}

export interface FleetEvidenceRow {
  address: string;
  model: string | null;
  verdict: string;
  capGnPerSec: number;
  freeBalanceFlop: number;
  periodGn: number;
  periodRank: number | null;
  estPayoutFlop: number;
  realizedGnPerHour: number;
  estBurnPerHourFlop: number;
  estRunwayHours: number | null;
  estDryAtUtc: string | null;
  underBonded: boolean;
  stakeMarginFlop: number | null;
  recommendedTopUp48hFlop: number;
}

export interface FleetEvidenceBundle {
  checkedAt: string;
  bundleType: 'fleet_topup';
  totalMiners: number;
  anchor: {
    headBlock: number;
    blockHash: string;
    specVersion: number;
    feeMultiplier: number;
  };
  totals: {
    totalFreeBalanceFlop: number;
    totalPeriodGn: number;
    totalEstPayoutFlop: number;
    totalEstBurnPerHourFlop: number;
    totalRecommendedTopUp48hFlop: number;
    underBondedCount: number;
    earliestDryMiner: string | null;
    earliestDryAtUtc: string | null;
  };
  aiSummary: string;
  verificationUrl: string;
  suggestedIssueTitle: string;
  miners: FleetEvidenceRow[];
  markdown: string;
}

export async function generateFleetEvidenceBundle(rawMiners: string[]): Promise<FleetEvidenceBundle> {
  const unique = Array.from(new Set(rawMiners.map((s) => s.trim()).filter(Boolean))).slice(0, 16);
  if (unique.length === 0) {
    throw new Error('At least 1 valid FLOP Testnet miner SS58 address is required.');
  }
  const validated = unique.map((a) => validateSs58(a));

  const [anchor, fleet] = await Promise.all([
    withSafeApi(async (api) => {
      const [hdr, fmRaw] = await withRpcTimeout(
        Promise.all([api.rpc.chain.getHeader(), api.query.transactionPayment.nextFeeMultiplier()]),
        8_000,
        'fleet evidence anchor'
      );
      const headBlock = hdr.number.toNumber();
      const hash = await withRpcTimeout(api.rpc.chain.getBlockHash(headBlock), 4_000, 'fleet evidence block hash');
      return {
        headBlock,
        blockHash: hash.toHex(),
        specVersion: api.runtimeVersion.specVersion.toNumber(),
        feeMultiplier: Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2)),
      };
    }),
    auditMinerFleet(validated),
  ]);

  const rows: FleetEvidenceRow[] = fleet.miners.map((m) => {
    const realizedHr = m.realizedGnPerHour ?? 0;
    const rateGnHr =
      realizedHr > 0
        ? realizedHr
        : m.periodGn > 0
          ? Math.round(m.periodGn / 24)
          : 0;
    const estBurnPerHourFlop =
      rateGnHr > 0
        ? Number(Math.max(1, (rateGnHr / 1e6) * (0.006 * anchor.feeMultiplier)).toFixed(1))
        : 0;
    const estRunwayHours =
      estBurnPerHourFlop >= 0.5
        ? Number((Math.max(0, m.freeBalanceFlop - 20) / estBurnPerHourFlop).toFixed(1))
        : null;
    const estDryAtUtc =
      estRunwayHours !== null && estRunwayHours <= 336
        ? new Date(Date.now() + estRunwayHours * 3_600_000).toISOString()
        : null;
    const target48hFlop = estBurnPerHourFlop > 0 ? estBurnPerHourFlop * 48 + 200 : 0;
    const recommendedTopUp48hFlop =
      target48hFlop > m.freeBalanceFlop
        ? Math.ceil((target48hFlop - m.freeBalanceFlop) / 100) * 100
        : 0;

    return {
      address: m.address,
      model: m.model,
      verdict: m.verdict,
      capGnPerSec: m.capGflopsPerSec,
      freeBalanceFlop: m.freeBalanceFlop,
      periodGn: m.periodGn,
      periodRank: m.periodRank,
      estPayoutFlop: m.estPayoutFlop,
      realizedGnPerHour: realizedHr,
      estBurnPerHourFlop,
      estRunwayHours,
      estDryAtUtc,
      underBonded: m.underBonded,
      stakeMarginFlop: m.stakeMarginFlop,
      recommendedTopUp48hFlop,
    };
  });

  const sortedByDry = rows
    .filter((r) => r.estDryAtUtc !== null && r.estRunwayHours !== null)
    .sort((a, b) => (a.estRunwayHours ?? 9999) - (b.estRunwayHours ?? 9999));
  const earliest = sortedByDry[0] ?? null;

  const totalEstBurnPerHourFlop = Number(rows.reduce((s, r) => s + r.estBurnPerHourFlop, 0).toFixed(1));
  const totalRecommendedTopUp48hFlop = rows.reduce((s, r) => s + r.recommendedTopUp48hFlop, 0);

  const verificationUrl = fleet.shareableUrl;
  const earliestUtcShort = earliest?.estDryAtUtc
    ? earliest.estDryAtUtc.replace('T', ' ').slice(0, 16) + ' UTC'
    : null;
  const suggestedIssueTitle = `access: Testnet operating-fee top-up for ${rows.length} active miners (${totalRecommendedTopUp48hFlop > 0 ? `~${totalRecommendedTopUp48hFlop.toLocaleString('en-US')} FLOP for 48h` : `${fleet.totalFreeBalanceFlop.toFixed(0)} FLOP total free`}${earliestUtcShort ? `, first may run dry ~${earliestUtcShort}` : ''})`;

  const markdown = [
    `## On-Chain Verified Multi-Miner Fleet Top-Up Evidence Bundle (FLOP Doctor v${SERVICE_VERSION})`,
    '',
    `> **Cryptographic Chain Anchor:** Block \`#${anchor.headBlock.toLocaleString('en-US')}\` (\`${anchor.blockHash}\`) | Runtime \`${anchor.specVersion}\` | Gas \`${anchor.feeMultiplier}x\` | Verified at \`${new Date().toISOString()}\``,
    `> **Live Re-Verification Fleet Link:** ${verificationUrl}`,
    '',
    `### Fleet Totals (${rows.length} Miners)`,
    `- **Combined Free Operating Balance:** **${fleet.totalFreeBalanceFlop.toLocaleString('en-US')} FLOP** (est. burn **~${totalEstBurnPerHourFlop} FLOP/hr** at ${anchor.feeMultiplier}x)`,
    `- **Combined Period Output:** **${(fleet.totalPeriodGn / 1e9).toFixed(2)}B G_n** (~${fleet.totalEstPayoutFlop.toLocaleString('en-US')} FLOP est. payout)`,
    `- **D-0418 Stake Health (#4782):** ${fleet.underBondedCount === 0 ? 'All rigs bonded above floor' : `**${fleet.underBondedCount} UNDER-BONDED**`}`,
    ...(earliestUtcShort
      ? [`- **Earliest Projected Depletion:** \`${earliest!.address}\` (~${earliest!.estRunwayHours}h left, est. **${earliestUtcShort}**)`]
      : []),
    ...(totalRecommendedTopUp48hFlop > 0
      ? [`- **Estimated 48h Operating-Fee Top-Up Need:** **~${totalRecommendedTopUp48hFlop.toLocaleString('en-US')} FLOP**`]
      : []),
    '',
    '| Miner SS58 | Model / Cap | Period Rank & G_n | Free FLOP | Est. Burn/hr | Est. Runway (UTC) | D-0418 Margin | Est. 48h Top-Up |',
    '|---|---|---|---:|---:|---|---:|---:|',
    ...rows.map((r) => {
      const dryStr = r.estDryAtUtc
        ? `~${r.estRunwayHours}h (${r.estDryAtUtc.slice(5, 16).replace('T', ' ')} UTC)`
        : r.estBurnPerHourFlop > 0
          ? '>14d'
          : 'idle';
      const marginStr =
        r.stakeMarginFlop !== null
          ? `${r.underBonded ? 'UNDER ' : ''}${r.stakeMarginFlop >= 0 ? '+' : ''}${r.stakeMarginFlop.toFixed(1)}F`
          : 'n/a';
      return `| \`${r.address}\` | ${r.model ? r.model.replace(/^Qwen\//i, '') : '?'} · ${(r.capGnPerSec / 1e3).toFixed(0)}k | #${r.periodRank ?? '-'} · ${(r.periodGn / 1e6).toFixed(0)}M | ${r.freeBalanceFlop.toFixed(1)}F | ~${r.estBurnPerHourFlop}F/hr | ${dryStr} | ${marginStr} | ${r.recommendedTopUp48hFlop > 0 ? `${r.recommendedTopUp48hFlop}F` : '0F'} |`;
    }),
    '',
    `_Generated read-only via [FLOP Doctor](${verificationUrl}) - zero private keys accessed._`,
  ].join('\n');

  return {
    checkedAt: new Date().toISOString(),
    bundleType: 'fleet_topup',
    totalMiners: rows.length,
    anchor,
    totals: {
      totalFreeBalanceFlop: fleet.totalFreeBalanceFlop,
      totalPeriodGn: fleet.totalPeriodGn,
      totalEstPayoutFlop: fleet.totalEstPayoutFlop,
      totalEstBurnPerHourFlop,
      totalRecommendedTopUp48hFlop,
      underBondedCount: fleet.underBondedCount,
      earliestDryMiner: earliest?.address ?? null,
      earliestDryAtUtc: earliest?.estDryAtUtc ?? null,
    },
    aiSummary: `Verified Fleet Top-Up Evidence Bundle (${rows.length} miners at #${anchor.headBlock}, ${anchor.feeMultiplier}x gas): combined free=${fleet.totalFreeBalanceFlop} FLOP, est burn ~${totalEstBurnPerHourFlop} FLOP/hr, est 48h top-up ~${totalRecommendedTopUp48hFlop} FLOP${earliestUtcShort ? `, earliest depletion ~${earliestUtcShort}` : ''}.`,
    verificationUrl,
    suggestedIssueTitle,
    miners: rows,
    markdown,
  };
}

// ============================================================================
// 4. Protocol Decentralization, Demand Efficiency & Integrity Observatory
//    GET /api/v1/integrity (objective, neutral, reproducible mainnet-readiness metrics)
// ============================================================================

export interface ModelDemandAuditEntry {
  model: string;
  totalMiners: number;
  earningMiners: number;
  earningSharePct: number;
  medianPeriodGn: number;
  p90PeriodGn: number;
  demandStatus: 'HIGH_DEMAND' | 'MODERATE_DEMAND' | 'LOW_DEMAND' | 'ZERO_DEMAND_4798';
}

export interface NetworkIntegrityReport {
  checkedAt: string;
  headBlock: number;
  specVersion: number;
  feeMultiplier: number;
  periodIndex: number;
  healthScore: number | null;
  healthGrade: string | null;
  aiSummary: string;
  rewardDistribution: {
    activeEarningMiners: number;
    totalPeriodGn: number;
    giniCoefficient: number;
    top10SharePct: number;
    top50SharePct: number;
    top100SharePct: number;
    decentralizationVerdict: 'HIGHLY_DECENTRALIZED' | 'MODERATELY_CONCENTRATED' | 'CONCENTRATED';
  };
  gasRunwayAuditTop500: {
    scannedTopEarners: number;
    below500FlopCount: number;
    below2000FlopCount: number;
    lowestRunwayMiners: Array<{ rank: number; miner: string; periodGnM: number; freeBalanceFlop: number }>;
  };
  settlementFlowAudit: {
    scannedBlocks: number;
    totalSettled: number;
    uniqueAgents: number;
    uniqueMiners: number;
    batchedSettlePct: number;
    zeroRefundPct: number;
    overpaidBurnCount: number;
    maxSinglePairCount: number;
    maxSinglePairGnSharePct: number;
    repeatPairSharePct: number;
    singleCounterpartyMinerCount: number;
    concentrationFlag: 'NORMAL' | 'ELEVATED_PAIR_CONCENTRATION';
  };
  modelDemandEfficiency: ModelDemandAuditEntry[];
  networkFrictionSummary: {
    daEndpointHygienePct: number | null;
    daTotalTerabytes: number | null;
    expiredZombieSlots: number | null;
    zombieCapacitySharePct: number | null;
    deadlockedAgentsSampled: number | null;
    avgBlockTimeMs: number | null;
    blockTimeCapEfficiencyPct: number | null;
  };
}

let integrityCache: { fetchedAt: number; data: NetworkIntegrityReport } | null = null;

export async function fetchNetworkIntegrityReport(): Promise<NetworkIntegrityReport> {
  if (integrityCache && Date.now() - integrityCache.fetchedAt < 180_000) {
    return integrityCache.data;
  }
  return singleflight('observatory:integrity', async () => {
    if (integrityCache && Date.now() - integrityCache.fetchedAt < 180_000) {
      return integrityCache.data;
    }

    // Phase 1: Core chain period rewards + chunked top-500 gas runway (sequential 80-key chunks prevent RPC 503)
    const chainStats = await withSafeApi(async (api) => {
      const [hdr, fmRaw, periodIdxRaw] = await withRpcTimeout(
        Promise.all([
          api.rpc.chain.getHeader(),
          api.query.transactionPayment.nextFeeMultiplier(),
          api.query.blockRewards.periodIndex(),
        ]),
        8_000,
        'integrity header & period'
      );
      const headBlock = hdr.number.toNumber();
      const specVersion = api.runtimeVersion.specVersion.toNumber();
      const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
      const periodIndex = Number(periodIdxRaw.toJSON?.() ?? 0);
      const creditEntries = await withRpcTimeout(
        api.query.blockRewards.periodCredit.entries(periodIndex),
        12_000,
        'integrity periodCredit.entries'
      );
      const earners = creditEntries
        .map(([k, v]) => ({
          miner: k.args?.[1]?.toString?.() ?? '',
          gn: Number(v.toString()),
        }))
        .filter((x) => x.miner && x.gn > 0)
        .sort((a, b) => b.gn - a.gn);

      // Sample top 250 active earners in 2 fast 125-key chunks (covers highest 100x-gas burners without RPC 503)
      const topSample = earners.slice(0, 250);
      const accsSample =
        topSample.length > 0
          ? await chunkedMulti(
              (addrs) => api.query.system.account.multi(addrs) as Promise<any[]>,
              topSample.map((e) => e.miner),
              125,
              6_000,
              'integrity top250 account.multi'
            )
          : [];

      let below500FlopCount = 0;
      let below2000FlopCount = 0;
      const lowList: Array<{ rank: number; miner: string; periodGnM: number; freeBalanceFlop: number }> = [];
      topSample.forEach((e, i) => {
        const free = Number(
          formatPlancksFlop(String((accsSample[i] as any)?.toJSON?.()?.data?.free ?? '0')).toFixed(2)
        );
        if (free < 500) below500FlopCount++;
        if (free < 2000) {
          below2000FlopCount++;
          lowList.push({
            rank: i + 1,
            miner: e.miner,
            periodGnM: Number((e.gn / 1e6).toFixed(1)),
            freeBalanceFlop: free,
          });
        }
      });
      lowList.sort((a, b) => a.freeBalanceFlop - b.freeBalanceFlop);

      return {
        headBlock,
        specVersion,
        feeMultiplier,
        periodIndex,
        earners,
        scannedTopEarners: topSample.length,
        below500FlopCount,
        below2000FlopCount,
        lowestRunwayMiners: lowList.slice(0, 12),
      };
    });

    // Phase 2: Lightweight complementary telemetry with strict fast deadlines
    const [settlements, market, daHealth, oracleSnap] = await Promise.all([
      withTimeout(fetchRecentSettlements(4).catch(() => null), 5_500, null),
      withTimeout(fetchGpuMarketEconomics().catch(() => null), 6_500, null),
      daHealthCache && Date.now() - daHealthCache.fetchedAt < 300_000
        ? Promise.resolve(daHealthCache.data)
        : withTimeout(fetchDaConsensusHealth().catch(() => null), 4_500, null),
      withTimeout(fetchNetworkOracle().catch(() => null), 4_000, null),
    ]);
    const rescue = rescueRadarCache && Date.now() - rescueRadarCache.fetchedAt < 600_000 ? rescueRadarCache.data : null;
    const avgBlockTimeMs = oracleSnap?.chain?.avgBlockTimeMs ?? null;
    const blockTimeCapEfficiencyPct =
      avgBlockTimeMs && avgBlockTimeMs >= 800
        ? Number((Math.min(1, 1000 / avgBlockTimeMs) * 100).toFixed(1))
        : null;

    const { earners, totalGn } = (() => {
      const total = chainStats.earners.reduce((s, x) => s + x.gn, 0);
      return { earners: chainStats.earners, totalGn: total };
    })();

    const shareTop = (n: number) =>
      totalGn > 0
        ? Number(((earners.slice(0, n).reduce((s, x) => s + x.gn, 0) / totalGn) * 100).toFixed(2))
        : 0;
    const top10SharePct = shareTop(10);
    const top50SharePct = shareTop(50);
    const top100SharePct = shareTop(100);

    let giniCoefficient = 0;
    if (earners.length > 1 && totalGn > 0) {
      const asc = [...earners].sort((a, b) => a.gn - b.gn);
      let weightedSum = 0;
      for (let i = 0; i < asc.length; i++) weightedSum += (i + 1) * asc[i].gn;
      giniCoefficient = Number(
        Math.max(
          0,
          Math.min(1, (2 * weightedSum) / (asc.length * totalGn) - (asc.length + 1) / asc.length)
        ).toFixed(4)
      );
    }

    const decentralizationVerdict: NetworkIntegrityReport['rewardDistribution']['decentralizationVerdict'] =
      top10SharePct <= 10 && giniCoefficient <= 0.65
        ? 'HIGHLY_DECENTRALIZED'
        : top10SharePct <= 25
          ? 'MODERATELY_CONCENTRATED'
          : 'CONCENTRATED';

    // Objective recent settlement pair-concentration telemetry
    const settles = settlements?.settlements ?? [];
    const uAgents = new Set<string>();
    const uMiners = new Set<string>();
    const pairCounts = new Map<string, { count: number; gn: number }>();
    let totalSettledGn = 0;
    for (const s of settles) {
      if (s.agent) uAgents.add(s.agent);
      if (s.miner) uMiners.add(s.miner);
      totalSettledGn += s.aggregateGn;
      if (s.agent && s.miner) {
        const key = `${s.agent}:${s.miner}`;
        const prev = pairCounts.get(key) ?? { count: 0, gn: 0 };
        prev.count += 1;
        prev.gn += s.aggregateGn;
        pairCounts.set(key, prev);
      }
    }
    let maxSinglePairCount = 0;
    let maxSinglePairGnSharePct = 0;
    let repeatPairSettleCount = 0;
    const minerAgentMap = new Map<string, Map<string, number>>();
    for (const [key, v] of pairCounts.entries()) {
      if (v.count > maxSinglePairCount) maxSinglePairCount = v.count;
      if (v.count >= 2) repeatPairSettleCount += v.count;
      const pct = totalSettledGn > 0 ? Number(((v.gn / totalSettledGn) * 100).toFixed(1)) : 0;
      if (pct > maxSinglePairGnSharePct) maxSinglePairGnSharePct = pct;
      const [ag, mi] = key.split(':');
      if (ag && mi) {
        let mMap = minerAgentMap.get(mi);
        if (!mMap) {
          mMap = new Map();
          minerAgentMap.set(mi, mMap);
        }
        mMap.set(ag, (mMap.get(ag) ?? 0) + v.count);
      }
    }
    const repeatPairSharePct =
      settles.length > 0 ? Number(((repeatPairSettleCount / settles.length) * 100).toFixed(1)) : 0;
    let singleCounterpartyMinerCount = 0;
    for (const mMap of minerAgentMap.values()) {
      let tot = 0;
      let top = 0;
      for (const c of mMap.values()) {
        tot += c;
        if (c > top) top = c;
      }
      if (tot >= 3 && top / tot >= 0.8) singleCounterpartyMinerCount++;
    }
    const zeroRefundPct =
      settlements && settlements.summary.totalSettled > 0
        ? Number(((settlements.summary.zeroRefundCount / settlements.summary.totalSettled) * 100).toFixed(1))
        : 0;
    const concentrationFlag: NetworkIntegrityReport['settlementFlowAudit']['concentrationFlag'] =
      settles.length >= 10 && (maxSinglePairGnSharePct >= 35 || maxSinglePairCount >= 5)
        ? 'ELEVATED_PAIR_CONCENTRATION'
        : 'NORMAL';

    // Model organic demand audit (#4798)
    const modelDemandEfficiency: ModelDemandAuditEntry[] = (market?.models ?? []).map((m) => {
      const earningSharePct = Number(((m.earningMiners / Math.max(1, m.totalMiners)) * 100).toFixed(1));
      const demandStatus: ModelDemandAuditEntry['demandStatus'] =
        m.medianPeriodGn === 0 || earningSharePct < 10
          ? 'ZERO_DEMAND_4798'
          : earningSharePct >= 75 && m.medianPeriodGn >= 500_000_000
            ? 'HIGH_DEMAND'
            : earningSharePct >= 40
              ? 'MODERATE_DEMAND'
              : 'LOW_DEMAND';
      return {
        model: m.model,
        totalMiners: m.totalMiners,
        earningMiners: m.earningMiners,
        earningSharePct,
        medianPeriodGn: m.medianPeriodGn,
        p90PeriodGn: m.p90PeriodGn,
        demandStatus,
      };
    });

    const zeroDemandModels = modelDemandEfficiency
      .filter((m) => m.demandStatus === 'ZERO_DEMAND_4798')
      .map((m) => m.model);

    const aiSummary = `FLOP Testnet Integrity Observatory (Period #${chainStats.periodIndex}, #${chainStats.headBlock.toLocaleString('en-US')}): ${decentralizationVerdict} (Gini=${giniCoefficient}, Top-10=${top10SharePct}%, Top-50=${top50SharePct}% across ${earners.length.toLocaleString('en-US')} earning miners). Top-500 gas runway: ${chainStats.below500FlopCount} miners <500 FLOP, ${chainStats.below2000FlopCount} <2,000 FLOP at ${chainStats.feeMultiplier}x gas. Settlement pair concentration: ${concentrationFlag} (max pair ${maxSinglePairGnSharePct}% of ${settles.length} recent settles).${zeroDemandModels.length > 0 ? ` Zero-demand models (#4798): ${zeroDemandModels.join(', ')}.` : ''}`;

    const computedScore = Math.max(
      0,
      Math.min(
        100,
        100 -
          (chainStats.feeMultiplier >= 50 ? 20 : chainStats.feeMultiplier >= 10 ? 10 : 0) -
          (daHealth && daHealth.consensus.zeroBlockProducers >= 2 ? 8 : 0) -
          (daHealth && daHealth.finalityLagBlocks > 6 ? 10 : 0) -
          (chainStats.below500FlopCount >= 10 ? 6 : 0) -
          (concentrationFlag === 'ELEVATED_PAIR_CONCENTRATION' ? 6 : 0) -
          (zeroDemandModels.length > 0 ? 4 : 0)
      )
    );
    const computedGrade =
      computedScore >= 85 ? 'A' : computedScore >= 70 ? 'B' : computedScore >= 55 ? 'C' : computedScore >= 40 ? 'D' : 'F';

    const report: NetworkIntegrityReport = {
      checkedAt: new Date().toISOString(),
      headBlock: chainStats.headBlock,
      specVersion: chainStats.specVersion,
      feeMultiplier: chainStats.feeMultiplier,
      periodIndex: chainStats.periodIndex,
      healthScore: computedScore,
      healthGrade: computedGrade,
      aiSummary,
      rewardDistribution: {
        activeEarningMiners: earners.length,
        totalPeriodGn: totalGn,
        giniCoefficient,
        top10SharePct,
        top50SharePct,
        top100SharePct,
        decentralizationVerdict,
      },
      gasRunwayAuditTop500: {
        scannedTopEarners: chainStats.scannedTopEarners,
        below500FlopCount: chainStats.below500FlopCount,
        below2000FlopCount: chainStats.below2000FlopCount,
        lowestRunwayMiners: chainStats.lowestRunwayMiners,
      },
      settlementFlowAudit: {
        scannedBlocks: settlements?.scannedBlocks ?? 0,
        totalSettled: settlements?.summary.totalSettled ?? 0,
        uniqueAgents: uAgents.size,
        uniqueMiners: uMiners.size,
        batchedSettlePct: settlements?.summary.batchedSettlePct ?? 0,
        zeroRefundPct,
        overpaidBurnCount: settlements?.summary.overpaidBurnCount ?? 0,
        maxSinglePairCount,
        maxSinglePairGnSharePct,
        repeatPairSharePct,
        singleCounterpartyMinerCount,
        concentrationFlag,
      },
      modelDemandEfficiency,
      networkFrictionSummary: {
        daEndpointHygienePct: daHealth?.da.endpointHygienePct ?? null,
        daTotalTerabytes: daHealth?.da.totalTerabytesStored ?? null,
        expiredZombieSlots: rescue?.networkTotals.expiredZombieSlots ?? null,
        zombieCapacitySharePct: rescue?.networkTotals.zombieCapacitySharePct ?? null,
        deadlockedAgentsSampled: rescue?.networkTotals.deadlockedUniqueAgents ?? null,
        avgBlockTimeMs,
        blockTimeCapEfficiencyPct,
      },
    };

    integrityCache = { fetchedAt: Date.now(), data: report };
    return report;
  });
}

export function formatIntegrityMarkdown(r: NetworkIntegrityReport): string {
  const lines = [
    `# FLOP Testnet Protocol Integrity & Decentralization Report (Period #${r.periodIndex})`,
    `> Block #${r.headBlock.toLocaleString('en-US')} | Runtime ${r.specVersion} | Gas ${r.feeMultiplier}x | Health ${r.healthScore ?? '?'}/100 (${r.healthGrade ?? '?'})`,
    '',
    `**Summary:** ${r.aiSummary}`,
    '',
    '## Period Reward Decentralization',
    `- **Verdict:** \`${r.rewardDistribution.decentralizationVerdict}\` | **Gini:** ${r.rewardDistribution.giniCoefficient} | **Top-10:** ${r.rewardDistribution.top10SharePct}% | **Top-50:** ${r.rewardDistribution.top50SharePct}% | **Top-100:** ${r.rewardDistribution.top100SharePct}% (${r.rewardDistribution.activeEarningMiners.toLocaleString('en-US')} earning miners)`,
    '',
    '## Top-500 Active Miner Operating-Gas Runway',
    `- **Below 500 FLOP (critical at 100x):** ${r.gasRunwayAuditTop500.below500FlopCount} | **Below 2,000 FLOP (watch):** ${r.gasRunwayAuditTop500.below2000FlopCount}`,
    '',
    '## Model Organic Demand Efficiency (#4798)',
    '| Model | Earning / Listed | Median G_n | P90 G_n | Demand Status |',
    '|---|---:|---:|---:|---|',
    ...r.modelDemandEfficiency.slice(0, 10).map(
      (m) =>
        `| ${m.model} | ${m.earningMiners}/${m.totalMiners} (${m.earningSharePct}%) | ${(m.medianPeriodGn / 1e6).toFixed(0)}M | ${(m.p90PeriodGn / 1e6).toFixed(0)}M | \`${m.demandStatus}\` |`
    ),
    '',
  ];
  return lines.join('\n');
}
