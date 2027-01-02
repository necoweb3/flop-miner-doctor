#!/usr/bin/env node
/**
 * FLOP Doctor v5.3 - 24/7 Persistent Observatory Indexer & Read-Only Alert Daemon
 *
 * Runs alongside Next.js on persistent VPS hosts (e.g. Frankfurt Linode via PM2):
 *  - Every 60s: captures 1-minute resolution network telemetry to timeseries-1m.jsonl
 *    (7-day rolling retention) & evaluates live Discord / Webhook / Telegram alerts.
 *  - Every 5m: warms heavy observatory endpoints so end-users never hit cold RPC scans
 *    and updates rolling 24h miner reliability observations (miner-reliability-24h.json).
 *  - Optional: if TELEGRAM_BOT_TOKEN is set in env, runs lightweight Telegram bot polling
 *    supporting /start, /status, /gas <N>, /watch <SS58>, /unwatch, /help (100% read-only).
 */

import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const BASE_URL = (process.env.FLOP_LOCAL_ORIGIN || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const DATA_DIR = process.env.FLOP_DATA_DIR || '/var/lib/flop-doctor';
const TIMESERIES_FILE = path.join(DATA_DIR, 'timeseries-1m.jsonl');
const RELIABILITY_FILE = path.join(DATA_DIR, 'miner-reliability-24h.json');
const ALERTS_FILE = path.join(DATA_DIR, 'alerts-subscriptions.json');
const ALERTS_LOG_FILE = path.join(DATA_DIR, 'alerts-history.jsonl');

const TICK_MS = 60_000;
const HEAVY_EVERY_N_TICKS = 5;
const RETENTION_MS = 7 * 24 * 3_600_000;
const ALERT_COOLDOWN_MS = 15 * 60_000;

fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o750 });

function log(msg) {
  console.log(`[observatory-daemon ${new Date().toISOString()}] ${msg}`);
}

