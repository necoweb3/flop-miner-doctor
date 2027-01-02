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
  title: 'FLOP Doctor | FLOP Testnet Intelligence OS, GPU Economics, Stake Radar & 16-Tool MCP',
  description:
    'FLOP Doctor (flopdoctor.xyz): 100% read-only FLOP Network Testnet Intelligence OS: Live GPU Tier & Model Economics (/api/v1/market), Fleet-Wide D-0418 Stake Floor Radar (#4782), Multi-Miner Fleet Watchtower (/api/v1/fleet), Same-GPU Peer Benchmarks, Auto-Detected Incidents, Validator & DA Diagnostics, Live Tip & Mempool Radar, 5-source SDK 0.20.0 FLOP_INDEXER_URL, and Remote HTTP + 16-tool stdio MCP.',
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
    title: 'FLOP Doctor v4.0 | FLOP Testnet Intelligence OS, GPU Market, Stake Radar & 16-Tool MCP',
    description:
      '100% read-only FLOP Testnet Intelligence OS at flopdoctor.xyz: Live GPU Tier & Model Economics, Fleet-Wide D-0418 Stake Radar (#4782), Multi-Miner Fleet Watchtower, Same-GPU Peer Benchmarks, Auto-Detected Incidents, Validator & DA Audit, Live Tips, 5-source FLOP_INDEXER_URL & Remote HTTP + 16-tool MCP.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FLOP Doctor v4.0 | FLOP Testnet Intelligence OS, GPU Market & 16-Tool MCP',
    description:
      'FLOP Testnet GPU Tier & Model Economics (/api/v1/market), D-0418 Stake Floor Radar (#4782), Fleet Watchtower (/api/v1/fleet), Same-GPU Peer Benchmarks, Incidents, Live Tips, 5-source FLOP_INDEXER_URL & 16-Tool MCP at flopdoctor.xyz.',
  },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'FLOP Doctor',
  alternateName: 'flop-miner-doctor',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Web, Linux, macOS, Windows (Node.js 18+)',
  softwareVersion: '4.0.0',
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
