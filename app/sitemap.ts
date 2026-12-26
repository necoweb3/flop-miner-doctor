import type { MetadataRoute } from 'next';

const BASE = 'https://flop-miner-doctor.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${BASE}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${BASE}/openapi.json`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${BASE}/llms.txt`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${BASE}/llms-full.txt`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/.well-known/mcp/server-card.json`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/.well-known/agent.json`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
  ];
}
