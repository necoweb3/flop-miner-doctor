'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Braces,
  Check,
  Copy,
  Link2,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { AgentDiagnosticReport, HealthyMinersResponse } from '@/lib/flop-rpc';
import { LinkedText } from './LinkedText';
import { PriorityActionsPanel } from './PriorityActionsPanel';
import { CopyEvidenceButton } from './CopyEvidenceButton';
import { RescueRadarPanel } from './RescueRadarPanel';
import type { SavedAccount } from './useWatchlist';
import {
  FLOP_ISSUES_URL,
  SAMPLE_AGENT,
  buildAgentAiPrompt,
  buildAgentRescueIssueDraft,
  formatCompactGn,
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
  onInspectMiner: (addr: string) => void;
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

type MinerFilter = 'all' | 'affordable' | 'free' | 'big';

const ESCROW_PRESETS = ['0.52', '1.0', '2.5', '5.0'];

export function AgentTab({
  agentInput,
  channelsInput,
  onAgentChange,
  onChannelsChange,
  onSubmit,
  onQuickScan,
  onInspectMiner,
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
  const [escrowInput, setEscrowInput] = useState('0.52');
  const [simGasMul, setSimGasMul] = useState<number | null>(null);
  const [market, setMarket] = useState<HealthyMinersResponse | null>(null);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [minerFilter, setMinerFilter] = useState<MinerFilter>('all');

  const liveFeeMul = report?.network.feeMultiplier ?? network?.feeMultiplier ?? 100;
  const effectiveGasMul = simGasMul ?? liveFeeMul;

  const loadMarket = useCallback(async () => {
    setMarketLoading(true);
    setMarketError(null);
    try {
      const res = await fetch('/api/miners');
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setMarket(data as HealthyMinersResponse);
    } catch (err: unknown) {
      setMarketError(err instanceof Error ? err.message : 'Unable to load healthy miners.');
    } finally {
      setMarketLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMarket();
  }, [loadMarket]);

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

  // Agent Gas, #4401 Priority Tip & Spend-Gate Calculator Math
  const escrowVal = Math.max(0.05, Math.min(200, Number(escrowInput) || 0.52));
  const simTipFlop = effectiveGasMul >= 3 ? 0.1 : 0;
  const openGasFlop = Number((effectiveGasMul * 0.012).toFixed(3));
  const totalOpenFeeFlop = Number((openGasFlop + simTipFlop).toFixed(3));
  const timeoutGasFlop = Number((effectiveGasMul * 0.0138 + simTipFlop).toFixed(3));
  const totalCostFlop = Number((escrowVal + totalOpenFeeFlop).toFixed(3));
  const minSafeWalletFlop = Number((totalCostFlop + timeoutGasFlop + 0.1).toFixed(2));
  const gasOverheadPct = totalCostFlop > 0 ? Math.round((totalOpenFeeFlop / totalCostFlop) * 100) : 0;
  const estMinerPaid = Number((escrowVal * 0.85).toFixed(3));
  const clearsGate = estMinerPaid >= 0.425;
  const gateDiff = Number(Math.max(0, 0.425 - estMinerPaid).toFixed(3));
  const timeoutBreakEven = Math.max(1, Math.floor(((escrowVal - simTipFlop - 0.05) / 0.0138) * 10) / 10);
  const timeoutUnderwater = timeoutGasFlop >= escrowVal - 0.05;
  const sessionsPer20Flop = totalCostFlop > 0 ? Math.floor(20 / totalCostFlop) : 0;

  const filteredMiners = useMemo(() => {
    const list = market?.miners ?? [];
    if (minerFilter === 'affordable') {
      return list.filter((m) => m.minEscrowFlop !== null && m.minEscrowFlop <= 10);
    }
    if (minerFilter === 'free') {
      return list.filter((m) => m.freeSlots !== null && m.freeSlots > 0);
    }
    if (minerFilter === 'big') {
      return list.filter((m) => Boolean(m.model && /14b|32b|35b|27b|30b|deepseek/i.test(m.model)));
    }
    return list;
  }, [market, minerFilter]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Agent Channel Rescue</h1>
          <p className="page-desc">
            Inspect locked channel rescue P/L via live <span className="mono">paymentInfo()</span>,
            check the <span className="mono">0.425 FLOP</span> faucet spend gate, simulate gas fees,
            and browse live healthy miners.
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
                <CopyEvidenceButton address={report.agent.address} type="rescue" />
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

          <PriorityActionsPanel
            actions={report.priorityActions}
            copiedId={copiedId}
            onCopy={onCopy}
            scope="agent"
          />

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
              {sg.preGrantOpenTrapNote && (
                <div className="notice-warn" style={{ fontSize: '12px' }}>
                  {sg.preGrantOpenTrapNote}
                </div>
              )}
            </section>
          )}

          <section className="panel" aria-label="Agent channels">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">Non-Closed Channels ({report.agent.channels.length})</h2>
                <span className="panel-meta mono">
                  {report.agent.scannedCandidates} scanned · {report.agent.closedRecentCount} closed
                </span>
              </div>
              {(() => {
                const stuckCount = report.agent.channels.filter(
                  (c) =>
                    c.isRecoverable &&
                    (c.profitVerdict === 'WAIT_LOWER_GAS' ||
                      c.profitVerdict === 'INSUFFICIENT_BALANCE')
                ).length;
                if (stuckCount === 0) return null;
                const draft = buildAgentRescueIssueDraft(report);
                return (
                  <div className="btn-group">
                    <button
                      type="button"
                      className="btn btn-xs btn-subtle"
                      onClick={() => onCopy('agent-rescue-issue', draft.body)}
                    >
                      {copiedId === 'agent-rescue-issue' ? <Check size={12} /> : <Copy size={12} />}
                      <span>
                        {copiedId === 'agent-rescue-issue'
                          ? 'Copied Draft'
                          : 'Copy Rescue Issue'}
                      </span>
                    </button>
                    <a
                      href={draft.githubUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-xs"
                    >
                      <span>Open GitHub Rescue</span>
                      <ArrowUpRight size={12} />
                    </a>
                  </div>
                );
              })()}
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
                        <td
                          className="mono"
                          style={{ color: 'var(--text-2)' }}
                          title={
                            ch.estFeeFlop !== null
                              ? `Base fee ${ch.estFeeFlop.toFixed(3)} + tip ${(ch.estTipFlop ?? 0).toFixed(3)} = ${(ch.estTotalReclaimFeeFlop ?? ch.estFeeFlop).toFixed(3)} FLOP`
                              : undefined
                          }
                        >
                          {ch.estFeeFlop !== null
                            ? `${(ch.estTotalReclaimFeeFlop ?? ch.estFeeFlop).toFixed(3)} / ${ch.netProfitFlop !== null && ch.netProfitFlop >= 0 ? '+' : ''}${ch.netProfitFlop?.toFixed(3)}`
                            : '-'}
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

      {/* Live Faucet Queue & Priority Tip Strip */}
      {network?.faucetStatus && (
        <section className="control-strip mono" aria-label="Live Agent Faucet status">
          <div className="control-item">
            <span className="control-k">Faucet</span>
            <span className={`tag ${network.faucetStatus.status === 'open' && network.faucetStatus.agentQueueAccepting ? 'tag-ok' : 'tag-warn'}`}>
              <span className={`status-dot ${network.faucetStatus.status === 'open' && network.faucetStatus.agentQueueAccepting ? '' : 'status-dot-warn'}`} />
              {network.faucetStatus.status.toUpperCase()}
            </span>
            <span className="control-v">
              {network.faucetStatus.agentQueueWaiting.toLocaleString('en-US')}/
              {network.faucetStatus.agentQueueCapacity.toLocaleString('en-US')} waiting
            </span>
          </div>

          <div className="control-item">
            <span className="control-k">Refill</span>
            <span className="control-v" style={{ color: 'var(--white)', flexShrink: 0 }}>
              {network.faucetStatus.refillSpendMultiplier}× spend
            </span>
            <span className="control-v">
              cap {network.faucetStatus.rolling24hCapFlop}/24h · min {network.faucetStatus.minimumRefillSpendFlop}
            </span>
          </div>

          <div className="control-item">
            <span className="control-k">Tip (#4401)</span>
            <span className="control-v" style={{ color: 'var(--white)', flexShrink: 0 }}>
              {liveFeeMul >= 3 ? '+0.10 FLOP' : '0 FLOP'}
            </span>
            <span className="control-v">
              {liveFeeMul >= 3 ? 'avoids pool drops' : 'no tip needed'}
            </span>
          </div>
        </section>
      )}

      {/* Interactive Agent Gas & Escrow Profitability Simulator */}
      <section className="panel" aria-label="Agent gas and escrow profitability calculator">
        <div className="panel-head">
          <h2 className="panel-title">Session Gas &amp; Spend-Gate Simulator</h2>
          <div className="btn-group">
            <button
              type="button"
              className={`btn btn-xs ${simGasMul === null ? 'btn-subtle' : ''}`}
              onClick={() => setSimGasMul(null)}
            >
              Live ({liveFeeMul.toFixed(0)}×)
            </button>
            <button
              type="button"
              className={`btn btn-xs ${simGasMul === 25 ? 'btn-subtle' : ''}`}
              onClick={() => setSimGasMul(25)}
            >
              25×
            </button>
            <button
              type="button"
              className={`btn btn-xs ${simGasMul === 5 ? 'btn-subtle' : ''}`}
              onClick={() => setSimGasMul(5)}
            >
              5×
            </button>
            <button
              type="button"
              className={`btn btn-xs ${simGasMul === 1 ? 'btn-subtle' : ''}`}
              onClick={() => setSimGasMul(1)}
            >
              1×
            </button>
          </div>
        </div>

        <div className="panel-body">
          <div className="agent-calc-grid">
            <div className="field">
              <label htmlFor="sim-escrow" className="field-label">
                Session Escrow (FLOP)
              </label>
              <div className="agent-calc-row">
                <input
                  id="sim-escrow"
                  type="number"
                  min={0.1}
                  max={200}
                  step={0.05}
                  className="input mono"
                  value={escrowInput}
                  onChange={(e) => setEscrowInput(e.target.value)}
                />
                <div className="chip-row">
                  {ESCROW_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`chip-btn mono ${escrowInput === p ? 'chip-btn-active' : ''}`}
                      onClick={() => setEscrowInput(p)}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="field">
              <div className="metric-label-row">
                <label htmlFor="sim-gas-range" className="field-label">
                  Fee Multiplier ({simGasMul === null ? 'Live RPC' : 'Simulated'})
                </label>
                <span className="mono" style={{ fontSize: '12px', color: 'var(--white)' }}>
                  {effectiveGasMul.toFixed(1)}× (~{openGasFlop} + {simTipFlop.toFixed(2)} tip)
                </span>
              </div>
              <input
                id="sim-gas-range"
                type="range"
                min={1}
                max={150}
                step={1}
                className="dist-slider"
                value={Math.min(150, Math.max(1, Math.round(effectiveGasMul)))}
                onChange={(e) => setSimGasMul(Number(e.target.value))}
              />
              <div className="epoch-track-labels mono">
                <span>1× (low fee)</span>
                <span>25×</span>
                <span>100× (congested)</span>
                <span>150×</span>
              </div>
            </div>
          </div>

          <div className="calc-results-4">
            <div className="calc-stat">
              <span className="metric-label">Total Session Cost</span>
              <span className="metric-val mono">
                {totalCostFlop.toFixed(2)}
                <span className="metric-unit"> FLOP</span>
              </span>
              <span className={`metric-sub mono ${gasOverheadPct >= 50 ? 'sub-warn' : ''}`}>
                {gasOverheadPct}% fee · safe bal &gt;={minSafeWalletFlop.toFixed(2)} F (#4707)
              </span>
            </div>

            <div className="calc-stat">
              <span className="metric-label">Faucet Spend-Gate (85%)</span>
              <span className={`metric-val mono ${clearsGate ? 'val-ok' : 'val-fail'}`}>
                {estMinerPaid.toFixed(3)}
                <span className="metric-unit"> FLOP</span>
              </span>
              <span className={`metric-sub mono ${clearsGate ? '' : 'sub-fail'}`}>
                {clearsGate
                  ? 'Clears 0.425 FLOP gate'
                  : `-${gateDiff.toFixed(3)} FLOP short (#4270)`}
              </span>
            </div>

            <div className="calc-stat">
              <span className="metric-label">Timeout Break-Even</span>
              <span className={`metric-val mono ${timeoutUnderwater ? 'val-warn' : ''}`}>
                &lt;{timeoutBreakEven}×
              </span>
              <span className={`metric-sub mono ${timeoutUnderwater ? 'sub-warn' : ''}`}>
                {timeoutUnderwater
                  ? `Net loss at ${effectiveGasMul.toFixed(0)}× (#4452)`
                  : `Profitable (+${(escrowVal - timeoutGasFlop).toFixed(2)} FLOP)`}
              </span>
            </div>

            <div className="calc-stat">
              <span className="metric-label">Per 20 FLOP Faucet</span>
              <span className="metric-val mono">{sessionsPer20Flop} sessions</span>
              <span className="metric-sub mono">
                ~{(sessionsPer20Flop * estMinerPaid).toFixed(1)} FLOP total minerPaid
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Live Healthy Miners for Agents Right Now */}
      <section className="panel" aria-label="Live healthy miners for agents">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Healthy Miners Ready for Agents</h2>
            <span className="panel-meta mono">
              {market
                ? `Top ${filteredMiners.length} vetted on-chain · ${market.totalDirectoryReady.toLocaleString('en-US')} ready in directory`
                : 'Scanning live offers + on-chain caps & balances…'}
            </span>
          </div>

          <div className="btn-group">
            {(
              [
                ['all', 'All'],
                ['affordable', '<= 10 FLOP'],
                ['free', 'Free Slots'],
                ['big', '14B+ Models'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`btn btn-xs ${minerFilter === k ? 'btn-subtle' : ''}`}
                onClick={() => setMinerFilter(k)}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-xs"
              disabled={marketLoading}
              onClick={loadMarket}
              title="Refresh live miner list"
            >
              <RefreshCw size={12} aria-hidden="true" />
              <span>{marketLoading ? 'Loading…' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {marketError && (
          <div className="panel-body">
            <div className="notice-err" role="alert">
              {marketError}
            </div>
          </div>
        )}

        {!market && marketLoading && (
          <div className="panel-body mono" style={{ color: 'var(--text-3)', fontSize: '12.5px' }}>
            Querying live FLOP directory + on-chain caps, slot rates, and balances…
          </div>
        )}

        {market && filteredMiners.length === 0 && (
          <div className="panel-body" style={{ color: 'var(--text-2)', fontSize: '13px' }}>
            No miners match this filter right now. Try switching to All or Refresh.
          </div>
        )}

        {market && filteredMiners.length > 0 && (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Miner</th>
                  <th>Model</th>
                  <th>Min Escrow</th>
                  <th>Slot Rate / Cap</th>
                  <th>Period Gₙ</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredMiners.slice(0, 15).map((m) => (
                  <tr key={m.address}>
                    <td className="mono" title={m.address}>
                      {m.name ? (
                        <>
                          <span style={{ color: 'var(--white)', fontWeight: 500 }}>{m.name}</span>{' '}
                          <span style={{ color: 'var(--text-3)' }}>{shortSs58(m.address)}</span>
                        </>
                      ) : (
                        shortSs58(m.address)
                      )}
                    </td>
                    <td className="mono" style={{ color: 'var(--text-2)' }}>
                      {m.model ? m.model.replace(/^qwen\//i, '') : '--'}
                    </td>
                    <td className="mono">
                      {m.minEscrowFlop !== null ? `${m.minEscrowFlop.toFixed(2)} FLOP` : '--'}
                    </td>
                    <td className="mono" style={{ color: 'var(--text-2)' }}>
                      {m.perSlotRateGn.toLocaleString('en-US')} Gₙ/s
                      {m.freeSlots !== null && (
                        <span style={{ color: 'var(--text-3)' }}> · {m.freeSlots} free</span>
                      )}
                    </td>
                    <td className="mono">
                      {m.periodGn > 0
                        ? `${formatCompactGn(m.periodGn)}${m.periodRank ? ` (#${m.periodRank})` : ''}`
                        : '0'}
                    </td>
                    <td>
                      <span
                        className={`tag mono ${
                          m.healthTag === 'OPTIMAL'
                            ? 'tag-ok'
                            : m.healthTag === 'READY'
                              ? 'tag-warn'
                              : 'tag-fail'
                        }`}
                      >
                        <span
                          className={`status-dot ${
                            m.healthTag === 'OPTIMAL'
                              ? ''
                              : m.healthTag === 'READY'
                                ? 'status-dot-warn'
                                : 'status-dot-fail'
                          }`}
                        />
                        {m.healthTag}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-xs"
                          onClick={() => onCopy(`mk-${m.address}`, m.address)}
                          title="Copy miner SS58 address"
                        >
                          {copiedId === `mk-${m.address}` ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedId === `mk-${m.address}` ? 'Copied' : 'SS58'}</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs"
                          onClick={() => onInspectMiner(m.address)}
                        >
                          Inspect
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <RescueRadarPanel
        copiedId={copiedId}
        onCopy={onCopy}
        onQuickScanAgent={onQuickScan}
        onInspectMiner={onInspectMiner}
      />
    </>
  );
}
