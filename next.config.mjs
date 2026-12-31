import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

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
          { key: 'X-Flop-Doctor-Repo', value: 'https://github.com/necoweb3/flop-miner-doctor' },
        ],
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
