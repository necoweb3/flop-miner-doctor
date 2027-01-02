import { NextRequest, NextResponse } from 'next/server';
import { preflightFlopAction, type PreflightActionType } from '@/lib/flop-triage';
import { isRateLimitRpcError, isTransientWsError, resetSharedApi } from '@/lib/flop-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const VALID_ACTIONS = new Set<PreflightActionType>(['open', 'timeout', 'settle', 'claim', 'upgrade']);

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const rawAction = (req.nextUrl.searchParams.get('action') ?? 'open').trim().toLowerCase() as PreflightActionType;
  if (!VALID_ACTIONS.has(rawAction)) {
    return NextResponse.json(
      { error: 'Invalid "action". Supported: open, timeout, settle, claim, upgrade.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }
  const address = req.nextUrl.searchParams.get('address') ?? req.nextUrl.searchParams.get('agent');
  const miner = req.nextUrl.searchParams.get('miner');
  const escrowRaw = req.nextUrl.searchParams.get('escrow');
  const turnsRaw = req.nextUrl.searchParams.get('turns');
  const escrow = escrowRaw !== null && escrowRaw !== '' ? Number(escrowRaw) : null;
  const turns = turnsRaw !== null && turnsRaw !== '' ? Number(turnsRaw) : null;

  try {
    let report;
    try {
      report = await preflightFlopAction({ action: rawAction, address, miner, escrow, turns });
    } catch (firstErr) {
      if (!isTransientWsError(firstErr)) throw firstErr;
      resetSharedApi(isRateLimitRpcError(firstErr));
      report = await preflightFlopAction({ action: rawAction, address, miner, escrow, turns });
    }
    return NextResponse.json(report, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=10, s-maxage=20, stale-while-revalidate=60',
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Pre-flight check failed.';
    const isClient = /Invalid|SS58|required/i.test(msg);
    return NextResponse.json({ error: msg }, { status: isClient ? 400 : 502, headers: CORS_HEADERS });
  }
}
