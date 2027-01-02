import { NextRequest, NextResponse } from 'next/server';
import { triageFlopError } from '@/lib/flop-triage';
import { isRateLimitRpcError, isTransientWsError, resetSharedApi } from '@/lib/flop-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

async function runTriage(params: {
  error: string;
  miner?: string | null;
  agent?: string | null;
  validator?: string | null;
  channel?: string | null;
}) {
  try {
    return await triageFlopError(params);
  } catch (firstErr) {
    if (!isTransientWsError(firstErr)) throw firstErr;
    resetSharedApi(isRateLimitRpcError(firstErr));
    return await triageFlopError(params);
  }
}

export async function GET(req: NextRequest) {
  const error = req.nextUrl.searchParams.get('error') ?? req.nextUrl.searchParams.get('q') ?? '';
  const miner = req.nextUrl.searchParams.get('miner');
  const agent = req.nextUrl.searchParams.get('agent');
  const validator = req.nextUrl.searchParams.get('validator');
  const channel = req.nextUrl.searchParams.get('channel');

  if (!error.trim()) {
    return NextResponse.json(
      { error: 'Query parameter "error" (error message, log line, or symptom) is required.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  try {
    const report = await runTriage({ error, miner, agent, validator, channel });
    return NextResponse.json(report, {
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=15, s-maxage=30, stale-while-revalidate=120',
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error triage failed.';
    const isClient = /required|SS58|Invalid/i.test(msg);
    return NextResponse.json({ error: msg }, { status: isClient ? 400 : 502, headers: CORS_HEADERS });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, any>;
    const error = typeof body.error === 'string' ? body.error : typeof body.log === 'string' ? body.log : '';
    if (!error.trim()) {
      return NextResponse.json(
        { error: 'JSON field "error" (error text or log snippet) is required.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }
    const report = await runTriage({
      error,
      miner: typeof body.miner === 'string' ? body.miner : null,
      agent: typeof body.agent === 'string' ? body.agent : null,
      validator: typeof body.validator === 'string' ? body.validator : null,
      channel: typeof body.channel === 'string' ? body.channel : null,
    });
    return NextResponse.json(report, { headers: CORS_HEADERS });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error triage failed.';
    const isClient = /required|SS58|Invalid/i.test(msg);
    return NextResponse.json({ error: msg }, { status: isClient ? 400 : 502, headers: CORS_HEADERS });
  }
}
