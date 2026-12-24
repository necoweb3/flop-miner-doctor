import { NextRequest, NextResponse } from 'next/server';
import { diagnoseMiner } from '@/lib/flop-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const miner = req.nextUrl.searchParams.get('miner') ?? req.nextUrl.searchParams.get('address') ?? '';
  const endpoint = req.nextUrl.searchParams.get('endpoint') ?? '';

  if (!miner.trim()) {
    return NextResponse.json({ error: 'Query parameter "miner" (SS58 address) is required.' }, { status: 400 });
  }

  try {
    const report = await diagnoseMiner(miner, endpoint);
    return NextResponse.json(report, {
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Diagnostic scan failed.';
    const isClientErr = /SS58|HTTPS|Private|Invalid/i.test(msg);
    return NextResponse.json({ error: msg }, { status: isClientErr ? 400 : 502 });
  }
}
