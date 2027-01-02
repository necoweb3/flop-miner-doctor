import { NextRequest, NextResponse } from 'next/server';

const VALID_HTML_ROUTES = new Set(['/', '/docs', '/developers', '/about', '/contact', '/privacy']);

const LINK_DISCOVERY =
  '<https://flopdoctor.xyz/docs>; rel="service-doc", <https://flopdoctor.xyz/openapi.json>; rel="service-desc", <https://flopdoctor.xyz/llms.txt>; rel="describedby", <https://flopdoctor.xyz/mcp>; rel="mcp-server"';

function wantsMarkdown(req: NextRequest): boolean {
  const accept = (req.headers.get('accept') ?? '').toLowerCase();
  if (!accept.includes('text/markdown')) return false;
  if (!accept.includes('text/html')) return true;
  return accept.indexOf('text/markdown') < accept.indexOf('text/html');
}

function mdResponse(body: string, status = 200): NextResponse {
  return new NextResponse(body, {
    status,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      Vary: 'Accept',
      Link: LINK_DISCOVERY,
      'Cache-Control': status === 200 ? 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' : 'no-store',
      'X-Flop-Doctor-Domain': 'https://flopdoctor.xyz',
    },
  });
}

const HOME_MD = `# FLOP Doctor (v5.1.0) - FLOP Network Protocol Observatory & AI Intelligence OS

> Canonical URL: https://flopdoctor.xyz | Remote Streamable HTTP MCP: https://flopdoctor.xyz/mcp (25 read-only tools, 8 resources, 6 prompts) | OpenAPI 3.1: https://flopdoctor.xyz/openapi.json | Live Briefing: https://flopdoctor.xyz/summary.md

FLOP Doctor is a zero-auth, 100% read-only, Cloudflare edge-cached protocol observatory, diagnostics engine, and 5-source session-offer meta-aggregator for FLOP Network Testnet (runtime \`1014062\`). It never requests private keys, seed phrases, or wallet signatures.

## When to Use FLOP Doctor
- **Protocol & Core Engineering Telemetry:** Inspect network-wide deadlocked channels & zombie capacity (\`/api/v1/rescue-radar\`), live DA custody & 32-seat producer consensus (\`/api/v1/da-health\`), Period reward Gini decentralization & model organic demand (\`/api/v1/integrity\`), and 30-day hourly trend history (\`/api/v1/history\`).
- **Automated Error Triage & Pre-Flight Safety:** Paste raw worker, agent, validator, or vLLM errors into \`/api/v1/triage\` (30+ issue signatures) or run a deterministic \`GO / CAUTION / BLOCK\` safety gate via \`/api/v1/preflight\` before signing any on-chain extrinsic.
- **Support Escalation Proofs:** Generate a cryptographically block-anchored GitHub Issue Markdown evidence bundle for any miner, agent, or validator via \`/api/v1/evidence?address=<SS58>&format=md\`.
- **Drop-In Indexer & Miner Routing:** Export \`FLOP_INDEXER_URL=https://flopdoctor.xyz\` for 5-source offer aggregation (\`/api/session-offers\`, SDK \`0.20.0\` \`?lease=1\` compatible) or query \`/api/v1/pick\`.

## Key Documentation & Discovery Links
- Developer Portal & API Reference: https://flopdoctor.xyz/docs
- Live Zero-Parse Chain Briefing: https://flopdoctor.xyz/summary.md
- Agent Instructions & Full Index: https://flopdoctor.xyz/llms.txt | https://flopdoctor.xyz/llms-full.txt
- OpenAPI 3.1 Specification: https://flopdoctor.xyz/openapi.json
- Remote MCP Server (Streamable HTTP): https://flopdoctor.xyz/mcp
- About, Privacy & Contact: https://flopdoctor.xyz/about | https://flopdoctor.xyz/privacy | https://flopdoctor.xyz/contact
- Source Code & CLI (\`npx -y flop-miner-doctor@latest\`): https://github.com/necoweb3/flop-miner-doctor
`;

const DOCS_MD = `# FLOP Doctor Developer Portal & API Documentation (v5.1.0)

> Base URL: \`https://flopdoctor.xyz\` | Authentication: None (100% read-only public telemetry) | Rate Limit: 60 requests / 10s per IP (\`RateLimit-Limit: 60\`, \`RateLimit-Policy: 60;w=10\`, HTTP \`429\` with \`Retry-After\`) | API Version: \`v1\` (\`X-API-Version: 1\`)

## Quickstart (Zero Auth)
\`\`\`bash
curl -sS https://flopdoctor.xyz/summary.md
curl -sS https://flopdoctor.xyz/api/v1/rescue-radar?format=md
curl -sS https://flopdoctor.xyz/api/v1/da-health?format=md
curl -sS https://flopdoctor.xyz/api/v1/integrity?format=md
curl -sS "https://flopdoctor.xyz/api/v1/evidence?address=<SS58>&format=md"
\`\`\`

## Remote MCP Server (Zero Install)
Connect any MCP client (Claude, Cursor, Windsurf, Codex, HOL Guard) to \`https://flopdoctor.xyz/mcp\` (Streamable HTTP) or run locally via \`npx -y -p flop-miner-doctor flop-miner-doctor-mcp\`. All 25 tools declare \`readOnlyHint: true\`.

## Versioning & Deprecation Policy
- All stable REST endpoints live under \`/api/v1/*\` with \`X-API-Version: 1\`.
- Breaking changes are introduced under a new path version (\`/api/v2/*\`) with at least 30 days notice via RFC 8594 \`Deprecation\` and \`Sunset\` headers and changelog announcements at https://flopdoctor.xyz/llms.txt.
- Legacy host \`flop-miner-doctor.vercel.app\` returns HTTP \`410 Gone\` with canonical migration metadata pointing to \`https://flopdoctor.xyz\`.

## Complete OpenAPI 3.1 Schema
- Machine-readable spec with typed JSON response & error schemas: https://flopdoctor.xyz/openapi.json
`;

