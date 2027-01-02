'use client';

import { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Copy, Sparkles } from 'lucide-react';
import type { NetworkSummary } from './helpers';
import { FLOP_ISSUES_URL, buildUpgradeAiPrompt } from './helpers';
import { LinkedText } from './LinkedText';

const GPU_RENTAL_LINKS = [
  { label: 'Vast.ai', href: 'https://cloud.vast.ai/?ref_id=852603' },
  { label: 'RunPod', href: 'https://runpod.io?ref=egwdpgiy' },
  { label: 'Spheron', href: 'https://www.spheron.network/?via=neco' },
] as const;

const GPU_PRESETS = [
  { label: 'Apple M1/M2', tflops: '2' },
  { label: 'RTX 3090', tflops: '71' },
  { label: 'RTX 4090', tflops: '165' },
  { label: 'RTX 5090', tflops: '210' },
  { label: 'H100 SXM', tflops: '345' },
  { label: '8× B200', tflops: '4500' },
];

function logPct(val: number, min: number, max: number): number {
  const safeMin = Math.max(1, min);
  const safeMax = Math.max(safeMin + 1, max);
  const clamped = Math.min(safeMax, Math.max(safeMin, val));
  const p =
    (Math.log10(clamped) - Math.log10(safeMin)) /
    (Math.log10(safeMax) - Math.log10(safeMin));
  return Math.min(99, Math.max(1, Number((p * 100).toFixed(1))));
}

function pctToLogVal(pct: number, min: number, max: number): number {
  const safeMin = Math.max(1, min);
  const safeMax = Math.max(safeMin + 1, max);
  const ratio = Math.min(1, Math.max(0, pct / 1000));
  const val = Math.pow(
    10,
    Math.log10(safeMin) + ratio * (Math.log10(safeMax) - Math.log10(safeMin))
  );
  return val < 20 ? Number(val.toFixed(1)) : Math.round(val);
}