async function fetchJson(route, timeoutMs = 25_000) {
  const res = await fetch(`${BASE_URL}${route}`, {
    headers: { Accept: 'application/json', 'User-Agent': 'FLOP-Observatory-Daemon/5.3' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`${route} HTTP ${res.status}`);
  return res.json();
}

function atomicWriteJson(filePath, obj) {
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, filePath);
}

function isPrivateIp(ip) {
  if (!net.isIP(ip)) return true;
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const low = ip.toLowerCase();
  return low === '::1' || low === '::' || low.startsWith('fc') || low.startsWith('fd') || low.startsWith('fe80') || low.startsWith('::ffff:127.') || low.startsWith('::ffff:10.') || low.startsWith('::ffff:192.168.');
}

async function sendAlert(sub, title, message, meta) {
  if (sub.channel === 'telegram') {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (!token || !sub.telegramChatId) return false;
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
    return res.ok;
  }

  if (!sub.webhookUrl) return false;
  try {
    const u = new URL(sub.webhookUrl);
    if (u.protocol !== 'https:' || net.isIP(u.hostname) !== 0) return false;
    const addrs = await dns.lookup(u.hostname, { all: true });
    if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) return false;
  } catch {
    return false;
  }

  const body =
    sub.channel === 'discord'
      ? {
          username: 'FLOP Doctor Watchdog',
          embeds: [
            {
              title,
              description: message,
              color: 0xf59e0b,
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

  const res = await fetch(sub.webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'FLOP-Doctor-Watchdog/5.3' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8_000),
  });
  return res.ok;
}

function pruneTimeseriesIfNeeded() {
  try {
    if (!fs.existsSync(TIMESERIES_FILE)) return;
    const raw = fs.readFileSync(TIMESERIES_FILE, 'utf8');
    const cutoff = Date.now() - RETENTION_MS;
    const kept = [];
    for (const line of raw.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const o = JSON.parse(line);
        if (Date.parse(o.ts) >= cutoff) kept.push(line);
      } catch {
        // drop corrupt line
      }
    }
    const tmp = `${TIMESERIES_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, kept.join('\n') + (kept.length ? '\n' : ''), { mode: 0o644 });
    fs.renameSync(tmp, TIMESERIES_FILE);
  } catch (err) {
    log(`prune error: ${err?.message || err}`);
  }
}

let lastHeavy = {
  underBondedCount: null,
  zeroMarginCount: null,
  a6000MedianGn: null,
  a6000P90Gn: null,
  rescue: null,
  stakeRadar: null,
};

function updateReliability24h(offersData, settlementsData) {
  let state = { updatedAt: new Date().toISOString(), windowHours: 24, totalScans24h: 0, miners: {} };
  try {
    if (fs.existsSync(RELIABILITY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RELIABILITY_FILE, 'utf8'));
      if (parsed && typeof parsed.miners === 'object') state = parsed;
    }
  } catch {
    // reset clean
  }

  const nowIso = new Date().toISOString();
  const cutoffMs = Date.now() - 24 * 3_600_000;
  state.totalScans24h = Math.min(288, (state.totalScans24h || 0) + 1);
  state.updatedAt = nowIso;

  const seenOfferMiners = new Set();
  for (const row of offersData?.data || []) {
    const miner = row?.offer?.miner;
    if (!miner) continue;
    seenOfferMiners.add(miner);
    const prev = state.miners[miner] || {
      miner,
      scans24h: 0,
      readyScans24h: 0,
      offerScans24h: 0,
      observedSettles24h: 0,
      observedSettledGn24h: 0,
      avgLatencyMs: null,
      lastSeenAt: nowIso,
    };
    prev.scans24h = Math.min(288, prev.scans24h + 1);
    prev.offerScans24h = Math.min(288, prev.offerScans24h + 1);
    if (row.routable && (row.capacity_free_slots === null || row.capacity_free_slots > 0)) {
      prev.readyScans24h = Math.min(288, prev.readyScans24h + 1);
    }
    if (typeof row.latencyMs === 'number' && Number.isFinite(row.latencyMs)) {
      prev.avgLatencyMs = prev.avgLatencyMs == null ? row.latencyMs : Math.round(prev.avgLatencyMs * 0.7 + row.latencyMs * 0.3);
    }
    prev.lastSeenAt = nowIso;
    state.miners[miner] = prev;
  }

  for (const s of settlementsData?.settlements || []) {
    const miner = s?.miner;
    if (!miner) continue;
    const prev = state.miners[miner] || {
      miner,
      scans24h: 1,
      readyScans24h: 1,
      offerScans24h: 0,
      observedSettles24h: 0,
      observedSettledGn24h: 0,
      avgLatencyMs: null,
      lastSeenAt: nowIso,
    };
    prev.observedSettles24h = Math.min(5000, (prev.observedSettles24h || 0) + 1);
    prev.observedSettledGn24h = (prev.observedSettledGn24h || 0) + (Number(s.aggregateGn) || 0);
    prev.lastSeenAt = nowIso;
    state.miners[miner] = prev;
  }

  // Prune miners unseen for >24h
  for (const [k, v] of Object.entries(state.miners)) {
    if (Date.parse(v.lastSeenAt || '1970-01-01') < cutoffMs) {
      delete state.miners[k];
    }
  }

  atomicWriteJson(RELIABILITY_FILE, state);
}

async function evaluateAlerts(oracle, incidents) {
  if (!fs.existsSync(ALERTS_FILE)) return;
  let subs = [];
  try {
    subs = JSON.parse(fs.readFileSync(ALERTS_FILE, 'utf8'));
    if (!Array.isArray(subs) || subs.length === 0) return;
  } catch {
    return;
  }

  const now = Date.now();
  const feeMul = oracle?.gas?.feeMultiplier ?? 100;
  const faucetStatus = oracle?.faucet?.status ?? 'UNKNOWN';
  const head = oracle?.chain?.head ?? 0;
  let changed = false;

  for (const sub of subs) {
    if (sub.lastTriggeredAt && now - Date.parse(sub.lastTriggeredAt) < ALERT_COOLDOWN_MS) continue;
    const triggers = [];
    const rules = sub.rules || {};

    if (typeof rules.gasBelow === 'number' && feeMul <= rules.gasBelow) {
      triggers.push(`Gas dropped to **${feeMul}x** (threshold <= ${rules.gasBelow}x; est. open ~${oracle?.gas?.estOpenFeeFlop ?? '?'} FLOP).`);
    }
    if (rules.faucetOpen && faucetStatus === 'OPEN') {
      triggers.push(`Faucet is **OPEN** (balance ${oracle?.faucet?.walletBalanceFlop?.toLocaleString?.('en-US') ?? '?'} FLOP).`);
    }

    // Per-address checks via cached heavy reports (zero extra RPC cost)
    if (sub.address) {
      if (rules.minerZombieSlots && lastHeavy.rescue?.topZombieMiners) {
        const hit = lastHeavy.rescue.topZombieMiners.find((z) => z.miner === sub.address);
        if (hit && hit.expiredZombieSlots > 0) {
          triggers.push(`Miner \`${sub.address.slice(0, 10)}...\` has **${hit.expiredZombieSlots} expired zombie slot(s)** blocking capacity!`);
        }
      }
      if (rules.minerUnderBonded && lastHeavy.stakeRadar) {
        const ub = lastHeavy.stakeRadar.underBondedMiners?.find((m) => m.miner === sub.address);
        const zm = lastHeavy.stakeRadar.zeroMarginSample?.find((m) => m.miner === sub.address);
        if (ub) {
          triggers.push(`CRITICAL (#4782): Miner \`${sub.address.slice(0, 10)}...\` is **UNDER-BONDED** (${ub.marginFlop} FLOP margin)!`);
        } else if (zm) {
          triggers.push(`WARNING (#4782): Miner \`${sub.address.slice(0, 10)}...\` has razor-thin D-0418 stake margin (+${zm.marginFlop} FLOP).`);
        }
      }
      if (rules.agentUnlockReady && feeMul <= 30) {
        triggers.push(`Agent unlock window open: Gas is **${feeMul}x** (cheap open/timeout window for \`${sub.address.slice(0, 10)}...\`).`);
      }
    }

    if (triggers.length === 0) continue;
    try {
      const ok = await sendAlert(
        sub,
        `FLOP Alert · Block #${head.toLocaleString('en-US')} (${feeMul}x gas)`,
        triggers.join('\n'),
        { head, feeMultiplier: feeMul, healthScore: incidents?.healthScore?.score ?? null, triggers }
      );
      if (ok) {
        sub.lastTriggeredAt = new Date().toISOString();
        sub.triggerCount = (sub.triggerCount || 0) + 1;
        changed = true;
        fs.appendFileSync(
          ALERTS_LOG_FILE,
          JSON.stringify({ at: sub.lastTriggeredAt, id: sub.id, channel: sub.channel, triggers }) + '\n'
        );
      }
    } catch (err) {
      log(`alert dispatch failed for ${sub.id}: ${err?.message || err}`);
    }
  }

  if (changed) {
    atomicWriteJson(ALERTS_FILE, subs);
  }
}

