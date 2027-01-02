import { NextResponse } from 'next/server';
import {
  fetchStakeRadar,
  isRateLimitRpcError,
  isTransientWsError,
  resetSharedApi,
} from '@/lib/flop-rpc';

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
      data = await fetchStakeRadar();
    } catch (firstErr) {
      if (!isTransientWsError(firstErr)) throw firstErr;
      resetSharedApi(isRateLimitRpcError(firstErr));
      data = await fetchStakeRadar();
    }
    return NextResponse.json(data, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=900',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to scan D-0418 stake radar.' },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
