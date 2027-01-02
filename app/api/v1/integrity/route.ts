import { NextRequest, NextResponse } from 'next/server';
import {
  fetchNetworkIntegrityReport,
  formatIntegrityMarkdown,
} from '@/lib/flop-observatory';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=600',
  'Cloudflare-CDN-Cache-Control': 'public, max-age=240, stale-while-revalidate=600',
  'CDN-Cache-Control': 'public, max-age=240, stale-while-revalidate=600',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const format = (req.nextUrl.searchParams.get('format') ?? 'json').toLowerCase();
  try {
    const data = await fetchNetworkIntegrityReport();
    if (format === 'md' || format === 'markdown') {
      return new NextResponse(formatIntegrityMarkdown(data), {
        status: 200,
        headers: { ...CORS_HEADERS, ...CACHE_HEADERS, 'Content-Type': 'text/markdown; charset=utf-8' },
      });
    }
    return NextResponse.json(data, { headers: { ...CORS_HEADERS, ...CACHE_HEADERS } });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to compute FLOP network integrity report.' },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
