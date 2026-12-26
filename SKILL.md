---
name: flop-miner-doctor
description: Machine-native FLOP Network Testnet Oracle, drop-in FLOP_INDEXER_URL meta-aggregator (/api/session-offers), smart /api/v1/pick miner router with Decision #1 no-refund & #4401 priority-tip math, live on-chain realized settlements scanner, multi-RPC consensus health, unified 3-pool voucher wallet inspector, and read-only miner/agent diagnostics (#4384 settle-burn, gpu-probe-v1, MinerBlockReward, paymentInfo() channel rescue) via REST API, OpenAPI 3.1, 10-tool stdio MCP server, or zero-dependency Node.js 18+ CLI.
---

# flop-miner-doctor Skill (v3.0.0)

Use this skill whenever an AI agent, bot, or operator interacts with **FLOP Network Testnet**: picking live routable miners, querying gas/`#4401` tip/faucet/sponsor/voucher-pool telemetry, selecting the fastest synced RPC, scanning realized on-chain `Vouchers/FLOP` settlements, inspecting any SS58 wallet's 3-pool voucher share, diagnosing/healing GPU miners (`#4384`, `gpu-probe-v1`, `#4381`, `#4486`), or rescuing locked agent escrow channels (`#4270`, `#4452`).

## 1. 1-Call FLOP Network Oracle & Fastest RPC (Use Before Any Chain Action)

```bash
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/oracle"
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/rpc-health"
```

## 2. Smart Miner Router (`/api/v1/pick`) & Drop-In `FLOP_INDEXER_URL`

```bash
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/pick?model=14b&maxFlop=2.5&minTurns=8&limit=5"
export FLOP_INDEXER_URL=https://flop-miner-doctor.vercel.app
```

## 3. Live On-Chain Realized Settlements Tape & Unified Wallet Inspector

```bash
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/settlements?blocks=10"
curl -sS "https://flop-miner-doctor.vercel.app/api/v1/wallet/<SS58>"
```

## 4. Deep Miner & Agent Diagnostics + OpenAPI 3.1

```bash
curl -sS "https://flop-miner-doctor.vercel.app/api/diagnose?miner=<MINER_SS58>&endpoint=<OPTIONAL_HTTPS>"
curl -sS "https://flop-miner-doctor.vercel.app/api/agent?agent=<AGENT_SS58>"
curl -sS "https://flop-miner-doctor.vercel.app/openapi.json"
```

## 5. Zero-Dependency CLI v3.0 & 10-Tool Stdio MCP Server (Node.js 18+)

```bash
node cli/flop-miner-doctor.mjs --oracle --json
node cli/flop-miner-doctor.mjs --pick --model 14b --max-flop 2.5 --json
node cli/flop-miner-doctor.mjs --settlements --json
node cli/flop-miner-doctor.mjs --rpc-health --json
node cli/flop-miner-doctor.mjs --wallet <SS58> --json
node mcp/server.mjs
```
