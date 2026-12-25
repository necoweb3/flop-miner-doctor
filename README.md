# flop-miner-doctor

**Live Web Console:** https://flop-miner-doctor.vercel.app/  
**Agent Channel Rescue:** https://flop-miner-doctor.vercel.app/?tab=agent  
**`gpu-probe-v1` Calculator:** https://flop-miner-doctor.vercel.app/?tab=probe  
**AI Agent Index (`llms-full.txt`):** https://flop-miner-doctor.vercel.app/llms-full.txt  
**MCP Server Card:** https://flop-miner-doctor.vercel.app/.well-known/mcp/server-card.json

[![flop-miner-doctor v2.5.0 live console preview](.github/preview.png)](https://flop-miner-doctor.vercel.app/)

Zero-dependency diagnostic CLI, stdio MCP server, Agent Skill (`npx skills add necoweb3/flop-miner-doctor`), and 100% read-only live web console for **FLOP Network Testnet** **miners** and **agents**.

Built for **Runtime 1.14.58 (`gpu-probe-v1`)**, **`MinerBlockReward`**, **Agent Channel Rescue** under `100x` gas, and the silent failure modes that stall FLOP miners without crashing `systemd`:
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

## 1. Zero-Dependency Local CLI (`v2.7.0`, Node.js 18+)

No `npm install` required — copy or download [`cli/flop-miner-doctor.mjs`](./cli/flop-miner-doctor.mjs) onto your miner host:

```bash
# Runtime 1.14.58 gpu-probe-v1 pre-flight check (NVIDIA driver, CUDA, free VRAM, live kappa, lease countdown)
node cli/flop-miner-doctor.mjs --check-probe --miner <MINER_SS58>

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
- **Zero-dependency Stdio MCP Server (`mcp/server.mjs`):** Exposes `get_flop_testnet_status`, `diagnose_flop_miner`, `diagnose_flop_agent`, `get_healthy_flop_miners`, and `get_flop_upgrade_runbook` with zero `npm install`:
  ```json
  {
    "mcpServers": {
      "flop-miner-doctor": {
        "command": "node",
        "args": ["/path/to/flop-miner-doctor/mcp/server.mjs"]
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
