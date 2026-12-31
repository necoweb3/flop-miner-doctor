import { NextRequest, NextResponse } from 'next/server';
import { fetchUnifiedWallet } from '@/lib/flop-oracle';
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

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  try {
    const { address } = await context.params;
    const fast = req.nextUrl.searchParams.get('fast') === '1' || req.nextUrl.searchParams.get('fast') === 'true';
    let data;
    try {
      data = await fetchUnifiedWallet(address, !fast);
    } catch (firstErr) {
      if (!isTransientWsError(firstErr)) throw firstErr;
      resetSharedApi(isRateLimitRpcError(firstErr));
      data = await fetchUnifiedWallet(address, !fast);
    }
    return NextResponse.json(data, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=15, s-maxage=30, stale-while-revalidate=120',
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to inspect FLOP wallet.';
    const status = /invalid|ss58|address/i.test(msg) ? 400 : 502;
    return NextResponse.json({ error: msg }, { status, headers: CORS_HEADERS });
  }
}
