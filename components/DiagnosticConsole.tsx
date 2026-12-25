'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import type { AgentDiagnosticReport, MinerDiagnosticReport } from '@/lib/flop-rpc';
import { LogoMark } from './LogoMark';
import { MinerTab } from './MinerTab';
import { AgentTab } from './AgentTab';
import { ProbeTab } from './ProbeTab';
import { CliMcpTab } from './CliMcpTab';
import { REPO_URL, type ActiveTab, type NetworkSummary } from './helpers';

export function DiagnosticConsole() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialTabParam = searchParams.get('tab');
  const sharedAddr = searchParams.get('address') ?? '';
  const initialMiner = searchParams.get('miner') ?? (initialTabParam !== 'agent' ? sharedAddr : '');
  const initialEndpoint = searchParams.get('endpoint') ?? '';
  const initialAgent = searchParams.get('agent') ?? (initialTabParam === 'agent' ? sharedAddr : '');
  const initialChannels = searchParams.get('channels') ?? '';

  const resolvedInitialTab: ActiveTab =
    initialTabParam === 'agent' || (!initialTabParam && initialAgent)
      ? 'agent'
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
  const [tflopsInput, setTflopsInput] = useState('165');

  const [network, setNetwork] = useState<NetworkSummary | null>(null);
  const [report, setReport] = useState<MinerDiagnosticReport | null>(null);
  const [agentReport, setAgentReport] = useState<AgentDiagnosticReport | null>(null);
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
      }
      router.replace(`/?${qs.toString()}`, { scroll: false });
      if (typeof window !== 'undefined' && window.scrollY > 80) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [router, minerInput, endpointInput, agentInput, channelsInput]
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
        setReport(data as MinerDiagnosticReport);
        if (data?.network) {
          setNetwork((prev) => ({
            headBlock: data.network.headBlock,
            specVersion: data.network.specVersion,
            feeMultiplier: data.network.feeMultiplier,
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
    [router]
  );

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
        setAgentReport(data as AgentDiagnosticReport);
        if (data?.network) {
          setNetwork((prev) => ({
            headBlock: data.network.headBlock,
            specVersion: data.network.specVersion,
            feeMultiplier: data.network.feeMultiplier,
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
    [router]
  );

  useEffect(() => {
    if (resolvedInitialTab === 'agent' && initialAgent.trim()) {
      runAgentScan(initialAgent, initialChannels, false);
    } else if (resolvedInitialTab === 'miner' && initialMiner.trim()) {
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
              <span className="brand-name">flop-miner-doctor</span>
              <span className="brand-tag mono">v2.4</span>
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
                  {br?.enabled && (
                    <span className="telemetry-chip telemetry-chip-hide-sm">
                      <span>P{br.periodIndex} · {br.estHoursRemaining}h</span>
                    </span>
                  )}
                </div>
              ) : (
                <span className="telemetry-chip mono">connecting…</span>
              )}

              <a href={REPO_URL} target="_blank" rel="noreferrer" className="nav-ext">
                <span>GitHub</span>
                <ArrowUpRight size={13} />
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
                  ['probe', 'GPU Probe'],
                  ['cli', 'CLI & MCP'],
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
        {activeTab === 'miner' && (
          <MinerTab
            minerInput={minerInput}
            endpointInput={endpointInput}
            onMinerChange={setMinerInput}
            onEndpointChange={setEndpointInput}
            onSubmit={() => runScan(minerInput, endpointInput, true)}
            onQuickScan={(addr) => runScan(addr, '', true)}
            network={network}
            loading={loading}
            error={error}
            report={report}
            copiedId={copiedId}
            onCopy={copyText}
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
            network={network}
            loading={loading}
            error={error}
            report={agentReport}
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

        {activeTab === 'cli' && <CliMcpTab copiedId={copiedId} onCopy={copyText} />}

        <footer className="footer">
          <div className="footer-left">
            <span className="mono">flop-miner-doctor v2.4.0</span>
            <span className="sep">·</span>
            <span>MIT License · Unofficial FLOP Testnet utility</span>
          </div>
          <div className="footer-links mono">
            <a href="/llms.txt" target="_blank" rel="noreferrer">
              llms.txt
            </a>
            <a href="/api/upgrade" target="_blank" rel="noreferrer">
              /api/upgrade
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
