---
name: flop-miner-doctor
description: Diagnose and safely self-heal FLOP Network Testnet miners (#4384 settle-burn detector, Runtime 1.14.58 gpu-probe-v1 pre-flight & cap calculator, MinerBlockReward rank/payout, zombie slots, .signer-fence deadlocks, vLLM false-200 /health hangs) and rescue stuck FLOP Testnet agent channels with live paymentInfo() fee profitability & 0.425 FLOP spend-gate math via read-only JSON API, MCP server, or zero-dependency Node.js 18+ CLI.
---

# flop-miner-doctor Skill

Use this skill whenever an operator or AI agent needs to inspect, troubleshoot, or harden a **FLOP Network Testnet** GPU miner, check for `#4384` `SettlementExceedsCalibrationCap` gas burn, plan a **Runtime 1.14.58 `gpu-probe-v1`** migration, audit **`MinerBlockReward`** rank/payout, or rescue **locked / expired agent escrow channels** and `403 agent_spend_missing` lockouts (`#4270`, `#4452`) under high gas (`100x`).

## 1. Remote / On-Chain Miner Diagnosis (No SSH Required)

Query the live CORS-enabled read-only JSON API directly:

```bash
curl -sS "https://flop-miner-doctor.vercel.app/api/diagnose?miner=<MINER_SS58>&endpoint=<OPTIONAL_HTTPS_ENDPOINT>"
```

Check these fields first:
- `verdict` (`HEALTHY`, `DEGRADED`, `CRITICAL`) and `checks[]` (`PASS`/`WARN`/`FAIL` with `issueRef` & `remediation`).
- `miner.recentSettleHealth`: live scan of last 40 FLOPScan txs (`failedSettles`, `totalSettles`, `repeatedFailChannels`, `estBurnedFlop`, `suspect4384Loop`) to catch `#4384` `SettlementExceedsCalibrationCap` fee-burn loops.
- `miner.gpuProbe`: Runtime `1.14.58` `gpu-probe-v1` measured GPU TFLOP/s, `effectiveCapGnPerSec`, `limitingFactor`, `deviceCount`, and `worstRowErrorPpm` (distinguishes probed miners from legacy retained-cap leases).
- `miner.blockRewards`: live current-period cooperative `creditedGn`, miner `rank` out of `activeEarningMiners`, `%` pool share, estimated `FLOP` + `MinerBlockReward` voucher payout, settled `miner.blockRewardVouchers`, and countdown to `nextPayoutBlock`.
- `miner.calibration.recoveryPending`: if `true`, standing offers are paused until hardware recalibration/probe completes.
- `miner.reservations.effectivePerSlotCap`: live on-chain `minerCapacityReservationRate` (`G_n/s` per channel); verify `effectivePerSlotCap * maxDuration` stays above multi-turn session `G_n` so settles do not revert (`#4384`).
- `miner.reservations.expiredZombies`: if `> 0`, list each expired `channelId` in `miner.reservations.slots` so the operator can submit `computeChannel.timeout(channelId)`.
- `miner.offerProbe`: distinguish healthy `HTTP 503 no free capacity` from silent `v0.1.712` `not ready` deadlocks (`#3990`) or `>64` `.offer-inventory.json` overflow (`#4381`).
- Shareable web link: `https://flop-miner-doctor.vercel.app/?tab=miner&miner=<MINER_SS58>&endpoint=<HTTPS_ENDPOINT>`.

## 2. Agent Channel Rescue & Live Spend-Gate Diagnosis (No Keys Required)

Whenever an agent has locked escrow, `403 agent_spend_missing` faucet rejections (`#4270`), or stuck `PendingAck` / `Open` channels under high gas (`100x`), query:

```bash
curl -sS "https://flop-miner-doctor.vercel.app/api/agent?agent=<AGENT_SS58>"
```

(Optionally append `&channels=0x...,0x...` to inspect older channels outside the recent FLOPScan window.)

Check these fields first:
- `agent.freeBalanceFlop`, `agent.totalLockedEscrowFlop`, `agent.recoverableEscrowFlop`, `agent.profitableNowCount`.
- `agent.spendGate`: exact `latestSettledEscrowFlop`, `latestEstMinerPaidFlop` (`escrow * 0.85`), `shortfallFlop` vs the `0.425 FLOP` faucet spend gate, `recentSettledCount`, `recentTimedOutCount`, and `likelyUnlocked`.
- `agent.channels[]`: inspect `profitVerdict` BEFORE submitting any recovery tx:
  - `PROFITABLE_NOW`: safe to submit `extrinsicHint` (`expireForceOpen` / `timeout` / `finalize`) immediately.
  - `WAIT_LOWER_GAS`: recovery fee currently exceeds escrow (`#4452`); wait until `feeMultiplier < breakEvenMultiplier`!
  - `INSUFFICIENT_BALANCE`: agent wallet lacks free FLOP to cover `estFeeFlop`.
  - `ACTIVE_WAIT_EXPIRY`: channel deadline block has not passed yet.
- Live vetted healthy miners ready for agent sessions right now: `GET https://flop-miner-doctor.vercel.app/api/miners` (`healthTag: OPTIMAL | READY | CAUTION`, `minEscrowFlop`, `perSlotRateGn`, `periodGn`, `freeSlots`).
- Shareable web link: `https://flop-miner-doctor.vercel.app/?tab=agent&agent=<AGENT_SS58>`.

## 3. Runtime 1.14.58 `gpu-probe-v1` Pre-Flight, Upgrade Runbook & Network Top-10

- Live official upgrade runbook & `releases.json` versions JSON: `GET https://flop-miner-doctor.vercel.app/api/upgrade`
- Live network pulse, 24-bin `gpuProbeStats` histogram & Period Top-10 leaderboard: `GET https://flop-miner-doctor.vercel.app/api/network`
- Interactive calculator & upgrade checklist: `https://flop-miner-doctor.vercel.app/?tab=probe`
- Host pre-flight check (GPU CC >= 8.0, >= 16,000 MiB VRAM floor, driver, CUDA, free VRAM, live kappa, lease countdown):

```bash
curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs -o flop-miner-doctor.mjs
node flop-miner-doctor.mjs --check-probe --miner <MINER_SS58>
```

## 4. Local Host Diagnosis & Safe Remediation (On the Miner Server)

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
  --miner <MINER_SS58> \
  --json
```

### Safe Opt-In Auto-Fix Workflow
1. Always preview first with `--fix --dry-run`.
2. Ask the operator before applying `--fix` unless they explicitly requested auto-repair.
3. `--fix` ONLY performs safe local maintenance (`.offer-inventory.json` `#4381` overflow reset, mortal-expired `.signer-fence` archiving, stale `>35m` `.da-publication` & `>2h` `/tmp/flop-session-da-*` cleanup, hung `>260s` `da-validator` reaping, false-200 vLLM restart). It NEVER touches signing keys or submits chain transactions.
