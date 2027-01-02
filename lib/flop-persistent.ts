import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { HistoryPoint } from './flop-history';
import {
  fetchAggregatedSessionOffers,
  fetchNetworkOracle,
  fetchRecentSettlements,
} from './flop-oracle';
import {
  fetchFlopmeshDirectory,
  singleflight,
  validateSs58,
  withTimeout,
} from './flop-rpc';

export const FLOP_DATA_DIR = process.env.FLOP_DATA_DIR || '/var/lib/flop-doctor';
const TIMESERIES_1M_FILE = path.join(FLOP_DATA_DIR, 'timeseries-1m.jsonl');
const RELIABILITY_24H_FILE = path.join(FLOP_DATA_DIR, 'miner-reliability-24h.json');
const ALERTS_FILE = path.join(FLOP_DATA_DIR, 'alerts-subscriptions.json');
const ALERTS_LOG_FILE = path.join(FLOP_DATA_DIR, 'alerts-history.jsonl');

// ---------------- 1-Minute Local Time-Series Reader ----------------

let localMinuteCache: { mtimeMs: number; points: HistoryPoint[] } | null = null;

export function readLocalMinuteHistory(windowHours: number): {
  available: boolean;
  points: HistoryPoint[];
} {
  try {
    if (!fs.existsSync(TIMESERIES_1M_FILE)) {
      return { available: false, points: [] };
    }
    const st = fs.statSync(TIMESERIES_1M_FILE);
    if (!localMinuteCache || localMinuteCache.mtimeMs !== st.mtimeMs) {
      const raw = fs.readFileSync(TIMESERIES_1M_FILE, 'utf8');
      const parsed: HistoryPoint[] = [];
      for (const line of raw.split(/\r?\n/)) {
        const t = line.trim();
        if (!t) continue;
        try {
          const obj = JSON.parse(t) as Partial<HistoryPoint>;
          if (typeof obj.ts !== 'string' || typeof obj.head !== 'number') continue;
          parsed.push({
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
          // ignore malformed line
        }
      }
      parsed.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
      localMinuteCache = { mtimeMs: st.mtimeMs, points: parsed };
    }
    const cutoff = Date.now() - windowHours * 3_600_000;
    const inWindow = localMinuteCache.points.filter((p) => Date.parse(p.ts) >= cutoff);
    return { available: inWindow.length > 0, points: inWindow };
  } catch {
    return { available: false, points: [] };
  }
}

// ---------------- #4838 Block-Time Effective Cap Calculator ----------------

export interface BlockTimeCapAnalysis {
  avgBlockTimeMs: number;
  effectiveCapRatioPct: number;
  calibratedCapGnPerSec: number;
  effectiveBlockCapGnPerSec: number;
  lostHeadroomPct: number;
  issueRef: '#4838';
  explanation: string;
}

export function computeBlockTimeEffectiveCap(
  calibratedCapGnPerSec: number,
  avgBlockTimeMs: number | null | undefined
): BlockTimeCapAnalysis {
  const safeBlockMs =
    typeof avgBlockTimeMs === 'number' && Number.isFinite(avgBlockTimeMs) && avgBlockTimeMs >= 800
      ? Math.round(avgBlockTimeMs)
      : 1600;
  const ratio = Math.min(1, 1000 / safeBlockMs);
  const effectiveCapRatioPct = Number((ratio * 100).toFixed(1));
  const effectiveBlockCapGnPerSec = Math.round(calibratedCapGnPerSec * ratio);
  const lostHeadroomPct = Number(Math.max(0, 100 - effectiveCapRatioPct).toFixed(1));
  return {
    avgBlockTimeMs: safeBlockMs,
    effectiveCapRatioPct,
    calibratedCapGnPerSec: Math.round(calibratedCapGnPerSec),
    effectiveBlockCapGnPerSec,
    lostHeadroomPct,
    issueRef: '#4838',
    explanation: `At ${safeBlockMs}ms average block cadence, per-block cap accounting limits realized G_n/s to ~${effectiveCapRatioPct}% (${effectiveBlockCapGnPerSec.toLocaleString('en-US')} G_n/s vs ${Math.round(calibratedCapGnPerSec).toLocaleString('en-US')} G_n/s calibrated, #4838).`,
  };
}

// ---------------- 24h Verified Miner Reliability Leaderboard (#4839 / #4838) ----------------

interface PersistedMinerStats {
  miner: string;
  scans24h: number;
  readyScans24h: number;
  offerScans24h: number;
  observedSettles24h: number;
  observedSettledGn24h: number;
  avgLatencyMs: number | null;
  lastSeenAt: string;
}

interface PersistedReliabilityFile {
  updatedAt: string;
  windowHours: number;
  totalScans24h: number;
  miners: Record<string, PersistedMinerStats>;
}

export interface MinerLeaderboardRow {
  rank: number;
  miner: string;
  model: string;
  endpoint: string | null;
  reliabilityScore: number;
  grade: 'A+' | 'A' | 'B' | 'C';
  routerReadyNow: boolean;
  freeSlots: number | null;
  minEscrowFlop: number | null;
  latencyMs: number | null;
  calibratedCapGnPerSec: number;
  effectiveBlockCapGnPerSec: number;
  periodGn: number;
  periodEstPayoutFlop: number;
  uptime24hPct: number | null;
  observedSettles24h: number;
  inspectUrl: string;
}

export interface MinerLeaderboardReport {
  checkedAt: string;
  headBlock: number;
  specVersion: number;
  feeMultiplier: number;
  avgBlockTimeMs: number;
  effectiveCapRatioPct: number;
  dataSource: 'persistent-24h+live' | 'live-onchain';
  trackedScans24h: number;
  totalQualifiedMiners: number;
  filters: {
    model: string | null;
    maxEscrowFlop: number | null;
    routerReadyOnly: boolean;
    limit: number;
  };
  aiSummary: string;
  miners: MinerLeaderboardRow[];
}

function readPersistedReliability(): PersistedReliabilityFile | null {
  try {
    if (!fs.existsSync(RELIABILITY_24H_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(RELIABILITY_24H_FILE, 'utf8')) as PersistedReliabilityFile;
    if (!raw || typeof raw !== 'object' || !raw.miners) return null;
    return raw;
  } catch {
    return null;
  }
}

let leaderboardCache: { fetchedAt: number; key: string; data: MinerLeaderboardReport } | null = null;

export async function fetchMinerReliabilityLeaderboard(opts?: {
  model?: string | null;
  maxEscrowFlop?: number | null;
  routerReadyOnly?: boolean;
  limit?: number;
}): Promise<MinerLeaderboardReport> {
  const modelFilter = opts?.model?.trim().toLowerCase() || null;
  const maxEscrowFlop =
    typeof opts?.maxEscrowFlop === 'number' && Number.isFinite(opts.maxEscrowFlop) && opts.maxEscrowFlop > 0
      ? opts.maxEscrowFlop
      : null;
  const routerReadyOnly = Boolean(opts?.routerReadyOnly);
  const limit = Math.max(1, Math.min(100, Math.round(opts?.limit ?? 25)));
  const cacheKey = `${modelFilter ?? '*'}|${maxEscrowFlop ?? '*'}|${routerReadyOnly ? 1 : 0}|${limit}`;

  if (leaderboardCache && leaderboardCache.key === cacheKey && Date.now() - leaderboardCache.fetchedAt < 90_000) {
    return leaderboardCache.data;
  }

  return singleflight(`leaderboard:${cacheKey}`, async () => {
    const [oracle, dir, offersAgg, recentSettles] = await Promise.all([
      fetchNetworkOracle(),
      fetchFlopmeshDirectory(),
      withTimeout(fetchAggregatedSessionOffers().catch(() => null), 8_000, null),
      withTimeout(fetchRecentSettlements(6).catch(() => null), 5_500, null),
    ]);

    const persisted = readPersistedReliability();
    const avgBlockTimeMs = oracle.chain.avgBlockTimeMs ?? 1600;
    const capRatio = Math.min(1, 1000 / Math.max(800, avgBlockTimeMs));
    const effectiveCapRatioPct = Number((capRatio * 100).toFixed(1));

    const offerByMiner = new Map<
      string,
      {
        endpoint: string | null;
        minEscrowFlop: number;
        model: string | null;
        freeSlots: number | null;
        latencyMs: number | null;
      }
    >();
    for (const row of offersAgg?.data ?? []) {
      const m = row.offer.miner;
      if (!m || !row.routable) continue;
      const existing = offerByMiner.get(m);
      if (!existing || row.minEscrowFlop < existing.minEscrowFlop) {
        offerByMiner.set(m, {
          endpoint: row.endpoint || null,
          minEscrowFlop: row.minEscrowFlop,
          model: row.model_slug || null,
          freeSlots: row.capacity_free_slots ?? null,
          latencyMs: row.latencyMs ?? null,
        });
      }
    }

    const recentSettleCounts = new Map<string, number>();
    for (const s of recentSettles?.settlements ?? []) {
      if (s.miner) recentSettleCounts.set(s.miner, (recentSettleCounts.get(s.miner) ?? 0) + 1);
    }

    // Build earning map from live oracle Period top miners
    const periodGnByMiner = new Map<string, { gn: number; payout: number }>();
    const totalPoolFlop = oracle.period?.periodPoolFlop ?? 0;
    const totalPoolGn = Math.max(1, oracle.period?.totalPeriodGn ?? 1);
    for (const m of oracle.period?.topMiners ?? []) {
      periodGnByMiner.set(m.address, { gn: m.creditedGn, payout: m.estPayoutFlop });
    }

    const candidates: MinerLeaderboardRow[] = [];
    for (const row of dir.rows) {
      if (!row.miner || row.capGflops <= 0) continue;
      const liveOffer = offerByMiner.get(row.miner) ?? null;
      const modelName = liveOffer?.model || row.model || 'unknown';
      const minEscrow = liveOffer?.minEscrowFlop ?? row.minEscrowFlop ?? null;
      const routerReadyNow = Boolean(liveOffer && (liveOffer.freeSlots === null || liveOffer.freeSlots > 0));

      if (modelFilter && !modelName.toLowerCase().includes(modelFilter)) continue;
      if (maxEscrowFlop !== null && (minEscrow === null || minEscrow > maxEscrowFlop)) continue;
      if (routerReadyOnly && !routerReadyNow) continue;

      const pStats = persisted?.miners?.[row.miner] ?? null;
      const uptime24hPct =
        pStats && pStats.scans24h >= 3
          ? Number(((pStats.readyScans24h / pStats.scans24h) * 100).toFixed(1))
          : null;
      const observedSettles24h =
        (pStats?.observedSettles24h ?? 0) + (recentSettleCounts.get(row.miner) ?? 0);
      const latencyMs = liveOffer?.latencyMs ?? row.latencyMs ?? pStats?.avgLatencyMs ?? null;
      const earnInfo = periodGnByMiner.get(row.miner);
      const periodGn = earnInfo?.gn ?? 0;
      const periodEstPayoutFlop =
        earnInfo?.payout ??
        (periodGn > 0 && totalPoolFlop > 0 ? Number(((periodGn / totalPoolGn) * totalPoolFlop).toFixed(2)) : 0);

      // Reproducible 0-100 reliability score for brokers & routers (#4839)
      let score = 35;
      if (routerReadyNow) score += 20;
      else if (liveOffer) score += 10;
      if (row.endpoint && row.endpoint.startsWith('https://')) score += 6;
      if (latencyMs !== null) {
        if (latencyMs <= 350) score += 12;
        else if (latencyMs <= 700) score += 8;
        else if (latencyMs <= 1200) score += 4;
        else score -= 4;
      }
      if (uptime24hPct !== null) {
        score += Math.round((uptime24hPct / 100) * 15);
      } else if (routerReadyNow) {
        score += 8;
      }
      if (observedSettles24h >= 3) score += 10;
      else if (observedSettles24h >= 1) score += 6;
      if (periodGn >= 1_000_000_000) score += 10;
      else if (periodGn >= 100_000_000) score += 6;
      if (minEscrow !== null && minEscrow <= 3.5) score += 4;
      score = Math.max(0, Math.min(100, Math.round(score)));

      const grade: MinerLeaderboardRow['grade'] =
        score >= 90 ? 'A+' : score >= 78 ? 'A' : score >= 62 ? 'B' : 'C';

      candidates.push({
        rank: 0,
        miner: row.miner,
        model: modelName,
        endpoint: liveOffer?.endpoint ?? row.endpoint ?? null,
        reliabilityScore: score,
        grade,
        routerReadyNow,
        freeSlots: liveOffer?.freeSlots ?? row.freeSlots ?? null,
        minEscrowFlop: minEscrow,
        latencyMs,
        calibratedCapGnPerSec: Math.round(row.capGflops),
        effectiveBlockCapGnPerSec: Math.round(row.capGflops * capRatio),
        periodGn,
        periodEstPayoutFlop,
        uptime24hPct,
        observedSettles24h,
        inspectUrl: `https://flopdoctor.xyz/?miner=${row.miner}`,
      });
    }

    candidates.sort(
      (a, b) =>
        b.reliabilityScore - a.reliabilityScore ||
        Number(b.routerReadyNow) - Number(a.routerReadyNow) ||
        b.observedSettles24h - a.observedSettles24h ||
        b.periodGn - a.periodGn ||
        (a.latencyMs ?? 99999) - (b.latencyMs ?? 99999)
    );

    const top = candidates.slice(0, limit).map((row, idx) => ({ ...row, rank: idx + 1 }));
    const readyCount = candidates.filter((c) => c.routerReadyNow).length;
    const dataSource = persisted && persisted.totalScans24h >= 2 ? 'persistent-24h+live' : 'live-onchain';

    const report: MinerLeaderboardReport = {
      checkedAt: new Date().toISOString(),
      headBlock: oracle.chain.head,
      specVersion: oracle.chain.specVersion,
      feeMultiplier: oracle.gas.feeMultiplier,
      avgBlockTimeMs,
      effectiveCapRatioPct,
      dataSource,
      trackedScans24h: persisted?.totalScans24h ?? 0,
      totalQualifiedMiners: candidates.length,
      filters: { model: modelFilter, maxEscrowFlop, routerReadyOnly, limit },
      aiSummary: `FLOP Verified Miner Reliability Leaderboard (#${oracle.chain.head.toLocaleString('en-US')}, ${oracle.gas.feeMultiplier}x gas, #4838 effective block cap ${effectiveCapRatioPct}% at ${avgBlockTimeMs}ms blocks): ${candidates.length} qualified miners (${readyCount} router-ready now), showing top ${top.length}${top[0] ? `. #1: ${top[0].miner.slice(0, 10)}... (${top[0].model}, score ${top[0].reliabilityScore}/100 ${top[0].grade}, minEscrow ${top[0].minEscrowFlop ?? '?'}F, effCap ${top[0].effectiveBlockCapGnPerSec.toLocaleString('en-US')} G_n/s)` : ''}.`,
      miners: top,
    };

    leaderboardCache = { fetchedAt: Date.now(), key: cacheKey, data: report };
    return report;
  });
}

export function formatLeaderboardMarkdown(r: MinerLeaderboardReport): string {
  const lines = [
    `# FLOP Testnet Verified Miner Reliability Leaderboard (v5.3)`,
    `> Block #${r.headBlock.toLocaleString('en-US')} | Gas ${r.feeMultiplier}x | #4838 Effective Cap ${r.effectiveCapRatioPct}% (${r.avgBlockTimeMs}ms blocks) | Source: ${r.dataSource}`,
    '',
    `**Summary:** ${r.aiSummary}`,
    '',
    '| Rank | Miner | Model | Score | Ready | Min Escrow | Latency | Eff. Cap (#4838) | 24h Uptime / Settles |',
    '|---:|---|---|---:|:---:|---:|---:|---:|---:|',
    ...r.miners.map(
      (m) =>
        `| #${m.rank} | \`${m.miner.slice(0, 10)}...${m.miner.slice(-4)}\` | ${m.model} | **${m.reliabilityScore}** (${m.grade}) | ${m.routerReadyNow ? 'YES' : 'BUSY'} | ${m.minEscrowFlop != null ? `${m.minEscrowFlop}F` : '-'} | ${m.latencyMs != null ? `${m.latencyMs}ms` : '-'} | ${(m.effectiveBlockCapGnPerSec / 1e3).toFixed(0)}k G_n/s | ${m.uptime24hPct != null ? `${m.uptime24hPct}%` : '-'} / ${m.observedSettles24h} |`
    ),
    '',
  ];
  return lines.join('\n');
}

// ---------------- Read-Only Alerting Engine (Discord / Webhook / Telegram) ----------------

export type AlertChannel = 'discord' | 'webhook' | 'telegram';

export interface AlertRules {
  gasBelow?: number | null;
  faucetOpen?: boolean;
  minerZombieSlots?: boolean;
  minerLeaseBelowHours?: number | null;
  minerUnderBonded?: boolean;
  agentUnlockReady?: boolean;
}

export interface AlertSubscriptionRecord {
  id: string;
  label: string;
  channel: AlertChannel;
  webhookUrl: string | null;
  telegramChatId: string | null;
  address: string | null;
  role: 'network' | 'miner' | 'agent';
  rules: AlertRules;
  manageTokenHash: string;
  createdAt: string;
  lastTriggeredAt: string | null;
  triggerCount: number;
}

const MAX_SUBSCRIPTIONS = 500;
const createIpRateMap = new Map<string, { count: number; resetAt: number }>();

function isPrivateOrReservedIp(ip: string): boolean {
  if (!net.isIP(ip)) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  const low = ip.toLowerCase();
  return (
    low === '::1' ||
    low === '::' ||
    low.startsWith('fc') ||
    low.startsWith('fd') ||
    low.startsWith('fe80') ||
    low.startsWith('::ffff:127.') ||
    low.startsWith('::ffff:10.') ||
    low.startsWith('::ffff:192.168.') ||
    low.startsWith('::ffff:169.254.')
  );
}

export async function validateAlertWebhookUrl(
  rawUrl: string,
  channel: AlertChannel
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'Invalid webhook URL syntax.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Webhook URL must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Webhook URL must not include embedded credentials.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa') ||
    net.isIP(host) !== 0
  ) {
    return { ok: false, error: 'Webhook host must be a public domain name (no IP literals or local hosts).' };
  }
  if (channel === 'discord') {
    const validDiscord =
      (host === 'discord.com' || host === 'discordapp.com' || host === 'ptb.discord.com' || host === 'canary.discord.com') &&
      parsed.pathname.startsWith('/api/webhooks/');
    if (!validDiscord) {
      return { ok: false, error: 'Discord channel requires a valid https://discord.com/api/webhooks/... URL.' };
    }
  }
  try {
    const addrs = await dns.lookup(host, { all: true });
    if (!addrs.length || addrs.some((a) => isPrivateOrReservedIp(a.address))) {
      return { ok: false, error: 'Webhook hostname resolves to a blocked private/reserved IP address.' };
    }
  } catch {
    return { ok: false, error: 'Could not resolve webhook hostname via public DNS.' };
  }
  return { ok: true, url: parsed.toString() };
}

function ensureDataDir(): boolean {
  try {
    fs.mkdirSync(FLOP_DATA_DIR, { recursive: true, mode: 0o750 });
    return true;
  } catch {
    return false;
  }
}

function loadSubscriptions(): AlertSubscriptionRecord[] {
  try {
    if (!fs.existsSync(ALERTS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(ALERTS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSubscriptions(list: AlertSubscriptionRecord[]): void {
  if (!ensureDataDir()) {
    throw new Error('Persistent alert storage is not writable on this deployment.');
  }
  const tmp = `${ALERTS_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, ALERTS_FILE);
}

export function getAlertsSystemStatus() {
  const subs = loadSubscriptions();
  const telegramEnabled = Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
  const byChannel = { discord: 0, webhook: 0, telegram: 0 };
  let totalTriggers = 0;
  for (const s of subs) {
    if (s.channel in byChannel) byChannel[s.channel]++;
    totalTriggers += s.triggerCount || 0;
  }
  let recentEvents = 0;
  try {
    if (fs.existsSync(ALERTS_LOG_FILE)) {
      recentEvents = fs.readFileSync(ALERTS_LOG_FILE, 'utf8').split(/\r?\n/).filter(Boolean).length;
    }
  } catch {
    // ignore
  }
  return {
    service: 'FLOP Doctor 24/7 Watchdog Alerts (v5.3)',
    mode: '100% read-only (zero private keys)',
    storageWritable: ensureDataDir(),
    activeSubscriptions: subs.length,
    maxSubscriptions: MAX_SUBSCRIPTIONS,
    byChannel,
    totalAlertsDispatched: totalTriggers,
    loggedEvents: recentEvents,
    telegramBotReady: telegramEnabled,
    telegramBotUsername: process.env.TELEGRAM_BOT_USERNAME || null,
    supportedChannels: ['discord', 'webhook', ...(telegramEnabled ? ['telegram'] : [])],
    supportedRules: {
      gasBelow: 'Trigger when feeMultiplier <= threshold (e.g. 25x for cheap open/timeout windows)',
      faucetOpen: 'Trigger when faucet status is OPEN with active capacity',
      minerZombieSlots: 'Trigger when watched miner has expired zombie slots blocking capacity',
      minerLeaseBelowHours: 'Trigger when watched miner gpu-probe-v1 lease drops below N hours',
      minerUnderBonded: 'Trigger when watched miner D-0418 stake margin drops below +5 FLOP',
      agentUnlockReady: 'Trigger when gas drops low enough for watched agent balance to open/reclaim profitably',
    },
    apiUsage: {
      subscribe: 'POST /api/v1/alerts { channel: "discord"|"webhook", webhookUrl: "https://...", address?: "5...", rules: { gasBelow: 25, faucetOpen: true }, test: true }',
      unsubscribe: 'DELETE /api/v1/alerts?id=<ID>&token=<MANAGE_TOKEN>',
    },
  };
}

export async function dispatchAlertPayload(
  sub: Pick<AlertSubscriptionRecord, 'channel' | 'webhookUrl' | 'telegramChatId' | 'label'>,
  title: string,
  message: string,
  meta: Record<string, unknown>
): Promise<{ ok: boolean; status: number; error?: string }> {
  if (sub.channel === 'telegram') {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (!token || !sub.telegramChatId) {
      return { ok: false, status: 400, error: 'Telegram bot token or chat ID not configured.' };
    }
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: sub.telegramChatId,
        text: `🩺 ${title}\n\n${message}\n\nhttps://flopdoctor.xyz`,
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    return { ok: res.ok, status: res.status, error: res.ok ? undefined : `Telegram HTTP ${res.status}` };
  }

  if (!sub.webhookUrl) return { ok: false, status: 400, error: 'Missing webhookUrl' };
  const check = await validateAlertWebhookUrl(sub.webhookUrl, sub.channel);
  if (!check.ok) return { ok: false, status: 400, error: check.error };

  const body =
    sub.channel === 'discord'
      ? {
          username: 'FLOP Doctor Watchdog',
          embeds: [
            {
              title,
              description: message,
              color: 0x10b981,
              url: 'https://flopdoctor.xyz',
              footer: { text: `FLOP Doctor v5.3 · 100% Read-Only · ${sub.label}` },
              timestamp: new Date().toISOString(),
            },
          ],
        }
      : {
          service: 'FLOP Doctor Watchdog',
          version: '5.3.0',
          label: sub.label,
          title,
          message,
          meta,
          url: 'https://flopdoctor.xyz',
          timestamp: new Date().toISOString(),
        };

  const res = await fetch(check.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'FLOP-Doctor-Watchdog/5.3' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8_000),
  });
  return { ok: res.ok, status: res.status, error: res.ok ? undefined : `Webhook HTTP ${res.status}` };
}

export async function createAlertSubscription(
  clientIp: string,
  payload: {
    label?: string;
    channel: AlertChannel;
    webhookUrl?: string;
    telegramChatId?: string;
    address?: string | null;
    role?: 'network' | 'miner' | 'agent';
    rules?: AlertRules;
    test?: boolean;
  }
): Promise<{
  id: string;
  manageToken: string;
  unsubscribeUrl: string;
  subscription: Omit<AlertSubscriptionRecord, 'manageTokenHash' | 'webhookUrl'>;
  testDelivery?: { ok: boolean; status: number; error?: string };
}> {
  const now = Date.now();
  const rl = createIpRateMap.get(clientIp);
  if (rl && rl.resetAt > now && rl.count >= 8) {
    throw new Error('Rate limit exceeded: max 8 alert subscriptions per IP per hour.');
  }
  createIpRateMap.set(clientIp, {
    count: rl && rl.resetAt > now ? rl.count + 1 : 1,
    resetAt: rl && rl.resetAt > now ? rl.resetAt : now + 3_600_000,
  });

  const channel: AlertChannel =
    payload.channel === 'discord' || payload.channel === 'telegram' ? payload.channel : 'webhook';

  let cleanUrl: string | null = null;
  let cleanChatId: string | null = null;
  if (channel === 'telegram') {
    if (!process.env.TELEGRAM_BOT_TOKEN?.trim()) {
      throw new Error('Telegram bot is not enabled on this host yet; use Discord webhook or HTTPS webhook.');
    }
    const cid = String(payload.telegramChatId || '').trim();
    if (!/^-?\d{5,20}$/.test(cid)) {
      throw new Error('Invalid telegramChatId (must be a numeric Telegram chat ID).');
    }
    cleanChatId = cid;
  } else {
    const check = await validateAlertWebhookUrl(String(payload.webhookUrl || ''), channel);
    if (!check.ok) throw new Error(check.error);
    cleanUrl = check.url;
  }

  let cleanAddress: string | null = null;
  if (payload.address && payload.address.trim()) {
    cleanAddress = validateSs58(payload.address.trim());
  }

  const role: 'network' | 'miner' | 'agent' =
    payload.role === 'miner' || payload.role === 'agent'
      ? payload.role
      : cleanAddress
        ? 'miner'
        : 'network';

  const rawRules = payload.rules || {};
  const rules: AlertRules = {
    gasBelow:
      typeof rawRules.gasBelow === 'number' && Number.isFinite(rawRules.gasBelow) && rawRules.gasBelow >= 1 && rawRules.gasBelow <= 100
        ? Number(rawRules.gasBelow.toFixed(1))
        : null,
    faucetOpen: Boolean(rawRules.faucetOpen),
    minerZombieSlots: Boolean(cleanAddress && rawRules.minerZombieSlots),
    minerLeaseBelowHours:
      cleanAddress && typeof rawRules.minerLeaseBelowHours === 'number' && rawRules.minerLeaseBelowHours >= 1 && rawRules.minerLeaseBelowHours <= 336
        ? Math.round(rawRules.minerLeaseBelowHours)
        : null,
    minerUnderBonded: Boolean(cleanAddress && rawRules.minerUnderBonded),
    agentUnlockReady: Boolean(cleanAddress && rawRules.agentUnlockReady),
  };

  const hasAnyRule = Boolean(
    rules.gasBelow !== null ||
      rules.faucetOpen ||
      rules.minerZombieSlots ||
      rules.minerLeaseBelowHours !== null ||
      rules.minerUnderBonded ||
      rules.agentUnlockReady
  );
  if (!hasAnyRule) {
    rules.gasBelow = 25;
  }

  const subs = loadSubscriptions();
  if (subs.length >= MAX_SUBSCRIPTIONS) {
    throw new Error('Alert subscription capacity reached; try again later.');
  }

  const id = `alrt_${crypto.randomBytes(6).toString('hex')}`;
  const manageToken = crypto.randomBytes(18).toString('hex');
  const manageTokenHash = crypto.createHash('sha256').update(manageToken).digest('hex');
  const label = String(payload.label || (cleanAddress ? `${role}:${cleanAddress.slice(0, 8)}` : 'FLOP Network Watch'))
    .trim()
    .slice(0, 48);

  const rec: AlertSubscriptionRecord = {
    id,
    label,
    channel,
    webhookUrl: cleanUrl,
    telegramChatId: cleanChatId,
    address: cleanAddress,
    role,
    rules,
    manageTokenHash,
    createdAt: new Date().toISOString(),
    lastTriggeredAt: null,
    triggerCount: 0,
  };

  let testDelivery: { ok: boolean; status: number; error?: string } | undefined;
  if (payload.test !== false) {
    testDelivery = await dispatchAlertPayload(
      rec,
      'FLOP Doctor Watchdog Connected',
      `Subscription \`${id}\` (${label}) is live on Frankfurt Observatory (100% read-only).\nRules: ${JSON.stringify(rules)}`,
      { subscriptionId: id, rules }
    );
    if (!testDelivery.ok) {
      throw new Error(`Test webhook delivery failed (${testDelivery.error || `HTTP ${testDelivery.status}`}). Subscription was not saved.`);
    }
  }

  subs.push(rec);
  saveSubscriptions(subs);

  const { manageTokenHash: _h, webhookUrl: _w, ...safeSub } = rec;
  void _h;
  void _w;

  return {
    id,
    manageToken,
    unsubscribeUrl: `https://flopdoctor.xyz/api/v1/alerts?id=${id}&token=${manageToken}`,
    subscription: safeSub,
    testDelivery,
  };
}

export function deleteAlertSubscription(id: string, token: string): { deleted: boolean; error?: string } {
  if (!id || !token) return { deleted: false, error: 'Both id and token are required.' };
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const subs = loadSubscriptions();
  const idx = subs.findIndex((s) => s.id === id && s.manageTokenHash === tokenHash);
  if (idx === -1) return { deleted: false, error: 'Subscription not found or invalid manage token.' };
  subs.splice(idx, 1);
  saveSubscriptions(subs);
  return { deleted: true };
}
