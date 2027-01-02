import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'FLOP Doctor API, MCP & CLI Developer Portal',
  description:
    'Official FLOP Doctor Developer Portal and REST API documentation (v5.1): zero-auth Cloudflare edge-cached FLOP Network Testnet endpoints, 25-tool Streamable HTTP MCP server, SDK 0.20.0 FLOP_INDEXER_URL integration, rate limits, and versioning policy.',
  alternates: { canonical: 'https://flopdoctor.xyz/docs' },
};

const ENDPOINTS = [
  ['GET /summary.md', 'Zero-parse Markdown briefing of live chain, gas, tips, faucet, RPCs, and top picks'],
  ['GET /api/v1/leaderboard', '24h Verified Miner Reliability Leaderboard for brokers & routers (#4839) with #4838 block-time effective G_n/s cap (?format=md)'],
  ['GET|POST|DELETE /api/v1/alerts', '24/7 read-only Watchdog Alerts for Discord, HTTPS webhooks & Telegram (gas drops, faucet open, zombie slots, #4782 stake)'],
  ['GET /api/v1/rescue-radar', 'Network-wide expired zombie capacity & #4786 deadlocked-agent rescue radar + batchAll call (?format=md)'],
  ['GET /api/v1/da-health', 'Live DA custody volume (blobs, TB, deposits), endpoint hygiene & 32-seat producer consensus (?format=md)'],
  ['GET /api/v1/evidence?address=<SS58>', 'Cryptographically block-anchored GitHub Issue Markdown support evidence bundle (?type=auto|topup|rescue|da&format=md)'],
  ['GET /api/v1/integrity', 'Objective Period reward Gini decentralization, Top-500 gas runway, pair concentration & #4798 model demand (?format=md)'],
  ['GET /api/v1/history?hours=24', '30-day rolling hourly FLOP Testnet telemetry time-series (gas dips, faucet runway days, health score, miners)'],
  ['GET /api/v1/triage?error=<TEXT>', '30+ issue signature error & log triage engine with automatic SS58 and 0x channel ID extraction'],
  ['GET /api/v1/preflight?action=open', 'Deterministic GO/CAUTION/BLOCK safety gate before signing open, timeout, settle, claim, or upgrade extrinsics'],
  ['GET /api/v1/channel/<0xID>', 'Single-channel on-chain inspector (#4784 post-deadline timeout rule, #4786 rescue math, D-0542 zero-work drop)'],
  ['GET /api/v1/optimize?gpu=a6000', 'Data-driven worker.env optimizer generating exact 18-decimal BigInt plancks & D-0418 stake floor (?format=env)'],
  ['GET /api/v1/oracle', '1-call FLOP Testnet Oracle (head, gas multiplier, tips, faucet/sponsor queue, 3-pool vouchers, fastest RPC)'],
  ['GET /api/v1/tips?blocks=8', 'Live finalized-block priority tips, mortal era advice (#4401) & mempool spam radar (#4621)'],
  ['GET /api/v1/incidents', 'Auto-detected live network incidents & 6-pillar 0-100 Testnet Health Score'],
  ['GET /api/v1/pick?model=14b&maxFlop=2.5', '5-source smart miner router with 30-block expiry margin, zombie filtering & Broker/SDK modes'],
  ['GET /api/session-offers', 'Drop-in FLOP_INDEXER_URL meta-aggregator compatible with @flop-labs/sdk@0.20.0 ?lease=1 & CLI 0.15.1'],
  ['GET /api/v1/market', 'Live GPU tier & model economics across 2,600+ active FLOP Testnet miners'],
  ['GET /api/v1/stake-radar', 'Fleet-wide D-0418 (#4782) under-bonded and zero-margin miner stake radar'],
  ['GET /api/v1/settlements?blocks=10', 'Live on-chain realized computeChannel.Settled tape including utility.forceBatch efficiency'],
  ['GET /api/v1/rpc-health', 'Multi-RPC latency & -40,000 block archive-state verification (#4592)'],
  ['GET /api/v1/validator/<SS58>', 'Validator session set, keys, stake floor, 32-seat producer committee (#4717) & DA endpoint (#4743) audit'],
  ['GET /api/v1/wallet/<SS58>', 'Unified 3-role (Miner + Agent + Validator) balance and 3-pool voucher share inspector'],
  ['GET /api/diagnose?miner=<SS58>', 'Deep miner diagnostic with same-GPU peer benchmark, D-0418 margin & P0-P2 priority actions'],
  ['GET /api/agent?agent=<SS58>', 'Agent escrow rescue calculator, spend-gate verifier & underwater timeout guard (#4452)'],
  ['GET /api/badge/network', 'Embeddable live SVG status badges (/api/badge/network, /api/badge/miner/<SS58>, /api/badge/validator/<SS58>)'],
  ['POST /mcp', 'Tier-1 Streamable HTTP Model Context Protocol server (27 read-only tools, 9 resources, 6 prompts)'],
];

