#!/usr/bin/env node
/**
 * flop-miner-doctor MCP Server (v1.4.0) — Zero-dependency stdio Model Context Protocol server.
 *
 * Exposes read-only FLOP Network Testnet miner diagnostics tools to Claude Code,
 * Cursor, Antigravity, OpenClaw, and any MCP-compatible AI agent:
 *   - get_flop_testnet_status
 *   - diagnose_flop_miner
 *
 * Zero external dependencies — runs on plain Node.js 18+.
 */

import { createInterface } from 'node:readline';

const SERVER_NAME = 'flop-miner-doctor';
const SERVER_VERSION = '1.4.0';
const PROTOCOL_VERSION = '2024-11-05';
const API_BASE = (process.env.FLOP_DOCTOR_API_BASE || 'https://flop-miner-doctor.vercel.app').replace(/\/+$/, '');

const TOOLS = [
  {
    name: 'get_flop_testnet_status',
    description:
      'Fetch live FLOP Network Testnet chain head block, runtime specVersion, transaction fee multiplier, Runtime 1.14.58 gpu-probe-v1 migrated miner count, and live MinerBlockReward period pool, active earning miners, and payout countdown.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'diagnose_flop_miner',
    description:
      'Run live read-only on-chain and optional public HTTPS /session/offer diagnostics for a FLOP Network Testnet miner SS58 address. Checks Runtime 1.14.58 gpu-probe-v1 measured TFLOP/s & effective cap vs. legacy retained lease, live MinerBlockReward period cooperative G_n credit, rank, settled vouchers & estimated payout, per-slot snapshotCap, expired zombie reservation slots needing timeout(), operating-fee cushion under current gas multiplier, and silent readiness deadlocks.',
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
