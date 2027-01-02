'use client';

import { Braces, Check, Link2, Search, Sparkles } from 'lucide-react';
import type { ValidatorDiagnosticReport } from '@/lib/flop-rpc';
import { LinkedText } from './LinkedText';
import { PriorityActionsPanel } from './PriorityActionsPanel';
import { CopyEvidenceButton } from './CopyEvidenceButton';
import { DaObservatoryPanel } from './DaObservatoryPanel';
import {
  FLOP_ISSUES_URL,
  SAMPLE_VALIDATOR,
  buildValidatorAiPrompt,
  formatFlop,
  shortHex,
  statusColorClass,
  statusDotClass,
  verdictRailClass,
} from './helpers';

interface ValidatorTabProps {
  validatorInput: string;
  onValidatorChange: (v: string) => void;
  onSubmit: () => void;
  onQuickScan: (addr: string) => void;
  loading: boolean;
  error: string | null;
  report: ValidatorDiagnosticReport | null;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

export function ValidatorTab({
  validatorInput,
  onValidatorChange,
  onSubmit,
  onQuickScan,
  loading,
  error,
  report,
  copiedId,
  onCopy,
}: ValidatorTabProps) {
  const regStatus = report?.checks.find((c) => c.id === 'validator_registration')?.status;
  const stakeStatus = report?.checks.find((c) => c.id === 'validator_stake_penalties')?.status;
  const prodStatus = report?.checks.find((c) => c.id === 'producer_committee')?.status;
  const daStatus = report?.checks.find((c) => c.id === 'da_endpoint')?.status;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Validator Diagnostics</h1>
          <p className="page-desc">
            Read-only on-chain audit for FLOP Testnet validators: active session set, BABE/AuthDisc/Aleph keys, stake vs. floor, producer committee block production (<span className="mono">#4717</span>), Aleph finality, and DA registry endpoint (<span className="mono">#4743</span>).
          </p>
        </div>
      </div>

      <section className="command-deck" aria-label="Validator query">
        <form
          className="query-bar query-bar-single"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <div className="field">
            <label htmlFor="validator-ss58" className="field-label">
              Validator SS58 Address
            </label>
            <input
              id="validator-ss58"
              name="validator"
              type="text"
              className="input mono"
              value={validatorInput}
              onChange={(e) => onValidatorChange(e.target.value)}
              placeholder={SAMPLE_VALIDATOR}
              autoComplete="off"
              spellCheck={false}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary btn-h38" disabled={loading}>
            <Search size={14} aria-hidden="true" />
            <span>{loading ? 'Scanning…' : 'Scan Validator'}</span>
          </button>
        </form>

        <div className="sample-row">
          <span className="sample-label">Quick example:</span>
          <button
            type="button"
            className="sample-chip mono"
            disabled={loading}
            onClick={() => onQuickScan(SAMPLE_VALIDATOR)}
          >
            Active Producer Validator ({SAMPLE_VALIDATOR.slice(0, 6)}…)
          </button>
          <span className="sample-hint mono">
            API: GET /api/v1/validator/&lt;SS58&gt; · MCP: diagnose_flop_validator
          </span>
        </div>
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
                  <span>Session #{report.network.currentSession}</span>
                  <span className="sep">·</span>
                  <span>#{report.network.headBlock.toLocaleString('en-US')}</span>
                </div>
              </div>

              <div className="btn-group">
                <button
                  type="button"
                  className="btn btn-subtle"
                  onClick={() => onCopy('val-ai', buildValidatorAiPrompt(report))}
                >
                  {copiedId === 'val-ai' ? <Check size={13} /> : <Sparkles size={13} />}
                  <span>{copiedId === 'val-ai' ? 'Copied Prompt' : 'Copy for AI'}</span>
                </button>
                <CopyEvidenceButton address={report.validator.address} type="da" />
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCopy('val-url', window.location.href)}
                >
                  {copiedId === 'val-url' ? <Check size={13} /> : <Link2 size={13} />}
                  <span>{copiedId === 'val-url' ? 'Copied Link' : 'Share'}</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCopy('val-json', JSON.stringify(report, null, 2))}
                >
                  {copiedId === 'val-json' ? <Check size={13} /> : <Braces size={13} />}
                  <span>{copiedId === 'val-json' ? 'Copied' : 'JSON'}</span>
                </button>
              </div>
            </div>
          </div>

          <PriorityActionsPanel
            actions={report.priorityActions}
            copiedId={copiedId}
            onCopy={onCopy}
            scope="validator"
          />

