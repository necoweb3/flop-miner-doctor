import {
  computeBlockTimeEffectiveCap,
  type BlockTimeCapAnalysis,
} from './flop-persistent';
import {
  fetchLiveTipOracle,
  fetchNetworkIncidents,
  fetchNetworkOracle,
  fetchRpcHealth,
  type NetworkIncidentsReport,
} from './flop-oracle';
import {
  diagnoseAgent,
  diagnoseMiner,
  diagnoseValidator,
  fetchGpuMarketEconomics,
  getCachedUnderBondedSet,
  inspectChannel,
  validateSs58,
  type AgentDiagnosticReport,
  type ChannelInspectionReport,
  type FleetAuditReport,
  type GpuTierEconomics,
  type MinerDiagnosticReport,
  type ValidatorDiagnosticReport,
} from './flop-rpc';

export interface ErrorSignatureMatch {
  id: string;
  confidence: 'HIGH' | 'MEDIUM';
  issueRef: string;
  role: 'miner' | 'agent' | 'validator' | 'network';
  title: string;
  rootCause: string;
  doNotDo: string[];
  steps: string[];
  recommendedEndpoints: string[];
}

export interface ErrorTriageReport {
  checkedAt: string;
  query: string;
  matchedCount: number;
  aiSummary: string;
  extractedEntities?: {
    channelId: string | null;
    ss58Addresses: string[];
  };
  matches: ErrorSignatureMatch[];
  liveContext: {
    overallNetworkStatus: NetworkIncidentsReport['overallStatus'] | null;
    activeIncidents: Array<{ id: string; severity: string; title: string; issueRef: string | null }>;
    channelVerdict?: ChannelInspectionReport['verdict'] | null;
    channelSummary?: string | null;
    channelExtrinsicHint?: string | null;
    minerVerdict?: string | null;
    minerTopActions?: MinerDiagnosticReport['priorityActions'];
    agentVerdict?: string | null;
    agentTopActions?: AgentDiagnosticReport['priorityActions'];
    validatorVerdict?: string | null;
    validatorTopActions?: ValidatorDiagnosticReport['priorityActions'];
  };
  nextToolCalls: string[];
}

interface SignatureRule {
  id: string;
  issueRef: string;
  role: ErrorSignatureMatch['role'];
  title: string;
  patterns: RegExp[];
  keywords: string[];
  rootCause: string;
  doNotDo: string[];
  steps: string[];
  recommendedEndpoints: string[];
}

