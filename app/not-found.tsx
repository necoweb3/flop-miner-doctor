import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="workspace" style={{ maxWidth: '820px', margin: '48px auto', padding: '0 20px' }}>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h1 className="panel-title">404 - Resource Not Found</h1>
            <span className="panel-meta mono">FLOP Doctor Protocol Observatory (flopdoctor.xyz)</span>
          </div>
        </div>
        <div className="panel-body" style={{ display: 'grid', gap: '14px', lineHeight: 1.65 }}>
          <p style={{ margin: 0, color: 'var(--text-2)' }}>
            The requested route does not exist on FLOP Doctor. Use the canonical discovery endpoints below for live FLOP Network Testnet diagnostics, API documentation, and MCP integration.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }} className="mono">
            <Link href="/" className="btn btn-xs">Home Console</Link>
            <Link href="/docs" className="btn btn-xs">API &amp; MCP Docs</Link>
            <a href="/summary.md" className="btn btn-xs">/summary.md</a>
            <a href="/openapi.json" className="btn btn-xs">/openapi.json</a>
            <a href="/llms.txt" className="btn btn-xs">/llms.txt</a>
            <a href="/sitemap.xml" className="btn btn-xs">/sitemap.xml</a>
          </div>
        </div>
      </section>
    </main>
  );
}
