import { NextRequest, NextResponse } from 'next/server';
import { renderStatusBadgeSvg, svgBadgeHeaders, type BadgeTone } from '@/lib/flop-badges';
import { diagnoseValidator, validateSs58 } from '@/lib/flop-rpc';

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
      label: 'FLOP Validator',
      value: 'INVALID SS58',
      tone: 'fail',
    });
    return new NextResponse(svg, { status: 400, headers: svgBadgeHeaders(300) });
  }

  const showShort = req.nextUrl.searchParams.get('label') === 'short';
  const label = showShort ? `FLOP Val ${clean.slice(0, 6)}..` : 'FLOP Validator';

  try {
    const rep = await diagnoseValidator(clean);
    const v = rep.validator;
    if (v.penalties.jailed || v.penalties.blacklisted || v.producer.isBanned) {
      const svg = renderStatusBadgeSvg({
        label,
        value: v.penalties.jailed ? 'JAILED' : v.penalties.blacklisted ? 'BLACKLISTED' : 'BANNED',
        tone: 'fail',
      });
      return new NextResponse(svg, { status: 200, headers: svgBadgeHeaders(120) });
    }

    const daPart = v.da.endpointValidPublic ? 'DA OK' : 'DA WARN';
    const rolePart = v.inSessionSet
      ? `ACTIVE${v.producer.productionPct != null ? ` ${Math.round(v.producer.productionPct)}%` : ''}`
      : v.registered
        ? 'STANDBY'
        : 'UNREGISTERED';
    const tone: BadgeTone =
      rep.verdict === 'HEALTHY' ? 'ok' : rep.verdict === 'DEGRADED' ? 'warn' : 'fail';
    const svg = renderStatusBadgeSvg({
      label,
      value: `${rep.verdict} | ${rolePart} | ${daPart}`,
      tone,
      ariaLabel: `FLOP Validator ${clean}: ${rep.verdict}, ${rolePart}, ${daPart}`,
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
