---
name: flop-miner-doctor
description: Diagnose and safely self-heal FLOP Network Testnet miners (calibration lease, real per-slot cap, expired zombie slots, .signer-fence deadlocks, vLLM false-200 /health hangs, v0.1.712 silent Z.ready() locks, and DA 429 subprocess hygiene) via read-only JSON API or zero-dependency Node.js 18+ CLI.
---

# flop-miner-doctor Skill

Use this skill whenever an operator asks to check, troubleshoot, or harden a **FLOP Network Testnet** GPU miner.

## 1. Remote / On-Chain + Public Endpoint Diagnosis (No SSH Required)

Query the live read-only JSON API directly:

```bash
curl -sS "https://flop-miner-doctor.vercel.app/api/diagnose?miner=<MINER_SS58>&endpoint=<OPTIONAL_HTTPS_ENDPOINT>"
```

Check these fields first:
- `verdict` (`HEALTHY`, `DEGRADED`, `CRITICAL`) and `checks[]` (`PASS`/`WARN`/`FAIL` with `remediation`).
- `miner.gpuProbe`: Runtime `1.14.58` `gpu-probe-v1` measured GPU TFLOP/s, `effectiveCapGnPerSec`, `limitingFactor`, `deviceCount`, and `worstRowErrorPpm` (distinguishes probed miners from legacy retained-cap leases).
- `miner.blockRewards`: live current-period cooperative `creditedGn`, miner `rank` out of `activeEarningMiners`, `%` pool share, estimated `FLOP` + `MinerBlockReward` voucher payout, settled `miner.blockRewardVouchers`, and countdown to `nextPayoutBlock`.
- `miner.calibration.recoveryPending`: if `true`, standing offers are paused until 8 Ghost renewal jobs finish.
- `miner.reservations.expiredZombies`: if `> 0`, list each expired `channelId` in `miner.reservations.slots` so the operator can submit `computeChannel.timeout(channelId)`.
- `miner.offerProbe`: distinguish healthy `HTTP 503 no free capacity` from silent `v0.1.712` `not ready` deadlocks (`#3990`).
- Shareable web link for reports: `https://flop-miner-doctor.vercel.app/?miner=<MINER_SS58>&endpoint=<HTTPS_ENDPOINT>`.

## 2. Local Host Diagnosis & Safe Remediation (On the Miner Server)

Download the single-file zero-dependency CLI (Node.js 18+):

```bash
curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs -o flop-miner-doctor.mjs
```

Run read-only first (`--json` recommended for agent parsing):

```bash
node flop-miner-doctor.mjs \
  --state-dir /path/to/.flop-miner-state \
  --worker-url http://127.0.0.1:8645 \
  --backend-url http://127.0.0.1:18000 \
  --backend-env /path/to/backend.env \
  --auth-token-file /path/to/.session-auth-token \
  --endpoint https://your-miner.example.com \
  --service flop-miner.service \
  --backend-service flop-backend.service \
  --json
```

### Safe Opt-In Auto-Fix Workflow
1. Always preview first with `--fix --dry-run`.
2. Ask the operator before applying `--fix` unless they explicitly requested auto-repair.
3. `--fix` never reads private keys or submits chain transactions; it only:
   - Archives mortal-expired `.signer-fence.json(.1/.2)` locks (`head > death + 2`, `#3647`) and restarts the worker.
   - Archives stale `>35m` `.da-publication` files and prunes `>2h` `/tmp/flop-session-da-*` dirs (`#3710`).
   - Reaps hung `>260s` one-shot `da-validator submit/retrieve` and orphan `da-validator worker` PIDs (`#3813`).
   - Restarts the vLLM backend if `/health` returns false-200 while logs show CUDA/AssertionError crashes or silent 100% GPU disconnects (`#3937`).
4. To install recurring 5-minute self-healing, generate ready units with `--print-systemd`.
