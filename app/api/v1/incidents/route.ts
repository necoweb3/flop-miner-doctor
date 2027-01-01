import { NextResponse } from 'next/server';
import { fetchNetworkIncidents } from '@/lib/flop-oracle';
import { isRateLimitRpcError, isTransientWsError, resetSharedApi } from '@/lib/flop-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  try {
    let data;
    try {
      data = await fetchNetworkIncidents();
    } catch (firstErr) {
      if (!isTransientWsError(firstErr)) throw firstErr;
      resetSharedApi(isRateLimitRpcError(firstErr));
      data = await fetchNetworkIncidents();
    }
    return NextResponse.json(data, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=240',
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to compute FLOP Testnet incident feed.';
    return NextResponse.json({ error: msg }, { status: 502, headers: CORS_HEADERS });
  }
}
