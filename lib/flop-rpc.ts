import { ApiPromise, HttpProvider } from '@polkadot/api';
import { blake2AsU8a, decodeAddress, encodeAddress } from '@polkadot/util-crypto';
import { sanitizePublicMinerEndpoint } from './feed-sanitize';

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export const FLOP_TESTNET_WS = [
  'wss://flop-testnet-rpc.publicnode.com',
  'wss://testnet.flop.network',
];

export const FLOP_TESTNET_HTTP = [
  'https://flop-testnet-rpc.publicnode.com',
  'https://testnet.flop.network',
];

export const MINER_INFERENCE_VOUCHER_ID =
  '0xc0c7530b3840cb2e29ac8714fda06d6c1f353bcc20e2dbb156693c772bb4ad14';
export const MINER_BLOCK_REWARD_VOUCHER_ID =
  '0x78e5757334229e6422f53c9ee8117f2dab4b7f6dd08827d20d35df8fe5cce86e';
export const AGENT_VOUCHER_ID =
  '0x9eeb574d95c5fec6786b691f65a4b78ca519c5241883113a15418f44f7f076ee';

export const OFFICIAL_UPGRADE_DOC_URL =
  'https://ask.flop.finance/docs/run-miner#upgrade-an-existing-testnet-miner';
export const OFFICIAL_RELEASES_JSON_URL = 'https://flop.network/releases.json';
export const FAUCET_WALLET_ADDRESS = '5CcDr5BcVWGqdyk7EK3S43PPd4E1yTFHPMGjtjqvRLttgXtw';

export interface ReleaseComponentInfo {
  latest: string;
  image: string;
  minimum: string;
  minimumReason?: string;
}

export interface UpgradeRunbookRule {
  id: string;
  severity: 'CRITICAL' | 'IMPORTANT';
  title: string;
  detail: string;
  ref?: string;
}

export interface UpgradeRunbook {
  checkedAt: string;
  manifestUrl: string;
  officialDocUrl: string;
  liveManifestFetched: boolean;
  components: {
    minerWorker: ReleaseComponentInfo;
    minerVllmToploc: ReleaseComponentInfo;
    cli: ReleaseComponentInfo;
  };
  keyRules: UpgradeRunbookRule[];
  preFlightCli: string;
}

const CHANNEL_ID_DOMAIN_V1 = new TextEncoder().encode('FLOP/COMPUTE_CHANNEL/ID');

const FALLBACK_BLOCK_SECONDS = 2.0;
const AUTO_RENEWAL_LEAD_BLOCKS = 86_400;

let _blockCadenceCache: { fetchedAt: number; avgBlockTimeMs: number } | null = null;
let _activeValidatorsCache: { fetchedAt: number; count: number } | null = null;

export async function fetchLiveBlockCadence(api: ApiPromise, headBlock?: number): Promise<number> {
  if (_blockCadenceCache && Date.now() - _blockCadenceCache.fetchedAt < 120_000) {
    return _blockCadenceCache.avgBlockTimeMs;
  }
  return singleflight('liveBlockCadence', async () => {
    if (_blockCadenceCache && Date.now() - _blockCadenceCache.fetchedAt < 120_000) {
      return _blockCadenceCache.avgBlockTimeMs;
    }
    try {
      const head = headBlock ?? (await api.rpc.chain.getHeader()).number.toNumber();
      const span = Math.min(300, Math.max(10, head - 1));
      const oldHash = await api.rpc.chain.getBlockHash(head - span);
      const oldApi = await api.at(oldHash);
      const [nowTs, oldTs] = await Promise.all([
        api.query.timestamp.now(),
        oldApi.query.timestamp.now(),
      ]);
      const deltaMs = Number(nowTs.toString()) - Number(oldTs.toString());
      const rawMs = deltaMs > 0 ? Math.round(deltaMs / span) : Math.round(FALLBACK_BLOCK_SECONDS * 1000);
      const avgBlockTimeMs = Math.max(800, Math.min(10_000, rawMs));
      _blockCadenceCache = { fetchedAt: Date.now(), avgBlockTimeMs };
      return avgBlockTimeMs;
    } catch {
      return _blockCadenceCache?.avgBlockTimeMs ?? Math.round(FALLBACK_BLOCK_SECONDS * 1000);
    }
  });
}

export async function fetchActiveValidatorCount(api: ApiPromise): Promise<number | null> {
  if (_activeValidatorsCache && Date.now() - _activeValidatorsCache.fetchedAt < 180_000) {
    return _activeValidatorsCache.count;
  }
  return singleflight('activeValidators', async () => {
    if (_activeValidatorsCache && Date.now() - _activeValidatorsCache.fetchedAt < 180_000) {
      return _activeValidatorsCache.count;
    }
    try {
      const vals = await api.query?.session?.validators?.();
      const arr = vals ? (vals.toJSON() as unknown[]) : [];
      if (Array.isArray(arr) && arr.length > 0) {
        _activeValidatorsCache = { fetchedAt: Date.now(), count: arr.length };
        return arr.length;
      }
      return _activeValidatorsCache?.count ?? null;
    } catch {
      return _activeValidatorsCache?.count ?? null;
    }
  });
}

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

export interface PriorityAction {
  priority: 'P0' | 'P1' | 'P2';
  checkId: string;
  title: string;
  impact: string;
  action: string;
  command?: string | null;
  issueRef?: string | null;
}

export interface FlopmeshDirectoryEntry {
  miner: string;
  name: string | null;
  endpoint: string | null;
  model: string | null;
  minEscrowFlop: number | null;
  maxTurns: number | null;
  maxDurationSeconds: number | null;
  freeSlots: number | null;
  latencyMs: number | null;
  capGflops: number;
  ready: boolean;
  gasPaused: boolean;
}

export interface MinerDirectoryProfile {
  listed: boolean;
  name: string | null;
  model: string | null;
  endpoint: string | null;
  minEscrowFlop: number | null;
  maxTurns: number | null;
  maxDurationBlocks: number | null;
  freeSlots: number | null;
  latencyMs: number | null;
  ready: boolean;
  gasPaused: boolean;
}

export interface SameClassPeerSnapshot {
  address: string;
  model: string | null;
  capGflopsPerSec: number;
  periodGn: number;
  periodRank: number | null;
  minEscrowFlop: number | null;
  maxTurns: number | null;
  maxDurationBlocks: number | null;
  latencyMs: number | null;
}

export interface MinerPeerBenchmark {
  capRangeMin: number;
  capRangeMax: number;
  modelFilter: string | null;
  dominantModel: string | null;
  dominantModelPct: number | null;
  peerCount: number;
  earningPeerCount: number;
  yourPeriodGn: number;
  peerMedianPeriodGn: number;
  peerP75PeriodGn: number;
  peerP90PeriodGn: number;
  yourPercentileInClass: number | null;
  peerMedianMinEscrowFlop: number | null;
  peerMedianLatencyMs: number | null;
  peerMedianMaxTurns: number | null;
  peerMedianMaxDurationBlocks: number | null;
  topPeers: SameClassPeerSnapshot[];
}

export interface ReservedSlot {
  channelId: string;
  state: string;
  openedAt: number;
  ageBlocks: number;
  maxDuration: number;
  deadlineBlock: number;
  blocksDelta: number; // positive = remaining, negative = expired blocks ago
  isExpired: boolean;
  lockedComputeConsumed: number;
  isIdleDeadCandidate: boolean;
  reclaimAction: 'timeout' | 'dropCapacityReservation' | 'keep';
  extrinsicHint: string | null;
  escrowFlop: string;
  snapshotCap: number | null;
}

export interface OfferProbeResult {
  endpoint: string;
  source?: 'manual' | 'auto_directory';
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

export interface TopPeriodMiner {
  rank: number;
  address: string;
  creditedGn: number;
  sharePct: number;
  estPayoutFlop: number;
}

export interface FaucetStatusSummary {
  status: string;
  indexerReady?: boolean;
  funded?: boolean | null;
  agentQueueWaiting: number;
  agentQueueCapacity: number;
  agentQueueAccepting: boolean;
  agentGrantFlop: number;
  agentRefillFlop: number;
  rolling24hCapFlop: number;
  refillSpendMultiplier: number;
  minimumRefillSpendFlop: number;
  minerSponsorStatus: string;
  minerSponsorFreePositions: number;
  minerSponsorUncalibrated: number;
  minerSponsorMaxUncalibrated: number;
  walletBalanceFlop?: number | null;
  lowBalanceWarning?: string | null;
}

export interface HealthyMinerEntry {
  address: string;
  name: string | null;
  model: string | null;
  minEscrowFlop: number | null;
  maxTurns: number | null;
  maxDurationBlocks: number | null;
  capGflopsPerSec: number;
  perSlotRateGn: number;
  channelCeilingGn: number;
  liveSlots: number;
  freeSlots: number | null;
  latencyMs: number | null;
  periodGn: number;
  periodRank: number | null;
  freeBalanceFlop: number;
  score: number;
  healthTag: 'OPTIMAL' | 'READY' | 'CAUTION';
}

export interface HealthyMinersResponse {
  checkedAt: string;
  headBlock: number;
  specVersion: number;
  feeMultiplier: number;
  estOpenFeeFlop: number;
  estTimeoutFeeFlop: number;
  totalDirectoryReady: number;
  miners: HealthyMinerEntry[];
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
  topMiners: TopPeriodMiner[];
}

export interface RecentSettleHealth {
  indexerOk: boolean;
  scannedTxs: number;
  totalSettles: number;
  succeededSettles: number;
  failedSettles: number;
  batchedSettles?: number;
  dropCapacityCount?: number;
  slotChurnPct?: number | null;
  totalSettledGn?: number;
  avgGnPerSettle?: number | null;
  realizedGnPerHour?: number | null;
  spanHours?: number | null;
  repeatedFailChannels: number;
  estBurnedFlop: number;
  suspect4384Loop: boolean;
}

export interface AgentSpendGateStats {
  indexerOk: boolean;
  thresholdFlop: number;
  recommendedEscrowFlop: number;
  recentOpens: number;
  recentSettledCount: number;
  recentTimedOutCount: number;
  latestSettledEscrowFlop: number | null;
  latestEstMinerPaidFlop: number | null;
  maxSingleEstMinerPaidFlop: number;
  cumulativeEstMinerPaidFlop: number;
  shortfallFlop: number;
  likelyUnlocked: boolean;
  preGrantOpenTrapNote: string;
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

export interface GpuProbeHistogramBin {
  min: number;
  max: number;
  count: number;
  pctStart: number;
  pctEnd: number;
}

export interface GpuProbeNetworkStats {
  count: number;
  kappaFactor: number;
  minTflops: number;
  medianTflops: number;
  p90Tflops: number;
  maxTflops: number;
  histogram: GpuProbeHistogramBin[];
}

export interface AgentRescueChannel {
  channelId: string;
  miner: string;
  state: string;
  escrowFlop: number;
  openedAt: number;
  deadlineBlock: number;
  blocksDelta: number;
  isRecoverable: boolean;
  rescueAction: 'expireForceOpen' | 'timeout' | 'finalize' | 'wait';
  estFeeFlop: number | null;
  estTipFlop: number | null;
  estTotalReclaimFeeFlop: number | null;
  netProfitFlop: number | null;
  breakEvenMultiplier: number | null;
  profitVerdict:
    | 'PROFITABLE_NOW'
    | 'INSUFFICIENT_BALANCE'
    | 'WAIT_LOWER_GAS'
    | 'ACTIVE_WAIT_EXPIRY';
  extrinsicHint: string | null;
}

export interface AgentDiagnosticReport {
  checkedAt: string;
  verdict: 'HEALTHY' | 'DEGRADED' | 'CRITICAL';
  aiSummary?: string;
  summary: { pass: number; warn: number; fail: number };
  network: {
    headBlock: number;
    specVersion: number;
    feeMultiplier: number;
    estOpenFeeFlop: number;
    estTimeoutFeeFlop: number;
  };
  agent: {
    address: string;
    freeBalanceFlop: number;
    agentVouchers: string;
    scannedCandidates: number;
    closedRecentCount: number;
    totalLockedEscrowFlop: number;
    recoverableEscrowFlop: number;
    profitableNowCount: number;
    settlingFinalizableCount: number;
    minSafeBalanceFor052Flop: number;
    safeMaxNewSessionEscrowFlop: number;
    spendGate: AgentSpendGateStats;
    channels: AgentRescueChannel[];
  };
  checks: DiagnosticCheck[];
  priorityActions?: PriorityAction[];
}

export interface MinerFeeEconomics {
  source: 'live_offer' | 'directory_offer' | 'reference_1flop_20t';
  minEscrowFlop: number;
  maxTurns: number;
  minerNetPayoutFlop: number;
  estEvidenceFeePerTurnFlop: number;
  estSettleFeeFlop: number;
  estFullJobGasFlop: number;
  estFullJobNetFlop: number;
  breakEvenMaxTurns: number;
  estRunwayFullJobs: number | null;
  abandonedNoCloseRiskNote: string;
}

export interface MinerCapacityStakeSummary {
  registered: boolean;
  selfStakeFlop: number;
  sponsoredStakeFlop: number;
  effectiveStakeFlop: number;
  requiredStakeFlop: number;
  marginFlop: number;
  underBonded: boolean;
  thinMargin: boolean;
  recommendedTopUpFlop: number;
  topUpExtrinsicHint: string | null;
}

export interface MinerPeriodProjection {
  periodIndex: number;
  estHoursRemaining: number;
  paceSource: 'recent_settles' | 'period_average' | 'idle';
  realizedGnPerHour: number;
  projectedEndPeriodGn: number;
  projectedEndPayoutFlop: number;
  estNetGasBurnPerHourFlop: number;
  estRemainingGasBurnFlop: number;
  estNetPeriodRoiFlop: number;
  estRunwayHours: number | null;
  estDryAtUtc: string | null;
  note: string;
}

export interface MinerDiagnosticReport {
  checkedAt: string;
  verdict: 'HEALTHY' | 'DEGRADED' | 'CRITICAL';
  aiSummary?: string;
  summary: { pass: number; warn: number; fail: number };
  network: {
    headBlock: number;
    specVersion: number;
    feeMultiplier: number;
    avgBlockTimeMs: number;
    leaseBlocks: number;
    gpuProbeCount: number | null;
    gpuProbeStats: GpuProbeNetworkStats | null;
  };
  miner: {
    address: string;
    freeBalanceFlop: number;
    inferenceVouchers: string;
    blockRewardVouchers: string;
    blockRewards: MinerBlockRewardsStats | null;
    gpuProbe: MinerGpuProbeRecord | null;
    recentSettleHealth: RecentSettleHealth | null;
    capacityStake?: MinerCapacityStakeSummary | null;
    feeEconomics?: MinerFeeEconomics;
    periodProjection?: MinerPeriodProjection | null;
    directoryProfile?: MinerDirectoryProfile | null;
    peerBenchmark?: MinerPeerBenchmark | null;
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
      renewalLeadBlocks: number;
      renewalWindowStartBlock: number | null;
      renewalWindowActive: boolean;
      estDaysToRenewalWindow: number | null;
    };
    reservations: {
      total: number;
      activeLive: number;
      expiredZombies: number;
      idleDeadCandidates: number;
      effectivePerSlotCap: number | null;
      slots: ReservedSlot[];
    };
    offerProbe: OfferProbeResult | null;
  };
  upgradeRunbook: UpgradeRunbook;
  priorityActions?: PriorityAction[];
  checks: DiagnosticCheck[];
}

export interface ValidatorDiagnosticReport {
  checkedAt: string;
  verdict: 'HEALTHY' | 'DEGRADED' | 'CRITICAL';
  aiSummary?: string;
  summary: { pass: number; warn: number; fail: number };
  network: {
    headBlock: number;
    finalizedBlock: number;
    finalityLagBlocks: number;
    specVersion: number;
    feeMultiplier: number;
    currentSession: number;
    currentEpoch: number | null;
    activeSessionValidatorCount: number;
    activeValidatorRegistryCount: number;
    minimumValidatorStakeFlop: number;
    producerSeats: number;
    sessionBlocks: number;
    minProductionPct: number;
    banSessions: number;
    alephCommitteeSize: number;
    daTotalBlobs: number;
    daReplicationFactor: number;
    daCustodyEnrollment: boolean;
  };
  validator: {
    address: string;
    freeBalanceFlop: number;
    reservedBalanceFlop: number;
    registered: boolean;
    inActiveValidators: boolean;
    inSessionSet: boolean;
    sessionDisabled: boolean;
    hasNextKeys: boolean;
    sessionKeys: {
      babe: string | null;
      authorityDiscovery: string | null;
      aleph: string | null;
    } | null;
    stake: {
      totalFlop: number;
      selfFlop: number;
      delegatedFlop: number;
      sponsoredFlop: number;
      delegatorCount: number;
      commission: number;
      epochJoined: number | null;
      performanceScore: number | null;
      meetsMinimumStake: boolean;
    };
    penalties: {
      jailed: boolean;
      jailedRaw: unknown | null;
      blacklisted: boolean;
      slashingEventCount: number;
      lastVerifiedWorkBlock: number | null;
    };
    producer: {
      inCurrentCommittee: boolean;
      inNextCommittee: boolean;
      authoredBlocks: number;
      expectedBlocks: number;
      productionPct: number | null;
      historyFailures: number;
      historyLength: number;
      bannedUntilSession: number | null;
      isBanned: boolean;
    };
    aleph: {
      inCurrentCommittee: boolean;
    };
    da: {
      endpointRawHex: string | null;
      endpointUrl: string | null;
      endpointValidPublic: boolean;
      endpointIssue: string | null;
    };
  };
  priorityActions?: PriorityAction[];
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

export function formatPlancksFlop(raw: string | bigint): number {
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

// Shared singleton stateless HttpProvider ApiPromise pool + singleflight deduplication.
// Using stateless HttpProvider instead of WsProvider eliminates Fluid Compute freeze/thaw
// WebSocket disconnects (1006/1013) and subscribeRuntimeVersion hangs while keeping the
// decoded ~3 MB Substrate metadata warm in memory (~100x Fluid CPU reduction).
let _sharedProvider: HttpProvider | null = null;
let _sharedApi: ApiPromise | null = null;
let _sharedRpcUrl: string | null = null;
let _rpcPreferOfficialUntil = 0;
let _connectingPromise: Promise<{ api: ApiPromise; provider: HttpProvider }> | null = null;
const _inflight = new Map<string, Promise<unknown>>();
const RPC_ROTATE_COOLDOWN_MS = 5 * 60_000;

export function singleflight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = _inflight.get(key);
  if (existing) return existing as Promise<T>;
  const p = Promise.resolve()
    .then(fn)
    .finally(() => {
      if (_inflight.get(key) === p) _inflight.delete(key);
    });
  _inflight.set(key, p);
  return p;
}

export function resetSharedApi(preferOfficial = false) {
  const prevApi = _sharedApi;
  const prevProv = _sharedProvider;
  _sharedApi = null;
  _sharedProvider = null;
  _sharedRpcUrl = null;
  _connectingPromise = null;
  if (preferOfficial) {
    _rpcPreferOfficialUntil = Date.now() + RPC_ROTATE_COOLDOWN_MS;
  }
  if (prevApi) prevApi.disconnect().catch(() => {});
  else if (prevProv) prevProv.disconnect().catch(() => {});
}

export function isRateLimitRpcError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /-32005|Rate limit exceeded|429/i.test(msg);
}

export function isTransientWsError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /WebSocket is not connected|disconnected from wss:|Abnormal Closure|Connection timeout exceeded|1006::|1013::|timed out|-32005|Rate limit exceeded|fetch failed|ECONNRESET|ETIMEDOUT|502|503|504|429/i.test(
    msg
  );
}

export async function withRpcTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label = 'RPC call',
  resetOnTimeout = false
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => {
          if (resetOnTimeout) resetSharedApi();
          rej(new Error(`${label} timed out after ${ms}ms.`));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

class ResilientHttpProvider extends HttpProvider {
  private readonly fallback: HttpProvider | null;
  private active = 0;
  private readonly maxConcurrent = 12;
  private readonly queue: Array<() => void> = [];

  constructor(primaryUrl: string, fallbackUrl?: string) {
    super(primaryUrl);
    this.fallback = fallbackUrl && fallbackUrl !== primaryUrl ? new HttpProvider(fallbackUrl) : null;
  }

  private async acquire(): Promise<void> {
    if (this.active < this.maxConcurrent) {
      this.active += 1;
      return;
    }
    await new Promise<void>((resolve) => this.queue.push(resolve));
    this.active += 1;
  }

  private release(): void {
    this.active = Math.max(0, this.active - 1);
    const next = this.queue.shift();
    if (next) next();
  }

  override async send<T = any>(method: string, params: unknown[], isCacheable?: boolean): Promise<T> {
    await this.acquire();
    try {
      return await super.send<T>(method, params, isCacheable);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err ?? '');
      if (this.fallback && /429|-32005|Rate limit|502|503|504|fetch failed|ECONNRESET|timed out/i.test(msg)) {
        return await this.fallback.send<T>(method, params, isCacheable);
      }
      throw err;
    } finally {
      this.release();
    }
  }
}

