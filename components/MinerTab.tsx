'use client';

import { Check, Copy } from 'lucide-react';
import type { MinerDiagnosticReport } from '@/lib/flop-rpc';
import {
  FLOP_ISSUES_URL,
  buildMinerAiPrompt,
  formatCompactGn,
  shortHex,
  statusColorClass,
  statusDotClass,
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
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Miner Diagnostics</h1>
          <p className="page-desc">
            Audit on-chain calibration lease, gpu-probe-v1 status, block rewards, and zombie slots.
          </p>
        </div>
      </div>

      <form
        className="query-bar"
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
            Public Endpoint <span className="field-opt">(optional)</span>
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

        <button type="submit" className="btn btn-primary btn-h38" disabled={loading}>
          {loading ? 'Scanning…' : 'Inspect Miner'}
        </button>
      </form>

      {error && (
        <div className="notice-err" role="alert">
          {error}
        </div>
      )}

      {!report && !loading && !error && (
        <div className="empty-panel">
          Enter any FLOP Testnet miner SS58 address above to query live chain state and optional
          HTTPS offer readiness.
        </div>
      )}

      {report && (
        <>
          {/* Compact Status + Actions Bar */}
          <div className="panel">
            <div className="panel-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <span className={`${statusColorClass(report.verdict)} tag-pill mono`}>
                  <span className={statusDotClass(report.verdict)} />
                  {report.verdict}
                </span>
                <span className="mono panel-meta">
                  {report.summary.pass} pass · {report.summary.warn} warn · {report.summary.fail}{' '}
                  fail · #{report.network.headBlock.toLocaleString('en-US')}
                </span>
              </div>

              <div className="btn-group">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onCopy('miner-ai', buildMinerAiPrompt(report))}
                >
                  {copiedId === 'miner-ai' ? 'Copied Prompt' : 'Copy for AI'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCopy('miner-url', window.location.href)}
                >
                  {copiedId === 'miner-url' ? 'Copied Link' : 'Share Link'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCopy('miner-json', JSON.stringify(report, null, 2))}
                >
                  {copiedId === 'miner-json' ? 'Copied' : 'JSON'}
                </button>
              </div>
            </div>
          </div>

          {/* Flat 4-Column Hairline Metric Strip */}
          <div className="metric-strip">
            <div className="metric-cell">
              <span className="metric-label">Calibration</span>
              <span className="metric-val mono">
                {report.miner.calibration.recoveryPending
                  ? 'Recovery'
                  : report.miner.gpuProbe?.probed
                    ? `gpu-probe-v${report.miner.gpuProbe.protocolVersion}`
                    : report.miner.calibration.active
                      ? `Legacy v${report.miner.calibration.version}`
                      : 'Inactive'}
              </span>
              <span className="metric-sub mono">
                {report.miner.gpuProbe?.probed
                  ? `${report.miner.gpuProbe.measuredTflops} TFLOP/s · ${report.miner.gpuProbe.deviceCount} GPU`
                  : report.miner.calibration.estDaysRemaining !== null
                    ? `${report.miner.calibration.estDaysRemaining}d remaining`
                    : 'Not calibrated'}
              </span>
            </div>

            <div className="metric-cell">
              <span className="metric-label">Burst Cap</span>
              <span className="metric-val mono">
                {report.miner.calibration.capGflopsPerSec !== null
                  ? report.miner.calibration.capGflopsPerSec.toLocaleString('en-US')
                  : '0'}
              </span>
              <span className="metric-sub mono">
                {report.miner.reservations.effectivePerSlotCap !== null
                  ? `${report.miner.reservations.effectivePerSlotCap.toLocaleString('en-US')} G_n/blk per slot`
                  : 'G_n/s total'}
              </span>
            </div>

            <div className="metric-cell">
              <span className="metric-label">Operating Balance</span>
              <span className="metric-val mono">
                {report.miner.freeBalanceFlop.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}{' '}
                FLOP
              </span>
              <span className="metric-sub mono">
                Inference: {Number(report.miner.inferenceVouchers).toFixed(4)}
              </span>
            </div>

            <div className="metric-cell">
              <span className="metric-label">Slots &amp; Offer</span>
              <span className="metric-val mono">
                {report.miner.reservations.activeLive} live / {report.miner.reservations.expiredZombies}{' '}
                exp
              </span>
              <span className="metric-sub mono">
                {report.miner.offerProbe
                  ? report.miner.offerProbe.reachable
                    ? `HTTP ${report.miner.offerProbe.httpStatus} (${report.miner.offerProbe.latencyMs}ms)`
                    : 'Endpoint unreachable'
                  : 'No endpoint probed'}
              </span>
            </div>
          </div>

          {/* MinerBlockReward Flat Strip */}
          {report.miner.blockRewards && (
            <section className="panel" aria-label="Miner Block Rewards">
              <div className="panel-head">
                <h2 className="panel-title">
                  MinerBlockReward · Period #{report.miner.blockRewards.periodIndex}
                </h2>
                <span className="panel-meta mono">
                  Settled: {Number(report.miner.blockRewardVouchers).toFixed(4)} vouchers · close
                  in ~{report.miner.blockRewards.estHoursRemaining}h
                </span>
              </div>
              <div
                className="metric-strip"
                style={{ border: 'none', borderRadius: 0 }}
              >
                <div className="metric-cell">
                  <span className="metric-label">Credited Coop Work</span>
                  <span className="metric-val mono">
                    {formatCompactGn(report.miner.blockRewards.creditedGn)} G_n
                  </span>
                  <span className="metric-sub mono">
                    {report.miner.blockRewards.rank !== null
                      ? `Rank #${report.miner.blockRewards.rank.toLocaleString('en-US')} of ${report.miner.blockRewards.activeEarningMiners.toLocaleString('en-US')}`
                      : 'Unranked'}
                  </span>
                </div>
                <div className="metric-cell">
                  <span className="metric-label">Pool Share</span>
                  <span className="metric-val mono">
                    {report.miner.blockRewards.sharePct >= 0.01
                      ? `${report.miner.blockRewards.sharePct.toFixed(4)}%`
                      : `${report.miner.blockRewards.sharePct.toFixed(6)}%`}
                  </span>
                  <span className="metric-sub mono">
                    of {formatCompactGn(report.miner.blockRewards.totalPeriodGn)} total
                  </span>
                </div>
                <div className="metric-cell">
                  <span className="metric-label">Est. Auto Payout</span>
                  <span className="metric-val mono">
                    ~{report.miner.blockRewards.estPayoutFlop.toFixed(2)} FLOP
                  </span>
                  <span className="metric-sub mono">
                    +{report.miner.blockRewards.estPayoutVouchers.toFixed(2)} vouchers
                  </span>
                </div>
                <div className="metric-cell">
                  <span className="metric-label">Close Block</span>
                  <span className="metric-val mono">
                    #{report.miner.blockRewards.nextPayoutBlock.toLocaleString('en-US')}
                  </span>
                  <span className="metric-sub mono">
                    {report.miner.blockRewards.blocksRemaining.toLocaleString('en-US')} blks left
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* Diagnostic Checks — Flat Hairline Rows */}
          <section className="panel" aria-label="Diagnostic checks">
            <div className="panel-head">
              <h2 className="panel-title">Checks</h2>
              <span className="panel-meta mono">
                {report.checks.length} total · spec {report.network.specVersion}
              </span>
            </div>
            <div className="row-list">
              {report.checks.map((c) => {
                const issueNum = c.issueRef?.replace(/^#/, '');
                return (
                  <div key={c.id} className="list-row">
                    <span className={`${statusColorClass(c.status)} mono`}>
                      <span className={statusDotClass(c.status)} />
                      {c.status}
                    </span>

                    <div className="row-main">
                      <div className="row-title-line">
                        <span className="row-title">{c.title}</span>
                        {issueNum && (
                          <a
                            href={`${FLOP_ISSUES_URL}${issueNum}`}
                            target="_blank"
                            rel="noreferrer"
                            className="row-ref mono"
                          >
                            {c.issueRef}
                          </a>
                        )}
                      </div>
                      <div className="row-desc">{c.detail}</div>
                      {c.remediation && <div className="row-fix">{c.remediation}</div>}
                    </div>

                    <div className="row-val mono" title={c.value}>
                      {c.value}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Capacity Reservations Table */}
          {report.miner.reservations.slots.length > 0 && (
            <section className="panel" aria-label="Capacity reservations">
              <div className="panel-head">
                <h2 className="panel-title">
                  Capacity Reservations ({report.miner.reservations.total})
                </h2>
                <span className="panel-meta mono">
                  {report.miner.reservations.activeLive} live ·{' '}
                  {report.miner.reservations.expiredZombies} expired
                </span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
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
                          <span className={`tag mono ${s.isExpired ? 'tag-fail' : 'tag-ok'}`}>
                            <span
                              className={`status-dot ${s.isExpired ? 'status-dot-fail' : ''}`}
                            />
                            {s.isExpired ? 'EXPIRED' : s.state}
                          </span>
                        </td>
                        <td className="mono">{s.escrowFlop} FLOP</td>
                        <td className="mono" style={{ color: 'var(--text-2)' }}>
                          {s.blocksDelta >= 0
                            ? `+${s.blocksDelta.toLocaleString('en-US')} blks`
                            : `${s.blocksDelta.toLocaleString('en-US')} blks`}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {s.isExpired ? (
                            <button
                              type="button"
                              className="btn btn-xs"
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
                            <span style={{ color: 'var(--text-3)' }}>Active</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
