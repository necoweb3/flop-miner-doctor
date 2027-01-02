import {
  fetchLiveTipOracle,
  fetchNetworkIncidents,
  fetchNetworkOracle,
} from './flop-oracle';
import {
  fetchGpuMarketEconomics,
  fetchStakeRadar,
  singleflight,
  withTimeout,
} from './flop-rpc';
import { readLocalMinuteHistory } from './flop-persistent';

const RAW_HISTORY_URL =
  'https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/telemetry-data/history.jsonl';

export interface HistoryPoint {
  ts: string;
  head: number;
  specVersion: number;
  feeMultiplier: number;
  avgBlockTimeMs: number | null;
  tps: number | null;
  faucetBalanceFlop: number | null;
  faucetStatus: string | null;
  faucetQueueWaiting: number | null;
  mempoolPending: number | null;
  mempoolStatus: string | null;
  openTipFlop: number | null;
  settleTipFlop: number | null;
  forceOpenSharePct: number | null;
  activeEarningMiners: number | null;
  periodIndex: number | null;
  underBondedCount: number | null;
  zeroMarginCount: number | null;
  a6000MedianGn: number | null;
  a6000P90Gn: number | null;
  healthScore: number | null;
  overallStatus: 'OPERATIONAL' | 'DEGRADED' | 'INCIDENT' | null;
}

export interface NetworkHistoryStats {
  pointCount: number;
  historicalCount: number;
  localMinuteCount: number;
  spanHours: number;
  gasMin: number | null;
  gasMax: number | null;
  gasAvg: number | null;
  pctTimeUnder25x: number | null;
  pctTimeUnder50x: number | null;
  bestGasDipAt: string | null;
  bestGasDipMultiplier: number | null;
  faucetStartFlop: number | null;
  faucetLatestFlop: number | null;
  faucetDrainPerHourFlop: number | null;
  estFaucetDaysRemaining: number | null;
  mempoolPeak: number | null;
  underBondedDelta: number | null;
  zeroMarginDelta: number | null;
  earningMinersDelta: number | null;
  a6000P90DeltaGn: number | null;
  healthScoreMin: number | null;
  healthScoreMax: number | null;
  healthScoreLatest: number | null;
}

export interface NetworkHistoryReport {
  checkedAt: string;
  windowHours: number;
  source: {
    archiveUrl: string;
    archiveAvailable: boolean;
    cadence: string;
    retentionPoints: number;
  };
  aiSummary: string;
  stats: NetworkHistoryStats;
  latest: HistoryPoint;
  points: HistoryPoint[];
}

let rawHistoryCache: { fetchedAt: number; available: boolean; points: HistoryPoint[] } | null = null;
const historyReportCache = new Map<number, { fetchedAt: number; data: NetworkHistoryReport }>();

function parseJsonlHistory(raw: string): HistoryPoint[] {
  const out: HistoryPoint[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed) as Partial<HistoryPoint>;
      if (typeof obj.ts !== 'string' || typeof obj.head !== 'number') continue;
      out.push({
        ts: obj.ts,
        head: obj.head,
        specVersion: typeof obj.specVersion === 'number' ? obj.specVersion : 0,
        feeMultiplier: typeof obj.feeMultiplier === 'number' ? obj.feeMultiplier : 1,
        avgBlockTimeMs: typeof obj.avgBlockTimeMs === 'number' ? obj.avgBlockTimeMs : null,
        tps: typeof obj.tps === 'number' ? obj.tps : null,
        faucetBalanceFlop: typeof obj.faucetBalanceFlop === 'number' ? obj.faucetBalanceFlop : null,
        faucetStatus: typeof obj.faucetStatus === 'string' ? obj.faucetStatus : null,
        faucetQueueWaiting: typeof obj.faucetQueueWaiting === 'number' ? obj.faucetQueueWaiting : null,
        mempoolPending: typeof obj.mempoolPending === 'number' ? obj.mempoolPending : null,
        mempoolStatus: typeof obj.mempoolStatus === 'string' ? obj.mempoolStatus : null,
        openTipFlop: typeof obj.openTipFlop === 'number' ? obj.openTipFlop : null,
        settleTipFlop: typeof obj.settleTipFlop === 'number' ? obj.settleTipFlop : null,
        forceOpenSharePct: typeof obj.forceOpenSharePct === 'number' ? obj.forceOpenSharePct : null,
        activeEarningMiners: typeof obj.activeEarningMiners === 'number' ? obj.activeEarningMiners : null,
        periodIndex: typeof obj.periodIndex === 'number' ? obj.periodIndex : null,
        underBondedCount: typeof obj.underBondedCount === 'number' ? obj.underBondedCount : null,
        zeroMarginCount: typeof obj.zeroMarginCount === 'number' ? obj.zeroMarginCount : null,
        a6000MedianGn: typeof obj.a6000MedianGn === 'number' ? obj.a6000MedianGn : null,
        a6000P90Gn: typeof obj.a6000P90Gn === 'number' ? obj.a6000P90Gn : null,
        healthScore: typeof obj.healthScore === 'number' ? obj.healthScore : null,
        overallStatus:
          obj.overallStatus === 'OPERATIONAL' ||
          obj.overallStatus === 'DEGRADED' ||
          obj.overallStatus === 'INCIDENT'
            ? obj.overallStatus
            : null,
      });
    } catch {
      // skip malformed line
    }
  }
  out.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  return out;
}

