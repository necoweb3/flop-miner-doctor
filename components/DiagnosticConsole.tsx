'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type {
  CheckStatus,
  MinerDiagnosticReport,
  NetworkBlockRewardsSummary,
} from '@/lib/flop-rpc';
import { LogoMark } from './LogoMark';

const REPO_URL = 'https://github.com/necoweb3/flop-miner-doctor';
const FLOP_ISSUES_URL = 'https://github.com/flop-labs/network/issues/';
const VERSION = 'v1.4.0';

interface NetworkSummary {
  headBlock: number;
  specVersion: number;
  feeMultiplier: number;
  blockRewards?: NetworkBlockRewardsSummary | null;
  gpuProbeCount?: number | null;
}

function formatCompactGn(gn: number) {
  if (gn >= 1e12) return `${(gn / 1e12).toFixed(2)}T`;
  if (gn >= 1e9) return `${(gn / 1e9).toFixed(2)}B`;
  if (gn >= 1e6) return `${(gn / 1e6).toFixed(2)}M`;
  if (gn >= 1e3) return `${(gn / 1e3).toFixed(1)}K`;
  return gn.toLocaleString('en-US');
}

function statusPillClass(status: CheckStatus | MinerDiagnosticReport['verdict']) {
  if (status === 'PASS' || status === 'HEALTHY') return 'pill pill-ok';
  if (status === 'WARN' || status === 'DEGRADED') return 'pill pill-warn';
  return 'pill pill-fail';
}

function shortHex(hex: string) {
  if (hex.length <= 18) return hex;
  return `${hex.slice(0, 10)}...${hex.slice(-6)}`;
}

