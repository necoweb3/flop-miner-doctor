import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy Policy | FLOP Doctor',
  description:
    'FLOP Doctor Privacy Policy: zero accounts, zero cookies, zero private keys, zero PII storage, and transparent Cloudflare Edge CDN & Vercel operational handling.',
  alternates: { canonical: 'https://flopdoctor.xyz/privacy' },
};

export default function PrivacyPage() {
  return (
    <main className="workspace" style={{ maxWidth: '860px', margin: '28px auto', padding: '0 20px 56px', display: 'grid', gap: '18px' }}>
      <div className="mono">
        <Link href="/" className="btn btn-xs">Back to FLOP Doctor Console</Link>
      </div>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h1 className="panel-title">Privacy Policy</h1>
            <span className="panel-meta mono">Effective 2027 · Zero Accounts · Zero Cookies · Zero Private Keys</span>
          </div>
        </div>
        <div className="panel-body" style={{ display: 'grid', gap: '14px', fontSize: '13.5px', lineHeight: 1.7, color: 'var(--text-2)' }}>
          <p style={{ margin: 0 }}>
            FLOP Doctor (https://flopdoctor.xyz) is engineered to operate with zero personal data collection. You do not create an account, log in, connect a crypto wallet, or supply an API key to use any web view, REST endpoint, CLI flag, or MCP tool.
          </p>
          <h2 style={{ fontSize: '14px', color: 'var(--white)', margin: '4px 0 0' }}>Public On-Chain Inputs Only</h2>
          <p style={{ margin: 0 }}>
            Inputs submitted to diagnostic endpoints (such as public SS58 miner, agent, or validator addresses, 0x compute channel IDs, or public HTTPS endpoint URLs) are used exclusively in memory to query public FLOP Network Testnet RPC nodes and public health endpoints. Never include private keys, mnemonic seed phrases, or secret bearer tokens in URLs or query parameters. Local browser watchlists are stored strictly in your own browser localStorage and never uploaded to a backend database.
          </p>
          <h2 style={{ fontSize: '14px', color: 'var(--white)', margin: '4px 0 0' }}>Edge CDN, Rate Limiting &amp; Aggregate Metrics</h2>
          <p style={{ margin: 0 }}>
            HTTP traffic to flopdoctor.xyz passes through Cloudflare Edge CDN (for response caching, TLS termination, and 60 req/10s abuse rate limiting) and Vercel Serverless Functions (for origin computation). We use privacy-preserving aggregate pageview telemetry without third-party advertising trackers or cross-site cookies, and we never sell, rent, or broker traffic data. For privacy or security questions, reach out via <Link href="/contact" style={{ color: 'var(--white)' }}>/contact</Link>.
          </p>
        </div>
      </section>
      <footer className="mono" style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '12px', color: 'var(--text-3)' }}>
        <Link href="/">Home</Link>
        <Link href="/docs">Docs</Link>
        <Link href="/about">About</Link>
        <Link href="/contact">Contact</Link>
      </footer>
    </main>
  );
}