export async function connectApi(timeoutMs = 12_000): Promise<{ api: ApiPromise; provider: HttpProvider }> {
  const preferOfficial = Date.now() < _rpcPreferOfficialUntil;
  const desiredPrimary = preferOfficial ? FLOP_TESTNET_HTTP[1] : FLOP_TESTNET_HTTP[0];
  if (_sharedApi && _sharedProvider && _sharedApi.isConnected) {
    if (!preferOfficial || _sharedRpcUrl === desiredPrimary) {
      return { api: _sharedApi, provider: _sharedProvider };
    }
    resetSharedApi(true);
  }
  if (_sharedApi && !_sharedApi.isConnected) {
    resetSharedApi();
  }
  if (_connectingPromise) {
    return withRpcTimeout(_connectingPromise, timeoutMs, 'FLOP Testnet RPC connection');
  }
  const connPromise = (async () => {
    const endpoints = preferOfficial ? [...FLOP_TESTNET_HTTP].reverse() : FLOP_TESTNET_HTTP;
    let lastErr: unknown = null;
    for (let i = 0; i < endpoints.length; i++) {
      const url = endpoints[i];
      const altUrl = endpoints[(i + 1) % endpoints.length];
      try {
        const provider = new ResilientHttpProvider(url, altUrl);
        const api = await withRpcTimeout(
          ApiPromise.create({ provider, noInitWarn: true }),
          Math.min(timeoutMs, 10_000),
          `FLOP RPC init (${url})`,
          true
        );
        _sharedProvider = provider;
        _sharedApi = api;
        _sharedRpcUrl = url;
        return { api, provider };
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('All FLOP Testnet HTTP RPC endpoints failed');
  })()
    .catch((err) => {
      resetSharedApi();
      throw err;
    })
    .finally(() => {
      if (_connectingPromise === connPromise) _connectingPromise = null;
    });
  _connectingPromise = connPromise;

  return withRpcTimeout(connPromise, timeoutMs, 'FLOP Testnet RPC connection');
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

function parseNumericWei(raw: unknown): bigint | null {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).replace(/,/g, '').trim();
  if (!/^\d+$/.test(cleaned)) return null;
  try {
    return BigInt(cleaned);
  } catch {
    return null;
  }
}

export async function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } catch {
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchFlopscanTxs(
  address: string,
  limit = 40
): Promise<{ ok: boolean; txs: Record<string, any>[] }> {
  const url = `https://testnet.flopscan.io/api/accounts/${address}/transactions?limit=${limit}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(5_500),
        headers: { accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          return { ok: true, txs: data as Record<string, any>[] };
        }
      }
    } catch {}
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 450));
    }
  }
  return { ok: false, txs: [] };
}

function analyzeRecentSettles(
  txRes: { ok: boolean; txs: Record<string, any>[] },
  feeMultiplier: number
): RecentSettleHealth {
  if (!txRes.ok) {
    return {
      indexerOk: false,
      scannedTxs: 0,
      totalSettles: 0,
      succeededSettles: 0,
      failedSettles: 0,
      batchedSettles: 0,
      dropCapacityCount: 0,
      slotChurnPct: null,
      totalSettledGn: 0,
      avgGnPerSettle: null,
      realizedGnPerHour: null,
      spanHours: null,
      repeatedFailChannels: 0,
      estBurnedFlop: 0,
      suspect4384Loop: false,
    };
  }
  let totalSettles = 0;
  let succeededSettles = 0;
  let failedSettles = 0;
  let batchedSettles = 0;
  let dropCapacityCount = 0;
  let totalSettledGn = 0;
  let minTs = Infinity;
  let maxTs = 0;
  const failedByChannel = new Map<string, number>();

  const recordCall = (
    section: string,
    method: string,
    args: any,
    txSuccess: boolean,
    isBatched: boolean
  ) => {
    if (section !== 'computeChannel') return;
    if (method === 'dropCapacityReservation') {
      dropCapacityCount += 1;
      return;
    }
    if (!/^(settle|forceSettle)/i.test(method)) return;
    totalSettles += 1;
    if (isBatched) batchedSettles += 1;
    if (txSuccess === false) {
      failedSettles += 1;
      const chId =
        typeof args?.channel_id === 'string'
          ? args.channel_id.toLowerCase()
          : typeof args?.channelId === 'string'
            ? args.channelId.toLowerCase()
            : Array.isArray(args) && typeof args[0] === 'string'
              ? args[0].toLowerCase()
              : '';
      if (chId) {
        failedByChannel.set(chId, (failedByChannel.get(chId) ?? 0) + 1);
      }
    } else {
      succeededSettles += 1;
      const rawGn = args?.aggregate_gn ?? args?.aggregateGn ?? (Array.isArray(args) ? args[2] : null);
      if (rawGn != null) {
        const gn = Number(String(rawGn).replace(/,/g, ''));
        if (Number.isFinite(gn) && gn > 0) totalSettledGn += gn;
      }
    }
  };

  for (const tx of txRes.txs) {
    const ts = Number(tx?.timestamp ?? 0);
    if (Number.isFinite(ts) && ts > 0) {
      if (ts < minTs) minTs = ts;
      if (ts > maxTs) maxTs = ts;
    }
    const txSuccess = tx?.success !== false;
    const sec = String(tx?.section || '');
    const met = String(tx?.method || '');
    if (sec === 'utility' && (met === 'forceBatch' || met === 'batch' || met === 'batchAll')) {
      const calls = Array.isArray(tx?.params?.calls)
        ? tx.params.calls
        : Array.isArray(tx?.params?.[0])
          ? tx.params[0]
          : [];
      for (const c of calls) {
        recordCall(
          String(c?.section || c?.pallet || ''),
          String(c?.method || c?.call || ''),
          c?.args ?? c?.params,
          txSuccess,
          true
        );
      }
    } else {
      recordCall(sec, met, tx?.params, txSuccess, false);
    }
  }

  let repeatedFailChannels = 0;
  for (const cnt of failedByChannel.values()) {
    if (cnt >= 2) repeatedFailChannels += 1;
  }

  const estBurnedFlop = Number((failedSettles * feeMultiplier * 0.024).toFixed(2));
  const suspect4384Loop = repeatedFailChannels > 0 || failedSettles >= 3;
  const spanHours =
    maxTs > minTs && maxTs - minTs >= 60_000
      ? Number(((maxTs - minTs) / 3_600_000).toFixed(2))
      : null;
  const avgGnPerSettle =
    succeededSettles > 0 && totalSettledGn > 0
      ? Math.round(totalSettledGn / succeededSettles)
      : null;
  const realizedGnPerHour =
    spanHours !== null && spanHours >= 0.05 && totalSettledGn > 0
      ? Math.round(totalSettledGn / spanHours)
      : null;
  const churnDenom = dropCapacityCount + succeededSettles;
  const slotChurnPct =
    churnDenom >= 4 ? Number(((dropCapacityCount / churnDenom) * 100).toFixed(1)) : null;

  return {
    indexerOk: true,
    scannedTxs: txRes.txs.length,
    totalSettles,
    succeededSettles,
    failedSettles,
    batchedSettles,
    dropCapacityCount,
    slotChurnPct,
    totalSettledGn,
    avgGnPerSettle,
    realizedGnPerHour,
    spanHours,
    repeatedFailChannels,
    estBurnedFlop,
    suspect4384Loop,
  };
}

let periodCache: PeriodSnapshotCache | null = null;
const PERIOD_CACHE_TTL_MS = 180_000;

let gpuProbeStatsCache: { fetchedAt: number; stats: GpuProbeNetworkStats } | null = null;
const GPU_PROBE_COUNT_TTL_MS = 600_000;

let healthyMinersCache: { fetchedAt: number; data: HealthyMinersResponse } | null = null;
const HEALTHY_MINERS_TTL_MS = 180_000;

let flopmeshDirectoryCache: {
  fetchedAt: number;
  rows: FlopmeshDirectoryEntry[];
  byMiner: Map<string, FlopmeshDirectoryEntry>;
  readyCount: number;
} | null = null;
const FLOPMESH_DIR_TTL_MS = 180_000;

export async function fetchFlopmeshDirectory(): Promise<{
  rows: FlopmeshDirectoryEntry[];
  byMiner: Map<string, FlopmeshDirectoryEntry>;
  readyCount: number;
}> {
  if (flopmeshDirectoryCache && Date.now() - flopmeshDirectoryCache.fetchedAt < FLOPMESH_DIR_TTL_MS) {
    return flopmeshDirectoryCache;
  }
  return singleflight('flopmeshDirectory', async () => {
    if (flopmeshDirectoryCache && Date.now() - flopmeshDirectoryCache.fetchedAt < FLOPMESH_DIR_TTL_MS) {
      return flopmeshDirectoryCache;
    }
    let dirRes: any = null;
    for (const [url, timeoutMs] of [
      ['https://flopmesh.com/api/endpoint-ads?all=1', 6_500],
      ['https://flopmesh.com/api/miners', 5_000],
    ] as const) {
      try {
        const r = await fetch(url, {
          signal: AbortSignal.timeout(timeoutMs),
          headers: { accept: 'application/json' },
        });
        if (!r.ok) continue;
        const j = await r.json();
        if (Array.isArray(j?.data) && j.data.length > 0) {
          dirRes = j;
          break;
        }
      } catch {}
    }
    const rawDirList = Array.isArray(dirRes?.data) ? (dirRes.data as any[]) : [];
    const byMiner = new Map<string, FlopmeshDirectoryEntry>();
    for (const item of rawDirList) {
      const addr = typeof item?.miner === 'string' ? item.miner.trim() : '';
      if (!addr) continue;
      const epRaw = typeof item.endpoint === 'string' && item.endpoint.trim() ? item.endpoint.trim() : null;
      const minEsc = item.minEscrowFlop != null ? Number(item.minEscrowFlop) : null;
      const maxTurns = item.maxTurns != null ? Number(item.maxTurns) : null;
      const maxDurSec = item.maxDurationSeconds != null ? Number(item.maxDurationSeconds) : null;
      const freeSlots = item.capacity_free_slots != null ? Number(item.capacity_free_slots) : null;
      const latencyMs = item.latencyMs != null ? Number(item.latencyMs) : null;
      const capGflops = item.cap_gflops != null ? Number(item.cap_gflops) : 0;
      const candidate: FlopmeshDirectoryEntry = {
        miner: addr,
        name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : null,
        endpoint: epRaw,
        model: typeof item.model === 'string' && item.model.trim() ? item.model.trim() : null,
        minEscrowFlop: minEsc !== null && Number.isFinite(minEsc) && minEsc > 0 ? minEsc : null,
        maxTurns: maxTurns !== null && Number.isFinite(maxTurns) && maxTurns > 0 ? maxTurns : null,
        maxDurationSeconds: maxDurSec !== null && Number.isFinite(maxDurSec) && maxDurSec > 0 ? maxDurSec : null,
        freeSlots: freeSlots !== null && Number.isFinite(freeSlots) ? freeSlots : null,
        latencyMs: latencyMs !== null && Number.isFinite(latencyMs) && latencyMs > 0 ? Math.round(latencyMs) : null,
        capGflops: Number.isFinite(capGflops) && capGflops > 0 ? capGflops : 0,
        ready: item.ready !== false,
        gasPaused: item.gasPaused === true,
      };
      const prev = byMiner.get(addr);
      if (!prev || (!prev.endpoint && candidate.endpoint) || (prev.capGflops === 0 && candidate.capGflops > 0)) {
        byMiner.set(addr, candidate);
      }
    }
    const rows = Array.from(byMiner.values());
    const readyCount = Number(dirRes?.readyCount ?? rows.filter((r) => r.ready && !r.gasPaused).length);
    if (rows.length > 0) {
      flopmeshDirectoryCache = { fetchedAt: Date.now(), rows, byMiner, readyCount };
      return flopmeshDirectoryCache;
    }
    return flopmeshDirectoryCache ?? { rows: [], byMiner, readyCount: 0 };
  });
}

function numericPercentile(sortedAsc: number[], pct: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, Math.floor((sortedAsc.length - 1) * pct)));
  return sortedAsc[idx];
}

function normalizeModelKey(model: string | null | undefined): string {
  if (!model) return '';
  return model.trim().toLowerCase().replace(/^qwen\//, '');
}

function computePeerBenchmark(params: {
  address: string;
  myCap: number;
  myModel: string | null;
  myPeriodGn: number;
  dirRows: FlopmeshDirectoryEntry[];
  liveBlockSeconds: number;
}): MinerPeerBenchmark | null {
  const { address, myCap, myModel, myPeriodGn, dirRows, liveBlockSeconds } = params;
  if (!Number.isFinite(myCap) || myCap < 500 || dirRows.length < 20) return null;

  const capRangeMin = Math.round(myCap * 0.8);
  const capRangeMax = Math.round(myCap * 1.2);
  const capPeers = dirRows.filter((d) => d.capGflops >= capRangeMin && d.capGflops <= capRangeMax);
  if (capPeers.length < 5) return null;

  // Determine dominant model across same-cap peers
  const modelCounts = new Map<string, { label: string; count: number }>();
  for (const p of capPeers) {
    if (!p.model) continue;
    const k = normalizeModelKey(p.model);
    if (!k) continue;
    const cur = modelCounts.get(k);
    if (cur) cur.count += 1;
    else modelCounts.set(k, { label: p.model, count: 1 });
  }
  let dominantModel: string | null = null;
  let dominantCount = 0;
  let totalWithModel = 0;
  for (const v of modelCounts.values()) {
    totalWithModel += v.count;
    if (v.count > dominantCount) {
      dominantCount = v.count;
      dominantModel = v.label;
    }
  }
  const dominantModelPct =
    totalWithModel > 0 && dominantCount > 0 ? Math.round((dominantCount / totalWithModel) * 100) : null;

  const myModelKey = normalizeModelKey(myModel);
  const sameModelPeers = myModelKey
    ? capPeers.filter((p) => normalizeModelKey(p.model) === myModelKey)
    : [];
  const useModelFilter = sameModelPeers.length >= 8;
  const cohort = useModelFilter ? sameModelPeers : capPeers;

  const rankMap = periodCache?.rankByMiner ?? null;
  const enriched = cohort.map((p) => {
    const pInfo = rankMap?.get(p.miner);
    return {
      entry: p,
      periodGn: p.miner === address ? Math.max(myPeriodGn, pInfo?.gn ?? 0) : (pInfo?.gn ?? 0),
      periodRank: pInfo?.rank ?? null,
    };
  });

  const earningGns = enriched
    .map((e) => e.periodGn)
    .filter((g) => g > 0)
    .sort((a, b) => a - b);

  const peerMedianPeriodGn = earningGns.length > 0 ? Math.round(numericPercentile(earningGns, 0.5)) : 0;
  const peerP75PeriodGn = earningGns.length > 0 ? Math.round(numericPercentile(earningGns, 0.75)) : 0;
  const peerP90PeriodGn = earningGns.length > 0 ? Math.round(numericPercentile(earningGns, 0.9)) : 0;

  let yourPercentileInClass: number | null = null;
  if (earningGns.length > 0) {
    if (myPeriodGn <= 0) {
      yourPercentileInClass = 0;
    } else {
      const belowOrEq = earningGns.filter((g) => g <= myPeriodGn).length;
      yourPercentileInClass = Math.min(100, Math.max(1, Math.round((belowOrEq / earningGns.length) * 100)));
    }
  }

  const escrows = cohort
    .map((p) => p.minEscrowFlop)
    .filter((v): v is number => v !== null && Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  const latencies = cohort
    .map((p) => p.latencyMs)
    .filter((v): v is number => v !== null && Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  const turns = cohort
    .map((p) => p.maxTurns)
    .filter((v): v is number => v !== null && Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  const durations = cohort
    .map((p) => (p.maxDurationSeconds ? Math.round(p.maxDurationSeconds) : null))
    .filter((v): v is number => v !== null && Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);

  const topPeers: SameClassPeerSnapshot[] = enriched
    .filter((e) => e.entry.miner !== address && e.periodGn > 0)
    .sort((a, b) => b.periodGn - a.periodGn)
    .slice(0, 3)
    .map((e) => ({
      address: e.entry.miner,
      model: e.entry.model,
      capGflopsPerSec: Math.round(e.entry.capGflops),
      periodGn: e.periodGn,
      periodRank: e.periodRank,
      minEscrowFlop: e.entry.minEscrowFlop,
      maxTurns: e.entry.maxTurns,
      maxDurationBlocks: e.entry.maxDurationSeconds
        ? Math.round(e.entry.maxDurationSeconds)
        : null,
      latencyMs: e.entry.latencyMs,
    }));

  return {
    capRangeMin,
    capRangeMax,
    modelFilter: useModelFilter ? myModel : null,
    dominantModel,
    dominantModelPct,
    peerCount: cohort.length,
    earningPeerCount: earningGns.length,
    yourPeriodGn: myPeriodGn,
    peerMedianPeriodGn,
    peerP75PeriodGn,
    peerP90PeriodGn,
    yourPercentileInClass,
    peerMedianMinEscrowFlop: escrows.length > 0 ? Number(numericPercentile(escrows, 0.5).toFixed(2)) : null,
    peerMedianLatencyMs: latencies.length > 0 ? Math.round(numericPercentile(latencies, 0.5)) : null,
    peerMedianMaxTurns: turns.length > 0 ? Math.round(numericPercentile(turns, 0.5)) : null,
    peerMedianMaxDurationBlocks: durations.length > 0 ? Math.round(numericPercentile(durations, 0.5)) : null,
    topPeers,
  };
}

function buildPriorityActionsFromChecks(
  checks: DiagnosticCheck[],
  overrides: Record<
    string,
    { priority?: 'P0' | 'P1' | 'P2'; order?: number; impact?: string; command?: string | null }
  > = {}
): PriorityAction[] {
  const rankOrder = { P0: 0, P1: 1, P2: 2 };
  const actions: Array<{ item: PriorityAction; order: number }> = [];
  for (const c of checks) {
    if (c.status === 'PASS') continue;
    const ov = overrides[c.id];
    const priority: 'P0' | 'P1' | 'P2' =
      ov?.priority ?? (c.status === 'FAIL' ? 'P0' : 'P1');
    actions.push({
      order: ov?.order ?? 50,
      item: {
        priority,
        checkId: c.id,
        title: c.title,
        impact: ov?.impact ?? c.value,
        action: c.remediation || c.detail,
        command: ov?.command ?? null,
        issueRef: c.issueRef ?? null,
      },
    });
  }
  actions.sort((a, b) => rankOrder[a.item.priority] - rankOrder[b.item.priority] || a.order - b.order);
  return actions.slice(0, 3).map((x) => x.item);
}

let faucetLimitsCache: { fetchedAt: number; data: FaucetStatusSummary } | null = null;
const FAUCET_LIMITS_TTL_MS = 60_000;

let networkSummaryCache: { fetchedAt: number; data: any } | null = null;
const NETWORK_SUMMARY_TTL_MS = 90_000;

const minerDiagCache = new Map<string, { fetchedAt: number; data: MinerDiagnosticReport }>();
const agentDiagCache = new Map<string, { fetchedAt: number; data: AgentDiagnosticReport }>();
const validatorDiagCache = new Map<string, { fetchedAt: number; data: ValidatorDiagnosticReport }>();
const DIAG_CACHE_TTL_MS = 25_000;
const VALIDATOR_CACHE_TTL_MS = 45_000;

function setBoundedCache<T>(map: Map<string, { fetchedAt: number; data: T }>, key: string, data: T, maxSize = 200) {
  if (map.size >= maxSize) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  map.set(key, { fetchedAt: Date.now(), data });
}

export function recommendedTipForMultiplier(feeMultiplier: number): number {
  return feeMultiplier >= 3 ? 0.1 : 0;
}

export async function fetchFaucetStatus(): Promise<FaucetStatusSummary | null> {
  if (faucetLimitsCache && Date.now() - faucetLimitsCache.fetchedAt < FAUCET_LIMITS_TTL_MS) {
    return faucetLimitsCache.data;
  }
  return singleflight('faucetLimits', async () => {
    if (faucetLimitsCache && Date.now() - faucetLimitsCache.fetchedAt < FAUCET_LIMITS_TTL_MS) {
      return faucetLimitsCache.data;
    }
    try {
      const res = await fetch('https://faucet.flop.network/limits', {
        signal: AbortSignal.timeout(3_500),
        headers: { accept: 'application/json' },
      });
      if (!res.ok) return faucetLimitsCache?.data ?? null;
      const j = (await res.json()) as Record<string, any>;
      const data: FaucetStatusSummary = {
        status: String(j?.faucet?.status ?? 'unknown'),
        indexerReady:
          typeof j?.claimService?.indexerReady === 'boolean'
            ? j.claimService.indexerReady
            : undefined,
        funded: typeof j?.faucet?.funded === 'boolean' ? j.faucet.funded : null,
        agentQueueWaiting: Number(j?.faucet?.agent?.queue?.waiting ?? 0),
        agentQueueCapacity: Number(j?.faucet?.agent?.queue?.capacity ?? 0),
        agentQueueAccepting: Boolean(j?.faucet?.agent?.queue?.accepting ?? false),
        agentGrantFlop: Number(j?.faucet?.agent?.grantFlop ?? 5),
        agentRefillFlop: Number(j?.faucet?.agent?.refillFlop ?? 10),
        rolling24hCapFlop: Number(j?.faucet?.agent?.rolling24HourCapFlop ?? 100),
        refillSpendMultiplier: Number(j?.faucet?.agent?.refillSpendMultiplier ?? 2),
        minimumRefillSpendFlop: Number(j?.faucet?.agent?.minimumRefillSpendFlop ?? 0.425),
        minerSponsorStatus: String(j?.sponsor?.miner?.status ?? 'unknown'),
        minerSponsorFreePositions: Number(j?.sponsor?.miner?.automatic?.freePositions ?? 0),
        minerSponsorUncalibrated: Number(j?.sponsor?.miner?.automatic?.uncalibrated ?? 0),
        minerSponsorMaxUncalibrated: Number(j?.sponsor?.miner?.automatic?.max ?? 200),
      };
      faucetLimitsCache = { fetchedAt: Date.now(), data };
      return data;
    } catch {
      return faucetLimitsCache?.data ?? null;
    }
  });
}

async function fetchGpuProbeStats(api: ApiPromise): Promise<GpuProbeNetworkStats | null> {
  if (!api.query?.hwCalibration?.gpuProbeRecords?.entries) return null;
  if (gpuProbeStatsCache && Date.now() - gpuProbeStatsCache.fetchedAt < GPU_PROBE_COUNT_TTL_MS) {
    return gpuProbeStatsCache.stats;
  }
  return singleflight('gpuProbeStats', async () => {
    if (gpuProbeStatsCache && Date.now() - gpuProbeStatsCache.fetchedAt < GPU_PROBE_COUNT_TTL_MS) {
      return gpuProbeStatsCache.stats;
    }
    try {
      const kappaAnchor = Number(api.consts?.hwCalibration?.kappaAnchorGnPerSec?.toString?.() ?? '400000');
      const kappaRef = Number(api.consts?.hwCalibration?.kappaReferenceMilliTflops?.toString?.() ?? '345300');
      const kappaFactor = kappaRef > 0 ? Number(((kappaAnchor / kappaRef) * 1000).toFixed(2)) : 1158.41;

      const entries = await api.query.hwCalibration.gpuProbeRecords.entries();
      const tflops = entries
        .map(([, v]) => {
          const j = (v as any)?.isSome ? (v as any).unwrap().toJSON() : null;
          return j?.measuredMilliTflops != null ? Number(j.measuredMilliTflops) / 1000 : 0;
        })
        .filter((x) => x > 0)
        .sort((a, b) => a - b);

      const n = tflops.length;
      const minTflops = n > 0 ? Number(tflops[0].toFixed(2)) : 0;
      const maxTflops = n > 0 ? Number(tflops[n - 1].toFixed(2)) : 0;
      const binCount = 24;
      const histogram: GpuProbeHistogramBin[] = [];
      if (n > 0) {
        const logMin = Math.log10(Math.max(1, minTflops));
        const logMax = Math.log10(Math.max(Math.max(1, minTflops) + 1, maxTflops));
        const logSpan = Math.max(0.01, logMax - logMin);
        for (let i = 0; i < binCount; i++) {
          const bMin = Math.pow(10, logMin + (i / binCount) * logSpan);
          const bMax = Math.pow(10, logMin + ((i + 1) / binCount) * logSpan);
          histogram.push({
            min: Number(bMin.toFixed(2)),
            max: Number(bMax.toFixed(2)),
            count: 0,
            pctStart: Number(((i / binCount) * 100).toFixed(2)),
            pctEnd: Number((((i + 1) / binCount) * 100).toFixed(2)),
          });
        }
        for (const v of tflops) {
          const ratio = (Math.log10(Math.max(1, v)) - logMin) / logSpan;
          const idx = Math.min(binCount - 1, Math.max(0, Math.floor(ratio * binCount)));
          histogram[idx].count += 1;
        }
      }
      const stats: GpuProbeNetworkStats = {
        count: n,
        kappaFactor,
        minTflops,
        medianTflops: n > 0 ? Number(tflops[Math.floor(n / 2)].toFixed(2)) : 0,
        p90Tflops: n > 0 ? Number(tflops[Math.min(n - 1, Math.floor(n * 0.9))].toFixed(2)) : 0,
        maxTflops,
        histogram,
      };
      gpuProbeStatsCache = { fetchedAt: Date.now(), stats };
      return stats;
    } catch {
      return gpuProbeStatsCache?.stats ?? null;
    }
  });
}

export async function fetchBlockRewardsContext(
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

    // Refresh full miner periodCredit leaderboard with 3m in-memory cache + singleflight
    let snap = periodCache;
    if (!snap || snap.periodIndex !== periodIndex || Date.now() - snap.fetchedAt > PERIOD_CACHE_TTL_MS) {
      snap = await singleflight(`periodCredit:${periodIndex}`, async () => {
        if (periodCache && periodCache.periodIndex === periodIndex && Date.now() - periodCache.fetchedAt <= PERIOD_CACHE_TTL_MS) {
          return periodCache;
        }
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
        const fresh: PeriodSnapshotCache = {
          fetchedAt: Date.now(),
          periodIndex,
          totalPeriodGn,
          rows,
          rankByMiner,
          medianGn: rows.length > 0 ? rows[Math.floor(rows.length / 2)].gn : 0,
          topMinerGn: rows.length > 0 ? rows[0].gn : 0,
        };
        periodCache = fresh;
        return fresh;
      });
    }

    const nextPayoutBlock = Math.ceil((headBlock + 1) / distBlocks) * distBlocks;
    const blocksRemaining = Math.max(0, nextPayoutBlock - headBlock);
    const liveBlockSeconds = (await fetchLiveBlockCadence(api, headBlock)) / 1000;
    const estHoursRemaining = Number(((blocksRemaining * liveBlockSeconds) / 3600).toFixed(1));
    const effectivePoolGn = Math.max(totalPeriodGn, snap.totalPeriodGn);
    const denomGn = Math.max(1, effectivePoolGn);

    const topMiners: TopPeriodMiner[] = snap.rows.slice(0, 10).map((r, idx) => ({
      rank: idx + 1,
      address: r.miner,
      creditedGn: r.gn,
      sharePct: Number(((r.gn / denomGn) * 100).toFixed(4)),
      estPayoutFlop: Number(((r.gn / denomGn) * periodPoolFlop).toFixed(2)),
    }));

    const summary: NetworkBlockRewardsSummary = {
      enabled,
      periodIndex,
      distributionPeriodBlocks: distBlocks,
      nextPayoutBlock,
      blocksRemaining,
      estHoursRemaining,
      periodPoolFlop,
      totalPeriodGn: effectivePoolGn,
      activeEarningMiners: snap.rows.length,
      medianGn: snap.medianGn,
      topMinerGn: snap.topMinerGn,
      topMiners,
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

let _releasesCache: { fetchedAt: number; runbook: UpgradeRunbook } | null = null;
const RELEASES_TTL_MS = 5 * 60_000;

export async function fetchUpgradeRunbook(): Promise<UpgradeRunbook> {
  const now = Date.now();
  if (_releasesCache && now - _releasesCache.fetchedAt < RELEASES_TTL_MS) {
    return _releasesCache.runbook;
  }

  let liveManifestFetched = false;
  let minerWorker: ReleaseComponentInfo = {
    latest: '0.1.929',
    image: 'ghcr.io/flop-labs/flop-core/miner-worker:v0.1.929',
    minimum: '0.1.172',
  };
  let minerVllmToploc: ReleaseComponentInfo = {
    latest: '0.1.603',
    image: 'ghcr.io/flop-labs/flop-core/miner-vllm-toploc:v0.1.603',
    minimum: '0.1.172',
  };
  let cli: ReleaseComponentInfo = {
    latest: '0.1.650',
    image: 'ghcr.io/flop-labs/flop-core/cli:v0.1.650',
    minimum: '0.1.172',
  };

  try {
    const res = await fetch(OFFICIAL_RELEASES_JSON_URL, {
      signal: AbortSignal.timeout(5_000),
      headers: { accept: 'application/json' },
    });
    if (res.ok) {
      const j = (await res.json()) as Record<string, any>;
      if (j?.['miner-worker']?.latest && j?.['miner-worker']?.image) {
        minerWorker = {
          latest: String(j['miner-worker'].latest),
          image: String(j['miner-worker'].image),
          minimum: String(j['miner-worker'].minimum || '0.1.172'),
          minimumReason: j['miner-worker'].minimum_reason
            ? String(j['miner-worker'].minimum_reason)
            : undefined,
        };
        liveManifestFetched = true;
      }
      if (j?.['miner-vllm-toploc']?.latest && j?.['miner-vllm-toploc']?.image) {
        minerVllmToploc = {
          latest: String(j['miner-vllm-toploc'].latest),
          image: String(j['miner-vllm-toploc'].image),
          minimum: String(j['miner-vllm-toploc'].minimum || '0.1.172'),
          minimumReason: j['miner-vllm-toploc'].minimum_reason
            ? String(j['miner-vllm-toploc'].minimum_reason)
            : undefined,
        };
      }
      if (j?.cli?.latest && j?.cli?.image) {
        cli = {
          latest: String(j.cli.latest),
          image: String(j.cli.image),
          minimum: String(j.cli.minimum || '0.1.172'),
          minimumReason: j.cli.minimum_reason ? String(j.cli.minimum_reason) : undefined,
        };
      }
    }
  } catch {}

  const runbook: UpgradeRunbook = {
    checkedAt: new Date().toISOString(),
    manifestUrl: OFFICIAL_RELEASES_JSON_URL,
    officialDocUrl: OFFICIAL_UPGRADE_DOC_URL,
    liveManifestFetched,
    components: { minerWorker, minerVllmToploc, cli },
    keyRules: [
      {
        id: 'hardware_floor_16gb_cc8',
        severity: 'CRITICAL',
        title: 'Helper 0.2.8 script vs. actual gpu-probe container GPU requirements',
        detail:
          'Official upgrade-worker.sh (helper 0.2.8) enforces a bash preflight floor of CC >= 8.0 and >= 16,000 MiB VRAM (MIG off). However, the official gpu-probe CUDA container (prover.py) itself uses only ~2.1 GiB VRAM and runs cleanly on CC >= 7.5 (Turing) and 6 GB+ GPUs with NVIDIA driver >= 580 (CUDA 13.0) when launched via manual gpu-prover container + drained-entry mode.',
      },
      {
        id: 'drained_entry_renewal',
        severity: 'IMPORTANT',
        title: 'Drained-entry renewal steps for manual setups or expired leases (#4716)',
        detail:
          'If not using install.sh --remeasure: stop watchdog and vLLM (verify 0 MiB VRAM in nvidia-smi), ensure gpu-prover container and /run/flop-prover/gpu-0.sock are healthy, remove /data/gpu-probe-entry-released, set GPU_PROBE_SHADOW_ENTRY_WAIT_MS=1500000 (25 min), start only miner-worker until acceptedAt updates on-chain, then restore GPU_PROBE_SHADOW_ENTRY_WAIT_MS=300000 and restart vLLM + watchdog.',
        ref: '#4716',
      },
      {
        id: 'nvidia_driver_580_cuda13',
        severity: 'CRITICAL',
        title: 'Verify NVIDIA host driver >= 580 before running helper 0.2.8 (CUDA 13.0 probe)',
        detail:
          'The gpu-probe image pinned by helper 0.2.8 uses torch 2.13 cu130 and fails CUDA init on driver 550.x ("The NVIDIA driver on your system is too old (found version 12040)", #4607). Check nvidia-smi before stopping an active miner and upgrade the host driver to 580+ first.',
        ref: '#4607',
      },
      {
        id: 'archive_rpc_4592',
        severity: 'CRITICAL',
        title: 'Use an archive-verified RPC (PublicNode) when reconciling old signer fences',
        detail:
          'Miners upgrading to releases.json miner-worker v0.1.898 on pruned Cumulo / mixed testnet.flop.network replicas can hit 4003 State already discarded during fence replay (#4592). Check /api/v1/rpc-health (fastestArchiveWss) and prefer wss://flop-testnet-rpc.publicnode.com until reconciled.',
        ref: '#4592',
      },
      {
        id: 'preserve_identity',
        severity: 'CRITICAL',
        title: 'Keep the exact same miner account, signing keys & directory',
        detail:
          'Back up your .env, mnemonic/signer/enclave keys, and state directory first. Drain active jobs before restarting, and never enroll a second account or wipe your sponsorship.',
      },
      {
        id: 'use_latest_worker',
        severity: 'CRITICAL',
        title: `Use helper 0.2.8 (v0.1.891) or releases.json v${minerWorker.latest} + backend v${minerVllmToploc.latest} (NOT old v0.1.745)`,
        detail:
          'Older v0.1.745 bundles can clear legacy benchmarkBurstCaps without auto-submitting acceptGpuProbeCap on-chain. Use official upgrade helper 0.2.8 or pinned digests from flop.network/releases.json (now also listing long-context Qwen4-35B-A3B).',
        ref: '#4203',
      },
      {
        id: 'stop_vllm_for_probe',
        severity: 'CRITICAL',
        title: 'Stop vLLM backend briefly during the 60s gpu-probe-v1 entry test',
        detail:
          'If the model backend is already loaded in VRAM, the worker skips entry measurement ("GPU probe shadow entry skipped because backend may already be loaded"). Run the 60s CUDA probe on clean VRAM, confirm acceptGpuProbeCap on-chain, then restart vLLM.',
        ref: '#4198',
      },
      {
        id: 'v01929_recovery_renewal_4762',
        severity: 'IMPORTANT',
        title: 'Drain stale channels before upgrading to miner-worker v0.1.929+ (#4762, #4787, #4784)',
        detail:
          'Upgrading while stale channels or signer fences remain can trigger hwCalibration.requestRecoveryRenewal and leave visibleOffers=0 behind a 6h retry cooldown (#4762). Also note: concurrent /session/turn requests on the same channel in v0.1.926-v0.1.935 assign duplicate turn numbers and block cooperative close ("incomplete or mismatched pending close TOPLOC metadata", #4787), and large queued activation backlogs can miss close deadlines (#4784). Clear expired slots and fences first, and verify visibleOffers > 0 after restart.',
        ref: '#4762',
      },
      {
        id: 'timing_and_known_issues',
        severity: 'IMPORTANT',
        title: 'Check pending recoveryRenewals (#4601), #4716 idle re-probe trap, and period payout timing',
        detail:
          'Do NOT run helper 0.2.8 if your miner already has a pending recoveryRenewals record (#4601). Note (#4716): on miner-worker 0.1.891 to 0.1.914, a cap-less miner that was offline >=1h will NOT auto-start idle GPU re-measurement once the local downtime mark is set; run an explicit probe/upgrade instead of waiting. Legacy retained caps remain valid until expiry (604,800-block lease under Runtime 1.14.58).',
        ref: '#4716',
      },
    ],
    preFlightCli:
      'npx -y flop-miner-doctor --check-probe --miner <YOUR_MINER_SS58>',
  };

  _releasesCache = { fetchedAt: now, runbook };
  return runbook;
}

export async function fetchNetworkSummary() {
  if (networkSummaryCache && Date.now() - networkSummaryCache.fetchedAt < NETWORK_SUMMARY_TTL_MS) {
    return networkSummaryCache.data;
  }
  return singleflight('networkSummary', async () => {
    if (networkSummaryCache && Date.now() - networkSummaryCache.fetchedAt < NETWORK_SUMMARY_TTL_MS) {
      return networkSummaryCache.data;
    }
    try {
      const [conn, upgradeRunbook, faucetStatus] = await Promise.all([
        connectApi(9_000),
        fetchUpgradeRunbook(),
        fetchFaucetStatus(),
      ]);
      const api = conn.api;
      const [hdr, fm] = await withRpcTimeout(
        Promise.all([
          api.rpc.chain.getHeader(),
          api.query.transactionPayment.nextFeeMultiplier(),
        ]),
        7_000,
        'networkSummary header'
      );
      const headBlock = hdr.number.toNumber();
      const feeMultiplier = Number((Number(BigInt(fm.toString())) / 1e18).toFixed(2));
      const [br, gpuProbeStats] = await Promise.all([
        withTimeout(fetchBlockRewardsContext(api, headBlock), 7_500, null),
        withTimeout(fetchGpuProbeStats(api), 7_500, gpuProbeStatsCache?.stats ?? null),
      ]);
      const data = {
        headBlock,
        specVersion: api.runtimeVersion.specVersion.toNumber(),
        feeMultiplier,
        recommendedTipFlop: recommendedTipForMultiplier(feeMultiplier),
        faucetStatus,
        blockRewards: br?.summary ?? networkSummaryCache?.data?.blockRewards ?? null,
        gpuProbeCount: gpuProbeStats?.count ?? networkSummaryCache?.data?.gpuProbeCount ?? null,
        gpuProbeStats: gpuProbeStats ?? networkSummaryCache?.data?.gpuProbeStats ?? null,
        upgradeRunbook,
        checkedAt: new Date().toISOString(),
      };
      networkSummaryCache = { fetchedAt: Date.now(), data };
      return data;
    } catch (err) {
      resetSharedApi();
      if (networkSummaryCache) return networkSummaryCache.data;
      throw err;
    }
  });
}

function u64LeBytes(value: bigint): Uint8Array {
  const out = new Uint8Array(8);
  let v = value;
  for (let i = 0; i < 8; i++) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

function deriveChannelIdV1(
  genesisHashU8a: Uint8Array,
  agentSs58: string,
  minerSs58: string,
  nonceBig: bigint
): string {
  const digest = blake2AsU8a(
    concatBytes(
      CHANNEL_ID_DOMAIN_V1,
      new Uint8Array([1]),
      genesisHashU8a,
      decodeAddress(agentSs58),
      decodeAddress(minerSs58),
      u64LeBytes(nonceBig)
    ),
    256
  );
  return '0x' + Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

function parseChannelIdList(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  const matches = raw.match(/0x[0-9a-fA-F]{64}/g) ?? [];
  return Array.from(new Set(matches.map((h) => h.toLowerCase()))).slice(0, 32);
}

export async function diagnoseAgent(
  rawAddress: string,
  rawChannels?: string | null
): Promise<AgentDiagnosticReport> {
  const address = validateSs58(rawAddress);
  const manualIds = parseChannelIdList(rawChannels);
  const cacheKey = `${address}:${manualIds.join(',')}`;
  const cached = agentDiagCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < DIAG_CACHE_TTL_MS) {
    return cached.data;
  }

  return singleflight(`diagnoseAgent:${cacheKey}`, async () => {
    const cachedAgain = agentDiagCache.get(cacheKey);
    if (cachedAgain && Date.now() - cachedAgain.fetchedAt < DIAG_CACHE_TTL_MS) {
      return cachedAgain.data;
    }

    const [conn, txRes] = await Promise.all([
      connectApi(13_000),
      fetchFlopscanTxs(address, 50),
    ]);
    const api = conn.api;

    const [hdr, fmRaw, accRaw, avOpt] = await Promise.all([
      api.rpc.chain.getHeader(),
      api.query.transactionPayment.nextFeeMultiplier(),
      api.query.system.account(address),
      api.query.assets.account(AGENT_VOUCHER_ID, address),
    ]);

    const headBlock = hdr.number.toNumber();
    const specVersion = api.runtimeVersion.specVersion.toNumber();
    const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
    const accJson = accRaw.toJSON() as { data?: { free?: string | number } };
    const freeBalanceFlop = Number(
      formatPlancksFlop(String(accJson?.data?.free ?? '0')).toFixed(4)
    );
    const avJson = (avOpt as any)?.isSome ? (avOpt as any).unwrap().balance.toString() : null;
    const agentVouchers = formatVoucher8(avJson);

    const estOpenFeeFlop = Number((feeMultiplier * 0.012).toFixed(3));
    const estTimeoutFeeFlop = Number((feeMultiplier * 0.0136).toFixed(3));

    const genesisHashU8a = api.genesisHash.toU8a();
    const candidateIds = new Set<string>(manualIds);
    const openedMetaByChannel = new Map<string, { escrowFlop: number; order: number }>();
    const timedOutChannelIds = new Set<string>();

    const txList = txRes.txs;
    let openOrder = 0;
    for (const tx of txList) {
      if (tx?.section !== 'computeChannel' || tx?.success === false) continue;
      const method = String(tx?.method || '');
      const params = Array.isArray(tx?.params) ? tx.params : [];
      if (/^openChannelWith/i.test(method) && params[0] && typeof params[0] === 'object') {
        try {
          const miner = String(params[0].miner ?? '');
          const nonceStr = String(params[0].nonce ?? '').replace(/,/g, '');
          if (miner && /^\d+$/.test(nonceStr)) {
            const derivedId = deriveChannelIdV1(genesisHashU8a, address, miner, BigInt(nonceStr)).toLowerCase();
            candidateIds.add(derivedId);
            // openChannelWithProfiledOffer stores exact deposited escrow wei in params[5]
            const rawDepositWei =
              parseNumericWei(params[5]) ??
              parseNumericWei(params[3]) ??
              parseNumericWei(params[2]) ??
              parseNumericWei(params[0].minEscrow);
            const escrowFlop =
              rawDepositWei !== null && rawDepositWei >= 10n ** 15n
                ? Number(formatPlancksFlop(rawDepositWei).toFixed(4))
                : 0;
            if (escrowFlop > 0 && !openedMetaByChannel.has(derivedId)) {
              openedMetaByChannel.set(derivedId, { escrowFlop, order: openOrder++ });
            }
          }
        } catch {}
      } else if (
        /^(timeout|expireForceOpen|finalize|forceSettle|close)/i.test(method) &&
        typeof params[0] === 'string' &&
        /^0x[0-9a-f]{64}$/i.test(params[0])
      ) {
        const cid = params[0].toLowerCase();
        candidateIds.add(cid);
        if (/^(timeout|expireForceOpen)$/i.test(method)) {
          timedOutChannelIds.add(cid);
        }
      }
    }

    const chIdArray = Array.from(candidateIds).slice(0, 64);
    let closedRecentCount = 0;
    let recentSettledCount = 0;
    let recentTimedOutCount = 0;
    let latestSettledOrder = Number.MAX_SAFE_INTEGER;
    let latestSettledEscrowFlop: number | null = null;
    let latestEstMinerPaidFlop: number | null = null;
    let maxSingleEstMinerPaidFlop = 0;
    let cumulativeEstMinerPaidFlop = 0;
    const channels: AgentRescueChannel[] = [];

    const queried = await Promise.all(
      chIdArray.map(async (channelId) => {
        try {
          const opt = await api!.query.computeChannel.channels(channelId);
          if (!(opt as any)?.isSome) return null;
          return { channelId, ch: (opt as any).unwrap().toJSON() as Record<string, any> };
        } catch {
          return null;
        }
      })
    );

    for (const row of queried) {
      if (!row) continue;
      const { channelId, ch } = row;
      const chAgent = String(ch?.agent ?? '');
      if (chAgent && chAgent !== address && !manualIds.includes(channelId)) continue;

      const stObj = ch?.state ?? {};
      const stateKey =
        typeof stObj === 'string' ? stObj : Object.keys(stObj)[0] || 'unknown';
      if (/^closed$/i.test(stateKey)) {
        closedRecentCount += 1;
        const cidLower = channelId.toLowerCase();
        if (timedOutChannelIds.has(cidLower)) {
          recentTimedOutCount += 1;
        } else {
          const openMeta = openedMetaByChannel.get(cidLower);
          if (openMeta && openMeta.escrowFlop > 0) {
            recentSettledCount += 1;
            const estPaid = Number((openMeta.escrowFlop * 0.85).toFixed(4));
            cumulativeEstMinerPaidFlop = Number((cumulativeEstMinerPaidFlop + estPaid).toFixed(4));
            if (estPaid > maxSingleEstMinerPaidFlop) maxSingleEstMinerPaidFlop = estPaid;
            if (openMeta.order < latestSettledOrder) {
              latestSettledOrder = openMeta.order;
              latestSettledEscrowFlop = openMeta.escrowFlop;
              latestEstMinerPaidFlop = estPaid;
            }
          }
        }
        continue;
      }

      const miner = String(ch?.miner ?? '');
      const escrowFlop = Number(formatPlancksFlop(String(ch?.escrow ?? '0')).toFixed(3));
      const openedAt = Number(ch?.openedAt ?? ch?.opened_at ?? 0);
      const maxDuration = Number(ch?.sla?.maxDuration ?? ch?.sla?.max_duration ?? 1200);

      let deadlineBlock = openedAt + maxDuration;
      let rescueAction: AgentRescueChannel['rescueAction'] = 'wait';
      let isRecoverable = false;
      let txCall: any = null;
      let extrinsicHint: string | null = null;

      if (stObj.pendingAck || stObj.pending_ack) {
        const ackDl = Number(
          stObj.pendingAck?.ackDeadline ?? stObj.pending_ack?.ack_deadline ?? openedAt + 120
        );
        deadlineBlock = ackDl;
        isRecoverable = headBlock > ackDl;
        if (isRecoverable) {
          rescueAction = 'expireForceOpen';
          txCall = api.tx.computeChannel.expireForceOpen?.(channelId) ?? null;
          extrinsicHint = `computeChannel.expireForceOpen("${channelId}")`;
        }
      } else if ('open' in stObj || /^open$/i.test(stateKey)) {
        deadlineBlock = openedAt + maxDuration;
        isRecoverable = headBlock > deadlineBlock;
        if (isRecoverable) {
          rescueAction = 'timeout';
          txCall = api.tx.computeChannel.timeout?.(channelId) ?? null;
          extrinsicHint = `computeChannel.timeout("${channelId}")`;
        }
      } else if (stObj.settling) {
        const dl = Number(
          stObj.settling?.challengeDeadline ??
            stObj.settling?.challenge_deadline ??
            stObj.settling?.settleAt ??
            0
        );
        if (dl > 0) deadlineBlock = dl;
        isRecoverable = dl > 0 && headBlock > dl;
        if (isRecoverable) {
          rescueAction = 'finalize';
          txCall = api.tx.computeChannel.finalize?.(channelId) ?? null;
          extrinsicHint = `computeChannel.finalize("${channelId}")`;
        }
      }

      let estFeeFlop: number | null = isRecoverable ? estTimeoutFeeFlop : null;
      if (txCall) {
        try {
          const info = await txCall.paymentInfo(address);
          estFeeFlop = Number(formatPlancksFlop(info.partialFee.toString()).toFixed(4));
        } catch {}
      }

      // Include live priority tip in reclaim break-even (#4452: excluding tip causes net-loss timeouts at 100x gas)
      const estTipFlop = isRecoverable ? recommendedTipForMultiplier(feeMultiplier) : null;
      const estTotalReclaimFeeFlop =
        estFeeFlop !== null
          ? Number((estFeeFlop + (estTipFlop ?? 0)).toFixed(4))
          : null;
      const netProfitFlop =
        estTotalReclaimFeeFlop !== null
          ? Number((escrowFlop - estTotalReclaimFeeFlop).toFixed(4))
          : null;
      const baseFeeAt1x =
        estFeeFlop !== null && feeMultiplier > 0 ? estFeeFlop / feeMultiplier : 0.0136;
      const breakEvenMultiplier =
        isRecoverable && baseFeeAt1x > 0
          ? Math.max(1, Math.floor(((escrowFlop - (estTipFlop ?? 0) - 0.05) / baseFeeAt1x) * 10) / 10)
          : null;

      let profitVerdict: AgentRescueChannel['profitVerdict'] = 'ACTIVE_WAIT_EXPIRY';
      if (isRecoverable && estTotalReclaimFeeFlop !== null && netProfitFlop !== null) {
        if (netProfitFlop <= 0.05) {
          profitVerdict = 'WAIT_LOWER_GAS';
        } else if (freeBalanceFlop <= estTotalReclaimFeeFlop + 0.03) {
          profitVerdict = 'INSUFFICIENT_BALANCE';
        } else {
          profitVerdict = 'PROFITABLE_NOW';
        }
      }

      channels.push({
        channelId,
        miner,
        state: stateKey,
        escrowFlop,
        openedAt,
        deadlineBlock,
        blocksDelta: deadlineBlock - headBlock,
        isRecoverable,
        rescueAction,
        estFeeFlop,
        estTipFlop,
        estTotalReclaimFeeFlop,
        netProfitFlop,
        breakEvenMultiplier,
        profitVerdict,
        extrinsicHint,
      });
    }

    channels.sort(
      (a, b) =>
        Number(b.profitVerdict === 'PROFITABLE_NOW') -
          Number(a.profitVerdict === 'PROFITABLE_NOW') ||
        Number(b.isRecoverable) - Number(a.isRecoverable) ||
        b.escrowFlop - a.escrowFlop
    );

    const totalLockedEscrowFlop = Number(
      channels.reduce((acc, c) => acc + c.escrowFlop, 0).toFixed(3)
    );
    const recoverableEscrowFlop = Number(
      channels
        .filter((c) => c.isRecoverable)
        .reduce((acc, c) => acc + c.escrowFlop, 0)
        .toFixed(3)
    );
    const profitableNowCount = channels.filter(
      (c) => c.profitVerdict === 'PROFITABLE_NOW'
    ).length;
    const settlingFinalizableCount = channels.filter(
      (c) => c.isRecoverable && c.rescueAction === 'finalize'
    ).length;
    const waitGasCount = channels.filter((c) => c.profitVerdict === 'WAIT_LOWER_GAS').length;
    const insuffCount = channels.filter(
      (c) => c.profitVerdict === 'INSUFFICIENT_BALANCE'
    ).length;

    const checks: DiagnosticCheck[] = [];
    const liveTipFlop = recommendedTipForMultiplier(feeMultiplier);
    const minToOpenNext = Number((estOpenFeeFlop + liveTipFlop + 0.52).toFixed(2));
    const refundReserveFlop = Number((estTimeoutFeeFlop + liveTipFlop + 0.1).toFixed(2));
    const minSafeBalanceFor052Flop = Number((minToOpenNext + refundReserveFlop).toFixed(2));
    const safeMaxNewSessionEscrowFlop = Number(
      Math.max(0, freeBalanceFlop - (estOpenFeeFlop + estTimeoutFeeFlop + liveTipFlop * 2 + 0.1)).toFixed(3)
    );

    if (freeBalanceFlop < minToOpenNext) {
      checks.push({
        id: 'agent_balance',
        status: recoverableEscrowFlop > 0 ? 'WARN' : 'FAIL',
        title: 'Agent Free Balance vs. Current Open Gas',
        issueRef: '#4707',
        value: `${freeBalanceFlop.toFixed(4)} FLOP (need ~${minToOpenNext} open / ${minSafeBalanceFor052Flop} refund-safe)`,
        detail: `At ${feeMultiplier}x gas, opening a refill-eligible >=0.52 FLOP session costs ~${minToOpenNext} FLOP (escrow + open gas + tip), and staying refund-safe (#4707) requires ~${minSafeBalanceFor052Flop} FLOP.`,
        remediation:
          profitableNowCount > 0
            ? `Reclaim your ${profitableNowCount} profitable expired channel(s) below first to restore free balance.`
            : 'Wait for feeMultiplier to drop or check faucet refill eligibility (>=0.425 FLOP minerPaid settled spend required).',
      });
    } else if (freeBalanceFlop < minSafeBalanceFor052Flop) {
      checks.push({
        id: 'agent_balance',
        status: 'WARN',
        title: 'Agent Balance Below Refund-Safe Reserve (#4707)',
        issueRef: '#4707',
        value: `${freeBalanceFlop.toFixed(4)} FLOP (need ~${minSafeBalanceFor052Flop} FLOP refund-safe)`,
        detail: `Balance can open a 0.52 FLOP channel (~${minToOpenNext} FLOP), but leaves < ${refundReserveFlop} FLOP timeout reserve. SDK 0.19.1 computes refundFeeCovered without enforcing it (#4707), so a failed session would deadlock this wallet.`,
        remediation: `Wait for lower gas or keep free balance >= ${minSafeBalanceFor052Flop} FLOP before opening a new channel.`,
      });
    } else {
      checks.push({
        id: 'agent_balance',
        status: 'PASS',
        title: 'Agent Free Balance vs. Open & Refund Gas (#4707)',
        value: `${freeBalanceFlop.toFixed(4)} FLOP (safe max escrow ${safeMaxNewSessionEscrowFlop.toFixed(2)} FLOP)`,
        detail: `Covers a >=0.52 FLOP open (~${minToOpenNext} FLOP) plus timeout refund reserve (~${refundReserveFlop} FLOP, total >=${minSafeBalanceFor052Flop} FLOP at ${feeMultiplier}x gas).`,
      });
    }

    if (profitableNowCount > 0) {
      checks.push({
        id: 'agent_rescue',
        status: 'WARN',
        title: 'Expired Channels: Profitable Reclaim Ready',
        issueRef: '#4119',
        value: `${profitableNowCount} ready · ${recoverableEscrowFlop} FLOP locked${settlingFinalizableCount > 0 ? ` (${settlingFinalizableCount} finalize)` : ''}`,
        detail: `${profitableNowCount} expired channel(s) have escrow exceeding the ~${estTimeoutFeeFlop} FLOP base fee + priority tip at ${feeMultiplier}x gas (#4452).${settlingFinalizableCount > 0 ? ` ${settlingFinalizableCount} expired Settling channel(s) can be finalized permissionlessly (#4625).` : ''}`,
        remediation:
          'Submit the listed computeChannel.timeout / expireForceOpen / finalize extrinsic(s) from largest escrow first (include live /api/v1/tips timeout tip).',
      });
    } else if (waitGasCount > 0 || insuffCount > 0) {
      checks.push({
        id: 'agent_rescue',
        status: 'FAIL',
        title: 'Expired Channels: Fee + Tip Exceeds Escrow or Balance',
        issueRef: '#4452',
        value: `${waitGasCount + insuffCount} stuck · ${recoverableEscrowFlop} FLOP locked${settlingFinalizableCount > 0 ? ` (${settlingFinalizableCount} finalize)` : ''}`,
        detail: `At ${feeMultiplier}x gas (~${estTimeoutFeeFlop} FLOP base fee + live tip), reclaiming now would lose FLOP or exceed free balance (${freeBalanceFlop.toFixed(3)} FLOP).`,
        remediation:
          'Do NOT fire timeout() at a net loss. Wait until nextFeeMultiplier drops below each channel break-even multiplier (or ask the miner operator / community for a permissionless timeout()/finalize(), #4625/#4629).',
      });
    } else {
      checks.push({
        id: 'agent_rescue',
        status: 'PASS',
        title: 'Locked / Expired Agent Channels',
        value: `${channels.length} active · 0 expired stuck`,
        detail:
          closedRecentCount > 0
            ? `Scanned ${chIdArray.length} recent channel(s): ${closedRecentCount} already closed, 0 expired channels stuck.`
            : 'No expired open or pendingAck channels found in recent transaction history (paste any older 0x channel ID above to check manually).',
      });
    }

    const thresholdFlop = 0.425;
    const recommendedEscrowFlop = 0.52;
    const refLatest = latestEstMinerPaidFlop ?? 0;
    const shortfallFlop = Number(Math.max(0, thresholdFlop - refLatest).toFixed(4));
    const likelyUnlocked = latestEstMinerPaidFlop !== null && latestEstMinerPaidFlop >= thresholdFlop;

    const spendGate: AgentSpendGateStats = {
      indexerOk: txRes.ok,
      thresholdFlop,
      recommendedEscrowFlop,
      recentOpens: openedMetaByChannel.size,
      recentSettledCount,
      recentTimedOutCount,
      latestSettledEscrowFlop,
      latestEstMinerPaidFlop,
      maxSingleEstMinerPaidFlop,
      cumulativeEstMinerPaidFlop,
      shortfallFlop,
      likelyUnlocked,
      preGrantOpenTrapNote:
        'Channels opened BEFORE your last faucet grant do not count toward refill spend even if settled AFTER that grant (#4602). Open a fresh >=0.52 FLOP channel after each grant.',
    };

    if (!spendGate.indexerOk) {
      checks.push({
        id: 'refill_gate',
        status: 'PASS',
        title: 'Faucet Refill Spend-Gate Rule (0.425 FLOP minerPaid)',
        issueRef: '#4270',
        value: 'Use >= 0.52 FLOP escrow (indexer busy)',
        detail:
          'FLOPScan transaction indexer was temporarily unavailable. Remember: faucet refills require >=0.425 FLOP finalized minerPaid spend (escrow * 0.85), so always open with >=0.52 FLOP escrow.',
      });
    } else if (recentSettledCount === 0) {
      checks.push({
        id: 'refill_gate',
        status: Number(agentVouchers) > 0 ? 'WARN' : 'FAIL',
        title: 'Faucet Refill Spend-Gate (0.425 FLOP minerPaid)',
        issueRef: '#4270',
        value: `0.000 / 0.425 FLOP recent settled`,
        detail: `No recent non-timeout settled channels found in the last ${txList.length} FLOPScan tx(s) (${recentTimedOutCount} timed out). Faucet refills require >=0.425 FLOP finalized minerPaid spend since the last grant.`,
        remediation:
          'Open and settle a session with >=0.52 FLOP escrow (0.52 * 0.85 = 0.442 FLOP minerPaid) to unlock faucet refills.',
      });
    } else if (!likelyUnlocked && latestEstMinerPaidFlop !== null) {
      const deadlocked = freeBalanceFlop < minToOpenNext && recoverableEscrowFlop < minToOpenNext;
      checks.push({
        id: 'refill_gate',
        status: deadlocked ? 'FAIL' : 'WARN',
        title: 'Faucet Refill Spend-Gate (0.425 FLOP minerPaid)',
        issueRef: '#4270',
        value: `~${latestEstMinerPaidFlop.toFixed(3)} / 0.425 FLOP latest (-${shortfallFlop.toFixed(3)} short)`,
        detail: `Latest settled session (${latestSettledEscrowFlop?.toFixed(3)} FLOP escrow -> ~${latestEstMinerPaidFlop.toFixed(3)} FLOP minerPaid at 85%) is ${shortfallFlop.toFixed(3)} FLOP below the single-session 0.425 FLOP faucet gate (${recentSettledCount} settled, cumulative ~${cumulativeEstMinerPaidFlop.toFixed(3)} FLOP across recent history).`,
        remediation: deadlocked
          ? `Potential #4270 spend-gate deadlock: free balance (${freeBalanceFlop.toFixed(4)} FLOP) is below ~${minToOpenNext} FLOP needed to open another >=0.52 FLOP session at ${feeMultiplier}x gas. Wait for lower gas multiplier to open a >=0.52 FLOP session or request a faucet spend-gate waiver.`
          : 'If your last faucet claim was right before that session, open your next session with >=0.52 FLOP escrow (never 0.40-0.45 FLOP) to clear 403 agent_spend_missing.',
      });
    } else {
      checks.push({
        id: 'refill_gate',
        status: 'PASS',
        title: 'Faucet Refill Spend-Gate (0.425 FLOP minerPaid)',
        issueRef: '#4270',
        value: `~${(latestEstMinerPaidFlop ?? 0).toFixed(3)} / 0.425 FLOP (eligible)`,
        detail: `Latest settled session (${latestSettledEscrowFlop?.toFixed(3)} FLOP escrow -> ~${latestEstMinerPaidFlop?.toFixed(3)} FLOP minerPaid) clears the 0.425 FLOP single-session spend gate (${recentSettledCount} settled, ${recentTimedOutCount} timed out in last ${txList.length} txs). Note (#4602): a channel opened before your last faucet grant may not count even if settled after; always open a fresh >=0.52 FLOP channel after each grant.`,
      });
    }

    const fail = checks.filter((c) => c.status === 'FAIL').length;
    const warn = checks.filter((c) => c.status === 'WARN').length;
    const pass = checks.filter((c) => c.status === 'PASS').length;
    const verdict = fail > 0 ? 'CRITICAL' : warn > 0 ? 'DEGRADED' : 'HEALTHY';

    const firstProfitableCmd =
      channels.find((c) => c.profitVerdict === 'PROFITABLE_NOW' && c.extrinsicHint)?.extrinsicHint ?? null;
    const priorityActions = buildPriorityActionsFromChecks(checks, {
      agent_rescue: {
        priority: waitGasCount > 0 || insuffCount > 0 ? 'P0' : 'P1',
        impact:
          profitableNowCount > 0
            ? `${profitableNowCount} expired channel(s) profitable to reclaim now (${recoverableEscrowFlop} FLOP locked)`
            : `${recoverableEscrowFlop} FLOP locked; reclaim currently underwater at ${feeMultiplier}x gas`,
        command: firstProfitableCmd,
      },
      refill_gate: {
        priority: checks.find((c) => c.id === 'refill_gate')?.status === 'FAIL' ? 'P0' : 'P1',
        impact: 'Faucet refills require >= 0.425 FLOP minerPaid on a post-grant settled session',
      },
      agent_balance: {
        priority: freeBalanceFlop < minToOpenNext ? 'P0' : 'P1',
        impact: `Keep >= ${minSafeBalanceFor052Flop} FLOP free to cover open + timeout reserve (#4707)`,
      },
    });

    const aiSummary = `Agent ${address} is ${verdict} at block #${headBlock} (gas ${feeMultiplier}x): free ${freeBalanceFlop} FLOP, locked ${totalLockedEscrowFlop} FLOP (${profitableNowCount} profitable reclaim now), spend-gate ${likelyUnlocked ? 'ELIGIBLE' : `short -${shortfallFlop} FLOP`}.${priorityActions[0] ? ` Top action [${priorityActions[0].priority}]: ${priorityActions[0].title} (${priorityActions[0].impact}).` : ''}`;

      const report: AgentDiagnosticReport = {
      checkedAt: new Date().toISOString(),
      verdict,
      aiSummary,
      summary: { pass, warn, fail },
      network: {
        headBlock,
        specVersion,
        feeMultiplier,
        estOpenFeeFlop,
        estTimeoutFeeFlop,
      },
      agent: {
        address,
        freeBalanceFlop,
        agentVouchers,
        scannedCandidates: chIdArray.length,
        closedRecentCount,
        totalLockedEscrowFlop,
        recoverableEscrowFlop,
        profitableNowCount,
        settlingFinalizableCount,
        minSafeBalanceFor052Flop,
        safeMaxNewSessionEscrowFlop,
        spendGate,
        channels,
      },
      priorityActions,
      checks,
    };
    setBoundedCache(agentDiagCache, cacheKey, report);
    return report;
  });
}

