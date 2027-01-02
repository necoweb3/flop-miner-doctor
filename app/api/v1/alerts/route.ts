import { NextRequest, NextResponse } from 'next/server';
import {
  createAlertSubscription,
  deleteAlertSubscription,
  getAlertsSystemStatus,
  type AlertChannel,
  type AlertRules,
} from '@/lib/flop-persistent';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const NO_CACHE = {
  ...CORS_HEADERS,
  'Cache-Control': 'no-store',
  'Cloudflare-CDN-Cache-Control': 'no-store',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  return NextResponse.json(getAlertsSystemStatus(), { status: 200, headers: NO_CACHE });
}

export async function POST(req: NextRequest) {
  try {
    const clientIp =
      req.headers.get('cf-connecting-ip')?.trim() ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown';
    const body = (await req.json()) as {
      label?: string;
      channel?: AlertChannel;
      webhookUrl?: string;
      telegramChatId?: string;
      address?: string | null;
      role?: 'network' | 'miner' | 'agent';
      rules?: AlertRules;
      test?: boolean;
    };
    const result = await createAlertSubscription(clientIp, {
      label: body.label,
      channel: body.channel ?? 'discord',
      webhookUrl: body.webhookUrl,
      telegramChatId: body.telegramChatId,
      address: body.address ?? null,
      role: body.role,
      rules: body.rules,
      test: body.test,
    });
    return NextResponse.json(result, { status: 201, headers: NO_CACHE });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to create alert subscription.';
    const status = /Rate limit/i.test(msg) ? 429 : 400;
    return NextResponse.json({ error: msg }, { status, headers: NO_CACHE });
  }
}

export async function DELETE(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const id = sp.get('id')?.trim() || '';
  const token = sp.get('token')?.trim() || '';
  const res = deleteAlertSubscription(id, token);
  if (!res.deleted) {
    return NextResponse.json({ error: res.error || 'Not found' }, { status: 404, headers: NO_CACHE });
  }
  return NextResponse.json({ deleted: true, id }, { status: 200, headers: NO_CACHE });
}
