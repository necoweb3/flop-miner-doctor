'use client';

import { Check, Copy, Link2, Sparkles, Braces, Search } from 'lucide-react';
import type { MinerDiagnosticReport } from '@/lib/flop-rpc';
import { LinkedText } from './LinkedText';
import {
  FLOP_ISSUES_URL,
  SAMPLE_LEGACY_MINER,
  SAMPLE_PROBED_MINER,
  buildMinerAiPrompt,
  formatCompactGn,
  formatFlop,
  formatVoucherDisplay,
  prettifyUnits,
  shortHex,
  statusColorClass,
  statusDotClass,
  verdictRailClass,
  type NetworkSummary,
} from './helpers';

interface MinerTabProps {
  minerInput: string;
  endpointInput: string;
  onMinerChange: (v: string) => void;
  onEndpointChange: (v: string) => void;
  onSubmit: () => void;
  onQuickScan: (addr: string) => void;
  network: NetworkSummary | null;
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
  onQuickScan,
  network,
  loading,
  error,
  report,
  copiedId,
  onCopy,
}: MinerTabProps) {
  const checkById = (id: string) => report?.checks.find((c) => c.id === id);
  const calStatus = checkById('calibration')?.status;
  const capStatus = checkById('burst_cap')?.status;
  const balStatus = checkById('ops_balance')?.status;
  const slotStatus = checkById('zombie_slots')?.status;

  const br = report?.miner.blockRewards ?? null;
  const epochElapsedPct = br
    ? Math.min(
        100,
        Math.max(
          2,
          Math.round(
            ((br.distributionPeriodBlocks - br.blocksRemaining) / br.distributionPeriodBlocks) * 100
          )
        )
      )
    : 0;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Miner Diagnostics</h1>
          <p className="page-desc">
            Inspect calibration lease, <span className="mono">gpu-probe-v1</span> capacity,
            cooperative block rewards, and zombie slots directly from FLOP Testnet RPC.
          </p>
        </div>
      </div>

      <section className="command-deck" aria-label="Miner query">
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
              Public Endpoint <span className="field-opt">(optional HTTPS)</span>
            </label>
            <input
              id="miner-endpoint"
              name="endpoint"
              type="url"
              className="input mono"
              value={endpointInput}
              onChange={(e) => onEndpointChange(e.target.value)}
              placeholder="https://miner.example.com"
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-h38" disabled={loading}>
            <Search size={14} aria-hidden="true" />
            <span>{loading ? 'Scanning…' : 'Inspect Miner'}</span>
          </button>
        </form>

        <div className="sample-row">
          <span className="sample-label">Quick examples:</span>
          <button
            type="button"
            className="sample-chip mono"
            disabled={loading}
            onClick={() => onQuickScan(SAMPLE_PROBED_MINER)}
          >
            Probed RTX A6000 ({SAMPLE_PROBED_MINER.slice(0, 6)}…)
          </button>
          <button
            type="button"
            className="sample-chip mono"
            disabled={loading}
            onClick={() => onQuickScan(SAMPLE_LEGACY_MINER)}
          >
            Legacy Retained Cap ({SAMPLE_LEGACY_MINER.slice(0, 6)}…)
          </button>
        </div>
      </section>

      {error && (
        <div className="notice-err" role="alert">
          {error}
        </div>
      )}

      {!report && !loading && !error && (
        <section className="overview-grid" aria-label="Live FLOP Testnet pulse">
          <div className="overview-card">
            <span className="metric-label">Chain Head</span>
            <span className="overview-val mono">
              {network ? `#${network.headBlock.toLocaleString('en-US')}` : '…'}
            </span>
            <span className="metric-sub mono">
              {network ? `Runtime spec ${network.specVersion}` : 'Connecting to RPC…'}
            </span>
          </div>
          <div className="overview-card">
            <span className="metric-label">Fee Multiplier</span>
            <span
              className={`overview-val mono ${network && network.feeMultiplier >= 50 ? 'val-warn' : ''}`}
            >
              {network ? `${network.feeMultiplier.toFixed(1)}×` : '…'}
            </span>
            <span className="metric-sub mono">
              {network ? `~${(network.feeMultiplier * 0.012).toFixed(2)} FLOP / tx` : 'Live congestion'}
            </span>
          </div>
          <div className="overview-card">
            <span className="metric-label">Probed Fleet</span>
            <span className="overview-val mono">
              {network?.gpuProbeStats
                ? network.gpuProbeStats.count.toLocaleString('en-US')
                : '…'}
            </span>
            <span className="metric-sub mono">
              {network?.gpuProbeStats
                ? `Median ${network.gpuProbeStats.medianTflops} TFLOP/s`
                : 'gpu-probe-v1'}
            </span>
          </div>
          <div className="overview-card">
            <span className="metric-label">
              {network?.blockRewards ? `Period #${network.blockRewards.periodIndex} Pool` : 'Block Rewards'}
            </span>
            <span className="overview-val mono">
              {network?.blockRewards
                ? `${formatCompactGn(network.blockRewards.periodPoolFlop)} FLOP`
                : '…'}
            </span>
            <span className="metric-sub mono">
              {network?.blockRewards
                ? `${network.blockRewards.activeEarningMiners.toLocaleString('en-US')} earning · ~${network.blockRewards.estHoursRemaining}h left`
                : '86,400-block epoch'}
            </span>
          </div>
        </section>
      )}

      {report && (
        <>
          {/* Verdict Banner with Semantic Left Accent Rail & Secondary Outlined Actions */}
          <div className={`panel ${verdictRailClass(report.verdict)}`}>
            <div className="panel-head verdict-head">
              <div className="verdict-left">
                <span className={`${statusColorClass(report.verdict)} tag-pill mono`}>
                  <span className={statusDotClass(report.verdict)} />
                  {report.verdict}
                </span>
                <div className="verdict-counts mono">
                  <span className="vc-ok">{report.summary.pass} pass</span>
                  <span className="sep">·</span>
                  <span className={report.summary.warn > 0 ? 'vc-warn' : ''}>
                    {report.summary.warn} warn
                  </span>
                  <span className="sep">·</span>
                  <span className={report.summary.fail > 0 ? 'vc-fail' : ''}>
                    {report.summary.fail} fail
                  </span>
                  <span className="sep">·</span>
                  <span>#{report.network.headBlock.toLocaleString('en-US')}</span>
                </div>
              </div>

              <div className="btn-group">
                <button
                  type="button"
                  className="btn btn-subtle"
                  onClick={() => onCopy('miner-ai', buildMinerAiPrompt(report))}
                >
                  {copiedId === 'miner-ai' ? <Check size={13} /> : <Sparkles size={13} />}
                  <span>{copiedId === 'miner-ai' ? 'Copied Prompt' : 'Copy for AI'}</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCopy('miner-url', window.location.href)}
                >
                  {copiedId === 'miner-url' ? <Check size={13} /> : <Link2 size={13} />}
                  <span>{copiedId === 'miner-url' ? 'Copied Link' : 'Share'}</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCopy('miner-json', JSON.stringify(report, null, 2))}
                >
                  {copiedId === 'miner-json' ? <Check size={13} /> : <Braces size={13} />}
                  <span>{copiedId === 'miner-json' ? 'Copied' : 'JSON'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Primary 4-KPI Strip with Severity-Aware Indicators */}
          <div className="metric-strip">
            <div className={`metric-cell ${calStatus === 'WARN' ? 'cell-warn' : calStatus === 'FAIL' ? 'cell-fail' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Calibration</span>
                {calStatus && calStatus !== 'PASS' && (
                  <span className={statusDotClass(calStatus)} aria-label={calStatus} />
                )}
              </div>
              <span className="metric-val mono">
                {report.miner.calibration.recoveryPending
                  ? 'Recovery'
                  : report.miner.gpuProbe?.probed
                    ? `gpu-probe-v${report.miner.gpuProbe.protocolVersion}`
                    : report.miner.calibration.active
                      ? `Legacy v${report.miner.calibration.version}`
                      : 'Inactive'}
              </span>
              <span className={`metric-sub mono ${calStatus === 'WARN' ? 'sub-warn' : calStatus === 'FAIL' ? 'sub-fail' : ''}`}>
                {report.miner.gpuProbe?.probed
                  ? `${report.miner.gpuProbe.measuredTflops} TFLOP/s · ${report.miner.gpuProbe.deviceCount} GPU`
                  : report.miner.calibration.estDaysRemaining !== null
                    ? `${report.miner.calibration.estDaysRemaining}d lease remaining`
                    : 'Not calibrated'}
              </span>
            </div>

            <div className={`metric-cell ${capStatus === 'WARN' ? 'cell-warn' : capStatus === 'FAIL' ? 'cell-fail' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Burst Cap</span>
                {capStatus && capStatus !== 'PASS' && (
                  <span className={statusDotClass(capStatus)} aria-label={capStatus} />
                )}
              </div>
              <span className="metric-val mono">
                {report.miner.calibration.capGflopsPerSec !== null
                  ? report.miner.calibration.capGflopsPerSec.toLocaleString('en-US')
                  : '0'}
                <span className="metric-unit"> Gₙ/s</span>
              </span>
              <span className="metric-sub mono">
                {report.miner.reservations.effectivePerSlotCap !== null
                  ? `${report.miner.reservations.effectivePerSlotCap.toLocaleString('en-US')} Gₙ/s per slot`
                  : 'Total hardware cap'}
              </span>
            </div>

            <div className={`metric-cell ${balStatus === 'WARN' ? 'cell-warn' : balStatus === 'FAIL' ? 'cell-fail' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Operating Balance</span>
                {balStatus && balStatus !== 'PASS' && (
                  <span className={statusDotClass(balStatus)} aria-label={balStatus} />
                )}
              </div>
              <span className="metric-val mono">
                {formatFlop(report.miner.freeBalanceFlop)}
                <span className="metric-unit"> FLOP</span>
              </span>
              <span className="metric-sub mono">
                Vouchers: {formatVoucherDisplay(report.miner.inferenceVouchers, 2)}
              </span>
            </div>

            <div className={`metric-cell ${slotStatus === 'WARN' ? 'cell-warn' : slotStatus === 'FAIL' ? 'cell-fail' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Capacity Slots</span>
                {slotStatus && slotStatus !== 'PASS' && (
                  <span className={statusDotClass(slotStatus)} aria-label={slotStatus} />
                )}
              </div>
              <span className="metric-val mono">
                {report.miner.reservations.activeLive} live
                {report.miner.reservations.expiredZombies > 0 && (
                  <span className="val-fail"> · {report.miner.reservations.expiredZombies} exp</span>
                )}
              </span>
              <span className="metric-sub mono">
                {report.miner.offerProbe
                  ? report.miner.offerProbe.reachable
                    ? `Offer HTTP ${report.miner.offerProbe.httpStatus} (${report.miner.offerProbe.latencyMs}ms)`
                    : 'Endpoint unreachable'
                  : 'No endpoint probed'}
              </span>
            </div>
          </div>

          {/* Distinct Epoch Progress & Payout Card (Visually differentiated from top KPI grid) */}
          {br && (
            <section className="epoch-card" aria-label="Miner Block Rewards">
              <div className="epoch-top">
                <div className="epoch-title-wrap">
                  <span className="epoch-badge mono">PERIOD #{br.periodIndex}</span>
                  <h2 className="epoch-heading">MinerBlockReward Epoch</h2>
                </div>
                <div className="epoch-meta mono">
                  <span>Settled lifetime: {formatVoucherDisplay(report.miner.blockRewardVouchers, 2)} vouchers</span>
                  <span className="sep">·</span>
                  <span>~{br.estHoursRemaining}h to block #{br.nextPayoutBlock.toLocaleString('en-US')}</span>
                </div>
              </div>

              <div className="epoch-progress-wrap">
                <div className="epoch-track" aria-hidden="true">
                  <div className="epoch-fill" style={{ width: `${epochElapsedPct}%` }} />
                </div>
                <div className="epoch-track-labels mono">
                  <span>{epochElapsedPct}% elapsed</span>
                  <span>{br.blocksRemaining.toLocaleString('en-US')} blocks remaining</span>
                </div>
              </div>

              <div className="epoch-metrics">
                <div className="epoch-stat">
                  <span className="metric-label">Credited Cooperative Work</span>
                  <span className="epoch-val mono">{formatCompactGn(br.creditedGn)} Gₙ</span>
                  <span className="metric-sub mono">
                    {br.rank !== null
                      ? `Rank #${br.rank.toLocaleString('en-US')} of ${br.activeEarningMiners.toLocaleString('en-US')} earning`
                      : 'Unranked in this period'}
                  </span>
                </div>
                <div className="epoch-stat">
                  <span className="metric-label">Pool Share</span>
                  <span className="epoch-val mono">
                    {br.sharePct >= 0.01 ? `${br.sharePct.toFixed(4)}%` : `${br.sharePct.toFixed(6)}%`}
                  </span>
                  <span className="metric-sub mono">
                    of {formatCompactGn(br.totalPeriodGn)} Gₙ total pool
                  </span>
                </div>
                <div className="epoch-stat epoch-stat-accent">
                  <span className="metric-label">Estimated Auto Payout</span>
                  <span className="epoch-val mono val-ok">
                    ~{formatFlop(br.estPayoutFlop)} FLOP
                  </span>
                  <span className="metric-sub mono">
                    +{formatFlop(br.estPayoutVouchers)} MinerBlockReward vouchers
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* Scannable Checks List — Inline Value Chips Right Next to Titles + Linkified Remediation */}
          <section className="panel" aria-label="Diagnostic checks">
            <div className="panel-head">
              <h2 className="panel-title">Diagnostic Checks</h2>
              <span className="panel-meta mono">
                {report.checks.length} checks · runtime spec {report.network.specVersion}
              </span>
            </div>
            <div className="row-list">
              {report.checks.map((c) => {
                const issueNum = c.issueRef?.replace(/^#/, '');
                return (
                  <div key={c.id} className={`list-row ${c.status !== 'PASS' ? `list-row-${c.status.toLowerCase()}` : ''}`}>
                    <span className={`${statusColorClass(c.status)} status-badge mono`}>
                      <span className={statusDotClass(c.status)} />
                      {c.status}
                    </span>

                    <div className="row-main">
                      <div className="row-head-line">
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
                        <span className="row-val-chip mono">{prettifyUnits(c.value)}</span>
                      </div>
                      <div className="row-desc">
                        <LinkedText text={c.detail} />
                      </div>
                      {c.remediation && (
                        <div className="row-fix">
                          <LinkedText text={c.remediation} />
                        </div>
                      )}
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
                      <th>Deadline Delta</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.miner.reservations.slots.map((s) => (
                      <tr key={s.channelId}>
                        <td className="mono" title={s.channelId}>{shortHex(s.channelId)}</td>
                        <td>
                          <span className={`tag mono ${s.isExpired ? 'tag-fail' : 'tag-ok'}`}>
                            <span
                              className={`status-dot ${s.isExpired ? 'status-dot-fail' : ''}`}
                            />
                            {s.isExpired ? 'EXPIRED' : s.state}
                          </span>
                        </td>
                        <td className="mono">{s.escrowFlop} FLOP</td>
                        <td className="mono" style={{ color: s.isExpired ? 'var(--fail-text)' : 'var(--text-2)' }}>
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
                            <span className="mono" style={{ color: 'var(--text-3)', fontSize: '12px' }}>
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
        </>
      )}
    </>
  );
}
