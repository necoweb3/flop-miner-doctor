#!/usr/bin/env node
/**
 * FLOP Doctor MCP Server (v4.1.0, formerly flop-miner-doctor) - Zero-dependency stdio Model Context Protocol server.
 *
 * Exposes 18 read-only tools + 5 MCP Resources + 5 MCP Prompts for FLOP Network Testnet:
 *   - triage_flop_error, preflight_flop_action
 *   - get_network_oracle, get_flop_incidents, get_gpu_market_economics, get_underbonded_miners_radar, audit_flop_fleet
 *   - diagnose_flop_validator, get_live_tip_oracle, pick_best_flop_miner, get_recent_settlements, get_fastest_rpc
 *   - inspect_flop_wallet, get_flop_testnet_status, diagnose_flop_miner, diagnose_flop_agent, get_healthy_flop_miners, get_flop_upgrade_runbook
 *
 * Zero external dependencies - runs on plain Node.js 18+.
 */

import { createInterface } from 'node:readline';

const SERVER_NAME = 'flop-miner-doctor';
const SERVER_VERSION = '5.3.1';
const PROTOCOL_VERSION = '2024-11-05';
const API_BASE = (process.env.FLOP_DOCTOR_API_BASE || 'https://flopdoctor.xyz').replace(/\/+$/, '');

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

