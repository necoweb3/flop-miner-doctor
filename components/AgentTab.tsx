'use client';

import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Flame,
  Link2,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type { AgentDiagnosticReport } from '@/lib/flop-rpc';
import { FLOP_ISSUES_URL, buildAgentAiPrompt, pillClass, shortHex } from './helpers';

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
    <div className="section-stack">
      <section className="card card-pad" aria-label="Agent Channel Rescue query">
        <form
          className="search-grid"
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
              Extra Channel IDs <span style={{ color: 'var(--text-muted)' }}>(optional 0x…)</span>
            </label>
            <input
              id="agent-channels"
              name="channels"
              type="text"
              className="input mono"
              value={channelsInput}
              onChange={(e) => onChannelsChange(e.target.value)}
              placeholder="0x… (auto-scans recent channels)"
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
            <Search size={15} />
            <span>{loading ? 'Scanning…' : 'Scan Agent'}</span>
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
            <ShieldCheck size={20} />
          </div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '15px' }}>
            Never burn more recovery gas than your locked escrow
          </div>
          <div style={{ maxWidth: '470px', fontSize: '13px' }}>
            Auto-scans locked or expired channels, checks live recovery fees vs. escrow, computes
            break-even gas multiplier, and checks the 0.425 FLOP faucet spend gate.
          </div>
        </section>
      )}

      {report && (
        <div className="section-stack" aria-live="polite">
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
                  onClick={() => onCopy('agent-ai', buildAgentAiPrompt(report))}
                >
                  {copiedId === 'agent-ai' ? <Check size={14} /> : <Sparkles size={14} />}
                  <span>{copiedId === 'agent-ai' ? 'Prompt Copied' : 'Copy AI Prompt'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onCopy('agent-url', window.location.href)}
                >
                  {copiedId === 'agent-url' ? <Check size={14} /> : <Link2 size={14} />}
                  <span>{copiedId === 'agent-url' ? 'Copied' : 'Share'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onCopy('agent-json', JSON.stringify(report, null, 2))}
                >
                  {copiedId === 'agent-json' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedId === 'agent-json' ? 'Copied' : 'JSON'}</span>
                </button>
              </div>
            </div>
          </section>

          <div className="bento-grid">
            <div className="bento-card">
              <div className="bento-label">
                <span>Free Balance</span>
                <Wallet size={14} style={{ color: 'var(--accent)' }} />
              </div>
              <div className="bento-value mono">
                {report.agent.freeBalanceFlop.toFixed(4)} FLOP
              </div>
              <div className="bento-sub mono">
                open gas: ~{report.network.estOpenFeeFlop} FLOP ({report.network.feeMultiplier}x)
              </div>
            </div>

            <div className="bento-card">
              <div className="bento-label">
                <span>Agent Vouchers</span>
                <Coins size={14} style={{ color: 'var(--text-muted)' }} />
              </div>
              <div className="bento-value mono">
                {Number(report.agent.agentVouchers).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 4,
                })}
              </div>
              <div className="bento-sub mono">total on-chain vouchers</div>
            </div>

            <div className="bento-card">
              <div className="bento-label">
                <span>Locked Escrow</span>
                <Lock size={14} style={{ color: 'var(--text-muted)' }} />
              </div>
              <div className="bento-value mono">
                {report.agent.totalLockedEscrowFlop.toFixed(3)} FLOP
              </div>
              <div className="bento-sub mono">
                recoverable: {report.agent.recoverableEscrowFlop.toFixed(3)} FLOP
              </div>
            </div>

            <div className="bento-card">
              <div className="bento-label">
                <span>Timeout Gas Now</span>
                <Flame size={14} style={{ color: 'var(--text-muted)' }} />
              </div>
              <div className="bento-value mono">~{report.network.estTimeoutFeeFlop} FLOP</div>
              <div className="bento-sub mono">
                {report.agent.profitableNowCount} profitable · {report.agent.closedRecentCount}{' '}
                closed
              </div>
            </div>
          </div>

          {/* Rescue Channels Table */}
          <section className="card" aria-label="Agent channels">
            <div className="card-header">
              <h2 className="card-title">
                Locked &amp; Active Channels ({report.agent.channels.length})
              </h2>
              <span className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                {report.agent.scannedCandidates} scanned · {report.agent.closedRecentCount} closed
              </span>
            </div>

            {report.agent.channels.length === 0 ? (
              <div className="card-pad" style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
                No stuck or open channels found in recent history. Paste any older 0x channel ID
                above to inspect manually.
              </div>
            ) : (
              <div className="table-wrap">
                <table className="clean-table">
                  <thead>
                    <tr>
                      <th>Channel</th>
                      <th>State</th>
                      <th>Escrow</th>
                      <th>Est. Fee / Net</th>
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
                        <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                          {ch.estFeeFlop !== null
                            ? `${ch.estFeeFlop.toFixed(3)} / ${ch.netProfitFlop !== null && ch.netProfitFlop >= 0 ? '+' : ''}${ch.netProfitFlop?.toFixed(3)}`
                            : '—'}
                        </td>
                        <td>
                          <span
                            className={
                              ch.profitVerdict === 'PROFITABLE_NOW'
                                ? 'pill pill-ok'
                                : ch.profitVerdict === 'ACTIVE_WAIT_EXPIRY'
                                  ? 'pill pill-warn'
                                  : 'pill pill-fail'
                            }
                          >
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
                              className="btn btn-accent btn-sm"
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
                            <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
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

          {/* Diagnostic Checks */}
          <section className="card" aria-label="Agent diagnostic checks">
            <div className="card-header">
              <h2 className="card-title">Gas &amp; Spend-Gate Checks</h2>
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
        </div>
      )}
    </div>
  );
}
