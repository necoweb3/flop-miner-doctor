import { NextRequest, NextResponse } from 'next/server';
import { fetchUnifiedWallet } from '@/lib/flop-oracle';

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
    const data = await fetchUnifiedWallet(address, !fast);
    return NextResponse.json(data, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, s-maxage=20, stale-while-revalidate=60',
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to inspect FLOP wallet.';
    const status = /invalid|ss58|address/i.test(msg) ? 400 : 502;
    return NextResponse.json({ error: msg }, { status, headers: CORS_HEADERS });
  }
}
