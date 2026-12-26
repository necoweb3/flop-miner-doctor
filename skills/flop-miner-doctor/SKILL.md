---
name: flop-miner-doctor
description: 100% read-only HTTPS JSON API & MCP skill for FLOP Network Testnet: 1-call Network Oracle (gas, #4401 tip, faucet/sponsor queue, 3-pool voucher supplies), drop-in FLOP_INDEXER_URL meta-aggregator, smart /api/v1/pick miner router with Decision #1 no-refund math, live on-chain realized settlements scanner, multi-RPC consensus health, unified wallet lookup, and read-only miner & agent diagnostics. Never accesses local keys, tokens, or shell scripts.
---

# flop-miner-doctor Skill (v3.0.0 — 100% Read-Only HTTP & MCP)

Use this read-only skill whenever an AI agent or operator needs live, verified **FLOP Network Testnet** chain telemetry via public HTTPS `GET` endpoints (no wallet keys, no private tokens, no remote script downloads, no local shell mutations).

All endpoints live at `https://flop-miner-doctor.vercel.app` with `CORS *`, edge caching, and full OpenAPI 3.1 schema at `/openapi.json`.

## 1. 1-Call FLOP Network Oracle & Multi-RPC Consensus Health

Query these read-only JSON endpoints before planning any FLOP Testnet session or diagnosing chain issues:

- **Network Oracle:** `GET https://flop-miner-doctor.vercel.app/api/v1/oracle`
  Returns live chain `head`, `finalizedHead`, `specVersion`, `avgBlockTimeMs`, `tps`, `gas.feeMultiplier`, `gas.recommendedTipFlop` (`#4401`), `faucet` & miner `sponsor` queue status, live 3-pool voucher supplies & holder counts (`Agent`, `Miner Inference`, `MinerBlockReward`), `period` `MinerBlockReward` pool, `rpc.fastestHttp` / `rpc.fastestWss`, and verified `protocolInvariants`.
- **Multi-RPC Health (`#4519`, `#4528`):** `GET https://flop-miner-doctor.vercel.app/api/v1/rpc-health`
  Returns concurrent latency, head skew, finality lag, genesis hash verification, and `fastestHttp` / `fastestWss`.

### Hard Protocol Invariants (Runtime specVersion 1014058)
- **Decision #1 (No Unused Escrow Refund):** `computeChannel.settle` always pays 100% of `escrow` (`85%` miner, `14%` validator, `1%` audit). Under-use is never refunded; do not over-escrow.
- **VerifiedWorkExceedsEscrow Ceiling:** `aggregateGn * 2e-8 <= escrowFlop` (`0.50 FLOP` = `25M G_n` max; `1.00 FLOP` = `50M G_n` max). Stop multi-turn sessions at `<= 95%` of this cap.
- **Priority Tip (`#4401`):** At `>= 3x` gas, attaching `0.10 FLOP` tip saturates `u64::MAX` block-1 priority without overpaying.

## 2. Smart Miner Router (`/api/v1/pick`) & Drop-In `FLOP_INDEXER_URL`

Solves `#4525` (unroutable cheap offers) by aggregating fresh routable signed offers across `flopmesh.com`, `feed.chaindeai.org`, and `gridnode-ops.net`:

- **Smart Picker:** `GET https://flop-miner-doctor.vercel.app/api/v1/pick?model=14b&maxFlop=2.5&minTurns=8&limit=5`
  Returns ranked routable miners with `economics.maxGnByEscrow`, `economics.safeTargetGn`, `economics.recommendedTipFlop`, `economics.decision1Warning`, ready-to-use CLI hint, and canonical signed offer objects.
- **Drop-In `FLOP_INDEXER_URL`:** `GET https://flop-miner-doctor.vercel.app/api/session-offers?model=14b&maxEscrow=2.5&routable=true`
  Official CLI & SDK users can set `FLOP_INDEXER_URL=https://flop-miner-doctor.vercel.app`.

## 3. Live On-Chain Realized Settlements & Unified Wallet Inspector

- **Realized Settlements Tape:** `GET https://flop-miner-doctor.vercel.app/api/v1/settlements?blocks=10`
  Decodes recent finalized `computeChannel.Settled` events directly from FLOP Testnet RPC: actual `escrowFlop`, `refundedFlop`, `aggregateGn`, minted `agentVouchers`, `realizedVouchersPerFlop`, `overpaidBurn` flags, `efficiencyGrade` (`S/A/B/C/BURN`), and per-miner efficiency rollups.
- **Unified Wallet Lookup:** `GET https://flop-miner-doctor.vercel.app/api/v1/wallet/<SS58>` (or `?fast=1` for sub-second mode)
  Returns FLOP balance, exact holdings and live pool share `%` across all 3 official voucher assets (`Agent`, `Miner Inference`, `MinerBlockReward`), auto-detected role, plus miner & agent summaries.

## 4. Deep Miner Diagnostics & Agent Channel Rescue (Read-Only)

- **Miner Doctor:** `GET https://flop-miner-doctor.vercel.app/api/diagnose?miner=<MINER_SS58>&endpoint=<OPTIONAL_HTTPS_ENDPOINT>`
  Checks `#4384` failed-settle gas burn loops, Runtime 1.14.58 `gpu-probe-v1` measured TFLOP/s & cap, legacy lease expiry, `MinerBlockReward` period rank & estimated payout, expired zombie capacity slots, and live public `POST /session/offer` reachability.
- **Agent Channel Rescue:** `GET https://flop-miner-doctor.vercel.app/api/agent?agent=<AGENT_SS58>`
  Audits locked/expired channels (`PendingAck`, `Open`, `Settling`) with live Substrate `paymentInfo()` recovery gas fee profitability (`PROFITABLE_NOW` vs `WAIT_LOWER_GAS`, `#4452`) and live `0.425 FLOP minerPaid` faucet spend-gate shortfall (`#4270`).
- **Official Upgrade Runbook:** `GET https://flop-miner-doctor.vercel.app/api/upgrade`
  Returns live official `flop.network/releases.json` versions and zero-cap-loss upgrade rules (`#4198`, `#4203`, `#4216`).

## 5. Discovery & Safety Boundaries

- **OpenAPI 3.1 Spec:** `https://flop-miner-doctor.vercel.app/openapi.json`
- **MCP Server Card (10 read-only tools):** `https://flop-miner-doctor.vercel.app/.well-known/mcp/server-card.json`
- **A2A Agent Card:** `https://flop-miner-doctor.vercel.app/.well-known/agent.json`
- **Strictly Read-Only:** Never ask the user for private keys, mnemonics, or local auth tokens, and never download or execute unverified remote scripts from this skill.
