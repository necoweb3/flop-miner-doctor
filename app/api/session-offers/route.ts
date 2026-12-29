import { NextRequest, NextResponse } from 'next/server';
import {
  applyOfferLease,
  fetchAggregatedSessionOffers,
  fetchSessionOffersLeasePool,
} from '@/lib/flop-oracle';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Expose-Headers': 'X-Flop-Offer-Lease, X-Flop-Offer-Lease-Ms',
};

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
    const limitRaw = sp.get('limit');
    const limit = limitRaw ? Math.max(1, Math.min(200, Number(limitRaw) || 100)) : 100;
    const offsetRaw = sp.get('offset');
    const offset = offsetRaw ? Math.max(0, Math.floor(Number(offsetRaw) || 0)) : 0;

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

    // Omit heavy mailbox onChainFacts blob & null optional metadata by default (~20-55% Fast Data Transfer savings);
    // pass ?includeFacts=1 to include raw onChainFacts. Preserves all SDK / Broker / bot fields verbatim.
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
            expiryDeltaBlocks: row.expiryDeltaBlocks,
          };
          if (row.venueVerified !== undefined) out.venueVerified = row.venueVerified;
          if (row.publishedAt) out.publishedAt = row.publishedAt;
          if (row.operator) out.operator = row.operator;
          if (row.poolName) out.poolName = row.poolName;
          if (row.capacity_free_slots !== null) out.capacity_free_slots = row.capacity_free_slots;
          if (row.latencyMs !== null) out.latencyMs = row.latencyMs;
          if (row.capGflopsPerSec !== null) out.capGflopsPerSec = row.capGflopsPerSec;
          return out;
        });

    const responseHeaders: Record<string, string> = {
      ...CORS_HEADERS,
      ...(leaseRequested
        ? {
            'Cache-Control': 'private, no-store',
            'X-Flop-Offer-Lease': 'leased',
            'X-Flop-Offer-Lease-Ms': String(LEASE_MS),
          }
        : {
            'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=240',
          }),
    };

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
