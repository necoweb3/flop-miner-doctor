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
    title: 'FLOP Doctor | FLOP Testnet Oracle, Incidents, Validator, Live Tip & Mempool Oracle, Smart Router & Diagnostics API',
    version: '5.0.0',
    description:
      'Zero-auth, read-only, Cloudflare edge-cached FLOP Network Protocol Observatory & AI Intelligence OS API (runtime 1014062) for core protocol engineers, AI agents, brokers, fleet operators, and validators. Includes Network-Wide Deadlocked Channel Rescue Radar (/api/v1/rescue-radar, #4786/#4799/#4803), Live DA Custody & Consensus Observatory (/api/v1/da-health, #4805/#4743/#4717), 1-Click Block-Anchored GitHub Support Evidence Generator (/api/v1/evidence), Protocol Decentralization & Integrity Report (/api/v1/integrity, Gini & #4798 demand), 30-Day Telemetry History (/api/v1/history), 6-Pillar 0-100 Health Score, Live SVG Badges (/api/badge/*), 24/7 CLI Watchdog (--watch), 30+ Signature Auto-Extracting Error Triage (/api/v1/triage), Pre-Flight Gate (/api/v1/preflight), Channel Inspector (/api/v1/channel), Live worker.env Optimizer (/api/v1/optimize), GPU Economics, D-0418 Stake Radar (#4782), 5-source FLOP_INDEXER_URL, and Tier-1 Remote Streamable HTTP MCP (25 tools + 8 resources + 6 prompts, /mcp).',
    license: { name: 'MIT', url: 'https://github.com/necoweb3/flop-miner-doctor/blob/main/LICENSE' },
    contact: { name: 'necoweb3', url: 'https://github.com/necoweb3/flop-miner-doctor' },
  },
  servers: [{ url: 'https://flopdoctor.xyz', description: 'Production Cloudflare + Vercel Edge-Cached API' }],
  paths: {
    '/summary.md': {
      get: {
        operationId: 'getMarkdownSummary',
        summary: 'Zero-parse Markdown AI briefing combining live chain, gas, finalized-block tips, archive RPC health (#4592), faucet/sponsor queue, 3-pool vouchers, and top 5 routable miner picks',
        responses: { '200': { description: 'Markdown live FLOP Testnet briefing (20s cache).' } },
      },
    },
    '/api/v1/triage': {
      get: {
        operationId: 'triageFlopError',
        summary: 'AI-native FLOP Testnet error & log triage engine: matches raw errors/logs against 18+ known FLOP issues, cross-checks live chain incidents & account state, and returns rootCause, doNotDo guardrails & ordered fix steps',
        parameters: [
          { name: 'error', in: 'query', required: true, schema: { type: 'string' }, description: 'Raw error message, log snippet, or symptom.' },
          { name: 'miner', in: 'query', schema: { type: 'string' }, description: 'Optional miner SS58 address for live cross-check.' },
          { name: 'agent', in: 'query', schema: { type: 'string' }, description: 'Optional agent SS58 address for live cross-check.' },
          { name: 'validator', in: 'query', schema: { type: 'string' }, description: 'Optional validator SS58 address for live cross-check.' },
        ],
        responses: { '200': { description: 'ErrorTriageReport.' }, '400': { description: 'Missing error text or invalid SS58.' } },
      },
    },
    '/api/v1/preflight': {
      get: {
        operationId: 'preflightFlopAction',
        summary: 'Live Go/No-Go safety gate (GO | CAUTION | BLOCK) before signing FLOP Testnet actions (open, timeout, settle, claim, upgrade) with live winning tips, mortal era, #4707 reserve, #4786 Turn-1 gas-budget guard & #4782 under-bonded checks',
        parameters: [
          { name: 'action', in: 'query', required: true, schema: { type: 'string', enum: ['open', 'timeout', 'settle', 'claim', 'upgrade'] } },
          { name: 'address', in: 'query', schema: { type: 'string' } },
          { name: 'miner', in: 'query', schema: { type: 'string' } },
          { name: 'escrow', in: 'query', schema: { type: 'number' } },
          { name: 'turns', in: 'query', schema: { type: 'integer' } },
        ],
        responses: { '200': { description: 'PreflightReport.' } },
      },
    },
    '/api/v1/channel/{channelId}': {
      get: {
        operationId: 'inspectChannel',
        summary: 'Inspect any single 0x... 32-byte compute channel ID directly on-chain: state, escrow, consumed G_n, #4784 post-deadline timeout-only rule, #4786 0.01 FLOP ED self-rescue vs permissionless rescue math, D-0542 0-work drop eligibility & miner D-0418 stake (#4782). Supports ?format=md.',
        parameters: [
          { name: 'channelId', in: 'path', required: true, schema: { type: 'string' }, description: '0x followed by 64 hexadecimal characters.' },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } },
        ],
        responses: { '200': { description: 'ChannelInspectionReport.' }, '400': { description: 'Invalid channelId.' } },
      },
    },
    '/api/v1/optimize': {
      get: {
        operationId: 'optimizeMinerConfig',
        summary: 'Generate exact zero-math-error worker.env settings (18-decimal BigInt planck strings, seats, per-slot cap, D-0418 stake floor & topUpSelfStake call, expected G_n/hr band) backed by live same-GPU P90 peer economics and live winning tips. Supports ?format=env and ?format=md.',
        parameters: [
          { name: 'miner', in: 'query', schema: { type: 'string' } },
          { name: 'gpu', in: 'query', schema: { type: 'string' } },
          { name: 'cap', in: 'query', schema: { type: 'number' } },
          { name: 'model', in: 'query', schema: { type: 'string' } },
          { name: 'goal', in: 'query', schema: { type: 'string', enum: ['max_gn', 'balanced', 'flop_neutral'], default: 'balanced' } },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'env', 'md'], default: 'json' } },
        ],
        responses: { '200': { description: 'MinerOptimizeReport (or text/plain worker.env snippet).' } },
      },
    },
    '/api/v1/oracle': {
      get: {
        operationId: 'getNetworkOracle',
        summary: '1-call FLOP Testnet Network Oracle (gas, live tip telemetry, faucet/sponsor queue, 3-pool voucher supplies, Period pool, fastest RPC, protocol invariants)',
        responses: { '200': { description: 'Live FLOP Testnet oracle snapshot (20s cache).' } },
      },
    },
    '/api/v1/history': {
      get: {
        operationId: 'getNetworkHistory',
        summary: '30-day rolling hourly FLOP Testnet telemetry time-series merged with live tail: gas multiplier min/avg/max & best dip window, faucet treasury drain rate (FLOP/hr & est. days left), 0-100 health score trend, mempool peak, active miners delta, and D-0418 #4782 delta. Supports ?format=md.',
        parameters: [
          { name: 'hours', in: 'query', schema: { type: 'integer', default: 24, minimum: 1, maximum: 720 }, description: 'Lookback window in hours (default 24, max 720 = 30d).' },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } },
        ],
        responses: { '200': { description: 'NetworkHistoryReport (180s edge cache).' } },
      },
    },
    '/api/v1/rescue-radar': {
      get: {
        operationId: 'getDeadlockedChannelsRadar',
        summary: 'Network-wide expired zombie channel & #4786 deadlocked-agent rescue radar across all ~35,500+ minerCapacityReservations: trapped FLOP escrow, stranded agents unable to self-rescue, 1-tx utility.batchAll permissionless rescue call (#4799), and top zombie-holding miners (#4803). Supports ?format=md.',
        parameters: [{ name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } }],
        responses: { '200': { description: 'RescueRadarReport (240s Cloudflare edge cache).' } },
      },
    },
    '/api/v1/da-health': {
      get: {
        operationId: 'getDaConsensusHealth',
        summary: 'Live FLOP Testnet DA Custody & Consensus Observatory (#4805 / #4743 / #4717): total DA blobs, TB stored, FLOP deposits, public endpoint hygiene across all ~664 validators, and live 32-seat producerCommittee block production & ban state. Supports ?format=md.',
        parameters: [{ name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } }],
        responses: { '200': { description: 'DaConsensusHealthReport (240s Cloudflare edge cache).' } },
      },
    },
    '/api/v1/evidence': {
      get: {
        operationId: 'generateSupportEvidenceBundle',
        summary: 'Generate a cryptographically block-anchored GitHub Issue Markdown Evidence Bundle for any FLOP miner (top-up runway #4802/#4752 or #4782 stake), agent (#4786 permissionless rescue), or validator (#4743 DA / #4717 producer). Supports ?format=md.',
        parameters: [
          { name: 'address', in: 'query', required: true, schema: { type: 'string' }, description: 'FLOP Testnet SS58 address.' },
          { name: 'type', in: 'query', schema: { type: 'string', enum: ['auto', 'topup', 'rescue', 'da'], default: 'auto' } },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } },
        ],
        responses: { '200': { description: 'SupportEvidenceBundle (60s edge cache).' } },
      },
    },
    '/api/v1/integrity': {
      get: {
        operationId: 'getNetworkIntegrityReport',
        summary: 'Objective FLOP Testnet Protocol Integrity & Decentralization Report: Period Gini coefficient, Top-10/50/100 concentration, Top-500 active miner gas runway audit, recent settlement pair concentration, per-model organic demand efficiency (#4798), DA hygiene %, and zombie drag. Supports ?format=md.',
        parameters: [{ name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } }],
        responses: { '200': { description: 'NetworkIntegrityReport (240s Cloudflare edge cache).' } },
      },
    },
    '/api/badge/network': {
      get: {
        operationId: 'getNetworkStatusBadgeSvg',
        summary: 'Embeddable live dark monochrome SVG status badge for GitHub READMEs (default: 0-100 health score, gas & active miners; optional ?metric=gas|faucet|stake)',
        parameters: [
          { name: 'metric', in: 'query', schema: { type: 'string', enum: ['health', 'gas', 'faucet', 'stake'], default: 'health' } },
        ],
        responses: { '200': { description: 'image/svg+xml live status badge (120s edge cache).' } },
      },
    },
    '/api/badge/miner/{address}': {
      get: {
        operationId: 'getMinerStatusBadgeSvg',
        summary: 'Embeddable live SVG status badge for any FLOP Testnet miner SS58 address (verdict, cap G_n/s, Period rank, and red #4782 UNDER-BONDED alert)',
        parameters: [
          { name: 'address', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'label', in: 'query', schema: { type: 'string', enum: ['default', 'short'] } },
        ],
        responses: { '200': { description: 'image/svg+xml live miner badge (120s edge cache).' } },
      },
    },
    '/api/badge/validator/{address}': {
      get: {
        operationId: 'getValidatorStatusBadgeSvg',
        summary: 'Embeddable live SVG status badge for any FLOP Testnet validator SS58 address (ACTIVE/STANDBY, block production %, DA endpoint health, jail/ban alerts)',
        parameters: [
          { name: 'address', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'image/svg+xml live validator badge (120s edge cache).' } },
      },
    },
    '/api/v1/market': {
      get: {
        operationId: 'getGpuMarketEconomics',
        summary: 'Live GPU Tier & Model Economics across 2,600+ active miners joined with Period MinerBlockReward payouts: median & P90 G_n, est. FLOP payout, crowd vs. top-10% minEscrow, latency & D-0418 stake floor',
        responses: { '200': { description: 'Live GPU tier and model economics snapshot (180s edge cache).' } },
      },
    },
    '/api/v1/stake-radar': {
      get: {
        operationId: 'getUnderbondedMinersRadar',
        summary: 'Fleet-wide D-0418 capacity-bonded stake floor radar (#4782): 2-pass on-chain verified under-bonded and zero-margin (<0.05 FLOP) active miners with exact topUpSelfStake hints',
        responses: { '200': { description: 'Live D-0418 stake floor radar report (300s edge cache).' } },
      },
    },
    '/api/v1/fleet': {
      get: {
        operationId: 'auditMinerFleet',
        summary: 'Batch-audit up to 16 FLOP Testnet miners in 1 call: aggregated Period G_n, est. payout, ops reserve, D-0418 under-bonded alerts, shareable ?fleet= URL & per-miner snapshots',
        parameters: [
          { name: 'miners', in: 'query', required: true, schema: { type: 'string' }, description: 'Comma-separated list of 1-16 FLOP Testnet miner SS58 addresses.' },
        ],
        responses: { '200': { description: 'FleetAuditReport.' }, '400': { description: 'Invalid or missing miner SS58 addresses.' } },
      },
    },
    '/api/v1/incidents': {
      get: {
        operationId: 'getNetworkIncidents',
        summary: 'Auto-detected live FLOP Testnet status, 6-pillar 0-100 Mainnet-Readiness healthScore & incidents feed derived from chain, tips, mempool, faucet treasury (#4739), mailbox (#4710/#4778), D-0418 stake radar (#4782), and RPC archive health (#4592)',
        responses: { '200': { description: 'Live FLOP Testnet status, healthScore and incident items (60s edge cache).' } },
      },
    },
    '/api/v1/validator/{address}': {
      get: {
        operationId: 'diagnoseValidator',
        summary: 'Read-only FLOP Testnet validator & DA diagnostics: session set, BABE/AuthDisc/Aleph keys, stake vs. floor, jail/slashing, producerCommittee block production (#4717), Aleph committee, and daRegistry endpoint (#4743)',
        parameters: [
          { name: 'address', in: 'path', required: true, schema: { type: 'string' }, description: 'FLOP Testnet validator SS58 address.' },
        ],
        responses: { '200': { description: 'ValidatorDiagnosticReport.' }, '400': { description: 'Invalid SS58 address.' } },
      },
    },
    '/api/v1/tips': {
      get: {
        operationId: 'getLiveTipOracle',
        summary: 'Live finalized-block Tip, Mortal Era & Mempool Spam Radar (#4621): untipped inclusion %, tip percentiles, per-call recommended tips, dynamic mortal-era advice (16/32/64 blks #4401), 30+ turn settle tip scaling, utility.forceBatch settle %, and live pending mempool depth & transfer-flood share',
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
          { name: 'bigSession', in: 'query', schema: { type: 'boolean', default: false }, description: 'Filter to <=1.0 FLOP, >=15 turns, >=10M G_n effective on-chain channel ceiling miners (optimal <=15-turn large sessions).' },
          { name: 'avoidBatchedSettle', in: 'query', schema: { type: 'boolean', default: false }, description: 'Skip miners observed settling inside utility.forceBatch (stock @flop-labs/sdk@0.19.0 #3583 safety).' },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'cmd', 'broker-sh', 'direct-offer'], default: 'json' }, description: 'Return JSON or a 1-line runnable shell command (direct-offer emits POST /session/offer curl).' },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 5 }, description: 'Max number of ranked picks to return (1-25).' },
        ],
        responses: { '200': { description: 'Ranked live routable miners with signed offers, Decision #1 economics, and ready-to-run CLI & broker admit commands.' } },
      },
    },
    '/api/session-offers': {
      get: {
        operationId: 'getSessionOffersIndexer',
        summary: 'Drop-in FLOP_INDEXER_URL meta-aggregator (SDK 0.20.0 ?lease=1 X-Flop-Offer-Lease + Broker 0.1.882 pagination compatible) combining 5 offer sources with 30-block expiry margin (#4566) and 30s anti-collision offer leasing (#4624 / #4641)',
        parameters: [
          { name: 'modelHash', in: 'query', schema: { type: 'string' }, description: 'Optional 0x... 32-byte modelHash filter.' },
          { name: 'model', in: 'query', schema: { type: 'string' }, description: 'Optional 0x... modelHash or case-insensitive model slug filter.' },
          { name: 'miner', in: 'query', schema: { type: 'string' }, description: 'Optional miner SS58 filter.' },
          { name: 'precision', in: 'query', schema: { type: 'integer' }, description: 'Optional numeric model precision filter (0-5).' },
          { name: 'minExpiry', in: 'query', schema: { type: 'integer' }, description: 'Minimum offer expiry block number.' },
          { name: 'maxEscrow', in: 'query', schema: { type: 'number' }, description: 'Optional upper cap on minEscrowFlop.' },
          { name: 'routable', in: 'query', schema: { type: 'boolean', default: true }, description: 'Filter out offers without an HTTPS endpoint (#4525).' },
          { name: 'lease', in: 'query', schema: { type: 'string', enum: ['1', 'true'] }, description: 'Enable SDK 0.20.0 30-second soft offer leasing (emits X-Flop-Offer-Lease: leased and X-Flop-Offer-Lease-Ms: 30000 to prevent OfferNonceUsed collisions, #4624 / #4641).' },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 35 }, description: 'Max offers per page (1-50 non-lease; capped to 8 for ?lease=1).' },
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
        summary: 'Unified 3-role FLOP Testnet wallet lookup (Miner + Agent + Validator): balance, live share % across all 3 official voucher pools, and auto-detected role summaries',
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
        summary: 'Zero-install Streamable HTTP MCP JSON-RPC 2.0 endpoint exposing 25 read-only FLOP Testnet tools, 8 live MCP resources, and 6 workflow prompts (initialize, ping, tools/*, resources/*, prompts/*)',
        responses: { '200': { description: 'JSON-RPC 2.0 MCP response.' } },
      },
    },
    '/api/diagnose': {
      get: {
        operationId: 'diagnoseMiner',
        summary: 'Deep FLOP Testnet miner diagnostics (Same-GPU Peer Benchmark, auto-probed /session/offer, D-0418 stake margin #4782, realized G_n/hr & slot churn, P0-P2 priorityActions, #4384 burn, gpu-probe-v1 cap, lease expiry, expired zombie & D-0542 idle slots, Period rank)',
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
