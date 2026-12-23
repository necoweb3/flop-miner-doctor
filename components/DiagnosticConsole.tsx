'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type {
  AgentDiagnosticReport,
  CheckStatus,
  GpuProbeNetworkStats,
  MinerDiagnosticReport,
  NetworkBlockRewardsSummary,
  UpgradeRunbook,
} from '@/lib/flop-rpc';
import { LogoMark } from './LogoMark';

const REPO_URL = 'https://github.com/necoweb3/flop-miner-doctor';
const FLOP_ISSUES_URL = 'https://github.com/flop-labs/network/issues/';
const VERSION = 'v1.6.0';

type ActiveTab = 'miner' | 'agent' | 'probe';

interface NetworkSummary {
  headBlock: number;
  specVersion: number;
  feeMultiplier: number;
  blockRewards?: NetworkBlockRewardsSummary | null;
  gpuProbeCount?: number | null;
  gpuProbeStats?: GpuProbeNetworkStats | null;
  upgradeRunbook?: UpgradeRunbook | null;
}

const GPU_PRESETS = [
  { label: 'GTX 1660S (~3)', tflops: '3' },
  { label: 'RTX 3090 (~71)', tflops: '71' },
  { label: 'RTX 4090 (~165)', tflops: '165' },
  { label: 'RTX 5090 (~210)', tflops: '210' },
  { label: 'H100 (~345)', tflops: '345' },
];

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

