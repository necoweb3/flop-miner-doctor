import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://flopdoctor.xyz'),
  alternates: {
    canonical: 'https://flopdoctor.xyz',
  },
  title: 'FLOP Doctor v5.0 | FLOP Network Protocol Observatory, Rescue Radar, DA Health & 25-Tool MCP',
  description:
    'FLOP Doctor (flopdoctor.xyz): 100% read-only FLOP Network Protocol Observatory & AI Intelligence OS: Network-Wide Deadlocked Channel Rescue Radar (/api/v1/rescue-radar), Live DA Custody & Consensus Observatory (/api/v1/da-health), Block-Anchored GitHub Evidence Bundles (/api/v1/evidence), Protocol Decentralization & Model Demand Integrity (/api/v1/integrity), 30-Day Telemetry History, 0-100 Health Score, Live SVG Badges, 24/7 Watchdog, 30+ Issue Triage, Pre-Flight Gate, Channel Inspector, Live worker.env Optimizer, and Remote HTTP + 25-tool/8-resource/6-prompt MCP.',
  keywords: [
    'FLOP Doctor',
    'flopdoctor.xyz',
    'FLOP Network',
    'FLOP Testnet',
    'FLOP_INDEXER_URL',
    'flop-miner-doctor',
    'FLOP Oracle',
    'gpu-probe-v1',
    'MinerBlockReward',
    'SettlementExceedsCalibrationCap',
    'agent_spend_missing',
    'Agent Channel Rescue',
    'Validator Diagnostics',
    'MCP server',
    'OpenAPI',
    'Substrate diagnostics',
  ],
  openGraph: {
    type: 'website',
    siteName: 'FLOP Doctor',
    url: 'https://flopdoctor.xyz',
    title: 'FLOP Doctor v5.0 | FLOP Protocol Observatory, Rescue Radar, DA Health & 25-Tool MCP',
    description:
      '100% read-only FLOP Network Protocol Observatory at flopdoctor.xyz: Network-Wide Deadlocked Channel Rescue Radar, Live DA Custody & Consensus Observatory, Block-Anchored GitHub Support Evidence, Decentralization & Integrity, 30d History, 0-100 Health Score, SVG Badges & 25-tool/8-resource/6-prompt MCP.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FLOP Doctor v5.0 | FLOP Protocol Observatory, Rescue Radar & 25-Tool MCP',
    description:
      'FLOP Testnet Network-Wide Rescue Radar, Live DA Custody & Consensus Observatory, Block-Anchored Support Evidence, Decentralization Gini & 25-Tool MCP at flopdoctor.xyz.',
  },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'FLOP Doctor',
  alternateName: 'flop-miner-doctor',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Web, Linux, macOS, Windows (Node.js 18+)',
  softwareVersion: '5.0.0',
  license: 'https://opensource.org/licenses/MIT',
  isAccessibleForFree: true,
  url: 'https://flopdoctor.xyz',
  codeRepository: 'https://github.com/necoweb3/flop-miner-doctor',
  description:
    'FLOP Doctor (flopdoctor.xyz): 100% read-only FLOP Network Protocol Observatory & AI Intelligence OS: Network-Wide Deadlocked Channel Rescue Radar, Live DA Custody & Consensus Observatory, Block-Anchored GitHub Evidence Bundles, Decentralization & Model Demand Integrity, 30-Day Telemetry History, 6-Pillar 0-100 Health Score, Live SVG Badges, 24/7 Watchdog, 30+ Issue Triage, Pre-Flight Gate, Channel Inspector, Live worker.env Optimizer, 5-source FLOP_INDEXER_URL, OpenAPI 3.1, Tier-1 Remote HTTP + stdio MCP (25 tools + 8 resources + 6 prompts), and zero-dep Node.js 18+ CLI.',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
