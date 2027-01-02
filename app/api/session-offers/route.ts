import { NextRequest, NextResponse } from 'next/server';
import {
  applyOfferLease,
  fetchAggregatedSessionOffers,
  fetchSessionOffersLeasePool,
} from '@/lib/flop-oracle';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Expose-Headers': 'X-Flop-Offer-Lease, X-Flop-Offer-Lease-Ms',
};

// Lightweight per-IP soft rate-limit for uncached ?lease=1 calls to stop runaway bot loops
const leaseRateMap = new Map<string, { count: number; resetAt: number }>();
const LEASE_WINDOW_MS = 60_000;
const LEASE_MAX_PER_MIN = 12;

function checkLeaseRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (leaseRateMap.size > 2000) {
    for (const [k, v] of leaseRateMap.entries()) {
      if (v.resetAt <= now) leaseRateMap.delete(k);
    }
  }
  const cur = leaseRateMap.get(ip);
  if (!cur || cur.resetAt <= now) {
    leaseRateMap.set(ip, { count: 1, resetAt: now + LEASE_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (cur.count >= LEASE_MAX_PER_MIN) {
    return { allowed: false, retryAfterSec: Math.max(2, Math.ceil((cur.resetAt - now) / 1000)) };
  }
  cur.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const modelHash = sp.get('modelHash')?.trim().toLowerCase() || null;
    const model = sp.get('model')?.trim().toLowerCase() || null;
    const miner = sp.get('miner')?.trim() || null;
    const maxEscrowRaw = sp.get('maxEscrow') ?? sp.get('maxFlop');
    const maxEscrow = maxEscrowRaw ? Number(maxEscrowRaw) : null;
    const minExpiryRaw = sp.get('minExpiry');
    const minExpiry = minExpiryRaw ? Number(minExpiryRaw) : null;
    const precisionRaw = sp.get('precision');
    const precision = precisionRaw !== null && precisionRaw !== '' ? Number(precisionRaw) : null;
    const routableOnly = sp.get('routable') !== 'false';
    const leaseRaw = (sp.get('lease') ?? '').trim().toLowerCase();
    const leaseRequested = leaseRaw === '1' || leaseRaw === 'true';
    const includeFactsRaw = (sp.get('includeFacts') ?? '').trim().toLowerCase();
    const includeFacts = includeFactsRaw === '1' || includeFactsRaw === 'true';
    const verboseRaw = (sp.get('verbose') ?? '').trim().toLowerCase();
    const verbose = verboseRaw === '1' || verboseRaw === 'true' || includeFacts;
    const limitRaw = sp.get('limit');
    const requestedLimit = limitRaw ? Math.max(1, Math.min(50, Number(limitRaw) || 35)) : 35;
    // SDK 0.19.1 ?lease=1 only selects 1 offer after filtering; capping to 8 fresh matching offers cuts uncached bandwidth ~90%
    const limit = leaseRequested ? Math.min(requestedLimit, 8) : requestedLimit;
    const offsetRaw = sp.get('offset');
    const offset = offsetRaw ? Math.max(0, Math.floor(Number(offsetRaw) || 0)) : 0;

    if (leaseRequested) {
      const clientIp =
        req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        req.headers.get('x-real-ip')?.trim() ||
        'unknown';
      const rl = checkLeaseRateLimit(clientIp);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Rate limit exceeded for ?lease=1; use non-lease cached endpoint or retry shortly.' },
          {
            status: 429,
            headers: {
              ...CORS_HEADERS,
              'Retry-After': String(rl.retryAfterSec),
              'Cache-Control': 'no-store',
            },
          }
        );
      }
    }

    let agg;
    let rows;
    if (leaseRequested) {
      const pooled = await fetchSessionOffersLeasePool();
      agg = pooled.agg;
      rows = pooled.leasePool;
    } else {
      agg = await fetchAggregatedSessionOffers();
      rows = agg.data;
    }
    if (routableOnly) rows = rows.filter((r) => r.routable);
    if (modelHash) rows = rows.filter((r) => String(r.offer.modelHash || '').toLowerCase() === modelHash);
    if (model) {
      rows = rows.filter((r) => {
        const h = String(r.offer.modelHash || '').toLowerCase();
        if (model.startsWith('0x') && model.length === 66) return h === model;
        return `${r.model_slug ?? ''} ${h}`.toLowerCase().includes(model);
      });
    }
    if (miner) rows = rows.filter((r) => r.offer.miner === miner);
    if (precision !== null && Number.isInteger(precision)) {
      rows = rows.filter((r) => Number(r.offer.precision) === precision);
    }
    if (minExpiry !== null && Number.isFinite(minExpiry) && minExpiry > 0) {
      rows = rows.filter((r) => r.expiryBlock >= minExpiry);
    }
    if (maxEscrow !== null && Number.isFinite(maxEscrow) && maxEscrow > 0) {
      rows = rows.filter((r) => r.minEscrowFlop <= maxEscrow);
    }

    const total = rows.length;
    const LEASE_MS = 30_000;
    let page;
    let leaseInfo: { leased: boolean; leaseMs: number; skippedLeasedCount: number } | undefined;
    if (leaseRequested) {
      const leased = applyOfferLease(rows, limit, offset, LEASE_MS);
      page = leased.page;
      leaseInfo = {
        leased: true,
        leaseMs: LEASE_MS,
        skippedLeasedCount: leased.skippedLeasedCount,
      };
    } else {
      page = rows.slice(offset, offset + limit);
    }
    const hasMore = offset + page.length < total;

    // Compact default serialization preserving 100% of @flop-labs/sdk, Broker 0.1.882, and bot fields;
    // pass ?verbose=1 or ?includeFacts=1 for extra telemetry metadata.
    const serializedPage = includeFacts
      ? page
      : page.map((row) => {
          const out: Record<string, unknown> = {
            offer: row.offer,
            minerSignature: row.minerSignature,
            endpoint: row.endpoint,
            venue: row.venue,
            model_slug: row.model_slug,
            routable: row.routable,
            source: row.source,
            minEscrowFlop: row.minEscrowFlop,
            maxTurns: row.maxTurns,
            maxDurationBlocks: row.maxDurationBlocks,
            expiryBlock: row.expiryBlock,
          };
          if (verbose) {
            out.expiryDeltaBlocks = row.expiryDeltaBlocks;
            if (row.venueVerified !== undefined) out.venueVerified = row.venueVerified;
            if (row.publishedAt) out.publishedAt = row.publishedAt;
            if (row.operator) out.operator = row.operator;
            if (row.poolName) out.poolName = row.poolName;
            if (row.capacity_free_slots !== null) out.capacity_free_slots = row.capacity_free_slots;
            if (row.latencyMs !== null) out.latencyMs = row.latencyMs;
            if (row.capGflopsPerSec !== null) out.capGflopsPerSec = row.capGflopsPerSec;
          }
          return out;
        });

    const etag = !leaseRequested
      ? `W/"${agg.updatedAt}-${total}-${limit}-${offset}-${verbose ? 1 : 0}"`
      : null;

    if (etag && req.headers.get('if-none-match') === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ...CORS_HEADERS,
          ETag: etag,
          'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=600',
          'Cloudflare-CDN-Cache-Control': 'public, max-age=180, stale-while-revalidate=600',
          'CDN-Cache-Control': 'public, max-age=180, stale-while-revalidate=600',
        },
      });
    }

    const responseHeaders: Record<string, string> = {
      ...CORS_HEADERS,
      ...(leaseRequested
        ? {
            'Cache-Control': 'private, no-store',
            'Cloudflare-CDN-Cache-Control': 'no-store',
            'X-Flop-Offer-Lease': 'leased',
            'X-Flop-Offer-Lease-Ms': String(LEASE_MS),
          }
        : {
            ETag: etag!,
            'Cache-Control': 'public, max-age=60, s-maxage=180, stale-while-revalidate=600',
            'Cloudflare-CDN-Cache-Control': 'public, max-age=180, stale-while-revalidate=600',
            'CDN-Cache-Control': 'public, max-age=180, stale-while-revalidate=600',
          }),
    };

    const reqHost = (req.headers.get('host') || '').toLowerCase();
    const isLegacyHost = reqHost.includes('flop-miner-doctor.vercel.app');

    return NextResponse.json(
      {
        data: serializedPage,
        pagination: {
          total,
          limit,
          offset,
          hasMore,
        },
        updatedAt: agg.updatedAt,
        meta: {
          ...agg.meta,
          canonicalUrl: 'https://flopdoctor.xyz/api/session-offers',
          ...(isLegacyHost
            ? {
                migrationNotice:
                  'Legacy host flop-miner-doctor.vercel.app detected. FLOP Doctor moved to https://flopdoctor.xyz (Cloudflare Edge CDN). Please update FLOP_INDEXER_URL=https://flopdoctor.xyz.',
              }
            : {}),
          returned: page.length,
          filteredTotal: total,
          ...(leaseInfo ? { lease: leaseInfo } : {}),
        },
      },
      { headers: responseHeaders }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to aggregate FLOP session offers.' },
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
