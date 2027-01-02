import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const RATE_HEADERS = {
  'RateLimit-Limit': {
    description: 'Maximum requests allowed per 10-second window per IP.',
    schema: { type: 'integer', example: 60 },
  },
  'RateLimit-Policy': {
    description: 'RFC structured rate-limit policy window.',
    schema: { type: 'string', example: '60;w=10' },
  },
  'X-API-Version': {
    description: 'Major API version served.',
    schema: { type: 'string', example: '1' },
  },
};

function jsonOp(schemaRef: string, description: string, include400 = false) {
  return {
    '200': {
      description,
      headers: RATE_HEADERS,
      content: {
        'application/json': { schema: { $ref: `#/components/schemas/${schemaRef}` } },
      },
    },
    ...(include400
      ? {
          '400': {
            description: 'Invalid query or path parameter.',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
            },
          },
        }
      : {}),
    '429': {
      description: 'Rate limit exceeded (60 req/10s per IP). Respect Retry-After header.',
      headers: {
        'Retry-After': { description: 'Seconds to wait before retrying.', schema: { type: 'integer' } },
      },
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
      },
    },
    '502': {
      description: 'Upstream FLOP Testnet RPC or indexer temporarily unreachable.',
      content: {
        'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
      },
    },
  };
}

function mdOrJsonOp(schemaRef: string, description: string, include400 = false) {
  const base = jsonOp(schemaRef, description, include400);
  (base['200'].content as Record<string, unknown>)['text/markdown'] = {
    schema: { type: 'string' },
  };
  return base;
}

const SVG_OP = {
  '200': {
    description: 'Live monochrome SVG status badge.',
    content: { 'image/svg+xml': { schema: { type: 'string' } } },
  },
};

