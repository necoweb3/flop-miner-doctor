import { ApiPromise, WsProvider } from '@polkadot/api';
import { decodeAddress, encodeAddress } from '@polkadot/util-crypto';

export const FLOP_TESTNET_WS = [
  'wss://flop-testnet-rpc.publicnode.com',
  'wss://testnet.flop.network',
];

export const MINER_INFERENCE_VOUCHER_ID =
  '0xc0c7530b3840cb2e29ac8714fda06d6c1f353bcc20e2dbb156693c772bb4ad14';
export const MINER_BLOCK_REWARD_VOUCHER_ID =
  '0x78e5757334229e6422f53c9ee8117f2dab4b7f6dd08827d20d35df8fe5cce86e';

const REAL_BLOCK_SECONDS = 1.26;

export type CheckStatus = 'PASS' | 'WARN' | 'FAIL';

export interface DiagnosticCheck {
  id: string;
  status: CheckStatus;
  title: string;
  issueRef?: string;
  value: string;
  detail: string;
  remediation?: string;
}

export interface ReservedSlot {
  channelId: string;
  state: string;
  openedAt: number;
  maxDuration: number;
  deadlineBlock: number;
  blocksDelta: number; // positive = remaining, negative = expired blocks ago
  isExpired: boolean;
  escrowFlop: string;
  snapshotCap: number | null;
}

export interface OfferProbeResult {
  endpoint: string;
  reachable: boolean;
  httpStatus: number | null;
  latencyMs: number;
  capacityFull: boolean;
  hasSignature: boolean;
  minEscrowFlop: string | null;
  maxTurns: number | null;
  maxDuration: number | null;
  expiryBlock: number | null;
  expiryDelta: number | null;
  feeProfile: number | null;
  rawError: string | null;
}

export interface NetworkBlockRewardsSummary {
  enabled: boolean;
  periodIndex: number;
  distributionPeriodBlocks: number;
  nextPayoutBlock: number;
  blocksRemaining: number;
  estHoursRemaining: number;
  periodPoolFlop: number;
  totalPeriodGn: number;
  activeEarningMiners: number;
  medianGn: number;
  topMinerGn: number;
}

export interface MinerBlockRewardsStats extends NetworkBlockRewardsSummary {
  creditedGn: number;
  rank: number | null;
  sharePct: number;
  estPayoutFlop: number;
  estPayoutVouchers: number;
}

export interface MinerGpuProbeRecord {
  probed: boolean;
  protocolVersion: number | null;
  mode: string | null;
  deviceCount: number | null;
  measuredTflops: number | null;
  measuredCapGnPerSec: number | null;
  effectiveCapGnPerSec: number | null;
  limitingFactor: string | null;
  totalVerifiedSteps: number | null;
  observedElapsedMs: number | null;
  worstRowErrorPpm: number | null;
  maxRowErrorPpm: number | null;
  measuredAtBlock: number | null;
  acceptedAtBlock: number | null;
}

export interface MinerDiagnosticReport {
  checkedAt: string;
  verdict: 'HEALTHY' | 'DEGRADED' | 'CRITICAL';
  summary: { pass: number; warn: number; fail: number };
  network: {
    headBlock: number;
    specVersion: number;
    feeMultiplier: number;
    leaseBlocks: number;
    gpuProbeCount: number | null;
  };
  miner: {
    address: string;
    freeBalanceFlop: number;
    inferenceVouchers: string;
    blockRewardVouchers: string;
    blockRewards: MinerBlockRewardsStats | null;
    gpuProbe: MinerGpuProbeRecord | null;
    calibration: {
      active: boolean;
      recoveryPending: boolean;
      version: number | null;
      assuranceTier: string | null;
      capGflopsPerSec: number | null;
      empiricalCapGflopsPerSec: number | null;
      verifiedJobs: number | null;
      acceptedAt: number | null;
      expiresAt: number | null;
      remainingBlocks: number | null;
      estDaysRemaining: number | null;
    };
    reservations: {
      total: number;
      activeLive: number;
      expiredZombies: number;
      effectivePerSlotCap: number | null;
      slots: ReservedSlot[];
    };
    offerProbe: OfferProbeResult | null;
  };
  checks: DiagnosticCheck[];
}

export function validateSs58(address: string): string {
  const trimmed = address.trim();
  if (!trimmed || trimmed.length < 40 || trimmed.length > 60) {
    throw new Error('Invalid SS58 address length.');
  }
  try {
    const pub = decodeAddress(trimmed);
    return encodeAddress(pub, 42);
  } catch {
    throw new Error('Address is not a valid Substrate / FLOP SS58 account.');
  }
}

export function validatePublicEndpoint(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Endpoint must be a valid HTTPS URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Public endpoint probe only permits HTTPS URLs.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
    host.includes(':')
  ) {
    throw new Error('Private/local/raw-IP hostnames are blocked for security.');
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, '');
}

function formatPlancksFlop(raw: string | bigint): number {
  const bi = typeof raw === 'bigint' ? raw : BigInt(raw);
  return Number(bi / 10n ** 15n) / 1000;
}

