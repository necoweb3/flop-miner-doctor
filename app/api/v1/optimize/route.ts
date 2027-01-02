import { NextRequest, NextResponse } from 'next/server';
import {
  formatOptimizerMarkdown,
  optimizeMinerConfig,
  type OptimizeGoal,
} from '@/lib/flop-triage';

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
  const sp = req.nextUrl.searchParams;
  const miner = sp.get('miner')?.trim() || null;
  const gpu = sp.get('gpu')?.trim() || null;
  const model = sp.get('model')?.trim() || null;
  const capRaw = sp.get('cap');
  const cap = capRaw !== null && capRaw !== '' ? Number(capRaw) : null;
  const goalRaw = (sp.get('goal') || 'balanced').trim().toLowerCase();
  const goal: OptimizeGoal =
    goalRaw === 'max_gn' || goalRaw === 'flop_neutral' ? goalRaw : 'balanced';
  const format = (sp.get('format') || 'json').trim().toLowerCase();

  try {
    const report = await optimizeMinerConfig({ miner, gpu, cap, model, goal });
    if (format === 'env') {
      return new NextResponse(report.envSnippet + '\n', {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
        },
      });
    }
    if (format === 'md' || format === 'markdown') {
      return new NextResponse(formatOptimizerMarkdown(report), {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/markdown; charset=utf-8',
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
        },
      });
    }
    return NextResponse.json(report, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Miner config optimization failed.' },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