const SIGNATURE_RULES: SignatureRule[] = [
  {
    id: 'miner_under_capacity_bonded',
    issueRef: '#4782',
    role: 'miner',
    title: 'D-0418 MinerUnderCapacityBonded (Settlements Refused After Micro-Slash)',
    patterns: [/MinerUnderCapacityBonded/i, /under[- ]?bonded/i, /capacity[- ]?proportional/i, /D-?0418/i],
    keywords: ['underbonded', 'slash', 'stake', 'refused', 'settle', 'topupselfstake'],
    rootCause:
      'Effective miner stake (selfStake + sponsoredStake) fell below 10,000 FLOP + 0.025 * capGflopsPerSec (often by <0.01 FLOP after a tiny slash). The chain refuses every settlement while sessions continue burning 2.8-5 FLOP gas.',
    doNotDo: [
      'Do NOT wipe or recreate the miner account or state directory.',
      'Do NOT keep retrying settlements without topping up self-stake first.',
    ],
    steps: [
      'Inspect GET /api/diagnose?miner=<SS58> (or GET /api/v1/stake-radar) to read exact shortfall and copyable topUpSelfStake call.',
      'Submit minerStaking.topUpSelfStake with at least shortfall + 5-10 FLOP cushion for future micro-slashes.',
      'Verify next settlement lands cleanly on-chain (or restart worker if settlement queue stalled).',
    ],
    recommendedEndpoints: ['GET /api/diagnose?miner=<SS58>', 'GET /api/v1/stake-radar'],
  },
  {
    id: 'concurrent_turn_toploc_mismatch',
    issueRef: '#4787',
    role: 'miner',
    title: 'Concurrent /session/turn Duplicate Turn Number (Pending Close TOPLOC Refused)',
    patterns: [/incomplete or mismatched pending close TOPLOC metadata/i, /same turn number/i, /duplicate turn/i],
    keywords: ['toploc', 'pending close', 'mismatched', 'concurrent', 'turn'],
    rootCause:
      'In miner-worker v0.1.926-v0.1.935, two overlapping /session/turn requests on the same channel are assigned the same turn number, causing every subsequent cooperative close to fail with TOPLOC metadata mismatch.',
    doNotDo: [
      'Do NOT send concurrent turns on the same compute channel from an agent client.',
      'Do NOT blindly drop slots with active paid turns before confirming close is permanently unrecoverable.',
    ],
    steps: [
      'Ensure agent clients strictly serialize /session/turn calls per channel (1 in-flight turn at a time).',
      'Inspect the stuck channel via GET /api/diagnose?miner=<SS58> to see deadline delta and whether timeout() or dropCapacityReservation() applies.',
    ],
    recommendedEndpoints: ['GET /api/diagnose?miner=<SS58>'],
  },
  {
    id: 'mailbox_503_reader_exhausted',
    issueRef: '#4778',
    role: 'network',
    title: 'Official Mailbox HTTP 503 (Reader Capacity Exhausted)',
    patterns: [/reader capacity exhausted/i, /mailbox.*503/i, /503.*mailbox/i],
    keywords: ['mailbox', '503', 'reader', 'exhausted', 'visibleoffers'],
    rootCause:
      'mailbox.testnet.flop.network is overloaded and rejecting offer reads/publishes with HTTP 503. Stock agents fail offer discovery or fall back to forceOpen (#4710/#4781).',
    doNotDo: [
      'Miners: do NOT wipe state or restart repeatedly during an upstream mailbox outage.',
      'Agents: do NOT hammer forceOpen blindly without checking miner terms.',
    ],
    steps: [
      'Check GET /api/v1/incidents to confirm live mailbox status.',
      'Agents: export FLOP_INDEXER_URL=https://flopdoctor.xyz for 5-source leased offers or use POST <miner>/session/offer directly.',
    ],
    recommendedEndpoints: ['GET /api/v1/incidents', 'GET /api/session-offers?lease=1', 'GET /api/v1/pick?model=14b'],
  },
  {
    id: 'faucet_disconnected_or_draining',
    issueRef: '#4779',
    role: 'agent',
    title: 'Testnet Faucet Disconnected, Busy, or Treasury Low (#4779 / #4739)',
    patterns: [/faucet_busy/i, /indexerReady.*false/i, /faucet.*disconnect/i, /faucet.*down/i, /faucet.*empty/i],
    keywords: ['faucet', 'grant', 'starter', 'refill', 'treasury', 'queue'],
    rootCause:
      'Either faucet.flop.network signer/indexer is disconnected (#4779), the agent queue is saturated, or the faucet treasury wallet is draining (#4739).',
    doNotDo: [
      'Do NOT spin up multiple duplicate agent wallets (violates faucet fairness / sybil rules).',
      'Do NOT hammer claim loops faster than SDK backoff.',
    ],
    steps: [
      'Check GET /api/v1/incidents and GET /api/v1/oracle for live faucet.status, indexerReady, queue depth, and treasury balance.',
      'Ensure agent runs @flop-labs/sdk@0.20.0 / @flop-labs/cli@0.15.1 (Runtime 1014062).',
      'If claiming a refill, verify >=0.425 FLOP post-grant minerPaid spend via GET /api/agent?agent=<SS58>.',
    ],
    recommendedEndpoints: ['GET /api/v1/incidents', 'GET /api/v1/oracle', 'GET /api/agent?agent=<SS58>'],
  },
  {
    id: 'runtime_1014062_sdk_incompatible',
    issueRef: '#4401',
    role: 'agent',
    title: 'RUNTIME_INCOMPATIBLE (Agent SDK <= 0.19.x on Runtime 1014062)',
    patterns: [/RUNTIME_INCOMPATIBLE/i, /1014062/i, /unsupported runtime/i, /specVersion/i],
    keywords: ['runtime', 'incompatible', 'sdk', '0.19', '0.20', 'upgrade'],
    rootCause:
      'FLOP Testnet upgraded to Runtime specVersion 1014062 (linear priority tips). Agents on @flop-labs/sdk <= 0.19.x or CLI <= 0.15.0 fail compatibility checks.',
    doNotDo: ['Do NOT force-bypass runtime checks on outdated SDKs.'],
    steps: [
      'Upgrade to @flop-labs/sdk@0.20.0 and @flop-labs/cli@0.15.1.',
      'Fetch live winning priority tips from GET /api/v1/tips before signing extrinsics.',
    ],
    recommendedEndpoints: ['GET /api/v1/oracle', 'GET /api/v1/tips?blocks=8'],
  },
  {
    id: 'settle_exceeds_calibration_cap',
    issueRef: '#4384',
    role: 'miner',
    title: 'SettlementExceedsCalibrationCap Retry-Burn Loop',
    patterns: [/SettlementExceedsCalibrationCap/i, /exceeds.*calibration.*cap/i, /settle.*burn/i, /reverted.*settle/i],
    keywords: ['settlement', 'calibration', 'cap', 'revert', 'burning', 'gas'],
    rootCause:
      'Accumulated session G_n exceeded reservationRate * maxDurationBlocks, causing miner-worker to retry settle() in a loop and burn ~2.5-5 FLOP per revert at 100x gas.',
    doNotDo: ['Do NOT keep high concurrent seats (e.g. 8-16) on a mid-cap GPU while allowing huge multi-turn sessions.'],
    steps: [
      'Check GET /api/diagnose?miner=<SS58> -> inspect miner.recentSettleHealth and per-slot cap.',
      'Lower MINER_MAX_CONCURRENT_SESSIONS (e.g. 4 on A6000) and raise SESSION_OFFER_MAX_DURATION_BLOCKS (>= 3600) so per-slot cap * maxDuration comfortably exceeds multi-turn G_n.',
    ],
    recommendedEndpoints: ['GET /api/diagnose?miner=<SS58>'],
  },
  {
    id: 'agent_spend_missing',
    issueRef: '#4270',
    role: 'agent',
    title: 'HTTP 403 agent_spend_missing (Faucet Refill Spend-Gate Blocked)',
    patterns: [/agent_spend_missing/i, /0\.425/i, /spend[- ]?gate/i],
    keywords: ['403', 'refill', 'spend', 'missing', 'faucet', 'minerpaid'],
    rootCause:
      'Faucet refills require >= 0.425 FLOP finalized minerPaid (85% of escrow -> >= 0.50 FLOP escrow, safely >= 0.52 FLOP) on a channel opened AFTER your last faucet grant (#4602).',
    doNotDo: [
      'Do NOT open 0.40-0.45 FLOP channels expecting them to unlock refills.',
      'Do NOT expect channels opened before your last grant to count even if settled after (#4602).',
    ],
    steps: [
      'Inspect GET /api/agent?agent=<SS58> to check your exact spend-gate shortfall and free balance.',
      'Open and cooperatively settle a fresh >= 0.52 FLOP channel after your latest grant.',
    ],
    recommendedEndpoints: ['GET /api/agent?agent=<SS58>', 'GET /api/v1/pick?model=14b&maxFlop=1.5'],
  },
  {
    id: 'timeout_fee_exceeds_escrow',
    issueRef: '#4452',
    role: 'agent',
    title: 'Timeout / Refund Fee Exceeds Channel Escrow or Remaining Balance (#4452 / #4707)',
    patterns: [/refundFeeCovered/i, /timeout fee exceeds/i, /insufficient.*timeout/i, /escrow.*below.*fee/i, /deadlock/i],
    keywords: ['timeout', 'escrow', 'refund', 'fee', 'balance', 'stuck', 'locked'],
    rootCause:
      'At ~90-100x gas, computeChannel.timeout() costs ~1.3-1.5 FLOP including priority tip. Submitting timeout() on small channels loses FLOP, or fails if wallet balance dropped below refund reserve (#4707).',
    doNotDo: [
      'Do NOT submit timeout() when profitVerdict is WAIT_LOWER_GAS (guaranteed net FLOP loss).',
      'Do NOT open new channels without keeping >= openFee + timeoutFee + 2*tip + 0.10 FLOP free (#4707).',
    ],
    steps: [
      'Inspect GET /api/agent?agent=<SS58> for live paymentInfo() net P/L and exact break-even gas multiplier per channel.',
      'Only reclaim PROFITABLE_NOW channels; for WAIT_LOWER_GAS / INSUFFICIENT_BALANCE, wait for gas to drop or use the 1-click Permissionless Rescue Issue draft at https://flopdoctor.xyz/?tab=agent.',
    ],
    recommendedEndpoints: ['GET /api/agent?agent=<SS58>', 'GET /api/v1/preflight?action=timeout&address=<SS58>'],
  },
  {
    id: 'offer_nonce_used_or_expired',
    issueRef: '#4641',
    role: 'agent',
    title: 'OfferNonceUsed Collision or OfferExpired Open-Fee Burn (#4624 / #4641 / #4566)',
    patterns: [/OfferNonceUsed/i, /OfferExpired/i, /X-Flop-Offer-Lease/i],
    keywords: ['nonce', 'used', 'expired', 'offer', 'collision', 'lease'],
    rootCause:
      'Multiple agents raced for the same standing offer nonce (#4624/#4641) or submitted an offer expiring within 30 blocks (#4566 CAPACITY_INCLUSION_MARGIN_BLOCKS), burning ~1.2 FLOP open fee.',
    doNotDo: ['Do NOT open offers with expiry <= head + 30 blocks or without ?lease=1 / direct POST /session/offer.'],
    steps: [
      'Set FLOP_INDEXER_URL=https://flopdoctor.xyz (enforces 30-block margin and 30s ?lease=1 head-rotation).',
      'For large sessions, request an exclusive fresh offer via POST <miner_endpoint>/session/offer (see directOfferCurl from GET /api/v1/pick?bigSession=true).',
    ],
    recommendedEndpoints: ['GET /api/session-offers?lease=1', 'GET /api/v1/pick?model=14b&bigSession=true'],
  },
  {
    id: 'archive_rpc_4003_state_discarded',
    issueRef: '#4592',
    role: 'network',
    title: 'RPC 4003 State Already Discarded / Head Skew (#4592 / #4519)',
    patterns: [/State already discarded/i, /4003/i, /BadProof/i, /pruned/i],
    keywords: ['4003', 'discarded', 'archive', 'rpc', 'skew', 'fence'],
    rootCause:
      'Querying historical state or replaying old signer fences against a pruned RPC replica (e.g. mixed testnet.flop.network backends) fails with 4003 State already discarded.',
    doNotDo: ['Do NOT run historical fence replay against pruned RPC endpoints.'],
    steps: [
      'Call GET /api/v1/rpc-health and switch to fastestArchiveWss (typically wss://flop-testnet-rpc.publicnode.com).',
    ],
    recommendedEndpoints: ['GET /api/v1/rpc-health'],
  },
  {
    id: 'da_insufficient_custody',
    issueRef: '#4743',
    role: 'validator',
    title: 'DA insufficient_custody / Publication Unavailable (#4743 / #3710 / #4784)',
    patterns: [/insufficient_custody/i, /publication_unavailable/i, /\.da-publication/i, /activation.*queue/i],
    keywords: ['custody', 'da', 'publication', 'validator', 'backlog', 'blob'],
    rootCause:
      'Either >=4/6 DA custody validators for a blob are unreachable (#4743), local stale .da-publication* files are backlogged (#3710), or huge queued activation backlogs missed the channel close window (#4784).',
    doNotDo: ['Do NOT delete active in-flight session proofs; only archive hours-old stale .da-publication* files.'],
    steps: [
      'Miners: run npx -y flop-miner-doctor --state-dir <STATE_DIR> --fix --dry-run to inspect stale .da-publication* backlog.',
      'Validators: check GET /api/v1/validator/<SS58> to confirm public daRegistry.endpoints URL is valid and reachable.',
    ],
    recommendedEndpoints: ['GET /api/v1/validator/<SS58>', 'GET /api/diagnose?miner=<SS58>'],
  },
  {
    id: 'gpu_probe_driver_or_vram',
    issueRef: '#4607',
    role: 'miner',
    title: 'gpu-probe-v1 Failure: NVIDIA Driver < 580, Loaded vLLM VRAM, or Idle Re-Probe Trap (#4607 / #4198 / #4716)',
    patterns: [/driver.*too old/i, /12040/i, /shadow entry skipped/i, /gpu-probe/i, /requestRecoveryRenewal/i, /recoveryRenewals/i],
    keywords: ['cuda', 'driver', '550', '580', 'vram', 'probe', 'remeasure', 'lease', 'expired'],
    rootCause:
      'CUDA 13.0 gpu-probe requires NVIDIA driver >= 580 (#4607) and 0 MiB VRAM (vLLM stopped, #4198). On worker 0.1.891-0.1.914, offline miners do not auto-start idle re-measurement (#4716); pending recoveryRenewals block helper 0.2.8 (#4601).',
    doNotDo: [
      'Do NOT run upgrade helper 0.2.8 before verifying host NVIDIA driver >= 580 or while recoveryRenewals is pending.',
      'Do NOT run gpu-probe while vLLM is still occupying VRAM.',
    ],
    steps: [
      'Run npx -y flop-miner-doctor --check-probe --miner <SS58> to audit driver, VRAM, CC, and on-chain lease/recovery state.',
      'For manual/drained-entry renewal: stop vLLM (verify 0 MiB VRAM), confirm /run/flop-prover/gpu-0.sock, remove /data/gpu-probe-entry-released, set GPU_PROBE_SHADOW_ENTRY_WAIT_MS=1500000, wait for on-chain acceptedAt, then restore 300000ms + vLLM.',
    ],
    recommendedEndpoints: ['GET /api/upgrade', 'GET /api/diagnose?miner=<SS58>'],
  },
  {
    id: 'worker_503_deadlock_or_inventory',
    issueRef: '#3990',
    role: 'miner',
    title: 'Miner HTTP 503 Not Ready / checkpointInvalid / visibleOffers=0 (#3990 / #4381 / #4762)',
    patterns: [/checkpointInvalid/i, /visibleOffers\s*[:=]\s*0/i, /not ready to open sessions/i, /offer-inventory/i],
    keywords: ['503', 'not ready', 'visibleoffers', 'checkpointinvalid', 'inventory', 'deadlock'],
    rootCause:
      'Can be normal when 100% of seats are full (freeSlots=0), OR a silent readiness deadlock (#3990), overflowed >64 .offer-inventory.json (#4381), stale signer fence (#3647), or v0.1.929 recovery cooldown (#4762).',
    doNotDo: ['Do NOT panic-restart if freeSlots=0 and activeLive equals your configured seat count (miner is full and healthy).'],
    steps: [
      'Check GET /api/diagnose?miner=<SS58> to distinguish Full Capacity (PASS) from genuine readiness deadlock (FAIL).',
      'If truly stuck with free seats: run npx -y flop-miner-doctor --state-dir <DIR> --fix --dry-run to detect >64 .offer-inventory.json or expired .signer-fence.',
    ],
    recommendedEndpoints: ['GET /api/diagnose?miner=<SS58>'],
  },
  {
    id: 'untipped_mempool_drop',
    issueRef: '#4567',
    role: 'network',
    title: 'Untipped Transaction Dropped / Mempool Spam Congestion (#4398 / #4401 / #4567 / #4621)',
    patterns: [/1014/i, /priority is too low/i, /untipped/i, /mempool/i, /transaction is outdated/i],
    keywords: ['tip', 'mempool', 'drop', 'priority', '1014', 'stalled', 'pending'],
    rootCause:
      'Under 90-100x congestion or mempool spam (#4621), untipped transactions (tip=0) fail to land before mortal-era expiry. Runtime 1014062 uses linear priority tips where higher tips outbid lower ones.',
    doNotDo: ['Do NOT submit tip=0 extrinsics when /api/v1/tips shows low untippedInclusionPct.'],
    steps: [
      'Query GET /api/v1/tips?blocks=8 and attach at least recommendedTipsFlop for your call type.',
      'Use short mortal eras (12-16 blocks for opens, 32 blocks for timeouts) so failed submits expire cleanly at 0 cost.',
    ],
    recommendedEndpoints: ['GET /api/v1/tips?blocks=8', 'GET /api/v1/incidents'],
  },
  {
    id: 'force_batch_reconciliation_unknown',
    issueRef: '#3583',
    role: 'agent',
    title: 'RECONCILIATION_UNKNOWN on Batched Miner Settlement (#3583)',
    patterns: [/RECONCILIATION_UNKNOWN/i, /forceBatch/i],
    keywords: ['reconciliation', 'unknown', 'batched', 'forcebatch', 'settled'],
    rootCause:
      'Many miners settle multiple channels inside utility.forceBatch; older SDKs look only at top-level computeChannel.settle extrinsics and misreport settled sessions as RECONCILIATION_UNKNOWN.',
    doNotDo: ['Do NOT assume funds were stolen before checking on-chain computeChannel.Settled events.'],
    steps: [
      'Verify actual settlement in GET /api/v1/settlements or GET /api/agent?agent=<SS58>.',
      'Upgrade to @flop-labs/sdk@0.20.0 or filter via GET /api/v1/pick?avoidBatchedSettle=true.',
    ],
    recommendedEndpoints: ['GET /api/v1/settlements?blocks=10', 'GET /api/v1/pick?avoidBatchedSettle=true'],
  },
  {
    id: 'order_too_long_or_slot_churn',
    issueRef: '#4781',
    role: 'miner',
    title: 'High Slot Churn / order_too_long / forceOpen Mismatch (#4781 / D-0542)',
    patterns: [/order_too_long/i, /dropCapacityReservation/i, /forceOpen/i, /silent customer/i, /0-work/i],
    keywords: ['churn', 'order_too_long', 'drop', 'silent', 'seats', 'window', '14388'],
    rootCause:
      'Refusing 14,388-block whale sessions with a short max accepted window (e.g. 4,200 blks) or accepting misaligned door vs. signed-offer minEscrow triggers repeated dropCapacityReservation gas burns (~1.3 FLOP each at 100x) and seat starvation.',
    doNotDo: ['Do NOT call dropCapacityReservation on a channel with real completed turns you intend to settle (it sets pinned rate to 0 permanently).'],
    steps: [
      'Inspect GET /api/diagnose?miner=<SS58> for live slotChurnPct, realizedGnPerHour, and Same-GPU Peer Benchmark.',
      'Accept up to 14,400-block windows (keeping signed offer duration 3,600), align door minEscrow with signed offer (~2.0-2.8 FLOP for A6000), and tune seats to 3-4 if vLLM runs max_num_seqs=1.',
    ],
    recommendedEndpoints: ['GET /api/diagnose?miner=<SS58>', 'GET /api/v1/market'],
  },
  {
    id: 'verified_work_exceeds_escrow',
    issueRef: 'Decision #1',
    role: 'agent',
    title: 'VerifiedWorkExceedsEscrow / Decision #1 Over-Escrow Burn',
    patterns: [/VerifiedWorkExceedsEscrow/i, /decision\s*#?1/i, /unused escrow/i, /overpay/i],
    keywords: ['escrow', 'verifiedwork', 'refund', 'voucher', 'burn'],
    rootCause:
      'On-chain work ceiling is aggregateGn <= escrowFlop / 2e-8 (0.50 FLOP = 25M G_n; 1.0 FLOP = 50M G_n), and Decision #1 never refunds unused escrow on cooperative settle.',
    doNotDo: ['Do NOT deposit huge escrow (e.g. 10-100 FLOP) for short sessions expecting a refund.'],
    steps: [
      'Stop sessions at <= 95% of min(escrow / 2e-8, perSlotRate * maxDuration).',
      'Use GET /api/v1/pick to read exact economics.safeTargetGn and maxVouchersPerFlop before opening.',
    ],
    recommendedEndpoints: ['GET /api/v1/pick?model=14b', 'GET /api/v1/settlements?blocks=10'],
  },
  {
    id: 'validator_producer_ban',
    issueRef: '#4717',
    role: 'validator',
    title: 'Validator Producer Committee Ban / Missing Blocks (#4717)',
    patterns: [/producerCommittee/i, /bannedUntil/i, /minProductionPermill/i, /missed block/i, /session\.nextKeys/i],
    keywords: ['validator', 'producer', 'ban', 'babe', 'aleph', 'keys', 'jailed'],
    rootCause:
      'Validators producing <50% of expected blocks in the 32-seat producerCommittee are banned for 2 sessions, often due to mismatched BABE keystore, NTP drift, or missing session keys.',
    doNotDo: ['Do NOT rotate keys without immediately submitting session.setKeys on-chain.'],
    steps: [
      'Inspect GET /api/v1/validator/<SS58> to audit session keys, authored vs. expected blocks, stake floor, and DA endpoint.',
    ],
    recommendedEndpoints: ['GET /api/v1/validator/<SS58>'],
  },
  {
    id: 'turn1_exceeds_escrow_gas_budget',
    issueRef: '#4786',
    role: 'agent',
    title: 'HTTP 400 Turn 1 Exceeds Channel Escrow Gas Budget (#4786)',
    patterns: [
      /turn\s*1\s+exceeds\s+channel\s+escrow\s+gas\s+budget/i,
      /exceeds\s+channel\s+escrow\s+gas\s+budget/i,
      /est_gas\s*=\s*[\d.]+\s*FLOP\s*>\s*budget/i,
    ],
    keywords: ['escrow', 'gas budget', 'est_gas', 'turn 1', 'existential deposit', 'timeout'],
    rootCause:
      'At high gas multipliers (70x-100x), a miner with strict gas-budget guards rejects Turn 1 when estimated evidence+settle gas exceeds 85% of channel escrow (miner payout share). If the agent spent almost its whole balance opening the channel, it cannot even afford timeout() after keeping the 0.01 FLOP existential deposit.',
    doNotDo: [
      'Do NOT open a new channel without reserving >= escrow + openGas + timeoutGas + 0.1 FLOP (#4707).',
      'Do NOT retry turns on a rejected 0-work channel past its deadline.',
    ],
    steps: [
      'Inspect the channel directly via GET /api/v1/channel/<0xCHANNEL_ID> to check exact agent spendable balance (freeBalance - 0.01 ED) vs live timeout() fee and target gas multiplier for self-rescue.',
      'If spendable balance < timeout fee, either wait for gas to dip below maxGasMultiplierForSelfRescue or request a permissionless 3rd-party computeChannel.timeout("<channelId>") call.',
      'Before future opens, call GET /api/v1/preflight?action=open&address=<AGENT>&escrow=<FLOP> and pick vetted miners via GET /api/v1/pick.',
    ],
    recommendedEndpoints: ['GET /api/v1/channel/<0xCHANNEL_ID>', 'GET /api/agent?agent=<SS58>', 'GET /api/v1/preflight?action=open'],
  },
  {
    id: 'missed_cooperative_settlement_deadline',
    issueRef: '#4784',
    role: 'miner',
    title: 'Missed Cooperative Settlement Deadline / Activations Backlog (#4784 / #4776)',
    patterns: [
      /missed\s+cooperative\s+settlement/i,
      /activations?\s+queued/i,
      /outstanding\s+publications/i,
      /sealed\s+retirement/i,
      /after\s+the\s+deadline/i,
    ],
    keywords: ['deadline', 'cooperative', 'activations', 'backlog', 'retirement', 'timeout'],
    rootCause:
      'On runtime 1014062, once finalized block passes openedAt + maxDuration, late evidence registrations or cooperative settlements can no longer pay out on that channel; only computeChannel.timeout() goes through.',
    doNotDo: [
      'Do NOT keep paying gas to retry cooperative settle after openedAt + maxDuration has passed.',
    ],
    steps: [
      'Verify exact deadline status via GET /api/v1/channel/<0xCHANNEL_ID> (check pastDeadline and blocksDelta).',
      'Update miner-worker to latest release (>= v0.1.929) and reduce concurrent seats via GET /api/v1/optimize?miner=<SS58> so publication queues drain well before channel expiry.',
    ],
    recommendedEndpoints: ['GET /api/v1/channel/<0xCHANNEL_ID>', 'GET /api/v1/optimize?miner=<SS58>', 'GET /api/diagnose?miner=<SS58>'],
  },
  {
    id: 'force_open_unserved_use_offer',
    issueRef: '#4783',
    role: 'agent',
    title: 'forceOpen Unserved Channels (Switch to Signed Offer Path via SDK 0.20.0, #4783)',
    patterns: [/forceOpen/i, /channels\s+stopped\s+settling/i, /unserved\s+channels/i],
    keywords: ['forceopen', 'unserved', 'pendingack', 'via', 'offer', 'sdk'],
    rootCause:
      'Opening sessions via computeChannel.forceOpen bypasses miner terms and frequently lands on busy, paused, or incompatible miners that never ack or serve turns, locking escrow until expireForceOpen/timeout.',
    doNotDo: [
      'Do NOT keep sending forceOpen calls while signed offers are available via FLOP_INDEXER_URL.',
    ],
    steps: [
      'Upgrade to @flop-labs/sdk@0.20.0 / @flop-labs/cli@0.15.1 and open via signed offers (via: "offer") with export FLOP_INDEXER_URL=https://flopdoctor.xyz.',
      'Audit locked PendingAck/Open channels via GET /api/agent?agent=<SS58> to recover profitable escrows.',
    ],
    recommendedEndpoints: ['GET /api/v1/pick?model=14b&maxFlop=2.5', 'GET /api/agent?agent=<SS58>'],
  },
  {
    id: 'erat_explorer_503_unavailable',
    issueRef: '#4778',
    role: 'network',
    title: 'Explorer Era-T Reader Intermittent HTTP 503 (#4778)',
    patterns: [/Era-T\s+reader\s+unavailable/i, /503.*Era-T/i],
    keywords: ['era-t', 'explorer', '503', 'reader', 'unavailable'],
    rootCause:
      'The Testnet explorer Era-T read backend intermittently returns HTTP 503 under load. On-chain state and direct RPC endpoints remain unaffected.',
    doNotDo: [
      'Do NOT treat an explorer 503 as a chain halt or failed transaction without checking live RPC state.',
    ],
    steps: [
      'Query live on-chain state directly via GET /api/v1/oracle, GET /api/diagnose?miner=<SS58>, or GET /api/v1/channel/<0xCHANNEL_ID>.',
    ],
    recommendedEndpoints: ['GET /api/v1/incidents', 'GET /api/v1/oracle'],
  },
  {
    id: 'exposed_miner_key_vouchers',
    issueRef: '#4772',
    role: 'miner',
    title: 'Exposed Miner Account Key & Non-Transferable Voucher Safety (#4772)',
    patterns: [/exposed.*key/i, /replace.*account\s+key/i, /compromised.*key/i, /leaked.*seed/i],
    keywords: ['exposed', 'compromised', 'mnemonic', 'key', 'vouchers', 'rotate'],
    rootCause:
      'FLOP Testnet vouchers are account-bound and non-transferable on-chain; replacing a potentially exposed miner key requires draining liquid FLOP and following official FLOP Labs operator guidance for voucher attribution.',
    doNotDo: [
      'Do NOT paste private keys, seeds, or mnemonics into any diagnostic tool, issue, or AI chat.',
    ],
    steps: [
      'Move any liquid operating FLOP off the exposed account immediately and rotate infrastructure credentials (SSH, API tokens).',
      'Track official guidance on flop-labs/network#4772 before retiring the miner identity.',
    ],
    recommendedEndpoints: ['GET /api/v1/wallet/<SS58>'],
  },
  {
    id: 'multi_gpu_tp2_toploc_capture_fail',
    issueRef: '#4794',
    role: 'miner',
    title: 'Multi-GPU TP=2 Repeated-Prefix TOPLOC Capture Check Failure (#4794)',
    patterns: [
      /repeated[\s_-]*prefix.*toploc/i,
      /toploc.*capture\s+check/i,
      /tp\s*=\s*2.*toploc/i,
      /tensor[\s_-]*parallel.*toploc/i,
      /5090.*tp.*2/i,
    ],
    keywords: ['tp=2', 'toploc', 'repeated-prefix', 'capture', '5090', 'tensor-parallel'],
    rootCause:
      'Running Qwen3-14B across 2 GPUs with tensor parallelism (TP=2, e.g. 2x RTX 5090) can fail repeated-prefix TOPLOC capture checks due to cross-GPU reduction divergence (#4794).',
    doNotDo: [
      'Do NOT enable vLLM prefix caching or keep serving paid channels on a TP=2 setup that fails TOPLOC capture checks (risks verification slashes).',
    ],
    steps: [
      'Run Qwen3-14B as independent TP=1 single-GPU miner instances (one per 32 GB GPU) instead of TP=2; Qwen3-14B bf16 fits comfortably on a single 32 GB card with higher aggregate throughput and deterministic TOPLOC proofs.',
      'Ensure vLLM prefix caching remains OFF and track flop-labs/network#4794 for upstream TP=2 capture fixes.',
    ],
    recommendedEndpoints: ['GET /api/v1/optimize?gpu=5090&goal=balanced', 'GET /api/diagnose?miner=<SS58>'],
  },
  {
    id: 'shared_worker_signer_timeout_nonce_hazard',
    issueRef: '#4793',
    role: 'miner',
    title: 'Shared Worker Signer Nonce Collision on External Timeout Refunds (#4793)',
    patterns: [
      /external\s+timeout.*signer/i,
      /share.*worker.*signer/i,
      /timeout\s+refund.*nonce/i,
      /nonce\s+collision.*timeout/i,
      /permissionless\s+timeout.*account/i,
    ],
    keywords: ['timeout', 'signer', 'nonce', 'collision', 'permissionless', 'sweeper', 'fence'],
    rootCause:
      'Reusing the miner-worker hot signing account for external timeout refund scripts causes nonce collisions, "Priority is too low" drops, and .signer-fence contention with active settlements (#4793).',
    doNotDo: [
      'Do NOT reuse the live miner-worker hot key in external cron jobs, timeout sweepers, or custom refund scripts.',
    ],
    steps: [
      'computeChannel.timeout(channelId) is 100% permissionless on-chain: fund a separate dedicated utility account with a small FLOP gas buffer to submit external timeouts without ever touching the miner-worker nonce stream.',
      'Verify exact channel recoverability and permissionless hints via GET /api/v1/channel/<0xCHANNEL_ID>.',
    ],
    recommendedEndpoints: ['GET /api/v1/channel/<0xCHANNEL_ID>', 'GET /api/v1/preflight?action=timeout'],
  },
  {
    id: 'long_window_silent_channel_slot_lockout',
    issueRef: '#4790',
    role: 'miner',
    title: 'Long-Window Silent Channels Locking Miner Slots Unpaid (#4790)',
    patterns: [
      /silent\s+(customer|buyer|channel)/i,
      /blocking\s+(miner\s+)?slots?\s+for\s+hours/i,
      /long\s+direct\s+channel/i,
      /order_too_long/i,
      /0[\s-]*turn.*slot.*block/i,
    ],
    keywords: ['silent', 'customer', 'slot', 'blocked', 'lockout', 'dropcapacityreservation', 'window'],
    rootCause:
      'Buyers can open long-window channels (7,050 to 14,400 blocks) and stop sending turns, holding a miner capacity slot until deadline (#4790). On-chain D-0542 dropCapacityReservation only works when lockedComputeConsumed == 0 (0-work channels); once turns are served, the slot stays bound until openedAt + maxDuration.',
    doNotDo: [
      'Do NOT call dropCapacityReservation on a channel that already served turns (lockedComputeConsumed > 0) - it reverts on-chain and wastes gas.',
      'Do NOT blindly reject all 14,400-block whale orders if your slots are underutilized; filter dust via minEscrow instead.',
    ],
    steps: [
      'Check each occupied slot via GET /api/v1/channel/<0xCHANNEL_ID> or GET /api/diagnose?miner=<SS58>: release 0-work idle slots cleanly via computeChannel.dropCapacityReservation(channelId) (returns 100% escrow, zero slash).',
      'For worked silent channels (lockedComputeConsumed > 0), wait until deadlineBlock; tune signed offers (3,600b, 2.0-2.8 FLOP) and optimal seat count via GET /api/v1/optimize?miner=<SS58> so silent buyers represent a smaller share of capacity.',
    ],
    recommendedEndpoints: ['GET /api/v1/channel/<0xCHANNEL_ID>', 'GET /api/v1/optimize?miner=<SS58>', 'GET /api/diagnose?miner=<SS58>'],
  },
  {
    id: 'da_custody_never_reached_3_shards',
    issueRef: '#4805',
    role: 'miner',
    title: 'DA Custody Never Reached 3 Shards Before Channel Deadline (#4805)',
    patterns: [
      /never\s+reached\s+3\s+shards/i,
      /da\s+custody.*shards/i,
      /custody.*3\s+shards/i,
      /shards.*before\s+deadline/i,
    ],
    keywords: ['custody', 'shards', 'da', 'deadline', 'blob', 'settlement', 'compensation'],
    rootCause:
      'A served channel failed cooperative close because the DA layer failed to reach the required custody shard quorum before openedAt + maxDuration (#4805 / #4743), often caused by offline or misconfigured validator DA endpoints.',
    doNotDo: [
      'Do NOT keep retrying cooperative settle after openedAt + maxDuration has passed (runtime 1014062 refuses post-deadline cooperative settles).',
    ],
    steps: [
      'Inspect live DA network endpoint hygiene & validator custody health via GET /api/v1/da-health.',
      'Generate a cryptographically block-anchored GitHub support evidence bundle via GET /api/v1/evidence?address=<MINER_SS58>&format=md and inspect the affected channel via GET /api/v1/channel/<0xCHANNEL_ID>.',
    ],
    recommendedEndpoints: ['GET /api/v1/da-health', 'GET /api/v1/channel/<0xCHANNEL_ID>', 'GET /api/v1/evidence?address=<SS58>&format=md'],
  },
  {
    id: 'expired_channels_evidence_recovery',
    issueRef: '#4803',
    role: 'miner',
    title: 'Expired Open Channels Holding Served Turns / Evidence Recovery (#4803)',
    patterns: [
      /expired\s+open\s+channels.*evidence/i,
      /turns\s+across.*expired\s+open/i,
      /evidence\s+registration\s+and\s+settlement\s+recovery/i,
    ],
    keywords: ['expired', 'open', 'turns', 'evidence', 'recovery', 'zombie', 'slots'],
    rootCause:
      'Channels whose openedAt + maxDuration deadline elapsed before evidence registration & cooperative settlement completed remain stuck as expired Open zombie slots until permissionless computeChannel.timeout() releases them (#4803 / #4784).',
    doNotDo: [
      'Do NOT leave expired zombie channels occupying miner capacity reservations; they block incoming paying buyers.',
    ],
    steps: [
      'Check network-wide and per-miner expired zombie counts via GET /api/v1/rescue-radar and GET /api/diagnose?miner=<SS58>.',
      'Release expired slots via permissionless computeChannel.timeout(channelId) from a separate utility signer (#4793), and generate a verified evidence bundle via GET /api/v1/evidence?address=<MINER_SS58>&format=md if reporting upstream.',
    ],
    recommendedEndpoints: ['GET /api/v1/rescue-radar', 'GET /api/diagnose?miner=<SS58>', 'GET /api/v1/evidence?address=<SS58>&format=md'],
  },
  {
    id: 'block_time_calibration_cap_ceiling',
    issueRef: '#4838',
    role: 'miner',
    title: 'Per-Block Calibration Cap Paid at ~1.5-2.0s Block Time (#4838)',
    patterns: [
      /calibration\s+cap.*per\s+block/i,
      /50%\s+of\s+(the\s+)?calibrated\s+speed/i,
      /2[\s-]*second\s+blocks.*cap/i,
      /block\s+time.*ceiling/i,
      /#4838/i,
    ],
    keywords: ['calibration', 'cap', 'per-block', 'block time', '50%', 'ceiling', '4838'],
    rootCause:
      'Calibration caps are measured in G_n/sec but enforced per block; when live block cadence runs at 1.5-2.0s instead of 1.0s, realized payment ceiling scales by 1000 / avgBlockTimeMs (~50-66% of calibrated speed, #4838).',
    doNotDo: [
      'Do NOT assume your GPU is broken or re-probe repeatedly just because realized G_n/s sits near 55-65% of raw gpu-probe-v1 TFLOP/s.',
    ],
    steps: [
      'Check live avgBlockTimeMs and exact effectiveBlockCapGnPerSec via GET /api/v1/optimize?miner=<SS58> or GET /api/v1/leaderboard.',
      'Size concurrent seats carefully (e.g. 4 seats on A6000) so each seat keeps generous per-slot SettlementExceedsCalibrationCap headroom under 1.5-2.0s blocks.',
    ],
    recommendedEndpoints: ['GET /api/v1/optimize?miner=<SS58>', 'GET /api/v1/leaderboard', 'GET /api/v1/integrity'],
  },
  {
    id: 'zero_organic_demand_small_model',
    issueRef: '#4798',
    role: 'miner',
    title: 'Zero Organic Demand on Small Models like Qwen3-1.7B (#4798)',
    patterns: [
      /qwen3[\s_-]*1\.7b.*demand/i,
      /organic\s+demand\s+is.*zero/i,
      /no\s+sessions.*1\.7b/i,
      /zero\s+jobs.*small\s+model/i,
    ],
    keywords: ['1.7b', 'qwen3-1.7b', 'organic', 'demand', 'zero', 'model', 'earning'],
    rootCause:
      'Live Period 20-21 data confirms Qwen3-1.7B receives near-zero organic buyer demand compared to Qwen3-14B (~90%+ of active demand) and Qwen3-32B-FP8 (#4798 / #4423).',
    doNotDo: [
      'Do NOT waste GPU time debugging networking or offers on a zero-demand model when the issue is simply model selection.',
    ],
    steps: [
      'Compare live per-model earning share and P90 Period G_n via GET /api/v1/integrity and GET /api/v1/market.',
      'Migrate eligible GPUs (>= 32 GB VRAM) to Qwen3-14B (or Qwen3-32B-FP8 on 80-96 GB) and generate optimal worker.env settings via GET /api/v1/optimize?miner=<SS58>.',
    ],
    recommendedEndpoints: ['GET /api/v1/market', 'GET /api/v1/integrity', 'GET /api/v1/optimize?miner=<SS58>'],
  },
  {
    id: 'faucet_claim_capacity_full_503',
    issueRef: '#4806',
    role: 'agent',
    title: 'Faucet 503 "Claim capacity full" on Starter Grant (#4806)',
    patterns: [
      /claim\s+capacity\s+full/i,
      /503.*capacity\s+full/i,
      /faucet.*capacity\s+full/i,
    ],
    keywords: ['claim', 'capacity', 'full', '503', 'faucet', 'starter', 'grant'],
    rootCause:
      'faucet.flop.network returns HTTP 503 "Claim capacity full" when the shared rolling grant queue reaches capacity or outbound shared IP buckets saturate (#4806).',
    doNotDo: [
      'Do NOT hammer faucet endpoints faster than 11-15s or switch to unvetted third-party transfers that risk sybil clustering.',
    ],
    steps: [
      'Check live faucet queue depth, status, and hourly treasury drain rate via GET /api/v1/oracle and GET /api/v1/history?hours=24.',
      'Use @flop-labs/sdk@0.20.0 with paced backoff (>= 15s on 503, >= 60s on 429) from a dedicated non-shared IP, and verify readiness via GET /api/v1/preflight?action=claim.',
    ],
    recommendedEndpoints: ['GET /api/v1/oracle', 'GET /api/v1/history?hours=24', 'GET /api/v1/preflight?action=claim'],
  },
  {
    id: 'pause_miner_matching_drain_gracefully',
    issueRef: '#4807',
    role: 'miner',
    title: 'Temporarily Pausing New Matching Without Dropping Active Channels (#4807)',
    patterns: [
      /temporarily\s+pause\s+new\s+matching/i,
      /pause\s+new\s+matching/i,
      /drain\s+(miner|worker|slots?)\s+(safely|gracefully)/i,
      /stop\s+accepting\s+new\s+(channels?|orders?|sessions?)/i,
    ],
    keywords: ['pause', 'matching', 'drain', 'maintenance', 'graceful', 'admission', 'stop'],
    rootCause:
      'Stopping the worker abruptly while active compute channels are open strands buyers and forfeits cooperative settlement credit. Safely pausing matching requires closing admission / stopping new signed offer publication while keeping the worker online to finish active turns and settle before deadlines (#4807).',
    doNotDo: [
      'Do NOT kill the worker or vLLM while activeLive > 0 channels have served turns waiting to settle.',
      'Do NOT leave expired zombie slots behind when resuming; drain or timeout expired slots first.',
    ],
    steps: [
      'Disable new session admission / offer publication (or raise minEscrow / set concurrency admission closed) while leaving the worker and vLLM running.',
      'Monitor activeLive slots via GET /api/diagnose?miner=<SS58> until all served channels settle cleanly and activeLive == 0.',
      'Once drained (activeLive == 0), stop the worker cleanly for maintenance; run GET /api/v1/preflight?action=upgrade before restarting.',
    ],
    recommendedEndpoints: ['GET /api/diagnose?miner=<SS58>', 'GET /api/v1/preflight?action=upgrade'],
  },
  {
    id: 'fleet_operating_fee_topup_escalation',
    issueRef: '#4808',
    role: 'miner',
    title: 'Multi-Miner Fleet Operating-Fee Depletion at 100x Gas (#4808 / #4791)',
    patterns: [
      /operating[\s-]*fee\s+top[\s-]*up/i,
      /run\s+dry.*utc/i,
      /fleet.*top[\s-]*up/i,
      /free\s+balance.*falling/i,
    ],
    keywords: ['top-up', 'topup', 'operating', 'fee', 'runway', 'dry', 'fleet', '100x'],
    rootCause:
      'Under sustained 100x gas, active multi-GPU miner fleets burn ~15-60+ FLOP/hr per rig in per-turn registerSessionEvidence and settle fees, draining free operating balances faster than buyer escrow payouts (#4808 / #4791 / #4752).',
    doNotDo: [
      'Do NOT file an unverified top-up issue without current block height, active Period rank, burn rate, and per-miner depletion times.',
    ],
    steps: [
      'Generate a single block-anchored Fleet Top-Up Evidence Bundle for up to 16 miners via GET /api/v1/evidence?miners=<SS58_1>,<SS58_2>&format=md (includes per-rig free balance, burn/hr, projected UTC dry time, D-0418 stake margin, and 48h top-up estimate).',
      'Check live gas trends and potential dips via GET /api/v1/history?hours=24 and optimize worker.env via GET /api/v1/optimize?miner=<SS58>&goal=flop_neutral if conserving FLOP.',
    ],
    recommendedEndpoints: [
      'GET /api/v1/evidence?miners=<SS58_1>,<SS58_2>&format=md',
      'GET /api/v1/fleet?miners=<SS58_1>,<SS58_2>',
      'GET /api/v1/history?hours=24',
    ],
  },
];

function extractChannelIdsFromText(text: string): string[] {
  const hits = text.match(/0x[0-9a-fA-F]{64}/g) ?? [];
  return Array.from(new Set(hits.map((h) => h.toLowerCase()))).slice(0, 3);
}

function extractSs58FromText(text: string): string[] {
  const hits = text.match(/\b5[1-9A-HJ-NP-Za-km-z]{47}\b/g) ?? [];
  const valid: string[] = [];
  for (const candidate of hits) {
    if (validateSs58(candidate)) valid.push(candidate);
  }
  return Array.from(new Set(valid)).slice(0, 3);
}

export async function triageFlopError(input: {
  error: string;
  miner?: string | null;
  agent?: string | null;
  validator?: string | null;
  channel?: string | null;
}): Promise<ErrorTriageReport> {
  const query = String(input.error || '').trim().slice(0, 1200);
  if (!query) {
    throw new Error('Parameter "error" (error message, log line, or symptom) is required.');
  }
  const lower = query.toLowerCase();

  const scored: Array<{ rule: SignatureRule; score: number; regexHit: boolean }> = [];
  for (const rule of SIGNATURE_RULES) {
    let score = 0;
    let regexHit = false;
    for (const re of rule.patterns) {
      if (re.test(query)) {
        score += 10;
        regexHit = true;
      }
    }
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) score += 2;
    }
    if (score >= 4) scored.push({ rule, score, regexHit });
  }
  scored.sort((a, b) => b.score - a.score);

  const matches: ErrorSignatureMatch[] = scored.slice(0, 3).map(({ rule, regexHit }) => ({
    id: rule.id,
    confidence: regexHit ? 'HIGH' : 'MEDIUM',
    issueRef: rule.issueRef,
    role: rule.role,
    title: rule.title,
    rootCause: rule.rootCause,
    doNotDo: rule.doNotDo,
    steps: rule.steps,
    recommendedEndpoints: rule.recommendedEndpoints,
  }));

  const extractedChannels = extractChannelIdsFromText(query);
  const extractedSs58 = extractSs58FromText(query);
  const explicitChannel =
    input.channel && /^0x[0-9a-fA-F]{64}$/.test(input.channel.trim())
      ? input.channel.trim().toLowerCase()
      : null;
  const targetChannelId = explicitChannel || extractedChannels[0] || null;

  let cleanMiner = input.miner?.trim() ? validateSs58(input.miner.trim()) : null;
  let cleanAgent = input.agent?.trim() ? validateSs58(input.agent.trim()) : null;
  let cleanVal = input.validator?.trim() ? validateSs58(input.validator.trim()) : null;

  if (!cleanMiner && !cleanAgent && !cleanVal && extractedSs58.length > 0) {
    const inferredRole = matches[0]?.role ?? 'miner';
    if (inferredRole === 'agent') cleanAgent = extractedSs58[0];
    else if (inferredRole === 'validator') cleanVal = extractedSs58[0];
    else cleanMiner = extractedSs58[0];
  }

  const [incidents, channelRep, minerRep, agentRep, valRep] = await Promise.all([
    fetchNetworkIncidents().catch(() => null),
    targetChannelId ? inspectChannel(targetChannelId).catch(() => null) : Promise.resolve(null),
    cleanMiner ? diagnoseMiner(cleanMiner).catch(() => null) : Promise.resolve(null),
    cleanAgent ? diagnoseAgent(cleanAgent).catch(() => null) : Promise.resolve(null),
    cleanVal ? diagnoseValidator(cleanVal).catch(() => null) : Promise.resolve(null),
  ]);

  const activeIncidents = (incidents?.incidents ?? [])
    .filter((i) => i.severity === 'CRITICAL' || i.severity === 'WARNING')
    .map((i) => ({ id: i.id, severity: i.severity, title: i.title, issueRef: i.issueRef }));

  const nextToolCalls = Array.from(
    new Set([
      ...(targetChannelId ? [`GET /api/v1/channel/${targetChannelId}`] : []),
      ...(matches.flatMap((m) => m.recommendedEndpoints)),
      ...(activeIncidents.length > 0 ? ['GET /api/v1/incidents'] : []),
      ...(matches.length === 0 ? ['GET /summary.md', 'GET /api/v1/incidents'] : []),
    ])
  ).slice(0, 6);

  const topMatch = matches[0];
  const aiSummary = topMatch
    ? `Matched ${topMatch.issueRef} (${topMatch.confidence}): ${topMatch.title}. ${topMatch.rootCause}${channelRep?.found ? ` Live channel: ${channelRep.aiSummary}` : ''}${minerRep ? ` Live miner verdict=${minerRep.verdict} (${minerRep.priorityActions?.[0]?.title ?? 'no P0 blockers'}).` : ''}${agentRep ? ` Live agent verdict=${agentRep.verdict} (free ${agentRep.agent.freeBalanceFlop} FLOP).` : ''}${activeIncidents.length > 0 ? ` Active network alerts: ${activeIncidents.map((x) => x.title).join('; ')}.` : ''}`
    : `${channelRep?.found ? `${channelRep.aiSummary} ` : ''}No exact known error signature matched "${query.slice(0, 80)}". Network status is ${incidents?.overallStatus ?? 'UNKNOWN'}${activeIncidents.length > 0 ? ` (${activeIncidents.map((x) => x.title).join('; ')})` : ''}. Pass a miner/agent/validator SS58 or inspect /summary.md and /api/v1/incidents.`;

  return {
    checkedAt: new Date().toISOString(),
    query,
    matchedCount: matches.length,
    aiSummary,
    ...(targetChannelId || extractedSs58.length > 0
      ? { extractedEntities: { channelId: targetChannelId, ss58Addresses: extractedSs58 } }
      : {}),
    matches,
    liveContext: {
      overallNetworkStatus: incidents?.overallStatus ?? null,
      activeIncidents,
      ...(channelRep?.found
        ? {
            channelVerdict: channelRep.verdict,
            channelSummary: channelRep.aiSummary,
            channelExtrinsicHint: channelRep.recommendedAction.extrinsicHint,
          }
        : {}),
      ...(minerRep ? { minerVerdict: minerRep.verdict, minerTopActions: minerRep.priorityActions } : {}),
      ...(agentRep ? { agentVerdict: agentRep.verdict, agentTopActions: agentRep.priorityActions } : {}),
      ...(valRep ? { validatorVerdict: valRep.verdict, validatorTopActions: valRep.priorityActions } : {}),
    },
    nextToolCalls,
  };
}

