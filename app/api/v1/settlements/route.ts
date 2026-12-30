import { NextRequest, NextResponse } from 'next/server';
import { fetchRecentSettlements } from '@/lib/flop-oracle';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  try {
    const blocksParam = req.nextUrl.searchParams.get('blocks');
    const blocks = blocksParam ? Number(blocksParam) : 10;
    const data = await fetchRecentSettlements(Number.isFinite(blocks) ? blocks : 10);
    return NextResponse.json(data, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=30, s-maxage=150, stale-while-revalidate=450',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to scan recent on-chain settlements.' },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
