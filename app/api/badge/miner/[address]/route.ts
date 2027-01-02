import { NextRequest, NextResponse } from 'next/server';
import { renderStatusBadgeSvg, svgBadgeHeaders, type BadgeTone } from '@/lib/flop-badges';
import { diagnoseMiner, validateSs58 } from '@/lib/flop-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  let clean: string;
  try {
    clean = validateSs58(address);
  } catch {
    const svg = renderStatusBadgeSvg({
      label: 'FLOP Miner',
      value: 'INVALID SS58',
      tone: 'fail',
    });
    return new NextResponse(svg, { status: 400, headers: svgBadgeHeaders(300) });
  }

  const showShort = req.nextUrl.searchParams.get('label') === 'short';
  const label = showShort ? `FLOP ${clean.slice(0, 6)}..${clean.slice(-4)}` : 'FLOP Miner';

  try {
    const rep = await diagnoseMiner(clean);
    const cap = rep.miner.calibration.capGflopsPerSec;
    const capStr = cap != null ? `${Math.round(cap / 1000)}k G_n/s` : 'uncalibrated';
    const rankStr = rep.miner.blockRewards?.rank != null ? ` | #${rep.miner.blockRewards.rank}` : '';

    if (rep.miner.capacityStake?.underBonded) {
      const svg = renderStatusBadgeSvg({
        label,
        value: `UNDER-BONDED #4782 | ${rep.miner.capacityStake.marginFlop.toFixed(2)}F`,
        tone: 'fail',
      });
      return new NextResponse(svg, { status: 200, headers: svgBadgeHeaders(120) });
    }

    const tone: BadgeTone =
      rep.verdict === 'HEALTHY' ? 'ok' : rep.verdict === 'DEGRADED' ? 'warn' : 'fail';
    const svg = renderStatusBadgeSvg({
      label,
      value: `${rep.verdict} | ${capStr}${rankStr}`,
      tone,
      ariaLabel: `FLOP Miner ${clean}: ${rep.verdict}, ${capStr}${rankStr}`,
    });
    return new NextResponse(svg, { status: 200, headers: svgBadgeHeaders(120) });
  } catch {
    const svg = renderStatusBadgeSvg({
      label,
      value: 'RPC BUSY',
      tone: 'neutral',
    });
    return new NextResponse(svg, { status: 200, headers: svgBadgeHeaders(30) });
  }
}
