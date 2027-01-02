import { NextRequest, NextResponse } from 'next/server';
import { renderStatusBadgeSvg, svgBadgeHeaders, type BadgeTone } from '@/lib/flop-badges';
import { fetchNetworkIncidents, fetchNetworkOracle } from '@/lib/flop-oracle';
import { fetchStakeRadar, withTimeout } from '@/lib/flop-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;

export async function GET(req: NextRequest) {
  const metric = (req.nextUrl.searchParams.get('metric') ?? 'health').toLowerCase();

  try {
    if (metric === 'gas') {
      const oracle = await fetchNetworkOracle();
      const mul = oracle.gas.feeMultiplier;
      const tip = oracle.liveTips?.recommendedOpenTipFlop ?? oracle.gas.recommendedTipFlop;
      const tone: BadgeTone = mul >= 90 ? 'fail' : mul >= 25 ? 'warn' : 'ok';
      const svg = renderStatusBadgeSvg({
        label: 'FLOP Gas',
        value: `${mul}x | open +${tip.toFixed(2)}F`,
        tone,
      });
      return new NextResponse(svg, { status: 200, headers: svgBadgeHeaders(90) });
    }

    if (metric === 'faucet') {
      const oracle = await fetchNetworkOracle();
      const bal = oracle.faucet?.walletBalanceFlop ?? null;
      const status = (oracle.faucet?.status ?? 'unknown').toUpperCase();
      const disconnected = oracle.faucet?.indexerReady === false || /UNKNOWN|DOWN|DISCONNECTED/i.test(status);
      const tone: BadgeTone =
        disconnected || (bal !== null && bal < 15_000_000)
          ? 'fail'
          : bal !== null && bal < 35_000_000
            ? 'warn'
            : 'ok';
      const svg = renderStatusBadgeSvg({
        label: 'FLOP Faucet',
        value: `${bal !== null ? `${(bal / 1e6).toFixed(1)}M FLOP` : 'N/A'} | ${disconnected ? 'DOWN' : status}`,
        tone,
      });
      return new NextResponse(svg, { status: 200, headers: svgBadgeHeaders(90) });
    }

    if (metric === 'stake') {
      const radar = await fetchStakeRadar();
      const tone: BadgeTone =
        radar.underBondedCount > 0 ? 'fail' : radar.zeroMarginCount >= 20 ? 'warn' : 'ok';
      const svg = renderStatusBadgeSvg({
        label: 'FLOP D-0418',
        value: `${radar.underBondedCount} under-bonded | ${radar.zeroMarginCount} zero-margin`,
        tone,
      });
      return new NextResponse(svg, { status: 200, headers: svgBadgeHeaders(180) });
    }

    const [incidents, oracle] = await Promise.all([
      fetchNetworkIncidents(),
      withTimeout(fetchNetworkOracle(), 6_000, null),
    ]);
    const hs = incidents.healthScore;
    const tone: BadgeTone = hs.score >= 75 ? 'ok' : hs.score >= 50 ? 'warn' : 'fail';
    const miners = oracle?.period?.activeEarningMiners;
    const minersText = miners != null ? `${(miners / 1000).toFixed(1)}k miners` : `#${incidents.chain.headBlock}`;
    const svg = renderStatusBadgeSvg({
      label: 'FLOP Testnet',
      value: `${hs.score}/100 (${hs.grade}) | ${incidents.chain.feeMultiplier}x | ${minersText}`,
      tone,
      ariaLabel: `FLOP Testnet Health ${hs.score}/100 (${hs.grade}), ${incidents.chain.feeMultiplier}x gas`,
    });
    return new NextResponse(svg, { status: 200, headers: svgBadgeHeaders(120) });
  } catch {
    const svg = renderStatusBadgeSvg({
      label: 'FLOP Testnet',
      value: 'RPC BUSY',
      tone: 'neutral',
    });
    return new NextResponse(svg, { status: 200, headers: svgBadgeHeaders(30) });
  }
}
