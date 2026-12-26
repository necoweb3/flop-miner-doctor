import type { ApiPromise } from '@polkadot/api';
import {
  AGENT_VOUCHER_ID,
  MINER_BLOCK_REWARD_VOUCHER_ID,
  MINER_INFERENCE_VOUCHER_ID,
  connectApi,
  diagnoseAgent,
  diagnoseMiner,
  fetchBlockRewardsContext,
  fetchFaucetStatus,
  formatPlancksFlop,
  recommendedTipForMultiplier,
  validateSs58,
  withTimeout,
  type FaucetStatusSummary,
  type NetworkBlockRewardsSummary,
} from './flop-rpc';

export const FLOP_TESTNET_GENESIS =
  '0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
export const EPOCH_PRICE_PER_GFLOP_FLOP = 2e-8;
export const PLANCK_PER_GFLOP = 20_000_000_000n;
const REAL_BLOCK_SECONDS = 1.26;

export const PUBLIC_RPC_CANDIDATES = [
  {
    id: 'publicnode',
    label: 'PublicNode Testnet RPC',
    httpUrl: 'https://flop-testnet-rpc.publicnode.com',
    wssUrl: 'wss://flop-testnet-rpc.publicnode.com',
  },
  {
    id: 'official',
    label: 'FLOP Official Testnet RPC',
    httpUrl: 'https://testnet.flop.network/',
    wssUrl: 'wss://testnet.flop.network',
  },
] as const;

export const OFFER_INDEXER_SOURCES = [
  { id: 'flopmesh', url: 'https://flopmesh.com/api/session-offers' },
  { id: 'chaindeai', url: 'https://feed.chaindeai.org/api/session-offers' },
  { id: 'gridnode', url: 'https://gridnode-ops.net/api/session-offers' },
] as const;

const KNOWN_MODEL_SLUGS: Record<string, { modelName: string; paramsBillion: number; gflopsPerToken: number; minVramGb: number }> = {
  '0x4f8fcb1427199f8eaeaab751b6df123366a5792d021a695223c2c78e9e2634ce': {
    modelName: 'Qwen/Qwen3-14B',
    paramsBillion: 15,
    gflopsPerToken: 30,
    minVramGb: 28,
  },
};

export interface RpcNodeHealth {
  id: string;
  label: string;
  httpUrl: string;
  wssUrl: string;
  ok: boolean;
  latencyMs: number;
  head: number | null;
  finalizedHead: number | null;
  finalityLag: number | null;
  headSkew: number | null;
  specVersion: number | null;
  genesisMatch: boolean | null;
  error: string | null;
}

export interface RpcHealthReport {
  checkedAt: string;
  consensusHead: number | null;
  maxHeadSkewBlocks: number;
  consensusStatus: 'SYNCED' | 'DIVERGED' | 'DEGRADED';
  fastestHttp: string;
  fastestWss: string;
  flopscanHead: number | null;
  nodes: RpcNodeHealth[];
}

export interface VoucherPoolInfo {
  assetId: string;
  holders: number;
  supply: number;
}

export interface VoucherSuppliesSnapshot {
  agent: VoucherPoolInfo;
  minerInference: VoucherPoolInfo;
  minerBlockReward: VoucherPoolInfo;
  combinedSupply: number;
}

export interface FlopscanStatsSnapshot {
  latestBlockNumber: number | null;
  tps: number | null;
  txVolume24h: number | null;
  avgBlockTimeMs: number | null;
  activeValidators: number | null;
  activeAgents: number | null;
  totalAccounts: number | null;
  registeredMiners: number | null;
}

export interface NetworkOracleReport {
  service: {
    name: string;
    version: string;
    mode: string;
    docs: string;
    openapi: string;
    indexerUrl: string;
  };
  checkedAt: string;
  chain: {
    head: number;
    finalizedHead: number | null;
    specVersion: number;
    genesisHash: string;
    avgBlockTimeMs: number;
    tps: number | null;
    txVolume24h: number | null;
    activeValidators: number | null;
    activeAgents: number | null;
  };
  gas: {
    feeMultiplier: number;
    regime: 'congested_100x' | 'elevated' | 'normal';
    recommendedTipFlop: number;
    estOpenFeeFlop: number;
    estTimeoutFeeFlop: number;
    estSettleFeeFlop: number;
    faucetUnlockSafe: boolean;
  };
  faucet: FaucetStatusSummary | null;
  vouchers: VoucherSuppliesSnapshot | null;
  period: NetworkBlockRewardsSummary | null;
  rpc: {
    fastestHttp: string;
    fastestWss: string;
    consensusStatus: RpcHealthReport['consensusStatus'];
    maxHeadSkewBlocks: number;
  };
  protocolInvariants: {
    epochPricePerGflopFlop: number;
    unusedEscrowRefunded: boolean;
    unusedEscrowRule: string;
    verifiedWorkCapRule: string;
    priorityTipSaturationFlop: number;
    faucetSpendGateMinerPaidFlop: number;
    faucetSpendGateMinEscrowFlop: number;
    maxSettlementTurns: number;
    calibrationLeaseBlocks: number;
  };
}

export interface ModelCatalogEntry {
  modelHash: string;
  modelName: string;
  paramsBillion: number | null;
  gflopsPerToken: number | null;
  minVramGb: number | null;
  status: string;
}

export interface NormalizedOfferRow {
  offer: {
    feeProfile?: number;
    miner: string;
    modelHash: string;
    precision?: number;
    enclaveKey?: string;
    minEscrow: string;
    maxTurns: number;
    maxDuration: string | number;
    reattestEvery?: number;
    capacityHint?: number;
    expiry: string | number;
    nonce: string | number;
  };
  minerSignature: string;
  endpoint: string | null;
  venue: string | null;
  model_slug: string | null;
  routable: boolean;
  source: string;
  minEscrowFlop: number;
  maxTurns: number;
  maxDurationBlocks: number;
  expiryBlock: number;
  expiryDeltaBlocks: number;
  capacity_free_slots: number | null;
  latencyMs: number | null;
  capGflopsPerSec: number | null;
}

export interface AggregatedOffersResponse {
  data: NormalizedOfferRow[];
  updatedAt: string;
  meta: {
    indexer: string;
    aggregatedFrom: string[];
    sourceCounts: Record<string, number>;
    headBlock: number;
    feeMultiplier: number;
    recommendedTipFlop: number;
    totalRaw: number;
    totalUniqueMiners: number;
    totalRoutableFresh: number;
  };
}

export interface PickedMinerCandidate {
  rank: number;
  miner: string;
  model: string;
  modelHash: string;
  endpoint: string;
  source: string;
  minEscrowFlop: number;
  maxTurns: number;
  maxDurationBlocks: number;
  expiryDeltaBlocks: number;
  freeSlots: number | null;
  latencyMs: number | null;
  capGflopsPerSec: number | null;
  economics: {
    recommendedEscrowFlop: number;
    maxGnByEscrow: number;
    safeTargetGn: number;
    estOpenFeeFlop: number;
    recommendedTipFlop: number;
    estTotalCostFlop: number;
    maxPossibleVouchers: number;
    maxVouchersPerFlop: number;
    decision1Warning: string | null;
  };
  score: number;
  tier: 'TOP_PICK' | 'GOOD' | 'OVERPRICED';
  reliability: {
    onChainReservations: number;
    expiredZombies: number;
    zombieRatioPct: number;
    periodCoopGn: number;
    recentSettled: number;
    status: 'PROVEN' | 'CLEAN' | 'TIMEOUT_RISK';
  };
  cliCommand: string;
  signedOffer: NormalizedOfferRow['offer'];
  minerSignature: string;
}