async function probePublicOffer(
  endpoint: string,
  headBlock: number,
  timeoutMs = 12000,
  source: 'manual' | 'auto_directory' = 'manual'
): Promise<OfferProbeResult> {
  const t0 = Date.now();
  try {
    const res = await fetch(`${endpoint}/session/offer`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(timeoutMs),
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
        source,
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
      source,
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
      source,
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
  const manualEndpoint = rawEndpoint && rawEndpoint.trim() ? validatePublicEndpoint(rawEndpoint) : null;
  const cacheKey = `${address}:${manualEndpoint ?? ''}`;
  const cached = minerDiagCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < DIAG_CACHE_TTL_MS) {
    return cached.data;
  }

  return singleflight(`diagnoseMiner:${cacheKey}`, async () => {
    const cachedAgain = minerDiagCache.get(cacheKey);
    if (cachedAgain && Date.now() - cachedAgain.fetchedAt < DIAG_CACHE_TTL_MS) {
      return cachedAgain.data;
    }

    const [conn, upgradeRunbook, minerTxRes, dirSnap] = await Promise.all([
      connectApi(13_000),
      fetchUpgradeRunbook(),
      fetchFlopscanTxs(address, 80),
      withTimeout(fetchFlopmeshDirectory(), 5_000, {
        rows: [] as FlopmeshDirectoryEntry[],
        byMiner: new Map<string, FlopmeshDirectoryEntry>(),
        readyCount: 0,
      }),
    ]);
    const api = conn.api;
    const dirEntry = dirSnap.byMiner.get(address) ?? null;
    const autoEndpoint =
      !manualEndpoint && dirEntry?.endpoint
        ? sanitizePublicMinerEndpoint(dirEntry.endpoint)
        : null;
    const endpoint = manualEndpoint ?? autoEndpoint;
    const endpointSource: 'manual' | 'auto_directory' = manualEndpoint ? 'manual' : 'auto_directory';

    const leaseBlocks = Number(
      api.consts?.hwCalibration?.calibrationLeaseBlocks?.toString?.() ?? '2880000'
    );
    const maxRowErrorPpm = api.consts?.hwCalibration?.maxProbeRowErrorPpm
      ? Number(api.consts.hwCalibration.maxProbeRowErrorPpm.toString())
      : null;

    const [hdr, fmRaw, accRaw, capOpt, recOpt, resRaw, infVOpt, blkVOpt, probeOpt, gpuProbeStats, rateOpt, minerStakeOpt, sponsoredStakeRaw] = await Promise.all([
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
      withTimeout(fetchGpuProbeStats(api), 8_000, gpuProbeStatsCache?.stats ?? null),
      api.query?.computeChannel?.minerCapacityReservationRate
        ? api.query.computeChannel.minerCapacityReservationRate(address).catch(() => null)
        : Promise.resolve(null),
      api.query?.minerStaking?.miners
        ? api.query.minerStaking.miners(address).catch(() => null)
        : Promise.resolve(null),
      api.query?.minerStaking?.sponsoredStakeByMiner
        ? api.query.minerStaking.sponsoredStakeByMiner(address).catch(() => null)
        : Promise.resolve(null),
    ]);
    const gpuProbeCount = gpuProbeStats?.count ?? null;

    const headBlock = hdr.number.toNumber();
    const specVersion = api.runtimeVersion.specVersion.toNumber();
    const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
    const avgBlockTimeMs = await fetchLiveBlockCadence(api, headBlock);
    const liveBlockSeconds = avgBlockTimeMs / 1000;
    const recentSettleHealth = analyzeRecentSettles(minerTxRes, feeMultiplier);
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
        ? Number(((remainingBlocks * liveBlockSeconds) / 86400).toFixed(1))
        : null;
    const renewalWindowStartBlock =
      expiresAt !== null ? Math.max(0, expiresAt - AUTO_RENEWAL_LEAD_BLOCKS) : null;
    const renewalWindowActive =
      renewalWindowStartBlock !== null &&
      remainingBlocks !== null &&
      remainingBlocks > 0 &&
      headBlock >= renewalWindowStartBlock;
    const estDaysToRenewalWindow =
      renewalWindowStartBlock !== null
        ? Number(
            (
              (Math.max(0, renewalWindowStartBlock - headBlock) * liveBlockSeconds) /
              86400
            ).toFixed(1)
          )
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
          const ageBlocks = openedAt > 0 ? Math.max(0, headBlock - openedAt) : 0;
          const maxDuration = Number(ch?.sla?.maxDuration ?? ch?.sla?.max_duration ?? 1200);
          const deadlineBlock = openedAt + maxDuration;
          const blocksDelta = deadlineBlock - headBlock;
          const isOpen = /^open$/i.test(state);
          const isExpired = isOpen && blocksDelta < 0;
          const lockedComputeConsumed = Number(
            ch?.lockedComputeConsumed ?? ch?.locked_compute_consumed ?? 0
          );
          const isIdleDeadCandidate =
            !isExpired && isOpen && lockedComputeConsumed === 0 && ageBlocks >= 150;
          const reclaimAction: ReservedSlot['reclaimAction'] = isExpired
            ? 'timeout'
            : isIdleDeadCandidate
              ? 'dropCapacityReservation'
              : 'keep';
          const extrinsicHint = isExpired
            ? `computeChannel.timeout("${channelId}")`
            : isIdleDeadCandidate
              ? `computeChannel.dropCapacityReservation("${channelId}")`
              : null;
          const escrowFlop = ch?.escrow ? formatPlancksFlop(String(ch.escrow)).toFixed(3) : '0.000';
          const snapshotCap = snap?.capGflopsPerSec != null ? Number(snap.capGflopsPerSec) : null;
          return {
            channelId,
            state,
            openedAt,
            ageBlocks,
            maxDuration,
            deadlineBlock,
            blocksDelta,
            isExpired,
            lockedComputeConsumed,
            isIdleDeadCandidate,
            reclaimAction,
            extrinsicHint,
            escrowFlop,
            snapshotCap,
          };
        })
      ),
      endpoint
        ? probePublicOffer(
            endpoint,
            headBlock,
            endpointSource === 'auto_directory' ? 5_500 : 12_000,
            endpointSource
          )
        : Promise.resolve(null),
      withTimeout(fetchBlockRewardsContext(api, headBlock, address), 8_000, null),
    ]);
    const blockRewards = blockRewardsCtx?.minerStats ?? null;
    const directoryProfile: MinerDirectoryProfile | null = dirEntry
      ? {
          listed: true,
          name: dirEntry.name,
          model: dirEntry.model,
          endpoint: autoEndpoint ?? manualEndpoint ?? sanitizePublicMinerEndpoint(dirEntry.endpoint),
          minEscrowFlop: dirEntry.minEscrowFlop,
          maxTurns: dirEntry.maxTurns,
          maxDurationBlocks: dirEntry.maxDurationSeconds
            ? Math.round(dirEntry.maxDurationSeconds)
            : null,
          freeSlots: dirEntry.freeSlots,
          latencyMs: dirEntry.latencyMs,
          ready: dirEntry.ready,
          gasPaused: dirEntry.gasPaused,
        }
      : null;

    slotDetails.sort(
      (a, b) =>
        Number(b.isExpired) - Number(a.isExpired) ||
        Number(b.isIdleDeadCandidate) - Number(a.isIdleDeadCandidate) ||
        a.blocksDelta - b.blocksDelta
    );
    const expiredZombies = slotDetails.filter((s) => s.isExpired).length;
    const idleDeadCandidates = slotDetails.filter((s) => s.isIdleDeadCandidate).length;
    const activeLive = slotDetails.length - expiredZombies;
    const configuredSlotRate =
      rateOpt && (rateOpt as any)?.isSome ? Number((rateOpt as any).unwrap().toString()) : null;
    const sampledSnapCap =
      configuredSlotRate && configuredSlotRate > 0
        ? configuredSlotRate
        : slotDetails.find((s) => s.snapshotCap && s.snapshotCap > 0)?.snapshotCap ?? null;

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
        issueRef: '#4716',
        value: capJson ? 'EXPIRED' : 'UNREGISTERED',
        detail: capJson
          ? `Calibration lease expired at block #${expiresAt?.toLocaleString('en-US')}. Note (#4716): on miner-worker 0.1.891 to 0.1.914, automatic 1h idle GPU re-measurement never starts once a local downtime mark is recorded.`
          : 'No benchmarkBurstCaps entry found on-chain for this miner address. Note (#4716): do not rely on automatic 1h idle re-measurement on worker 0.1.891 to 0.1.914 after downtime.',
        remediation: 'Run an explicit signed gpu-probe-v1 calibration / upgrade helper 0.2.8 (NVIDIA driver >=580 #4607) and verify Ghost liveness task delivery rather than waiting for idle auto-remeasure (#4716).',
      });
    } else if (estDaysRemaining !== null && estDaysRemaining < 5) {
      checks.push({
        id: 'calibration',
        status: 'WARN',
        title: 'Hardware Calibration Lease',
        issueRef: '#4623',
        value: `v${capJson.calibrationVersion} · ${estDaysRemaining}d left (~${liveBlockSeconds.toFixed(2)}s/blk)`,
        detail: `Expires at block #${expiresAt?.toLocaleString('en-US')} (${remainingBlocks?.toLocaleString('en-US')} blocks remaining). Auto-renewal window (last 86,400 blks) ${renewalWindowActive ? 'IS OPEN NOW' : `opens at #${renewalWindowStartBlock?.toLocaleString('en-US')} (~${estDaysToRenewalWindow}d)`}.`,
        remediation: gpuProbe?.probed
          ? `Leave idle GPU time during the active 86,400-block renewal window so worker 0.1.898+ can auto-remeasure (NVIDIA driver >=580 required, #4607). Guide: ${OFFICIAL_UPGRADE_DOC_URL}`
          : `Upgrade to miner-worker v${upgradeRunbook.components.minerWorker.latest} + backend v${upgradeRunbook.components.minerVllmToploc.latest} (verify NVIDIA driver >=580 #4607, keep same keys/dir, stop vLLM briefly for 60s probe). Official guide: ${OFFICIAL_UPGRADE_DOC_URL}`,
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
          ? `Measured GPU capacity active through block #${expiresAt?.toLocaleString('en-US')} at live ~${liveBlockSeconds.toFixed(2)}s/blk (#4623: 604,800 blks ~= ${((leaseBlocks * liveBlockSeconds) / 86400).toFixed(1)}d, not 7d). Auto-renewal window opens at #${renewalWindowStartBlock?.toLocaleString('en-US')} (~${estDaysToRenewalWindow}d).`
          : `Pre-1.14.58 retained cap active through block #${expiresAt?.toLocaleString('en-US')} at live ~${liveBlockSeconds.toFixed(2)}s/blk (${capJson.verifiedJobs} verified jobs; Ghost tasks act as liveness checks).`,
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
              ? `Upgrade to miner-worker v${upgradeRunbook.components.minerWorker.latest} + official gpu-probe container (keep same keys/dir, stop vLLM so VRAM is 0 MiB, wait until after current BlockReward payout). Helper 0.2.8 requires CC >= 8.0 & >= 16,000 MiB, while sub-16 GB / Turing (CC 7.5+) GPUs with driver >= 580 can use manual gpu-prover + drained entry (rm /data/gpu-probe-entry-released, GPU_PROBE_SHADOW_ENTRY_WAIT_MS=1500000). Guide: ${OFFICIAL_UPGRADE_DOC_URL}`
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
          remediation: `Upgrade to miner-worker v${upgradeRunbook.components.minerWorker.latest} + backend v${upgradeRunbook.components.minerVllmToploc.latest} (NOT old v0.1.745), keep same keys, and stop vLLM briefly for the 60s probe. Official guide: ${OFFICIAL_UPGRADE_DOC_URL}`,
        });
      }
    }

    // 2. Burst Cap & Per-Slot Effective Rate + Per-Channel Settlement Allowance (#3722 / #4384)
    const totalCap = capJson?.capGflopsPerSec != null ? Number(capJson.capGflopsPerSec) : null;
    if (totalCap !== null) {
      const impliedSlots = sampledSnapCap && sampledSnapCap > 0 ? Math.max(1, Math.floor(totalCap / sampledSnapCap)) : null;
      const offerWindowBlks = offerProbe?.maxDuration && offerProbe.maxDuration > 0 ? offerProbe.maxDuration : 3600;
      const channelCeilingGn = sampledSnapCap !== null ? sampledSnapCap * offerWindowBlks : null;
      const lowChannelCeiling = channelCeilingGn !== null && channelCeilingGn < 25_000;
      checks.push({
        id: 'burst_cap',
        status: totalCap < 100 || lowChannelCeiling ? 'WARN' : 'PASS',
        title: 'Calibrated Burst Cap & Per-Channel Allowance',
        issueRef: lowChannelCeiling ? '#4384' : undefined,
        value:
          sampledSnapCap !== null
            ? `${totalCap.toLocaleString('en-US')} total · ${sampledSnapCap.toLocaleString('en-US')} G_n/s slot`
            : `${totalCap.toLocaleString('en-US')} GFLOP/s total`,
        detail:
          sampledSnapCap !== null
            ? `Reservation rate ${sampledSnapCap.toLocaleString('en-US')} G_n/s (~${impliedSlots} slots) × ${offerWindowBlks.toLocaleString('en-US')} blks allows up to ${channelCeilingGn?.toLocaleString('en-US')} G_n per channel on-chain (SettlementExceedsCalibrationCap limit).`
            : 'Total hardware calibration cap recorded on-chain (set capacity-reservation rate or open a channel to inspect per-slot rate).',
        remediation: lowChannelCeiling
          ? `Per-channel ceiling (${channelCeilingGn?.toLocaleString('en-US')} G_n) is too tight for multi-turn sessions and can cause repeated SettlementExceedsCalibrationCap reverts (#4384). Lower MINER_MAX_CONCURRENT_SESSIONS (e.g. 4) and set SESSION_OFFER_MAX_DURATION_BLOCKS=3600.`
          : undefined,
      });
    }

    // 3. Expired Zombie & Idle 0-Work Reservation Slots (#3813 & D-0542 dropCapacityReservation)
    if (expiredZombies > 0) {
      checks.push({
        id: 'zombie_slots',
        status: expiredZombies >= 4 ? 'FAIL' : 'WARN',
        title: 'Capacity Reservations & Zombie Slots',
        issueRef: '#3813',
        value: `${expiredZombies} expired${idleDeadCandidates > 0 ? ` · ${idleDeadCandidates} idle` : ''} / ${slotDetails.length} reserved`,
        detail: `${expiredZombies} channel(s) passed openedAt + maxDuration while still Open${idleDeadCandidates > 0 ? `, plus ${idleDeadCandidates} open slot(s) with 0 consumed compute for >=150 blocks` : ''}.`,
        remediation:
          'Submit computeChannel.timeout(channelId) for expired channels. For non-expired 0-work dead slots (verify 0 local turns/pending-close first), release immediately via computeChannel.dropCapacityReservation(channelId) (D-0542).',
      });
    } else if (idleDeadCandidates > 0) {
      checks.push({
        id: 'zombie_slots',
        status: 'WARN',
        title: 'Capacity Reservations & Idle 0-Work Slots',
        issueRef: '#3813',
        value: `${activeLive} live · ${idleDeadCandidates} idle 0-work`,
        detail: `${idleDeadCandidates} active Open slot(s) have lockedComputeConsumed=0 after >=150 blocks (~3-5+ min), which often indicates an abandoned open or turn-0 rejection locking concurrency.`,
        remediation:
          'Confirm locally that no turn is queued or pending close (dropping sets pinned rate to 0 permanently); if confirmed empty, reclaim immediately via computeChannel.dropCapacityReservation(channelId) (D-0542, agent refund paths unchanged).',
      });
    } else {
      checks.push({
        id: 'zombie_slots',
        status: 'PASS',
        title: 'Capacity Reservations & Zombie Slots',
        value: `${activeLive} live · 0 expired`,
        detail:
          slotDetails.length > 0
            ? 'All currently reserved capacity slots are within their active SLA maxDuration window with no stale 0-work dead locks.'
            : 'Zero stuck reservations; full capacity available.',
      });
    }

    // 4. Operating Fee Balance, Break-Even Turns & Tx Runway under Current Gas (#4089 / #4691 / #4752 / #4728)
    const minerTipFlop = recommendedTipForMultiplier(feeMultiplier);
    const estEvidenceFeePerTurnFlop = Number((feeMultiplier * 0.0117 + minerTipFlop).toFixed(3));
    const estTxCost = Number((feeMultiplier * 0.012 + minerTipFlop).toFixed(2));
    const estSettleCost = Number((feeMultiplier * 0.025 + minerTipFlop).toFixed(2));
    const estRemainingSettles = Math.floor(freeBalanceFlop / Math.max(0.05, estSettleCost));
    const probedEscrow =
      offerProbe?.minEscrowFlop && Number.isFinite(Number(offerProbe.minEscrowFlop)) && Number(offerProbe.minEscrowFlop) > 0
        ? Number(offerProbe.minEscrowFlop)
        : null;
    const probedTurns =
      offerProbe?.maxTurns && Number.isFinite(offerProbe.maxTurns) && offerProbe.maxTurns > 0
        ? Math.min(1024, offerProbe.maxTurns)
        : null;
    const dirEscrow =
      dirEntry?.minEscrowFlop && Number.isFinite(dirEntry.minEscrowFlop) && dirEntry.minEscrowFlop > 0
        ? dirEntry.minEscrowFlop
        : null;
    const dirTurns =
      dirEntry?.maxTurns && Number.isFinite(dirEntry.maxTurns) && dirEntry.maxTurns > 0
        ? Math.min(1024, dirEntry.maxTurns)
        : null;
    const econSource: MinerFeeEconomics['source'] =
      probedEscrow !== null ? 'live_offer' : dirEscrow !== null ? 'directory_offer' : 'reference_1flop_20t';
    const econEscrow = probedEscrow ?? dirEscrow ?? 1.0;
    const econTurns = probedTurns ?? dirTurns ?? 20;
    const minerNetPayoutFlop = Number((econEscrow * 0.85).toFixed(3));
    const estFullJobGasFlop = Number((econTurns * estEvidenceFeePerTurnFlop + estSettleCost).toFixed(2));
    const estFullJobNetFlop = Number((minerNetPayoutFlop - estFullJobGasFlop).toFixed(2));
    const breakEvenMaxTurns =
      estEvidenceFeePerTurnFlop > 0
        ? Math.max(0, Math.floor((minerNetPayoutFlop - estSettleCost) / estEvidenceFeePerTurnFlop))
        : econTurns;
    const estRunwayFullJobs =
      estFullJobNetFlop < 0
        ? Math.max(0, Math.floor(freeBalanceFlop / Math.abs(estFullJobNetFlop)))
        : null;
    const feeEconomics: MinerFeeEconomics = {
      source: econSource,
      minEscrowFlop: econEscrow,
      maxTurns: econTurns,
      minerNetPayoutFlop,
      estEvidenceFeePerTurnFlop,
      estSettleFeeFlop: estSettleCost,
      estFullJobGasFlop,
      estFullJobNetFlop,
      breakEvenMaxTurns,
      estRunwayFullJobs,
      abandonedNoCloseRiskNote:
        '#4728: ~9-10% of served sessions are never closed by buyers and refund full escrow at deadline, leaving the miner with 0 FLOP and 0 G_n after paying per-turn evidence gas.',
    };
    const fmtBal = freeBalanceFlop.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 3,
    });
    if (freeBalanceFlop < 15) {
      checks.push({
        id: 'ops_balance',
        status: 'FAIL',
        title: 'Miner Operating-Fee Balance & Runway',
        issueRef: '#4691',
        value: `${fmtBal} FLOP (~${estRemainingSettles} settles left at ${feeMultiplier}x)`,
        detail: `At ${feeMultiplier}x (~${estTxCost} FLOP/reg, ~${estSettleCost} FLOP/settle incl. tip), balance is critically low and will soon fail registerSessionEvidence / settle (#4691).`,
        remediation: 'Top up miner operating balance immediately to prevent settlement failures.',
      });
    } else if (freeBalanceFlop < 60) {
      checks.push({
        id: 'ops_balance',
        status: 'WARN',
        title: 'Miner Operating-Fee Balance & Runway',
        issueRef: '#4691',
        value: `${fmtBal} FLOP (~${estRemainingSettles} settles left at ${feeMultiplier}x)`,
        detail: `Low operating cushion under sustained ${feeMultiplier}x fees (~${estTxCost} FLOP/reg, ~${estSettleCost} FLOP/settle). High-throughput GPUs can burn <60 FLOP in 1-2 hours (#4691).`,
        remediation: 'Keep >= 60-150 FLOP operating reserve during 80x-100x congestion spikes.',
      });
    } else {
      checks.push({
        id: 'ops_balance',
        status: 'PASS',
        title: 'Miner Operating-Fee Balance & Runway',
        value: `${fmtBal} FLOP (~${estRemainingSettles.toLocaleString('en-US')} settles at ${feeMultiplier}x)`,
        detail: `Healthy operating fee reserve (~${Math.floor(freeBalanceFlop / Math.max(0.05, estTxCost)).toLocaleString('en-US')} reg txs or ~${estRemainingSettles.toLocaleString('en-US')} settles at ${feeMultiplier}x gas incl. tip).`,
      });
    }

    // 4.2. Recent Settle Burn Detector (#4384)
    if (recentSettleHealth.indexerOk) {
      if (recentSettleHealth.suspect4384Loop) {
        checks.push({
          id: 'settle_burn',
          status: 'FAIL',
          title: 'Recent Settle Burn Detector',
          issueRef: '#4384',
          value: `${recentSettleHealth.failedSettles} failed / ${recentSettleHealth.totalSettles} settles (~${recentSettleHealth.estBurnedFlop} FLOP burned)`,
          detail:
            recentSettleHealth.repeatedFailChannels > 0
              ? `Detected ${recentSettleHealth.repeatedFailChannels} channel(s) with repeated failed computeChannel.settle* extrinsics in the last ${recentSettleHealth.scannedTxs} FLOPScan txs: classic #4384 SettlementExceedsCalibrationCap retry-burn loop (estimated ~${recentSettleHealth.estBurnedFlop} FLOP gas burned at ${feeMultiplier}x).`
              : `${recentSettleHealth.failedSettles} reverted computeChannel.settle* extrinsics in the last ${recentSettleHealth.scannedTxs} FLOPScan txs (~${recentSettleHealth.estBurnedFlop} FLOP burned at ${feeMultiplier}x).`,
          remediation:
            'Raise per-channel allowance by lowering MINER_MAX_CONCURRENT_SESSIONS (e.g. 4) and setting SESSION_OFFER_MAX_DURATION_BLOCKS=3600 so G_n per session stays under reservationRate * maxDuration. Inspect worker logs for stuck retry loops.',
        });
      } else if (recentSettleHealth.failedSettles >= 1) {
        checks.push({
          id: 'settle_burn',
          status: 'WARN',
          title: 'Recent Settle Burn Detector',
          issueRef: '#4384',
          value: `${recentSettleHealth.failedSettles} failed / ${recentSettleHealth.totalSettles} settles (~${recentSettleHealth.estBurnedFlop} FLOP burned)`,
          detail: `Found ${recentSettleHealth.failedSettles} reverted computeChannel.settle* extrinsic(s) in the last ${recentSettleHealth.scannedTxs} FLOPScan txs.`,
          remediation:
            'Monitor for repeated reverts on the same channelId (#4384); ensure reservationRate * maxDuration comfortably exceeds multi-turn G_n.',
        });
      } else {
        const gnHrTxt =
          recentSettleHealth.realizedGnPerHour && recentSettleHealth.realizedGnPerHour > 0
            ? ` · ${(recentSettleHealth.realizedGnPerHour / 1e6).toFixed(1)}M G_n/hr`
            : '';
        const dropTxt =
          (recentSettleHealth.dropCapacityCount ?? 0) > 0
            ? ` · ${recentSettleHealth.dropCapacityCount} drops`
            : '';
        const avgGnTxt =
          recentSettleHealth.avgGnPerSettle && recentSettleHealth.avgGnPerSettle > 0
            ? ` (avg ${(recentSettleHealth.avgGnPerSettle / 1e6).toFixed(1)}M G_n/settle${recentSettleHealth.spanHours ? ` over ${recentSettleHealth.spanHours}h` : ''})`
            : '';
        checks.push({
          id: 'settle_burn',
          status: 'PASS',
          title: 'Recent Settle Health & Realized G_n/hr',
          issueRef: '#4384',
          value: `0 failed / ${recentSettleHealth.totalSettles} settles${gnHrTxt}${dropTxt}`,
          detail: `Scanned last ${recentSettleHealth.scannedTxs} FLOPScan txs (incl. ${recentSettleHealth.batchedSettles ?? 0} utility.forceBatch settles): zero reverted settles detected${avgGnTxt}.`,
        });
      }

      if (
        (recentSettleHealth.dropCapacityCount ?? 0) >= 5 &&
        (recentSettleHealth.slotChurnPct ?? 0) >= 50
      ) {
        const drops = recentSettleHealth.dropCapacityCount ?? 0;
        const pct = recentSettleHealth.slotChurnPct ?? 0;
        checks.push({
          id: 'slot_churn',
          status: 'WARN',
          title: 'High Slot Churn (0-Work / order_too_long Drops)',
          issueRef: '#3710',
          value: `${drops} drops vs ${recentSettleHealth.succeededSettles} settles (${pct}% churn)`,
          detail: `${pct}% of recent slot turnover ended in computeChannel.dropCapacityReservation instead of a paid settle${recentSettleHealth.spanHours ? ` over ${recentSettleHealth.spanHours}h` : ''}, burning ~${(drops * feeMultiplier * 0.013).toFixed(1)} FLOP in drop gas and throttling G_n/hr.`,
          remediation:
            'Check worker logs for order_too_long (raise max accepted window up to 14,400 blocks for whale orders), publication_unavailable (#3710 stale .da-publication* backlog), or misaligned door vs. signed-offer minEscrow & seat count.',
        });
      }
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
            'Miner is active/calibrated but has 0 cooperative G_n credited in the current 86,400-block period. Only cooperative settlements (both agent and miner sign) earn block rewards; timeouts, force-settles, and self-dealing earn 0.',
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
      const autoTag = offerProbe.source === 'auto_directory' ? ' (auto-discovered from directory)' : '';
      if (!offerProbe.reachable) {
        const autoPaused = offerProbe.source === 'auto_directory' && dirEntry?.ready === false;
        checks.push({
          id: 'offer_probe',
          status: autoPaused ? 'WARN' : 'FAIL',
          title: 'Public POST /session/offer Probe',
          issueRef: '#4003',
          value: `${autoPaused ? 'OFFLINE' : 'UNREACHABLE'} (${offerProbe.latencyMs} ms)`,
          detail: `Could not reach ${offerProbe.endpoint}/session/offer${autoTag}: ${offerProbe.rawError}`,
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
          detail: `Signed offer active${autoTag} · maxTurns=${offerProbe.maxTurns}, maxDuration=${offerProbe.maxDuration} blks, expiry ${offerProbe.expiryDelta !== null ? `+${offerProbe.expiryDelta} blks` : 'n/a'}.`,
          remediation: expWarn ? 'Offer expiry is close to chain head; check local RPC sync.' : undefined,
        });

        // 5.2. Offer Competitiveness & Agent Demand Check (aware of miner-worker dynamic 100x fee-coverage scaling)
        const demandFlags: string[] = [];
        const minEscNum = offerProbe.minEscrowFlop !== null ? Number(offerProbe.minEscrowFlop) : null;
        const alreadyEarningHeavy = (blockRewards?.creditedGn ?? 0) >= 5_000_000;
        if (minEscNum !== null && Number.isFinite(minEscNum) && minEscNum >= 8) {
          demandFlags.push(
            `signed minEscrow=${minEscNum.toFixed(1)} FLOP (note: at ${feeMultiplier}x gas, default baseMinerFees 0.05 × coverage 2 auto-scales minEscrow to ${(0.1 * feeMultiplier).toFixed(1)} FLOP even if SESSION_OFFER_MIN_ESCROW_FLOP is low)`
          );
        }
        if (offerProbe.maxTurns !== null && offerProbe.maxTurns < 12) {
          demandFlags.push(`signed maxTurns=${offerProbe.maxTurns} (<12 skipped by some multi-turn agents)`);
        }
        if (offerProbe.maxDuration !== null && offerProbe.maxDuration < 600) {
          demandFlags.push(`maxDuration=${offerProbe.maxDuration} blks is very short`);
        }
        if (offerProbe.latencyMs >= 2500) {
          demandFlags.push(`slow /session/offer latency (${offerProbe.latencyMs} ms)`);
        }
        if (demandFlags.length > 0 && !alreadyEarningHeavy) {
          checks.push({
            id: 'offer_demand',
            status: 'WARN',
            title: 'Offer Competitiveness & Agent Demand',
            value: `${demandFlags.length} note${demandFlags.length > 1 ? 's' : ''} (${offerProbe.minEscrowFlop} FLOP · ${offerProbe.maxTurns ?? '?'} turns)`,
            detail: `Endpoint is reachable, with potential standing-offer friction: ${demandFlags.join('; ')}.`,
            remediation:
              'Only adjust if your miner is actually starved for jobs: check SESSION_OFFER_BASE_MINER_FEES_FLOP / SESSION_OFFER_FEE_COVERAGE_MULTIPLE (controls dynamic minEscrow at 100x gas), SESSION_OFFER_MAX_TURNS, and reverse-proxy latency.',
          });
        } else {
          checks.push({
            id: 'offer_demand',
            status: 'PASS',
            title: 'Offer Competitiveness & Agent Demand',
            value: alreadyEarningHeavy
              ? `Active demand · ${offerProbe.minEscrowFlop} FLOP · ${offerProbe.maxTurns ?? '?'} turns`
              : `Competitive · ${offerProbe.minEscrowFlop} FLOP · ${offerProbe.maxTurns ?? '?'} turns · ${offerProbe.maxDuration ?? '?'} blks`,
            detail: alreadyEarningHeavy
              ? `Miner is actively earning cooperative Period work (${(blockRewards?.creditedGn ?? 0).toLocaleString('en-US')} G_n); signed offer returns ${offerProbe.minEscrowFlop} FLOP (${offerProbe.latencyMs} ms).`
              : `Offer parameters and latency (${offerProbe.latencyMs} ms) are well-aligned for FLOP Testnet agents.`,
          });
        }
      } else if (
        offerProbe.capacityFull ||
        (offerProbe.httpStatus === 503 &&
          dirEntry?.freeSlots === 0 &&
          activeLive >= 2 &&
          /not ready|capacity|full|busy/i.test(offerProbe.rawError || ''))
      ) {
        checks.push({
          id: 'offer_probe',
          status: 'PASS',
          title: 'Public POST /session/offer Probe',
          issueRef: '#3990',
          value: `HTTP 503 Full Capacity (${offerProbe.latencyMs} ms)`,
          detail: `Endpoint is publicly reachable${autoTag}; all ${activeLive} active concurrency slots are currently filled with live work (directory freeSlots=0).`,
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

    // 4.6. Capacity-Bonded Stake Margin Check (D-0418 / #4782)
    let capacityStake: MinerCapacityStakeSummary | null = null;
    if (api.query?.minerStaking?.miners) {
      const msJson = (minerStakeOpt as any)?.isSome ? (minerStakeOpt as any).unwrap().toJSON() : null;
      const selfPlancks = msJson?.selfStake != null ? BigInt(String(msJson.selfStake)) : 0n;
      const sponPlancks = sponsoredStakeRaw != null ? BigInt(sponsoredStakeRaw.toString()) : 0n;
      const effCapForStake = gpuProbe?.effectiveCapGnPerSec ?? totalCap ?? 0;

      const minSelfPlancks = api.consts?.minerStaking?.minMinerSelfStake
        ? BigInt(api.consts.minerStaking.minMinerSelfStake.toString())
        : 10_000n * 1_000_000_000_000_000_000n;
      const stakePerGflop = api.consts?.minerStaking?.capacityStakePerGflop
        ? BigInt(api.consts.minerStaking.capacityStakePerGflop.toString())
        : 33_068_783_068n;
      const revLatency = api.consts?.minerStaking?.revocationLatencyBlocks
        ? BigInt(api.consts.minerStaking.revocationLatencyBlocks.toString())
        : 604_800n;
      const surgePpm = api.consts?.minerStaking?.surgeStakeMultiplierPpm
        ? BigInt(api.consts.minerStaking.surgeStakeMultiplierPpm.toString())
        : 1_250_000n;

      const capComponentPlancks =
        effCapForStake > 0
          ? (BigInt(Math.floor(effCapForStake)) * stakePerGflop * revLatency * surgePpm) / 1_000_000n
          : 0n;
      const requiredPlancks = minSelfPlancks + capComponentPlancks;
      const effectivePlancks = selfPlancks + sponPlancks;
      const marginPlancks = effectivePlancks - requiredPlancks;

      const selfStakeFlop = Number(formatPlancksFlop(selfPlancks).toFixed(6));
      const sponsoredStakeFlop = Number(formatPlancksFlop(sponPlancks).toFixed(6));
      const effectiveStakeFlop = Number(formatPlancksFlop(effectivePlancks).toFixed(6));
      const requiredStakeFlop = Number(formatPlancksFlop(requiredPlancks).toFixed(6));
      const marginFlop = Number(formatPlancksFlop(marginPlancks).toFixed(6));
      const registered = Boolean(msJson) || sponPlancks > 0n;
      const underBonded = registered && marginPlancks < 0n;
      const thinMargin = registered && !underBonded && marginFlop < 2;
      const recommendedTopUpFlop = underBonded
        ? Math.ceil(Math.abs(marginFlop) + 5)
        : thinMargin
          ? 5
          : 0;
      const topUpExtrinsicHint =
        recommendedTopUpFlop > 0
          ? `minerStaking.topUpSelfStake(${(BigInt(recommendedTopUpFlop) * 1_000_000_000_000_000_000n).toString()})`
          : null;

      capacityStake = {
        registered,
        selfStakeFlop,
        sponsoredStakeFlop,
        effectiveStakeFlop,
        requiredStakeFlop,
        marginFlop,
        underBonded,
        thinMargin,
        recommendedTopUpFlop,
        topUpExtrinsicHint,
      };

      if (underBonded) {
        checks.push({
          id: 'capacity_stake',
          status: 'FAIL',
          title: 'Capacity-Bonded Stake Margin (D-0418)',
          issueRef: '#4782',
          value: `-${Math.abs(marginFlop).toFixed(4)} FLOP short (${effectiveStakeFlop.toLocaleString('en-US', { maximumFractionDigits: 2 })} / ${requiredStakeFlop.toLocaleString('en-US', { maximumFractionDigits: 2 })} FLOP)`,
          detail: `Effective stake (self ${selfStakeFlop.toFixed(4)} + sponsored ${sponsoredStakeFlop.toFixed(4)} FLOP) is below the D-0418 capacity floor (${requiredStakeFlop.toFixed(4)} FLOP for ${effCapForStake.toLocaleString('en-US')} G_n/s). Chain refuses ALL settlements with flopPoui.MinerUnderCapacityBonded while continuing to accept sessions and burn 2.8-5.0 FLOP gas per rejected settle (#4782).`,
          remediation: `Top up immediately with ${topUpExtrinsicHint} (+${recommendedTopUpFlop} FLOP includes >=5 FLOP slash cushion), then restart miner-worker so queued settlements clear.`,
        });
      } else if (thinMargin) {
        checks.push({
          id: 'capacity_stake',
          status: 'WARN',
          title: 'Capacity-Bonded Stake Margin (D-0418)',
          issueRef: '#4782',
          value: `+${marginFlop.toFixed(4)} FLOP margin (razor-thin)`,
          detail: `Effective stake (${effectiveStakeFlop.toFixed(4)} / ${requiredStakeFlop.toFixed(4)} FLOP) has <2 FLOP cushion above the D-0418 floor. A single tiny slash (<0.03 FLOP) will silently halt all settlements with flopPoui.MinerUnderCapacityBonded (#4782).`,
          remediation: `Add a small slash buffer via ${topUpExtrinsicHint} (+${recommendedTopUpFlop} FLOP) before a micro-slash blocks payouts.`,
        });
      } else if (registered) {
        checks.push({
          id: 'capacity_stake',
          status: 'PASS',
          title: 'Capacity-Bonded Stake Margin (D-0418)',
          issueRef: '#4782',
          value: `+${marginFlop.toLocaleString('en-US', { maximumFractionDigits: 2 })} FLOP margin`,
          detail: `Effective stake (${effectiveStakeFlop.toLocaleString('en-US', { maximumFractionDigits: 2 })} FLOP: self ${selfStakeFlop.toLocaleString('en-US', { maximumFractionDigits: 2 })} + sponsored ${sponsoredStakeFlop.toLocaleString('en-US', { maximumFractionDigits: 2 })}) safely exceeds the D-0418 requirement (${requiredStakeFlop.toLocaleString('en-US', { maximumFractionDigits: 2 })} FLOP for ${effCapForStake.toLocaleString('en-US')} G_n/s).`,
        });
      }
    }

    // 4b. Deposit-to-Turns Fee Burn & Operating Runway (#4752 / #4728)
    if (feeMultiplier >= 50 && estFullJobNetFlop < 0) {
      const urgentRunway = estRunwayFullJobs !== null && estRunwayFullJobs < 25;
      checks.push({
        id: 'fee_burn_runway',
        status: urgentRunway ? 'FAIL' : 'WARN',
        title: 'Per-Job Operating Fee Burn & Break-Even (#4752)',
        issueRef: '#4752',
        value: `${estFullJobNetFlop.toFixed(2)} FLOP/job (${econTurns}t) · ~${estRunwayFullJobs ?? '?'} jobs runway`,
        detail: `At ${feeMultiplier}x gas (~${estEvidenceFeePerTurnFlop} FLOP/turn evidence + ~${estSettleCost} FLOP settle), a ${econEscrow} FLOP min-deposit job (${minerNetPayoutFlop} FLOP miner payout) breaks even at ${breakEvenMaxTurns} turns and burns ~${Math.abs(estFullJobNetFlop).toFixed(2)} FLOP net at ${econTurns} turns. Also factor ~9-10% unclosed buyer sessions (#4728).`,
        remediation: urgentRunway
          ? 'Operating runway is low (<25 full-turn jobs). Raise SESSION_OFFER_BASE_MINER_FEES_FLOP / minEscrow, cap maxTurns, or top up operating FLOP before hitting #4752 exhaustion.'
          : 'Normal when intentionally subsidizing gas to farm Period G_n block rewards; monitor runway so freeBalanceFlop stays ahead of multi-hour 100x burn (#4752).',
      });
    }

    // 4.8. Same-GPU Class Peer Benchmark (0 extra RPC calls; joins cached directory + periodCache)
    const myCapForBench = gpuProbe?.effectiveCapGnPerSec ?? totalCap ?? dirEntry?.capGflops ?? 0;
    const peerBenchmark = computePeerBenchmark({
      address,
      myCap: myCapForBench,
      myModel: dirEntry?.model ?? null,
      myPeriodGn: blockRewards?.creditedGn ?? 0,
      dirRows: dirSnap.rows,
      liveBlockSeconds,
    });
    if (peerBenchmark && peerBenchmark.earningPeerCount >= 5) {
      const fmtG = (g: number) =>
        g >= 1e9 ? `${(g / 1e9).toFixed(2)}B` : g >= 1e6 ? `${(g / 1e6).toFixed(1)}M` : g.toLocaleString('en-US');
      const pctRank = peerBenchmark.yourPercentileInClass ?? 0;
      const topPct = Math.max(1, 100 - pctRank);
      const myEsc =
        offerProbe?.minEscrowFlop && Number.isFinite(Number(offerProbe.minEscrowFlop))
          ? Number(offerProbe.minEscrowFlop)
          : dirEntry?.minEscrowFlop ?? null;
      const myLat = offerProbe?.reachable ? offerProbe.latencyMs : dirEntry?.latencyMs ?? null;
      const myMaxDur = offerProbe?.maxDuration ?? directoryProfile?.maxDurationBlocks ?? null;
      const underperformingPeers =
        calActive &&
        peerBenchmark.peerMedianPeriodGn >= 50_000_000 &&
        peerBenchmark.yourPeriodGn < peerBenchmark.peerMedianPeriodGn * 0.35;
      const configGaps: string[] = [];
      if (
        myEsc !== null &&
        peerBenchmark.peerMedianMinEscrowFlop !== null &&
        myEsc > peerBenchmark.peerMedianMinEscrowFlop * 1.5
      ) {
        configGaps.push(
          `minEscrow ${myEsc.toFixed(2)} FLOP vs peer median ${peerBenchmark.peerMedianMinEscrowFlop.toFixed(2)} FLOP`
        );
      }
      if (
        myLat !== null &&
        peerBenchmark.peerMedianLatencyMs !== null &&
        myLat > peerBenchmark.peerMedianLatencyMs * 1.6 &&
        myLat >= 900
      ) {
        configGaps.push(
          `latency ${myLat}ms vs peer median ${peerBenchmark.peerMedianLatencyMs}ms`
        );
      }
      if (
        myMaxDur !== null &&
        peerBenchmark.peerMedianMaxDurationBlocks !== null &&
        myMaxDur < 6000 &&
        peerBenchmark.peerMedianMaxDurationBlocks >= 7000
      ) {
        configGaps.push(
          `maxDuration ${myMaxDur.toLocaleString('en-US')} blks vs peer median ${peerBenchmark.peerMedianMaxDurationBlocks.toLocaleString('en-US')} blks`
        );
      }
      checks.push({
        id: 'peer_benchmark',
        status: underperformingPeers ? 'WARN' : 'PASS',
        title: `Same-GPU Class Benchmark (${peerBenchmark.capRangeMin.toLocaleString('en-US')}-${peerBenchmark.capRangeMax.toLocaleString('en-US')} G_n/s)`,
        value:
          pctRank >= 50
            ? `Top ${topPct}% · ${fmtG(peerBenchmark.yourPeriodGn)} vs ${fmtG(peerBenchmark.peerMedianPeriodGn)} med`
            : `P${pctRank} · ${fmtG(peerBenchmark.yourPeriodGn)} vs ${fmtG(peerBenchmark.peerMedianPeriodGn)} med`,
        detail: `Benchmarked against ${peerBenchmark.peerCount} same-cap peers (${peerBenchmark.earningPeerCount} earning${peerBenchmark.modelFilter ? `, model ${peerBenchmark.modelFilter}` : peerBenchmark.dominantModel ? `, ${peerBenchmark.dominantModelPct}% run ${peerBenchmark.dominantModel}` : ''}): median ${fmtG(peerBenchmark.peerMedianPeriodGn)} G_n, P90 ${fmtG(peerBenchmark.peerP90PeriodGn)} G_n, peer median escrow ${peerBenchmark.peerMedianMinEscrowFlop ?? '?'} FLOP, median latency ${peerBenchmark.peerMedianLatencyMs ?? '?'}ms.${configGaps.length > 0 ? ` Detected gaps: ${configGaps.join('; ')}.` : ''}`,
        remediation: underperformingPeers
          ? configGaps.length > 0
            ? `Output is below 35% of same-GPU peer median. Inspect these config gaps against top same-class peers: ${configGaps.join('; ')}.`
            : `Output is below 35% of same-GPU peer median (${fmtG(peerBenchmark.peerMedianPeriodGn)} G_n). Compare seat count, minEscrow (${peerBenchmark.peerMedianMinEscrowFlop ?? '?'} FLOP median), window length, and recent downtime against top peers below.`
          : undefined,
      });
    }

    const fail = checks.filter((c) => c.status === 'FAIL').length;
    const warn = checks.filter((c) => c.status === 'WARN').length;
    const pass = checks.filter((c) => c.status === 'PASS').length;
    const verdict = fail > 0 ? 'CRITICAL' : warn > 0 ? 'DEGRADED' : 'HEALTHY';

    const firstExpiredSlotCmd = slotDetails.find((s) => s.isExpired && s.extrinsicHint)?.extrinsicHint ?? null;
    const firstIdleSlotCmd = slotDetails.find((s) => s.isIdleDeadCandidate && s.extrinsicHint)?.extrinsicHint ?? null;
    const priorityActions = buildPriorityActionsFromChecks(checks, {
      capacity_stake: {
        priority: capacityStake?.underBonded ? 'P0' : 'P1',
        order: 1,
        impact: capacityStake?.underBonded
          ? `All settlements refused (MinerUnderCapacityBonded) while gas burns (-${Math.abs(capacityStake.marginFlop).toFixed(4)} FLOP short)`
          : `Razor-thin +${(capacityStake?.marginFlop ?? 0).toFixed(4)} FLOP stake cushion above D-0418 floor`,
        command: capacityStake?.topUpExtrinsicHint ?? null,
      },
      settle_burn: {
        priority: recentSettleHealth.suspect4384Loop ? 'P0' : 'P1',
        order: 2,
        impact: `~${recentSettleHealth.estBurnedFlop} FLOP burned on ${recentSettleHealth.failedSettles} failed settles`,
      },
      calibration: {
        priority: checks.find((c) => c.id === 'calibration')?.status === 'FAIL' ? 'P0' : 'P1',
        order: 3,
        impact: recoveryPending || !calActive ? 'Miner cannot serve paid sessions until probed' : `Lease expires in ${estDaysRemaining}d`,
      },
      ops_balance: {
        priority: freeBalanceFlop < 15 ? 'P0' : 'P1',
        order: 4,
        impact: `${fmtBal} FLOP (~${estRemainingSettles} settles left at ${feeMultiplier}x gas)`,
      },
      offer_probe: {
        priority: checks.find((c) => c.id === 'offer_probe')?.status === 'FAIL' ? 'P0' : 'P1',
        order: 5,
        impact: offerProbe?.reachable ? `POST /session/offer returned HTTP ${offerProbe.httpStatus}` : 'Public /session/offer endpoint unreachable',
      },
      zombie_slots: {
        priority: expiredZombies >= 4 ? 'P0' : expiredZombies > 0 ? 'P1' : 'P2',
        impact:
          expiredZombies > 0
            ? `${expiredZombies} expired zombie slot(s) blocking concurrency`
            : `${idleDeadCandidates} open 0-work slot(s) >= 150 blks`,
        command: firstExpiredSlotCmd ?? firstIdleSlotCmd,
      },
      slot_churn: {
        priority: 'P1',
        impact: `${recentSettleHealth.dropCapacityCount ?? 0} drops vs ${recentSettleHealth.succeededSettles} settles (${recentSettleHealth.slotChurnPct ?? 0}% churn)`,
      },
      peer_benchmark: {
        priority: 'P2',
        impact: `Below 35% of same-GPU peer median (${peerBenchmark?.peerCount ?? 0} peers)`,
      },
      fee_burn_runway: {
        priority: checks.find((c) => c.id === 'fee_burn_runway')?.status === 'FAIL' ? 'P1' : 'P2',
        impact: `${estFullJobNetFlop.toFixed(2)} FLOP/job net burn (~${estRunwayFullJobs ?? '?'} jobs runway)`,
      },
      offer_demand: {
        priority: 'P2',
      },
      block_rewards: {
        priority: 'P2',
      },
    });

    let periodProjection: MinerPeriodProjection | null = null;
    if (blockRewards && blockRewards.distributionPeriodBlocks > 0) {
      const elapsedBlocks = Math.max(1, blockRewards.distributionPeriodBlocks - blockRewards.blocksRemaining);
      const elapsedHours = Math.max(0.25, (elapsedBlocks * liveBlockSeconds) / 3600);
      const hrsLeft = Math.max(0, blockRewards.estHoursRemaining);
      const recentRate =
        recentSettleHealth?.realizedGnPerHour && recentSettleHealth.realizedGnPerHour > 0
          ? recentSettleHealth.realizedGnPerHour
          : 0;
      const periodAvgRate = blockRewards.creditedGn > 0 ? blockRewards.creditedGn / elapsedHours : 0;
      const paceSource: MinerPeriodProjection['paceSource'] =
        recentRate > 0 ? 'recent_settles' : periodAvgRate > 0 ? 'period_average' : 'idle';
      const minerGnPerHr = recentRate > 0 ? recentRate : periodAvgRate;

      const networkGnPerHr = blockRewards.totalPeriodGn / elapsedHours;
      const projectedEndPeriodGn = Math.round(blockRewards.creditedGn + minerGnPerHr * hrsLeft);
      const projectedNetworkGn = Math.max(
        projectedEndPeriodGn,
        blockRewards.totalPeriodGn + networkGnPerHr * hrsLeft
      );
      const projectedEndPayoutFlop =
        projectedNetworkGn > 0 && projectedEndPeriodGn > 0
          ? Number(((projectedEndPeriodGn / projectedNetworkGn) * blockRewards.periodPoolFlop).toFixed(2))
          : 0;

      // Conservative net operating-gas burn/hr (accounts for buyer escrow offset & ~55% avg turn utilization)
      const settlesPerHr =
        recentSettleHealth?.spanHours && recentSettleHealth.spanHours >= 0.15 && recentSettleHealth.totalSettles >= 2
          ? recentSettleHealth.totalSettles / recentSettleHealth.spanHours
          : minerGnPerHr > 0
            ? minerGnPerHr / 22_000_000
            : 0;
      const netBurnPerJob = feeEconomics.estFullJobNetFlop < 0 ? Math.abs(feeEconomics.estFullJobNetFlop) * 0.55 : 0;
      const capBurnPerHr = (minerGnPerHr / 1e6) * (0.0085 * feeMultiplier);
      const estNetGasBurnPerHourFlop =
        minerGnPerHr > 0 && feeMultiplier >= 1
          ? Number(
              Math.min(
                Math.max(capBurnPerHr, 0.5),
                Math.max(settlesPerHr * netBurnPerJob, (minerGnPerHr / 1e6) * (0.0045 * feeMultiplier))
              ).toFixed(2)
            )
          : 0;
      const estRemainingGasBurnFlop = Number((estNetGasBurnPerHourFlop * hrsLeft).toFixed(2));
      const estNetPeriodRoiFlop = Number((projectedEndPayoutFlop - estRemainingGasBurnFlop).toFixed(2));
      const estRunwayHours =
        estNetGasBurnPerHourFlop >= 0.1
          ? Number((Math.max(0, freeBalanceFlop - 10) / estNetGasBurnPerHourFlop).toFixed(1))
          : null;
      const estDryAtUtc =
        estRunwayHours !== null && estRunwayHours <= 336
          ? new Date(Date.now() + estRunwayHours * 3_600_000).toISOString()
          : null;

      periodProjection = {
        periodIndex: blockRewards.periodIndex,
        estHoursRemaining: Number(hrsLeft.toFixed(1)),
        paceSource,
        realizedGnPerHour: Math.round(minerGnPerHr),
        projectedEndPeriodGn,
        projectedEndPayoutFlop,
        estNetGasBurnPerHourFlop,
        estRemainingGasBurnFlop,
        estNetPeriodRoiFlop,
        estRunwayHours,
        estDryAtUtc,
        note: `Dilution-adjusted at ${feeMultiplier}x gas (excludes MinerBlockReward vouchers earned 1:1 with payout).`,
      };
    }

    const aiSummary = `Miner ${address} is ${verdict} at block #${headBlock} (gas ${feeMultiplier}x): cap ${totalCap?.toLocaleString('en-US') ?? 0} G_n/s (${estDaysRemaining ?? '?'}d lease), balance ${freeBalanceFlop} FLOP${capacityStake?.registered ? `, D-0418 stake ${capacityStake.marginFlop >= 0 ? '+' : ''}${capacityStake.marginFlop.toFixed(2)} FLOP${capacityStake.underBonded ? ' (UNDER-BONDED #4782)' : ''}` : ''}${blockRewards?.creditedGn ? `, Period #${blockRewards.periodIndex} ${(blockRewards.creditedGn / 1e6).toFixed(0)}M G_n (#${blockRewards.rank ?? '?'})` : ''}${periodProjection && periodProjection.projectedEndPayoutFlop > 0 ? `, proj. end payout ~${periodProjection.projectedEndPayoutFlop} FLOP vs ~${periodProjection.estRemainingGasBurnFlop} FLOP remaining gas` : ''}${peerBenchmark?.yourPercentileInClass != null ? `, GPU class P${peerBenchmark.yourPercentileInClass}` : ''}.${priorityActions[0] ? ` Top action [${priorityActions[0].priority}]: ${priorityActions[0].title} (${priorityActions[0].impact}).` : ''}`;

      const report: MinerDiagnosticReport = {
      checkedAt: new Date().toISOString(),
      verdict,
      aiSummary,
      summary: { pass, warn, fail },
      network: {
        headBlock,
        specVersion,
        feeMultiplier,
        avgBlockTimeMs,
        leaseBlocks,
        gpuProbeCount,
        gpuProbeStats,
      },
      miner: {
        address,
        freeBalanceFlop,
        inferenceVouchers,
        blockRewardVouchers,
        blockRewards,
        gpuProbe,
        recentSettleHealth,
        capacityStake,
        feeEconomics,
        periodProjection,
        directoryProfile,
        peerBenchmark,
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
          renewalLeadBlocks: AUTO_RENEWAL_LEAD_BLOCKS,
          renewalWindowStartBlock,
          renewalWindowActive,
          estDaysToRenewalWindow,
        },
        reservations: {
          total: slotDetails.length,
          activeLive,
          expiredZombies,
          idleDeadCandidates,
          effectivePerSlotCap: sampledSnapCap,
          slots: slotDetails,
        },
        offerProbe,
      },
      upgradeRunbook,
      priorityActions,
      checks,
    };
    setBoundedCache(minerDiagCache, cacheKey, report);
    return report;
  });
}

