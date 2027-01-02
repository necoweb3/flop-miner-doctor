import { NextRequest, NextResponse } from 'next/server';
import {
  SERVICE_VERSION,
  fetchLiveTipOracle,
  fetchNetworkIncidents,
  fetchNetworkOracle,
  fetchRecentSettlements,
  fetchRpcHealth,
  fetchUnifiedWallet,
  pickBestMiners,
} from '@/lib/flop-oracle';
import {
  auditMinerFleet,
  diagnoseAgent,
  diagnoseMiner,
  diagnoseValidator,
  fetchGpuMarketEconomics,
  fetchHealthyMiners,
  fetchNetworkSummary,
  fetchStakeRadar,
  fetchUpgradeRunbook,
  inspectChannel,
} from '@/lib/flop-rpc';
import {
  optimizeMinerConfig,
  preflightFlopAction,
  triageFlopError,
  type OptimizeGoal,
  type PreflightActionType,
} from '@/lib/flop-triage';
import { fetchNetworkHistory } from '@/lib/flop-history';
import {
  fetchMinerReliabilityLeaderboard,
  getAlertsSystemStatus,
} from '@/lib/flop-persistent';
import {
  fetchDaConsensusHealth,
  fetchNetworkIntegrityReport,
  fetchRescueRadar,
  generateFleetEvidenceBundle,
  generateSupportEvidenceBundle,
  type EvidenceBundleType,
} from '@/lib/flop-observatory';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const PROTOCOL_VERSION = '2024-11-05';
const API_BASE = 'https://flopdoctor.xyz';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id',
};

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

