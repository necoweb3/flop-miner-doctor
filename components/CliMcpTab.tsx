'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Copy, RefreshCw } from 'lucide-react';
import type {
  LiveTipOracleReport,
  RecentSettlementsResponse,
  RpcHealthReport,
} from '@/lib/flop-oracle';
import { REPO_URL, shortSs58 } from './helpers';
import { AiToolkitPanel } from './AiToolkitPanel';
import { HistoryTrendsPanel } from './HistoryTrendsPanel';
import { IntegrityObservatoryPanel } from './IntegrityObservatoryPanel';
import { LeaderboardAlertsPanel } from './LeaderboardAlertsPanel';

type SnippetKey = 'aiRules' | 'watchdog' | 'oracle' | 'indexer' | 'mcp' | 'preflight' | 'fix' | 'systemd';

const SNIPPETS: Record<SnippetKey, { label: string; desc: string; code: string }> = {
  aiRules: {
    label: 'AI Rules (CLAUDE.md)',
    desc: 'Paste these 4 lines into CLAUDE.md, .cursorrules, AGENTS.md, or OpenClaw so your AI uses FLOP Doctor v5.3 automatically.',
    code: `# FLOP Network Testnet Rules (paste into CLAUDE.md, .cursorrules, or AGENTS.md)
Before diagnosing any FLOP error, channel, miner, agent, or validator, or before signing a transaction:
1. Connect Remote MCP (27 tools, 9 resources, 6 prompts): https://flopdoctor.xyz/mcp (or read https://flopdoctor.xyz/summary.md).
2. Check 24h verified miners via /api/v1/leaderboard?ready=1 (#4838 block-time cap aware), inspect channels via /api/v1/channel/<0x...>, and run /api/v1/preflight?action=open before signing.
3. Use /api/v1/rescue-radar (#4786 deadlocked agents), /api/v1/da-health (#4805 DA custody), /api/v1/integrity (Gini, counterparty concentration & #4798 demand), /api/v1/alerts (or Telegram @flopdoctor_bot), /api/v1/evidence, and /api/v1/optimize.
4. Never read or transmit private keys or mnemonics; FLOP Doctor (flopdoctor.xyz) is 100% read-only.`,
  },
  watchdog: {
    label: '24/7 Watchdog',
    desc: 'Zero-server-cost proactive CLI watchdog for up to 16 miners: Discord, Slack, Telegram, or HTTPS webhook alerts for #4782 under-bonded, #4384 burn, low FLOP, lease <48h, and zombie slots.',
    code: `# 1) Single-shot health check (ideal for cron, systemd timer, or GitHub Actions; exit 0/1/2)
npx -y flop-miner-doctor --watch <MINER_SS58_1>,<MINER_SS58_2> --min-balance 50 --once

# 2) Continuous 24/7 Discord / Slack webhook watchdog (deduplicated alerts + resolved notices, https:// only)
npx -y flop-miner-doctor --watch <MINER_SS58_1>,<MINER_SS58_2> \\
  --webhook "https://discord.com/api/webhooks/YOUR_ID/YOUR_TOKEN" \\
  --interval 300 --min-balance 50

# 3) 30-day Testnet telemetry trends from CLI (gas dips, faucet drain rate, 0-100 health score)
npx -y flop-miner-doctor --history --hours 168`,
  },
  oracle: {
    label: 'Oracle & Market',
    desc: '1-call FLOP Network Oracle, Live GPU Tier & Model Economics, D-0418 Stake Radar (#4782), Fleet Watchtower, Incidents, and /summary.md.',
    code: `# 1-call edge-cached Network Oracle (gas, live tips, mempool radar, faucet, 3-pool vouchers, archive RPC)
curl -sS "https://flopdoctor.xyz/api/v1/oracle" | jq .

# Live GPU Tier & Model Economics across 2,600+ miners (median/P90 G_n, payouts, crowd vs top-10% escrow)
curl -sS "https://flopdoctor.xyz/api/v1/market" | jq .

# Live Fleet-Wide D-0418 Stake Floor Radar (#4782: under-bonded & zero-margin miners verified on-chain)
curl -sS "https://flopdoctor.xyz/api/v1/stake-radar" | jq '{underBondedCount, zeroMarginCount, atRiskPct}'

# Multi-Miner Fleet Watchtower (batch audit up to 16 miners in 1 call)
curl -sS "https://flopdoctor.xyz/api/v1/fleet?miners=<SS58_1>,<SS58_2>" | jq '{totalPeriodGn, totalEstPayoutFlop, underBondedCount}'

# Auto-detected live FLOP Testnet status & incidents feed
curl -sS "https://flopdoctor.xyz/api/v1/incidents" | jq .

# Zero-parse AI Markdown Briefing (incidents, GPU tiers, stake radar, live tips, archive RPC, top 5 picks)
curl -sS "https://flopdoctor.xyz/summary.md"`,
  },
  indexer: {
    label: 'Broker & Indexer',
    desc: 'Drop-in FLOP_INDEXER_URL meta-aggregator (5 sources + 2,500+ directory, SDK 0.20.0 ?lease=1 anti-collision #4641, Broker 0.1.882 pagination).',
    code: `# Drop-in FLOP_INDEXER_URL for official flop CLI 0.15.1, @flop-labs/sdk@0.20.0 (runtime 1014062), and Broker 0.1.882
export FLOP_INDEXER_URL=https://flopdoctor.xyz

# SDK 0.20.0 ?lease=1 anti-collision pool (30s X-Flop-Offer-Lease + tied-escrow rotation #4641)
curl -sS "https://flopdoctor.xyz/api/session-offers?model=14b&maxEscrow=1.5&lease=1&limit=8" | jq '{pagination, meta}'

# Official Testnet Broker 0.1.882: 1-line static-miner.mjs admit command (<=10 FLOP, 30-block margin #4566)
curl -fsS "https://flopdoctor.xyz/api/v1/pick?model=14b&broker=true&format=broker-sh"

# Stock @flop-labs/sdk@0.19.0 safety: skip utility.forceBatch settlers (#3583)
curl -sS "https://flopdoctor.xyz/api/v1/pick?model=14b&maxFlop=2.5&avoidBatchedSettle=true" | jq .recommended`,
  },
  mcp: {
    label: '27-Tool MCP & Skill',
    desc: 'Zero-install Remote Streamable HTTP MCP (/mcp: 27 tools, 9 resources, 6 prompts), zero-dependency stdio MCP (npx), or Agent Skill.',
    code: `# 1) Zero-install Remote Streamable HTTP MCP (27 read-only tools + 9 resources + 6 prompts):
# Endpoint: https://flopdoctor.xyz/mcp
# Manifest: https://flopdoctor.xyz/.well-known/mcp.json
curl -sS -X POST "https://flopdoctor.xyz/mcp" \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | jq '.result.tools[].name'

# 2) Or add the local zero-dependency stdio MCP server via npx (~1.5s boot):
{
  "mcpServers": {
    "flop-doctor": {
      "command": "npx",
      "args": ["-y", "-p", "flop-miner-doctor", "flop-miner-doctor-mcp"]
    }
  }
}

# 3) Or install as a read-only Agent Skill:
npx skills add necoweb3/flop-miner-doctor`,
  },
  preflight: {
    label: 'CLI v5.3 & Observatory',
    desc: 'Zero-dependency Node.js 18+ CLI for Rescue Radar (--rescue-radar), DA Observatory (--da-health), GitHub Evidence (--evidence), Integrity (--integrity), Watchdog (--watch), Triage, Pre-Flight & Optimizer.',
    code: `# Instant CLI v5.0 Observatory & AI query modes via npx (zero dependencies)
npx -y flop-miner-doctor --rescue-radar
npx -y flop-miner-doctor --da-health
npx -y flop-miner-doctor --evidence <MINER_OR_AGENT_SS58>
npx -y flop-miner-doctor --integrity
npx -y flop-miner-doctor --history --hours 24
npx -y flop-miner-doctor --watch <MINER_SS58> --min-balance 50 --once
npx -y flop-miner-doctor --triage "DA custody never reached 3 shards"
npx -y flop-miner-doctor --preflight open --address <AGENT_SS58> --escrow 1.5
npx -y flop-miner-doctor --channel <0xCHANNEL_ID>
npx -y flop-miner-doctor --optimize --gpu a6000 --goal balanced --env`,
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
  { method: 'GET', path: '/api/v1/leaderboard?ready=1', href: '/api/v1/leaderboard?ready=1&limit=10', desc: '24h Verified Miner Reliability Leaderboard (#4839/#4838): 0-100 reliability score, router readiness, minEscrow, latency, 24h uptime & block-time-adjusted effective G_n/s cap (?format=md)' },
  { method: 'GET', path: '/api/v1/alerts', href: '/api/v1/alerts', desc: '24/7 Read-Only Watchdog Alerts (POST to connect SSRF-verified Discord/HTTPS webhook, DELETE to unsubscribe, or use Telegram @flopdoctor_bot for 1-click /gas, /watch, /leaderboard & /status)' },
  { method: 'GET', path: '/api/v1/rescue-radar', href: '/api/v1/rescue-radar', desc: 'Network-wide expired zombie channel & #4786 deadlocked-agent rescue radar across ~35,500+ live slots with 1-tx utility.batchAll rescue call (#4799/#4803; supports ?format=md)' },
  { method: 'GET', path: '/api/v1/da-health', href: '/api/v1/da-health', desc: 'Live DA Custody & Consensus Observatory (#4805/#4743/#4717): ~148M DA blobs, 2.4 TB stored, endpoint hygiene audit across ~664 validators & 32-seat producer committee' },
  { method: 'GET', path: '/api/v1/evidence?address=<SS58>&format=md', href: null, desc: '1-click cryptographically block-anchored GitHub Support Evidence Bundle for miner top-up (#4802/#4752), agent rescue (#4786), or validator DA tickets' },
  { method: 'GET', path: '/api/v1/integrity', href: '/api/v1/integrity', desc: 'Objective Protocol Decentralization & Integrity Report: Period Gini, Top-10/50 share, Top-500 gas runway audit, settlement pair concentration & #4798 model demand efficiency' },
  { method: 'GET', path: '/api/v1/history?hours=24', href: '/api/v1/history?hours=24', desc: '30-day rolling hourly FLOP Testnet telemetry history (gas dips, faucet drain FLOP/hr & runway, 0-100 health score, mempool peak, #4782 delta; supports ?format=md)' },
  { method: 'GET', path: '/api/badge/network', href: '/api/badge/network', desc: 'Live embeddable Shields-style SVG status badges for GitHub READMEs (?metric=health|gas|faucet|stake, plus /api/badge/miner/<SS58> & /api/badge/validator/<SS58>)' },
  { method: 'GET', path: '/api/v1/triage?error=<TEXT>', href: null, desc: 'AI-native error & log triage engine (30+ FLOP issues incl. #4805/#4803/#4798/#4806/#4794/#4793/#4790 + auto 0x channel & SS58 extraction + live chain cross-check)' },
  { method: 'GET', path: '/api/v1/preflight?action=open', href: '/api/v1/preflight?action=open&escrow=1.5', desc: 'Live Go/No-Go transaction pre-flight gate (GO | CAUTION | BLOCK) for open, timeout, settle, claim & upgrade with winning tips & #4707/#4786/#4782 checks' },
  { method: 'GET', path: '/api/v1/channel/<0xCHANNEL_ID>', href: '/api/v1/channel/0x854308453950be62370e4dfbc30e38efc86ec41066e095b062480e4bd78f389c', desc: 'Single-channel on-chain inspector (#4784 post-deadline rule, #4786 0.01 FLOP ED self-rescue vs permissionless math, D-0542 & #4782 stake check; supports ?format=md)' },
  { method: 'GET', path: '/api/v1/optimize?gpu=a6000&goal=balanced', href: '/api/v1/optimize?gpu=a6000&goal=balanced', desc: 'Live data-driven worker.env optimizer (exact 18-decimal BigInt planck values, seats, tips & D-0418 stake floor; supports ?format=env & ?format=md)' },
  { method: 'GET', path: '/api/v1/oracle', href: '/api/v1/oracle', desc: '1-call Network Oracle: gas, live tips, mempool radar, faucet/sponsor queue, 3-pool vouchers, Period pool, archive RPC & protocol invariants' },
  { method: 'GET', path: '/api/v1/market', href: '/api/v1/market', desc: 'Live GPU Tier & Model Economics across 2,600+ miners: median/P90 Period Gₙ, est. FLOP payouts, crowd vs. top-10% escrow & D-0418 floors' },
  { method: 'GET', path: '/api/v1/stake-radar', href: '/api/v1/stake-radar', desc: 'Live Fleet-Wide D-0418 Stake Floor Radar (#4782): 2-pass on-chain verified under-bonded & zero-margin (<0.05F) miners with topUpSelfStake hints' },
  { method: 'GET', path: '/api/v1/fleet?miners=<SS58_1>,<SS58_2>', href: null, desc: 'Multi-Miner Fleet Watchtower (up to 16 rigs in 1 call): aggregated Period Gₙ, est. payout, ops reserve, D-0418 alerts & shareable ?fleet= URL' },
  { method: 'GET', path: '/api/v1/incidents', href: '/api/v1/incidents', desc: 'Auto-detected live FLOP Testnet status & incidents feed (runtime 1014062, gas burn, faucet treasury #4739, mailbox #4778/#4710, D-0418 radar #4782, mempool #4621, RPC #4592)' },
  { method: 'GET', path: '/api/v1/validator/<SS58>', href: null, desc: 'Read-only Validator & DA diagnostics: session set, BABE/AuthDisc/Aleph keys, stake vs. floor, producerCommittee (#4717), Aleph & daRegistry endpoint (#4743)' },
  { method: 'GET', path: '/summary.md', href: '/summary.md', desc: 'Zero-parse Markdown AI Briefing combining live incidents, chain, live tips, mempool spam radar, archive RPC (#4592), faucet, vouchers & top 5 picks' },
  { method: 'GET', path: '/api/v1/tips?blocks=8', href: '/api/v1/tips?blocks=8', desc: 'Live finalized-block Tip, Mortal Era (12-16b open / 32b timeout) & Mempool Spam Radar (#4398 / #4401 / #4621)' },
  { method: 'GET', path: '/api/v1/pick?model=14b&bigSession=true', href: '/api/v1/pick?model=14b&bigSession=true', desc: 'Smart 5-source + 2,500+ directory router: bigSession=true (<=1.5 FLOP, >=15t, >=10M G_n), broker=true, format=direct-offer & 0-work filter (#4603)' },
  { method: 'GET', path: '/api/session-offers?lease=1', href: '/api/session-offers?lease=1', desc: 'Drop-in FLOP_INDEXER_URL meta-aggregator (5 sources, 30-block margin #4566, SDK 0.20.0 ?lease=1 anti-collision #4641, Broker pagination)' },
  { method: 'GET', path: '/api/v1/settlements?blocks=10', href: '/api/v1/settlements?blocks=10', desc: 'Direct finalized-block computeChannel.Settled scanner (multi-settle forceBatch aware): realized Vouchers/FLOP & burn flags' },
  { method: 'GET', path: '/api/v1/rpc-health', href: '/api/v1/rpc-health', desc: 'Multi-RPC latency, head skew, finality lag, genesis hash & 3x historical archive-state probe (-40k blks) returning fastestArchiveWss (#4592)' },
  { method: 'GET', path: '/api/v1/wallet/<SS58>?fast=0', href: null, desc: 'Unified 3-role wallet lookup (Miner + Agent + Validator): balance, live share % across all 3 voucher pools + role summaries' },
  { method: 'POST', path: '/mcp', href: '/mcp', desc: 'Zero-install Remote Streamable HTTP MCP JSON-RPC 2.0 endpoint exposing 27 read-only tools, 9 live resources & 6 workflow prompts' },
  { method: 'GET', path: '/api/diagnose?miner=<SS58>&format=md', href: null, desc: 'Deep miner diagnostics (JSON or 90% smaller token-saving ?format=md): Same-GPU Peer Benchmark, auto-probed /session/offer, D-0418 stake (#4782), realized Gₙ/hr & P0-P2 actions' },
  { method: 'GET', path: '/api/agent?agent=<SS58>', href: null, desc: 'Agent channel rescue, tip-inclusive paymentInfo() recovery P/L & 0.425 FLOP minerPaid spend-gate check (#4452 / #4602)' },
  { method: 'GET', path: '/api/miners', href: '/api/miners', desc: 'Top 20 on-chain vetted healthy miners from 2,500+ directory with per-slot Gₙ/s ceilings & Period rank' },
  { method: 'GET', path: '/openapi.json', href: '/openapi.json', desc: 'Full OpenAPI 3.1.0 machine schema for GPT Actions, LangChain, CrewAI & codegen' },
  { method: 'GET', path: '/.well-known/mcp.json', href: '/.well-known/mcp.json', desc: 'Standard remote + stdio 27-tool / 9-resource MCP discovery manifest' },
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
  const [mode, setMode] = useState<SnippetKey>('aiRules');
  const [tips, setTips] = useState<LiveTipOracleReport | null>(null);
  const [rpcHealth, setRpcHealth] = useState<RpcHealthReport | null>(null);
  const [settlements, setSettlements] = useState<RecentSettlementsResponse | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);

  const loadLive = async () => {
    setLoadingLive(true);
    try {
      const [tRes, rRes, sRes] = await Promise.all([
        fetch('/api/v1/tips?blocks=8').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/v1/rpc-health').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/v1/settlements?blocks=8').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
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
  const mempool = tips?.mempool ?? null;
  const mempoolTone =
    mempool?.status === 'SPAM_FLOOD'
      ? 'fail'
      : mempool?.status === 'CONGESTED' || mempool?.status === 'ELEVATED'
        ? 'warn'
        : 'ok';

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Observatory, Alerts &amp; MCP</h1>
          <p className="page-desc">
            FLOP Network 24/7 Protocol Observatory &amp; AI Intelligence OS (v5.3): 1-Minute Persistent History (/api/v1/history), 24h Verified Miner Reliability Leaderboard (/api/v1/leaderboard, #4838 block-time cap aware), 24/7 Watchdog Alerts (Telegram @flopdoctor_bot, Discord &amp; HTTPS Webhooks), Rescue Radar (/api/v1/rescue-radar), DA Custody &amp; Consensus (/api/v1/da-health), Integrity &amp; Counterparty Concentration (/api/v1/integrity), Block-Anchored Evidence (/api/v1/evidence), and Remote HTTP + 27-tool / 9-resource / 6-prompt MCP.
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
      <div className="control-strip control-strip-4 mono" aria-label="Live Tip Oracle, Mempool Radar, RPC, and Settlement telemetry">
        <div className="control-item">
          <span className="control-k">TIPS</span>
          <span className={`control-v ${tips?.inclusionVerdict === 'UNTIPPED_OK' ? 'c-ok' : 'c-warn'}`}>
            <span className={`dot-xs ${tips?.inclusionVerdict === 'UNTIPPED_OK' ? 'dot-ok' : 'dot-warn'}`} />
            {tips ? `${tips.untippedInclusionPct}% untipped` : 'SCANNING'}
          </span>
          <span className="control-sub">
            {tips
              ? `open +${tips.recommendedTipsFlop.openChannel.toFixed(2)}F · era ${tips.mortalEraAdvice?.recommendedOpenEraBlocks ?? 12}b`
              : 'scanning blocks…'}
          </span>
        </div>
        <div className="control-item" title={mempool?.warning ?? 'Live author_pendingExtrinsics mempool depth'}>
          <span className="control-k">MEMPOOL</span>
          <span className={`control-v ${mempool ? `c-${mempoolTone}` : ''}`}>
            <span className={`dot-xs ${mempool ? `dot-${mempoolTone}` : 'dot-warn'}`} />
            {mempool ? mempool.status : 'PROBING'}
          </span>
          <span className="control-sub">
            {mempool
              ? `${fmtCompact(mempool.pendingCount)} tx · ${Math.round(mempool.transferSharePct)}% xfer`
              : 'pending queue…'}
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

      {/* Interactive AI Toolkit (v5.0 Playground) */}
      <AiToolkitPanel copiedId={copiedId} onCopy={onCopy} />

      {/* 24h Verified Miner Reliability Leaderboard (#4839/#4838) & 24/7 Watchdog Alerts */}
      <LeaderboardAlertsPanel onInspectMiner={(addr) => onInspectMiner?.(addr)} />

      {/* Protocol Decentralization, Gas Runway & Model Demand Integrity */}
      <IntegrityObservatoryPanel />

      {/* 30-Day Telemetry History Trends & Embeddable SVG Badges */}
      <HistoryTrendsPanel copiedId={copiedId} onCopy={onCopy} />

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
        {tips?.sdk1014062CompatWarning && (
          <div className="notice-warn" style={{ margin: '12px 16px 0', fontSize: '12px' }}>
            {tips.sdk1014062CompatWarning}
          </div>
        )}
        {mempool?.warning && (
          <div
            className={mempool.status === 'SPAM_FLOOD' ? 'notice-err' : 'notice-warn'}
            style={{ margin: '12px 16px 0', fontSize: '12px' }}
          >
            {mempool.warning}
          </div>
        )}
        {tips?.openRouteTelemetry?.stormWarning && (
          <div className="notice-warn" style={{ margin: '12px 16px 0', fontSize: '12px' }}>
            {tips.openRouteTelemetry.stormWarning}
          </div>
        )}
        {tips?.sdk0190BlockedWarning && (
          <div className="notice-warn" style={{ margin: '12px 16px 12px', fontSize: '12px' }}>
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

      {/* Complete v3.5 HTTP & Discovery Endpoints */}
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