async function fetchArchivedHistory(): Promise<{ available: boolean; points: HistoryPoint[] }> {
  if (rawHistoryCache && Date.now() - rawHistoryCache.fetchedAt < 120_000) {
    return { available: rawHistoryCache.available, points: rawHistoryCache.points };
  }
  return singleflight('history:raw-archive', async () => {
    if (rawHistoryCache && Date.now() - rawHistoryCache.fetchedAt < 120_000) {
      return { available: rawHistoryCache.available, points: rawHistoryCache.points };
    }
    try {
      const res = await fetch(RAW_HISTORY_URL, {
        signal: AbortSignal.timeout(5_000),
        headers: { accept: 'text/plain', 'cache-control': 'no-cache' },
      });
      if (!res.ok) {
        rawHistoryCache = { fetchedAt: Date.now(), available: false, points: [] };
        return { available: false, points: [] };
      }
      const text = await res.text();
      const points = parseJsonlHistory(text);
      rawHistoryCache = { fetchedAt: Date.now(), available: points.length > 0, points };
      return { available: points.length > 0, points };
    } catch {
      return { available: rawHistoryCache?.available ?? false, points: rawHistoryCache?.points ?? [] };
    }
  });
}

async function buildLiveSnapshotPoint(): Promise<HistoryPoint> {
  const [oracle, incidents, tips, stakeRadar, market] = await Promise.all([
    fetchNetworkOracle(),
    withTimeout(fetchNetworkIncidents(), 6_000, null),
    withTimeout(fetchLiveTipOracle(6), 5_000, null),
    withTimeout(fetchStakeRadar(), 4_500, null),
    withTimeout(fetchGpuMarketEconomics(), 4_500, null),
  ]);
  const a6000Tier = market?.tiers?.find((t) => t.id === 'workstation') ?? null;
  return {
    ts: new Date().toISOString(),
    head: oracle.chain.head,
    specVersion: oracle.chain.specVersion,
    feeMultiplier: oracle.gas.feeMultiplier,
    avgBlockTimeMs: oracle.chain.avgBlockTimeMs,
    tps: oracle.chain.tps,
    faucetBalanceFlop: oracle.faucet?.walletBalanceFlop ?? null,
    faucetStatus: oracle.faucet?.status ?? null,
    faucetQueueWaiting: oracle.faucet?.agentQueueWaiting ?? null,
    mempoolPending: tips?.mempool?.pendingCount ?? oracle.mempool?.pendingCount ?? null,
    mempoolStatus: tips?.mempool?.status ?? oracle.mempool?.status ?? null,
    openTipFlop: tips?.recommendedTipsFlop?.openChannel ?? oracle.liveTips?.recommendedOpenTipFlop ?? null,
    settleTipFlop: tips?.recommendedTipsFlop?.settle ?? oracle.liveTips?.recommendedSettleTipFlop ?? null,
    forceOpenSharePct: tips?.openRouteTelemetry?.forceOpenSharePct ?? oracle.liveTips?.forceOpenSharePct ?? null,
    activeEarningMiners: oracle.period?.activeEarningMiners ?? null,
    periodIndex: oracle.period?.periodIndex ?? null,
    underBondedCount: stakeRadar?.underBondedCount ?? null,
    zeroMarginCount: stakeRadar?.zeroMarginCount ?? null,
    a6000MedianGn: a6000Tier?.medianPeriodGn ?? null,
    a6000P90Gn: a6000Tier?.p90PeriodGn ?? null,
    healthScore: incidents?.healthScore?.score ?? null,
    overallStatus: incidents?.overallStatus ?? null,
  };
}

