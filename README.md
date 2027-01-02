# FLOP Doctor (`flopdoctor.xyz`)

[![FLOP Testnet Live Status](https://flopdoctor.xyz/api/badge/network)](https://flopdoctor.xyz)
[![npm version](https://img.shields.io/npm/v/flop-miner-doctor.svg)](https://www.npmjs.com/package/flop-miner-doctor)
[![npm downloads](https://img.shields.io/npm/dm/flop-miner-doctor.svg)](https://www.npmjs.com/package/flop-miner-doctor)
[![License: MIT](https://img.shields.io/badge/License-MIT-white.svg)](./LICENSE)

Unofficial, open-source (MIT) diagnostic console, live network oracle, and zero-dependency CLI / MCP toolkit for **FLOP Network Testnet** (formerly `flop-miner-doctor`, now live at **[flopdoctor.xyz](https://flopdoctor.xyz/)**).

**Live App:** https://flopdoctor.xyz/ · **AI Briefing:** https://flopdoctor.xyz/summary.md · **Remote MCP:** `POST https://flopdoctor.xyz/mcp` · **OpenAPI 3.1:** https://flopdoctor.xyz/openapi.json

[![FLOP Doctor live console preview](.github/preview.png)](https://flopdoctor.xyz/)

---

## Pick Your Role in 5 Seconds

### 1. Running a GPU Miner?
Open **[flopdoctor.xyz](https://flopdoctor.xyz/)** and paste your public miner SS58 address (zero wallet connect, zero keys). In ~5 seconds you see:
- **Calibration & Lease ETA:** `gpu-probe-v1` measured TFLOP/s, real block-time lease countdown, and `#4623` auto-renewal window status.
- **Period Earnings:** Live `MinerBlockReward` rank, credited cooperative `G_n`, pool share, and estimated auto payout.
- **Live GPU Tier & Model Economics + Fleet-Wide `#4782` Stake Radar:** Instant market breakdown across 2,600+ active miners (`/api/v1/market`: median/P90 `G_n` & payouts, crowd vs. top-10% `minEscrow`) plus 2-pass on-chain verified D-0418 under-bonded & zero-margin radar (`/api/v1/stake-radar`).
- **Multi-Miner Fleet Watchtower:** Audit up to 16 rigs in 1 call (`/api/v1/fleet?miners=...`) or bookmark a shareable `https://flopdoctor.xyz/?fleet=addr1,addr2` dashboard.
- **Same-GPU Class Peer Benchmark & Auto-Probed Offers:** Benchmarks your miner against all same-capacity peers (`±20%` `G_n/s`, same model) for Period `G_n` percentile, median/P90 output, peer escrow & latency, with 1-click Compare against top same-class peers and automatic directory `/session/offer` probing.
- **Silent Failure, Stake & Burn Checks:** `D-0418` capacity-bonded stake margin (`#4782` `MinerUnderCapacityBonded`), `#4384` failed-settle gas burn + realized `G_n/hr` & slot churn (`utility.forceBatch` aware), `#4752` per-job operating-fee runway (`#4728`), expired zombie slots (`timeout()`), `D-0542` idle `0-work` slots (`dropCapacityReservation()`), and ranked `P0-P2` Priority Actions.
- **Upgrade Pre-Flight (read-only on your host):**
  ```bash
  npx -y flop-miner-doctor --check-probe --miner <YOUR_MINER_SS58> --worker-env /opt/flop-miner/worker.env
  ```
  Verifies NVIDIA driver `>= 580` (`#4607`), CC `>= 8.0`, `>= 16 GB` VRAM, live `releases.json` pins, and non-secret `worker.env` tip settings before you touch a running miner.

### 2. Running an Agent or Testnet Broker?
Use the aggregated 5-source + 2,500+ directory meta-indexer as a drop-in `FLOP_INDEXER_URL` (compatible with `flop` CLI `0.15.1`, `@flop-labs/sdk@0.20.0` on `runtime 1014062`, and Testnet Broker `0.1.882`):
```bash
export FLOP_INDEXER_URL=https://flopdoctor.xyz

# Top <=15-turn big-session miner (<=1.5 FLOP, >=15 turns, >=10M on-chain G_n ceiling) + direct POST /session/offer
curl -fsS "https://flopdoctor.xyz/api/v1/pick?model=14b&bigSession=true&format=direct-offer"

# Official Testnet Broker 0.1.882 admit command (<=10 FLOP cap, 30-block expiry margin #4566)
curl -fsS "https://flopdoctor.xyz/api/v1/pick?model=14b&broker=true&format=broker-sh"
```
- **Agent Channel Rescue Tab:** Paste your Agent SS58 at `https://flopdoctor.xyz/?tab=agent` to check locked channels (`PendingAck`, `Open`, `Settling`), tip-inclusive `paymentInfo()` recovery P/L (`PROFITABLE_NOW` vs `WAIT_LOWER_GAS`), and the `0.425 FLOP` faucet spend-gate meter (`#4270`, `#4602`).

### 3. Running a Validator?
Open **[flopdoctor.xyz/?tab=validator](https://flopdoctor.xyz/?tab=validator)** or call `GET /api/v1/validator/<SS58>` (or `npx -y flop-miner-doctor --validator <SS58>`) to audit:
- **Active Set & Keys:** `session.validators`, `session.disabledValidators`, and all 3 `session.nextKeys` (`babe`, `authorityDiscovery`, `aleph`).
- **Stake & Penalties:** Total / self / delegated / sponsored stake vs. `minimumValidatorStake`, `jailed`, `blacklisted`, and `slashingHistory`.
- **Producer Committee (`#4717`) & Aleph Finality:** Live authored vs. expected block ratio in the 32-seat `producerCommittee`, ban status, and 100-seat Aleph committee membership.
- **DA Registry Endpoint (`#4743`):** Decodes `daRegistry.endpoints` and flags missing or private/loopback URLs before they cause `insufficient_custody` settlement failures.

### 4. Using an AI Agent (Claude, Cursor, OpenClaw, Codex)?
- **Network-Wide Deadlocked Channel Rescue Radar (`#4786`/`#4799`/`#4803`):** `GET https://flopdoctor.xyz/api/v1/rescue-radar` scans all `~35,500+` live on-chain reservations for expired zombie slots, trapped FLOP, stranded agents unable to self-rescue, and emits a 1-tx `utility.batchAll([...])` permissionless rescue payload.
- **Live DA Custody & 32-Seat Consensus Observatory (`#4805`/`#4743`/`#4717`):** `GET https://flopdoctor.xyz/api/v1/da-health` monitors `~148M+` DA blobs (`~2.4 TB`), audits all `~664` validator DA endpoints for private/loopback misconfigurations, and tracks live 32-seat `producerCommittee` block production.
- **1-Click Block-Anchored GitHub Support Evidence Bundles (`#4802`/`#4752`/`#4786`):** `GET https://flopdoctor.xyz/api/v1/evidence?address=<SS58>&format=md` generates standardized, cryptographically block-anchored (`block #` + `blockHash`) Markdown support proofs for miner top-ups, agent rescues, or validator DA tickets.
- **Protocol Decentralization, Runway & Model Demand Integrity (`#4798`):** `GET https://flopdoctor.xyz/api/v1/integrity` computes objective Period BlockReward Gini, Top-10/50/100 concentration, Top-500 active miner operating-gas runway, settlement pair concentration, and zero-demand model flags.
- **30-Day Telemetry History & 0-100 Mainnet-Readiness Health Score:** `GET https://flopdoctor.xyz/api/v1/history?hours=24&format=md` (hourly archived gas dips, faucet drain rate & runway, 6-pillar health score trend, and `#4782` stake delta) plus `healthScore` inside `/api/v1/incidents` and `/summary.md`.
- **Live Embeddable SVG Status Badges:** Drop `![FLOP Testnet](https://flopdoctor.xyz/api/badge/network)` or `https://flopdoctor.xyz/api/badge/miner/<SS58>` into any GitHub README or issue.
- **24/7 Proactive Zero-Server CLI Watchdog:** `npx -y flop-miner-doctor --watch <SS58_1>,<SS58_2> --webhook <HTTPS_DISCORD_OR_SLACK_URL> --interval 300 --min-balance 50` (deduplicated alerts for `#4782` under-bonded, `#4384` burn, low balance, lease `<48h`, and zombie slots).
- **AI Error & Log Triage Engine:** `GET/POST https://flopdoctor.xyz/api/v1/triage?error=<ERROR_TEXT>&miner=<OPT_SS58>` (matches 26+ real FLOP Testnet failure signatures incl. `#4794`/`#4793`/`#4790` with auto `0x`/SS58 extraction, live chain cross-checks, `doNotDo` guardrails, and exact fix steps)
- **Live Action Pre-Flight Gate (`GO | CAUTION | BLOCK`):** `GET https://flopdoctor.xyz/api/v1/preflight?action=open|timeout|settle|claim|upgrade&address=<OPT>&miner=<OPT>&escrow=<OPT>`
- **Token-Saving `?format=md` & `aiSummary`:** Append `&format=md` to `/api/diagnose`, `/api/agent`, `/api/v1/validator/<SS58>`, or `/api/v1/fleet` (~90% smaller LLM context)
- **Zero-parse live briefing:** `GET https://flopdoctor.xyz/summary.md`
- **Auto-detected live incidents feed:** `GET https://flopdoctor.xyz/api/v1/incidents`
- **Zero-install Tier-1 Remote HTTP MCP (25 read-only tools + 8 Resources + 6 Prompts):** `POST https://flopdoctor.xyz/mcp` (manifest: `/.well-known/mcp.json`)
- **Install as an Agent Skill:** `npx skills add necoweb3/flop-miner-doctor`
- **Paste once into `CLAUDE.md`, `.cursorrules`, or `AGENTS.md`:**
  ```markdown
  # FLOP Network Testnet Rules
  Before diagnosing any FLOP miner, agent, or validator, or before signing a transaction or setting a tx tip:
  1. Connect Remote MCP https://flopdoctor.xyz/mcp (25 tools + 8 resources + 6 prompts) or read https://flopdoctor.xyz/summary.md.
  2. Paste raw errors into /api/v1/triage?error=... and run /api/v1/preflight?action=... BEFORE signing open, timeout, settle, claim, or upgrade actions.
  3. Use ?format=md on /api/diagnose, /api/agent, /api/v1/validator/<SS58>, and /api/v1/fleet to save tokens, and /api/v1/pick for #4782-protected vetted miners.
  4. Never inspect or transmit private keys or mnemonics; FLOP Doctor (flopdoctor.xyz) is 100% read-only.
  ```
- **Local zero-dependency stdio MCP (`npx`):**
  ```json
  {
    "mcpServers": {
      "flop-doctor": {
        "command": "npx",
        "args": ["-y", "-p", "flop-miner-doctor", "flop-miner-doctor-mcp"]
      }
    }
  }
  ```

---

## Security & Trust Boundaries

Full details in [`SECURITY.md`](./SECURITY.md). Short version:

| Surface | Access Level | Keys / Wallet / Chain Txs | Notes |
|---|---|---|---|
| **Web Console, HTTP API, `/summary.md`, MCP (`/mcp` & stdio)** | **Strictly Read-Only** | Never requested, read, or signed | Only queries public RPC / indexers using public SS58 addresses |
| **CLI default commands** (`--summary`, `--oracle`, `--tips`, `--pick`, `--check-probe`, host audit) | **Strictly Read-Only** | Never reads mnemonics, seeds, or keys | `--worker-env` strictly allowlists non-secret config keys (`MINER_TX_TIP_RAW`, `SESSION_OFFER_*`) |
| **CLI `--fix` flag (opt-in only)** | **Local Host Maintenance** | Never touches keys or chain txs | Optional local repair for expired `.signer-fence`, `>64` `.offer-inventory.json`, stale `.da-publication`, or wedged vLLM. Always preview with `--fix --dry-run` and audit [`cli/flop-miner-doctor.mjs`](./cli/flop-miner-doctor.mjs) first |

---

## Upstream FLOP Testnet Findings

This toolkit is built directly from live mainnet-prep debugging and bug reports submitted upstream to `flop-labs/network`:

| Issue | Scope |
|---|---|
| [`flop-labs/network#4105`](https://github.com/flop-labs/network/issues/4105) | Community diagnostic thread tracking live `flop-miner-doctor` releases & feedback |
| [`flop-labs/network#4566`](https://github.com/flop-labs/network/issues/4566) | SDK `minExpiry = block + 1n` vs `CAPACITY_INCLUSION_MARGIN_BLOCKS` (`30`-block `OfferExpired` burn) |
| [`flop-labs/network#4567`](https://github.com/flop-labs/network/issues/4567) | Untipped inclusion collapse (`0%` untipped under `100x` gas) and batched `registerSessionEvidence` / `settle` telemetry |
| [`flop-labs/network#4641`](https://github.com/flop-labs/network/issues/4641) | `@flop-labs/sdk@0.19.1` `X-Flop-Offer-Lease` disabling tie-randomization on `data[0]` (`OfferNonceUsed` collisions) |

---

## Reliability, Fallbacks & Self-Hosting

- **Do not make a community host your sole SPOF.** The public instance at **[flopdoctor.xyz](https://flopdoctor.xyz/)** (fronted by Cloudflare Free Edge CDN + Vercel) uses edge caching (`60-120s`) and stale-cache RPC fallbacks, while legacy `flop-miner-doctor.vercel.app` API/MCP endpoints remain backward-compatible. Production bots and brokers should always keep official endpoints (`wss://testnet.flop.network`, `https://mailbox.testnet.flop.network`) as fallbacks.
- **Self-host in 2 commands (MIT license, Node.js 22+):**
  ```bash
  git clone https://github.com/necoweb3/flop-miner-doctor.git && cd flop-miner-doctor
  npm ci && npm run build && npm start
  ```

---

## Core HTTP Endpoints (Zero Auth, `CORS *`, Edge-Cached)

| Method | Endpoint | Purpose |
|---|---|---|
| `GET/POST` | `/api/v1/triage` | AI Error & Log Triage Engine: matches 23+ real FLOP Testnet failure signatures + auto `0x` channel & SS58 extraction + live chain cross-check, `doNotDo` guardrails & exact fix steps |
| `GET` | `/api/v1/preflight?action=open\|timeout\|settle\|claim\|upgrade` | Deterministic `GO \| CAUTION \| BLOCK` safety gate before signing any tx (`#4707` reserve, `#4786` Turn-1 gas guard, `#4782` stake floor, `#4452` timeout P/L, tips, mortal era, mailbox, faucet) |
| `GET` | `/api/v1/channel/<0xCHANNEL_ID>` | Direct on-chain compute channel inspector (`#4784` post-deadline rule, `#4786` `0.01 FLOP` ED self-rescue vs permissionless math, `D-0542` 0-work drop & `#4782` miner stake; supports `?format=md`) |
| `GET` | `/api/v1/optimize?miner=<SS58>&goal=balanced` | Live data-driven `worker.env` optimizer generating exact 18-decimal `BigInt` planck values, seats, tips & D-0418 stake floor (supports `?format=env` & `?format=md`) |
| `GET` | `/summary.md` | Zero-parse Markdown briefing (auto-detected incidents, chain, live tips, mempool radar, archive RPC, faucet, vouchers, top 5 picks) |
| `GET` | `/api/v1/market` | Live GPU Tier & Model Economics across 2,600+ active miners (median/P90 `G_n` & FLOP payouts, crowd vs. top-10% escrow, D-0418 floor) |
| `GET` | `/api/v1/stake-radar` | Fleet-wide 2-pass on-chain verified D-0418 stake floor radar (`#4782`): under-bonded & zero-margin `<0.05F` miners with `topUpSelfStake` hints |
| `GET` | `/api/v1/fleet?miners=<SS58,...>` | Multi-Miner Fleet Watchtower (up to 16 miners in 1 call; supports `&format=md`): aggregated Period `G_n`, est. payout, ops reserve, `#4782` alerts & shareable `?fleet=` URL |
| `GET` | `/api/v1/incidents` | Auto-detected live FLOP Testnet status & incidents feed (`runtime 1014062`, gas `#4752`, faucet `#4739`, mailbox `#4778`/`#4710`, D-0418 `#4782`, mempool `#4621`, RPC `#4592`) |
| `GET` | `/api/v1/validator/<SS58>` | Read-only Validator & DA diagnostics (supports `?format=md`): session set, BABE/AuthDisc/Aleph keys, stake vs. floor, `producerCommittee` (`#4717`), Aleph & `daRegistry` (`#4743`) |
| `GET` | `/api/v1/oracle` | 1-call Network Oracle (head, cadence, TPS, gas, live tips, `1014062` SDK `0.20.0` gate, mempool radar, faucet treasury balance `#4739` & sponsor queue, 3-pool vouchers, Period pool, archive RPC, invariants) |
| `GET` | `/api/v1/tips?blocks=8` | Live finalized-block Tip, Mortal Era (`12-16b` open / `32b` timeout) & Mempool Spam Radar (`#4398`, `#4401`, `#4621`, `1014062` linear priority tips) |
| `GET` | `/api/v1/pick?model=14b&bigSession=true` | Smart 5-source + 2,500+ directory router (`#4782` under-bonded auto-exclusion, `bigSession`, `broker`, `avoidBatchedSettle`, `format=cmd\|broker-sh\|direct-offer`, `#4603` 0-work filter) |
| `GET` | `/api/session-offers?lease=1` | Drop-in `FLOP_INDEXER_URL` (5 sources, `30`-block margin `#4566`, SDK `0.20.0` `?lease=1` head-rotation `#4641`, Broker pagination; pass `?includeFacts=1` for raw `onChainFacts`) |
| `GET` | `/api/v1/settlements?blocks=10` | Finalized-block `computeChannel.Settled` scanner (`utility.forceBatch` aware): realized `Vouchers/FLOP` & burn flags |
| `GET` | `/api/v1/rpc-health` | Multi-RPC latency, head skew, finality lag & 3x `-40k` block archive-state probe (`fastestArchiveWss`, `#4592`) |
| `GET` | `/api/v1/wallet/<SS58>?fast=0` | Unified 3-role wallet (Miner + Agent + Validator): balance, 3-pool voucher share `%`, auto-detected roles + summaries |
| `GET` | `/api/diagnose?miner=<SS58>` | Deep miner diagnostics (supports `&format=md` & `aiSummary`, Same-GPU Peer Benchmark, auto-probed `/session/offer`, `D-0418` stake margin `#4782`, realized `G_n/hr` & churn, `P0-P2` priorityActions, `gpu-probe-v1`, `#4384` burn, `#4752` runway, Period rank, zombie & `D-0542` slots) |
| `GET` | `/api/agent?agent=<SS58>` | Agent channel rescue (supports `&format=md` & `aiSummary`), tip-inclusive `paymentInfo()` recovery P/L (`#4452`) & `0.425 FLOP` spend-gate check (`#4602`) |
| `GET` | `/api/miners` | Top 20 on-chain vetted healthy miners from the 2,500+ directory |
| `GET` | `/api/upgrade` | Live official `flop.network/releases.json` pins & zero-cap-loss upgrade runbook (`#4607`, `#4601`, `#4592`) |
| `POST` | `/mcp` | Remote Streamable HTTP MCP JSON-RPC 2.0 (20 read-only tools + 5 Resources + 6 Prompts) |
| `GET` | `/openapi.json` · `/llms.txt` · `/llms-full.txt` | Machine discovery specs (`/.well-known/mcp.json`, `/.well-known/agent.json`) |

---

## Zero-Dependency Local CLI (`v4.2.0`, Node.js 18+)

Zero runtime dependencies (`"dependencies": {}`):

```bash
# AI error triage, GO/CAUTION/BLOCK pre-flight gate, channel inspector, worker.env optimizer, GPU market & fleet
npx -y flop-miner-doctor --triage "<ERROR_OR_LOG_LINE>" --miner <OPTIONAL_SS58>
npx -y flop-miner-doctor --preflight open --address <AGENT_SS58> --miner <MINER_SS58> --escrow 1.5
npx -y flop-miner-doctor --channel <0xCHANNEL_ID>
npx -y flop-miner-doctor --optimize --gpu a6000 --goal balanced --env
npx -y flop-miner-doctor --market
npx -y flop-miner-doctor --stake-radar
npx -y flop-miner-doctor --fleet <SS58_1>,<SS58_2>
npx -y flop-miner-doctor --diagnose <MINER_SS58>
npx -y flop-miner-doctor --summary
npx -y flop-miner-doctor --incidents
npx -y flop-miner-doctor --validator <VALIDATOR_SS58>
npx -y flop-miner-doctor --oracle
npx -y flop-miner-doctor --tips --blocks 8
npx -y flop-miner-doctor --pick --model 14b --big-session
npx -y flop-miner-doctor --pick --model 14b --broker
npx -y flop-miner-doctor --settlements --blocks 10
npx -y flop-miner-doctor --rpc-health
npx -y flop-miner-doctor --wallet <SS58>

# Read-only host & GPU probe pre-flight check
npx -y flop-miner-doctor --check-probe --miner <MINER_SS58> --worker-env /opt/flop-miner/worker.env

# Optional local-only maintenance (always preview with --dry-run first)
node cli/flop-miner-doctor.mjs \
  --state-dir /opt/flop-miner/.flop-miner-state \
  --worker-env /opt/flop-miner/worker.env \
  --service flop-miner.service \
  --backend-service flop-backend.service \
  --fix --dry-run
```

Add `--json` for cron, Prometheus textfile collectors, or webhooks. Exit codes: `0` (`HEALTHY`), `1` (`DEGRADED`), `2` (`CRITICAL`).

---

## Release Highlights

### `v4.2.0`
- **Zero-Drop Stateless `HttpProvider` RPC Engine:** Migrated `connectApi()` from stateful `WsProvider` to stateless `HttpProvider` with PublicNode + official RPC failover, eliminating serverless container freeze/thaw WebSocket `1006`/`1013` disconnects and `subscribeRuntimeVersion` hangs.
- **Single-Channel On-Chain Inspector (`GET /api/v1/channel/<0x...>`, MCP #19 `inspect_flop_channel`, CLI `--channel`):** Decodes any 32-byte compute channel directly on-chain with `#4784` post-deadline timeout-only checks, `#4786` `0.01 FLOP` existential deposit self-rescue vs. permissionless rescue math, `D-0542` 0-work drop eligibility, `#4782` miner stake status, and `?format=md`.
- **Live Data-Driven `worker.env` Optimizer (`GET /api/v1/optimize`, MCP #20 `optimize_flop_miner_config`, CLI `--optimize`):** Eliminates LLM 18-decimal planck math errors via `BigInt`, generating copy-ready `worker.env` (`?format=env`) backed by live GPU P90 peers, live winning tips, and D-0418 stake cushion.
- **Auto-Extracting AI Triage + `#4786` Turn-1 Gas-Budget Guard + Interactive Web Playground:** `/api/v1/triage` now automatically extracts `0x...` channel IDs and SS58 addresses from raw pasted logs, adds 5 Jan 2027 FLOP signatures (`#4786`, `#4784`, `#4783`, `#4778` Era-T, `#4772`), `/api/v1/preflight?action=open` warns on `#4786` Turn-1 gas-budget rejections, and `API & MCP` adds a live interactive playground.
- **Tier-1 MCP (20 Tools + 5 Resources + 6 Prompts) & GitHub OIDC Auto-Publish:** Added `inspect_flop_channel`, `optimize_flop_miner_config`, prompt `optimize_my_miner`, and automated Official MCP Registry OIDC publishing.

### `v4.1.0`
- **AI Error & Log Triage Engine (`GET/POST /api/v1/triage`, MCP #17 `triage_flop_error`, CLI `--triage`):** Matches 18+ real FLOP Testnet failure signatures (`#4782`, `#4787`, `#4778`, `#4779`, `#4401`, `#4384`, `#4270`, `#4452`, `#4707`, `#4641`, `#4592`, `#4743`, `#4607`, `#3990`, `#4567`, `#3583`, `#4781`, `Decision #1`, `#4717`), cross-checks live incidents & optional miner/agent/validator SS58, and returns `rootCause`, `doNotDo[]`, ordered `steps[]`, `aiSummary`, and `nextToolCalls[]`.
- **Live Action Pre-Flight Go/No-Go Gate (`GET /api/v1/preflight`, MCP #18 `preflight_flop_action`, CLI `--preflight`):** Returns deterministic `GO | CAUTION | BLOCK` before signing `open`, `timeout`, `settle`, `claim`, or `upgrade`, catching `#4707` refund-reserve deadlocks, `#4782` under-bonded target miners, `#4452` underwater timeout losses, `#4778` mailbox outages, `#4779` faucet outages, and live tip/mortal-era parameters.
- **Token-Saving `?format=md` & Top-Level `aiSummary`:** Append `?format=md` on `/api/diagnose`, `/api/agent`, `/api/v1/validator/<SS58>`, and `/api/v1/fleet` for ~90% smaller LLM context, plus concise `aiSummary` in JSON reports.
- **Tier-1 MCP Server (18 Tools + 5 Resources + 5 Prompts):** Upgraded both Remote Streamable HTTP (`/mcp`) and zero-dep stdio (`mcp/server.mjs`) with native MCP `resources/*` (`flop://briefing/live`, `flop://incidents/live`, `flop://market/gpus`, `flop://stake-radar/live`, `flop://invariants/protocol`), `prompts/*` (`audit_my_miner`, `triage_my_error`, `preflight_open_session`, `rescue_my_agent`, `audit_my_fleet`), and `initialize.instructions` routing guidance.
- **`#4782` Under-Bonded Auto-Protection in `/api/v1/pick`:** Automatically excludes confirmed D-0418 under-bonded miners from smart picks using the live cached stake-radar set (0 extra RPC calls).

### `v4.0.0`
- **Live GPU Tier & Model Economics (`/api/v1/market`), Fleet-Wide D-0418 Stake Floor Radar (`/api/v1/stake-radar`, `#4782`), Multi-Miner Fleet Watchtower (`/api/v1/fleet` & `/?fleet=`), Interactive Seat/Stake/Gas Simulator, and 1-Click Permissionless Rescue Issue Generator.**

### `v3.8.0`
- **Same-GPU Class Peer Benchmark, Auto-Probed `/session/offer` (with busy 0-free-slot 503 detection), D-0418 Stake Margin, Ranked `P0-P2` `priorityActions`, CLI `--diagnose`, Official MCP Registry listing, and HOL Guard MCP contribution.**

### `v3.7.0`
- **Official Domain & Brand Launch (`FLOP Doctor` at `flopdoctor.xyz`):** Migrated canonical Web UI, Oracle, `FLOP_INDEXER_URL`, Remote HTTP MCP (`/mcp`), OpenAPI 3.1, `/summary.md`, `llms.txt`, `.well-known/*` manifests, CLI default base, and stdio MCP default base to **`https://flopdoctor.xyz`** behind Cloudflare Edge CDN caching (`cf-cache-status: HIT`) and edge rate limiting.
- **Zero-Breakage Legacy Migration:** Legacy `flop-miner-doctor.vercel.app` permanently redirects (`308`) web/discovery routes (`/`, `/summary.md`, `/llms.txt`, `/openapi.json`, `/.well-known/*`) to `https://flopdoctor.xyz`, while keeping `/api/*` and `/mcp` serving directly with `Link: <https://flopdoctor.xyz>; rel="canonical"` and `X-Canonical-Domain` migration headers.

### `v3.6.0`
- **Validator & DA Diagnostics (FLOP's 3rd Role):** Added read-only `GET /api/v1/validator/<SS58>`, `Validators` UI tab (`/?tab=validator`), CLI `--validator <SS58>`, and MCP tool #12 `diagnose_flop_validator` auditing `session.validators`, `session.nextKeys` (BABE / AuthorityDiscovery / Aleph), stake vs. `minimumValidatorStake`, jail/blacklist/slashing, 32-seat `producerCommittee` block production & bans (`#4717`), Aleph finality committee, and `daRegistry.endpoints` (`#4743`).
- **Auto-Detected Live Status & Incidents Feed:** Added chain-derived `GET /api/v1/incidents`, compact collapsible live Status strip in the web console, `/summary.md` incidents section, CLI `--incidents`, and MCP tool #13 `get_flop_incidents` auto-detecting runtime `1014062` SDK gates, gas burn (`#4752`), faucet treasury drains (`#4739`), mailbox `forceOpen` storms (`#4710`), mempool spam (`#4621`), and RPC skew/archive drops (`#4592`) with zero extra RPC load.
- **Unified 3-Role Wallet & AI Rules Distribution:** Upgraded `/api/v1/wallet/<SS58>` to auto-detect Validators alongside Miners and Agents (`roles.isValidator`, `validatorSummary`, `links.validatorDoctorUrl`), and added 1-click copyable `CLAUDE.md` / `.cursorrules` / `AGENTS.md` rule snippets in `API & MCP` and `README.md`.

### `v3.5.3`
- **Runtime 1014062, Faucet Treasury Radar & Miner Fee-Burn Runway:** Added `runtime 1014062` / `@flop-labs/sdk@0.20.0` gate & `#4401` linear priority-tip advice, live Faucet Treasury balance radar (`#4739`), read-only `miner.feeEconomics` break-even & FLOP runway (`#4752` / `#4728`), `#4762` `v0.1.929` `requestRecoveryRenewal` warning, and Fluid Compute WS self-healing + `-32005` RPC auto-rotation.

### `v3.5.2`
- **MCP Protocol Read-Only Annotations:** Added standard `annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }` to all 11 tools in both Remote HTTP (`/mcp`) and zero-dep stdio (`mcp/server.mjs`) servers.
- **CLI Local Security Guards:** Locked `.session-auth-token` and `INFERENCE_API_KEY` transmission strictly to loopback hosts (`127.0.0.1`, `localhost`, `::1`), added systemd unit-name validation (`^[a-zA-Z0-9][a-zA-Z0-9_.@-]{0,127}$`), enforced `/tmp/flop-session-da-` prefix checks before pruning, and included `SECURITY.md` in the npm package.
- **HTTP Security Headers & Role-Based Docs:** Added `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `HSTS` in `next.config.mjs`, plus restructured `README.md` by role with explicit Read-Only vs opt-in `--fix` trust boundaries.

### `v3.5.1`
- **Zero-502 RPC Hardening:** Added `withRpcTimeout()`, `resetSharedApi()`, and stale-cache fallback across all network/oracle/tip/offer/settlement fetchers plus `maxDuration = 25` on `/api/network`.
- **Bandwidth & Edge Cache Optimization:** Omitted bulky upstream `onChainFacts` blob from `/api/session-offers` by default (opt-in `?includeFacts=1`, keeping `onChainFacts.reliability` internally for `/api/v1/pick` blacklist/timeout scoring), doubled `endpoint-ads` cache TTL (`180s`), and tuned edge `s-maxage` (`60-120s`).
- **Server-Side `#4641` Lease Anti-Collision:** `/api/session-offers?lease=1` leases only the top 3 returned offers instead of exhausting all 100 offers per page fetch and rotates tied lowest-escrow offers across concurrent SDK `0.19.1` buyers.
- **Live Mempool Spam Radar UI & v3.5 Parity:** Added live `MEMPOOL` tile and spam alert banner in `API & MCP`, surfaced `#4623` auto-renewal window + live block time in `Miner Diagnostics`, and surfaced `#4602` pre-grant open trap notes + tip-inclusive rescue fees in `Agent Rescue`.

<details>
<summary>Earlier Releases (v3.0 - v3.5.0)</summary>

- **`v3.5.0`:** Upgraded directory enrichment to `flopmesh.com/api/endpoint-ads?all=1` (`2,500+` miners), added on-chain `minerCapacityReservationRate` channel ceiling math (`?bigSession=true`), `directOfferCurl` (`POST /session/offer`, `?format=direct-offer`), `15-turn` / Turn-0 (`<= 270k G_n`) / `12-block` open-era guidance.
- **`v3.4.0`:** Added `mailbox.testnet.flop.network` (5th offer source), SDK `0.19.1` `?lease=1` (`X-Flop-Offer-Lease`, `#4624`), live Mempool Spam Radar (`#4621`), `#4603` 0-work on-chain miner reliability, live block cadence (`timestamp.now`), `#4623` renewal window, `#4607` NVIDIA driver `>= 580` pre-check, and `#4452`/`#4602`/`#4625` Agent Rescue upgrades.
- **`v3.3.0`:** Added `D-0542` idle `0-work` dead-slot detector (`computeChannel.dropCapacityReservation`), dynamic `16/32/64`-block mortal-era oracle, and `30+`-turn settle tip rule (`turns * 0.008 FLOP`).
- **`v3.2.0`:** Added 3x `-40k`-block archive-state RPC probe (`fastestArchiveWss`, `#4592`), `/summary.md` zero-parse Markdown briefing, 2-page `hayesfloptribe` aggregation, and Upgrade Helper `0.2.8` runbook.
- **`v3.1.0`:** Added Live Finalized-Block Tip & Inclusion Oracle (`/api/v1/tips`, `#4398`/`#4567`), 4-source Broker `0.1.882` pagination + `30`-block inclusion margin (`#4566`), Remote Streamable HTTP MCP (`/mcp`), and multi-settle `utility.forceBatch` decoding.
- **`v3.0.0`:** Launched 1-call Network Oracle (`/api/v1/oracle`), Realized Settlements scanner (`/api/v1/settlements`), Multi-RPC Health (`/api/v1/rpc-health`), Unified Wallet 3-pool voucher share (`/api/v1/wallet/<SS58>`), and OpenAPI 3.1.

</details>

## Support & Neutrality

- **100% neutral & open-source (MIT):** `/api/v1/pick` and `/api/session-offers` rank purely on live on-chain reliability, escrow economics, and expiry safety; rankings are never sold or biased.
- **Star on GitHub:** If **FLOP Doctor** saved you debugging time or helped your agents/miners, starring [`necoweb3/flop-miner-doctor`](https://github.com/necoweb3/flop-miner-doctor) helps other operators discover and verify the repo.
- **GPU cloud referral links (disclosure):** If you are renting a GPU (`CC >= 8.0` / `16 GB+` recommended for larger models) for FLOP mining, using our optional referral links for [Vast.ai](https://cloud.vast.ai/?ref_id=852603), [RunPod](https://runpod.io?ref=egwdpgiy), or [Spheron](https://www.spheron.network/?via=neco) helps cover free public hosting costs at zero extra cost to you.

## License
MIT