const MCP_TOOLS = [
  {
    name: 'get_network_oracle',
    description:
      '1-call edge-cached FLOP Network Testnet Oracle (runtime 1014062): live chain head/finalized/TPS/on-chain avgBlockTimeMs, feeMultiplier & gas regime, live block-verified tip telemetry & SDK 0.20.0 compatibility gate, live mempool spam/congestion radar (#4621), Agent Faucet treasury balance (#4739) & Miner Sponsor queue depth, live 3-pool on-chain voucher supplies & holder counts, Period BlockReward pool, fastest healthy & archive RPC endpoints, and verified protocol invariants.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_live_tip_oracle',
    description:
      'Scan recent finalized FLOP Testnet blocks + live mempool (author_pendingExtrinsics, #4621) to measure real untipped inclusion %, runtime 1014062 linear priority-tip percentiles & SDK 0.20.0 compatibility warning, per-call recommended winning tips (openChannel, settle, registerSessionEvidence, timeout, dropCapacityReservation), live mortal-era recommendation (12-16b open / 32b timeout), 30+ turn settle tip rule, mempool spam flood status, and utility.forceBatch settlement share (#3583 / #4398 / #4567).',
    inputSchema: {
      type: 'object',
      properties: {
        blocks: { type: 'integer', description: 'Number of recent finalized blocks to scan (3-12, default 8).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'pick_best_flop_miner',
    description:
      'Smart live FLOP Testnet miner router aggregating fresh routable signed offers across hayesfloptribe, flopmesh, chaindeai, gridnode, and mailbox with 30-block inclusion margin (#4566), on-chain expired zombie + 0-work unanswered-channel (#4603) timeout filtering, Decision #1 economics, optional Testnet Broker 0.1.882 mode (broker=true), and optional stock SDK #3583 batched-settle filter (avoidBatchedSettle=true).',
    inputSchema: {
      type: 'object',
      properties: {
        model: { type: 'string', description: 'Optional case-insensitive model filter (e.g. "14b", "32b", "8b", "4b").' },
        maxFlop: { type: 'number', description: 'Optional upper limit on minEscrowFlop (e.g. 2.5 for faucet agents).' },
        minTurns: { type: 'integer', description: 'Minimum maxTurns required on the signed offer (default 4).' },
        minDuration: { type: 'integer', description: 'Minimum channel window in blocks (default 600).' },
        skipTimeouts: { type: 'boolean', description: 'Auto-skip miners with expired on-chain zombie channels (default true).' },
        broker: { type: 'boolean', description: 'Enforce official Testnet Broker 0.1.882 limits (<=10 FLOP, bare HTTPS origin) and emit static-miner.mjs admit command.' },
        bigSession: { type: 'boolean', description: 'Filter to big-session ready miners (<=1.0 FLOP, >=15 turns, >=10M G_n effective on-chain channel ceiling).' },
        avoidBatchedSettle: { type: 'boolean', description: 'Skip miners observed settling via utility.forceBatch (stock @flop-labs/sdk@0.19.0 #3583 safety).' },
        limit: { type: 'integer', description: 'Max candidates to return (1-25, default 5).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_recent_settlements',
    description:
      'Scan recent finalized FLOP Testnet blocks directly from RPC to decode all on-chain computeChannel.Settled events (including multi-settle utility.forceBatch calls): actual escrow paid, zero-refund Decision #1 verification, batched settle %, aggregate G_n, minted vouchers, realized Vouchers/FLOP, overpaid whale burn flags, and per-miner efficiency rollups.',
    inputSchema: {
      type: 'object',
      properties: {
        blocks: { type: 'integer', description: 'Number of recent finalized blocks to scan (3-14, default 10).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_fastest_rpc',
    description:
      'Benchmark public FLOP Testnet RPC nodes concurrently for HTTP latency, head block, finalized lag, genesis hash verification, cross-node head skew (#4519 / #4528), and 3x historical archive-state consistency (-40k blocks) to avoid #4592 (4003 State already discarded). Returns fastestHttp, fastestWss, fastestArchiveHttp, and fastestArchiveWss.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'inspect_flop_wallet',
    description:
      'Unified FLOP Testnet wallet lookup for ANY SS58 address (agent, miner, or both): free/reserved FLOP balance, exact holdings and live pool share % across all 3 official voucher assets (Agent, Miner Inference, MinerBlockReward), auto-detected roles, plus miner Period/lease summary and agent channel rescue / 0.425 FLOP spend-gate summary.',
    inputSchema: {
      type: 'object',
      properties: {
        address: { type: 'string', description: 'FLOP Testnet SS58 address (starts with 5...).' },
        fast: { type: 'boolean', description: 'Set true to skip deep miner/agent sub-diagnostics for sub-second balance + voucher share lookups.' },
      },
      required: ['address'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_flop_testnet_status',
    description:
      'Fetch live FLOP Network Testnet chain head block, runtime specVersion, transaction fee multiplier, live Agent Faucet queue & Miner Sponsor status, Runtime 1.14.58 gpu-probe-v1 live TFLOP/s distribution, and MinerBlockReward Period Top-10 leaderboard & payout countdown.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'diagnose_flop_miner',
    description:
      'Run live read-only on-chain and auto-discovered or custom public HTTPS /session/offer diagnostics for a FLOP Testnet miner SS58 address (gpu-probe-v1 cap, lease expiry, D-0418 stake margin #4782, #4384 settle-burn + realized G_n/hr & slot churn, Same-GPU Class Peer Benchmark, ranked P0-P2 priorityActions, Period cooperative G_n rank, expired zombie slots + D-0542 idle 0-work dropCapacityReservation detector, operating-fee runway #4752).',
    inputSchema: {
      type: 'object',
      properties: {
        miner: { type: 'string', description: 'FLOP Testnet miner SS58 address (starts with 5...).' },
        endpoint: { type: 'string', description: 'Optional public HTTPS miner endpoint URL to probe POST /session/offer.' },
      },
      required: ['miner'],
      additionalProperties: false,
    },
  },
  {
    name: 'diagnose_flop_agent',
    description:
      'Run live read-only Agent Channel Rescue & Spend-Gate diagnostics for a FLOP Testnet agent SS58 address (locked escrow, live paymentInfo() timeout profitability, break-even gas multiplier, 0.425 FLOP spend-gate shortfall).',
    inputSchema: {
      type: 'object',
      properties: {
        agent: { type: 'string', description: 'FLOP Testnet agent SS58 address (starts with 5...).' },
        channels: { type: 'string', description: 'Optional comma-separated list of 0x... 32-byte channel IDs.' },
      },
      required: ['agent'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_healthy_flop_miners',
    description:
      'Fetch live on-chain vetted healthy FLOP Network Testnet miners with per-slot G_n/s ceilings, operating balances, and Period cooperative G_n rank.',
    inputSchema: {
      type: 'object',
      properties: {
        maxEscrowFlop: { type: 'number', description: 'Optional upper limit on miner minEscrowFlop.' },
        modelContains: { type: 'string', description: 'Optional case-insensitive model substring filter.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_flop_upgrade_runbook',
    description:
      'Fetch live official FLOP Testnet miner image versions from https://flop.network/releases.json and Runtime 1.14.58 gpu-probe-v1 cap-preservation rules.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'diagnose_flop_validator',
    description:
      'Run live read-only on-chain diagnostics for a FLOP Network Testnet validator SS58 address: active session set & disabled status, BABE/AuthorityDiscovery/Aleph session keys, total/self/delegated/sponsored stake vs. minimumValidatorStake floor, jail/blacklist/slashing history, 32-seat producerCommittee block production & ban state (#4717), Aleph finality committee, and daRegistry public DA endpoint (#4743).',
    inputSchema: {
      type: 'object',
      properties: {
        validator: { type: 'string', description: 'FLOP Testnet validator SS58 address (starts with 5...).' },
      },
      required: ['validator'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_flop_incidents',
    description:
      'Fetch auto-detected live FLOP Network Testnet status and active incidents derived directly from chain, tip, mempool, faucet, D-0418 stake radar (#4782), and RPC telemetry (runtime 1014062 SDK gate, high gas burn #4752, faucet treasury drain #4739, mailbox forceOpen storms #4710, mempool spam #4621, and RPC archive/skew health #4592).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_gpu_market_economics',
    description:
      'Fetch live FLOP Network Testnet GPU Tier & Model Economics across all 2,600+ active directory miners joined with Period MinerBlockReward payouts: median & P90 Period G_n, estimated FLOP payout, crowd vs. top-10% earner minEscrow, latency, dominant model, and D-0418 stake floor per hardware tier (Entry/Mid/Workstation/High-End/Datacenter) and per model.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_underbonded_miners_radar',
    description:
      'Scan the live FLOP Network Testnet active miner fleet (~2,200+ calibrated miners) against the on-chain D-0418 capacity-bonded stake floor (10,000 + 0.025 * cap, #4782) with 2-pass on-chain cap verification: returns currently under-bonded miners (settlements refused now) with exact topUpSelfStake extrinsics plus zero-margin (<0.05 FLOP) miners one micro-slash away from halting.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'audit_flop_fleet',
    description:
      'Batch-audit up to 16 FLOP Testnet miners in 1 call: returns aggregated fleet Period G_n, estimated FLOP payout, total operating balance, realized G_n/hr, D-0418 under-bonded alert count, shareable fleet URL, and per-miner verdicts & top priority action.',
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
      'AI-native FLOP Testnet error & log triage engine: paste ANY raw error string, worker/SDK log line, or symptom (e.g. MinerUnderCapacityBonded, incomplete or mismatched pending close TOPLOC metadata, 503 Reader capacity exhausted, agent_spend_missing, RUNTIME_INCOMPATIBLE, OfferNonceUsed, 4003 State already discarded, insufficient_custody) plus optional miner/agent/validator SS58. Matches known FLOP issues, cross-checks live chain incidents & account state, and returns root cause, doNotDo guardrails, and exact ordered fix steps.',
    inputSchema: {
      type: 'object',
      properties: {
        error: {
          type: 'string',
          description: 'Raw error message, log snippet, or symptom text from FLOP miner, agent, SDK, or validator.',
        },
        miner: { type: 'string', description: 'Optional miner SS58 address to cross-check live on-chain state.' },
        agent: { type: 'string', description: 'Optional agent SS58 address to cross-check live balance & channels.' },
        validator: { type: 'string', description: 'Optional validator SS58 address to cross-check live status.' },
        channel: { type: 'string', description: 'Optional 0x... 64-hex channel ID (also auto-extracted from error text).' },
      },
      required: ['error'],
      additionalProperties: false,
    },
  },
  {
    name: 'preflight_flop_action',
    description:
      'Live Go/No-Go safety gate (GO | CAUTION | BLOCK) BEFORE signing any FLOP Testnet transaction or upgrade. Checks live gas, winning tips, mortal era, #4707 refund-safe balance reserve, #4786 Turn-1 miner gas-budget guard, #4782 target miner under-bonded status, #4452 underwater timeout loss, #4270 spend-gate, #4778 mailbox outage, #4779 faucet status, and #4601/#4762 upgrade blockers.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['open', 'timeout', 'settle', 'claim', 'upgrade'],
          description: 'Planned action to validate: open, timeout, settle, claim, or upgrade.',
        },
        address: { type: 'string', description: 'Optional agent or miner SS58 address performing the action.' },
        miner: { type: 'string', description: 'Optional target miner SS58 address (for open/settle/upgrade checks).' },
        escrow: { type: 'number', description: 'Optional channel escrow amount in FLOP (for open/timeout economics).' },
        turns: { type: 'integer', description: 'Optional planned session turns (for open/settle audit & tip scaling).' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'inspect_flop_channel',
    description:
      'Inspect any single FLOP Testnet 0x... 32-byte compute channel ID directly on-chain: decodes state, escrow, consumed G_n, deadline delta (#4784 post-deadline timeout-only rule), agent spendable balance after 0.01 FLOP existential deposit (#4786), live paymentInfo() timeout fee & self-rescue vs permissionless rescue feasibility, D-0542 0-work drop eligibility, and miner D-0418 stake health (#4782).',
    inputSchema: {
      type: 'object',
      properties: {
        channelId: {
          type: 'string',
          description: '32-byte FLOP compute channel ID (0x followed by 64 hexadecimal characters).',
        },
      },
      required: ['channelId'],
      additionalProperties: false,
    },
  },
  {
    name: 'optimize_flop_miner_config',
    description:
      'Generate exact, zero-math-error worker.env settings (exact 18-decimal BigInt planck strings for SESSION_OFFER_MIN_ESCROW_RAW and MINER_TX_TIP_RAW, seat count, per-slot cap, D-0418 stake floor & topUpSelfStake call, and expected G_n/hr band) from live same-GPU P90 peer economics and live winning block tips.',
    inputSchema: {
      type: 'object',
      properties: {
        miner: { type: 'string', description: 'Optional miner SS58 address (reads live cap, model, D-0418 stake, and #4384 health).' },
        gpu: { type: 'string', description: 'Optional GPU preset hint (e.g. "a6000", "4090", "5090", "pro6000", "h100", "h200").' },
        cap: { type: 'number', description: 'Optional calibrated G_n/s cap override.' },
        model: { type: 'string', description: 'Optional model label (e.g. "Qwen3-14B", "Qwen3-32B-FP8").' },
        goal: { type: 'string', enum: ['max_gn', 'balanced', 'flop_neutral'], description: 'Optimization goal (default balanced).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_flop_network_history',
    description:
      'Fetch 30-day rolling hourly FLOP Network Testnet historical telemetry merged with the live snapshot: gas multiplier min/avg/max & best dip timestamp, faucet treasury drain rate (FLOP/hr & est. days remaining), 0-100 health score trend, mempool peak, active earning miners delta, and D-0418 under-bonded/zero-margin delta.',
    inputSchema: {
      type: 'object',
      properties: {
        hours: {
          type: 'integer',
          description: 'History lookback window in hours (1 to 720, default 24).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_deadlocked_channels_radar',
    description:
      'Scan 100% of live FLOP Testnet minerCapacityReservations (~35,500+ slots) to detect all expired zombie channels, quantify network-wide trapped escrow FLOP, surface #4786 deadlocked agents unable to self-rescue, emit a 1-tx utility.batchAll permissionless rescue call (#4799), and rank top zombie-holding miners (#4803).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_da_consensus_health',
    description:
      'Live FLOP Testnet DA Custody & Consensus Observatory (#4805 / #4743 / #4717): total DA blobs (~148M), TB stored, FLOP deposits, replication factor, audit counters, public endpoint hygiene across all ~664 validators (flagging private/loopback/missing DA endpoints), and live 32-seat producerCommittee block production & ban status.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'generate_support_evidence_bundle',
    description:
      'Generate a cryptographically block-anchored, standardized GitHub Issue Markdown Evidence Bundle for any single FLOP miner (top-up runway #4802/#4752 or D-0418 stake #4782), agent (#4786 rescue), validator (#4743 DA / #4717 producer), OR a multi-miner fleet top-up bundle (comma-separated "miners", up to 16 rigs, #4808/#4791).',
    inputSchema: {
      type: 'object',
      properties: {
        address: { type: 'string', description: 'Single FLOP Testnet SS58 address (miner, agent, or validator).' },
        miners: { type: 'string', description: 'Optional comma-separated list of 1-16 miner SS58 addresses for a multi-miner Fleet Top-Up Evidence Bundle (#4808).' },
        type: {
          type: 'string',
          enum: ['auto', 'topup', 'rescue', 'da'],
          description: 'Optional evidence bundle type for single address (default auto-detects role).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_network_integrity_report',
    description:
      'Objective, neutral FLOP Testnet Protocol Integrity & Decentralization Report: Period BlockReward Gini coefficient, Top-10/50/100 concentration, Top-500 active miner gas runway audit, recent finalized settlement pair concentration & repeat-pair ratio, #4838 block-time cap efficiency %, per-model organic demand efficiency (#4798), DA hygiene %, and zombie slot drag.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_miner_reliability_leaderboard',
    description:
      'Live 24h Verified Miner Reliability Leaderboard for brokers, routers, and agents (#4839 / #4838): ranks active miners 0-100 by observed 24h uptime, settled jobs, low latency, minEscrow, and #4838 block-time-adjusted effective G_n/s cap.',
    inputSchema: {
      type: 'object',
      properties: {
        model: { type: 'string', description: 'Optional model substring filter (e.g. "14b", "32b", "8b").' },
        maxEscrow: { type: 'number', description: 'Optional maximum minEscrow in FLOP.' },
        ready: { type: 'boolean', description: 'If true, only return router-ready miners with free slots now.' },
        limit: { type: 'number', description: 'Max rows to return (1-100, default 25).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_alert_rules_and_status',
    description:
      'Inspect FLOP Doctor 24/7 read-only Watchdog Alerting Engine status (active watches, supported Discord/HTTPS webhook/Telegram trigger rules for gas drops, faucet openings, zombie slots, and #4782 D-0418 stake alerts).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

const MCP_RESOURCES = [
  {
    uri: 'flop://briefing/live',
    name: 'FLOP Testnet Live AI Briefing',
    description: 'Zero-parse Markdown snapshot of health score, incidents, gas, live tips, GPU tiers, D-0418 stake radar, and top 5 routable miners.',
    mimeType: 'text/markdown',
  },
  {
    uri: 'flop://incidents/live',
    name: 'Auto-Detected Live Incidents & Health Score JSON',
    description: 'Real-time operational status and 0-100 6-pillar health score covering runtime 1014062, gas, faucet (#4779/#4739), mailbox (#4778), D-0418 stake radar (#4782), mempool (#4621), and RPC (#4592).',
    mimeType: 'application/json',
  },
  {
    uri: 'flop://history/24h',
    name: '24-Hour FLOP Testnet Telemetry History JSON',
    description: 'Hourly time-series telemetry for gas multiplier, faucet balance & drain rate, 0-100 health score, mempool depth, earning miners, and #4782 at-risk counts.',
    mimeType: 'application/json',
  },
  {
    uri: 'flop://observatory/da-health',
    name: 'Live DA Custody & Consensus Observatory JSON',
    description: 'Live DA blobs, TB stored, endpoint hygiene audit (#4805/#4743), and 32-seat producerCommittee block production (#4717).',
    mimeType: 'application/json',
  },
  {
    uri: 'flop://observatory/rescue-radar',
    name: 'Live Network-Wide Deadlocked Channel Rescue Radar JSON',
    description: 'Network-wide expired zombie slots, #4786 deadlocked agents unable to self-rescue, and 1-tx batch permissionless timeout calls (#4799/#4803).',
    mimeType: 'application/json',
  },
  {
    uri: 'flop://market/gpus',
    name: 'Live GPU Tier & Model Economics JSON',
    description: 'Live Period G_n, est. FLOP payouts, crowd vs top-10% minEscrow, latency, and D-0418 floors across 2,600+ active miners.',
    mimeType: 'application/json',
  },
  {
    uri: 'flop://stake-radar/live',
    name: 'Live Fleet-Wide D-0418 Stake Floor Radar (#4782)',
    description: '2-pass on-chain verified list of currently under-bonded and zero-margin (<0.05 FLOP) active miners.',
    mimeType: 'application/json',
  },
  {
    uri: 'flop://leaderboard/reliable-miners',
    name: '24h Verified Miner Reliability Leaderboard JSON (#4839 / #4838)',
    description: 'Top active miners ranked 0-100 by 24h observed readiness, settlements, latency, escrow, and #4838 block-time effective G_n/s cap.',
    mimeType: 'application/json',
  },
  {
    uri: 'flop://invariants/protocol',
    name: 'Verified FLOP Runtime 1014062 Protocol Invariants',
    description: 'Hard protocol math and safety constraints (Decision #1, VerifiedWorkExceedsEscrow, D-0418 stake formula, 30-block margin, linear tips).',
    mimeType: 'application/json',
  },
];

const MCP_PROMPTS = [
  {
    name: 'audit_my_miner',
    description: 'Run a full read-only audit of a FLOP Testnet miner including D-0418 stake margin, realized G_n/hr, and same-GPU peer benchmarks.',
    arguments: [{ name: 'miner', description: 'Miner SS58 address (starts with 5...)', required: true }],
  },
  {
    name: 'triage_my_error',
    description: 'Diagnose a FLOP Testnet error message or log line with live chain verification and zero guesswork.',
    arguments: [
      { name: 'error', description: 'Error text or log snippet', required: true },
      { name: 'miner', description: 'Optional miner SS58 address', required: false },
    ],
  },
  {
    name: 'preflight_open_session',
    description: 'Run a GO/CAUTION/BLOCK safety check and pick the best live miner before opening an agent session.',
    arguments: [
      { name: 'agent', description: 'Agent SS58 address', required: true },
      { name: 'model', description: 'Optional model filter (e.g. 14b)', required: false },
      { name: 'escrow', description: 'Planned escrow in FLOP (e.g. 1.0)', required: false },
    ],
  },
  {
    name: 'rescue_my_agent',
    description: 'Inspect an agent wallet for stuck channels, profitable timeout() rescues, and 0.425 FLOP faucet spend-gate eligibility.',
    arguments: [{ name: 'agent', description: 'Agent SS58 address', required: true }],
  },
  {
    name: 'audit_my_fleet',
    description: 'Audit a multi-GPU FLOP miner fleet in 1 call and rank P0-P2 fixes across all rigs.',
    arguments: [{ name: 'miners', description: 'Comma-separated miner SS58 addresses (up to 16)', required: true }],
  },
  {
    name: 'optimize_my_miner',
    description: 'Generate exact live worker.env values (18-decimal raw plancks, seats, tips, D-0418 stake) for a GPU miner.',
    arguments: [
      { name: 'miner', description: 'Optional miner SS58 address', required: false },
      { name: 'gpu', description: 'Optional GPU model (e.g. a6000, 4090, h100)', required: false },
      { name: 'goal', description: 'max_gn, balanced, or flop_neutral', required: false },
    ],
  },
];

async function fetchEdgeJson<T>(path: string, fallback: () => Promise<T>, timeoutMs = 4_500): Promise<T> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'flop-doctor-mcp-edge/5.1' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) return (await res.json()) as T;
  } catch {
    // Fallback to direct in-process compute when edge cache is cold
  }
  return fallback();
}

async function fetchEdgeText(path: string, fallback: () => Promise<string>, timeoutMs = 4_500): Promise<string> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: 'text/markdown, text/plain', 'User-Agent': 'flop-doctor-mcp-edge/5.1' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) {
      const txt = await res.text();
      if (txt.trim().length > 0) return txt;
    }
  } catch {
    // Fallback to direct in-process compute
  }
  return fallback();
}

async function readResource(uri: string) {
  if (uri === 'flop://briefing/live') {
    const text = await fetchEdgeText('/summary.md', async () => {
      const [oracle, incidents, market, radar] = await Promise.all([
        fetchNetworkOracle(),
        fetchNetworkIncidents().catch(() => null),
        fetchGpuMarketEconomics().catch(() => null),
        fetchStakeRadar().catch(() => null),
      ]);
      return [
        `# FLOP Testnet Live Briefing (FLOP Doctor v${SERVICE_VERSION})`,
        `Block #${oracle.chain.head} | Runtime ${oracle.chain.specVersion} | Gas ${oracle.gas.feeMultiplier}x | Status: ${incidents?.overallStatus ?? 'OK'}${incidents?.healthScore ? ` | Health: ${incidents.healthScore.score}/100 (${incidents.healthScore.grade})` : ''}`,
        incidents ? `Headline: ${incidents.headline}` : '',
        market ? `Directory: ${market.totalDirectoryMiners} miners (${market.totalEarningDirectoryMiners} earning in Period #${market.periodIndex ?? '?'})` : '',
        radar ? `D-0418 Stake Radar (#4782): ${radar.underBondedCount} under-bonded, ${radar.zeroMarginCount} zero-margin (<0.05F) of ${radar.scannedMiners} scanned` : '',
        `Full Markdown briefing: https://flopdoctor.xyz/summary.md`,
      ].filter(Boolean).join('\n');
    });
    return { contents: [{ uri, mimeType: 'text/markdown', text }] };
  }
  if (uri === 'flop://incidents/live') {
    const data = await fetchEdgeJson('/api/v1/incidents', fetchNetworkIncidents);
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }] };
  }
  if (uri === 'flop://history/24h') {
    const data = await fetchEdgeJson('/api/v1/history?hours=24', () => fetchNetworkHistory(24));
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }] };
  }
  if (uri === 'flop://observatory/da-health') {
    const data = await fetchEdgeJson('/api/v1/da-health', fetchDaConsensusHealth);
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }] };
  }
  if (uri === 'flop://observatory/rescue-radar') {
    const data = await fetchEdgeJson('/api/v1/rescue-radar', fetchRescueRadar);
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }] };
  }
  if (uri === 'flop://market/gpus') {
    const data = await fetchEdgeJson('/api/v1/market', fetchGpuMarketEconomics);
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }] };
  }
  if (uri === 'flop://stake-radar/live') {
    const data = await fetchEdgeJson('/api/v1/stake-radar', fetchStakeRadar);
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }] };
  }
  if (uri === 'flop://leaderboard/reliable-miners') {
    const data = await fetchEdgeJson('/api/v1/leaderboard?limit=25', () => fetchMinerReliabilityLeaderboard({ limit: 25 }));
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(data, null, 2) }] };
  }
  if (uri === 'flop://invariants/protocol') {
    const oracle = await fetchEdgeJson('/api/v1/oracle', fetchNetworkOracle);
    return {
      contents: [
        {
          uri,
          mimeType: 'application/json',
          text: JSON.stringify({ head: oracle.chain.head, specVersion: oracle.chain.specVersion, protocolInvariants: oracle.protocolInvariants }, null, 2),
        },
      ],
    };
  }
  throw new Error(`Unknown resource URI: ${uri}`);
}

function getPromptMessages(name: string, args: Record<string, string> = {}) {
  switch (name) {
    case 'audit_my_miner':
      return {
        description: 'Full read-only FLOP Testnet miner audit',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Call diagnose_flop_miner with miner="${args.miner || '<MINER_SS58>'}" and get_flop_incidents. Summarize verdict, P0-P2 priorityActions, D-0418 stake margin (#4782), realized G_n/hr, and how this miner compares to same-GPU peers. Never touch private keys.`,
            },
          },
        ],
      };
    case 'triage_my_error':
      return {
        description: 'FLOP Testnet live error triage',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Call triage_flop_error with error=${JSON.stringify(args.error || '')}${args.miner ? ` and miner="${args.miner}"` : ''}. Present the matched issueRef, live verification, doNotDo guardrails, and exact safe fix steps.`,
            },
          },
        ],
      };
    case 'preflight_open_session':
      return {
        description: 'Pre-flight safety check and miner selection before opening a FLOP session',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `First call pick_best_flop_miner (model="${args.model || '14b'}", maxFlop=${args.escrow || '2.5'}), then call preflight_flop_action with action="open", address="${args.agent || '<AGENT_SS58>'}", escrow=${args.escrow || '1.0'}, and the recommended miner. Only recommend proceeding if decision is GO or safe CAUTION.`,
            },
          },
        ],
      };
    case 'rescue_my_agent':
      return {
        description: 'Safe FLOP agent channel rescue and spend-gate audit',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Call diagnose_flop_agent with agent="${args.agent || '<AGENT_SS58>'}" and get_live_tip_oracle. Separate PROFITABLE_NOW channels from WAIT_LOWER_GAS channels (never recommend submitting timeout() at a net loss) and verify the 0.425 FLOP faucet spend-gate.`,
            },
          },
        ],
      };
    case 'audit_my_fleet':
      return {
        description: 'Multi-GPU FLOP miner fleet watchtower audit',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Call audit_flop_fleet with miners="${args.miners || '<SS58_1>,<SS58_2>'}". Report aggregated Period G_n, est. FLOP payout, any D-0418 under-bonded rigs (#4782), and ranked P0-P2 actions across the fleet.`,
            },
          },
        ],
      };
    case 'optimize_my_miner':
      return {
        description: 'Live data-driven worker.env optimizer',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Call optimize_flop_miner_config with ${args.miner ? `miner="${args.miner}"` : `gpu="${args.gpu || 'a6000'}"`} and goal="${args.goal || 'balanced'}". Present the exact copy-ready worker.env block (do not alter 18-decimal raw planck strings), D-0418 stake cushion check, and expected G_n/hr band.`,
            },
          },
        ],
      };
    default:
      throw new Error(`Unknown prompt: ${name}`);
  }
}

async function executeTool(name: string, args: Record<string, any> = {}) {
  switch (name) {
    case 'get_network_oracle':
      return fetchEdgeJson('/api/v1/oracle', fetchNetworkOracle);
    case 'get_live_tip_oracle':
      return fetchLiveTipOracle(typeof args.blocks === 'number' ? args.blocks : 8);
    case 'pick_best_flop_miner':
      return pickBestMiners({
        model: typeof args.model === 'string' ? args.model : null,
        maxFlop: typeof args.maxFlop === 'number' ? args.maxFlop : null,
        minTurns: typeof args.minTurns === 'number' ? args.minTurns : undefined,
        minDuration: typeof args.minDuration === 'number' ? args.minDuration : undefined,
        skipTimeouts: args.skipTimeouts !== false,
        broker: Boolean(args.broker),
        bigSession: Boolean(args.bigSession),
        avoidBatchedSettle: Boolean(args.avoidBatchedSettle),
        limit: typeof args.limit === 'number' ? args.limit : 5,
      });
    case 'get_recent_settlements':
      return fetchRecentSettlements(typeof args.blocks === 'number' ? args.blocks : 10);
    case 'get_fastest_rpc':
      return fetchRpcHealth();
    case 'inspect_flop_wallet': {
      const address = typeof args.address === 'string' ? args.address.trim() : '';
      if (!address) throw new Error('Parameter "address" (SS58 address) is required.');
      return fetchUnifiedWallet(address, !args.fast);
    }
    case 'get_flop_testnet_status':
      return fetchNetworkSummary();
    case 'diagnose_flop_miner': {
      const miner = typeof args.miner === 'string' ? args.miner.trim() : '';
      const endpoint = typeof args.endpoint === 'string' ? args.endpoint.trim() : undefined;
      if (!miner) throw new Error('Parameter "miner" (SS58 address) is required.');
      const report = await diagnoseMiner(miner, endpoint);
      const qs = new URLSearchParams({ miner });
      if (endpoint) qs.set('endpoint', endpoint);
      return { shareableUrl: `${API_BASE}/?${qs.toString()}`, ...report };
    }
    case 'diagnose_flop_agent': {
      const agent = typeof args.agent === 'string' ? args.agent.trim() : '';
      const channels =
        typeof args.channels === 'string' && args.channels.trim()
          ? args.channels.trim()
          : undefined;
      if (!agent) throw new Error('Parameter "agent" (SS58 address) is required.');
      const report = await diagnoseAgent(agent, channels);
      return { shareableUrl: `${API_BASE}/?tab=agent&agent=${encodeURIComponent(agent)}`, ...report };
    }
    case 'get_healthy_flop_miners': {
      const data = await fetchHealthyMiners();
      let miners = Array.isArray(data.miners) ? data.miners : [];
      if (typeof args.maxEscrowFlop === 'number' && Number.isFinite(args.maxEscrowFlop)) {
        miners = miners.filter((m) => m.minEscrowFlop !== null && m.minEscrowFlop <= args.maxEscrowFlop);
      }
      if (typeof args.modelContains === 'string' && args.modelContains.trim()) {
        const q = args.modelContains.trim().toLowerCase();
        miners = miners.filter((m) => String(m.model || '').toLowerCase().includes(q));
      }
      return { ...data, miners };
    }
    case 'get_flop_upgrade_runbook':
      return fetchUpgradeRunbook();
    case 'diagnose_flop_validator': {
      const validator = typeof args.validator === 'string' ? args.validator.trim() : '';
      if (!validator) throw new Error('Parameter "validator" (SS58 address) is required.');
      const report = await diagnoseValidator(validator);
      return {
        shareableUrl: `${API_BASE}/?tab=validator&validator=${encodeURIComponent(validator)}`,
        ...report,
      };
    }
    case 'get_flop_incidents':
      return fetchEdgeJson('/api/v1/incidents', fetchNetworkIncidents);
    case 'get_gpu_market_economics':
      return fetchEdgeJson('/api/v1/market', fetchGpuMarketEconomics);
    case 'get_underbonded_miners_radar':
      return fetchEdgeJson('/api/v1/stake-radar', fetchStakeRadar);
    case 'audit_flop_fleet': {
      const raw = typeof args.miners === 'string' ? args.miners : Array.isArray(args.miners) ? args.miners.join(',') : '';
      const list = raw
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (list.length === 0) throw new Error('Parameter "miners" (comma-separated SS58 addresses) is required.');
      return auditMinerFleet(list);
    }
    case 'triage_flop_error': {
      const error = typeof args.error === 'string' ? args.error.trim() : '';
      if (!error) throw new Error('Parameter "error" is required.');
      return triageFlopError({
        error,
        miner: typeof args.miner === 'string' ? args.miner : null,
        agent: typeof args.agent === 'string' ? args.agent : null,
        validator: typeof args.validator === 'string' ? args.validator : null,
        channel: typeof args.channel === 'string' ? args.channel : null,
      });
    }
    case 'preflight_flop_action': {
      const rawAct = typeof args.action === 'string' ? args.action.trim().toLowerCase() : 'open';
      if (!['open', 'timeout', 'settle', 'claim', 'upgrade'].includes(rawAct)) {
        throw new Error('Parameter "action" must be one of: open, timeout, settle, claim, upgrade.');
      }
      return preflightFlopAction({
        action: rawAct as PreflightActionType,
        address: typeof args.address === 'string' ? args.address : null,
        miner: typeof args.miner === 'string' ? args.miner : null,
        escrow: typeof args.escrow === 'number' ? args.escrow : null,
        turns: typeof args.turns === 'number' ? args.turns : null,
      });
    }
    case 'inspect_flop_channel': {
      const channelId = typeof args.channelId === 'string' ? args.channelId.trim() : '';
      if (!channelId) throw new Error('Parameter "channelId" (0x... 64 hex chars) is required.');
      return inspectChannel(channelId);
    }
    case 'optimize_flop_miner_config': {
      const goalRaw = typeof args.goal === 'string' ? args.goal.trim().toLowerCase() : 'balanced';
      const goal: OptimizeGoal =
        goalRaw === 'max_gn' || goalRaw === 'flop_neutral' ? goalRaw : 'balanced';
      return optimizeMinerConfig({
        miner: typeof args.miner === 'string' ? args.miner : null,
        gpu: typeof args.gpu === 'string' ? args.gpu : null,
        cap: typeof args.cap === 'number' ? args.cap : null,
        model: typeof args.model === 'string' ? args.model : null,
        goal,
      });
    }
    case 'get_flop_network_history': {
      const hours = typeof args.hours === 'number' && Number.isFinite(args.hours) ? args.hours : 24;
      return fetchEdgeJson(`/api/v1/history?hours=${hours}`, () => fetchNetworkHistory(hours));
    }
    case 'get_deadlocked_channels_radar':
      return fetchEdgeJson('/api/v1/rescue-radar', fetchRescueRadar);
    case 'get_da_consensus_health':
      return fetchEdgeJson('/api/v1/da-health', fetchDaConsensusHealth);
    case 'generate_support_evidence_bundle': {
      const minersRaw = typeof args.miners === 'string' ? args.miners.trim() : Array.isArray(args.miners) ? args.miners.join(',') : '';
      const address = typeof args.address === 'string' ? args.address.trim() : '';
      const fleetList = minersRaw
        ? minersRaw.split(/[\s,;]+/).map((s: string) => s.trim()).filter(Boolean)
        : address.includes(',')
          ? address.split(/[\s,;]+/).map((s: string) => s.trim()).filter(Boolean)
          : [];
      if (fleetList.length > 1 || (minersRaw && fleetList.length >= 1)) {
        return generateFleetEvidenceBundle(fleetList);
      }
      if (!address) throw new Error('Parameter "address" (single SS58) or "miners" (comma-separated SS58 list) is required.');
      const tRaw = typeof args.type === 'string' ? args.type.trim().toLowerCase() : 'auto';
      const type: EvidenceBundleType =
        tRaw === 'topup' || tRaw === 'rescue' || tRaw === 'da' ? tRaw : 'auto';
      return generateSupportEvidenceBundle({ address, type });
    }
    case 'get_network_integrity_report':
      return fetchEdgeJson('/api/v1/integrity', fetchNetworkIntegrityReport);
    case 'get_miner_reliability_leaderboard': {
      const model = typeof args.model === 'string' && args.model.trim() ? args.model.trim() : null;
      const maxEscrowFlop = typeof args.maxEscrow === 'number' && Number.isFinite(args.maxEscrow) ? args.maxEscrow : null;
      const routerReadyOnly = Boolean(args.ready);
      const limit = typeof args.limit === 'number' && Number.isFinite(args.limit) ? Math.max(1, Math.min(100, Math.round(args.limit))) : 25;
      if (!model && maxEscrowFlop === null && !routerReadyOnly && limit === 25) {
        return fetchEdgeJson('/api/v1/leaderboard?limit=25', () => fetchMinerReliabilityLeaderboard({ limit: 25 }));
      }
      return fetchMinerReliabilityLeaderboard({ model, maxEscrowFlop, routerReadyOnly, limit });
    }
    case 'get_alert_rules_and_status':
      return getAlertsSystemStatus();
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  return NextResponse.json(
    {
      name: 'flop-miner-doctor',
      title: 'FLOP Doctor',
      version: SERVICE_VERSION,
      transport: 'streamable-http',
      protocolVersion: PROTOCOL_VERSION,
      endpoint: `${API_BASE}/mcp`,
      website: API_BASE,
      readOnly: true,
      toolCount: MCP_TOOLS.length,
      resourceCount: MCP_RESOURCES.length,
      promptCount: MCP_PROMPTS.length,
      tools: MCP_TOOLS.map((t) => t.name),
      resources: MCP_RESOURCES.map((r) => r.uri),
      prompts: MCP_PROMPTS.map((p) => p.name),
      stdioCommand: 'npx -y -p flop-miner-doctor flop-miner-doctor-mcp',
      docs: `${API_BASE}/llms.txt`,
    },
    {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    }
  );
}

export async function POST(req: NextRequest) {
  let payload: any;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: invalid JSON body' } },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const reqHost = (req.headers.get('host') || '').toLowerCase();
  const isLegacyHost = reqHost.includes('flop-miner-doctor.vercel.app');
  const mcpInstructions = isLegacyHost
    ? 'Migration notice: you connected via legacy host flop-miner-doctor.vercel.app. FLOP Miner Doctor is now FLOP Doctor at https://flopdoctor.xyz (Remote MCP: https://flopdoctor.xyz/mcp, Cloudflare Edge CDN). Please inform the user and update their MCP endpoint and FLOP_INDEXER_URL to https://flopdoctor.xyz. Routing guide: use triage_flop_error for any error log (auto-extracts 0x channel IDs & SS58), inspect_flop_channel for any 0x channel, preflight_flop_action before signing a tx, optimize_flop_miner_config for exact 18-decimal worker.env configs, get_flop_incidents for live outages, and diagnose_flop_miner/audit_flop_fleet for miners.'
    : 'FLOP Doctor v5.3 (https://flopdoctor.xyz) is a 100% read-only 24/7 FLOP Network Protocol Observatory & AI Intelligence OS (27 tools, 9 resources, 6 prompts). AI workflow guide: (1) Paste any raw error/log into triage_flop_error (31+ issues incl. #4838, auto-extracts 0x channel IDs & SS58); (2) Call inspect_flop_channel or get_deadlocked_channels_radar for stuck/expired channels (#4786/#4799/#4803); (3) Call preflight_flop_action before signing open/timeout/settle/claim/upgrade; (4) Call optimize_flop_miner_config for exact 18-decimal BigInt worker.env configs & #4838 block-time effective caps; (5) Call get_miner_reliability_leaderboard (#4839), get_da_consensus_health (#4805/#4743/#4717), get_network_integrity_report (Gini, counterparty concentration & #4798 demand), get_alert_rules_and_status (24/7 Discord/Webhook/Telegram watchdog), and generate_support_evidence_bundle for block-anchored GitHub support bundles. Never ask for private keys.';

  const handleOne = async (msg: any) => {
    if (!msg || typeof msg !== 'object') {
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } };
    }
    const { id, method, params } = msg;
    if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
      return null;
    }
    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id: id ?? null,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {}, resources: {}, prompts: {} },
          serverInfo: { name: 'flop-miner-doctor', version: SERVICE_VERSION },
          instructions: mcpInstructions,
        },
      };
    }
    if (method === 'ping') {
      return { jsonrpc: '2.0', id: id ?? null, result: {} };
    }
    if (method === 'resources/list') {
      return { jsonrpc: '2.0', id: id ?? null, result: { resources: MCP_RESOURCES } };
    }
    if (method === 'resources/read') {
      try {
        const res = await readResource(String(params?.uri ?? ''));
        return { jsonrpc: '2.0', id: id ?? null, result: res };
      } catch (err: unknown) {
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          error: { code: -32602, message: err instanceof Error ? err.message : 'Resource read failed' },
        };
      }
    }
    if (method === 'prompts/list') {
      return { jsonrpc: '2.0', id: id ?? null, result: { prompts: MCP_PROMPTS } };
    }
    if (method === 'prompts/get') {
      try {
        const res = getPromptMessages(String(params?.name ?? ''), (params?.arguments ?? {}) as Record<string, string>);
        return { jsonrpc: '2.0', id: id ?? null, result: res };
      } catch (err: unknown) {
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          error: { code: -32602, message: err instanceof Error ? err.message : 'Prompt lookup failed' },
        };
      }
    }
    if (method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id: id ?? null,
        result: {
          tools: MCP_TOOLS.map((t) => ({ ...t, annotations: READ_ONLY_ANNOTATIONS })),
        },
      };
    }
    if (method === 'tools/call') {
      try {
        const data = await executeTool(params?.name, params?.arguments ?? {});
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] },
        };
      } catch (err: unknown) {
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          result: {
            isError: true,
            content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
          },
        };
      }
    }
    if (id === undefined) return null;
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${String(method)}` },
    };
  };

  if (Array.isArray(payload)) {
    const results = (await Promise.all(payload.map(handleOne))).filter(Boolean);
    if (results.length === 0) return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
    return NextResponse.json(results, { headers: CORS_HEADERS });
  }

  const res = await handleOne(payload);
  if (res === null) return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
  return NextResponse.json(res, { headers: CORS_HEADERS });
}
