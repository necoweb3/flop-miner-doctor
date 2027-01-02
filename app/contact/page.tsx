import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Contact & Security Disclosure | FLOP Doctor',
  description:
    'Contact FLOP Doctor maintainer necoweb3 for bug reports, protocol observatory requests, security disclosures, or FLOP Network Testnet integration support.',
  alternates: { canonical: 'https://flopdoctor.xyz/contact' },
};

export default function ContactPage() {
  return (
    <main className="workspace" style={{ maxWidth: '860px', margin: '28px auto', padding: '0 20px 56px', display: 'grid', gap: '18px' }}>
      <div className="mono">
        <Link href="/" className="btn btn-xs">Back to FLOP Doctor Console</Link>
      </div>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h1 className="panel-title">Contact &amp; Security Disclosure</h1>
            <span className="panel-meta mono">Maintained by necoweb3 · Independent FLOP Ecosystem Builder</span>
          </div>
        </div>
        <div className="panel-body" style={{ display: 'grid', gap: '14px', fontSize: '13.5px', lineHeight: 1.7, color: 'var(--text-2)' }}>
          <p style={{ margin: 0 }}>
            FLOP Doctor is maintained in the open by necoweb3 as public-goods infrastructure for FLOP Network Testnet miners, AI agents, brokers, validators, and core protocol engineers. Use the official channels below to report bugs, propose new triage signatures or observatory metrics, or coordinate security disclosures.
          </p>
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px' }}>
            <li><strong>GitHub Issues &amp; Pull Requests:</strong>{' '}
              <a href="https://github.com/necoweb3/flop-miner-doctor/issues" target="_blank" rel="noreferrer" style={{ color: 'var(--white)' }}>
                github.com/necoweb3/flop-miner-doctor/issues
              </a>
            </li>
            <li><strong>Security Policy &amp; Private Advisories:</strong>{' '}
              <a href="https://github.com/necoweb3/flop-miner-doctor/blob/main/SECURITY.md" target="_blank" rel="noreferrer" style={{ color: 'var(--white)' }}>
                SECURITY.md
              </a>
            </li>
            <li><strong>Direct Email:</strong> <a href="mailto:bot@flopdoctor.xyz" style={{ color: 'var(--white)' }}>bot@flopdoctor.xyz</a></li>
            <li><strong>X (Twitter):</strong>{' '}
              <a href="https://x.com/necoweb3" target="_blank" rel="noreferrer" style={{ color: 'var(--white)' }}>
                @necoweb3
              </a>
            </li>
          </ul>
          <h2 style={{ fontSize: '14px', color: 'var(--white)', margin: '4px 0 0' }}>Need FLOP Network Support Evidence?</h2>
          <p style={{ margin: 0 }}>
            If you are opening a support issue on <code>flop-labs/network</code> for miner operating-gas top-ups (#4802/#4752), deadlocked agent channel rescue (#4786), or DA custody diagnostics (#4805), generate a cryptographically block-anchored Markdown evidence bundle at{' '}
            <code>GET https://flopdoctor.xyz/api/v1/evidence?address=&lt;YOUR_SS58&gt;&amp;format=md</code> before posting.
          </p>
        </div>
      </section>
      <footer className="mono" style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '12px', color: 'var(--text-3)' }}>
        <Link href="/">Home</Link>
        <Link href="/docs">Docs</Link>
        <Link href="/about">About</Link>
        <Link href="/privacy">Privacy</Link>
      </footer>
    </main>
  );
}