export async function fetchHealthyMiners(): Promise<HealthyMinersResponse> {
  if (healthyMinersCache && Date.now() - healthyMinersCache.fetchedAt < HEALTHY_MINERS_TTL_MS) {
    return healthyMinersCache.data;
  }

  return singleflight('healthyMiners', async () => {
    if (healthyMinersCache && Date.now() - healthyMinersCache.fetchedAt < HEALTHY_MINERS_TTL_MS) {
      return healthyMinersCache.data;
    }
    try {
    const [conn, dirSnap] = await Promise.all([
      connectApi(10_000),
      fetchFlopmeshDirectory(),
    ]);
    const api = conn.api;

    const [hdr, fmRaw] = await withRpcTimeout(
      Promise.all([
        api.rpc.chain.getHeader(),
        api.query.transactionPayment.nextFeeMultiplier(),
      ]),
      7_000,
      'healthyMiners header'
    );
    const headBlock = hdr.number.toNumber();
    const specVersion = api.runtimeVersion.specVersion.toNumber();
    const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
    const estOpenFeeFlop = Number((feeMultiplier * 0.012).toFixed(3));
    const estTimeoutFeeFlop = Number((feeMultiplier * 0.0138).toFixed(3));

    const [brCtx, liveCadenceMs] = await Promise.all([
      withTimeout(fetchBlockRewardsContext(api, headBlock), 8_000, null),
      withTimeout(fetchLiveBlockCadence(api, headBlock), 3_000, Math.round(FALLBACK_BLOCK_SECONDS * 1000)),
    ]);
    const liveBlockSeconds = liveCadenceMs / 1000;
    const snap = periodCache;

    type DirCandidate = {
      address: string;
      name: string | null;
      model: string | null;
      minEscrowFlop: number | null;
      maxTurns: number | null;
      maxDurationBlocks: number | null;
      freeSlots: number | null;
      latencyMs: number | null;
      dirCap: number;
    };

    const totalDirectoryReady = dirSnap.readyCount || dirSnap.rows.length;

    const parsedDir: DirCandidate[] = dirSnap.rows
      .filter((item) => item.ready && !item.gasPaused)
      .map((item) => ({
        address: item.miner,
        name: item.name,
        model: item.model,
        minEscrowFlop: item.minEscrowFlop,
        maxTurns: item.maxTurns,
        maxDurationBlocks:
          item.maxDurationSeconds ? Math.round(item.maxDurationSeconds) : null,
        freeSlots: item.freeSlots,
        latencyMs: item.latencyMs,
        dirCap: item.capGflops,
      }));

    let selected: DirCandidate[] = [];
    if (parsedDir.length > 0) {
      const lowestEscrow = parsedDir
        .filter((d) => d.minEscrowFlop !== null && d.minEscrowFlop > 0)
        .sort(
          (a, b) =>
            (a.minEscrowFlop ?? 999) - (b.minEscrowFlop ?? 999) ||
            Number((b.freeSlots ?? 0) > 0) - Number((a.freeSlots ?? 0) > 0) ||
            b.dirCap - a.dirCap
        );
      const withFreeSlots = parsedDir
        .filter((d) => (d.freeSlots ?? 0) > 0)
        .sort(
          (a, b) =>
            (a.minEscrowFlop ?? 999) - (b.minEscrowFlop ?? 999) ||
            b.dirCap - a.dirCap
        );
      const picked = new Map<string, DirCandidate>();
      for (const d of lowestEscrow.slice(0, 12)) picked.set(d.address, d);
      for (const d of withFreeSlots) {
        if (picked.size >= 20) break;
        picked.set(d.address, d);
      }
      for (const d of parsedDir) {
        if (picked.size >= 20) break;
        picked.set(d.address, d);
      }
      selected = Array.from(picked.values());
    } else if (snap && snap.rows.length > 0) {
      selected = snap.rows.slice(0, 20).map((r) => ({
        address: r.miner,
        name: null,
        model: null,
        minEscrowFlop: null,
        maxTurns: null,
        maxDurationBlocks: null,
        freeSlots: null,
        latencyMs: null,
        dirCap: 0,
      }));
    }

    const enriched = await Promise.all(
      selected.map(async (cand): Promise<HealthyMinerEntry | null> => {
        try {
          const [accRaw, capOpt, rateOpt, resRaw] = await Promise.all([
            api!.query.system.account(cand.address),
            api!.query.hwCalibration.benchmarkBurstCaps(cand.address),
            api!.query?.computeChannel?.minerCapacityReservationRate
              ? api!.query.computeChannel.minerCapacityReservationRate(cand.address).catch(() => null)
              : Promise.resolve(null),
            api!.query.computeChannel.minerCapacityReservations(cand.address),
          ]);
          const accJson = accRaw.toJSON() as { data?: { free?: string | number } };
          const freeBalanceFlop = Number(
            formatPlancksFlop(String(accJson?.data?.free ?? '0')).toFixed(2)
          );
          const capJson = (capOpt as any)?.isSome ? (capOpt as any).unwrap().toJSON() : null;
          const capGflopsPerSec =
            capJson?.capGflopsPerSec != null ? Number(capJson.capGflopsPerSec) : cand.dirCap;
          const resList = Array.isArray(resRaw.toJSON()) ? (resRaw.toJSON() as any[]) : [];
          const liveSlots = resList.length;
          const perSlotRateGn =
            rateOpt && (rateOpt as any)?.isSome
              ? Number((rateOpt as any).unwrap().toString())
              : capGflopsPerSec > 0
                ? Math.floor(capGflopsPerSec / Math.max(4, liveSlots || 4))
                : 0;
          const durBlocks = cand.maxDurationBlocks ?? 1400;
          const channelCeilingGn = perSlotRateGn * durBlocks;
          const pInfo = snap?.rankByMiner.get(cand.address);
          const periodGn = pInfo?.gn ?? 0;
          const periodRank = pInfo?.rank ?? null;

          let score = 0;
          if (periodGn > 0) score += 25;
          if (periodGn >= 50_000_000) score += 10;
          if (channelCeilingGn >= 500_000) score += 25;
          else if (channelCeilingGn >= 100_000) score += 15;
          if (freeBalanceFlop >= 60) score += 15;
          else if (freeBalanceFlop >= 25) score += 7;
          if (cand.minEscrowFlop !== null && cand.minEscrowFlop <= 2.5) score += 10;
          else if (cand.minEscrowFlop !== null && cand.minEscrowFlop <= 5.5) score += 6;
          if (cand.freeSlots !== null && cand.freeSlots > 0) score += 10;
          if (cand.model && /14b|32b|35b|27b|30b|deepseek/i.test(cand.model)) score += 5;

          const healthTag: HealthyMinerEntry['healthTag'] =
            freeBalanceFlop < 25 || channelCeilingGn < 25_000
              ? 'CAUTION'
              : freeBalanceFlop >= 60 &&
                  channelCeilingGn >= 500_000 &&
                  periodGn > 0 &&
                  (cand.freeSlots === null || cand.freeSlots >= 1)
                ? 'OPTIMAL'
                : 'READY';

          return {
            address: cand.address,
            name: cand.name,
            model: cand.model,
            minEscrowFlop: cand.minEscrowFlop,
            maxTurns: cand.maxTurns,
            maxDurationBlocks: cand.maxDurationBlocks,
            capGflopsPerSec,
            perSlotRateGn,
            channelCeilingGn,
            liveSlots,
            freeSlots: cand.freeSlots,
            latencyMs: cand.latencyMs,
            periodGn,
            periodRank,
            freeBalanceFlop,
            score,
            healthTag,
          };
        } catch {
          return null;
        }
      })
    );

    const tagOrder = { OPTIMAL: 0, READY: 1, CAUTION: 2 };
    const miners = enriched
      .filter((x): x is HealthyMinerEntry => x !== null && x.capGflopsPerSec > 0)
      .sort(
        (a, b) =>
          tagOrder[a.healthTag] - tagOrder[b.healthTag] ||
          b.score - a.score ||
          b.periodGn - a.periodGn
      );

    const data: HealthyMinersResponse = {
      checkedAt: new Date().toISOString(),
      headBlock,
      specVersion,
      feeMultiplier,
      estOpenFeeFlop,
      estTimeoutFeeFlop,
      totalDirectoryReady: totalDirectoryReady || brCtx?.summary.activeEarningMiners || miners.length,
      miners,
    };
    healthyMinersCache = { fetchedAt: Date.now(), data };
    return data;
    } catch (err) {
      resetSharedApi();
      if (healthyMinersCache) return healthyMinersCache.data;
      throw err;
    }
  });
}

