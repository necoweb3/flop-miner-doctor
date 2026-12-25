'use client';

import { Braces, Check, Copy, Link2, Search, Sparkles, Star, X } from 'lucide-react';
import type { AgentDiagnosticReport } from '@/lib/flop-rpc';
import { LinkedText } from './LinkedText';
import type { SavedAccount } from './useWatchlist';
import {
  FLOP_ISSUES_URL,
  SAMPLE_AGENT,
  buildAgentAiPrompt,
  formatFlop,
  formatVoucherDisplay,
  prettifyUnits,
  shortHex,
  shortSs58,
  statusColorClass,
  statusDotClass,
  verdictRailClass,
  type NetworkSummary,
} from './helpers';

interface AgentTabProps {
  agentInput: string;
  channelsInput: string;
  onAgentChange: (v: string) => void;
  onChannelsChange: (v: string) => void;
  onSubmit: () => void;
  onQuickScan: (addr: string) => void;
  network: NetworkSummary | null;
  loading: boolean;
  error: string | null;
  report: AgentDiagnosticReport | null;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  savedAgents: SavedAccount[];
  recentAgents: string[];
  isSaved: boolean;
  onToggleSave: () => void;
  onRemoveSaved: (addr: string) => void;
}

export function AgentTab({
  agentInput,
  channelsInput,
  onAgentChange,
  onChannelsChange,
  onSubmit,
  onQuickScan,
  network,
  loading,
  error,
  report,
  copiedId,
  onCopy,
  savedAgents,
  recentAgents,
  isSaved,
  onToggleSave,
  onRemoveSaved,
}: AgentTabProps) {
  const balStatus = report?.checks.find((c) => c.id === 'agent_balance')?.status;
  const resStatus = report?.checks.find((c) => c.id === 'agent_rescue')?.status;
  const gateStatus = report?.checks.find((c) => c.id === 'refill_gate')?.status;
  const sg = report?.agent.spendGate ?? null;
  const gatePct = sg?.indexerOk
    ? Math.min(100, Math.round(((sg.latestEstMinerPaidFlop ?? 0) / sg.thresholdFlop) * 100))
    : 0;
  const filteredRecents = recentAgents.filter(
    (addr) => !savedAgents.some((s) => s.address === addr)
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Agent Channel Rescue</h1>
          <p className="page-desc">
            Compare locked channel escrow against live <span className="mono">paymentInfo()</span>{' '}
            timeout fees and verify your live <span className="mono">0.425 FLOP</span> faucet
            spend gate.
          </p>
        </div>
      </div>

      <section className="command-deck" aria-label="Agent query">
        <form
          className="query-bar"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <div className="field">
            <label htmlFor="agent-ss58" className="field-label">
              Agent SS58 Address
            </label>
            <input
              id="agent-ss58"
              name="agent"
              type="text"
              className="input mono"
              value={agentInput}
              onChange={(e) => onAgentChange(e.target.value)}
              placeholder="5DxtD3YvTFRWgSev2YvBo9QvSvSTb3svTnHs1uQLRz6KqT2q"
              autoComplete="off"
              spellCheck={false}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="agent-channels" className="field-label">
              Channel IDs <span className="field-opt">(optional 0x…)</span>
            </label>
            <input
              id="agent-channels"
              name="channels"
              type="text"
              className="input mono"
              value={channelsInput}
              onChange={(e) => onChannelsChange(e.target.value)}
              placeholder="Auto-scans recent history"
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-h38" disabled={loading}>
            <Search size={14} aria-hidden="true" />
            <span>{loading ? 'Scanning…' : 'Scan Agent'}</span>
          </button>
        </form>

        <div className="sample-row">
          <span className="sample-label">Quick example:</span>
          <button
            type="button"
            className="sample-chip mono"
            disabled={loading}
            onClick={() => onQuickScan(SAMPLE_AGENT)}
          >
            Testnet Agent ({SAMPLE_AGENT.slice(0, 6)}…)
          </button>
          {network && (
            <span className="sample-hint mono">
              Live open gas ~{(network.feeMultiplier * 0.012).toFixed(2)} FLOP · timeout ~
              {(network.feeMultiplier * 0.0138).toFixed(2)} FLOP
            </span>
          )}
        </div>

        {(savedAgents.length > 0 || filteredRecents.length > 0) && (
          <div className="watchlist-row">
            {savedAgents.length > 0 ? (
              <div className="watchlist-group">
                <span className="sample-label watchlist-label">
                  <Star size={11} aria-hidden="true" />
                  <span>Saved ({savedAgents.length}):</span>
                </span>
                {savedAgents.map((a) => (
                  <span key={a.address} className="saved-pill mono">
                    <button
                      type="button"
                      className="saved-pill-main"
                      disabled={loading}
                      onClick={() => onQuickScan(a.address)}
                      title={a.address}
                    >
                      {a.lastVerdict && (
                        <span className={statusDotClass(a.lastVerdict)} aria-hidden="true" />
                      )}
                      <span>{shortSs58(a.address)}</span>
                    </button>
                    <button
                      type="button"
                      className="saved-pill-del"
                      aria-label={`Remove ${a.address} from watchlist`}
                      onClick={() => onRemoveSaved(a.address)}
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <div className="watchlist-group">
                <span className="sample-label">Recent:</span>
                {filteredRecents.slice(0, 3).map((addr) => (
                  <button
                    key={addr}
                    type="button"
                    className="sample-chip mono"
                    disabled={loading}
                    onClick={() => onQuickScan(addr)}
                  >
                    {shortSs58(addr)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {error && (
        <div className="notice-err" role="alert">
          {error}
        </div>
      )}

      {!report && !loading && !error && (
        <div className="empty-panel">
          Paste any FLOP Testnet agent SS58 address above (or click the live example) to inspect
          locked channels, exact <span className="mono">paymentInfo()</span> timeout fees,
          break-even gas multipliers, and the live <span className="mono">0.425 FLOP</span> faucet
          spend-gate meter.
        </div>
      )}

      {report && (
        <>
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
                  className={`btn ${isSaved ? 'btn-saved' : ''}`}
                  onClick={onToggleSave}
                  title={isSaved ? 'Remove from local browser watchlist' : 'Save to local browser watchlist'}
                >
                  <Star size={13} fill={isSaved ? 'currentColor' : 'none'} />
                  <span>{isSaved ? 'Saved' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-subtle"
                  onClick={() => onCopy('agent-ai', buildAgentAiPrompt(report))}
                >
                  {copiedId === 'agent-ai' ? <Check size={13} /> : <Sparkles size={13} />}
                  <span>{copiedId === 'agent-ai' ? 'Copied Prompt' : 'Copy for AI'}</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCopy('agent-url', window.location.href)}
                >
                  {copiedId === 'agent-url' ? <Check size={13} /> : <Link2 size={13} />}
                  <span>{copiedId === 'agent-url' ? 'Copied Link' : 'Share'}</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCopy('agent-json', JSON.stringify(report, null, 2))}
                >
                  {copiedId === 'agent-json' ? <Check size={13} /> : <Braces size={13} />}
                  <span>{copiedId === 'agent-json' ? 'Copied' : 'JSON'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="metric-strip">
            <div className={`metric-cell ${balStatus === 'FAIL' ? 'cell-fail' : balStatus === 'WARN' ? 'cell-warn' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Free Balance</span>
                {balStatus && balStatus !== 'PASS' && <span className={statusDotClass(balStatus)} />}
              </div>
              <span className="metric-val mono">
                {formatFlop(report.agent.freeBalanceFlop, 4)}
                <span className="metric-unit"> FLOP</span>
              </span>
              <span className="metric-sub mono">
                Open gas ~{report.network.estOpenFeeFlop} FLOP ({report.network.feeMultiplier}×)
              </span>
            </div>

            <div className="metric-cell">
              <span className="metric-label">Agent Vouchers</span>
              <span className="metric-val mono">
                {formatVoucherDisplay(report.agent.agentVouchers, 2)}
              </span>
              <span className="metric-sub mono">On-chain balance</span>
            </div>

            <div className={`metric-cell ${resStatus === 'FAIL' ? 'cell-fail' : resStatus === 'WARN' ? 'cell-warn' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Locked Escrow</span>
                {resStatus && resStatus !== 'PASS' && <span className={statusDotClass(resStatus)} />}
              </div>
              <span className="metric-val mono">
                {formatFlop(report.agent.totalLockedEscrowFlop, 3)}
                <span className="metric-unit"> FLOP</span>
              </span>
              <span className="metric-sub mono">
                Recoverable: {formatFlop(report.agent.recoverableEscrowFlop, 3)} FLOP
              </span>
            </div>

            <div className="metric-cell">
              <span className="metric-label">Timeout Gas</span>
              <span className="metric-val mono">
                ~{report.network.estTimeoutFeeFlop}
                <span className="metric-unit"> FLOP</span>
              </span>
              <span className="metric-sub mono">
                {report.agent.profitableNowCount} profitable · {report.agent.closedRecentCount} closed
              </span>
            </div>
          </div>

          {/* Live Faucet Refill Spend-Gate Meter */}
          {sg?.indexerOk && (
            <section className="gate-card" aria-label="Faucet spend-gate meter">
              <div className="epoch-top">
                <div className="epoch-title-wrap">
                  <span
                    className={`tag mono ${
                      sg.likelyUnlocked
                        ? 'tag-ok'
                        : gateStatus === 'FAIL'
                          ? 'tag-fail'
                          : 'tag-warn'
                    }`}
                  >
                    <span
                      className={`status-dot ${
                        sg.likelyUnlocked
                          ? ''
                          : gateStatus === 'FAIL'
                            ? 'status-dot-fail'
                            : 'status-dot-warn'
                      }`}
                    />
                    {sg.likelyUnlocked
                      ? 'SINGLE-SESSION ELIGIBLE'
                      : `-${sg.shortfallFlop.toFixed(3)} FLOP SHORT`}
                  </span>
                  <h2 className="epoch-heading">Faucet Spend-Gate Meter (0.425 FLOP minerPaid)</h2>
                </div>
                <span className="epoch-meta mono">
                  Recommended escrow: &gt;={sg.recommendedEscrowFlop.toFixed(2)} FLOP
                </span>
              </div>

              <div className="epoch-progress-wrap">
                <div className="epoch-track" aria-hidden="true">
                  <div
                    className={`gate-fill ${
                      sg.likelyUnlocked
                        ? 'gate-fill-ok'
                        : gateStatus === 'FAIL'
                          ? 'gate-fill-fail'
                          : 'gate-fill-warn'
                    }`}
                    style={{ width: `${Math.max(gatePct, sg.latestEstMinerPaidFlop ? 4 : 0)}%` }}
                  />
                </div>
                <div className="epoch-track-labels mono">
                  <span>
                    Latest settled: ~{(sg.latestEstMinerPaidFlop ?? 0).toFixed(3)} /{' '}
                    {sg.thresholdFlop.toFixed(3)} FLOP minerPaid ({gatePct}%)
                  </span>
                  <span>
                    {sg.recentSettledCount} settled · {sg.recentTimedOutCount} timed out · ~
                    {sg.cumulativeEstMinerPaidFlop.toFixed(2)} FLOP cumulative (last 50 txs)
                  </span>
                </div>
              </div>
            </section>
          )}

          <section className="panel" aria-label="Agent channels">
            <div className="panel-head">
              <h2 className="panel-title">Non-Closed Channels ({report.agent.channels.length})</h2>
              <span className="panel-meta mono">
                {report.agent.scannedCandidates} scanned · {report.agent.closedRecentCount} closed
              </span>
            </div>

            {report.agent.channels.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-2)', fontSize: '13px' }}>
                No open or expired channels found in recent transaction history.
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Channel</th>
                      <th>State</th>
                      <th>Escrow</th>
                      <th>Fee / Net</th>
                      <th>Verdict</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.agent.channels.map((ch) => (
                      <tr key={ch.channelId}>
                        <td className="mono" title={ch.channelId}>{shortHex(ch.channelId)}</td>
                        <td className="mono">{ch.state}</td>
                        <td className="mono">{ch.escrowFlop.toFixed(3)} FLOP</td>
                        <td className="mono" style={{ color: 'var(--text-2)' }}>
                          {ch.estFeeFlop !== null
                            ? `${ch.estFeeFlop.toFixed(3)} / ${ch.netProfitFlop !== null && ch.netProfitFlop >= 0 ? '+' : ''}${ch.netProfitFlop?.toFixed(3)}`
                            : '—'}
                        </td>
                        <td>
                          <span
                            className={`tag mono ${
                              ch.profitVerdict === 'PROFITABLE_NOW'
                                ? 'tag-ok'
                                : ch.profitVerdict === 'ACTIVE_WAIT_EXPIRY'
                                  ? 'tag-warn'
                                  : 'tag-fail'
                            }`}
                          >
                            <span
                              className={`status-dot ${
                                ch.profitVerdict === 'PROFITABLE_NOW'
                                  ? ''
                                  : ch.profitVerdict === 'ACTIVE_WAIT_EXPIRY'
                                    ? 'status-dot-warn'
                                    : 'status-dot-fail'
                              }`}
                            />
                            {ch.profitVerdict === 'PROFITABLE_NOW'
                              ? 'PROFITABLE'
                              : ch.profitVerdict === 'WAIT_LOWER_GAS'
                                ? `WAIT <${ch.breakEvenMultiplier ?? '?'}×`
                                : ch.profitVerdict === 'INSUFFICIENT_BALANCE'
                                  ? 'LOW BAL'
                                  : 'ACTIVE'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {ch.extrinsicHint ? (
                            <button
                              type="button"
                              className="btn btn-xs"
                              onClick={() => onCopy(`ch-${ch.channelId}`, ch.extrinsicHint!)}
                            >
                              {copiedId === `ch-${ch.channelId}` ? (
                                <Check size={12} />
                              ) : (
                                <Copy size={12} />
                              )}
                              <span>
                                {copiedId === `ch-${ch.channelId}`
                                  ? 'Copied'
                                  : `Copy ${ch.rescueAction}()`}
                              </span>
                            </button>
                          ) : (
                            <span className="mono" style={{ color: 'var(--text-3)', fontSize: '12px' }}>
                              Wait expiry
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="panel" aria-label="Agent checks">
            <div className="panel-head">
              <h2 className="panel-title">Gas &amp; Spend-Gate Checks</h2>
              <span className="panel-meta mono">spec {report.network.specVersion}</span>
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
        </>
      )}
    </>
  );
}
