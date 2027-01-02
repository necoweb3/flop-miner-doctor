import type {
  AgentDiagnosticReport,
  CheckStatus,
  FaucetStatusSummary,
  GpuProbeNetworkStats,
  MinerDiagnosticReport,
  NetworkBlockRewardsSummary,
  UpgradeRunbook,
  ValidatorDiagnosticReport,
} from '@/lib/flop-rpc';

export const REPO_URL = 'https://github.com/necoweb3/flop-miner-doctor';
export const FLOP_ISSUES_URL = 'https://github.com/flop-labs/network/issues/';

export const SAMPLE_PROBED_MINER = '5G9WLrBNZynrwUbk8ogd11kYdRnyDQ8YPfyJh5M1Vud1bDzj';
export const SAMPLE_LEGACY_MINER = '5FQu8YdWnqcSCxFL4r6xRC4NsjK8DAj8nqV2nbhWrvGnQcDh';
export const SAMPLE_AGENT = '5DxtD3YvTFRWgSev2YvBo9QvSvSTb3svTnHs1uQLRz6KqT2q';
export const SAMPLE_VALIDATOR = '5EeNSmuxwBppHkj3pibhkKNeDPuNem8GfpD16ZaBLVQM9FvN';

export type ActiveTab = 'miner' | 'agent' | 'validator' | 'probe' | 'cli';

export interface NetworkSummary {
  headBlock: number;
  specVersion: number;
  feeMultiplier: number;
  recommendedTipFlop?: number;
  faucetStatus?: FaucetStatusSummary | null;
  blockRewards?: NetworkBlockRewardsSummary | null;
  gpuProbeCount?: number | null;
  gpuProbeStats?: GpuProbeNetworkStats | null;
  upgradeRunbook?: UpgradeRunbook | null;
}

export function formatCompactGn(gn: number): string {
  if (gn >= 1e12) return `${(gn / 1e12).toFixed(2)}T`;
  if (gn >= 1e9) return `${(gn / 1e9).toFixed(2)}B`;
  if (gn >= 1e6) return `${(gn / 1e6).toFixed(2)}M`;
  if (gn >= 1e3) return `${(gn / 1e3).toFixed(1)}K`;
  return gn.toLocaleString('en-US');
}

export function formatFlop(val: number, maxDecimals = 2): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: Math.min(2, maxDecimals),
    maximumFractionDigits: maxDecimals,
  });
}

export function formatVoucherDisplay(raw: string, decimals = 2): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return '0.00';
  return num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Replace ASCII G_n notation with crisp typographic Gₙ for UI copy (never used in copyable CLI/JSON). */
export function prettifyUnits(text: string): string {
  return text.replace(/\bG_n\b/g, 'Gₙ');
}

export function statusColorClass(status: CheckStatus | MinerDiagnosticReport['verdict']): string {
  if (status === 'PASS' || status === 'HEALTHY') return 'tag tag-ok';
  if (status === 'WARN' || status === 'DEGRADED') return 'tag tag-warn';
  return 'tag tag-fail';
}

export function statusDotClass(status: CheckStatus | MinerDiagnosticReport['verdict']): string {
  if (status === 'PASS' || status === 'HEALTHY') return 'status-dot';
  if (status === 'WARN' || status === 'DEGRADED') return 'status-dot status-dot-warn';
  return 'status-dot status-dot-fail';
}

export function verdictRailClass(verdict: MinerDiagnosticReport['verdict']): string {
  if (verdict === 'HEALTHY') return 'verdict-rail verdict-rail-ok';
  if (verdict === 'DEGRADED') return 'verdict-rail verdict-rail-warn';
  return 'verdict-rail verdict-rail-fail';
}

export function shortHex(hex: string): string {
  if (hex.length <= 18) return hex;
  return `${hex.slice(0, 10)}…${hex.slice(-6)}`;
}

