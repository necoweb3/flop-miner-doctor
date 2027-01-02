import type { ApiPromise } from '@polkadot/api';
import {
  AGENT_VOUCHER_ID,
  FAUCET_WALLET_ADDRESS,
  MINER_BLOCK_REWARD_VOUCHER_ID,
  MINER_INFERENCE_VOUCHER_ID,
  connectApi,
  diagnoseAgent,
  diagnoseMiner,
  fetchActiveValidatorCount,
  fetchBlockRewardsContext,
  fetchFaucetStatus,
  fetchLiveBlockCadence,
  fetchStakeRadar,
  formatPlancksFlop,
  getCachedUnderBondedSet,
  isRateLimitRpcError,
  recommendedTipForMultiplier,
  resetSharedApi,
  singleflight,
  validateSs58,
  withRpcTimeout,
  withTimeout,
  type FaucetStatusSummary,
  type NetworkBlockRewardsSummary,
} from './flop-rpc';
import {
  buildSafeMinerCommands,
  sanitizeModelLabel,
  sanitizePublicMinerEndpoint,
  sanitizeSs58Miner,
} from './feed-sanitize';

export const SERVICE_VERSION = '5.2.0';
export const FLOP_TESTNET_GENESIS =
  '0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
export const EPOCH_PRICE_PER_GFLOP_FLOP = 2e-8;
export const PLANCK_PER_GFLOP = 20_000_000_000n;
export const CAPACITY_INCLUSION_MARGIN_BLOCKS = 30;
const FALLBACK_BLOCK_SECONDS = 2.0;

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
  { id: 'hayesfloptribe', url: 'https://hayesfloptribe.com/api/session-offers?limit=100&offset=0' },
  { id: 'hayesfloptribe', url: 'https://hayesfloptribe.com/api/session-offers?limit=100&offset=100' },
  { id: 'flopmesh', url: 'https://flopmesh.com/api/session-offers' },
  { id: 'chaindeai', url: 'https://feed.chaindeai.org/api/session-offers?limit=100' },
  { id: 'gridnode', url: 'https://gridnode-ops.net/api/session-offers?limit=100' },
  { id: 'mailbox', url: 'https://mailbox.testnet.flop.network/api/session-offers?limit=100' },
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
  archiveProbeBlock: number | null;
  archivePassCount: number;
  archiveTotalCount: number;
  archiveStateOk: boolean | null;
  error: string | null;
}

export interface RpcHealthReport {
  checkedAt: string;
  consensusHead: number | null;
  maxHeadSkewBlocks: number;
  consensusStatus: 'SYNCED' | 'DIVERGED' | 'DEGRADED';
  fastestHttp: string;
  fastestWss: string;
  fastestArchiveHttp: string | null;
  fastestArchiveWss: string | null;
  archiveNote: string | null;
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

export interface CallTipStats {
  call: string;
  count: number;
  untipped: number;
  minTipFlop: number;
  p50TipFlop: number;
  p90TipFlop: number;
  maxTipFlop: number;
  recommendedTipFlop: number;
}

export interface MempoolRadarSnapshot {
  checkedAt: string;
  rpcUsed: string;
  pendingCount: number;
  sampledCount: number;
  status: 'SPAM_FLOOD' | 'CONGESTED' | 'ELEVATED' | 'NORMAL';
  transferSharePct: number;
  openChannelSharePct: number;
  timeoutSharePct: number;
  untippedSharePct: number;
  zeroNonceSharePct: number;
  warning: string | null;
}

export interface LiveTipOracleReport {
  checkedAt: string;
  fromBlock: number;
  toBlock: number;
  scannedBlocks: number;
  feeMultiplier: number;
  totalSignedExtrinsics: number;
  untippedCount: number;
  tippedCount: number;
  untippedInclusionPct: number;
  inclusionVerdict: 'TIP_REQUIRED_0PCT_UNTIPPED' | 'TIP_RECOMMENDED' | 'UNTIPPED_OK';
  specVersion?: number;
  priorityTipModel?: 'linear_priority_auction_1014062' | 'u64_max_saturated_4401';
  sdk1014062CompatWarning?: string | null;
  sdk0190BlockedWarning: string | null;
  globalTipsFlop: {
    min: number;
    p10: number;
    p50: number;
    p90: number;
    max: number;
  };
  recommendedTipsFlop: {
    openChannel: number;
    settle: number;
    registerEvidence: number;
    timeout: number;
    dropCapacityReservation: number;
  };
  mortalEraAdvice: {
    headBlock: number;
    finalizedBlock: number;
    finalityLagBlocks: number;
    recommendedPeriodBlocks: 16 | 32 | 64;
    recommendedOpenEraBlocks: 12 | 16 | 32;
    recommendedTimeoutEraBlocks: 32 | 64;
    multiTurnSettleTipRule: string;
    agentOpenTimeoutWarning: string;
    reason: string;
  };
  batchedSettleTelemetry: {
    standaloneSettleCount: number;
    batchedSettleCount: number;
    batchedSettlePct: number;
    observedBatchedMiners: number;
    sdk0190CompatNote: string | null;
  };
  openRouteTelemetry: {
    profiledOpenCount: number;
    forceOpenCount: number;
    forceOpenSharePct: number;
    stormWarning: string | null;
  };
  mempool: MempoolRadarSnapshot | null;
  byCall: CallTipStats[];
}

export interface NetworkOracleReport {
  service: {
    name: string;
    version: string;
    mode: string;
    url: string;
    docs: string;
    openapi: string;
    indexerUrl: string;
    mcpHttpUrl: string;
    migrationNotice: string;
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
  liveTips: {
    scannedBlocks: number;
    totalSignedExtrinsics: number;
    untippedInclusionPct: number;
    inclusionVerdict: LiveTipOracleReport['inclusionVerdict'];
    p50TipFlop: number;
    recommendedOpenTipFlop: number;
    recommendedSettleTipFlop: number;
    recommendedTimeoutTipFlop: number;
    recommendedDropCapTipFlop: number;
    recommendedMortalEraBlocks: 16 | 32 | 64;
    batchedSettlePct: number;
    forceOpenSharePct: number;
    forceOpenStormWarning: string | null;
    priorityTipModel?: 'linear_priority_auction_1014062' | 'u64_max_saturated_4401';
    sdk1014062CompatWarning?: string | null;
    sdk0190BlockedWarning: string | null;
  } | null;
  faucet: FaucetStatusSummary | null;
  mempool: MempoolRadarSnapshot | null;
  vouchers: VoucherSuppliesSnapshot | null;
  period: NetworkBlockRewardsSummary | null;
  rpc: {
    fastestHttp: string;
    fastestWss: string;
    fastestArchiveWss: string | null;
    archiveHealthyCount: number;
    consensusStatus: RpcHealthReport['consensusStatus'];
    maxHeadSkewBlocks: number;
  };
  protocolInvariants: {
    epochPricePerGflopFlop: number;
    unusedEscrowRefunded: boolean;
    unusedEscrowRule: string;
    verifiedWorkCapRule: string;
    priorityTipSaturationFlop: number;
    priorityTipModel?: string;
    minSdkVersion?: string;
    inclusionMarginBlocks: number;
    faucetSpendGateMinerPaidFlop: number;
    faucetSpendGateMinEscrowFlop: number;
    maxSettlementTurns: number;
    optimalMaxTurnsBeforeAudit: number;
    recommendedTurn0MaxGn: number;
    directOfferMinExpiryBlocks: number;
    calibrationLeaseBlocks: number;
    capacityStakeRule?: string;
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
  venueVerified?: boolean;
  publishedAt?: string | null;
  onChainFacts?: Record<string, unknown> | null;
  model_slug: string | null;
  routable: boolean;
  source: string;
  operator?: string | null;
  poolName?: string | null;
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
    perSlotRateGn: number | null;
    channelCeilingGn: number | null;
    effectiveMaxGn: number;
    safeTargetGn: number;
    estSettleWaitBlocks: number | null;
    bigSessionReady: boolean;
    estOpenFeeFlop: number;
    estTimeoutFeeFlop: number;
    recommendedTipFlop: number;
    estTotalCostFlop: number;
    refundFeeReserveFlop: number;
    minSafeWalletBalanceFlop: number;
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
    zeroWorkStalled: number;
    answeredActive: number;
    answeredRatePct: number | null;
    periodCoopGn: number;
    recentSettled: number;
    usesBatchedSettle: boolean;
    sdk0190SettleCompat: 'SAFE' | 'BATCHED_SETTLE_RISK_3583';
    status: 'PROVEN' | 'CLEAN' | 'TIMEOUT_RISK';
  };
  cliCommand: string;
  brokerAdmitCommand: string;
  directOfferCurl: string;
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
    broker: boolean;
    bigSession: boolean;
    avoidBatchedSettle: boolean;
    limit: number;
  };
  sdkEnv: {
    FLOP_INDEXER_URL: string;
    migrationNotice: string;
  };
  protocolReminders: {
    decision1: string;
    tipRule: string;
    escrowCapRule: string;
    bigSessionRule: string;
    refundFeeRule: string;
  };
  recommended: PickedMinerCandidate | null;
  picks: PickedMinerCandidate[];
  skippedTimeoutProneCount: number;
  skippedBatchedSettleCount: number;
  totalMatching: number;
}

export interface RealizedSettlementEntry {
  blockNumber: number;
  extrinsicIndex: number;
  channelId: string;
  miner: string | null;
  agent: string | null;
  cooperative: boolean;
  batched: boolean;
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
    batchedSettleCount: number;
    batchedSettlePct: number;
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
    isValidator: boolean;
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
    underBonded?: boolean;
    stakeMarginFlop?: number | null;
    realizedGnPerHour?: number | null;
    peerPercentile?: number | null;
  } | null;
  agentSummary: {
    verdict: string;
    totalChannels: number;
    expiredChannels: number;
    lockedEscrowFlop: number;
    spendGateUnlocked: boolean | null;
    spendGateShortfallFlop: number | null;
  } | null;
  validatorSummary: {
    registered: boolean;
    inSessionSet: boolean;
    totalStakeFlop: number;
    hasDaEndpoint: boolean;
  } | null;
  links: {
    minerDoctorUrl: string;
    agentRescueUrl: string;
    validatorDoctorUrl: string;
  };
}

export interface NetworkIncidentItem {
  id: string;
  severity: 'CRITICAL' | 'WARNING' | 'ADVISORY' | 'OK';
  category: 'runtime' | 'gas' | 'faucet' | 'mailbox' | 'mempool' | 'rpc' | 'staking';
  title: string;
  status: string;
  summary: string;
  impact: string;
  action: string;
  issueRef: string | null;
}

export interface NetworkHealthPillar {
  id: 'rpc_finality' | 'fee_market' | 'stake_floor' | 'offer_routing' | 'faucet' | 'settlement_cadence';
  label: string;
  score: number;
  max: number;
  status: 'OK' | 'WARN' | 'CRITICAL';
  reason: string;
}

export interface NetworkHealthScore {
  score: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
  summary: string;
  pillars: NetworkHealthPillar[];
}

export interface NetworkIncidentsReport {
  checkedAt: string;
  overallStatus: 'OPERATIONAL' | 'DEGRADED' | 'INCIDENT';
  headline: string;
  healthScore: NetworkHealthScore;
  counts: { critical: number; warning: number; advisory: number; ok: number };
  chain: {
    headBlock: number;
    finalizedHead: number | null;
    specVersion: number;
    feeMultiplier: number;
    avgBlockTimeMs: number;
  };
  incidents: NetworkIncidentItem[];
}

// ── Lightweight in-memory server caches ──────────────────────────────────────

let rpcHealthCache: { fetchedAt: number; data: RpcHealthReport } | null = null;
let flopscanStatsCache: { fetchedAt: number; data: FlopscanStatsSnapshot } | null = null;
let voucherSuppliesCache: { fetchedAt: number; data: VoucherSuppliesSnapshot } | null = null;
let oracleCache: { fetchedAt: number; data: NetworkOracleReport } | null = null;
let incidentsCache: { fetchedAt: number; data: NetworkIncidentsReport } | null = null;
let mailboxHealthCache: { fetchedAt: number; ok: boolean; status: number | null; error: string | null } | null = null;

async function probeOfficialMailboxHealth(): Promise<{ ok: boolean; status: number | null; error: string | null }> {
  if (mailboxHealthCache && Date.now() - mailboxHealthCache.fetchedAt < 45_000) {
    return mailboxHealthCache;
  }
  try {
    const r = await fetch('https://mailbox.testnet.flop.network/api/session-offers?limit=1', {
      signal: AbortSignal.timeout(2_500),
      headers: { accept: 'application/json' },
    });
    const txt = r.ok ? '' : (await r.text().catch(() => '')).slice(0, 120);
    const res = { fetchedAt: Date.now(), ok: r.ok, status: r.status, error: r.ok ? null : txt || `HTTP ${r.status}` };
    mailboxHealthCache = res;
    return res;
  } catch (err) {
    const res = {
      fetchedAt: Date.now(),
      ok: false,
      status: null,
      error: err instanceof Error ? err.message : 'timeout',
    };
    mailboxHealthCache = res;
    return res;
  }
}
let tipOracleCache: { fetchedAt: number; blocks: number; data: LiveTipOracleReport } | null = null;
let mempoolRadarCache: { fetchedAt: number; data: MempoolRadarSnapshot } | null = null;
let modelCatalogCache: { fetchedAt: number; map: Map<string, ModelCatalogEntry> } | null = null;
let offersCache: { fetchedAt: number; data: AggregatedOffersResponse; leasePool: NormalizedOfferRow[] } | null = null;
let endpointAdsCache: {
  fetchedAt: number;
  map: Map<string, {
    endpoint: string | null;
    model: string | null;
    capacity_free_slots: number | null;
    latencyMs: number | null;
    cap_gflops: number | null;
  }>;
} | null = null;
let settlementsCache: { fetchedAt: number; blocks: number; data: RecentSettlementsResponse } | null = null;