interface ProbeTabProps {
  tflopsInput: string;
  onTflopsChange: (v: string) => void;
  network: NetworkSummary | null;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

export function ProbeTab({
  tflopsInput,
  onTflopsChange,
  network,
  copiedId,
  onCopy,
}: ProbeTabProps) {
  const [simSeats, setSimSeats] = useState(4);
  const [simEscrow, setSimEscrow] = useState(2.8);
  const [simMaxTurns, setSimMaxTurns] = useState(32);
  const [simMaxDur, setSimMaxDur] = useState(3600);

  const stats = network?.gpuProbeStats ?? null;
  const liveFeeMul = network?.feeMultiplier ?? 100;
  const calc = useMemo(() => {
    const kappa = stats?.kappaFactor ?? 1158.41;
    const raw = Number(tflopsInput);
    const tflops = Number.isFinite(raw) && raw > 0 ? Math.min(raw, 20000) : 0;
    const rawCap = Math.round(tflops * kappa);
    const effectiveCap = Math.min(1_000_000, rawCap);
    const bondLimited = rawCap > 1_000_000;
    const median = stats?.medianTflops ?? 0;
    const vsMedian = median > 0 && tflops > 0 ? Number((tflops / median).toFixed(2)) : null;
    const slots17b = Math.floor(effectiveCap / 11);
    const slots14b = Math.floor(effectiveCap / 14000);
    const minV = stats?.minTflops ?? 1.6;
    const maxV = stats?.maxTflops ?? 8500;
    const bins = stats?.histogram ?? [];
    const maxBinCount = bins.reduce((m, b) => Math.max(m, b.count), 1);
    return {
      kappa,
      tflops,
      effectiveCap,
      bondLimited,
      vsMedian,
      slots17b,
      slots14b,
      minV,
      maxV,
      bins,
      maxBinCount,
      pinPct: logPct(Math.max(1, tflops), minV, maxV),
      medPct: logPct(stats?.medianTflops ?? 155, minV, maxV),
      p90Pct: logPct(stats?.p90Tflops ?? 542, minV, maxV),
    };
  }, [stats, tflopsInput]);

  const seatEcon = useMemo(() => {
    const cap = calc.effectiveCap;
    const perSlotCap = Math.max(1, Math.floor(cap / Math.max(1, simSeats)));
    const channelCeilingGn = perSlotCap * simMaxDur;
    const d0418RequiredFlop = Math.ceil(10_000 + 0.025 * cap);
    const d0418SafeTargetFlop = d0418RequiredFlop + 10;
    const tipFlop = liveFeeMul >= 3 ? 0.1 : 0;
    const evidencePerTurn = Number((liveFeeMul * 0.0117 + tipFlop).toFixed(3));
    const settleFee = Number((liveFeeMul * 0.025 + tipFlop).toFixed(2));
    const minerPayout = Number((simEscrow * 0.85).toFixed(3));
    const fullJobGas = Number((simMaxTurns * evidencePerTurn + settleFee).toFixed(2));
    // Include #4728 ~10% unclosed buyer drag on expected net FLOP per job
    const netPerJob = Number((minerPayout * 0.9 - fullJobGas).toFixed(2));
    const breakEvenTurns =
      evidencePerTurn > 0
        ? Math.max(0, Math.floor((minerPayout - settleFee) / evidencePerTurn))
        : simMaxTurns;
    const ceilingHealthy = channelCeilingGn >= 25_000_000;
    const envSnippet = [
      `# Suggested FLOP miner worker.env tuning (${calc.tflops} TFLOP/s, ${cap.toLocaleString('en-US')} G_n/s)`,
      `MINER_MAX_CONCURRENT_SESSIONS=${simSeats}`,
      `SESSION_OFFER_MIN_ESCROW_FLOP=${simEscrow}`,
      `SESSION_OFFER_MAX_TURNS=${simMaxTurns}`,
      `SESSION_OFFER_MAX_DURATION_BLOCKS=${simMaxDur}`,
      `MINER_TX_TIP_RAW=${liveFeeMul >= 3 ? '100000000000000000' : '0'}`,
      `# D-0418 (#4782) slash-safe stake target: >= ${d0418SafeTargetFlop.toLocaleString('en-US')} FLOP (floor ${d0418RequiredFlop.toLocaleString('en-US')} FLOP)`,
    ].join('\n');
    return {
      perSlotCap,
      channelCeilingGn,
      d0418RequiredFlop,
      d0418SafeTargetFlop,
      evidencePerTurn,
      settleFee,
      fullJobGas,
      netPerJob,
      breakEvenTurns,
      ceilingHealthy,
      envSnippet,
    };
  }, [calc.effectiveCap, calc.tflops, simSeats, simEscrow, simMaxTurns, simMaxDur, liveFeeMul]);

  const rb = network?.upgradeRunbook ?? null;
  const preFlightCopy =
    rb?.preFlightCli ||
    'npx -y flop-miner-doctor --check-probe --miner <YOUR_MINER_SS58>';
  const preFlightDisplay = `npx -y flop-miner-doctor --check-probe --miner <YOUR_MINER_SS58>`;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">GPU Probe &amp; Upgrade</h1>
          <p className="page-desc">
            Simulate Runtime 1.14.58 physical capacity (
            <span className="mono">TFLOP/s × {calc.kappa}</span>) against the live probed fleet and
            verify release pins before upgrading.
          </p>
        </div>
        {stats && (
          <div className="fleet-pill mono">
            <span className="status-dot" />
            <span>{stats.count.toLocaleString('en-US')} miners probed</span>
            <span className="sep">·</span>
            <span>604,800-blk lease</span>
          </div>
        )}
      </div>

      {/* Interactive Calculator + Live 24-Bin SVG Fleet Histogram */}
      <section className="panel" aria-label="gpu-probe-v1 calculator">
        <div className="panel-body">
          <div className="probe-top">
            <div className="field">
              <label htmlFor="tflops-input" className="field-label">
                Measured GPU TFLOP/s
              </label>
              <input
                id="tflops-input"
                type="number"
                min="1"
                max="20000"
                step="1"
                className="input mono"
                value={tflopsInput}
                onChange={(e) => onTflopsChange(e.target.value)}
              />
            </div>

            <div className="field">
              <span className="field-label">Reference Hardware</span>
              <div className="chip-row">
                {GPU_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className={`chip-btn mono ${tflopsInput === p.tflops ? 'chip-btn-active' : ''}`}
                    onClick={() => onTflopsChange(p.tflops)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Fleet Density Histogram (Log Scale) with Proportionally Anchored Median & P90 Labels */}
          <div className="dist-block">
            <div className="dist-head">
              <span>Live on-chain fleet density ({stats ? `${stats.count.toLocaleString('en-US')} miners` : 'loading…'}, log scale)</span>
              <span className="mono" style={{ color: 'var(--white)', fontWeight: 600 }}>
                {calc.tflops.toLocaleString('en-US')} TFLOP/s
              </span>
            </div>

            <div className="hist-stage">
              <svg
                className="hist-svg"
                viewBox="0 0 240 64"
                preserveAspectRatio="none"
                role="img"
                aria-label="Live distribution of probed GPU TFLOP/s across FLOP Testnet miners"
              >
                {/* Highlighted Median..P90 IQR band */}
                <rect
                  x={(calc.medPct / 100) * 240}
                  y={0}
                  width={Math.max(2, ((calc.p90Pct - calc.medPct) / 100) * 240)}
                  height={64}
                  fill="rgba(16, 185, 129, 0.08)"
                />
                {/* 24 live density bars */}
                {calc.bins.length > 0
                  ? calc.bins.map((b, i) => {
                      const h = b.count > 0 ? Math.max(4, (b.count / calc.maxBinCount) * 54) : 2;
                      const inIqr = b.pctStart >= calc.medPct - 2 && b.pctEnd <= calc.p90Pct + 4;
                      return (
                        <rect
                          key={i}
                          x={i * 10 + 1}
                          y={64 - h}
                          width={8}
                          height={h}
                          rx={1.5}
                          fill={
                            b.count === 0
                              ? '#18181f'
                              : inIqr
                                ? 'rgba(52, 211, 153, 0.55)'
                                : '#32323d'
                          }
                        >
                          <title>
                            {b.min}–{b.max} TFLOP/s: {b.count} miners
                          </title>
                        </rect>
                      );
                    })
                  : Array.from({ length: 24 }).map((_, i) => (
                      <rect key={i} x={i * 10 + 1} y={56} width={8} height={8} rx={1.5} fill="#1f1f26" />
                    ))}
                {/* Median & P90 vertical reference hairlines */}
                <line
                  x1={(calc.medPct / 100) * 240}
                  y1={0}
                  x2={(calc.medPct / 100) * 240}
                  y2={64}
                  stroke="#52525b"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
                <line
                  x1={(calc.p90Pct / 100) * 240}
                  y1={0}
                  x2={(calc.p90Pct / 100) * 240}
                  y2={64}
                  stroke="#52525b"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
                {/* User's selected TFLOP/s crosshair */}
                <line
                  x1={(calc.pinPct / 100) * 240}
                  y1={0}
                  x2={(calc.pinPct / 100) * 240}
                  y2={64}
                  stroke="#ffffff"
                  strokeWidth="1.6"
                />
              </svg>

              <input
                type="range"
                aria-label="GPU TFLOP/s (log scale)"
                min="0"
                max="1000"
                step="1"
                className="dist-slider"
                value={Math.round(calc.pinPct * 10)}
                onChange={(e) =>
                  onTflopsChange(String(pctToLogVal(Number(e.target.value), calc.minV, calc.maxV)))
                }
              />

              {/* Proportionally Anchored Axis Labels — Aligned Directly Under Their Real Ticks */}
              <div className="dist-axis mono">
                <span className="axis-min">Min {stats ? stats.minTflops : '—'}</span>
                {stats && (
                  <span
                    className="axis-pin"
                    style={{ left: `${Math.min(72, Math.max(18, calc.medPct))}%` }}
                  >
                    Median {stats.medianTflops}
                  </span>
                )}
                {stats && (
                  <span
                    className="axis-pin"
                    style={{ left: `${Math.min(86, Math.max(calc.medPct + 16, calc.p90Pct))}%` }}
                  >
                    P90 {stats.p90Tflops}
                  </span>
                )}
                <span className="axis-max">
                  Max {stats ? `${stats.maxTflops.toLocaleString('en-US')}` : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* 3-Column Calculator Outputs (Cleanly Separated from Static Network Fleet Stats) */}
          <div className="calc-results">
            <div className="calc-stat">
              <span className="metric-label">Est. Effective Cap</span>
              <span className="metric-val mono">
                {calc.effectiveCap.toLocaleString('en-US')}
                <span className="metric-unit"> Gₙ/s</span>
              </span>
              <span className="metric-sub mono">
                {calc.bondLimited ? 'Bond ceiling (1,000,000 cap)' : 'Measured physical cap'}
              </span>
            </div>

            <div className="calc-stat">
              <span className="metric-label">Relative to Fleet Median</span>
              <span className={`metric-val mono ${calc.vsMedian !== null && calc.vsMedian >= 1 ? 'val-ok' : ''}`}>
                {calc.vsMedian !== null ? `${calc.vsMedian}×` : '—'}
              </span>
              <span className="metric-sub mono">
                {stats ? `Median ${stats.medianTflops} TFLOP/s` : 'Loading…'}
              </span>
            </div>

            <div className="calc-stat">
              <span className="metric-label">Concurrency Headroom</span>
              <span className="metric-val mono">
                {calc.slots14b > 0
                  ? `~${calc.slots14b.toLocaleString('en-US')} × 14B`
                  : `${calc.slots17b.toLocaleString('en-US')} × 1.7B`}
              </span>
              <span className="metric-sub mono">
                {calc.slots17b.toLocaleString('en-US')} × 1.7B slots
              </span>
            </div>
          </div>

          <div
            style={{
              marginTop: '14px',
              paddingTop: '12px',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: '12px', color: 'var(--text-3)' }}>
              Comparing CC &gt;= 8.0 / 16GB+ GPUs?{' '}
              <span className="mono">(affiliate links help cover free hosting · zero ranking impact)</span>
            </span>
            <div className="btn-group">
              {GPU_RENTAL_LINKS.map((g) => (
                <a
                  key={g.label}
                  href={g.href}
                  target="_blank"
                  rel="noreferrer sponsored"
                  className="btn btn-xs"
                >
                  <span>{g.label}</span>
                  <ArrowUpRight size={11} />
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Miner Seat, D-0418 Stake & 100x Gas Economics Simulator */}
      <section className="panel" aria-label="Miner seat, D-0418 stake and gas simulator">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Miner Seat, D-0418 Stake &amp; Gas Simulator</h2>
            <span className="panel-meta mono">
              Live {liveFeeMul.toFixed(1)}× gas · #4782 stake floor · #4384 per-channel ceiling · #4728 10% unclosed drag
            </span>
          </div>
          <button
            type="button"
            className="btn btn-xs btn-subtle"
            onClick={() => onCopy('sim-env', seatEcon.envSnippet)}
          >
            {copiedId === 'sim-env' ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedId === 'sim-env' ? 'Copied worker.env' : 'Copy worker.env'}</span>
          </button>
        </div>

        <div className="panel-body">
          <div className="sim-controls-grid">
            <div className="field">
              <span className="field-label">Concurrent Seats</span>
              <div className="chip-row">
                {[2, 3, 4, 6, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`chip-btn mono ${simSeats === n ? 'chip-btn-active' : ''}`}
                    onClick={() => setSimSeats(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field-label">Signed minEscrow (FLOP)</span>
              <div className="chip-row">
                {[1.0, 2.0, 2.8, 6.0].map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`chip-btn mono ${simEscrow === v ? 'chip-btn-active' : ''}`}
                    onClick={() => setSimEscrow(v)}
                  >
                    {v.toFixed(1)}F
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field-label">Max Turns</span>
              <div className="chip-row">
                {[15, 20, 32, 48].map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`chip-btn mono ${simMaxTurns === t ? 'chip-btn-active' : ''}`}
                    onClick={() => setSimMaxTurns(t)}
                  >
                    {t}t
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field-label">Offer Window (blocks)</span>
              <div className="chip-row">
                {[3600, 7200, 14400].map((w) => (
                  <button
                    key={w}
                    type="button"
                    className={`chip-btn mono ${simMaxDur === w ? 'chip-btn-active' : ''}`}
                    onClick={() => setSimMaxDur(w)}
                  >
                    {(w / 1000).toFixed(1)}k
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="calc-results-4">
            <div className="calc-stat">
              <span className="metric-label">D-0418 Stake Floor (#4782)</span>
              <span className="metric-val mono">
                {seatEcon.d0418RequiredFlop.toLocaleString('en-US')}
                <span className="metric-unit"> F</span>
              </span>
              <span className="metric-sub mono">
                Slash-safe (+10F): {seatEcon.d0418SafeTargetFlop.toLocaleString('en-US')} F
              </span>
            </div>

            <div className="calc-stat">
              <span className="metric-label">Per-Slot / Channel Cap</span>
              <span className={`metric-val mono ${seatEcon.ceilingHealthy ? 'val-ok' : 'val-warn'}`}>
                {(seatEcon.channelCeilingGn / 1e6).toFixed(1)}M
                <span className="metric-unit"> Gₙ</span>
              </span>
              <span className="metric-sub mono">
                {seatEcon.perSlotCap.toLocaleString('en-US')} Gₙ/s/seat · {seatEcon.ceilingHealthy ? '#4384 safe' : 'tight ceiling'}
              </span>
            </div>

            <div className="calc-stat">
              <span className="metric-label">Full-Turn Gas Cost</span>
              <span className="metric-val mono">
                ~{seatEcon.fullJobGas.toFixed(1)}
                <span className="metric-unit"> FLOP</span>
              </span>
              <span className="metric-sub mono">
                ~{seatEcon.evidencePerTurn}F/turn + ~{seatEcon.settleFee}F settle
              </span>
            </div>

            <div className="calc-stat">
              <span className="metric-label">Est. Net / Job (incl. #4728)</span>
              <span className={`metric-val mono ${seatEcon.netPerJob >= 0 ? 'val-ok' : 'val-warn'}`}>
                {seatEcon.netPerJob >= 0 ? '+' : ''}
                {seatEcon.netPerJob.toFixed(1)}
                <span className="metric-unit"> F</span>
              </span>
              <span className="metric-sub mono">
                Break-even: {seatEcon.breakEvenTurns} turns at {liveFeeMul.toFixed(0)}×
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Severity-Differentiated Upgrade Runbook */}
      {rb && (
        <section className="panel" aria-label="Safe upgrade checklist">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Upgrade Runbook</h2>
              <span className="panel-meta mono">
                worker v{rb.components.minerWorker.latest} · vllm-toploc v
                {rb.components.minerVllmToploc.latest} · cli v{rb.components.cli.latest}
              </span>
            </div>

            <div className="btn-group">
              <a href={rb.manifestUrl} target="_blank" rel="noreferrer" className="btn mono">
                <span>releases.json</span>
                <ArrowUpRight size={13} />
              </a>
              <a href={rb.officialDocUrl} target="_blank" rel="noreferrer" className="btn">
                <span>Official Docs</span>
                <ArrowUpRight size={13} />
              </a>
              <button
                type="button"
                className="btn btn-subtle"
                onClick={() => onCopy('upgrade-ai', buildUpgradeAiPrompt(rb))}
              >
                {copiedId === 'upgrade-ai' ? <Check size={13} /> : <Sparkles size={13} />}
                <span>{copiedId === 'upgrade-ai' ? 'Copied Prompt' : 'Copy for AI'}</span>
              </button>
            </div>
          </div>

          <div className="row-list">
            {rb.keyRules.map((rule, idx) => (
              <div
                key={rule.id}
                className={`step-row ${rule.severity === 'CRITICAL' ? 'step-row-critical' : ''}`}
              >
                <span className="step-idx mono">0{idx + 1}</span>
                <div className="row-main">
                  <div className="row-head-line">
                    <div className="row-title-line">
                      <span className="row-title">{rule.title}</span>
                      {rule.ref && (
                        <a
                          href={`${FLOP_ISSUES_URL}${rule.ref.replace(/^#/, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="row-ref mono"
                        >
                          {rule.ref}
                        </a>
                      )}
                    </div>
                    <span
                      className={`sev-pill mono ${rule.severity === 'CRITICAL' ? 'sev-critical' : 'sev-important'}`}
                    >
                      {rule.severity}
                    </span>
                  </div>
                  <div className="row-desc">
                    <LinkedText text={rule.detail} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Non-Clipping Multi-Line Wrapped Pre-Flight Terminal */}
      <div className="code-box">
        <div className="code-head">
          <span className="mono">Pre-flight check on miner host (driver, CUDA, VRAM, lease)</span>
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => onCopy('probe-cli', preFlightCopy)}
          >
            {copiedId === 'probe-cli' ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedId === 'probe-cli' ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        <pre className="code-pre code-pre-wrap mono">{preFlightDisplay}</pre>
      </div>
    </>
  );
}