function parsePlancksFlopSafe(raw: unknown): number {
  if (raw === null || raw === undefined) return 0;
  try {
    const s = typeof raw === 'number' ? String(Math.trunc(raw)) : String(raw).trim();
    if (!s || s === '0' || s === '0x0') return 0;
    return Number(formatPlancksFlop(BigInt(s)).toFixed(4));
  } catch {
    return 0;
  }
}

function decodeHexUtf8(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith('0x')) return trimmed;
  try {
    const hex = trimmed.slice(2);
    if (hex.length === 0 || hex.length % 2 !== 0) return null;
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/\0+$/, '').trim();
    return decoded || null;
  } catch {
    return null;
  }
}

function inspectDaEndpointString(urlStr: string | null): { validPublic: boolean; issue: string | null } {
  if (!urlStr) {
    return { validPublic: false, issue: 'No DA endpoint registered in daRegistry.endpoints.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return { validPublic: false, issue: `Malformed DA endpoint URL: "${urlStr}".` };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { validPublic: false, issue: `Unsupported DA endpoint scheme (${parsed.protocol}); expected http:// or https://.` };
  }
  const host = parsed.hostname.toLowerCase();
  const isPrivateIpv4 =
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^0\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  if (host === 'localhost' || host === '::1' || host.endsWith('.local') || isPrivateIpv4) {
    return {
      validPublic: false,
      issue: `DA endpoint points to private/loopback host (${host}), unreachable by miners & peers (#4743).`,
    };
  }
  return { validPublic: true, issue: null };
}

export async function diagnoseValidator(rawAddress: string): Promise<ValidatorDiagnosticReport> {
  const address = validateSs58(rawAddress);
  const cached = validatorDiagCache.get(address);
  if (cached && Date.now() - cached.fetchedAt < VALIDATOR_CACHE_TTL_MS) {
    return cached.data;
  }

  return singleflight(`validator:${address}`, async () => {
    const cachedAgain = validatorDiagCache.get(address);
    if (cachedAgain && Date.now() - cachedAgain.fetchedAt < VALIDATOR_CACHE_TTL_MS) {
      return cachedAgain.data;
    }

    const conn = await connectApi(10_000);
    const api = conn.api;

    const safeQ = async (fn: (() => Promise<any>) | undefined | null) => {
      if (!fn) return null;
      try {
        return await fn();
      } catch {
        return null;
      }
    };

    const [
      hdr,
      finHash,
      fmRaw,
      accRaw,
      sessIdxRaw,
      sessValsRaw,
      sessDisabledRaw,
      nextKeysRaw,
      minStakeRaw,
      curEpochRaw,
      activeValsRaw,
      valRecRaw,
      sponsoredRaw,
      jailedRaw,
      blacklistRaw,
      slashingRaw,
      lastWorkRaw,
      pcCommitteeRaw,
      pcSeatsRaw,
      pcMinPermillRaw,
      pcBanSessionsRaw,
      pcAuthoredRaw,
      pcSessionBlocksRaw,
      pcHistoryRaw,
      pcBannedUntilRaw,
      alephCommitteeRaw,
      daEndpointRaw,
      daTotalBlobsRaw,
      daReplicationRaw,
      daCustodyEnrollRaw,
    ] = await withRpcTimeout(
      Promise.all([
        api.rpc.chain.getHeader(),
        api.rpc.chain.getFinalizedHead(),
        api.query.transactionPayment.nextFeeMultiplier(),
        api.query.system.account(address),
        safeQ(() => api.query.session?.currentIndex?.()),
        safeQ(() => api.query.session?.validators?.()),
        safeQ(() => api.query.session?.disabledValidators?.()),
        safeQ(() => api.query.session?.nextKeys?.(address)),
        safeQ(() => api.query.validators?.minimumValidatorStake?.()),
        safeQ(() => api.query.validators?.currentEpoch?.()),
        safeQ(() => api.query.validators?.activeValidators?.()),
        safeQ(() => api.query.validators?.validators?.(address)),
        safeQ(() => api.query.validators?.sponsoredStakeByValidator?.(address)),
        safeQ(() => api.query.validators?.jailed?.(address)),
        safeQ(() => api.query.validators?.blacklist?.(address)),
        safeQ(() => api.query.validators?.slashingHistory?.(address)),
        safeQ(() => api.query.validators?.lastVerifiedWork?.(address)),
        safeQ(() => api.query.producerCommittee?.producerCommittee?.()),
        safeQ(() => api.query.producerCommittee?.producerSeats?.()),
        safeQ(() => api.query.producerCommittee?.minProductionPermill?.()),
        safeQ(() => api.query.producerCommittee?.banSessions?.()),
        safeQ(() => api.query.producerCommittee?.authoredBlocks?.(address)),
        safeQ(() => api.query.producerCommittee?.sessionBlocks?.()),
        safeQ(() => api.query.producerCommittee?.productionHistory?.(address)),
        safeQ(() => api.query.producerCommittee?.bannedUntil?.(address)),
        safeQ(() => api.query.aleph?.currentCommittee?.()),
        safeQ(() => api.query.daRegistry?.endpoints?.(address)),
        safeQ(() => api.query.daRegistry?.totalBlobs?.()),
        safeQ(() => api.query.daRegistry?.replicationFactorValue?.()),
        safeQ(() => api.query.daRegistry?.custodyEnrollment?.()),
      ]),
      14_000,
      'diagnoseValidator RPC batch'
    );

    const finHdr = await withRpcTimeout(api.rpc.chain.getHeader(finHash), 4_000, 'validator finalized header');
    const headBlock = hdr.number.toNumber();
    const finalizedBlock = finHdr.number.toNumber();
    const finalityLagBlocks = Math.max(0, headBlock - finalizedBlock);
    const specVersion = api.runtimeVersion.specVersion.toNumber();
    const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));

    const accJson = accRaw.toJSON() as { data?: { free?: string | number; reserved?: string | number } };
    const freeBalanceFlop = parsePlancksFlopSafe(accJson?.data?.free);
    const reservedBalanceFlop = parsePlancksFlopSafe(accJson?.data?.reserved);

    const currentSession = Number(sessIdxRaw?.toJSON?.() ?? 0);
    const currentEpoch = curEpochRaw ? Number(curEpochRaw.toJSON?.() ?? 0) : null;
    const sessionValidators = Array.isArray(sessValsRaw?.toJSON?.()) ? (sessValsRaw.toJSON() as string[]) : [];
    const sessionIdx = sessionValidators.indexOf(address);
    const inSessionSet = sessionIdx >= 0;
    const disabledIndices = Array.isArray(sessDisabledRaw?.toJSON?.())
      ? (sessDisabledRaw.toJSON() as number[])
      : [];
    const sessionDisabled = inSessionSet && disabledIndices.includes(sessionIdx);

    const nextKeysJson = (nextKeysRaw as any)?.isSome
      ? ((nextKeysRaw as any).unwrap().toJSON() as Record<string, string>)
      : nextKeysRaw && typeof nextKeysRaw.toJSON === 'function' && nextKeysRaw.toJSON() && typeof nextKeysRaw.toJSON() === 'object'
        ? (nextKeysRaw.toJSON() as Record<string, string>)
        : null;
    const sessionKeys = nextKeysJson
      ? {
          babe: typeof nextKeysJson.babe === 'string' ? nextKeysJson.babe : null,
          authorityDiscovery:
            typeof nextKeysJson.authorityDiscovery === 'string' ? nextKeysJson.authorityDiscovery : null,
          aleph: typeof nextKeysJson.aleph === 'string' ? nextKeysJson.aleph : null,
        }
      : null;
    const hasNextKeys = Boolean(sessionKeys?.babe && sessionKeys?.authorityDiscovery && sessionKeys?.aleph);

    const activeValidators = Array.isArray(activeValsRaw?.toJSON?.()) ? (activeValsRaw.toJSON() as string[]) : [];
    const inActiveValidators = activeValidators.includes(address);
    const minimumValidatorStakeFlop = parsePlancksFlopSafe(minStakeRaw?.toJSON?.());

    const valRecJson = (valRecRaw as any)?.isSome
      ? ((valRecRaw as any).unwrap().toJSON() as Record<string, any>)
      : valRecRaw && typeof valRecRaw.toJSON === 'function' && valRecRaw.toJSON() && typeof valRecRaw.toJSON() === 'object'
        ? (valRecRaw.toJSON() as Record<string, any>)
        : null;
    const registered = Boolean(valRecJson);

    const totalStakeFlop = parsePlancksFlopSafe(valRecJson?.totalStake);
    const selfStakeFlop = parsePlancksFlopSafe(valRecJson?.selfStake);
    const delegatedStakeFlop = parsePlancksFlopSafe(valRecJson?.delegatedStake);
    const sponsoredStakeFlop = parsePlancksFlopSafe(sponsoredRaw?.toJSON?.());
    const delegatorCount = Array.isArray(valRecJson?.delegators) ? valRecJson.delegators.length : 0;
    const commission = Number(valRecJson?.commission ?? 0);
    const epochJoined = valRecJson?.epochJoined != null ? Number(valRecJson.epochJoined) : null;
    const performanceScore = valRecJson?.performanceScore != null ? Number(valRecJson.performanceScore) : null;
    const meetsMinimumStake =
      minimumValidatorStakeFlop > 0 ? totalStakeFlop >= minimumValidatorStakeFlop : totalStakeFlop > 0;

    const jailedJson = jailedRaw?.toJSON?.() ?? null;
    const jailed = jailedJson !== null && jailedJson !== false;
    const blacklistJson = blacklistRaw?.toJSON?.() ?? null;
    const blacklisted = Boolean(valRecJson?.blacklisted) || (blacklistJson !== null && blacklistJson !== false);
    const slashingList = Array.isArray(slashingRaw?.toJSON?.()) ? (slashingRaw.toJSON() as unknown[]) : [];
    const slashingEventCount = slashingList.length;
    const lastWorkJson = lastWorkRaw?.toJSON?.();
    const lastVerifiedWorkBlock =
      typeof lastWorkJson === 'number'
        ? lastWorkJson
        : typeof lastWorkJson === 'string' && /^\d+$/.test(lastWorkJson)
          ? Number(lastWorkJson)
          : null;

    const pcCommitteeJson = (pcCommitteeRaw?.toJSON?.() ?? {}) as {
      current?: Array<[string, string]>;
      next?: Array<[string, string]>;
    };
    const pcCurrentList = Array.isArray(pcCommitteeJson.current) ? pcCommitteeJson.current : [];
    const pcNextList = Array.isArray(pcCommitteeJson.next) ? pcCommitteeJson.next : [];
    const inCurrentProducer = pcCurrentList.some((entry) => Array.isArray(entry) && entry[0] === address);
    const inNextProducer = pcNextList.some((entry) => Array.isArray(entry) && entry[0] === address);
    const producerSeats = Number(pcSeatsRaw?.toJSON?.() ?? pcCurrentList.length ?? 32) || 32;
    const minProductionPermill = Number(pcMinPermillRaw?.toJSON?.() ?? 500_000);
    const minProductionPct = Number((minProductionPermill / 10_000).toFixed(1));
    const banSessions = Number(pcBanSessionsRaw?.toJSON?.() ?? 2);
    const authoredBlocks = Number(pcAuthoredRaw?.toJSON?.() ?? 0);
    const sessionBlocks = Number(pcSessionBlocksRaw?.toJSON?.() ?? 0);
    const expectedBlocks = Number((sessionBlocks / Math.max(1, producerSeats)).toFixed(1));
    const productionPct =
      inCurrentProducer && expectedBlocks > 0
        ? Number(((authoredBlocks / expectedBlocks) * 100).toFixed(1))
        : null;
    const pcHistoryJson = (pcHistoryRaw?.toJSON?.() ?? {}) as { failures?: number; len?: number };
    const historyFailures = Number(pcHistoryJson?.failures ?? 0);
    const historyLength = Number(pcHistoryJson?.len ?? 0);
    const bannedUntilJson = pcBannedUntilRaw?.toJSON?.();
    const bannedUntilSession = typeof bannedUntilJson === 'number' ? bannedUntilJson : null;
    const isProducerBanned = bannedUntilSession !== null && bannedUntilSession >= currentSession;

    const alephList = Array.isArray(alephCommitteeRaw?.toJSON?.()) ? (alephCommitteeRaw.toJSON() as string[]) : [];
    const inAlephCommittee = alephList.includes(address);

    const daEpJson = (daEndpointRaw as any)?.isSome
      ? (daEndpointRaw as any).unwrap().toJSON()
      : daEndpointRaw?.toJSON?.() ?? null;
    const endpointRawHex = typeof daEpJson === 'string' ? daEpJson : null;
    const endpointUrl = decodeHexUtf8(endpointRawHex);
    const daCheck = inspectDaEndpointString(endpointUrl);
    const daTotalBlobs = Number(daTotalBlobsRaw?.toJSON?.() ?? 0);
    const daReplicationFactor = Number(daReplicationRaw?.toJSON?.() ?? 6);
    const daCustodyEnrollment = Boolean(daCustodyEnrollRaw?.toJSON?.() ?? false);

    const checks: DiagnosticCheck[] = [];

    // 1. Validator Registry & Session Participation
    if (!registered && !inSessionSet) {
      checks.push({
        id: 'validator_registration',
        status: 'FAIL',
        title: 'Validator Registration & Active Session Set',
        value: 'NOT REGISTERED',
        detail: `Account ${address} is not present in validators.validators or session.validators (session #${currentSession}, ${sessionValidators.length} active validators).`,
        remediation: 'Verify you passed the Validator stash/controller SS58 address (not a miner or agent account).',
      });
    } else if (sessionDisabled) {
      checks.push({
        id: 'validator_registration',
        status: 'FAIL',
        title: 'Validator Registration & Active Session Set',
        value: `DISABLED in Session #${currentSession}`,
        detail: `Validator is listed in session.disabledValidators for session #${currentSession}.`,
        remediation: 'Inspect node logs, equivocation/offline alerts, and ensure your validator node is synced and online.',
      });
    } else if (inSessionSet && inActiveValidators) {
      checks.push({
        id: 'validator_registration',
        status: 'PASS',
        title: 'Validator Registration & Active Session Set',
        value: `ACTIVE · Session #${currentSession} (${sessionValidators.length} validators)`,
        detail: `Seated in session.validators (index #${sessionIdx}) and validators.activeValidators (${activeValidators.length} total).`,
      });
    } else {
      checks.push({
        id: 'validator_registration',
        status: 'WARN',
        title: 'Validator Registration & Active Session Set',
        value: inActiveValidators ? 'ACTIVE REGISTRY (awaiting next session)' : 'REGISTERED (not in active set)',
        detail: `Registered in validators.validators (inActiveValidators=${inActiveValidators}, inSessionSet=${inSessionSet} at session #${currentSession}).`,
        remediation: 'Verify session keys are set and stake meets minimumValidatorStake before the next epoch rotation.',
      });
    }

    // 2. Session Keys (BABE / AuthorityDiscovery / Aleph)
    if (hasNextKeys) {
      checks.push({
        id: 'session_keys',
        status: 'PASS',
        title: 'On-Chain Session Keys (BABE · AuthDisc · Aleph)',
        value: 'ALL 3 KEYS SET',
        detail: `babe=${sessionKeys!.babe!.slice(0, 12)}..., authorityDiscovery=${sessionKeys!.authorityDiscovery!.slice(0, 12)}..., aleph=${sessionKeys!.aleph!.slice(0, 12)}...`,
      });
    } else {
      checks.push({
        id: 'session_keys',
        status: registered || inSessionSet ? 'FAIL' : 'WARN',
        title: 'On-Chain Session Keys (BABE · AuthDisc · Aleph)',
        value: 'MISSING SESSION KEYS',
        detail: 'session.nextKeys is missing one or more required keys (babe, authorityDiscovery, aleph). Without valid keys the node cannot author blocks or vote in Aleph finality.',
        remediation: 'Run author_rotateKeys on the validator node and submit session.setKeys on-chain.',
      });
    }

    // 3. Validator Stake, Jail & Slashing State
    if (jailed || blacklisted) {
      checks.push({
        id: 'validator_stake_penalties',
        status: 'FAIL',
        title: 'Validator Stake, Jail & Slashing Status',
        value: `${jailed ? 'JAILED' : ''}${jailed && blacklisted ? ' · ' : ''}${blacklisted ? 'BLACKLISTED' : ''}`,
        detail: `totalStake=${totalStakeFlop.toLocaleString('en-US')} FLOP (floor ${minimumValidatorStakeFlop.toLocaleString('en-US')} FLOP), slashes=${slashingEventCount}.`,
        remediation: 'Resolve underlying node liveness/DA failures before requesting unjail or re-entry.',
      });
    } else if (!meetsMinimumStake && registered) {
      checks.push({
        id: 'validator_stake_penalties',
        status: 'FAIL',
        title: 'Validator Stake, Jail & Slashing Status',
        value: `${totalStakeFlop.toLocaleString('en-US')} / ${minimumValidatorStakeFlop.toLocaleString('en-US')} FLOP min`,
        detail: `Total validator stake (${totalStakeFlop.toLocaleString('en-US')} FLOP: self ${selfStakeFlop.toLocaleString('en-US')}, delegated ${delegatedStakeFlop.toLocaleString('en-US')}, sponsored ${sponsoredStakeFlop.toLocaleString('en-US')}) is below minimumValidatorStake.`,
        remediation: 'Top up self-stake or delegation above minimumValidatorStake so the validator remains eligible.',
      });
    } else if (slashingEventCount > 0) {
      checks.push({
        id: 'validator_stake_penalties',
        status: 'WARN',
        title: 'Validator Stake, Jail & Slashing Status',
        value: `${totalStakeFlop.toLocaleString('en-US')} FLOP · ${slashingEventCount} past slash(es)`,
        detail: `Active stake meets floor (${minimumValidatorStakeFlop.toLocaleString('en-US')} FLOP), with ${slashingEventCount} recorded slashing event(s). Not currently jailed or blacklisted.`,
      });
    } else {
      checks.push({
        id: 'validator_stake_penalties',
        status: registered ? 'PASS' : 'WARN',
        title: 'Validator Stake, Jail & Slashing Status',
        value: registered
          ? `${totalStakeFlop.toLocaleString('en-US')} FLOP · Clean (0 slashes)`
          : `0 FLOP staked (floor ${minimumValidatorStakeFlop.toLocaleString('en-US')} FLOP)`,
        detail: `self=${selfStakeFlop.toLocaleString('en-US')} FLOP, delegated=${delegatedStakeFlop.toLocaleString('en-US')} FLOP, sponsored=${sponsoredStakeFlop.toLocaleString('en-US')} FLOP | floor=${minimumValidatorStakeFlop.toLocaleString('en-US')} FLOP | jailed=false | blacklisted=false.`,
      });
    }

    // 4. Producer Committee & Block Production Health (#4717 / #2826)
    if (isProducerBanned) {
      checks.push({
        id: 'producer_committee',
        status: 'FAIL',
        title: 'Producer Committee & Block Production',
        issueRef: '#4717',
        value: `BANNED until Session #${bannedUntilSession}`,
        detail: `Validator is currently banned from the ${producerSeats}-seat producerCommittee until session #${bannedUntilSession} (history failures=${historyFailures}/${historyLength}, ban length=${banSessions} sessions).`,
        remediation: 'Check BABE keystore match against session.nextKeys, system clock NTP drift, and P2P peer count before ban expires.',
      });
    } else if (inCurrentProducer) {
      const severeUnderProd = sessionBlocks >= 160 && authoredBlocks === 0;
      const belowMinProd =
        sessionBlocks >= 160 && productionPct !== null && productionPct < minProductionPct;
      checks.push({
        id: 'producer_committee',
        status: severeUnderProd ? 'FAIL' : belowMinProd ? 'WARN' : 'PASS',
        title: 'Producer Committee & Block Production',
        issueRef: '#4717',
        value: `${authoredBlocks} blks authored (~${expectedBlocks} exp · ${productionPct ?? 0}%)`,
        detail: `Seated in current ${producerSeats}-seat producerCommittee (sessionBlocks=${sessionBlocks}, min required=${minProductionPct}%, past failures=${historyFailures}/${historyLength}${inNextProducer ? ', also seated in next session' : ''}).`,
        remediation:
          severeUnderProd || belowMinProd
            ? `Block production is below the ${minProductionPct}% threshold and risks a ${banSessions}-session producer ban (#4717). Verify BABE keystore, NTP clock sync, and peer connectivity immediately.`
            : undefined,
      });
    } else if (inNextProducer) {
      checks.push({
        id: 'producer_committee',
        status: historyFailures > 0 ? 'WARN' : 'PASS',
        title: 'Producer Committee & Block Production',
        issueRef: '#4717',
        value: `QUEUED for Session #${currentSession + 1} (${producerSeats} seats)`,
        detail: `Not in current session's ${producerSeats}-seat rotation, but selected for next session #${currentSession + 1} (history failures=${historyFailures}/${historyLength}).`,
      });
    } else {
      checks.push({
        id: 'producer_committee',
        status: historyFailures > 0 ? 'WARN' : 'PASS',
        title: 'Producer Committee & Block Production',
        issueRef: '#4717',
        value: `Standby (not in current ${producerSeats}-seat rotation)`,
        detail: `Not selected in current or next ${producerSeats}-seat BABE producer committee (expected across ${sessionValidators.length} validators; history failures=${historyFailures}/${historyLength}).`,
      });
    }

    // 5. Aleph Finality Committee & Network Finality Lag
    checks.push({
      id: 'aleph_finality',
      status: finalityLagBlocks > 20 ? 'WARN' : 'PASS',
      title: 'Aleph Finality Committee & Chain Finality',
      value: `${inAlephCommittee ? 'SEATED' : 'Standby'} (${alephList.length} seats) · lag ${finalityLagBlocks} blks`,
      detail: `Aleph finality committee has ${alephList.length} active seats; chain head #${headBlock.toLocaleString('en-US')}, finalized #${finalizedBlock.toLocaleString('en-US')} (lag=${finalityLagBlocks} blocks).`,
      remediation:
        finalityLagBlocks > 20
          ? 'Network finality lag is elevated (>20 blocks); verify Aleph P2P ports and validator connectivity.'
          : undefined,
    });

    // 6. DA Registry Endpoint & Custody Readiness (#4743)
    if (daCheck.validPublic) {
      checks.push({
        id: 'da_endpoint',
        status: 'PASS',
        title: 'DA Registry Endpoint & Custody Health',
        issueRef: '#4743',
        value: endpointUrl!,
        detail: `Public DA endpoint registered in daRegistry.endpoints. Global DA registry: ${daTotalBlobs.toLocaleString('en-US')} blobs, replicationFactor=${daReplicationFactor}, custodyEnrollment=${daCustodyEnrollment}.`,
      });
    } else {
      checks.push({
        id: 'da_endpoint',
        status: registered || inSessionSet ? 'FAIL' : 'WARN',
        title: 'DA Registry Endpoint & Custody Health',
        issueRef: '#4743',
        value: endpointUrl ? `INVALID (${endpointUrl})` : 'MISSING DA ENDPOINT',
        detail: `${daCheck.issue} Missing or unreachable validator DA endpoints cause insufficient_custody settlement failures for miners (#4743).`,
        remediation: 'Publish a reachable public HTTP/HTTPS DA endpoint via daRegistry.registerEndpoint (e.g. http://<public-ip>:7001) and verify port reachability.',
      });
    }

    const fail = checks.filter((c) => c.status === 'FAIL').length;
    const warn = checks.filter((c) => c.status === 'WARN').length;
    const pass = checks.filter((c) => c.status === 'PASS').length;
    const verdict: ValidatorDiagnosticReport['verdict'] =
      fail > 0 ? 'CRITICAL' : warn > 0 ? 'DEGRADED' : 'HEALTHY';

    const priorityActions = buildPriorityActionsFromChecks(checks, {
      validator_registration: { priority: checks.find((c) => c.id === 'validator_registration')?.status === 'FAIL' ? 'P0' : 'P1' },
      session_keys: { priority: 'P0' },
      validator_stake_penalties: { priority: jailed || blacklisted || (!meetsMinimumStake && registered) ? 'P0' : 'P1' },
      producer_committee: { priority: isProducerBanned ? 'P0' : 'P1' },
      da_endpoint: { priority: registered || inSessionSet ? 'P0' : 'P1' },
      aleph_finality: { priority: 'P2' },
    });

    const aiSummary = `Validator ${address} is ${verdict} at session #${currentSession} (#${headBlock}): inSessionSet=${inSessionSet}, keys=${hasNextKeys ? '3/3' : 'MISSING'}, stake ${totalStakeFlop.toLocaleString('en-US')} FLOP, producer=${isProducerBanned ? `BANNED until #${bannedUntilSession}` : inCurrentProducer ? `${authoredBlocks} blks (${productionPct ?? 0}%)` : 'standby'}, DA=${daCheck.validPublic ? 'VALID' : 'MISSING/INVALID'}.${priorityActions[0] ? ` Top action [${priorityActions[0].priority}]: ${priorityActions[0].title}.` : ''}`;

    const report: ValidatorDiagnosticReport = {
      checkedAt: new Date().toISOString(),
      verdict,
      aiSummary,
      summary: { pass, warn, fail },
      network: {
        headBlock,
        finalizedBlock,
        finalityLagBlocks,
        specVersion,
        feeMultiplier,
        currentSession,
        currentEpoch,
        activeSessionValidatorCount: sessionValidators.length,
        activeValidatorRegistryCount: activeValidators.length,
        minimumValidatorStakeFlop,
        producerSeats,
        sessionBlocks,
        minProductionPct,
        banSessions,
        alephCommitteeSize: alephList.length,
        daTotalBlobs,
        daReplicationFactor,
        daCustodyEnrollment,
      },
      validator: {
        address,
        freeBalanceFlop,
        reservedBalanceFlop,
        registered,
        inActiveValidators,
        inSessionSet,
        sessionDisabled,
        hasNextKeys,
        sessionKeys,
        stake: {
          totalFlop: totalStakeFlop,
          selfFlop: selfStakeFlop,
          delegatedFlop: delegatedStakeFlop,
          sponsoredFlop: sponsoredStakeFlop,
          delegatorCount,
          commission,
          epochJoined,
          performanceScore,
          meetsMinimumStake,
        },
        penalties: {
          jailed,
          jailedRaw: jailedJson,
          blacklisted,
          slashingEventCount,
          lastVerifiedWorkBlock,
        },
        producer: {
          inCurrentCommittee: inCurrentProducer,
          inNextCommittee: inNextProducer,
          authoredBlocks,
          expectedBlocks,
          productionPct,
          historyFailures,
          historyLength,
          bannedUntilSession,
          isBanned: isProducerBanned,
        },
        aleph: {
          inCurrentCommittee: inAlephCommittee,
        },
        da: {
          endpointRawHex,
          endpointUrl,
          endpointValidPublic: daCheck.validPublic,
          endpointIssue: daCheck.issue,
        },
      },
      priorityActions,
      checks,
    };

    setBoundedCache(validatorDiagCache, address, report, 150);
    return report;
  });
}