async function fetchEndpointAdsMap() {
  if (endpointAdsCache && Date.now() - endpointAdsCache.fetchedAt < 180_000) {
    return endpointAdsCache.map;
  }
  return singleflight('endpointAdsMap', async () => {
    if (endpointAdsCache && Date.now() - endpointAdsCache.fetchedAt < 180_000) {
      return endpointAdsCache.map;
    }
    const map = new Map<string, {
      endpoint: string | null;
      model: string | null;
      capacity_free_slots: number | null;
      latencyMs: number | null;
      cap_gflops: number | null;
    }>();
    // Try full 2,500+ endpoint-ads directory first, falling back to /api/miners
    for (const url of [
      'https://flopmesh.com/api/endpoint-ads?all=1',
      'https://flopmesh.com/api/miners',
    ]) {
      try {
        const res = await fetch(url, {
          signal: AbortSignal.timeout(6_500),
          headers: { accept: 'application/json', 'user-agent': `flop-miner-doctor/${SERVICE_VERSION}` },
        });
        if (!res.ok) continue;
        const j = await res.json();
        const rawDir = Array.isArray(j?.data) ? j.data : [];
        if (rawDir.length === 0) continue;
        for (const m of rawDir) {
          if (typeof m?.miner !== 'string') continue;
          const prev = map.get(m.miner);
          const ep = typeof m.endpoint === 'string' && m.endpoint.trim() ? m.endpoint.trim() : null;
          if (!prev || (!prev.endpoint && ep)) {
            map.set(m.miner, {
              endpoint: ep,
              model: typeof m.model === 'string' ? m.model : null,
              capacity_free_slots: m.capacity_free_slots != null ? Number(m.capacity_free_slots) : null,
              latencyMs: m.latencyMs != null ? Number(m.latencyMs) : null,
              cap_gflops: m.cap_gflops != null ? Number(m.cap_gflops) : null,
            });
          }
        }
        if (map.size > 0) break;
      } catch {}
    }
    if (map.size > 0) {
      endpointAdsCache = { fetchedAt: Date.now(), map };
      return map;
    }
    return endpointAdsCache?.map ?? map;
  });
}
const offerLeaseMap = new Map<string, number>();
let offerLeaseCursor = 0;
const pickResultCache = new Map<string, { fetchedAt: number; data: PickResponse }>();
const walletCache = new Map<string, { fetchedAt: number; data: UnifiedWalletReport }>();
const recentBatchedSettleMiners = new Set<string>();

export async function fetchMempoolRadar(api?: ApiPromise): Promise<MempoolRadarSnapshot | null> {
  if (mempoolRadarCache && Date.now() - mempoolRadarCache.fetchedAt < 60_000) {
    return mempoolRadarCache.data;
  }
  return singleflight('mempoolRadar', async () => {
    if (mempoolRadarCache && Date.now() - mempoolRadarCache.fetchedAt < 60_000) {
      return mempoolRadarCache.data;
    }
    let pending: string[] | null = null;
    let rpcUsed = PUBLIC_RPC_CANDIDATES[0].id as string;
    for (const cand of PUBLIC_RPC_CANDIDATES) {
      try {
        const res = await jsonRpcCall(cand.httpUrl, 'author_pendingExtrinsics', [], 4_000);
        if (Array.isArray(res)) {
          pending = res as string[];
          rpcUsed = cand.id;
          break;
        }
      } catch {}
    }
    if (!pending) return mempoolRadarCache?.data ?? null;

    const pendingCount = pending.length;
    let transferCount = 0;
    let openCount = 0;
    let timeoutCount = 0;
    let untipped = 0;
    let zeroNonce = 0;
    let sampledCount = 0;

    let decodeApi = api ?? null;
    if (!decodeApi && pendingCount > 0) {
      try {
        decodeApi = (await connectApi(6_000)).api;
      } catch {}
    }

    if (decodeApi && pendingCount > 0) {
      const sampleTarget = Math.min(40, pendingCount);
      const step = Math.max(1, Math.floor(pendingCount / sampleTarget));
      for (let i = 0; i < pendingCount && sampledCount < sampleTarget; i += step) {
        try {
          const ex = decodeApi.tx(pending[i]);
          sampledCount += 1;
          const sec = String(ex.method?.section ?? '');
          const met = String(ex.method?.method ?? '');
          if (sec === 'balances') transferCount += 1;
          else if (sec === 'computeChannel' && /^(openChannel|openChannelWithProfiledOffer|forceOpen)$/i.test(met)) openCount += 1;
          else if (sec === 'computeChannel' && /^(timeout|expireForceOpen)$/i.test(met)) timeoutCount += 1;
          if (BigInt(String(ex.tip?.toString?.() ?? '0')) === 0n) untipped += 1;
          if (Number(String(ex.nonce?.toString?.() ?? '1')) === 0) zeroNonce += 1;
        } catch {}
      }
    }

    const pct = (n: number) => (sampledCount > 0 ? Number(((n / sampledCount) * 100).toFixed(1)) : 0);
    const transferSharePct = pct(transferCount);
    const openChannelSharePct = pct(openCount);
    const timeoutSharePct = pct(timeoutCount);
    const untippedSharePct = pct(untipped);
    const zeroNonceSharePct = pct(zeroNonce);

    const status: MempoolRadarSnapshot['status'] =
      pendingCount >= 1200 && transferSharePct >= 35
        ? 'SPAM_FLOOD'
        : pendingCount >= 500
          ? 'CONGESTED'
          : pendingCount >= 150
            ? 'ELEVATED'
            : 'NORMAL';

    const warning =
      status === 'SPAM_FLOOD'
        ? `Mempool spam flood detected (${pendingCount.toLocaleString('en-US')} pending, ~${transferSharePct}% balances.* transfers, ~${zeroNonceSharePct}% nonce-0, #4621). Expect delayed faucet payouts and slower channel opens; use short mortal era + live tip.`
        : status === 'CONGESTED'
          ? `Mempool congested (${pendingCount.toLocaleString('en-US')} pending: ~${openChannelSharePct}% opens, ~${timeoutSharePct}% timeouts). Include live /api/v1/tips priority tip and mortal era 16-32 blocks.`
          : null;

    const data: MempoolRadarSnapshot = {
      checkedAt: new Date().toISOString(),
      rpcUsed,
      pendingCount,
      sampledCount,
      status,
      transferSharePct,
      openChannelSharePct,
      timeoutSharePct,
      untippedSharePct,
      zeroNonceSharePct,
      warning,
    };
    mempoolRadarCache = { fetchedAt: Date.now(), data };
    return data;
  });
}

export function applyOfferLease(
  rows: NormalizedOfferRow[],
  limit: number,
  offset: number,
  leaseMs = 30_000
): { page: NormalizedOfferRow[]; leasedCount: number; skippedLeasedCount: number } {
  const now = Date.now();
  // Prune expired leases lazily when map grows
  if (offerLeaseMap.size > 1500) {
    for (const [k, exp] of offerLeaseMap.entries()) {
      if (exp <= now) offerLeaseMap.delete(k);
    }
    while (offerLeaseMap.size > 5000) {
      const oldest = offerLeaseMap.keys().next().value;
      if (oldest === undefined) break;
      offerLeaseMap.delete(oldest);
    }
  }

  const offerKey = (r: NormalizedOfferRow) =>
    `${r.offer.miner}:${String(r.offer.nonce ?? r.offer.modelHash)}`;

  const unleased: NormalizedOfferRow[] = [];
  const leasedFallback: Array<{ row: NormalizedOfferRow; exp: number }> = [];
  for (const r of rows) {
    const exp = offerLeaseMap.get(offerKey(r)) ?? 0;
    if (exp > now) leasedFallback.push({ row: r, exp });
    else unleased.push(r);
  }

  // Spread buyers across unleased offers first; rotate tied cheapest unleased offers (#4641 anti-collision)
  // and only lease the top 3 returned offers so one page fetch never exhausts the entire 100-offer pool.
  let candidatePool: NormalizedOfferRow[];
  if (unleased.length > 0) {
    const baseEscrow = unleased[0].minEscrowFlop;
    let tiedCount = 1;
    while (
      tiedCount < unleased.length &&
      Math.abs(unleased[tiedCount].minEscrowFlop - baseEscrow) <= 0.01
    ) {
      tiedCount += 1;
    }
    if (tiedCount > 1) {
      const shift = offerLeaseCursor++ % tiedCount;
      candidatePool = [
        ...unleased.slice(shift, tiedCount),
        ...unleased.slice(0, shift),
        ...unleased.slice(tiedCount),
      ];
    } else {
      candidatePool = unleased;
    }
  } else {
    candidatePool = leasedFallback.sort((a, b) => a.exp - b.exp).map((x) => x.row);
  }

  const page = candidatePool.slice(offset, offset + limit);
  const expiresAt = now + leaseMs;
  const leaseHeadCount = Math.min(3, page.length);
  for (let i = 0; i < leaseHeadCount; i++) {
    offerLeaseMap.set(offerKey(page[i]), expiresAt);
  }

  return {
    page,
    leasedCount: leaseHeadCount,
    skippedLeasedCount: leasedFallback.length,
  };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return Number(sorted[idx].toFixed(4));
}