function computeHistoryStats(
  points: HistoryPoint[],
  historicalCount: number,
  localMinuteCount = 0
): NetworkHistoryStats {
  const first = points[0];
  const latest = points[points.length - 1];
  const firstMs = first ? Date.parse(first.ts) : Date.now();
  const latestMs = latest ? Date.parse(latest.ts) : Date.now();
  const spanHours = Number(Math.max(0, (latestMs - firstMs) / 3_600_000).toFixed(2));

  const gasVals = points.map((p) => p.feeMultiplier).filter((v) => Number.isFinite(v));
  const gasMin = gasVals.length > 0 ? Math.min(...gasVals) : null;
  const gasMax = gasVals.length > 0 ? Math.max(...gasVals) : null;
  const gasAvg =
    gasVals.length > 0
      ? Number((gasVals.reduce((a, b) => a + b, 0) / gasVals.length).toFixed(2))
      : null;
  const pctTimeUnder25x =
    gasVals.length > 0
      ? Number(((gasVals.filter((v) => v <= 25).length / gasVals.length) * 100).toFixed(1))
      : null;
  const pctTimeUnder50x =
    gasVals.length > 0
      ? Number(((gasVals.filter((v) => v <= 50).length / gasVals.length) * 100).toFixed(1))
      : null;

  let bestGasDipAt: string | null = null;
  let bestGasDipMultiplier: number | null = null;
  for (const p of points) {
    if (bestGasDipMultiplier === null || p.feeMultiplier < bestGasDipMultiplier) {
      bestGasDipMultiplier = p.feeMultiplier;
      bestGasDipAt = p.ts;
    }
  }

  const faucetPts = points.filter((p) => typeof p.faucetBalanceFlop === 'number');
  const faucetStartFlop = faucetPts.length > 0 ? faucetPts[0].faucetBalanceFlop! : null;
  const faucetLatestFlop = faucetPts.length > 0 ? faucetPts[faucetPts.length - 1].faucetBalanceFlop! : null;
  let faucetDrainPerHourFlop: number | null = null;
  let estFaucetDaysRemaining: number | null = null;
  if (faucetPts.length >= 2) {
    const fSpanHrs = (Date.parse(faucetPts[faucetPts.length - 1].ts) - Date.parse(faucetPts[0].ts)) / 3_600_000;
    if (fSpanHrs >= 0.25 && faucetStartFlop !== null && faucetLatestFlop !== null) {
      const drain = (faucetStartFlop - faucetLatestFlop) / fSpanHrs;
      faucetDrainPerHourFlop = Number(drain.toFixed(0));
      if (drain > 100 && faucetLatestFlop > 0) {
        estFaucetDaysRemaining = Number((faucetLatestFlop / (drain * 24)).toFixed(1));
      }
    }
  }

  const memVals = points
    .map((p) => p.mempoolPending)
    .filter((v): v is number => typeof v === 'number');
  const mempoolPeak = memVals.length > 0 ? Math.max(...memVals) : null;

  const deltaOf = (pick: (p: HistoryPoint) => number | null): number | null => {
    const valid = points.map(pick).filter((v): v is number => typeof v === 'number');
    if (valid.length < 2) return null;
    return valid[valid.length - 1] - valid[0];
  };

  const healthVals = points
    .map((p) => p.healthScore)
    .filter((v): v is number => typeof v === 'number');

  return {
    pointCount: points.length,
    historicalCount,
    localMinuteCount,
    spanHours,
    gasMin,
    gasMax,
    gasAvg,
    pctTimeUnder25x,
    pctTimeUnder50x,
    bestGasDipAt,
    bestGasDipMultiplier,
    faucetStartFlop,
    faucetLatestFlop,
    faucetDrainPerHourFlop,
    estFaucetDaysRemaining,
    mempoolPeak,
    underBondedDelta: deltaOf((p) => p.underBondedCount),
    zeroMarginDelta: deltaOf((p) => p.zeroMarginCount),
    earningMinersDelta: deltaOf((p) => p.activeEarningMiners),
    a6000P90DeltaGn: deltaOf((p) => p.a6000P90Gn),
    healthScoreMin: healthVals.length > 0 ? Math.min(...healthVals) : null,
    healthScoreMax: healthVals.length > 0 ? Math.max(...healthVals) : null,
    healthScoreLatest: healthVals.length > 0 ? healthVals[healthVals.length - 1] : null,
  };
}

