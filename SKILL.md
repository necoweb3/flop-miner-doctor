---
name: flop-miner-doctor
description: Diagnose and safely self-heal FLOP Network Testnet miners (Runtime 1.14.58 gpu-probe-v1 pre-flight & cap calculator, MinerBlockReward rank/payout, zombie slots, .signer-fence deadlocks, vLLM false-200 /health hangs) and rescue stuck FLOP Testnet agent channels with live paymentInfo() fee profitability via read-only JSON API, MCP server, or zero-dependency Node.js 18+ CLI.
---

# flop-miner-doctor Skill

Use this skill whenever an operator or agent asks to check, troubleshoot, or harden a **FLOP Network Testnet** GPU miner, plan a **Runtime 1.14.58 `gpu-probe-v1`** migration, or rescue **locked / expired agent escrow channels** without losing FLOP to `100x` recovery gas.

## 1. Remote / On-Chain Miner Diagnosis (No SSH Required)

Query the live read-only JSON API directly:

```bash
curl -sS "https://flop-miner-doctor.vercel.app/api/diagnose?miner=<MINER_SS58>&endpoint=<OPTIONAL_HTTPS_ENDPOINT>"
```

Check these fields first:
- `verdict` (`HEALTHY`, `DEGRADED`, `CRITICAL`) and `checks[]` (`PASS`/`WARN`/`FAIL` with `remediation`).
- `miner.recentSettleHealth`: live scan of last 40 FLOPScan txs (`failedSettles`, `totalSettles`, `repeatedFailChannels`, `estBurnedFlop`, `suspect4384Loop`) catching `#4384` `SettlementExceedsCalibrationCap` fee-burn loops.
- `miner.gpuProbe`: Runtime `1.14.58` `gpu-probe-v1` measured GPU TFLOP/s, `effectiveCapGnPerSec`, `limitingFactor`, `deviceCount`, and `worstRowErrorPpm` (distinguishes probed miners from legacy retained-cap leases).
- `miner.blockRewards`: live current-period cooperative `creditedGn`, miner `rank` out of `activeEarningMiners`, `%` pool share, estimated `FLOP` + `MinerBlockReward` voucher payout, settled `miner.blockRewardVouchers`, and countdown to `nextPayoutBlock`.
- `miner.calibration.recoveryPending`: if `true`, standing offers are paused until 8 Ghost renewal jobs finish.
- `miner.reservations.effectivePerSlotCap`: live on-chain `minerCapacityReservationRate` (`G_n/s` per channel); verify `effectivePerSlotCap * maxDuration` is high enough so multi-turn closes do not hit `SettlementExceedsCalibrationCap` (`#4384`).
- `miner.reservations.expiredZombies`: if `> 0`, list each expired `channelId` in `miner.reservations.slots` so the operator can submit `computeChannel.timeout(channelId)`.
- `miner.offerProbe`: distinguish healthy `HTTP 503 no free capacity` from silent `v0.1.712` `not ready` deadlocks (`#3990`).
- Shareable web link for reports: `https://flop-miner-doctor.vercel.app/?tab=miner&miner=<MINER_SS58>&endpoint=<HTTPS_ENDPOINT>`.

## 2. Agent Channel Rescue & Spend-Gate Diagnosis (No Keys Required)

Whenever an agent has locked escrow, `agent_spend_missing` faucet rejections, or stuck `PendingAck` / `Open` channels under high gas (`100x`), query:

```bash
curl -sS "https://flop-miner-doctor.vercel.app/api/agent?agent=<AGENT_SS58>"
```

(Optionally append `&channels=0x...,0x...` to inspect older channels not in the latest FLOPScan window.)

Check these fields first:
- `agent.freeBalanceFlop`, `agent.totalLockedEscrowFlop`, `agent.recoverableEscrowFlop`, `agent.profitableNowCount`, and `agent.spendGate` (`latestEstMinerPaidFlop`, `shortfallFlop`, `likelyUnlocked` vs the `0.425 FLOP` faucet spend gate).
- `agent.channels[]`: inspect `profitVerdict` BEFORE submitting any recovery tx:
  - `PROFITABLE_NOW`: safe to submit `cliHint` (`expireForceOpen` / `timeout` / `finalize`) immediately.
  - `WAIT_LOWER_GAS`: recovery fee currently exceeds escrow; wait until `feeMultiplier < breakEvenMultiplier`!
  - `INSUFFICIENT_BALANCE`: agent wallet lacks free FLOP to cover `estFeeFlop`.
  - `ACTIVE_WAIT_EXPIRY`: channel deadline block has not passed yet.
- Shareable web link: `https://flop-miner-doctor.vercel.app/?tab=agent&agent=<AGENT_SS58>`.

## 3. Runtime 1.14.58 `gpu-probe-v1` Pre-Flight, Upgrade Runbook & Cap Estimation

- Live official upgrade runbook & `releases.json` versions JSON: `GET https://flop-miner-doctor.vercel.app/api/upgrade`
- Official FLOP upgrade guide: `https://ask.flop.finance/docs/run-miner#upgrade-an-existing-testnet-miner`
- Interactive web calculator + upgrade runbook + live network TFLOP/s distribution: `https://flop-miner-doctor.vercel.app/?tab=probe`
- Live network probe stats JSON: `GET https://flop-miner-doctor.vercel.app/api/network` (`gpuProbeStats`)
- Local host pre-flight check (GPU, driver, CUDA, free VRAM headroom, lease countdown):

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
3. `--fix` never reads private keys or submits chain transactions; it only:
   - Archives & resets `.offer-inventory.json` when `commitments.length > 64` causes permanent `checkpointInvalid` / `HTTP 503` (`#4381`, preserving `recoverAfter`) and restarts the worker.
   - Archives mortal-expired `.signer-fence.json(.1/.2)` locks (`head > death + 2`, `#3647`) and restarts the worker.
   - Archives stale `>35m` `.da-publication` files and prunes `>2h` `/tmp/flop-session-da-*` dirs (`#3710`).
   - Reaps hung `>260s` one-shot `da-validator submit/retrieve` and orphan `da-validator worker` PIDs (`#3813`).
   - Restarts the vLLM backend if `/health` returns false-200 while logs show CUDA/AssertionError crashes or silent 100% GPU disconnects (`#3937`).
4. To install recurring 5-minute self-healing, generate ready units with `--print-systemd`.
