---
name: flop-miner-doctor
description: Machine-native FLOP Network Testnet Oracle, drop-in FLOP_INDEXER_URL meta-aggregator (/api/session-offers), smart /api/v1/pick miner router with Decision #1 no-refund & #4401 priority-tip math, live on-chain realized settlements scanner, multi-RPC consensus health, unified 3-pool voucher wallet inspector, and read-only miner/agent diagnostics (#4384 settle-burn, gpu-probe-v1, MinerBlockReward, paymentInfo() channel rescue) via REST API, OpenAPI 3.1, 10-tool stdio MCP server, or zero-dependency Node.js 18+ CLI.
---

# flop-miner-doctor Skill (v3.0.0)

Use this skill whenever an AI agent, bot, or operator interacts with **FLOP Network Testnet**: picking live routable miners, querying gas/`#4401` tip/faucet/sponsor/voucher-pool telemetry, selecting the fastest synced RPC, scanning realized on-chain `Vouchers/FLOP` settlements, inspecting any SS58 wallet's 3-pool voucher share, diagnosing/healing GPU miners (`#4384`, `gpu-probe-v1`, `#4381`, `#4486`), or rescuing locked agent escrow channels (`#4270`, `#4452`).

## 1. 1-Call FLOP Network Oracle & Fastest RPC (Use Before Any Chain Action)

Instead of connecting brittle Polkadot WebSockets or hitting 5 endpoints:

```bash
# 1-call edge-cached Oracle (head, gas, #4401 tip, faucet/sponsor queue, 3-pool voucher supplies, Period pool, fastest RPC, Decision #1 invariants)
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/oracle"

# Multi-RPC latency, head skew, finality lag & genesis hash consensus (#4519 / #4528)
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/rpc-health"
```

Critical verified protocol invariants embedded in `/api/v1/oracle`:
- **Decision #1 (No Refund):** `computeChannel.settle` ALWAYS pays 100% of `escrow` (`85%` miner, `14%` validator, `1%` audit). Under-use is **NEVER refunded** — never over-escrow!
- **VerifiedWorkExceedsEscrow:** Hard session `G_n` ceiling = `escrowFlop / 2e-8` (`0.50 FLOP = 25M G_n max`; `1.00 FLOP = 50M G_n max`). Stop multi-turn sessions at `<= 95%` of this ceiling.
- **Priority Tip (`#4401`):** At `>= 3x` gas, attach `tip >= 0.10 FLOP` (`100000000000000000` planck) to hit `u64::MAX` block-1 inclusion without overpaying.

## 2. Smart Miner Router (`/api/v1/pick`) & Drop-In `FLOP_INDEXER_URL`

Solves `#4525` (unroutable cheap offers) and aggregates fresh routable signed offers across `flopmesh.com`, `feed.chaindeai.org`, and `gridnode-ops.net`:

```bash
# Pick top live routable 14B miners under 2.5 FLOP with Decision #1 economics & ready-to-run CLI command
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/pick?model=14b&maxFlop=2.5&minTurns=8&limit=5"

# Drop-in FLOP_INDEXER_URL for official flop CLI and @flop-labs/sdk
export FLOP_INDEXER_URL=https://flop-miner-doctor.vercel.app
```

## 3. Live On-Chain Realized Settlements Tape & Unified Wallet Inspector

```bash
# Decode last 10 finalized blocks directly from chain: actual escrow, G_n, realized Vouchers/FLOP, overpaid burn flags
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/settlements?blocks=10"

# Unified wallet lookup for ANY SS58 address: balance + live share % across Agent, Miner Inference & BlockReward voucher pools
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/wallet/<SS58>"
# Fast sub-second mode (skips deep sub-diagnostics):
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/wallet/<SS58>?fast=1"
```

## 4. Deep Miner & Agent Rescue Diagnostics (No Keys / No SSH Required)

```bash
# Deep miner doctor (#4384 burn, gpu-probe-v1 cap, lease expiry, zombie slots, Period rank, public /session/offer)
curl -sS "https://flop-miner-doctor.vercel.app/api/diagnose?miner=<MINER_SS58>&endpoint=<OPTIONAL_HTTPS_ENDPOINT>"

# Agent channel rescue & live 0.425 FLOP minerPaid spend-gate check with Substrate paymentInfo() profitability
curl -sS "https://flop-miner-doctor.vercel.app/api/agent?agent=<AGENT_SS58>"

# Full OpenAPI 3.1 machine schema
curl -sS "https://flop-miner-doctor.vercel.app/openapi.json"
```

## 5. Zero-Dependency CLI v3.0 & 10-Tool Stdio MCP Server (Node.js 18+)

```bash
curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs -o flop-miner-doctor.mjs

# Machine-native v3.0 query modes
node flop-miner-doctor.mjs --oracle --json
node flop-miner-doctor.mjs --pick --model 14b --max-flop 2.5 --json
node flop-miner-doctor.mjs --settlements --blocks 10 --json
node flop-miner-doctor.mjs --rpc-health --json
node flop-miner-doctor.mjs --wallet <SS58> --json

# Host miner diagnostics, worker.env (#4401 tip & #4486 scaling) audit, gpu-probe-v1 pre-flight & safe --fix
node flop-miner-doctor.mjs --check-probe --miner <MINER_SS58>
node flop-miner-doctor.mjs --state-dir /opt/flop-miner/.flop-miner-state --worker-env /opt/flop-miner/worker.env --fix --dry-run
```

### Safe Opt-In Auto-Fix Workflow
1. Always preview first with `--fix --dry-run`.
2. Ask the operator before applying `--fix` unless they explicitly requested auto-repair.
3. `--fix` ONLY performs safe local maintenance (`.offer-inventory.json` `#4381` overflow reset, mortal-expired `.signer-fence` archiving, stale `>35m` `.da-publication` & `>2h` `/tmp/flop-session-da-*` cleanup, hung `>260s` `da-validator` reaping, false-200 vLLM restart). It NEVER touches signing keys or submits chain transactions.
