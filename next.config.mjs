import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  serverExternalPackages: ['@polkadot/api', '@polkadot/util-crypto'],
  async rewrites() {
    return [
      { source: '/mcp', destination: '/api/mcp' },
      { source: '/summary.md', destination: '/api/v1/summary' },
    ];
  },
};

export default nextConfig;
