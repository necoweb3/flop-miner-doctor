import type { MetadataRoute } from 'next';

const BASE = 'https://flopdoctor.xyz';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${BASE}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${BASE}/docs`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${BASE}/developers`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/summary.md`, lastModified: now, changeFrequency: 'hourly', priority: 0.95 },
    { url: `${BASE}/openapi.json`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${BASE}/llms.txt`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${BASE}/llms-full.txt`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/.well-known/mcp.json`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/.well-known/mcp/server-card.json`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/.well-known/agent.json`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE}/privacy`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE}/contact`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
  ];
}
