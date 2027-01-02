import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'About FLOP Doctor | FLOP Network Protocol Observatory',
  description:
    'About FLOP Doctor (flopdoctor.xyz): independent, MIT open-source, 100% read-only protocol observatory, AI diagnostics engine, and public-goods telemetry infrastructure for FLOP Network Testnet.',
  alternates: { canonical: 'https://flopdoctor.xyz/about' },
};

export default function AboutPage() {
  return (
    <main className="workspace" style={{ maxWidth: '860px', margin: '28px auto', padding: '0 20px 56px', display: 'grid', gap: '18px' }}>
      <div className="mono">
        <Link href="/" className="btn btn-xs">Back to FLOP Doctor Console</Link>
      </div>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h1 className="panel-title">About FLOP Doctor</h1>
            <span className="panel-meta mono">Open-Source Public Goods Infrastructure for FLOP Network Testnet</span>
          </div>
        </div>
        <div className="panel-body" style={{ display: 'grid', gap: '14px', fontSize: '13.5px', lineHeight: 1.7, color: 'var(--text-2)' }}>
          <p style={{ margin: 0 }}>
            FLOP Doctor (formerly FLOP Miner Doctor) is an independent, MIT-licensed, 100% read-only Protocol Observatory and AI Intelligence Operating System built for the FLOP Network Testnet ecosystem. It gives GPU miners, autonomous AI agents, session brokers, validators, and FLOP Labs core protocol engineers real-time, edge-cached visibility into Substrate on-chain state without ever requesting private keys, seed phrases, or wallet signatures.
          </p>
          <h2 style={{ fontSize: '14px', color: 'var(--white)', margin: '4px 0 0' }}>What FLOP Doctor Solves</h2>
          <p style={{ margin: 0 }}>
            Operating decentralized AI compute infrastructure involves tight interactions across Substrate runtime fee multipliers, data-availability custody shards, 32-seat block producer committees, D-0418 capacity staking floors, and session-offer expiration margins. FLOP Doctor consolidates live RPC storage queries, finalized-block event decoding, 5-source offer meta-aggregation, and 30+ GitHub issue triage rules into sub-100ms Cloudflare-cached REST endpoints, an interactive web console, a zero-dependency Node.js CLI, and a Tier-1 Model Context Protocol (MCP) server listed on the Official MCP Registry and HOL Guard.
          </p>
          <h2 style={{ fontSize: '14px', color: 'var(--white)', margin: '4px 0 0' }}>Live Ecosystem Impact &amp; Architecture (v5.3)</h2>
          <p style={{ margin: 0 }}>
            FLOP Doctor runs on a dedicated 24/7 Frankfurt persistent observatory fronted by Cloudflare Edge CDN (strict Origin ECC TLS), serving 275,000+ daily edge requests across 2,700+ tracked Testnet miners and 650+ validators. Both <code>flopdoctor.xyz</code> and <code>flopdoctor.xyz/mcp</code> score 100/100 on the public Is Agentic benchmark, and the 27-tool / 9-resource / 6-prompt MCP server is published on the Official MCP Registry and approved in the HOL Guard native catalog.
          </p>
          <h2 style={{ fontSize: '14px', color: 'var(--white)', margin: '4px 0 0' }}>Security &amp; Neutrality Principles</h2>
          <p style={{ margin: 0 }}>
            Every tool exposed by FLOP Doctor declares <code>readOnlyHint: true</code>. All metrics such as Period reward Gini coefficients, pair concentration ratios, DA endpoint hygiene, and deadlocked escrow counts are computed objectively and reproducibly from public on-chain storage at cited block heights. Source code, SSRF and shell-injection defense tests, and automated CI checks are publicly auditable at{' '}
            <a href="https://github.com/necoweb3/flop-miner-doctor" target="_blank" rel="noreferrer" style={{ color: 'var(--white)' }}>
              github.com/necoweb3/flop-miner-doctor
            </a>.
          </p>
        </div>
      </section>
      <footer className="mono" style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '12px', color: 'var(--text-3)' }}>
        <Link href="/">Home</Link>
        <Link href="/docs">Docs</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/contact">Contact</Link>
      </footer>
    </main>
  );
}
