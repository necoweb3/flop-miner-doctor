'use client';

import { useMemo } from 'react';
import { ArrowUpRight, Check, Copy } from 'lucide-react';
import type { NetworkSummary } from './helpers';
import { FLOP_ISSUES_URL, buildUpgradeAiPrompt } from './helpers';

const GPU_PRESETS = [
  { label: 'GTX 1660S', tflops: '3' },
  { label: 'RTX 3090', tflops: '71' },
  { label: 'RTX 4090', tflops: '165' },
  { label: 'RTX 5090', tflops: '210' },
  { label: 'H100', tflops: '345' },
];

function logPct(val: number, min: number, max: number): number {
  const safeMin = Math.max(1, min);
  const safeMax = Math.max(safeMin + 1, max);
  const clamped = Math.min(safeMax, Math.max(safeMin, val));
  const p = (Math.log10(clamped) - Math.log10(safeMin)) / (Math.log10(safeMax) - Math.log10(safeMin));
  return Math.min(99, Math.max(1, Number((p * 100).toFixed(1))));
}

function pctToLogVal(pct: number, min: number, max: number): number {
  const safeMin = Math.max(1, min);
  const safeMax = Math.max(safeMin + 1, max);
  const ratio = Math.min(1, Math.max(0, pct / 1000));
  const val = Math.pow(10, Math.log10(safeMin) + ratio * (Math.log10(safeMax) - Math.log10(safeMin)));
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
  const stats = network?.gpuProbeStats ?? null;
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
    const minV = stats?.minTflops ?? 2;
    const maxV = stats?.maxTflops ?? 4500;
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
      pinPct: logPct(Math.max(1, tflops), minV, maxV),
      medPct: logPct(stats?.medianTflops ?? 140, minV, maxV),
      p90Pct: logPct(stats?.p90Tflops ?? 550, minV, maxV),
    };
  }, [stats, tflopsInput]);

  const rb = network?.upgradeRunbook ?? null;
  const preFlightCmd =
    rb?.preFlightCli ||
    'curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs -o flop-miner-doctor.mjs && node flop-miner-doctor.mjs --check-probe --miner <YOUR_SS58>';

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">GPU Probe &amp; Upgrade</h1>
          <p className="page-desc">
            Estimate Runtime 1.14.58 capacity (<span className="mono">TFLOP/s × {calc.kappa}</span>)
            and review live release pins before migrating.
          </p>
        </div>
        {stats && (
          <span className="tag tag-ok tag-pill mono">
            <span className="status-dot" />
            {stats.count.toLocaleString('en-US')} miners probed
          </span>
        )}
      </div>

      {/* Calculator Panel */}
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

          <div className="dist-block">
            <div className="dist-head">
              <span>Position on live network distribution (log scale)</span>
              <span className="mono" style={{ color: 'var(--white)' }}>
                {calc.tflops} TFLOP/s
              </span>
            </div>

            <div className="dist-track" aria-hidden="true">
              <div
                className="dist-iqr"
                style={{ left: `${calc.medPct}%`, width: `${Math.max(2, calc.p90Pct - calc.medPct)}%` }}
              />
              <div className="dist-tick" style={{ left: `${calc.medPct}%` }} title="Median" />
              <div className="dist-tick" style={{ left: `${calc.p90Pct}%` }} title="P90" />
              <div className="dist-pin" style={{ left: `${calc.pinPct}%` }} />
            </div>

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

            <div className="dist-legend mono">
              <span>Min {stats ? `${stats.minTflops}` : '—'}</span>
              <span>Median {stats ? `${stats.medianTflops}` : '—'}</span>
              <span>P90 {stats ? `${stats.p90Tflops}` : '—'}</span>
              <span>Max {stats ? `${stats.maxTflops} TFLOP/s` : '—'}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Flat 4-Column Result Strip */}
      <div className="metric-strip">
        <div className="metric-cell">
          <span className="metric-label">Est. Effective Cap</span>
          <span className="metric-val mono">
            {calc.effectiveCap.toLocaleString('en-US')} G_n/s
          </span>
          <span className="metric-sub mono">
            {calc.bondLimited ? 'Bond ceiling (1M)' : 'Measured physical cap'}
          </span>
        </div>

        <div className="metric-cell">
          <span className="metric-label">vs. Network Median</span>
          <span className="metric-val mono">
            {calc.vsMedian !== null ? `${calc.vsMedian}×` : '—'}
          </span>
          <span className="metric-sub mono">
            {stats ? `Median ${stats.medianTflops} TFLOP/s` : 'Loading…'}
          </span>
        </div>

        <div className="metric-cell">
          <span className="metric-label">Migrated Fleet</span>
          <span className="metric-val mono">
            {stats ? stats.count.toLocaleString('en-US') : '—'}
          </span>
          <span className="metric-sub mono">604,800-block lease (~8.8d)</span>
        </div>

        <div className="metric-cell">
          <span className="metric-label">Concurrency Headroom</span>
          <span className="metric-val mono">
            {calc.slots14b > 0
              ? `~${calc.slots14b} × 14B`
              : `${calc.slots17b.toLocaleString('en-US')} × 1.7B`}
          </span>
          <span className="metric-sub mono">
            {calc.slots17b.toLocaleString('en-US')} × 1.7B slots
          </span>
        </div>
      </div>

      {/* Flat Hairline Upgrade Checklist (ZERO Card-Inception) */}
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
              <a
                href={rb.manifestUrl}
                target="_blank"
                rel="noreferrer"
                className="btn mono"
              >
                <span>releases.json</span>
                <ArrowUpRight size={13} />
              </a>
              <a
                href={rb.officialDocUrl}
                target="_blank"
                rel="noreferrer"
                className="btn"
              >
                <span>Official Docs</span>
                <ArrowUpRight size={13} />
              </a>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onCopy('upgrade-ai', buildUpgradeAiPrompt(rb))}
              >
                {copiedId === 'upgrade-ai' ? 'Copied Prompt' : 'Copy for AI'}
              </button>
            </div>
          </div>

          <div className="row-list">
            {rb.keyRules.map((rule, idx) => (
              <div key={rule.id} className="step-row">
                <span className="step-idx mono">0{idx + 1}</span>
                <div className="row-main">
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
                  <div className="row-desc">{rule.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Clean Host Pre-Flight Terminal */}
      <div className="code-box">
        <div className="code-head">
          <span className="mono">Pre-flight check on miner host (driver, CUDA, VRAM, lease)</span>
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => onCopy('probe-cli', preFlightCmd)}
          >
            {copiedId === 'probe-cli' ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedId === 'probe-cli' ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        <pre className="code-pre mono">{preFlightCmd}</pre>
      </div>
    </>
  );
}
