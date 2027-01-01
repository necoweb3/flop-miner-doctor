import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LEGACY_HOST = 'flop-miner-doctor.vercel.app';
const CANONICAL_ORIGIN = 'https://flopdoctor.xyz';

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
              '299 - "FLOP Doctor moved to https://flopdoctor.xyz. Legacy host remains compatible; please migrate to https://flopdoctor.xyz."',
          },
        ],
      },
    ];
  },
  async redirects() {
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
      {
        source: '/api/session-offers',
        has: [{ type: 'host', value: LEGACY_HOST }],
        destination: `${CANONICAL_ORIGIN}/api/session-offers`,
        permanent: true,
      },
      {
        source: '/api/offers',
        has: [{ type: 'host', value: LEGACY_HOST }],
        destination: `${CANONICAL_ORIGIN}/api/session-offers`,
        permanent: true,
      },
      {
        source: '/api/v1/:path*',
        has: [{ type: 'host', value: LEGACY_HOST }],
        destination: `${CANONICAL_ORIGIN}/api/v1/:path*`,
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      { source: '/mcp', destination: '/api/mcp' },
      { source: '/summary.md', destination: '/api/v1/summary' },
      { source: '/.well-known/agent-card.json', destination: '/.well-known/agent.json' },
      { source: '/api/offers', destination: '/api/session-offers' },
    ];
  },
};

export default nextConfig;