// ============================================================================
// v4.0.0 Fleet Intelligence: GPU Market Economics, D-0418 Stake Radar, Fleet Watchtower
// ============================================================================

export interface GpuTierEconomics {
  id: 'entry' | 'mid' | 'workstation' | 'highend' | 'datacenter';
  label: string;
  examples: string;
  capMinGnPerSec: number;
  capMaxGnPerSec: number | null;
  totalMiners: number;
  readyMiners: number;
  earningMiners: number;
  medianCapGflops: number;
  minD0418StakeFlop: number;
  medianPeriodGn: number;
  p75PeriodGn: number;
  p90PeriodGn: number;
  medianEstPayoutFlop: number;
  p90EstPayoutFlop: number;
  medianMinEscrowFlop: number | null;
  topDecileMedianEscrowFlop: number | null;
  medianMaxTurns: number | null;
  medianMaxDurationBlocks: number | null;
  medianLatencyMs: number | null;
  dominantModel: string | null;
  dominantModelPct: number | null;
}

export interface ModelMarketEconomics {
  model: string;
  totalMiners: number;
  readyMiners: number;
  earningMiners: number;
  shareOfFleetPct: number;
  medianCapGflops: number;
  medianPeriodGn: number;
  p90PeriodGn: number;
  medianEstPayoutFlop: number;
  p90EstPayoutFlop: number;
  medianMinEscrowFlop: number | null;
  topDecileMedianEscrowFlop: number | null;
  medianLatencyMs: number | null;
}

