'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Check, Copy, RefreshCw } from 'lucide-react';
import type { HistoryPoint, NetworkHistoryReport } from '@/lib/flop-history';

type MetricKey =
  | 'feeMultiplier'
  | 'avgBlockTimeMs'
  | 'faucetBalanceFlop'
  | 'healthScore'
  | 'mempoolPending'
  | 'atRiskStake'
  | 'activeEarningMiners';

type BadgeKind = 'network' | 'gas' | 'faucet' | 'stake' | 'miner' | 'validator';

const METRICS: Array<{
  key: MetricKey;
  label: string;
  unit: string;
  stroke: string;
  extract: (p: HistoryPoint) => number | null;
  format: (v: number) => string;
}> = [
  {
    key: 'feeMultiplier',
    label: 'Gas Multiplier',
    unit: 'x',
    stroke: '#f59e0b',
    extract: (p) => p.feeMultiplier,
    format: (v) => `${v.toFixed(1)}x`,
  },
  {
    key: 'avgBlockTimeMs',
    label: 'Block Time (#4838)',
    unit: 'ms',
    stroke: '#c084fc',
    extract: (p) => p.avgBlockTimeMs,
    format: (v) => `${Math.round(v)}ms`,
  },
  {
    key: 'faucetBalanceFlop',
    label: 'Faucet Treasury',
    unit: 'M FLOP',
    stroke: '#10b981',
    extract: (p) => (p.faucetBalanceFlop != null ? Number((p.faucetBalanceFlop / 1e6).toFixed(2)) : null),
    format: (v) => `${v.toFixed(2)}M`,
  },
  {
    key: 'healthScore',
    label: 'Health Score',
    unit: '/100',
    stroke: '#e4e4e7',
    extract: (p) => p.healthScore,
    format: (v) => `${Math.round(v)}/100`,
  },
  {
    key: 'mempoolPending',
    label: 'Mempool Depth',
    unit: 'txs',
    stroke: '#38bdf8',
    extract: (p) => p.mempoolPending,
    format: (v) => `${Math.round(v)}`,
  },
  {
    key: 'atRiskStake',
    label: 'D-0418 At-Risk',
    unit: 'miners',
    stroke: '#ef4444',
    extract: (p) =>
      p.underBondedCount != null || p.zeroMarginCount != null
        ? (p.underBondedCount ?? 0) + (p.zeroMarginCount ?? 0)
        : null,
    format: (v) => `${Math.round(v)}`,
  },
  {
    key: 'activeEarningMiners',
    label: 'Earning Miners',
    unit: 'miners',
    stroke: '#a3e635',
    extract: (p) => p.activeEarningMiners,
    format: (v) => `${Math.round(v).toLocaleString('en-US')}`,
  },
];

