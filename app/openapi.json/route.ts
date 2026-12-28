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
    title: 'flop-miner-doctor FLOP Testnet Oracle, Live Tip Oracle, Smart Router & Diagnostics API',
    version: '3.3.0',
    description:
      'Zero-auth, read-only, edge-cached FLOP Network Testnet machine-native infrastructure API for AI agents, trading/farming bots, Testnet brokers, CLI tools, and miner operators. Includes 1-call Network Oracle, zero-parse Markdown AI Briefing (/summary.md), Live Block Tip & Inclusion Oracle (/api/v1/tips), 4-source 2-page FLOP_INDEXER_URL meta-aggregator (/api/session-offers with full Testnet Broker pagination + 30-block margin #4566), smart /api/v1/pick miner router with Decision #1 & broker/SDK filters, live on-chain realized settlement tape (/api/v1/settlements with multi-settle utility.forceBatch decoding), multi-RPC consensus & -40k block archive-state health (/api/v1/rpc-health, #4592), unified 3-pool voucher wallet lookup (/api/v1/wallet/{address}), remote Streamable HTTP MCP (/mcp), and deep miner/agent diagnostics.',
    license: { name: 'MIT', url: 'https://github.com/necoweb3/flop-miner-doctor/blob/main/LICENSE' },
    contact: { name: 'necoweb3', url: 'https://github.com/necoweb3/flop-miner-doctor' },
  },
  servers: [{ url: 'https://flop-miner-doctor.vercel.app', description: 'Production Vercel Edge-Cached API' }],
  paths: {
    '/summary.md': {
      get: {
        operationId: 'getMarkdownSummary',
        summary: 'Zero-parse Markdown AI briefing combining live chain, gas, finalized-block tips, archive RPC health (#4592), faucet/sponsor queue, 3-pool vouchers, and top 5 routable miner picks',
        responses: { '200': { description: 'Markdown live FLOP Testnet briefing (20s cache).' } },
      },
    },
    '/api/v1/oracle': {
      get: {
        operationId: 'getNetworkOracle',
        summary: '1-call FLOP Testnet Network Oracle (gas, live tip telemetry, faucet/sponsor queue, 3-pool voucher supplies, Period pool, fastest RPC, protocol invariants)',
        responses: { '200': { description: 'Live FLOP Testnet oracle snapshot (20s cache).' } },
      },
    },
    '/api/v1/tips': {
      get: {
        operationId: 'getLiveTipOracle',
        summary: 'Live finalized-block Tip & Inclusion Oracle: untipped inclusion %, global tip percentiles (p10/p50/p90), per-call recommended tips (openChannel, settle, registerEvidence, timeout, dropCapacityReservation), dynamic mortal-era advice (16/32/64 blks #4401), 30+ turn settle tip scaling, and utility.forceBatch settle %',
        parameters: [
          { name: 'blocks', in: 'query', schema: { type: 'integer', default: 8 }, description: 'Number of recent finalized blocks to scan (3-12).' },
        ],
        responses: { '200': { description: 'Live block-verified priority tip and inclusion report (20s cache).' } },
      },
    },
    '/api/v1/pick': {
      get: {
        operationId: 'pickBestMiners',
        summary: 'Smart live FLOP miner router across 4 signed-offer indexers (hayesfloptribe + flopmesh + chaindeai + gridnode) with 30-block margin, Decision #1 math, zombie-slot timeout skipping, broker mode, and stock SDK #3583 filter',
        parameters: [
          { name: 'model', in: 'query', schema: { type: 'string' }, description: 'Case-insensitive model filter (e.g. 14b, 32b, 8b, 4b).' },
          { name: 'maxFlop', in: 'query', schema: { type: 'number' }, description: 'Maximum acceptable minEscrowFlop (e.g. 2.5).' },
          { name: 'minTurns', in: 'query', schema: { type: 'integer', default: 4 }, description: 'Minimum maxTurns supported by the signed offer.' },
          { name: 'minDuration', in: 'query', schema: { type: 'integer', default: 600 }, description: 'Minimum channel window in blocks.' },
          { name: 'skipTimeouts', in: 'query', schema: { type: 'boolean', default: true }, description: 'Auto-skip miners with expired on-chain zombie channels.' },
          { name: 'broker', in: 'query', schema: { type: 'boolean', default: false }, description: 'Enforce official Testnet Broker 0.1.882 constraints (<=10 FLOP, bare HTTPS origin) and emit static-miner.mjs admit command.' },
          { name: 'avoidBatchedSettle', in: 'query', schema: { type: 'boolean', default: false }, description: 'Skip miners observed settling inside utility.forceBatch (stock @flop-labs/sdk@0.19.0 #3583 safety).' },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'cmd', 'broker-sh'], default: 'json' }, description: 'Return JSON or a 1-line runnable shell command (zero jq required).' },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 5 }, description: 'Max number of ranked picks to return (1-25).' },
        ],
        responses: { '200': { description: 'Ranked live routable miners with signed offers, Decision #1 economics, and ready-to-run CLI & broker admit commands.' } },
      },
    },
    '/api/session-offers': {
      get: {
        operationId: 'getSessionOffersIndexer',
        summary: 'Drop-in FLOP_INDEXER_URL meta-aggregator (SDK & Broker 0.1.882 pagination compatible) combining 350+ live routable signed offers across hayesfloptribe, flopmesh, chaindeai, and gridnode with 30-block expiry margin (#4566)',
        parameters: [
          { name: 'modelHash', in: 'query', schema: { type: 'string' }, description: 'Optional 0x... 32-byte modelHash filter.' },
          { name: 'model', in: 'query', schema: { type: 'string' }, description: 'Optional 0x... modelHash or case-insensitive model slug filter.' },
          { name: 'miner', in: 'query', schema: { type: 'string' }, description: 'Optional miner SS58 filter.' },
          { name: 'precision', in: 'query', schema: { type: 'integer' }, description: 'Optional numeric model precision filter (0-5).' },
          { name: 'minExpiry', in: 'query', schema: { type: 'integer' }, description: 'Minimum offer expiry block number.' },
          { name: 'maxEscrow', in: 'query', schema: { type: 'number' }, description: 'Optional upper cap on minEscrowFlop.' },
          { name: 'routable', in: 'query', schema: { type: 'boolean', default: true }, description: 'Filter out offers without an HTTPS endpoint (#4525).' },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 100 }, description: 'Max offers per page (1-200).' },
          { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 }, description: 'Pagination offset.' },
        ],
        responses: { '200': { description: 'Canonical FLOP_INDEXER_URL signed-offer list with pagination object.' } },
      },
    },
    '/api/v1/settlements': {
      get: {
        operationId: 'getRecentSettlements',
        summary: 'Live on-chain realized computeChannel.Settled feed (including multi-settle utility.forceBatch decoding) with realized Vouchers/FLOP, batched settle %, overpaid whale burn flags, and per-miner efficiency rollups',
        parameters: [
          { name: 'blocks', in: 'query', schema: { type: 'integer', default: 10 }, description: 'Number of recent finalized blocks to scan (3-14).' },
        ],
        responses: { '200': { description: 'Decoded on-chain settlements and realized miner efficiency rollup.' } },
      },
    },
    '/api/v1/rpc-health': {
      get: {
        operationId: 'getRpcHealth',
        summary: 'Multi-RPC latency, head skew, finality lag, genesis hash consensus, and 3x historical archive-state probe (-40k blocks, #4592) returning fastestHttp, fastestWss, and fastestArchiveWss',
        responses: { '200': { description: 'Live FLOP Testnet RPC consensus and archive-state health report (15s cache).' } },
      },
    },
    '/api/v1/wallet/{address}': {
      get: {
        operationId: 'inspectWallet',
        summary: 'Unified FLOP Testnet wallet lookup: balance, live share % across all 3 official voucher pools, and auto-detected miner/agent summaries',
        parameters: [
          { name: 'address', in: 'path', required: true, schema: { type: 'string' }, description: 'FLOP Testnet SS58 address.' },
          { name: 'fast', in: 'query', schema: { type: 'boolean', default: false }, description: 'Set fast=1 for sub-second balance + 3-pool voucher share lookups.' },
        ],
        responses: { '200': { description: 'Unified wallet report.' }, '400': { description: 'Invalid SS58 address.' } },
      },
    },
    '/mcp': {
      post: {
        operationId: 'streamableHttpMcp',
        summary: 'Zero-install Streamable HTTP MCP JSON-RPC 2.0 endpoint exposing all 11 read-only FLOP Testnet tools (initialize, ping, tools/list, tools/call)',
        responses: { '200': { description: 'JSON-RPC 2.0 MCP response.' } },
      },
    },
    '/api/diagnose': {
      get: {
        operationId: 'diagnoseMiner',
        summary: 'Deep FLOP Testnet miner diagnostics (#4384 burn, gpu-probe-v1 cap, lease expiry, expired zombie slots + D-0542 idle 0-work dropCapacityReservation detector, Period rank, public /session/offer)',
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
