import { NextRequest, NextResponse } from 'next/server';
import {
  generateFleetEvidenceBundle,
  generateSupportEvidenceBundle,
  type EvidenceBundleType,
} from '@/lib/flop-observatory';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=180',
  'Cloudflare-CDN-Cache-Control': 'public, max-age=60, stale-while-revalidate=180',
  'CDN-Cache-Control': 'public, max-age=60, stale-while-revalidate=180',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const minersRaw = (sp.get('miners') ?? sp.get('fleet') ?? '').trim();
  const address = (sp.get('address') ?? sp.get('miner') ?? sp.get('agent') ?? sp.get('validator') ?? '').trim();
  const typeRaw = (sp.get('type') ?? 'auto').trim().toLowerCase();
  const format = (sp.get('format') ?? 'json').trim().toLowerCase();

  // Support multi-miner Fleet Top-Up Evidence Bundle (#4808 / #4791)
  const fleetList = minersRaw
    ? minersRaw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)
    : address.includes(',')
      ? address.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)
      : [];

  if (fleetList.length > 1 || (minersRaw && fleetList.length >= 1)) {
    try {
      const data = await generateFleetEvidenceBundle(fleetList);
      if (format === 'md' || format === 'markdown') {
        return new NextResponse(data.markdown + '\n', {
          status: 200,
          headers: { ...CORS_HEADERS, ...CACHE_HEADERS, 'Content-Type': 'text/markdown; charset=utf-8' },
        });
      }
      return NextResponse.json(data, { headers: { ...CORS_HEADERS, ...CACHE_HEADERS } });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to build verified fleet evidence bundle.';
      const status = /invalid|ss58|address|required/i.test(msg) ? 400 : 502;
      return NextResponse.json({ error: msg }, { status, headers: CORS_HEADERS });
    }
  }

  if (!address) {
    return NextResponse.json(
      { error: 'Query parameter "address" (single SS58) or "miners" (comma-separated SS58 list for fleet top-up bundle) is required.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const bundleType: EvidenceBundleType =
    typeRaw === 'topup' || typeRaw === 'rescue' || typeRaw === 'da' ? typeRaw : 'auto';

  try {
    const data = await generateSupportEvidenceBundle({ address, type: bundleType });
    if (format === 'md' || format === 'markdown') {
      return new NextResponse(data.markdown + '\n', {
        status: 200,
        headers: { ...CORS_HEADERS, ...CACHE_HEADERS, 'Content-Type': 'text/markdown; charset=utf-8' },
      });
    }
    return NextResponse.json(data, { headers: { ...CORS_HEADERS, ...CACHE_HEADERS } });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to build verified support evidence bundle.';
    const status = /invalid|ss58|address/i.test(msg) ? 400 : 502;
    return NextResponse.json({ error: msg }, { status, headers: CORS_HEADERS });
  }
}
