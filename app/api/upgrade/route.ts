import { NextResponse } from 'next/server';
import { fetchUpgradeRunbook } from '@/lib/flop-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

export async function GET() {
  try {
    const runbook = await fetchUpgradeRunbook();
    return NextResponse.json(runbook, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Unable to fetch FLOP upgrade runbook.',
      },
      { status: 500 }
    );
  }
}
