#!/usr/bin/env node
/**
 * flop-miner-doctor MCP Server (v2.7.0) — Zero-dependency stdio Model Context Protocol server.
 *
 * Exposes read-only FLOP Network Testnet miner & agent diagnostics tools to Claude Code,
 * Cursor, Antigravity, OpenClaw, and any MCP-compatible AI agent:
 *   - get_flop_testnet_status
 *   - diagnose_flop_miner
 *   - diagnose_flop_agent
 *   - get_healthy_flop_miners
 *   - get_flop_upgrade_runbook
 *
 * Zero external dependencies — runs on plain Node.js 18+.
 */

import { createInterface } from 'node:readline';

const SERVER_NAME = 'flop-miner-doctor';
const SERVER_VERSION = '2.7.0';
const PROTOCOL_VERSION = '2024-11-05';
const API_BASE = (process.env.FLOP_DOCTOR_API_BASE || 'https://flop-miner-doctor.vercel.app').replace(/\/+$/, '');

const TOOLS = [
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
      'Run live read-only on-chain and optional public HTTPS /session/offer diagnostics for a FLOP Network Testnet miner SS58 address. Checks Runtime 1.14.58 gpu-probe-v1 measured TFLOP/s & effective cap vs. legacy retained lease, recent #4384 failed-settle FLOP gas burn scan, live MinerBlockReward period cooperative G_n credit, rank, settled vouchers & estimated payout, per-slot snapshotCap, expired zombie reservation slots needing timeout(), operating-fee cushion under current gas multiplier, and silent readiness deadlocks.',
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

async function handleToolCall(name, args = {}) {
  if (name === 'get_flop_testnet_status') {
    const r = await fetch(`${API_BASE}/api/network`, { signal: AbortSignal.timeout(15_000) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      return {
        isError: true,
        content: [{ type: 'text', text: data?.error || `HTTP ${r.status} fetching Testnet status.` }],
      };
    }
    return {
      content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    };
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
          text: JSON.stringify(
            {
              shareableUrl: `${API_BASE}/?${qs.toString()}`,
              ...data,
            },
            null,
            2
          ),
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
          text: JSON.stringify(
            {
              shareableUrl: `${API_BASE}/?${shareQs.toString()}`,
              ...data,
            },
            null,
            2
          ),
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
    const r = await fetch(`${API_BASE}/api/upgrade`, { signal: AbortSignal.timeout(15_000) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      return {
        isError: true,
        content: [{ type: 'text', text: data?.error || `HTTP ${r.status} fetching upgrade runbook.` }],
      };
    }
    return {
      content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    };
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
      capabilities: { tools: {} },
      serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
    });
  }

  if (method === 'ping') {
    return sendResult(id, {});
  }

  if (method === 'tools/list') {
    return sendResult(id, { tools: TOOLS });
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
