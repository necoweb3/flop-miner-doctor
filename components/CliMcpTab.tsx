'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Copy, RefreshCw } from 'lucide-react';
import type {
  NetworkOracleReport,
  RecentSettlementsResponse,
  RpcHealthReport,
} from '@/lib/flop-oracle';
import { REPO_URL, shortSs58 } from './helpers';

type SnippetKey = 'oracle' | 'indexer' | 'mcp' | 'preflight' | 'fix' | 'systemd';

const SNIPPETS: Record<SnippetKey, { label: string; desc: string; code: string }> = {
  oracle: {
    label: 'Oracle & /pick',
    desc: '1-call FLOP Network Oracle (gas, #4401 tip, faucet, 3-pool vouchers, fastest RPC) + smart live miner picker with Decision #1 no-refund math.',
    code: `# 1-call edge-cached Network Oracle (replaces 6 RPC/HTTP queries)
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/oracle" | jq .

# Smart live miner picker across flopmesh + chaindeai + gridnode (#4525)
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/pick?model=14b&maxFlop=2.5&minTurns=8&limit=5" | jq .recommended

# Unified wallet balance + live share % across all 3 voucher pools
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/wallet/<SS58>?fast=1" | jq .`,
  },
  indexer: {
    label: 'FLOP_INDEXER_URL',
    desc: 'Drop-in multi-feed signed-offer meta-aggregator for official flop CLI and @flop-labs/sdk (merges flopmesh + chaindeai + gridnode, strips expired/unroutable offers).',
    code: `# Point official flop CLI or @flop-labs/sdk at our multi-indexer aggregator
export FLOP_INDEXER_URL=https://flop-miner-doctor.vercel.app

# Query canonical signed offers directly
curl -sS "https://flop-miner-doctor.vercel.app/api/session-offers?model=14b&maxEscrow=2.5&routable=true" | jq '.meta'`,
  },
  mcp: {
    label: '10-Tool MCP & Skill',
    desc: 'Install as an AI Agent Skill (skills.sh) or wire the zero-dependency 10-tool stdio MCP server into Claude Code, Cursor, Codex, Antigravity, or OpenClaw.',
    code: `# 1) Install as an Agent Skill (Claude Code / Cursor / Codex / Antigravity / OpenClaw)
npx skills add necoweb3/flop-miner-doctor

# 2) Or add the zero-dependency stdio MCP server directly:
{
  "mcpServers": {
    "flop-miner-doctor": {
      "command": "node",
      "args": ["/path/to/flop-miner-doctor/mcp/server.mjs"]
    }
  }
}

# Exposes 10 read-only tools:
# get_network_oracle | pick_best_flop_miner | get_recent_settlements | get_fastest_rpc | inspect_flop_wallet
# get_flop_testnet_status | diagnose_flop_miner | diagnose_flop_agent | get_healthy_flop_miners | get_flop_upgrade_runbook`,
  },
  preflight: {
    label: 'GPU Pre-Flight',
    desc: 'Checks NVIDIA driver, CUDA, free VRAM, live kappa, calibration lease, and v3.0 CLI query modes.',
    code: `curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs \\
  -o flop-miner-doctor.mjs

# Host GPU probe pre-flight + worker.env (#4401 tip & #4486 scaling) audit
node flop-miner-doctor.mjs --check-probe --miner <YOUR_MINER_SS58> --worker-env /opt/flop-miner/worker.env

# Instant CLI v3.0 oracle & picker modes
node flop-miner-doctor.mjs --oracle
node flop-miner-doctor.mjs --pick --model 14b --max-flop 2.5`,
  },
  fix: {
    label: 'Auto-Heal (--fix)',
    desc: 'Safely repairs expired .signer-fence locks, >64 .offer-inventory.json (#4381), wedged vLLM, hung DA PIDs, and stale /tmp.',
    code: `# Preview safe local-only actions first
node flop-miner-doctor.mjs \\
  --state-dir /opt/flop-miner/.flop-miner-state \\
  --worker-env /opt/flop-miner/worker.env \\
  --service flop-miner.service \\
  --backend-service flop-backend.service \\
  --fix --dry-run

# Apply local repairs (never touches private keys or chain txs)
node flop-miner-doctor.mjs ... --fix`,
  },
  systemd: {
    label: 'Systemd Timer',
    desc: 'Generate ready-to-install 5-minute self-heal systemd units.',
    code: `node flop-miner-doctor.mjs \\
  --state-dir /opt/flop-miner/.flop-miner-state \\
  --worker-env /opt/flop-miner/worker.env \\
  --service flop-miner.service \\
  --backend-service flop-backend.service \\
  --print-systemd`,
  },
};

