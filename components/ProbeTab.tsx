'use client';

import { useMemo } from 'react';
import {
  Check,
  Copy,
  Cpu,
  ExternalLink,
  Gauge,
  Layers,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import type { NetworkSummary } from './helpers';
import { FLOP_ISSUES_URL, buildUpgradeAiPrompt } from './helpers';

const GPU_PRESETS = [
  { label: 'GTX 1660S', sub: '~3', tflops: '3' },
  { label: 'RTX 3090', sub: '~71', tflops: '71' },
  { label: 'RTX 4090', sub: '~165', tflops: '165' },
  { label: 'RTX 5090', sub: '~210', tflops: '210' },
  { label: 'H100', sub: '~345', tflops: '345' },
];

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
  const calc = useMemo(() => {
    const kappa = network?.gpuProbeStats?.kappaFactor ?? 1158.41;
    const raw = Number(tflopsInput);
    const tflops = Number.isFinite(raw) && raw > 0 ? Math.min(raw, 20000) : 0;
    const rawCap = Math.round(tflops * kappa);
    const effectiveCap = Math.min(1_000_000, rawCap);
    const bondLimited = rawCap > 1_000_000;
    const median = network?.gpuProbeStats?.medianTflops ?? 0;
    const vsMedian = median > 0 && tflops > 0 ? Number((tflops / median).toFixed(2)) : null;
    const slots17b = Math.floor(effectiveCap / 11);
    const slots14b = Math.floor(effectiveCap / 14000);
    return { kappa, tflops, effectiveCap, bondLimited, vsMedian, slots17b, slots14b };
  }, [network?.gpuProbeStats, tflopsInput]);

  const rb = network?.upgradeRunbook ?? null;
  const preFlightCmd =
    rb?.preFlightCli ||
    'curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs -o flop-miner-doctor.mjs && node flop-miner-doctor.mjs --check-probe --miner <YOUR_SS58>';

  return (
    <div className="section-stack">
      {/* Interactive Cap Calculator */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <Cpu size={16} style={{ color: 'var(--accent)' }} />
            <div>
              <h2 className="card-title">gpu-probe-v1 Cap Estimator</h2>
              <p className="card-sub">
                Runtime 1.14.58 measures physical GPU TFLOP/s (cap = TFLOP/s ×{' '}
                <span className="mono">{calc.kappa}</span>, 604,800-block lease).
              </p>
            </div>
          </div>
          {network?.gpuProbeStats && (
            <span className="pill pill-ok mono">
              {network.gpuProbeStats.count.toLocaleString('en-US')} probed live
            </span>
          )}
        </div>

        <div className="card-pad">
          <div className="probe-controls">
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
              <span className="field-label">Reference GPUs</span>
              <div className="preset-chips">
                {GPU_PRESETS.map((p) => {
                  const active = tflopsInput === p.tflops;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      className={`preset-chip mono ${active ? 'preset-chip-active' : ''}`}
                      onClick={() => onTflopsChange(p.tflops)}
                    >
                      {p.label} ({p.sub})
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="slider-wrap">
            <input
              type="range"
              aria-label="GPU TFLOP/s slider"
              min="1"
              max="600"
              step="1"
              className="tflops-slider"
              value={Math.min(600, Math.max(1, Math.round(calc.tflops || 1)))}
              onChange={(e) => onTflopsChange(e.target.value)}
            />
            <div className="slider-scale mono">
              <span>1 TFLOP/s</span>
              <span>
                Median:{' '}
                {network?.gpuProbeStats ? `${network.gpuProbeStats.medianTflops}` : '—'}
              </span>
              <span>
                P90: {network?.gpuProbeStats ? `${network.gpuProbeStats.p90Tflops}` : '—'}
              </span>
              <span>600+ TFLOP/s</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Card Bento Results */}
      <div className="bento-grid">
        <div className="bento-card bento-card-accent">
          <div className="bento-label">
            <span>Est. Effective Cap</span>
            <Gauge size={14} style={{ color: 'var(--accent)' }} />
          </div>
          <div className="bento-value mono" style={{ color: 'var(--accent)' }}>
            {calc.effectiveCap.toLocaleString('en-US')} G_n/s
          </div>
          <div className="bento-sub mono">
            {calc.bondLimited ? 'Bond cap ceiling (1M)' : 'Measured physical cap'}
          </div>
        </div>

        <div className="bento-card">
          <div className="bento-label">
            <span>vs. Live Median</span>
            <Cpu size={14} style={{ color: 'var(--text-muted)' }} />
          </div>
          <div className="bento-value mono">
            {calc.vsMedian !== null ? `${calc.vsMedian}× median` : '—'}
          </div>
          <div className="bento-sub mono">
            {network?.gpuProbeStats
              ? `med ${network.gpuProbeStats.medianTflops} · p90 ${network.gpuProbeStats.p90Tflops}`
              : 'Loading stats…'}
          </div>
        </div>

        <div className="bento-card">
          <div className="bento-label">
            <span>Migrated Miners</span>
            <Users size={14} style={{ color: 'var(--text-muted)' }} />
          </div>
          <div className="bento-value mono">
            {network?.gpuProbeStats ? network.gpuProbeStats.count.toLocaleString('en-US') : '—'}
          </div>
          <div className="bento-sub mono">
            {network?.gpuProbeStats
              ? `${network.gpuProbeStats.minTflops}–${network.gpuProbeStats.maxTflops} TFLOP/s`
              : 'On-chain records'}
          </div>
        </div>

        <div className="bento-card">
          <div className="bento-label">
            <span>Slot Headroom</span>
            <Layers size={14} style={{ color: 'var(--text-muted)' }} />
          </div>
          <div className="bento-value mono">
            {calc.slots14b > 0
              ? `~${calc.slots14b} × 14B`
              : `${calc.slots17b.toLocaleString('en-US')} × 1.7B`}
          </div>
          <div className="bento-sub mono">
            {calc.slots17b.toLocaleString('en-US')} × 1.7B (11 G_n/s)
          </div>
        </div>
      </div>

      {/* Zero-Cap-Loss Upgrade Runbook */}
      {rb && (
        <section className="card" aria-label="Official upgrade runbook">
          <div className="card-header">
            <div className="card-title-group">
              <ShieldAlert size={16} style={{ color: 'var(--accent)' }} />
              <div>
                <h2 className="card-title">Safe Upgrade Checklist</h2>
                <p className="card-sub">
                  Live versions from <span className="mono">releases.json</span> + rules so you
                  never lose your active cap.
                </p>
              </div>
            </div>

            <div className="actions-bar">
              <a
                href={rb.officialDocUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
              >
                <ExternalLink size={14} />
                <span>Official Docs</span>
              </a>
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => onCopy('upgrade-ai', buildUpgradeAiPrompt(rb))}
              >
                {copiedId === 'upgrade-ai' ? <Check size={14} /> : <Sparkles size={14} />}
                <span>{copiedId === 'upgrade-ai' ? 'Prompt Copied' : 'Copy AI Prompt'}</span>
              </button>
            </div>
          </div>

          <div className="card-pad section-stack">
            <div className="release-pills mono">
              <span className="release-pill">
                worker: <strong style={{ color: 'var(--accent)' }}>v{rb.components.minerWorker.latest}</strong>
              </span>
              <span className="release-pill">
                vllm-toploc: <strong>v{rb.components.minerVllmToploc.latest}</strong>
              </span>
              <span className="release-pill">
                cli: <strong>v{rb.components.cli.latest}</strong>
              </span>
              <a
                href={rb.manifestUrl}
                target="_blank"
                rel="noreferrer"
                className="release-pill release-pill-link"
              >
                <span>releases.json</span>
                <ExternalLink size={11} />
              </a>
            </div>

            <div className="rule-grid">
              {rb.keyRules.map((rule, i) => (
                <div key={rule.id} className="rule-card">
                  <div className="rule-card-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="rule-num mono">0{i + 1}</span>
                      <span className="rule-title">{rule.title}</span>
                    </div>
                    {rule.ref && (
                      <a
                        href={`${FLOP_ISSUES_URL}${rule.ref.replace(/^#/, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="issue-chip mono"
                      >
                        {rule.ref}
                      </a>
                    )}
                  </div>
                  <p className="rule-desc">{rule.detail}</p>
                </div>
              ))}
            </div>

            <div className="code-shell">
              <div className="code-bar">
                <span className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  Host Pre-Flight Check (driver, CUDA, VRAM, lease countdown)
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onCopy('probe-cli', preFlightCmd)}
                >
                  {copiedId === 'probe-cli' ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedId === 'probe-cli' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="code-pre mono">{preFlightCmd}</pre>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
