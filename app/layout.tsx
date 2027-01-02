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
  title: 'FLOP Doctor | AI-Native FLOP Testnet OS, 30d History, SVG Badges & 21-Tool MCP',
  description:
    'FLOP Doctor (flopdoctor.xyz): 100% read-only AI-Native FLOP Network Testnet OS: 30-Day Telemetry History (/api/v1/history), 6-Pillar 0-100 Health Score, Embeddable Live SVG Badges (/api/badge/*), 24/7 Proactive CLI Watchdog (--watch --webhook), Auto-Extracting Error Triage (/api/v1/triage), Pre-Flight Gate (/api/v1/preflight), On-Chain Channel Inspector (/api/v1/channel), Live worker.env Optimizer (/api/v1/optimize), GPU Economics, Fleet-Wide D-0418 Stake Radar (#4782), 5-source FLOP_INDEXER_URL, and Remote HTTP + 21-tool/6-resource/6-prompt MCP.',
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
    title: 'FLOP Doctor v4.3 | AI-Native FLOP Testnet OS, 30d History, Badges & 21-Tool MCP',
    description:
      '100% read-only AI-Native FLOP Testnet OS at flopdoctor.xyz: 30-Day Telemetry History, 0-100 Health Score, Live SVG Badges, 24/7 CLI Watchdog, Error Triage, Pre-Flight Gate, Channel Inspector, Live worker.env Optimizer, GPU Economics, D-0418 Stake Radar (#4782) & 21-tool/6-resource/6-prompt MCP.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FLOP Doctor v4.3 | AI-Native FLOP Testnet OS, 30d History & 21-Tool MCP',
    description:
      'FLOP Testnet 30d Telemetry History, 0-100 Health Score, Live SVG Badges, 24/7 CLI Watchdog, AI Error Triage, Pre-Flight Gate, Channel Inspector, Optimizer & 21-Tool MCP at flopdoctor.xyz.',
  },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'FLOP Doctor',
  alternateName: 'flop-miner-doctor',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Web, Linux, macOS, Windows (Node.js 18+)',
  softwareVersion: '4.3.0',
  license: 'https://opensource.org/licenses/MIT',
  isAccessibleForFree: true,
  url: 'https://flopdoctor.xyz',
  codeRepository: 'https://github.com/necoweb3/flop-miner-doctor',
  description:
    'FLOP Doctor (flopdoctor.xyz): AI-native FLOP Network Testnet OS: 30-Day Telemetry History, 6-Pillar 0-100 Health Score, Live Embeddable SVG Badges, 24/7 Proactive CLI Watchdog, Auto-Extracting Error Triage, Action Pre-Flight Gate, On-Chain Channel Inspector, Live worker.env Optimizer, GPU Tier Economics, Fleet-Wide D-0418 Stake Radar (#4782), Fleet Watchtower, Validator & DA Audit, Live Tips, 5-source FLOP_INDEXER_URL, OpenAPI 3.1, Tier-1 Remote HTTP + stdio MCP server (21 tools + 6 resources + 6 prompts), and zero-dependency Node.js 18+ CLI.',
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