export async function fetchNetworkHistory(rawHours = 24): Promise<NetworkHistoryReport> {
  const windowHours = Math.max(1, Math.min(720, Math.round(Number(rawHours) || 24)));
  const cached = historyReportCache.get(windowHours);
  if (cached && Date.now() - cached.fetchedAt < 90_000) {
    return cached.data;
  }

  return singleflight(`history:${windowHours}`, async () => {
    const again = historyReportCache.get(windowHours);
    if (again && Date.now() - again.fetchedAt < 90_000) return again.data;

    const [archive, livePoint] = await Promise.all([
      fetchArchivedHistory(),
      buildLiveSnapshotPoint(),
    ]);
    const localMin = readLocalMinuteHistory(windowHours);

    const cutoffMs = Date.now() - windowHours * 3_600_000;
    const archivedInWindow = archive.points.filter((p) => Date.parse(p.ts) >= cutoffMs);

    // Merge GitHub hourly archive + persistent 1-minute Linode series (deduped within 45s)
    const combinedRaw = [...archivedInWindow, ...localMin.points].sort(
      (a, b) => Date.parse(a.ts) - Date.parse(b.ts)
    );
    const deduped: HistoryPoint[] = [];
    for (const p of combinedRaw) {
      const last = deduped[deduped.length - 1];
      if (!last || Date.parse(p.ts) - Date.parse(last.ts) >= 45_000) {
        deduped.push(p);
      } else {
        deduped[deduped.length - 1] = p;
      }
    }

    const lastCombined = deduped[deduped.length - 1];
    const shouldAppendLive =
      !lastCombined ||
      Date.parse(livePoint.ts) - Date.parse(lastCombined.ts) > 55_000 ||
      livePoint.head > lastCombined.head + 15;
    const merged = shouldAppendLive ? [...deduped, livePoint] : deduped;
    const stats = computeHistoryStats(merged, archivedInWindow.length, localMin.points.length);

    const faucetDesc =
      stats.faucetLatestFlop != null
        ? `faucet ${(stats.faucetLatestFlop / 1e6).toFixed(2)}M FLOP${
            stats.faucetDrainPerHourFlop != null
              ? ` (${stats.faucetDrainPerHourFlop >= 0 ? '-' : '+'}${Math.abs(stats.faucetDrainPerHourFlop / 1e3).toFixed(1)}K FLOP/hr${
                  stats.estFaucetDaysRemaining != null ? `, ~${stats.estFaucetDaysRemaining}d runway` : ''
                })`
              : ''
          }`
        : 'faucet balance N/A';

    const aiSummary = `FLOP Testnet ${windowHours}h history (${stats.pointCount} points across ${stats.spanHours}h${localMin.available ? `, ${localMin.points.length} 1-min VPS points` : ''}): gas min=${stats.gasMin}x / avg=${stats.gasAvg}x / max=${stats.gasMax}x (now ${livePoint.feeMultiplier}x, ${stats.pctTimeUnder25x ?? 0}% <= 25x), ${faucetDesc}, health score=${livePoint.healthScore ?? '?'}/100, active earning miners=${livePoint.activeEarningMiners?.toLocaleString('en-US') ?? '?'}${stats.earningMinersDelta != null ? ` (${stats.earningMinersDelta >= 0 ? '+' : ''}${stats.earningMinersDelta})` : ''}, D-0418 under-bonded=${livePoint.underBondedCount ?? '?'} (${livePoint.zeroMarginCount ?? '?'} zero-margin).`;

    const report: NetworkHistoryReport = {
      checkedAt: new Date().toISOString(),
      windowHours,
      source: {
        archiveUrl: RAW_HISTORY_URL,
        archiveAvailable: archive.available || localMin.available,
        cadence: localMin.available
          ? '1-minute persistent Linode observatory + hourly GitHub archive'
          : 'hourly snapshot + live tail',
        retentionPoints: localMin.available ? 10080 : 720,
      },
      aiSummary,
      stats,
      latest: livePoint,
      points: merged.length > 360 ? merged.slice(-360) : merged,
    };

    if (historyReportCache.size >= 12) {
      const firstKey = historyReportCache.keys().next().value;
      if (firstKey !== undefined) historyReportCache.delete(firstKey);
    }
    historyReportCache.set(windowHours, { fetchedAt: Date.now(), data: report });
    return report;
  });
}

