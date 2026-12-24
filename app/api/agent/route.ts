import { NextRequest, NextResponse } from 'next/server';
import { diagnoseAgent } from '@/lib/flop-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const agent = req.nextUrl.searchParams.get('agent') ?? req.nextUrl.searchParams.get('address') ?? '';
  const channels = req.nextUrl.searchParams.get('channels') ?? '';

  if (!agent.trim()) {
    return NextResponse.json(
      { error: 'Query parameter "agent" (SS58 address) is required.' },
      { status: 400 }
    );
  }

  try {
    const report = await diagnoseAgent(agent, channels);
    return NextResponse.json(report, {
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Agent rescue scan failed.';
    const isClientErr = /SS58|Invalid/i.test(msg);
    return NextResponse.json({ error: msg }, { status: isClientErr ? 400 : 502 });
  }
}
