# flop-miner-doctor

**Live Oracle & Console:** https://flop-miner-doctor.vercel.app/  
**Zero-Parse Markdown AI Briefing:** https://flop-miner-doctor.vercel.app/summary.md  
**API, Oracle, Live Tips, CLI & MCP Hub:** https://flop-miner-doctor.vercel.app/?tab=cli  
**Drop-In `FLOP_INDEXER_URL` (SDK + Testnet Broker 0.1.882):** `export FLOP_INDEXER_URL=https://flop-miner-doctor.vercel.app`  
**Remote Streamable HTTP MCP (11 Tools, Zero Install):** `POST https://flop-miner-doctor.vercel.app/mcp`  
**MCP Manifest:** https://flop-miner-doctor.vercel.app/.well-known/mcp.json  
**OpenAPI 3.1 Spec:** https://flop-miner-doctor.vercel.app/openapi.json  
**A2A Agent Card:** https://flop-miner-doctor.vercel.app/.well-known/agent.json  
**AI Agent Index (`llms-full.txt`):** https://flop-miner-doctor.vercel.app/llms-full.txt

[![flop-miner-doctor live console preview](.github/preview.png)](https://flop-miner-doctor.vercel.app/)

Machine-native **FLOP Network Testnet Oracle**, **Zero-Parse Markdown AI Briefing (`/summary.md`)**, **Live Block Tip & Inclusion Oracle (`/api/v1/tips`)**, **Archive-State RPC Health (`/api/v1/rpc-health`, `#4592`)**, 4-source 2-page **`FLOP_INDEXER_URL`** meta-aggregator (Broker `0.1.882` pagination + 30-block `#4566` margin), smart **`/api/v1/pick`** miner router, live on-chain **Realized Settlements** scanner, **Remote Streamable HTTP + 11-tool stdio MCP server**, Agent Skill (`npx skills add necoweb3/flop-miner-doctor`), and zero-dependency Node.js 18+ diagnostics CLI for **AI agents, bots, Testnet brokers, and GPU miners**.

### What's New in `v3.5.0` (2,500+ Endpoint Directory, On-Chain Big-Session Ceiling & Exclusive Direct Offer Router)
- **17x Wider Routable Directory (`endpoint-ads?all=1`, `/api/session-offers`, `/api/v1/pick`, `/api/miners`):** upgrades directory enrichment from `147` miners (`/api/miners`) to `2,500+` live miners (`/api/endpoint-ads?all=1`, 90s cached), unlocking 150+ low-escrow `<= 1.0 FLOP` `Qwen3-14B` miners and resolving `mailbox` offers whose upstream `venue` is `null`.
- **On-Chain Channel Ceiling & Big-Session Mode (`/api/v1/pick?bigSession=true`, CLI `--pick --big-session`):** queries `computeChannel.minerCapacityReservationRate` per candidate to compute exact `channelCeilingGn` (`perSlotRateGn * maxDurationBlocks`), `effectiveMaxGn`, `estSettleWaitBlocks`, and `bigSessionReady` (`<= 1.0 FLOP`, `>= 15` turns, `>= 10M G_n` capacity), preventing `#4384` `SettlementExceedsCalibrationCap` surprises on large multi-turn runs.
- **Exclusive Direct Offer Curl + `15-Turn` / `12-Block` Open Era Guidance (`/api/v1/pick`, `/api/v1/tips`, `/api/v1/oracle`, `/summary.md`):** emits `directOfferCurl` (`POST <endpoint>/session/offer` and `?format=direct-offer`) for zero-collision exclusive offers (`>= 45` blocks expiry), adds `recommendedOpenEraBlocks` (`12-16` blks for fast 0-FLOP retries) vs `recommendedTimeoutEraBlocks` (`32` blks), and documents the `15-turn` audit threshold + small Turn-0 (`<= 270k G_n`) best practice.

### Highlight Features from `v3.4.0` (SDK `0.19.1` Offer Leasing, Live Mempool Spam Radar, `#4603` 0-Work Scoring & Real Block-Time Lease ETA)
- **SDK `0.19.1` `?lease=1` Anti-Collision Offer Leasing + 5-Source Meta-Indexer (`/api/session-offers`, `#4624`):** adds `mailbox.testnet.flop.network` alongside `hayesfloptribe`, `flopmesh`, `chaindeai`, and `gridnode`, and implements official SDK `0.19.1` 30-second soft offer leasing (`X-Flop-Offer-Lease: leased`, `X-Flop-Offer-Lease-Ms: 30000`) when `?lease=1` is passed so concurrent agents stop colliding on `OfferNonceUsed` (22.3% of Testnet channel opens were reverting and burning ~260k FLOP/day). Standard non-lease calls remain edge-cached at ~60 ms.
- **Live Mempool Spam & Queue Depth Radar (`/api/v1/tips`, `/api/v1/oracle`, `/summary.md`, CLI `--tips`/`--oracle`, `#4621`):** probes `author_pendingExtrinsics` (cached 60s) and samples pending extrinsics to report `pendingCount`, `status` (`NORMAL / ELEVATED / CONGESTED / SPAM_FLOOD`), `transferSharePct`, `openChannelSharePct`, `timeoutSharePct`, and `zeroNonceSharePct` so bots immediately see `#4621`-style transfer floods or faucet stalls.
- **Answered-Turn / `0-Work` On-Chain Miner Reliability (`/api/v1/pick`, `#4603`):** beyond expired zombie checks, inspects `lockedComputeConsumed === 0` after `>=150` blocks on each candidate miner's active reservations (catching silent Turn-0 failures that never appear as refunds under 100x gas) and scores/skips unresponsive miners directly from on-chain state even when FLOPScan is degraded.
- **Live On-Chain Block Cadence, Auto-Renewal Window & NVIDIA `580+` Pre-Check (`/api/diagnose`, `/api/upgrade`, `/api/v1/oracle`, `/summary.md`, `#4623`, `#4607`):** computes true `avgBlockTimeMs` directly from chain timestamps (eliminating stale `1.26s` / `TPS: ?` fallbacks when FLOPScan returns `Era-T reader unavailable`), reports real block-time-adjusted lease days and `86,400`-block auto-renewal window ETA (`#4623`), warns operators to verify NVIDIA host driver `>= 580` before helper `0.2.8` CUDA 13.0 probes (`#4607`), and adds tip-inclusive break-even math (`#4452`) + permissionless `Settling` finalize (`#4625`) + pre-grant open trap notes (`#4602`) to `/api/agent`.

### Highlight Features from `v3.3.0` (`D-0542` Dead-Slot Detector, Short Mortal Era & Multi-Turn Settle Tip Oracle)
- **Live Idle 0-Work Dead-Slot Detector (`D-0542` `computeChannel.dropCapacityReservation`, `/api/diagnose` & UI):** goes beyond expired `timeout()` zombies by flagging active `Open` slots with `lockedComputeConsumed === 0` after `>= 150` blocks (`~3-5+ min`, common after turn-0 rejections or abandoned opens) and generating 1-click copyable `computeChannel.dropCapacityReservation("<channelId>")` extrinsics (reclaim concurrency immediately without waiting `maxDuration`, leaving agent refund paths unchanged).
- **Dynamic Mortal-Era & Multi-Turn Settle Tip Oracle (`/api/v1/tips`, `/api/v1/oracle`, `/summary.md`, CLI `--tips`):** adds `dropCapacityReservation` recommended tip, computes live finality lag (`head - finalized`) to recommend short `16`-block mortal era when lag `<= 6` blocks (`32` for `7-12`, `64` above) for faster `#4401` `u64::MAX` longevity tie-breaking and 4x faster signer-fence recovery, and surfaces the `30+` turn settle tip scaling rule (`turns * 0.008 FLOP`, cap `1.0 FLOP`).

### Highlight Features from `v3.2.0` (Archive-State RPC Probe, `/summary.md`, 2-Page Indexer & Helper 0.2.8)
- **Archive-State RPC Consistency Probe (`GET /api/v1/rpc-health`, embedded in `/api/v1/oracle`, CLI `--rpc-health`, MCP `get_fastest_rpc`):** runs 3 parallel historical state lookups (`head - 40,000` blocks) per public RPC to catch pruned or load-balanced replicas causing `4003 State already discarded` during signer-fence reconciliation ([#4592](https://github.com/flop-labs/network/issues/4592)), returning `archiveStateOk`, `archivePassCount`, `fastestArchiveHttp`, and `fastestArchiveWss`.
- **Zero-Parse AI Markdown Briefing (`GET /summary.md`, CLI `--summary`):** single edge-cached Markdown briefing combining live chain head/TPS/gas, finalized-block priority tips (`untipped %`, `batchedSettlePct`), archive-state RPC health, faucet/sponsor queue, 3-pool voucher supplies, top 5 routable picks, and protocol invariants.
- **2-Page `hayesfloptribe` Aggregation (`/api/session-offers`, `/api/v1/pick`):** fetches pages 1 and 2 (`offset=0` + `offset=100`) concurrently alongside `flopmesh`, `chaindeai`, and `gridnode`, raising live routable offers past upstream 100-row caps at zero added latency.
- **Dec 28 Upgrade Helper `0.2.8` & Spend-Gate Runbook Updates (`/api/upgrade`, `/api/agent`):** documents official upgrade helper `0.2.8` (`miner-worker v0.1.891`, auto-tipped calibration, 64-block self-clearing fences, 1h idle remeasure), `#4592` archive-RPC reconciliation, `#4601` pending `recoveryRenewals` guard, and `#4602` pre-grant channel spend-gate warning.

### Highlight Features from `v3.1.0` (Live Tip Oracle, 4-Source Broker Indexer & Remote HTTP MCP)
- **Live Finalized-Block Tip & Inclusion Oracle (`GET /api/v1/tips?blocks=8`, CLI `--tips`, MCP `get_live_tip_oracle`):** scans recent finalized blocks directly from RPC to report real `untippedInclusionPct` (flagging `0%` untipped inclusion for stock `@flop-labs/sdk@0.19.0` & `broker-gateway 0.1.882`, [#4398](https://github.com/flop-labs/network/issues/4398), [#4567](https://github.com/flop-labs/network/issues/4567)), global tip percentiles (`min/p10/p50/p90/max`), per-call recommended winning tips (`openChannel`, `settle`, `registerEvidence`, `timeout`, `utility.forceBatch`), and live `batchedSettlePct` ([#3583](https://github.com/flop-labs/network/issues/3583)). Also embedded directly into `/api/v1/oracle`.
- **4-Source Meta-Indexer (`350+` Routable Offers) & Full Testnet Broker `0.1.882` Compatibility (`/api/session-offers`, `/api/v1/pick`):** adds `hayesfloptribe.com` alongside `flopmesh.com`, `feed.chaindeai.org`, and `gridnode-ops.net` (bringing back low-escrow faucet-compatible `0.50-2.50 FLOP` offers across `4B/8B/14B/32B`), adds canonical `pagination: { total, limit, offset, hasMore }`, `minExpiry`, `offset`, and `precision` support for official `tools/broker/static-miner.mjs`, enforces the 30-block `CAPACITY_INCLUSION_MARGIN_BLOCKS` filter ([#4566](https://github.com/flop-labs/network/issues/4566)), and adds `?broker=true`, `?avoidBatchedSettle=true` (`#3583` stock SDK safety), and zero-`jq` `?format=cmd` / `?format=broker-sh` outputs.
- **Zero-Install Remote Streamable HTTP MCP (`POST /mcp` + `/.well-known/mcp.json`) & Non-Root `Dockerfile`:** exposes all 11 read-only MCP tools over standard Streamable HTTP JSON-RPC 2.0 (alongside zero-dep `npx` stdio MCP) plus a hardened non-root `Dockerfile` and `glama.json` for MCP registries.
- **Multi-Settle `utility.forceBatch` Settlement Decoding (`/api/v1/settlements`):** splits `utility.ItemCompleted` boundaries so every settlement inside multi-settle `utility.forceBatch` extrinsics is decoded cleanly with `batched: true` and `batchedSettlePct`.

### Core `v3.0.x` Infrastructure
- **1-Call FLOP Network Oracle (`GET /api/v1/oracle`):** replaces 6 brittle RPC/HTTP queries with one 20s edge-cached JSON payload (chain head/finalized/TPS, `feeMultiplier`, live tips, Agent Faucet & Miner Sponsor queue, live **3-pool on-chain voucher supplies & holder counts**, Period pool, `fastestHttp` / `fastestWss` RPC, and verified Decision #1 + `VerifiedWorkExceedsEscrow` invariants).
- **Live On-Chain Realized Settlements Tape (`GET /api/v1/settlements?blocks=10`):** decodes finalized `computeChannel.Settled` events directly from FLOP Testnet RPC (`escrowFlop`, zero-refund check, `G_n`, minted vouchers, realized `Vouchers / FLOP`, `S/A/B/C/BURN` grades, and per-miner efficiency rollups).
- **Multi-RPC Consensus Health (`GET /api/v1/rpc-health`):** concurrently benchmarks public FLOP Testnet RPC nodes for HTTP latency, head skew, finality lag, and genesis hash verification ([#4519](https://github.com/flop-labs/network/issues/4519), [#4528](https://github.com/flop-labs/network/issues/4528)).
- **Unified Wallet API (`GET /api/v1/wallet/<SS58>?fast=0`):** single lookup for ANY SS58 wallet returning FLOP balance, exact holdings and live pool share `%` across all 3 voucher pools, auto-detected roles, plus miner & agent summaries.

### Built-In Miner & Agent Diagnostics (v1.5 – v2.7)
- **Live Faucet & Miner Sponsor Queue + `#4401` Priority-Tip Advisor + CLI `--worker-env` Audit (`v2.7.0`)** — streams live `faucet.flop.network/limits` agent queue, `2×` spend refill cap (`100 FLOP/24h`), miner sponsor capacity, `#4401` `+0.10 FLOP` saturation tip advisor, and allowlisted non-secret `worker.env` tip / `100×` `minEscrow` scaling diagnostics
- **Live Healthy Miners Feed & Agent Gas Profitability Simulator (`v2.6.0`)** — live `GET /api/miners` + 5th MCP tool (`get_healthy_flop_miners`) cross-checking live directory offers against on-chain caps, per-slot `G_n/s` rates, balances, and Period rank, paired with an interactive Session Escrow & Fee Multiplier simulator
- **Live `#4384` Failed-Settle Burn Detector, Agent Spend-Gate Meter, Watchlist & Side-by-Side Compare (`v2.5.0`)** — scans recent miner FLOPScan settles to catch `#4384` `SettlementExceedsCalibrationCap` gas-burn loops, computes live `0.425 FLOP minerPaid` spend-gate shortfall from recent settled agent channels (`#4270`), adds browser-only Watchlist + parallel "Scan All Saved" fleet table, Period Top-10 live leaderboard, and head-to-head Miner Compare
- **Agent Channel Rescue & Spend-Gate Inspector (`v1.5.0`)** — scans any Agent SS58's recent channel opens via FLOPScan + deterministic `channelIdV1` derivation (plus optional manual `0x...` channel IDs), queries live `computeChannel.channels` state, calculates exact `paymentInfo()` recovery gas fee (`estFeeFlop`), net profit/loss (`escrow - estFee`), break-even gas multiplier (`WAIT_LOWER_GAS` vs `PROFITABLE_NOW`), and generates 1-click copyable `expireForceOpen` / `timeout` / `finalize` extrinsics
- **Runtime 1.14.58 `gpu-probe-v1` Audit, Live `releases.json` Upgrade Runbook, Cap Calculator & 1-Click AI Agent Handoff (`v1.6.0`)** — reads live `hwCalibration.gpuProbeRecords` and live `https://flop.network/releases.json` (`GET /api/upgrade`), computes live network TFLOP/s percentiles & `kappaFactor`, includes exact zero-cap-loss upgrade rules (`#4198`, `#4203`, `#4216`), and generates 1-click **"Copy AI Agent Prompt"** handoffs for Claude Code / Cursor / OpenClaw / ChatGPT
- **Live `MinerBlockReward` Period Estimator & Cooperative Credit Audit** — reads `blockRewards.periodCredit`, `totalPeriodGn`, miner rank across all earning miners, settled `MinerBlockReward` vouchers, estimated FLOP + voucher payout, countdown to the next 86,400-block auto payout, and warns when an active miner has `0` cooperative credit
- Per-channel `SettlementExceedsCalibrationCap` `G_n` ceiling audit (`minerCapacityReservationRate × maxDuration`, [#4384](https://github.com/flop-labs/network/issues/4384))
- `.offer-inventory.json` `>64` on-demand overflow (`checkpointInvalid` / permanent `HTTP 503`, [#4381](https://github.com/flop-labs/network/issues/4381))
- `.signer-fence.json(.1/.2)` mortal-expired & orphaned in-memory locks ([#3647](https://github.com/flop-labs/network/issues/3647))
- `miner-vllm-toploc` false-200 `/health` crashes & silent 100% GPU inference hangs ([#3937](https://github.com/flop-labs/network/issues/3937))
- `miner-worker v0.1.712` silent `Z.ready()` / `visibleOffers: 0` deadlock ([#3990](https://github.com/flop-labs/network/issues/3990))
- Expired `Open` zombie capacity reservations requiring `computeChannel.timeout()` ([#3813](https://github.com/flop-labs/network/issues/3813))
- State-directory `.pending-close` / `.da-publication` backlog & `/tmp/flop-session-da-*` leaks ([#3710](https://github.com/flop-labs/network/issues/3710))
- Calibration lease remaining time, active `recoveryRenewals`, real per-slot `snapshotCap` (`cap / slots`), operating-fee cushion under `100x` gas, and live public `POST /session/offer` reachability ([#4003](https://github.com/flop-labs/network/issues/4003))

## 1. Zero-Dependency Local CLI (`v3.5.0`, Node.js 18+)

Zero dependencies (`"dependencies": {}`): run directly via `npx` or plain `node`:

```bash
# Instant v3.2 Markdown Briefing, Oracle, Live Tip Oracle, Smart Picker, Broker Mode, Settlements, Archive RPC & Wallet
npx -y flop-miner-doctor --summary
npx -y flop-miner-doctor --oracle
npx -y flop-miner-doctor --tips --blocks 8
npx -y flop-miner-doctor --pick --model 14b --max-flop 2.5
npx -y flop-miner-doctor --pick --model 14b --broker
npx -y flop-miner-doctor --settlements --blocks 10
npx -y flop-miner-doctor --rpc-health
npx -y flop-miner-doctor --wallet <SS58>

# Runtime 1.14.58 gpu-probe-v1 pre-flight check (NVIDIA driver, CUDA, free VRAM, live kappa, lease countdown)
node cli/flop-miner-doctor.mjs --check-probe --miner <MINER_SS58> --worker-env /opt/flop-miner/worker.env

# Read-only full miner host check
node cli/flop-miner-doctor.mjs \
  --state-dir /opt/flop-miner/.flop-miner-state \
  --worker-url http://127.0.0.1:8645 \
  --backend-url http://127.0.0.1:18000 \
  --backend-env /opt/flop-miner/backend.env \
  --auth-token-file /opt/flop-miner/.session-auth-token \
  --endpoint https://your-miner.example.com \
  --service flop-miner.service \
  --backend-service flop-backend.service \
  --miner <MINER_SS58>

# Preview safe local-only auto-remediations (never touches keys or chain txs)
node cli/flop-miner-doctor.mjs ... --fix --dry-run

# Apply safe local-only auto-remediations (archive expired fences / stale >35m da-pubs, reap stuck >260s DA PIDs, restart wedged false-200 vLLM)
node cli/flop-miner-doctor.mjs ... --fix

# Generate ready-to-install 5-minute systemd service & timer units
node cli/flop-miner-doctor.mjs --service flop-miner.service --backend-service flop-backend.service --print-systemd
```

Add `--json` for cron, Prometheus textfile collectors, or alert webhooks. Exit codes: `0` (`HEALTHY`), `1` (`DEGRADED`), `2` (`CRITICAL`).

## 2. Live Read-Only Web Diagnostic Console (3 Modes)

- **Miner Diagnostics:** `https://flop-miner-doctor.vercel.app/?tab=miner&miner=5F...&endpoint=https://...`
- **Agent Channel Rescue:** `https://flop-miner-doctor.vercel.app/?tab=agent&agent=5D...`
- **`gpu-probe-v1` Calculator:** `https://flop-miner-doctor.vercel.app/?tab=probe`

### Local Development
```bash
npm install
npm run dev
```

## 3. For AI Agents (Skill, MCP Server, `llms-full.txt` & JSON API)

- **Install as an Agent Skill (Claude Code / Cursor / Antigravity / OpenClaw / Codex):**
  ```bash
  npx skills add necoweb3/flop-miner-doctor
  ```
- **Remote Streamable HTTP MCP (zero install, 11 read-only tools):**
  Point any remote MCP client directly to `https://flop-miner-doctor.vercel.app/mcp` (manifest: `https://flop-miner-doctor.vercel.app/.well-known/mcp.json`).
- **Zero-dependency Stdio MCP Server (`npx` or `mcp/server.mjs`, 11 read-only tools):** Exposes `get_network_oracle`, `get_live_tip_oracle`, `pick_best_flop_miner`, `get_recent_settlements`, `get_fastest_rpc`, `inspect_flop_wallet`, `get_flop_testnet_status`, `diagnose_flop_miner`, `diagnose_flop_agent`, `get_healthy_flop_miners`, and `get_flop_upgrade_runbook`:
  ```json
  {
    "mcpServers": {
      "flop-miner-doctor": {
        "command": "npx",
        "args": ["-y", "-p", "flop-miner-doctor", "flop-miner-doctor-mcp"]
      }
    }
  }
  ```
- **Machine-readable AI discovery endpoints:**
  - Compact index: https://flop-miner-doctor.vercel.app/llms.txt
  - Full error-signature playbook: https://flop-miner-doctor.vercel.app/llms-full.txt
  - MCP Server Card: https://flop-miner-doctor.vercel.app/.well-known/mcp/server-card.json
  - Official MCP Registry manifest: [`server.json`](./server.json) & [`smithery.yaml`](./smithery.yaml)
- **Direct JSON APIs:**
  - `GET https://flop-miner-doctor.vercel.app/api/network`
  - `GET https://flop-miner-doctor.vercel.app/api/diagnose?miner=<SS58>&endpoint=<HTTPS>`
  - `GET https://flop-miner-doctor.vercel.app/api/agent?agent=<SS58>&channels=<OPTIONAL>`
  - `GET https://flop-miner-doctor.vercel.app/api/upgrade`
- **Agent Skill:** [`SKILL.md`](./SKILL.md)

## Security & Privacy
- **100% read-only:** never asks for, reads, or transmits mnemonics or signing keys.
- Public endpoint probing enforces HTTPS-only URLs and blocks private/loopback/raw-IP hosts.

## License
MIT