export function formatHistoryMarkdown(r: NetworkHistoryReport): string {
  const recent = r.points.slice(-12);
  const lines = [
    `# FLOP Testnet Telemetry History (${r.windowHours}h Window)`,
    `> Checked: ${r.checkedAt} | Points: ${r.stats.pointCount} (${r.stats.historicalCount} archived + live) | Span: ${r.stats.spanHours}h`,
    '',
    `**Summary:** ${r.aiSummary}`,
    '',
    '## Key Window Metrics',
    `- **Gas Multiplier:** min ${r.stats.gasMin ?? '?'}x | avg ${r.stats.gasAvg ?? '?'}x | max ${r.stats.gasMax ?? '?'}x | now ${r.latest.feeMultiplier}x${r.stats.bestGasDipAt ? ` (lowest dip at ${r.stats.bestGasDipAt})` : ''}`,
    `- **Faucet Treasury:** ${r.stats.faucetLatestFlop != null ? `${(r.stats.faucetLatestFlop / 1e6).toFixed(2)}M FLOP` : '?'}${r.stats.faucetDrainPerHourFlop != null ? ` | drain ${r.stats.faucetDrainPerHourFlop.toLocaleString('en-US')} FLOP/hr` : ''}${r.stats.estFaucetDaysRemaining != null ? ` (~${r.stats.estFaucetDaysRemaining}d remaining)` : ''}`,
    `- **Health Score:** latest ${r.stats.healthScoreLatest ?? '?'}/100 (range ${r.stats.healthScoreMin ?? '?'}..${r.stats.healthScoreMax ?? '?'})`,
    `- **Mempool Peak:** ${r.stats.mempoolPeak?.toLocaleString('en-US') ?? '?'} pending txs`,
    `- **D-0418 Stake Radar:** ${r.latest.underBondedCount ?? '?'} under-bonded (${r.stats.underBondedDelta != null ? `${r.stats.underBondedDelta >= 0 ? '+' : ''}${r.stats.underBondedDelta}` : 'n/a'} delta), ${r.latest.zeroMarginCount ?? '?'} zero-margin`,
    '',
    '## Recent Snapshots (UTC)',
    '| Timestamp | Block | Gas | Health | Faucet (M) | Mempool | Earning | #4782 UB/ZM |',
    '|---|---:|---:|---:|---:|---:|---:|---:|',
    ...recent.map(
      (p) =>
        `| ${p.ts.slice(0, 16).replace('T', ' ')} | #${p.head.toLocaleString('en-US')} | ${p.feeMultiplier}x | ${p.healthScore ?? '?'} | ${p.faucetBalanceFlop != null ? (p.faucetBalanceFlop / 1e6).toFixed(2) : '?'} | ${p.mempoolPending ?? '?'} | ${p.activeEarningMiners ?? '?'} | ${p.underBondedCount ?? '?'}/${p.zeroMarginCount ?? '?'} |`
    ),
    '',
  ];
  return lines.join('\n');
}