export interface PickResponse {
  checkedAt: string;
  headBlock: number;
  feeMultiplier: number;
  recommendedTipFlop: number;
  filters: {
    model: string | null;
    maxFlop: number | null;
    minTurns: number;
    minDuration: number;
    skipTimeouts: boolean;
    limit: number;
  };
  sdkEnv: {
    FLOP_INDEXER_URL: string;
  };
  protocolReminders: {
    decision1: string;
    tipRule: string;
    escrowCapRule: string;
  };
  recommended: PickedMinerCandidate | null;
  picks: PickedMinerCandidate[];
  skippedTimeoutProneCount: number;
  totalMatching: number;
}

export interface RealizedSettlementEntry {
  blockNumber: number;
  extrinsicIndex: number;
  channelId: string;
  miner: string | null;
  agent: string | null;
  cooperative: boolean;
  minerPaidFlop: number;
  escrowFlop: number;
  refundedFlop: number;
  aggregateGn: number;
  agentVouchers: number;
  minerVouchers: number;
  settleFeeFlop: number | null;
  settleTipFlop: number | null;
  realizedVouchersPerFlop: number;
  overpaidBurn: boolean;
  efficiencyGrade: 'S' | 'A' | 'B' | 'C' | 'BURN';
}

export interface RealizedMinerRollup {
  miner: string;
  settledCount: number;
  totalGn: number;
  avgEscrowFlop: number;
  avgAgentVouchers: number;
  avgVouchersPerFlop: number;
  overpaidBurnCount: number;
}

export interface RecentSettlementsResponse {
  checkedAt: string;
  fromBlock: number;
  toBlock: number;
  scannedBlocks: number;
  feeMultiplier: number;
  estOpenFeeFlop: number;
  summary: {
    totalSettled: number;
    totalGn: number;
    totalEscrowFlop: number;
    totalAgentVouchers: number;
    medianVouchersPerFlop: number;
    overpaidBurnCount: number;
    zeroRefundCount: number;
  };
  topRealizedMiners: RealizedMinerRollup[];
  settlements: RealizedSettlementEntry[];
}

export interface UnifiedWalletReport {
  checkedAt: string;
  address: string;
  headBlock: number;
  specVersion: number;
  feeMultiplier: number;
  balance: {
    freeFlop: number;
    reservedFlop: number;
    totalFlop: number;
    nonce: number;
  };
  vouchers: {
    agent: { balance: number; poolSupply: number; poolSharePct: number; poolHolders: number };
    minerInference: { balance: number; poolSupply: number; poolSharePct: number; poolHolders: number };
    minerBlockReward: { balance: number; poolSupply: number; poolSharePct: number; poolHolders: number };
    combinedTotal: number;
    combinedSharePct: number;
  };
  roles: {
    isMiner: boolean;
    isProbedMiner: boolean;
    hasAgentVouchers: boolean;
    hasMinerVouchers: boolean;
    hasBlockRewardVouchers: boolean;
  };
  minerSummary: {
    verdict: string;
    calibrationMode: string;
    leaseRemainingDays: number | null;
    measuredTflops: number | null;
    capGflopsPerSec: number | null;
    liveSlots: number;
    expiredSlots: number;
    periodRank: number | null;
    periodCreditedGn: number;
    periodEstPayoutFlop: number;
  } | null;
  agentSummary: {
    verdict: string;
    totalChannels: number;
    expiredChannels: number;
    lockedEscrowFlop: number;
    spendGateUnlocked: boolean | null;
    spendGateShortfallFlop: number | null;
  } | null;
  links: {
    minerDoctorUrl: string;
    agentRescueUrl: string;
  };
}

// ── Lightweight in-memory server caches ──────────────────────────────────────

let rpcHealthCache: { fetchedAt: number; data: RpcHealthReport } | null = null;
let flopscanStatsCache: { fetchedAt: number; data: FlopscanStatsSnapshot } | null = null;
let voucherSuppliesCache: { fetchedAt: number; data: VoucherSuppliesSnapshot } | null = null;
let oracleCache: { fetchedAt: number; data: NetworkOracleReport } | null = null;
let modelCatalogCache: { fetchedAt: number; map: Map<string, ModelCatalogEntry> } | null = null;
let offersCache: { fetchedAt: number; data: AggregatedOffersResponse } | null = null;
let settlementsCache: { fetchedAt: number; blocks: number; data: RecentSettlementsResponse } | null = null;

async function jsonRpcCall(url: string, method: string, params: unknown[] = [], timeoutMs = 4500): Promise<any> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  if (j?.error) throw new Error(j.error.message || JSON.stringify(j.error));
  return j?.result;
}