const ENDPOINTS = [
  { method: 'GET', path: '/api/v1/oracle', href: '/api/v1/oracle', desc: '1-call Network Oracle: gas, #4401 tip, faucet/sponsor queue, 3-pool voucher supplies, Period pool, fastest RPC & Decision #1 invariants' },
  { method: 'GET', path: '/api/v1/pick?model=14b&maxFlop=2.5', href: '/api/v1/pick?model=14b&maxFlop=2.5', desc: 'Smart live miner router across flopmesh + chaindeai + gridnode with Decision #1 economics & CLI command' },
  { method: 'GET', path: '/api/session-offers', href: '/api/session-offers', desc: 'Drop-in FLOP_INDEXER_URL meta-aggregator (routable fresh signed offers across 3 indexers, solves #4525)' },
  { method: 'GET', path: '/api/v1/settlements?blocks=10', href: '/api/v1/settlements?blocks=10', desc: 'Direct finalized-block computeChannel.Settled scanner: realized Vouchers/FLOP, overpaid burn flags & miner rollup' },
  { method: 'GET', path: '/api/v1/rpc-health', href: '/api/v1/rpc-health', desc: 'Multi-RPC latency, head skew, finality lag & genesis hash consensus returning fastestHttp & fastestWss (#4519 / #4528)' },
  { method: 'GET', path: '/api/v1/wallet/<SS58>?fast=0', href: null, desc: 'Unified wallet balance, live share % across Agent / Miner Inference / BlockReward pools + miner & agent summaries' },
  { method: 'GET', path: '/api/diagnose?miner=<SS58>', href: null, desc: 'Deep miner diagnostics: gpu-probe-v1, #4384 settle-burn detector, Period rank, zombie slots & /session/offer probe' },
  { method: 'GET', path: '/api/agent?agent=<SS58>', href: null, desc: 'Agent channel rescue, live paymentInfo() recovery P/L & 0.425 FLOP minerPaid spend-gate check' },
  { method: 'GET', path: '/api/miners', href: '/api/miners', desc: 'Top 20 on-chain vetted healthy miners with per-slot Gₙ/s ceilings & Period rank' },
  { method: 'GET', path: '/openapi.json', href: '/openapi.json', desc: 'Full OpenAPI 3.1.0 machine schema for GPT Actions, LangChain, CrewAI & codegen' },
  { method: 'GET', path: '/.well-known/agent.json', href: '/.well-known/agent.json', desc: 'A2A Agent Discovery Card for autonomous agents' },
  { method: 'GET', path: '/.well-known/mcp/server-card.json', href: '/.well-known/mcp/server-card.json', desc: 'Machine-readable 10-tool MCP server discovery card' },
  { method: 'GET', path: '/llms-full.txt', href: '/llms-full.txt', desc: 'Complete AI agent error-signature lookup & JSON contract playbook' },
];

