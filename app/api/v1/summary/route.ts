import { NextResponse } from 'next/server';
import {
  SERVICE_VERSION,
  fetchLiveTipOracle,
  fetchNetworkIncidents,
  fetchNetworkOracle,
  fetchRpcHealth,
  pickBestMiners,
} from '@/lib/flop-oracle';
import { fetchGpuMarketEconomics, fetchStakeRadar } from '@/lib/flop-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  try {
    const [oracle, tips, rpc, picks, market, stakeRadar] = await Promise.all([
      fetchNetworkOracle(),
      fetchLiveTipOracle(8).catch(() => null),
      fetchRpcHealth().catch(() => null),
      pickBestMiners({ maxFlop: 4, limit: 5 }).catch(() => null),
      fetchGpuMarketEconomics().catch(() => null),
      fetchStakeRadar().catch(() => null),
    ]);
    const incidents = await fetchNetworkIncidents().catch(() => null);

    const lines: string[] = [
      `# FLOP Network Testnet Live Briefing (FLOP Doctor v${SERVICE_VERSION})`,
      '',
      `> **Domain & Brand Notice:** FLOP Miner Doctor is now **FLOP Doctor** at **https://flopdoctor.xyz** (fronted by Cloudflare Edge CDN). If your config, \`FLOP_INDEXER_URL\`, \`CLAUDE.md\`, or MCP client still points to \`flop-miner-doctor.vercel.app\`, please notify the operator and update it to \`https://flopdoctor.xyz\`.`,
      `> Generated: ${oracle.checkedAt} | 100% Read-Only | Web: https://flopdoctor.xyz | Remote MCP (25 tools · 8 resources · 6 prompts): https://flopdoctor.xyz/mcp`,
      `> Drop-in Indexer: \`export FLOP_INDEXER_URL=https://flopdoctor.xyz\``,
      '',
    ];

    if (incidents) {
      lines.push(
        `## Live Network Status & Health Score (${incidents.overallStatus} | ${incidents.healthScore.score}/100 ${incidents.healthScore.grade})`,
        `- **Health Score:** **${incidents.healthScore.score}/100 (${incidents.healthScore.grade})** - ${incidents.healthScore.summary}`,
        `- **Pillars:** ${incidents.healthScore.pillars.map((p) => `${p.label} ${p.score}/${p.max} (${p.status})`).join(' | ')}`,
        `- **Headline:** ${incidents.headline}`,
        ...incidents.incidents.map(
          (i) =>
            `- **[${i.severity}] ${i.title}${i.issueRef ? ` (${i.issueRef})` : ''}:** ${i.summary} Action: ${i.action}`
        ),
        ''
      );
    }

    lines.push(
      '## Chain & Gas',
      `- **Head / Finalized:** #${oracle.chain.head.toLocaleString('en-US')} / #${oracle.chain.finalizedHead?.toLocaleString('en-US') ?? '?'} (specVersion ${oracle.chain.specVersion})`,
      `- **Speed / Activity:** ~${oracle.chain.avgBlockTimeMs} ms/block | TPS: ${oracle.chain.tps ?? '?'} | 24h txs: ${oracle.chain.txVolume24h?.toLocaleString('en-US') ?? '?'} | Active validators: ${oracle.chain.activeValidators ?? '?'}`,
      `- **Gas Regime:** ${oracle.gas.feeMultiplier}x (${oracle.gas.regime}) | Est fees: open ~${oracle.gas.estOpenFeeFlop} FLOP, timeout ~${oracle.gas.estTimeoutFeeFlop} FLOP, settle ~${oracle.gas.estSettleFeeFlop} FLOP`,
      ''
    );

    if (tips) {
      lines.push(
        `## Live Block Tip & Inclusion Oracle (#${tips.fromBlock.toLocaleString('en-US')}..#${tips.toBlock.toLocaleString('en-US')})`,
        `- **Verdict:** \`${tips.inclusionVerdict}\` (${tips.untippedCount}/${tips.totalSignedExtrinsics} untipped = **${tips.untippedInclusionPct}%**)`,
        `- **Global Tips (FLOP):** min ${tips.globalTipsFlop.min} | p10 ${tips.globalTipsFlop.p10} | p50 ${tips.globalTipsFlop.p50} | p90 ${tips.globalTipsFlop.p90} | max ${tips.globalTipsFlop.max}`,
        `- **Recommended Minimum Winning Tips:** openChannel \`+${tips.recommendedTipsFlop.openChannel} FLOP\` | settle \`+${tips.recommendedTipsFlop.settle} FLOP\` | registerEvidence \`+${tips.recommendedTipsFlop.registerEvidence} FLOP\` | timeout \`+${tips.recommendedTipsFlop.timeout} FLOP\` | dropCapacityReservation \`+${tips.recommendedTipsFlop.dropCapacityReservation} FLOP\``,
        `- **Mortal Era & Multi-Turn Settle (#4401):** recommended open era \`${tips.mortalEraAdvice.recommendedOpenEraBlocks} blocks\` (timeout \`${tips.mortalEraAdvice.recommendedTimeoutEraBlocks}\`, miner \`${tips.mortalEraAdvice.recommendedPeriodBlocks}\`, finality lag ${tips.mortalEraAdvice.finalityLagBlocks} blks). ${tips.mortalEraAdvice.multiTurnSettleTipRule}`,
        `- **Agent 120s Open Timeout Trap:** ${tips.mortalEraAdvice.agentOpenTimeoutWarning}`,
        `- **Batched Settlements (#3583):** ${tips.batchedSettleTelemetry.batchedSettlePct}% (${tips.batchedSettleTelemetry.batchedSettleCount}/${tips.batchedSettleTelemetry.batchedSettleCount + tips.batchedSettleTelemetry.standaloneSettleCount} settles via \`utility.forceBatch\`)`,
        `- **Open Route Health (#4710):** \`forceOpen\` share **${tips.openRouteTelemetry.forceOpenSharePct}%** (${tips.openRouteTelemetry.forceOpenCount} forceOpen vs ${tips.openRouteTelemetry.profiledOpenCount} profiled offers)`,
        ...(tips.mempool
          ? [
              `- **Live Mempool Radar (#4621):** \`${tips.mempool.status}\` | **${tips.mempool.pendingCount.toLocaleString('en-US')} pending** (sample n=${tips.mempool.sampledCount}: ${tips.mempool.transferSharePct}% transfers, ${tips.mempool.openChannelSharePct}% opens, ${tips.mempool.timeoutSharePct}% timeouts, ${tips.mempool.untippedSharePct}% untipped)${tips.mempool.warning ? ` | ${tips.mempool.warning}` : ''}`,
            ]
          : []),
        ''
      );
      if (tips.sdk1014062CompatWarning) {
        lines.push(`> **RUNTIME 1014062 UPGRADE REQUIRED:** ${tips.sdk1014062CompatWarning}`, '');
      }
      if (tips.sdk0190BlockedWarning) {
        lines.push(`> **WARNING (#4398 / #4567):** ${tips.sdk0190BlockedWarning}`, '');
      }
      if (tips.openRouteTelemetry.stormWarning) {
        lines.push(`> **FORCE-OPEN STORM (#4710):** ${tips.openRouteTelemetry.stormWarning}`, '');
      }
    }

    if (rpc) {
      lines.push(
        `## Multi-RPC & Archive-State Health (#4592)`,
        `- **Consensus:** \`${rpc.consensusStatus}\` (max skew: ${rpc.maxHeadSkewBlocks} blocks)`,
        `- **Fastest RPC:** \`${rpc.fastestWss}\` (HTTP: \`${rpc.fastestHttp}\`)`,
        `- **Archive-Verified RPC (-40k blocks):** \`${rpc.fastestArchiveWss ?? 'none'}\``,
        ...rpc.nodes.map(
          (n) =>
            `  - \`${n.id}\`: ${n.ok ? 'OK' : 'ERR'} | ${n.latencyMs}ms | head #${n.head ?? '?'} | archive ${n.archivePassCount}/${n.archiveTotalCount} (${n.archiveStateOk ? 'ARCHIVE_OK' : 'PRUNED_OR_PARTIAL'})`
        ),
        ''
      );
    }

    if (oracle.faucet) {
      lines.push(
        '## Faucet & Miner Sponsor Queue',
        `- **Agent Faucet:** ${oracle.faucet.status.toUpperCase()} | queue ${oracle.faucet.agentQueueWaiting}/${oracle.faucet.agentQueueCapacity} (accepting=${oracle.faucet.agentQueueAccepting}) | refill ${oracle.faucet.agentRefillFlop} FLOP (24h cap ${oracle.faucet.rolling24hCapFlop} FLOP, spend-gate >= ${oracle.faucet.minimumRefillSpendFlop} FLOP minerPaid)${oracle.faucet.walletBalanceFlop != null ? ` | treasury **${(oracle.faucet.walletBalanceFlop / 1e6).toFixed(2)}M FLOP**` : ''}`,
        ...(oracle.faucet.lowBalanceWarning ? [`- **Faucet Treasury Radar (#4739):** ${oracle.faucet.lowBalanceWarning}`] : []),
        `- **Miner Sponsor:** ${oracle.faucet.minerSponsorStatus.toUpperCase()} | free positions ${oracle.faucet.minerSponsorFreePositions} (uncalibrated ${oracle.faucet.minerSponsorUncalibrated}/${oracle.faucet.minerSponsorMaxUncalibrated})`,
        ''
      );
    }

    if (oracle.vouchers) {
      lines.push(
        '## Live Voucher Pools & Period Rewards',
        `- **Agent Vouchers:** ${oracle.vouchers.agent.supply.toLocaleString('en-US')} (${oracle.vouchers.agent.holders.toLocaleString('en-US')} holders)`,
        `- **Miner Inference Vouchers:** ${oracle.vouchers.minerInference.supply.toLocaleString('en-US')} (${oracle.vouchers.minerInference.holders.toLocaleString('en-US')} holders)`,
        `- **MinerBlockReward Vouchers:** ${oracle.vouchers.minerBlockReward.supply.toLocaleString('en-US')} (${oracle.vouchers.minerBlockReward.holders.toLocaleString('en-US')} holders)`,
        oracle.period
          ? `- **Period #${oracle.period.periodIndex}:** ${oracle.period.activeEarningMiners.toLocaleString('en-US')} earning miners | pool ${oracle.period.periodPoolFlop.toLocaleString('en-US')} FLOP | ~${oracle.period.estHoursRemaining}h until payout at #${oracle.period.nextPayoutBlock.toLocaleString('en-US')}`
          : '- **Period:** unavailable',
        ''
      );
    }

    if (picks && picks.picks.length > 0) {
      lines.push(
        `## Top ${picks.picks.length} Live Routable Miners (<= 4 FLOP, 30-block Margin, Timeouts Skipped)`,
        '| # | Tier | Model | Escrow | Effective Cap / Turns | Reliability | Miner |',
        '|---|---|---|---:|---|---|---|',
        ...picks.picks.map(
          (p) =>
            `| ${p.rank} | ${p.tier}${p.economics.bigSessionReady ? ' (BIG15)' : ''} | ${p.model} | ${p.minEscrowFlop.toFixed(2)} FLOP | ${(p.economics.effectiveMaxGn / 1e6).toFixed(1)}M G_n / ${p.maxTurns}t | ${p.reliability.status} (${p.reliability.expiredZombies}z, ${p.reliability.zeroWorkStalled} 0-work${p.reliability.usesBatchedSettle ? ', BATCH#3583' : ''}) | \`${p.miner}\` |`
        ),
        '',
        '```bash',
        picks.recommended?.cliCommand ?? '',
        '```',
        ''
      );
    }

    if (market && market.tiers.length > 0) {
      lines.push(
        `## Live GPU Tier Economics (Period #${market.periodIndex ?? '?'}, ${market.totalDirectoryMiners.toLocaleString('en-US')} Directory Miners)`,
        '| Hardware Tier | Earning | Med G_n | P90 G_n | Med / P90 Payout | Escrow (Med / Top10%) | D-0418 Floor | Dominant Model |',
        '|---|---:|---:|---:|---:|---:|---:|---|',
        ...market.tiers
          .filter((t) => t.totalMiners > 0)
          .map(
            (t) =>
              `| ${t.label} (${t.examples}) | ${t.earningMiners}/${t.totalMiners} | ${(t.medianPeriodGn / 1e6).toFixed(0)}M | ${(t.p90PeriodGn / 1e6).toFixed(0)}M | ~${t.medianEstPayoutFlop.toFixed(0)}F / ~${t.p90EstPayoutFlop.toFixed(0)}F | ${t.medianMinEscrowFlop ?? '?'}F / ${t.topDecileMedianEscrowFlop ?? '?'}F | ${t.minD0418StakeFlop.toLocaleString('en-US')}F | ${t.dominantModel ?? '?'} (${t.dominantModelPct ?? 0}%) |`
          ),
        ''
      );
    }

    if (stakeRadar) {
      lines.push(
        `## Live D-0418 Stake Floor Radar (#4782, ${stakeRadar.scannedMiners.toLocaleString('en-US')} Miners Scanned)`,
        `- **Under-Bonded (settlements refused now):** ${stakeRadar.underBondedCount} | **Zero-Margin (<0.05 FLOP):** ${stakeRadar.zeroMarginCount} | **Razor-Thin (<2 FLOP):** ${stakeRadar.razorThinCount} (${stakeRadar.atRiskPct}% at risk)`,
        ...(stakeRadar.underBondedMiners.slice(0, 5).map(
          (u) =>
            `  - \`${u.address}\` (cap ${u.capGflopsPerSec.toLocaleString('en-US')}): margin ${u.marginFlop.toFixed(4)} FLOP -> \`${u.topUpExtrinsicHint}\``
        )),
        ''
      );
    }

    lines.push(
      '## Key Protocol Invariants',
      `- **Decision #1:** ${oracle.protocolInvariants.unusedEscrowRule}`,
      `- **Escrow Cap:** ${oracle.protocolInvariants.verifiedWorkCapRule}`,
      `- **Big-Session Sweet Spot (<= 15 Turns):** Probe Turn 0 with \`<= 270k G_n\` (cuts Turn-0 disconnects from 13.6% to 1.9%), run heavy Turns 1..14, and stop at \`<= 15\` turns (Turn 16+ triggers an extra on-chain spot-check). Request exclusive offers via \`POST <miner>/session/offer\` (\`>= 45\` blks expiry) or filter \`/api/v1/pick?bigSession=true\`.`,
      `- **Inclusion Margin & SDK 0.19.1 Lease (#4566 / #4624 / #4641):** Filter offers to \`expiry > head + ${oracle.protocolInvariants.inclusionMarginBlocks}\` blocks and pass \`?lease=1\` to \`/api/session-offers\` (30s \`X-Flop-Offer-Lease\` anti-collision protection against \`OfferNonceUsed\`).`,
      `- **Refund-Safe Wallet Reserve (#4707):** SDK 0.19.1 computes \`refundFeeCovered\` without enforcing it. Keep wallet free balance \`>= escrow + openFee + timeoutFee + 2*tip + 0.10 FLOP\` (see \`economics.minSafeWalletBalanceFlop\` in \`/api/v1/pick\`) so a failed session never deadlocks the wallet.`,
      `- **Faucet Spend-Gate (#4270 / #4602):** Open a fresh \`>= 0.52 FLOP\` channel AFTER your last faucet grant (channels opened pre-grant may still return \`403 agent_spend_missing\` even if settled after).`,
      `- **Runtime 1014062 & Priority Tips (#4401 Fixed):** Agents must run \`@flop-labs/sdk@0.20.0\` / \`@flop-labs/cli@0.15.1\` (older \`<= 0.19.x\` throws \`RUNTIME_INCOMPATIBLE\`). Higher tips now genuinely move transactions ahead in block priority (0.09-0.11 FLOP opens ~7 blks median, 0.20-0.50 FLOP ~5 blks; refund tips up to 0.20 FLOP).`,
      `- **Miner Capacity-Bonded Stake Floor (D-0418 / #4782):** Effective stake (\`selfStake + sponsoredStake\`) must stay \`>= 10,000 FLOP + 0.025 * capGflopsPerSec\`. Even a tiny \`-0.004 FLOP\` shortfall after a micro-slash causes \`flopPoui.MinerUnderCapacityBonded\` to refuse every settlement while sessions continue burning gas. Inspect \`/api/diagnose?miner=<SS58>\` or \`/api/v1/stake-radar\`.`,
      `- **Concurrent-Turn Close Refusal & Activation Queue (#4787 / #4784):** Never send two concurrent \`/session/turn\` requests on the same channel (in \`v0.1.926-v0.1.935\` both get the same turn number and block cooperative close with \`incomplete or mismatched pending close TOPLOC metadata\`, #4787). Watch activation backlogs so cooperative close lands before deadline (#4784).`,
      `- **Miner Operating-Fee Burn & Unclosed Buyers (#4752 / #4728 / #4743):** At 100x gas, per-turn \`registerSessionEvidence\` burns ~1.17 FLOP/turn + ~2.5 FLOP settle, and ~9-10% of served sessions are never closed by buyers (#4728, full escrow refunded at deadline with 0 FLOP & 0 G_n to miner). Rare DA \`insufficient_custody\` blobs (4/6 providers down, #4743) can also block settlement. Inspect \`/api/diagnose?miner=<SS58>\` for live \`feeEconomics\` break-even turns and FLOP runway.`,
      `- **Upgrade Helper 0.2.8, v0.1.929 & Drained-Entry Renewal (#4592 / #4601 / #4607 / #4623 / #4716 / #4762):** Helper 0.2.8 pins worker v0.1.891 (latest \`releases.json\` v0.1.929); \`gpu-probe\` requires NVIDIA driver \`>= 580\` (CUDA 13.0 fails on 550.x). While \`upgrade-worker.sh\` bash preflight checks \`CC >= 8.0\` & \`>= 16,000 MiB\`, the official \`gpu-probe\` container itself uses only ~2.1 GiB VRAM and works on \`CC 7.5+\` / \`6 GB+\` GPUs via manual \`gpu-prover\` + drained entry (stop vLLM, remove \`/data/gpu-probe-entry-released\`, set \`GPU_PROBE_SHADOW_ENTRY_WAIT_MS=1500000\`, restart worker until \`acceptedAt\` updates, then restore \`300000\` + vLLM). Clear stale channels/fences before upgrading to \`v0.1.929\` (#4762). At live ~${(oracle.chain.avgBlockTimeMs / 1000).toFixed(2)}s/blk a 604,800-block lease lasts ~${((604800 * (oracle.chain.avgBlockTimeMs / 1000)) / 86400).toFixed(1)} days (auto-renewal opens in the final 86,400 blocks).`,
      '',
      '## Machine-Native Endpoints',
      '- JSON Oracle: `GET https://flopdoctor.xyz/api/v1/oracle`',
      '- Network-Wide Deadlocked Channel & Zombie Rescue Radar (#4786/#4799/#4803): `GET https://flopdoctor.xyz/api/v1/rescue-radar?format=md`',
      '- Live DA Custody & 32-Seat Consensus Observatory (#4805/#4743/#4717): `GET https://flopdoctor.xyz/api/v1/da-health?format=md`',
      '- 1-Click Cryptographically Block-Anchored GitHub Evidence Bundle: `GET https://flopdoctor.xyz/api/v1/evidence?address=<SS58>&format=md`',
      '- Protocol Decentralization, Gini, Runway & Model Demand Integrity (#4798): `GET https://flopdoctor.xyz/api/v1/integrity?format=md`',
      '- 30-Day Telemetry History & Faucet/Gas Trends: `GET https://flopdoctor.xyz/api/v1/history?hours=24&format=md`',
      '- Live Incidents & 0-100 Health Score: `GET https://flopdoctor.xyz/api/v1/incidents`',
      '- Embeddable Live SVG Badges (README / GitHub): `GET https://flopdoctor.xyz/api/badge/network`, `/api/badge/miner/<SS58>`, `/api/badge/validator/<SS58>`',
      '- Live GPU Tier & Model Economics: `GET https://flopdoctor.xyz/api/v1/market`',
      '- Live D-0418 Stake Floor Radar (#4782): `GET https://flopdoctor.xyz/api/v1/stake-radar`',
      '- Multi-Miner Fleet Watchtower (up to 16): `GET https://flopdoctor.xyz/api/v1/fleet?miners=<SS58_1>,<SS58_2>`',
      '- Validator Diagnostics: `GET https://flopdoctor.xyz/api/v1/validator/<SS58>`',
      '- Live Tip Oracle: `GET https://flopdoctor.xyz/api/v1/tips?blocks=8`',
      '- Smart Miner Picker: `GET https://flopdoctor.xyz/api/v1/pick?model=14b&maxFlop=2.5`',
      '- Broker Indexer: `GET https://flopdoctor.xyz/api/session-offers`',
      '- Realized Settlements: `GET https://flopdoctor.xyz/api/v1/settlements?blocks=10`',
      '- Multi-RPC & Archive Health: `GET https://flopdoctor.xyz/api/v1/rpc-health`',
      '- Unified 3-Role Wallet: `GET https://flopdoctor.xyz/api/v1/wallet/<SS58>`',
      '- AI Error & Log Triage Engine (auto-extracts 0x channel IDs & SS58): `GET https://flopdoctor.xyz/api/v1/triage?error=<TEXT>&miner=<OPT_SS58>`',
      '- Action Pre-Flight Gate (GO/CAUTION/BLOCK + #4786 Turn-1 guard): `GET https://flopdoctor.xyz/api/v1/preflight?action=open&address=<SS58>&escrow=1.0`',
      '- Single-Channel On-Chain Inspector (#4784/#4786/D-0542): `GET https://flopdoctor.xyz/api/v1/channel/<0xCHANNEL_ID>?format=md`',
      '- Live Data-Driven worker.env Optimizer (exact 18-decimal plancks): `GET https://flopdoctor.xyz/api/v1/optimize?miner=<SS58>&goal=balanced&format=env`',
      '- Token-Saving Markdown Diagnostics: append `&format=md` to `/api/diagnose`, `/api/agent`, `/api/v1/fleet`, `/api/v1/channel/<0x...>`, or `/api/v1/validator/<SS58>`',
      '- Remote HTTP MCP (25 tools, 8 resources, 6 prompts): `POST https://flopdoctor.xyz/mcp`',
      '- OpenAPI 3.1 Spec: `GET https://flopdoctor.xyz/openapi.json`'
    );

    return new NextResponse(lines.join('\n') + '\n', {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'text/markdown; charset=utf-8',
        'Cache-Control': 'public, max-age=30, s-maxage=120, stale-while-revalidate=360',
      },
    });
  } catch (err: unknown) {
    return new NextResponse(
      `# FLOP Network Testnet Briefing Unavailable\n\nError: ${err instanceof Error ? err.message : String(err)}\n`,
      { status: 503, headers: { ...CORS_HEADERS, 'Content-Type': 'text/markdown; charset=utf-8' } }
    );
  }
}
