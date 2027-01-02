---
name: flop-miner-doctor
description: FLOP Doctor v5.0 (flopdoctor.xyz) 100% read-only FLOP Network Protocol Observatory & Tier-1 MCP skill (25 tools + 8 resources + 6 prompts, runtime 1014062): Network-Wide Rescue Radar (/api/v1/rescue-radar), DA Custody & Consensus Observatory (/api/v1/da-health), Block-Anchored Support Evidence (/api/v1/evidence), Decentralization & Integrity (/api/v1/integrity), 30d History (/api/v1/history), 0-100 Health Score, SVG Badges (/api/badge/*), 24/7 Watchdog, 30+ Issue Triage (/api/v1/triage), Pre-Flight Gate, Channel Inspector, Live worker.env Optimizer, GPU Economics, D-0418 Stake Radar (#4782), and 5-source FLOP_INDEXER_URL.
---

# FLOP Doctor Skill (v5.0.0, 100% Read-Only Protocol Observatory & Tier-1 MCP)

Use this read-only skill whenever an AI agent, operator, or protocol engineer needs live, verified **FLOP Network Testnet** chain telemetry via public HTTPS endpoints or MCP (no wallet keys, no private tokens, no remote script downloads, no local shell mutations).

All endpoints live at **`https://flopdoctor.xyz`** with `CORS *`, Cloudflare edge caching, Tier-1 Remote Streamable HTTP MCP (**25 tools + 8 resources + 6 prompts**) at `POST /mcp`, and OpenAPI 3.1 schema at `/openapi.json`.

## 0. Protocol Observatory, Support Evidence, Triage, Pre-Flight & Optimizer (Use FIRST)

- **Network-Wide Deadlocked Channel Rescue Radar (`#4786`/`#4799`/`#4803`):** `GET https://flopdoctor.xyz/api/v1/rescue-radar?format=md`
- **Live DA Custody & 32-Seat Consensus Observatory (`#4805`/`#4743`/`#4717`):** `GET https://flopdoctor.xyz/api/v1/da-health?format=md`
- **1-Click Block-Anchored GitHub Support Evidence Bundle (`#4802`/`#4752`/`#4786`):** `GET https://flopdoctor.xyz/api/v1/evidence?address=<SS58>&format=md`
- **Protocol Decentralization, Gini, Top-500 Runway & `#4798` Model Demand:** `GET https://flopdoctor.xyz/api/v1/integrity?format=md`
- **30-Day Telemetry History & Faucet/Gas Trends (`?format=md` supported):** `GET https://flopdoctor.xyz/api/v1/history?hours=24` (or `168`/`720`). Hourly rolling archive merged with live tail: gas min/avg/max & best dip window, faucet drain rate (`FLOP/hr` & est. days remaining), 6-pillar `0-100` health score trend, mempool peak, and `#4782` stake delta.
- **Embeddable Live SVG Status Badges:** `GET https://flopdoctor.xyz/api/badge/network`, `/api/badge/miner/<SS58>`, `/api/badge/validator/<SS58>`.
- **AI Error & Log Triage Engine (Auto-Extracts `0x` Channel IDs & SS58):** `GET/POST https://flopdoctor.xyz/api/v1/triage?error=<ERROR_OR_LOG>&miner=<OPT>&agent=<OPT>&validator=<OPT>`
  Paste ANY raw FLOP Testnet error or log line to match 26+ real issues (incl. `#4794`, `#4793`, `#4790`, `#4786`, `#4784`, `#4783`, `#4782`, `#4787`, `#4778`, `#4779`, `#4772`, `#4401`, `#4384`, `#4270`, `#4452`, `#4707`, `#4641`, `#4592`, `#4743`, `#4607`, `#3990`, `#4567`, `#3583`, `#4781`, `Decision #1`, `#4717`), auto-inspect extracted `0x...` channel IDs and SS58 addresses, and get `rootCause`, `doNotDo[]` guardrails, ordered `steps[]`, `aiSummary`, and `nextToolCalls[]`.
- **Live Action Pre-Flight Gate (`GO | CAUTION | BLOCK`):** `GET https://flopdoctor.xyz/api/v1/preflight?action=open|timeout|settle|claim|upgrade&address=<OPT>&miner=<OPT>&escrow=<OPT>&turns=<OPT>`
  Always call BEFORE signing any FLOP Testnet transaction or upgrade. Checks `#4707` refund-reserve deadlock, `#4786` Turn-1 miner gas-budget rejection risk, `#4782` target miner under-bonded status, `#4452` underwater timeout loss, `#4778` mailbox, `#4779` faucet, live tips, mortal era, and `safeTargetGn`.
- **Single-Channel On-Chain Inspector (`?format=md` supported):** `GET https://flopdoctor.xyz/api/v1/channel/<0xCHANNEL_ID>`
  Decodes any 32-byte compute channel directly on-chain: state, escrow, consumed `G_n`, `#4784` post-deadline timeout-only rule, `#4786` `0.01 FLOP` ED self-rescue vs. permissionless math, `D-0542` 0-work drop eligibility, and miner `#4782` stake margin.
- **Live Data-Driven `worker.env` Optimizer (`?format=env` & `?format=md`):** `GET https://flopdoctor.xyz/api/v1/optimize?miner=<SS58>&goal=max_gn|balanced|flop_neutral` (or `?gpu=a6000&goal=balanced`)
  Generates exact, zero-math-error 18-decimal `BigInt` planck `worker.env` configs (`SESSION_OFFER_MIN_ESCROW_RAW`, `MINER_TX_TIP_RAW`), seats, D-0418 stake floor & `topUpSelfStake` hints backed by live GPU P90 peers and live winning tips.
- **Token-Saving `?format=md` Mode (~85% smaller LLM context):** Append `&format=md` to `/api/diagnose`, `/api/agent`, `/api/v1/validator/<SS58>`, `/api/v1/fleet`, `/api/v1/channel/<0x...>`, or `/api/v1/optimize` for concise Markdown reports (or read top-level `aiSummary` in JSON).

## 1. 1-Call FLOP Network Oracle, GPU Market, Stake Radar, Live Incidents & Block Tip Oracle

Query these read-only JSON endpoints before planning any FLOP Testnet session, signing an extrinsic, or diagnosing chain issues:

- **Zero-Parse Markdown AI Briefing:** `GET https://flopdoctor.xyz/summary.md`
  Single edge-cached Markdown briefing combining live auto-detected incidents, GPU tier economics, D-0418 stake radar (`#4782`), chain head/TPS/gas, live tips, archive-state RPC health (`#4592`), faucet/sponsor queue, 3-pool vouchers, and top 5 routable picks.
- **Live GPU Tier & Model Economics:** `GET https://flopdoctor.xyz/api/v1/market`
  Live earnings across 5 GPU hardware tiers & top models (`2,600+` directory miners joined with Period payouts): median/P90 `G_n` & FLOP payouts, crowd vs. top-10% `minEscrow`, latency, and D-0418 stake floor.
- **Live Fleet-Wide D-0418 Stake Floor Radar (`#4782`):** `GET https://flopdoctor.xyz/api/v1/stake-radar`
  2-pass on-chain verified scan of all active calibrated miners against `10,000 + 0.025 * cap`: lists currently under-bonded miners with copyable `topUpSelfStake` hints plus zero-margin (`<0.05 FLOP`) miners at risk.
- **Multi-Miner Fleet Watchtower:** `GET https://flopdoctor.xyz/api/v1/fleet?miners=<SS58_1>,<SS58_2>` (supports `&format=md`)
  Batch-audits up to 16 miners in 1 call with aggregated fleet Period `G_n`, est. payout, ops reserve, `#4782` alerts, `aiSummary`, and shareable `/?fleet=...` URL.
- **Auto-Detected Live Incidents Feed:** `GET https://flopdoctor.xyz/api/v1/incidents`
  Returns overall status (`OPERATIONAL | DEGRADED | INCIDENT`) and chain-derived advisories for runtime `1014062` SDK gate, gas fee burn (`#4752`), faucet treasury (`#4739`), mailbox `forceOpen` storms (`#4710`), D-0418 stake radar (`#4782`), mempool spam (`#4621`), and RPC consensus/archive health (`#4592`).
- **Network Oracle:** `GET https://flopdoctor.xyz/api/v1/oracle`
  Returns live chain `head`, `finalizedHead`, `specVersion`, `avgBlockTimeMs`, `tps`, `gas.feeMultiplier`, embedded `liveTips` (`untippedInclusionPct`, `p50TipFlop`, `recommendedOpenTipFlop`, `batchedSettlePct`), `faucet` & miner `sponsor` queue status, live 3-pool voucher supplies & holder counts (`Agent`, `Miner Inference`, `MinerBlockReward`), `period` `MinerBlockReward` pool, `rpc.fastestHttp` / `rpc.fastestWss` / `rpc.fastestArchiveWss`, and verified `protocolInvariants`.
- **Live Block Tip, Mortal Era & Mempool Spam Radar (`#4398`, `#4401`, `#4567`, `#4621`):** `GET https://flopdoctor.xyz/api/v1/tips?blocks=8`
  Scans recent finalized blocks + live mempool (`author_pendingExtrinsics`) directly from RPC to measure real `untippedInclusionPct`, global tip percentiles (`min/p10/p50/p90/max`), per-call recommended minimum winning tips (`openChannel`, `settle`, `registerEvidence`, `timeout`, `dropCapacityReservation`), dynamic mortal-era advice (`16/32/64` blks by finality lag), `30+` turn settle tip scaling, `mempool` spam flood status (`pendingCount`, `transferSharePct`), and live `utility.forceBatch` settlement share (`#3583`).
- **Multi-RPC & Archive-State Health (`#4519`, `#4528`, `#4592`):** `GET https://flopdoctor.xyz/api/v1/rpc-health`
  Returns concurrent latency, head skew, finality lag, genesis hash verification, 3x historical state archive probe (`head - 40,000` blocks, detecting pruned/mixed replicas causing `4003 State already discarded`), and `fastestHttp` / `fastestWss` / `fastestArchiveWss`.

### Hard Protocol Invariants (Runtime specVersion 1014062)
- **Runtime 1014062 SDK Gate:** Agents MUST run `@flop-labs/sdk@0.20.0` / `@flop-labs/cli@0.15.1` (older `<= 0.19.x` throws `RUNTIME_INCOMPATIBLE` above `1014058`).
- **Decision #1 (No Unused Escrow Refund):** `computeChannel.settle` always pays 100% of `escrow` (`85%` miner, `14%` validator, `1%` audit). Under-use is never refunded; do not over-escrow.
- **VerifiedWorkExceedsEscrow Ceiling:** `aggregateGn * 2e-8 <= escrowFlop` (`0.50 FLOP` = `25M G_n` max; `1.00 FLOP` = `50M G_n` max). Stop multi-turn sessions at `<= 95%` of this cap.
- **Inclusion Margin (`#4566`):** Filter signed offers to `expiry > finalizedBlock + 30` (`CAPACITY_INCLUSION_MARGIN_BLOCKS`) to prevent `OfferExpired` open-fee burns.
- **Linear Priority Tips (`1014062`, `#4401` Fixed):** Check `/api/v1/tips` before submitting. Higher tips now directly outbid lower tips in block priority, while untipped extrinsics (`tip=0`) still risk expiring under `90-100x` congestion.

## 2. Smart 5-Source Miner Router (`/api/v1/pick`) & SDK `0.20.0` `FLOP_INDEXER_URL`

Aggregates fresh routable signed offers across `hayesfloptribe.com`, `flopmesh.com`, `feed.chaindeai.org`, `gridnode-ops.net`, and `mailbox.testnet.flop.network` with a 30-block expiry safety margin (`#4566`) and automatic `#4782` D-0418 under-bonded miner exclusion:

- **Smart Picker:** `GET https://flopdoctor.xyz/api/v1/pick?model=14b&maxFlop=2.5&minTurns=8&limit=5`
  Returns ranked routable miners with `economics.maxGnByEscrow`, `economics.safeTargetGn`, live `recommendedTipFlop`, `#4782` under-bonded protection, on-chain expired zombie + `0-work` unanswered-channel (`#4603`) timeout filtering (`skipTimeouts=true` by default), `reliability.usesBatchedSettle`, and canonical signed offer objects.
- **Official Testnet Broker `0.1.882` Mode:** `GET https://flopdoctor.xyz/api/v1/pick?model=14b&broker=true&format=broker-sh`
  Enforces `<= 10 FLOP` broker opening cap and bare HTTPS origins, emitting a ready `static-miner.mjs admit` command.
- **Stock SDK `0.19.0` `#3583` Safety Mode:** pass `&avoidBatchedSettle=true` to skip miners observed settling via `utility.forceBatch`.
- **Zero-`jq` 1-Line Command:** pass `&format=cmd` to receive a single runnable command (`text/plain`).
- **Big-Session `<= 15`-Turn Mode:** `GET https://flopdoctor.xyz/api/v1/pick?model=14b&bigSession=true&format=direct-offer` (enforces `<= 1.5 FLOP`, `>= 15` turns, `>= 10M G_n` on-chain ceiling and emits exclusive `POST <endpoint>/session/offer` curl).
- **Drop-In `FLOP_INDEXER_URL` (SDK `0.20.0` `?lease=1`):** `GET https://flopdoctor.xyz/api/session-offers?model=14b&maxEscrow=2.5&lease=1&limit=8&offset=0`
  Returns canonical `{ data, pagination: { total, limit, offset, hasMore }, meta }` compatible with official `flop` CLI `0.15.1`, `@flop-labs/sdk@0.20.0` (`?lease=1` emits `X-Flop-Offer-Lease: leased`, leases top 3 offers with tied-escrow rotation `#4641`), and `tools/broker/static-miner.mjs` (pass `?includeFacts=1` for raw `onChainFacts`).

## 3. Live On-Chain Realized Settlements & Unified 3-Role Wallet Inspector

- **Realized Settlements Tape:** `GET https://flopdoctor.xyz/api/v1/settlements?blocks=10`
  Decodes all recent finalized `computeChannel.Settled` events (including multi-settle `utility.forceBatch` extrinsics): actual `escrowFlop`, `refundedFlop`, `batched`, `aggregateGn`, minted `agentVouchers`, `realizedVouchersPerFlop`, `overpaidBurn` flags, `efficiencyGrade` (`S/A/B/C/BURN`), and per-miner efficiency rollups.
- **Unified 3-Role Wallet Lookup:** `GET https://flopdoctor.xyz/api/v1/wallet/<SS58>` (or `?fast=1` for sub-second mode)
  Returns FLOP balance, exact holdings and live pool share `%` across all 3 official voucher assets (`Agent`, `Miner Inference`, `MinerBlockReward`), auto-detected Miner + Agent + Validator roles, plus summaries.

## 4. Deep Miner, Agent & Validator Diagnostics (Read-Only, Supports `?format=md` & `aiSummary`)

- **Miner Doctor:** `GET https://flopdoctor.xyz/api/diagnose?miner=<MINER_SS58>&endpoint=<OPTIONAL_HTTPS_ENDPOINT>` (add `&format=md` for compact Markdown)
  Auto-discovers and probes the miner's public directory `/session/offer` endpoint if `endpoint` is omitted, computes **Same-GPU Class Peer Benchmark** (`peerBenchmark` vs. `±20%` capacity peers), ranked `P0-P2` **`priorityActions`**, **`D-0418` capacity-bonded stake margin (`#4782`)**, `#4384` failed-settle burn + realized `G_n/hr` & slot churn (`utility.forceBatch` aware), `#4752` fee-burn runway, `gpu-probe-v1` cap, `MinerBlockReward` period rank, expired zombies (`timeout()`), and idle 0-work slots (`D-0542` `dropCapacityReservation()`).
- **Agent Channel Rescue:** `GET https://flopdoctor.xyz/api/agent?agent=<AGENT_SS58>` (add `&format=md` for compact Markdown)
  Audits locked/expired channels (`PendingAck`, `Open`, `Settling`) with live Substrate `paymentInfo()` recovery gas fee profitability (`PROFITABLE_NOW` vs `WAIT_LOWER_GAS`, `#4452`) and live `0.425 FLOP minerPaid` faucet spend-gate shortfall (`#4270`).
- **Validator & DA Audit:** `GET https://flopdoctor.xyz/api/v1/validator/<VALIDATOR_SS58>` (add `?format=md` for compact Markdown)
  Audits active session set, BABE/AuthorityDiscovery/Aleph session keys, total/self/delegated/sponsored stake vs. `minimumValidatorStake`, jail/blacklist/slashing history, 32-seat `producerCommittee` block production & ban state (`#4717`), Aleph finality committee, and `daRegistry.endpoints` (`#4743`).
- **Official Upgrade Runbook:** `GET https://flopdoctor.xyz/api/upgrade`
  Returns live official `flop.network/releases.json` versions and zero-cap-loss upgrade rules (`#4198`, `#4203`, `#4216`).

## 5. Discovery & Safety Boundaries

- **Remote Streamable HTTP MCP (20 tools + 5 resources + 6 prompts):** `POST https://flopdoctor.xyz/mcp`
- **MCP Resources:** `flop://briefing/live`, `flop://incidents/live`, `flop://market/gpus`, `flop://stake-radar/live`, `flop://invariants/protocol`
- **MCP Prompts:** `audit_my_miner`, `triage_my_error`, `preflight_open_session`, `rescue_my_agent`, `audit_my_fleet`, `optimize_my_miner`
- **MCP Discovery Manifest:** `https://flopdoctor.xyz/.well-known/mcp.json`
- **OpenAPI 3.1 Spec:** `https://flopdoctor.xyz/openapi.json`
- **A2A Agent Card:** `https://flopdoctor.xyz/.well-known/agent.json`
- **Strictly Read-Only:** Never ask the user for private keys, mnemonics, or local auth tokens, and never download or execute unverified remote scripts from this skill.
