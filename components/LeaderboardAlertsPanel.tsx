'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Bell, Check, Copy, RefreshCw, ShieldCheck } from 'lucide-react';
import type { MinerLeaderboardReport } from '@/lib/flop-persistent';
import { shortSs58 } from './helpers';

interface AlertsStatusResponse {
  activeSubscriptions: number;
  maxSubscriptions: number;
  totalAlertsDispatched: number;
  telegramBotReady: boolean;
  telegramBotUsername: string | null;
}

export function LeaderboardAlertsPanel({
  onInspectMiner,
}: {
  onInspectMiner: (miner: string) => void;
}) {
  const [board, setBoard] = useState<MinerLeaderboardReport | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);
  const [modelFilter, setModelFilter] = useState<string>('');
  const [readyOnly, setReadyOnly] = useState<boolean>(true);

  const [alertStatus, setAlertStatus] = useState<AlertsStatusResponse | null>(null);
  const [channel, setChannel] = useState<'discord' | 'webhook'>('discord');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [watchAddress, setWatchAddress] = useState('');
  const [gasBelow, setGasBelow] = useState('25');
  const [faucetOpen, setFaucetOpen] = useState(true);
  const [minerZombies, setMinerZombies] = useState(true);
  const [minerStake, setMinerStake] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [subError, setSubError] = useState<string | null>(null);
  const [subResult, setSubResult] = useState<{ id: string; unsubscribeUrl: string } | null>(null);
  const [copiedUnsub, setCopiedUnsub] = useState(false);

  const loadBoard = useCallback(async () => {
    setBoardLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '15' });
      if (modelFilter) qs.set('model', modelFilter);
      if (readyOnly) qs.set('ready', '1');
      const r = await fetch(`/api/v1/leaderboard?${qs.toString()}`);
      if (r.ok) {
        const d = (await r.json()) as MinerLeaderboardReport;
        if (d?.miners) setBoard(d);
      }
    } catch {
      // ignore
    } finally {
      setBoardLoading(false);
    }
  }, [modelFilter, readyOnly]);

  const loadAlerts = useCallback(async () => {
    try {
      const r = await fetch('/api/v1/alerts');
      if (r.ok) setAlertStatus((await r.json()) as AlertsStatusResponse);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubError(null);
    setSubResult(null);
    setSubmitting(true);
    try {
      const gasNum = gasBelow.trim() ? Number(gasBelow) : null;
      const res = await fetch('/api/v1/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          webhookUrl: webhookUrl.trim(),
          address: watchAddress.trim() || null,
          rules: {
            gasBelow: gasNum && Number.isFinite(gasNum) ? gasNum : null,
            faucetOpen,
            minerZombieSlots: Boolean(watchAddress.trim()) && minerZombies,
            minerUnderBonded: Boolean(watchAddress.trim()) && minerStake,
            agentUnlockReady: Boolean(watchAddress.trim()),
          },
          test: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSubError(json.error || `HTTP ${res.status}`);
      } else {
        setSubResult({ id: json.id, unsubscribeUrl: json.unsubscribeUrl });
        setWebhookUrl('');
        loadAlerts();
      }
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '16px' }}>
      {/* 1. 24h Verified Miner Reliability Leaderboard (#4839 / #4838) */}
      <section className="panel" aria-label="24h Verified Miner Reliability Leaderboard">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Verified 24h Miner Reliability Leaderboard</h2>
            <span className="panel-meta mono">
              {board
                ? `${board.totalQualifiedMiners} miners · #4838 effective block cap ${board.effectiveCapRatioPct}% (${board.avgBlockTimeMs}ms blocks) · ${board.dataSource} (${board.trackedScans24h} scans)`
                : 'Loading live 24h miner reliability & #4838 effective block-time caps...'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            {(['', '14b', '32b', '8b'] as const).map((m) => (
              <button
                key={m || 'all'}
                type="button"
                className={`btn btn-xs mono ${modelFilter === m ? 'btn-primary' : ''}`}
                onClick={() => setModelFilter(m)}
              >
                {m ? m.toUpperCase() : 'All'}
              </button>
            ))}
            <button
              type="button"
              className={`btn btn-xs mono ${readyOnly ? 'btn-primary' : ''}`}
              onClick={() => setReadyOnly((v) => !v)}
            >
              {readyOnly ? 'Ready Only' : 'Include Busy'}
            </button>
            <button type="button" className="btn btn-xs" onClick={loadBoard} disabled={boardLoading}>
              <RefreshCw size={12} className={boardLoading ? 'spin' : ''} />
            </button>
            <a href="/api/v1/leaderboard?format=md" target="_blank" rel="noreferrer" className="btn btn-xs mono">
              <span>?format=md</span>
              <ArrowUpRight size={11} />
            </a>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Miner (click to inspect)</th>
                <th>Model</th>
                <th>Reliability</th>
                <th>Status</th>
                <th>Min Escrow</th>
                <th>Latency</th>
                <th>Eff. Cap (#4838)</th>
                <th>24h Uptime / Settles</th>
              </tr>
            </thead>
            <tbody>
              {(board?.miners ?? []).map((m) => (
                <tr key={m.miner}>
                  <td className="mono" style={{ color: 'var(--text-3)' }}>#{m.rank}</td>
                  <td className="mono">
                    <button
                      type="button"
                      onClick={() => onInspectMiner(m.miner)}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        color: 'var(--white)',
                        cursor: 'pointer',
                        textDecoration: 'underline',
                        textUnderlineOffset: '3px',
                        fontFamily: 'inherit',
                        fontSize: 'inherit',
                      }}
                    >
                      {shortSs58(m.miner)}
                    </button>
                  </td>
                  <td className="mono" style={{ fontSize: '12px' }}>{m.model}</td>
                  <td className="mono">
                    <span className={`pill ${m.reliabilityScore >= 85 ? 'pill-pass' : m.reliabilityScore >= 70 ? 'pill-warn' : 'pill-neutral'}`}>
                      {m.reliabilityScore} · {m.grade}
                    </span>
                  </td>
                  <td className="mono">
                    <span className={`pill ${m.routerReadyNow ? 'pill-pass' : 'pill-warn'}`}>
                      {m.routerReadyNow ? `READY${m.freeSlots != null ? ` (${m.freeSlots})` : ''}` : 'BUSY'}
                    </span>
                  </td>
                  <td className="mono">{m.minEscrowFlop != null ? `${m.minEscrowFlop}F` : '-'}</td>
                  <td className="mono">{m.latencyMs != null ? `${m.latencyMs}ms` : '-'}</td>
                  <td className="mono" title={`Calibrated ${m.calibratedCapGnPerSec.toLocaleString('en-US')} G_n/s`}>
                    {(m.effectiveBlockCapGnPerSec / 1000).toFixed(0)}k{' '}
                    <span style={{ color: 'var(--text-3)', fontSize: '11px' }}>
                      / {(m.calibratedCapGnPerSec / 1000).toFixed(0)}k
                    </span>
                  </td>
                  <td className="mono">
                    {m.uptime24hPct != null ? `${m.uptime24hPct}%` : '-'} / {m.observedSettles24h}
                  </td>
                </tr>
              ))}
              {!boardLoading && (!board || board.miners.length === 0) && (
                <tr>
                  <td colSpan={9} className="mono" style={{ color: 'var(--text-3)', textAlign: 'center', padding: '16px' }}>
                    No miners match the selected filter right now. Try switching to All or Include Busy.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. 24/7 Read-Only Watchdog Alerts (Discord / Webhook / Telegram) */}
      <section className="panel" aria-label="24/7 Read-Only Watchdog Alerts">
        <div className="panel-head">
          <div>
            <h2 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <Bell size={14} />
              <span>24/7 Persistent Watchdog Alerts (Discord · Webhook · Telegram)</span>
            </h2>
            <span className="panel-meta mono">
              100% read-only · Zero private keys · Evaluated every 60s on Frankfurt Observatory
              {alertStatus ? ` · ${alertStatus.activeSubscriptions} active watches · ${alertStatus.totalAlertsDispatched} alerts sent` : ''}
            </span>
          </div>
          <a href="/api/v1/alerts" target="_blank" rel="noreferrer" className="btn btn-xs mono">
            <span>/api/v1/alerts</span>
            <ArrowUpRight size={11} />
          </a>
        </div>

        <form onSubmit={handleSubscribe} style={{ padding: '14px 16px', display: 'grid', gap: '12px' }}>
          <div style={{ display: 'grid', gap: '10px', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <label style={{ display: 'grid', gap: '5px', fontSize: '12px', color: 'var(--text-2)' }}>
              <span className="mono">Delivery Channel</span>
              <select
                className="input mono"
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'discord' | 'webhook')}
              >
                <option value="discord">Discord Webhook (https://discord.com/api/webhooks/...)</option>
                <option value="webhook">Generic HTTPS JSON Webhook</option>
              </select>
            </label>

            <label style={{ display: 'grid', gap: '5px', fontSize: '12px', color: 'var(--text-2)' }}>
              <span className="mono">HTTPS Webhook URL (SSRF-verified)</span>
              <input
                type="url"
                required
                className="input mono"
                placeholder={channel === 'discord' ? 'https://discord.com/api/webhooks/...' : 'https://hooks.example.com/flop'}
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
              />
            </label>

            <label style={{ display: 'grid', gap: '5px', fontSize: '12px', color: 'var(--text-2)' }}>
              <span className="mono">Public SS58 Address (Optional: Miner / Agent)</span>
              <input
                type="text"
                className="input mono"
                placeholder="5... (public address only, never keys)"
                value={watchAddress}
                onChange={(e) => setWatchAddress(e.target.value)}
              />
            </label>

            <label style={{ display: 'grid', gap: '5px', fontSize: '12px', color: 'var(--text-2)' }}>
              <span className="mono">Alert When Gas Drops &lt;= (x)</span>
              <input
                type="number"
                min={1}
                max={100}
                className="input mono"
                value={gasBelow}
                onChange={(e) => setGasBelow(e.target.value)}
              />
            </label>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center', fontSize: '12px', color: 'var(--text-2)' }} className="mono">
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input type="checkbox" checked={faucetOpen} onChange={(e) => setFaucetOpen(e.target.checked)} />
              <span>Faucet OPEN alert</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input type="checkbox" checked={minerZombies} onChange={(e) => setMinerZombies(e.target.checked)} />
              <span>Zombie slots blocking miner</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input type="checkbox" checked={minerStake} onChange={(e) => setMinerStake(e.target.checked)} />
              <span>D-0418 (#4782) under-bonded / thin margin</span>
            </label>
            <button type="submit" className="btn btn-primary btn-xs" disabled={submitting} style={{ marginLeft: 'auto' }}>
              <ShieldCheck size={13} />
              <span>{submitting ? 'Testing & Saving...' : 'Connect & Send Test Ping'}</span>
            </button>
          </div>

          {subError && (
            <div className="mono" style={{ fontSize: '12px', color: 'var(--danger, #f87171)', padding: '8px 10px', border: '1px solid var(--border-1)', borderRadius: '6px' }}>
              Error: {subError}
            </div>
          )}

          {subResult && (
            <div className="mono" style={{ fontSize: '12px', color: 'var(--ok, #34d399)', padding: '10px 12px', border: '1px solid var(--border-1)', borderRadius: '6px', display: 'grid', gap: '6px' }}>
              <div>Connected! Test ping delivered for subscription {subResult.id}. Save this unsubscribe link:</div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <code style={{ color: 'var(--white)', wordBreak: 'break-all' }}>{subResult.unsubscribeUrl}</code>
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => {
                    navigator.clipboard?.writeText(`curl -X DELETE "${subResult.unsubscribeUrl}"`);
                    setCopiedUnsub(true);
                    setTimeout(() => setCopiedUnsub(false), 1800);
                  }}
                >
                  {copiedUnsub ? <Check size={11} /> : <Copy size={11} />}
                  <span>{copiedUnsub ? 'Copied' : 'Copy DELETE cmd'}</span>
                </button>
              </div>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
