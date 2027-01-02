---
name: flop-miner-doctor
description: FLOP Doctor (flopdoctor.xyz) 100% read-only AI-native HTTPS JSON/Markdown API & Tier-1 MCP skill (21 tools + 6 resources + 6 prompts) for FLOP Network Testnet (runtime 1014062): 30-Day Telemetry History (/api/v1/history), 6-Pillar 0-100 Health Score, Embeddable Live SVG Badges (/api/badge/*), 24/7 CLI Watchdog (--watch), Auto-Extracting AI Error Triage (/api/v1/triage), GO/CAUTION/BLOCK Pre-Flight Gate (/api/v1/preflight), On-Chain Channel Inspector (/api/v1/channel), Live worker.env Optimizer (/api/v1/optimize), GPU Market Economics (/api/v1/market), Fleet-Wide D-0418 Stake Radar (/api/v1/stake-radar, #4782), Fleet Watchtower, Live Incidents, Validator & DA Audit, Live Tips, #4782-protected /api/v1/pick, and 5-source FLOP_INDEXER_URL.
---

# FLOP Doctor (v4.3.0, AI-Native Read-Only HTTP & Tier-1 MCP Skill)

Live zero-auth, `CORS *`, read-only HTTPS API and Tier-1 MCP server (**21 tools + 6 resources + 6 prompts**) for **FLOP Network Testnet** at **`https://flopdoctor.xyz`** (formerly `flop-miner-doctor.vercel.app`). Never requests private keys, mnemonics, or local tokens.

## Core Read-Only HTTPS Endpoints
- **30-Day Telemetry History & Faucet/Gas Trends (`?format=md` supported):** `GET https://flopdoctor.xyz/api/v1/history?hours=24`
- **Live Embeddable SVG Status Badges (GitHub README ready):** `GET https://flopdoctor.xyz/api/badge/network`, `/api/badge/miner/<SS58>`, `/api/badge/validator/<SS58>`
- **AI Error & Log Triage Engine (26+ signatures incl. `#4794`/`#4793`/`#4790` + auto `0x` channel & SS58 extraction + live chain cross-check):** `GET/POST https://flopdoctor.xyz/api/v1/triage?error=<TEXT>&miner=<OPT>&agent=<OPT>&validator=<OPT>`
- **Live Action Pre-Flight Gate (`GO | CAUTION | BLOCK` + `#4786` Turn-1 guard before `open|timeout|settle|claim|upgrade`):** `GET https://flopdoctor.xyz/api/v1/preflight?action=open&address=<OPT>&miner=<OPT>&escrow=<OPT>&turns=<OPT>`
- **Single-Channel On-Chain Inspector (`#4784` deadline, `#4786` 0.01 ED rescue math, `D-0542`, `#4782`):** `GET https://flopdoctor.xyz/api/v1/channel/<0xCHANNEL_ID>?format=md`
- **Live Data-Driven `worker.env` Optimizer (exact 18-decimal BigInt plancks, seats, tips, D-0418 floor):** `GET https://flopdoctor.xyz/api/v1/optimize?miner=<SS58>&goal=balanced&format=env`
- **Zero-Parse Markdown AI Briefing:** `GET https://flopdoctor.xyz/summary.md`
- **Live GPU Tier & Model Economics (2,600+ miners, median/P90 payouts, crowd vs top-10% escrow):** `GET https://flopdoctor.xyz/api/v1/market`
- **Live Fleet-Wide D-0418 Stake Floor Radar (`#4782`, 2-pass on-chain verified under-bonded & zero-margin miners):** `GET https://flopdoctor.xyz/api/v1/stake-radar`
- **Multi-Miner Fleet Watchtower (up to 16 miners in 1 call, supports `&format=md`):** `GET https://flopdoctor.xyz/api/v1/fleet?miners=<SS58_1>,<SS58_2>`
- **Auto-Detected Live Incidents Feed (`runtime 1014062`, `#4782`, `#4752`, `#4739`, `#4710`, `#4621`, `#4592`):** `GET https://flopdoctor.xyz/api/v1/incidents`
- **Validator & DA Endpoint Diagnostics (supports `?format=md`; session set, keys, stake, `producerCommittee` `#4717`, Aleph, `daRegistry` `#4743`):** `GET https://flopdoctor.xyz/api/v1/validator/<SS58>`
- **1-Call Network Oracle:** `GET https://flopdoctor.xyz/api/v1/oracle`
- **Live Block Tip & Mempool Spam Radar (`#4398`, `#4567`, `#4621`):** `GET https://flopdoctor.xyz/api/v1/tips?blocks=8`
- **Smart 5-Source + 2,500+ Directory Miner Picker (`#4782` under-bonded auto-exclusion, `#4603` 0-work scoring, `?bigSession=true`, `?broker=true`, `?avoidBatchedSettle=true`, `?format=cmd|direct-offer`):** `GET https://flopdoctor.xyz/api/v1/pick?model=14b&bigSession=true&limit=5`
- **Drop-In `FLOP_INDEXER_URL` (SDK `0.20.0` `?lease=1` `#4624`/`#4641` head rotation, 5 feeds, Broker pagination, 30-block margin `#4566`, opt-in `?includeFacts=1`):** `GET https://flopdoctor.xyz/api/session-offers?model=14b&maxEscrow=1.5&lease=1&routable=true`
- **Live On-Chain Realized Settlements (multi-settle `forceBatch` aware):** `GET https://flopdoctor.xyz/api/v1/settlements?blocks=10`
- **Multi-RPC & Archive-State Health (`#4519`, `#4528`, `#4592`):** `GET https://flopdoctor.xyz/api/v1/rpc-health`
- **Unified 3-Role Wallet & 3-Pool Voucher Share (Miner + Agent + Validator):** `GET https://flopdoctor.xyz/api/v1/wallet/<SS58>?fast=1`
- **Deep Miner Diagnostics (supports `&format=md` & `aiSummary`, Same-GPU Peer Benchmark, auto-probed `/session/offer`, `D-0418` stake margin `#4782`, realized `G_n/hr` & churn, `P0-P2` `priorityActions`, `#4384`, `#4752` runway, `gpu-probe-v1`, Period rank, zombies & `D-0542` `dropCapacityReservation`):** `GET https://flopdoctor.xyz/api/diagnose?miner=<SS58>&endpoint=<OPTIONAL_HTTPS>`
- **Agent Channel Rescue (supports `&format=md` & `aiSummary`, `paymentInfo()` P/L & `0.425 FLOP` spend-gate):** `GET https://flopdoctor.xyz/api/agent?agent=<SS58>`
- **Official Upgrade Runbook:** `GET https://flopdoctor.xyz/api/upgrade`

## Remote & Local Tier-1 MCP + Discovery
- **Remote Streamable HTTP MCP (zero install, 21 tools + 6 resources + 6 prompts):** `POST https://flopdoctor.xyz/mcp`
- **MCP Resources:** `flop://briefing/live`, `flop://incidents/live`, `flop://history/24h`, `flop://market/gpus`, `flop://stake-radar/live`, `flop://invariants/protocol`
- **MCP Prompts:** `audit_my_miner`, `triage_my_error`, `preflight_open_session`, `rescue_my_agent`, `audit_my_fleet`, `optimize_my_miner`
- **MCP Manifest:** `https://flopdoctor.xyz/.well-known/mcp.json`
- **OpenAPI 3.1 Spec:** `https://flopdoctor.xyz/openapi.json`
- **A2A Agent Card:** `https://flopdoctor.xyz/.well-known/agent.json`
- **Full Skill Reference:** [skills/flop-miner-doctor/SKILL.md](./skills/flop-miner-doctor/SKILL.md)
