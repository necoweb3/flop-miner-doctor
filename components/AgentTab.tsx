'use client';

import { Check, Copy } from 'lucide-react';
import type { AgentDiagnosticReport } from '@/lib/flop-rpc';
import {
  FLOP_ISSUES_URL,
  buildAgentAiPrompt,
  shortHex,
  statusColorClass,
  statusDotClass,
} from './helpers';

interface AgentTabProps {
  agentInput: string;
  channelsInput: string;
  onAgentChange: (v: string) => void;
  onChannelsChange: (v: string) => void;
  onSubmit: () => void;
  loading: boolean;
  error: string | null;
  report: AgentDiagnosticReport | null;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

export function AgentTab({
  agentInput,
  channelsInput,
  onAgentChange,
  onChannelsChange,
  onSubmit,
  loading,
  error,
  report,
  copiedId,
  onCopy,
}: AgentTabProps) {
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Agent Channel Rescue</h1>
          <p className="page-desc">
            Check locked escrow against live recovery gas fees so you never reclaim at a net loss.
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
          {loading ? 'Scanning…' : 'Scan Agent'}
        </button>
      </form>

      {error && (
        <div className="notice-err" role="alert">
          {error}
        </div>
      )}

      {!report && !loading && !error && (
        <div className="empty-panel">
          Paste any FLOP Testnet agent SS58 address above to scan locked channels, live timeout
          gas, break-even multiplier, and faucet spend-gate eligibility.
        </div>
      )}

      {report && (
        <>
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
                  onClick={() => onCopy('agent-ai', buildAgentAiPrompt(report))}
                >
                  {copiedId === 'agent-ai' ? 'Copied Prompt' : 'Copy for AI'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCopy('agent-url', window.location.href)}
                >
                  {copiedId === 'agent-url' ? 'Copied Link' : 'Share Link'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCopy('agent-json', JSON.stringify(report, null, 2))}
                >
                  {copiedId === 'agent-json' ? 'Copied' : 'JSON'}
                </button>
              </div>
            </div>
          </div>

          <div className="metric-strip">
            <div className="metric-cell">
              <span className="metric-label">Free Balance</span>
              <span className="metric-val mono">{report.agent.freeBalanceFlop.toFixed(4)} FLOP</span>
              <span className="metric-sub mono">
                Open gas ~{report.network.estOpenFeeFlop} FLOP ({report.network.feeMultiplier}x)
              </span>
            </div>

            <div className="metric-cell">
              <span className="metric-label">Agent Vouchers</span>
              <span className="metric-val mono">
                {Number(report.agent.agentVouchers).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 4,
                })}
              </span>
              <span className="metric-sub mono">On-chain balance</span>
            </div>

            <div className="metric-cell">
              <span className="metric-label">Locked Escrow</span>
              <span className="metric-val mono">
                {report.agent.totalLockedEscrowFlop.toFixed(3)} FLOP
              </span>
              <span className="metric-sub mono">
                Recoverable: {report.agent.recoverableEscrowFlop.toFixed(3)} FLOP
              </span>
            </div>

            <div className="metric-cell">
              <span className="metric-label">Timeout Gas</span>
              <span className="metric-val mono">~{report.network.estTimeoutFeeFlop} FLOP</span>
              <span className="metric-sub mono">
                {report.agent.profitableNowCount} profitable · {report.agent.closedRecentCount}{' '}
                closed
              </span>
            </div>
          </div>

          <section className="panel" aria-label="Agent channels">
            <div className="panel-head">
              <h2 className="panel-title">Channels ({report.agent.channels.length})</h2>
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
                        <td className="mono">{shortHex(ch.channelId)}</td>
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
                                ? `WAIT <${ch.breakEvenMultiplier ?? '?'}x`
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
                            <span style={{ color: 'var(--text-3)' }}>Wait expiry</span>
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
        </>
      )}
    </>
  );
}
