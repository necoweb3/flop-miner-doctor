import Link from 'next/link';
import { Suspense } from 'react';
import { DiagnosticConsole } from '@/components/DiagnosticConsole';

export default function HomePage() {
  return (
    <>
      <Suspense
        fallback={
          <main className="workspace">
            <section className="panel panel-body" style={{ display: 'grid', gap: '10px' }}>
              <div className="mono" style={{ color: 'var(--white)', fontWeight: 600 }}>
                FLOP Doctor v5.3 - Loading Interactive Protocol Observatory...
              </div>
              <p style={{ margin: 0, color: 'var(--text-2)', fontSize: '13px', lineHeight: 1.6 }}>
                100% read-only diagnostics, deadlocked channel rescue radar, DA custody &amp; 32-seat producer consensus monitoring, block-anchored support evidence generator, and 25-tool Streamable HTTP MCP server for FLOP Network Testnet (runtime 1014062).
              </p>
            </section>
          </main>
        }
      >
        <DiagnosticConsole />
      </Suspense>

      <section
        className="workspace"
        aria-label="FLOP Doctor Protocol Observatory Overview and Developer Directory"
        style={{ paddingTop: 0, paddingBottom: '40px' }}
      >
        <div className="panel">
          <div className="panel-head">
            <div>
              <h1 className="panel-title" style={{ fontSize: '15px' }}>
                FLOP Doctor - FLOP Network Protocol Observatory &amp; AI Intelligence OS
              </h1>
              <span className="panel-meta mono">
                Zero-auth · 100% read-only · 24/7 Frankfurt Observatory + Cloudflare Edge CDN · Runtime 1014062 · OpenAPI 3.1 &amp; 27-Tool MCP
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }} className="mono">
              <Link href="/docs" className="btn btn-xs">API &amp; MCP Docs</Link>
              <Link href="/developers" className="btn btn-xs">Developer Portal</Link>
              <a href="/openapi.json" className="btn btn-xs">OpenAPI 3.1</a>
              <a href="/summary.md" className="btn btn-xs">/summary.md</a>
            </div>
          </div>

          <div
            className="panel-body"
            style={{
              display: 'grid',
              gap: '16px',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              fontSize: '13px',
              lineHeight: 1.6,
              color: 'var(--text-2)',
            }}
          >
            <div>
              <h2 style={{ fontSize: '13px', color: 'var(--white)', margin: '0 0 6px', fontWeight: 600 }}>
                Core Protocol Observatories
              </h2>
              <p style={{ margin: 0 }}>
                Inspect live network-wide expired zombie capacity and #4786 deadlocked agent channels with 1-tx permissionless batch rescue calls (/api/v1/rescue-radar), monitor 148M+ DA blobs and 32-seat producer committee health (/api/v1/da-health), track 30-day rolling gas and faucet runway history (/api/v1/history), and audit Period Gini decentralization and #4798 model demand (/api/v1/integrity).
              </p>
            </div>

            <div>
              <h2 style={{ fontSize: '13px', color: 'var(--white)', margin: '0 0 6px', fontWeight: 600 }}>
                AI-Native Diagnostics &amp; Pre-Flight Safety
              </h2>
              <p style={{ margin: 0 }}>
                Triage 30+ live FLOP Testnet error signatures with automatic SS58 and 0x channel extraction (/api/v1/triage), gate on-chain actions with deterministic GO/CAUTION/BLOCK safety checks (/api/v1/preflight), generate exact 18-decimal BigInt worker.env configs (/api/v1/optimize), and export block-anchored GitHub support evidence bundles (/api/v1/evidence).
              </p>
            </div>

            <div>
              <h2 style={{ fontSize: '13px', color: 'var(--white)', margin: '0 0 6px', fontWeight: 600 }}>
                Drop-In Indexer, CLI &amp; Remote MCP
              </h2>
              <p style={{ margin: 0 }}>
                Use FLOP Doctor as a 5-source drop-in FLOP_INDEXER_URL meta-aggregator (/api/session-offers, SDK 0.20.0 ?lease=1 compatible), connect AI assistants to the zero-install Streamable HTTP MCP server at https://flopdoctor.xyz/mcp (25 read-only tools, 8 resources, 6 prompts), or run the zero-dependency CLI via npx -y flop-miner-doctor@latest.
              </p>
            </div>
          </div>

          <div
            style={{
              padding: '10px 16px',
              borderTop: '1px solid var(--border-1)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '14px',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '12px',
              color: 'var(--text-3)',
            }}
            className="mono"
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              <Link href="/docs" style={{ color: 'var(--text-2)' }}>Docs</Link>
              <Link href="/developers" style={{ color: 'var(--text-2)' }}>Developers</Link>
              <Link href="/about" style={{ color: 'var(--text-2)' }}>About</Link>
              <Link href="/privacy" style={{ color: 'var(--text-2)' }}>Privacy</Link>
              <Link href="/contact" style={{ color: 'var(--text-2)' }}>Contact</Link>
              <a href="/llms.txt" style={{ color: 'var(--text-2)' }}>llms.txt</a>
              <a href="/mcp" style={{ color: 'var(--text-2)' }}>MCP Endpoint</a>
              <a href="https://github.com/necoweb3/flop-miner-doctor" target="_blank" rel="noreferrer" style={{ color: 'var(--text-2)' }}>
                GitHub (necoweb3/flop-miner-doctor)
              </a>
            </div>
            <span>MIT Open Source · Never asks for private keys or seed phrases</span>
          </div>
        </div>
      </section>
    </>
  );
}
