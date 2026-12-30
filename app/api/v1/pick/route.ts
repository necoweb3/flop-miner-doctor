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
    const brokerRaw = sp.get('broker');
    const bigSessionRaw = sp.get('bigSession') ?? sp.get('big');
    const avoidBatchedRaw = sp.get('avoidBatchedSettle') ?? sp.get('avoidBatched');
    const format = sp.get('format')?.trim().toLowerCase() || 'json';
    const limitRaw = sp.get('limit') ?? sp.get('count');

    const broker = brokerRaw === 'true' || brokerRaw === '1';
    const bigSession = bigSessionRaw === 'true' || bigSessionRaw === '1';
    const avoidBatchedSettle = avoidBatchedRaw === 'true' || avoidBatchedRaw === '1';

    const data = await pickBestMiners({
      model,
      maxFlop: maxFlopRaw ? Number(maxFlopRaw) : null,
      minTurns: minTurnsRaw ? Number(minTurnsRaw) : undefined,
      minDuration: minDurationRaw ? Number(minDurationRaw) : undefined,
      skipTimeouts: skipTimeoutsRaw !== 'false' && skipTimeoutsRaw !== '0',
      broker,
      bigSession,
      avoidBatchedSettle,
      limit: limitRaw ? Number(limitRaw) : 5,
    });

    if (format === 'cmd' || format === 'sh' || format === 'broker-sh' || format === 'direct-offer') {
      const rec = data.recommended;
      if (!rec) {
        return new NextResponse('# No matching live FLOP miner found for the given filters.\n', {
          status: 404,
          headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
      const line =
        format === 'direct-offer'
          ? rec.directOfferCurl
          : format === 'broker-sh' || broker
            ? rec.brokerAdmitCommand
            : rec.cliCommand;
      return new NextResponse(`${line}\n`, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=30, s-maxage=120, stale-while-revalidate=360',
        },
      });
    }

    return NextResponse.json(data, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=30, s-maxage=120, stale-while-revalidate=360',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to pick live FLOP miners.' },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
