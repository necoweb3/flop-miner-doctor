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
  title: 'flop-miner-doctor — FLOP Testnet Miner Diagnostics, gpu-probe-v1 & Block Rewards',
  description:
    'Live Runtime 1.14.58 gpu-probe-v1 capacity audit, MinerBlockReward period rank & payout estimator, expired zombie slot detection, and zero-dependency CLI for FLOP Testnet miners.',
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