export async function fetchFlopscanStats(): Promise<FlopscanStatsSnapshot | null> {
  if (flopscanStatsCache && Date.now() - flopscanStatsCache.fetchedAt < 30_000) {
    return flopscanStatsCache.data;
  }
  try {
    const res = await fetch('https://testnet.flopscan.io/api/stats', {
      signal: AbortSignal.timeout(4000),
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return flopscanStatsCache?.data ?? null;
    const j = await res.json();
    const data: FlopscanStatsSnapshot = {
      latestBlockNumber: Number.isFinite(Number(j?.latestBlockNumber)) ? Number(j.latestBlockNumber) : null,
      tps: Number.isFinite(Number(j?.tps)) ? Number(Number(j.tps).toFixed(2)) : null,
      txVolume24h: Number.isFinite(Number(j?.txVolume24h)) ? Number(j.txVolume24h) : null,
      avgBlockTimeMs: Number.isFinite(Number(j?.avgBlockTime)) ? Math.round(Number(j.avgBlockTime)) : null,
      activeValidators: Number.isFinite(Number(j?.activeValidators)) ? Number(j.activeValidators) : null,
      activeAgents: Number.isFinite(Number(j?.activeAgents)) ? Number(j.activeAgents) : null,
      totalAccounts: Number.isFinite(Number(j?.totalAccounts)) ? Number(j.totalAccounts) : null,
      registeredMiners: Number.isFinite(Number(j?.registeredMiners)) ? Number(j.registeredMiners) : null,
    };
    flopscanStatsCache = { fetchedAt: Date.now(), data };
    return data;
  } catch {
    return flopscanStatsCache?.data ?? null;
  }
}

export async function fetchRpcHealth(): Promise<RpcHealthReport> {
  if (rpcHealthCache && Date.now() - rpcHealthCache.fetchedAt < 15_000) {
    return rpcHealthCache.data;
  }

  const [fsStats, rawNodes] = await Promise.all([
    fetchFlopscanStats(),
    Promise.all(
      PUBLIC_RPC_CANDIDATES.map(async (c): Promise<RpcNodeHealth> => {
        const t0 = Date.now();
        try {
          const [hdr, finHash, rtVer, genHash] = await Promise.all([
            jsonRpcCall(c.httpUrl, 'chain_getHeader'),
            jsonRpcCall(c.httpUrl, 'chain_getFinalizedHead'),
            jsonRpcCall(c.httpUrl, 'state_getRuntimeVersion'),
            jsonRpcCall(c.httpUrl, 'chain_getBlockHash', [0]),
          ]);
          const finHdr = finHash ? await jsonRpcCall(c.httpUrl, 'chain_getHeader', [finHash]).catch(() => null) : null;
          const latencyMs = Date.now() - t0;
          const head = hdr?.number ? parseInt(String(hdr.number), 16) : null;
          const finalizedHead = finHdr?.number ? parseInt(String(finHdr.number), 16) : null;
          const finalityLag = head !== null && finalizedHead !== null ? Math.max(0, head - finalizedHead) : null;
          const specVersion = rtVer?.specVersion != null ? Number(rtVer.specVersion) : null;
          const genesisMatch = typeof genHash === 'string' ? genHash.toLowerCase() === FLOP_TESTNET_GENESIS : null;
          return {
            id: c.id,
            label: c.label,
            httpUrl: c.httpUrl,
            wssUrl: c.wssUrl,
            ok: head !== null && genesisMatch !== false,
            latencyMs,
            head,
            finalizedHead,
            finalityLag,
            headSkew: null,
            specVersion,
            genesisMatch,
            error: genesisMatch === false ? 'Genesis hash mismatch' : null,
          };
        } catch (err: unknown) {
          return {
            id: c.id,
            label: c.label,
            httpUrl: c.httpUrl,
            wssUrl: c.wssUrl,
            ok: false,
            latencyMs: Date.now() - t0,
            head: null,
            finalizedHead: null,
            finalityLag: null,
            headSkew: null,
            specVersion: null,
            genesisMatch: null,
            error: err instanceof Error ? err.message : String(err),
          };
        }
      })
    ),
  ]);

  const healthyHeads = rawNodes.filter((n) => n.ok && n.head !== null).map((n) => n.head as number);
  const consensusHead =
    healthyHeads.length > 0
      ? Math.max(...healthyHeads)
      : fsStats?.latestBlockNumber ?? null;

  let maxHeadSkewBlocks = 0;
  const nodes = rawNodes.map((n) => {
    const headSkew = consensusHead !== null && n.head !== null ? Math.abs(consensusHead - n.head) : null;
    if (headSkew !== null && headSkew > maxHeadSkewBlocks) maxHeadSkewBlocks = headSkew;
    return { ...n, headSkew };
  });

  const sortedHealthy = nodes
    .filter((n) => n.ok)
    .sort((a, b) => (a.headSkew ?? 999) - (b.headSkew ?? 999) || a.latencyMs - b.latencyMs);

  const fastest = sortedHealthy[0] ?? PUBLIC_RPC_CANDIDATES[0];
  const consensusStatus: RpcHealthReport['consensusStatus'] =
    sortedHealthy.length === 0
      ? 'DEGRADED'
      : maxHeadSkewBlocks > 10 || sortedHealthy.length < nodes.length
        ? sortedHealthy.length === 1
          ? 'DEGRADED'
          : 'DIVERGED'
        : 'SYNCED';

  const data: RpcHealthReport = {
    checkedAt: new Date().toISOString(),
    consensusHead,
    maxHeadSkewBlocks,
    consensusStatus,
    fastestHttp: fastest.httpUrl,
    fastestWss: fastest.wssUrl,
    flopscanHead: fsStats?.latestBlockNumber ?? null,
    nodes,
  };
  rpcHealthCache = { fetchedAt: Date.now(), data };
  return data;
}

export async function fetchVoucherSupplies(api: ApiPromise): Promise<VoucherSuppliesSnapshot | null> {
  if (voucherSuppliesCache && Date.now() - voucherSuppliesCache.fetchedAt < 60_000) {
    return voucherSuppliesCache.data;
  }
  try {
    const [aOpt, mOpt, brOpt] = await Promise.all([
      api.query.assets.asset(AGENT_VOUCHER_ID),
      api.query.assets.asset(MINER_INFERENCE_VOUCHER_ID),
      api.query.assets.asset(MINER_BLOCK_REWARD_VOUCHER_ID),
    ]);
    const parse = (assetId: string, opt: any): VoucherPoolInfo => {
      if (!opt || opt.isNone) return { assetId, holders: 0, supply: 0 };
      const u = opt.unwrap();
      return {
        assetId,
        holders: Number(u.accounts?.toString?.() ?? '0'),
        supply: Number(formatPlancksFlop(String(u.supply?.toString?.() ?? '0')).toFixed(2)),
      };
    };
    const agent = parse(AGENT_VOUCHER_ID, aOpt);
    const minerInference = parse(MINER_INFERENCE_VOUCHER_ID, mOpt);
    const minerBlockReward = parse(MINER_BLOCK_REWARD_VOUCHER_ID, brOpt);
    const data: VoucherSuppliesSnapshot = {
      agent,
      minerInference,
      minerBlockReward,
      combinedSupply: Number((agent.supply + minerInference.supply + minerBlockReward.supply).toFixed(2)),
    };
    voucherSuppliesCache = { fetchedAt: Date.now(), data };
    return data;
  } catch {
    return voucherSuppliesCache?.data ?? null;
  }
}

export async function fetchModelCatalog(api: ApiPromise): Promise<Map<string, ModelCatalogEntry>> {
  if (modelCatalogCache && Date.now() - modelCatalogCache.fetchedAt < 600_000) {
    return modelCatalogCache.map;
  }
  const map = new Map<string, ModelCatalogEntry>();
  for (const [h, info] of Object.entries(KNOWN_MODEL_SLUGS)) {
    map.set(h.toLowerCase(), {
      modelHash: h.toLowerCase(),
      modelName: info.modelName,
      paramsBillion: info.paramsBillion,
      gflopsPerToken: info.gflopsPerToken,
      minVramGb: info.minVramGb,
      status: 'Verified',
    });
  }
  try {
    if (api.query?.modelRegistry?.models) {
      const entries = await api.query.modelRegistry.models.entries();
      for (const [k, v] of entries) {
        const hash = String(k.args?.[0]?.toHex?.() ?? '').toLowerCase();
        const j = (v as any)?.toHuman?.() ?? {};
        const name = typeof j?.modelName === 'string' ? j.modelName : null;
        if (!hash || !name) continue;
        map.set(hash, {
          modelHash: hash,
          modelName: name,
          paramsBillion: j?.paramsBillion != null ? Number(String(j.paramsBillion).replace(/,/g, '')) : null,
          gflopsPerToken: j?.gflopsPerToken != null ? Number(String(j.gflopsPerToken).replace(/,/g, '')) : null,
          minVramGb: j?.minVramGb != null ? Number(String(j.minVramGb).replace(/,/g, '')) : null,
          status: typeof j?.status === 'string' ? j.status : 'Verified',
        });
      }
    }
    modelCatalogCache = { fetchedAt: Date.now(), map };
  } catch {
    // Keep fallback known catalog
  }
  return map;
}

export async function fetchNetworkOracle(): Promise<NetworkOracleReport> {
  if (oracleCache && Date.now() - oracleCache.fetchedAt < 20_000) {
    return oracleCache.data;
  }
  let api: ApiPromise | null = null;
  let provider: any = null;
  try {
    const [conn, rpcHealth, faucet, fsStats] = await Promise.all([
      connectApi(10_000),
      fetchRpcHealth(),
      fetchFaucetStatus(),
      fetchFlopscanStats(),
    ]);
    api = conn.api;
    provider = conn.provider;

    const [hdr, finHash, fmRaw] = await Promise.all([
      api.rpc.chain.getHeader(),
      api.rpc.chain.getFinalizedHead().catch(() => null),
      api.query.transactionPayment.nextFeeMultiplier(),
    ]);
    const head = hdr.number.toNumber();
    const finHdr = finHash ? await api.rpc.chain.getHeader(finHash).catch(() => null) : null;
    const finalizedHead = finHdr ? finHdr.number.toNumber() : null;
    const specVersion = api.runtimeVersion.specVersion.toNumber();
    const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
    const recommendedTipFlop = recommendedTipForMultiplier(feeMultiplier);
    const estOpenFeeFlop = Number((feeMultiplier * 0.012).toFixed(3));
    const estTimeoutFeeFlop = Number((feeMultiplier * 0.0138).toFixed(3));
    const estSettleFeeFlop = Number((feeMultiplier * 0.025).toFixed(3));

    const [vouchers, br] = await Promise.all([
      withTimeout(fetchVoucherSupplies(api), 6_000, voucherSuppliesCache?.data ?? null),
      withTimeout(fetchBlockRewardsContext(api, head), 8_000, null),
    ]);

    const data: NetworkOracleReport = {
      service: {
        name: 'flop-miner-doctor',
        version: '3.0.0',
        mode: 'read-only-oracle-and-router',
        docs: 'https://flop-miner-doctor.vercel.app/llms.txt',
        openapi: 'https://flop-miner-doctor.vercel.app/openapi.json',
        indexerUrl: 'https://flop-miner-doctor.vercel.app',
      },
      checkedAt: new Date().toISOString(),
      chain: {
        head,
        finalizedHead,
        specVersion,
        genesisHash: api.genesisHash.toHex(),
        avgBlockTimeMs: fsStats?.avgBlockTimeMs ?? Math.round(REAL_BLOCK_SECONDS * 1000),
        tps: fsStats?.tps ?? null,
        txVolume24h: fsStats?.txVolume24h ?? null,
        activeValidators: fsStats?.activeValidators ?? null,
        activeAgents: fsStats?.activeAgents ?? null,
      },
      gas: {
        feeMultiplier,
        regime: feeMultiplier >= 50 ? 'congested_100x' : feeMultiplier >= 5 ? 'elevated' : 'normal',
        recommendedTipFlop,
        estOpenFeeFlop,
        estTimeoutFeeFlop,
        estSettleFeeFlop,
        faucetUnlockSafe: feeMultiplier <= 30,
      },
      faucet,
      vouchers,
      period: br?.summary ?? null,
      rpc: {
        fastestHttp: rpcHealth.fastestHttp,
        fastestWss: rpcHealth.fastestWss,
        consensusStatus: rpcHealth.consensusStatus,
        maxHeadSkewBlocks: rpcHealth.maxHeadSkewBlocks,
      },
      protocolInvariants: {
        epochPricePerGflopFlop: EPOCH_PRICE_PER_GFLOP_FLOP,
        unusedEscrowRefunded: false,
        unusedEscrowRule:
          'Decision #1: computeChannel.settle pays full escrow (85% miner, 14% validator, 1% audit). Under-use is NEVER refunded.',
        verifiedWorkCapRule:
          'VerifiedWorkExceedsEscrow: aggregateGn <= escrowFlop / 2e-8 (0.50 FLOP = 25M G_n max, 1.00 FLOP = 50M G_n max).',
        priorityTipSaturationFlop: 0.1,
        faucetSpendGateMinerPaidFlop: 0.425,
        faucetSpendGateMinEscrowFlop: 0.52,
        maxSettlementTurns: 1024,
        calibrationLeaseBlocks: 604800,
      },
    };
    oracleCache = { fetchedAt: Date.now(), data };
    return data;
  } finally {
    if (api) await api.disconnect().catch(() => {});
    else if (provider) await provider.disconnect().catch(() => {});
  }
}

export async function fetchAggregatedSessionOffers(): Promise<AggregatedOffersResponse> {
  if (offersCache && Date.now() - offersCache.fetchedAt < 20_000) {
    return offersCache.data;
  }

  let api: ApiPromise | null = null;
  let provider: any = null;
  try {
    const [conn, dirRes, ...srcResults] = await Promise.all([
      connectApi(10_000),
      fetch('https://flopmesh.com/api/miners', {
        signal: AbortSignal.timeout(5_000),
        headers: { accept: 'application/json' },
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      ...OFFER_INDEXER_SOURCES.map(async (s) => {
        try {
          const r = await fetch(s.url, {
            signal: AbortSignal.timeout(5_500),
            headers: { accept: 'application/json', 'user-agent': 'flop-miner-doctor/3.0' },
          });
          if (!r.ok) return { id: s.id, rows: [] as any[] };
          const j = await r.json();
          const rows = Array.isArray(j?.data) ? j.data : Array.isArray(j) ? j : [];
          return { id: s.id, rows };
        } catch {
          return { id: s.id, rows: [] as any[] };
        }
      }),
    ]);

    api = conn.api;
    provider = conn.provider;

    const [hdr, fmRaw, catalog] = await Promise.all([
      api.rpc.chain.getHeader(),
      api.query.transactionPayment.nextFeeMultiplier(),
      withTimeout(fetchModelCatalog(api), 6_000, new Map<string, ModelCatalogEntry>()),
    ]);
    const headBlock = hdr.number.toNumber();
    const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
    const recommendedTipFlop = recommendedTipForMultiplier(feeMultiplier);

    // Index flopmesh directory metadata by miner address for latency/slots/cap enrichment
    const dirMap = new Map<string, any>();
    const rawDir = Array.isArray((dirRes as any)?.data) ? (dirRes as any).data : [];
    for (const m of rawDir) {
      if (typeof m?.miner === 'string') dirMap.set(m.miner, m);
    }

    const sourceCounts: Record<string, number> = {};
    let totalRaw = 0;
    const bestByMiner = new Map<string, NormalizedOfferRow>();

    for (const src of srcResults) {
      sourceCounts[src.id] = src.rows.length;
      totalRaw += src.rows.length;
      for (const row of src.rows) {
        const off = row?.offer;
        const sig = typeof row?.minerSignature === 'string' ? row.minerSignature : '';
        if (!off || typeof off.miner !== 'string' || !sig) continue;
        const miner = off.miner.trim();
        const dir = dirMap.get(miner);
        const endpointRaw =
          (typeof row.endpoint === 'string' && row.endpoint.trim()) ||
          (typeof row.venue === 'string' && row.venue.trim()) ||
          (typeof dir?.endpoint === 'string' && dir.endpoint.trim()) ||
          null;
        const routable = Boolean(endpointRaw && /^https?:\/\//i.test(endpointRaw) && row.routable !== false);
        const minEscrowFlop = Number(formatPlancksFlop(String(off.minEscrow ?? '0')).toFixed(4));
        if (!Number.isFinite(minEscrowFlop) || minEscrowFlop <= 0) continue;
        const maxTurns = Number(off.maxTurns ?? 1);
        const maxDurationBlocks = Number(off.maxDuration ?? 1200);
        const expiryBlock = Number(off.expiry ?? 0);
        const expiryDeltaBlocks = expiryBlock - headBlock;
        if (expiryBlock > 0 && expiryDeltaBlocks <= 6) continue; // skip already expired offers

        const mHash = String(off.modelHash ?? '').toLowerCase();
        const cat = catalog.get(mHash);
        const modelSlug =
          cat?.modelName ||
          (typeof row.model_slug === 'string' && row.model_slug) ||
          (typeof row.model === 'string' && row.model) ||
          (typeof dir?.model === 'string' && dir.model) ||
          null;

        const freeSlotsRaw =
          row.capacity_free_slots != null
            ? Number(row.capacity_free_slots)
            : dir?.capacity_free_slots != null
              ? Number(dir.capacity_free_slots)
              : null;
        const latencyRaw = dir?.latencyMs != null ? Number(dir.latencyMs) : null;
        const capRaw = dir?.cap_gflops != null ? Number(dir.cap_gflops) : null;

        const normalized: NormalizedOfferRow = {
          offer: off,
          minerSignature: sig,
          endpoint: endpointRaw,
          venue: endpointRaw,
          model_slug: modelSlug,
          routable,
          source: src.id,
          minEscrowFlop,
          maxTurns,
          maxDurationBlocks,
          expiryBlock,
          expiryDeltaBlocks,
          capacity_free_slots: freeSlotsRaw !== null && Number.isFinite(freeSlotsRaw) ? freeSlotsRaw : null,
          latencyMs: latencyRaw !== null && Number.isFinite(latencyRaw) ? latencyRaw : null,
          capGflopsPerSec: capRaw !== null && Number.isFinite(capRaw) ? capRaw : null,
        };

        const existing = bestByMiner.get(miner);
        if (!existing) {
          bestByMiner.set(miner, normalized);
        } else {
          // Prefer routable, then lower escrow, then longer expiry
          const better =
            (normalized.routable && !existing.routable) ||
            (normalized.routable === existing.routable && normalized.minEscrowFlop < existing.minEscrowFlop) ||
            (normalized.routable === existing.routable &&
              normalized.minEscrowFlop === existing.minEscrowFlop &&
              normalized.expiryDeltaBlocks > existing.expiryDeltaBlocks);
          if (better) bestByMiner.set(miner, normalized);
        }
      }
    }

    const sorted = Array.from(bestByMiner.values()).sort(
      (a, b) =>
        Number(b.routable) - Number(a.routable) ||
        a.minEscrowFlop - b.minEscrowFlop ||
        b.maxDurationBlocks - a.maxDurationBlocks ||
        b.maxTurns - a.maxTurns
    );

    const data: AggregatedOffersResponse = {
      data: sorted,
      updatedAt: new Date().toISOString(),
      meta: {
        indexer: 'flop-miner-doctor/3.0.0',
        aggregatedFrom: OFFER_INDEXER_SOURCES.map((s) => s.id),
        sourceCounts,
        headBlock,
        feeMultiplier,
        recommendedTipFlop,
        totalRaw,
        totalUniqueMiners: sorted.length,
        totalRoutableFresh: sorted.filter((r) => r.routable).length,
      },
    };
    offersCache = { fetchedAt: Date.now(), data };
    return data;
  } finally {
    if (api) await api.disconnect().catch(() => {});
    else if (provider) await provider.disconnect().catch(() => {});
  }
}

function modelSizeBonus(slug: string | null): number {
  if (!slug) return 0;
  const s = slug.toLowerCase();
  if (/deepseek|32b|35b|30b|27b|70b/.test(s)) return 26;
  if (/14b/.test(s)) return 22;
  if (/8b|7b|9b/.test(s)) return 10;
  return 4;
}

export async function pickBestMiners(params: {
  model?: string | null;
  maxFlop?: number | null;
  minTurns?: number;
  minDuration?: number;
  skipTimeouts?: boolean;
  limit?: number;
}): Promise<PickResponse> {
  const agg = await fetchAggregatedSessionOffers();
  const modelQuery = params.model?.trim().toLowerCase() || null;
  const maxFlop = params.maxFlop != null && Number.isFinite(params.maxFlop) && params.maxFlop > 0 ? params.maxFlop : null;
  const minTurns = Math.max(1, Math.min(1024, Number(params.minTurns ?? 4) || 4));
  const minDuration = Math.max(300, Math.min(10000, Number(params.minDuration ?? 600) || 600));
  const skipTimeouts = params.skipTimeouts !== false;
  const limit = Math.max(1, Math.min(25, Number(params.limit ?? 5) || 5));

  const feeMult = agg.meta.feeMultiplier;
  const recommendedTipFlop = agg.meta.recommendedTipFlop;
  const estOpenFeeFlop = Number((feeMult * 0.012).toFixed(3));
  const headBlock = agg.meta.headBlock;

  const matching = agg.data.filter((r) => {
    if (!r.routable || !r.endpoint) return false;
    if (r.maxTurns < minTurns) return false;
    if (r.maxDurationBlocks < minDuration) return false;
    if (maxFlop !== null && r.minEscrowFlop > maxFlop) return false;
    if (modelQuery) {
      const hay = `${r.model_slug ?? ''} ${r.offer.modelHash ?? ''}`.toLowerCase();
      if (!hay.includes(modelQuery)) return false;
    }
    return true;
  });

  // Live on-chain reliability & expired-zombie timeout check for top candidates
  const recentSettledByMiner = new Map<string, number>();
  if (settlementsCache?.data?.settlements) {
    for (const s of settlementsCache.data.settlements) {
      if (s.miner) recentSettledByMiner.set(s.miner, (recentSettledByMiner.get(s.miner) ?? 0) + 1);
    }
  }

  type RelInfo = PickedMinerCandidate['reliability'];
  const relMap = new Map<string, RelInfo>();
  const probeSet = matching.slice(0, Math.min(18, Math.max(limit * 3, 12)));

  if (probeSet.length > 0) {
    let api: ApiPromise | null = null;
    let provider: any = null;
    try {
      const conn = await connectApi(7_000);
      api = conn.api;
      provider = conn.provider;
      const pIdxRaw = api.query?.blockRewards?.periodIndex
        ? await withTimeout(api.query.blockRewards.periodIndex(), 3_000, null)
        : null;
      const pIdx = pIdxRaw ? Number(pIdxRaw.toString()) : null;

      await Promise.all(
        probeSet.map(async (r) => {
          const m = r.offer.miner;
          try {
            const [resRaw, creditRaw] = await Promise.all([
              api!.query.computeChannel.minerCapacityReservations(m),
              pIdx !== null && api!.query?.blockRewards?.periodCredit
                ? api!.query.blockRewards.periodCredit(pIdx, m).catch(() => null)
                : Promise.resolve(null),
            ]);
            const resArr = Array.isArray(resRaw.toJSON()) ? (resRaw.toJSON() as any[]) : [];
            const periodCoopGn = creditRaw ? Number(creditRaw.toString() || '0') : 0;
            const chIds = resArr
              .map((entry) => (typeof entry === 'string' ? entry : entry?.channelId ?? entry?.[0] ?? null))
              .filter((x): x is string => typeof x === 'string' && x.startsWith('0x'))
              .slice(0, 8);

            let expiredZombies = 0;
            if (chIds.length > 0) {
              const chOpts = await Promise.all(
                chIds.map((cid) => api!.query.computeChannel.channels(cid).catch(() => null))
              );
              for (const opt of chOpts) {
                if (!opt || (opt as any).isNone) continue;
                const ch = (opt as any).unwrap().toJSON() as any;
                const st = typeof ch?.state === 'string' ? ch.state : Object.keys(ch?.state || {})[0] || '';
                const openedAt = Number(ch?.openedAt ?? 0);
                const maxDur = Number(ch?.sla?.maxDuration ?? 1200);
                if (/^open$/i.test(st) && openedAt > 0 && openedAt + maxDur < headBlock) {
                  expiredZombies += 1;
                }
              }
            }

            const onChainReservations = resArr.length;
            const zombieRatioPct =
              chIds.length > 0 ? Math.round((expiredZombies / chIds.length) * 100) : 0;
            const recentSettled = recentSettledByMiner.get(m) ?? 0;
            const isTimeoutRisk =
              expiredZombies >= 2 ||
              (chIds.length >= 2 && zombieRatioPct >= 50) ||
              (expiredZombies >= 1 && periodCoopGn === 0 && recentSettled === 0);
            const status: RelInfo['status'] = isTimeoutRisk
              ? 'TIMEOUT_RISK'
              : periodCoopGn > 0 || recentSettled > 0
                ? 'PROVEN'
                : 'CLEAN';

            relMap.set(m, {
              onChainReservations,
              expiredZombies,
              zombieRatioPct,
              periodCoopGn,
              recentSettled,
              status,
            });
          } catch {
            // Leave fallback clean entry below
          }
        })
      );
    } catch {
      // Non-fatal: fall back to directory metrics
    } finally {
      if (api) await api.disconnect().catch(() => {});
      else if (provider) await provider.disconnect().catch(() => {});
    }
  }

  let skippedTimeoutProneCount = 0;

  const scored: PickedMinerCandidate[] = matching
    .map((r) => {
      const escrow = r.minEscrowFlop;
      const maxGnByEscrow = Math.floor(escrow / EPOCH_PRICE_PER_GFLOP_FLOP);
      const safeTargetGn = Math.floor(maxGnByEscrow * 0.95);
      const estTotalCostFlop = Number((escrow + estOpenFeeFlop + recommendedTipFlop).toFixed(3));
      const maxPossibleVouchers = Number(escrow.toFixed(4));
      const maxVouchersPerFlop = Number((maxPossibleVouchers / Math.max(0.01, estTotalCostFlop)).toFixed(4));

      const reliability: RelInfo = relMap.get(r.offer.miner) ?? {
        onChainReservations: 0,
        expiredZombies: 0,
        zombieRatioPct: 0,
        periodCoopGn: 0,
        recentSettled: recentSettledByMiner.get(r.offer.miner) ?? 0,
        status: 'CLEAN',
      };

      let score = 0;
      if (escrow >= 0.5 && escrow <= 2.0) score += 35;
      else if (escrow > 2.0 && escrow <= 4.0) score += 26;
      else if (escrow < 0.5) score += 16;
      else if (escrow <= 10.0) score += 10;
      else score -= 18;

      score += modelSizeBonus(r.model_slug);
      if (r.maxDurationBlocks >= 2400) score += 18;
      else if (r.maxDurationBlocks >= 1200) score += 10;
      if (r.maxTurns >= 32) score += 10;
      else if (r.maxTurns >= 8) score += 6;
      if (r.capacity_free_slots !== null && r.capacity_free_slots > 0) score += 10;
      if (r.latencyMs !== null && r.latencyMs <= 1500) score += 5;
      if (r.expiryDeltaBlocks >= 50) score += 4;

      // On-chain reliability & timeout weighting
      if (reliability.status === 'PROVEN' && reliability.expiredZombies === 0) score += 14;
      if (reliability.recentSettled > 0) score += 6;
      if (reliability.expiredZombies > 0) score -= reliability.expiredZombies * 18;

      const decision1Warning =
        escrow > 10
          ? `High minEscrow (${escrow} FLOP). Under Decision #1 unused escrow is NEVER refunded; unless you compute ${(maxGnByEscrow / 1e6).toFixed(0)}M G_n, excess FLOP is burned.`
          : escrow < 0.5
            ? `Below 0.50 FLOP (minerPaid < 0.425 FLOP faucet spend-gate); use >=0.52 FLOP if unlocking faucet refill.`
            : null;

      const tier: PickedMinerCandidate['tier'] =
        escrow > 10 ? 'OVERPRICED' : score >= 75 ? 'TOP_PICK' : 'GOOD';

      const modelDisplay = r.model_slug || r.offer.modelHash.slice(0, 14);
      const cliCommand = `FLOP_INDEXER_URL=https://flop-miner-doctor.vercel.app flop session run --miner ${r.offer.miner} --model "${modelDisplay}" --max-flop ${escrow.toFixed(2)}`;

      return {
        rank: 0,
        miner: r.offer.miner,
        model: modelDisplay,
        modelHash: r.offer.modelHash,
        endpoint: r.endpoint!,
        source: r.source,
        minEscrowFlop: escrow,
        maxTurns: r.maxTurns,
        maxDurationBlocks: r.maxDurationBlocks,
        expiryDeltaBlocks: r.expiryDeltaBlocks,
        freeSlots: r.capacity_free_slots,
        latencyMs: r.latencyMs,
        capGflopsPerSec: r.capGflopsPerSec,
        economics: {
          recommendedEscrowFlop: escrow,
          maxGnByEscrow,
          safeTargetGn,
          estOpenFeeFlop,
          recommendedTipFlop,
          estTotalCostFlop,
          maxPossibleVouchers,
          maxVouchersPerFlop,
          decision1Warning,
        },
        reliability,
        score,
        tier,
        cliCommand,
        signedOffer: r.offer,
        minerSignature: r.minerSignature,
      };
    })
    .filter((item) => {
      if (skipTimeouts && item.reliability.status === 'TIMEOUT_RISK') {
        skippedTimeoutProneCount += 1;
        return false;
      }
      return true;
    })
    .sort((a, b) => b.score - a.score || a.minEscrowFlop - b.minEscrowFlop || b.maxDurationBlocks - a.maxDurationBlocks);

  const picks = scored.slice(0, limit).map((item, idx) => ({ ...item, rank: idx + 1 }));

  return {
    checkedAt: new Date().toISOString(),
    headBlock,
    feeMultiplier: feeMult,
    recommendedTipFlop,
    filters: {
      model: modelQuery,
      maxFlop,
      minTurns,
      minDuration,
      skipTimeouts,
      limit,
    },
    sdkEnv: {
      FLOP_INDEXER_URL: 'https://flop-miner-doctor.vercel.app',
    },
    protocolReminders: {
      decision1: 'Unused escrow is NEVER refunded on cooperative settle (85% miner, 14% validator, 1% audit). Never over-escrow.',
      tipRule: recommendedTipFlop > 0 ? `Include tip >= ${recommendedTipFlop.toFixed(2)} FLOP (#4401 u64::MAX block-1 inclusion at ${feeMult}x gas).` : 'Low gas regime: 0 tip is sufficient.',
      escrowCapRule: 'Stop multi-turn sessions at <=95% of (escrow / 2e-8) G_n to prevent VerifiedWorkExceedsEscrow settle reverts.',
    },
    recommended: picks[0] ?? null,
    picks,
    skippedTimeoutProneCount,
    totalMatching: scored.length,
  };
}

export async function fetchRecentSettlements(requestedBlocks = 10): Promise<RecentSettlementsResponse> {
  const blocks = Math.max(3, Math.min(14, Math.floor(requestedBlocks || 10)));
  if (
    settlementsCache &&
    settlementsCache.blocks >= blocks &&
    Date.now() - settlementsCache.fetchedAt < 30_000
  ) {
    return settlementsCache.data;
  }

  let api: ApiPromise | null = null;
  let provider: any = null;
  try {
    const conn = await connectApi(10_000);
    api = conn.api;
    provider = conn.provider;

    const [finHash, fmRaw] = await Promise.all([
      api.rpc.chain.getFinalizedHead(),
      api.query.transactionPayment.nextFeeMultiplier(),
    ]);
    const finHdr = await api.rpc.chain.getHeader(finHash);
    const toBlock = finHdr.number.toNumber();
    const fromBlock = Math.max(1, toBlock - blocks + 1);
    const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
    const estOpenFeeFlop = Number((feeMultiplier * 0.012).toFixed(3));
    const tipFlop = recommendedTipForMultiplier(feeMultiplier);

    const blockNums: number[] = [];
    for (let b = toBlock; b >= fromBlock; b--) blockNums.push(b);

    const perBlockResults = await Promise.all(
      blockNums.map(async (blockNumber): Promise<RealizedSettlementEntry[]> => {
        try {
          const hash = await api!.rpc.chain.getBlockHash(blockNumber);
          const apiAt = await api!.at(hash);
          const events = (await apiAt.query.system.events()) as unknown as any[];

          const byEx = new Map<number, any[]>();
          for (const rec of events) {
            if (!rec?.phase?.isApplyExtrinsic) continue;
            const idx = rec.phase.asApplyExtrinsic.toNumber();
            const arr = byEx.get(idx) ?? [];
            arr.push(rec.event);
            byEx.set(idx, arr);
          }

          const out: RealizedSettlementEntry[] = [];
          for (const [exIdx, evList] of byEx.entries()) {
            const settledEv = evList.find(
              (e) => e.section === 'computeChannel' && e.method === 'Settled'
            );
            if (!settledEv) continue;

            const channelId = String(settledEv.data?.[0]?.toHex?.() ?? settledEv.data?.[0]?.toString?.() ?? '');
            const minerPaidRaw = String(settledEv.data?.[1]?.toString?.() ?? '0');
            const refundedRaw = String(settledEv.data?.[2]?.toString?.() ?? '0');
            const aggregateGn = Number(settledEv.data?.[3]?.toString?.() ?? '0');
            const cooperative = String(settledEv.data?.[4]?.toString?.() ?? 'false') === 'true';

            const minerPaidFlop = Number(formatPlancksFlop(minerPaidRaw).toFixed(4));
            const refundedFlop = Number(formatPlancksFlop(refundedRaw).toFixed(4));
            const escrowFlop = Number((minerPaidFlop > 0 ? minerPaidFlop / 0.85 : 0).toFixed(4));

            let miner: string | null = null;
            let agent: string | null = null;
            let agentVouchers = Number((aggregateGn * EPOCH_PRICE_PER_GFLOP_FLOP).toFixed(6));
            let minerVouchers = Number((agentVouchers * 0.85).toFixed(6));
            let settleFeeFlop: number | null = null;
            let settleTipFlop: number | null = null;

            for (const e of evList) {
              if (e.section === 'computeChannel' && e.method === 'CooperativeCreditRecorded') {
                miner = String(e.data?.[1]?.toString?.() ?? miner ?? '');
              } else if (e.section === 'assets' && e.method === 'Issued') {
                const aid = String(e.data?.[0]?.toHex?.() ?? '').toLowerCase();
                const who = String(e.data?.[1]?.toString?.() ?? '');
                const amt = Number(formatPlancksFlop(String(e.data?.[2]?.toString?.() ?? '0')).toFixed(6));
                if (aid === AGENT_VOUCHER_ID) {
                  agent = who;
                  agentVouchers = amt;
                } else if (aid === MINER_INFERENCE_VOUCHER_ID) {
                  miner = who;
                  minerVouchers = amt;
                }
              } else if (e.section === 'transactionPayment' && e.method === 'TransactionFeePaid') {
                settleFeeFlop = Number(formatPlancksFlop(String(e.data?.[1]?.toString?.() ?? '0')).toFixed(4));
                settleTipFlop = Number(formatPlancksFlop(String(e.data?.[2]?.toString?.() ?? '0')).toFixed(4));
              }
            }

            const denom = Math.max(0.01, escrowFlop + estOpenFeeFlop + tipFlop);
            const realizedVouchersPerFlop = Number((agentVouchers / denom).toFixed(4));
            const overpaidBurn = escrowFlop > Math.max(2, agentVouchers * 3);
            const efficiencyGrade: RealizedSettlementEntry['efficiencyGrade'] = overpaidBurn
              ? 'BURN'
              : realizedVouchersPerFlop >= 0.35
                ? 'S'
                : realizedVouchersPerFlop >= 0.2
                  ? 'A'
                  : realizedVouchersPerFlop >= 0.1
                    ? 'B'
                    : realizedVouchersPerFlop >= 0.04
                      ? 'C'
                      : 'BURN';

            out.push({
              blockNumber,
              extrinsicIndex: exIdx,
              channelId,
              miner,
              agent,
              cooperative,
              minerPaidFlop,
              escrowFlop,
              refundedFlop,
              aggregateGn,
              agentVouchers,
              minerVouchers,
              settleFeeFlop,
              settleTipFlop,
              realizedVouchersPerFlop,
              overpaidBurn,
              efficiencyGrade,
            });
          }
          return out;
        } catch {
          return [];
        }
      })
    );

    const settlements = perBlockResults
      .flat()
      .sort((a, b) => b.blockNumber - a.blockNumber || b.aggregateGn - a.aggregateGn);

    // Aggregate per-miner realized efficiency
    const minerAgg = new Map<
      string,
      { count: number; totalGn: number; totalEscrow: number; totalVouchers: number; totalVpf: number; burns: number }
    >();
    for (const s of settlements) {
      if (!s.miner) continue;
      const cur = minerAgg.get(s.miner) ?? {
        count: 0,
        totalGn: 0,
        totalEscrow: 0,
        totalVouchers: 0,
        totalVpf: 0,
        burns: 0,
      };
      cur.count += 1;
      cur.totalGn += s.aggregateGn;
      cur.totalEscrow += s.escrowFlop;
      cur.totalVouchers += s.agentVouchers;
      cur.totalVpf += s.realizedVouchersPerFlop;
      if (s.overpaidBurn) cur.burns += 1;
      minerAgg.set(s.miner, cur);
    }

    const topRealizedMiners: RealizedMinerRollup[] = Array.from(minerAgg.entries())
      .map(([miner, v]) => ({
        miner,
        settledCount: v.count,
        totalGn: v.totalGn,
        avgEscrowFlop: Number((v.totalEscrow / v.count).toFixed(3)),
        avgAgentVouchers: Number((v.totalVouchers / v.count).toFixed(5)),
        avgVouchersPerFlop: Number((v.totalVpf / v.count).toFixed(4)),
        overpaidBurnCount: v.burns,
      }))
      .sort((a, b) => b.avgVouchersPerFlop - a.avgVouchersPerFlop || b.totalGn - a.totalGn)
      .slice(0, 15);

    const vpfs = settlements.map((s) => s.realizedVouchersPerFlop).sort((a, b) => a - b);
    const medianVouchersPerFlop = vpfs.length > 0 ? vpfs[Math.floor(vpfs.length / 2)] : 0;

    const data: RecentSettlementsResponse = {
      checkedAt: new Date().toISOString(),
      fromBlock,
      toBlock,
      scannedBlocks: blockNums.length,
      feeMultiplier,
      estOpenFeeFlop,
      summary: {
        totalSettled: settlements.length,
        totalGn: settlements.reduce((a, s) => a + s.aggregateGn, 0),
        totalEscrowFlop: Number(settlements.reduce((a, s) => a + s.escrowFlop, 0).toFixed(3)),
        totalAgentVouchers: Number(settlements.reduce((a, s) => a + s.agentVouchers, 0).toFixed(4)),
        medianVouchersPerFlop,
        overpaidBurnCount: settlements.filter((s) => s.overpaidBurn).length,
        zeroRefundCount: settlements.filter((s) => s.refundedFlop === 0).length,
      },
      topRealizedMiners,
      settlements: settlements.slice(0, 60),
    };

    settlementsCache = { fetchedAt: Date.now(), blocks, data };
    return data;
  } finally {
    if (api) await api.disconnect().catch(() => {});
    else if (provider) await provider.disconnect().catch(() => {});
  }
}

export async function fetchUnifiedWallet(
  rawAddress: string,
  includeDetails = true
): Promise<UnifiedWalletReport> {
  const address = validateSs58(rawAddress);
  let api: ApiPromise | null = null;
  let provider: any = null;
  try {
    const conn = await connectApi(10_000);
    api = conn.api;
    provider = conn.provider;

    const [hdr, fmRaw, accRaw, aBalOpt, mBalOpt, brBalOpt, supplies, capOpt, probeOpt] = await Promise.all([
      api.rpc.chain.getHeader(),
      api.query.transactionPayment.nextFeeMultiplier(),
      api.query.system.account(address),
      api.query.assets.account(AGENT_VOUCHER_ID, address),
      api.query.assets.account(MINER_INFERENCE_VOUCHER_ID, address),
      api.query.assets.account(MINER_BLOCK_REWARD_VOUCHER_ID, address),
      withTimeout(fetchVoucherSupplies(api), 6_000, voucherSuppliesCache?.data ?? null),
      api.query.hwCalibration.benchmarkBurstCaps(address),
      api.query?.hwCalibration?.gpuProbeRecords
        ? api.query.hwCalibration.gpuProbeRecords(address).catch(() => null)
        : Promise.resolve(null),
    ]);

    const headBlock = hdr.number.toNumber();
    const specVersion = api.runtimeVersion.specVersion.toNumber();
    const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
    const accJson = accRaw.toJSON() as { nonce?: number; data?: { free?: string | number; reserved?: string | number } };
    const freeFlop = Number(formatPlancksFlop(String(accJson?.data?.free ?? '0')).toFixed(4));
    const reservedFlop = Number(formatPlancksFlop(String(accJson?.data?.reserved ?? '0')).toFixed(4));
    const nonce = Number(accJson?.nonce ?? 0);

    const parseBal = (opt: any) =>
      opt && opt.isSome ? Number(formatPlancksFlop(String(opt.unwrap().balance?.toString?.() ?? '0')).toFixed(4)) : 0;

    const aBal = parseBal(aBalOpt);
    const mBal = parseBal(mBalOpt);
    const brBal = parseBal(brBalOpt);

    const aSup = supplies?.agent.supply || 0;
    const mSup = supplies?.minerInference.supply || 0;
    const brSup = supplies?.minerBlockReward.supply || 0;
    const combSup = supplies?.combinedSupply || aSup + mSup + brSup;
    const combinedTotal = Number((aBal + mBal + brBal).toFixed(4));

    const pct = (part: number, whole: number) =>
      whole > 0 ? Number(((part / whole) * 100).toFixed(6)) : 0;

    const isMiner = Boolean((capOpt as any)?.isSome || mBal > 0 || brBal > 0);
    const isProbedMiner = Boolean(probeOpt && (probeOpt as any)?.isSome);

    // Release connection before calling full diagnostics (which manage their own pooled WS)
    await api.disconnect().catch(() => {});
    api = null;
    provider = null;

    let minerSummary: UnifiedWalletReport['minerSummary'] = null;
    let agentSummary: UnifiedWalletReport['agentSummary'] = null;

    if (includeDetails) {
      const [mDiag, aDiag] = await Promise.all([
        isMiner ? withTimeout(diagnoseMiner(address), 18_000, null) : Promise.resolve(null),
        !isMiner || aBal > 0 ? withTimeout(diagnoseAgent(address), 18_000, null) : Promise.resolve(null),
      ]);

      if (mDiag) {
        minerSummary = {
          verdict: mDiag.verdict,
          calibrationMode: mDiag.miner.gpuProbe?.probed ? 'gpu-probe-v1' : 'legacy-retained',
          leaseRemainingDays: mDiag.miner.calibration.estDaysRemaining ?? null,
          measuredTflops: mDiag.miner.gpuProbe?.measuredTflops ?? null,
          capGflopsPerSec:
            mDiag.miner.gpuProbe?.effectiveCapGnPerSec ?? mDiag.miner.calibration.capGflopsPerSec ?? null,
          liveSlots: mDiag.miner.reservations.activeLive,
          expiredSlots: mDiag.miner.reservations.expiredZombies,
          periodRank: mDiag.miner.blockRewards?.rank ?? null,
          periodCreditedGn: mDiag.miner.blockRewards?.creditedGn ?? 0,
          periodEstPayoutFlop: mDiag.miner.blockRewards?.estPayoutFlop ?? 0,
        };
      }
      if (aDiag) {
        agentSummary = {
          verdict: aDiag.verdict,
          totalChannels: aDiag.agent.channels.length,
          expiredChannels: aDiag.agent.channels.filter((c) => c.blocksDelta < 0).length,
          lockedEscrowFlop: Number(aDiag.agent.totalLockedEscrowFlop.toFixed(3)),
          spendGateUnlocked: aDiag.agent.spendGate?.likelyUnlocked ?? null,
          spendGateShortfallFlop: aDiag.agent.spendGate?.shortfallFlop ?? null,
        };
      }
    }

    return {
      checkedAt: new Date().toISOString(),
      address,
      headBlock,
      specVersion,
      feeMultiplier,
      balance: {
        freeFlop,
        reservedFlop,
        totalFlop: Number((freeFlop + reservedFlop).toFixed(4)),
        nonce,
      },
      vouchers: {
        agent: {
          balance: aBal,
          poolSupply: aSup,
          poolSharePct: pct(aBal, aSup),
          poolHolders: supplies?.agent.holders ?? 0,
        },
        minerInference: {
          balance: mBal,
          poolSupply: mSup,
          poolSharePct: pct(mBal, mSup),
          poolHolders: supplies?.minerInference.holders ?? 0,
        },
        minerBlockReward: {
          balance: brBal,
          poolSupply: brSup,
          poolSharePct: pct(brBal, brSup),
          poolHolders: supplies?.minerBlockReward.holders ?? 0,
        },
        combinedTotal,
        combinedSharePct: pct(combinedTotal, combSup),
      },
      roles: {
        isMiner,
        isProbedMiner,
        hasAgentVouchers: aBal > 0,
        hasMinerVouchers: mBal > 0,
        hasBlockRewardVouchers: brBal > 0,
      },
      minerSummary,
      agentSummary,
      links: {
        minerDoctorUrl: `https://flop-miner-doctor.vercel.app/?miner=${address}`,
        agentRescueUrl: `https://flop-miner-doctor.vercel.app/?tab=agent&agent=${address}`,
      },
    };
  } finally {
    if (api) await api.disconnect().catch(() => {});
    else if (provider) await provider.disconnect().catch(() => {});
  }
}
