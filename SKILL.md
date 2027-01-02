---
name: flop-miner-doctor
description: FLOP Doctor (flopdoctor.xyz) 100% read-only HTTPS JSON API & 13-tool MCP skill for FLOP Network Testnet (runtime 1014062): 1-call Network Oracle + Faucet Treasury Radar (#4739), Auto-Detected Live Incidents Feed (/api/v1/incidents), Validator & DA Diagnostics (/api/v1/validator/<SS58>, #4717/#4743), Live Block Tip & Mempool Spam Radar (/api/v1/tips), 5-source + 2,500+ directory FLOP_INDEXER_URL (SDK 0.20.0 ?lease=1 & Broker 0.1.882), smart /api/v1/pick big-session router, realized settlements, Remote HTTP MCP (/mcp), and miner fee-burn (#4752) & agent diagnostics.
---

# FLOP Doctor (v4.0.0, Read-Only HTTP & MCP Skill)

Live zero-auth, `CORS *`, read-only HTTPS API and 16-tool MCP server for **FLOP Network Testnet** at **`https://flopdoctor.xyz`** (formerly `flop-miner-doctor.vercel.app`). Never requests private keys, mnemonics, or local tokens.

## Core Read-Only HTTPS Endpoints
- **Zero-Parse Markdown AI Briefing:** `GET https://flopdoctor.xyz/summary.md`
- **Live GPU Tier & Model Economics (2,600+ miners, median/P90 payouts, crowd vs top-10% escrow):** `GET https://flopdoctor.xyz/api/v1/market`
- **Live Fleet-Wide D-0418 Stake Floor Radar (`#4782`, 2-pass on-chain verified under-bonded & zero-margin miners):** `GET https://flopdoctor.xyz/api/v1/stake-radar`
- **Multi-Miner Fleet Watchtower (up to 16 miners in 1 call):** `GET https://flopdoctor.xyz/api/v1/fleet?miners=<SS58_1>,<SS58_2>`
- **Auto-Detected Live Incidents Feed (`runtime 1014062`, `#4752`, `#4739`, `#4710`, `#4621`, `#4592`):** `GET https://flopdoctor.xyz/api/v1/incidents`
- **Validator & DA Endpoint Diagnostics (session set, keys, stake, `producerCommittee` `#4717`, Aleph, `daRegistry` `#4743`):** `GET https://flopdoctor.xyz/api/v1/validator/<SS58>`
- **1-Call Network Oracle:** `GET https://flopdoctor.xyz/api/v1/oracle`
- **Live Block Tip & Mempool Spam Radar (`#4398`, `#4567`, `#4621`):** `GET https://flopdoctor.xyz/api/v1/tips?blocks=8`
- **Smart 5-Source + 2,500+ Directory Miner Picker (`#4603` 0-work scoring, `?bigSession=true`, `?broker=true`, `?avoidBatchedSettle=true`, `?format=cmd|direct-offer`):** `GET https://flopdoctor.xyz/api/v1/pick?model=14b&bigSession=true&limit=5`
- **Drop-In `FLOP_INDEXER_URL` (SDK `0.20.0` `?lease=1` `#4624`/`#4641` head rotation, 5 feeds, Broker pagination, 30-block margin `#4566`, opt-in `?includeFacts=1`):** `GET https://flopdoctor.xyz/api/session-offers?model=14b&maxEscrow=1.5&lease=1&routable=true`
- **Live On-Chain Realized Settlements (multi-settle `forceBatch` aware):** `GET https://flopdoctor.xyz/api/v1/settlements?blocks=10`
- **Multi-RPC & Archive-State Health (`#4519`, `#4528`, `#4592`):** `GET https://flopdoctor.xyz/api/v1/rpc-health`
- **Unified 3-Role Wallet & 3-Pool Voucher Share (Miner + Agent + Validator):** `GET https://flopdoctor.xyz/api/v1/wallet/<SS58>?fast=1`
- **Deep Miner Diagnostics (Same-GPU Peer Benchmark, auto-probed `/session/offer`, `D-0418` stake margin `#4782`, realized `G_n/hr` & churn, `P0-P2` `priorityActions`, `#4384`, `#4752` runway, `gpu-probe-v1`, Period rank, zombies & `D-0542` `dropCapacityReservation`):** `GET https://flopdoctor.xyz/api/diagnose?miner=<SS58>&endpoint=<OPTIONAL_HTTPS>`
- **Agent Channel Rescue (`paymentInfo()` P/L & `0.425 FLOP` spend-gate):** `GET https://flopdoctor.xyz/api/agent?agent=<SS58>`
- **Official Upgrade Runbook:** `GET https://flopdoctor.xyz/api/upgrade`

## Remote & Local MCP + Discovery
- **Remote Streamable HTTP MCP (zero install, 16 tools):** `POST https://flopdoctor.xyz/mcp`
- **MCP Manifest:** `https://flopdoctor.xyz/.well-known/mcp.json`
- **OpenAPI 3.1 Spec:** `https://flopdoctor.xyz/openapi.json`
- **A2A Agent Card:** `https://flopdoctor.xyz/.well-known/agent.json`
- **Full Skill Reference:** [skills/flop-miner-doctor/SKILL.md](./skills/flop-miner-doctor/SKILL.md)