export interface GpuMarketEconomicsReport {
  checkedAt: string;
  headBlock: number;
  specVersion: number;
  feeMultiplier: number;
  periodIndex: number | null;
  periodPoolFlop: number | null;
  totalPeriodGn: number | null;
  estHoursRemaining: number | null;
  totalDirectoryMiners: number;
  totalReadyMiners: number;
  totalEarningDirectoryMiners: number;
  tiers: GpuTierEconomics[];
  models: ModelMarketEconomics[];
}

export interface StakeRadarEntry {
  address: string;
  model: string | null;
  capGflopsPerSec: number;
  selfStakeFlop: number;
  sponsoredStakeFlop: number;
  effectiveStakeFlop: number;
  requiredStakeFlop: number;
  marginFlop: number;
  recommendedTopUpFlop: number;
  topUpExtrinsicHint: string;
  periodGn: number;
  periodRank: number | null;
  estPayoutFlop: number;
  inspectUrl: string;
}

export interface StakeRadarReport {
  checkedAt: string;
  headBlock: number;
  specVersion: number;
  formula: string;
  scannedMiners: number;
  registeredMiners: number;
  underBondedCount: number;
  zeroMarginCount: number;
  razorThinCount: number;
  atRiskPct: number;
  underBondedMiners: StakeRadarEntry[];
  zeroMarginSample: StakeRadarEntry[];
}

export interface FleetMinerSnapshot {
  address: string;
  verdict: 'HEALTHY' | 'DEGRADED' | 'CRITICAL' | 'ERROR';
  error?: string;
  model: string | null;
  capGflopsPerSec: number;
  leaseDaysRemaining: number | null;
  freeBalanceFlop: number;
  stakeMarginFlop: number | null;
  underBonded: boolean;
  thinStakeMargin: boolean;
  periodGn: number;
  periodRank: number | null;
  estPayoutFlop: number;
  realizedGnPerHour: number | null;
  failedSettles: number;
  totalSettles: number;
  slotChurnPct: number | null;
  activeLiveSlots: number;
  expiredZombies: number;
  peerPercentile: number | null;
  topPriorityAction: PriorityAction | null;
}

export interface FleetAuditReport {
  checkedAt: string;
  aiSummary?: string;
  headBlock: number | null;
  specVersion: number | null;
  feeMultiplier: number | null;
  totalMiners: number;
  healthyCount: number;
  degradedCount: number;
  criticalCount: number;
  errorCount: number;
  underBondedCount: number;
  totalCapGnPerSec: number;
  totalPeriodGn: number;
  totalEstPayoutFlop: number;
  totalFreeBalanceFlop: number;
  totalRealizedGnPerHour: number;
  totalExpiredZombies: number;
  totalFailedSettles: number;
  shareableUrl: string;
  miners: FleetMinerSnapshot[];
}

let gpuMarketCache: { fetchedAt: number; data: GpuMarketEconomicsReport } | null = null;
const GPU_MARKET_TTL_MS = 180_000;

let stakeRadarCache: { fetchedAt: number; data: StakeRadarReport } | null = null;
const STAKE_RADAR_TTL_MS = 300_000;

export function getCachedUnderBondedSet(): Set<string> {
  const out = new Set<string>();
  if (stakeRadarCache && Date.now() - stakeRadarCache.fetchedAt < STAKE_RADAR_TTL_MS * 3) {
    for (const u of stakeRadarCache.data.underBondedMiners) {
      out.add(u.address);
    }
  }
  return out;
}

const fleetAuditCache = new Map<string, { fetchedAt: number; data: FleetAuditReport }>();
const FLEET_CACHE_TTL_MS = 30_000;

const GPU_TIERS: Array<{
  id: GpuTierEconomics['id'];
  label: string;
  examples: string;
  min: number;
  max: number | null;
}> = [
  { id: 'entry', label: 'Entry / Sub-16GB', examples: '1660S, 3060, 4060, T4', min: 1, max: 30_000 },
  { id: 'mid', label: 'Mid / 24GB', examples: '3090, L4, A5000', min: 30_000, max: 95_000 },
  { id: 'workstation', label: 'Workstation / 48GB', examples: 'RTX A6000, 4090, L40S', min: 95_000, max: 180_000 },
  { id: 'highend', label: 'High-End / 80-96GB', examples: 'RTX 5090, PRO 6000, A100', min: 180_000, max: 400_000 },
  { id: 'datacenter', label: 'Datacenter / Multi-GPU', examples: 'H100, H200, B200, 2-8x', min: 400_000, max: null },
];

export async function fetchGpuMarketEconomics(): Promise<GpuMarketEconomicsReport> {
  if (gpuMarketCache && Date.now() - gpuMarketCache.fetchedAt < GPU_MARKET_TTL_MS) {
    return gpuMarketCache.data;
  }
  return singleflight('gpuMarketEconomics', async () => {
    if (gpuMarketCache && Date.now() - gpuMarketCache.fetchedAt < GPU_MARKET_TTL_MS) {
      return gpuMarketCache.data;
    }
    const [conn, dirSnap] = await Promise.all([
      connectApi(10_000),
      fetchFlopmeshDirectory(),
    ]);
    const api = conn.api;
    const [hdr, fmRaw] = await withRpcTimeout(
      Promise.all([
        api.rpc.chain.getHeader(),
        api.query.transactionPayment.nextFeeMultiplier(),
      ]),
      7_000,
      'gpuMarket header'
    );
    const headBlock = hdr.number.toNumber();
    const specVersion = api.runtimeVersion.specVersion.toNumber();
    const feeMultiplier = Number((Number(BigInt(fmRaw.toString())) / 1e18).toFixed(2));
    const brCtx = await withTimeout(fetchBlockRewardsContext(api, headBlock), 8_000, null);
    const brSum = brCtx?.summary ?? null;
    const rankMap = periodCache?.rankByMiner ?? new Map<string, { rank: number; gn: number }>();
    const totalPoolGn = Math.max(1, brSum?.totalPeriodGn ?? periodCache?.totalPeriodGn ?? 1);
    const poolFlop = brSum?.periodPoolFlop ?? 0;

    const estFlop = (gn: number) =>
      poolFlop > 0 && gn > 0 ? Number(((gn / totalPoolGn) * poolFlop).toFixed(2)) : 0;

    const enriched = dirSnap.rows.map((r) => {
      const pInfo = rankMap.get(r.miner);
      return {
        row: r,
        periodGn: pInfo?.gn ?? 0,
      };
    });

    const summarizeGroup = (items: typeof enriched) => {
      const readyMiners = items.filter((x) => x.row.ready && !x.row.gasPaused).length;
      const earning = items.filter((x) => x.periodGn > 0);
      const earningGns = earning.map((x) => x.periodGn).sort((a, b) => a - b);
      const caps = items
        .map((x) => x.row.capGflops)
        .filter((v) => v > 0)
        .sort((a, b) => a - b);
      const escrows = items
        .map((x) => x.row.minEscrowFlop)
        .filter((v): v is number => v !== null && v > 0)
        .sort((a, b) => a - b);
      const p90Threshold = earningGns.length > 0 ? numericPercentile(earningGns, 0.9) : 0;
      const topDecileEscrows = earning
        .filter((x) => x.periodGn >= p90Threshold && x.row.minEscrowFlop !== null && x.row.minEscrowFlop > 0)
        .map((x) => x.row.minEscrowFlop as number)
        .sort((a, b) => a - b);
      const turns = items
        .map((x) => x.row.maxTurns)
        .filter((v): v is number => v !== null && v > 0)
        .sort((a, b) => a - b);
      const durs = items
        .map((x) => (x.row.maxDurationSeconds ? Math.round(x.row.maxDurationSeconds) : null))
        .filter((v): v is number => v !== null && v > 0)
        .sort((a, b) => a - b);
      const lats = items
        .map((x) => x.row.latencyMs)
        .filter((v): v is number => v !== null && v > 0)
        .sort((a, b) => a - b);

      const modelCounts = new Map<string, { label: string; count: number }>();
      let withModel = 0;
      for (const x of items) {
        if (!x.row.model) continue;
        const k = normalizeModelKey(x.row.model);
        if (!k) continue;
        withModel++;
        const cur = modelCounts.get(k);
        if (cur) cur.count++;
        else modelCounts.set(k, { label: x.row.model.replace(/^Qwen\//i, ''), count: 1 });
      }
      let dominantModel: string | null = null;
      let domCnt = 0;
      for (const v of modelCounts.values()) {
        if (v.count > domCnt) {
          domCnt = v.count;
          dominantModel = v.label;
        }
      }
      const medianCapGflops = caps.length > 0 ? Math.round(numericPercentile(caps, 0.5)) : 0;
      const medianPeriodGn = earningGns.length > 0 ? Math.round(numericPercentile(earningGns, 0.5)) : 0;
      const p75PeriodGn = earningGns.length > 0 ? Math.round(numericPercentile(earningGns, 0.75)) : 0;
      const p90PeriodGn = earningGns.length > 0 ? Math.round(numericPercentile(earningGns, 0.9)) : 0;

      return {
        totalMiners: items.length,
        readyMiners,
        earningMiners: earning.length,
        medianCapGflops,
        minD0418StakeFlop: Math.round(10_000 + 0.025 * medianCapGflops),
        medianPeriodGn,
        p75PeriodGn,
        p90PeriodGn,
        medianEstPayoutFlop: estFlop(medianPeriodGn),
        p90EstPayoutFlop: estFlop(p90PeriodGn),
        medianMinEscrowFlop: escrows.length > 0 ? Number(numericPercentile(escrows, 0.5).toFixed(2)) : null,
        topDecileMedianEscrowFlop:
          topDecileEscrows.length > 0 ? Number(numericPercentile(topDecileEscrows, 0.5).toFixed(2)) : null,
        medianMaxTurns: turns.length > 0 ? Math.round(numericPercentile(turns, 0.5)) : null,
        medianMaxDurationBlocks: durs.length > 0 ? Math.round(numericPercentile(durs, 0.5)) : null,
        medianLatencyMs: lats.length > 0 ? Math.round(numericPercentile(lats, 0.5)) : null,
        dominantModel,
        dominantModelPct: withModel > 0 && domCnt > 0 ? Math.round((domCnt / withModel) * 100) : null,
      };
    };

    const tiers: GpuTierEconomics[] = GPU_TIERS.map((t) => {
      const members = enriched.filter((x) => {
        const c = x.row.capGflops;
        if (c < t.min) return false;
        if (t.max !== null && c >= t.max) return false;
        return true;
      });
      return {
        id: t.id,
        label: t.label,
        examples: t.examples,
        capMinGnPerSec: t.min,
        capMaxGnPerSec: t.max,
        ...summarizeGroup(members),
      };
    });

    const byModel = new Map<string, { label: string; items: typeof enriched }>();
    for (const x of enriched) {
      if (!x.row.model) continue;
      const k = normalizeModelKey(x.row.model);
      if (!k) continue;
      const cur = byModel.get(k);
      if (cur) cur.items.push(x);
      else byModel.set(k, { label: x.row.model.replace(/^Qwen\//i, ''), items: [x] });
    }
    const totalDir = Math.max(1, enriched.length);
    const models: ModelMarketEconomics[] = Array.from(byModel.values())
      .filter((g) => g.items.length >= 10)
      .sort((a, b) => b.items.length - a.items.length)
      .slice(0, 10)
      .map((g) => {
        const s = summarizeGroup(g.items);
        return {
          model: g.label,
          totalMiners: s.totalMiners,
          readyMiners: s.readyMiners,
          earningMiners: s.earningMiners,
          shareOfFleetPct: Number(((s.totalMiners / totalDir) * 100).toFixed(1)),
          medianCapGflops: s.medianCapGflops,
          medianPeriodGn: s.medianPeriodGn,
          p90PeriodGn: s.p90PeriodGn,
          medianEstPayoutFlop: s.medianEstPayoutFlop,
          p90EstPayoutFlop: s.p90EstPayoutFlop,
          medianMinEscrowFlop: s.medianMinEscrowFlop,
          topDecileMedianEscrowFlop: s.topDecileMedianEscrowFlop,
          medianLatencyMs: s.medianLatencyMs,
        };
      });

    const report: GpuMarketEconomicsReport = {
      checkedAt: new Date().toISOString(),
      headBlock,
      specVersion,
      feeMultiplier,
      periodIndex: brSum?.periodIndex ?? null,
      periodPoolFlop: brSum?.periodPoolFlop ?? null,
      totalPeriodGn: brSum?.totalPeriodGn ?? null,
      estHoursRemaining: brSum?.estHoursRemaining ?? null,
      totalDirectoryMiners: enriched.length,
      totalReadyMiners: enriched.filter((x) => x.row.ready && !x.row.gasPaused).length,
      totalEarningDirectoryMiners: enriched.filter((x) => x.periodGn > 0).length,
      tiers,
      models,
    };
    gpuMarketCache = { fetchedAt: Date.now(), data: report };
    return report;
  });
}

export async function fetchStakeRadar(): Promise<StakeRadarReport> {
  if (stakeRadarCache && Date.now() - stakeRadarCache.fetchedAt < STAKE_RADAR_TTL_MS) {
    return stakeRadarCache.data;
  }
  return singleflight('stakeRadar', async () => {
    if (stakeRadarCache && Date.now() - stakeRadarCache.fetchedAt < STAKE_RADAR_TTL_MS) {
      return stakeRadarCache.data;
    }
    const [conn, dirSnap] = await Promise.all([
      connectApi(10_000),
      fetchFlopmeshDirectory(),
    ]);
    const api = conn.api;
    const hdr = await withRpcTimeout(api.rpc.chain.getHeader(), 6_000, 'stakeRadar header');
    const headBlock = hdr.number.toNumber();
    const specVersion = api.runtimeVersion.specVersion.toNumber();
    const brCtx = await withTimeout(fetchBlockRewardsContext(api, headBlock), 7_000, null);
    const brSum = brCtx?.summary ?? null;
    const rankMap = periodCache?.rankByMiner ?? new Map<string, { rank: number; gn: number }>();
    const totalPoolGn = Math.max(1, brSum?.totalPeriodGn ?? periodCache?.totalPeriodGn ?? 1);
    const poolFlop = brSum?.periodPoolFlop ?? 0;

    const leaseBlocks = Number(
      api.consts?.hwCalibration?.calibrationLeaseBlocks?.toString?.() ?? '604800'
    );
    const minSelfPlancks = api.consts?.minerStaking?.minMinerSelfStake
      ? BigInt(api.consts.minerStaking.minMinerSelfStake.toString())
      : 10_000n * 1_000_000_000_000_000_000n;
    const stakePerGflop = api.consts?.minerStaking?.capacityStakePerGflop
      ? BigInt(api.consts.minerStaking.capacityStakePerGflop.toString())
      : 33_068_783_068n;
    const revLatency = api.consts?.minerStaking?.revocationLatencyBlocks
      ? BigInt(api.consts.minerStaking.revocationLatencyBlocks.toString())
      : 604_800n;
    const surgePpm = api.consts?.minerStaking?.surgeStakeMultiplierPpm
      ? BigInt(api.consts.minerStaking.surgeStakeMultiplierPpm.toString())
      : 1_250_000n;

    // Scan all directory miners with positive cap (2,200+) in fast batched multi() chunks of 350
    const targets = dirSnap.rows
      .filter((r) => r.capGflops > 0)
      .sort((a, b) => (rankMap.get(b.miner)?.gn ?? 0) - (rankMap.get(a.miner)?.gn ?? 0) || b.capGflops - a.capGflops);

    const selfAll: any[] = [];
    const sponAll: any[] = [];
    const CHUNK = 350;
    try {
      for (let i = 0; i < targets.length; i += CHUNK) {
        const addrs = targets.slice(i, i + CHUNK).map((t) => t.miner);
        const [s1, s2] = await withRpcTimeout(
          Promise.all([
            api.query.minerStaking.miners.multi(addrs),
            api.query.minerStaking.sponsoredStakeByMiner.multi(addrs),
          ]),
          18_000,
          `stakeRadar multi chunk ${i}`
        );
        selfAll.push(...s1);
        sponAll.push(...s2);
      }
    } catch (err) {
      if (stakeRadarCache) return stakeRadarCache.data;
      throw err;
    }

    let registeredMiners = 0;
    const flaggedCandidates: Array<{
      entry: FlopmeshDirectoryEntry;
      selfP: bigint;
      sponP: bigint;
    }> = [];

    for (let i = 0; i < targets.length; i++) {
      const entry = targets[i];
      const mOpt = selfAll[i];
      const spVal = sponAll[i];
      const mJson = mOpt?.isSome ? mOpt.unwrap().toJSON() : null;
      const selfP = mJson?.selfStake != null ? BigInt(String(mJson.selfStake)) : 0n;
      const sponP = spVal != null ? BigInt(spVal.toString()) : 0n;
      if (!mJson && sponP === 0n) continue;
      registeredMiners++;
      const req =
        minSelfPlancks +
        (BigInt(Math.floor(entry.capGflops)) * stakePerGflop * revLatency * surgePpm) / 1_000_000n;
      const marginFlop = Number((selfP + sponP - req) / 10n ** 14n) / 10000;
      if (marginFlop < 2) {
        flaggedCandidates.push({ entry, selfP, sponP });
      }
    }

    // Pass 2: verify exact live on-chain benchmarkBurstCaps for every candidate < 2 FLOP margin -> 0 false positives!
    const capOpts: any[] = [];
    try {
      for (let i = 0; i < flaggedCandidates.length; i += CHUNK) {
        const addrs = flaggedCandidates.slice(i, i + CHUNK).map((c) => c.entry.miner);
        const res = await withRpcTimeout(
          api.query.hwCalibration.benchmarkBurstCaps.multi(addrs),
          18_000,
          `stakeRadar cap verify ${i}`
        );
        capOpts.push(...res);
      }
    } catch (err) {
      if (stakeRadarCache) return stakeRadarCache.data;
      throw err;
    }

    const underBondedMiners: StakeRadarEntry[] = [];
    const zeroMarginAll: StakeRadarEntry[] = [];
    let razorThinCount = 0;

    for (let i = 0; i < flaggedCandidates.length; i++) {
      const { entry, selfP, sponP } = flaggedCandidates[i];
      const capJson = capOpts[i]?.isSome ? capOpts[i].unwrap().toJSON() : null;
      if (!capJson) continue;
      const acceptedAt = Number(capJson.acceptedAt ?? 0);
      if (acceptedAt + leaseBlocks <= headBlock) continue;
      const liveCap = Number(capJson.capGflopsPerSec ?? 0);
      if (liveCap <= 0) continue;

      const reqPlancks =
        minSelfPlancks +
        (BigInt(Math.floor(liveCap)) * stakePerGflop * revLatency * surgePpm) / 1_000_000n;
      const effPlancks = selfP + sponP;
      const marginPlancks = effPlancks - reqPlancks;
      const marginFlop = Number(marginPlancks / 10n ** 14n) / 10000;

      if (marginFlop >= 2) continue;
      if (marginPlancks >= 0n && marginFlop >= 0.05) {
        razorThinCount++;
        continue;
      }

      const selfStakeFlop = Number(formatPlancksFlop(selfP).toFixed(4));
      const sponsoredStakeFlop = Number(formatPlancksFlop(sponP).toFixed(4));
      const effectiveStakeFlop = Number(formatPlancksFlop(effPlancks).toFixed(4));
      const requiredStakeFlop = Number(formatPlancksFlop(reqPlancks).toFixed(4));
      const recommendedTopUpFlop = marginPlancks < 0n ? Math.ceil(Math.abs(marginFlop) + 5) : 5;
      const pInfo = rankMap.get(entry.miner);
      const periodGn = pInfo?.gn ?? 0;
      const item: StakeRadarEntry = {
        address: entry.miner,
        model: entry.model,
        capGflopsPerSec: liveCap,
        selfStakeFlop,
        sponsoredStakeFlop,
        effectiveStakeFlop,
        requiredStakeFlop,
        marginFlop: Number(marginFlop.toFixed(4)),
        recommendedTopUpFlop,
        topUpExtrinsicHint: `minerStaking.topUpSelfStake(${(BigInt(recommendedTopUpFlop) * 1_000_000_000_000_000_000n).toString()})`,
        periodGn,
        periodRank: pInfo?.rank ?? null,
        estPayoutFlop: poolFlop > 0 && periodGn > 0 ? Number(((periodGn / totalPoolGn) * poolFlop).toFixed(2)) : 0,
        inspectUrl: `https://flopdoctor.xyz/?miner=${entry.miner}`,
      };

      if (marginPlancks < 0n) underBondedMiners.push(item);
      else zeroMarginAll.push(item);
    }

    underBondedMiners.sort((a, b) => b.periodGn - a.periodGn || a.marginFlop - b.marginFlop);
    zeroMarginAll.sort((a, b) => b.periodGn - a.periodGn || b.capGflopsPerSec - a.capGflopsPerSec);

    const totalAtRisk = underBondedMiners.length + zeroMarginAll.length + razorThinCount;
    const atRiskPct =
      registeredMiners > 0 ? Number(((totalAtRisk / registeredMiners) * 100).toFixed(1)) : 0;

    const report: StakeRadarReport = {
      checkedAt: new Date().toISOString(),
      headBlock,
      specVersion,
      formula: 'requiredStake = 10,000 FLOP + 0.025 FLOP * capGflopsPerSec (D-0418 / #4782)',
      scannedMiners: targets.length,
      registeredMiners,
      underBondedCount: underBondedMiners.length,
      zeroMarginCount: zeroMarginAll.length,
      razorThinCount,
      atRiskPct,
      underBondedMiners,
      zeroMarginSample: zeroMarginAll.slice(0, 15),
    };
    stakeRadarCache = { fetchedAt: Date.now(), data: report };
    return report;
  });
}

export async function auditMinerFleet(rawAddresses: string[]): Promise<FleetAuditReport> {
  const uniqueAddrs: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawAddresses) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const valid = validateSs58(trimmed);
    if (!seen.has(valid)) {
      seen.add(valid);
      uniqueAddrs.push(valid);
    }
    if (uniqueAddrs.length >= 16) break;
  }
  if (uniqueAddrs.length === 0) {
    throw new Error('At least one valid miner SS58 address is required.');
  }

  const cacheKey = [...uniqueAddrs].sort().join(',');
  const cached = fleetAuditCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < FLEET_CACHE_TTL_MS) {
    return cached.data;
  }

  return singleflight(`fleetAudit:${cacheKey}`, async () => {
    const cachedAgain = fleetAuditCache.get(cacheKey);
    if (cachedAgain && Date.now() - cachedAgain.fetchedAt < FLEET_CACHE_TTL_MS) {
      return cachedAgain.data;
    }

    const results: FleetMinerSnapshot[] = new Array(uniqueAddrs.length);
    let headBlock: number | null = null;
    let specVersion: number | null = null;
    let feeMultiplier: number | null = null;

    // Bounded concurrency of 4 to stay gentle on RPC
    const CONCURRENCY = 4;
    let cursor = 0;
    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, uniqueAddrs.length) }).map(async () => {
        while (cursor < uniqueAddrs.length) {
          const idx = cursor++;
          const addr = uniqueAddrs[idx];
          try {
            const rep = await diagnoseMiner(addr);
            if (headBlock === null) {
              headBlock = rep.network.headBlock;
              specVersion = rep.network.specVersion;
              feeMultiplier = rep.network.feeMultiplier;
            }
            results[idx] = {
              address: addr,
              verdict: rep.verdict,
              model: rep.miner.directoryProfile?.model ?? null,
              capGflopsPerSec:
                rep.miner.gpuProbe?.effectiveCapGnPerSec ??
                rep.miner.calibration.capGflopsPerSec ??
                0,
              leaseDaysRemaining: rep.miner.calibration.estDaysRemaining ?? null,
              freeBalanceFlop: rep.miner.freeBalanceFlop,
              stakeMarginFlop: rep.miner.capacityStake?.registered
                ? rep.miner.capacityStake.marginFlop
                : null,
              underBonded: Boolean(rep.miner.capacityStake?.underBonded),
              thinStakeMargin: Boolean(rep.miner.capacityStake?.thinMargin),
              periodGn: rep.miner.blockRewards?.creditedGn ?? 0,
              periodRank: rep.miner.blockRewards?.rank ?? null,
              estPayoutFlop: rep.miner.blockRewards?.estPayoutFlop ?? 0,
              realizedGnPerHour: rep.miner.recentSettleHealth?.realizedGnPerHour ?? null,
              failedSettles: rep.miner.recentSettleHealth?.failedSettles ?? 0,
              totalSettles: rep.miner.recentSettleHealth?.totalSettles ?? 0,
              slotChurnPct: rep.miner.recentSettleHealth?.slotChurnPct ?? null,
              activeLiveSlots: rep.miner.reservations.activeLive,
              expiredZombies: rep.miner.reservations.expiredZombies,
              peerPercentile: rep.miner.peerBenchmark?.yourPercentileInClass ?? null,
              topPriorityAction: rep.priorityActions?.[0] ?? null,
            };
          } catch (err: unknown) {
            results[idx] = {
              address: addr,
              verdict: 'ERROR',
              error: err instanceof Error ? err.message : 'Scan failed',
              model: null,
              capGflopsPerSec: 0,
              leaseDaysRemaining: null,
              freeBalanceFlop: 0,
              stakeMarginFlop: null,
              underBonded: false,
              thinStakeMargin: false,
              periodGn: 0,
              periodRank: null,
              estPayoutFlop: 0,
              realizedGnPerHour: null,
              failedSettles: 0,
              totalSettles: 0,
              slotChurnPct: null,
              activeLiveSlots: 0,
              expiredZombies: 0,
              peerPercentile: null,
              topPriorityAction: null,
            };
          }
        }
      })
    );

    const healthyCount = results.filter((r) => r.verdict === 'HEALTHY').length;
    const degradedCount = results.filter((r) => r.verdict === 'DEGRADED').length;
    const criticalCount = results.filter((r) => r.verdict === 'CRITICAL').length;
    const errorCount = results.filter((r) => r.verdict === 'ERROR').length;
    const underBondedCount = results.filter((r) => r.underBonded).length;
    const totalCapGnPerSec = results.reduce((s, r) => s + r.capGflopsPerSec, 0);
    const totalPeriodGn = results.reduce((s, r) => s + r.periodGn, 0);
    const totalEstPayoutFlop = Number(results.reduce((s, r) => s + r.estPayoutFlop, 0).toFixed(2));
    const totalFreeBalanceFlop = Number(results.reduce((s, r) => s + r.freeBalanceFlop, 0).toFixed(2));
    const totalRealizedGnPerHour = results.reduce((s, r) => s + (r.realizedGnPerHour ?? 0), 0);
    const totalExpiredZombies = results.reduce((s, r) => s + r.expiredZombies, 0);
    const totalFailedSettles = results.reduce((s, r) => s + r.failedSettles, 0);

    const report: FleetAuditReport = {
      checkedAt: new Date().toISOString(),
      aiSummary: `Fleet of ${results.length} miners: ${healthyCount} healthy, ${degradedCount} degraded, ${criticalCount} critical (${underBondedCount} under-bonded #4782). Combined Period ${(totalPeriodGn / 1e9).toFixed(2)}B G_n (~${totalEstPayoutFlop} FLOP), total cap ${totalCapGnPerSec.toLocaleString('en-US')} G_n/s, ops reserve ${totalFreeBalanceFlop} FLOP.`,
      headBlock,
      specVersion,
      feeMultiplier,
      totalMiners: results.length,
      healthyCount,
      degradedCount,
      criticalCount,
      errorCount,
      underBondedCount,
      totalCapGnPerSec,
      totalPeriodGn,
      totalEstPayoutFlop,
      totalFreeBalanceFlop,
      totalRealizedGnPerHour,
      totalExpiredZombies,
      totalFailedSettles,
      shareableUrl: `https://flopdoctor.xyz/?fleet=${uniqueAddrs.join(',')}`,
      miners: results,
    };
    setBoundedCache(fleetAuditCache, cacheKey, report, 80);
    return report;
  });
}

