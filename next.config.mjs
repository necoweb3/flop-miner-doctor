import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LEGACY_HOST = 'flop-miner-doctor.vercel.app';
const CANONICAL_HOST = 'flopdoctor.xyz';
const CANONICAL_ORIGIN = `https://${CANONICAL_HOST}`;

const CF_CACHE_180 = [
  { key: 'Cloudflare-CDN-Cache-Control', value: 'public, max-age=180, stale-while-revalidate=600' },
  { key: 'CDN-Cache-Control', value: 'public, max-age=180, stale-while-revalidate=600' },
];

const CF_CACHE_240 = [
  { key: 'Cloudflare-CDN-Cache-Control', value: 'public, max-age=240, stale-while-revalidate=600' },
  { key: 'CDN-Cache-Control', value: 'public, max-age=240, stale-while-revalidate=600' },
];

const CF_CACHE_60 = [
  { key: 'Cloudflare-CDN-Cache-Control', value: 'public, max-age=60, stale-while-revalidate=180' },
  { key: 'CDN-Cache-Control', value: 'public, max-age=60, stale-while-revalidate=180' },
];

const CF_CACHE_STATIC = [
  { key: 'Cloudflare-CDN-Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=86400' },
  { key: 'CDN-Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=86400' },
];

const API_STD_HEADERS = [
  { key: 'RateLimit-Limit', value: '60' },
  { key: 'RateLimit-Policy', value: '60;w=10' },
  { key: 'X-RateLimit-Limit', value: '60' },
  { key: 'X-API-Version', value: '1' },
  {
    key: 'Link',
    value:
      '<https://flopdoctor.xyz/docs>; rel="service-doc", <https://flopdoctor.xyz/openapi.json>; rel="service-desc", <https://flopdoctor.xyz/llms.txt>; rel="describedby"',
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  serverExternalPackages: ['@polkadot/api', '@polkadot/util-crypto'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'X-Flop-Doctor-Domain', value: CANONICAL_ORIGIN },
          { key: 'X-Flop-Doctor-Repo', value: 'https://github.com/necoweb3/flop-miner-doctor' },
        ],
      },
      {
        source: '/:path*',
        has: [{ type: 'host', value: LEGACY_HOST }],
        headers: [
          { key: 'Link', value: `<${CANONICAL_ORIGIN}>; rel="canonical"` },
          { key: 'X-Canonical-Domain', value: CANONICAL_ORIGIN },
          {
            key: 'X-Migration-Notice',
            value:
              'FLOP Miner Doctor is now FLOP Doctor at https://flopdoctor.xyz (Cloudflare Edge CDN). Please update FLOP_INDEXER_URL, API base, and MCP endpoint from flop-miner-doctor.vercel.app to https://flopdoctor.xyz.',
          },
          {
            key: 'Warning',
            value:
              '299 - "FLOP Doctor permanently moved to https://flopdoctor.xyz. Update your domain immediately."',
          },
        ],
      },
      {
        source: '/api/:path*',
        headers: API_STD_HEADERS,
      },
      ...['/', '/docs', '/developers', '/about', '/privacy', '/contact'].map((source) => ({
        source,
        headers: [
          { key: 'Vary', value: 'Accept' },
          {
            key: 'Link',
            value:
              '<https://flopdoctor.xyz/docs>; rel="service-doc", <https://flopdoctor.xyz/openapi.json>; rel="service-desc", <https://flopdoctor.xyz/llms.txt>; rel="describedby", <https://flopdoctor.xyz/mcp>; rel="mcp-server"',
          },
        ],
      })),
      // Explicit Cloudflare Edge CDN cache headers on flopdoctor.xyz (Vercel strips s-maxage before Cloudflare)
      ...[
        '/api/v1/pick',
        '/api/v1/leaderboard',
        '/api/v1/tips',
        '/api/v1/oracle',
        '/api/v1/incidents',
        '/api/v1/settlements',
        '/api/v1/rpc-health',
        '/api/v1/summary',
        '/summary.md',
        '/api/miners',
        '/api/network',
      ].map((source) => ({
        source,
        has: [{ type: 'host', value: CANONICAL_HOST }],
        headers: CF_CACHE_180,
      })),
      ...[
        '/api/v1/market',
        '/api/v1/stake-radar',
        '/api/v1/history',
        '/api/v1/rescue-radar',
        '/api/v1/da-health',
        '/api/v1/integrity',
        '/api/upgrade',
        '/api/badge/:path*',
      ].map((source) => ({
        source,
        has: [{ type: 'host', value: CANONICAL_HOST }],
        headers: CF_CACHE_240,
      })),
      ...[
        '/api/diagnose',
        '/api/agent',
        '/api/v1/validator/:path*',
        '/api/v1/wallet/:path*',
        '/api/v1/fleet',
        '/api/v1/channel/:path*',
        '/api/v1/optimize',
        '/api/v1/preflight',
        '/api/v1/triage',
        '/api/v1/evidence',
      ].map((source) => ({
        source,
        has: [{ type: 'host', value: CANONICAL_HOST }],
        headers: CF_CACHE_60,
      })),
      ...['/openapi.json', '/.well-known/:path*', '/llms.txt', '/llms-full.txt'].map((source) => ({
        source,
        has: [{ type: 'host', value: CANONICAL_HOST }],
        headers: CF_CACHE_STATIC,
      })),
    ];
  },
  async redirects() {
    // Seamless 308 redirects for human browsers & discovery manifests hitting legacy vercel.app
    return [
      {
        source: '/',
        has: [{ type: 'host', value: LEGACY_HOST }],
        destination: `${CANONICAL_ORIGIN}/`,
        permanent: true,
      },
      {
        source: '/summary.md',
        has: [{ type: 'host', value: LEGACY_HOST }],
        destination: `${CANONICAL_ORIGIN}/summary.md`,
        permanent: true,
      },
      {
        source: '/llms.txt',
        has: [{ type: 'host', value: LEGACY_HOST }],
        destination: `${CANONICAL_ORIGIN}/llms.txt`,
        permanent: true,
      },
      {
        source: '/llms-full.txt',
        has: [{ type: 'host', value: LEGACY_HOST }],
        destination: `${CANONICAL_ORIGIN}/llms-full.txt`,
        permanent: true,
      },
      {
        source: '/openapi.json',
        has: [{ type: 'host', value: LEGACY_HOST }],
        destination: `${CANONICAL_ORIGIN}/openapi.json`,
        permanent: true,
      },
      {
        source: '/sitemap.xml',
        has: [{ type: 'host', value: LEGACY_HOST }],
        destination: `${CANONICAL_ORIGIN}/sitemap.xml`,
        permanent: true,
      },
      {
        source: '/robots.txt',
        has: [{ type: 'host', value: LEGACY_HOST }],
        destination: `${CANONICAL_ORIGIN}/robots.txt`,
        permanent: true,
      },
      {
        source: '/.well-known/:path*',
        has: [{ type: 'host', value: LEGACY_HOST }],
        destination: `${CANONICAL_ORIGIN}/.well-known/:path*`,
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [
        // Hard-migrate ALL API & MCP traffic on legacy flop-miner-doctor.vercel.app to a 24h edge-cached 410 migration notice
        {
          source: '/api/:path((?!moved).*)',
          has: [{ type: 'host', value: LEGACY_HOST }],
          destination: '/api/moved?from=/api/:path',
        },
        {
          source: '/mcp',
          has: [{ type: 'host', value: LEGACY_HOST }],
          destination: '/api/moved?from=/mcp',
        },
      ],
      afterFiles: [
        { source: '/mcp', destination: '/api/mcp' },
        { source: '/summary.md', destination: '/api/v1/summary' },
        { source: '/developers', destination: '/docs' },
        { source: '/.well-known/agent-card.json', destination: '/.well-known/agent.json' },
        { source: '/api/offers', destination: '/api/session-offers' },
      ],
    };
  },
};

export default nextConfig;