const TOOLS = [
  {
    name: 'get_network_oracle',
    description:
      '1-call edge-cached FLOP Network Testnet Oracle (runtime 1014062): live chain head/finalized/TPS/on-chain avgBlockTimeMs, feeMultiplier & gas regime, live block-verified tip telemetry & SDK 0.20.0 compatibility gate, live mempool spam/congestion radar (#4621), Agent Faucet treasury balance (#4739) & Miner Sponsor queue depth, live 3-pool on-chain voucher supplies & holder counts, Period BlockReward pool, fastest healthy & archive RPC endpoints, and verified protocol invariants.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'get_live_tip_oracle',
    description:
      'Scan recent finalized FLOP Testnet blocks + live mempool (author_pendingExtrinsics, #4621) to measure real untipped inclusion %, runtime 1014062 linear priority-tip percentiles & SDK 0.20.0 compatibility warning, per-call recommended winning tips (openChannel, settle, registerSessionEvidence, timeout, dropCapacityReservation), live mortal-era recommendation (12-16b open / 32b timeout), 30+ turn settle tip rule, mempool spam flood status, and utility.forceBatch settlement share (#3583 / #4398 / #4567).',
    inputSchema: {
      type: 'object',
      properties: {
        blocks: {
          type: 'integer',
          description: 'Number of recent finalized blocks to scan (3-12, default 8).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'pick_best_flop_miner',
    description:
      'Smart live FLOP Testnet miner router aggregating fresh routable signed offers across hayesfloptribe, flopmesh, feed.chaindeai.org, gridnode-ops.net, and mailbox with 30-block inclusion margin (#4566), on-chain expired zombie + 0-work unanswered-channel (#4603) timeout filtering, Decision #1 economics, optional Testnet Broker 0.1.882 mode (broker=true), and optional stock SDK #3583 batched-settle filter (avoidBatchedSettle=true).',
    inputSchema: {
      type: 'object',
      properties: {
        model: {
          type: 'string',
          description: 'Optional case-insensitive model filter (e.g. "14b", "32b", "8b", "4b").',
        },
        maxFlop: {
          type: 'number',
          description: 'Optional upper limit on minEscrowFlop (e.g. 2.5 for faucet-funded agents).',
        },
        minTurns: {
          type: 'integer',
          description: 'Minimum maxTurns required on the signed offer (default 4).',
        },
        minDuration: {
          type: 'integer',
          description: 'Minimum channel window in blocks (default 600).',
        },
        skipTimeouts: {
          type: 'boolean',
          description: 'Auto-skip miners with live on-chain expired zombie channels (default true). Set false to inspect unfiltered.',
        },
        broker: {
          type: 'boolean',
          description: 'Enforce official Testnet Broker 0.1.882 limits (<=10 FLOP, bare HTTPS origin) and emit static-miner.mjs admit command.',
        },
        bigSession: {
          type: 'boolean',
          description: 'Filter to big-session ready miners (<=1.0 FLOP, >=15 turns, >=10M G_n effective on-chain channel ceiling).',
        },
        avoidBatchedSettle: {
          type: 'boolean',
          description: 'Skip miners observed settling via utility.forceBatch (protects unmodified @flop-labs/sdk@0.19.0 against #3583).',
        },
        limit: {
          type: 'integer',
          description: 'Max candidates to return (1-25, default 5).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_recent_settlements',
    description:
      'Scan recent finalized FLOP Testnet blocks directly from RPC to decode real on-chain computeChannel.Settled events: actual escrow paid, zero-refund Decision #1 verification, aggregate G_n, minted Agent & Miner vouchers, realized Vouchers/FLOP, overpaid whale burn flags, and per-miner realized efficiency rollups.',
    inputSchema: {
      type: 'object',
      properties: {
        blocks: {
          type: 'integer',
          description: 'Number of recent finalized blocks to scan (3-14, default 10).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_fastest_rpc',
    description:
      'Benchmark public FLOP Testnet RPC nodes concurrently for HTTP latency, head block, finalized lag, genesis hash verification, cross-node head skew (#4519 / #4528), and 3x historical archive-state consistency (-40k blocks) to avoid #4592 (4003 State already discarded). Returns fastestHttp, fastestWss, fastestArchiveHttp, and fastestArchiveWss.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'inspect_flop_wallet',
    description:
      'Unified FLOP Testnet wallet lookup for ANY SS58 address (agent, miner, or both): free/reserved FLOP balance, exact holdings and live pool share % across all 3 official voucher assets (Agent, Miner Inference, MinerBlockReward), auto-detected roles, plus miner Period/lease summary and agent channel rescue / 0.425 FLOP spend-gate summary.',
    inputSchema: {
      type: 'object',
      properties: {
        address: {
          type: 'string',
          description: 'FLOP Testnet SS58 address (starts with 5...).',
        },
        fast: {
          type: 'boolean',
          description: 'Set true to skip deep miner/agent sub-diagnostics for fast sub-second balance + 3-pool voucher share lookups.',
        },
      },
      required: ['address'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_flop_testnet_status',
    description:
      'Fetch live FLOP Network Testnet chain head block, runtime specVersion, transaction fee multiplier, #4401 priority-saturation tip advice, live Agent Faucet queue & Miner Sponsor status, Runtime 1.14.58 gpu-probe-v1 live TFLOP/s distribution & kappaFactor, and live MinerBlockReward period pool, Top-10 leaderboard, active earning miners, and payout countdown.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'diagnose_flop_miner',
    description:
      'Run live read-only on-chain and auto-discovered or custom public HTTPS /session/offer diagnostics for a FLOP Network Testnet miner SS58 address. Checks Runtime 1.14.58 gpu-probe-v1 measured TFLOP/s & effective cap vs. legacy retained lease, D-0418 capacity-bonded stake margin (#4782), recent #4384 failed-settle FLOP gas burn + realized G_n/hr & slot churn scan (utility.forceBatch aware), Same-GPU Class Peer Benchmark (median/P90 Period G_n, peer escrow/latency & top 3 reference peers), ranked P0-P2 priorityActions, live MinerBlockReward period rank & estimated payout, expired zombie slots (timeout()), idle 0-work dead slots (D-0542 dropCapacityReservation()), and operating-fee runway (#4752).',
    inputSchema: {
      type: 'object',
      properties: {
        miner: {
          type: 'string',
          description: 'FLOP Testnet miner SS58 address (starts with 5...).',
        },
        endpoint: {
          type: 'string',
          description: 'Optional public HTTPS miner endpoint URL to probe POST /session/offer.',
        },
      },
      required: ['miner'],
      additionalProperties: false,
    },
  },
  {
    name: 'diagnose_flop_agent',
    description:
      'Run live read-only Agent Channel Rescue & Spend-Gate diagnostics for a FLOP Network Testnet agent SS58 address. Scans recent channel opens via FLOPScan + deterministic channelIdV1 derivation, queries live on-chain computeChannel.channels state, calculates exact paymentInfo() recovery fee, net P/L (escrow - fee), break-even gas multiplier, live 0.425 FLOP minerPaid spend-gate shortfall from recent settled sessions, and returns copyable expireForceOpen / timeout / finalize extrinsics.',
    inputSchema: {
      type: 'object',
      properties: {
        agent: {
          type: 'string',
          description: 'FLOP Testnet agent SS58 address (starts with 5...).',
        },
        channels: {
          type: 'string',
          description: 'Optional comma-separated list of 0x... 32-byte channel IDs to inspect in addition to auto-discovered channels.',
        },
      },
      required: ['agent'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_healthy_flop_miners',
    description:
      'Fetch live on-chain vetted healthy FLOP Network Testnet miners ready for agent sessions right now. Combines live directory offers (model, minEscrowFlop, freeSlots, latency) with live on-chain caps, per-slot G_n/s rates, operating balances, and Period cooperative G_n rank to avoid #4384 low-ceiling traps.',
    inputSchema: {
      type: 'object',
      properties: {
        maxEscrowFlop: {
          type: 'number',
          description: 'Optional upper limit on miner minEscrowFlop (e.g. 2.5 for faucet-funded agents).',
        },
        modelContains: {
          type: 'string',
          description: 'Optional case-insensitive model substring filter (e.g. "14b", "8b", "32b").',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_flop_upgrade_runbook',
    description:
      'Fetch live official FLOP Testnet miner image versions from https://flop.network/releases.json (miner-worker, miner-vllm-toploc, cli), the official Runtime 1.14.58 gpu-probe-v1 upgrade documentation URL, critical cap-preservation rules (#4198, #4203, #4216), and the zero-dependency host pre-flight CLI command.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'diagnose_flop_validator',
    description:
      'Run live read-only on-chain diagnostics for a FLOP Network Testnet validator SS58 address: active session set & disabled status, BABE/AuthorityDiscovery/Aleph session keys, total/self/delegated/sponsored stake vs. minimumValidatorStake floor, jail/blacklist/slashing history, 32-seat producerCommittee block production & ban state (#4717), Aleph finality committee, and daRegistry public DA endpoint (#4743).',
    inputSchema: {
      type: 'object',
      properties: {
        validator: {
          type: 'string',
          description: 'FLOP Testnet validator SS58 address (starts with 5...).',
        },
      },
      required: ['validator'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_flop_incidents',
    description:
      'Fetch auto-detected live FLOP Network Testnet status and active incidents derived directly from chain, tip, mempool, faucet, D-0418 stake radar (#4782), and RPC telemetry (runtime 1014062 SDK gate, high gas burn #4752, faucet treasury drain #4739, mailbox forceOpen storms #4710, mempool spam #4621, and RPC archive/skew health #4592).',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'get_gpu_market_economics',
    description:
      'Fetch live FLOP Network Testnet GPU Tier & Model Economics across 2,600+ directory miners joined with Period MinerBlockReward payouts: median & P90 Period G_n, estimated FLOP payout, crowd vs. top-10% earner minEscrow, latency, dominant model, and D-0418 stake floor per hardware tier and model.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'get_underbonded_miners_radar',
    description:
      'Scan the live FLOP Testnet active calibrated miner fleet against the on-chain D-0418 capacity-bonded stake floor (10,000 + 0.025 * cap, #4782) with 2-pass on-chain verification: returns currently under-bonded miners with topUpSelfStake extrinsics plus zero-margin (<0.05 FLOP) miners at risk.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'audit_flop_fleet',
    description:
      'Batch-audit up to 16 FLOP Testnet miners in 1 call: aggregated Period G_n, estimated FLOP payout, operating balance, realized G_n/hr, D-0418 under-bonded count, shareable fleet URL, and per-miner verdicts & top priority action.',
    inputSchema: {
      type: 'object',
      properties: {
        miners: {
          type: 'string',
          description: 'Comma-separated list of 1 to 16 FLOP Testnet miner SS58 addresses.',
        },
      },
      required: ['miners'],
      additionalProperties: false,
    },
  },
  {
    name: 'triage_flop_error',
    description:
      'AI-native FLOP Testnet error & log triage engine: paste ANY raw error string, worker/SDK log line, or symptom plus optional miner/agent/validator SS58. Matches known FLOP issues (#4782, #4787, #4778, #4779, #4384, #4270, #4641, #4592, etc.), cross-checks live chain incidents & account state, and returns root cause, doNotDo guardrails, and exact ordered fix steps.',
    inputSchema: {
      type: 'object',
      properties: {
        error: { type: 'string', description: 'Raw error message, log snippet, or symptom text.' },
        miner: { type: 'string', description: 'Optional miner SS58 address for live cross-check.' },
        agent: { type: 'string', description: 'Optional agent SS58 address for live cross-check.' },
        validator: { type: 'string', description: 'Optional validator SS58 address for live cross-check.' },
      },
      required: ['error'],
      additionalProperties: false,
    },
  },
  {
    name: 'preflight_flop_action',
    description:
      'Live Go/No-Go safety gate (GO | CAUTION | BLOCK) BEFORE signing any FLOP Testnet transaction or upgrade (open, timeout, settle, claim, upgrade). Verifies live gas, tips, mortal era, #4707 refund reserve, #4782 under-bonded miner risk, #4452 underwater timeout loss, #4270 spend-gate, #4778 mailbox, and #4779 faucet.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['open', 'timeout', 'settle', 'claim', 'upgrade'] },
        address: { type: 'string', description: 'Optional agent or miner SS58 address.' },
        miner: { type: 'string', description: 'Optional target miner SS58 address.' },
        escrow: { type: 'number', description: 'Optional escrow amount in FLOP.' },
        turns: { type: 'integer', description: 'Optional planned turns.' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'inspect_flop_channel',
    description:
      'Inspect any single FLOP Testnet 0x... 32-byte compute channel ID directly on-chain: decodes state, escrow, consumed G_n, #4784 post-deadline timeout-only status, #4786 agent spendable balance after 0.01 ED vs live paymentInfo() timeout fee, D-0542 0-work drop eligibility, and miner D-0418 stake (#4782).',
    inputSchema: {
      type: 'object',
      properties: {
        channelId: { type: 'string', description: '32-byte channel ID (0x followed by 64 hex chars).' },
      },
      required: ['channelId'],
      additionalProperties: false,
    },
  },
  {
    name: 'optimize_flop_miner_config',
    description:
      'Generate exact zero-math-error worker.env settings (18-decimal BigInt planck strings for SESSION_OFFER_MIN_ESCROW_RAW & MINER_TX_TIP_RAW, seats, per-slot cap, D-0418 stake floor & topUpSelfStake call, and expected G_n/hr band) from live same-GPU P90 peer economics and live winning tips.',
    inputSchema: {
      type: 'object',
      properties: {
        miner: { type: 'string', description: 'Optional miner SS58 address.' },
        gpu: { type: 'string', description: 'Optional GPU hint (e.g. a6000, 4090, 5090, pro6000, h100).' },
        cap: { type: 'number', description: 'Optional calibrated G_n/s cap.' },
        model: { type: 'string', description: 'Optional model label.' },
        goal: { type: 'string', enum: ['max_gn', 'balanced', 'flop_neutral'] },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_flop_network_history',
    description:
      'Fetch 30-day rolling hourly FLOP Network Testnet historical telemetry merged with the live snapshot: gas min/avg/max & dip window, faucet drain rate (FLOP/hr & est. days left), 0-100 health score trend, mempool peak, active miners delta, and D-0418 stake delta.',
    inputSchema: {
      type: 'object',
      properties: {
        hours: { type: 'integer', description: 'Lookback window in hours (1 to 720, default 24).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_deadlocked_channels_radar',
    description:
      'Scan 100% of live FLOP Testnet minerCapacityReservations (~35,500+ slots) for expired zombie channels, #4786 deadlocked agents unable to self-rescue, 1-tx utility.batchAll rescue calls (#4799), and top zombie-holding miners (#4803).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_da_consensus_health',
    description:
      'Live FLOP Testnet DA Custody & Consensus Observatory (#4805 / #4743 / #4717): total DA blobs, TB stored, FLOP deposits, public endpoint hygiene across all validators, and 32-seat producerCommittee block production & ban status.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'generate_support_evidence_bundle',
    description:
      'Generate a cryptographically block-anchored, standardized GitHub Issue Markdown Evidence Bundle for any FLOP miner (top-up runway or #4782 stake), agent (#4786 timeout rescue), validator (#4743 DA / #4717 producer), or multi-miner fleet top-up (comma-separated "miners", up to 16 rigs, #4808).',
    inputSchema: {
      type: 'object',
      properties: {
        address: { type: 'string', description: 'Single FLOP Testnet SS58 address.' },
        miners: { type: 'string', description: 'Optional comma-separated list of 1-16 miner SS58 addresses for a Fleet Top-Up Evidence Bundle (#4808).' },
        type: { type: 'string', enum: ['auto', 'topup', 'rescue', 'da'] },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_network_integrity_report',
    description:
      'Objective FLOP Testnet Protocol Integrity & Decentralization Report: Period Gini coefficient, Top-10/50/100 concentration, Top-500 gas runway audit, settlement pair concentration, #4838 block-time cap efficiency %, per-model demand efficiency (#4798), DA hygiene %, and zombie drag.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_miner_reliability_leaderboard',
    description:
      '24h Verified Miner Reliability Leaderboard for brokers & routers (#4839 / #4838): ranks miners 0-100 by 24h uptime, settlements, latency, escrow, and block-time effective G_n/s cap.',
    inputSchema: {
      type: 'object',
      properties: {
        model: { type: 'string', description: 'Optional model filter (e.g. 14b, 32b).' },
        maxEscrow: { type: 'number', description: 'Optional max minEscrow in FLOP.' },
        ready: { type: 'boolean', description: 'Filter to router-ready miners.' },
        limit: { type: 'number', description: 'Max rows (1-100, default 25).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_alert_rules_and_status',
    description:
      'Inspect FLOP Doctor 24/7 read-only Watchdog Alerts status and supported Discord/HTTPS webhook/Telegram trigger rules.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

const RESOURCES = [
  { uri: 'flop://briefing/live', name: 'FLOP Testnet Live AI Briefing', description: 'Zero-parse Markdown snapshot of health score, incidents, gas, live tips, GPU tiers, stake radar, and top 5 picks.', mimeType: 'text/markdown' },
  { uri: 'flop://incidents/live', name: 'Auto-Detected Live Incidents & Health Score JSON', description: 'Real-time operational status and 0-100 6-pillar health score across runtime, gas, faucet, mailbox, D-0418 stake radar, mempool, and RPC.', mimeType: 'application/json' },
  { uri: 'flop://history/24h', name: '24-Hour FLOP Testnet Telemetry History JSON', description: 'Hourly time-series telemetry for gas, faucet balance & drain rate, 0-100 health score, mempool, earning miners, and #4782 at-risk counts.', mimeType: 'application/json' },
  { uri: 'flop://observatory/da-health', name: 'Live DA Custody & Consensus Observatory JSON', description: 'Live DA blobs, TB stored, endpoint hygiene audit (#4805/#4743), and 32-seat producerCommittee production (#4717).', mimeType: 'application/json' },
  { uri: 'flop://observatory/rescue-radar', name: 'Live Network-Wide Deadlocked Channel Rescue Radar JSON', description: 'Network-wide expired zombie slots, #4786 deadlocked agents, and batch permissionless timeout calls (#4799/#4803).', mimeType: 'application/json' },
  { uri: 'flop://market/gpus', name: 'Live GPU Tier & Model Economics JSON', description: 'Live Period G_n, est. FLOP payouts, crowd vs top-10% escrow, latency, and D-0418 floors across 2,600+ miners.', mimeType: 'application/json' },
  { uri: 'flop://stake-radar/live', name: 'Live D-0418 Stake Floor Radar (#4782)', description: '2-pass on-chain verified list of currently under-bonded and zero-margin (<0.05F) miners.', mimeType: 'application/json' },
  { uri: 'flop://leaderboard/reliable-miners', name: '24h Verified Miner Reliability Leaderboard JSON (#4839 / #4838)', description: 'Top active miners ranked 0-100 by 24h uptime, settlements, latency, escrow, and #4838 block-time effective G_n/s cap.', mimeType: 'application/json' },
  { uri: 'flop://invariants/protocol', name: 'Verified FLOP Runtime 1014062 Protocol Invariants', description: 'Hard protocol math and safety constraints.', mimeType: 'application/json' },
];

const PROMPTS = [
  { name: 'audit_my_miner', description: 'Run a full read-only audit of a FLOP Testnet miner.', arguments: [{ name: 'miner', description: 'Miner SS58 address', required: true }] },
  { name: 'triage_my_error', description: 'Diagnose a FLOP Testnet error message or log line with live chain verification.', arguments: [{ name: 'error', description: 'Error text or log snippet', required: true }, { name: 'miner', description: 'Optional miner SS58 address', required: false }] },
  { name: 'preflight_open_session', description: 'Run a GO/CAUTION/BLOCK safety check and pick the best live miner before opening a session.', arguments: [{ name: 'agent', description: 'Agent SS58 address', required: true }, { name: 'model', description: 'Optional model filter (e.g. 14b)', required: false }, { name: 'escrow', description: 'Planned escrow in FLOP', required: false }] },
  { name: 'rescue_my_agent', description: 'Inspect an agent wallet for stuck channels, profitable timeout() rescues, and spend-gate.', arguments: [{ name: 'agent', description: 'Agent SS58 address', required: true }] },
  { name: 'audit_my_fleet', description: 'Audit a multi-GPU FLOP miner fleet in 1 call.', arguments: [{ name: 'miners', description: 'Comma-separated miner SS58 addresses (up to 16)', required: true }] },
  { name: 'optimize_my_miner', description: 'Generate exact 18-decimal live worker.env settings for a FLOP GPU miner.', arguments: [{ name: 'miner', description: 'Optional miner SS58 address', required: false }, { name: 'gpu', description: 'Optional GPU preset (e.g. a6000, 4090, h100)', required: false }, { name: 'goal', description: 'max_gn, balanced, or flop_neutral', required: false }] },
];

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

function sendResult(id, result) {
  send({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message) {
  send({ jsonrpc: '2.0', id, error: { code, message } });
}

async function fetchJson(url, timeoutMs = 25_000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    return {
      isError: true,
      content: [{ type: 'text', text: data?.error || `HTTP ${r.status} fetching ${url}` }],
    };
  }
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
  };
}

async function handleToolCall(name, args = {}) {
  if (name === 'get_network_oracle') {
    return fetchJson(`${API_BASE}/api/v1/oracle`, 20_000);
  }

  if (name === 'get_live_tip_oracle') {
    const blocks = typeof args.blocks === 'number' && Number.isFinite(args.blocks) ? Math.floor(args.blocks) : 8;
    return fetchJson(`${API_BASE}/api/v1/tips?blocks=${blocks}`, 25_000);
  }

  if (name === 'pick_best_flop_miner') {
    const qs = new URLSearchParams();
    if (typeof args.model === 'string' && args.model.trim()) qs.set('model', args.model.trim());
    if (typeof args.maxFlop === 'number' && Number.isFinite(args.maxFlop)) qs.set('maxFlop', String(args.maxFlop));
    if (typeof args.minTurns === 'number' && Number.isFinite(args.minTurns)) qs.set('minTurns', String(args.minTurns));
    if (typeof args.minDuration === 'number' && Number.isFinite(args.minDuration)) qs.set('minDuration', String(args.minDuration));
    if (args.skipTimeouts === false) qs.set('skipTimeouts', 'false');
    if (args.broker === true) qs.set('broker', 'true');
    if (args.bigSession === true) qs.set('bigSession', 'true');
    if (args.avoidBatchedSettle === true) qs.set('avoidBatchedSettle', 'true');
    if (typeof args.limit === 'number' && Number.isFinite(args.limit)) qs.set('limit', String(args.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return fetchJson(`${API_BASE}/api/v1/pick${suffix}`, 25_000);
  }

  if (name === 'get_recent_settlements') {
    const blocks = typeof args.blocks === 'number' && Number.isFinite(args.blocks) ? Math.floor(args.blocks) : 10;
    return fetchJson(`${API_BASE}/api/v1/settlements?blocks=${blocks}`, 25_000);
  }

  if (name === 'get_fastest_rpc') {
    return fetchJson(`${API_BASE}/api/v1/rpc-health`, 15_000);
  }

  if (name === 'inspect_flop_wallet') {
    const address = typeof args.address === 'string' ? args.address.trim() : '';
    if (!address) {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Parameter "address" (SS58 address) is required.' }],
      };
    }
    const qs = args.fast ? '?fast=1' : '';
    return fetchJson(`${API_BASE}/api/v1/wallet/${encodeURIComponent(address)}${qs}`, 30_000);
  }

  if (name === 'get_flop_testnet_status') {
    return fetchJson(`${API_BASE}/api/network`, 15_000);
  }

  if (name === 'diagnose_flop_miner') {
    const miner = typeof args.miner === 'string' ? args.miner.trim() : '';
    const endpoint = typeof args.endpoint === 'string' ? args.endpoint.trim() : '';
    if (!miner) {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Parameter "miner" (SS58 address) is required.' }],
      };
    }
    const qs = new URLSearchParams({ miner });
    if (endpoint) qs.set('endpoint', endpoint);
    const r = await fetch(`${API_BASE}/api/diagnose?${qs.toString()}`, {
      signal: AbortSignal.timeout(25_000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      return {
        isError: true,
        content: [{ type: 'text', text: data?.error || `HTTP ${r.status} diagnosing miner.` }],
      };
    }
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ shareableUrl: `${API_BASE}/?${qs.toString()}`, ...data }, null, 2),
        },
      ],
    };
  }

  if (name === 'diagnose_flop_agent') {
    const agent = typeof args.agent === 'string' ? args.agent.trim() : '';
    const channels = typeof args.channels === 'string' ? args.channels.trim() : '';
    if (!agent) {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Parameter "agent" (SS58 address) is required.' }],
      };
    }
    const qs = new URLSearchParams({ agent });
    if (channels) qs.set('channels', channels);
    const r = await fetch(`${API_BASE}/api/agent?${qs.toString()}`, {
      signal: AbortSignal.timeout(25_000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      return {
        isError: true,
        content: [{ type: 'text', text: data?.error || `HTTP ${r.status} diagnosing agent.` }],
      };
    }
    const shareQs = new URLSearchParams({ tab: 'agent', agent });
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ shareableUrl: `${API_BASE}/?${shareQs.toString()}`, ...data }, null, 2),
        },
      ],
    };
  }

  if (name === 'get_healthy_flop_miners') {
    const r = await fetch(`${API_BASE}/api/miners`, { signal: AbortSignal.timeout(25_000) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      return {
        isError: true,
        content: [{ type: 'text', text: data?.error || `HTTP ${r.status} fetching healthy miners.` }],
      };
    }
    let miners = Array.isArray(data.miners) ? data.miners : [];
    if (typeof args.maxEscrowFlop === 'number' && Number.isFinite(args.maxEscrowFlop)) {
      miners = miners.filter((m) => m.minEscrowFlop !== null && m.minEscrowFlop <= args.maxEscrowFlop);
    }
    if (typeof args.modelContains === 'string' && args.modelContains.trim()) {
      const q = args.modelContains.trim().toLowerCase();
      miners = miners.filter((m) => String(m.model || '').toLowerCase().includes(q));
    }
    return {
      content: [{ type: 'text', text: JSON.stringify({ ...data, miners }, null, 2) }],
    };
  }

  if (name === 'get_flop_upgrade_runbook') {
    return fetchJson(`${API_BASE}/api/upgrade`, 15_000);
  }

  if (name === 'diagnose_flop_validator') {
    const validator = typeof args.validator === 'string' ? args.validator.trim() : '';
    if (!validator) {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Parameter "validator" (SS58 address) is required.' }],
      };
    }
    const r = await fetch(`${API_BASE}/api/v1/validator/${encodeURIComponent(validator)}`, {
      signal: AbortSignal.timeout(25_000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      return {
        isError: true,
        content: [{ type: 'text', text: data?.error || `HTTP ${r.status} diagnosing validator.` }],
      };
    }
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              shareableUrl: `${API_BASE}/?tab=validator&validator=${encodeURIComponent(validator)}`,
              ...data,
            },
            null,
            2
          ),
        },
      ],
    };
  }

  if (name === 'get_flop_incidents') {
    return fetchJson(`${API_BASE}/api/v1/incidents`, 20_000);
  }

  if (name === 'get_gpu_market_economics') {
    return fetchJson(`${API_BASE}/api/v1/market`, 25_000);
  }

  if (name === 'get_underbonded_miners_radar') {
    return fetchJson(`${API_BASE}/api/v1/stake-radar`, 25_000);
  }

  if (name === 'audit_flop_fleet') {
    const raw = typeof args.miners === 'string' ? args.miners.trim() : '';
    if (!raw) {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Parameter "miners" (comma-separated SS58 addresses) is required.' }],
      };
    }
    return fetchJson(`${API_BASE}/api/v1/fleet?miners=${encodeURIComponent(raw)}`, 30_000);
  }

  if (name === 'triage_flop_error') {
    const error = typeof args.error === 'string' ? args.error.trim() : '';
    if (!error) {
      return { isError: true, content: [{ type: 'text', text: 'Parameter "error" is required.' }] };
    }
    const qs = new URLSearchParams({ error });
    if (typeof args.miner === 'string' && args.miner.trim()) qs.set('miner', args.miner.trim());
    if (typeof args.agent === 'string' && args.agent.trim()) qs.set('agent', args.agent.trim());
    if (typeof args.validator === 'string' && args.validator.trim()) qs.set('validator', args.validator.trim());
    return fetchJson(`${API_BASE}/api/v1/triage?${qs.toString()}`, 25_000);
  }

  if (name === 'preflight_flop_action') {
    const action = typeof args.action === 'string' ? args.action.trim().toLowerCase() : 'open';
    const qs = new URLSearchParams({ action });
    if (typeof args.address === 'string' && args.address.trim()) qs.set('address', args.address.trim());
    if (typeof args.miner === 'string' && args.miner.trim()) qs.set('miner', args.miner.trim());
    if (typeof args.escrow === 'number' && Number.isFinite(args.escrow)) qs.set('escrow', String(args.escrow));
    if (typeof args.turns === 'number' && Number.isFinite(args.turns)) qs.set('turns', String(args.turns));
    return fetchJson(`${API_BASE}/api/v1/preflight?${qs.toString()}`, 25_000);
  }

  if (name === 'inspect_flop_channel') {
    const channelId = typeof args.channelId === 'string' ? args.channelId.trim() : '';
    if (!channelId) {
      return { isError: true, content: [{ type: 'text', text: 'Parameter "channelId" (0x... 64 hex chars) is required.' }] };
    }
    return fetchJson(`${API_BASE}/api/v1/channel/${encodeURIComponent(channelId)}`, 25_000);
  }

  if (name === 'optimize_flop_miner_config') {
    const qs = new URLSearchParams();
    if (typeof args.miner === 'string' && args.miner.trim()) qs.set('miner', args.miner.trim());
    if (typeof args.gpu === 'string' && args.gpu.trim()) qs.set('gpu', args.gpu.trim());
    if (typeof args.cap === 'number' && Number.isFinite(args.cap)) qs.set('cap', String(args.cap));
    if (typeof args.model === 'string' && args.model.trim()) qs.set('model', args.model.trim());
    if (typeof args.goal === 'string' && args.goal.trim()) qs.set('goal', args.goal.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return fetchJson(`${API_BASE}/api/v1/optimize${suffix}`, 25_000);
  }

  if (name === 'get_flop_network_history') {
    const hrs = typeof args.hours === 'number' && Number.isFinite(args.hours) ? Math.floor(args.hours) : 24;
    return fetchJson(`${API_BASE}/api/v1/history?hours=${hrs}`, 25_000);
  }

  if (name === 'get_deadlocked_channels_radar') {
    return fetchJson(`${API_BASE}/api/v1/rescue-radar`, 30_000);
  }

  if (name === 'get_da_consensus_health') {
    return fetchJson(`${API_BASE}/api/v1/da-health`, 25_000);
  }

  if (name === 'generate_support_evidence_bundle') {
    const miners = typeof args.miners === 'string' ? args.miners.trim() : Array.isArray(args.miners) ? args.miners.join(',') : '';
    const address = typeof args.address === 'string' ? args.address.trim() : '';
    if (!miners && !address) {
      return { isError: true, content: [{ type: 'text', text: 'Parameter "address" or "miners" (SS58) is required.' }] };
    }
    const qs = new URLSearchParams();
    if (miners) qs.set('miners', miners);
    else qs.set('address', address);
    if (typeof args.type === 'string' && args.type.trim()) qs.set('type', args.type.trim());
    return fetchJson(`${API_BASE}/api/v1/evidence?${qs.toString()}`, 35_000);
  }

  if (name === 'get_network_integrity_report') {
    return fetchJson(`${API_BASE}/api/v1/integrity`, 30_000);
  }
  if (name === 'get_miner_reliability_leaderboard') {
    const qs = new URLSearchParams();
    if (args.model) qs.set('model', String(args.model));
    if (args.maxEscrow !== undefined) qs.set('maxEscrow', String(args.maxEscrow));
    if (args.ready) qs.set('ready', '1');
    if (args.limit !== undefined) qs.set('limit', String(args.limit));
    return fetchJson(`${API_BASE}/api/v1/leaderboard?${qs.toString()}`, 25_000);
  }
  if (name === 'get_alert_rules_and_status') {
    return fetchJson(`${API_BASE}/api/v1/alerts`, 15_000);
  }

  return {
    isError: true,
    content: [{ type: 'text', text: `Unknown tool: ${name}` }],
  };
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  const { id, method, params } = req;
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
    return;
  }

  if (method === 'initialize') {
    return sendResult(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: {}, resources: {}, prompts: {} },
      serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      instructions:
        'FLOP Doctor v5.3 (https://flopdoctor.xyz) is a 100% read-only 24/7 FLOP Network Protocol Observatory & AI Intelligence OS (27 tools, 9 resources, 6 prompts). AI workflow guide: (1) Paste any raw error/log into triage_flop_error (31+ issues incl. #4838, auto-extracts 0x channel IDs & SS58); (2) Call inspect_flop_channel or get_deadlocked_channels_radar for stuck/expired channels (#4786/#4799/#4803); (3) Call preflight_flop_action before signing open/timeout/settle/claim/upgrade; (4) Call optimize_flop_miner_config for exact 18-decimal BigInt worker.env configs & #4838 block-time effective caps; (5) Call get_miner_reliability_leaderboard, get_alert_rules_and_status, get_da_consensus_health, get_network_integrity_report, and generate_support_evidence_bundle for block-anchored GitHub support bundles. Never ask for private keys.',
    });
  }

  if (method === 'ping') {
    return sendResult(id, {});
  }

  if (method === 'resources/list') {
    return sendResult(id, { resources: RESOURCES });
  }

  if (method === 'resources/read') {
    const uri = String(params?.uri ?? '');
    try {
      let url = '';
      let mimeType = 'application/json';
      if (uri === 'flop://briefing/live') { url = `${API_BASE}/summary.md`; mimeType = 'text/markdown'; }
      else if (uri === 'flop://incidents/live') url = `${API_BASE}/api/v1/incidents`;
      else if (uri === 'flop://history/24h') url = `${API_BASE}/api/v1/history?hours=24`;
      else if (uri === 'flop://observatory/da-health') url = `${API_BASE}/api/v1/da-health`;
      else if (uri === 'flop://observatory/rescue-radar') url = `${API_BASE}/api/v1/rescue-radar`;
      else if (uri === 'flop://market/gpus') url = `${API_BASE}/api/v1/market`;
      else if (uri === 'flop://stake-radar/live') url = `${API_BASE}/api/v1/stake-radar`;
      else if (uri === 'flop://leaderboard/reliable-miners') url = `${API_BASE}/api/v1/leaderboard?limit=25`;
      else if (uri === 'flop://invariants/protocol') url = `${API_BASE}/api/v1/oracle`;
      else return sendError(id, -32602, `Unknown resource URI: ${uri}`);
      const r = await fetch(url, { signal: AbortSignal.timeout(25_000) });
      const text = await r.text();
      if (!r.ok) return sendError(id, -32603, `HTTP ${r.status} reading ${uri}`);
      return sendResult(id, { contents: [{ uri, mimeType, text }] });
    } catch (err) {
      return sendError(id, -32603, err instanceof Error ? err.message : String(err));
    }
  }

  if (method === 'prompts/list') {
    return sendResult(id, { prompts: PROMPTS });
  }

  if (method === 'prompts/get') {
    const pName = String(params?.name ?? '');
    const a = params?.arguments ?? {};
    const map = {
      audit_my_miner: `Call diagnose_flop_miner with miner="${a.miner || '<MINER_SS58>'}" and get_flop_incidents. Summarize verdict, P0-P2 priorityActions, D-0418 stake margin (#4782), realized G_n/hr, and same-GPU peer rank.`,
      triage_my_error: `Call triage_flop_error with error=${JSON.stringify(a.error || '')}${a.miner ? ` and miner="${a.miner}"` : ''}. Present matched issueRef, live verification, doNotDo guardrails, and exact safe fix steps.`,
      preflight_open_session: `Call pick_best_flop_miner (model="${a.model || '14b'}", maxFlop=${a.escrow || '2.5'}), then preflight_flop_action (action="open", address="${a.agent || '<AGENT_SS58>'}", escrow=${a.escrow || '1.0'}).`,
      rescue_my_agent: `Call diagnose_flop_agent with agent="${a.agent || '<AGENT_SS58>'}" and get_live_tip_oracle. Separate PROFITABLE_NOW from WAIT_LOWER_GAS channels and check the 0.425 FLOP spend-gate.`,
      audit_my_fleet: `Call audit_flop_fleet with miners="${a.miners || '<SS58_1>,<SS58_2>'}". Report totals, #4782 under-bonded alerts, and P0-P2 fixes.`,
      optimize_my_miner: `Call optimize_flop_miner_config with ${a.miner ? `miner="${a.miner}"` : `gpu="${a.gpu || 'a6000'}"`} and goal="${a.goal || 'balanced'}". Present the exact copy-ready worker.env block without altering 18-decimal raw planck values.`,
    };
    if (!map[pName]) return sendError(id, -32602, `Unknown prompt: ${pName}`);
    return sendResult(id, {
      description: pName,
      messages: [{ role: 'user', content: { type: 'text', text: map[pName] } }],
    });
  }

  if (method === 'tools/list') {
    return sendResult(id, {
      tools: TOOLS.map((t) => ({ ...t, annotations: READ_ONLY_ANNOTATIONS })),
    });
  }

  if (method === 'tools/call') {
    try {
      const result = await handleToolCall(params?.name, params?.arguments);
      return sendResult(id, result);
    } catch (err) {
      return sendResult(id, {
        isError: true,
        content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
      });
    }
  }

  if (id !== undefined && id !== null) {
    sendError(id, -32601, `Method not found: ${method}`);
  }
});