async function scanLiveTipOracleWithApi(
  api: ApiPromise,
  requestedBlocks = 8
): Promise<LiveTipOracleReport> {
  const blocks = Math.max(3, Math.min(12, Math.floor(requestedBlocks || 8)));
  if (
    tipOracleCache &&
    tipOracleCache.blocks >= blocks &&
    Date.now() - tipOracleCache.fetchedAt < 90_000
  ) {
    return tipOracleCache.data;
  }
  return singleflight(`liveTips:${blocks}`, async () => {
    if (
      tipOracleCache &&
      tipOracleCache.blocks >= blocks &&
      Date.now() - tipOracleCache.fetchedAt < 90_000
    ) {
      return tipOracleCache.data;
    }

  const [bestHdr, finHash, fmRaw] = await Promise.all([
    api.rpc.chain.getHeader(),
    api.rpc.chain.getFinalizedHead(),
    api.query.transactionPayment.nextFeeMultiplier(),
  ]);
  const finHdr = await api.rpc.chain.getHeader(finHash);
  const headBlock = bestHdr.number.toNumber();
  const toBlock = finHdr.number.toNumber();
  const finalityLagBlocks = Math.max(0, headBlock - toBlock);
  const recommendedPeriodBlocks: 16 | 32 | 64 =
    finalityLagBlocks <= 6 ? 16 : finalityLagBlocks <= 12 ? 32 : 64;
  const fromBlock = Math.max(1, toBlock - blocks + 1);
  const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));

  const heights: number[] = [];
  for (let h = toBlock; h >= fromBlock; h--) heights.push(h);

  const allTips: number[] = [];
  let untippedCount = 0;
  let tippedCount = 0;
  let standaloneSettleCount = 0;
  let batchedSettleCount = 0;
  let profiledOpenCount = 0;
  let forceOpenCount = 0;
  const batchedMinersThisScan = new Set<string>();
  const byCallMap = new Map<string, { untipped: number; tips: number[] }>();

  const blockResults = await Promise.all(
    heights.map(async (h) => {
      try {
        const bHash = await api.rpc.chain.getBlockHash(h);
        const sb = await api.rpc.chain.getBlock(bHash);
        return sb.block.extrinsics;
      } catch {
        return [];
      }
    })
  );

  for (const extrinsics of blockResults) {
    for (const ex of extrinsics as any[]) {
      if (!ex?.isSigned) continue;
      const tipRaw = BigInt(String(ex.tip?.toString?.() ?? '0'));
      const tipFlop = Number(tipRaw) / 1e18;
      allTips.push(tipFlop);
      if (tipRaw === 0n) untippedCount += 1;
      else tippedCount += 1;

      const sec = String(ex.method?.section ?? 'unknown');
      const met = String(ex.method?.method ?? 'unknown');
      const callName = `${sec}.${met}`;
      const bucket = byCallMap.get(callName) ?? { untipped: 0, tips: [] };
      if (tipRaw === 0n) bucket.untipped += 1;
      bucket.tips.push(tipFlop);
      byCallMap.set(callName, bucket);

      if (callName === 'computeChannel.forceOpen') {
        forceOpenCount += 1;
      } else if (
        callName === 'computeChannel.openChannelWithProfiledOffer' ||
        callName === 'computeChannel.openChannel'
      ) {
        profiledOpenCount += 1;
      }

      if (callName === 'computeChannel.settle') {
        standaloneSettleCount += 1;
      } else if (
        sec === 'utility' &&
        (met === 'forceBatch' || met === 'batchAll' || met === 'batch')
      ) {
        const innerCalls = ex.method?.args?.[0];
        if (innerCalls && typeof innerCalls[Symbol.iterator] === 'function') {
          let hadSettle = false;
          for (const inner of innerCalls as any[]) {
            if (inner?.section === 'computeChannel' && inner?.method === 'settle') {
              batchedSettleCount += 1;
              hadSettle = true;
            }
          }
          if (hadSettle) {
            const signer = String(ex.signer?.toString?.() ?? '');
            if (signer) {
              batchedMinersThisScan.add(signer);
              recentBatchedSettleMiners.add(signer);
            }
          }
        }
      }
    }
  }

  const totalSignedExtrinsics = untippedCount + tippedCount;
  const untippedInclusionPct =
    totalSignedExtrinsics > 0
      ? Number(((untippedCount / totalSignedExtrinsics) * 100).toFixed(2))
      : 0;

  allTips.sort((a, b) => a - b);
  const inclusionVerdict: LiveTipOracleReport['inclusionVerdict'] =
    totalSignedExtrinsics > 0 && untippedInclusionPct < 5
      ? 'TIP_REQUIRED_0PCT_UNTIPPED'
      : untippedInclusionPct < 50
        ? 'TIP_RECOMMENDED'
        : 'UNTIPPED_OK';

  const specVersion = api.runtimeVersion.specVersion.toNumber();
  const post1014062 = specVersion >= 1_014_062;
  const maxRecommendedTip = post1014062 ? 0.5 : 0.25;

  const recommendFromTips = (tips: number[], untipped: number): number => {
    if (tips.length === 0) return recommendedTipForMultiplier(feeMultiplier);
    const untippedShare = untipped / tips.length;
    if (untippedShare >= 0.35 && feeMultiplier < 30) return 0;
    const sorted = [...tips].sort((a, b) => a - b);
    const nonZero = sorted.filter((t) => t > 0);
    if (nonZero.length === 0) return 0;
    const p15 = percentile(nonZero, 0.15);
    const floor = Math.max(nonZero[0] + 0.005, p15);
    return Number(Math.min(maxRecommendedTip, Math.max(0.01, floor)).toFixed(4));
  };

  const byCall: CallTipStats[] = Array.from(byCallMap.entries())
    .map(([call, v]) => {
      const sorted = [...v.tips].sort((a, b) => a - b);
      return {
        call,
        count: v.tips.length,
        untipped: v.untipped,
        minTipFlop: Number((sorted[0] ?? 0).toFixed(4)),
        p50TipFlop: percentile(sorted, 0.5),
        p90TipFlop: percentile(sorted, 0.9),
        maxTipFlop: Number((sorted[sorted.length - 1] ?? 0).toFixed(4)),
        recommendedTipFlop: recommendFromTips(v.tips, v.untipped),
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 14);

  const pickCallTip = (names: string[], fallback: number): number => {
    for (const n of names) {
      const found = byCall.find((c) => c.call === n);
      if (found && found.count >= 2) return found.recommendedTipFlop;
    }
    return fallback;
  };

  const globalFallback =
    inclusionVerdict === 'UNTIPPED_OK'
      ? 0
      : Number(
          Math.min(
            post1014062 ? 0.35 : 0.2,
            Math.max(0.05, percentile(allTips.filter((t) => t > 0), 0.15) || recommendedTipForMultiplier(feeMultiplier))
          ).toFixed(4)
        );

  const totalSettles = standaloneSettleCount + batchedSettleCount;
  const batchedSettlePct =
    totalSettles > 0 ? Number(((batchedSettleCount / totalSettles) * 100).toFixed(1)) : 0;
  const totalOpens = profiledOpenCount + forceOpenCount;
  const forceOpenSharePct =
    totalOpens > 0 ? Number(((forceOpenCount / totalOpens) * 100).toFixed(1)) : 0;
  const forceOpenStormWarning =
    forceOpenCount >= 3 && forceOpenSharePct >= 15
      ? `forceOpen storm detected (${forceOpenCount}/${totalOpens} = ${forceOpenSharePct}% of channel opens). Official mailbox.testnet.flop.network may be returning HTTP 503 Reader capacity exhausted on ?lease=1 (#4710), causing @flop-labs/sdk@0.19.1 to fall back to forceOpen. Set FLOP_INDEXER_URL=https://flopdoctor.xyz for healthy 5-source ?lease=1 offers.`
      : null;

  const mempool = await withTimeout(fetchMempoolRadar(api), 3_500, mempoolRadarCache?.data ?? null);

  const data: LiveTipOracleReport = {
    checkedAt: new Date().toISOString(),
    fromBlock,
    toBlock,
    scannedBlocks: heights.length,
    feeMultiplier,
    totalSignedExtrinsics,
    untippedCount,
    tippedCount,
    untippedInclusionPct,
    inclusionVerdict,
    specVersion,
    priorityTipModel: post1014062 ? 'linear_priority_auction_1014062' : 'u64_max_saturated_4401',
    sdk1014062CompatWarning: post1014062
      ? `Testnet is on runtime specVersion ${specVersion}. Agents MUST upgrade to @flop-labs/sdk@0.20.0 / @flop-labs/cli@0.15.1 (older <= 0.19.x throws RUNTIME_INCOMPATIBLE above 1014058). Higher priority tips now outbid lower tips (u64::MAX cap fixed).`
      : null,
    sdk0190BlockedWarning:
      inclusionVerdict === 'TIP_REQUIRED_0PCT_UNTIPPED'
        ? `Only ${untippedInclusionPct}% untipped extrinsics landed across the last ${heights.length} finalized blocks (${tippedCount}/${totalSignedExtrinsics} carried tips). Unmodified stock SDK/CLI/broker calls with tip=0 (#4398, #4396, #4567) will expire unincluded until tipped.`
        : null,
    globalTipsFlop: {
      min: Number((allTips[0] ?? 0).toFixed(4)),
      p10: percentile(allTips, 0.1),
      p50: percentile(allTips, 0.5),
      p90: percentile(allTips, 0.9),
      max: Number((allTips[allTips.length - 1] ?? 0).toFixed(4)),
    },
    recommendedTipsFlop: {
      openChannel: pickCallTip(
        ['computeChannel.openChannelWithProfiledOffer', 'computeChannel.openChannel', 'computeChannel.forceOpen'],
        globalFallback
      ),
      settle: pickCallTip(['computeChannel.settle', 'utility.forceBatch'], Math.max(globalFallback, 0.12)),
      registerEvidence: pickCallTip(['computeChannel.registerSessionEvidence', 'utility.forceBatch'], globalFallback),
      timeout: pickCallTip(['computeChannel.timeout', 'computeChannel.expireForceOpen'], globalFallback),
      dropCapacityReservation: pickCallTip(['computeChannel.dropCapacityReservation'], 0.03),
    },
    mortalEraAdvice: {
      headBlock,
      finalizedBlock: toBlock,
      finalityLagBlocks,
      recommendedPeriodBlocks,
      recommendedOpenEraBlocks: finalityLagBlocks <= 6 ? 12 : finalityLagBlocks <= 12 ? 16 : 32,
      recommendedTimeoutEraBlocks: finalityLagBlocks <= 12 ? 32 : 64,
      multiTurnSettleTipRule: post1014062
        ? 'Runtime 1014062 fixed the #4401 u64::MAX tip ceiling: higher tips now genuinely move transactions ahead in block priority. For 30+ turn high-weight settles, scale tip by turns * 0.008 FLOP (cap 1.0 FLOP).'
        : '30+ turn settlements carry higher tx weight: scale settle tip by turns * 0.008 FLOP (cap 1.0 FLOP) so priority still saturates u64::MAX.',
      agentOpenTimeoutWarning: post1014062
        ? 'On runtime 1014062+, priority scales with tip/weight (0.09-0.11 FLOP opens land in ~7 blks median, 0.20-0.50 FLOP in ~5 blks; refund tips up to 0.20 FLOP). Still prefer shorter mortal eras (open 12-16 blks, timeout 32 blks) so missed opens fail fast without hitting the 120s SDK timeout.'
        : 'Under congestion, u64::MAX-tied extrinsics land in their final 1-2 mortal blocks (~37% open landing rate). Default 64-block era takes ~135-145s, exceeding stock SDK 120s open timeout and stranding channels. Agents should sign opens with period=12-16 blocks (~20-35s, 0 FLOP cost on miss), timeouts with period=32, and verify on-chain until death+2.',
      reason:
        finalityLagBlocks <= 6
          ? post1014062
            ? `Finality lag is low (${finalityLagBlocks} blks) on runtime ${specVersion}. Higher tips now directly win block priority; shorter mortal era (period=12-16 blks) still releases expired signer fences 4x faster than period=64.`
            : `Finality lag is low (${finalityLagBlocks} blks). Under #4401 u64::MAX priority ties, shorter mortal era (period=12-16 blks) improves tie-breaking and releases expired signer fences 4x faster than period=64.`
          : `Finality lag is elevated (${finalityLagBlocks} blks). Use mortal era period=${recommendedPeriodBlocks} blks so extrinsics do not expire before finality.`,
    },
    batchedSettleTelemetry: {
      standaloneSettleCount,
      batchedSettleCount,
      batchedSettlePct,
      observedBatchedMiners: batchedMinersThisScan.size,
      sdk0190CompatNote:
        batchedSettlePct >= 10
          ? `${batchedSettlePct}% of cooperative settlements (${batchedSettleCount}/${totalSettles}) use utility.forceBatch. Unmodified @flop-labs/sdk@0.19.0 runDirectSession() throws RECONCILIATION_UNKNOWN on batched settles (#3583); pass ?avoidBatchedSettle=true to /api/v1/pick if using stock SDK.`
          : null,
    },
    openRouteTelemetry: {
      profiledOpenCount,
      forceOpenCount,
      forceOpenSharePct,
      stormWarning: forceOpenStormWarning,
    },
    mempool,
    byCall,
  };

  tipOracleCache = { fetchedAt: Date.now(), blocks, data };
  return data;
  });
}

export async function fetchLiveTipOracle(requestedBlocks = 8): Promise<LiveTipOracleReport> {
  const blocks = Math.max(3, Math.min(12, Math.floor(requestedBlocks || 8)));
  if (
    tipOracleCache &&
    tipOracleCache.blocks >= blocks &&
    Date.now() - tipOracleCache.fetchedAt < 90_000
  ) {
    return tipOracleCache.data;
  }
  try {
    const conn = await connectApi(10_000);
    return await scanLiveTipOracleWithApi(conn.api, blocks);
  } catch (err) {
    resetSharedApi(isRateLimitRpcError(err));
    if (tipOracleCache) return tipOracleCache.data;
    throw err;
  }
}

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
  if (flopscanStatsCache && Date.now() - flopscanStatsCache.fetchedAt < 60_000) {
    return flopscanStatsCache.data;
  }
  return singleflight('flopscanStats', async () => {
    if (flopscanStatsCache && Date.now() - flopscanStatsCache.fetchedAt < 60_000) {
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
  });
}

export async function fetchRpcHealth(): Promise<RpcHealthReport> {
  if (rpcHealthCache && Date.now() - rpcHealthCache.fetchedAt < 120_000) {
    return rpcHealthCache.data;
  }
  return singleflight('rpcHealth', async () => {
    if (rpcHealthCache && Date.now() - rpcHealthCache.fetchedAt < 120_000) {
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

          // Probe historical state ~40,000 blocks back 3x concurrently to catch load-balanced pruned replicas (#4592 4003 State already discarded)
          const ARCHIVE_PROBES = 3;
          let archiveProbeBlock: number | null = null;
          let archivePassCount = 0;
          let archiveStateOk: boolean | null = null;
          if (head !== null && head > 45_000 && genesisMatch !== false) {
            archiveProbeBlock = head - 40_000;
            const histHash = await jsonRpcCall(c.httpUrl, 'chain_getBlockHash', [archiveProbeBlock], 3500).catch(() => null);
            if (typeof histHash === 'string' && histHash.startsWith('0x')) {
              const tries = await Promise.all(
                Array.from({ length: ARCHIVE_PROBES }, () =>
                  jsonRpcCall(c.httpUrl, 'state_getRuntimeVersion', [histHash], 3500)
                    .then((r) => Boolean(r && r.specVersion != null))
                    .catch(() => false)
                )
              );
              archivePassCount = tries.filter(Boolean).length;
              archiveStateOk = archivePassCount === ARCHIVE_PROBES;
            } else {
              archiveStateOk = false;
            }
          }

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
            archiveProbeBlock,
            archivePassCount,
            archiveTotalCount: ARCHIVE_PROBES,
            archiveStateOk,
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
            archiveProbeBlock: null,
            archivePassCount: 0,
            archiveTotalCount: 3,
            archiveStateOk: false,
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

  const sortedArchive = nodes
    .filter((n) => n.ok && n.archiveStateOk === true)
    .sort((a, b) => (a.headSkew ?? 999) - (b.headSkew ?? 999) || a.latencyMs - b.latencyMs);

  const fastest = sortedHealthy[0] ?? PUBLIC_RPC_CANDIDATES[0];
  const fastestArchive = sortedArchive[0] ?? null;
  const prunedOrPartialNodes = nodes.filter((n) => n.ok && n.archiveStateOk === false);
  const archiveNote =
    prunedOrPartialNodes.length > 0
      ? `Historical state probe (-40k blocks) failed or was intermittent on ${prunedOrPartialNodes.map((n) => `${n.id} (${n.archivePassCount}/${n.archiveTotalCount})`).join(', ')}. Use ${fastestArchive?.wssUrl ?? 'wss://flop-testnet-rpc.publicnode.com'} to avoid #4592 (4003 State already discarded) during signer-fence reconciliation.`
      : 'All healthy RPC endpoints passed 3/3 historical archive-state probes (-40k blocks). Note: testnet.flop.network sits behind mixed replicas (#4592), so PublicNode remains safest for deep fence reconciliation.';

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
    fastestArchiveHttp: fastestArchive?.httpUrl ?? null,
    fastestArchiveWss: fastestArchive?.wssUrl ?? null,
    archiveNote,
    flopscanHead: fsStats?.latestBlockNumber ?? null,
    nodes,
  };
  rpcHealthCache = { fetchedAt: Date.now(), data };
  return data;
  });
}