export default function DocsPage() {
  return (
    <main className="workspace" style={{ maxWidth: '960px', margin: '28px auto', padding: '0 20px 56px', display: 'grid', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }} className="mono">
        <Link href="/" className="btn btn-xs">Back to FLOP Doctor Console</Link>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <a href="/openapi.json" className="btn btn-xs">openapi.json</a>
          <a href="/summary.md" className="btn btn-xs">summary.md</a>
          <a href="/llms.txt" className="btn btn-xs">llms.txt</a>
          <a href="/mcp" className="btn btn-xs">/mcp</a>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h1 className="panel-title">FLOP Doctor API, MCP &amp; CLI Developer Portal (v5.3)</h1>
            <span className="panel-meta mono">Base URL: https://flopdoctor.xyz · Zero Auth · 100% Read-Only · Cloudflare Edge CDN</span>
          </div>
        </div>
        <div className="panel-body" style={{ display: 'grid', gap: '16px', fontSize: '13.5px', lineHeight: 1.65, color: 'var(--text-2)' }}>
          <p style={{ margin: 0 }}>
            FLOP Doctor provides a zero-authentication, strictly read-only REST API, Streamable HTTP MCP server, drop-in FLOP_INDEXER_URL aggregator, and zero-dependency Node.js CLI for FLOP Network Testnet (runtime 1014062). All endpoints support CORS (*), standard RFC rate-limit headers, and token-efficient Markdown output via ?format=md or Accept: text/markdown.
          </p>

          <div>
            <h2 style={{ fontSize: '14px', color: 'var(--white)', margin: '0 0 8px' }}>Authentication, Rate Limits &amp; Caching</h2>
            <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '4px' }}>
              <li><strong>Authentication:</strong> None required. Every API route and MCP tool is strictly read-only and never accepts private keys, mnemonics, or transaction signatures.</li>
              <li><strong>Rate Limiting:</strong> Public endpoints enforce 60 requests per 10 seconds per IP via Cloudflare Edge (excluding embeddable /api/badge/* SVGs). Responses emit <code>RateLimit-Limit: 60</code> and <code>RateLimit-Policy: 60;w=10</code>; bursts receive HTTP <code>429 Too Many Requests</code> with a <code>Retry-After</code> header.</li>
              <li><strong>Edge Caching:</strong> Most observatory and oracle endpoints are cached on Cloudflare Edge CDN for 60s to 240s with <code>stale-while-revalidate</code> for sub-100ms global latency. Pass <code>?lease=1</code> on <code>/api/session-offers</code> only when actively opening a channel under SDK 0.20.0.</li>
            </ul>
          </div>

          <div>
            <h2 style={{ fontSize: '14px', color: 'var(--white)', margin: '0 0 8px' }}>Quickstart Examples (cURL, MCP, CLI &amp; SDK)</h2>
            <pre className="mono" style={{ margin: 0, padding: '12px', background: 'var(--bg-0)', border: '1px solid var(--border-1)', borderRadius: '6px', overflowX: 'auto', fontSize: '12px', color: 'var(--text-1)' }}>
{`# 1. Zero-parse Markdown live network briefing
curl -sS https://flopdoctor.xyz/summary.md

# 2. Live Protocol Observatories (JSON or ?format=md)
curl -sS https://flopdoctor.xyz/api/v1/rescue-radar?format=md
curl -sS https://flopdoctor.xyz/api/v1/da-health?format=md
curl -sS https://flopdoctor.xyz/api/v1/integrity?format=md
curl -sS "https://flopdoctor.xyz/api/v1/evidence?address=<SS58>&format=md"

# 3. Drop-in 5-source FLOP_INDEXER_URL for @flop-labs/sdk@0.20.0 & flop CLI
export FLOP_INDEXER_URL=https://flopdoctor.xyz

# 4. Zero-dependency CLI & local stdio MCP server
npx -y flop-miner-doctor@latest --da-health
npx -y -p flop-miner-doctor flop-miner-doctor-mcp`}
            </pre>
          </div>

          <div>
            <h2 style={{ fontSize: '14px', color: 'var(--white)', margin: '0 0 8px' }}>API Versioning &amp; Deprecation Policy</h2>
            <p style={{ margin: 0 }}>
              All stable machine endpoints live under <code>/api/v1/*</code> and return <code>X-API-Version: 1</code>. Non-breaking additive JSON fields may be appended without bumping the major version. Any breaking change is released under <code>/api/v2/*</code> with at least 30 days of advance notice via RFC 8594 <code>Deprecation</code> and <code>Sunset</code> HTTP headers and announcements in <code>/llms.txt</code> and GitHub Releases. Legacy domain <code>flop-miner-doctor.vercel.app</code> serves HTTP <code>410 Gone</code> with canonical migration metadata directing clients to <code>https://flopdoctor.xyz</code>.
            </p>
          </div>

          <div>
            <h2 style={{ fontSize: '14px', color: 'var(--white)', margin: '0 0 8px' }}>Error Model</h2>
            <p style={{ margin: 0 }}>
              Client and upstream errors (400, 404, 429, 502) return structured JSON objects containing a human-readable <code>error</code> string and optional machine-readable <code>code</code> / <code>resolution</code> fields documented in <a href="/openapi.json" style={{ color: 'var(--white)' }}>/openapi.json</a>. Requests with <code>Accept: text/markdown</code> to unknown routes receive HTTP 404 with a Markdown discovery guide.
            </p>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Public Endpoints Directory (OpenAPI 3.1)</h2>
            <span className="panel-meta mono">{ENDPOINTS.length} primary interfaces · 100% typed in /openapi.json</span>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Endpoint</th>
                <th>Purpose</th>
              </tr>
            </thead>
            <tbody>
              {ENDPOINTS.map(([ep, desc]) => (
                <tr key={ep}>
                  <td className="mono" style={{ color: 'var(--white)', whiteSpace: 'nowrap' }}>{ep}</td>
                  <td style={{ color: 'var(--text-2)', fontSize: '12.5px' }}>{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="mono" style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '12px', color: 'var(--text-3)' }}>
        <Link href="/">Home</Link>
        <Link href="/about">About</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/contact">Contact</Link>
        <a href="https://github.com/necoweb3/flop-miner-doctor" target="_blank" rel="noreferrer">GitHub</a>
      </footer>
    </main>
  );
}
