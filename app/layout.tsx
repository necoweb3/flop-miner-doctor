import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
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
  title: 'flop-miner-doctor — FLOP Testnet Diagnostics, Agent Rescue & GPU Probe',
  description:
    'Read-only diagnostic console for FLOP Network Testnet miners and agents: #4384 failed-settle burn detector, live 0.425 FLOP spend-gate meter, Period Top-10 leaderboard, side-by-side miner compare, gpu-probe-v1 calculator, and zero-dependency CLI & MCP server.',
  openGraph: {
    type: 'website',
    siteName: 'flop-miner-doctor',
    url: 'https://flop-miner-doctor.vercel.app',
    title: 'flop-miner-doctor — FLOP Testnet Diagnostics & Agent Rescue',
    description:
      '100% read-only FLOP Testnet telemetry: #4384 burn detector, live paymentInfo() agent channel rescue, 0.425 FLOP spend-gate calculator, gpu-probe-v1 fleet percentiles, and zero-dep CLI/MCP.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'flop-miner-doctor — FLOP Testnet Diagnostics & Agent Rescue',
    description:
      'Read-only FLOP Testnet console: #4384 failed-settle burn detector, live Agent Channel Rescue & 0.425 spend-gate, Period Top-10 & side-by-side compare.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