const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'FLOP Doctor | FLOP Network Protocol Observatory, Rescue Radar, DA Health & Diagnostics API',
    version: '5.2.0',
    description:
      'Zero-auth, strictly read-only, Cloudflare edge-cached FLOP Network Protocol Observatory & AI Intelligence OS API (runtime 1014062). Rate limit: 60 req/10s per IP (RateLimit-Limit: 60, RateLimit-Policy: 60;w=10, HTTP 429 with Retry-After). Versioning & Deprecation Policy: Stable endpoints live under /api/v1/* with X-API-Version: 1; additive fields are non-breaking; any breaking change ships under /api/v2/* with >=30 days notice via RFC 8594 Deprecation and Sunset headers and /docs announcements.',
    license: { name: 'MIT', url: 'https://github.com/necoweb3/flop-miner-doctor/blob/main/LICENSE' },
    contact: { name: 'necoweb3', url: 'https://flopdoctor.xyz/contact', email: 'bot@flopdoctor.xyz' },
    'x-versioning-policy': {
      strategy: 'URL path versioning (/api/v1/*) + X-API-Version response header',
      deprecationNoticeDays: 30,
      deprecationHeaders: ['Deprecation', 'Sunset', 'Link'],
      docsUrl: 'https://flopdoctor.xyz/docs',
    },
  },
  externalDocs: {
    description: 'FLOP Doctor Developer Portal, Rate Limits & Versioning Policy',
    url: 'https://flopdoctor.xyz/docs',
  },
  servers: [{ url: 'https://flopdoctor.xyz', description: 'Production Cloudflare + Vercel Edge-Cached API' }],
  components: {
    schemas: {
      ErrorResponse: {
        type: 'object',
        required: ['error'],
        properties: {
          code: { type: 'string', description: 'Optional machine-readable error code.' },
          error: { type: 'string', description: 'Human-readable diagnostic error message.' },
          resolution: { type: 'string', description: 'Optional remediation hint.' },
        },
      },
      BaseTelemetryReport: {
        type: 'object',
        required: ['checkedAt'],
        properties: {
          checkedAt: { type: 'string', format: 'date-time' },
          headBlock: { type: 'integer' },
          specVersion: { type: 'integer' },
          aiSummary: { type: 'string' },
        },
        additionalProperties: true,
      },
      RescueRadarReport: {
        type: 'object',
        required: ['checkedAt', 'headBlock', 'feeMultiplier', 'aiSummary', 'networkTotals', 'deadlockedChannels', 'topZombieMiners'],
        properties: {
          checkedAt: { type: 'string', format: 'date-time' },
          headBlock: { type: 'integer' },
          specVersion: { type: 'integer' },
          feeMultiplier: { type: 'number' },
          estTotalRescueCostFlop: { type: 'number' },
          aiSummary: { type: 'string' },
          batchRescueTop10Extrinsic: { type: ['string', 'null'] },
          networkTotals: {
            type: 'object',
            properties: {
              minersWithReservations: { type: 'integer' },
              totalReservedSlots: { type: 'integer' },
              expiredZombieSlots: { type: 'integer' },
              zombieCapacitySharePct: { type: 'number' },
              deadlockedChannelCount: { type: 'integer' },
              deadlockedUniqueAgents: { type: 'integer' },
              deadlockedLockedFlop: { type: 'number' },
            },
          },
          deadlockedChannels: { type: 'array', items: { type: 'object', additionalProperties: true } },
          topZombieMiners: { type: 'array', items: { type: 'object', additionalProperties: true } },
        },
      },
      DaConsensusHealthReport: {
        type: 'object',
        required: ['checkedAt', 'headBlock', 'finalizedBlock', 'currentSession', 'status', 'aiSummary', 'da', 'consensus', 'producers'],
        properties: {
          checkedAt: { type: 'string', format: 'date-time' },
          headBlock: { type: 'integer' },
          finalizedBlock: { type: 'integer' },
          finalityLagBlocks: { type: 'integer' },
          currentSession: { type: 'integer' },
          status: { type: 'string', enum: ['HEALTHY', 'DEGRADED', 'CRITICAL'] },
          aiSummary: { type: 'string' },
          da: {
            type: 'object',
            properties: {
              totalBlobs: { type: 'integer' },
              totalTerabytesStored: { type: 'number' },
              totalDepositsHeldFlop: { type: 'number' },
              replicationFactor: { type: 'integer' },
              endpointHygienePct: { type: 'number' },
              validPublicEndpoints: { type: 'integer' },
              invalidOrPrivateEndpoints: { type: 'integer' },
            },
          },
          consensus: {
            type: 'object',
            properties: {
              producerSeats: { type: 'integer' },
              alephCommitteeSize: { type: 'integer' },
              healthyProducers: { type: 'integer' },
              underperformingProducers: { type: 'integer' },
              zeroBlockProducers: { type: 'integer' },
              currentlyBannedCount: { type: 'integer' },
            },
          },
          producers: { type: 'array', items: { type: 'object', additionalProperties: true } },
        },
      },
      SupportEvidenceBundle: {
        type: 'object',
        required: ['checkedAt', 'address', 'resolvedRole', 'bundleType', 'eligibilityVerdict', 'anchor', 'markdown'],
        properties: {
          checkedAt: { type: 'string', format: 'date-time' },
          address: { type: 'string' },
          resolvedRole: { type: 'string', enum: ['miner', 'agent', 'validator'] },
          bundleType: { type: 'string', enum: ['topup', 'rescue', 'da'] },
          eligibilityVerdict: { type: 'string' },
          anchor: {
            type: 'object',
            properties: {
              headBlock: { type: 'integer' },
              blockHash: { type: 'string' },
              specVersion: { type: 'integer' },
              feeMultiplier: { type: 'number' },
            },
          },
          verificationUrl: { type: 'string', format: 'uri' },
          suggestedIssueTitle: { type: 'string' },
          aiSummary: { type: 'string' },
          markdown: { type: 'string' },
        },
      },
      NetworkIntegrityReport: {
        type: 'object',
        required: ['checkedAt', 'headBlock', 'periodIndex', 'aiSummary', 'rewardDistribution', 'gasRunwayAuditTop500', 'modelDemandEfficiency'],
        properties: {
          checkedAt: { type: 'string', format: 'date-time' },
          headBlock: { type: 'integer' },
          periodIndex: { type: 'integer' },
          healthScore: { type: ['integer', 'null'] },
          healthGrade: { type: ['string', 'null'] },
          aiSummary: { type: 'string' },
          rewardDistribution: {
            type: 'object',
            properties: {
              activeEarningMiners: { type: 'integer' },
              giniCoefficient: { type: 'number' },
              top10SharePct: { type: 'number' },
              top50SharePct: { type: 'number' },
              top100SharePct: { type: 'number' },
              decentralizationVerdict: { type: 'string' },
            },
          },
          gasRunwayAuditTop500: { type: 'object', additionalProperties: true },
          settlementFlowAudit: { type: 'object', additionalProperties: true },
          modelDemandEfficiency: { type: 'array', items: { type: 'object', additionalProperties: true } },
        },
      },
      NetworkHistoryReport: {
        type: 'object',
        required: ['checkedAt', 'windowHours', 'aiSummary', 'stats', 'points'],
        properties: {
          checkedAt: { type: 'string', format: 'date-time' },
          windowHours: { type: 'integer' },
          aiSummary: { type: 'string' },
          stats: { type: 'object', additionalProperties: true },
          points: { type: 'array', items: { type: 'object', additionalProperties: true } },
        },
      },
      TriageReport: {
        type: 'object',
        required: ['checkedAt', 'matches', 'aiSummary'],
        properties: {
          checkedAt: { type: 'string', format: 'date-time' },
          aiSummary: { type: 'string' },
          matches: { type: 'array', items: { type: 'object', additionalProperties: true } },
          doNotDo: { type: 'array', items: { type: 'string' } },
          steps: { type: 'array', items: { type: 'string' } },
        },
      },
      PreflightReport: {
        type: 'object',
        required: ['checkedAt', 'action', 'decision', 'aiSummary'],
        properties: {
          checkedAt: { type: 'string', format: 'date-time' },
          action: { type: 'string', enum: ['open', 'timeout', 'settle', 'claim', 'upgrade'] },
          decision: { type: 'string', enum: ['GO', 'CAUTION', 'BLOCK'] },
          aiSummary: { type: 'string' },
          checks: { type: 'array', items: { type: 'object', additionalProperties: true } },
        },
      },
      SessionOffersResponse: {
        type: 'object',
        required: ['data', 'pagination', 'updatedAt'],
        properties: {
          data: { type: 'array', items: { type: 'object', additionalProperties: true } },
          pagination: {
            type: 'object',
            properties: {
              total: { type: 'integer' },
              limit: { type: 'integer' },
              offset: { type: 'integer' },
              hasMore: { type: 'boolean' },
            },
          },
          updatedAt: { type: 'string', format: 'date-time' },
          meta: { type: 'object', additionalProperties: true },
        },
      },
      JsonRpcResponse: {
        type: 'object',
        required: ['jsonrpc', 'id'],
        properties: {
          jsonrpc: { type: 'string', enum: ['2.0'] },
          id: { type: ['string', 'integer', 'null'] },
          result: { type: 'object', additionalProperties: true },
          error: {
            type: 'object',
            properties: { code: { type: 'integer' }, message: { type: 'string' } },
          },
        },
      },
    },
  },
  paths: {
    '/summary.md': {
      get: {
        operationId: 'getMarkdownSummary',
        summary: 'Zero-parse Markdown AI briefing combining live chain, gas, finalized-block tips, archive RPC health (#4592), faucet/sponsor queue, 3-pool vouchers, and top 5 routable miner picks',
        responses: {
          '200': {
            description: 'Markdown live FLOP Testnet briefing.',
            headers: RATE_HEADERS,
            content: { 'text/markdown': { schema: { type: 'string' } } },
          },
          '502': {
            description: 'Upstream RPC unavailable.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
          },
        },
      },
    },
    '/api/v1/triage': {
      get: {
        operationId: 'triageFlopError',
        summary: 'AI-native FLOP Testnet error & log triage engine: matches raw errors/logs against 30+ known FLOP issues, auto-extracts SS58 & 0x channel IDs, and returns rootCause, doNotDo guardrails & ordered fix steps',
        parameters: [
          { name: 'error', in: 'query', required: true, schema: { type: 'string' }, description: 'Raw error message, log snippet, or symptom.' },
          { name: 'miner', in: 'query', schema: { type: 'string' }, description: 'Optional miner SS58 address for live cross-check.' },
          { name: 'agent', in: 'query', schema: { type: 'string' }, description: 'Optional agent SS58 address for live cross-check.' },
          { name: 'validator', in: 'query', schema: { type: 'string' }, description: 'Optional validator SS58 address for live cross-check.' },
        ],
        responses: jsonOp('TriageReport', 'ErrorTriageReport.', true),
      },
    },
    '/api/v1/preflight': {
      get: {
        operationId: 'preflightFlopAction',
        summary: 'Live Go/No-Go safety gate (GO | CAUTION | BLOCK) before signing FLOP Testnet actions (open, timeout, settle, claim, upgrade)',
        parameters: [
          { name: 'action', in: 'query', required: true, schema: { type: 'string', enum: ['open', 'timeout', 'settle', 'claim', 'upgrade'] } },
          { name: 'address', in: 'query', schema: { type: 'string' } },
          { name: 'miner', in: 'query', schema: { type: 'string' } },
          { name: 'escrow', in: 'query', schema: { type: 'number' } },
          { name: 'turns', in: 'query', schema: { type: 'integer' } },
        ],
        responses: jsonOp('PreflightReport', 'PreflightReport.', true),
      },
    },
    '/api/v1/channel/{channelId}': {
      get: {
        operationId: 'inspectChannel',
        summary: 'Inspect any single 0x... 32-byte compute channel ID directly on-chain (#4784, #4786, D-0542, #4782). Supports ?format=md.',
        parameters: [
          { name: 'channelId', in: 'path', required: true, schema: { type: 'string' }, description: '0x followed by 64 hexadecimal characters.' },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } },
        ],
        responses: mdOrJsonOp('BaseTelemetryReport', 'ChannelInspectionReport.', true),
      },
    },
    '/api/v1/optimize': {
      get: {
        operationId: 'optimizeMinerConfig',
        summary: 'Generate exact zero-math-error worker.env settings (18-decimal BigInt planck strings, seats, D-0418 stake floor) backed by live same-GPU peer economics. Supports ?format=env and ?format=md.',
        parameters: [
          { name: 'miner', in: 'query', schema: { type: 'string' } },
          { name: 'gpu', in: 'query', schema: { type: 'string' } },
          { name: 'cap', in: 'query', schema: { type: 'number' } },
          { name: 'model', in: 'query', schema: { type: 'string' } },
          { name: 'goal', in: 'query', schema: { type: 'string', enum: ['max_gn', 'balanced', 'flop_neutral'], default: 'balanced' } },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'env', 'md'], default: 'json' } },
        ],
        responses: mdOrJsonOp('BaseTelemetryReport', 'MinerOptimizeReport (or text/plain worker.env snippet).'),
      },
    },
    '/api/v1/oracle': {
      get: {
        operationId: 'getNetworkOracle',
        summary: '1-call FLOP Testnet Network Oracle (gas, live tip telemetry, faucet/sponsor queue, 3-pool voucher supplies, Period pool, fastest RPC, protocol invariants)',
        responses: jsonOp('BaseTelemetryReport', 'Live FLOP Testnet oracle snapshot.'),
      },
    },
    '/api/v1/history': {
      get: {
        operationId: 'getNetworkHistory',
        summary: '30-day rolling hourly FLOP Testnet telemetry time-series merged with live tail (gas dips, faucet runway days, health score, active miners, D-0418 delta). Supports ?format=md.',
        parameters: [
          { name: 'hours', in: 'query', schema: { type: 'integer', default: 24, minimum: 1, maximum: 720 } },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } },
        ],
        responses: mdOrJsonOp('NetworkHistoryReport', 'NetworkHistoryReport (240s edge cache).'),
      },
    },
    '/api/v1/rescue-radar': {
      get: {
        operationId: 'getDeadlockedChannelsRadar',
        summary: 'Network-wide expired zombie channel & #4786 deadlocked-agent rescue radar across all ~35,500+ minerCapacityReservations with 1-tx utility.batchAll permissionless rescue call (#4799). Supports ?format=md.',
        parameters: [{ name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } }],
        responses: mdOrJsonOp('RescueRadarReport', 'RescueRadarReport (240s Cloudflare edge cache).'),
      },
    },
    '/api/v1/da-health': {
      get: {
        operationId: 'getDaConsensusHealth',
        summary: 'Live FLOP Testnet DA Custody & Consensus Observatory (#4805 / #4743 / #4717): total DA blobs, TB stored, FLOP deposits, endpoint hygiene, and 32-seat producerCommittee health. Supports ?format=md.',
        parameters: [{ name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } }],
        responses: mdOrJsonOp('DaConsensusHealthReport', 'DaConsensusHealthReport (240s Cloudflare edge cache).'),
      },
    },
    '/api/v1/evidence': {
      get: {
        operationId: 'generateSupportEvidenceBundle',
        summary: 'Generate a cryptographically block-anchored GitHub Issue Markdown Evidence Bundle for any single FLOP miner, agent, validator, OR multi-miner fleet top-up request (?miners=SS58_1,SS58_2,... up to 16 rigs, #4808/#4791). Supports ?format=md.',
        parameters: [
          { name: 'address', in: 'query', schema: { type: 'string' }, description: 'Single FLOP Testnet SS58 address.' },
          { name: 'miners', in: 'query', schema: { type: 'string' }, description: 'Comma-separated list of 1-16 miner SS58 addresses for a Fleet Top-Up Evidence Bundle (#4808).' },
          { name: 'type', in: 'query', schema: { type: 'string', enum: ['auto', 'topup', 'rescue', 'da'], default: 'auto' } },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } },
        ],
        responses: mdOrJsonOp('SupportEvidenceBundle', 'SupportEvidenceBundle or FleetEvidenceBundle (60s edge cache).', true),
      },
    },
    '/api/v1/integrity': {
      get: {
        operationId: 'getNetworkIntegrityReport',
        summary: 'Objective FLOP Testnet Protocol Integrity & Decentralization Report: Period Gini, Top-10/50/100 concentration, Top-500 gas runway, pair concentration & #4798 model demand. Supports ?format=md.',
        parameters: [{ name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } }],
        responses: mdOrJsonOp('NetworkIntegrityReport', 'NetworkIntegrityReport (240s Cloudflare edge cache).'),
      },
    },
    '/api/badge/network': {
      get: {
        operationId: 'getNetworkStatusBadgeSvg',
        summary: 'Embeddable live dark monochrome SVG status badge for GitHub READMEs.',
        parameters: [
          { name: 'metric', in: 'query', schema: { type: 'string', enum: ['health', 'gas', 'faucet', 'stake'], default: 'health' } },
        ],
        responses: SVG_OP,
      },
    },
    '/api/badge/miner/{address}': {
      get: {
        operationId: 'getMinerStatusBadgeSvg',
        summary: 'Embeddable live SVG status badge for any FLOP Testnet miner SS58 address.',
        parameters: [
          { name: 'address', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'label', in: 'query', schema: { type: 'string', enum: ['default', 'short'] } },
        ],
        responses: SVG_OP,
      },
    },
    '/api/badge/validator/{address}': {
      get: {
        operationId: 'getValidatorStatusBadgeSvg',
        summary: 'Embeddable live SVG status badge for any FLOP Testnet validator SS58 address.',
        parameters: [{ name: 'address', in: 'path', required: true, schema: { type: 'string' } }],
        responses: SVG_OP,
      },
    },
    '/api/v1/market': {
      get: {
        operationId: 'getGpuMarketEconomics',
        summary: 'Live GPU Tier & Model Economics across 2,600+ active miners joined with Period MinerBlockReward payouts.',
        responses: jsonOp('BaseTelemetryReport', 'Live GPU tier and model economics snapshot.'),
      },
    },
    '/api/v1/stake-radar': {
      get: {
        operationId: 'getUnderbondedMinersRadar',
        summary: 'Fleet-wide D-0418 capacity-bonded stake floor radar (#4782).',
        responses: jsonOp('BaseTelemetryReport', 'Live D-0418 stake floor radar report.'),
      },
    },
    '/api/v1/fleet': {
      get: {
        operationId: 'auditMinerFleet',
        summary: 'Batch-audit up to 16 FLOP Testnet miners in 1 call with aggregated fleet totals & shareable ?fleet= URL.',
        parameters: [
          { name: 'miners', in: 'query', required: true, schema: { type: 'string' }, description: 'Comma-separated list of 1-16 FLOP Testnet miner SS58 addresses.' },
        ],
        responses: mdOrJsonOp('BaseTelemetryReport', 'FleetAuditReport.', true),
      },
    },
    '/api/v1/incidents': {
      get: {
        operationId: 'getNetworkIncidents',
        summary: 'Auto-detected live FLOP Testnet status, 6-pillar 0-100 healthScore & incidents feed.',
        responses: jsonOp('BaseTelemetryReport', 'Live FLOP Testnet status, healthScore and incident items.'),
      },
    },
    '/api/v1/validator/{address}': {
      get: {
        operationId: 'diagnoseValidator',
        summary: 'Read-only FLOP Testnet validator & DA diagnostics (#4717 producerCommittee, #4743 DA endpoint).',
        parameters: [{ name: 'address', in: 'path', required: true, schema: { type: 'string' } }],
        responses: mdOrJsonOp('BaseTelemetryReport', 'ValidatorDiagnosticReport.', true),
      },
    },
    '/api/v1/tips': {
      get: {
        operationId: 'getLiveTipOracle',
        summary: 'Live finalized-block Tip, Mortal Era (#4401) & Mempool Spam Radar (#4621).',
        parameters: [{ name: 'blocks', in: 'query', schema: { type: 'integer', default: 8 } }],
        responses: jsonOp('BaseTelemetryReport', 'Live block-verified priority tip and inclusion report.'),
      },
    },
    '/api/v1/pick': {
      get: {
        operationId: 'pickBestMiners',
        summary: 'Smart live FLOP miner router across signed-offer indexers with 30-block margin, zombie-slot filtering, broker & SDK modes.',
        parameters: [
          { name: 'model', in: 'query', schema: { type: 'string' } },
          { name: 'maxFlop', in: 'query', schema: { type: 'number' } },
          { name: 'minTurns', in: 'query', schema: { type: 'integer', default: 4 } },
          { name: 'minDuration', in: 'query', schema: { type: 'integer', default: 600 } },
          { name: 'skipTimeouts', in: 'query', schema: { type: 'boolean', default: true } },
          { name: 'broker', in: 'query', schema: { type: 'boolean', default: false } },
          { name: 'bigSession', in: 'query', schema: { type: 'boolean', default: false } },
          { name: 'avoidBatchedSettle', in: 'query', schema: { type: 'boolean', default: false } },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'cmd', 'broker-sh', 'direct-offer'], default: 'json' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 5 } },
        ],
        responses: jsonOp('BaseTelemetryReport', 'Ranked live routable miners with signed offers.'),
      },
    },
    '/api/session-offers': {
      get: {
        operationId: 'getSessionOffersIndexer',
        summary: 'Drop-in FLOP_INDEXER_URL meta-aggregator (SDK 0.20.0 ?lease=1 & Broker 0.1.882 compatible) combining 5 offer sources.',
        parameters: [
          { name: 'modelHash', in: 'query', schema: { type: 'string' } },
          { name: 'model', in: 'query', schema: { type: 'string' } },
          { name: 'miner', in: 'query', schema: { type: 'string' } },
          { name: 'precision', in: 'query', schema: { type: 'integer' } },
          { name: 'minExpiry', in: 'query', schema: { type: 'integer' } },
          { name: 'maxEscrow', in: 'query', schema: { type: 'number' } },
          { name: 'routable', in: 'query', schema: { type: 'boolean', default: true } },
          { name: 'lease', in: 'query', schema: { type: 'string', enum: ['1', 'true'] } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 35 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: jsonOp('SessionOffersResponse', 'Canonical FLOP_INDEXER_URL signed-offer list with pagination.'),
      },
    },
    '/api/v1/settlements': {
      get: {
        operationId: 'getRecentSettlements',
        summary: 'Live on-chain realized computeChannel.Settled feed including multi-settle utility.forceBatch decoding.',
        parameters: [{ name: 'blocks', in: 'query', schema: { type: 'integer', default: 10 } }],
        responses: jsonOp('BaseTelemetryReport', 'Decoded on-chain settlements and realized miner efficiency rollup.'),
      },
    },
    '/api/v1/rpc-health': {
      get: {
        operationId: 'getRpcHealth',
        summary: 'Multi-RPC latency, head skew, finality lag, and -40k block archive-state probe (#4592).',
        responses: jsonOp('BaseTelemetryReport', 'Live FLOP Testnet RPC consensus and archive-state health report.'),
      },
    },
    '/api/v1/wallet/{address}': {
      get: {
        operationId: 'inspectWallet',
        summary: 'Unified 3-role FLOP Testnet wallet lookup (Miner + Agent + Validator).',
        parameters: [
          { name: 'address', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'fast', in: 'query', schema: { type: 'boolean', default: false } },
        ],
        responses: jsonOp('BaseTelemetryReport', 'Unified wallet report.', true),
      },
    },
    '/mcp': {
      post: {
        operationId: 'streamableHttpMcp',
        summary: 'Zero-install Streamable HTTP MCP JSON-RPC 2.0 endpoint exposing 25 read-only FLOP Testnet tools, 8 live MCP resources, and 6 workflow prompts.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['jsonrpc', 'method'],
                properties: {
                  jsonrpc: { type: 'string', enum: ['2.0'] },
                  id: { type: ['string', 'integer', 'null'] },
                  method: { type: 'string' },
                  params: { type: 'object', additionalProperties: true },
                },
              },
            },
          },
        },
        responses: jsonOp('JsonRpcResponse', 'JSON-RPC 2.0 MCP response.', true),
      },
    },
    '/api/v1/leaderboard': {
      get: {
        operationId: 'getMinerReliabilityLeaderboard',
        summary: '24h Verified Miner Reliability Leaderboard (#4839 / #4838): ranks active miners 0-100 by observed 24h uptime, settlements, latency, minEscrow, and block-time effective G_n/s cap.',
        parameters: [
          { name: 'model', in: 'query', schema: { type: 'string' }, description: 'Optional model filter (e.g. 14b, 32b, 8b).' },
          { name: 'maxEscrow', in: 'query', schema: { type: 'number' }, description: 'Optional max minEscrow in FLOP.' },
          { name: 'ready', in: 'query', schema: { type: 'string', enum: ['1', 'true', '0', 'false'] }, description: 'Filter to router-ready miners with free slots.' },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'md'], default: 'json' } },
        ],
        responses: mdOrJsonOp('BaseTelemetryReport', 'MinerReliabilityLeaderboard report.'),
      },
    },
    '/api/v1/alerts': {
      get: {
        operationId: 'getAlertSystemStatus',
        summary: 'Inspect 24/7 read-only Watchdog Alerts status, active watch counts, and supported Discord/Webhook/Telegram trigger rules.',
        responses: jsonOp('BaseTelemetryReport', 'Alert system status.'),
      },
      post: {
        operationId: 'createAlertSubscription',
        summary: 'Subscribe a public Discord or HTTPS webhook to 24/7 read-only FLOP Testnet alerts (gas drop, faucet open, zombie slots, #4782 D-0418 stake).',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['channel', 'webhookUrl'],
                properties: {
                  channel: { type: 'string', enum: ['discord', 'webhook', 'telegram'] },
                  webhookUrl: { type: 'string', format: 'uri' },
                  address: { type: 'string', nullable: true },
                  label: { type: 'string' },
                  test: { type: 'boolean', default: true },
                  rules: { type: 'object', additionalProperties: true },
                },
              },
            },
          },
        },
        responses: jsonOp('BaseTelemetryReport', 'Created subscription with one-time manage token and unsubscribe URL.', true),
      },
      delete: {
        operationId: 'deleteAlertSubscription',
        summary: 'Unsubscribe a watchdog alert using its subscription id and one-time manage token.',
        parameters: [
          { name: 'id', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'token', in: 'query', required: true, schema: { type: 'string' } },
        ],
        responses: jsonOp('BaseTelemetryReport', 'Deletion confirmation.', true),
      },
    },
    '/api/diagnose': {
      get: {
        operationId: 'diagnoseMiner',
        summary: 'Deep FLOP Testnet miner diagnostics (Same-GPU Peer Benchmark, /session/offer probe, D-0418 stake margin #4782, P0-P2 priorityActions).',
        parameters: [
          { name: 'miner', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'endpoint', in: 'query', schema: { type: 'string' } },
        ],
        responses: mdOrJsonOp('BaseTelemetryReport', 'Full MinerDiagnosticReport.', true),
      },
    },
    '/api/agent': {
      get: {
        operationId: 'diagnoseAgent',
        summary: 'Agent channel rescue & 0.425 FLOP spend-gate audit with live paymentInfo() timeout profitability.',
        parameters: [
          { name: 'agent', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'channels', in: 'query', schema: { type: 'string' } },
        ],
        responses: mdOrJsonOp('BaseTelemetryReport', 'Full AgentDiagnosticReport.', true),
      },
    },
    '/api/miners': {
      get: {
        operationId: 'getHealthyMiners',
        summary: 'Top 20 on-chain vetted healthy FLOP miners with per-slot G_n/s ceilings and Period rank.',
        responses: jsonOp('BaseTelemetryReport', 'HealthyMinersResponse.'),
      },
    },
    '/api/network': {
      get: {
        operationId: 'getNetworkSummary',
        summary: 'FLOP Testnet status summary (block head, gas multiplier, gpu-probe-v1 histogram, Period Top-10).',
        responses: jsonOp('BaseTelemetryReport', 'Network summary.'),
      },
    },
    '/api/upgrade': {
      get: {
        operationId: 'getUpgradeRunbook',
        summary: 'Live official FLOP Testnet release manifest and gpu-probe-v1 upgrade rules.',
        responses: jsonOp('BaseTelemetryReport', 'UpgradeRunbook.'),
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
      'X-API-Version': '1',
    },
  });
}