function fmtCompact(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

interface CliMcpTabProps {
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  onInspectMiner?: (addr: string) => void;
}

export function CliMcpTab({ copiedId, onCopy, onInspectMiner }: CliMcpTabProps) {
  const [mode, setMode] = useState<SnippetKey>('oracle');
  const [oracle, setOracle] = useState<NetworkOracleReport | null>(null);
  const [rpcHealth, setRpcHealth] = useState<RpcHealthReport | null>(null);
  const [settlements, setSettlements] = useState<RecentSettlementsResponse | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);

  const loadLive = async () => {
    setLoadingLive(true);
    try {
      const [oRes, rRes, sRes] = await Promise.all([
        fetch('/api/v1/oracle').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/v1/rpc-health').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/v1/settlements?blocks=8').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (oRes?.chain) setOracle(oRes);
      if (rRes?.nodes) setRpcHealth(rRes);
      if (sRes?.settlements) setSettlements(sRes);
    } finally {
      setLoadingLive(false);
    }
  };

  useEffect(() => {
    loadLive();
  }, []);

  const active = SNIPPETS[mode];
  const fastestNode = rpcHealth?.nodes.find((n) => n.httpUrl === rpcHealth.fastestHttp) ?? rpcHealth?.nodes[0];

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">API, Oracle, CLI &amp; MCP</h1>
          <p className="page-desc">
            Machine-native FLOP Testnet Oracle, drop-in FLOP_INDEXER_URL meta-aggregator, realized on-chain settlements feed, 10-tool stdio MCP server, and OpenAPI 3.1 endpoints.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <a href="/openapi.json" target="_blank" rel="noreferrer" className="btn">
            <span>OpenAPI 3.1</span>
            <ArrowUpRight size={13} />
          </a>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="btn">
            <span>GitHub</span>
            <ArrowUpRight size={13} />
          </a>
        </div>
      </div>

      {/* Live Machine-Native Telemetry Strip */}
      <div className="control-strip mono" aria-label="Live Oracle and RPC telemetry">
        <div className="control-item">
          <span className="control-k">RPC</span>
          <span className={`control-v ${rpcHealth?.consensusStatus === 'SYNCED' ? 'c-ok' : 'c-warn'}`}>
            <span className={`dot-xs ${rpcHealth?.consensusStatus === 'SYNCED' ? 'dot-ok' : 'dot-warn'}`} />
            {rpcHealth ? rpcHealth.consensusStatus : 'PROBING'}
          </span>
          <span className="control-sub">
            {fastestNode ? `${fastestNode.id} · ${fastestNode.latencyMs}ms · skew ${rpcHealth?.maxHeadSkewBlocks ?? 0}` : 'benchmarking…'}
          </span>
        </div>
        <div className="control-item">
          <span className="control-k">VOUCHERS</span>
          <span className="control-v">
            {oracle?.vouchers ? `${fmtCompact(oracle.vouchers.combinedSupply)} total` : 'loading…'}
          </span>
          <span className="control-sub">
            {oracle?.vouchers
              ? `${fmtCompact(oracle.vouchers.agent.holders)} agent · ${oracle.vouchers.minerInference.holders.toLocaleString('en-US')} miner`
              : '3 on-chain pools'}
          </span>
        </div>
        <div className="control-item">
          <span className="control-k">SETTLEMENTS</span>
          <span className={`control-v ${(settlements?.summary.overpaidBurnCount ?? 0) > 0 ? 'c-warn' : 'c-ok'}`}>
            {settlements ? `${settlements.summary.medianVouchersPerFlop} v/FLOP` : 'scanning…'}
          </span>
          <span className="control-sub">
            {settlements
              ? `${settlements.summary.totalSettled} tx (${settlements.scannedBlocks} blks) · ${settlements.summary.overpaidBurnCount} burns`
              : 'realized on-chain'}
          </span>
        </div>
      </div>

      {/* Quick Snippets */}
      <div className="chip-row">
        {(Object.keys(SNIPPETS) as SnippetKey[]).map((k) => (
          <button
            key={k}
            type="button"
            className={`chip-btn ${mode === k ? 'chip-btn-active' : ''}`}
            onClick={() => setMode(k)}
          >
            {SNIPPETS[k].label}
          </button>
        ))}
      </div>

      <div className="code-box">
        <div className="code-head">
          <span>{active.desc}</span>
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => onCopy(`cli-${mode}`, active.code)}
          >
            {copiedId === `cli-${mode}` ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedId === `cli-${mode}` ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        <pre className="code-pre code-pre-wrap mono">{active.code}</pre>
      </div>

      {/* Live On-Chain Realized Settlements Tape */}
      <section className="panel" aria-label="Live realized on-chain settlements">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Live On-Chain Realized Settlements</h2>
            <span className="panel-meta mono">
              {settlements
                ? `Blocks #${settlements.fromBlock.toLocaleString('en-US')}–#${settlements.toBlock.toLocaleString('en-US')} · Decision #1 verified (${settlements.summary.zeroRefundCount}/${settlements.summary.totalSettled} zero-refund)`
                : 'Scanning recent finalized blocks directly from FLOP Testnet RPC…'}
            </span>
          </div>
          <button type="button" className="btn btn-xs" onClick={loadLive} disabled={loadingLive}>
            <RefreshCw size={12} className={loadingLive ? 'spin' : ''} />
            <span>{loadingLive ? 'Scanning…' : 'Refresh'}</span>
          </button>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Block</th>
                <th>Grade</th>
                <th>Escrow</th>
                <th>Gₙ Settled</th>
                <th>Vouchers</th>
                <th>Realized v/FLOP</th>
                <th>Miner</th>
              </tr>
            </thead>
            <tbody>
              {settlements && settlements.settlements.length > 0 ? (
                settlements.settlements.slice(0, 10).map((s) => (
                  <tr key={`${s.blockNumber}-${s.extrinsicIndex}-${s.channelId}`}>
                    <td className="mono">#{s.blockNumber.toLocaleString('en-US')}</td>
                    <td>
                      <span
                        className={`pill mono ${
                          s.efficiencyGrade === 'S' || s.efficiencyGrade === 'A'
                            ? 'pill-pass'
                            : s.efficiencyGrade === 'BURN'
                              ? 'pill-fail'
                              : 'pill-warn'
                        }`}
                      >
                        {s.efficiencyGrade}
                      </span>
                    </td>
                    <td className="mono">{s.escrowFlop.toFixed(2)} FLOP</td>
                    <td className="mono">{fmtCompact(s.aggregateGn)}</td>
                    <td className="mono">{s.agentVouchers.toFixed(4)}</td>
                    <td className="mono" style={{ color: s.overpaidBurn ? 'var(--fail)' : 'var(--white)' }}>
                      {s.realizedVouchersPerFlop.toFixed(4)}
                    </td>
                    <td className="mono">
                      {s.miner && onInspectMiner ? (
                        <button
                          type="button"
                          className="link-inline mono"
                          onClick={() => onInspectMiner(s.miner!)}
                        >
                          {shortSs58(s.miner)}
                        </button>
                      ) : (
                        shortSs58(s.miner ?? 'unknown')
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="mono" style={{ color: 'var(--text-3)', textAlign: 'center', padding: '18px' }}>
                    {loadingLive ? 'Decoding finalized computeChannel.Settled events…' : 'No settlements in scanned block window.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Complete v3.0 HTTP & Discovery Endpoints */}
      <section className="panel" aria-label="Read-only API endpoints">
        <div className="panel-head">
          <h2 className="panel-title">Machine-Native HTTP &amp; Discovery Endpoints</h2>
          <span className="panel-meta mono">CORS * · edge-cached · zero auth</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '72px' }}>Method</th>
                <th>Endpoint</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {ENDPOINTS.map((e) => (
                <tr key={e.path}>
                  <td>
                    <span className="method-pill mono">{e.method}</span>
                  </td>
                  <td className="mono" style={{ color: 'var(--white)' }}>
                    {e.href ? (
                      <a href={e.href} target="_blank" rel="noreferrer" className="link-inline">
                        {e.path}
                      </a>
                    ) : (
                      e.path
                    )}
                  </td>
                  <td style={{ color: 'var(--text-2)' }}>{e.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
