import { NextRequest, NextResponse } from 'next/server';
import { fetchAggregatedSessionOffers } from '@/lib/flop-oracle';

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
    const sp = req.nextUrl.searchParams;
    const modelHash = sp.get('modelHash')?.trim().toLowerCase() || null;
    const model = sp.get('model')?.trim().toLowerCase() || null;
    const miner = sp.get('miner')?.trim() || null;
    const maxEscrowRaw = sp.get('maxEscrow') ?? sp.get('maxFlop');
    const maxEscrow = maxEscrowRaw ? Number(maxEscrowRaw) : null;
    const routableOnly = sp.get('routable') !== 'false';
    const limitRaw = sp.get('limit');
    const limit = limitRaw ? Math.max(1, Math.min(200, Number(limitRaw) || 100)) : 100;

    const agg = await fetchAggregatedSessionOffers();
    let rows = agg.data;
    if (routableOnly) rows = rows.filter((r) => r.routable);
    if (modelHash) rows = rows.filter((r) => String(r.offer.modelHash || '').toLowerCase() === modelHash);
    if (model) {
      rows = rows.filter((r) =>
        `${r.model_slug ?? ''} ${r.offer.modelHash ?? ''}`.toLowerCase().includes(model)
      );
    }
    if (miner) rows = rows.filter((r) => r.offer.miner === miner);
    if (maxEscrow !== null && Number.isFinite(maxEscrow) && maxEscrow > 0) {
      rows = rows.filter((r) => r.minEscrowFlop <= maxEscrow);
    }

    return NextResponse.json(
      {
        data: rows.slice(0, limit),
        updatedAt: agg.updatedAt,
        meta: {
          ...agg.meta,
          returned: Math.min(rows.length, limit),
          filteredTotal: rows.length,
        },
      },
      {
        headers: {
          ...CORS_HEADERS,
          'Cache-Control': 'public, s-maxage=20, stale-while-revalidate=60',
        },
      }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to aggregate FLOP session offers.' },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
