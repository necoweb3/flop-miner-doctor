import { NextRequest, NextResponse } from 'next/server';
import {
  auditMinerFleet,
  isRateLimitRpcError,
  isTransientWsError,
  resetSharedApi,
} from '@/lib/flop-rpc';
import { formatFleetReportMarkdown } from '@/lib/flop-triage';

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
  const raw =
    req.nextUrl.searchParams.get('miners') ??
    req.nextUrl.searchParams.get('addresses') ??
    '';
  const format = (req.nextUrl.searchParams.get('format') ?? 'json').toLowerCase();
  const list = raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (list.length === 0) {
    return NextResponse.json(
      { error: 'Query parameter "miners" (comma-separated SS58 addresses, up to 16) is required.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  try {
    let report;
    try {
      report = await auditMinerFleet(list);
    } catch (firstErr) {
      if (!isTransientWsError(firstErr)) throw firstErr;
      resetSharedApi(isRateLimitRpcError(firstErr));
      report = await auditMinerFleet(list);
    }
    if (format === 'md' || format === 'markdown') {
      return new NextResponse(formatFleetReportMarkdown(report), {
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
    const msg = err instanceof Error ? err.message : 'Fleet audit failed.';
    const isClientErr = /SS58|required|Invalid/i.test(msg);
    return NextResponse.json({ error: msg }, { status: isClientErr ? 400 : 502, headers: CORS_HEADERS });
  }
}
