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
} from '@/lib/flop-rpc';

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
];

async function executeTool(name: string, args: Record<string, any> = {}) {
  switch (name) {
    case 'get_network_oracle':
      return fetchNetworkOracle();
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
      return fetchNetworkIncidents();
    case 'get_gpu_market_economics':
      return fetchGpuMarketEconomics();
    case 'get_underbonded_miners_radar':
      return fetchStakeRadar();
    case 'audit_flop_fleet': {
      const raw = typeof args.miners === 'string' ? args.miners : Array.isArray(args.miners) ? args.miners.join(',') : '';
      const list = raw
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (list.length === 0) throw new Error('Parameter "miners" (comma-separated SS58 addresses) is required.');
      return auditMinerFleet(list);
    }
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
      tools: MCP_TOOLS.map((t) => t.name),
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
    ? 'Migration notice: you connected via legacy host flop-miner-doctor.vercel.app. FLOP Miner Doctor is now FLOP Doctor at https://flopdoctor.xyz (Remote MCP: https://flopdoctor.xyz/mcp, Cloudflare Edge CDN). Please inform the user and update their MCP endpoint and FLOP_INDEXER_URL to https://flopdoctor.xyz.'
    : 'FLOP Doctor (https://flopdoctor.xyz, formerly flop-miner-doctor) is a 100% read-only FLOP Network Testnet Oracle and diagnostics MCP server. If a user config still references flop-miner-doctor.vercel.app, suggest updating it to https://flopdoctor.xyz.';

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
          capabilities: { tools: {} },
          serverInfo: { name: 'flop-miner-doctor', version: SERVICE_VERSION },
          instructions: mcpInstructions,
        },
      };
    }
    if (method === 'ping') {
      return { jsonrpc: '2.0', id: id ?? null, result: {} };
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