function buildMinerAiPrompt(r: MinerDiagnosticReport): string {
  const issues = r.checks
    .filter((c) => c.status !== 'PASS')
    .map(
      (c) =>
        `- [${c.status}] ${c.title}: ${c.value} — ${c.detail}${c.remediation ? ` | Fix: ${c.remediation}` : ''}`
    );
  const zombies = r.miner.reservations.slots
    .filter((s) => s.isExpired)
    .map((s) => `  - computeChannel.timeout("${s.channelId}") (escrow ${s.escrowFlop} FLOP)`);
  const rb = r.upgradeRunbook;
  return [
    `Help me audit and safely fix my FLOP Network Testnet miner (${r.miner.address}).`,
    `Live diagnostic snapshot from flop-miner-doctor (block #${r.network.headBlock}, runtime ${r.network.specVersion}, gas ${r.network.feeMultiplier}x, verdict=${r.verdict}):`,
    `- Calibration: ${r.miner.gpuProbe?.probed ? `gpu-probe-v${r.miner.gpuProbe.protocolVersion} (${r.miner.gpuProbe.measuredTflops} TFLOP/s, cap ${r.miner.gpuProbe.effectiveCapGnPerSec} G_n/s)` : `Legacy Retained Cap (${r.miner.calibration.capGflopsPerSec ?? 0} GFLOP/s, ${r.miner.calibration.estDaysRemaining ?? '?'}d left, expires #${r.miner.calibration.expiresAt ?? '?'})`}`,
    `- Ops Balance: ${r.miner.freeBalanceFlop} FLOP | Reservations: ${r.miner.reservations.activeLive} live / ${r.miner.reservations.expiredZombies} expired`,
    r.miner.blockRewards
      ? `- MinerBlockReward Period #${r.miner.blockRewards.periodIndex}: ${r.miner.blockRewards.creditedGn.toLocaleString('en-US')} coop G_n (rank #${r.miner.blockRewards.rank ?? 'unranked'}/${r.miner.blockRewards.activeEarningMiners}, est ~${r.miner.blockRewards.estPayoutFlop.toFixed(2)} FLOP)`
      : '',
    issues.length > 0 ? `\nFindings requiring attention:\n${issues.join('\n')}` : '\nAll on-chain checks passed.',
    zombies.length > 0 ? `\nExpired zombie slots to timeout:\n${zombies.join('\n')}` : '',
    `\nOfficial upgrade guide: ${rb.officialDocUrl}`,
    `Live releases.json (${rb.manifestUrl}): miner-worker v${rb.components.minerWorker.latest}, miner-vllm-toploc v${rb.components.minerVllmToploc.latest}`,
    `\nSafe next steps on my host (read-only first, never touch private keys or create a new account):`,
    `1) curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs -o flop-miner-doctor.mjs`,
    `2) node flop-miner-doctor.mjs --check-probe --miner ${r.miner.address}`,
    `3) If any local worker/vLLM/fence issues are found, preview with --fix --dry-run before asking me to apply --fix.`,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildAgentAiPrompt(a: AgentDiagnosticReport): string {
  const chLines = a.agent.channels.map(
    (c) =>
      `- ${c.channelId} (${c.state}, escrow ${c.escrowFlop} FLOP, verdict=${c.profitVerdict}, estFee=${c.estFeeFlop ?? 'n/a'} FLOP, breakEven=${c.breakEvenMultiplier ? `${c.breakEvenMultiplier}x` : 'n/a'}${c.extrinsicHint ? `, call=${c.extrinsicHint}` : ''})`
  );
  const findings = a.checks
    .filter((c) => c.status !== 'PASS')
    .map((c) => `- [${c.status}] ${c.title}: ${c.value} — ${c.remediation || c.detail}`);
  return [
    `Help me inspect and safely rescue my FLOP Network Testnet agent wallet (${a.agent.address}) without losing FLOP to recovery gas.`,
    `Live snapshot from flop-miner-doctor (block #${a.network.headBlock}, runtime ${a.network.specVersion}, gas ${a.network.feeMultiplier}x, verdict=${a.verdict}):`,
    `- Free Balance: ${a.agent.freeBalanceFlop} FLOP | Agent Vouchers: ${a.agent.agentVouchers}`,
    `- Open Gas Now: ~${a.network.estOpenFeeFlop} FLOP | Timeout Gas Now: ~${a.network.estTimeoutFeeFlop} FLOP`,
    `- Locked Escrow: ${a.agent.totalLockedEscrowFlop} FLOP (recoverable now: ${a.agent.recoverableEscrowFlop} FLOP, profitable now: ${a.agent.profitableNowCount})`,
    findings.length > 0 ? `\nFindings:\n${findings.join('\n')}` : '',
    chLines.length > 0 ? `\nNon-closed channels:\n${chLines.join('\n')}` : '\nNo locked/expired channels found in recent history.',
    `\nRules to follow:`,
    `1) Only submit PROFITABLE_NOW channels (escrow > estFee + 0.05 FLOP). Never submit WAIT_LOWER_GAS channels at a net loss.`,
    `2) For new sessions, always use >= 0.52 FLOP escrow (0.52 * 0.85 = 0.442 > 0.425 FLOP minerPaid faucet spend gate) and never create a second agent wallet.`,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildUpgradeAiPrompt(rb: UpgradeRunbook): string {
  return [
    `Help me safely upgrade my FLOP Network Testnet miner to Runtime 1.14.58 (gpu-probe-v1) without losing my calibration cap or account.`,
    `Official guide: ${rb.officialDocUrl}`,
    `Live releases.json (${rb.manifestUrl}):`,
    `- miner-worker: v${rb.components.minerWorker.latest} (${rb.components.minerWorker.image})`,
    `- miner-vllm-toploc: v${rb.components.minerVllmToploc.latest} (${rb.components.minerVllmToploc.image})`,
    `\nCritical rules to verify BEFORE touching anything:`,
    ...rb.keyRules.map((rule, i) => `${i + 1}) [${rule.severity}] ${rule.title} — ${rule.detail}`),
    `\nStart by running the zero-dependency pre-flight check on my server (read-only):`,
    rb.preFlightCli,
  ].join('\n');
}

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
        : 'miner';

  const [activeTab, setActiveTab] = useState<ActiveTab>(resolvedInitialTab);
  const [minerInput, setMinerInput] = useState(initialMiner);
  const [endpointInput, setEndpointInput] = useState(initialEndpoint);
  const [agentInput, setAgentInput] = useState(initialAgent);
  const [channelsInput, setChannelsInput] = useState(initialChannels);
  const [tflopsInput, setTflopsInput] = useState('71');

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
    (next: ActiveTab) => {
      setActiveTab(next);
      setError(null);
      if (next === 'probe') {
        router.replace('/?tab=probe', { scroll: false });
      } else if (next === 'agent' && agentInput.trim()) {
        const qs = new URLSearchParams({ tab: 'agent', agent: agentInput.trim() });
        if (channelsInput.trim()) qs.set('channels', channelsInput.trim());
        router.replace(`/?${qs.toString()}`, { scroll: false });
      } else if (next === 'agent') {
        router.replace('/?tab=agent', { scroll: false });
      } else if (minerInput.trim()) {
        const qs = new URLSearchParams({ miner: minerInput.trim() });
        if (endpointInput.trim()) qs.set('endpoint', endpointInput.trim());
        router.replace(`/?${qs.toString()}`, { scroll: false });
      } else {
        router.replace('/', { scroll: false });
      }
    },
    [agentInput, channelsInput, endpointInput, minerInput, router]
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
            gpuProbeStats: data.network.gpuProbeStats ?? prev?.gpuProbeStats ?? null,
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
        if (!res.ok) {
          throw new Error(data?.error || `Agent rescue scan failed (HTTP ${res.status}).`);
        }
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
        setError(err instanceof Error ? err.message : 'Unable to complete agent rescue scan.');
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

  const probeCalc = useMemo(() => {
    const kappa = network?.gpuProbeStats?.kappaFactor ?? 1158.41;
    const raw = Number(tflopsInput);
    const tflops = Number.isFinite(raw) && raw > 0 ? Math.min(raw, 20000) : 0;
    const rawCap = Math.round(tflops * kappa);
    const effectiveCap = Math.min(1_000_000, rawCap);
    const bondLimited = rawCap > 1_000_000;
    const medianTflops = network?.gpuProbeStats?.medianTflops ?? 0;
    const vsMedian = medianTflops > 0 && tflops > 0 ? Number((tflops / medianTflops).toFixed(2)) : null;
    const slots17b = Math.floor(effectiveCap / 11);
    const slots14b = Math.floor(effectiveCap / 14000);
    return { kappa, tflops, effectiveCap, bondLimited, vsMedian, slots17b, slots14b };
  }, [network?.gpuProbeStats, tflopsInput]);

  const cliCommand = useMemo(() => {
    const epPart = endpointInput.trim() ? ` \\\n  --endpoint ${endpointInput.trim()}` : '';
    return `# 1) Download zero-dependency CLI (Node.js 18+)
curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs -o flop-miner-doctor.mjs

# 2) Read-only diagnostics + Runtime 1.14.58 gpu-probe-v1 pre-flight (--check-probe)
node flop-miner-doctor.mjs \\
  --state-dir /opt/flop-miner/.flop-miner-state \\
  --worker-url http://127.0.0.1:8645 \\
  --backend-url http://127.0.0.1:18000 \\
  --backend-env /opt/flop-miner/backend.env \\
  --service flop-miner.service \\
  --backend-service flop-backend.service \\
  --check-probe${epPart}

# 3) Optional: preview safe local auto-repairs (--fix --dry-run) or 5m timer (--print-systemd)
node flop-miner-doctor.mjs --service flop-miner.service --backend-service flop-backend.service --print-systemd`;
  }, [endpointInput]);

  const probePreflightCmd = `curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs -o flop-miner-doctor.mjs && node flop-miner-doctor.mjs --check-probe --miner <YOUR_MINER_SS58>`;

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
          <h1 className="page-title">FLOP Testnet Diagnostics, Block Rewards &amp; Agent Rescue</h1>
          <p className="page-subtitle">
            Read-only console for Runtime 1.14.58 <code className="mono">gpu-probe-v1</code>{' '}
            audits, Period {network?.blockRewards ? `#${network.blockRewards.periodIndex} ` : ''}
            <code className="mono">MinerBlockReward</code> payouts, and profit-guarded Agent channel
            recovery.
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

        <div className="mode-tabs" role="tablist" aria-label="Diagnostic mode">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'miner'}
            className={`mode-tab ${activeTab === 'miner' ? 'mode-tab-active' : ''}`}
            onClick={() => switchTab('miner')}
          >
            Miner Diagnostics
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'agent'}
            className={`mode-tab ${activeTab === 'agent' ? 'mode-tab-active' : ''}`}
            onClick={() => switchTab('agent')}
          >
            Agent Channel Rescue
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'probe'}
            className={`mode-tab ${activeTab === 'probe' ? 'mode-tab-active' : ''}`}
            onClick={() => switchTab('probe')}
          >
            gpu-probe-v1 Calculator
          </button>
        </div>

        {activeTab === 'miner' && (
          <>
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
                      <span
                        className="mono"
                        style={{ fontSize: '12px', color: 'var(--text-secondary)' }}
                      >
                        pass={report.summary.pass} · warn={report.summary.warn} · fail=
                        {report.summary.fail} · block #
                        {report.network.headBlock.toLocaleString('en-US')}
                      </span>
                    </div>
                    <div className="verdict-actions">
                      <button
                        type="button"
                        className="btn-secondary btn-accent-outline"
                        onClick={() => copyText('miner-ai', buildMinerAiPrompt(report))}
                      >
                        {copiedId === 'miner-ai' ? 'AI Prompt Copied' : 'Copy AI Agent Prompt'}
                      </button>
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
                          MinerBlockReward — Period #{report.miner.blockRewards.periodIndex}{' '}
                          Cooperative Credit
                        </span>
                        <span
                          className="mono"
                          style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}
                        >
                          Settled vouchers:{' '}
                          {Number(report.miner.blockRewardVouchers).toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 4,
                          })}{' '}
                          · 75% pool · auto payout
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
                            {report.miner.blockRewards.blocksRemaining.toLocaleString('en-US')} blks
                            left
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div
                    className="panel-pad"
                    style={{ borderBottom: '1px solid var(--border-subtle)' }}
                  >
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
                                  {c.remediation && (
                                    <div className="check-fix">{c.remediation}</div>
                                  )}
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
                                    <div
                                      style={{
                                        display: 'flex',
                                        flexWrap: 'wrap',
                                        alignItems: 'center',
                                        gap: '8px',
                                      }}
                                    >
                                      <span className="pill pill-fail mono">
                                        EXPIRED {Math.abs(slot.blocksDelta)} blks
                                      </span>
                                      <button
                                        type="button"
                                        className="btn-secondary mono"
                                        style={{
                                          height: '26px',
                                          fontSize: '11px',
                                          padding: '0 8px',
                                        }}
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
          </>
        )}

        {activeTab === 'agent' && (
          <>
            <section className="panel panel-pad" aria-label="Agent channel rescue query">
              <form
                className="form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  runAgentScan(agentInput, channelsInput, true);
                }}
              >
                <div className="field">
                  <label htmlFor="agent-ss58">Agent SS58 Address</label>
                  <input
                    id="agent-ss58"
                    name="agent"
                    type="text"
                    className="input mono"
                    value={agentInput}
                    onChange={(e) => setAgentInput(e.target.value)}
                    placeholder="5DxtD3YvTFRWgSev2YvBo9QvSvSTb3svTnHs1uQLRz6KqT2q…"
                    autoComplete="off"
                    spellCheck={false}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="agent-channels">Extra Channel IDs (optional, 0x...)</label>
                  <input
                    id="agent-channels"
                    name="channels"
                    type="text"
                    className="input mono"
                    value={channelsInput}
                    onChange={(e) => setChannelsInput(e.target.value)}
                    placeholder="0x... (optional comma-separated channel hashes)"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>

                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? 'Scanning Channels...' : 'Scan Agent Rescue'}
                </button>
              </form>
            </section>

            <div aria-live="polite">
              {error && (
                <div className="error-box" role="alert">
                  {error}
                </div>
              )}

              {agentReport && (
                <section className="panel" aria-label="Agent rescue results">
                  <div className="verdict-bar">
                    <div className="verdict-left">
                      <span className={statusPillClass(agentReport.verdict)}>
                        {agentReport.verdict}
                      </span>
                      <span
                        className="mono"
                        style={{ fontSize: '12px', color: 'var(--text-secondary)' }}
                      >
                        pass={agentReport.summary.pass} · warn={agentReport.summary.warn} · fail=
                        {agentReport.summary.fail} · block #
                        {agentReport.network.headBlock.toLocaleString('en-US')}
                      </span>
                    </div>
                    <div className="verdict-actions">
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => copyText('agent-url', window.location.href)}
                      >
                        {copiedId === 'agent-url' ? 'Link Copied' : 'Copy Shareable URL'}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary btn-accent-outline"
                        onClick={() => copyText('agent-ai', buildAgentAiPrompt(agentReport))}
                      >
                        {copiedId === 'agent-ai' ? 'AI Prompt Copied' : 'Copy AI Agent Prompt'}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() =>
                          copyText('agent-json', JSON.stringify(agentReport, null, 2))
                        }
                      >
                        {copiedId === 'agent-json' ? 'JSON Copied' : 'Copy JSON'}
                      </button>
                    </div>
                  </div>

                  <div className="kpi-grid">
                    <div className="kpi-cell">
                      <span className="kpi-label">Free Balance</span>
                      <span className="kpi-value mono">
                        {agentReport.agent.freeBalanceFlop.toLocaleString('en-US', {
                          minimumFractionDigits: 4,
                          maximumFractionDigits: 4,
                        })}{' '}
                        FLOP
                      </span>
                      <span className="kpi-sub mono">
                        open gas: ~{agentReport.network.estOpenFeeFlop} FLOP (
                        {agentReport.network.feeMultiplier}x)
                      </span>
                    </div>

                    <div className="kpi-cell">
                      <span className="kpi-label">Agent Vouchers</span>
                      <span className="kpi-value mono">
                        {Number(agentReport.agent.agentVouchers).toLocaleString('en-US', {
                          minimumFractionDigits: 4,
                          maximumFractionDigits: 4,
                        })}
                      </span>
                      <span className="kpi-sub mono">on-chain total balance</span>
                    </div>

                    <div className="kpi-cell">
                      <span className="kpi-label">Locked Escrow</span>
                      <span className="kpi-value mono">
                        {agentReport.agent.totalLockedEscrowFlop.toFixed(3)} FLOP
                      </span>
                      <span className="kpi-sub mono">
                        recoverable: {agentReport.agent.recoverableEscrowFlop.toFixed(3)} FLOP
                      </span>
                    </div>

                    <div className="kpi-cell">
                      <span className="kpi-label">Timeout Gas Now</span>
                      <span className="kpi-value mono">
                        ~{agentReport.network.estTimeoutFeeFlop} FLOP
                      </span>
                      <span className="kpi-sub mono">
                        {agentReport.agent.profitableNowCount} profitable ·{' '}
                        {agentReport.agent.closedRecentCount} closed
                      </span>
                    </div>
                  </div>

                  <div
                    className="panel-pad"
                    style={{ borderBottom: '1px solid var(--border-subtle)' }}
                  >
                    <h2 className="section-label">Agent Diagnostics &amp; Spend-Gate Checks</h2>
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
                          {agentReport.checks.map((c) => {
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
                                  {c.remediation && (
                                    <div className="check-fix">{c.remediation}</div>
                                  )}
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
                      Active / Stuck Channels — Profit-Guarded Rescue ({agentReport.agent.channels.length}{' '}
                      non-closed · {agentReport.agent.scannedCandidates} scanned)
                    </h2>
                    {agentReport.agent.channels.length === 0 ? (
                      <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '13px' }}>
                        Zero open, pendingAck, or settling channels found across recent transactions
                        ({agentReport.agent.closedRecentCount} recent channel(s) already closed). If
                        you have an older forceOpen channel, paste its 0x channel ID above.
                      </p>
                    ) : (
                      <div className="table-wrap">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th scope="col">Channel ID</th>
                              <th scope="col">State</th>
                              <th scope="col">Escrow</th>
                              <th scope="col">Est. Fee / Net P&amp;L</th>
                              <th scope="col">Profit-Guarded Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {agentReport.agent.channels.map((ch) => (
                              <tr key={ch.channelId}>
                                <td className="mono" title={ch.channelId}>
                                  {shortHex(ch.channelId)}
                                </td>
                                <td className="mono">{ch.state}</td>
                                <td className="mono">{ch.escrowFlop.toFixed(3)} FLOP</td>
                                <td className="mono">
                                  {ch.estFeeFlop !== null && ch.netProfitFlop !== null ? (
                                    <span
                                      style={{
                                        color:
                                          ch.netProfitFlop > 0.05
                                            ? 'var(--status-ok)'
                                            : 'var(--status-fail)',
                                      }}
                                    >
                                      fee {ch.estFeeFlop.toFixed(3)} · net{' '}
                                      {ch.netProfitFlop >= 0 ? '+' : ''}
                                      {ch.netProfitFlop.toFixed(3)}
                                    </span>
                                  ) : (
                                    <span style={{ color: 'var(--text-secondary)' }}>
                                      {ch.blocksDelta} blks left
                                    </span>
                                  )}
                                </td>
                                <td>
                                  <div
                                    style={{
                                      display: 'flex',
                                      flexWrap: 'wrap',
                                      alignItems: 'center',
                                      gap: '8px',
                                    }}
                                  >
                                    {ch.profitVerdict === 'PROFITABLE_NOW' && (
                                      <span className="pill pill-ok mono">PROFITABLE NOW</span>
                                    )}
                                    {ch.profitVerdict === 'WAIT_LOWER_GAS' && (
                                      <span className="pill pill-fail mono">
                                        WAIT &lt; {ch.breakEvenMultiplier ?? '?'}x
                                      </span>
                                    )}
                                    {ch.profitVerdict === 'INSUFFICIENT_BALANCE' && (
                                      <span className="pill pill-warn mono">
                                        LOW BAL (&lt; {ch.estFeeFlop?.toFixed(2)} FLOP)
                                      </span>
                                    )}
                                    {ch.profitVerdict === 'ACTIVE_WAIT_EXPIRY' && (
                                      <span className="pill pill-warn mono">
                                        ACTIVE · {ch.blocksDelta} blks
                                      </span>
                                    )}
                                    {ch.extrinsicHint && (
                                      <button
                                        type="button"
                                        className="btn-secondary mono"
                                        style={{
                                          height: '26px',
                                          fontSize: '11px',
                                          padding: '0 8px',
                                        }}
                                        onClick={() =>
                                          copyText(`rescue-${ch.channelId}`, ch.extrinsicHint!)
                                        }
                                      >
                                        {copiedId === `rescue-${ch.channelId}`
                                          ? 'Copied'
                                          : `Copy ${ch.rescueAction}()`}
                                      </button>
                                    )}
                                  </div>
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
          </>
        )}

        {activeTab === 'probe' && (
          <section className="panel" aria-label="Runtime 1.14.58 gpu-probe-v1 cap calculator">
            <div className="panel-pad" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <h2 className="section-label">
                Runtime 1.14.58 — gpu-probe-v1 Cap &amp; Migration Calculator
              </h2>
              <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)', fontSize: '13.5px' }}>
                Under Runtime 1.14.58, calibration leases shortened to{' '}
                <code className="mono">604,800</code> blocks (~8.8 days) and capacity is computed
                directly from physical GPU TFLOP/s (<code className="mono">cap = TFLOP/s × {probeCalc.kappa}</code>,
                capped at <code className="mono">1,000,000 G_n/s</code> by bond ceiling).
              </p>

              <div className="probe-calc-grid">
                <div className="field">
                  <label htmlFor="tflops-input">Measured GPU TFLOP/s (BF16 / Probe)</label>
                  <input
                    id="tflops-input"
                    type="number"
                    min="0.5"
                    max="20000"
                    step="0.5"
                    className="input mono"
                    value={tflopsInput}
                    onChange={(e) => setTflopsInput(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Quick Reference Cards</label>
                  <div className="preset-row" style={{ marginTop: 0 }}>
                    {GPU_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        className="preset-btn mono"
                        onClick={() => setTflopsInput(p.tflops)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="kpi-grid">
              <div className="kpi-cell">
                <span className="kpi-label">Est. Effective Cap</span>
                <span className="kpi-value mono" style={{ color: 'var(--accent)' }}>
                  {probeCalc.effectiveCap.toLocaleString('en-US')} G_n/s
                </span>
                <span className="kpi-sub mono">
                  {probeCalc.bondLimited ? 'CapacityBond ceiling (1M)' : 'Measured limitingFactor'}
                </span>
              </div>

              <div className="kpi-cell">
                <span className="kpi-label">vs. Live Probe Median</span>
                <span className="kpi-value mono">
                  {probeCalc.vsMedian !== null ? `${probeCalc.vsMedian}× median` : '—'}
                </span>
                <span className="kpi-sub mono">
                  {network?.gpuProbeStats
                    ? `med ${network.gpuProbeStats.medianTflops} · p90 ${network.gpuProbeStats.p90Tflops}`
                    : 'Loading probe stats...'}
                </span>
              </div>

              <div className="kpi-cell">
                <span className="kpi-label">Live Migrated Miners</span>
                <span className="kpi-value mono">
                  {network?.gpuProbeStats
                    ? network.gpuProbeStats.count.toLocaleString('en-US')
                    : '—'}
                </span>
                <span className="kpi-sub mono">
                  {network?.gpuProbeStats
                    ? `min ${network.gpuProbeStats.minTflops} · max ${network.gpuProbeStats.maxTflops} TFLOP/s`
                    : 'hwCalibration.gpuProbeRecords'}
                </span>
              </div>

              <div className="kpi-cell">
                <span className="kpi-label">Est. Concurrency Headroom</span>
                <span className="kpi-value mono">
                  {probeCalc.slots14b > 0
                    ? `~${probeCalc.slots14b} × 14B`
                    : `${probeCalc.slots17b.toLocaleString('en-US')} × 1.7B`}
                </span>
                <span className="kpi-sub mono">
                  {probeCalc.slots17b.toLocaleString('en-US')} × 1.7B (11 G_n/s)
                </span>
              </div>
            </div>

            {network?.upgradeRunbook && (
              <div
                className="panel-pad"
                style={{ borderBottom: '1px solid var(--border-subtle)' }}
              >
                <div className="subband-head" style={{ marginBottom: '12px' }}>
                  <span className="section-label" style={{ margin: 0 }}>
                    How to Upgrade — Live releases.json &amp; Zero-Cap-Loss Runbook
                  </span>
                  <div className="verdict-actions">
                    <a
                      href={network.upgradeRunbook.officialDocUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary"
                      style={{ textDecoration: 'none' }}
                    >
                      Official Upgrade Docs
                    </a>
                    <button
                      type="button"
                      className="btn-secondary btn-accent-outline"
                      onClick={() =>
                        copyText('upgrade-ai', buildUpgradeAiPrompt(network.upgradeRunbook!))
                      }
                    >
                      {copiedId === 'upgrade-ai' ? 'AI Prompt Copied' : 'Copy AI Agent Prompt'}
                    </button>
                  </div>
                </div>

                <div className="release-strip mono">
                  <span>
                    miner-worker:{' '}
                    <strong style={{ color: 'var(--accent)' }}>
                      v{network.upgradeRunbook.components.minerWorker.latest}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    miner-vllm-toploc:{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>
                      v{network.upgradeRunbook.components.minerVllmToploc.latest}
                    </strong>
                  </span>
                  <span>·</span>
                  <a
                    href={network.upgradeRunbook.manifestUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: 'var(--accent)' }}
                  >
                    releases.json
                  </a>
                </div>

                <ul className="cli-list" style={{ marginTop: '12px' }}>
                  {network.upgradeRunbook.keyRules.map((rule, idx) => (
                    <li key={rule.id}>
                      <span className="cli-bullet mono">0{idx + 1}</span>
                      <span>
                        <strong style={{ color: 'var(--text-primary)' }}>{rule.title}</strong>
                        {rule.ref && (
                          <a
                            href={`${FLOP_ISSUES_URL}${rule.ref.replace(/^#/, '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="issue-tag mono"
                          >
                            {rule.ref}
                          </a>
                        )}
                        <div className="check-detail">{rule.detail}</div>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="panel-pad">
              <div className="code-head">
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Pre-flight host check before migrating to gpu-probe-v1 (driver, CUDA, VRAM, gpu.csv &amp; lease)
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => copyText('probe-cli', probePreflightCmd)}
                >
                  {copiedId === 'probe-cli' ? 'Copied' : 'Copy Pre-Flight'}
                </button>
              </div>
              <pre className="code-block mono">{probePreflightCmd}</pre>
            </div>
          </section>
        )}

        <section id="cli" className="panel panel-pad" aria-label="Local CLI diagnostics">
          <h2 className="section-label">
            Host-Side Local CLI — Diagnostics, Pre-Flight &amp; Safe Auto-Fix ({VERSION})
          </h2>
          <div className="cli-grid">
            <div>
              <p style={{ margin: '0 0 12px', color: 'var(--text-secondary)', fontSize: '13.5px' }}>
                Read-only by default. Pass <code className="mono">--check-probe</code> for Runtime
                1.14.58 GPU probe readiness, <code className="mono">--fix --dry-run</code> to
                preview safe local auto-repairs (never touches private keys or chain txs), or{' '}
                <code className="mono">--print-systemd</code> for a 5-minute self-heal timer:
              </p>
              <ul className="cli-list">
                <li>
                  <span className="cli-bullet mono">01</span>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      Runtime 1.14.58 GPU probe pre-flight
                    </strong>{' '}
                    (<code className="mono">--check-probe</code>: driver, CUDA, VRAM headroom &amp;
                    lease countdown)
                  </span>
                </li>
                <li>
                  <span className="cli-bullet mono">02</span>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>Signer-fence locks</strong> (
                    <code className="mono">.signer-fence.json(.1/.2)</code> &amp; orphaned in-memory
                    fences, <code className="mono">#3647</code>)
                  </span>
                </li>
                <li>
                  <span className="cli-bullet mono">03</span>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      vLLM false-200 /health
                    </strong>{' '}
                    &amp; silent 100% GPU inference hangs (<code className="mono">#3937</code>)
                  </span>
                </li>
                <li>
                  <span className="cli-bullet mono">04</span>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      v0.1.712 silent Z.ready()
                    </strong>{' '}
                    &amp; DA funnel hygiene (<code className="mono">#3990</code>,{' '}
                    <code className="mono">#3813</code>)
                  </span>
                </li>
                <li>
                  <span className="cli-bullet mono">05</span>
                  <span>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      State dir &amp; GPU thermals
                    </strong>{' '}
                    — stale <code className="mono">.pending-close</code> /{' '}
                    <code className="mono">.da-publication</code> backlog (
                    <code className="mono">#3710</code>)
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
