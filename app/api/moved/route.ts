import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

const CANONICAL_ORIGIN = 'https://flopdoctor.xyz';
const LEGACY_ORIGIN = 'https://flop-miner-doctor.vercel.app';

const BASE_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id',
  Deprecation: 'true',
  'X-FLOP-Doctor-Moved': CANONICAL_ORIGIN,
  'X-Canonical-Domain': CANONICAL_ORIGIN,
  'X-Migration-Notice':
    'FLOP Miner Doctor has permanently moved to FLOP Doctor at https://flopdoctor.xyz. Update FLOP_INDEXER_URL, API base URL, CLI (@latest), and MCP endpoint immediately.',
  Link: `<${CANONICAL_ORIGIN}>; rel="canonical"`,
  'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400',
};

function buildTargetUrl(req: NextRequest): { cleanPath: string; targetUrl: string; isMcp: boolean } {
  const rawFrom = (req.nextUrl.searchParams.get('from') || '').replace(/[\r\n]/g, '');
  const cleanPath = /^\/(?!\/)[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]*$/.test(rawFrom)
    ? rawFrom.split('?')[0]
    : '/api/v1/oracle';
  const forwardQs = new URLSearchParams(req.nextUrl.searchParams);
  forwardQs.delete('from');
  forwardQs.delete('path');
  forwardQs.delete('host');
  const qsStr = forwardQs.toString();
  const targetUrl = `${CANONICAL_ORIGIN}${cleanPath}${qsStr ? `?${qsStr}` : ''}`;
  const isMcp = cleanPath === '/mcp' || cleanPath === '/api/mcp';
  return { cleanPath, targetUrl, isMcp };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: BASE_HEADERS });
}

export async function GET(req: NextRequest) {
  const { targetUrl, isMcp } = buildTargetUrl(req);
  const format = (req.nextUrl.searchParams.get('format') || '').toLowerCase();
  const message =
    'FLOP Miner Doctor has permanently moved to FLOP Doctor at https://flopdoctor.xyz (Cloudflare Edge CDN). Update FLOP_INDEXER_URL, API base URL, CLI (npx -y flop-miner-doctor@latest), and MCP endpoint from flop-miner-doctor.vercel.app to https://flopdoctor.xyz.';

  if (format === 'md' || format === 'markdown') {
    const md = [
      '# 410 Gone - FLOP Doctor Moved to https://flopdoctor.xyz',
      '',
      `> ${message}`,
      '',
      `- **New URL for this request:** \`${targetUrl}\``,
      `- **Drop-in Indexer:** \`export FLOP_INDEXER_URL=https://flopdoctor.xyz\``,
      `- **Remote MCP Endpoint:** \`https://flopdoctor.xyz/mcp\``,
      `- **Upgrade CLI / Stdio MCP:** \`npx -y flop-miner-doctor@latest\``,
      '',
    ].join('\n');
    return new NextResponse(md, {
      status: 410,
      headers: {
        ...BASE_HEADERS,
        Location: targetUrl,
        'Content-Type': 'text/markdown; charset=utf-8',
      },
    });
  }

  return NextResponse.json(
    {
      error: 'DOMAIN_MOVED',
      moved: true,
      status: 410,
      message,
      oldDomain: LEGACY_ORIGIN,
      newDomain: CANONICAL_ORIGIN,
      newUrl: targetUrl,
      mcpEndpoint: `${CANONICAL_ORIGIN}/mcp`,
      indexerEnv: `export FLOP_INDEXER_URL=${CANONICAL_ORIGIN}`,
      cliUpgrade: 'npx -y flop-miner-doctor@latest',
      ...(isMcp
        ? {
            hint: 'Update your MCP client URL from https://flop-miner-doctor.vercel.app/mcp to https://flopdoctor.xyz/mcp.',
          }
        : {}),
    },
    {
      status: 410,
      headers: {
        ...BASE_HEADERS,
        Location: targetUrl,
      },
    }
  );
}

export async function POST(req: NextRequest) {
  const { targetUrl, isMcp } = buildTargetUrl(req);
  const message =
    'FLOP Doctor permanently moved from flop-miner-doctor.vercel.app to https://flopdoctor.xyz. Please update your MCP server URL to https://flopdoctor.xyz/mcp (or API base to https://flopdoctor.xyz) and retry.';

  if (isMcp) {
    let id: string | number | null = null;
    try {
      const body = await req.json();
      if (body && (typeof body.id === 'string' || typeof body.id === 'number')) {
        id = body.id;
      }
    } catch {
      // ignore invalid JSON
    }
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32010,
          message,
          data: {
            code: 'DOMAIN_MOVED',
            oldEndpoint: `${LEGACY_ORIGIN}/mcp`,
            newEndpoint: `${CANONICAL_ORIGIN}/mcp`,
            website: CANONICAL_ORIGIN,
          },
        },
      },
      {
        status: 410,
        headers: {
          ...BASE_HEADERS,
          Location: `${CANONICAL_ORIGIN}/mcp`,
          'Cache-Control': 'no-store',
        },
      }
    );
  }

  return NextResponse.json(
    {
      error: 'DOMAIN_MOVED',
      moved: true,
      status: 410,
      message,
      oldDomain: LEGACY_ORIGIN,
      newDomain: CANONICAL_ORIGIN,
      newUrl: targetUrl,
    },
    {
      status: 410,
      headers: {
        ...BASE_HEADERS,
        Location: targetUrl,
        'Cache-Control': 'no-store',
      },
    }
  );
}
