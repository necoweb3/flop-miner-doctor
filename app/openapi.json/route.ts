import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'flop-miner-doctor FLOP Testnet Oracle, Smart Router & Diagnostics API',
    version: '3.0.0',
    description:
      'Zero-auth, read-only, edge-cached FLOP Network Testnet machine-native infrastructure API for AI agents, trading/farming bots, CLI tools, and miner operators. Includes 1-call Network Oracle, multi-indexer FLOP_INDEXER_URL meta-aggregator (/api/session-offers), smart /api/v1/pick miner router with Decision #1 no-refund & #4401 priority-tip math, live on-chain realized settlement tape (/api/v1/settlements), multi-RPC consensus health (/api/v1/rpc-health), unified 3-pool voucher wallet lookup (/api/v1/wallet/{address}), and deep miner/agent diagnostics.',
    license: { name: 'MIT', url: 'https://github.com/necoweb3/flop-miner-doctor/blob/main/LICENSE' },
    contact: { name: 'necoweb3', url: 'https://github.com/necoweb3/flop-miner-doctor' },
  },
  servers: [{ url: 'https://flop-miner-doctor.vercel.app', description: 'Production Vercel Edge-Cached API' }],
  paths: {
    '/api/v1/oracle': {
      get: {
        operationId: 'getNetworkOracle',
        summary: '1-call FLOP Testnet Network Oracle (gas, #4401 tip, faucet/sponsor queue, 3-pool voucher supplies, Period pool, fastest RPC, protocol invariants)',
        responses: { '200': { description: 'Live FLOP Testnet oracle snapshot (20s cache).' } },
      },
    },
    '/api/v1/pick': {
      get: {
        operationId: 'pickBestMiners',
        summary: 'Smart live FLOP miner picker across 3 signed-offer indexers (flopmesh + chaindeai + gridnode) with Decision #1 no-refund & #4401 tip economics',
        parameters: [
          { name: 'model', in: 'query', schema: { type: 'string' }, description: 'Case-insensitive model filter (e.g. 14b, 32b, 8b, qwen3-14b, deepseek).' },
          { name: 'maxFlop', in: 'query', schema: { type: 'number' }, description: 'Maximum acceptable minEscrowFlop (e.g. 2.5).' },
          { name: 'minTurns', in: 'query', schema: { type: 'integer', default: 4 }, description: 'Minimum maxTurns supported by the signed offer.' },
          { name: 'minDuration', in: 'query', schema: { type: 'integer', default: 600 }, description: 'Minimum channel window in blocks.' },
          { name: 'skipTimeouts', in: 'query', schema: { type: 'boolean', default: true }, description: 'Auto-skip miners with on-chain expired zombie channels (timeout risk). Set false to inspect unfiltered.' },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 5 }, description: 'Max number of ranked picks to return (1-25).' },
        ],
        responses: { '200': { description: 'Ranked live routable miners with signed offers, Decision #1 economics, and ready-to-run CLI commands.' } },
      },
    },
    '/api/session-offers': {
      get: {
        operationId: 'getSessionOffersIndexer',
        summary: 'Drop-in FLOP_INDEXER_URL meta-aggregator combining live routable signed offers from flopmesh, chaindeai, and gridnode',
        parameters: [
          { name: 'modelHash', in: 'query', schema: { type: 'string' }, description: 'Optional 0x... 32-byte modelHash filter.' },
          { name: 'model', in: 'query', schema: { type: 'string' }, description: 'Optional case-insensitive model slug filter.' },
          { name: 'miner', in: 'query', schema: { type: 'string' }, description: 'Optional miner SS58 filter.' },
          { name: 'maxEscrow', in: 'query', schema: { type: 'number' }, description: 'Optional upper cap on minEscrowFlop.' },
          { name: 'routable', in: 'query', schema: { type: 'boolean', default: true }, description: 'Filter out offers without an HTTPS endpoint (#4525).' },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 100 }, description: 'Max offers to return (1-200).' },
        ],
        responses: { '200': { description: 'Canonical FLOP_INDEXER_URL signed-offer list.' } },
      },
    },
    '/api/v1/settlements': {
      get: {
        operationId: 'getRecentSettlements',
        summary: 'Live on-chain realized computeChannel.Settled feed with actual realized Vouchers/FLOP, overpaid whale burn flags, and per-miner efficiency rollups',
        parameters: [
          { name: 'blocks', in: 'query', schema: { type: 'integer', default: 10 }, description: 'Number of recent finalized blocks to scan (3-14).' },
        ],
        responses: { '200': { description: 'Decoded on-chain settlements and realized miner efficiency rollup.' } },
      },
    },
    '/api/v1/rpc-health': {
      get: {
        operationId: 'getRpcHealth',
        summary: 'Multi-RPC latency, head skew, finality lag, and genesis hash consensus check returning fastestHttp and fastestWss',
        responses: { '200': { description: 'Live FLOP Testnet RPC consensus health report (15s cache).' } },
      },
    },
    '/api/v1/wallet/{address}': {
      get: {
        operationId: 'inspectWallet',
        summary: 'Unified FLOP Testnet wallet lookup: balance, live share % across all 3 official voucher pools (Agent, Miner Inference, MinerBlockReward), and auto-detected miner/agent summaries',
        parameters: [
          { name: 'address', in: 'path', required: true, schema: { type: 'string' }, description: 'FLOP Testnet SS58 address.' },
          { name: 'fast', in: 'query', schema: { type: 'boolean', default: false }, description: 'Set fast=1 to skip deep miner/agent sub-diagnostics for sub-second bot lookups.' },
        ],
        responses: { '200': { description: 'Unified wallet report.' }, '400': { description: 'Invalid SS58 address.' } },
      },
    },
    '/api/diagnose': {
      get: {
        operationId: 'diagnoseMiner',
        summary: 'Deep FLOP Testnet miner diagnostics (#4384 burn, gpu-probe-v1 cap, lease expiry, zombie slots, Period rank, public /session/offer)',
        parameters: [
          { name: 'miner', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'endpoint', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Full MinerDiagnosticReport.' } },
      },
    },
    '/api/agent': {
      get: {
        operationId: 'diagnoseAgent',
        summary: 'Agent channel rescue & 0.425 FLOP spend-gate audit with live paymentInfo() timeout profitability',
        parameters: [
          { name: 'agent', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'channels', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Full AgentDiagnosticReport.' } },
      },
    },
    '/api/miners': {
      get: {
        operationId: 'getHealthyMiners',
        summary: 'Top 20 on-chain vetted healthy FLOP miners with per-slot G_n/s ceilings and Period rank',
        responses: { '200': { description: 'HealthyMinersResponse.' } },
      },
    },
    '/api/network': {
      get: {
        operationId: 'getNetworkSummary',
        summary: 'FLOP Testnet status summary (block head, gas multiplier, gpu-probe-v1 histogram, Period Top-10)',
        responses: { '200': { description: 'Network summary.' } },
      },
    },
    '/api/upgrade': {
      get: {
        operationId: 'getUpgradeRunbook',
        summary: 'Live official FLOP Testnet release manifest and gpu-probe-v1 upgrade rules',
        responses: { '200': { description: 'UpgradeRunbook.' } },
      },
    },
  },
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  return NextResponse.json(OPENAPI_SPEC, {
    headers: {
      ...CORS_HEADERS,
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
