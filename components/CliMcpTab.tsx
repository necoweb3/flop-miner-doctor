'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Copy, RefreshCw } from 'lucide-react';
import type {
  LiveTipOracleReport,
  NetworkOracleReport,
  RecentSettlementsResponse,
  RpcHealthReport,
} from '@/lib/flop-oracle';
import { REPO_URL, shortSs58 } from './helpers';

type SnippetKey = 'oracle' | 'indexer' | 'mcp' | 'preflight' | 'fix' | 'systemd';

const SNIPPETS: Record<SnippetKey, { label: string; desc: string; code: string }> = {
  oracle: {
    label: 'Oracle & Live Tips',
    desc: '1-call FLOP Network Oracle, Live Block Tip Oracle, AI Markdown Briefing (/summary.md), and smart 4-indexer /pick router.',
    code: `# 1-call edge-cached Network Oracle (gas, live tips, faucet, 3-pool vouchers, fastest + archive RPC)
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/oracle" | jq .

# Zero-parse AI Markdown Briefing (chain, live tips, archive RPC, faucet, vouchers, top 5 picks)
curl -sS "https://flop-miner-doctor.vercel.app/summary.md"

# Live finalized-block Tip & Inclusion Oracle (per-call minTip, p50, untipped %, batched settle %)
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/tips?blocks=8" | jq .

# Zero-jq 1-line runnable pick command across 4 indexers (hayesfloptribe 2-page + flopmesh + chaindeai + gridnode)
curl -fsS "https://flop-miner-doctor.vercel.app/api/v1/pick?model=14b&maxFlop=2.5&format=cmd"`,
  },
  indexer: {
    label: 'Broker & Indexer',
    desc: 'Drop-in FLOP_INDEXER_URL meta-aggregator (350+ routable offers across 4 feeds, 30-block margin #4566, full Testnet Broker 0.1.882 pagination).',
    code: `# Drop-in FLOP_INDEXER_URL for official flop CLI, @flop-labs/sdk, and Testnet Broker 0.1.882
export FLOP_INDEXER_URL=https://flop-miner-doctor.vercel.app

# Official Testnet Broker 0.1.882: 1-line static-miner.mjs admit command (<=10 FLOP, 30-block margin)
curl -fsS "https://flop-miner-doctor.vercel.app/api/v1/pick?model=14b&broker=true&format=broker-sh"

# Stock @flop-labs/sdk@0.19.0 safety: skip utility.forceBatch settlers (#3583)
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/pick?model=14b&maxFlop=4&avoidBatchedSettle=true" | jq .recommended

# Paginated canonical signed offers (minExpiry, offset, precision, modelHash supported)
curl -sS "https://flop-miner-doctor.vercel.app/api/session-offers?model=14b&maxEscrow=2.5&limit=20&offset=0" | jq '{pagination, meta}'`,
  },
  mcp: {
    label: '11-Tool MCP & Skill',
    desc: 'Zero-install Remote Streamable HTTP MCP (/mcp), zero-dependency 11-tool stdio MCP (npx), or Agent Skill (skills.sh).',
    code: `# 1) Zero-install Remote Streamable HTTP MCP (Claude / Cursor / OpenClaw / remote agents):
# Endpoint: https://flop-miner-doctor.vercel.app/mcp
# Manifest: https://flop-miner-doctor.vercel.app/.well-known/mcp.json
curl -sS -X POST "https://flop-miner-doctor.vercel.app/mcp" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | jq '.result.tools[].name'

# 2) Or add the local zero-dependency stdio MCP server via npx (~1.5s boot):
{
  "mcpServers": {
    "flop-miner-doctor": {
      "command": "npx",
      "args": ["-y", "-p", "flop-miner-doctor", "flop-miner-doctor-mcp"]
    }
  }
}

# 3) Or install as a read-only Agent Skill:
npx skills add necoweb3/flop-miner-doctor`,
  },
  preflight: {
    label: 'CLI v3.2 & Probe',
    desc: 'Zero-dependency Node.js 18+ CLI for live tips, oracle, Markdown summary, archive RPC health, smart picker, and GPU probe pre-flight.',
    code: `# Instant CLI v3.2 query modes via npx (zero external dependencies)
npx -y flop-miner-doctor --summary
npx -y flop-miner-doctor --oracle
npx -y flop-miner-doctor --tips --blocks 8
npx -y flop-miner-doctor --rpc-health
npx -y flop-miner-doctor --pick --model 14b --broker

# Host GPU probe pre-flight (helper 0.2.8) + worker.env (#4401 tip & #4486 scaling) audit
npx -y flop-miner-doctor --check-probe --miner <YOUR_MINER_SS58> --worker-env /opt/flop-miner/worker.env`,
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
  { method: 'GET', path: '/api/v1/oracle', href: '/api/v1/oracle', desc: '1-call Network Oracle: gas, live tips, faucet/sponsor queue, 3-pool vouchers, Period pool, fastest + archive RPC & Decision #1 invariants' },
  { method: 'GET', path: '/summary.md', href: '/summary.md', desc: 'Zero-parse Markdown AI Briefing combining chain, live tips, archive RPC (#4592), faucet, 3-pool vouchers & top 5 routable picks' },
  { method: 'GET', path: '/api/v1/tips?blocks=8', href: '/api/v1/tips?blocks=8', desc: 'Live finalized-block Tip & Inclusion Oracle: untipped %, p10/p50/p90 tips, per-call minTip & batched settle % (#4398 / #4567)' },
  { method: 'GET', path: '/api/v1/pick?model=14b&maxFlop=2.5', href: '/api/v1/pick?model=14b&maxFlop=2.5', desc: 'Smart 4-indexer miner router (hayesfloptribe 2-page + flopmesh + chaindeai + gridnode) with broker=true, avoidBatchedSettle & format=cmd' },
  { method: 'GET', path: '/api/session-offers', href: '/api/session-offers', desc: 'Drop-in FLOP_INDEXER_URL meta-aggregator (2-page hayesfloptribe + 3 feeds, 30-block margin #4566, full Testnet Broker pagination)' },
  { method: 'GET', path: '/api/v1/settlements?blocks=10', href: '/api/v1/settlements?blocks=10', desc: 'Direct finalized-block computeChannel.Settled scanner (multi-settle forceBatch aware): realized Vouchers/FLOP & burn flags' },
  { method: 'GET', path: '/api/v1/rpc-health', href: '/api/v1/rpc-health', desc: 'Multi-RPC latency, head skew, finality lag, genesis hash & 3x historical archive-state probe (-40k blks) returning fastestArchiveWss (#4592)' },
  { method: 'GET', path: '/api/v1/wallet/<SS58>?fast=0', href: null, desc: 'Unified wallet balance, live share % across Agent / Miner Inference / BlockReward pools + miner & agent summaries' },
  { method: 'POST', path: '/mcp', href: '/mcp', desc: 'Zero-install Remote Streamable HTTP MCP JSON-RPC 2.0 endpoint exposing all 11 read-only FLOP Testnet tools' },
  { method: 'GET', path: '/api/diagnose?miner=<SS58>', href: null, desc: 'Deep miner diagnostics: gpu-probe-v1, #4384 settle-burn detector, Period rank, zombie slots & /session/offer probe' },
  { method: 'GET', path: '/api/agent?agent=<SS58>', href: null, desc: 'Agent channel rescue, live paymentInfo() recovery P/L & 0.425 FLOP minerPaid spend-gate check' },
  { method: 'GET', path: '/api/miners', href: '/api/miners', desc: 'Top 20 on-chain vetted healthy miners with per-slot Gₙ/s ceilings & Period rank' },
  { method: 'GET', path: '/openapi.json', href: '/openapi.json', desc: 'Full OpenAPI 3.1.0 machine schema for GPT Actions, LangChain, CrewAI & codegen' },
  { method: 'GET', path: '/.well-known/mcp.json', href: '/.well-known/mcp.json', desc: 'Standard remote + stdio 11-tool MCP discovery manifest' },
  { method: 'GET', path: '/.well-known/agent.json', href: '/.well-known/agent.json', desc: 'A2A Agent Discovery Card for autonomous agents' },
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
  const [tips, setTips] = useState<LiveTipOracleReport | null>(null);
  const [rpcHealth, setRpcHealth] = useState<RpcHealthReport | null>(null);
  const [settlements, setSettlements] = useState<RecentSettlementsResponse | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);

  const loadLive = async () => {
    setLoadingLive(true);
    try {
      const [oRes, tRes, rRes, sRes] = await Promise.all([
        fetch('/api/v1/oracle').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/v1/tips?blocks=8').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/v1/rpc-health').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/v1/settlements?blocks=8').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (oRes?.chain) setOracle(oRes);
      if (tRes?.byCall) setTips(tRes);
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
          <h1 className="page-title">API, Oracle, Tips &amp; MCP</h1>
          <p className="page-desc">
            Machine-native FLOP Testnet Oracle, live finalized-block Tip Oracle, 4-indexer FLOP_INDEXER_URL (Broker 0.1.882 ready), realized settlements feed, Remote HTTP + 11-tool stdio MCP, and OpenAPI 3.1.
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
      <div className="control-strip mono" aria-label="Live Tip Oracle, RPC, and Settlement telemetry">
        <div className="control-item">
          <span className="control-k">TIPS</span>
          <span className={`control-v ${tips?.inclusionVerdict === 'UNTIPPED_OK' ? 'c-ok' : 'c-warn'}`}>
            <span className={`dot-xs ${tips?.inclusionVerdict === 'UNTIPPED_OK' ? 'dot-ok' : 'dot-warn'}`} />
            {tips ? `${tips.untippedInclusionPct}% untipped` : 'SCANNING'}
          </span>
          <span className="control-sub">
            {tips
              ? `open +${tips.recommendedTipsFlop.openChannel.toFixed(2)}F · era ${tips.mortalEraAdvice?.recommendedPeriodBlocks ?? 16}b`
              : 'scanning blocks…'}
          </span>
        </div>
        <div className="control-item">
          <span className="control-k">RPC</span>
          <span className={`control-v ${rpcHealth?.consensusStatus === 'SYNCED' ? 'c-ok' : 'c-warn'}`}>
            <span className={`dot-xs ${rpcHealth?.consensusStatus === 'SYNCED' ? 'dot-ok' : 'dot-warn'}`} />
            {rpcHealth ? rpcHealth.consensusStatus : 'PROBING'}
          </span>
          <span className="control-sub">
            {fastestNode
              ? `${fastestNode.id} · ${fastestNode.latencyMs}ms · arch ${fastestNode.archivePassCount}/${fastestNode.archiveTotalCount}`
              : 'benchmarking…'}
          </span>
        </div>
        <div className="control-item">
          <span className="control-k">SETTLES</span>
          <span className={`control-v ${(settlements?.summary.overpaidBurnCount ?? 0) > 0 ? 'c-warn' : 'c-ok'}`}>
            {settlements ? `${settlements.summary.medianVouchersPerFlop.toFixed(3)} v/F` : 'SCANNING'}
          </span>
          <span className="control-sub">
            {settlements
              ? `${settlements.summary.totalSettled} tx · ${Math.round(settlements.summary.batchedSettlePct)}% batch`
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

      {/* Live Finalized-Block Priority Tip & Inclusion Oracle */}
      <section className="panel" aria-label="Live finalized-block priority tip oracle">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Live Block Tip &amp; Inclusion Oracle</h2>
            <span className="panel-meta mono">
              {tips
                ? `Blocks #${tips.fromBlock.toLocaleString('en-US')}..#${tips.toBlock.toLocaleString('en-US')} · ${tips.tippedCount}/${tips.totalSignedExtrinsics} tipped (${tips.untippedInclusionPct}% untipped) · era ${tips.mortalEraAdvice?.recommendedPeriodBlocks ?? 16} blks · ${tips.batchedSettleTelemetry.batchedSettlePct}% forceBatch`
                : 'Scanning recent finalized blocks for live winning tip floors…'}
            </span>
          </div>
          <button type="button" className="btn btn-xs" onClick={loadLive} disabled={loadingLive}>
            <RefreshCw size={12} className={loadingLive ? 'spin' : ''} />
            <span>{loadingLive ? 'Scanning…' : 'Refresh'}</span>
          </button>
        </div>
        {tips?.sdk0190BlockedWarning && (
          <div className="notice notice-warn" style={{ margin: '0 16px 12px', fontSize: '12px' }}>
            {tips.sdk0190BlockedWarning}
          </div>
        )}
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Call</th>
                <th>Count</th>
                <th>Untipped</th>
                <th>Min Tip</th>
                <th>p50 Tip</th>
                <th>p90 Tip</th>
                <th>Rec Tip</th>
              </tr>
            </thead>
            <tbody>
              {tips && tips.byCall.length > 0 ? (
                tips.byCall.slice(0, 8).map((c) => (
                  <tr key={c.call}>
                    <td className="mono" style={{ color: 'var(--white)' }}>{c.call}</td>
                    <td className="mono">{c.count}</td>
                    <td className="mono" style={{ color: c.untipped === 0 ? 'var(--warn)' : 'var(--ok)' }}>
                      {c.untipped}
                    </td>
                    <td className="mono">{c.minTipFlop.toFixed(4)} F</td>
                    <td className="mono">{c.p50TipFlop.toFixed(4)} F</td>
                    <td className="mono">{c.p90TipFlop.toFixed(4)} F</td>
                    <td className="mono" style={{ color: 'var(--ok)' }}>+{c.recommendedTipFlop.toFixed(4)} F</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="mono" style={{ color: 'var(--text-3)', textAlign: 'center', padding: '18px' }}>
                    {loadingLive ? 'Scanning finalized extrinsics for live tips…' : 'No signed extrinsics in scanned window.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live On-Chain Realized Settlements Tape */}
      <section className="panel" aria-label="Live realized on-chain settlements">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Live On-Chain Realized Settlements</h2>
            <span className="panel-meta mono">
              {settlements
                ? `Blocks #${settlements.fromBlock.toLocaleString('en-US')}..#${settlements.toBlock.toLocaleString('en-US')} · Decision #1 (${settlements.summary.zeroRefundCount}/${settlements.summary.totalSettled} zero-refund) · ${settlements.summary.batchedSettlePct}% forceBatch`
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
                      {s.batched && (
                        <span className="pill mono pill-warn" style={{ marginLeft: '4px' }} title="Settled inside utility.forceBatch (#3583)">
                          BATCH
                        </span>
                      )}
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

      {/* Complete v3.1 HTTP & Discovery Endpoints */}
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