export function DiagnosticConsole() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialMiner = searchParams.get('miner') ?? '';
  const initialEndpoint = searchParams.get('endpoint') ?? '';

  const [minerInput, setMinerInput] = useState(initialMiner);
  const [endpointInput, setEndpointInput] = useState(initialEndpoint);
  const [network, setNetwork] = useState<NetworkSummary | null>(null);
  const [report, setReport] = useState<MinerDiagnosticReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/network')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && typeof d.headBlock === 'number') setNetwork(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const runScan = useCallback(
    async (addr: string, ep: string, pushUrl = true) => {
      const cleanAddr = addr.trim();
      const cleanEp = ep.trim();
      if (!cleanAddr) {
        setError('Enter a FLOP Testnet miner SS58 address.');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({ miner: cleanAddr });
        if (cleanEp) qs.set('endpoint', cleanEp);
        if (pushUrl) {
          router.replace(`/?${qs.toString()}`, { scroll: false });
        }
        const res = await fetch(`/api/diagnose?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Diagnostic request failed (HTTP ${res.status}).`);
        }
        setReport(data as MinerDiagnosticReport);
        if (data?.network) {
          setNetwork((prev) => ({
            headBlock: data.network.headBlock,
            specVersion: data.network.specVersion,
            feeMultiplier: data.network.feeMultiplier,
            blockRewards: data.miner?.blockRewards ?? prev?.blockRewards ?? null,
            gpuProbeCount: data.network.gpuProbeCount ?? prev?.gpuProbeCount ?? null,
          }));
        }
      } catch (err: unknown) {
        setReport(null);
        setError(err instanceof Error ? err.message : 'Unable to complete diagnostics.');
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  useEffect(() => {
    if (initialMiner.trim()) {
      runScan(initialMiner, initialEndpoint, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyText = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {}
  }, []);

  const cliCommand = useMemo(() => {
    const epPart = endpointInput.trim() ? ` \\\n  --endpoint ${endpointInput.trim()}` : '';
    return `# 1) Download zero-dependency CLI (Node.js 18+)
curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs -o flop-miner-doctor.mjs

# 2) Read-only diagnostics (add --fix --dry-run to preview safe local auto-repairs)
node flop-miner-doctor.mjs \\
  --state-dir /opt/flop-miner/.flop-miner-state \\
  --worker-url http://127.0.0.1:8645 \\
  --backend-url http://127.0.0.1:18000 \\
  --backend-env /opt/flop-miner/backend.env \\
  --service flop-miner.service \\
  --backend-service flop-backend.service${epPart}

# 3) Optional: generate 5-min self-heal systemd timer units
node flop-miner-doctor.mjs --service flop-miner.service --backend-service flop-backend.service --print-systemd`;
  }, [endpointInput]);

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <a href="/" className="brand mono">
            <LogoMark className="brand-icon" />
            <span>flop-miner-doctor</span>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 400,
                color: 'var(--text-muted)',
                paddingLeft: '2px',
              }}
            >
              {VERSION}
            </span>
          </a>

          <div className="topbar-right">
            {network ? (
              <div className="net-pill mono" title="Live FLOP Testnet RPC">
                <span className="live-dot" aria-hidden="true" />
                <span>#{network.headBlock.toLocaleString('en-US')}</span>
                <span>·</span>
                <span>spec {network.specVersion}</span>
                <span>·</span>
                <span>{network.feeMultiplier.toFixed(1)}x</span>
              </div>
            ) : (
              <div className="net-pill mono">Testnet RPC...</div>
            )}
            <a href="#cli" className="nav-link">
              Local CLI
            </a>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="nav-link">
              GitHub
            </a>
          </div>
        </div>
      </header>

      <main id="main-content" className="container">
        <section className="page-head">
          <h1 className="page-title">FLOP Testnet Miner Diagnostics &amp; Block Rewards</h1>
          <p className="page-subtitle">
            Inspect live Runtime 1.14.58 <code className="mono">gpu-probe-v1</code> measured
            capacity, Period {network?.blockRewards ? `#${network.blockRewards.periodIndex} ` : ''}
            <code className="mono">MinerBlockReward</code> rank &amp; payouts, expired zombie slots,
            and public <code className="mono">/session/offer</code> health in one read-only query.
          </p>
        </section>

        {network?.blockRewards && (
          <section className="reward-strip mono" aria-label="Live Miner Block Rewards Period Summary">
            <div className="reward-strip-left">
              <span className={network.blockRewards.enabled ? 'pill pill-ok' : 'pill pill-warn'}>
                {network.blockRewards.enabled ? 'REWARDS LIVE' : 'PAUSED'}
              </span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
                Period #{network.blockRewards.periodIndex}
              </span>
              <span>
                Pool: {network.blockRewards.periodPoolFlop.toLocaleString('en-US')} FLOP
              </span>
              {network.gpuProbeCount != null && (
                <>
                  <span>·</span>
                  <span>{network.gpuProbeCount.toLocaleString('en-US')} gpu-probe-v1</span>
                </>
              )}
            </div>
            <div className="reward-strip-right">
              <span>
                {network.blockRewards.activeEarningMiners.toLocaleString('en-US')} earning miners
              </span>
              <span>·</span>
              <span>{formatCompactGn(network.blockRewards.totalPeriodGn)} G_n</span>
              <span>·</span>
              <span>
                Payout #{network.blockRewards.nextPayoutBlock.toLocaleString('en-US')} (~
                {network.blockRewards.estHoursRemaining}h)
              </span>
            </div>
          </section>
        )}

        <section className="panel panel-pad" aria-label="Miner diagnostic query">
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              runScan(minerInput, endpointInput, true);
            }}
          >
            <div className="field">
              <label htmlFor="miner-ss58">Miner SS58 Address</label>
              <input
                id="miner-ss58"
                name="miner"
                type="text"
                className="input mono"
                value={minerInput}
                onChange={(e) => setMinerInput(e.target.value)}
                placeholder="5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY…"
                autoComplete="off"
                spellCheck={false}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="miner-endpoint">Public Endpoint URL (optional)</label>
              <input
                id="miner-endpoint"
                name="endpoint"
                type="url"
                className="input mono"
                value={endpointInput}
                onChange={(e) => setEndpointInput(e.target.value)}
                placeholder="https://your-miner.example.com…"
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Scanning RPC...' : 'Run Diagnostics'}
            </button>
          </form>
        </section>

        <div aria-live="polite">
          {error && (
            <div className="error-box" role="alert">
              {error}
            </div>
          )}

          {report && (
            <section className="panel" aria-label="Diagnostic results">
              <div className="verdict-bar">
                <div className="verdict-left">
                  <span className={statusPillClass(report.verdict)}>{report.verdict}</span>
                  <span className="mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    pass={report.summary.pass} · warn={report.summary.warn} · fail=
                    {report.summary.fail} · block #{report.network.headBlock.toLocaleString('en-US')}
                  </span>
                </div>
                <div className="verdict-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => copyText('url', window.location.href)}
                  >
                    {copiedId === 'url' ? 'Link Copied' : 'Copy Shareable URL'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => copyText('json', JSON.stringify(report, null, 2))}
                  >
                    {copiedId === 'json' ? 'JSON Copied' : 'Copy JSON'}
                  </button>
                </div>
              </div>

              <div className="kpi-grid">
                <div className="kpi-cell">
                  <span className="kpi-label">Calibration / Probe</span>
                  <span className="kpi-value mono">
                    {report.miner.calibration.recoveryPending
                      ? 'Recovery'
                      : report.miner.gpuProbe?.probed
                        ? `gpu-probe-v${report.miner.gpuProbe.protocolVersion}`
                        : report.miner.calibration.active
                          ? `v${report.miner.calibration.version} Retained`
                          : 'Inactive'}
                  </span>
                  <span className="kpi-sub mono">
                    {report.miner.gpuProbe?.probed
                      ? `${report.miner.gpuProbe.measuredTflops} TFLOP/s · ${report.miner.gpuProbe.deviceCount} GPU`
                      : report.miner.calibration.estDaysRemaining !== null
                        ? `${report.miner.calibration.estDaysRemaining}d left · legacy cap`
                        : 'No active burst cap'}
                  </span>
                </div>

                <div className="kpi-cell">
                  <span className="kpi-label">Burst Cap / Per-Slot</span>
                  <span className="kpi-value mono">
                    {report.miner.calibration.capGflopsPerSec !== null
                      ? report.miner.calibration.capGflopsPerSec.toLocaleString('en-US')
                      : '0'}
                  </span>
                  <span className="kpi-sub mono">
                    {report.miner.reservations.effectivePerSlotCap !== null
                      ? `slot cap: ${report.miner.reservations.effectivePerSlotCap.toLocaleString('en-US')} G_n/blk`
                      : 'GFLOP/s total calibrated'}
                  </span>
                </div>

                <div className="kpi-cell">
                  <span className="kpi-label">Ops Balance &amp; Vouchers</span>
                  <span className="kpi-value mono">
                    {report.miner.freeBalanceFlop.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    FLOP
                  </span>
                  <span className="kpi-sub mono">
                    vouchers: {Number(report.miner.inferenceVouchers).toFixed(4)}
                  </span>
                </div>

                <div className="kpi-cell">
                  <span className="kpi-label">Slots &amp; Offer Probe</span>
                  <span className="kpi-value mono">
                    {report.miner.reservations.activeLive} live /{' '}
                    {report.miner.reservations.expiredZombies} expired
                  </span>
                  <span className="kpi-sub mono">
                    {report.miner.offerProbe
                      ? report.miner.offerProbe.reachable
                        ? `HTTP ${report.miner.offerProbe.httpStatus} (${report.miner.offerProbe.latencyMs}ms)`
                        : 'Endpoint unreachable'
                      : 'No endpoint probed'}
                  </span>
                </div>
              </div>

              {report.miner.blockRewards && (
                <div className="subband" aria-label="Miner Block Rewards Period Estimate">
                  <div className="subband-head">
                    <span className="section-label" style={{ margin: 0 }}>
                      MinerBlockReward — Period #{report.miner.blockRewards.periodIndex} Cooperative Credit
                    </span>
                    <span className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                      Settled vouchers: {Number(report.miner.blockRewardVouchers).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} · 75% pool · auto payout
                    </span>
                  </div>
                  <div className="kpi-grid">
                    <div className="kpi-cell">
                      <span className="kpi-label">Credited Coop Work</span>
                      <span className="kpi-value mono">
                        {report.miner.blockRewards.creditedGn.toLocaleString('en-US')} G_n
                      </span>
                      <span className="kpi-sub mono">
                        {report.miner.blockRewards.rank !== null
                          ? `Rank #${report.miner.blockRewards.rank.toLocaleString('en-US')} / ${report.miner.blockRewards.activeEarningMiners.toLocaleString('en-US')} miners`
                          : `Unranked (0 / ${report.miner.blockRewards.activeEarningMiners.toLocaleString('en-US')})`}
                      </span>
                    </div>

                    <div className="kpi-cell">
                      <span className="kpi-label">Period Pool Share</span>
                      <span className="kpi-value mono">
                        {report.miner.blockRewards.sharePct >= 0.01
                          ? `${report.miner.blockRewards.sharePct.toFixed(4)}%`
                          : `${report.miner.blockRewards.sharePct.toFixed(6)}%`}
                      </span>
                      <span className="kpi-sub mono">
                        of {formatCompactGn(report.miner.blockRewards.totalPeriodGn)} · med{' '}
                        {formatCompactGn(report.miner.blockRewards.medianGn)}
                      </span>
                    </div>

                    <div className="kpi-cell">
                      <span className="kpi-label">Est. Period Payout</span>
                      <span className="kpi-value mono" style={{ color: 'var(--accent)' }}>
                        ~
                        {report.miner.blockRewards.estPayoutFlop.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{' '}
                        FLOP
                      </span>
                      <span className="kpi-sub mono">
                        +{' '}
                        {report.miner.blockRewards.estPayoutVouchers.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{' '}
                        BlockReward vouchers
                      </span>
                    </div>

                    <div className="kpi-cell">
                      <span className="kpi-label">Next Auto Payout</span>
                      <span className="kpi-value mono">
                        #{report.miner.blockRewards.nextPayoutBlock.toLocaleString('en-US')}
                      </span>
                      <span className="kpi-sub mono">
                        ~{report.miner.blockRewards.estHoursRemaining}h ·{' '}
                        {report.miner.blockRewards.blocksRemaining.toLocaleString('en-US')} blks left
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="panel-pad" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <h2 className="section-label">Diagnostic Checks</h2>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col" style={{ width: '92px' }}>
                          Status
                        </th>
                        <th scope="col">Check &amp; Remediation</th>
                        <th scope="col" style={{ width: '240px' }}>
                          Measured Value
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.checks.map((c) => {
                        const issueNum = c.issueRef?.replace(/^#/, '');
                        return (
                          <tr key={c.id}>
                            <td>
                              <span className={statusPillClass(c.status)}>{c.status}</span>
                            </td>
                            <td>
                              <div className="check-title">
                                {c.title}
                                {issueNum && (
                                  <a
                                    href={`${FLOP_ISSUES_URL}${issueNum}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="issue-tag mono"
                                  >
                                    {c.issueRef}
                                  </a>
                                )}
                              </div>
                              <div className="check-detail">{c.detail}</div>
                              {c.remediation && <div className="check-fix">{c.remediation}</div>}
                            </td>
                            <td className="mono" style={{ color: 'var(--text-primary)' }}>
                              {c.value}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panel-pad">
                <h2 className="section-label">
                  On-Chain Reserved Capacity Slots ({report.miner.reservations.total})
                </h2>
                {report.miner.reservations.slots.length === 0 ? (
                  <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '13px' }}>
                    No channels currently occupying capacity reservations for this miner.
                  </p>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">Channel ID</th>
                          <th scope="col">State</th>
                          <th scope="col">Escrow</th>
                          <th scope="col">Opened / Deadline</th>
                          <th scope="col">Slot Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.miner.reservations.slots.map((slot) => (
                          <tr key={slot.channelId}>
                            <td className="mono" title={slot.channelId}>
                              {shortHex(slot.channelId)}
                            </td>
                            <td className="mono">{slot.state}</td>
                            <td className="mono">{slot.escrowFlop} FLOP</td>
                            <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                              #{slot.openedAt.toLocaleString('en-US')} → #
                              {slot.deadlineBlock.toLocaleString('en-US')}
                            </td>
                            <td>
                              {slot.isExpired ? (
                                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                                  <span className="pill pill-fail mono">
                                    EXPIRED {Math.abs(slot.blocksDelta)} blks
                                  </span>
                                  <button
                                    type="button"
                                    className="btn-secondary mono"
                                    style={{ height: '26px', fontSize: '11px', padding: '0 8px' }}
                                    onClick={() =>
                                      copyText(
                                        `timeout-${slot.channelId}`,
                                        `computeChannel.timeout("${slot.channelId}")`
                                      )
                                    }
                                  >
                                    {copiedId === `timeout-${slot.channelId}`
                                      ? 'Copied'
                                      : 'Copy timeout()'}
                                  </button>
                                </div>
                              ) : (
                                <span className="pill pill-ok mono">
                                  LIVE · {slot.blocksDelta} blks left
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        <section id="cli" className="panel panel-pad" aria-label="Local CLI diagnostics">
          <h2 className="section-label">Host-Side Local CLI — Diagnostics &amp; Safe Auto-Fix ({VERSION})</h2>
          <div className="cli-grid">
            <div>
              <p style={{ margin: '0 0 12px', color: 'var(--text-secondary)', fontSize: '13.5px' }}>
                Read-only by default. Pass <code className="mono">--fix --dry-run</code> to preview
                or <code className="mono">--fix</code> to apply safe local-only remediations (never
                touches private keys or on-chain transactions), plus{' '}
                <code className="mono">--print-systemd</code> for a 5-minute self-heal timer:
              </p>
              <ul className="cli-list">
                <li>
                  <span className="cli-bullet mono">01</span>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>Signer-fence locks</strong>{' '}
                    (<code className="mono">.signer-fence.json(.1/.2)</code> &amp; orphaned
                    in-memory fences, <code className="mono">#3647</code>)
                  </span>
                </li>
                <li>
                  <span className="cli-bullet mono">02</span>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>vLLM false-200 /health</strong>{' '}
                    &amp; silent 100% GPU inference hangs (<code className="mono">#3937</code>)
                  </span>
                </li>
                <li>
                  <span className="cli-bullet mono">03</span>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      v0.1.712 silent Z.ready()
                    </strong>{' '}
                    / <code className="mono">visibleOffers: 0</code> deadlock (
                    <code className="mono">#3990</code>)
                  </span>
                </li>
                <li>
                  <span className="cli-bullet mono">04</span>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>DA funnel &amp; subprocesses</strong>{' '}
                    — 60m <code className="mono">da.submit</code> ratio, hung{' '}
                    <code className="mono">&gt;260s</code> jobs &amp; orphan workers (
                    <code className="mono">#3813</code>)
                  </span>
                </li>
                <li>
                  <span className="cli-bullet mono">05</span>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>State dir &amp; GPU thermals</strong>{' '}
                    — stale <code className="mono">.pending-close</code> /{' '}
                    <code className="mono">.da-publication</code> backlog (<code className="mono">#3710</code>)
                  </span>
                </li>
              </ul>
            </div>

            <div>
              <div className="code-head">
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  bash · exit codes: 0 healthy · 1 degraded · 2 critical · supports --json
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => copyText('cli', cliCommand)}
                >
                  {copiedId === 'cli' ? 'Copied' : 'Copy Command'}
                </button>
              </div>
              <pre className="code-block mono">{cliCommand}</pre>
            </div>
          </div>
        </section>

        <footer className="footer">
          <span className="mono">
            flop-miner-doctor {VERSION} · read-only web · zero private keys · live FLOP Testnet RPC
          </span>
          <span>
            Built by{' '}
            <a href="https://github.com/necoweb3" target="_blank" rel="noreferrer">
              necoweb3
            </a>{' '}
            ·{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              Source (MIT)
            </a>{' '}
            ·{' '}
            <a href="/llms.txt" target="_blank" rel="noreferrer" className="mono">
              llms.txt
            </a>
          </span>
        </footer>
      </main>
    </>
  );
}
