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
  metadataBase: new URL('https://flop-miner-doctor.vercel.app'),
  alternates: {
    canonical: 'https://flop-miner-doctor.vercel.app',
  },
  title: 'flop-miner-doctor — FLOP Testnet Oracle, Smart Router, Diagnostics & MCP',
  description:
    'Machine-native FLOP Network Testnet Oracle, drop-in FLOP_INDEXER_URL meta-aggregator, smart /api/v1/pick miner router, live realized settlements scanner, multi-RPC consensus monitor, 10-tool stdio MCP server, and read-only miner/agent diagnostics.',
  keywords: [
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
    'MCP server',
    'OpenAPI',
    'Substrate diagnostics',
  ],
  openGraph: {
    type: 'website',
    siteName: 'flop-miner-doctor',
    url: 'https://flop-miner-doctor.vercel.app',
    title: 'flop-miner-doctor v3.0 — FLOP Testnet Oracle, Smart Router & Diagnostics',
    description:
      '100% read-only FLOP Testnet infrastructure: 1-call Oracle, drop-in FLOP_INDEXER_URL, smart /pick router, live realized settlements, multi-RPC health, 10-tool MCP & zero-dep CLI.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'flop-miner-doctor v3.0 — FLOP Testnet Oracle, Router & Diagnostics',
    description:
      'FLOP Testnet machine-native Oracle, multi-indexer FLOP_INDEXER_URL, live realized Vouchers/FLOP settlements, multi-RPC health, Agent Rescue & Miner Doctor.',
  },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'flop-miner-doctor',
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Web, Linux, macOS, Windows (Node.js 18+)',
  softwareVersion: '3.0.0',
  license: 'https://opensource.org/licenses/MIT',
  isAccessibleForFree: true,
  url: 'https://flop-miner-doctor.vercel.app',
  codeRepository: 'https://github.com/necoweb3/flop-miner-doctor',
  description:
    'Machine-native FLOP Network Testnet Oracle, drop-in FLOP_INDEXER_URL meta-aggregator, smart /api/v1/pick miner router, live realized settlements scanner, multi-RPC consensus monitor, OpenAPI 3.1 REST API, 10-tool stdio MCP server, and zero-dependency Node.js 18+ CLI.',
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