const ABOUT_MD = `# About FLOP Doctor

FLOP Doctor (https://flopdoctor.xyz) is an open-source, community-built, 100% read-only protocol observatory and AI intelligence layer for the FLOP Network Testnet.

## Mission & Architecture
- **Public Goods Infrastructure:** Provide miners, AI agents, brokers, validators, and FLOP Labs protocol engineers with sub-100ms Cloudflare edge-cached on-chain observability, deadlocked-channel rescue tooling, DA custody health audits, and reproducible decentralization telemetry.
- **Strictly Read-Only Security Posture:** Zero wallet connection, zero private key handling, zero transaction signing, and strict SSRF/shell-injection hardening validated by automated unit tests on every commit.
- **Open Source:** MIT-licensed at https://github.com/necoweb3/flop-miner-doctor and published to npm (\`flop-miner-doctor\`), the Official MCP Registry (\`io.github.necoweb3/flop-miner-doctor\`), and HOL Guard.
`;

const PRIVACY_MD = `# FLOP Doctor Privacy Policy

FLOP Doctor (https://flopdoctor.xyz) is designed for zero-knowledge, zero-PII operation.

- **No Accounts or Cookies:** FLOP Doctor requires no sign-up, login, API key, or session cookie.
- **No Private Keys:** Never paste private keys, mnemonics, or bearer tokens into FLOP Doctor URLs or endpoints; every route operates solely on public on-chain SS58 addresses, channel IDs, and public HTTP health endpoints.
- **Infrastructure Logging:** Public HTTP requests pass through Cloudflare Edge CDN (for caching and 60 req/10s DDoS/rate-limit protection) and Vercel Serverless Functions. Aggregate privacy-preserving pageview counts are collected without cross-site tracking or selling user data.
- **Contact:** Privacy or security inquiries can be submitted via https://flopdoctor.xyz/contact or https://github.com/necoweb3/flop-miner-doctor/security.
`;

const CONTACT_MD = `# Contact & Security Disclosure - FLOP Doctor

- **Maintainer:** necoweb3 (independent FLOP Network ecosystem builder)
- **GitHub Repository & Bug Reports:** https://github.com/necoweb3/flop-miner-doctor/issues
- **Security Policy:** https://github.com/necoweb3/flop-miner-doctor/blob/main/SECURITY.md
- **Email:** bot@flopdoctor.xyz
- **X (Twitter):** https://x.com/necoweb3
- **Verified Support Evidence Tool:** For FLOP Network Testnet top-up, deadlock rescue (#4786), or DA (#4805) support tickets, generate a block-anchored proof via \`GET https://flopdoctor.xyz/api/v1/evidence?address=<SS58>&format=md\`.
`;

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (wantsMarkdown(req)) {
    if (pathname === '/') return mdResponse(HOME_MD, 200);
    if (pathname === '/docs' || pathname === '/developers') return mdResponse(DOCS_MD, 200);
    if (pathname === '/about') return mdResponse(ABOUT_MD, 200);
    if (pathname === '/privacy') return mdResponse(PRIVACY_MD, 200);
    if (pathname === '/contact') return mdResponse(CONTACT_MD, 200);

    // Agent-friendly HTTP 404 Markdown body for nonexistent paths
    const notFoundMd = `# 404 Not Found - FLOP Doctor

The requested path \`${pathname}\` does not exist on \`https://flopdoctor.xyz\`.

## Valid Resources & Discovery Endpoints
- Homepage & Protocol Observatory: https://flopdoctor.xyz/
- Developer Portal & API Docs: https://flopdoctor.xyz/docs
- Live Zero-Parse Chain Briefing: https://flopdoctor.xyz/summary.md
- Agent Instructions (\`llms.txt\`): https://flopdoctor.xyz/llms.txt
- OpenAPI 3.1 Specification: https://flopdoctor.xyz/openapi.json
- Sitemap: https://flopdoctor.xyz/sitemap.xml
- Remote MCP Server (Streamable HTTP): https://flopdoctor.xyz/mcp
`;
    return mdResponse(notFoundMd, 404);
  }

  const res = NextResponse.next();
  if (VALID_HTML_ROUTES.has(pathname)) {
    const existingVary = res.headers.get('vary');
    if (!existingVary) {
      res.headers.set('Vary', 'Accept');
    } else if (!existingVary.toLowerCase().includes('accept')) {
      res.headers.set('Vary', `${existingVary}, Accept`);
    }
    res.headers.set('Link', LINK_DISCOVERY);
  }
  return res;
}

export const config = {
  matcher: [
    '/((?!_next/|api/|mcp$|summary\\.md$|openapi\\.json$|sitemap\\.xml$|robots\\.txt$|llms\\.txt$|llms-full\\.txt$|\\.well-known/|icon\\.svg$|opengraph-image|twitter-image|favicon\\.ico$).*)',
  ],
};
