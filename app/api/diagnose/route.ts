import { NextRequest, NextResponse } from 'next/server';
import { diagnoseMiner, isRateLimitRpcError, isTransientWsError, resetSharedApi } from '@/lib/flop-rpc';
import { formatMinerReportMarkdown } from '@/lib/flop-triage';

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
  const miner = req.nextUrl.searchParams.get('miner') ?? req.nextUrl.searchParams.get('address') ?? '';
  const endpoint = req.nextUrl.searchParams.get('endpoint') ?? '';
  const format = (req.nextUrl.searchParams.get('format') ?? 'json').toLowerCase();

  if (!miner.trim()) {
    return NextResponse.json(
      { error: 'Query parameter "miner" (SS58 address) is required.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  try {
    let report;
    try {
      report = await diagnoseMiner(miner, endpoint);
    } catch (firstErr) {
      if (!isTransientWsError(firstErr)) throw firstErr;
      resetSharedApi(isRateLimitRpcError(firstErr));
      report = await diagnoseMiner(miner, endpoint);
    }
    if (format === 'md' || format === 'markdown') {
      return new NextResponse(formatMinerReportMarkdown(report), {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/markdown; charset=utf-8',
          'Cache-Control': 'public, max-age=15, s-maxage=30, stale-while-revalidate=120',
        },
      });
    }
    return NextResponse.json(report, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=15, s-maxage=30, stale-while-revalidate=120',
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Diagnostic scan failed.';
    const isClientErr = /SS58|HTTPS|Private|Invalid/i.test(msg);
    return NextResponse.json({ error: msg }, { status: isClientErr ? 400 : 502, headers: CORS_HEADERS });
  }
}
