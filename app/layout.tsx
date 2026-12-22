import type { Metadata } from 'next';
import { Inter, Space_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const spaceMono = Space_Mono({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-space-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'flop-miner-doctor — FLOP Testnet Miner Diagnostics, Agent Channel Rescue & gpu-probe-v1',
  description:
    'Live Runtime 1.14.58 gpu-probe-v1 capacity audit & calculator, Agent Channel Rescue & spend-gate inspector with live paymentInfo() fee profitability, MinerBlockReward estimator, and zero-dependency CLI & MCP server for FLOP Testnet.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${spaceMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
