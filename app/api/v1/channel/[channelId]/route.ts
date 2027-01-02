import { NextRequest, NextResponse } from 'next/server';
import { inspectChannel, isValidChannelId } from '@/lib/flop-rpc';
import { formatChannelReportMarkdown } from '@/lib/flop-triage';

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

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ channelId: string }> }
) {
  const { channelId } = await context.params;
  if (!isValidChannelId(channelId)) {
    return NextResponse.json(
      { error: 'Invalid channelId. Expected 0x followed by 64 hexadecimal characters.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }
  const format = (req.nextUrl.searchParams.get('format') || 'json').trim().toLowerCase();

  try {
    const report = await inspectChannel(channelId);
    if (format === 'md' || format === 'markdown') {
      return new NextResponse(formatChannelReportMarkdown(report), {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'text/markdown; charset=utf-8',
          'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30',
        },
      });
    }
    return NextResponse.json(report, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Channel inspection failed.' },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