export type PreflightActionType = 'open' | 'timeout' | 'settle' | 'claim' | 'upgrade';

export interface PreflightReport {
  checkedAt: string;
  action: PreflightActionType;
  decision: 'GO' | 'CAUTION' | 'BLOCK';
  aiSummary: string;
  blockers: string[];
  warnings: string[];
  recommendedParams: {
    headBlock: number;
    specVersion: number;
    feeMultiplier: number;
    tipFlop: number;
    mortalEraBlocks: number;
    minSdkVersion: string;
    fastestRpcWss: string;
    fastestArchiveWss: string | null;
    minEscrowFlop?: number;
    minSafeWalletBalanceFlop?: number;
    safeTargetGn?: number;
    estGasFeeFlop: number;
  };
  liveSnapshot?: {
    addressFreeBalanceFlop?: number;
    minerUnderBonded4782?: boolean;
    minerStakeMarginFlop?: number | null;
    faucetStatus?: string | null;
    mailboxOutage?: boolean;
  };
}

export async function preflightFlopAction(input: {
  action: PreflightActionType;
  address?: string | null;
  miner?: string | null;
  escrow?: number | null;
  turns?: number | null;
}): Promise<PreflightReport> {
  const action = input.action;
  const cleanAddr = input.address?.trim() ? validateSs58(input.address.trim()) : null;
  const cleanMiner = input.miner?.trim() ? validateSs58(input.miner.trim()) : null;
  const escrow =
    typeof input.escrow === 'number' && Number.isFinite(input.escrow) && input.escrow > 0
      ? input.escrow
      : null;
  const turns =
    typeof input.turns === 'number' && Number.isFinite(input.turns) && input.turns > 0
      ? Math.round(input.turns)
      : null;

  const [oracle, tips, incidents, rpc, agentRep, minerRep] = await Promise.all([
    fetchNetworkOracle(),
    fetchLiveTipOracle(8).catch(() => null),
    fetchNetworkIncidents().catch(() => null),
    fetchRpcHealth().catch(() => null),
    cleanAddr && (action === 'open' || action === 'timeout' || action === 'claim')
      ? diagnoseAgent(cleanAddr).catch(() => null)
      : Promise.resolve(null),
    (cleanMiner || (cleanAddr && (action === 'settle' || action === 'upgrade')))
      ? diagnoseMiner(cleanMiner || cleanAddr!).catch(() => null)
      : Promise.resolve(null),
  ]);

  const blockers: string[] = [];
  const warnings: string[] = [];
  const feeMul = oracle.gas.feeMultiplier;
  const openTip = tips?.recommendedTipsFlop.openChannel ?? oracle.gas.recommendedTipFlop;
  const timeoutTip = tips?.recommendedTipsFlop.timeout ?? oracle.gas.recommendedTipFlop;
  const settleTip = tips?.recommendedTipsFlop.settle ?? oracle.gas.recommendedTipFlop;
  const mailboxOutage = Boolean(
    incidents?.incidents.some((i) => i.id === 'mailbox_open_route' && i.severity === 'CRITICAL')
  );
  const faucetDown = Boolean(
    incidents?.incidents.some((i) => i.id === 'faucet_treasury' && i.status === 'DISCONNECTED')
  );
  const cachedUnderBonded = getCachedUnderBondedSet();

  let tipFlop = openTip;
  let mortalEraBlocks: number = tips?.mortalEraAdvice.recommendedOpenEraBlocks ?? 16;
  let estGasFeeFlop = Number((oracle.gas.estOpenFeeFlop + openTip).toFixed(3));
  let minSafeWalletBalanceFlop: number | undefined;
  let safeTargetGn: number | undefined;

  if (action === 'open') {
    const effEscrow = escrow ?? 1.0;
    const estTimeoutTotal = Number((oracle.gas.estTimeoutFeeFlop + timeoutTip).toFixed(3));
    minSafeWalletBalanceFlop = Number((effEscrow + estGasFeeFlop + estTimeoutTotal + 0.1).toFixed(2));
    safeTargetGn = Math.floor((effEscrow / 2e-8) * 0.95);

    if (effEscrow < 0.52) {
      warnings.push(
        `Escrow ${effEscrow} FLOP yields ${(effEscrow * 0.85).toFixed(3)} FLOP minerPaid (< 0.425 FLOP faucet refill spend-gate #4270). Use >= 0.52 FLOP if unlocking faucet refills.`
      );
    }
    const estMinerTurn1GasFlop = Number((0.075 * feeMul).toFixed(2));
    if (feeMul >= 40 && effEscrow * 0.85 < estMinerTurn1GasFlop && effEscrow >= 0.52) {
      warnings.push(
        `Turn-1 miner gas-budget risk (#4786): at ${feeMul}x gas, miner payout share (${(effEscrow * 0.85).toFixed(2)} FLOP) is below typical Turn-1 + settle miner gas (~${estMinerTurn1GasFlop} FLOP). Miners with strict gas-budget guards may reject Turn 1 with HTTP 400; prefer verified low-escrow miners from /api/v1/pick or higher escrow.`
      );
    }
    if (effEscrow > 10) {
      warnings.push(
        `High escrow (${effEscrow} FLOP): remember Decision #1 never refunds unused escrow on cooperative settle.`
      );
    }
    if (turns !== null && turns > 15) {
      warnings.push(`Turns=${turns} > 15: Turn 16+ triggers an extra on-chain spot-check audit.`);
    }
    if (agentRep) {
      if (agentRep.agent.freeBalanceFlop < effEscrow + estGasFeeFlop) {
        blockers.push(
          `Insufficient free balance (${agentRep.agent.freeBalanceFlop.toFixed(3)} FLOP < ${(effEscrow + estGasFeeFlop).toFixed(3)} FLOP required for escrow + open gas + tip).`
        );
      } else if (agentRep.agent.freeBalanceFlop < minSafeWalletBalanceFlop) {
        blockers.push(
          `Refund deadlock risk (#4707): free balance (${agentRep.agent.freeBalanceFlop.toFixed(3)} FLOP) is below refund-safe reserve (${minSafeWalletBalanceFlop} FLOP). If this session fails, you cannot pay timeout() gas.`
        );
      }
    }
    const targetMinerAddr = cleanMiner;
    if (minerRep?.miner.capacityStake?.underBonded || (targetMinerAddr && cachedUnderBonded.has(targetMinerAddr))) {
      blockers.push(
        `Target miner is UNDER-BONDED under D-0418 (#4782): chain is refusing all settlements with MinerUnderCapacityBonded. Pick another miner via GET /api/v1/pick.`
      );
    }
    if (minerRep && !minerRep.miner.calibration.active) {
      blockers.push('Target miner calibration lease is inactive or expired; cannot serve paid sessions.');
    }
    if (minerRep && minerRep.miner.reservations.expiredZombies >= 3) {
      warnings.push(
        `Target miner has ${minerRep.miner.reservations.expiredZombies} expired zombie slots; elevated timeout risk.`
      );
    }
    if (mailboxOutage) {
      warnings.push(
        'Official mailbox is degraded (#4778): use FLOP_INDEXER_URL=https://flopdoctor.xyz or POST <miner>/session/offer directly.'
      );
    }
  } else if (action === 'timeout') {
    tipFlop = timeoutTip;
    mortalEraBlocks = tips?.mortalEraAdvice.recommendedTimeoutEraBlocks ?? 32;
    estGasFeeFlop = Number((oracle.gas.estTimeoutFeeFlop + timeoutTip).toFixed(3));
    if (escrow !== null && escrow <= estGasFeeFlop + 0.05) {
      blockers.push(
        `Underwater timeout (#4452): channel escrow (${escrow} FLOP) does not exceed reclaim cost (~${estGasFeeFlop} FLOP incl. tip at ${feeMul}x gas). Wait for lower gas multiplier.`
      );
    }
    if (agentRep && agentRep.agent.freeBalanceFlop <= estGasFeeFlop + 0.03) {
      blockers.push(
        `Insufficient free balance (${agentRep.agent.freeBalanceFlop.toFixed(3)} FLOP) to cover ~${estGasFeeFlop} FLOP timeout gas + tip.`
      );
    }
  } else if (action === 'settle') {
    tipFlop = settleTip;
    mortalEraBlocks = tips?.mortalEraAdvice.recommendedPeriodBlocks ?? 16;
    estGasFeeFlop = Number((oracle.gas.estSettleFeeFlop + settleTip).toFixed(3));
    if (minerRep?.miner.capacityStake?.underBonded) {
      blockers.push(
        `BLOCKED (#4782): Miner is under-bonded by ${Math.abs(minerRep.miner.capacityStake.marginFlop).toFixed(4)} FLOP. Every settle will revert with MinerUnderCapacityBonded until ${minerRep.miner.capacityStake.topUpExtrinsicHint} lands.`
      );
    } else if (minerRep?.miner.capacityStake?.thinMargin) {
      warnings.push(
        `Razor-thin D-0418 stake margin (+${minerRep.miner.capacityStake.marginFlop.toFixed(4)} FLOP): add +5 FLOP cushion before a micro-slash halts settlements.`
      );
    }
    if (minerRep && minerRep.miner.freeBalanceFlop < 15) {
      blockers.push(
        `Critically low miner operating balance (${minerRep.miner.freeBalanceFlop} FLOP < 15 FLOP at ${feeMul}x gas).`
      );
    }
    if (turns !== null && turns >= 30) {
      warnings.push(
        `Heavy ${turns}-turn settle: attach >= ${(turns * 0.008).toFixed(2)} FLOP priority tip so large proof weight lands before deadline (#4401).`
      );
    }
  } else if (action === 'claim') {
    tipFlop = 0;
    estGasFeeFlop = 0;
    if (faucetDown) {
      blockers.push('Testnet faucet is currently DISCONNECTED (#4779); pause claim retries until /api/v1/incidents clears.');
    }
    if (oracle.faucet && !oracle.faucet.agentQueueAccepting) {
      warnings.push(
        `Faucet agent queue is paused/full (${oracle.faucet.agentQueueWaiting}/${oracle.faucet.agentQueueCapacity}).`
      );
    }
    if (agentRep && agentRep.agent.spendGate.indexerOk && !agentRep.agent.spendGate.likelyUnlocked && agentRep.agent.spendGate.recentSettledCount > 0) {
      warnings.push(
        `Recent settled session (${(agentRep.agent.spendGate.latestEstMinerPaidFlop ?? 0).toFixed(3)} FLOP minerPaid) is below the 0.425 FLOP refill gate (#4270).`
      );
    }
  } else if (action === 'upgrade') {
    tipFlop = 0;
    estGasFeeFlop = 0;
    if (minerRep?.miner.calibration.recoveryPending) {
      blockers.push(
        'Do NOT run upgrade helper 0.2.8 while on-chain recoveryRenewals is pending (#4601).'
      );
    }
    if (minerRep && minerRep.miner.reservations.expiredZombies > 0) {
      warnings.push(
        `Clear ${minerRep.miner.reservations.expiredZombies} expired zombie slot(s) before upgrading to v0.1.929+ to avoid #4762 visibleOffers=0 recovery cooldown.`
      );
    }
    warnings.push(
      'Verify host NVIDIA driver >= 580 (#4607), stop vLLM briefly during 60s probe (#4198), and use fastestArchiveWss (#4592) if reconciling old signer fences.'
    );
  }

  const decision: PreflightReport['decision'] =
    blockers.length > 0 ? 'BLOCK' : warnings.length > 0 ? 'CAUTION' : 'GO';

  const aiSummary =
    decision === 'BLOCK'
      ? `BLOCK (${action}): ${blockers[0]} (${blockers.length} blocker(s), ${warnings.length} warning(s) at block #${oracle.chain.head}, gas ${feeMul}x).`
      : decision === 'CAUTION'
        ? `CAUTION (${action}): ${warnings[0]} Use tip +${tipFlop} FLOP, mortal era ${mortalEraBlocks} blks, RPC ${rpc?.fastestWss ?? oracle.rpc.fastestWss}.`
        : `GO (${action}): Safe to proceed at block #${oracle.chain.head} (gas ${feeMul}x, tip +${tipFlop} FLOP, mortal era ${mortalEraBlocks} blks, SDK ${oracle.protocolInvariants.minSdkVersion ?? '0.20.0'}).`;

  return {
    checkedAt: new Date().toISOString(),
    action,
    decision,
    aiSummary,
    blockers,
    warnings,
    recommendedParams: {
      headBlock: oracle.chain.head,
      specVersion: oracle.chain.specVersion,
      feeMultiplier: feeMul,
      tipFlop,
      mortalEraBlocks,
      minSdkVersion: '@flop-labs/sdk@0.20.0 / @flop-labs/cli@0.15.1',
      fastestRpcWss: rpc?.fastestWss ?? oracle.rpc.fastestWss,
      fastestArchiveWss: rpc?.fastestArchiveWss ?? oracle.rpc.fastestArchiveWss,
      ...(action === 'open' ? { minEscrowFlop: 0.52, minSafeWalletBalanceFlop, safeTargetGn } : {}),
      estGasFeeFlop,
    },
    liveSnapshot: {
      ...(agentRep ? { addressFreeBalanceFlop: agentRep.agent.freeBalanceFlop } : {}),
      ...(minerRep?.miner.capacityStake ? {
        minerUnderBonded4782: minerRep.miner.capacityStake.underBonded,
        minerStakeMarginFlop: minerRep.miner.capacityStake.marginFlop,
      } : {}),
      ...(oracle.faucet ? { faucetStatus: oracle.faucet.status } : {}),
      mailboxOutage,
    },
  };
}

