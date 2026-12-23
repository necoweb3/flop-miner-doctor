'use client';

import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Cpu,
  Link2,
  Search,
  Server,
  Sparkles,
} from 'lucide-react';
import type { MinerDiagnosticReport } from '@/lib/flop-rpc';
import {
  FLOP_ISSUES_URL,
  buildMinerAiPrompt,
  formatCompactGn,
  pillClass,
  shortHex,
} from './helpers';

interface MinerTabProps {
  minerInput: string;
  endpointInput: string;
  onMinerChange: (v: string) => void;
  onEndpointChange: (v: string) => void;
  onSubmit: () => void;
  loading: boolean;
  error: string | null;
  report: MinerDiagnosticReport | null;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

export function MinerTab({
  minerInput,
  endpointInput,
  onMinerChange,
  onEndpointChange,
  onSubmit,
  loading,
  error,
  report,
  copiedId,
  onCopy,
}: MinerTabProps) {
  return (
    <div className="section-stack">
      <section className="card card-pad" aria-label="Miner diagnostic query">
        <form
          className="search-grid"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <div className="field">
            <label htmlFor="miner-ss58" className="field-label">
              Miner SS58 Address
            </label>
            <input
              id="miner-ss58"
              name="miner"
              type="text"
              className="input mono"
              value={minerInput}
              onChange={(e) => onMinerChange(e.target.value)}
              placeholder="5FQu8YdWnqcSCxFL4r6xRC4NsjK8DAj8nqV2nbhWrvGnQcDh"
              autoComplete="off"
              spellCheck={false}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="miner-endpoint" className="field-label">
              Public Endpoint URL <span style={{ color: 'var(--text-muted)' }}>(optional)</span>
            </label>
            <input
              id="miner-endpoint"
              name="endpoint"
              type="url"
              className="input mono"
              value={endpointInput}
              onChange={(e) => onEndpointChange(e.target.value)}
              placeholder="https://your-miner.example.com"
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
            <Search size={15} />
            <span>{loading ? 'Scanning…' : 'Diagnose'}</span>
          </button>
        </form>
      </section>

      {error && (
        <div className="error-banner" role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {!report && !loading && !error && (
        <section className="card empty-state">
          <div className="empty-icon">
            <Activity size={20} />
          </div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '15px' }}>
            Inspect any FLOP Testnet miner in 10 seconds
          </div>
          <div style={{ maxWidth: '460px', fontSize: '13px' }}>
            Checks live calibration lease, Runtime 1.14.58 GPU probe status, MinerBlockReward
            period payout, zombie slots, and public offer reachability.
          </div>
        </section>
      )}

      {report && (
        <div className="section-stack" aria-live="polite">
          {/* Verdict Header */}
          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <span className={pillClass(report.verdict)}>{report.verdict}</span>
                <span className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {report.summary.pass} pass · {report.summary.warn} warn · {report.summary.fail}{' '}
                  fail · block #{report.network.headBlock.toLocaleString('en-US')}
                </span>
              </div>
              <div className="actions-bar">
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={() => onCopy('miner-ai', buildMinerAiPrompt(report))}
                >
                  {copiedId === 'miner-ai' ? <Check size={14} /> : <Sparkles size={14} />}
                  <span>{copiedId === 'miner-ai' ? 'Prompt Copied' : 'Copy AI Prompt'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onCopy('miner-url', window.location.href)}
                >
                  {copiedId === 'miner-url' ? <Check size={14} /> : <Link2 size={14} />}
                  <span>{copiedId === 'miner-url' ? 'Copied' : 'Share'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onCopy('miner-json', JSON.stringify(report, null, 2))}
                >
                  {copiedId === 'miner-json' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedId === 'miner-json' ? 'Copied' : 'JSON'}</span>
                </button>
              </div>
            </div>
          </section>

          {/* 4-Card Bento KPIs */}
          <div className="bento-grid">
            <div className="bento-card">
              <div className="bento-label">
                <span>GPU Calibration</span>
                <Cpu size={14} style={{ color: 'var(--accent)' }} />
              </div>
              <div className="bento-value mono">
                {report.miner.calibration.recoveryPending
                  ? 'Recovery'
                  : report.miner.gpuProbe?.probed
                    ? `gpu-probe-v${report.miner.gpuProbe.protocolVersion}`
                    : report.miner.calibration.active
                      ? `Legacy v${report.miner.calibration.version}`
                      : 'Inactive'}
              </div>
              <div className="bento-sub mono">
                {report.miner.gpuProbe?.probed
                  ? `${report.miner.gpuProbe.measuredTflops} TFLOP/s · ${report.miner.gpuProbe.deviceCount} GPU`
                  : report.miner.calibration.estDaysRemaining !== null
                    ? `${report.miner.calibration.estDaysRemaining}d left · retained cap`
                    : 'Not calibrated'}
              </div>
            </div>

            <div className="bento-card">
              <div className="bento-label">
                <span>Burst Cap / Slot</span>
                <Activity size={14} style={{ color: 'var(--text-muted)' }} />
              </div>
              <div className="bento-value mono">
                {report.miner.calibration.capGflopsPerSec !== null
                  ? report.miner.calibration.capGflopsPerSec.toLocaleString('en-US')
                  : '0'}
              </div>
              <div className="bento-sub mono">
                {report.miner.reservations.effectivePerSlotCap !== null
                  ? `${report.miner.reservations.effectivePerSlotCap.toLocaleString('en-US')} G_n/blk per slot`
                  : 'G_n/s total capacity'}
              </div>
            </div>

            <div className="bento-card">
              <div className="bento-label">
                <span>Ops Balance</span>
                <Coins size={14} style={{ color: 'var(--text-muted)' }} />
              </div>
              <div className="bento-value mono">
                {report.miner.freeBalanceFlop.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}{' '}
                FLOP
              </div>
              <div className="bento-sub mono">
                Inference: {Number(report.miner.inferenceVouchers).toFixed(4)}
              </div>
            </div>

            <div className="bento-card">
              <div className="bento-label">
                <span>Slots &amp; Endpoint</span>
                <Server size={14} style={{ color: 'var(--text-muted)' }} />
              </div>
              <div className="bento-value mono">
                {report.miner.reservations.activeLive} live · {report.miner.reservations.expiredZombies}{' '}
                exp
              </div>
              <div className="bento-sub mono">
                {report.miner.offerProbe
                  ? report.miner.offerProbe.reachable
                    ? `HTTP ${report.miner.offerProbe.httpStatus} (${report.miner.offerProbe.latencyMs}ms)`
                    : 'Endpoint unreachable'
                  : 'No endpoint probed'}
              </div>
            </div>
          </div>

          {/* MinerBlockReward Period Bento */}
          {report.miner.blockRewards && (
            <section className="card" aria-label="Miner Block Rewards">
              <div className="card-header">
                <div className="card-title-group">
                  <Award size={16} style={{ color: 'var(--accent)' }} />
                  <h2 className="card-title">
                    MinerBlockReward · Period #{report.miner.blockRewards.periodIndex}
                  </h2>
                </div>
                <span className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Settled vouchers: {Number(report.miner.blockRewardVouchers).toFixed(4)} · payout
                  in ~{report.miner.blockRewards.estHoursRemaining}h
                </span>
              </div>
              <div className="card-pad">
                <div className="bento-grid">
                  <div className="bento-card">
                    <span className="bento-label">Credited Coop Work</span>
                    <span className="bento-value mono">
                      {formatCompactGn(report.miner.blockRewards.creditedGn)} G_n
                    </span>
                    <span className="bento-sub mono">
                      {report.miner.blockRewards.rank !== null
                        ? `Rank #${report.miner.blockRewards.rank.toLocaleString('en-US')} / ${report.miner.blockRewards.activeEarningMiners.toLocaleString('en-US')}`
                        : 'Unranked this period'}
                    </span>
                  </div>

                  <div className="bento-card">
                    <span className="bento-label">Pool Share</span>
                    <span className="bento-value mono">
                      {report.miner.blockRewards.sharePct >= 0.01
                        ? `${report.miner.blockRewards.sharePct.toFixed(4)}%`
                        : `${report.miner.blockRewards.sharePct.toFixed(6)}%`}
                    </span>
                    <span className="bento-sub mono">
                      of {formatCompactGn(report.miner.blockRewards.totalPeriodGn)} total
                    </span>
                  </div>

                  <div className="bento-card bento-card-accent">
                    <span className="bento-label">Est. Auto Payout</span>
                    <span className="bento-value mono" style={{ color: 'var(--accent)' }}>
                      ~{report.miner.blockRewards.estPayoutFlop.toFixed(2)} FLOP
                    </span>
                    <span className="bento-sub mono">
                      +{report.miner.blockRewards.estPayoutVouchers.toFixed(2)} vouchers
                    </span>
                  </div>

                  <div className="bento-card">
                    <span className="bento-label">Next Close Block</span>
                    <span className="bento-value mono">
                      #{report.miner.blockRewards.nextPayoutBlock.toLocaleString('en-US')}
                    </span>
                    <span className="bento-sub mono">
                      {report.miner.blockRewards.blocksRemaining.toLocaleString('en-US')} blks left
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Structured Check Rows */}
          <section className="card" aria-label="Miner diagnostic checks">
            <div className="card-header">
              <h2 className="card-title">Diagnostic Checks</h2>
              <span className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                {report.checks.length} checks · spec {report.network.specVersion}
              </span>
            </div>
            <div className="check-list">
              {report.checks.map((c) => {
                const issueNum = c.issueRef?.replace(/^#/, '');
                return (
                  <div key={c.id} className="check-row">
                    <span className={pillClass(c.status)}>
                      {c.status === 'PASS' ? (
                        <CheckCircle2 size={12} />
                      ) : c.status === 'WARN' ? (
                        <AlertTriangle size={12} />
                      ) : (
                        <AlertCircle size={12} />
                      )}
                      {c.status}
                    </span>

                    <div className="check-body">
                      <div className="check-head">
                        <span className="check-name">{c.title}</span>
                        {issueNum && (
                          <a
                            href={`${FLOP_ISSUES_URL}${issueNum}`}
                            target="_blank"
                            rel="noreferrer"
                            className="issue-chip mono"
                          >
                            {c.issueRef}
                          </a>
                        )}
                      </div>
                      <div className="check-desc">{c.detail}</div>
                      {c.remediation && <div className="check-fix-box">{c.remediation}</div>}
                    </div>

                    <div className="check-val mono" title={c.value}>
                      {c.value}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Active & Expired Reservations */}
          {report.miner.reservations.slots.length > 0 && (
            <section className="card" aria-label="Capacity reservations">
              <div className="card-header">
                <h2 className="card-title">
                  Capacity Reservations ({report.miner.reservations.total})
                </h2>
                <span className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {report.miner.reservations.activeLive} live ·{' '}
                  {report.miner.reservations.expiredZombies} expired
                </span>
              </div>
              <div className="table-wrap">
                <table className="clean-table">
                  <thead>
                    <tr>
                      <th>Channel</th>
                      <th>Status</th>
                      <th>Escrow</th>
                      <th>Deadline</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.miner.reservations.slots.map((s) => (
                      <tr key={s.channelId}>
                        <td className="mono">{shortHex(s.channelId)}</td>
                        <td>
                          <span className={s.isExpired ? 'pill pill-fail' : 'pill pill-ok'}>
                            {s.isExpired ? 'EXPIRED' : s.state}
                          </span>
                        </td>
                        <td className="mono">{s.escrowFlop} FLOP</td>
                        <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                          {s.blocksDelta >= 0
                            ? `+${s.blocksDelta.toLocaleString('en-US')} blks`
                            : `${s.blocksDelta.toLocaleString('en-US')} blks ago`}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {s.isExpired ? (
                            <button
                              type="button"
                              className="btn btn-accent btn-sm"
                              onClick={() =>
                                onCopy(`z-${s.channelId}`, `computeChannel.timeout("${s.channelId}")`)
                              }
                            >
                              {copiedId === `z-${s.channelId}` ? (
                                <Check size={12} />
                              ) : (
                                <Copy size={12} />
                              )}
                              <span>
                                {copiedId === `z-${s.channelId}` ? 'Copied' : 'Copy timeout()'}
                              </span>
                            </button>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
                              Active
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