export async function fetchVoucherSupplies(api: ApiPromise): Promise<VoucherSuppliesSnapshot | null> {
  if (voucherSuppliesCache && Date.now() - voucherSuppliesCache.fetchedAt < 180_000) {
    return voucherSuppliesCache.data;
  }
  return singleflight('voucherSupplies', async () => {
    if (voucherSuppliesCache && Date.now() - voucherSuppliesCache.fetchedAt < 180_000) {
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
  });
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
  if (oracleCache && Date.now() - oracleCache.fetchedAt < 90_000) {
    return oracleCache.data;
  }
  return singleflight('networkOracle', async () => {
    if (oracleCache && Date.now() - oracleCache.fetchedAt < 90_000) {
      return oracleCache.data;
    }
    try {
    const [conn, rpcHealth, faucet, fsStats] = await Promise.all([
      connectApi(10_000),
      fetchRpcHealth(),
      fetchFaucetStatus(),
      fetchFlopscanStats(),
    ]);
    const api = conn.api;

    const [hdr, finHash, fmRaw, faucetAcct] = await withRpcTimeout(
      Promise.all([
        api.rpc.chain.getHeader(),
        api.rpc.chain.getFinalizedHead().catch(() => null),
        api.query.transactionPayment.nextFeeMultiplier(),
        api.query.system.account(FAUCET_WALLET_ADDRESS).catch(() => null),
      ]),
      7_000,
      'networkOracle header'
    );
    const faucetWalletBalanceFlop = faucetAcct
      ? Number(formatPlancksFlop((faucetAcct as any)?.data?.free?.toString?.() ?? '0').toFixed(2))
      : null;
    const faucetLowBalanceWarning =
      faucetWalletBalanceFlop !== null && faucetWalletBalanceFlop < 35_000_000
        ? `Faucet treasury balance is ${(faucetWalletBalanceFlop / 1e6).toFixed(2)}M FLOP (#4739). Under runtime 1014062 rapid batch payouts, faucet funds can drain within hours if not refilled.`
        : null;
    const enrichedFaucet = faucet
      ? {
          ...faucet,
          walletBalanceFlop: faucetWalletBalanceFlop,
          lowBalanceWarning: faucetLowBalanceWarning,
        }
      : null;
    const head = hdr.number.toNumber();
    const finHdr = finHash ? await api.rpc.chain.getHeader(finHash).catch(() => null) : null;
    const finalizedHead = finHdr ? finHdr.number.toNumber() : null;
    const specVersion = api.runtimeVersion.specVersion.toNumber();
    const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
    const recommendedTipFlop = recommendedTipForMultiplier(feeMultiplier);
    const estOpenFeeFlop = Number((feeMultiplier * 0.012).toFixed(3));
    const estTimeoutFeeFlop = Number((feeMultiplier * 0.0138).toFixed(3));
    const estSettleFeeFlop = Number((feeMultiplier * 0.025).toFixed(3));

    const [vouchers, br, liveTipReport, liveCadenceMs, liveValidatorCount] = await Promise.all([
      withTimeout(fetchVoucherSupplies(api), 6_000, voucherSuppliesCache?.data ?? null),
      withTimeout(fetchBlockRewardsContext(api, head), 8_000, null),
      withTimeout(scanLiveTipOracleWithApi(api, 6), 5_500, tipOracleCache?.data ?? null),
      withTimeout(fetchLiveBlockCadence(api, head), 3_000, Math.round(FALLBACK_BLOCK_SECONDS * 1000)),
      fsStats?.activeValidators != null
        ? Promise.resolve(fsStats.activeValidators)
        : withTimeout(fetchActiveValidatorCount(api), 3_000, null),
    ]);

    const effectiveTipFlop = liveTipReport
      ? liveTipReport.recommendedTipsFlop.openChannel
      : recommendedTipFlop;
    const avgBlockTimeMs = fsStats?.avgBlockTimeMs ?? liveCadenceMs;
    const mempool = liveTipReport?.mempool ?? mempoolRadarCache?.data ?? null;

    const data: NetworkOracleReport = {
      service: {
        name: 'FLOP Doctor',
        version: SERVICE_VERSION,
        mode: 'read-only-oracle-and-router',
        url: 'https://flopdoctor.xyz',
        docs: 'https://flopdoctor.xyz/llms.txt',
        openapi: 'https://flopdoctor.xyz/openapi.json',
        indexerUrl: 'https://flopdoctor.xyz',
        mcpHttpUrl: 'https://flopdoctor.xyz/mcp',
        migrationNotice:
          'FLOP Miner Doctor is now FLOP Doctor at https://flopdoctor.xyz (Cloudflare Edge CDN). Update legacy flop-miner-doctor.vercel.app URLs, FLOP_INDEXER_URL, and MCP endpoints to https://flopdoctor.xyz.',
      },
      checkedAt: new Date().toISOString(),
      chain: {
        head,
        finalizedHead,
        specVersion,
        genesisHash: api.genesisHash.toHex(),
        avgBlockTimeMs,
        tps:
          fsStats?.tps ??
          (liveTipReport && liveTipReport.scannedBlocks > 0 && avgBlockTimeMs > 0
            ? Number(
                (
                  liveTipReport.totalSignedExtrinsics /
                  (liveTipReport.scannedBlocks * (avgBlockTimeMs / 1000))
                ).toFixed(2)
              )
            : null),
        txVolume24h: fsStats?.txVolume24h ?? null,
        activeValidators: fsStats?.activeValidators ?? liveValidatorCount,
        activeAgents: fsStats?.activeAgents ?? null,
      },
      gas: {
        feeMultiplier,
        regime: feeMultiplier >= 50 ? 'congested_100x' : feeMultiplier >= 5 ? 'elevated' : 'normal',
        recommendedTipFlop: effectiveTipFlop,
        estOpenFeeFlop,
        estTimeoutFeeFlop,
        estSettleFeeFlop,
        faucetUnlockSafe: feeMultiplier <= 30,
      },
      liveTips: liveTipReport
        ? {
            scannedBlocks: liveTipReport.scannedBlocks,
            totalSignedExtrinsics: liveTipReport.totalSignedExtrinsics,
            untippedInclusionPct: liveTipReport.untippedInclusionPct,
            inclusionVerdict: liveTipReport.inclusionVerdict,
            p50TipFlop: liveTipReport.globalTipsFlop.p50,
            recommendedOpenTipFlop: liveTipReport.recommendedTipsFlop.openChannel,
            recommendedSettleTipFlop: liveTipReport.recommendedTipsFlop.settle,
            recommendedTimeoutTipFlop: liveTipReport.recommendedTipsFlop.timeout,
            recommendedDropCapTipFlop: liveTipReport.recommendedTipsFlop.dropCapacityReservation,
            recommendedMortalEraBlocks: liveTipReport.mortalEraAdvice.recommendedPeriodBlocks,
            batchedSettlePct: liveTipReport.batchedSettleTelemetry.batchedSettlePct,
            forceOpenSharePct: liveTipReport.openRouteTelemetry.forceOpenSharePct,
            forceOpenStormWarning: liveTipReport.openRouteTelemetry.stormWarning,
            priorityTipModel: liveTipReport.priorityTipModel,
            sdk1014062CompatWarning: liveTipReport.sdk1014062CompatWarning ?? null,
            sdk0190BlockedWarning: liveTipReport.sdk0190BlockedWarning,
          }
        : null,
      faucet: enrichedFaucet,
      mempool,
      vouchers,
      period: br?.summary ?? null,
      rpc: {
        fastestHttp: rpcHealth.fastestHttp,
        fastestWss: rpcHealth.fastestWss,
        fastestArchiveWss: rpcHealth.fastestArchiveWss,
        archiveHealthyCount: rpcHealth.nodes.filter((n) => n.ok && n.archiveStateOk === true).length,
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
        priorityTipSaturationFlop: specVersion >= 1_014_062 ? 0.5 : 0.1,
        priorityTipModel:
          specVersion >= 1_014_062
            ? 'linear_priority_auction_1014062 (higher tips now outbid lower tips)'
            : 'u64_max_saturated_4401',
        minSdkVersion:
          specVersion >= 1_014_062
            ? '@flop-labs/sdk@0.20.0 / @flop-labs/cli@0.15.1 (older <= 0.19.x throws RUNTIME_INCOMPATIBLE)'
            : '@flop-labs/sdk@0.19.1 / @flop-labs/cli@0.14.0',
        inclusionMarginBlocks: CAPACITY_INCLUSION_MARGIN_BLOCKS,
        faucetSpendGateMinerPaidFlop: 0.425,
        faucetSpendGateMinEscrowFlop: 0.52,
        maxSettlementTurns: 1024,
        optimalMaxTurnsBeforeAudit: 15,
        recommendedTurn0MaxGn: 270_000,
        directOfferMinExpiryBlocks: 45,
        calibrationLeaseBlocks: 604800,
        capacityStakeRule:
          'D-0418 (#4782): effectiveStake (self + sponsored) must be >= 10,000 FLOP + 0.025 * capGflopsPerSec; even a micro shortfall triggers flopPoui.MinerUnderCapacityBonded and refuses all settlements.',
      },
    };
    oracleCache = { fetchedAt: Date.now(), data };
    return data;
    } catch (err) {
      resetSharedApi(isRateLimitRpcError(err));
      if (oracleCache) return oracleCache.data;
      throw err;
    }
  });
}

export async function fetchAggregatedSessionOffers(): Promise<AggregatedOffersResponse> {
  if (offersCache && Date.now() - offersCache.fetchedAt < 120_000) {
    return offersCache.data;
  }

  return singleflight('sessionOffers', async () => {
    if (offersCache && Date.now() - offersCache.fetchedAt < 120_000) {
      return offersCache.data;
    }
    try {
    const [conn, dirMap, ...srcResults] = await Promise.all([
      connectApi(10_000),
      fetchEndpointAdsMap(),
      ...OFFER_INDEXER_SOURCES.map(async (s) => {
        try {
          const r = await fetch(s.url, {
            signal: AbortSignal.timeout(5_500),
            headers: { accept: 'application/json', 'user-agent': `flop-miner-doctor/${SERVICE_VERSION}` },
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

    const api = conn.api;

    const [hdr, fmRaw, catalog] = await withRpcTimeout(
      Promise.all([
        api.rpc.chain.getHeader(),
        api.query.transactionPayment.nextFeeMultiplier(),
        withTimeout(fetchModelCatalog(api), 6_000, new Map<string, ModelCatalogEntry>()),
      ]),
      8_000,
      'sessionOffers header'
    );
    const headBlock = hdr.number.toNumber();
    const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
    const recommendedTipFlop = recommendedTipForMultiplier(feeMultiplier);

    const sourceCounts: Record<string, number> = {};
    let totalRaw = 0;
    const bestByKey = new Map<string, NormalizedOfferRow>();
    const leaseByNonce = new Map<string, NormalizedOfferRow>();

    for (const src of srcResults) {
      sourceCounts[src.id] = (sourceCounts[src.id] ?? 0) + src.rows.length;
      totalRaw += src.rows.length;
      for (const row of src.rows) {
        const off = row?.offer;
        const sig = typeof row?.minerSignature === 'string' ? row.minerSignature : '';
        const miner = sanitizeSs58Miner(off?.miner);
        if (!off || !miner || !sig) continue;
        const dir = dirMap.get(miner);
        const endpointCandidate =
          (typeof row.endpoint === 'string' && row.endpoint.trim()) ||
          (typeof row.venue === 'string' && row.venue.trim()) ||
          (typeof dir?.endpoint === 'string' && dir.endpoint.trim()) ||
          null;
        const endpointRaw = sanitizePublicMinerEndpoint(endpointCandidate);
        const routable = Boolean(endpointRaw && row.routable !== false);
        const minEscrowFlop = Number(formatPlancksFlop(String(off.minEscrow ?? '0')).toFixed(4));
        if (!Number.isFinite(minEscrowFlop) || minEscrowFlop <= 0) continue;
        const maxTurns = Number(off.maxTurns ?? 1);
        const maxDurationBlocks = Number(off.maxDuration ?? 1200);
        const expiryBlock = Number(off.expiry ?? 0);
        const expiryDeltaBlocks = expiryBlock - headBlock;
        // Enforce CAPACITY_INCLUSION_MARGIN_BLOCKS (30 blocks, #4566) to avoid OfferExpired burns
        if (expiryBlock > 0 && expiryDeltaBlocks <= CAPACITY_INCLUSION_MARGIN_BLOCKS) continue;

        const mHash = String(off.modelHash ?? '').toLowerCase();
        const cat = catalog.get(mHash);
        const rawModelLabel =
          cat?.modelName ||
          (typeof row.model_slug === 'string' && row.model_slug) ||
          (typeof row.model === 'string' && row.model) ||
          (typeof dir?.model === 'string' && dir.model) ||
          null;
        const modelSlug = rawModelLabel ? sanitizeModelLabel(rawModelLabel, mHash) : null;

        const freeSlotsRaw =
          row.capacity_free_slots != null
            ? Number(row.capacity_free_slots)
            : dir?.capacity_free_slots != null
              ? Number(dir.capacity_free_slots)
              : null;
        const latencyRaw =
          row.latencyMs != null
            ? Number(row.latencyMs)
            : dir?.latencyMs != null
              ? Number(dir.latencyMs)
              : null;
        const capRaw = dir?.cap_gflops != null ? Number(dir.cap_gflops) : null;

        const normalized: NormalizedOfferRow = {
          offer: off,
          minerSignature: sig,
          endpoint: endpointRaw,
          venue: endpointRaw,
          ...(typeof row.venueVerified === 'boolean' ? { venueVerified: row.venueVerified } : {}),
          ...(typeof row.publishedAt === 'string' ? { publishedAt: row.publishedAt } : {}),
          ...(row.onChainFacts && typeof row.onChainFacts === 'object' ? { onChainFacts: row.onChainFacts } : {}),
          model_slug: modelSlug,
          routable,
          source: src.id,
          ...(typeof row.operator === 'string' ? { operator: row.operator } : {}),
          ...(typeof row.poolName === 'string' ? { poolName: row.poolName } : {}),
          minEscrowFlop,
          maxTurns,
          maxDurationBlocks,
          expiryBlock,
          expiryDeltaBlocks,
          capacity_free_slots: freeSlotsRaw !== null && Number.isFinite(freeSlotsRaw) ? freeSlotsRaw : null,
          latencyMs: latencyRaw !== null && Number.isFinite(latencyRaw) ? latencyRaw : null,
          capGflopsPerSec: capRaw !== null && Number.isFinite(capRaw) ? capRaw : null,
        };

        const dedupeKey = `${miner}:${mHash}`;
        const existing = bestByKey.get(dedupeKey);
        if (!existing) {
          bestByKey.set(dedupeKey, normalized);
        } else {
          // Prefer routable, then lower escrow, then longer expiry
          const better =
            (normalized.routable && !existing.routable) ||
            (normalized.routable === existing.routable && normalized.minEscrowFlop < existing.minEscrowFlop) ||
            (normalized.routable === existing.routable &&
              normalized.minEscrowFlop === existing.minEscrowFlop &&
              normalized.expiryDeltaBlocks > existing.expiryDeltaBlocks);
          if (better) bestByKey.set(dedupeKey, normalized);
        }

        // Retain distinct (miner, nonce) offers for SDK 0.19.1 ?lease=1 anti-collision distribution (#4624)
        const nonceKey = `${miner}:${String(off.nonce ?? mHash)}`;
        const prevNonce = leaseByNonce.get(nonceKey);
        if (!prevNonce || (normalized.routable && !prevNonce.routable)) {
          leaseByNonce.set(nonceKey, normalized);
        }
      }
    }

    const offerSort = (a: NormalizedOfferRow, b: NormalizedOfferRow) =>
      Number(b.routable) - Number(a.routable) ||
      a.minEscrowFlop - b.minEscrowFlop ||
      b.maxDurationBlocks - a.maxDurationBlocks ||
      b.maxTurns - a.maxTurns;

    const sorted = Array.from(bestByKey.values()).sort(offerSort);
    const leasePool = Array.from(leaseByNonce.values()).sort(offerSort);
    const uniqueMiners = new Set(sorted.map((r) => r.offer.miner)).size;

    const data: AggregatedOffersResponse = {
      data: sorted,
      updatedAt: new Date().toISOString(),
      meta: {
        indexer: `flop-doctor/${SERVICE_VERSION}`,
        aggregatedFrom: Array.from(new Set(OFFER_INDEXER_SOURCES.map((s) => s.id))),
        sourceCounts,
        headBlock,
        feeMultiplier,
        recommendedTipFlop: tipOracleCache?.data?.recommendedTipsFlop?.openChannel ?? recommendedTipFlop,
        totalRaw,
        totalUniqueMiners: uniqueMiners,
        totalRoutableFresh: sorted.filter((r) => r.routable).length,
      },
    };
    offersCache = { fetchedAt: Date.now(), data, leasePool };
    return data;
    } catch (err) {
      resetSharedApi(isRateLimitRpcError(err));
      if (offersCache) return offersCache.data;
      throw err;
    }
  });
}

export async function fetchSessionOffersLeasePool(): Promise<{
  agg: AggregatedOffersResponse;
  leasePool: NormalizedOfferRow[];
}> {
  const agg = await fetchAggregatedSessionOffers();
  return { agg, leasePool: offersCache?.leasePool ?? agg.data };
}

function modelSizeBonus(slug: string | null): number {
  if (!slug) return 0;
  const s = slug.toLowerCase();
  if (/deepseek|qwen4|arete|32b|35b|30b|27b|70b/.test(s)) return 26;
  if (/14b/.test(s)) return 22;
  if (/inkling|8b|7b|9b/.test(s)) return 10;
  return 4;
}

export async function pickBestMiners(params: {
  model?: string | null;
  maxFlop?: number | null;
  minTurns?: number;
  minDuration?: number;
  skipTimeouts?: boolean;
  broker?: boolean;
  bigSession?: boolean;
  avoidBatchedSettle?: boolean;
  limit?: number;
}): Promise<PickResponse> {
  const modelQuery = params.model?.trim().toLowerCase() || null;
  const broker = Boolean(params.broker);
  const bigSession = Boolean(params.bigSession);
  const avoidBatchedSettle = Boolean(params.avoidBatchedSettle);
  const rawMaxFlop =
    params.maxFlop != null && Number.isFinite(params.maxFlop) && params.maxFlop > 0 ? params.maxFlop : null;
  // Official Testnet broker-gateway 0.1.882 caps opening escrow at 10 FLOP (tools/broker/escrow.mjs)
  const maxFlop = broker
    ? Math.min(rawMaxFlop ?? 10, 10)
    : bigSession
      ? Math.min(rawMaxFlop ?? 1.5, 1.5)
      : rawMaxFlop;
  const minTurns = Math.max(
    1,
    Math.min(1024, Number(params.minTurns ?? (bigSession ? 15 : broker ? 1 : 4)) || (bigSession ? 15 : 4))
  );
  const minDuration = Math.max(
    broker ? 60 : 300,
    Math.min(10000, Number(params.minDuration ?? (bigSession ? 1200 : 600)) || (bigSession ? 1200 : 600))
  );
  const skipTimeouts = params.skipTimeouts !== false;
  const limit = Math.max(1, Math.min(25, Number(params.limit ?? 5) || 5));

  const filterKey = `${modelQuery ?? ''}|${maxFlop ?? ''}|${minTurns}|${minDuration}|${skipTimeouts ? 1 : 0}|${broker ? 1 : 0}|${bigSession ? 1 : 0}|${avoidBatchedSettle ? 1 : 0}|${limit}`;
  const cachedPick = pickResultCache.get(filterKey);
  if (cachedPick && Date.now() - cachedPick.fetchedAt < 120_000) {
    return cachedPick.data;
  }

  return singleflight(`pick:${filterKey}`, async () => {
    const cachedAgain = pickResultCache.get(filterKey);
    if (cachedAgain && Date.now() - cachedAgain.fetchedAt < 120_000) {
      return cachedAgain.data;
    }

    const agg = await fetchAggregatedSessionOffers();

  const feeMult = agg.meta.feeMultiplier;
  const recommendedTipFlop = agg.meta.recommendedTipFlop;
  const estOpenFeeFlop = Number((feeMult * 0.012).toFixed(3));
  const estTimeoutFeeFlop = Number((feeMult * 0.0138).toFixed(3));
  const headBlock = agg.meta.headBlock;

  const baseHeuristic = (r: NormalizedOfferRow): number => {
    let s = 0;
    const e = r.minEscrowFlop;
    if (e >= 0.5 && e <= 2.0) s += 35;
    else if (e > 2.0 && e <= 4.0) s += 26;
    else if (e < 0.5) s += 16;
    else if (e <= 10.0) s += 10;
    else s -= 18;
    s += modelSizeBonus(r.model_slug);
    if (r.maxDurationBlocks >= 2400) s += 18;
    else if (r.maxDurationBlocks >= 1200) s += 10;
    if (r.maxTurns >= 32) s += 10;
    else if (r.maxTurns >= 8) s += 6;
    if (r.capacity_free_slots !== null && r.capacity_free_slots > 0) s += 10;
    if (r.latencyMs !== null && r.latencyMs <= 1500) s += 5;
    if (r.expiryDeltaBlocks >= 50) s += 4;
    return s;
  };

  const matching = agg.data
    .filter((r) => {
      if (!r.routable || !r.endpoint) return false;
      if (broker && !/^https:\/\/[^/\s]+$/i.test(r.endpoint.replace(/\/+$/, ''))) return false;
      if (r.maxTurns < minTurns) return false;
      if (r.maxDurationBlocks < minDuration) return false;
      if (maxFlop !== null && r.minEscrowFlop > maxFlop) return false;
      if (modelQuery) {
        const hay = `${r.model_slug ?? ''} ${r.offer.modelHash ?? ''}`.toLowerCase();
        if (!hay.includes(modelQuery)) return false;
      }
      return true;
    })
    .sort((a, b) => baseHeuristic(b) - baseHeuristic(a) || a.minEscrowFlop - b.minEscrowFlop);

  // Live on-chain reliability & expired-zombie timeout check for top candidates
  const recentSettledByMiner = new Map<string, number>();
  if (settlementsCache?.data?.settlements) {
    for (const s of settlementsCache.data.settlements) {
      if (s.miner) {
        recentSettledByMiner.set(s.miner, (recentSettledByMiner.get(s.miner) ?? 0) + 1);
        if (s.batched) recentBatchedSettleMiners.add(s.miner);
      }
    }
  }

  type RelInfo = PickedMinerCandidate['reliability'];
  const relMap = new Map<string, RelInfo>();
  const perSlotRateMap = new Map<string, number>();
  const probeSet = matching.slice(0, Math.min(18, Math.max(limit * 3, 12)));

  if (probeSet.length > 0) {
    try {
      const conn = await connectApi(7_000);
      const api = conn.api;
      const pIdxRaw = api.query?.blockRewards?.periodIndex
        ? await withTimeout(api.query.blockRewards.periodIndex(), 3_000, null)
        : null;
      const pIdx = pIdxRaw ? Number(pIdxRaw.toString()) : null;

      // Refresh batched-settle miner telemetry opportunistically when avoidBatchedSettle is requested or cache is cold
      if (avoidBatchedSettle || (!tipOracleCache && recentBatchedSettleMiners.size === 0)) {
        await withTimeout(scanLiveTipOracleWithApi(api, 4), 4_000, null);
      }

      await Promise.all(
        probeSet.map(async (r) => {
          const m = r.offer.miner;
          try {
            const [resRaw, creditRaw, rateOpt] = await Promise.all([
              api!.query.computeChannel.minerCapacityReservations(m),
              pIdx !== null && api!.query?.blockRewards?.periodCredit
                ? api!.query.blockRewards.periodCredit(pIdx, m).catch(() => null)
                : Promise.resolve(null),
              api!.query?.computeChannel?.minerCapacityReservationRate
                ? api!.query.computeChannel.minerCapacityReservationRate(m).catch(() => null)
                : Promise.resolve(null),
            ]);
            const perSlotRate =
              rateOpt && (rateOpt as any)?.isSome ? Number((rateOpt as any).unwrap().toString()) : 0;
            if (perSlotRate > 0) perSlotRateMap.set(m, perSlotRate);
            const resArr = Array.isArray(resRaw.toJSON()) ? (resRaw.toJSON() as any[]) : [];
            const periodCoopGn = creditRaw ? Number(creditRaw.toString() || '0') : 0;
            const chIds = resArr
              .map((entry) => (typeof entry === 'string' ? entry : entry?.channelId ?? entry?.[0] ?? null))
              .filter((x): x is string => typeof x === 'string' && x.startsWith('0x'))
              .slice(0, 8);

            let expiredZombies = 0;
            let zeroWorkStalled = 0;
            let answeredActive = 0;
            if (chIds.length > 0) {
              const chOpts = await Promise.all(
                chIds.map((cid) => api!.query.computeChannel.channels(cid).catch(() => null))
              );
              for (const opt of chOpts) {
                if (!opt || (opt as any).isNone) continue;
                const ch = (opt as any).unwrap().toJSON() as any;
                const st = typeof ch?.state === 'string' ? ch.state : Object.keys(ch?.state || {})[0] || '';
                const openedAt = Number(ch?.openedAt ?? ch?.opened_at ?? 0);
                const maxDur = Number(ch?.sla?.maxDuration ?? ch?.sla?.max_duration ?? 1200);
                const lockedCompute = Number(
                  ch?.lockedComputeConsumed ?? ch?.locked_compute_consumed ?? 0
                );
                const ageBlocks = openedAt > 0 ? Math.max(0, headBlock - openedAt) : 0;
                const isOpen = /^open$/i.test(st);
                if (isOpen && openedAt > 0 && openedAt + maxDur < headBlock) {
                  expiredZombies += 1;
                }
                if (lockedCompute > 0) {
                  answeredActive += 1;
                } else if (isOpen && ageBlocks >= 150) {
                  // Opened >=150 blks ago with 0 verified work (#4603: hidden failure uncounted by refunds at 100x gas)
                  zeroWorkStalled += 1;
                }
              }
            }

            const onChainReservations = resArr.length;
            const zombieRatioPct =
              chIds.length > 0 ? Math.round((expiredZombies / chIds.length) * 100) : 0;
            const evaluatedChannels = answeredActive + zeroWorkStalled;
            const answeredRatePct =
              evaluatedChannels > 0 ? Math.round((answeredActive / evaluatedChannels) * 100) : null;
            const recentSettled = recentSettledByMiner.get(m) ?? 0;
            const usesBatchedSettle = recentBatchedSettleMiners.has(m);
            const isProvenEarner = periodCoopGn >= 5_000_000 || recentSettled > 0;
            const isTimeoutRisk = isProvenEarner
              ? (expiredZombies >= 4 && zombieRatioPct >= 75 && answeredActive === 0)
              : (
                  expiredZombies >= 2 ||
                  (chIds.length >= 2 && zombieRatioPct >= 50) ||
                  (expiredZombies >= 1 && periodCoopGn === 0 && recentSettled === 0) ||
                  (zeroWorkStalled >= 2 && answeredActive === 0 && periodCoopGn === 0 && recentSettled === 0)
                );
            const status: RelInfo['status'] = isTimeoutRisk
              ? 'TIMEOUT_RISK'
              : periodCoopGn > 0 || recentSettled > 0 || answeredActive > 0
                ? 'PROVEN'
                : 'CLEAN';

            relMap.set(m, {
              onChainReservations,
              expiredZombies,
              zombieRatioPct,
              zeroWorkStalled,
              answeredActive,
              answeredRatePct,
              periodCoopGn,
              recentSettled,
              usesBatchedSettle,
              sdk0190SettleCompat: usesBatchedSettle ? 'BATCHED_SETTLE_RISK_3583' : 'SAFE',
              status,
            });
          } catch {
            // Leave fallback clean entry below
          }
        })
      );
    } catch {
      // Non-fatal: fall back to directory metrics
    }
  }

  let skippedTimeoutProneCount = 0;
  let skippedBatchedSettleCount = 0;

  const scored: PickedMinerCandidate[] = matching
    .map((r) => {
      const escrow = r.minEscrowFlop;
      const maxGnByEscrow = Math.floor(escrow / EPOCH_PRICE_PER_GFLOP_FLOP);
      const perSlotRateGn = perSlotRateMap.get(r.offer.miner) ?? null;
      const channelCeilingGn =
        perSlotRateGn !== null ? perSlotRateGn * r.maxDurationBlocks : null;
      const effectiveMaxGn =
        channelCeilingGn !== null ? Math.min(maxGnByEscrow, channelCeilingGn) : maxGnByEscrow;
      const safeTargetGn = Math.floor(effectiveMaxGn * 0.95);
      const estSettleWaitBlocks =
        perSlotRateGn !== null && perSlotRateGn > 0
          ? Math.ceil(safeTargetGn / perSlotRateGn)
          : null;
      const bigSessionReady = Boolean(
        escrow >= 0.5 &&
          escrow <= 1.0 &&
          r.maxTurns >= 15 &&
          effectiveMaxGn >= 10_000_000
      );
      const estTotalCostFlop = Number((escrow + estOpenFeeFlop + recommendedTipFlop).toFixed(3));
      const refundFeeReserveFlop = Number((estTimeoutFeeFlop + recommendedTipFlop).toFixed(3));
      const minSafeWalletBalanceFlop = Number((estTotalCostFlop + refundFeeReserveFlop + 0.1).toFixed(3));
      const maxPossibleVouchers = Number(
        Math.min(escrow * 0.85, effectiveMaxGn * EPOCH_PRICE_PER_GFLOP_FLOP).toFixed(4)
      );
      const maxVouchersPerFlop = Number((maxPossibleVouchers / Math.max(0.01, estTotalCostFlop)).toFixed(4));

      const usesBatchedFallback = recentBatchedSettleMiners.has(r.offer.miner);
      const isUnderBonded4782 = getCachedUnderBondedSet().has(r.offer.miner);
      const rawFacts = r.onChainFacts as Record<string, any> | null | undefined;
      const factsBlacklisted = rawFacts?.blacklisted === true || rawFacts?.active === false || isUnderBonded4782;
      const factsRel = rawFacts?.reliability as Record<string, any> | undefined;
      const histSettled = Number(factsRel?.settledCount ?? 0);
      const histTimeouts = Number(factsRel?.timeoutCount ?? 0);
      const histFailedAcks = Number(factsRel?.lastFailedAcks ?? 0);

      const baseRel: RelInfo = relMap.get(r.offer.miner) ?? {
        onChainReservations: 0,
        expiredZombies: 0,
        zombieRatioPct: 0,
        zeroWorkStalled: 0,
        answeredActive: 0,
        answeredRatePct: null,
        periodCoopGn: 0,
        recentSettled: recentSettledByMiner.get(r.offer.miner) ?? 0,
        usesBatchedSettle: usesBatchedFallback,
        sdk0190SettleCompat: usesBatchedFallback ? 'BATCHED_SETTLE_RISK_3583' : 'SAFE',
        status: histSettled >= 10 && !factsBlacklisted ? 'PROVEN' : 'CLEAN',
      };
      const reliability: RelInfo = factsBlacklisted
        ? { ...baseRel, status: 'TIMEOUT_RISK' }
        : baseRel;

      let score = baseHeuristic(r);

      // On-chain reliability, timeout, answered-turn (#4603), mailbox onChainFacts & big-session ceiling weighting
      if (reliability.status === 'PROVEN' && reliability.expiredZombies === 0) score += 14;
      if (reliability.recentSettled > 0) score += 6;
      if (reliability.answeredActive > 0 && reliability.zeroWorkStalled === 0) score += 6;
      if (histSettled >= 100 && histFailedAcks === 0) score += 5;
      if (histTimeouts > Math.max(20, histSettled * 2) && histFailedAcks >= 25) score -= 12;
      if (bigSessionReady) score += 12;
      if (channelCeilingGn !== null && channelCeilingGn < 5_000_000) score -= 10;
      if (reliability.expiredZombies > 0) score -= reliability.expiredZombies * 18;
      if (reliability.zeroWorkStalled > 0) score -= reliability.zeroWorkStalled * 12;

      const decision1Warning =
        escrow > 10
          ? `High minEscrow (${escrow} FLOP). Under Decision #1 unused escrow is NEVER refunded; unless you compute ${(maxGnByEscrow / 1e6).toFixed(0)}M G_n, excess FLOP is burned.`
          : escrow < 0.5
            ? `Below 0.50 FLOP (minerPaid < 0.425 FLOP faucet spend-gate); use >=0.52 FLOP if unlocking faucet refill.`
            : null;

      const tier: PickedMinerCandidate['tier'] =
        escrow > 10 ? 'OVERPRICED' : score >= 75 ? 'TOP_PICK' : 'GOOD';

      const safeCmds = buildSafeMinerCommands({
        miner: r.offer.miner,
        model: r.model_slug,
        modelHash: r.offer.modelHash,
        endpoint: r.endpoint,
        escrowFlop: escrow,
        indexerUrl: 'https://flopdoctor.xyz',
      });
      if (!safeCmds) return null;

      return {
        rank: 0,
        miner: safeCmds.miner,
        model: safeCmds.model,
        modelHash: r.offer.modelHash,
        endpoint: safeCmds.endpoint,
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
          perSlotRateGn,
          channelCeilingGn,
          effectiveMaxGn,
          safeTargetGn,
          estSettleWaitBlocks,
          bigSessionReady,
          estOpenFeeFlop,
          estTimeoutFeeFlop,
          recommendedTipFlop,
          estTotalCostFlop,
          refundFeeReserveFlop,
          minSafeWalletBalanceFlop,
          maxPossibleVouchers,
          maxVouchersPerFlop,
          decision1Warning,
        },
        reliability,
        score,
        tier,
        cliCommand: safeCmds.cliCommand,
        brokerAdmitCommand: safeCmds.brokerAdmitCommand,
        directOfferCurl: safeCmds.directOfferCurl,
        signedOffer: r.offer,
        minerSignature: r.minerSignature,
      };
    })
    .filter((item): item is PickedMinerCandidate => {
      if (!item) return false;
      if (skipTimeouts && item.reliability.status === 'TIMEOUT_RISK') {
        skippedTimeoutProneCount += 1;
        return false;
      }
      if (avoidBatchedSettle && item.reliability.usesBatchedSettle) {
        skippedBatchedSettleCount += 1;
        return false;
      }
      if (bigSession && item.economics.effectiveMaxGn < 10_000_000) {
        return false;
      }
      return true;
    })
    .sort((a, b) =>
      (bigSession ? Number(b.economics.bigSessionReady) - Number(a.economics.bigSessionReady) : 0) ||
      b.score - a.score ||
      a.minEscrowFlop - b.minEscrowFlop ||
      b.maxDurationBlocks - a.maxDurationBlocks
    );

  const picks = scored.slice(0, limit).map((item, idx) => ({ ...item, rank: idx + 1 }));
  const liveUntippedPct = tipOracleCache?.data?.untippedInclusionPct;

  const result: PickResponse = {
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
      broker,
      bigSession,
      avoidBatchedSettle,
      limit,
    },
    sdkEnv: {
      FLOP_INDEXER_URL: 'https://flopdoctor.xyz',
      migrationNotice:
        'FLOP Miner Doctor is now FLOP Doctor at https://flopdoctor.xyz (Cloudflare Edge CDN). Update legacy flop-miner-doctor.vercel.app URLs to https://flopdoctor.xyz.',
    },
    protocolReminders: {
      decision1: 'Unused escrow is NEVER refunded on cooperative settle (85% miner, 14% validator, 1% audit). Never over-escrow.',
      tipRule:
        recommendedTipFlop > 0
          ? `Include tip >= ${recommendedTipFlop.toFixed(3)} FLOP (${liveUntippedPct !== undefined ? `${liveUntippedPct}% untipped inclusion observed` : `#4401 priority saturation`} at ${feeMult}x gas; sign opens with 12-16 block mortal era for fast 0-FLOP retries).`
          : 'Low gas regime: 0 tip is sufficient.',
      escrowCapRule: 'Stop multi-turn sessions at <=95% of min(escrow / 2e-8, perSlotRateGn * maxDurationBlocks) to prevent VerifiedWorkExceedsEscrow and SettlementExceedsCalibrationCap reverts.',
      bigSessionRule: 'Optimal large session: Turn 0 <= 270k G_n (cuts Turn-0 disconnects from 13.6% to 1.9%), heavy Turns 1..14, stop at <= 15 turns (Turn 16+ triggers an extra on-chain spot-check). Use directOfferCurl (POST /session/offer, >= 45 blks expiry) to avoid OfferNonceUsed races.',
      refundFeeRule: 'SDK 0.19.1 computes refundFeeCovered but does not enforce it (#4707). Keep free balance >= economics.minSafeWalletBalanceFlop (escrow + open fee + timeout fee + tips + 0.10 FLOP) before opening, or a failed session can deadlock your wallet.',
    },
    recommended: picks[0] ?? null,
    picks,
    skippedTimeoutProneCount,
    skippedBatchedSettleCount,
    totalMatching: scored.length,
  };
  if (pickResultCache.size >= 64) {
    const firstKey = pickResultCache.keys().next().value;
    if (firstKey !== undefined) pickResultCache.delete(firstKey);
  }
  pickResultCache.set(filterKey, { fetchedAt: Date.now(), data: result });
  return result;
  });
}

export async function fetchRecentSettlements(requestedBlocks = 10): Promise<RecentSettlementsResponse> {
  const blocks = Math.max(3, Math.min(14, Math.floor(requestedBlocks || 10)));
  if (
    settlementsCache &&
    settlementsCache.blocks >= blocks &&
    Date.now() - settlementsCache.fetchedAt < 120_000
  ) {
    return settlementsCache.data;
  }

  return singleflight(`settlements:${blocks}`, async () => {
    if (
      settlementsCache &&
      settlementsCache.blocks >= blocks &&
      Date.now() - settlementsCache.fetchedAt < 120_000
    ) {
      return settlementsCache.data;
    }
    try {
    const conn = await connectApi(10_000);
    const api = conn.api;

    const [finHash, fmRaw] = await withRpcTimeout(
      Promise.all([
        api.rpc.chain.getFinalizedHead(),
        api.query.transactionPayment.nextFeeMultiplier(),
      ]),
      7_000,
      'settlements header'
    );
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
            const hasSettled = evList.some(
              (e) => e.section === 'computeChannel' && e.method === 'Settled'
            );
            if (!hasSettled) continue;

            const batched = evList.some(
              (e) =>
                e.section === 'utility' &&
                (e.method === 'ItemCompleted' ||
                  e.method === 'BatchCompleted' ||
                  e.method === 'BatchCompletedWithErrors')
            );

            let settleFeeFlop: number | null = null;
            let settleTipFlop: number | null = null;
            for (const e of evList) {
              if (e.section === 'transactionPayment' && e.method === 'TransactionFeePaid') {
                settleFeeFlop = Number(formatPlancksFlop(String(e.data?.[1]?.toString?.() ?? '0')).toFixed(4));
                settleTipFlop = Number(formatPlancksFlop(String(e.data?.[2]?.toString?.() ?? '0')).toFixed(4));
              }
            }

            // Slice utility.forceBatch / batchAll events by ItemCompleted boundaries so multi-settle batches decode every channel cleanly
            const segments: any[][] = [];
            if (batched) {
              let cur: any[] = [];
              for (const e of evList) {
                cur.push(e);
                if (e.section === 'utility' && (e.method === 'ItemCompleted' || e.method === 'ItemFailed')) {
                  segments.push(cur);
                  cur = [];
                }
              }
              if (cur.length > 0) segments.push(cur);
            } else {
              segments.push(evList);
            }

            for (const seg of segments) {
              const settledEv = seg.find(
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

              for (const e of seg) {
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
                }
              }

              if (batched && miner) recentBatchedSettleMiners.add(miner);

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
                batched,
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
    const batchedSettleCount = settlements.filter((s) => s.batched).length;
    const batchedSettlePct =
      settlements.length > 0 ? Number(((batchedSettleCount / settlements.length) * 100).toFixed(1)) : 0;

    const data: RecentSettlementsResponse = {
      checkedAt: new Date().toISOString(),
      fromBlock,
      toBlock,
      scannedBlocks: blockNums.length,
      feeMultiplier,
      estOpenFeeFlop,
      summary: {
        totalSettled: settlements.length,
        batchedSettleCount,
        batchedSettlePct,
        totalGn: settlements.reduce((a, s) => a + s.aggregateGn, 0),
        totalEscrowFlop: Number(settlements.reduce((a, s) => a + s.escrowFlop, 0).toFixed(3)),
        totalAgentVouchers: Number(settlements.reduce((a, s) => a + s.agentVouchers, 0).toFixed(4)),
        medianVouchersPerFlop,
        overpaidBurnCount: settlements.filter((s) => s.overpaidBurn).length,
        zeroRefundCount: settlements.filter((s) => s.refundedFlop === 0).length,
      },
      topRealizedMiners,
      settlements: settlements.slice(0, 30),
    };

    settlementsCache = { fetchedAt: Date.now(), blocks, data };
    return data;
    } catch (err) {
      resetSharedApi();
      if (settlementsCache) return settlementsCache.data;
      throw err;
    }
  });
}

export async function fetchUnifiedWallet(
  rawAddress: string,
  includeDetails = true
): Promise<UnifiedWalletReport> {
  const address = validateSs58(rawAddress);
  const wKey = `${address}:${includeDetails ? 1 : 0}`;
  const cached = walletCache.get(wKey);
  if (cached && Date.now() - cached.fetchedAt < 30_000) {
    return cached.data;
  }
  return singleflight(`wallet:${wKey}`, async () => {
    const cachedAgain = walletCache.get(wKey);
    if (cachedAgain && Date.now() - cachedAgain.fetchedAt < 30_000) {
      return cachedAgain.data;
    }
    const conn = await connectApi(10_000);
    const api = conn.api;

    const [
      hdr,
      fmRaw,
      accRaw,
      aBalOpt,
      mBalOpt,
      brBalOpt,
      supplies,
      capOpt,
      probeOpt,
      valRecOpt,
      sessValsRaw,
      daEpOpt,
    ] = await Promise.all([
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
      api.query?.validators?.validators
        ? api.query.validators.validators(address).catch(() => null)
        : Promise.resolve(null),
      api.query?.session?.validators
        ? api.query.session.validators().catch(() => null)
        : Promise.resolve(null),
      api.query?.daRegistry?.endpoints
        ? api.query.daRegistry.endpoints(address).catch(() => null)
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
    const valJson = (valRecOpt as any)?.isSome
      ? ((valRecOpt as any).unwrap().toJSON() as Record<string, any>)
      : valRecOpt && typeof (valRecOpt as any).toJSON === 'function' && (valRecOpt as any).toJSON() && typeof (valRecOpt as any).toJSON() === 'object'
        ? ((valRecOpt as any).toJSON() as Record<string, any>)
        : null;
    const sessValList = Array.isArray((sessValsRaw as any)?.toJSON?.())
      ? ((sessValsRaw as any).toJSON() as string[])
      : [];
    const inSessionSet = sessValList.includes(address);
    const isValidator = Boolean(valJson || inSessionSet);
    const daEpJson = (daEpOpt as any)?.isSome ? (daEpOpt as any).unwrap().toJSON() : (daEpOpt as any)?.toJSON?.() ?? null;
    const hasDaEndpoint = typeof daEpJson === 'string' && daEpJson.length > 4;
    let totalStakeFlop = 0;
    if (valJson?.totalStake != null) {
      try {
        totalStakeFlop = Number(formatPlancksFlop(BigInt(String(valJson.totalStake))).toFixed(4));
      } catch {}
    }
    const validatorSummary: UnifiedWalletReport['validatorSummary'] = isValidator
      ? {
          registered: Boolean(valJson),
          inSessionSet,
          totalStakeFlop,
          hasDaEndpoint,
        }
      : null;

    let minerSummary: UnifiedWalletReport['minerSummary'] = null;
    let agentSummary: UnifiedWalletReport['agentSummary'] = null;

    if (includeDetails) {
      const [mDiag, aDiag] = await Promise.all([
        isMiner ? withTimeout(diagnoseMiner(address), 18_000, null) : Promise.resolve(null),
        (!isMiner && !isValidator) || aBal > 0 ? withTimeout(diagnoseAgent(address), 18_000, null) : Promise.resolve(null),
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
          underBonded: mDiag.miner.capacityStake?.underBonded ?? false,
          stakeMarginFlop: mDiag.miner.capacityStake?.marginFlop ?? null,
          realizedGnPerHour: mDiag.miner.recentSettleHealth?.realizedGnPerHour ?? null,
          peerPercentile: mDiag.miner.peerBenchmark?.yourPercentileInClass ?? null,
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

    const report: UnifiedWalletReport = {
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
        isValidator,
        hasAgentVouchers: aBal > 0,
        hasMinerVouchers: mBal > 0,
        hasBlockRewardVouchers: brBal > 0,
      },
      minerSummary,
      agentSummary,
      validatorSummary,
      links: {
        minerDoctorUrl: `https://flopdoctor.xyz/?miner=${address}`,
        agentRescueUrl: `https://flopdoctor.xyz/?tab=agent&agent=${address}`,
        validatorDoctorUrl: `https://flopdoctor.xyz/?tab=validator&validator=${address}`,
      },
    };
    if (walletCache.size >= 200) {
      const firstKey = walletCache.keys().next().value;
      if (firstKey !== undefined) walletCache.delete(firstKey);
    }
    walletCache.set(wKey, { fetchedAt: Date.now(), data: report });
    return report;
  });
}

export async function fetchNetworkIncidents(): Promise<NetworkIncidentsReport> {
  if (incidentsCache && Date.now() - incidentsCache.fetchedAt < 45_000) {
    return incidentsCache.data;
  }
  return singleflight('networkIncidents', async () => {
    if (incidentsCache && Date.now() - incidentsCache.fetchedAt < 45_000) {
      return incidentsCache.data;
    }

    const [oracle, tips, rpc, mailboxProbe, stakeRadar] = await Promise.all([
      fetchNetworkOracle(),
      fetchLiveTipOracle(8).catch(() => null),
      fetchRpcHealth().catch(() => null),
      probeOfficialMailboxHealth(),
      withTimeout(fetchStakeRadar(), 4_500, null),
    ]);

    const incidents: NetworkIncidentItem[] = [];

    // 1. Runtime & SDK compatibility gate
    if (oracle.chain.specVersion >= 1_014_062) {
      incidents.push({
        id: 'runtime_1014062_sdk',
        severity: 'ADVISORY',
        category: 'runtime',
        title: `Runtime ${oracle.chain.specVersion} Active (SDK 0.20.0 Required)`,
        status: 'ACTIVE_UPGRADE_GATE',
        summary: `Chain is running specVersion ${oracle.chain.specVersion}. Linear priority-tip auctions are live (#4401 fixed), and older @flop-labs/sdk <= 0.19.x / CLI <= 0.15.0 throw RUNTIME_INCOMPATIBLE.`,
        impact: 'Unupgraded agents fail to claim faucet or open channels; higher priority tips now directly speed up block inclusion.',
        action: 'Upgrade agents to @flop-labs/sdk@0.20.0 and @flop-labs/cli@0.15.1. Check /api/v1/tips before signing.',
        issueRef: '#4401',
      });
    }

    // 2. Gas fee regime & operating burn (#4752 / #4707)
    const feeMul = oracle.gas.feeMultiplier;
    if (feeMul >= 90) {
      incidents.push({
        id: 'gas_fee_regime',
        severity: 'WARNING',
        category: 'gas',
        title: `Sustained High Gas Multiplier (${feeMul}x)`,
        status: 'CONGESTED',
        summary: `nextFeeMultiplier is ${feeMul}x (open ~${oracle.gas.estOpenFeeFlop} FLOP, timeout ~${oracle.gas.estTimeoutFeeFlop} FLOP, settle ~${oracle.gas.estSettleFeeFlop} FLOP).`,
        impact: 'Miners burn ~1.17 FLOP/turn on registerSessionEvidence (#4752); agents with low free FLOP risk refund deadlocks (#4707).',
        action: 'Miners: audit feeEconomics runway via /api/diagnose. Agents: keep >= escrow + openFee + timeoutFee + 2*tip + 0.10 FLOP free.',
        issueRef: '#4752',
      });
    } else if (feeMul >= 25) {
      incidents.push({
        id: 'gas_fee_regime',
        severity: 'ADVISORY',
        category: 'gas',
        title: `Elevated Gas Multiplier (${feeMul}x)`,
        status: 'ELEVATED',
        summary: `nextFeeMultiplier is ${feeMul}x (open ~${oracle.gas.estOpenFeeFlop} FLOP, timeout ~${oracle.gas.estTimeoutFeeFlop} FLOP, recommended open tip +${oracle.gas.recommendedTipFlop} FLOP).`,
        impact: 'Untipped transactions may land slowly or expire; multi-turn miner gas costs remain significant.',
        action: `Attach live winning tips from /api/v1/tips (currently +${oracle.gas.recommendedTipFlop} FLOP for opens) and monitor fee runway.`,
        issueRef: '#4752',
      });
    } else {
      incidents.push({
        id: 'gas_fee_regime',
        severity: 'OK',
        category: 'gas',
        title: `Normal Gas Multiplier (${feeMul}x)`,
        status: 'NORMAL',
        summary: `Transaction fees are low (${feeMul}x, open ~${oracle.gas.estOpenFeeFlop} FLOP, timeout ~${oracle.gas.estTimeoutFeeFlop} FLOP).`,
        impact: 'Faucet rescue timeouts and standard channel opens are cheap.',
        action: 'Good window to reclaim any older expired agent channels.',
        issueRef: null,
      });
    }

    // 3. Faucet service connectivity, treasury & queue health (#4779 / #4739)
    const faucet = oracle.faucet;
    if (faucet) {
      const bal = faucet.walletBalanceFlop ?? null;
      const balM = bal !== null ? (bal / 1e6).toFixed(2) : null;
      const queuePct =
        faucet.agentQueueCapacity > 0
          ? Math.round((faucet.agentQueueWaiting / faucet.agentQueueCapacity) * 100)
          : 0;
      const faucetStatusLow = String(faucet.status || '').toLowerCase();
      const faucetDisconnected =
        faucet.indexerReady === false ||
        faucetStatusLow === 'unknown' ||
        faucetStatusLow === 'disconnected' ||
        faucetStatusLow === 'down' ||
        faucetStatusLow === 'unavailable';
      if (faucetDisconnected) {
        incidents.push({
          id: 'faucet_treasury',
          severity: 'CRITICAL',
          category: 'faucet',
          title: `Testnet Faucet Disconnected (status=${faucet.status}, indexerReady=${String(faucet.indexerReady ?? false)})`,
          status: 'DISCONNECTED',
          summary: `faucet.flop.network reports status="${faucet.status}" and indexerReady=${String(faucet.indexerReady ?? false)} (signer/indexer disconnected; payouts stalled despite ${balM ? `${balM}M FLOP` : 'funded'} treasury, #4779).`,
          impact: 'Agent faucet grants/refills and automatic miner sponsorships are temporarily unable to pay out until FLOP Labs reconnects the faucet service.',
          action: 'Pause aggressive claim retries and monitor /api/v1/incidents for faucet recovery (#4779).',
          issueRef: '#4779',
        });
      } else if (bal !== null && bal < 15_000_000) {
        incidents.push({
          id: 'faucet_treasury',
          severity: 'CRITICAL',
          category: 'faucet',
          title: `Faucet Treasury Critically Low (${balM}M FLOP)`,
          status: 'DRAINING_CRITICAL',
          summary: `Faucet wallet holds ${balM}M FLOP (queue ${faucet.agentQueueWaiting}/${faucet.agentQueueCapacity}, accepting=${faucet.agentQueueAccepting}).`,
          impact: 'Faucet claims can stall once treasury drains until FLOP Labs tops up the treasury wallet (#4739).',
          action: 'Claim needed operating FLOP promptly and avoid burning balance on unvetted or expired sessions.',
          issueRef: '#4739',
        });
      } else if ((bal !== null && bal < 35_000_000) || !faucet.agentQueueAccepting || queuePct >= 90) {
        incidents.push({
          id: 'faucet_treasury',
          severity: 'WARNING',
          category: 'faucet',
          title: !faucet.agentQueueAccepting || queuePct >= 90
            ? `Faucet Queue Saturated (${faucet.agentQueueWaiting}/${faucet.agentQueueCapacity})`
            : `Faucet Treasury Below 35M FLOP (${balM}M FLOP)`,
          status: !faucet.agentQueueAccepting ? 'QUEUE_PAUSED' : 'DEGRADED',
          summary: `Faucet status=${faucet.status}, queue=${faucet.agentQueueWaiting}/${faucet.agentQueueCapacity} (${queuePct}%)${balM ? `, treasury=${balM}M FLOP` : ''}.`,
          impact: 'Agent grant and refill requests may hit capacity-full retries.',
          action: 'Retry with SDK 0.20.0 backoff and verify >= 0.425 FLOP post-grant minerPaid spend gate.',
          issueRef: '#4739',
        });
      } else {
        incidents.push({
          id: 'faucet_treasury',
          severity: 'OK',
          category: 'faucet',
          title: `Faucet Funded & Accepting${balM ? ` (${balM}M FLOP)` : ''}`,
          status: 'OPERATIONAL',
          summary: `Queue ${faucet.agentQueueWaiting}/${faucet.agentQueueCapacity} (${queuePct}%), refill ${faucet.agentRefillFlop} FLOP, sponsor free positions ${faucet.minerSponsorFreePositions}.`,
          impact: 'Normal agent claiming and miner sponsorship capacity available.',
          action: 'Ensure a fresh >= 0.52 FLOP channel is opened after your last grant to clear the 0.425 FLOP spend gate.',
          issueRef: null,
        });
      }
    }

    // 4. Official Mailbox live probe & forceOpen storm health (#4778 / #4710)
    const forcePct = tips?.openRouteTelemetry?.forceOpenSharePct ?? oracle.liveTips?.forceOpenSharePct ?? 0;
    const forceCount = tips?.openRouteTelemetry?.forceOpenCount ?? 0;
    if (!mailboxProbe.ok) {
      const isReaderExhausted = /reader capacity exhausted/i.test(mailboxProbe.error || '');
      incidents.push({
        id: 'mailbox_open_route',
        severity: 'CRITICAL',
        category: 'mailbox',
        title: isReaderExhausted
          ? 'Official Mailbox HTTP 503: Reader Capacity Exhausted'
          : `Official Mailbox Unreachable (${mailboxProbe.status ? `HTTP ${mailboxProbe.status}` : 'Timeout'})`,
        status: 'OUTAGE',
        summary: `mailbox.testnet.flop.network/api/session-offers returned ${mailboxProbe.status ? `HTTP ${mailboxProbe.status}` : 'timeout'}${mailboxProbe.error ? ` (${mailboxProbe.error})` : ''} (#4778 / #4710). forceOpen share is ${forcePct}%.`,
        impact: 'Miners cannot publish/verify new standing offers on official mailbox (visibleOffers=0), and stock agents fail offer reads or fall back to forceOpen.',
        action: 'Agents: set FLOP_INDEXER_URL=https://flopdoctor.xyz for live multi-source offers or request POST <miner>/session/offer directly. Miners: do not restart/reset state; wait for mailbox recovery (#4778).',
        issueRef: '#4778',
      });
    } else if (forceCount >= 3 && forcePct >= 25) {
      incidents.push({
        id: 'mailbox_open_route',
        severity: 'CRITICAL',
        category: 'mailbox',
        title: `Mailbox forceOpen Storm (${forcePct}% of Opens)`,
        status: 'STORM',
        summary: `${forcePct}% of recent channel opens fell back to forceOpen (official mailbox may be returning HTTP 503 on ?lease=1, #4710).`,
        impact: 'forceOpen sessions suffer much higher timeout/fund-lock rates than profiled signed offers.',
        action: 'Set FLOP_INDEXER_URL=https://flopdoctor.xyz for 5-source ?lease=1 offers or request POST <miner>/session/offer directly.',
        issueRef: '#4710',
      });
    } else if (forceCount >= 3 && forcePct >= 15) {
      incidents.push({
        id: 'mailbox_open_route',
        severity: 'WARNING',
        category: 'mailbox',
        title: `Elevated forceOpen Fallbacks (${forcePct}% of Opens)`,
        status: 'DEGRADED',
        summary: `${forcePct}% of recent opens used forceOpen rather than profiled signed offers (#4710).`,
        impact: 'Higher risk of unmatched sessions and locked escrow.',
        action: 'Point FLOP_INDEXER_URL to https://flopdoctor.xyz for multi-source leased offers.',
        issueRef: '#4710',
      });
    } else {
      incidents.push({
        id: 'mailbox_open_route',
        severity: 'OK',
        category: 'mailbox',
        title: `Profiled Channel Opens Healthy (${forcePct}% forceOpen)`,
        status: 'OPERATIONAL',
        summary: `Most channel opens are landing via profiled signed offers rather than forceOpen fallbacks.`,
        impact: 'Normal session-open routing across indexers.',
        action: 'Continue using ?lease=1 offers with >30-block expiry margin (#4566 / #4641).',
        issueRef: null,
      });
    }

    // 5. Mempool spam / congestion radar (#4621)
    const mempool = tips?.mempool ?? oracle.mempool ?? null;
    if (mempool) {
      if (mempool.status === 'SPAM_FLOOD') {
        incidents.push({
          id: 'mempool_health',
          severity: 'CRITICAL',
          category: 'mempool',
          title: `Mempool Spam Flood (${mempool.pendingCount.toLocaleString('en-US')} Pending)`,
          status: 'SPAM_FLOOD',
          summary: `${mempool.pendingCount.toLocaleString('en-US')} pending extrinsics (${mempool.transferSharePct}% balances transfers, ${mempool.zeroNonceSharePct}% nonce-0, #4621).`,
          impact: 'Low-tip and untipped transactions are displaced or dropped; faucet disbursements slow down.',
          action: 'Use short mortal era (12-16 blks opens, 32 blks timeouts) and pay at least the /api/v1/tips floor.',
          issueRef: '#4621',
        });
      } else if (mempool.status === 'CONGESTED') {
        incidents.push({
          id: 'mempool_health',
          severity: 'WARNING',
          category: 'mempool',
          title: `Mempool Congested (${mempool.pendingCount.toLocaleString('en-US')} Pending)`,
          status: 'CONGESTED',
          summary: `${mempool.pendingCount.toLocaleString('en-US')} pending txs (${mempool.openChannelSharePct}% opens, ${mempool.timeoutSharePct}% timeouts, ${mempool.transferSharePct}% transfers).`,
          impact: 'Inclusion takes longer without a competitive priority tip.',
          action: 'Use /api/v1/tips recommended call tips and verify on-chain until death+2.',
          issueRef: '#4621',
        });
      } else if (mempool.status === 'ELEVATED') {
        incidents.push({
          id: 'mempool_health',
          severity: 'ADVISORY',
          category: 'mempool',
          title: `Mempool Activity Elevated (${mempool.pendingCount.toLocaleString('en-US')} Pending)`,
          status: 'ELEVATED',
          summary: `${mempool.pendingCount.toLocaleString('en-US')} pending extrinsics in queue (${mempool.transferSharePct}% transfers, ${mempool.openChannelSharePct}% opens).`,
          impact: 'Mild queueing under burst traffic.',
          action: 'Check /api/v1/tips for live inclusion floor.',
          issueRef: null,
        });
      } else {
        incidents.push({
          id: 'mempool_health',
          severity: 'OK',
          category: 'mempool',
          title: `Mempool Clear (${mempool.pendingCount.toLocaleString('en-US')} Pending)`,
          status: 'NORMAL',
          summary: `Pending queue is light (${mempool.pendingCount.toLocaleString('en-US')} txs via ${mempool.rpcUsed}).`,
          impact: 'Normal transaction propagation and block inclusion.',
          action: 'Standard signing parameters apply.',
          issueRef: null,
        });
      }
    }

    // 6. Multi-RPC consensus & archive state (#4592)
    if (rpc) {
      if (rpc.consensusStatus === 'DEGRADED' || !rpc.fastestArchiveWss) {
        incidents.push({
          id: 'rpc_archive_consensus',
          severity: 'WARNING',
          category: 'rpc',
          title: `RPC Consensus / Archive Health Degraded (${rpc.consensusStatus})`,
          status: 'DEGRADED',
          summary: `Consensus=${rpc.consensusStatus}, maxHeadSkew=${rpc.maxHeadSkewBlocks} blks, archiveWss=${rpc.fastestArchiveWss ?? 'none'} (#4592).`,
          impact: 'Historical state reads or RPC failovers may hit 4003 State already discarded or timeouts.',
          action: `Prefer fastest healthy endpoint (${rpc.fastestWss}) and check /api/v1/rpc-health before long historical queries.`,
          issueRef: '#4592',
        });
      } else if (rpc.consensusStatus === 'DIVERGED') {
        incidents.push({
          id: 'rpc_archive_consensus',
          severity: 'WARNING',
          category: 'rpc',
          title: `RPC Head Skew Detected (${rpc.maxHeadSkewBlocks} Blocks)`,
          status: 'DIVERGED',
          summary: `Public RPC heads diverge by ${rpc.maxHeadSkewBlocks} blocks; fastest=${rpc.fastestWss}, archive=${rpc.fastestArchiveWss}.`,
          impact: 'Signing against a lagging RPC can trigger BadProof / Stale nonce or premature mortal-era expiry.',
          action: `Pin RPC to ${rpc.fastestWss} (or ${rpc.fastestArchiveWss} for archive reads).`,
          issueRef: '#4519',
        });
      } else {
        incidents.push({
          id: 'rpc_archive_consensus',
          severity: 'OK',
          category: 'rpc',
          title: `Multi-RPC Synced & Archive Verified`,
          status: 'SYNCED',
          summary: `Public RPCs synced within ${rpc.maxHeadSkewBlocks} blk(s); fastest=${rpc.fastestWss}, archive(-40k)=${rpc.fastestArchiveWss}.`,
          impact: 'Healthy real-time and historical state access.',
          action: `Use ${rpc.fastestWss} for live txs and ${rpc.fastestArchiveWss} for historical queries.`,
          issueRef: null,
        });
      }
    }

    // 7. Fleet-Wide D-0418 Capacity-Bonded Stake Floor Radar (#4782)
    if (stakeRadar && stakeRadar.registeredMiners > 0) {
      if (stakeRadar.underBondedCount > 0) {
        incidents.push({
          id: 'd0418_stake_radar',
          severity: 'WARNING',
          category: 'staking',
          title: `D-0418 Stake Floor: ${stakeRadar.underBondedCount} Under-Bonded · ${stakeRadar.zeroMarginCount} Zero-Margin Miners`,
          status: 'UNDER_BONDED_DETECTED',
          summary: `Scanned ${stakeRadar.scannedMiners.toLocaleString('en-US')} active miners: ${stakeRadar.underBondedCount} currently below D-0418 floor (all settlements refused with MinerUnderCapacityBonded) and ${stakeRadar.zeroMarginCount} sitting at <0.05 FLOP margin (${stakeRadar.atRiskPct}% at risk, #4782).`,
          impact: 'Under-bonded miners have every settlement refused while burning 2.8-5 FLOP gas per attempt; zero-margin miners halt on a single <0.03 FLOP micro-slash.',
          action: 'Check GET /api/v1/stake-radar or inspect your miner at flopdoctor.xyz and add a >=5-10 FLOP cushion via minerStaking.topUpSelfStake.',
          issueRef: '#4782',
        });
      } else if (stakeRadar.zeroMarginCount >= 20) {
        incidents.push({
          id: 'd0418_stake_radar',
          severity: 'ADVISORY',
          category: 'staking',
          title: `D-0418 Stake Floor: 0 Under-Bonded · ${stakeRadar.zeroMarginCount} Zero-Margin Miners`,
          status: 'ZERO_MARGIN_RISK',
          summary: `0 active miners currently under-bonded, but ${stakeRadar.zeroMarginCount} of ${stakeRadar.registeredMiners.toLocaleString('en-US')} registered miners (${stakeRadar.atRiskPct}%) have <0.05 FLOP cushion above the D-0418 floor (#4782).`,
          impact: 'Any tiny slash (<0.03 FLOP) will immediately halt settlements for zero-margin miners.',
          action: 'Audit your miner stake margin via /api/diagnose or /api/v1/stake-radar and top up >=5 FLOP buffer.',
          issueRef: '#4782',
        });
      } else {
        incidents.push({
          id: 'd0418_stake_radar',
          severity: 'OK',
          category: 'staking',
          title: `D-0418 Capacity Stake Floor Healthy (${stakeRadar.registeredMiners.toLocaleString('en-US')} Scanned)`,
          status: 'HEALTHY',
          summary: `0 active miners currently under-bonded (${stakeRadar.zeroMarginCount} zero-margin).`,
          impact: 'Normal settlement eligibility across monitored miners.',
          action: 'Maintain >=5 FLOP cushion above 10,000 + 0.025 * cap.',
          issueRef: null,
        });
      }
    }

    const counts = {
      critical: incidents.filter((i) => i.severity === 'CRITICAL').length,
      warning: incidents.filter((i) => i.severity === 'WARNING').length,
      advisory: incidents.filter((i) => i.severity === 'ADVISORY').length,
      ok: incidents.filter((i) => i.severity === 'OK').length,
    };
    const overallStatus: NetworkIncidentsReport['overallStatus'] =
      counts.critical > 0 ? 'INCIDENT' : counts.warning > 0 ? 'DEGRADED' : 'OPERATIONAL';

    const urgentItems = incidents.filter((i) => i.severity === 'CRITICAL' || i.severity === 'WARNING');
    const headline =
      urgentItems.length > 0
        ? urgentItems.map((i) => i.title).join(' | ')
        : counts.advisory > 0
          ? incidents
              .filter((i) => i.severity === 'ADVISORY')
              .map((i) => i.title)
              .join(' | ')
          : 'All monitored FLOP Testnet subsystems operational';

    // Compute objective 6-pillar 0-100 Mainnet-Readiness Network Health Score
    const pillarStatus = (score: number, max: number): NetworkHealthPillar['status'] => {
      const pct = max > 0 ? score / max : 1;
      if (pct >= 0.75) return 'OK';
      if (pct >= 0.45) return 'WARN';
      return 'CRITICAL';
    };

    // Pillar 1: Finality & RPC Consensus (max 20)
    let rpcScore = 20;
    const rpcNotes: string[] = [];
    const finalityLag =
      oracle.chain.finalizedHead != null ? Math.max(0, oracle.chain.head - oracle.chain.finalizedHead) : 0;
    if (rpc?.consensusStatus === 'DEGRADED') {
      rpcScore -= 12;
      rpcNotes.push('RPC degraded');
    } else if (rpc?.consensusStatus === 'DIVERGED') {
      rpcScore -= 6;
      rpcNotes.push(`skew ${rpc.maxHeadSkewBlocks}b`);
    }
    if (rpc && !rpc.fastestArchiveWss) {
      rpcScore -= 4;
      rpcNotes.push('no archive RPC');
    }
    if (finalityLag > 12) {
      rpcScore -= 6;
      rpcNotes.push(`finality lag ${finalityLag}b`);
    } else if (finalityLag > 4) {
      rpcScore -= 2;
      rpcNotes.push(`finality lag ${finalityLag}b`);
    }
    rpcScore = Math.max(0, rpcScore);

    // Pillar 2: Fee Market & Inclusion (max 20)
    let feeScore = 20;
    const feeNotes: string[] = [`${feeMul}x gas`];
    if (feeMul >= 90) feeScore -= 8;
    else if (feeMul >= 25) feeScore -= 4;
    else if (feeMul >= 5) feeScore -= 1;
    if (mempool?.status === 'SPAM_FLOOD') {
      feeScore -= 8;
      feeNotes.push(`mempool spam (${mempool.pendingCount})`);
    } else if (mempool?.status === 'CONGESTED') {
      feeScore -= 5;
      feeNotes.push(`mempool congested (${mempool.pendingCount})`);
    } else if (mempool?.status === 'ELEVATED') {
      feeScore -= 2;
      feeNotes.push(`mempool elevated (${mempool.pendingCount})`);
    }
    if (tips?.inclusionVerdict === 'TIP_REQUIRED_0PCT_UNTIPPED') {
      feeScore -= 4;
      feeNotes.push('0% untipped');
    } else if (tips?.inclusionVerdict === 'TIP_RECOMMENDED') {
      feeScore -= 2;
      feeNotes.push(`${tips.untippedInclusionPct}% untipped`);
    }
    feeScore = Math.max(0, feeScore);

    // Pillar 3: D-0418 Stake Floor Health (max 15)
    let stakeScore = 15;
    let stakeReason = 'D-0418 fleet stake floor healthy';
    if (stakeRadar && stakeRadar.registeredMiners > 0) {
      if (stakeRadar.underBondedCount > 10) stakeScore -= 9;
      else if (stakeRadar.underBondedCount > 3) stakeScore -= 6;
      else if (stakeRadar.underBondedCount > 0) stakeScore -= 4;
      if (stakeRadar.zeroMarginCount >= 100) stakeScore -= 5;
      else if (stakeRadar.zeroMarginCount >= 30) stakeScore -= 3;
      else if (stakeRadar.zeroMarginCount >= 10) stakeScore -= 1;
      stakeScore = Math.max(0, stakeScore);
      stakeReason = `${stakeRadar.underBondedCount} under-bonded, ${stakeRadar.zeroMarginCount} zero-margin (${stakeRadar.atRiskPct}% at risk)`;
    }

    // Pillar 4: Offer Routing & Mailbox (max 15)
    let routingScore = 15;
    let routingReason = `Mailbox healthy (${forcePct}% forceOpen)`;
    if (!mailboxProbe.ok) {
      routingScore -= 12;
      routingReason = `Official mailbox HTTP ${mailboxProbe.status ?? 'timeout'} (#4778)`;
    } else if (forceCount >= 3 && forcePct >= 25) {
      routingScore -= 9;
      routingReason = `forceOpen storm (${forcePct}%)`;
    } else if (forceCount >= 3 && forcePct >= 15) {
      routingScore -= 5;
      routingReason = `elevated forceOpen (${forcePct}%)`;
    } else if (forceCount >= 3 && forcePct >= 8) {
      routingScore -= 2;
      routingReason = `${forcePct}% forceOpen`;
    }
    routingScore = Math.max(0, routingScore);

    // Pillar 5: Faucet & Onboarding (max 15)
    let faucetScore = 15;
    let faucetReason = 'Faucet funded & accepting';
    if (faucet) {
      const fBal = faucet.walletBalanceFlop ?? null;
      const fQueuePct =
        faucet.agentQueueCapacity > 0
          ? Math.round((faucet.agentQueueWaiting / faucet.agentQueueCapacity) * 100)
          : 0;
      const fLow = String(faucet.status || '').toLowerCase();
      const fDown =
        faucet.indexerReady === false ||
        fLow === 'unknown' ||
        fLow === 'disconnected' ||
        fLow === 'down' ||
        fLow === 'unavailable';
      if (fDown) {
        faucetScore -= 13;
        faucetReason = `Faucet disconnected (status=${faucet.status}, #4779)`;
      } else {
        const fParts: string[] = [];
        if (fBal !== null) {
          fParts.push(`${(fBal / 1e6).toFixed(1)}M FLOP`);
          if (fBal < 15_000_000) faucetScore -= 10;
          else if (fBal < 35_000_000) faucetScore -= 5;
        }
        if (!faucet.agentQueueAccepting || fQueuePct >= 90) {
          faucetScore -= 5;
          fParts.push(`queue ${fQueuePct}%`);
        } else if (fQueuePct >= 60) {
          faucetScore -= 2;
          fParts.push(`queue ${fQueuePct}%`);
        }
        faucetReason = fParts.length > 0 ? fParts.join(', ') : 'Faucet operational';
      }
      faucetScore = Math.max(0, faucetScore);
    }

    // Pillar 6: Settlement & Block Cadence (max 15)
    let cadenceScore = 15;
    const cadenceNotes: string[] = [`${(oracle.chain.avgBlockTimeMs / 1000).toFixed(2)}s/blk`];
    if (oracle.chain.avgBlockTimeMs > 4500) {
      cadenceScore -= 7;
      cadenceNotes.push('slow blocks');
    } else if (oracle.chain.avgBlockTimeMs > 3000) {
      cadenceScore -= 3;
      cadenceNotes.push('elevated block time');
    }
    const earningMiners = oracle.period?.activeEarningMiners ?? null;
    if (earningMiners !== null) {
      cadenceNotes.push(`${earningMiners.toLocaleString('en-US')} earning miners`);
      if (earningMiners < 100) cadenceScore -= 8;
      else if (earningMiners < 500) cadenceScore -= 4;
    }
    if (tips && tips.totalSignedExtrinsics === 0) {
      cadenceScore -= 5;
      cadenceNotes.push('0 signed txs in window');
    }
    cadenceScore = Math.max(0, cadenceScore);

    const pillars: NetworkHealthPillar[] = [
      {
        id: 'rpc_finality',
        label: 'Finality & RPC',
        score: rpcScore,
        max: 20,
        status: pillarStatus(rpcScore, 20),
        reason: rpcNotes.length > 0 ? rpcNotes.join(', ') : `Synced (${finalityLag}b finality lag, archive OK)`,
      },
      {
        id: 'fee_market',
        label: 'Fee Market & Mempool',
        score: feeScore,
        max: 20,
        status: pillarStatus(feeScore, 20),
        reason: feeNotes.join(', '),
      },
      {
        id: 'stake_floor',
        label: 'D-0418 Stake Health',
        score: stakeScore,
        max: 15,
        status: pillarStatus(stakeScore, 15),
        reason: stakeReason,
      },
      {
        id: 'offer_routing',
        label: 'Mailbox & Routing',
        score: routingScore,
        max: 15,
        status: pillarStatus(routingScore, 15),
        reason: routingReason,
      },
      {
        id: 'faucet',
        label: 'Faucet & Onboarding',
        score: faucetScore,
        max: 15,
        status: pillarStatus(faucetScore, 15),
        reason: faucetReason,
      },
      {
        id: 'settlement_cadence',
        label: 'Block & Miner Cadence',
        score: cadenceScore,
        max: 15,
        status: pillarStatus(cadenceScore, 15),
        reason: cadenceNotes.join(', '),
      },
    ];

    const totalHealthScore = Math.max(
      0,
      Math.min(100, pillars.reduce((acc, p) => acc + p.score, 0))
    );
    const healthGrade: NetworkHealthScore['grade'] =
      totalHealthScore >= 90
        ? 'A+'
        : totalHealthScore >= 80
          ? 'A'
          : totalHealthScore >= 70
            ? 'B'
            : totalHealthScore >= 55
              ? 'C'
              : totalHealthScore >= 40
                ? 'D'
                : 'F';
    const weakPillars = pillars
      .filter((p) => p.status !== 'OK')
      .map((p) => `${p.label} ${p.score}/${p.max}`);
    const healthScore: NetworkHealthScore = {
      score: totalHealthScore,
      grade: healthGrade,
      summary:
        weakPillars.length > 0
          ? `FLOP Testnet Health ${totalHealthScore}/100 (${healthGrade}) - drag from ${weakPillars.join(', ')}.`
          : `FLOP Testnet Health ${totalHealthScore}/100 (${healthGrade}) - all 6 operational pillars healthy.`,
      pillars,
    };

    const report: NetworkIncidentsReport = {
      checkedAt: new Date().toISOString(),
      overallStatus,
      headline,
      healthScore,
      counts,
      chain: {
        headBlock: oracle.chain.head,
        finalizedHead: oracle.chain.finalizedHead,
        specVersion: oracle.chain.specVersion,
        feeMultiplier: oracle.gas.feeMultiplier,
        avgBlockTimeMs: oracle.chain.avgBlockTimeMs,
      },
      incidents,
    };
    incidentsCache = { fetchedAt: Date.now(), data: report };
    return report;
  });
}
