import { NextRequest, NextResponse } from 'next/server';
import {
  fetchMinerReliabilityLeaderboard,
  formatLeaderboardMarkdown,
} from '@/lib/flop-persistent';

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
  try {
    const sp = req.nextUrl.searchParams;
    const model = sp.get('model')?.trim() || null;
    const maxEscrowRaw = sp.get('maxEscrow') ?? sp.get('maxFlop');
    const maxEscrowFlop = maxEscrowRaw ? Number(maxEscrowRaw) : null;
    const readyRaw = (sp.get('ready') ?? sp.get('routerReadyOnly') ?? '').trim().toLowerCase();
    const routerReadyOnly = readyRaw === '1' || readyRaw === 'true';
    const limit = sp.get('limit') ? Number(sp.get('limit')) : 25;
    const format = (sp.get('format') || 'json').trim().toLowerCase();

    const data = await fetchMinerReliabilityLeaderboard({
      model,
      maxEscrowFlop,
      routerReadyOnly,
      limit,
    });

    if (format === 'md' || format === 'markdown') {
      return new NextResponse(formatLeaderboardMarkdown(data), {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/markdown; charset=utf-8',
          'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=600',
          'Cloudflare-CDN-Cache-Control': 'public, max-age=180, stale-while-revalidate=600',
        },
      });
    }

    return NextResponse.json(data, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=600',
        'Cloudflare-CDN-Cache-Control': 'public, max-age=180, stale-while-revalidate=600',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to build miner reliability leaderboard.' },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
