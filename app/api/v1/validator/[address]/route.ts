import { NextRequest, NextResponse } from 'next/server';
import {
  diagnoseValidator,
  isRateLimitRpcError,
  isTransientWsError,
  resetSharedApi,
} from '@/lib/flop-rpc';
import { formatValidatorReportMarkdown } from '@/lib/flop-triage';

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
  const format = (req.nextUrl.searchParams.get('format') ?? 'json').toLowerCase();
  try {
    const { address } = await context.params;
    let data;
    try {
      data = await diagnoseValidator(address);
    } catch (firstErr) {
      if (!isTransientWsError(firstErr)) throw firstErr;
      resetSharedApi(isRateLimitRpcError(firstErr));
      data = await diagnoseValidator(address);
    }
    if (format === 'md' || format === 'markdown') {
      return new NextResponse(formatValidatorReportMarkdown(data), {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/markdown; charset=utf-8',
          'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=240',
        },
      });
    }
    return NextResponse.json(data, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=240',
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to diagnose FLOP validator.';
    const status = /invalid|ss58|address/i.test(msg) ? 400 : 502;
    return NextResponse.json({ error: msg }, { status, headers: CORS_HEADERS });
  }
}