interface HistoryTrendsPanelProps {
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

export function HistoryTrendsPanel({ copiedId, onCopy }: HistoryTrendsPanelProps) {
  const [hours, setHours] = useState<24 | 168 | 720>(24);
  const [metricKey, setMetricKey] = useState<MetricKey>('feeMultiplier');
  const [history, setHistory] = useState<NetworkHistoryReport | null>(null);
  const [loading, setLoading] = useState(false);

  const [badgeKind, setBadgeKind] = useState<BadgeKind>('network');
  const [badgeAddr, setBadgeAddr] = useState('');

  const loadHistory = useCallback(async (win: 24 | 168 | 720) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/history?hours=${win}`);
      if (res.ok) {
        const d = (await res.json()) as NetworkHistoryReport;
        if (d && Array.isArray(d.points)) setHistory(d);
      }
    } catch {
      // ignore transient client network failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory(hours);
  }, [hours, loadHistory]);

  const metric = METRICS.find((m) => m.key === metricKey) ?? METRICS[0];
  const series = (history?.points ?? [])
    .map((p) => ({ ts: p.ts, val: metric.extract(p) }))
    .filter((d): d is { ts: string; val: number } => d.val !== null && Number.isFinite(d.val));

  const W = 720;
  const H = 148;
  const padL = 48;
  const padR = 16;
  const padT = 14;
  const padB = 24;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const vals = series.map((s) => s.val);
  const rawMin = vals.length > 0 ? Math.min(...vals) : 0;
  const rawMax = vals.length > 0 ? Math.max(...vals) : 100;
  const span = rawMax - rawMin;
  const yMin = span > 0 ? Math.max(0, rawMin - span * 0.12) : Math.max(0, rawMin * 0.85);
  const yMax = span > 0 ? rawMax + span * 0.12 : rawMax === 0 ? 10 : rawMax * 1.15;
  const ySpan = Math.max(1e-6, yMax - yMin);

  const coords = series.map((pt, idx) => {
    const x =
      series.length === 1
        ? padL + innerW * 0.5
        : padL + (idx / (series.length - 1)) * innerW;
    const y = padT + innerH - ((pt.val - yMin) / ySpan) * innerH;
    return { x, y, ts: pt.ts, val: pt.val };
  });

  const linePath =
    coords.length >= 2
      ? coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
      : coords.length === 1
        ? `M${padL},${coords[0].y.toFixed(1)} L${W - padR},${coords[0].y.toFixed(1)}`
        : '';

  const areaPath =
    coords.length >= 2
      ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padT + innerH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + innerH).toFixed(1)} Z`
      : '';

  const cleanAddr = badgeAddr.trim() || '5EyE5nKGrppK2p4c9J7X2u3L8t2v3m5n9Q2r4S6t8U1v2W3x';
  const badgePath =
    badgeKind === 'network'
      ? '/api/badge/network'
      : badgeKind === 'gas'
        ? '/api/badge/network?metric=gas'
        : badgeKind === 'faucet'
          ? '/api/badge/network?metric=faucet'
          : badgeKind === 'stake'
            ? '/api/badge/network?metric=stake'
            : badgeKind === 'miner'
              ? `/api/badge/miner/${encodeURIComponent(cleanAddr)}`
              : `/api/badge/validator/${encodeURIComponent(cleanAddr)}`;

  const badgeAbsoluteUrl = `https://flopdoctor.xyz${badgePath}`;
  const badgeTargetUrl =
    badgeKind === 'miner'
      ? `https://flopdoctor.xyz/?miner=${encodeURIComponent(cleanAddr)}`
      : badgeKind === 'validator'
        ? `https://flopdoctor.xyz/?tab=validator&validator=${encodeURIComponent(cleanAddr)}`
        : 'https://flopdoctor.xyz';
  const badgeMarkdown = `[![FLOP Doctor Live Status](${badgeAbsoluteUrl})](${badgeTargetUrl})`;

  return (
    <>
      <section className="panel" aria-label="30-day FLOP Testnet telemetry history">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">1-Minute &amp; 30-Day Network Telemetry History</h2>
            <span className="panel-meta mono">
              {history
                ? `${history.stats.pointCount} charted points · ${history.stats.localMinuteCount ?? 0} 1-min VPS ticks + ${history.stats.historicalCount} hourly archived · span ${history.stats.spanHours}h`
                : 'Loading 1-minute persistent observatory + hourly archive…'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
            {([24, 168, 720] as const).map((w) => (
              <button
                key={w}
                type="button"
                className={`btn btn-xs mono ${hours === w ? 'chip-btn-active' : ''}`}
                onClick={() => setHours(w)}
              >
                {w === 24 ? '24h' : w === 168 ? '7d' : '30d'}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => loadHistory(hours)}
              disabled={loading}
            >
              <RefreshCw size={12} className={loading ? 'spin' : ''} />
              <span>Refresh</span>
            </button>
            <a
              href={`/api/v1/history?hours=${hours}&format=md`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-xs mono"
            >
              <span>?format=md</span>
              <ArrowUpRight size={11} />
            </a>
          </div>
        </div>

        <div style={{ padding: '14px 16px', display: 'grid', gap: '12px' }}>
          <div className="control-strip control-strip-4 mono" style={{ marginBottom: 0 }}>
            <div className="control-item">
              <span className="control-k">GAS RANGE</span>
              <span className="control-v">
                {history?.stats.gasMin != null
                  ? `${history.stats.gasMin}x - ${history.stats.gasMax}x`
                  : '--'}
              </span>
              <span className="control-sub">
                {history?.stats.gasAvg != null
                  ? `avg ${history.stats.gasAvg}x · <=25x: ${history.stats.pctTimeUnder25x ?? 0}% · now ${history.latest.feeMultiplier}x`
                  : 'loading…'}
              </span>
            </div>
            <div className="control-item">
              <span className="control-k">FAUCET DRAIN</span>
              <span className="control-v">
                {history?.stats.faucetLatestFlop != null
                  ? `${(history.stats.faucetLatestFlop / 1e6).toFixed(2)}M FLOP`
                  : '--'}
              </span>
              <span className="control-sub">
                {history?.stats.faucetDrainPerHourFlop != null
                  ? `${history.stats.faucetDrainPerHourFlop >= 0 ? '-' : '+'}${Math.abs(history.stats.faucetDrainPerHourFlop / 1e3).toFixed(1)}K/hr${history.stats.estFaucetDaysRemaining != null ? ` (~${history.stats.estFaucetDaysRemaining}d)` : ''}`
                  : 'accumulating hourly points'}
              </span>
            </div>
            <div className="control-item">
              <span className="control-k">HEALTH SCORE</span>
              <span className="control-v">
                {history?.latest.healthScore != null ? `${history.latest.healthScore}/100` : '--'}
              </span>
              <span className="control-sub">
                {history?.stats.healthScoreMin != null
                  ? `min ${history.stats.healthScoreMin} · max ${history.stats.healthScoreMax}`
                  : '6-pillar score'}
              </span>
            </div>
            <div className="control-item">
              <span className="control-k">#4782 STAKE</span>
              <span className="control-v">
                {history?.latest.underBondedCount != null
                  ? `${history.latest.underBondedCount} UB · ${history.latest.zeroMarginCount ?? 0} ZM`
                  : '--'}
              </span>
              <span className="control-sub">
                {history?.latest.activeEarningMiners != null
                  ? `${history.latest.activeEarningMiners.toLocaleString('en-US')} earning miners`
                  : 'live fleet scan'}
              </span>
            </div>
          </div>

          <div className="chip-row" style={{ marginBottom: 0 }}>
            {METRICS.map((m) => (
              <button
                key={m.key}
                type="button"
                className={`chip-btn ${metricKey === m.key ? 'chip-btn-active' : ''}`}
                onClick={() => setMetricKey(m.key)}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div
            style={{
              border: '1px solid var(--border)',
              borderRadius: '8px',
              background: 'rgba(12, 12, 16, 0.72)',
              padding: '10px 12px',
            }}
          >
            {coords.length > 0 ? (
              <svg
                viewBox={`0 0 ${W} ${H}`}
                style={{ width: '100%', height: 'auto', display: 'block' }}
                role="img"
                aria-label={`${metric.label} trend over ${hours} hours`}
              >
                <defs>
                  <linearGradient id="flopHistGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={metric.stroke} stopOpacity="0.28" />
                    <stop offset="100%" stopColor={metric.stroke} stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                {[0, 0.5, 1].map((frac) => {
                  const gy = padT + innerH * frac;
                  const gVal = yMax - ySpan * frac;
                  return (
                    <g key={frac}>
                      <line
                        x1={padL}
                        y1={gy}
                        x2={W - padR}
                        y2={gy}
                        stroke="#27272a"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 6}
                        y={gy + 3}
                        fill="#71717a"
                        fontSize="10"
                        fontFamily="ui-monospace, monospace"
                        textAnchor="end"
                      >
                        {metric.format(gVal)}
                      </text>
                    </g>
                  );
                })}
                {areaPath && <path d={areaPath} fill="url(#flopHistGrad)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke={metric.stroke}
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                {coords
                  .filter((_, idx) => {
                    if (coords.length <= 60) return true;
                    const step = Math.ceil(coords.length / 48);
                    return idx === 0 || idx === coords.length - 1 || idx % step === 0;
                  })
                  .map((c, idx, arr) => (
                    <circle
                      key={`${c.ts}-${idx}`}
                      cx={c.x}
                      cy={c.y}
                      r={idx === arr.length - 1 ? 4 : 2.2}
                      fill={idx === arr.length - 1 ? metric.stroke : '#18181b'}
                      stroke={metric.stroke}
                      strokeWidth="1.5"
                    >
                      <title>{`${c.ts.slice(0, 16).replace('T', ' ')} UTC: ${metric.format(c.val)}`}</title>
                    </circle>
                  ))}
                <text
                  x={padL}
                  y={H - 5}
                  fill="#71717a"
                  fontSize="10"
                  fontFamily="ui-monospace, monospace"
                >
                  {coords[0].ts.slice(5, 16).replace('T', ' ')} UTC
                </text>
                <text
                  x={W - padR}
                  y={H - 5}
                  fill="#e4e4e7"
                  fontSize="10"
                  fontFamily="ui-monospace, monospace"
                  textAnchor="end"
                >
                  Latest: {metric.format(coords[coords.length - 1].val)}
                </text>
              </svg>
            ) : (
              <div className="mono" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-3)', fontSize: '12px' }}>
                {loading ? 'Fetching telemetry archive...' : 'No data points available for this metric yet.'}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="panel" aria-label="Live embeddable SVG status badges">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Live Embeddable SVG Status Badges</h2>
            <span className="panel-meta mono">Zero-JS Shields-style SVGs · Cloudflare edge cached (120s) · GitHub README ready</span>
          </div>
          <a href={badgePath} target="_blank" rel="noreferrer" className="btn btn-xs mono">
            <span>Open SVG</span>
            <ArrowUpRight size={11} />
          </a>
        </div>
        <div style={{ padding: '14px 16px', display: 'grid', gap: '12px' }}>
          <div className="chip-row" style={{ marginBottom: 0 }}>
            {(
              [
                ['network', 'Network Health'],
                ['gas', 'Gas Regime'],
                ['faucet', 'Faucet Treasury'],
                ['stake', 'D-0418 Stake'],
                ['miner', 'Miner Badge'],
                ['validator', 'Validator Badge'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`chip-btn ${badgeKind === k ? 'chip-btn-active' : ''}`}
                onClick={() => setBadgeKind(k)}
              >
                {lbl}
              </button>
            ))}
          </div>

          {(badgeKind === 'miner' || badgeKind === 'validator') && (
            <input
              type="text"
              className="input mono"
              value={badgeAddr}
              onChange={(e) => setBadgeAddr(e.target.value)}
              placeholder={`Enter ${badgeKind} SS58 address (5...) to generate your live badge`}
              aria-label="SS58 address for status badge"
            />
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              background: 'rgba(12, 12, 16, 0.72)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-3)' }}>
                LIVE PREVIEW:
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={badgePath}
                alt="FLOP Doctor Live SVG Status Badge"
                height={22}
                style={{ display: 'block', height: '22px', width: 'auto' }}
              />
            </div>
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => onCopy('badge-md', badgeMarkdown)}
            >
              {copiedId === 'badge-md' ? <Check size={12} /> : <Copy size={12} />}
              <span>{copiedId === 'badge-md' ? 'Copied Markdown' : 'Copy Markdown'}</span>
            </button>
          </div>

          <pre className="code-pre code-pre-wrap mono" style={{ margin: 0, fontSize: '11.5px' }}>
            {badgeMarkdown}
          </pre>
        </div>
      </section>
    </>
  );
}