// Optional Telegram Bot Polling (activates automatically when TELEGRAM_BOT_TOKEN is provided)
const TG_OFFSET_FILE = path.join(DATA_DIR, 'telegram-offset.txt');
let tgOffset = 0;
try {
  if (fs.existsSync(TG_OFFSET_FILE)) {
    const saved = Number(fs.readFileSync(TG_OFFSET_FILE, 'utf8').trim());
    if (Number.isFinite(saved) && saved > 0) tgOffset = saved;
  }
} catch {
  // ignore
}

function saveTgOffset(val) {
  try {
    fs.writeFileSync(TG_OFFSET_FILE, String(val), { mode: 0o600 });
  } catch {
    // ignore
  }
}

function loadSubsSafe() {
  try {
    if (!fs.existsSync(ALERTS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(ALERTS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function pollTelegramOnce() {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?timeout=0&offset=${tgOffset}`, {
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return;
    const data = await res.json();
    for (const upd of data.result || []) {
      const nextOffset = Math.max(tgOffset, upd.update_id + 1);
      if (nextOffset !== tgOffset) {
        tgOffset = nextOffset;
        saveTgOffset(tgOffset);
      }
      const msg = upd.message;
      const chatId = msg?.chat?.id ? String(msg.chat.id) : null;
      const rawText = String(msg?.text || '').trim();
      if (!chatId || !rawText.startsWith('/')) continue;

      const parts = rawText.split(/\s+/);
      const cmd = parts[0].split('@')[0].toLowerCase();
      const arg1 = (parts[1] || '').trim();

      let reply = '';
      try {
        if (cmd === '/start' || cmd === '/help') {
          reply = [
            'FLOP Doctor Watchdog v5.3 (100% Read-Only)',
            'Zero private keys ever. Powered by Frankfurt 24/7 Observatory.',
            '',
            'Commands:',
            '/status - Live block, gas, tips, #4838 cap & health',
            '/leaderboard [model] - Top 5 ready 24h verified miners (e.g. /leaderboard 14b)',
            '/miner <SS58> - Fast on-chain miner diagnostic snapshot',
            '/gas <N> - Alert when gas drops <= Nx (e.g. /gas 25)',
            '/faucet - Toggle alert when Faucet opens',
            '/watch <SS58> - Watch miner/agent for zombies, #4782 stake & gas <= 25x',
            '/list - Show your active alerts',
            '/unwatch - Remove all your alerts',
            '',
            'Dashboard: https://flopdoctor.xyz',
          ].join('\n');
        } else if (cmd === '/status') {
          const [o, inc] = await Promise.all([
            fetchJson('/api/v1/oracle', 10_000),
            fetchJson('/api/v1/incidents', 10_000).catch(() => null),
          ]);
          const blkMs = o.chain?.avgBlockTimeMs ?? 1600;
          const capPct = Math.min(100, Number(((1000 / Math.max(800, blkMs)) * 100).toFixed(1)));
          const healthStr = inc?.healthScore ? `${inc.healthScore.score}/100 (${inc.healthScore.grade})` : 'n/a';
          const openTip = o.liveTips?.recommendedOpenTipFlop ?? o.gas?.recommendedTipFlop ?? 0;
          const faucetBal = o.faucet?.walletBalanceFlop != null ? `${(o.faucet.walletBalanceFlop / 1e6).toFixed(2)}M FLOP` : '?';
          reply = [
            `FLOP Testnet Live · Block #${o.chain.head.toLocaleString('en-US')}`,
            `Health: ${healthStr} (${inc?.overallStatus ?? 'LIVE'})`,
            `Gas: ${o.gas.feeMultiplier}x (~${o.gas.estOpenFeeFlop}F open | tip +${openTip}F)`,
            `#4838 Block Cap: ${capPct}% realized ceiling @ ${blkMs}ms blocks`,
            `Faucet: ${o.faucet?.status ?? '?'} (${faucetBal})`,
            `Period #${o.period?.periodIndex ?? '?'}: ${o.period?.activeEarningMiners?.toLocaleString?.('en-US') ?? '?'} earning miners`,
            'https://flopdoctor.xyz',
          ].join('\n');
        } else if (cmd === '/leaderboard' || cmd === '/top') {
          const qs = new URLSearchParams({ ready: '1', limit: '5' });
          if (arg1 && /^[a-zA-Z0-9._/-]{1,24}$/.test(arg1)) qs.set('model', arg1);
          const lb = await fetchJson(`/api/v1/leaderboard?${qs.toString()}`, 15_000);
          const rows = (lb.miners || []).slice(0, 5);
          if (rows.length === 0) {
            reply = `No router-ready miners matched right now${arg1 ? ` for "${arg1}"` : ''}. Try /leaderboard without a filter.`;
          } else {
            reply = [
              `Top ${rows.length} Ready FLOP Miners (#4838 cap ${lb.effectiveCapRatioPct}% @ ${lb.avgBlockTimeMs}ms)`,
              ...rows.map(
                (m) =>
                  `#${m.rank} ${m.miner.slice(0, 8)}...${m.miner.slice(-4)} | ${m.reliabilityScore} (${m.grade}) | ${m.model} | ${m.minEscrowFlop ?? '?'}F | ${m.latencyMs ?? '?'}ms | ${(m.effectiveBlockCapGnPerSec / 1e3).toFixed(0)}k G_n/s`
              ),
              '',
              'Full board: https://flopdoctor.xyz/?tab=cli',
            ].join('\n');
          }
        } else if (cmd === '/miner') {
          if (!/^5[A-HJ-NP-Za-km-z1-9]{46,47}$/.test(arg1)) {
            reply = 'Pass a valid public SS58 miner address: /miner 5FQu... (never send private keys).';
          } else {
            const d = await fetchJson(`/api/diagnose?miner=${encodeURIComponent(arg1)}`, 20_000);
            const m = d.miner || {};
            const stake = m.capacityStake;
            const stakeLine = stake
              ? `${stake.underBonded ? 'UNDER-BONDED' : stake.thinMargin ? 'THIN MARGIN' : 'OK'} (${stake.marginFlop >= 0 ? '+' : ''}${stake.marginFlop}F)`
              : 'n/a';
            reply = [
              `Miner ${arg1.slice(0, 10)}...${arg1.slice(-4)} · Verdict: ${d.verdict}`,
              `Balance: ${m.freeBalanceFlop?.toFixed?.(2) ?? '?'} FLOP | Zombie slots: ${m.zombieSlotsCount ?? 0}`,
              `D-0418 Stake (#4782): ${stakeLine}`,
              `Period G_n: ${m.blockRewards?.minerCreditedGn ? (m.blockRewards.minerCreditedGn / 1e6).toFixed(1) + 'M' : '0'} (est. ${m.blockRewards?.estPayoutFlop?.toFixed?.(1) ?? '0'} FLOP)`,
              `Full report: https://flopdoctor.xyz/?miner=${arg1}`,
            ].join('\n');
          }
        } else if (cmd === '/gas') {
          const threshold = Math.max(1, Math.min(100, Number(arg1) || 25));
          const subs = loadSubsSafe();
          const existing = subs.find((s) => s.channel === 'telegram' && s.telegramChatId === chatId && !s.address);
          if (existing) {
            existing.rules.gasBelow = threshold;
          } else {
            subs.push({
              id: `alrt_${crypto.randomBytes(6).toString('hex')}`,
              label: `tg:${chatId}`,
              channel: 'telegram',
              webhookUrl: null,
              telegramChatId: chatId,
              address: null,
              role: 'network',
              rules: { gasBelow: threshold, faucetOpen: false },
              manageTokenHash: crypto.createHash('sha256').update(chatId).digest('hex'),
              createdAt: new Date().toISOString(),
              lastTriggeredAt: null,
              triggerCount: 0,
            });
          }
          atomicWriteJson(ALERTS_FILE, subs);
          reply = `Alert saved! I will ping you as soon as FLOP gas drops to <= ${threshold}x.`;
        } else if (cmd === '/faucet') {
          const subs = loadSubsSafe();
          let existing = subs.find((s) => s.channel === 'telegram' && s.telegramChatId === chatId && !s.address);
          if (existing) {
            existing.rules.faucetOpen = !existing.rules.faucetOpen;
          } else {
            existing = {
              id: `alrt_${crypto.randomBytes(6).toString('hex')}`,
              label: `tg:${chatId}`,
              channel: 'telegram',
              webhookUrl: null,
              telegramChatId: chatId,
              address: null,
              role: 'network',
              rules: { gasBelow: null, faucetOpen: true },
              manageTokenHash: crypto.createHash('sha256').update(chatId).digest('hex'),
              createdAt: new Date().toISOString(),
              lastTriggeredAt: null,
              triggerCount: 0,
            };
            subs.push(existing);
          }
          atomicWriteJson(ALERTS_FILE, subs);
          reply = existing.rules.faucetOpen
            ? 'Faucet OPEN alert enabled! I will ping you when the faucet is open.'
            : 'Faucet OPEN alert disabled.';
        } else if (cmd === '/watch') {
          if (!/^5[A-HJ-NP-Za-km-z1-9]{46,47}$/.test(arg1)) {
            reply = 'Please pass a valid public SS58 address (starts with 5..., 47-48 chars). Never send private keys.';
          } else {
            const subs = loadSubsSafe();
            const existing = subs.find((s) => s.channel === 'telegram' && s.telegramChatId === chatId && s.address === arg1);
            if (!existing) {
              subs.push({
                id: `alrt_${crypto.randomBytes(6).toString('hex')}`,
                label: `tg:${arg1.slice(0, 8)}`,
                channel: 'telegram',
                webhookUrl: null,
                telegramChatId: chatId,
                address: arg1,
                role: 'miner',
                rules: { gasBelow: 25, minerZombieSlots: true, minerUnderBonded: true, agentUnlockReady: true },
                manageTokenHash: crypto.createHash('sha256').update(chatId).digest('hex'),
                createdAt: new Date().toISOString(),
                lastTriggeredAt: null,
                triggerCount: 0,
              });
              atomicWriteJson(ALERTS_FILE, subs);
            }
            reply = `Watching ${arg1.slice(0, 10)}...${arg1.slice(-4)} for expired zombie slots, D-0418 (#4782) stake risk, and gas <= 25x.\nInspect: https://flopdoctor.xyz/?miner=${arg1}`;
          }
        } else if (cmd === '/list' || cmd === '/alerts') {
          const mine = loadSubsSafe().filter((s) => s.channel === 'telegram' && s.telegramChatId === chatId);
          if (mine.length === 0) {
            reply = 'You have no active alerts yet. Try /gas 25, /faucet, or /watch <SS58>.';
          } else {
            reply = [
              `Active FLOP Doctor Alerts (${mine.length}):`,
              ...mine.map((s, idx) => {
                const target = s.address ? `${s.address.slice(0, 10)}...${s.address.slice(-4)}` : 'Network-wide';
                const partsList = [];
                if (s.rules?.gasBelow != null) partsList.push(`gas <= ${s.rules.gasBelow}x`);
                if (s.rules?.faucetOpen) partsList.push('faucet OPEN');
                if (s.rules?.minerZombieSlots) partsList.push('zombies');
                if (s.rules?.minerUnderBonded) partsList.push('#4782 stake');
                return `${idx + 1}. ${target}: ${partsList.join(', ') || 'active'}`;
              }),
              '',
              'Send /unwatch to clear all alerts.',
            ].join('\n');
          }
        } else if (cmd === '/unwatch') {
          const subs = loadSubsSafe();
          const filtered = subs.filter((s) => !(s.channel === 'telegram' && s.telegramChatId === chatId));
          atomicWriteJson(ALERTS_FILE, filtered);
          reply = 'All your Telegram watchdog alerts have been removed.';
        } else {
          reply = 'Unknown command. Send /help to see all read-only FLOP Doctor commands.';
        }
      } catch (cmdErr) {
        reply = `Live query temporarily slow (${cmdErr?.message || 'timeout'}). Try again in a few seconds or check https://flopdoctor.xyz`;
      }

      if (reply) {
        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text: reply, disable_web_page_preview: true }),
          signal: AbortSignal.timeout(6_000),
        });
      }
    }
  } catch {
    // non-fatal
  }
}

