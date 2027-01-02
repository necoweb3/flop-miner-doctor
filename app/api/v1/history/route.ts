import { NextRequest, NextResponse } from 'next/server';
import { fetchNetworkHistory, formatHistoryMarkdown } from '@/lib/flop-history';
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

export async function GET(req: NextRequest) {
  const hoursRaw = req.nextUrl.searchParams.get('hours') ?? '24';
  const format = (req.nextUrl.searchParams.get('format') ?? 'json').toLowerCase();
  const hours = Math.max(1, Math.min(720, Number(hoursRaw) || 24));

  try {
    let data;
    try {
      data = await fetchNetworkHistory(hours);
    } catch (firstErr) {
      if (!isTransientWsError(firstErr)) throw firstErr;
      resetSharedApi(isRateLimitRpcError(firstErr));
      data = await fetchNetworkHistory(hours);
    }

    if (format === 'md' || format === 'markdown') {
      return new NextResponse(formatHistoryMarkdown(data), {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/markdown; charset=utf-8',
          'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=600',
        },
      });
    }

    return NextResponse.json(data, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=600',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to fetch FLOP Testnet telemetry history.' },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
