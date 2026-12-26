import { NextRequest, NextResponse } from 'next/server';
import { pickBestMiners } from '@/lib/flop-oracle';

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
    const model = sp.get('model') || sp.get('m');
    const maxFlopRaw = sp.get('maxFlop') ?? sp.get('maxEscrow') ?? sp.get('budget') ?? sp.get('flop');
    const minTurnsRaw = sp.get('minTurns');
    const minDurationRaw = sp.get('minDuration');
    const skipTimeoutsRaw = sp.get('skipTimeouts');
    const limitRaw = sp.get('limit') ?? sp.get('count');

    const data = await pickBestMiners({
      model,
      maxFlop: maxFlopRaw ? Number(maxFlopRaw) : null,
      minTurns: minTurnsRaw ? Number(minTurnsRaw) : 4,
      minDuration: minDurationRaw ? Number(minDurationRaw) : 600,
      skipTimeouts: skipTimeoutsRaw !== 'false' && skipTimeoutsRaw !== '0',
      limit: limitRaw ? Number(limitRaw) : 5,
    });

    return NextResponse.json(data, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, s-maxage=20, stale-while-revalidate=60',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to pick live FLOP miners.' },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