function formatVoucher8(raw: string | bigint | null | undefined): string {
  if (raw === null || raw === undefined) return '0.00000000';
  try {
    const bi = typeof raw === 'bigint' ? raw : BigInt(raw);
    return (Number(bi / 10n ** 10n) / 1e8).toFixed(8);
  } catch {
    return '0.00000000';
  }
}

async function connectApi(timeoutMs = 12_000): Promise<{ api: ApiPromise; provider: WsProvider }> {
  const provider = new WsProvider(FLOP_TESTNET_WS, false);
  await provider.connect();
  const api = await Promise.race([
    ApiPromise.create({ provider, noInitWarn: true }),
    new Promise<never>((_, rej) =>
      setTimeout(() => rej(new Error('FLOP Testnet RPC connection timed out.')), timeoutMs)
    ),
  ]);
  return { api, provider };
}

interface PeriodSnapshotCache {
  fetchedAt: number;
  periodIndex: number;
  totalPeriodGn: number;
  rows: Array<{ miner: string; gn: number }>;
  rankByMiner: Map<string, { rank: number; gn: number }>;
  medianGn: number;
  topMinerGn: number;
}

let periodCache: PeriodSnapshotCache | null = null;
const PERIOD_CACHE_TTL_MS = 20_000;

let gpuProbeCountCache: { fetchedAt: number; count: number } | null = null;
const GPU_PROBE_COUNT_TTL_MS = 30_000;

async function fetchGpuProbeCount(api: ApiPromise): Promise<number | null> {
  if (!api.query?.hwCalibration?.gpuProbeRecords?.keys) return null;
  if (gpuProbeCountCache && Date.now() - gpuProbeCountCache.fetchedAt < GPU_PROBE_COUNT_TTL_MS) {
    return gpuProbeCountCache.count;
  }
  try {
    const keys = await api.query.hwCalibration.gpuProbeRecords.keys();
    gpuProbeCountCache = { fetchedAt: Date.now(), count: keys.length };
    return keys.length;
  } catch {
    return null;
  }
}

async function fetchBlockRewardsContext(
  api: ApiPromise,
  headBlock: number,
  minerAddress?: string
): Promise<{
  summary: NetworkBlockRewardsSummary;
  minerStats: MinerBlockRewardsStats | null;
} | null> {
  if (!api.query?.blockRewards?.periodIndex || !api.query?.blockRewards?.periodCredit) {
    return null;
  }
  try {
    const distBlocks = Number(
      api.consts?.blockRewards?.distributionPeriodBlocks?.toString?.() ?? '86400'
    );
    const initRewardRaw = BigInt(
      api.consts?.blockRewards?.initialRewardPerBlock?.toString?.() ?? '96000000000000000000'
    );
    const halvingInterval = Number(
      api.consts?.blockRewards?.halvingIntervalBlocks?.toString?.() ?? '63072000'
    );
    const maxHalvings = Number(
      api.consts?.blockRewards?.maxHalvings?.toString?.() ?? '5'
    );
    const halvings =
      halvingInterval > 0 ? Math.min(maxHalvings, Math.floor(headBlock / halvingInterval)) : 0;
    const rewardPerBlockFlop = formatPlancksFlop(initRewardRaw) / 2 ** halvings;
    const periodPoolFlop = Math.round(rewardPerBlockFlop * distBlocks * 0.75);

    const [pIdxRaw, totalGnRaw, coopEnabledRaw] = await Promise.all([
      api.query.blockRewards.periodIndex(),
      api.query.blockRewards.totalPeriodGn(),
      api.query?.computeChannel?.cooperativeSettleCreditEnabled
        ? api.query.computeChannel.cooperativeSettleCreditEnabled()
        : Promise.resolve(null),
    ]);

    const periodIndex = Number(pIdxRaw.toString());
    const totalPeriodGn = Number(BigInt(totalGnRaw.toString()));
    const enabled = coopEnabledRaw ? Boolean(coopEnabledRaw.toJSON()) : true;
    const directMinerCreditRaw = minerAddress
      ? await api.query.blockRewards.periodCredit(periodIndex, minerAddress).catch(() => null)
      : null;

    // Refresh full miner periodCredit leaderboard with a 20s in-memory cache
    let snap = periodCache;
    if (!snap || snap.periodIndex !== periodIndex || Date.now() - snap.fetchedAt > PERIOD_CACHE_TTL_MS) {
      const entries = await api.query.blockRewards.periodCredit.entries(periodIndex);
      const rows = entries
        .map(([k, v]) => ({
          miner: k.args[1].toString(),
          gn: Number(BigInt(v.toString())),
        }))
        .filter((r) => r.gn > 0)
        .sort((a, b) => b.gn - a.gn);
      const rankByMiner = new Map<string, { rank: number; gn: number }>();
      rows.forEach((r, idx) => rankByMiner.set(r.miner, { rank: idx + 1, gn: r.gn }));
      snap = {
        fetchedAt: Date.now(),
        periodIndex,
        totalPeriodGn,
        rows,
        rankByMiner,
        medianGn: rows.length > 0 ? rows[Math.floor(rows.length / 2)].gn : 0,
        topMinerGn: rows.length > 0 ? rows[0].gn : 0,
      };
      periodCache = snap;
    }

    const nextPayoutBlock = Math.ceil((headBlock + 1) / distBlocks) * distBlocks;
    const blocksRemaining = Math.max(0, nextPayoutBlock - headBlock);
    const estHoursRemaining = Number(((blocksRemaining * REAL_BLOCK_SECONDS) / 3600).toFixed(1));

    const summary: NetworkBlockRewardsSummary = {
      enabled,
      periodIndex,
      distributionPeriodBlocks: distBlocks,
      nextPayoutBlock,
      blocksRemaining,
      estHoursRemaining,
      periodPoolFlop,
      totalPeriodGn: Math.max(totalPeriodGn, snap.totalPeriodGn),
      activeEarningMiners: snap.rows.length,
      medianGn: snap.medianGn,
      topMinerGn: snap.topMinerGn,
    };

    if (!minerAddress) {
      return { summary, minerStats: null };
    }

    const cachedEntry = snap.rankByMiner.get(minerAddress);
    const directGn = directMinerCreditRaw ? Number(BigInt(directMinerCreditRaw.toString())) : 0;
    const creditedGn = Math.max(directGn, cachedEntry?.gn ?? 0);
    const rank =
      creditedGn > 0
        ? cachedEntry?.rank ?? snap.rows.filter((r) => r.gn > creditedGn).length + 1
        : null;
    const effectiveTotal = Math.max(summary.totalPeriodGn, creditedGn);
    const sharePct =
      creditedGn > 0 && effectiveTotal > 0
        ? Number(((creditedGn / effectiveTotal) * 100).toFixed(6))
        : 0;
    const estPayoutFlop =
      creditedGn > 0 && effectiveTotal > 0
        ? Number(((creditedGn / effectiveTotal) * periodPoolFlop).toFixed(4))
        : 0;

    return {
      summary,
      minerStats: {
        ...summary,
        creditedGn,
        rank,
        sharePct,
        estPayoutFlop,
        estPayoutVouchers: estPayoutFlop,
      },
    };
  } catch {
    return null;
  }
}

