---
name: flop-miner-doctor
description: 100% read-only HTTPS JSON API & MCP skill for FLOP Network Testnet: 1-call Network Oracle (gas, #4401 tip, faucet/sponsor queue, 3-pool voucher supplies), drop-in FLOP_INDEXER_URL meta-aggregator, smart /api/v1/pick miner router with Decision #1 no-refund math, live on-chain realized settlements scanner, multi-RPC consensus health, unified wallet lookup, and read-only miner & agent diagnostics. Never accesses local keys, tokens, or shell scripts.
---

# flop-miner-doctor Skill (v3.0.0 — 100% Read-Only HTTP & MCP)

Read-only HTTPS JSON API & MCP reference for **FLOP Network Testnet** (`https://flop-miner-doctor.vercel.app`, `CORS *`, OpenAPI 3.1 at `/openapi.json`, zero keys or local script execution).

- **1-Call Network Oracle:** `GET /api/v1/oracle` (head, gas, `#4401` tip, faucet/sponsor queue, 3-pool voucher supplies, Period pool, fastest RPC, Decision #1 invariants)
- **Smart Miner Picker:** `GET /api/v1/pick?model=14b&maxFlop=2.5&minTurns=8&limit=5` (merges `flopmesh` + `chaindeai` + `gridnode`, solves `#4525`)
- **Drop-In `FLOP_INDEXER_URL`:** `GET /api/session-offers` (`FLOP_INDEXER_URL=https://flop-miner-doctor.vercel.app`)
- **Live On-Chain Realized Settlements:** `GET /api/v1/settlements?blocks=10` (realized `Vouchers/FLOP`, zero-refund Decision #1 verification, burn flags)
- **Multi-RPC Consensus Health:** `GET /api/v1/rpc-health` (`#4519`, `#4528` returning `fastestHttp` & `fastestWss`)
- **Unified Wallet Inspector:** `GET /api/v1/wallet/<SS58>?fast=0` (balance + live share `%` across Agent / Miner Inference / BlockReward pools)
- **Deep Miner Diagnostics:** `GET /api/diagnose?miner=<SS58>&endpoint=<OPTIONAL_HTTPS>` (`#4384` burn, `gpu-probe-v1`, Period rank, zombie slots)
- **Agent Channel Rescue:** `GET /api/agent?agent=<SS58>` (`paymentInfo()` fee profitability & `0.425 FLOP` spend-gate)
- **Official Upgrade Runbook:** `GET /api/upgrade` (`releases.json` versions & zero-cap-loss rules)
