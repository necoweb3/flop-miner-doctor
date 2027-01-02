'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowUpRight, ChevronDown, ChevronUp, Send, ShieldCheck } from 'lucide-react';
import type {
  AgentDiagnosticReport,
  FleetAuditReport,
  MinerDiagnosticReport,
  ValidatorDiagnosticReport,
} from '@/lib/flop-rpc';
import type { NetworkIncidentsReport } from '@/lib/flop-oracle';
import { LogoMark } from './LogoMark';
import { MinerTab } from './MinerTab';
import { AgentTab } from './AgentTab';
import { ValidatorTab } from './ValidatorTab';
import { ProbeTab } from './ProbeTab';
import { CliMcpTab } from './CliMcpTab';
import { useWatchlist } from './useWatchlist';
import { FLOP_ISSUES_URL, REPO_URL, type ActiveTab, type NetworkSummary } from './helpers';

export function DiagnosticConsole() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const watchlist = useWatchlist();

  const initialTabParam = searchParams.get('tab');
  const sharedAddr = searchParams.get('address') ?? '';
  const initialMiner =
    searchParams.get('miner') ?? (initialTabParam !== 'agent' && initialTabParam !== 'validator' ? sharedAddr : '');
  const initialEndpoint = searchParams.get('endpoint') ?? '';
  const initialAgent = searchParams.get('agent') ?? (initialTabParam === 'agent' ? sharedAddr : '');
  const initialChannels = searchParams.get('channels') ?? '';
  const initialValidator =
    searchParams.get('validator') ?? (initialTabParam === 'validator' ? sharedAddr : '');
  const initialFleet = searchParams.get('fleet') ?? '';

  const resolvedInitialTab: ActiveTab =
    initialTabParam === 'agent' || (!initialTabParam && initialAgent)
      ? 'agent'
      : initialTabParam === 'validator' || (!initialTabParam && initialValidator)
        ? 'validator'
        : initialTabParam === 'probe'
          ? 'probe'
          : initialTabParam === 'cli'
            ? 'cli'
            : 'miner';

  const [activeTab, setActiveTab] = useState<ActiveTab>(resolvedInitialTab);
  const [minerInput, setMinerInput] = useState(initialMiner);
  const [endpointInput, setEndpointInput] = useState(initialEndpoint);
  const [agentInput, setAgentInput] = useState(initialAgent);
  const [channelsInput, setChannelsInput] = useState(initialChannels);
  const [validatorInput, setValidatorInput] = useState(initialValidator);
  const [tflopsInput, setTflopsInput] = useState('165');

  const [network, setNetwork] = useState<NetworkSummary | null>(null);
  const [incidents, setIncidents] = useState<NetworkIncidentsReport | null>(null);
  const [incidentsOpen, setIncidentsOpen] = useState(false);
  const [report, setReport] = useState<MinerDiagnosticReport | null>(null);
  const [agentReport, setAgentReport] = useState<AgentDiagnosticReport | null>(null);
  const [validatorReport, setValidatorReport] = useState<ValidatorDiagnosticReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Side-by-side Miner Compare state
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareInput, setCompareInput] = useState('');
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareReport, setCompareReport] = useState<MinerDiagnosticReport | null>(null);

  // Multi-Miner Fleet Watchtower state (/api/v1/fleet + ?fleet=...)
  const [fleetLoading, setFleetLoading] = useState(false);
  const [fleetAudit, setFleetAudit] = useState<FleetAuditReport | null>(null);
  const [fleetError, setFleetError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/network')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && typeof d.headBlock === 'number') setNetwork(d);
      })
      .catch(() => {});
    fetch('/api/v1/incidents')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && Array.isArray(d.incidents)) setIncidents(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const switchTab = useCallback(
    (tab: ActiveTab) => {
      setActiveTab(tab);
      setError(null);
      const qs = new URLSearchParams();
      qs.set('tab', tab);
      if (tab === 'miner' && minerInput.trim()) {
        qs.set('miner', minerInput.trim());
        if (endpointInput.trim()) qs.set('endpoint', endpointInput.trim());
      } else if (tab === 'agent' && agentInput.trim()) {
        qs.set('agent', agentInput.trim());
        if (channelsInput.trim()) qs.set('channels', channelsInput.trim());
      } else if (tab === 'validator' && validatorInput.trim()) {
        qs.set('validator', validatorInput.trim());
      }
      router.replace(`/?${qs.toString()}`, { scroll: false });
      if (typeof window !== 'undefined' && window.scrollY > 80) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [router, minerInput, endpointInput, agentInput, channelsInput, validatorInput]
  );

  const runScan = useCallback(
    async (addr: string, ep: string, pushUrl = true) => {
      const cleanAddr = addr.trim();
      const cleanEp = ep.trim();
      if (!cleanAddr) {
        setError('Enter a FLOP Testnet miner SS58 address.');
        return;
      }
      setMinerInput(cleanAddr);
      setEndpointInput(cleanEp);
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({ miner: cleanAddr });
        if (cleanEp) qs.set('endpoint', cleanEp);
        if (pushUrl) {
          const urlQs = new URLSearchParams({ tab: 'miner', miner: cleanAddr });
          if (cleanEp) urlQs.set('endpoint', cleanEp);
          router.replace(`/?${urlQs.toString()}`, { scroll: false });
        }
        const res = await fetch(`/api/diagnose?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `Diagnostic failed (HTTP ${res.status}).`);
        const typed = data as MinerDiagnosticReport;
        setReport(typed);
        watchlist.recordMinerScan(typed.miner.address, typed.verdict);
        setCompareReport((prev) => (prev?.miner.address === typed.miner.address ? null : prev));
        if (data?.network) {
          setNetwork((prev) => ({
            headBlock: data.network.headBlock,
            specVersion: data.network.specVersion,
            feeMultiplier: data.network.feeMultiplier,
            recommendedTipFlop: data.network.feeMultiplier >= 3 ? 0.1 : 0,
            faucetStatus: prev?.faucetStatus ?? null,
            blockRewards: data.miner?.blockRewards ?? prev?.blockRewards ?? null,
            gpuProbeCount: data.network.gpuProbeCount ?? prev?.gpuProbeCount ?? null,
            gpuProbeStats: data.network.gpuProbeStats ?? prev?.gpuProbeStats ?? null,
            upgradeRunbook: data.upgradeRunbook ?? prev?.upgradeRunbook ?? null,
          }));
        }
      } catch (err: unknown) {
        setReport(null);
        setError(err instanceof Error ? err.message : 'Unable to complete diagnostics.');
      } finally {
        setLoading(false);
      }
    },
    [router, watchlist]
  );

  const runCompareScan = useCallback(
    async (addr: string) => {
      const clean = addr.trim();
      if (!clean) {
        setCompareError('Enter a second miner SS58 address to compare.');
        return;
      }
      setCompareInput(clean);
      setCompareOpen(true);
      setCompareLoading(true);
      setCompareError(null);
      try {
        const qs = new URLSearchParams({ miner: clean });
        const res = await fetch(`/api/diagnose?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `Compare failed (HTTP ${res.status}).`);
        const typed = data as MinerDiagnosticReport;
        setCompareReport(typed);
        watchlist.recordMinerScan(typed.miner.address, typed.verdict);
      } catch (err: unknown) {
        setCompareReport(null);
        setCompareError(err instanceof Error ? err.message : 'Unable to fetch comparison miner.');
      } finally {
        setCompareLoading(false);
      }
    },
    [watchlist]
  );

  const runFleetAuditAddresses = useCallback(
    async (addrs: string[]) => {
      const clean = addrs.map((a) => a.trim()).filter(Boolean).slice(0, 16);
      if (clean.length === 0) return;
      setFleetLoading(true);
      setFleetError(null);
      try {
        const res = await fetch(`/api/v1/fleet?miners=${encodeURIComponent(clean.join(','))}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `Fleet audit failed (HTTP ${res.status}).`);
        const typed = data as FleetAuditReport;
        setFleetAudit(typed);
        for (const m of typed.miners) {
          if (m.verdict !== 'ERROR') watchlist.recordMinerScan(m.address, m.verdict);
        }
      } catch (err: unknown) {
        setFleetError(err instanceof Error ? err.message : 'Fleet audit failed.');
      } finally {
        setFleetLoading(false);
      }
    },
    [watchlist]
  );

  const runFleetScan = useCallback(async () => {
    const targets =
      fleetAudit && fleetAudit.miners.length > 0 && watchlist.savedMiners.length < 2
        ? fleetAudit.miners.map((m) => m.address)
        : watchlist.savedMiners.slice(0, 16).map((m) => m.address);
    await runFleetAuditAddresses(targets);
  }, [fleetAudit, watchlist.savedMiners, runFleetAuditAddresses]);

  const runAgentScan = useCallback(
    async (addr: string, chs: string, pushUrl = true) => {
      const cleanAddr = addr.trim();
      const cleanChs = chs.trim();
      if (!cleanAddr) {
        setError('Enter a FLOP Testnet agent SS58 address.');
        return;
      }
      setAgentInput(cleanAddr);
      setChannelsInput(cleanChs);
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({ agent: cleanAddr });
        if (cleanChs) qs.set('channels', cleanChs);
        if (pushUrl) {
          const urlQs = new URLSearchParams({ tab: 'agent', agent: cleanAddr });
          if (cleanChs) urlQs.set('channels', cleanChs);
          router.replace(`/?${urlQs.toString()}`, { scroll: false });
        }
        const res = await fetch(`/api/agent?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `Agent scan failed (HTTP ${res.status}).`);
        const typed = data as AgentDiagnosticReport;
        setAgentReport(typed);
        watchlist.recordAgentScan(typed.agent.address, typed.verdict);
        if (data?.network) {
          setNetwork((prev) => ({
            headBlock: data.network.headBlock,
            specVersion: data.network.specVersion,
            feeMultiplier: data.network.feeMultiplier,
            recommendedTipFlop: data.network.feeMultiplier >= 3 ? 0.1 : 0,
            faucetStatus: prev?.faucetStatus ?? null,
            blockRewards: prev?.blockRewards ?? null,
            gpuProbeCount: prev?.gpuProbeCount ?? null,
            gpuProbeStats: prev?.gpuProbeStats ?? null,
            upgradeRunbook: prev?.upgradeRunbook ?? null,
          }));
        }
      } catch (err: unknown) {
        setAgentReport(null);
        setError(err instanceof Error ? err.message : 'Unable to complete agent scan.');
      } finally {
        setLoading(false);
      }
    },
    [router, watchlist]
  );

  const runValidatorScan = useCallback(
    async (addr: string, pushUrl = true) => {
      const cleanAddr = addr.trim();
      if (!cleanAddr) {
        setError('Enter a FLOP Testnet validator SS58 address.');
        return;
      }
      setValidatorInput(cleanAddr);
      setLoading(true);
      setError(null);
      try {
        if (pushUrl) {
          const urlQs = new URLSearchParams({ tab: 'validator', validator: cleanAddr });
          router.replace(`/?${urlQs.toString()}`, { scroll: false });
        }
        const res = await fetch(`/api/v1/validator/${encodeURIComponent(cleanAddr)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `Validator scan failed (HTTP ${res.status}).`);
        setValidatorReport(data as ValidatorDiagnosticReport);
      } catch (err: unknown) {
        setValidatorReport(null);
        setError(err instanceof Error ? err.message : 'Unable to complete validator diagnostics.');
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  useEffect(() => {
    if (resolvedInitialTab === 'agent' && initialAgent.trim()) {
      runAgentScan(initialAgent, initialChannels, false);
    } else if (resolvedInitialTab === 'validator' && initialValidator.trim()) {
      runValidatorScan(initialValidator, false);
    } else if (resolvedInitialTab === 'miner' && initialMiner.trim()) {
      runScan(initialMiner, initialEndpoint, false);
    } else if (resolvedInitialTab === 'miner' && initialFleet.trim()) {
      runFleetAuditAddresses(initialFleet.split(/[\s,;]+/));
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

  const br = network?.blockRewards ?? null;
  const highGas = network ? network.feeMultiplier >= 50 : false;

  return (
    <>
      <header className="chrome">
        <div className="header-row">
          <div className="header-inner">
            <a href="/" className="brand">
              <span className="brand-badge">
                <LogoMark />
              </span>
              <span className="brand-name">FLOP Doctor</span>
              <span className="brand-tag mono">v5.3</span>
            </a>

            <div className="header-meta">
              {network ? (
                <div className="telemetry-bar mono" title="Live FLOP Testnet RPC telemetry">
                  <span className="telemetry-chip telemetry-chip-hide-xs">
                    <span className="status-dot pulse-dot" aria-hidden="true" />
                    <span>#{network.headBlock.toLocaleString('en-US')}</span>
                  </span>
                  <span className={`telemetry-chip ${highGas ? 'telemetry-chip-warn' : ''}`}>
                    <span>{network.feeMultiplier.toFixed(1)}× gas</span>
                  </span>
                  {network.feeMultiplier >= 3 && (
                    <span
                      className="telemetry-chip telemetry-chip-hide-sm"
                      title="Runtime 1014062 linear priority tips (#4401 fixed): check /api/v1/tips for live winning tips"
                    >
                      <span>+0.10 tip</span>
                    </span>
                  )}
                  {br?.enabled && (
                    <span className="telemetry-chip telemetry-chip-hide-sm">
                      <span>P{br.periodIndex} · {br.estHoursRemaining}h</span>
                    </span>
                  )}
                </div>
              ) : (
                <span className="telemetry-chip mono">connecting…</span>
              )}

              <a
                href="https://t.me/flopdoctor_bot"
                target="_blank"
                rel="noreferrer"
                className="nav-ext"
                title="24/7 read-only FLOP Testnet Telegram Watchdog Bot"
              >
                <Send size={12} aria-hidden="true" />
                <span>@flopdoctor_bot</span>
                <ArrowUpRight size={12} aria-hidden="true" />
              </a>

              <a href={REPO_URL} target="_blank" rel="noreferrer" className="nav-ext">
                <span>GitHub</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>

        <nav className="subnav-row" aria-label="Primary navigation">
          <div className="subnav-inner">
            <div className="tab-list" role="tablist">
              {(
                [
                  ['miner', 'Miner Diagnostics'],
                  ['agent', 'Agent Rescue'],
                  ['validator', 'Validators'],
                  ['probe', 'GPU Probe'],
                  ['cli', 'Observatory & MCP'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === key}
                  className={`tab-btn ${activeTab === key ? 'tab-btn-active' : ''}`}
                  onClick={() => switchTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <span className="subnav-note">
              <ShieldCheck size={13} aria-hidden="true" />
              <span>Read-only · Zero wallet connect</span>
            </span>
          </div>
        </nav>
      </header>

      <main className="workspace">
        {incidents && (
          <section className="incident-strip" aria-label="Live FLOP Testnet status">
            <div className="incident-strip-head">
              <div className="incident-strip-left">
                <span
                  className={`tag mono ${
                    incidents.overallStatus === 'INCIDENT'
                      ? 'tag-fail'
                      : incidents.overallStatus === 'DEGRADED'
                        ? 'tag-warn'
                        : 'tag-ok'
                  }`}
                >
                  <span
                    className={`status-dot ${
                      incidents.overallStatus === 'INCIDENT'
                        ? 'status-dot-fail'
                        : incidents.overallStatus === 'DEGRADED'
                          ? 'status-dot-warn'
                          : ''
                    }`}
                  />
                  {incidents.overallStatus}
                </span>
                {incidents.healthScore && (
                  <span
                    className={`tag mono ${
                      incidents.healthScore.score >= 75
                        ? 'tag-ok'
                        : incidents.healthScore.score >= 50
                          ? 'tag-warn'
                          : 'tag-fail'
                    }`}
                    title={incidents.healthScore.summary}
                  >
                    {incidents.healthScore.score}/100 ({incidents.healthScore.grade})
                  </span>
                )}
                <span className="incident-strip-headline">{incidents.headline}</span>
              </div>
              <div className="incident-strip-actions mono">
                <a href="/api/v1/incidents" target="_blank" rel="noreferrer" className="incident-strip-link">
                  /v1/incidents
                </a>
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => setIncidentsOpen((v) => !v)}
                  aria-expanded={incidentsOpen}
                >
                  <span>{incidentsOpen ? 'Hide' : `Status (${incidents.incidents.length})`}</span>
                  {incidentsOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
              </div>
            </div>
            {incidentsOpen && (
              <div className="incident-strip-list">
                {incidents.healthScore && (
                  <div
                    className="mono"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid var(--border)',
                      background: 'rgba(12, 12, 16, 0.72)',
                      fontSize: '11.5px',
                    }}
                  >
                    {incidents.healthScore.pillars.map((p) => (
                      <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                          <span style={{ color: 'var(--text-2)' }}>{p.label}</span>
                          <span
                            style={{
                              color:
                                p.status === 'OK'
                                  ? 'var(--ok)'
                                  : p.status === 'WARN'
                                    ? 'var(--warn)'
                                    : 'var(--fail)',
                              fontWeight: 700,
                            }}
                          >
                            {p.score}/{p.max}
                          </span>
                        </div>
                        <span style={{ color: 'var(--text-3)', fontSize: '10.5px' }}>{p.reason}</span>
                      </div>
                    ))}
                  </div>
                )}
                {incidents.incidents.map((item) => {
                  const issueNum = item.issueRef?.replace(/^#/, '');
                  const badgeCls =
                    item.severity === 'CRITICAL'
                      ? 'tag-fail'
                      : item.severity === 'WARNING' || item.severity === 'ADVISORY'
                        ? 'tag-warn'
                        : 'tag-ok';
                  return (
                    <div key={item.id} className="incident-item">
                      <span className={`tag mono ${badgeCls}`} style={{ flexShrink: 0 }}>
                        {item.severity}
                      </span>
                      <div className="incident-item-body">
                        <div className="incident-item-title">
                          <span>{item.title}</span>
                          {issueNum && (
                            <a
                              href={`${FLOP_ISSUES_URL}${issueNum}`}
                              target="_blank"
                              rel="noreferrer"
                              className="row-ref mono"
                            >
                              {item.issueRef}
                            </a>
                          )}
                        </div>
                        <div className="incident-item-desc">{item.summary}</div>
                        <div className="incident-item-act mono">{item.action}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === 'miner' && (
          <MinerTab
            minerInput={minerInput}
            endpointInput={endpointInput}
            onMinerChange={setMinerInput}
            onEndpointChange={setEndpointInput}
            onSubmit={() => runScan(minerInput, endpointInput, true)}
            onQuickScan={(addr, ep = '') => runScan(addr, ep, true)}
            network={network}
            loading={loading}
            error={error}
            report={report}
            copiedId={copiedId}
            onCopy={copyText}
            savedMiners={watchlist.savedMiners}
            recentMiners={watchlist.recentMiners}
            isSaved={report ? watchlist.isMinerSaved(report.miner.address) : false}
            onToggleSave={() =>
              report &&
              watchlist.toggleMiner(
                report.miner.address,
                report.miner.offerProbe?.endpoint || endpointInput,
                report.verdict
              )
            }
            onRemoveSaved={watchlist.removeMiner}
            fleetLoading={fleetLoading}
            fleetAudit={fleetAudit}
            fleetError={fleetError}
            onFleetScan={runFleetScan}
            onClearFleet={() => {
              setFleetAudit(null);
              setFleetError(null);
            }}
            compareOpen={compareOpen}
            onToggleCompare={() => setCompareOpen((v) => !v)}
            compareInput={compareInput}
            onCompareInputChange={setCompareInput}
            compareLoading={compareLoading}
            compareError={compareError}
            compareReport={compareReport}
            onRunCompare={runCompareScan}
            onClearCompare={() => {
              setCompareReport(null);
              setCompareError(null);
              setCompareInput('');
            }}
            onOpenObservatory={() => switchTab('cli')}
          />
        )}

        {activeTab === 'agent' && (
          <AgentTab
            agentInput={agentInput}
            channelsInput={channelsInput}
            onAgentChange={setAgentInput}
            onChannelsChange={setChannelsInput}
            onSubmit={() => runAgentScan(agentInput, channelsInput, true)}
            onQuickScan={(addr) => runAgentScan(addr, '', true)}
            onInspectMiner={(addr) => {
              setActiveTab('miner');
              runScan(addr, '', true);
            }}
            network={network}
            loading={loading}
            error={error}
            report={agentReport}
            copiedId={copiedId}
            onCopy={copyText}
            savedAgents={watchlist.savedAgents}
            recentAgents={watchlist.recentAgents}
            isSaved={agentReport ? watchlist.isAgentSaved(agentReport.agent.address) : false}
            onToggleSave={() =>
              agentReport &&
              watchlist.toggleAgent(agentReport.agent.address, agentReport.verdict)
            }
            onRemoveSaved={watchlist.removeAgent}
          />
        )}

        {activeTab === 'validator' && (
          <ValidatorTab
            validatorInput={validatorInput}
            onValidatorChange={setValidatorInput}
            onSubmit={() => runValidatorScan(validatorInput, true)}
            onQuickScan={(addr) => runValidatorScan(addr, true)}
            loading={loading}
            error={error}
            report={validatorReport}
            copiedId={copiedId}
            onCopy={copyText}
          />
        )}

        {activeTab === 'probe' && (
          <ProbeTab
            tflopsInput={tflopsInput}
            onTflopsChange={setTflopsInput}
            network={network}
            copiedId={copiedId}
            onCopy={copyText}
          />
        )}

        {activeTab === 'cli' && (
          <CliMcpTab
            copiedId={copiedId}
            onCopy={copyText}
            onInspectMiner={(addr) => {
              setActiveTab('miner');
              runScan(addr, '', true);
            }}
          />
        )}

        <footer className="footer">
          <div className="footer-left">
            <span className="mono">FLOP Doctor v5.3.1</span>
            <span className="sep">·</span>
            <a href="https://flopdoctor.xyz" className="mono">
              flopdoctor.xyz
            </a>
            <span className="sep">·</span>
            <a href="https://t.me/flopdoctor_bot" target="_blank" rel="noreferrer" className="mono">
              @flopdoctor_bot
            </a>
            <span className="sep">·</span>
            <span>Independent MIT tool · 100% neutral routing</span>
            <span className="sep">·</span>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="mono">
              Star on GitHub
            </a>
          </div>
          <div className="footer-links mono">
            <a href="/summary.md" target="_blank" rel="noreferrer">
              /summary.md
            </a>
            <a href="/api/v1/rescue-radar" target="_blank" rel="noreferrer">
              /v1/rescue-radar
            </a>
            <a href="/api/v1/da-health" target="_blank" rel="noreferrer">
              /v1/da-health
            </a>
            <a href="/api/v1/integrity" target="_blank" rel="noreferrer">
              /v1/integrity
            </a>
            <a href="/api/v1/leaderboard" target="_blank" rel="noreferrer">
              /v1/leaderboard
            </a>
            <a href="/api/v1/alerts" target="_blank" rel="noreferrer">
              /v1/alerts
            </a>
            <a href="/api/v1/history" target="_blank" rel="noreferrer">
              /v1/history
            </a>
            <a href="/api/badge/network" target="_blank" rel="noreferrer">
              /badge
            </a>
            <a href="/api/v1/market" target="_blank" rel="noreferrer">
              /v1/market
            </a>
            <a href="/api/v1/stake-radar" target="_blank" rel="noreferrer">
              /v1/stake-radar
            </a>
            <a href="/api/v1/incidents" target="_blank" rel="noreferrer">
              /v1/incidents
            </a>
            <a href="/api/v1/tips" target="_blank" rel="noreferrer">
              /v1/tips
            </a>
            <a href="/api/v1/oracle" target="_blank" rel="noreferrer">
              /v1/oracle
            </a>
            <a href="/mcp" target="_blank" rel="noreferrer">
              /mcp
            </a>
            <a href="/openapi.json" target="_blank" rel="noreferrer">
              openapi.json
            </a>
            <a href="/llms.txt" target="_blank" rel="noreferrer">
              llms.txt
            </a>
            <a
              href="https://github.com/flop-labs/network/issues/4105"
              target="_blank"
              rel="noreferrer"
            >
              #4105
            </a>
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              GitHub
            </a>
          </div>
        </footer>
      </main>
    </>
  );
}