export async function fetchNetworkSummary() {
  let api: ApiPromise | null = null;
  let provider: WsProvider | null = null;
  try {
    const conn = await connectApi(10_000);
    api = conn.api;
    provider = conn.provider;
    const [hdr, fm] = await Promise.all([
      api.rpc.chain.getHeader(),
      api.query.transactionPayment.nextFeeMultiplier(),
    ]);
    const headBlock = hdr.number.toNumber();
    const [br, gpuProbeCount] = await Promise.all([
      fetchBlockRewardsContext(api, headBlock),
      fetchGpuProbeCount(api),
    ]);
    return {
      headBlock,
      specVersion: api.runtimeVersion.specVersion.toNumber(),
      feeMultiplier: Number((Number(BigInt(fm.toString())) / 1e18).toFixed(2)),
      blockRewards: br?.summary ?? null,
      gpuProbeCount,
      checkedAt: new Date().toISOString(),
    };
  } finally {
    if (api) await api.disconnect().catch(() => {});
    else if (provider) await provider.disconnect().catch(() => {});
  }
}

async function probePublicOffer(endpoint: string, headBlock: number): Promise<OfferProbeResult> {
  const t0 = Date.now();
  try {
    const res = await fetch(`${endpoint}/session/offer`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(7000),
    });
    const latencyMs = Date.now() - t0;
    const txt = await res.text().catch(() => '');
    if (res.status === 200) {
      let j: Record<string, any> | null = null;
      try {
        j = JSON.parse(txt);
      } catch {}
      const offer = j?.offer ?? {};
      const exp = offer.expiry != null ? Number(offer.expiry) : null;
      return {
        endpoint,
        reachable: true,
        httpStatus: 200,
        latencyMs,
        capacityFull: false,
        hasSignature: Boolean(j?.minerSignature && offer.minEscrow),
        minEscrowFlop: offer.minEscrow ? formatPlancksFlop(String(offer.minEscrow)).toFixed(3) : null,
        maxTurns: offer.maxTurns != null ? Number(offer.maxTurns) : null,
        maxDuration: offer.maxDuration != null ? Number(offer.maxDuration) : null,
        expiryBlock: exp,
        expiryDelta: exp !== null ? exp - headBlock : null,
        feeProfile: offer.feeProfile != null ? Number(offer.feeProfile) : null,
        rawError: null,
      };
    }
    const capacityFull = /no free capacity/i.test(txt);
    return {
      endpoint,
      reachable: true,
      httpStatus: res.status,
      latencyMs,
      capacityFull,
      hasSignature: false,
      minEscrowFlop: null,
      maxTurns: null,
      maxDuration: null,
      expiryBlock: null,
      expiryDelta: null,
      feeProfile: null,
      rawError: txt.slice(0, 180) || `HTTP ${res.status}`,
    };
  } catch (err: unknown) {
    return {
      endpoint,
      reachable: false,
      httpStatus: null,
      latencyMs: Date.now() - t0,
      capacityFull: false,
      hasSignature: false,
      minEscrowFlop: null,
      maxTurns: null,
      maxDuration: null,
      expiryBlock: null,
      expiryDelta: null,
      feeProfile: null,
      rawError: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function diagnoseMiner(
  rawAddress: string,
  rawEndpoint?: string | null
): Promise<MinerDiagnosticReport> {
  const address = validateSs58(rawAddress);
  const endpoint = rawEndpoint && rawEndpoint.trim() ? validatePublicEndpoint(rawEndpoint) : null;

  let api: ApiPromise | null = null;
  let provider: WsProvider | null = null;

  try {
    const conn = await connectApi(13_000);
    api = conn.api;
    provider = conn.provider;

    const leaseBlocks = Number(
      api.consts?.hwCalibration?.calibrationLeaseBlocks?.toString?.() ?? '2880000'
    );
    const maxRowErrorPpm = api.consts?.hwCalibration?.maxProbeRowErrorPpm
      ? Number(api.consts.hwCalibration.maxProbeRowErrorPpm.toString())
      : null;

    const [hdr, fmRaw, accRaw, capOpt, recOpt, resRaw, infVOpt, blkVOpt, probeOpt, gpuProbeCount] = await Promise.all([
      api.rpc.chain.getHeader(),
      api.query.transactionPayment.nextFeeMultiplier(),
      api.query.system.account(address),
      api.query.hwCalibration.benchmarkBurstCaps(address),
      api.query.hwCalibration.recoveryRenewals(address),
      api.query.computeChannel.minerCapacityReservations(address),
      api.query.assets.account(MINER_INFERENCE_VOUCHER_ID, address),
      api.query.assets.account(MINER_BLOCK_REWARD_VOUCHER_ID, address),
      api.query?.hwCalibration?.gpuProbeRecords
        ? api.query.hwCalibration.gpuProbeRecords(address).catch(() => null)
        : Promise.resolve(null),
      fetchGpuProbeCount(api),
    ]);

    const headBlock = hdr.number.toNumber();
    const specVersion = api.runtimeVersion.specVersion.toNumber();
    const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
    const accJson = accRaw.toJSON() as { data?: { free?: string | number } };
    const freeBalanceFlop = Number(
      formatPlancksFlop(String(accJson?.data?.free ?? '0')).toFixed(3)
    );

    const infVJson = (infVOpt as any)?.isSome ? (infVOpt as any).unwrap().balance.toString() : null;
    const blkVJson = (blkVOpt as any)?.isSome ? (blkVOpt as any).unwrap().balance.toString() : null;
    const inferenceVouchers = formatVoucher8(infVJson);
    const blockRewardVouchers = formatVoucher8(blkVJson);

    const capJson = (capOpt as any)?.isSome ? (capOpt as any).unwrap().toJSON() : null;
    const probeJson = (probeOpt as any)?.isSome ? (probeOpt as any).unwrap().toJSON() : null;
    const gpuProbe: MinerGpuProbeRecord | null = api.query?.hwCalibration?.gpuProbeRecords
      ? probeJson
        ? {
            probed: true,
            protocolVersion: probeJson.protocolVersion != null ? Number(probeJson.protocolVersion) : 1,
            mode: probeJson.mode != null ? String(probeJson.mode) : null,
            deviceCount: probeJson.deviceCount != null ? Number(probeJson.deviceCount) : null,
            measuredTflops:
              probeJson.measuredMilliTflops != null
                ? Number((Number(probeJson.measuredMilliTflops) / 1000).toFixed(2))
                : null,
            measuredCapGnPerSec:
              probeJson.measuredCapGnPerSec != null ? Number(probeJson.measuredCapGnPerSec) : null,
            effectiveCapGnPerSec:
              probeJson.effectiveCapGnPerSec != null ? Number(probeJson.effectiveCapGnPerSec) : null,
            limitingFactor: probeJson.limitingFactor != null ? String(probeJson.limitingFactor) : null,
            totalVerifiedSteps:
              probeJson.totalVerifiedSteps != null ? Number(probeJson.totalVerifiedSteps) : null,
            observedElapsedMs:
              probeJson.observedElapsedMs != null ? Number(probeJson.observedElapsedMs) : null,
            worstRowErrorPpm:
              probeJson.worstRowErrorPpm != null ? Number(probeJson.worstRowErrorPpm) : null,
            maxRowErrorPpm,
            measuredAtBlock:
              probeJson.measuredAtBlock != null ? Number(probeJson.measuredAtBlock) : null,
            acceptedAtBlock:
              probeJson.acceptedAtBlock != null ? Number(probeJson.acceptedAtBlock) : null,
          }
        : {
            probed: false,
            protocolVersion: null,
            mode: null,
            deviceCount: null,
            measuredTflops: null,
            measuredCapGnPerSec: null,
            effectiveCapGnPerSec: null,
            limitingFactor: null,
            totalVerifiedSteps: null,
            observedElapsedMs: null,
            worstRowErrorPpm: null,
            maxRowErrorPpm,
            measuredAtBlock: null,
            acceptedAtBlock: null,
          }
      : null;

    const recoveryPending = Boolean((recOpt as any)?.isSome);
    const acceptedAt = capJson?.acceptedAt != null ? Number(capJson.acceptedAt) : null;
    const expiresAt = acceptedAt !== null ? acceptedAt + leaseBlocks : null;
    const remainingBlocks = expiresAt !== null ? expiresAt - headBlock : null;
    const estDaysRemaining =
      remainingBlocks !== null
        ? Number(((remainingBlocks * REAL_BLOCK_SECONDS) / 86400).toFixed(1))
        : null;
    const calActive = Boolean(capJson && remainingBlocks !== null && remainingBlocks > 0 && !recoveryPending);

    // Parallel reservation inspection + optional public endpoint probe
    const resList = Array.isArray(resRaw.toJSON()) ? (resRaw.toJSON() as any[]) : [];
    const chIds: string[] = resList
      .map((r) => String(r?.channelId ?? r?.channel_id ?? ''))
      .filter(Boolean)
      .slice(0, 64);

    const [slotDetails, offerProbe, blockRewardsCtx] = await Promise.all([
      Promise.all(
        chIds.map(async (channelId): Promise<ReservedSlot> => {
          const [chOpt, snapOpt] = await Promise.all([
            api!.query.computeChannel.channels(channelId),
            api!.query.computeChannel.channelCalibrationSnapshots(channelId),
          ]);
          const ch = (chOpt as any)?.isSome ? (chOpt as any).unwrap().toJSON() : null;
          const snap = (snapOpt as any)?.isSome ? (snapOpt as any).unwrap().toJSON() : null;
          const stObj = ch?.state ?? {};
          const state =
            typeof stObj === 'string'
              ? stObj
              : Object.keys(stObj)[0] || 'unknown';
          const openedAt = Number(ch?.openedAt ?? ch?.opened_at ?? 0);
          const maxDuration = Number(ch?.sla?.maxDuration ?? ch?.sla?.max_duration ?? 1200);
          const deadlineBlock = openedAt + maxDuration;
          const blocksDelta = deadlineBlock - headBlock;
          const isOpen = /^open$/i.test(state);
          const isExpired = isOpen && blocksDelta < 0;
          const escrowFlop = ch?.escrow ? formatPlancksFlop(String(ch.escrow)).toFixed(3) : '0.000';
          const snapshotCap = snap?.capGflopsPerSec != null ? Number(snap.capGflopsPerSec) : null;
          return {
            channelId,
            state,
            openedAt,
            maxDuration,
            deadlineBlock,
            blocksDelta,
            isExpired,
            escrowFlop,
            snapshotCap,
          };
        })
      ),
      endpoint ? probePublicOffer(endpoint, headBlock) : Promise.resolve(null),
      fetchBlockRewardsContext(api, headBlock, address),
    ]);
    const blockRewards = blockRewardsCtx?.minerStats ?? null;

    slotDetails.sort((a, b) => Number(b.isExpired) - Number(a.isExpired) || a.blocksDelta - b.blocksDelta);
    const expiredZombies = slotDetails.filter((s) => s.isExpired).length;
    const activeLive = slotDetails.length - expiredZombies;
    const sampledSnapCap = slotDetails.find((s) => s.snapshotCap && s.snapshotCap > 0)?.snapshotCap ?? null;

    // Build structured actionable diagnostic checks
    const checks: DiagnosticCheck[] = [];

    // 1. Hardware Calibration Lease & Recovery Status
    if (recoveryPending) {
      checks.push({
        id: 'calibration',
        status: 'FAIL',
        title: 'Hardware Calibration & Recovery Status',
        issueRef: '#4003',
        value: 'RECOVERY PENDING',
        detail:
          'On-chain recoveryRenewals entry is active. Standing offers are paused until hardware recalibration/probe completes.',
        remediation:
          'Under Runtime 1.14.58+, run the signed gpu-probe-v1 renewal and confirm Ghost liveness polling (mailbox.testnet.flop.network/ghost-task).',
      });
    } else if (!capJson || (remainingBlocks !== null && remainingBlocks <= 0)) {
      checks.push({
        id: 'calibration',
        status: 'FAIL',
        title: 'Hardware Calibration Lease',
        issueRef: '#3629',
        value: capJson ? 'EXPIRED' : 'UNREGISTERED',
        detail: capJson
          ? `Calibration lease expired at block #${expiresAt?.toLocaleString('en-US')}.`
          : 'No benchmarkBurstCaps entry found on-chain for this miner address.',
        remediation: 'Confirm miner enrollment, signed gpu-probe-v1 completion, and Ghost liveness task delivery.',
      });
    } else if (estDaysRemaining !== null && estDaysRemaining < 5) {
      checks.push({
        id: 'calibration',
        status: 'WARN',
        title: 'Hardware Calibration Lease',
        value: `v${capJson.calibrationVersion} · ${estDaysRemaining}d left`,
        detail: `Expires at block #${expiresAt?.toLocaleString('en-US')} (${remainingBlocks?.toLocaleString('en-US')} blocks remaining).`,
        remediation: gpuProbe?.probed
          ? 'Prepare for upcoming gpu-probe-v1 renewal before lease expiry.'
          : 'Legacy synthetic calibration is retired under Runtime 1.14.58 — migrate to gpu-probe-v1 before lease expiry.',
      });
    } else {
      checks.push({
        id: 'calibration',
        status: 'PASS',
        title: 'Hardware Calibration Lease',
        value: gpuProbe?.probed
          ? `gpu-probe-v${gpuProbe.protocolVersion} (${gpuProbe.mode}) · ${estDaysRemaining}d left`
          : `v${capJson.calibrationVersion} Legacy Retained · ${estDaysRemaining}d left`,
        detail: gpuProbe?.probed
          ? `Measured GPU capacity active through block #${expiresAt?.toLocaleString('en-US')} (accepted #${gpuProbe.acceptedAtBlock?.toLocaleString('en-US')}; Ghost tasks act as liveness checks).`
          : `Pre-1.14.58 retained cap active through block #${expiresAt?.toLocaleString('en-US')} (${capJson.verifiedJobs} verified jobs; Ghost tasks act as liveness checks).`,
      });
    }

    // 1.5. Runtime 1.14.58 Signed GPU Probe (gpu-probe-v1)
    if (gpuProbe) {
      if (gpuProbe.probed) {
        const highRowErr =
          gpuProbe.worstRowErrorPpm !== null &&
          gpuProbe.maxRowErrorPpm !== null &&
          gpuProbe.worstRowErrorPpm > gpuProbe.maxRowErrorPpm * 0.85;
        checks.push({
          id: 'gpu_probe',
          status: highRowErr ? 'WARN' : 'PASS',
          title: 'Measured GPU Capacity (gpu-probe-v1)',
          value: `${gpuProbe.measuredTflops?.toLocaleString('en-US')} TFLOP/s · ${gpuProbe.deviceCount} GPU · ${gpuProbe.limitingFactor}`,
          detail: `Effective cap ${gpuProbe.effectiveCapGnPerSec?.toLocaleString('en-US')} G_n/s (${gpuProbe.totalVerifiedSteps?.toLocaleString('en-US')} steps in ${gpuProbe.observedElapsedMs ? (gpuProbe.observedElapsedMs / 1000).toFixed(1) : 'n/a'}s, worst row error ${gpuProbe.worstRowErrorPpm?.toLocaleString('en-US')}${gpuProbe.maxRowErrorPpm ? ` / ${gpuProbe.maxRowErrorPpm.toLocaleString('en-US')}` : ''} ppm).`,
          remediation: highRowErr
            ? 'Row error is close to maxProbeRowErrorPpm; check GPU thermals, driver version, and CUDA determinism.'
            : undefined,
        });
      } else if (calActive) {
        checks.push({
          id: 'gpu_probe',
          status: 'PASS',
          title: 'Measured GPU Capacity (gpu-probe-v1)',
          value: `Legacy Retained Cap (${estDaysRemaining}d left)`,
          detail: `No gpu-probe-v1 record yet (${gpuProbeCount?.toLocaleString('en-US') ?? '?'} miners migrated so far). Existing retained cap stays valid under Runtime 1.14.58 until block #${expiresAt?.toLocaleString('en-US')}.`,
          remediation:
            estDaysRemaining !== null && estDaysRemaining < 10
              ? 'Plan upgrade to a gpu-probe-v1 compatible worker before your legacy calibration lease expires.'
              : undefined,
        });
      } else {
        checks.push({
          id: 'gpu_probe',
          status: 'WARN',
          title: 'Measured GPU Capacity (gpu-probe-v1)',
          value: 'NOT PROBED',
          detail:
            'No gpuProbeRecords entry found on-chain. Under Runtime 1.14.58+, new calibrations require a signed gpu-probe-v1 run.',
          remediation: 'Run the updated miner image with gpu-probe-v1 enabled to establish on-chain measured GPU capacity.',
        });
      }
    }

    // 2. Burst Cap & Per-Slot Effective Rate
    const totalCap = capJson?.capGflopsPerSec != null ? Number(capJson.capGflopsPerSec) : null;
    if (totalCap !== null) {
      const impliedSlots = sampledSnapCap && sampledSnapCap > 0 ? Math.round(totalCap / sampledSnapCap) : null;
      checks.push({
        id: 'burst_cap',
        status: totalCap < 100 ? 'WARN' : 'PASS',
        title: 'Calibrated Burst Cap & Per-Slot Rate',
        value:
          sampledSnapCap !== null
            ? `${totalCap.toLocaleString('en-US')} total · ${sampledSnapCap.toLocaleString('en-US')} / slot`
            : `${totalCap.toLocaleString('en-US')} GFLOP/s total`,
        detail:
          sampledSnapCap !== null
            ? `Active channelCalibrationSnapshots divide total burst cap across ~${impliedSlots} slots (D-0542).`
            : 'Total hardware calibration cap recorded on-chain (open a channel to sample per-slot snapshotCap).',
      });
    }

    // 3. Expired Zombie Reservation Slots
    if (expiredZombies > 0) {
      checks.push({
        id: 'zombie_slots',
        status: expiredZombies >= 4 ? 'FAIL' : 'WARN',
        title: 'Capacity Reservations & Zombie Slots',
        issueRef: '#3813',
        value: `${expiredZombies} expired / ${slotDetails.length} reserved`,
        detail: `${expiredZombies} channel(s) passed openedAt + maxDuration while still Open, blocking miner concurrency slots.`,
        remediation:
          'Submit computeChannel.timeout(channelId) for each expired channel below (or deploy automated timeout reclamation).',
      });
    } else {
      checks.push({
        id: 'zombie_slots',
        status: 'PASS',
        title: 'Capacity Reservations & Zombie Slots',
        value: `${activeLive} live · 0 expired`,
        detail:
          slotDetails.length > 0
            ? 'All currently reserved capacity slots are within their active SLA maxDuration window.'
            : 'Zero stuck reservations; full capacity available.',
      });
    }

    // 4. Operating Fee Balance under Current Gas Multiplier
    const estTxCost = Number((feeMultiplier * 0.012).toFixed(2));
    if (freeBalanceFlop < 15) {
      checks.push({
        id: 'ops_balance',
        status: 'FAIL',
        title: 'Miner Operating-Fee Balance',
        issueRef: '#4089',
        value: `${freeBalanceFlop.toFixed(3)} FLOP (gas ${feeMultiplier}x)`,
        detail: `At ${feeMultiplier}x (~${estTxCost} FLOP/tx), balance is critically low and will fail registerSessionEvidence / settle.`,
        remediation: 'Top up miner operating balance immediately to prevent settlement failures.',
      });
    } else if (freeBalanceFlop < 60) {
      checks.push({
        id: 'ops_balance',
        status: 'WARN',
        title: 'Miner Operating-Fee Balance',
        issueRef: '#4089',
        value: `${freeBalanceFlop.toFixed(3)} FLOP (gas ${feeMultiplier}x)`,
        detail: `Low operating cushion under sustained ${feeMultiplier}x fees (~${estTxCost} FLOP per extrinsic).`,
        remediation: 'Keep >= 60 FLOP operating reserve during 80x-100x congestion spikes.',
      });
    } else {
      checks.push({
        id: 'ops_balance',
        status: 'PASS',
        title: 'Miner Operating-Fee Balance',
        value: `${freeBalanceFlop.toFixed(3)} FLOP (gas ${feeMultiplier}x)`,
        detail: `Healthy operating fee reserve (~${Math.floor(freeBalanceFlop / Math.max(0.05, estTxCost)).toLocaleString('en-US')} extrinsics at current fee multiplier).`,
      });
    }

    // 4.5. Miner Block Rewards (Cooperative Settlement Period Credit)
    if (blockRewards) {
      if (!blockRewards.enabled) {
        checks.push({
          id: 'block_rewards',
          status: 'WARN',
          title: `Miner Block Rewards (Period #${blockRewards.periodIndex})`,
          value: 'DISABLED ON-CHAIN',
          detail: 'computeChannel.cooperativeSettleCreditEnabled is currently false.',
        });
      } else if (blockRewards.creditedGn > 0) {
        checks.push({
          id: 'block_rewards',
          status: 'PASS',
          title: `Miner Block Rewards (Period #${blockRewards.periodIndex})`,
          value: `Rank #${blockRewards.rank?.toLocaleString('en-US')} / ${blockRewards.activeEarningMiners.toLocaleString('en-US')} · ~${blockRewards.estPayoutFlop.toLocaleString('en-US', { maximumFractionDigits: 2 })} FLOP`,
          detail: `${blockRewards.creditedGn.toLocaleString('en-US')} cooperative G_n credited (${blockRewards.sharePct.toFixed(4)}% of ${blockRewards.totalPeriodGn.toLocaleString('en-US')} G_n pool). Auto payout + MinerBlockReward vouchers at block #${blockRewards.nextPayoutBlock.toLocaleString('en-US')} (~${blockRewards.estHoursRemaining}h).`,
        });
      } else if (calActive || activeLive > 0) {
        checks.push({
          id: 'block_rewards',
          status: 'WARN',
          title: `Miner Block Rewards (Period #${blockRewards.periodIndex})`,
          value: `0 G_n credited (0 / ${blockRewards.activeEarningMiners.toLocaleString('en-US')})`,
          detail:
            'Miner is active/calibrated but has 0 cooperative G_n credited in the current 86,400-block period. Only cooperative settlements (both agent and miner sign) earn block rewards — timeouts, force-settles, and self-dealing earn 0.',
          remediation:
            'Check DA submit health, cooperative close latency, and expired zombie slots so sessions settle cooperatively before maxDuration.',
        });
      } else {
        checks.push({
          id: 'block_rewards',
          status: 'WARN',
          title: `Miner Block Rewards (Period #${blockRewards.periodIndex})`,
          value: '0 G_n credited',
          detail: `No cooperative work credited in Period #${blockRewards.periodIndex} yet (${blockRewards.activeEarningMiners.toLocaleString('en-US')} miners currently earning).`,
        });
      }
    }

    // 5. Public HTTPS Offer Probe
    if (offerProbe) {
      if (!offerProbe.reachable) {
        checks.push({
          id: 'offer_probe',
          status: 'FAIL',
          title: 'Public POST /session/offer Probe',
          issueRef: '#4003',
          value: `UNREACHABLE (${offerProbe.latencyMs} ms)`,
          detail: `Could not reach ${offerProbe.endpoint}/session/offer: ${offerProbe.rawError}`,
          remediation:
            'Check public tunnel (Tailscale Funnel / Caddy / Nginx TLS). If using Cloudflare WARP, switch to DNS-only or exclude Tailscale.',
        });
      } else if (offerProbe.httpStatus === 200 && offerProbe.hasSignature) {
        const expWarn = offerProbe.expiryDelta !== null && offerProbe.expiryDelta < 15;
        checks.push({
          id: 'offer_probe',
          status: expWarn ? 'WARN' : 'PASS',
          title: 'Public POST /session/offer Probe',
          issueRef: '#3990',
          value: `HTTP 200 (${offerProbe.latencyMs} ms) · ${offerProbe.minEscrowFlop} FLOP`,
          detail: `Signed offer active · maxTurns=${offerProbe.maxTurns}, maxDuration=${offerProbe.maxDuration} blks, expiry ${offerProbe.expiryDelta !== null ? `+${offerProbe.expiryDelta} blks` : 'n/a'}.`,
          remediation: expWarn ? 'Offer expiry is close to chain head; check local RPC sync.' : undefined,
        });
      } else if (offerProbe.capacityFull) {
        checks.push({
          id: 'offer_probe',
          status: 'PASS',
          title: 'Public POST /session/offer Probe',
          issueRef: '#3990',
          value: `HTTP 503 Full Capacity (${offerProbe.latencyMs} ms)`,
          detail: 'Endpoint is publicly reachable; all concurrency slots are currently filled with live work.',
        });
      } else {
        const silentDeadlockSuspect =
          offerProbe.httpStatus === 503 &&
          /not ready/i.test(offerProbe.rawError || '') &&
          activeLive <= 2 &&
          calActive;
        checks.push({
          id: 'offer_probe',
          status: 'FAIL',
          title: 'Public POST /session/offer Probe',
          issueRef: '#3990',
          value: `HTTP ${offerProbe.httpStatus} (${offerProbe.latencyMs} ms)`,
          detail: silentDeadlockSuspect
            ? `Suspected v0.1.712 silent Z.ready() / visibleOffers:0 deadlock (#3990): calibration is active with only ${activeLive} live slot(s) yet worker reports not ready.`
            : `Endpoint returned: ${offerProbe.rawError}`,
          remediation: silentDeadlockSuspect
            ? 'Run local flop-miner-doctor CLI to verify .signer-fence & vLLM /health (#3937), then restart miner-worker.'
            : 'Inspect miner-worker logs for DA publication backpressure or signer fence locks (#3647).',
        });
      }
    }

    const fail = checks.filter((c) => c.status === 'FAIL').length;
    const warn = checks.filter((c) => c.status === 'WARN').length;
    const pass = checks.filter((c) => c.status === 'PASS').length;
    const verdict = fail > 0 ? 'CRITICAL' : warn > 0 ? 'DEGRADED' : 'HEALTHY';

    return {
      checkedAt: new Date().toISOString(),
      verdict,
      summary: { pass, warn, fail },
      network: {
        headBlock,
        specVersion,
        feeMultiplier,
        leaseBlocks,
        gpuProbeCount,
      },
      miner: {
        address,
        freeBalanceFlop,
        inferenceVouchers,
        blockRewardVouchers,
        blockRewards,
        gpuProbe,
        calibration: {
          active: calActive,
          recoveryPending,
          version: capJson?.calibrationVersion ?? null,
          assuranceTier: capJson?.assuranceTier ?? null,
          capGflopsPerSec: totalCap,
          empiricalCapGflopsPerSec:
            capJson?.empiricalCapGflopsPerSec != null ? Number(capJson.empiricalCapGflopsPerSec) : null,
          verifiedJobs: capJson?.verifiedJobs != null ? Number(capJson.verifiedJobs) : null,
          acceptedAt,
          expiresAt,
          remainingBlocks,
          estDaysRemaining,
        },
        reservations: {
          total: slotDetails.length,
          activeLive,
          expiredZombies,
          effectivePerSlotCap: sampledSnapCap,
          slots: slotDetails,
        },
        offerProbe,
      },
      checks,
    };
  } finally {
    if (api) await api.disconnect().catch(() => {});
    else if (provider) await provider.disconnect().catch(() => {});
  }
}
