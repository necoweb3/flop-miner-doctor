import { NextRequest, NextResponse } from 'next/server';
import { fetchLiveTipOracle } from '@/lib/flop-oracle';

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
    const blocks = blocksParam ? Number(blocksParam) : 8;
    const data = await fetchLiveTipOracle(Number.isFinite(blocks) ? blocks : 8);
    return NextResponse.json(data, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=30, s-maxage=120, stale-while-revalidate=360',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to scan live FLOP priority tips.' },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