export function shortSs58(addr: string): string {
  if (addr.length <= 14) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-5)}`;
}

export function buildMinerAiPrompt(r: MinerDiagnosticReport): string {
  const issues = r.checks
    .filter((c) => c.status !== 'PASS')
    .map(
      (c) =>
        `- [${c.status}] ${c.title}: ${c.value} (${c.detail})${c.remediation ? ` | Fix: ${c.remediation}` : ''}`
    );
  const zombies = r.miner.reservations.slots
    .filter((s) => s.isExpired)
    .map((s) => `  - computeChannel.timeout("${s.channelId}") (escrow ${s.escrowFlop} FLOP)`);
  const paLines = (r.priorityActions ?? []).map(
    (a) => `- [${a.priority}] ${a.title}: ${a.impact} -> ${a.action}${a.command ? ` | Call: ${a.command}` : ''}`
  );
  const pb = r.miner.peerBenchmark;
  const rb = r.upgradeRunbook;
  return [
    `Help me audit and safely fix my FLOP Network Testnet miner (${r.miner.address}).`,
    `Live snapshot from FLOP Doctor (https://flopdoctor.xyz · block #${r.network.headBlock}, runtime ${r.network.specVersion}, gas ${r.network.feeMultiplier}x, verdict=${r.verdict}):`,
    `- Calibration: ${
      r.miner.gpuProbe?.probed
        ? `gpu-probe-v${r.miner.gpuProbe.protocolVersion} (${r.miner.gpuProbe.measuredTflops} TFLOP/s, cap ${r.miner.gpuProbe.effectiveCapGnPerSec} G_n/s)`
        : `Legacy Retained Cap (${r.miner.calibration.capGflopsPerSec ?? 0} GFLOP/s, ${r.miner.calibration.estDaysRemaining ?? '?'}d left, expires #${r.miner.calibration.expiresAt ?? '?'})`
    }`,
    r.miner.directoryProfile?.listed
      ? `- Directory Profile: model=${r.miner.directoryProfile.model ?? 'unknown'}, advertised minEscrow=${r.miner.directoryProfile.minEscrowFlop ?? '?'} FLOP, maxTurns=${r.miner.directoryProfile.maxTurns ?? '?'}, maxDuration=${r.miner.directoryProfile.maxDurationBlocks ?? '?'} blks, latency=${r.miner.directoryProfile.latencyMs ?? '?'}ms, ready=${r.miner.directoryProfile.ready}`
      : '',
    `- Ops Balance: ${r.miner.freeBalanceFlop} FLOP | Reservations: ${r.miner.reservations.activeLive} live / ${r.miner.reservations.expiredZombies} expired`,
    r.miner.blockRewards
      ? `- MinerBlockReward Period #${r.miner.blockRewards.periodIndex}: ${r.miner.blockRewards.creditedGn.toLocaleString('en-US')} coop G_n (rank #${r.miner.blockRewards.rank ?? 'unranked'}/${r.miner.blockRewards.activeEarningMiners}, est ~${r.miner.blockRewards.estPayoutFlop.toFixed(2)} FLOP)`
      : '',
    r.miner.capacityStake?.registered
      ? `- Capacity-Bonded Stake (D-0418 / #4782): ${r.miner.capacityStake.effectiveStakeFlop.toFixed(4)} / ${r.miner.capacityStake.requiredStakeFlop.toFixed(4)} FLOP (margin ${r.miner.capacityStake.marginFlop >= 0 ? '+' : ''}${r.miner.capacityStake.marginFlop.toFixed(4)} FLOP${r.miner.capacityStake.underBonded ? ' - UNDER-BONDED SETTLEMENTS REFUSED!' : ''})`
      : '',
    r.miner.recentSettleHealth?.indexerOk
      ? `- Recent Settle Health (#4384 scan): ${r.miner.recentSettleHealth.failedSettles} failed / ${r.miner.recentSettleHealth.totalSettles} settles${r.miner.recentSettleHealth.realizedGnPerHour ? ` (${(r.miner.recentSettleHealth.realizedGnPerHour / 1e6).toFixed(1)}M G_n/hr, ${r.miner.recentSettleHealth.dropCapacityCount ?? 0} drops)` : ''} (~${r.miner.recentSettleHealth.estBurnedFlop} FLOP burned, repeatedFailChannels=${r.miner.recentSettleHealth.repeatedFailChannels})`
      : '',
    pb
      ? `- Same-GPU Peer Benchmark (${pb.capRangeMin}-${pb.capRangeMax} G_n/s, ${pb.peerCount} peers${pb.modelFilter ? `, model ${pb.modelFilter}` : ''}): P${pb.yourPercentileInClass ?? '?'} (${formatCompactGn(pb.yourPeriodGn)} vs median ${formatCompactGn(pb.peerMedianPeriodGn)} / P90 ${formatCompactGn(pb.peerP90PeriodGn)} G_n; peer median minEscrow=${pb.peerMedianMinEscrowFlop ?? '?'} FLOP, latency=${pb.peerMedianLatencyMs ?? '?'}ms)`
      : '',
    paLines.length > 0 ? `\nTop Priority Actions:\n${paLines.join('\n')}` : '',
    issues.length > 0 ? `\nFindings requiring attention:\n${issues.join('\n')}` : '\nAll on-chain checks passed.',
    zombies.length > 0 ? `\nExpired zombie slots to timeout:\n${zombies.join('\n')}` : '',
    `\nOfficial upgrade guide: ${rb.officialDocUrl}`,
    `Live releases.json (${rb.manifestUrl}): miner-worker v${rb.components.minerWorker.latest}, miner-vllm-toploc v${rb.components.minerVllmToploc.latest}`,
    `\nSafe next steps on my host (read-only first, never touch private keys or create a new account):`,
    `1) curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs -o flop-miner-doctor.mjs`,
    `2) node flop-miner-doctor.mjs --check-probe --miner ${r.miner.address}`,
    `3) If any local worker/vLLM/fence issues are found, preview with --fix --dry-run before asking me to apply --fix.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildAgentAiPrompt(a: AgentDiagnosticReport): string {
  const chLines = a.agent.channels.map(
    (c) =>
      `- ${c.channelId} (${c.state}, escrow ${c.escrowFlop} FLOP, verdict=${c.profitVerdict}, estFee=${c.estFeeFlop ?? 'n/a'} FLOP, breakEven=${c.breakEvenMultiplier ? `${c.breakEvenMultiplier}x` : 'n/a'}${c.extrinsicHint ? `, call=${c.extrinsicHint}` : ''})`
  );
  const findings = a.checks
    .filter((c) => c.status !== 'PASS')
    .map((c) => `- [${c.status}] ${c.title}: ${c.value} (${c.remediation || c.detail})`);
  return [
    `Help me inspect and safely rescue my FLOP Network Testnet agent wallet (${a.agent.address}) without losing FLOP to recovery gas.`,
    `Live snapshot from FLOP Doctor (https://flopdoctor.xyz · block #${a.network.headBlock}, runtime ${a.network.specVersion}, gas ${a.network.feeMultiplier}x, verdict=${a.verdict}):`,
    `- Free Balance: ${a.agent.freeBalanceFlop} FLOP | Agent Vouchers: ${a.agent.agentVouchers}`,
    `- Open Gas Now: ~${a.network.estOpenFeeFlop} FLOP | Timeout Gas Now: ~${a.network.estTimeoutFeeFlop} FLOP`,
    `- Locked Escrow: ${a.agent.totalLockedEscrowFlop} FLOP (recoverable now: ${a.agent.recoverableEscrowFlop} FLOP, profitable now: ${a.agent.profitableNowCount})`,
    a.agent.spendGate?.indexerOk
      ? `- Faucet Spend-Gate (0.425 FLOP minerPaid): latest settled ~${(a.agent.spendGate.latestEstMinerPaidFlop ?? 0).toFixed(3)} FLOP (${a.agent.spendGate.likelyUnlocked ? 'LIKELY UNLOCKED' : `-${a.agent.spendGate.shortfallFlop.toFixed(3)} FLOP short`}; ${a.agent.spendGate.recentSettledCount} settled, ${a.agent.spendGate.recentTimedOutCount} timed out)`
      : '',
    findings.length > 0 ? `\nFindings:\n${findings.join('\n')}` : '',
    chLines.length > 0 ? `\nNon-closed channels:\n${chLines.join('\n')}` : '\nNo locked/expired channels found in recent history.',
    `\nRules to follow:`,
    `1) Only submit PROFITABLE_NOW channels (escrow > estFee + 0.05 FLOP). Never submit WAIT_LOWER_GAS channels at a net loss.`,
    `2) For new sessions, always use >= 0.52 FLOP escrow (0.52 * 0.85 = 0.442 > 0.425 FLOP minerPaid faucet spend gate) and never create a second agent wallet.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildAgentRescueIssueDraft(a: AgentDiagnosticReport): {
  title: string;
  body: string;
  githubUrl: string;
} {
  const stuck = a.agent.channels.filter(
    (c) =>
      c.isRecoverable &&
      (c.profitVerdict === 'WAIT_LOWER_GAS' || c.profitVerdict === 'INSUFFICIENT_BALANCE')
  );
  const totalEscrow = Number(stuck.reduce((s, c) => s + c.escrowFlop, 0).toFixed(4));
  const title = `access: permissionless computeChannel.timeout request for ${stuck.length} expired channel(s) (${totalEscrow} FLOP escrow)`;
  const rows = stuck.map(
    (c) =>
      `| \`${c.channelId}\` | \`${c.state}\` | ${c.escrowFlop.toFixed(4)} FLOP | ~${(c.estTotalReclaimFeeFlop ?? c.estFeeFlop ?? a.network.estTimeoutFeeFlop).toFixed(3)} FLOP | \`${c.extrinsicHint ?? `computeChannel.timeout("${c.channelId}")`}\` |`
  );
  const body = [
    `### Agent Permissionless Channel Rescue Request`,
    ``,
    `- **Agent SS58:** \`${a.agent.address}\``,
    `- **Snapshot Block:** #${a.network.headBlock.toLocaleString('en-US')} (Runtime ${a.network.specVersion}, feeMultiplier ${a.network.feeMultiplier}x)`,
    `- **Free Balance:** ${a.agent.freeBalanceFlop.toFixed(4)} FLOP`,
    `- **Stuck Recoverable Escrow:** ${totalEscrow} FLOP across ${stuck.length} expired channel(s)`,
    `- **Reason:** Current timeout fee (~${a.network.estTimeoutFeeFlop} FLOP + tip at ${a.network.feeMultiplier}x gas) exceeds remaining balance or per-channel escrow.`,
    `- **Live Read-Only Verification:** https://flopdoctor.xyz/?tab=agent&agent=${a.agent.address}`,
    ``,
    `### Expired Channels`,
    `| Channel ID | State | Escrow | Est. Reclaim Fee | Extrinsic |`,
    `|---|---|---:|---:|---|`,
    ...rows,
    ``,
    `Requesting permissionless \`timeout()\` / \`expireForceOpen()\` (or temporary gas top-up) so locked escrow can be returned to the agent wallet. Generated via FLOP Doctor.`,
  ].join('\n');
  const githubUrl = `https://github.com/flop-labs/network/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  return { title, body, githubUrl };
}

export function buildUpgradeAiPrompt(rb: UpgradeRunbook): string {
  return [
    `Help me safely upgrade my FLOP Network Testnet miner to Runtime 1.14.58 (gpu-probe-v1) without losing my calibration cap or account.`,
    `Official guide: ${rb.officialDocUrl}`,
    `Live releases.json (${rb.manifestUrl}):`,
    `- miner-worker: v${rb.components.minerWorker.latest} (${rb.components.minerWorker.image})`,
    `- miner-vllm-toploc: v${rb.components.minerVllmToploc.latest} (${rb.components.minerVllmToploc.image})`,
    `\nCritical rules to verify BEFORE touching anything:`,
    ...rb.keyRules.map((rule, i) => `${i + 1}) [${rule.severity}] ${rule.title}: ${rule.detail}`),
    `\nStart by running the zero-dependency pre-flight check on my server (read-only):`,
    rb.preFlightCli,
  ].join('\n');
}

export function buildValidatorAiPrompt(v: ValidatorDiagnosticReport): string {
  const issues = v.checks
    .filter((c) => c.status !== 'PASS')
    .map(
      (c) =>
        `- [${c.status}] ${c.title}: ${c.value} (${c.detail})${c.remediation ? ` | Fix: ${c.remediation}` : ''}`
    );
  return [
    `Help me audit and safely troubleshoot my FLOP Network Testnet validator (${v.validator.address}).`,
    `Live on-chain snapshot from FLOP Doctor (https://flopdoctor.xyz · block #${v.network.headBlock}, finalized #${v.network.finalizedBlock}, session #${v.network.currentSession}, runtime ${v.network.specVersion}, verdict=${v.verdict}):`,
    `- Active Set: registered=${v.validator.registered}, inActiveValidators=${v.validator.inActiveValidators}, inSessionSet=${v.validator.inSessionSet}, disabled=${v.validator.sessionDisabled}`,
    `- Session Keys (BABE/AuthDisc/Aleph): ${v.validator.hasNextKeys ? 'ALL 3 SET' : 'MISSING'}`,
    `- Stake: ${v.validator.stake.totalFlop.toLocaleString('en-US')} FLOP total (self ${v.validator.stake.selfFlop.toLocaleString('en-US')}, sponsored ${v.validator.stake.sponsoredFlop.toLocaleString('en-US')}; min floor ${v.network.minimumValidatorStakeFlop.toLocaleString('en-US')} FLOP) | jailed=${v.validator.penalties.jailed}, blacklisted=${v.validator.penalties.blacklisted}, slashes=${v.validator.penalties.slashingEventCount}`,
    `- Producer Committee (#4717): inCurrent=${v.validator.producer.inCurrentCommittee}, inNext=${v.validator.producer.inNextCommittee}, authored=${v.validator.producer.authoredBlocks} (exp ~${v.validator.producer.expectedBlocks}, ${v.validator.producer.productionPct ?? 0}%), failures=${v.validator.producer.historyFailures}/${v.validator.producer.historyLength}, bannedUntil=${v.validator.producer.bannedUntilSession ?? 'none'}`,
    `- Aleph Finality: inCurrentCommittee=${v.validator.aleph.inCurrentCommittee} (${v.network.alephCommitteeSize} seats, lag ${v.network.finalityLagBlocks} blks)`,
    `- DA Endpoint (#4743): ${v.validator.da.endpointUrl ?? 'NONE'} (validPublic=${v.validator.da.endpointValidPublic})`,
    issues.length > 0 ? `\nFindings requiring attention:\n${issues.join('\n')}` : '\nAll on-chain validator checks passed.',
    `\nInspect my node logs, keystore, NTP sync, and DA port reachability in read-only mode first before proposing any changes.`,
  ].join('\n');
}
