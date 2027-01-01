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
  title: 'FLOP Doctor | FLOP Testnet Oracle, Incidents, Validator Audit, Tips & MCP',
  description:
    'FLOP Doctor (flopdoctor.xyz): 100% read-only FLOP Network Testnet Oracle, Auto-Detected Incidents Feed (/api/v1/incidents), Validator & DA Diagnostics, live finalized-block Tip & Mempool Radar (/api/v1/tips), 5-source SDK 0.20.0 ?lease=1 FLOP_INDEXER_URL meta-aggregator, smart /api/v1/pick router, Remote HTTP + 13-tool stdio MCP server, and miner/agent diagnostics.',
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
    title: 'FLOP Doctor v3.8 | FLOP Testnet Oracle, Peer Benchmark, Incidents & 13-Tool MCP',
    description:
      '100% read-only FLOP Testnet infrastructure at flopdoctor.xyz: 1-call Oracle, Auto-Detected Incidents, Same-GPU Peer Benchmark & D-0418 Stake Margin (#4782), Validator & DA Audit, Live Tips & Mempool Radar, 5-source FLOP_INDEXER_URL, smart /pick router, Remote HTTP + 13-tool stdio MCP & zero-dep CLI.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FLOP Doctor v3.8 | FLOP Testnet Oracle, Peer Benchmark, Incidents & MCP',
    description:
      'FLOP Testnet machine-native Oracle, Auto-Detected Incidents, Same-GPU Peer Benchmark, D-0418 Stake Margin (#4782), Validator & DA Audit, live winning tips (/api/v1/tips), 5-source FLOP_INDEXER_URL, Remote HTTP MCP & Miner Doctor at flopdoctor.xyz.',
  },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'FLOP Doctor',
  alternateName: 'flop-miner-doctor',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Web, Linux, macOS, Windows (Node.js 18+)',
  softwareVersion: '3.8.0',
  license: 'https://opensource.org/licenses/MIT',
  isAccessibleForFree: true,
  url: 'https://flopdoctor.xyz',
  codeRepository: 'https://github.com/necoweb3/flop-miner-doctor',
  description:
    'FLOP Doctor (flopdoctor.xyz): Machine-native FLOP Network Testnet Oracle, Auto-Detected Incidents Feed, Validator & DA Diagnostics, Live Block Tip & Mempool Radar, 5-source FLOP_INDEXER_URL meta-aggregator, smart /api/v1/pick miner router, live realized settlements scanner, multi-RPC archive health monitor, OpenAPI 3.1 REST API, Remote Streamable HTTP + 13-tool stdio MCP server, and zero-dependency Node.js 18+ CLI.',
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
