# flop-miner-doctor

**Live Web Console:** https://flop-miner-doctor.vercel.app/  
**Source & CLI:** https://github.com/necoweb3/flop-miner-doctor

Zero-dependency diagnostic CLI and read-only live web console for **FLOP Network Testnet** miner operators.

Built to track live **Runtime 1.14.58 (`gpu-probe-v1`)** measured GPU capacity, **`MinerBlockReward`** earnings, and catch the silent failure modes that stall FLOP miners without crashing `systemd`:
- Live **Runtime 1.14.58 `gpu-probe-v1` Audit** — reads `hwCalibration.gpuProbeRecords` (measured TFLOP/s, `effectiveCapGnPerSec`, `limitingFactor`, `deviceCount`, `worstRowErrorPpm`) and distinguishes probed miners from pre-1.14.58 retained-cap leases
- Live **`MinerBlockReward` Period Estimator & Cooperative Credit Audit** — reads `blockRewards.periodCredit`, `totalPeriodGn`, miner rank across all earning miners, settled `MinerBlockReward` vouchers, estimated FLOP + voucher payout, countdown to the next 86,400-block auto payout, and warns when an active miner has `0` cooperative credit
- `.signer-fence.json(.1/.2)` mortal-expired & orphaned in-memory locks ([#3647](https://github.com/flop-labs/network/issues/3647))
- `miner-vllm-toploc` false-200 `/health` crashes & silent 100% GPU inference hangs ([#3937](https://github.com/flop-labs/network/issues/3937))
- `miner-worker v0.1.712` silent `Z.ready()` / `visibleOffers: 0` deadlock ([#3990](https://github.com/flop-labs/network/issues/3990))
- Expired `Open` zombie capacity reservations requiring `computeChannel.timeout()` ([#3813](https://github.com/flop-labs/network/issues/3813))
- State-directory `.pending-close` / `.da-publication` backlog & `/tmp/flop-session-da-*` leaks ([#3710](https://github.com/flop-labs/network/issues/3710))
- Calibration lease remaining time, active `recoveryRenewals`, real per-slot `snapshotCap` (`cap / slots`), operating-fee cushion under `100x` gas, and live public `POST /session/offer` reachability ([#4003](https://github.com/flop-labs/network/issues/4003))

## 1. Zero-Dependency Local CLI (`v1.4.0`, Node.js 18+)

No `npm install` required — copy or download [`cli/flop-miner-doctor.mjs`](./cli/flop-miner-doctor.mjs) onto your miner host:

```bash
# Read-only check
node cli/flop-miner-doctor.mjs \
  --state-dir /opt/flop-miner/.flop-miner-state \
  --worker-url http://127.0.0.1:8645 \
  --backend-url http://127.0.0.1:18000 \
  --backend-env /opt/flop-miner/backend.env \
  --auth-token-file /opt/flop-miner/.session-auth-token \
  --endpoint https://your-miner.example.com \
  --service flop-miner.service \
  --backend-service flop-backend.service

# Preview safe local-only auto-remediations (never touches keys or chain txs)
node cli/flop-miner-doctor.mjs ... --fix --dry-run

# Apply safe local-only auto-remediations (archive expired fences / stale >35m da-pubs, reap stuck >260s DA PIDs, restart wedged false-200 vLLM)
node cli/flop-miner-doctor.mjs ... --fix

# Generate ready-to-install 5-minute systemd service & timer units
node cli/flop-miner-doctor.mjs --service flop-miner.service --backend-service flop-backend.service --print-systemd
```

Add `--json` for cron, Prometheus textfile collectors, or alert webhooks. Exit codes: `0` (`HEALTHY`), `1` (`DEGRADED`), `2` (`CRITICAL`).

## 2. Live Read-Only Web Diagnostic Console

Query any FLOP Testnet miner SS58 address (+ optional public HTTPS endpoint) with shareable URLs (`/?miner=5F...&endpoint=https://...`) for incident triage and GitHub bug reports.

### Local Development
```bash
npm install
npm run dev
```

## 3. For AI Agents (`MCP Server`, `llms.txt` & `SKILL.md`)

- **Zero-dependency Stdio MCP Server (`mcp/server.mjs`):** Exposes `get_flop_testnet_status` and `diagnose_flop_miner` to Claude Code, Cursor, Antigravity, and OpenClaw with zero `npm install`:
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
- **Machine-readable spec:** https://flop-miner-doctor.vercel.app/llms.txt
- **Direct JSON API:** `GET https://flop-miner-doctor.vercel.app/api/diagnose?miner=<SS58>&endpoint=<HTTPS>`
- **Agent Skill:** [`SKILL.md`](./SKILL.md)

## Security & Privacy
- **100% read-only:** never asks for, reads, or transmits mnemonics or signing keys.
- Public endpoint probing enforces HTTPS-only URLs and blocks private/loopback/raw-IP hosts.

## License
MIT
