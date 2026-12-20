import { NextResponse } from 'next/server';
import { fetchNetworkSummary } from '@/lib/flop-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await fetchNetworkSummary();
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': 's-maxage=15, stale-while-revalidate=30',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch FLOP Testnet summary.' },
      { status: 502 }
    );
  }
}