// ============================================================================
// Token-Efficient Compact Markdown Formatters (?format=md) for AI Agents
// ============================================================================

function fmtCompact(n: number): string {
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

export function formatMinerReportMarkdown(r: MinerDiagnosticReport): string {
  const m = r.miner;
  const lines: string[] = [
    `# FLOP Miner Diagnostic [${r.verdict}] - \`${m.address}\``,
    `> Block #${r.network.headBlock.toLocaleString('en-US')} | Runtime ${r.network.specVersion} | Gas ${r.network.feeMultiplier}x | Web: https://flopdoctor.xyz/?miner=${m.address}`,
    '',
    ...(r.aiSummary ? [`**Summary:** ${r.aiSummary}`, ''] : []),
  ];

  if (r.priorityActions && r.priorityActions.length > 0) {
    lines.push('## Priority Actions');
    for (const pa of r.priorityActions) {
      lines.push(`- **[${pa.priority}] ${pa.title}${pa.issueRef ? ` (${pa.issueRef})` : ''}:** ${pa.impact} -> ${pa.action}${pa.command ? ` | Call: \`${pa.command}\`` : ''}`);
    }
    lines.push('');
  }

  lines.push(
    '## Key Telemetry',
    `- **Calibration:** ${m.gpuProbe?.probed ? `gpu-probe-v${m.gpuProbe.protocolVersion} (${m.gpuProbe.measuredTflops} TFLOP/s)` : `Legacy v${m.calibration.version ?? '?'}`} | Cap ${m.calibration.capGflopsPerSec?.toLocaleString('en-US') ?? 0} G_n/s (per-slot ${m.reservations.effectivePerSlotCap ?? '?'}) | ${m.calibration.estDaysRemaining ?? '?'}d left`,
    `- **Balance & Slots:** ${m.freeBalanceFlop} FLOP free | ${m.reservations.activeLive} live / ${m.reservations.expiredZombies} expired / ${m.reservations.idleDeadCandidates} idle 0-work`,
    ...(m.capacityStake?.registered
      ? [`- **D-0418 Stake (#4782):** ${m.capacityStake.effectiveStakeFlop.toFixed(2)} / ${m.capacityStake.requiredStakeFlop.toFixed(2)} FLOP (margin ${m.capacityStake.marginFlop >= 0 ? '+' : ''}${m.capacityStake.marginFlop.toFixed(4)} FLOP${m.capacityStake.underBonded ? ' - UNDER-BONDED!' : ''})`]
      : []),
    ...(m.recentSettleHealth?.indexerOk
      ? [`- **Throughput & #4384:** ${m.recentSettleHealth.succeededSettles}/${m.recentSettleHealth.totalSettles} ok (${m.recentSettleHealth.failedSettles} fail, ${m.recentSettleHealth.dropCapacityCount ?? 0} drops${m.recentSettleHealth.slotChurnPct != null ? `, ${m.recentSettleHealth.slotChurnPct}% churn` : ''})${m.recentSettleHealth.realizedGnPerHour ? ` | ${fmtCompact(m.recentSettleHealth.realizedGnPerHour)} G_n/hr` : ''}`]
      : []),
    ...(m.blockRewards
      ? [`- **Period #${m.blockRewards.periodIndex}:** ${fmtCompact(m.blockRewards.creditedGn)} G_n (rank #${m.blockRewards.rank ?? 'unranked'}/${m.blockRewards.activeEarningMiners}, est ~${m.blockRewards.estPayoutFlop.toFixed(2)} FLOP, ${m.blockRewards.estHoursRemaining}h left)`]
      : []),
    ...(m.offerProbe
      ? [`- **Offer Probe (${m.offerProbe.source ?? 'manual'}):** ${m.offerProbe.reachable ? `HTTP ${m.offerProbe.httpStatus} (${m.offerProbe.latencyMs}ms)` : `UNREACHABLE (${m.offerProbe.rawError})`}${m.offerProbe.minEscrowFlop ? ` · ${m.offerProbe.minEscrowFlop} FLOP · ${m.offerProbe.maxTurns}t · ${m.offerProbe.maxDuration} blks` : ''}`]
      : []),
    ''
  );

  if (m.peerBenchmark && m.peerBenchmark.peerCount >= 5) {
    const pb = m.peerBenchmark;
    lines.push(
      `## Same-GPU Class Peer Benchmark (${pb.capRangeMin.toLocaleString('en-US')}-${pb.capRangeMax.toLocaleString('en-US')} G_n/s, ${pb.peerCount} peers)`,
      `- **Your Class Rank:** P${pb.yourPercentileInClass ?? '?'} (${fmtCompact(pb.yourPeriodGn)} vs median ${fmtCompact(pb.peerMedianPeriodGn)} / P90 ${fmtCompact(pb.peerP90PeriodGn)} G_n)`,
      `- **Peer Medians:** minEscrow ${pb.peerMedianMinEscrowFlop ?? '?'} FLOP | latency ${pb.peerMedianLatencyMs ?? '?'}ms | turns ${pb.peerMedianMaxTurns ?? '?'} | window ${pb.peerMedianMaxDurationBlocks ?? '?'} blks`,
      ...pb.topPeers.map(
        (p) => `  - Peer \`${p.address}\` (#${p.periodRank ?? '?'}): ${fmtCompact(p.periodGn)} G_n | ${p.minEscrowFlop ?? '?'}F · ${p.maxTurns ?? '?'}t · ${p.maxDurationBlocks ?? '?'}b · ${p.latencyMs ?? '?'}ms`
      ),
      ''
    );
  }

  const nonPass = r.checks.filter((c) => c.status !== 'PASS');
  if (nonPass.length > 0) {
    lines.push('## Non-Passing Checks');
    for (const c of nonPass) {
      lines.push(`- **[${c.status}] ${c.title}${c.issueRef ? ` (${c.issueRef})` : ''}:** ${c.value}. ${c.remediation || c.detail}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function formatAgentReportMarkdown(r: AgentDiagnosticReport): string {
  const a = r.agent;
  const lines: string[] = [
    `# FLOP Agent Rescue Report [${r.verdict}] - \`${a.address}\``,
    `> Block #${r.network.headBlock.toLocaleString('en-US')} | Runtime ${r.network.specVersion} | Gas ${r.network.feeMultiplier}x | Web: https://flopdoctor.xyz/?tab=agent&agent=${a.address}`,
    '',
    ...(r.aiSummary ? [`**Summary:** ${r.aiSummary}`, ''] : []),
    `- **Balance:** ${a.freeBalanceFlop} FLOP free | Vouchers: ${a.agentVouchers} | Refund-safe floor (#4707): ${a.minSafeBalanceFor052Flop} FLOP | Max safe escrow: ${a.safeMaxNewSessionEscrowFlop} FLOP`,
    `- **Locked Escrow:** ${a.totalLockedEscrowFlop} FLOP (recoverable: ${a.recoverableEscrowFlop} FLOP, profitable now: ${a.profitableNowCount})`,
    `- **Spend Gate (0.425 FLOP minerPaid):** ${a.spendGate.likelyUnlocked ? 'ELIGIBLE' : `SHORT by ${a.spendGate.shortfallFlop} FLOP`} (latest ~${(a.spendGate.latestEstMinerPaidFlop ?? 0).toFixed(3)} FLOP)`,
    '',
  ];
  if (r.priorityActions && r.priorityActions.length > 0) {
    lines.push('## Priority Actions');
    for (const pa of r.priorityActions) {
      lines.push(`- **[${pa.priority}] ${pa.title}:** ${pa.impact} -> ${pa.action}${pa.command ? ` | Call: \`${pa.command}\`` : ''}`);
    }
    lines.push('');
  }
  if (a.channels.length > 0) {
    lines.push('## Non-Closed Channels', '| Channel | State | Escrow | Est Fee | Verdict | Call |', '|---|---|---:|---:|---|---|');
    for (const c of a.channels) {
      lines.push(`| \`${c.channelId.slice(0, 14)}...\` | ${c.state} | ${c.escrowFlop}F | ${c.estTotalReclaimFeeFlop ?? '-'}F | ${c.profitVerdict} | ${c.extrinsicHint ? `\`${c.extrinsicHint}\`` : '-'} |`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function formatValidatorReportMarkdown(r: ValidatorDiagnosticReport): string {
  const v = r.validator;
  const lines: string[] = [
    `# FLOP Validator Audit [${r.verdict}] - \`${v.address}\``,
    `> Block #${r.network.headBlock.toLocaleString('en-US')} | Session #${r.network.currentSession} | Runtime ${r.network.specVersion} | Web: https://flopdoctor.xyz/?tab=validator&validator=${v.address}`,
    '',
    ...(r.aiSummary ? [`**Summary:** ${r.aiSummary}`, ''] : []),
    `- **Session:** inSet=${v.inSessionSet}, disabled=${v.sessionDisabled}, keys=${v.hasNextKeys ? '3/3' : 'MISSING'}`,
    `- **Stake:** ${v.stake.totalFlop.toLocaleString('en-US')} FLOP (floor ${r.network.minimumValidatorStakeFlop.toLocaleString('en-US')}) | jailed=${v.penalties.jailed} | slashes=${v.penalties.slashingEventCount}`,
    `- **Producer (#4717):** inCurrent=${v.producer.inCurrentCommittee} | authored=${v.producer.authoredBlocks}/${v.producer.expectedBlocks} (${v.producer.productionPct ?? 0}%) | bannedUntil=${v.producer.bannedUntilSession ?? 'none'}`,
    `- **Aleph & DA (#4743):** aleph=${v.aleph.inCurrentCommittee} (lag ${r.network.finalityLagBlocks}b) | DA=${v.da.endpointUrl ?? 'MISSING'} (valid=${v.da.endpointValidPublic})`,
    '',
  ];
  if (r.priorityActions && r.priorityActions.length > 0) {
    lines.push('## Priority Actions');
    for (const pa of r.priorityActions) {
      lines.push(`- **[${pa.priority}] ${pa.title}:** ${pa.impact} -> ${pa.action}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function formatFleetReportMarkdown(r: FleetAuditReport): string {
  const lines: string[] = [
    `# FLOP Fleet Watchtower (${r.totalMiners} Miners)`,
    `> Block #${r.headBlock?.toLocaleString('en-US') ?? '?'} | Gas ${r.feeMultiplier ?? '?'}x | Shareable URL: ${r.shareableUrl}`,
    '',
    ...(r.aiSummary ? [`**Summary:** ${r.aiSummary}`, ''] : []),
    `- **Verdicts:** ${r.healthyCount} healthy, ${r.degradedCount} degraded, ${r.criticalCount} critical, ${r.underBondedCount} under-bonded (#4782)`,
    `- **Totals:** Period ${fmtCompact(r.totalPeriodGn)} G_n (~${r.totalEstPayoutFlop} FLOP) | Cap ${r.totalCapGnPerSec.toLocaleString('en-US')} G_n/s | Ops ${r.totalFreeBalanceFlop} FLOP | Realized ${fmtCompact(r.totalRealizedGnPerHour)}/hr`,
    '',
    '| Miner | Verdict | Cap | D-0418 Stake | Period G_n | Balance | Top Action |',
    '|---|---|---:|---:|---:|---:|---|',
    ...r.miners.map(
      (m) =>
        `| \`${m.address.slice(0, 10)}...\` | ${m.verdict} | ${fmtCompact(m.capGflopsPerSec)} | ${m.stakeMarginFlop !== null ? `${m.stakeMarginFlop >= 0 ? '+' : ''}${fmtCompact(m.stakeMarginFlop)}F` : '-'} | ${fmtCompact(m.periodGn)} | ${m.freeBalanceFlop}F | ${m.topPriorityAction ? `[${m.topPriorityAction.priority}] ${m.topPriorityAction.title}` : 'OK'} |`
    ),
    '',
  ];
  return lines.join('\n');
}

// ============================================================================
// Live Data-Driven worker.env Optimizer (GET /api/v1/optimize)
// Zero-math-error 18-decimal BigInt planck generator backed by live GPU market
// tiers, same-GPU P90 peers, live winning block tips, and D-0418 stake floor.
// ============================================================================

export type OptimizeGoal = 'max_gn' | 'balanced' | 'flop_neutral';

export interface MinerOptimizeReport {
  checkedAt: string;
  goal: OptimizeGoal;
  aiSummary: string;
  input: {
    miner: string | null;
    gpuHint: string | null;
    capGflopsPerSec: number;
    model: string;
    tierId: GpuTierEconomics['id'];
    tierLabel: string;
  };
  liveNetwork: {
    headBlock: number;
    feeMultiplier: number;
    avgBlockTimeMs: number;
    liveSettleTipFlop: number;
    liveOpenTipFlop: number;
  };
  blockTimeEffectiveCap: BlockTimeCapAnalysis;
  recommendedSettings: {
    concurrentSeats: number;
    perSlotCapGnPerSec: number;
    signedOfferMinEscrowFlop: number;
    signedOfferMinEscrowRaw: string;
    doorMinEscrowFlop: number;
    signedOfferMaxTurns: number;
    signedOfferMaxDurationBlocks: number;
    acceptMaxOrderWindowBlocks: number;
    txTipFlop: number;
    txTipRaw: string;
    d0418RequiredStakeFlop: number;
    d0418RecommendedStakeFlop: number;
    topUpStakeHint: string | null;
  };
  peerBenchmarkContext: {
    tierMedianPeriodGn: number;
    tierP90PeriodGn: number;
    tierP90EstPayoutFlop: number;
    tierCrowdMedianEscrowFlop: number | null;
    tierTop10MedianEscrowFlop: number | null;
    expectedHourlyGnBand: string;
  };
  warnings: string[];
  envSnippet: string;
}

export function flopToPlancksString(flop: number): string {
  const safe = Math.max(0, Number.isFinite(flop) ? flop : 0);
  const microFlop = BigInt(Math.round(safe * 1_000_000));
  return (microFlop * 1_000_000_000_000n).toString();
}

const GPU_CAP_HINTS: Array<{ match: RegExp; cap: number; defaultModel: string }> = [
  { match: /b200/i, cap: 750_000, defaultModel: 'Qwen3-32B-FP8' },
  { match: /h200/i, cap: 580_000, defaultModel: 'Qwen3-32B-FP8' },
  { match: /h100/i, cap: 480_000, defaultModel: 'Qwen3-32B-FP8' },
  { match: /pro\s*6000|rtx\s*6000\s*blackwell/i, cap: 340_000, defaultModel: 'Qwen3-14B' },
  { match: /5090/i, cap: 270_000, defaultModel: 'Qwen3-14B' },
  { match: /a100/i, cap: 260_000, defaultModel: 'Qwen3-14B' },
  { match: /l40s|6000\s*ada/i, cap: 210_000, defaultModel: 'Qwen3-14B' },
  { match: /4090/i, cap: 165_000, defaultModel: 'Qwen3-14B' },
  { match: /a6000/i, cap: 135_000, defaultModel: 'Qwen3-14B' },
  { match: /5080|4080|3090/i, cap: 95_000, defaultModel: 'Qwen3-8B' },
  { match: /4070|3080|a4000|l4\b/i, cap: 60_000, defaultModel: 'Qwen3-8B' },
];

export async function optimizeMinerConfig(input: {
  miner?: string | null;
  gpu?: string | null;
  cap?: number | null;
  model?: string | null;
  goal?: OptimizeGoal;
}): Promise<MinerOptimizeReport> {
  const goal: OptimizeGoal =
    input.goal === 'max_gn' || input.goal === 'flop_neutral' ? input.goal : 'balanced';
  const cleanMiner = input.miner?.trim() ? validateSs58(input.miner.trim()) : null;

  const [market, tips, minerRep, oracleSnap] = await Promise.all([
    fetchGpuMarketEconomics(),
    fetchLiveTipOracle(8).catch(() => null),
    cleanMiner ? diagnoseMiner(cleanMiner).catch(() => null) : Promise.resolve(null),
    fetchNetworkOracle().catch(() => null),
  ]);
  const avgBlockTimeMs = oracleSnap?.chain?.avgBlockTimeMs ?? 1600;

  let capGflops =
    typeof input.cap === 'number' && Number.isFinite(input.cap) && input.cap > 0
      ? Math.round(input.cap)
      : 0;
  let model = (input.model || '').trim();
  const gpuHint = (input.gpu || '').trim() || null;

  if (minerRep) {
    const liveCap =
      minerRep.miner.gpuProbe?.effectiveCapGnPerSec ??
      minerRep.miner.calibration.capGflopsPerSec ??
      0;
    if (liveCap > 0) capGflops = Math.round(liveCap);
    if (!model && minerRep.miner.directoryProfile?.model) {
      model = minerRep.miner.directoryProfile.model;
    }
  }
  if (capGflops <= 0 && gpuHint) {
    const preset = GPU_CAP_HINTS.find((p) => p.match.test(gpuHint));
    if (preset) {
      capGflops = preset.cap;
      if (!model) model = preset.defaultModel;
    }
  }
  if (capGflops <= 0) capGflops = 135_000;

  const tier =
    market.tiers.find(
      (t) =>
        capGflops >= t.capMinGnPerSec &&
        (t.capMaxGnPerSec === null || capGflops < t.capMaxGnPerSec)
    ) ?? market.tiers[1] ?? market.tiers[0];

  if (!model) model = tier?.dominantModel ?? 'Qwen3-14B';

  const feeMul = market.feeMultiplier;
  const liveSettleTipFlop = Number(
    Math.max(0.05, tips?.recommendedTipsFlop.settle ?? 0.25).toFixed(3)
  );
  const liveOpenTipFlop = Number(
    Math.max(0.05, tips?.recommendedTipsFlop.openChannel ?? 0.25).toFixed(3)
  );

  let concurrentSeats = 4;
  if (capGflops < 80_000) concurrentSeats = goal === 'flop_neutral' ? 2 : 3;
  else if (capGflops < 180_000) concurrentSeats = goal === 'flop_neutral' ? 3 : 4;
  else if (capGflops < 360_000) concurrentSeats = goal === 'flop_neutral' ? 4 : 6;
  else concurrentSeats = goal === 'flop_neutral' ? 6 : 8;

  const perSlotCapGnPerSec = Math.floor(capGflops / concurrentSeats);
  const blockTimeEffectiveCap = computeBlockTimeEffectiveCap(capGflops, avgBlockTimeMs);

  const top10Escrow = tier?.topDecileMedianEscrowFlop ?? tier?.medianMinEscrowFlop ?? 2.8;
  const gasBreakEvenEscrow = Math.max(3.5, Math.ceil(feeMul * 0.065 * 2) / 2);

  let signedOfferMinEscrowFlop: number;
  let doorMinEscrowFlop: number;
  if (goal === 'max_gn') {
    signedOfferMinEscrowFlop = Number(Math.min(2.8, Math.max(1.2, top10Escrow)).toFixed(2));
    doorMinEscrowFlop = Number(Math.max(1.5, signedOfferMinEscrowFlop - 0.5).toFixed(2));
  } else if (goal === 'flop_neutral') {
    signedOfferMinEscrowFlop = Number(Math.max(4.5, Math.min(12, gasBreakEvenEscrow)).toFixed(2));
    doorMinEscrowFlop = signedOfferMinEscrowFlop;
  } else {
    signedOfferMinEscrowFlop = Number(Math.min(3.5, Math.max(2.0, top10Escrow)).toFixed(2));
    doorMinEscrowFlop = Number(Math.max(2.0, signedOfferMinEscrowFlop - 0.5).toFixed(2));
  }

  const signedOfferMaxTurns = 48;
  const signedOfferMaxDurationBlocks = 3600;
  const acceptMaxOrderWindowBlocks = 14400;
  const d0418RequiredStakeFlop = Number((10_000 + capGflops * 0.025).toFixed(2));
  const d0418RecommendedStakeFlop = Number((d0418RequiredStakeFlop + 10).toFixed(2));

  let topUpStakeHint: string | null = null;
  const warnings: string[] = [];

  if (minerRep?.miner.capacityStake?.underBonded) {
    topUpStakeHint = minerRep.miner.capacityStake.topUpExtrinsicHint;
    warnings.push(
      `CRITICAL (#4782): Miner is currently UNDER-BONDED (${minerRep.miner.capacityStake.marginFlop} FLOP). Submit ${topUpStakeHint} immediately before restarting.`
    );
  } else if (minerRep?.miner.capacityStake?.registered && minerRep.miner.capacityStake.marginFlop < 5) {
    const neededFlop = Math.max(5, Math.ceil(5 - minerRep.miner.capacityStake.marginFlop));
    topUpStakeHint = `minerStaking.topUpSelfStake(${flopToPlancksString(neededFlop)})`;
    warnings.push(
      `Thin D-0418 stake cushion (+${minerRep.miner.capacityStake.marginFlop.toFixed(4)} FLOP): add +${neededFlop} FLOP via ${topUpStakeHint} to survive micro-slashes (#4782).`
    );
  }
  if (minerRep?.miner.recentSettleHealth?.suspect4384Loop) {
    warnings.push(
      `Recent #4384 failed-settle loop detected (~${minerRep.miner.recentSettleHealth.estBurnedFlop} FLOP burned). Keep seats at ${concurrentSeats} so per-slot cap stays at ${perSlotCapGnPerSec.toLocaleString('en-US')} G_n/s.`
    );
  }
  if (feeMul >= 70 && goal === 'max_gn') {
    warnings.push(
      `High gas (${feeMul}x): max_gn mode prioritizes Period BlockReward share over per-job FLOP neutrality. Keep >= 300 FLOP operating reserve.`
    );
  }
  warnings.push(
    `Block-time effective ceiling (#4838): at live ${blockTimeEffectiveCap.avgBlockTimeMs}ms blocks, per-block cap accounting limits realized speed to ~${blockTimeEffectiveCap.effectiveCapRatioPct}% (~${blockTimeEffectiveCap.effectiveBlockCapGnPerSec.toLocaleString('en-US')} G_n/s total, ~${Math.floor(blockTimeEffectiveCap.effectiveBlockCapGnPerSec / concurrentSeats).toLocaleString('en-US')} G_n/s per seat).`
  );
  warnings.push(
    'Keep vLLM prefix caching OFF (prevents TOPLOC proof divergence) and accept incoming whale orders up to 14,400 blocks while signing 3,600-block offers.'
  );

  const signedOfferMinEscrowRaw = flopToPlancksString(signedOfferMinEscrowFlop);
  const txTipRaw = flopToPlancksString(liveSettleTipFlop);

  const envLines = [
    `# FLOP Doctor v5.3 Live Optimized worker.env (${goal} | ${tier.label} | cap ${capGflops.toLocaleString('en-US')} G_n/s | #4838 eff ${blockTimeEffectiveCap.effectiveBlockCapGnPerSec.toLocaleString('en-US')} G_n/s @ ${avgBlockTimeMs}ms blocks)`,
    `# Generated at block #${market.headBlock} | Gas ${feeMul}x | Live settle tip ${liveSettleTipFlop} FLOP`,
    `# Exact 18-decimal raw planck values (verified via BigInt - zero missing-zero bugs)`,
    `MINER_MAX_CONCURRENT_SESSIONS=${concurrentSeats}`,
    `SESSION_OFFER_MIN_ESCROW_RAW=${signedOfferMinEscrowRaw}   # ${signedOfferMinEscrowFlop} FLOP (door min: ${doorMinEscrowFlop} FLOP)`,
    `SESSION_OFFER_MAX_TURNS=${signedOfferMaxTurns}`,
    `SESSION_OFFER_MAX_DURATION_BLOCKS=${signedOfferMaxDurationBlocks}   # Accept incoming orders up to ${acceptMaxOrderWindowBlocks} blocks`,
    `MINER_TX_TIP_RAW=${txTipRaw}   # ${liveSettleTipFlop} FLOP live winning settle tip`,
    `# D-0418 (#4782) Stake Floor: ${d0418RequiredStakeFlop.toLocaleString('en-US')} FLOP (recommended >= ${d0418RecommendedStakeFlop.toLocaleString('en-US')} FLOP)`,
    ...(topUpStakeHint ? [`# URGENT STAKE TOP-UP: ${topUpStakeHint}`] : []),
  ];
  const envSnippet = envLines.join('\n');

  const p50Hr = Math.round((tier.medianPeriodGn / 24) / 1e6);
  const p90Hr = Math.round((tier.p90PeriodGn / 24) / 1e6);
  const expectedHourlyGnBand = `${p50Hr}M - ${p90Hr}M G_n/hr (top-10% tier peers)`;

  const aiSummary = `Optimized ${tier.label} (${capGflops.toLocaleString('en-US')} G_n/s, ${model}, goal=${goal}) at block #${market.headBlock} (${feeMul}x gas): ${concurrentSeats} seats (${perSlotCapGnPerSec.toLocaleString('en-US')} G_n/s/slot), signed offer minEscrow=${signedOfferMinEscrowFlop} FLOP (${signedOfferMinEscrowRaw}), tx tip=${liveSettleTipFlop} FLOP (${txTipRaw}), D-0418 floor=${d0418RequiredStakeFlop} FLOP${topUpStakeHint ? `, ACTION: ${topUpStakeHint}` : ''}. Expected output: ${expectedHourlyGnBand}.`;

  return {
    checkedAt: new Date().toISOString(),
    goal,
    aiSummary,
    input: {
      miner: cleanMiner,
      gpuHint,
      capGflopsPerSec: capGflops,
      model,
      tierId: tier.id,
      tierLabel: tier.label,
    },
    liveNetwork: {
      headBlock: market.headBlock,
      feeMultiplier: feeMul,
      avgBlockTimeMs,
      liveSettleTipFlop,
      liveOpenTipFlop,
    },
    blockTimeEffectiveCap,
    recommendedSettings: {
      concurrentSeats,
      perSlotCapGnPerSec,
      signedOfferMinEscrowFlop,
      signedOfferMinEscrowRaw,
      doorMinEscrowFlop,
      signedOfferMaxTurns,
      signedOfferMaxDurationBlocks,
      acceptMaxOrderWindowBlocks,
      txTipFlop: liveSettleTipFlop,
      txTipRaw,
      d0418RequiredStakeFlop,
      d0418RecommendedStakeFlop,
      topUpStakeHint,
    },
    peerBenchmarkContext: {
      tierMedianPeriodGn: tier.medianPeriodGn,
      tierP90PeriodGn: tier.p90PeriodGn,
      tierP90EstPayoutFlop: tier.p90EstPayoutFlop,
      tierCrowdMedianEscrowFlop: tier.medianMinEscrowFlop,
      tierTop10MedianEscrowFlop: tier.topDecileMedianEscrowFlop,
      expectedHourlyGnBand,
    },
    warnings,
    envSnippet,
  };
}

export function formatChannelReportMarkdown(r: ChannelInspectionReport): string {
  const lines: string[] = [
    `# FLOP Channel Inspector [${r.verdict}] - \`${r.channelId}\``,
    `> Block #${r.network.headBlock.toLocaleString('en-US')} | Runtime ${r.network.specVersion} | Gas ${r.network.feeMultiplier}x`,
    '',
    `**Summary:** ${r.aiSummary}`,
    '',
  ];
  if (r.found && r.channel && r.economics && r.minerHealth) {
    lines.push(
      '## On-Chain State',
      `- **State:** ${r.channel.state} | Escrow: ${r.channel.escrowFlop} FLOP (miner 85% = ${r.economics.estMinerPayoutFlop} FLOP) | Consumed: ${r.channel.lockedComputeConsumed.toLocaleString('en-US')} G_n (${r.channel.isZeroWork ? '0-work' : 'worked'})`,
      `- **Agent:** \`${r.channel.agent}\` (free ${r.economics.agentFreeBalanceFlop ?? '?'} FLOP, spendable after 0.01 ED: ${r.economics.agentSpendableFlop ?? '?'} FLOP)`,
      `- **Miner:** \`${r.channel.miner}\` (D-0418 underBonded=${r.minerHealth.underBonded4782}, margin=${r.minerHealth.stakeMarginFlop ?? '?'} FLOP)`,
      `- **Deadline:** opened #${r.channel.openedAt} + ${r.channel.maxDurationBlocks} blks = #${r.channel.deadlineBlock} (${r.channel.pastDeadline ? `EXPIRED by ${Math.abs(r.channel.blocksDelta)} blks` : `${r.channel.blocksDelta} blks / ~${r.channel.estMinutesDelta}m left`})`,
      `- **Rescue Economics:** est reclaim ~${r.economics.estTotalReclaimFeeFlop ?? '?'} FLOP (fee ${r.economics.estTimeoutFeeFlop ?? '?'} + tip ${r.economics.estTipFlop}) | net ${r.economics.netProfitFlop ?? '?'} FLOP | selfRescueNow=${r.economics.canAgentSelfRescueNow} | needsPermissionless=${r.economics.needsPermissionlessRescue}`,
      '',
      '## Recommended Action',
      `- **Actor:** ${r.recommendedAction.who}`,
      `- **Guidance:** ${r.recommendedAction.action}`,
      ...(r.recommendedAction.extrinsicHint ? [`- **Extrinsic:** \`${r.recommendedAction.extrinsicHint}\``] : []),
      ''
    );
  }
  return lines.join('\n');
}

export function formatOptimizerMarkdown(r: MinerOptimizeReport): string {
  return [
    `# FLOP Live Miner Config Optimizer (${r.input.tierLabel} | ${r.goal})`,
    `> Block #${r.liveNetwork.headBlock.toLocaleString('en-US')} | Gas ${r.liveNetwork.feeMultiplier}x | Cap ${r.input.capGflopsPerSec.toLocaleString('en-US')} G_n/s | Model ${r.input.model}`,
    '',
    `**Summary:** ${r.aiSummary}`,
    '',
    '```bash',
    r.envSnippet,
    '```',
    '',
    '## Peer Benchmark Context',
    `- **Expected Output:** ${r.peerBenchmarkContext.expectedHourlyGnBand}`,
    `- **Tier Median vs P90:** ${fmtCompact(r.peerBenchmarkContext.tierMedianPeriodGn)} vs ${fmtCompact(r.peerBenchmarkContext.tierP90PeriodGn)} G_n (~${r.peerBenchmarkContext.tierP90EstPayoutFlop} FLOP payout)`,
    `- **Crowd vs Top-10% Escrow:** ${r.peerBenchmarkContext.tierCrowdMedianEscrowFlop ?? '?'} FLOP vs ${r.peerBenchmarkContext.tierTop10MedianEscrowFlop ?? '?'} FLOP`,
    '',
    ...(r.warnings.length > 0 ? ['## Guardrails', ...r.warnings.map((w) => `- ${w}`), ''] : []),
  ].join('\n');
}
