'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  Cpu,
  ExternalLink,
  Lock,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import type { AgentDiagnosticReport, MinerDiagnosticReport } from '@/lib/flop-rpc';
import { LogoMark } from './LogoMark';
import { MinerTab } from './MinerTab';
import { AgentTab } from './AgentTab';
import { ProbeTab } from './ProbeTab';
import { CliMcpTab } from './CliMcpTab';
import { APP_VERSION, REPO_URL, type ActiveTab, type NetworkSummary } from './helpers';

export function DiagnosticConsole() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialTabParam = searchParams.get('tab');
  const initialMiner = searchParams.get('miner') ?? '';
  const initialEndpoint = searchParams.get('endpoint') ?? '';
  const initialAgent = searchParams.get('agent') ?? '';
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
  const periodPct =
    br && br.distributionPeriodBlocks > 0
      ? Math.min(
          100,
          Math.max(
            2,
            Math.round(
              ((br.distributionPeriodBlocks - br.blocksRemaining) / br.distributionPeriodBlocks) *
                100
            )
          )
        )
      : 0;

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <a href="/" className="brand">
            <span className="brand-mark">
              <LogoMark />
            </span>
            <span>flop-miner-doctor</span>
            <span className="brand-ver mono">{APP_VERSION}</span>
          </a>

          <div className="topbar-right">
            {network ? (
              <div className="rpc-chip mono" title="Live FLOP Testnet RPC">
                <span className="live-dot" aria-hidden="true" />
                <span>#{network.headBlock.toLocaleString('en-US')}</span>
                <span>·</span>
                <span>spec {network.specVersion}</span>
                <span>·</span>
                <span>{network.feeMultiplier.toFixed(1)}x gas</span>
              </div>
            ) : (
              <div className="rpc-chip mono">Connecting RPC…</div>
            )}

            <a href={REPO_URL} target="_blank" rel="noreferrer" className="top-link">
              <span>GitHub</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </div>
      </header>

      <main className="shell">
        {/* Compact Hero + Live Period Progress */}
        <section className="hero-row">
          <div className="hero-copy">
            <span className="hero-eyebrow mono">
              <Zap size={12} />
              <span>
                FLOP TESTNET · RUNTIME 1.14.58
                {network ? ` · ${network.feeMultiplier.toFixed(0)}x GAS` : ''}
              </span>
            </span>
            <h1 className="hero-title">Miner &amp; Agent Diagnostics</h1>
            <p className="hero-sub">
              Check miner health, rescue stuck agent channels without losing gas, and plan your
              gpu-probe-v1 upgrade in seconds.
            </p>
          </div>

          {br?.enabled && (
            <div className="period-widget" aria-label="Live MinerBlockReward period">
              <div className="period-head">
                <span className="period-badge">
                  <span className="live-dot" />
                  <span>Period #{br.periodIndex} Live</span>
                </span>
                <span className="mono" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                  ~{br.estHoursRemaining}h left
                </span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${periodPct}%` }} />
              </div>
              <div className="period-meta mono">
                <span>{br.activeEarningMiners.toLocaleString('en-US')} earning</span>
                <span>
                  {network?.gpuProbeCount != null
                    ? `${network.gpuProbeCount.toLocaleString('en-US')} probed`
                    : `${periodPct}%`}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Segmented Mode Tabs */}
        <div className="tabs-row">
          <div className="seg-tabs" role="tablist" aria-label="Console views">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'miner'}
              className={`seg-tab ${activeTab === 'miner' ? 'seg-tab-active' : ''}`}
              onClick={() => switchTab('miner')}
            >
              <Activity size={14} />
              <span>Miner</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'agent'}
              className={`seg-tab ${activeTab === 'agent' ? 'seg-tab-active' : ''}`}
              onClick={() => switchTab('agent')}
            >
              <ShieldCheck size={14} />
              <span>Agent Rescue</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'probe'}
              className={`seg-tab ${activeTab === 'probe' ? 'seg-tab-active' : ''}`}
              onClick={() => switchTab('probe')}
            >
              <Cpu size={14} />
              <span>GPU Probe</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cli'}
              className={`seg-tab ${activeTab === 'cli' ? 'seg-tab-active' : ''}`}
              onClick={() => switchTab('cli')}
            >
              <Terminal size={14} />
              <span>CLI &amp; MCP</span>
            </button>
          </div>

          <div className="trust-pills">
            <span className="trust-pill">
              <Lock size={12} />
              <span>Read-only · No keys or wallet connect</span>
            </span>
          </div>
        </div>

        {/* Active Tab View */}
        {activeTab === 'miner' && (
          <MinerTab
            minerInput={minerInput}
            endpointInput={endpointInput}
            onMinerChange={setMinerInput}
            onEndpointChange={setEndpointInput}
            onSubmit={() => runScan(minerInput, endpointInput, true)}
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
          <span>flop-miner-doctor · Open-source MIT community tool for FLOP Testnet</span>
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
              Issue #4105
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