          <div className="metric-strip">
            <div className={`metric-cell ${regStatus === 'FAIL' ? 'cell-fail' : regStatus === 'WARN' ? 'cell-warn' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Session Status</span>
                {regStatus && regStatus !== 'PASS' && <span className={statusDotClass(regStatus)} />}
              </div>
              <span className="metric-val mono">
                {report.validator.sessionDisabled
                  ? 'DISABLED'
                  : report.validator.inSessionSet
                    ? 'ACTIVE'
                    : report.validator.registered
                      ? 'QUEUED'
                      : 'INACTIVE'}
              </span>
              <span className="metric-sub mono">
                Keys: {report.validator.hasNextKeys ? '3/3 set' : 'missing'} · {report.network.activeSessionValidatorCount} in set
              </span>
            </div>

            <div className={`metric-cell ${stakeStatus === 'FAIL' ? 'cell-fail' : stakeStatus === 'WARN' ? 'cell-warn' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Total Stake</span>
                {stakeStatus && stakeStatus !== 'PASS' && <span className={statusDotClass(stakeStatus)} />}
              </div>
              <span className="metric-val mono">
                {formatFlop(report.validator.stake.totalFlop, 0)}
                <span className="metric-unit"> FLOP</span>
              </span>
              <span className="metric-sub mono">
                Floor: {formatFlop(report.network.minimumValidatorStakeFlop, 0)} · {report.validator.penalties.slashingEventCount} slashes
              </span>
            </div>

            <div className={`metric-cell ${prodStatus === 'FAIL' ? 'cell-fail' : prodStatus === 'WARN' ? 'cell-warn' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Producer Committee</span>
                {prodStatus && prodStatus !== 'PASS' && <span className={statusDotClass(prodStatus)} />}
              </div>
              <span className="metric-val mono">
                {report.validator.producer.isBanned
                  ? 'BANNED'
                  : report.validator.producer.inCurrentCommittee
                    ? `${report.validator.producer.authoredBlocks} blks`
                    : report.validator.producer.inNextCommittee
                      ? 'NEXT'
                      : 'STANDBY'}
              </span>
              <span className="metric-sub mono">
                {report.validator.producer.inCurrentCommittee
                  ? `${report.validator.producer.productionPct ?? 0}% of ~${report.validator.producer.expectedBlocks} exp`
                  : `Aleph: ${report.validator.aleph.inCurrentCommittee ? 'seated' : 'standby'} · lag ${report.network.finalityLagBlocks}b`}
              </span>
            </div>

            <div className={`metric-cell ${daStatus === 'FAIL' ? 'cell-fail' : daStatus === 'WARN' ? 'cell-warn' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">DA Endpoint</span>
                {daStatus && daStatus !== 'PASS' && <span className={statusDotClass(daStatus)} />}
              </div>
              <span className="metric-val mono" style={{ fontSize: '14px', wordBreak: 'break-all' }}>
                {report.validator.da.endpointValidPublic
                  ? 'REGISTERED'
                  : report.validator.da.endpointUrl
                    ? 'INVALID'
                    : 'MISSING'}
              </span>
              <span className="metric-sub mono" title={report.validator.da.endpointUrl ?? ''}>
                {report.validator.da.endpointUrl ?? 'daRegistry.endpoints empty'}
              </span>
            </div>
          </div>

          <section className="panel" aria-label="Validator diagnostic checks">
            <div className="panel-head">
              <h2 className="panel-title">On-Chain Validator &amp; DA Checks</h2>
              <span className="panel-meta mono">
                spec {report.network.specVersion} · DA RF={report.network.daReplicationFactor}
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
                        <span className="row-val-chip mono">{c.value}</span>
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

          <section className="panel" aria-label="Validator on-chain telemetry">
            <div className="panel-head">
              <h2 className="panel-title">On-Chain State Snapshot</h2>
              <span className="panel-meta mono">{report.validator.address}</span>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <tbody>
                  <tr>
                    <td style={{ color: 'var(--text-3)' }}>Free / Reserved FLOP</td>
                    <td className="mono" style={{ color: 'var(--white)' }}>
                      {formatFlop(report.validator.freeBalanceFlop, 4)} free · {formatFlop(report.validator.reservedBalanceFlop, 4)} reserved
                    </td>
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-3)' }}>Stake Breakdown</td>
                    <td className="mono" style={{ color: 'var(--white)' }}>
                      total {formatFlop(report.validator.stake.totalFlop, 2)} · self {formatFlop(report.validator.stake.selfFlop, 2)} · delegated {formatFlop(report.validator.stake.delegatedFlop, 2)} · sponsored {formatFlop(report.validator.stake.sponsoredFlop, 2)} FLOP
                    </td>
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-3)' }}>Session Keys</td>
                    <td className="mono" style={{ color: 'var(--white)' }}>
                      {report.validator.sessionKeys
                        ? `BABE ${shortHex(report.validator.sessionKeys.babe ?? '')} · Auth ${shortHex(report.validator.sessionKeys.authorityDiscovery ?? '')} · Aleph ${shortHex(report.validator.sessionKeys.aleph ?? '')}`
                        : 'None registered'}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-3)' }}>Producer History</td>
                    <td className="mono" style={{ color: 'var(--white)' }}>
                      authored {report.validator.producer.authoredBlocks} / sessionBlocks {report.network.sessionBlocks} ({report.network.producerSeats} seats, min {report.network.minProductionPct}%) · failures {report.validator.producer.historyFailures}/{report.validator.producer.historyLength} · bannedUntil {report.validator.producer.bannedUntilSession ?? 'none'}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-3)' }}>DA Registry Endpoint</td>
                    <td className="mono" style={{ color: 'var(--white)' }}>
                      {report.validator.da.endpointUrl ?? 'Not registered'} (network blobs: {report.network.daTotalBlobs.toLocaleString('en-US')}, RF={report.network.daReplicationFactor})
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <DaObservatoryPanel onSelectValidator={onQuickScan} />
    </>
  );
}