let tickCount = 0;

async function runTick() {
  tickCount++;
  try {
    const [oracle, incidents, tips] = await Promise.all([
      fetchJson('/api/v1/oracle', 20_000),
      fetchJson('/api/v1/incidents', 15_000).catch(() => null),
      fetchJson('/api/v1/tips?blocks=6', 15_000).catch(() => null),
    ]);

    if (tickCount === 1 || tickCount % HEAVY_EVERY_N_TICKS === 0) {
      const [stakeRadar, market, rescue, daHealth, offers, settles] = await Promise.all([
        fetchJson('/api/v1/stake-radar', 35_000).catch(() => null),
        fetchJson('/api/v1/market', 25_000).catch(() => null),
        fetchJson('/api/v1/rescue-radar', 35_000).catch(() => null),
        fetchJson('/api/v1/da-health', 35_000).catch(() => null),
        fetchJson('/api/session-offers?limit=50', 25_000).catch(() => null),
        fetchJson('/api/v1/settlements?blocks=8', 20_000).catch(() => null),
      ]);
      if (stakeRadar) {
        lastHeavy.stakeRadar = stakeRadar;
        lastHeavy.underBondedCount = stakeRadar.underBondedCount ?? null;
        lastHeavy.zeroMarginCount = stakeRadar.zeroMarginCount ?? null;
      }
      if (market) {
        const ws = market.tiers?.find((t) => t.id === 'workstation');
        lastHeavy.a6000MedianGn = ws?.medianPeriodGn ?? null;
        lastHeavy.a6000P90Gn = ws?.p90PeriodGn ?? null;
      }
      if (rescue) lastHeavy.rescue = rescue;
      if (offers || settles) updateReliability24h(offers, settles);
      // Warm network summary, integrity & leaderboard asynchronously without blocking
      fetchJson('/api/network', 25_000).catch(() => null);
      fetchJson('/api/v1/integrity', 35_000).catch(() => null);
      fetchJson('/api/v1/leaderboard?limit=25', 25_000).catch(() => null);
      log(
        `heavy tick #${tickCount} OK | head=#${oracle.chain.head} gas=${oracle.gas.feeMultiplier}x da=${daHealth?.da?.endpointHygienePct ?? '?'}% zombies=${rescue?.networkTotals?.expiredZombieSlots ?? '?'}`
      );
    }

    const point = {
      ts: new Date().toISOString(),
      head: oracle.chain.head,
      specVersion: oracle.chain.specVersion,
      feeMultiplier: oracle.gas.feeMultiplier,
      avgBlockTimeMs: oracle.chain.avgBlockTimeMs ?? null,
      tps: oracle.chain.tps ?? null,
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
      underBondedCount: lastHeavy.underBondedCount,
      zeroMarginCount: lastHeavy.zeroMarginCount,
      a6000MedianGn: lastHeavy.a6000MedianGn,
      a6000P90Gn: lastHeavy.a6000P90Gn,
      healthScore: incidents?.healthScore?.score ?? null,
      overallStatus: incidents?.overallStatus ?? null,
    };

    fs.appendFileSync(TIMESERIES_FILE, JSON.stringify(point) + '\n', { mode: 0o644 });
    if (tickCount % 60 === 0) pruneTimeseriesIfNeeded();

    await evaluateAlerts(oracle, incidents);
  } catch (err) {
    log(`tick #${tickCount} warning: ${err?.message || err}`);
  }
}

log(`starting FLOP Observatory Daemon (origin=${BASE_URL}, dataDir=${DATA_DIR}, telegram=${Boolean(process.env.TELEGRAM_BOT_TOKEN)})`);
setTimeout(() => {
  runTick();
  setInterval(runTick, TICK_MS);
  if (process.env.TELEGRAM_BOT_TOKEN?.trim()) {
    setInterval(pollTelegramOnce, 5_000);
  }
}, 4_000);