// ============================================================================
// Live Single-Channel On-Chain Inspector (GET /api/v1/channel/<0x...>)
// Decodes computeChannel.channels(id), #4784 post-deadline timeout-only rule,
// #4786 0.01 FLOP existential deposit self-rescue math, D-0542 0-work drop
// eligibility, and #4782 miner D-0418 stake status in 1 call.
// ============================================================================

export interface ChannelInspectionReport {
  checkedAt: string;
  found: boolean;
  channelId: string;
  verdict:
    | 'NOT_FOUND'
    | 'CLOSED'
    | 'ACTIVE_HEALTHY'
    | 'ACTION_REQUIRED_AGENT'
    | 'ACTION_REQUIRED_MINER'
    | 'BLOCKED_NEEDS_RESCUE';
  aiSummary: string;
  network: {
    headBlock: number;
    specVersion: number;
    feeMultiplier: number;
    avgBlockTimeMs: number;
  };
  channel: {
    state: string;
    agent: string;
    miner: string;
    escrowFlop: number;
    openedAt: number;
    lastAttestedAt: number;
    maxDurationBlocks: number;
    maxTurns: number;
    deadlineBlock: number;
    blocksDelta: number;
    estMinutesDelta: number;
    pastDeadline: boolean;
    lockedComputeConsumed: number;
    isZeroWork: boolean;
    precision: string | null;
    modelHash: string | null;
  } | null;
  economics: {
    maxGnByEscrow: number;
    safeTargetGn: number;
    estMinerPayoutFlop: number;
    estTimeoutFeeFlop: number | null;
    estTipFlop: number;
    estTotalReclaimFeeFlop: number | null;
    netProfitFlop: number | null;
    agentFreeBalanceFlop: number | null;
    agentSpendableFlop: number | null;
    canAgentSelfRescueNow: boolean;
    maxGasMultiplierForSelfRescue: number | null;
    breakEvenGasMultiplier: number | null;
    needsPermissionlessRescue: boolean;
  } | null;
  minerHealth: {
    underBonded4782: boolean;
    stakeMarginFlop: number | null;
    capGflopsPerSec: number | null;
    canDropZeroWorkD0542: boolean;
    dropHint: string | null;
  } | null;
  recommendedAction: {
    who: 'none' | 'agent' | 'miner' | 'anyone_permissionless';
    action: string;
    extrinsicHint: string | null;
    issueRefs: string[];
  };
  links: {
    minerDoctorUrl: string | null;
    agentRescueUrl: string | null;
  };
}

const CHANNEL_ID_REGEX = /^0x[0-9a-fA-F]{64}$/;
const EXISTENTIAL_DEPOSIT_FLOP = 0.01;
const channelInspectCache = new Map<string, { fetchedAt: number; data: ChannelInspectionReport }>();

export function isValidChannelId(id: string): boolean {
  return CHANNEL_ID_REGEX.test((id || '').trim());
}

export async function inspectChannel(rawChannelId: string): Promise<ChannelInspectionReport> {
  const channelId = (rawChannelId || '').trim().toLowerCase();
  if (!CHANNEL_ID_REGEX.test(channelId)) {
    throw new Error('Invalid channelId: expected 0x followed by 64 hex characters.');
  }

  const cached = channelInspectCache.get(channelId);
  if (cached && Date.now() - cached.fetchedAt < 15_000) {
    return cached.data;
  }

  return singleflight(`channel:${channelId}`, async () => {
    const again = channelInspectCache.get(channelId);
    if (again && Date.now() - again.fetchedAt < 15_000) return again.data;

    let conn = await connectApi(10_000);
    let api = conn.api;

    let header: any;
    let multRaw: any;
    let optCh: any;
    try {
      [header, multRaw, optCh] = await withRpcTimeout(
        Promise.all([
          api.rpc.chain.getHeader(),
          api.query.transactionPayment.nextFeeMultiplier(),
          api.query.computeChannel.channels(channelId),
        ]),
        9_500,
        'inspectChannel core query'
      );
    } catch (err) {
      if (isTransientWsError(err)) {
        resetSharedApi(isRateLimitRpcError(err));
        conn = await connectApi(10_000);
        api = conn.api;
        [header, multRaw, optCh] = await withRpcTimeout(
          Promise.all([
            api.rpc.chain.getHeader(),
            api.query.transactionPayment.nextFeeMultiplier(),
            api.query.computeChannel.channels(channelId),
          ]),
          9_500,
          'inspectChannel retry query'
        );
      } else {
        throw err;
      }
    }

    const headBlock = header.number.toNumber();
    const specVersion = api.runtimeVersion.specVersion.toNumber();
    const feeMultiplier = Number((Number(BigInt(multRaw.toString())) / 1e18).toFixed(2));
    const avgBlockTimeMs = await fetchLiveBlockCadence(api, headBlock);

    if (!(optCh as any)?.isSome) {
      const notFound: ChannelInspectionReport = {
        checkedAt: new Date().toISOString(),
        found: false,
        channelId,
        verdict: 'NOT_FOUND',
        aiSummary: `Channel ${channelId} not found in live computeChannel.channels storage at block #${headBlock}.`,
        network: { headBlock, specVersion, feeMultiplier, avgBlockTimeMs },
        channel: null,
        economics: null,
        minerHealth: null,
        recommendedAction: {
          who: 'none',
          action: 'Verify the 32-byte 0x channel ID (64 hex chars) or confirm the openChannel extrinsic finalized.',
          extrinsicHint: null,
          issueRefs: [],
        },
        links: { minerDoctorUrl: null, agentRescueUrl: null },
      };
      setBoundedCache(channelInspectCache, channelId, notFound, 150);
      return notFound;
    }

    const ch = (optCh as any).unwrap().toJSON() as Record<string, any>;
    const agent = String(ch?.agent ?? '');
    const miner = String(ch?.miner ?? '');
    const stObj = ch?.state ?? {};
    const stateKey = typeof stObj === 'string' ? stObj : Object.keys(stObj)[0] || 'unknown';
    const isClosed = /^closed$/i.test(stateKey);
    const escrowFlop = Number(formatPlancksFlop(String(ch?.escrow ?? '0')).toFixed(4));
    const openedAt = Number(ch?.openedAt ?? ch?.opened_at ?? 0);
    const lastAttestedAt = Number(ch?.lastAttestedAt ?? ch?.last_attested_at ?? openedAt);
    const maxDurationBlocks = Number(ch?.sla?.maxDuration ?? ch?.sla?.max_duration ?? 1200);
    const maxTurns = Number(ch?.sla?.maxTurns ?? ch?.sla?.max_turns ?? 0);
    const lockedComputeConsumed = Number(ch?.lockedComputeConsumed ?? ch?.locked_compute_consumed ?? 0);
    const isZeroWork = lockedComputeConsumed === 0;
    const precision = ch?.precision ? String(ch.precision) : null;
    const modelHash = ch?.modelHash ? String(ch.modelHash) : null;

    let deadlineBlock = openedAt + maxDurationBlocks;
    let rescueCallName: 'expireForceOpen' | 'timeout' | 'finalize' | null = null;
    let txCall: any = null;
    let extrinsicHint: string | null = null;

    if (stObj.pendingAck || stObj.pending_ack) {
      deadlineBlock = Number(
        stObj.pendingAck?.ackDeadline ?? stObj.pending_ack?.ack_deadline ?? openedAt + 120
      );
      rescueCallName = 'expireForceOpen';
      txCall = api.tx.computeChannel.expireForceOpen?.(channelId) ?? null;
      extrinsicHint = `computeChannel.expireForceOpen("${channelId}")`;
    } else if ('open' in stObj || /^open$/i.test(stateKey)) {
      deadlineBlock = openedAt + maxDurationBlocks;
      rescueCallName = 'timeout';
      txCall = api.tx.computeChannel.timeout?.(channelId) ?? null;
      extrinsicHint = `computeChannel.timeout("${channelId}")`;
    } else if (stObj.settling) {
      const dl = Number(
        stObj.settling?.challengeDeadline ??
          stObj.settling?.challenge_deadline ??
          stObj.settling?.settleAt ??
          0
      );
      if (dl > 0) deadlineBlock = dl;
      rescueCallName = 'finalize';
      txCall = api.tx.computeChannel.finalize?.(channelId) ?? null;
      extrinsicHint = `computeChannel.finalize("${channelId}")`;
    }

    const blocksDelta = deadlineBlock - headBlock;
    const pastDeadline = !isClosed && headBlock > deadlineBlock;
    const estMinutesDelta = Number(((blocksDelta * (avgBlockTimeMs / 1000)) / 60).toFixed(1));

    const [agentAccRaw, minerStakeRaw, minerSponRaw, minerCapRaw, payInfo] = await Promise.all([
      agent ? api.query.system.account(agent).catch(() => null) : Promise.resolve(null),
      miner ? api.query.minerStaking?.miners?.(miner).catch(() => null) : Promise.resolve(null),
      miner ? api.query.minerStaking?.totalSponsored?.(miner).catch(() => null) : Promise.resolve(null),
      miner ? api.query.flopPoui?.benchmarkBurstCaps?.(miner).catch(() => null) : Promise.resolve(null),
      !isClosed && txCall && agent ? txCall.paymentInfo(agent).catch(() => null) : Promise.resolve(null),
    ]);

    const agentFreeBalanceFlop = agentAccRaw
      ? Number(formatPlancksFlop(String((agentAccRaw as any).toJSON()?.data?.free ?? '0')).toFixed(4))
      : null;
    const agentSpendableFlop =
      agentFreeBalanceFlop !== null
        ? Number(Math.max(0, agentFreeBalanceFlop - EXISTENTIAL_DEPOSIT_FLOP).toFixed(4))
        : null;

    const estTipFlop = recommendedTipForMultiplier(feeMultiplier);
    const estTimeoutFeeFlop = payInfo
      ? Number(formatPlancksFlop(payInfo.partialFee.toString()).toFixed(4))
      : !isClosed
        ? Number((0.0136 * feeMultiplier).toFixed(4))
        : null;
    const estTotalReclaimFeeFlop =
      estTimeoutFeeFlop !== null ? Number((estTimeoutFeeFlop + estTipFlop).toFixed(4)) : null;
    const netProfitFlop =
      estTotalReclaimFeeFlop !== null ? Number((escrowFlop - estTotalReclaimFeeFlop).toFixed(4)) : null;

    const baseFeeAt1x =
      estTimeoutFeeFlop !== null && feeMultiplier > 0 ? estTimeoutFeeFlop / feeMultiplier : 0.0136;
    const breakEvenGasMultiplier =
      !isClosed && baseFeeAt1x > 0
        ? Math.max(1, Math.floor(((escrowFlop - estTipFlop - 0.05) / baseFeeAt1x) * 10) / 10)
        : null;
    const maxGasMultiplierForSelfRescue =
      !isClosed && agentSpendableFlop !== null && baseFeeAt1x > 0
        ? Math.max(1, Math.floor(((agentSpendableFlop - estTipFlop) / baseFeeAt1x) * 10) / 10)
        : null;

    const canAgentSelfRescueNow =
      pastDeadline &&
      agentSpendableFlop !== null &&
      estTotalReclaimFeeFlop !== null &&
      agentSpendableFlop >= estTotalReclaimFeeFlop;
    const needsPermissionlessRescue =
      pastDeadline &&
      !canAgentSelfRescueNow &&
      estTotalReclaimFeeFlop !== null &&
      escrowFlop > 0;

    // Decode miner D-0418 stake margin (#4782)
    let capGflopsPerSec: number | null = null;
    let underBonded4782 = false;
    let stakeMarginFlop: number | null = null;
    if (minerCapRaw && (minerCapRaw as any).isSome) {
      const cJson = (minerCapRaw as any).unwrap().toJSON() as Record<string, any>;
      capGflopsPerSec = Number(cJson?.capGflopsPerSec ?? cJson?.cap_gflops_per_sec ?? 0);
    }
    if (minerStakeRaw && (minerStakeRaw as any).isSome && capGflopsPerSec !== null && capGflopsPerSec > 0) {
      const msJson = (minerStakeRaw as any).unwrap().toJSON() as Record<string, any>;
      const selfPlancks = msJson?.selfStake != null ? BigInt(String(msJson.selfStake)) : 0n;
      const sponPlancks = minerSponRaw != null ? BigInt(String(minerSponRaw.toString())) : 0n;
      const minSelfPlancks = api.consts?.minerStaking?.minMinerSelfStake
        ? BigInt(api.consts.minerStaking.minMinerSelfStake.toString())
        : 10_000n * 10n ** 18n;
      const capComponentPlancks = (BigInt(Math.round(capGflopsPerSec)) * 25_000_000_000_000_000n);
      const requiredPlancks = minSelfPlancks + capComponentPlancks;
      const marginPlancks = selfPlancks + sponPlancks - requiredPlancks;
      stakeMarginFlop = Number(formatPlancksFlop(marginPlancks).toFixed(4));
      underBonded4782 = marginPlancks < 0n;
    }

    const idleAgeBlocks = Math.max(0, headBlock - openedAt);
    const canDropZeroWorkD0542 =
      !isClosed && ('open' in stObj || /^open$/i.test(stateKey)) && !pastDeadline && isZeroWork && idleAgeBlocks >= 150;
    const dropHint = canDropZeroWorkD0542
      ? `computeChannel.dropCapacityReservation("${channelId}")`
      : null;

    const issueRefs: string[] = [];
    let verdict: ChannelInspectionReport['verdict'] = 'ACTIVE_HEALTHY';
    let who: ChannelInspectionReport['recommendedAction']['who'] = 'none';
    let actionText = 'Channel is active and healthy.';
    let finalHint: string | null = null;

    if (isClosed) {
      verdict = 'CLOSED';
      actionText = 'Channel is already Closed on-chain; no further action needed.';
    } else if (pastDeadline) {
      issueRefs.push('#4784');
      if (netProfitFlop !== null && netProfitFlop <= 0.05) {
        issueRefs.push('#4452');
      }
      if (needsPermissionlessRescue) {
        verdict = 'BLOCKED_NEEDS_RESCUE';
        who = 'anyone_permissionless';
        issueRefs.push('#4786', '#4707');
        actionText = `Past deadline by ${Math.abs(blocksDelta)} blks (only ${rescueCallName}() can release escrow; cooperative settle is refused #4784). Agent spendable balance (${agentSpendableFlop} FLOP after 0.01 ED) is below ~${estTotalReclaimFeeFlop} FLOP reclaim cost. Either wait for gas <= ${maxGasMultiplierForSelfRescue ?? '?'}x or ask a 3rd party to submit permissionless ${extrinsicHint}.`;
        finalHint = extrinsicHint;
      } else if (netProfitFlop !== null && netProfitFlop <= 0.05) {
        verdict = 'ACTION_REQUIRED_AGENT';
        who = 'agent';
        actionText = `Past deadline by ${Math.abs(blocksDelta)} blks, but reclaiming ${escrowFlop} FLOP costs ~${estTotalReclaimFeeFlop} FLOP at ${feeMultiplier}x gas (net ${netProfitFlop} FLOP). Wait for gas <= ${breakEvenGasMultiplier ?? '?'}x (#4452) before submitting ${extrinsicHint}.`;
        finalHint = extrinsicHint;
      } else {
        verdict = 'ACTION_REQUIRED_AGENT';
        who = 'agent';
        actionText = `Past deadline by ${Math.abs(blocksDelta)} blks (cooperative settle no longer accepted #4784). Profitable to reclaim now (+${netProfitFlop} FLOP net): submit ${extrinsicHint} with tip +${estTipFlop} FLOP.`;
        finalHint = extrinsicHint;
      }
    } else if (underBonded4782) {
      verdict = 'ACTION_REQUIRED_MINER';
      who = 'miner';
      issueRefs.push('#4782');
      actionText = `Miner ${miner} is UNDER-BONDED under D-0418 (${stakeMarginFlop} FLOP margin). Cooperative settle on this channel will revert with MinerUnderCapacityBonded until miner tops up self-stake.`;
    } else if (canDropZeroWorkD0542) {
      verdict = 'ACTION_REQUIRED_MINER';
      who = 'miner';
      issueRefs.push('D-0542');
      actionText = `Open channel has 0 locked work after ${idleAgeBlocks} blks (${estMinutesDelta}m left until deadline). Miner can free this slot cleanly via ${dropHint} (returns 100% escrow to agent).`;
      finalHint = dropHint;
    } else {
      actionText = `Channel is ${stateKey} (${blocksDelta} blks / ~${estMinutesDelta}m left, escrow ${escrowFlop} FLOP, consumed ${lockedComputeConsumed.toLocaleString('en-US')} G_n). Close cooperatively before block #${deadlineBlock} (#4784).`;
    }

    const aiSummary = isClosed
      ? `Channel ${channelId.slice(0, 14)}... is CLOSED (escrow ${escrowFlop} FLOP, miner ${miner.slice(0, 10)}..., agent ${agent.slice(0, 10)}...).`
      : `Channel ${channelId.slice(0, 14)}... [${verdict}] state=${stateKey}, escrow=${escrowFlop} FLOP, consumed=${lockedComputeConsumed} G_n, ${pastDeadline ? `EXPIRED by ${Math.abs(blocksDelta)} blks` : `${blocksDelta} blks (~${estMinutesDelta}m) left`}. ${actionText}`;

    const report: ChannelInspectionReport = {
      checkedAt: new Date().toISOString(),
      found: true,
      channelId,
      verdict,
      aiSummary,
      network: { headBlock, specVersion, feeMultiplier, avgBlockTimeMs },
      channel: {
        state: stateKey,
        agent,
        miner,
        escrowFlop,
        openedAt,
        lastAttestedAt,
        maxDurationBlocks,
        maxTurns,
        deadlineBlock,
        blocksDelta,
        estMinutesDelta,
        pastDeadline,
        lockedComputeConsumed,
        isZeroWork,
        precision,
        modelHash,
      },
      economics: {
        maxGnByEscrow: Math.floor(escrowFlop / 2e-8),
        safeTargetGn: Math.floor((escrowFlop / 2e-8) * 0.95),
        estMinerPayoutFlop: Number((escrowFlop * 0.85).toFixed(4)),
        estTimeoutFeeFlop,
        estTipFlop,
        estTotalReclaimFeeFlop,
        netProfitFlop,
        agentFreeBalanceFlop,
        agentSpendableFlop,
        canAgentSelfRescueNow,
        maxGasMultiplierForSelfRescue,
        breakEvenGasMultiplier,
        needsPermissionlessRescue,
      },
      minerHealth: {
        underBonded4782,
        stakeMarginFlop,
        capGflopsPerSec,
        canDropZeroWorkD0542,
        dropHint,
      },
      recommendedAction: {
        who,
        action: actionText,
        extrinsicHint: finalHint,
        issueRefs,
      },
      links: {
        minerDoctorUrl: miner ? `https://flopdoctor.xyz/?miner=${miner}` : null,
        agentRescueUrl: agent ? `https://flopdoctor.xyz/?tab=agent&agent=${agent}&channels=${channelId}` : null,
      },
    };

    setBoundedCache(channelInspectCache, channelId, report, 150);
    return report;
  });
}
