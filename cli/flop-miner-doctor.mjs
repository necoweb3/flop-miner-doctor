#!/usr/bin/env node
/**
 * FLOP Doctor v4.0.0 (flopdoctor.xyz, formerly flop-miner-doctor) - Zero-dependency FLOP Testnet Intelligence OS:
 * GPU Tier & Model Economics, Fleet-Wide D-0418 Stake Radar (#4782), Multi-Miner Fleet Watchtower,
 * Live Incidents Feed, Same-GPU Peer Benchmark, Validator & DA Diagnostics, Live Tip Oracle, Smart Router,
 * Realized Settlements, Archive RPC Health, and Miner/Agent Diagnostics CLI.
 *
 * Read-only by default. Instant v4.0 machine-native query modes:
 *   --market           Live GPU Tier & Model Economics across 2,600+ miners (median/P90 G_n, payouts, crowd vs top-10% escrow)
 *   --stake-radar      Live Fleet-Wide D-0418 Stake Floor Radar (#4782: under-bonded & zero-margin miners)
 *   --fleet <SS58,...> Multi-Miner Fleet Watchtower (batch audit up to 16 miners in 1 call)
 *   --diagnose <SS58>  Remote read-only Miner Audit (Priority Actions, D-0418 stake #4782, realized G_n/hr, Same-GPU Peer Benchmark)
 *   --summary          Zero-parse Markdown AI briefing (incidents, gas, live tips, archive RPC, top 5 picks)
 *   --incidents        Auto-detected live FLOP Testnet status & incidents feed (runtime, gas, faucet, mailbox, mempool, RPC)
 *   --validator <SS58> Read-only Validator & DA endpoint diagnostics (session set, keys, stake, producer #4717, DA #4743)
 *   --oracle           1-call FLOP Testnet Network Oracle (gas, live tips, faucet, voucher pools)
 *   --tips             Live finalized-block Tip & Inclusion Oracle (untipped %, p50/p90, per-call minTip)
 *   --pick             Smart live miner picker across 5 indexers (--model, --max-flop, --broker, --avoid-batched)
 *   --settlements      Live on-chain realized computeChannel.Settled Vouchers/FLOP scanner (--blocks)
 *   --rpc-health       Multi-RPC latency, head skew & -40k block archive-state consistency check (#4592)
 *   --wallet <SS58>    Unified 3-role wallet lookup (balance, 3-pool voucher share %, miner, agent & validator summary)
 *
 * Host miner diagnostics & safe opt-in flags:
 *   --check-probe    Run Runtime 1.14.58 gpu-probe-v1 hardware/CUDA/VRAM pre-flight check
 *   --fix            Apply safe local-only remediations (never touches keys/chain)
 *   --dry-run        Preview what --fix would do without modifying anything
 *   --print-systemd  Print ready-to-install systemd service + 5m timer units
 *   --json           Machine-readable JSON output (exit codes: 0/1/2)
 *
 * Zero external dependencies - runs on plain Node.js 18+.
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const VERSION = '5.2.0';
const DEFAULT_API_BASE = 'https://flopdoctor.xyz';
const DEFAULT_RPCS = [
  'https://flop-testnet-rpc.publicnode.com',
  'https://testnet.flop.network',
];

function parseArgs(argv) {
  const args = {
    stateDir: process.env.FLOP_STATE_DIR || '',
    workerUrl: process.env.FLOP_WORKER_URL || 'http://127.0.0.1:8645',
    backendUrl: process.env.FLOP_BACKEND_URL || 'http://127.0.0.1:18000',
    backendKey: process.env.INFERENCE_API_KEY || '',
    backendEnvFile: process.env.FLOP_BACKEND_ENV_FILE || '',
    workerEnvFile: process.env.FLOP_WORKER_ENV_FILE || '',
    authTokenFile: process.env.FLOP_AUTH_TOKEN_FILE || '',
    endpoint: process.env.FLOP_PUBLIC_ENDPOINT || '',
    service: process.env.FLOP_WORKER_SERVICE || '',
    backendService: process.env.FLOP_BACKEND_SERVICE || '',
    rpc: process.env.FLOP_RPC_URL || '',
    miner: process.env.FLOP_MINER_ADDRESS || '',
    apiBase: process.env.FLOP_DOCTOR_API_BASE || DEFAULT_API_BASE,
    summary: false,
    incidents: false,
    history: false,
    rescueRadar: false,
    daHealth: false,
    evidence: '',
    evidenceType: '',
    integrity: false,
    hours: '',
    watch: '',
    webhook: '',
    telegramChatId: '',
    interval: '',
    minBalance: '',
    once: false,
    market: false,
    stakeRadar: false,
    fleet: '',
    triage: '',
    preflight: '',
    channel: '',
    optimize: false,
    gpu: '',
    cap: '',
    goal: '',
    envOnly: false,
    address: '',
    escrow: '',
    turns: '',
    diagnose: '',
    validator: '',
    oracle: false,
    tips: false,
    pick: false,
    settlements: false,
    rpcHealth: false,
    wallet: '',
    model: '',
    maxFlop: '',
    minTurns: '',
    blocks: '',
    limit: '',
    noSkipTimeouts: false,
    broker: false,
    bigSession: false,
    avoidBatched: false,
    fast: false,
    checkProbe: false,
    hasWorkerUrl: Boolean(process.env.FLOP_WORKER_URL),
    hasBackendUrl: Boolean(process.env.FLOP_BACKEND_URL),
    fix: false,
    dryRun: false,
    printSystemd: false,
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const next = () => argv[++i] ?? '';
    if (k === '--help' || k === '-h') args.help = true;
    else if (k === '--json') args.json = true;
    else if (k === '--summary') args.summary = true;
    else if (k === '--incidents' || k === '--status') args.incidents = true;
    else if (k === '--history') args.history = true;
    else if (k === '--rescue-radar') args.rescueRadar = true;
    else if (k === '--da-health' || k === '--da') args.daHealth = true;
    else if (k === '--evidence') args.evidence = next();
    else if (k === '--evidence-type') args.evidenceType = next();
    else if (k === '--integrity') args.integrity = true;
    else if (k === '--hours') args.hours = next();
    else if (k === '--watch') args.watch = next();
    else if (k === '--webhook') args.webhook = next();
    else if (k === '--telegram-chat-id') args.telegramChatId = next();
    else if (k === '--interval') args.interval = next();
    else if (k === '--min-balance') args.minBalance = next();
    else if (k === '--once') args.once = true;
    else if (k === '--market' || k === '--gpu-market') args.market = true;
    else if (k === '--stake-radar' || k === '--underbonded') args.stakeRadar = true;
    else if (k === '--fleet') args.fleet = next();
    else if (k === '--triage') args.triage = next();
    else if (k === '--preflight') args.preflight = next();
    else if (k === '--channel') args.channel = next();
    else if (k === '--optimize') args.optimize = true;
    else if (k === '--gpu') args.gpu = next();
    else if (k === '--cap') args.cap = next();
    else if (k === '--goal') args.goal = next();
    else if (k === '--env') args.envOnly = true;
    else if (k === '--address' || k === '--agent') args.address = next();
    else if (k === '--escrow') args.escrow = next();
    else if (k === '--turns') args.turns = next();
    else if (k === '--diagnose' || k === '--miner-report') args.diagnose = next();
    else if (k === '--validator') args.validator = next();
    else if (k === '--oracle') args.oracle = true;
    else if (k === '--tips') args.tips = true;
    else if (k === '--pick') args.pick = true;
    else if (k === '--settlements') args.settlements = true;
    else if (k === '--rpc-health') args.rpcHealth = true;
    else if (k === '--wallet') args.wallet = next();
    else if (k === '--model') args.model = next();
    else if (k === '--max-flop' || k === '--max-escrow') args.maxFlop = next();
    else if (k === '--min-turns') args.minTurns = next();
    else if (k === '--blocks') args.blocks = next();
    else if (k === '--limit') args.limit = next();
    else if (k === '--no-skip-timeouts') args.noSkipTimeouts = true;
    else if (k === '--broker') args.broker = true;
    else if (k === '--big-session' || k === '--big') args.bigSession = true;
    else if (k === '--avoid-batched' || k === '--avoid-batched-settle') args.avoidBatched = true;
    else if (k === '--fast') args.fast = true;
    else if (k === '--check-probe') args.checkProbe = true;
    else if (k === '--fix') args.fix = true;
    else if (k === '--dry-run') args.dryRun = true;
    else if (k === '--print-systemd') args.printSystemd = true;
    else if (k === '--state-dir') args.stateDir = next();
    else if (k === '--worker-url') { args.workerUrl = next(); args.hasWorkerUrl = true; }
    else if (k === '--backend-url') { args.backendUrl = next(); args.hasBackendUrl = true; }
    else if (k === '--backend-key') args.backendKey = next();
    else if (k === '--backend-env') args.backendEnvFile = next();
    else if (k === '--worker-env') args.workerEnvFile = next();
    else if (k === '--auth-token-file') args.authTokenFile = next();
    else if (k === '--endpoint') args.endpoint = next();
    else if (k === '--service' || k === '--worker-service') args.service = next();
    else if (k === '--backend-service' || k === '--vllm-service') args.backendService = next();
    else if (k === '--funnel-port' || k === '--port') {
      const p = next();
      if (p && !args.hasWorkerUrl) args.workerUrl = `http://127.0.0.1:${p}`;
    }
    else if (k === '--rpc') args.rpc = next();
    else if (k === '--miner') args.miner = next();
    else if (k === '--api-base') args.apiBase = next();
  }
  return args;
}

function printHelp() {
  console.log(`FLOP Doctor v${VERSION} (flopdoctor.xyz) - Zero-dependency diagnostics & safe remediation for FLOP Testnet

USAGE:
  node flop-miner-doctor.mjs [options]

OPTIONS:
  --state-dir <path>         Path to .flop-miner-state directory (checks fences & backlog)
  --worker-url <url>         Local miner-worker URL (default: http://127.0.0.1:8645)
  --backend-url <url>        Local vLLM TOPLOC backend URL (default: http://127.0.0.1:18000)
  --backend-key <key>        Optional INFERENCE_API_KEY bearer token for backend /health
  --backend-env <path>       Optional backend.env file to read INFERENCE_API_KEY safely
  --worker-env <path>        Optional worker.env file to audit MINER_TX_TIP_RAW & SESSION_OFFER_* (never reads keys)
  --auth-token-file <path>   Path to .session-auth-token for /internal/signer-fence
  --endpoint <url>           Public HTTPS miner endpoint to probe POST /session/offer
  --service <unit>           systemd unit name for miner-worker (e.g. flop-miner.service)
  --backend-service <unit>   systemd unit name for vLLM backend (e.g. flop-backend.service)
  --rpc <url>                HTTP JSON-RPC URL (default: publicnode -> testnet.flop.network)
  --miner <SS58>             Optional miner SS58 address to include live gpu-probe-v1 & Block Rewards
  --api-base <url>           Optional API base (default: https://flopdoctor.xyz)

V5.0 PROTOCOL OBSERVATORY, WATCHDOG, HISTORY, EVIDENCE, TRIAGE, PRE-FLIGHT & ORACLE MODES:
  --rescue-radar             Network-wide expired zombie slots, #4786 deadlocked agents & 1-tx batch rescue call (#4799/#4803)
  --da-health                Live DA Custody & Consensus Observatory (blobs, TB, endpoint hygiene #4805/#4743, 32-seat producers #4717)
  --evidence <SS58>          Generate block-anchored GitHub Support Evidence Bundle (--evidence-type auto|topup|rescue|da)
  --integrity                Protocol Decentralization & Integrity Report (Gini, Top-10/50, Top-500 runway, #4798 model demand)
  --history [--hours 24]     30-day rolling Testnet telemetry history (gas dips, faucet drain rate, health score, #4782 delta)
  --watch <SS58_1,SS58_2>    24/7 read-only proactive fleet watchdog (D-0418 #4782, #4384 burn, low balance, lease expiry, zombies)
    --webhook <HTTPS_URL>    Optional Discord, Slack, Telegram, or generic HTTPS webhook URL (strict https:// only)
    --telegram-chat-id <id>  Optional chat_id when --webhook points to Telegram Bot API sendMessage
    --interval <seconds>     Poll interval in seconds (default 300, min 60)
    --min-balance <FLOP>     Low operating balance alert threshold (default 50)
    --once                   Run a single watch check and exit (0=ok, 1=warn, 2=critical; ideal for cron/CI)
  --triage "<error>"         AI-native error/log triage engine (26+ FLOP issues + auto 0x/SS58 extraction; optional --miner/--address)
  --preflight <action>       Live Go/No-Go safety gate (open|timeout|settle|claim|upgrade) with --address/--miner/--escrow/--turns
  --channel <0xCHANNEL_ID>   On-chain single-channel inspector (#4784 post-deadline, #4786 0.01 ED self-rescue, D-0542, #4782)
  --optimize                 Live data-driven worker.env optimizer (--miner|--gpu|--cap, --goal max_gn|balanced|flop_neutral, --env)
  --market                   Live GPU Tier & Model Economics across 2,600+ miners (median/P90 payouts, crowd vs top-10% escrow)
  --stake-radar              Live Fleet-Wide D-0418 Stake Floor Radar (#4782: under-bonded & zero-margin miners)
  --fleet <SS58_1,SS58_2>    Multi-Miner Fleet Watchtower (batch audit up to 16 miners in 1 call)
  --diagnose <SS58>          Remote read-only Miner Audit (Priority Actions, D-0418 stake #4782, realized G_n/hr, Same-GPU Peer Benchmark)
  --summary                  Zero-parse Markdown AI briefing (health score, incidents, gas, live tips, archive RPC, top 5 picks)
  --incidents                Auto-detected live FLOP Testnet status, 0-100 health score & incidents feed (exit 0/1/2)
  --validator <SS58>         Read-only Validator & DA diagnostics (session set, keys, stake, producer #4717, DA #4743)
  --oracle                   1-call live Testnet Oracle (gas, live tips, faucet, 3-pool vouchers, RPC)
  --tips                     Live finalized-block Tip & Inclusion Oracle (--blocks <n>, untipped %, per-call minTip)
  --pick                     Pick best live routable miner across 4 indexers (hayesfloptribe + flopmesh + chaindeai + gridnode)
    --model <slug>           Optional model filter for --pick (e.g. 14b, 32b, 8b, 4b)
    --max-flop <n>           Optional max minEscrow FLOP for --pick (e.g. 2.5)
    --min-turns <n>          Optional minimum maxTurns for --pick (default 4)
    --broker                 Enforce official Testnet Broker 0.1.882 limits & print static-miner.mjs admit command
    --big-session            Filter to <=1.0 FLOP, >=15 turns, >=10M G_n effective ceiling miners (optimal <=15t)
    --avoid-batched          Skip miners settling via utility.forceBatch (stock SDK #3583 safety)
    --no-skip-timeouts       Include timeout-prone miners with expired zombie slots
    --limit <n>              Optional max candidates for --pick (default 5)
  --settlements              Scan recent finalized computeChannel.Settled Vouchers/FLOP (--blocks <n>)
  --rpc-health               Benchmark public RPCs + -40k block archive-state check (#4592) & print fastestArchiveWss
  --wallet <SS58>            Unified wallet balance, 3-pool voucher share %, miner & agent summary (--fast)

HOST DIAGNOSTIC & REMEDIATION MODES:
  --check-probe              Run Runtime 1.14.58 gpu-probe-v1 pre-flight check (GPU, CUDA, VRAM, kappa)
  --fix                      Apply safe local-only remediations (never touches keys/chain)
  --dry-run                  Show what --fix would do without modifying files or services
  --print-systemd            Print ready-to-install systemd service & 5-minute timer units
  --json                     Emit machine-readable JSON report
  -h, --help                 Show this help

EXIT CODES:
  0  All checks passed (HEALTHY)
  1  One or more warnings (DEGRADED)
  2  One or more critical failures (CRITICAL)
`);
}

function printSystemdUnits(opts) {
  const flags = [];
  if (opts.stateDir) flags.push(`--state-dir ${opts.stateDir}`);
  if (opts.workerUrl) flags.push(`--worker-url ${opts.workerUrl}`);
  if (opts.backendUrl) flags.push(`--backend-url ${opts.backendUrl}`);
  if (opts.backendEnvFile) flags.push(`--backend-env ${opts.backendEnvFile}`);
  if (opts.authTokenFile) flags.push(`--auth-token-file ${opts.authTokenFile}`);
  if (opts.endpoint) flags.push(`--endpoint ${opts.endpoint}`);
  if (opts.service) flags.push(`--service ${opts.service}`);
  if (opts.backendService) flags.push(`--backend-service ${opts.backendService}`);
  flags.push('--fix');

  console.log(`# 1) Save to /etc/systemd/system/flop-miner-doctor.service
[Unit]
Description=FLOP Miner Doctor Safe Self-Heal Check
After=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/bin/env node /usr/local/bin/flop-miner-doctor.mjs ${flags.join(' ')}

# 2) Save to /etc/systemd/system/flop-miner-doctor.timer
[Unit]
Description=Run FLOP Miner Doctor every 5 minutes

[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
Persistent=true

[Install]
WantedBy=timers.target

# 3) Enable & start (avoid running daemon-reload while a live GPU container is actively serving inference):
# sudo systemctl daemon-reload
# sudo systemctl enable --now flop-miner-doctor.timer
`);
}

function isLoopbackUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return h === '127.0.0.1' || h === 'localhost' || h === '::1';
  } catch {
    return false;
  }
}

function isValidSystemdUnit(name) {
  return typeof name === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.@-]{0,127}$/.test(name);
}

async function rpcCall(urls, method, params = []) {
  for (const url of urls) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(7000),
      });
      if (!r.ok) continue;
      const j = await r.json();
      if (j && j.result !== undefined) return { url, result: j.result };
    } catch {}
  }
  return null;
}

function runCmdSafe(cmd, args, timeout = 5000) {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

function formatFlopWei(rawStr) {
  try {
    const v = BigInt(String(rawStr));
    return (Number(v / 10n ** 15n) / 1000).toFixed(3) + ' FLOP';
  } catch {
    return String(rawStr);
  }
}

async function runDiagnostics(opts) {
  const checks = [];
  const actions = [];
  const add = (id, status, title, ref, value, detail, fix = '') => {
    checks.push({ id, status, title, ref, value, detail, fix });
  };
  const applyOrPlan = (kind, description, fn) => {
    if (!opts.fix) return;
    if (opts.dryRun) {
      actions.push({ kind, mode: 'dry-run', status: 'planned', description });
      return;
    }
    try {
      fn();
      actions.push({ kind, mode: 'apply', status: 'applied', description });
    } catch (e) {
      actions.push({ kind, mode: 'apply', status: 'failed', description, error: e.message });
    }
  };

  let needsWorkerRestart = false;
  let needsBackendRestart = false;

  // 1) Live Chain Head & Runtime SpecVersion
  const rpcs = opts.rpc ? [opts.rpc, ...DEFAULT_RPCS] : DEFAULT_RPCS;
  const [hdrRes, rvRes] = await Promise.all([
    rpcCall(rpcs, 'chain_getHeader'),
    rpcCall(rpcs, 'state_getRuntimeVersion'),
  ]);
  const headBlock = hdrRes?.result?.number ? parseInt(hdrRes.result.number, 16) : null;
  const specVersion = rvRes?.result?.specVersion ?? null;
  if (headBlock !== null) {
    add(
      'chain_rpc',
      'PASS',
      'Testnet Chain RPC Sync',
      'runtime',
      `#${headBlock.toLocaleString('en-US')} (spec ${specVersion ?? '?'})`,
      `Connected to ${hdrRes.url}`
    );
  } else {
    add(
      'chain_rpc',
      'WARN',
      'Testnet Chain RPC Sync',
      'runtime',
      'unreachable',
      'Could not query chain_getHeader from configured HTTP RPC endpoints.',
      'Pass --rpc https://flop-testnet-rpc.publicnode.com or check outbound HTTPS.'
    );
  }

  // 2) Signer-Fence Deadlock Check (#3647 / #4375)
  let resolvedAuthFile = opts.authTokenFile;
  if (!resolvedAuthFile && opts.stateDir) {
    const siblingTok = join(dirname(opts.stateDir.replace(/[\\/]+$/, '')), '.session-auth-token');
    if (existsSync(siblingTok)) resolvedAuthFile = siblingTok;
  }
  const token = resolvedAuthFile && existsSync(resolvedAuthFile)
    ? readFileSync(resolvedAuthFile, 'utf8').trim()
    : '';
  let liveFence = null;
  if (token && opts.workerUrl && isLoopbackUrl(opts.workerUrl)) {
    try {
      const r = await fetch(`${opts.workerUrl.replace(/\/$/, '')}/internal/signer-fence`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(4000),
      });
      if (r.ok) liveFence = await r.json();
    } catch {}
  } else if (token && opts.workerUrl && !isLoopbackUrl(opts.workerUrl)) {
    add(
      'loopback_guard',
      'WARN',
      'Local Auth Token Loopback Guard',
      'security',
      'blocked remote bearer send',
      `Refused to transmit local .session-auth-token to non-loopback --worker-url (${opts.workerUrl}).`
    );
  }

  if (opts.stateDir) {
    if (!existsSync(opts.stateDir)) {
      add('signer_fence', 'WARN', 'Signer-Fence Lock Audit', '#3647', 'missing dir', `State dir not found: ${opts.stateDir}`);
    } else {
      const dirFiles = readdirSync(opts.stateDir);
      const fenceFiles = dirFiles.filter((f) => /\.signer-fence\.json(\.\d+)?$/.test(f));
      if (fenceFiles.length === 0) {
        if (liveFence?.fenced === true && liveFence?.fencePresent === false) {
          add(
            'signer_fence',
            'FAIL',
            'Orphaned In-Memory Signer Fence',
            '#3647',
            'fenced=true (no disk file)',
            'Worker is stuck fenced=true in memory even though no .signer-fence file exists on disk.',
            `Run with --fix or restart worker: sudo systemctl restart ${opts.service || 'flop-miner.service'}`
          );
          needsWorkerRestart = true;
        } else {
          add('signer_fence', 'PASS', 'Signer-Fence Lock Audit', '#3647', '0 active fences', 'No .signer-fence.json(.N) lock files blocking extrinsic signing.');
        }
      } else {
        let expiredCount = 0;
        let activeCount = 0;
        const details = [];
        for (const f of fenceFiles) {
          const full = join(opts.stateDir, f);
          try {
            const j = JSON.parse(readFileSync(full, 'utf8'));
            const death = Number(j?.signed?.death ?? 0);
            const ageSec = j?.startedAt ? Math.round((Date.now() - Number(j.startedAt)) / 1000) : null;
            const expired = (death > 0 && headBlock !== null && headBlock > death + 2) || (!j?.signed && ageSec !== null && ageSec > 120);
            if (expired) {
              expiredCount++;
              const baseName = f.replace(/\.\d+$/, '');
              const histDir = join(opts.stateDir, `${baseName}.history`);
              const dest = join(histDir, `${j.attemptId || Date.now()}-doctor-cleared.json`);
              applyOrPlan('archive_fence', `Archive expired fence ${f} -> ${baseName}.history/`, () => {
                mkdirSync(histDir, { recursive: true });
                renameSync(full, dest);
              });
            } else {
              activeCount++;
            }
            details.push(`${f} (death=${death || 'unsigned'}, age=${ageSec ?? '?'}s${expired ? ', EXPIRED' : ''})`);
          } catch {
            activeCount++;
            details.push(`${f} (unreadable JSON)`);
          }
        }
        // Only restart worker after clearing expired fences if NO sibling fence is still in mortal flight (avoids aborting live sessions mid-era!)
        if (expiredCount > 0 && activeCount === 0 && liveFence?.fenced !== false) {
          needsWorkerRestart = true;
        }
        const recOut = liveFence?.lastAutoReconcile?.outcome
          ? ` · autoReconcile=${liveFence.lastAutoReconcile.outcome}`
          : '';
        add(
          'signer_fence',
          expiredCount > 0 ? 'FAIL' : 'WARN',
          'Signer-Fence Lock Audit',
          '#3647',
          `${fenceFiles.length} fence(s), ${expiredCount} expired${recOut}`,
          details.join('; '),
          expiredCount > 0
            ? (activeCount === 0
              ? `Run with --fix to archive expired fence(s) and restart ${opts.service || 'miner-worker'}.`
              : `Run with --fix to archive ${expiredCount} expired fence(s); worker restart deferred until ${activeCount} in-flight fence(s) finalize.`)
            : 'Active fence is still within mortal death block; wait for finality before clearing.'
        );
      }

      // 7) State Directory Backlog (#3710) - only stale (>35m) .da-publication files & >2h /tmp/flop-session-da-*
      const nowMs = Date.now();
      const pendingClose = dirFiles.filter((f) => f.endsWith('.pending-close')).length;
      const staleDaPubFiles = dirFiles.filter((f) => {
        if (!f.endsWith('.da-publication')) return false;
        try {
          const st = statSync(join(opts.stateDir, f));
          const birth = st.birthtimeMs > 1_000_000_000_000 ? st.birthtimeMs : st.mtimeMs;
          return nowMs - Math.min(birth, st.mtimeMs) > 35 * 60 * 1000;
        } catch {
          return false;
        }
      });
      const staleTmpDirs = [];
      try {
        if (existsSync('/tmp')) {
          for (const f of readdirSync('/tmp')) {
            if (!f.startsWith('flop-session-da-')) continue;
            const full = join('/tmp', f);
            try {
              const st = statSync(full);
              if (st.isDirectory() && nowMs - st.mtimeMs > 120 * 60 * 1000) staleTmpDirs.push(full);
            } catch {}
          }
        }
      } catch {}

      if (staleDaPubFiles.length > 0) {
        const archiveDir = `${opts.stateDir.replace(/\/+$/, '')}-archive`;
        applyOrPlan('archive_stale_dapub', `Archive ${staleDaPubFiles.length} stale (>35m) .da-publication file(s) -> ${archiveDir}`, () => {
          mkdirSync(archiveDir, { recursive: true });
          for (const f of staleDaPubFiles) {
            try { renameSync(join(opts.stateDir, f), join(archiveDir, f)); } catch {}
          }
        });
      }
      if (staleTmpDirs.length > 0) {
        applyOrPlan('prune_tmp_da', `Remove ${staleTmpDirs.length} stale (>2h) /tmp/flop-session-da-* dir(s)`, () => {
          for (const d of staleTmpDirs) {
            if (typeof d === 'string' && d.startsWith('/tmp/flop-session-da-') && !d.includes('..')) {
              try { rmSync(d, { recursive: true, force: true }); } catch {}
            }
          }
        });
      }

      const backlogBad = pendingClose >= 10 || staleDaPubFiles.length >= 15 || staleTmpDirs.length >= 20;
      add(
        'state_backlog',
        backlogBad ? 'WARN' : 'PASS',
        'State & Temp Dir Hygiene',
        '#3710',
        `${pendingClose} pending-close · ${staleDaPubFiles.length} stale da-pub (>35m) · ${staleTmpDirs.length} stale /tmp`,
        backlogBad
          ? 'Accumulated stale .pending-close / .da-publication files can drive settlement_repair polling storms.'
          : 'State directory backlog is within healthy bounds.',
        backlogBad ? 'Run with --fix to archive stale >35m .da-publication files and prune >2h /tmp/flop-session-da-* dirs.' : ''
      );

      // 8) Standing-Offer Inventory >64 (checkpointInvalid HTTP 503 Deadlock, #4381)
      const offerInvFiles = dirFiles.filter((f) => f.endsWith('.offer-inventory.json'));
      if (offerInvFiles.length > 0) {
        const archiveDir = `${opts.stateDir.replace(/\/+$/, '')}-archive`;
        let brokenInvCount = 0;
        let maxCommitments = 0;
        const invNotes = [];
        for (const f of offerInvFiles) {
          const full = join(opts.stateDir, f);
          try {
            const j = JSON.parse(readFileSync(full, 'utf8'));
            const len = Array.isArray(j?.commitments) ? j.commitments.length : -1;
            if (len > maxCommitments) maxCommitments = len;
            const bad = len < 0 || len > 64;
            if (bad) {
              brokenInvCount++;
              const recoverAfter = j?.recoverAfter && /^\d{1,20}$/.test(String(j.recoverAfter))
                ? String(j.recoverAfter)
                : '0';
              applyOrPlan('reset_offer_inventory', `Archive >64/invalid ${f} (len=${len}) -> ${archiveDir} and reset commitments: [] (preserving recoverAfter=${recoverAfter})`, () => {
                mkdirSync(archiveDir, { recursive: true });
                try { copyFileSync(full, join(archiveDir, `${f}.${Date.now()}.bak`)); } catch {}
                writeFileSync(
                  full,
                  JSON.stringify({ commitments: [], retryAt: 0, failures: 0, recoverAfter, lastAcceptanceAt: 0 }),
                  { mode: 0o600 }
                );
              });
              needsWorkerRestart = true;
              invNotes.push(`${f} (commitments=${len} > 64, checkpointInvalid)`);
            } else {
              invNotes.push(`${f} (${len}/64 commitments)`);
            }
          } catch {
            brokenInvCount++;
            applyOrPlan('reset_offer_inventory', `Archive unreadable JSON ${f} -> ${archiveDir} and reset commitments: []`, () => {
              mkdirSync(archiveDir, { recursive: true });
              try { copyFileSync(full, join(archiveDir, `${f}.${Date.now()}.corrupt.bak`)); } catch {}
              writeFileSync(
                full,
                JSON.stringify({ commitments: [], retryAt: 0, failures: 0, recoverAfter: '0', lastAcceptanceAt: 0 }),
                { mode: 0o600 }
              );
            });
            needsWorkerRestart = true;
            invNotes.push(`${f} (unreadable JSON)`);
          }
        }
        add(
          'offer_inventory',
          brokenInvCount > 0 ? 'FAIL' : (maxCommitments >= 54 ? 'WARN' : 'PASS'),
          'Standing-Offer Inventory Cap (UB=64)',
          '#4381',
          brokenInvCount > 0 ? `CORRUPT / >64 (${maxCommitments} entries)` : `${maxCommitments}/64 commitments`,
          brokenInvCount > 0
            ? `Offer inventory exceeded UB=64 (${invNotes.join('; ')}), causing permanent checkpointInvalid & HTTP 503 even across restarts.`
            : (maxCommitments >= 54
              ? `Offer inventory approaching UB=64 ceiling (${maxCommitments}/64); sustained on-demand bursts can trigger #4381.`
              : `Offer inventory within UB=64 limit (${maxCommitments}/64).`),
          brokenInvCount > 0
            ? `Run with --fix to archive ${offerInvFiles.join(', ')}, reset commitments: [] (preserving recoverAfter), and restart ${opts.service || 'miner-worker'}.`
            : ''
        );
      }
    }
  }

  // 3) Local Worker Readiness & v0.1.712 Silent Z.ready() Check (#3990)
  //    When running under --fix with a valid .session-auth-token, prefer GET /session/info first so 5-minute systemd timers never mint on-demand entries into .offer-inventory.json (#4381)!
  const runLocalWorker = Boolean(opts.workerUrl) && (!opts.checkProbe || opts.hasWorkerUrl || Boolean(opts.stateDir) || Boolean(opts.service));
  if (runLocalWorker) {
    const base = opts.workerUrl.replace(/\/$/, '');
    let checkedViaInfo = false;
    if (opts.fix && token && isLoopbackUrl(base)) {
      try {
        const rInfo = await fetch(`${base}/session/info`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(6000),
        });
        if (rInfo.ok) {
          const jInfo = await rInfo.json().catch(() => null);
          if (jInfo?.is_ready === true) {
            checkedViaInfo = true;
            add(
              'local_offer',
              'PASS',
              'Local Worker Readiness (/session/info)',
              '#3990',
              `READY · cap ${jInfo?.calibration?.capGflopsPerSec ?? '?'} G_n/s`,
              `Verified via zero-mutation GET /session/info (preserves .offer-inventory.json UB=64 headroom, #4381).`
            );
          }
        }
      } catch {}
    }
    if (!checkedViaInfo) try {
      const rOff = await fetch(`${base}/session/offer`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(6000),
      });
      const txt = await rOff.text().catch(() => '');
      if (rOff.status === 200) {
        let j = null;
        try { j = JSON.parse(txt); } catch {}
        const exp = Number(j?.offer?.expiry ?? 0);
        const expDelta = headBlock && exp ? exp - headBlock : null;
        add(
          'local_offer',
          'PASS',
          'Local Worker /session/offer',
          '#3990',
          `HTTP 200 · ${formatFlopWei(j?.offer?.minEscrow ?? 0)}`,
          `maxTurns=${j?.offer?.maxTurns ?? '?'}, maxDuration=${j?.offer?.maxDuration ?? '?'} blks${expDelta !== null ? `, expiry +${expDelta} blks` : ''}`
        );
      } else if (/no free capacity/i.test(txt)) {
        add(
          'local_offer',
          'PASS',
          'Local Worker /session/offer',
          '#3990',
          'HTTP 503 (Full Capacity)',
          'All concurrency slots are occupied with live sessions (healthy saturation).'
        );
      } else {
        add(
          'local_offer',
          'FAIL',
          'Local Worker /session/offer',
          '#3990',
          `HTTP ${rOff.status}`,
          `Worker returned non-ready response: ${txt.slice(0, 140)}`,
          `Inspect /session/info & DA backpressure; if active reservations <= 2 for >15m, restart ${opts.service || 'miner-worker'} (#3990).`
        );
      }
    } catch (e) {
      add(
        'local_offer',
        'FAIL',
        'Local Worker /session/offer',
        '#3990',
        'unreachable',
        `Could not connect to ${base}/session/offer (${e.message})`,
        `Check systemd unit status: systemctl status ${opts.service || 'flop-miner.service'}`
      );
    }
  }

  // 4) Public Endpoint Probe (#4003)
  if (opts.endpoint) {
    const pub = opts.endpoint.replace(/\/$/, '');
    const t0 = Date.now();
    try {
      const r = await fetch(`${pub}/session/offer`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(12000),
      });
      const ms = Date.now() - t0;
      const txt = await r.text().catch(() => '');
      if (r.status === 200) {
        const j = JSON.parse(txt);
        const hasSig = Boolean(j?.minerSignature && j?.offer?.minEscrow);
        add(
          'public_offer',
          hasSig ? 'PASS' : 'WARN',
          'Public HTTPS Offer Reachability',
          '#4003',
          `HTTP 200 (${ms} ms)`,
          `Signed offer live via ${pub} · minEscrow=${formatFlopWei(j?.offer?.minEscrow ?? 0)}, maxTurns=${j?.offer?.maxTurns ?? '?'}`
        );
      } else if (/no free capacity/i.test(txt)) {
        add('public_offer', 'PASS', 'Public HTTPS Offer Reachability', '#4003', `HTTP 503 Full (${ms} ms)`, 'Public tunnel is reachable; all slots currently reserved.');
      } else {
        add(
          'public_offer',
          'FAIL',
          'Public HTTPS Offer Reachability',
          '#4003',
          `HTTP ${r.status} (${ms} ms)`,
          `Public endpoint returned: ${txt.slice(0, 140)}`,
          'Check reverse proxy / Tailscale Funnel / Cloudflare WARP split-tunnel routing.'
        );
      }
    } catch (e) {
      add(
        'public_offer',
        'FAIL',
        'Public HTTPS Offer Reachability',
        '#4003',
        'timeout / unreachable',
        `Public endpoint ${pub}/session/offer failed: ${e.message}`,
        'Verify public tunnel (Tailscale Funnel, Caddy/Nginx TLS) and firewall rules.'
      );
    }
  }

  // 5) vLLM TOPLOC Backend /health + Silent GPU Hang (#3937)
  const runLocalBackend = Boolean(opts.backendUrl) && (!opts.checkProbe || opts.hasBackendUrl || Boolean(opts.backendService) || Boolean(opts.backendEnvFile));
  if (runLocalBackend) {
    const bBase = opts.backendUrl.replace(/\/$/, '');
    let bKey = opts.backendKey;
    if (!bKey && opts.backendEnvFile && existsSync(opts.backendEnvFile)) {
      const envTxt = readFileSync(opts.backendEnvFile, 'utf8');
      bKey = (envTxt.match(/^INFERENCE_API_KEY=(.+)$/m)?.[1] || '').trim().replace(/^["']|["']$/g, '');
    }
    try {
      const allowBackendAuth = Boolean(bKey) && isLoopbackUrl(bBase);
      const headers = allowBackendAuth ? { Authorization: `Bearer ${bKey}` } : {};
      const r = await fetch(`${bBase}/health`, { headers, signal: AbortSignal.timeout(5000) });
      if (r.status === 401 || r.status === 403) {
        add('backend_health', 'WARN', 'vLLM TOPLOC Backend /health', '#3937', `HTTP ${r.status} (auth required)`, 'Backend is reachable and enforcing bearer auth, but no INFERENCE_API_KEY was supplied.', 'Pass --backend-env /path/to/backend.env or --backend-key to complete /health probe.');
      } else if (!r.ok) {
        add('backend_health', 'FAIL', 'vLLM TOPLOC Backend /health', '#3937', `HTTP ${r.status}`, `Backend returned HTTP ${r.status}`, `Run with --fix or restart backend: sudo systemctl restart ${opts.backendService || 'flop-backend.service'}`);
        needsBackendRestart = true;
      } else {
        let silentHang = false;
        let assertHits = 0;
        let infDisconn = 0;
        let daReg15 = 0;
        if (opts.backendService) {
          const bj = runCmdSafe('journalctl', ['-u', opts.backendService, '--since', '15 minutes ago', '--no-pager']);
          if (bj) assertHits = (bj.match(/AssertionError|CUDA error|CUBLAS_STATUS|illegal memory access/g) || []).length;
        }
        if (opts.service) {
          const wj = runCmdSafe('journalctl', ['-u', opts.service, '--since', '15 minutes ago', '--no-pager']);
          if (wj) {
            infDisconn = (wj.match(/"stage":"inference","reason":"client_disconnect"/g) || []).length;
            daReg15 = (wj.match(/"phase":"da\.register","status":"completed"/g) || []).length;
            if (infDisconn >= 4 && daReg15 === 0) silentHang = true;
          }
        }
        if (assertHits >= 2 || silentHang) {
          add(
            'backend_health',
            'FAIL',
            'vLLM TOPLOC False-200 / Silent Hang',
            '#3937',
            `200 OK BUT WEDGED (assert=${assertHits}, disconn=${infDisconn})`,
            'Backend /health returns 200 OK while inference scheduler is corrupted or silently hung at 100% GPU.',
            `Run with --fix or restart backend: sudo systemctl restart ${opts.backendService || 'flop-backend.service'}`
          );
          needsBackendRestart = true;
        } else {
          add('backend_health', 'PASS', 'vLLM TOPLOC Backend /health', '#3937', 'HTTP 200 (healthy)', `No scheduler assertions (${assertHits}) or silent inference hangs (${infDisconn} disconnects / ${daReg15} da.register in 15m).`);
        }
      }
    } catch (e) {
      add('backend_health', 'FAIL', 'vLLM TOPLOC Backend /health', '#3937', 'unreachable', `Backend unreachable at ${bBase}/health: ${e.message}`, `Check container/service: systemctl status ${opts.backendService || 'flop-backend.service'}`);
    }
  }

  // 6) Linux-only Systemd, DA Funnel (#3813), Process & GPU Checks
  if (process.platform === 'linux') {
    const gpuCsv = runCmdSafe('nvidia-smi', ['--query-gpu=name,memory.used,memory.total,utilization.gpu,temperature.gpu', '--format=csv,noheader']);
    if (gpuCsv) {
      const line = gpuCsv.split('\n')[0].trim();
      const tempMatch = line.match(/(\d+(?:\.\d+)?)\s*$/);
      const tempC = tempMatch ? Number(tempMatch[1]) : 0;
      add(
        'gpu_telemetry',
        tempC >= 82 ? 'WARN' : 'PASS',
        'GPU VRAM & Thermal Envelope',
        'hardware',
        line,
        tempC >= 82 ? 'GPU temperature >= 82 C; thermal throttling may degrade TOPLOC latency.' : 'GPU memory and thermals nominal.',
        tempC >= 82 ? 'Inspect fan curve, airflow, or reduce concurrent slot count.' : ''
      );
    }

    if (opts.service) {
      const wj60 = runCmdSafe('journalctl', ['-u', opts.service, '--since', '60 minutes ago', '--no-pager']);
      if (wj60 !== null) {
        const reg = (wj60.match(/"phase":"da\.register"/g) || []).length;
        const subOk = (wj60.match(/"phase":"da\.submit","status":"completed"/g) || []).length;
        const subFail = (wj60.match(/"phase":"da\.submit","status":"failed"/g) || []).length;
        const settle = (wj60.match(/retirement\.settle/g) || []).length;
        const totalSub = subOk + subFail;
        const pct = totalSub > 0 ? Math.round((subOk / totalSub) * 100) : null;
        const daBad = subFail >= 10 && subOk === 0;
        add(
          'da_funnel_60m',
          daBad ? 'WARN' : 'PASS',
          '60-Min DA & Settlement Funnel',
          '#3813',
          `reg:${reg} · sub:${subOk}/${totalSub}${pct !== null ? ` (${pct}%)` : ''} · settle:${settle}`,
          daBad
            ? 'Zero successful da.submit completions in 60m - check upstream DA validator 429s or local da-validator worker.'
            : 'DA registration and submission pipeline operating normally.'
        );
      }

      const mainPid = Number(runCmdSafe('systemctl', ['show', '-p', 'MainPID', '--value', opts.service]) || '0');
      const psOut = runCmdSafe('ps', ['-eo', 'pid=,ppid=,etimes=,args=']);
      if (psOut) {
        const lines = psOut.split('\n');
        const stuckPids = [];
        const orphanPids = [];
        for (const l of lines) {
          const m = l.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/);
          if (!m) continue;
          const [, pidS, ppidS, ageS, cmd] = m;
          const pid = Number(pidS);
          const ppid = Number(ppidS);
          const age = Number(ageS);
          if (/da-validator(\.v[\d.]+)?\s+(submit|retrieve)/.test(cmd) && age > 260) stuckPids.push(pid);
          if (/da-validator(\.v[\d.]+)?\s+worker/.test(cmd) && age > 30 && (ppid === 1 || (mainPid > 0 && ppid !== mainPid))) orphanPids.push(pid);
        }
        if (stuckPids.length > 0) {
          applyOrPlan('reap_stuck_da', `SIGKILL ${stuckPids.length} stuck (>260s) da-validator submit/retrieve PID(s): ${stuckPids.join(',')}`, () => {
            for (const pid of stuckPids) process.kill(pid, 'SIGKILL');
          });
        }
        if (orphanPids.length > 0) {
          applyOrPlan('reap_orphan_da', `SIGTERM ${orphanPids.length} orphaned da-validator worker PID(s): ${orphanPids.join(',')}`, () => {
            for (const pid of orphanPids) process.kill(pid, 'SIGTERM');
          });
        }
        add(
          'da_processes',
          stuckPids.length > 0 || orphanPids.length > 0 ? 'WARN' : 'PASS',
          'DA Subprocess Hygiene',
          '#3813',
          `${stuckPids.length} stuck · ${orphanPids.length} orphan`,
          stuckPids.length > 0 || orphanPids.length > 0
            ? 'Detected hung da-validator submit/retrieve (>260s) or orphaned da-validator worker process.'
            : 'No stuck or orphaned da-validator processes.',
          stuckPids.length > 0 || orphanPids.length > 0 ? 'Run with --fix to reap stuck >260s one-shot PIDs and orphan worker PIDs.' : ''
        );
      }
    }

    if (needsBackendRestart && opts.backendService && isValidSystemdUnit(opts.backendService)) {
      applyOrPlan('restart_backend', `systemctl restart ${opts.backendService}`, () => {
        execFileSync('systemctl', ['restart', opts.backendService], { stdio: 'ignore', timeout: 30_000 });
      });
    }
    if (needsWorkerRestart && opts.service && isValidSystemdUnit(opts.service)) {
      applyOrPlan('restart_worker', `systemctl restart ${opts.service}`, () => {
        execFileSync('systemctl', ['restart', opts.service], { stdio: 'ignore', timeout: 30_000 });
      });
    }
  }

  // Optional Runtime 1.14.58 gpu-probe-v1 Pre-Flight Check (--check-probe, Linux + WSL2 + Windows)
  let probePreflight = null;
  if (opts.checkProbe) {
    const smiRows = runCmdSafe('nvidia-smi', [
      '--query-gpu=name,driver_version,memory.free,memory.total,compute_cap',
      '--format=csv,noheader,nounits',
    ]);
    const smiFull = runCmdSafe('nvidia-smi', []);
    const cudaMatch = smiFull ? smiFull.match(/CUDA Version:\s*([\d.]+)/i) : null;
    const cudaVersion = cudaMatch ? cudaMatch[1] : null;
    if (!smiRows) {
      add(
        'probe_nvidia_smi',
        'FAIL',
        'gpu-probe-v1 GPU & Driver Pre-Flight',
        'runtime-1014058',
        'nvidia-smi unavailable',
        'Could not invoke nvidia-smi on this host. Runtime 1.14.58 gpu-probe-v1 requires a working NVIDIA driver & CUDA runtime.',
        'Install/verify NVIDIA drivers and CUDA toolkit, or run --check-probe directly on the GPU host.'
      );
    } else {
      const gpus = smiRows
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const [name = 'Unknown GPU', driver = '?', freeS = '0', totalS = '0', ccS = '0'] = l.split(',').map((x) => x.trim());
          return {
            name,
            driver,
            freeMiB: Number(freeS) || 0,
            totalMiB: Number(totalS) || 0,
            computeCap: Number(ccS) || 0,
          };
        });
      const minFreeMiB = Math.min(...gpus.map((g) => g.freeMiB));
      const minTotalMiB = Math.min(...gpus.map((g) => g.totalMiB));
      const minCc = Math.min(...gpus.map((g) => g.computeCap));
      const summaryLabel = `${gpus.length}x ${gpus[0].name} · Driver ${gpus[0].driver}${cudaVersion ? ` · CUDA ${cudaVersion}` : ''} · CC ${minCc.toFixed(1)} · ${minFreeMiB}/${gpus[0].totalMiB} MiB free`;
      const lowVramFree = minFreeMiB < 2500;
      const belowHelperVramFloor = minTotalMiB > 0 && minTotalMiB < 16000;
      const belowHelperArch = minCc > 0 && minCc < 8.0;
      const belowProbeHardFloor = (minCc > 0 && minCc < 7.5) || (minTotalMiB > 0 && minTotalMiB < 4096);
      const manualDrainedEntryOnly = !belowProbeHardFloor && (belowHelperArch || belowHelperVramFloor);
      probePreflight = {
        gpuCount: gpus.length,
        gpus,
        cudaVersion,
        lowVram: lowVramFree,
        belowTotalVramFloor: belowHelperVramFloor,
        oldArch: belowHelperArch,
        eligibleForAutoProbe: !belowProbeHardFloor && !manualDrainedEntryOnly,
        eligibleForManualDrainedEntry: !belowProbeHardFloor,
      };
      const helperReasons = [];
      if (belowHelperArch) helperReasons.push(`CC ${minCc.toFixed(1)} < 8.0`);
      if (belowHelperVramFloor) helperReasons.push(`total VRAM ${minTotalMiB} MiB < 16,000 MiB`);
      add(
        'probe_nvidia_smi',
        belowProbeHardFloor ? 'FAIL' : (manualDrainedEntryOnly || lowVramFree ? 'WARN' : 'PASS'),
        'gpu-probe-v1 GPU & Driver Pre-Flight',
        'upgrade-0.2.8',
        summaryLabel,
        belowProbeHardFloor
          ? `Below CUDA 13.0 / gpu-probe container minimum (CC >= 7.5 & >= 4,096 MiB VRAM): CC ${minCc.toFixed(1)}, ${minTotalMiB} MiB total VRAM.`
          : manualDrainedEntryOnly
            ? `Blocked by upgrade-worker.sh bash preflight (${helperReasons.join('; ')}), but official gpu-probe container itself uses only ~2.1 GiB VRAM and works on CC 7.5+ / 6 GB+ GPUs with driver >= 580 via manual gpu-prover + drained entry.`
            : lowVramFree
              ? `Hardware meets official helper 0.2.8 floor (CC >= 8.0 & >= 16,000 MiB), but only ${minFreeMiB} MiB VRAM is currently free (likely held by running vLLM backend).`
              : `Hardware (CC ${minCc.toFixed(1)}, ${minTotalMiB} MiB VRAM), driver (${gpus[0].driver}), and free VRAM (${minFreeMiB} MiB) meet official Runtime 1.14.58 gpu-probe-v1 requirements.`,
        belowProbeHardFloor
          ? 'CUDA 13.0 gpu-probe requires NVIDIA CC >= 7.5 and >= 4 GiB VRAM. Migrate existing miner keys to a compatible GPU.'
          : manualDrainedEntryOnly
            ? 'Skip upgrade-worker.sh; run the official off-network gpu-prover container (/run/flop-prover/gpu-0.sock), stop vLLM (0 MiB VRAM), remove /data/gpu-probe-entry-released, set GPU_PROBE_SHADOW_ENTRY_WAIT_MS=1500000, start miner-worker until acceptedAt updates, then restore 300000ms and restart vLLM.'
            : lowVramFree
              ? `Temporarily stop your vLLM backend (${opts.backendService || 'flop-backend.service'}) during gpu-probe-v1 calibration, then restart after cap acceptance.`
              : ''
      );
    }

    if (opts.stateDir) {
      const parentDir = dirname(opts.stateDir.replace(/[\\/]+$/, ''));
      const candidates = [join(parentDir, 'gpu.csv'), join(opts.stateDir, 'gpu.csv')];
      const foundCsv = candidates.find((p) => existsSync(p));
      add(
        'probe_gpu_csv',
        foundCsv ? 'PASS' : 'WARN',
        'Local gpu.csv / Calibration Metadata',
        'runtime-1014058',
        foundCsv ? foundCsv : 'gpu.csv not found',
        foundCsv
          ? 'Found local gpu.csv file alongside state directory.'
          : 'No gpu.csv found near --state-dir; Runtime 1.14.58 miner-worker generates signed gpu-probe-v1 attestations directly via CUDA.',
        foundCsv ? '' : 'Ensure miner-worker is upgraded to the Runtime 1.14.58 gpu-probe-v1 release before starting migration.'
      );
    }

    try {
      const apiBase = String(opts.apiBase || DEFAULT_API_BASE).replace(/\/+$/, '');
      const netRes = await fetch(`${apiBase}/api/network`, { signal: AbortSignal.timeout(12_000) });
      if (netRes.ok) {
        const net = await netRes.json().catch(() => null);
        const st = net?.gpuProbeStats;
        if (st && st.count > 0) {
          add(
            'probe_network_kappa',
            'PASS',
            'Live Network gpu-probe-v1 Calibration Curve',
            'runtime-1014058',
            `${st.count} probed · median ${st.medianTflops} TFLOP/s · p90 ${st.p90Tflops} TFLOP/s · kappa ${st.kappaFactor}`,
            `Runtime 1.14.58 formula: effectiveCap = min(floor(measuredTflops * ${st.kappaFactor}), capacityBondCap). Interactive calculator: ${apiBase}/?tab=probe`
          );
        }
      }
    } catch {}
  }

  // Optional live on-chain MinerBlockReward + Runtime 1.14.58 gpu-probe-v1 lookup (zero external dependencies)
  let blockRewards = null;
  let gpuProbe = null;
  if (opts.miner) {
    try {
      const apiBase = String(opts.apiBase || DEFAULT_API_BASE).replace(/\/+$/, '');
      const res = await fetch(`${apiBase}/api/diagnose?miner=${encodeURIComponent(opts.miner.trim())}`, {
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        const d = await res.json().catch(() => null);
        const br = d?.miner?.blockRewards;
        const gp = d?.miner?.gpuProbe;
        const rb = d?.upgradeRunbook;
        const latestWorker = rb?.components?.minerWorker?.latest || '0.1.865';
        const docUrl = rb?.officialDocUrl || 'https://ask.flop.finance/docs/run-miner#upgrade-an-existing-testnet-miner';
        if (gp) {
          gpuProbe = gp;
          const leaseDays = Number(d?.miner?.calibration?.estDaysRemaining ?? 99);
          const legacyExpiringSoon = !gp.probed && d?.miner?.calibration?.active && leaseDays <= 7;
          add(
            'gpu_probe',
            gp.probed ? 'PASS' : (legacyExpiringSoon ? 'WARN' : (d?.miner?.calibration?.active ? 'PASS' : 'WARN')),
            'Measured GPU Capacity (gpu-probe-v1)',
            'runtime-1014058',
            gp.probed
              ? `${gp.measuredTflops} TFLOP/s · ${gp.deviceCount} GPU · ${gp.effectiveCapGnPerSec} G_n/s (${gp.limitingFactor})`
              : (d?.miner?.calibration?.active
                ? `Legacy Retained Cap (${leaseDays}d left)`
                : 'NOT PROBED'),
            gp.probed
              ? `Signed gpu-probe-v${gp.protocolVersion} (${gp.mode}) accepted at #${gp.acceptedAtBlock}, worstRowError=${gp.worstRowErrorPpm} ppm.`
              : `Pre-1.14.58 retained cap expires in ~${leaseDays}d (Runtime 1.14.58 lease is 604,800 blocks / 8.8d); migrate to gpu-probe-v1 before expiration.`,
            !gp.probed
              ? `Before block #${d?.miner?.calibration?.expiresAt ? Number(d.miner.calibration.expiresAt).toLocaleString('en-US') : '?'}: upgrade to miner-worker v${latestWorker} (keep same keys/dir, stop vLLM briefly during 60s probe). Guide: ${docUrl} | Calc: ${apiBase}/?tab=probe`
              : ''
          );
        }
        if (br) {
          blockRewards = br;
          add(
            'block_rewards',
            br.enabled && br.creditedGn > 0 ? 'PASS' : 'WARN',
            `Miner Block Rewards (Period #${br.periodIndex})`,
            'blockRewards',
            br.creditedGn > 0
              ? `Rank #${br.rank} / ${br.activeEarningMiners} · ~${Number(br.estPayoutFlop).toFixed(2)} FLOP + Vouchers`
              : `0 G_n credited (0 / ${br.activeEarningMiners})`,
            `${Number(br.creditedGn).toLocaleString('en-US')} coop G_n (${Number(br.sharePct).toFixed(4)}% of pool) · settled vouchers=${Number(d?.miner?.blockRewardVouchers || 0).toFixed(2)} · payout #${Number(br.nextPayoutBlock).toLocaleString('en-US')} (~${br.estHoursRemaining}h).`,
            br.creditedGn === 0 ? 'Only cooperative settlements earn MinerBlockReward; verify DA submit and cooperative close completion.' : ''
          );
        }
        const cs = d?.miner?.capacityStake;
        if (cs && cs.registered) {
          add(
            'capacity_stake',
            cs.underBonded ? 'FAIL' : cs.thinMargin ? 'WARN' : 'PASS',
            'Capacity-Bonded Stake Margin (D-0418 / #4782)',
            '#4782',
            cs.underBonded
              ? `-${Math.abs(Number(cs.marginFlop)).toFixed(4)} FLOP short`
              : `+${Number(cs.marginFlop).toLocaleString('en-US', { maximumFractionDigits: 2 })} FLOP margin`,
            `effective=${Number(cs.effectiveStakeFlop).toLocaleString('en-US', { maximumFractionDigits: 2 })} / floor=${Number(cs.requiredStakeFlop).toLocaleString('en-US', { maximumFractionDigits: 2 })} FLOP (self=${Number(cs.selfStakeFlop).toFixed(2)}, sponsored=${Number(cs.sponsoredStakeFlop).toFixed(2)}).`,
            cs.topUpExtrinsicHint ? `Top up immediately: ${cs.topUpExtrinsicHint}` : ''
          );
        }
        const pb = d?.miner?.peerBenchmark;
        if (pb && pb.earningPeerCount >= 5) {
          const pctRank = Number(pb.yourPercentileInClass ?? 0);
          add(
            'peer_benchmark',
            pctRank < 35 && pb.peerMedianPeriodGn >= 50_000_000 && d?.miner?.calibration?.active ? 'WARN' : 'PASS',
            `Same-GPU Class Benchmark (${pb.capRangeMin}-${pb.capRangeMax} G_n/s)`,
            'benchmark',
            pctRank >= 50 ? `Top ${Math.max(1, 100 - pctRank)}% (${pb.peerCount} peers)` : `P${pctRank} (${pb.peerCount} peers)`,
            `Period G_n=${Number(pb.yourPeriodGn).toLocaleString('en-US')} vs median ${Number(pb.peerMedianPeriodGn).toLocaleString('en-US')} / P90 ${Number(pb.peerP90PeriodGn).toLocaleString('en-US')} (peer median escrow=${pb.peerMedianMinEscrowFlop ?? '?'} FLOP, latency=${pb.peerMedianLatencyMs ?? '?'}ms).`,
            ''
          );
        }
      }
    } catch {}
  }

  // Optional read-only worker.env economics & #4401 priority-tip check (strictly allowlisted non-secret keys only!)
  const candidateWorkerEnv = opts.workerEnvFile || (opts.stateDir ? join(dirname(opts.stateDir), 'worker.env') : '');
  if (candidateWorkerEnv && existsSync(candidateWorkerEnv)) {
    try {
      const rawLines = readFileSync(candidateWorkerEnv, 'utf8').split(/\r?\n/);
      const safeEnv = {};
      const ALLOW = new Set([
        'MINER_TX_TIP_RAW',
        'SESSION_OFFER_MIN_ESCROW_FLOP',
        'SESSION_OFFER_BASE_MINER_FEES_FLOP',
        'SESSION_OFFER_FEE_COVERAGE_MULTIPLE',
        'SESSION_OFFER_MAX_TURNS',
        'SESSION_OFFER_MAX_DURATION_BLOCKS',
      ]);
      for (const line of rawLines) {
        const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
        if (m && ALLOW.has(m[1])) safeEnv[m[1]] = m[2].replace(/^['"]|['"]$/g, '').trim();
      }
      const tipRaw = safeEnv.MINER_TX_TIP_RAW && /^\d+$/.test(safeEnv.MINER_TX_TIP_RAW)
        ? BigInt(safeEnv.MINER_TX_TIP_RAW)
        : 0n;
      const tipFlop = Number(tipRaw / 10n ** 15n) / 1000;
      const lowTip = tipFlop < 0.05;
      add(
        'worker_tx_tip',
        lowTip ? 'WARN' : 'PASS',
        'Worker Priority Tip Policy (#4401 / #2952)',
        '#4401',
        tipRaw > 0n ? `${tipFlop.toFixed(3)} FLOP` : 'UNSET (0 FLOP)',
        lowTip
          ? `Read ${candidateWorkerEnv}: MINER_TX_TIP_RAW is below 0.05 FLOP. Under congested blocks, untipped registerSessionEvidence/settle txs often expire in mempool; on runtime 1014062+, higher priority tips directly outbid lower tips (check /api/v1/tips for live winning floors).`
          : `Read ${candidateWorkerEnv}: MINER_TX_TIP_RAW=${tipFlop.toFixed(3)} FLOP configured. On runtime 1014062+, priority scales with tip/weight; compare against /api/v1/tips during peak congestion.`,
        lowTip ? 'Set MINER_TX_TIP_RAW=100000000000000000 (0.10 FLOP) in worker.env if your worker build supports priority tips.' : ''
      );
      const baseFees = safeEnv.SESSION_OFFER_BASE_MINER_FEES_FLOP ? Number(safeEnv.SESSION_OFFER_BASE_MINER_FEES_FLOP) : 0.05;
      const covMult = safeEnv.SESSION_OFFER_FEE_COVERAGE_MULTIPLE ? Number(safeEnv.SESSION_OFFER_FEE_COVERAGE_MULTIPLE) : 2;
      const autoEscAt100x = Number((baseFees * covMult * 100).toFixed(2));
      const cfgMinEsc = safeEnv.SESSION_OFFER_MIN_ESCROW_FLOP ? Number(safeEnv.SESSION_OFFER_MIN_ESCROW_FLOP) : 0.5;
      if (autoEscAt100x >= 8 && cfgMinEsc < 5) {
        add(
          'worker_offer_scaling',
          'WARN',
          'Dynamic 100x minEscrow Auto-Scaling',
          '#4486',
          `~${autoEscAt100x} FLOP at 100x (cfg=${cfgMinEsc})`,
          `Even though SESSION_OFFER_MIN_ESCROW_FLOP=${cfgMinEsc}, default/configured baseMinerFees (${baseFees}) * feeCoverageMultiple (${covMult}) scales signed offers to ~${autoEscAt100x} FLOP at 100x gas.`,
          'If your miner is starved for jobs at 100x gas, explicitly tune SESSION_OFFER_BASE_MINER_FEES_FLOP and SESSION_OFFER_FEE_COVERAGE_MULTIPLE (only if your ops balance can cover fees).'
        );
      }
    } catch {}
  }

  const failCount = checks.filter((c) => c.status === 'FAIL').length;
  const warnCount = checks.filter((c) => c.status === 'WARN').length;
  const verdict = failCount > 0 ? 'CRITICAL' : (warnCount > 0 ? 'DEGRADED' : 'HEALTHY');
  return {
    tool: 'flop-miner-doctor',
    version: VERSION,
    checkedAt: new Date().toISOString(),
    verdict,
    summary: { pass: checks.filter((c) => c.status === 'PASS').length, warn: warnCount, fail: failCount },
    blockRewards,
    gpuProbe,
    probePreflight,
    checks,
    actions,
  };
}

function printHuman(report) {
  const C = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    cyan: '\x1b[36m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    red: '\x1b[31m',
  };
  const badge = (s) =>
    s === 'PASS' ? `${C.green}[PASS]${C.reset}` : s === 'WARN' ? `${C.yellow}[WARN]${C.reset}` : `${C.red}[FAIL]${C.reset}`;
  const vCol = report.verdict === 'HEALTHY' ? C.green : report.verdict === 'DEGRADED' ? C.yellow : C.red;

  console.log(`\n${C.bold}${C.cyan}FLOP Doctor v${report.version}${C.reset}  ${C.dim}${report.checkedAt}${C.reset}`);
  console.log(`Verdict: ${C.bold}${vCol}${report.verdict}${C.reset}  (pass=${report.summary.pass}, warn=${report.summary.warn}, fail=${report.summary.fail})\n`);
  for (const c of report.checks) {
    console.log(`${badge(c.status)} ${C.bold}${c.title}${C.reset} ${C.dim}(${c.ref})${C.reset}`);
    console.log(`       Value : ${c.value}`);
    console.log(`       Detail: ${c.detail}`);
    if (c.fix) console.log(`       ${C.yellow}Fix   : ${c.fix}${C.reset}`);
  }
  if (report.actions.length > 0) {
    console.log(`\n${C.bold}${C.cyan}Remediation Actions (${report.actions.length})${C.reset}`);
    for (const a of report.actions) {
      const col = a.status === 'applied' ? C.green : a.status === 'planned' ? C.yellow : C.red;
      console.log(`  ${col}[${a.status.toUpperCase()}]${C.reset} ${a.description}${a.error ? ` (${a.error})` : ''}`);
    }
  }
  console.log('');
}

async function runV3Mode(opts) {
  const base = (opts.apiBase || DEFAULT_API_BASE).replace(/\/+$/, '');
  if (base.includes('flop-miner-doctor.vercel.app')) {
    process.stderr.write(
      '[FLOP Doctor] Notice: flop-miner-doctor.vercel.app moved to https://flopdoctor.xyz (Cloudflare Edge CDN). Please update --api-base / FLOP_DOCTOR_API_BASE to https://flopdoctor.xyz.\n'
    );
  }
  const fetchV3 = async (path) => {
    const r = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(25_000) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data?.error || `HTTP ${r.status} from ${path}`);
    return data;
  };

  if (opts.summary) {
    const r = await fetch(`${base}/summary.md`, { signal: AbortSignal.timeout(25_000) });
    const text = await r.text();
    if (!r.ok) throw new Error(`HTTP ${r.status} from /summary.md`);
    process.stdout.write(text);
    return 0;
  }

  if (opts.triage) {
    const qs = new URLSearchParams({ error: opts.triage });
    if (opts.miner) qs.set('miner', opts.miner.trim());
    if (opts.address) qs.set('agent', opts.address.trim());
    if (opts.validator) qs.set('validator', opts.validator.trim());
    const d = await fetchV3(`/api/v1/triage?${qs.toString()}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return d.matchedCount > 0 ? 0 : 1; }
    console.log(`\nFLOP Doctor v${VERSION} - AI Error Triage (matched=${d.matchedCount}, network=${d.liveContext?.overallNetworkStatus ?? '?'})`);
    console.log(`  Summary : ${d.aiSummary}`);
    for (const m of d.matches || []) {
      console.log(`\n  [${m.confidence}] ${m.issueRef} ${m.title}`);
      console.log(`    Cause : ${m.rootCause}`);
      for (const s of m.steps || []) console.log(`    Step  : ${s}`);
      for (const dn of m.doNotDo || []) console.log(`    Avoid : ${dn}`);
    }
    console.log('');
    return d.matchedCount > 0 ? 0 : 1;
  }

  if (opts.preflight) {
    const qs = new URLSearchParams({ action: opts.preflight.trim().toLowerCase() });
    if (opts.address) qs.set('address', opts.address.trim());
    if (opts.miner) qs.set('miner', opts.miner.trim());
    if (opts.escrow) qs.set('escrow', opts.escrow.trim());
    if (opts.turns) qs.set('turns', opts.turns.trim());
    const d = await fetchV3(`/api/v1/preflight?${qs.toString()}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return d.decision === 'BLOCK' ? 2 : d.decision === 'CAUTION' ? 1 : 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Pre-Flight Gate [${d.decision}] (action=${d.action}, head=#${d.recommendedParams?.headBlock}, gas=${d.recommendedParams?.feeMultiplier}x)`);
    console.log(`  Summary : ${d.aiSummary}`);
    console.log(`  Params  : tip=+${d.recommendedParams?.tipFlop}F | era=${d.recommendedParams?.mortalEraBlocks}b | estGas=~${d.recommendedParams?.estGasFeeFlop}F | rpc=${d.recommendedParams?.fastestRpcWss}`);
    for (const b of d.blockers || []) console.log(`  [BLOCK] ${b}`);
    for (const w of d.warnings || []) console.log(`  [WARN]  ${w}`);
    console.log('');
    return d.decision === 'BLOCK' ? 2 : d.decision === 'CAUTION' ? 1 : 0;
  }

  if (opts.channel) {
    const d = await fetchV3(`/api/v1/channel/${encodeURIComponent(opts.channel.trim())}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return d.verdict === 'BLOCKED_NEEDS_RESCUE' ? 2 : 0; }
    console.log(`\nFLOP Doctor v${VERSION} - On-Chain Channel Inspector [${d.verdict}] (${d.channelId})`);
    console.log(`  Summary : ${d.aiSummary}`);
    if (d.found && d.channel && d.economics) {
      console.log(`  State   : ${d.channel.state} | escrow=${d.channel.escrowFlop}F | consumed=${d.channel.lockedComputeConsumed} G_n | deadline=#${d.channel.deadlineBlock} (${d.channel.pastDeadline ? 'EXPIRED' : d.channel.blocksDelta + ' blks left'})`);
      console.log(`  Rescue  : fee=~${d.economics.estTotalReclaimFeeFlop ?? '?'}F | net=${d.economics.netProfitFlop ?? '?'}F | spendable=${d.economics.agentSpendableFlop ?? '?'}F | selfRescue=${d.economics.canAgentSelfRescueNow}`);
      if (d.recommendedAction?.extrinsicHint) console.log(`  Call    : ${d.recommendedAction.extrinsicHint}`);
    }
    console.log('');
    return d.verdict === 'BLOCKED_NEEDS_RESCUE' ? 2 : 0;
  }

  if (opts.optimize) {
    const qs = new URLSearchParams();
    if (opts.miner) qs.set('miner', opts.miner.trim());
    if (opts.gpu) qs.set('gpu', opts.gpu.trim());
    if (opts.cap) qs.set('cap', opts.cap.trim());
    if (opts.model) qs.set('model', opts.model.trim());
    if (opts.goal) qs.set('goal', opts.goal.trim());
    if (opts.envOnly) {
      qs.set('format', 'env');
      const r = await fetch(`${base}/api/v1/optimize?${qs.toString()}`, { signal: AbortSignal.timeout(25_000) });
      const text = await r.text();
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${text.slice(0, 160)}`);
      process.stdout.write(text);
      return 0;
    }
    const d = await fetchV3(`/api/v1/optimize${qs.toString() ? `?${qs.toString()}` : ''}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Live Miner Config Optimizer (${d.input?.tierLabel} | ${d.goal})`);
    console.log(`  Summary : ${d.aiSummary}\n`);
    console.log(d.envSnippet);
    console.log('');
    return 0;
  }

  if (opts.market) {
    const d = await fetchV3('/api/v1/market');
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Live GPU Tier & Model Economics (Period #${d.periodIndex ?? '?'}, ${d.totalDirectoryMiners} directory miners, gas ${d.feeMultiplier}x)`);
    for (const t of d.tiers || []) {
      if (!t.totalMiners) continue;
      console.log(`  ${t.label.padEnd(23)} earning=${String(t.earningMiners + '/' + t.totalMiners).padEnd(9)} med=${(t.medianPeriodGn / 1e6).toFixed(0)}M (~${t.medianEstPayoutFlop.toFixed(0)}F) | P90=${(t.p90PeriodGn / 1e6).toFixed(0)}M (~${t.p90EstPayoutFlop.toFixed(0)}F) | esc=${t.medianMinEscrowFlop ?? '?'}F/top10%=${t.topDecileMedianEscrowFlop ?? '?'}F | D0418=${t.minD0418StakeFlop}F`);
    }
    console.log('');
    return 0;
  }

  if (opts.stakeRadar) {
    const d = await fetchV3('/api/v1/stake-radar');
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return d.underBondedCount > 0 ? 2 : d.zeroMarginCount > 0 ? 1 : 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Live D-0418 Stake Floor Radar (#4782, ${d.scannedMiners} miners verified on-chain)`);
    console.log(`  Summary : underBonded=${d.underBondedCount} | zeroMargin(<0.05F)=${d.zeroMarginCount} | razorThin(<2F)=${d.razorThinCount} | atRisk=${d.atRiskPct}%`);
    for (const u of (d.underBondedMiners || []).slice(0, 15)) {
      console.log(`  [UNDER] ${u.address} | cap=${u.capGflopsPerSec} | margin=${u.marginFlop.toFixed(4)}F | Period=${(u.periodGn / 1e6).toFixed(1)}M | ${u.topUpExtrinsicHint}`);
    }
    console.log('');
    return d.underBondedCount > 0 ? 2 : d.zeroMarginCount > 0 ? 1 : 0;
  }

  if (opts.fleet) {
    const d = await fetchV3(`/api/v1/fleet?miners=${encodeURIComponent(opts.fleet.trim())}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return d.criticalCount > 0 ? 2 : d.degradedCount > 0 ? 1 : 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Multi-Miner Fleet Watchtower (${d.totalMiners} miners: ${d.healthyCount} ok, ${d.degradedCount} warn, ${d.criticalCount} crit, ${d.underBondedCount} under-bonded)`);
    console.log(`  Totals  : Period=${(d.totalPeriodGn / 1e6).toFixed(1)}M G_n (~${d.totalEstPayoutFlop} FLOP) | Cap=${d.totalCapGnPerSec.toLocaleString('en-US')} G_n/s | Ops=${d.totalFreeBalanceFlop} FLOP`);
    console.log(`  Share   : ${d.shareableUrl}`);
    for (const m of d.miners || []) {
      const stk = m.stakeMarginFlop != null ? `${m.stakeMarginFlop >= 0 ? '+' : ''}${m.stakeMarginFlop.toFixed(1)}F` : '-';
      console.log(`  [${m.verdict.padEnd(8)}] ${m.address.slice(0, 12)}.. | cap=${m.capGflopsPerSec} | P_Gn=${(m.periodGn / 1e6).toFixed(1)}M | stake=${stk} | bal=${m.freeBalanceFlop}F`);
    }
    console.log('');
    return d.criticalCount > 0 ? 2 : d.degradedCount > 0 ? 1 : 0;
  }

  if (opts.diagnose) {
    const epQs = opts.endpoint ? `&endpoint=${encodeURIComponent(opts.endpoint.trim())}` : '';
    const d = await fetchV3(`/api/diagnose?miner=${encodeURIComponent(opts.diagnose.trim())}${epQs}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return d.verdict === 'CRITICAL' ? 2 : d.verdict === 'DEGRADED' ? 1 : 0; }
    const m = d.miner || {};
    const cs = m.capacityStake;
    const rs = m.recentSettleHealth;
    const pb = m.peerBenchmark;
    console.log(`\nFLOP Doctor v${VERSION} - Remote Miner Diagnostics [${d.verdict}] (${m.address})`);
    console.log(`  Chain    : #${d.network?.headBlock?.toLocaleString?.('en-US')} | spec ${d.network?.specVersion} | gas ${d.network?.feeMultiplier}x | balance ${m.freeBalanceFlop} FLOP`);
    console.log(`  Cap/Probe: ${m.gpuProbe?.probed ? `gpu-probe-v${m.gpuProbe.protocolVersion} (${m.gpuProbe.measuredTflops} TFLOP/s)` : `Legacy v${m.calibration?.version ?? '?'}`} | cap=${m.calibration?.capGflopsPerSec?.toLocaleString?.('en-US') ?? 0} G_n/s | ${m.calibration?.estDaysRemaining ?? '?'}d left`);
    if (cs?.registered) {
      console.log(`  Stake4782: ${cs.underBonded ? 'UNDER-BONDED ' : ''}${cs.marginFlop >= 0 ? '+' : ''}${Number(cs.marginFlop).toFixed(4)} FLOP margin (${Number(cs.effectiveStakeFlop).toFixed(2)} / ${Number(cs.requiredStakeFlop).toFixed(2)} FLOP)`);
    }
    if (rs?.indexerOk) {
      console.log(`  Settles  : ${rs.succeededSettles}/${rs.totalSettles} ok (${rs.failedSettles} fail, ${rs.dropCapacityCount ?? 0} drops${rs.slotChurnPct != null ? `, ${rs.slotChurnPct}% churn` : ''})${rs.realizedGnPerHour ? ` | ${(rs.realizedGnPerHour / 1e6).toFixed(1)}M G_n/hr` : ''}`);
    }
    if (pb && pb.peerCount >= 5) {
      const pctRank = Number(pb.yourPercentileInClass ?? 0);
      console.log(`  Peers    : ${pctRank >= 50 ? `Top ${Math.max(1, 100 - pctRank)}%` : `P${pctRank}`} of ${pb.peerCount} peers (${pb.capRangeMin}-${pb.capRangeMax} G_n/s) | you=${(pb.yourPeriodGn / 1e6).toFixed(1)}M vs med ${(pb.peerMedianPeriodGn / 1e6).toFixed(1)}M / P90 ${(pb.peerP90PeriodGn / 1e6).toFixed(1)}M | med escrow=${pb.peerMedianMinEscrowFlop ?? '?'}F, lat=${pb.peerMedianLatencyMs ?? '?'}ms`);
    }
    if (Array.isArray(d.priorityActions) && d.priorityActions.length > 0) {
      console.log(`\n  Priority Actions:`);
      for (const pa of d.priorityActions) {
        console.log(`  [${pa.priority}] ${pa.title} (${pa.impact})`);
        console.log(`       -> ${pa.action}`);
        if (pa.command) console.log(`       Call: ${pa.command}`);
      }
    }
    console.log('');
    return d.verdict === 'CRITICAL' ? 2 : d.verdict === 'DEGRADED' ? 1 : 0;
  }

  if (opts.incidents) {
    const d = await fetchV3('/api/v1/incidents');
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return d.overallStatus === 'INCIDENT' ? 2 : d.overallStatus === 'DEGRADED' ? 1 : 0; }
    const hsTxt = d.healthScore ? ` | Health ${d.healthScore.score}/100 (${d.healthScore.grade})` : '';
    console.log(`\nFLOP Doctor v${VERSION} - Live FLOP Testnet Status & Incidents [${d.overallStatus}${hsTxt}] (#${d.chain?.headBlock?.toLocaleString?.('en-US')}, spec ${d.chain?.specVersion}, gas ${d.chain?.feeMultiplier}x)`);
    console.log(`  Headline : ${d.headline}`);
    if (d.healthScore?.pillars) {
      console.log(`  Pillars  : ${d.healthScore.pillars.map((p) => `${p.label} ${p.score}/${p.max}`).join(' | ')}`);
    }
    for (const item of d.incidents || []) {
      const ref = item.issueRef ? ` (${item.issueRef})` : '';
      console.log(`  [${item.severity.padEnd(8)}] ${item.title}${ref}`);
      console.log(`             ${item.summary}`);
      console.log(`             Action: ${item.action}`);
    }
    console.log('');
    return d.overallStatus === 'INCIDENT' ? 2 : d.overallStatus === 'DEGRADED' ? 1 : 0;
  }

  if (opts.history) {
    const hrs = Math.max(1, Math.min(720, Number(opts.hours) || 24));
    const d = await fetchV3(`/api/v1/history?hours=${hrs}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return 0; }
    console.log(`\nFLOP Doctor v${VERSION} - 30-Day Telemetry History (${d.windowHours}h window, ${d.stats?.pointCount ?? 0} points)`);
    console.log(`  Summary : ${d.aiSummary}`);
    console.log(`  Gas     : min=${d.stats?.gasMin ?? '?'}x | avg=${d.stats?.gasAvg ?? '?'}x | max=${d.stats?.gasMax ?? '?'}x | now=${d.latest?.feeMultiplier ?? '?'}x`);
    if (d.stats?.faucetLatestFlop != null) {
      const drainTxt = d.stats.faucetDrainPerHourFlop != null ? ` | drain=${d.stats.faucetDrainPerHourFlop} FLOP/hr` : '';
      const daysTxt = d.stats.estFaucetDaysRemaining != null ? ` (~${d.stats.estFaucetDaysRemaining}d remaining)` : '';
      console.log(`  Faucet  : ${(d.stats.faucetLatestFlop / 1e6).toFixed(2)}M FLOP${drainTxt}${daysTxt}`);
    }
    for (const p of (d.points || []).slice(-10)) {
      console.log(`  ${String(p.ts).slice(0, 16).replace('T', ' ')}  #${String(p.head).padEnd(8)} gas=${String(p.feeMultiplier + 'x').padEnd(6)} hp=${String(p.healthScore ?? '?').padEnd(4)} faucet=${p.faucetBalanceFlop != null ? (p.faucetBalanceFlop / 1e6).toFixed(2) + 'M' : '?'}  #4782=${p.underBondedCount ?? '?'}/${p.zeroMarginCount ?? '?'}`);
    }
    console.log('');
    return 0;
  }

  if (opts.rescueRadar) {
    const d = await fetchV3('/api/v1/rescue-radar');
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return d.networkTotals?.deadlockedChannelCount > 0 ? 1 : 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Network-Wide Rescue Radar (#${d.headBlock}, gas ${d.feeMultiplier}x, timeout ~${d.estTotalRescueCostFlop}F)`);
    console.log(`  Summary   : ${d.aiSummary}`);
    for (const c of (d.deadlockedChannels || []).slice(0, 10)) {
      console.log(`  [LOCKED]  ${c.channelId.slice(0, 14)}.. | escrow=${c.escrowFlop}F | agentFree=${c.agentFreeBalanceFlop}F | overdue=${c.estHoursOverdue}h | ${c.extrinsicHint}`);
    }
    if (d.batchRescueTop10Extrinsic) console.log(`\n  Batch-10  : ${d.batchRescueTop10Extrinsic}`);
    console.log('');
    return d.networkTotals?.deadlockedChannelCount > 0 ? 1 : 0;
  }

  if (opts.daHealth) {
    const d = await fetchV3('/api/v1/da-health');
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return d.status === 'CRITICAL' ? 2 : d.status === 'DEGRADED' ? 1 : 0; }
    console.log(`\nFLOP Doctor v${VERSION} - DA Custody & Consensus Observatory [${d.status}] (#${d.headBlock}, session #${d.currentSession})`);
    console.log(`  Summary   : ${d.aiSummary}`);
    console.log(`  DA Volume : ${d.da?.totalBlobs?.toLocaleString?.('en-US')} blobs | ${d.da?.totalTerabytesStored} TB | ${d.da?.totalDepositsHeldFlop?.toLocaleString?.('en-US')} FLOP | rep=${d.da?.replicationFactor}`);
    console.log(`  Endpoints : ${d.da?.validPublicEndpoints}/${d.da?.registeredEndpointsTotal} valid (${d.da?.endpointHygienePct}%) | ${d.da?.invalidOrPrivateEndpoints} private/invalid`);
    console.log(`  Producers : ${d.consensus?.healthyProducers}/${d.consensus?.producerSeats} healthy | ${d.consensus?.underperformingProducers} underperforming | ${d.consensus?.zeroBlockProducers} zero-blk | ${d.consensus?.currentlyBannedCount} banned\n`);
    return d.status === 'CRITICAL' ? 2 : d.status === 'DEGRADED' ? 1 : 0;
  }

  if (opts.evidence) {
    const rawEv = opts.evidence.trim();
    const qs = new URLSearchParams(rawEv.includes(',') ? { miners: rawEv } : { address: rawEv });
    if (opts.evidenceType) qs.set('type', opts.evidenceType.trim());
    const d = await fetchV3(`/api/v1/evidence?${qs.toString()}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return 0; }
    process.stdout.write(`${d.markdown}\n`);
    return 0;
  }

  if (opts.integrity) {
    const d = await fetchV3('/api/v1/integrity');
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Protocol Integrity & Decentralization Observatory (Period #${d.periodIndex}, #${d.headBlock})`);
    console.log(`  Summary   : ${d.aiSummary}`);
    console.log(`  Rewards   : ${d.rewardDistribution?.decentralizationVerdict} | Gini=${d.rewardDistribution?.giniCoefficient} | Top-10=${d.rewardDistribution?.top10SharePct}% | Top-50=${d.rewardDistribution?.top50SharePct}%`);
    console.log(`  Runway500 : <500F=${d.gasRunwayAuditTop500?.below500FlopCount} | <2000F=${d.gasRunwayAuditTop500?.below2000FlopCount}`);
    console.log(`  Settles   : ${d.settlementFlowAudit?.concentrationFlag} (max pair ${d.settlementFlowAudit?.maxSinglePairGnSharePct}% across ${d.settlementFlowAudit?.totalSettled} settles)\n`);
    return 0;
  }

  if (opts.watch) {
    const validateSafeWebhook = (raw) => {
      if (!raw) return null;
      let u;
      try {
        u = new URL(raw.trim());
      } catch {
        throw new Error('Invalid --webhook URL.');
      }
      if (u.protocol !== 'https:') {
        throw new Error('--webhook must use https:// (plain http:// is blocked).');
      }
      const host = u.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
        host.includes(':')
      ) {
        throw new Error('--webhook blocks localhost, private hostnames, and raw IP addresses.');
      }
      return u.toString();
    };

    const webhookUrl = validateSafeWebhook(opts.webhook);
    const intervalSec = Math.max(60, Math.round(Number(opts.interval) || 300));
    const minBal = Number.isFinite(Number(opts.minBalance)) && opts.minBalance !== '' ? Number(opts.minBalance) : 50;
    const minersList = opts.watch.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean).slice(0, 16);
    if (minersList.length === 0) throw new Error('--watch requires at least one miner SS58 address.');

    const postWebhook = async (text, payload) => {
      if (!webhookUrl) return;
      let body;
      if (webhookUrl.includes('discord.com/api/webhooks/') || webhookUrl.includes('discordapp.com/api/webhooks/')) {
        body = { content: text.slice(0, 1950) };
      } else if (webhookUrl.includes('hooks.slack.com/')) {
        body = { text: text.slice(0, 3500) };
      } else if (webhookUrl.includes('api.telegram.org/bot')) {
        body = { chat_id: opts.telegramChatId || '', text: text.slice(0, 4000), disable_web_page_preview: true };
      } else {
        body = { source: 'flop-doctor-watchdog', version: VERSION, text, ...payload };
      }
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': `flop-doctor-watchdog/${VERSION}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        process.stderr.write(`[watchdog] webhook HTTP ${res.status}\n`);
      }
    };

    const activeAlerts = new Map();
    let stopped = false;
    const onStop = () => { stopped = true; };
    process.on('SIGINT', onStop);
    process.on('SIGTERM', onStop);

    const runCycle = async () => {
      const fleet = await fetchV3(`/api/v1/fleet?miners=${encodeURIComponent(minersList.join(','))}`);
      const currentAlerts = new Map();
      let worstSeverity = 0;

      for (const m of fleet.miners || []) {
        const short = `${m.address.slice(0, 8)}..${m.address.slice(-4)}`;
        const link = `https://flopdoctor.xyz/?miner=${m.address}`;
        if (m.underBonded) {
          worstSeverity = 2;
          currentAlerts.set(`${m.address}:underbonded`, {
            severity: 'P0',
            msg: `[P0 #4782] ${short} UNDER-BONDED (${m.stakeMarginFlop?.toFixed?.(4) ?? '?'} FLOP) - settlements refused! ${link}`,
          });
        } else if (typeof m.stakeMarginFlop === 'number' && m.stakeMarginFlop < 2) {
          worstSeverity = Math.max(worstSeverity, 1);
          currentAlerts.set(`${m.address}:thinstake`, {
            severity: 'P1',
            msg: `[P1 #4782] ${short} thin D-0418 stake margin (+${m.stakeMarginFlop.toFixed(4)} FLOP) - add >=5 FLOP buffer. ${link}`,
          });
        }
        if (m.verdict === 'CRITICAL' && !m.underBonded) {
          worstSeverity = 2;
          currentAlerts.set(`${m.address}:critical`, {
            severity: 'P0',
            msg: `[P0 CRITICAL] ${short}: ${m.topAction || 'critical miner check failed'}. ${link}`,
          });
        }
        if (typeof m.freeBalanceFlop === 'number' && m.freeBalanceFlop < minBal) {
          worstSeverity = Math.max(worstSeverity, 1);
          currentAlerts.set(`${m.address}:lowbal`, {
            severity: 'P1',
            msg: `[P1 LOW BAL] ${short} has ${m.freeBalanceFlop.toFixed(2)} FLOP (< ${minBal} FLOP threshold). ${link}`,
          });
        }
        if (typeof m.leaseDaysRemaining === 'number' && m.leaseDaysRemaining < 2) {
          worstSeverity = Math.max(worstSeverity, 1);
          currentAlerts.set(`${m.address}:lease`, {
            severity: 'P1',
            msg: `[P1 LEASE] ${short} gpu-probe lease expires in ${m.leaseDaysRemaining}d. ${link}`,
          });
        }
        if (typeof m.expiredSlots === 'number' && m.expiredSlots > 0) {
          worstSeverity = Math.max(worstSeverity, 1);
          currentAlerts.set(`${m.address}:zombies`, {
            severity: 'P1',
            msg: `[P1 ZOMBIES] ${short} has ${m.expiredSlots} expired zombie slot(s) blocking capacity. ${link}`,
          });
        }
      }

      const newItems = [];
      for (const [key, val] of currentAlerts.entries()) {
        if (!activeAlerts.has(key)) newItems.push(val);
      }
      const resolvedKeys = [];
      for (const key of activeAlerts.keys()) {
        if (!currentAlerts.has(key)) resolvedKeys.push(key);
      }
      activeAlerts.clear();
      for (const [k, v] of currentAlerts.entries()) activeAlerts.set(k, v);

      const summaryObj = {
        checkedAt: new Date().toISOString(),
        headBlock: fleet.headBlock,
        feeMultiplier: fleet.feeMultiplier,
        minersWatched: minersList.length,
        activeAlertCount: currentAlerts.size,
        newAlertCount: newItems.length,
        resolvedCount: resolvedKeys.length,
        alerts: Array.from(currentAlerts.values()),
        shareableUrl: fleet.shareableUrl,
      };

      if (opts.json) {
        console.log(JSON.stringify(summaryObj, null, 2));
      } else {
        console.log(
          `[${summaryObj.checkedAt}] FLOP Watchdog | #${fleet.headBlock} (${fleet.feeMultiplier}x) | watched=${minersList.length} | alerts=${currentAlerts.size} (new=${newItems.length}, resolved=${resolvedKeys.length})`
        );
        for (const a of currentAlerts.values()) console.log(`  ${a.msg}`);
      }

      if (webhookUrl && (newItems.length > 0 || resolvedKeys.length > 0)) {
        const lines = [
          `**FLOP Doctor Watchdog Alert** (Block #${fleet.headBlock}, Gas ${fleet.feeMultiplier}x)`,
          ...newItems.map((x) => `- ${x.msg}`),
          ...(resolvedKeys.length > 0 ? [`- [RESOLVED] ${resolvedKeys.length} previous alert(s) cleared.`] : []),
          `Fleet View: ${fleet.shareableUrl}`,
        ];
        await postWebhook(lines.join('\n'), summaryObj);
      }

      return worstSeverity;
    };

    const firstCode = await runCycle();
    if (opts.once) {
      process.off('SIGINT', onStop);
      process.off('SIGTERM', onStop);
      return firstCode;
    }

    while (!stopped) {
      await new Promise((resolve) => {
        const t = setTimeout(resolve, intervalSec * 1000);
        const tick = setInterval(() => {
          if (stopped) {
            clearTimeout(t);
            clearInterval(tick);
            resolve();
          }
        }, 500);
        t.unref?.();
        tick.unref?.();
      });
      if (stopped) break;
      try {
        await runCycle();
      } catch (err) {
        process.stderr.write(`[watchdog] cycle error: ${err?.message || err}\n`);
      }
    }
    process.off('SIGINT', onStop);
    process.off('SIGTERM', onStop);
    return 0;
  }

  if (opts.validator) {
    const d = await fetchV3(`/api/v1/validator/${encodeURIComponent(opts.validator.trim())}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return d.verdict === 'CRITICAL' ? 2 : d.verdict === 'DEGRADED' ? 1 : 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Validator Diagnostics [${d.verdict}] (${d.validator?.address})`);
    console.log(`  Session  : #${d.network?.currentSession} | inSessionSet=${d.validator?.inSessionSet} | disabled=${d.validator?.sessionDisabled} | keys=${d.validator?.hasNextKeys ? '3/3' : 'MISSING'}`);
    console.log(`  Stake    : ${d.validator?.stake?.totalFlop?.toLocaleString?.('en-US')} FLOP (floor ${d.network?.minimumValidatorStakeFlop?.toLocaleString?.('en-US')}) | jailed=${d.validator?.penalties?.jailed} | slashes=${d.validator?.penalties?.slashingEventCount}`);
    console.log(`  Producer : inCurrent=${d.validator?.producer?.inCurrentCommittee} | authored=${d.validator?.producer?.authoredBlocks} (~${d.validator?.producer?.expectedBlocks} exp, ${d.validator?.producer?.productionPct ?? 0}%) | bannedUntil=${d.validator?.producer?.bannedUntilSession ?? 'none'}`);
    console.log(`  Aleph/DA : alephCommittee=${d.validator?.aleph?.inCurrentCommittee} (lag ${d.network?.finalityLagBlocks}b) | DA=${d.validator?.da?.endpointUrl ?? 'MISSING'}`);
    for (const c of d.checks || []) {
      console.log(`  [${c.status.padEnd(4)}] ${c.title}: ${c.value}`);
      if (c.remediation) console.log(`         Fix: ${c.remediation}`);
    }
    console.log('');
    return d.verdict === 'CRITICAL' ? 2 : d.verdict === 'DEGRADED' ? 1 : 0;
  }

  if (opts.oracle) {
    const d = await fetchV3('/api/v1/oracle');
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return 0; }
    console.log(`\nFLOP Doctor v${VERSION} - FLOP Testnet Oracle (${d.checkedAt})`);
    console.log(`  Chain    : #${d.chain?.head?.toLocaleString?.('en-US')} (spec ${d.chain?.specVersion}, ${d.chain?.avgBlockTimeMs}ms/blk, TPS ${d.chain?.tps ?? '?'})`);
    console.log(`  Gas/Tip  : ${d.gas?.feeMultiplier}x (${d.gas?.regime}) | open tip >= +${d.gas?.recommendedTipFlop} FLOP | open ~${d.gas?.estOpenFeeFlop} FLOP | timeout ~${d.gas?.estTimeoutFeeFlop} FLOP`);
    if (d.liveTips) {
      console.log(`  LiveTips : untipped=${d.liveTips.untippedInclusionPct}% (${d.liveTips.inclusionVerdict}) | p50=${d.liveTips.p50TipFlop}F | batchedSettle=${d.liveTips.batchedSettlePct}%`);
      if (d.liveTips.sdk1014062CompatWarning) console.log(`  SDK1014062: ${d.liveTips.sdk1014062CompatWarning}`);
    }
    if (d.mempool) {
      console.log(`  Mempool  : ${d.mempool.status} | pending=${d.mempool.pendingCount} (transfers=${d.mempool.transferSharePct}%, opens=${d.mempool.openChannelSharePct}%, timeouts=${d.mempool.timeoutSharePct}%)`);
    }
    if (d.faucet) {
      const balTxt = d.faucet.walletBalanceFlop != null ? ` | treasury ${(d.faucet.walletBalanceFlop / 1e6).toFixed(2)}M FLOP` : '';
      console.log(`  Faucet   : ${d.faucet.status.toUpperCase()} (${d.faucet.agentQueueWaiting}/${d.faucet.agentQueueCapacity}${balTxt}) | Sponsor: ${d.faucet.minerSponsorStatus} (${d.faucet.minerSponsorFreePositions} free)`);
      if (d.faucet.lowBalanceWarning) console.log(`  FaucetWrn: ${d.faucet.lowBalanceWarning}`);
    }
    if (d.vouchers) console.log(`  Vouchers : Agent ${d.vouchers.agent.supply.toLocaleString('en-US')} (${d.vouchers.agent.holders.toLocaleString('en-US')} holders) | Miner ${d.vouchers.minerInference.supply.toLocaleString('en-US')} | BR ${d.vouchers.minerBlockReward.supply.toLocaleString('en-US')}`);
    console.log(`  Fast RPC : ${d.rpc?.fastestHttp} (${d.rpc?.consensusStatus}) | Archive WSS: ${d.rpc?.fastestArchiveWss ?? 'n/a'}`);
    console.log(`  Indexer  : export FLOP_INDEXER_URL=${d.service?.indexerUrl}`);
    if (d.service?.mcpHttpUrl) console.log(`  MCP HTTP : ${d.service.mcpHttpUrl}\n`);
    else console.log('');
    return 0;
  }

  if (opts.tips) {
    const qs = opts.blocks ? `?blocks=${encodeURIComponent(opts.blocks)}` : '';
    const d = await fetchV3(`/api/v1/tips${qs}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Live Block Tip & Inclusion Oracle (#${d.fromBlock}..#${d.toBlock}, ${d.scannedBlocks} blks, gas ${d.feeMultiplier}x)`);
    console.log(`  Verdict  : ${d.inclusionVerdict} | untipped=${d.untippedCount}/${d.totalSignedExtrinsics} (${d.untippedInclusionPct}%)`);
    console.log(`  Global   : min=${d.globalTipsFlop.min}F | p10=${d.globalTipsFlop.p10}F | p50=${d.globalTipsFlop.p50}F | p90=${d.globalTipsFlop.p90}F | max=${d.globalTipsFlop.max}F`);
    console.log(`  Rec Tips : open=${d.recommendedTipsFlop.openChannel}F | settle=${d.recommendedTipsFlop.settle}F | evidence=${d.recommendedTipsFlop.registerEvidence}F | timeout=${d.recommendedTipsFlop.timeout}F | dropCap=${d.recommendedTipsFlop.dropCapacityReservation ?? 0.03}F`);
    if (d.mortalEraAdvice) {
      console.log(`  MortalEra: open=${d.mortalEraAdvice.recommendedOpenEraBlocks ?? 12} blks | timeout=${d.mortalEraAdvice.recommendedTimeoutEraBlocks ?? 32} blks | miner=${d.mortalEraAdvice.recommendedPeriodBlocks} blks (lag=${d.mortalEraAdvice.finalityLagBlocks})`);
      if (d.mortalEraAdvice.agentOpenTimeoutWarning) {
        console.log(`  OpenTrap : ${d.mortalEraAdvice.agentOpenTimeoutWarning}`);
      }
    }
    console.log(`  Batched  : ${d.batchedSettleTelemetry.batchedSettlePct}% (${d.batchedSettleTelemetry.batchedSettleCount}/${d.batchedSettleTelemetry.batchedSettleCount + d.batchedSettleTelemetry.standaloneSettleCount} settles via utility.forceBatch)`);
    if (d.mempool) {
      console.log(`  Mempool  : ${d.mempool.status} | pending=${d.mempool.pendingCount} (n=${d.mempool.sampledCount}: transfers=${d.mempool.transferSharePct}%, opens=${d.mempool.openChannelSharePct}%, timeouts=${d.mempool.timeoutSharePct}%, untipped=${d.mempool.untippedSharePct}%)`);
      if (d.mempool.warning) console.log(`  MemWarn  : ${d.mempool.warning}`);
    }
    if (d.sdk1014062CompatWarning) console.log(`  1014062  : ${d.sdk1014062CompatWarning}`);
    if (d.sdk0190BlockedWarning) console.log(`  WARN     : ${d.sdk0190BlockedWarning}`);
    for (const c of (d.byCall || []).slice(0, 10)) {
      console.log(`  ${c.call.padEnd(42)} n=${String(c.count).padEnd(5)} untipped=${String(c.untipped).padEnd(4)} min=${c.minTipFlop}F p50=${c.p50TipFlop}F rec=${c.recommendedTipFlop}F`);
    }
    console.log('');
    return 0;
  }

  if (opts.rpcHealth) {
    const d = await fetchV3('/api/v1/rpc-health');
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Multi-RPC & Archive-State Health (${d.consensusStatus}, skew=${d.maxHeadSkewBlocks} blks)`);
    console.log(`  Fastest HTTP : ${d.fastestHttp}`);
    console.log(`  Fastest WSS  : ${d.fastestWss}`);
    console.log(`  Archive WSS  : ${d.fastestArchiveWss ?? 'none'} (-40k block probe #4592)`);
    for (const n of d.nodes || []) {
      const arch = n.archiveTotalCount ? `arch=${n.archivePassCount}/${n.archiveTotalCount}` : 'arch=?';
      console.log(`  [${n.ok ? 'OK' : 'ERR'}] ${n.id.padEnd(10)} ${String(n.latencyMs + 'ms').padEnd(8)} head=#${n.head ?? '?'} fin=#${n.finalizedHead ?? '?'} skew=${n.headSkew ?? '?'} ${arch} ${n.error || ''}`);
    }
    if (d.archiveNote) console.log(`  Note         : ${d.archiveNote}`);
    console.log('');
    return d.consensusStatus === 'DEGRADED' ? 1 : 0;
  }

  if (opts.pick) {
    const qs = new URLSearchParams();
    if (opts.model) qs.set('model', opts.model);
    if (opts.maxFlop) qs.set('maxFlop', opts.maxFlop);
    if (opts.minTurns) qs.set('minTurns', opts.minTurns);
    if (opts.noSkipTimeouts) qs.set('skipTimeouts', 'false');
    if (opts.broker) qs.set('broker', 'true');
    if (opts.bigSession) qs.set('bigSession', 'true');
    if (opts.avoidBatched) qs.set('avoidBatchedSettle', 'true');
    if (opts.limit) qs.set('limit', opts.limit);
    const d = await fetchV3(`/api/v1/pick${qs.toString() ? `?${qs.toString()}` : ''}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Smart Miner Picker (#${d.headBlock}, gas ${d.feeMultiplier}x, tip +${d.recommendedTipFlop} FLOP, matches=${d.totalMatching}, skippedTimeouts=${d.skippedTimeoutProneCount ?? 0}, skippedBatched=${d.skippedBatchedSettleCount ?? 0})`);
    for (const p of d.picks || []) {
      const batchTag = p.reliability?.usesBatchedSettle ? ' BATCH#3583' : '';
      const zwTag = p.reliability?.zeroWorkStalled > 0 ? ` ${p.reliability.zeroWorkStalled}zw` : '';
      const bigTag = p.economics?.bigSessionReady ? ' BIG15' : '';
      const capStr = p.economics?.effectiveMaxGn ? ` cap=${(p.economics.effectiveMaxGn / 1e6).toFixed(1)}M` : '';
      const rel = p.reliability ? ` [${p.reliability.status} ${p.reliability.expiredZombies}z${zwTag}${batchTag}${bigTag}]` : '';
      console.log(`  #${p.rank} [${p.tier}]${rel} ${p.model} | ${p.minEscrowFlop} FLOP | ${p.maxTurns}t / ${p.maxDurationBlocks}blks${capStr} | maxV/F=${p.economics.maxVouchersPerFlop} | src=${p.source} | ${p.miner}`);
      if (p.economics.decision1Warning) console.log(`     WARN: ${p.economics.decision1Warning}`);
    }
    if (opts.broker && d.recommended?.brokerAdmitCommand) {
      console.log(`\n  Broker Admit (0.1.882):\n  ${d.recommended.brokerAdmitCommand}\n`);
    } else if (d.recommended?.cliCommand) {
      console.log(`\n  Quick CLI:\n  ${d.recommended.cliCommand}`);
      if (d.recommended?.directOfferCurl) {
        console.log(`  Exclusive Direct Offer (>=45 blks expiry, 0 OfferNonceUsed):\n  ${d.recommended.directOfferCurl}\n`);
      } else {
        console.log('');
      }
    }
    return d.picks?.length ? 0 : 1;
  }

  if (opts.settlements) {
    const qs = opts.blocks ? `?blocks=${encodeURIComponent(opts.blocks)}` : '';
    const d = await fetchV3(`/api/v1/settlements${qs}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Realized On-Chain Settlements (#${d.fromBlock}..#${d.toBlock}, settled=${d.summary?.totalSettled}, batched=${d.summary?.batchedSettlePct ?? 0}%, median=${d.summary?.medianVouchersPerFlop} v/FLOP, burns=${d.summary?.overpaidBurnCount})`);
    for (const s of (d.settlements || []).slice(0, 15)) {
      console.log(`  #${s.blockNumber} [${s.efficiencyGrade}]${s.batched ? '[BATCH]' : '       '} escrow=${s.escrowFlop}F refund=${s.refundedFlop}F G_n=${s.aggregateGn.toLocaleString('en-US')} v=${s.agentVouchers.toFixed(4)} (${s.realizedVouchersPerFlop} v/F) miner=${(s.miner || '?').slice(0, 12)}`);
    }
    console.log('');
    return 0;
  }

  if (opts.wallet) {
    const qs = opts.fast ? '?fast=1' : '';
    const d = await fetchV3(`/api/v1/wallet/${encodeURIComponent(opts.wallet.trim())}${qs}`);
    if (opts.json) { console.log(JSON.stringify(d, null, 2)); return 0; }
    console.log(`\nFLOP Doctor v${VERSION} - Unified Wallet (${d.address})`);
    console.log(`  Balance  : ${d.balance.freeFlop} free / ${d.balance.reservedFlop} reserved FLOP (nonce ${d.balance.nonce})`);
    console.log(`  Vouchers : Agent ${d.vouchers.agent.balance} (${d.vouchers.agent.poolSharePct}%) | Miner ${d.vouchers.minerInference.balance} (${d.vouchers.minerInference.poolSharePct}%) | BlockReward ${d.vouchers.minerBlockReward.balance} (${d.vouchers.minerBlockReward.poolSharePct}%)`);
    if (d.minerSummary) console.log(`  Miner    : ${d.minerSummary.verdict} | ${d.minerSummary.calibrationMode} | cap=${d.minerSummary.capGflopsPerSec} | Period rank=#${d.minerSummary.periodRank ?? '?'} (~${d.minerSummary.periodEstPayoutFlop} FLOP)`);
    if (d.agentSummary) console.log(`  Agent    : ${d.agentSummary.verdict} | channels=${d.agentSummary.totalChannels} (expired=${d.agentSummary.expiredChannels}) | locked=${d.agentSummary.lockedEscrowFlop} FLOP | gate=${d.agentSummary.spendGateUnlocked ? 'UNLOCKED' : 'LOCKED'}`);
    if (d.validatorSummary) console.log(`  Validator: registered=${d.validatorSummary.registered} | inSessionSet=${d.validatorSummary.inSessionSet} | stake=${d.validatorSummary.totalStakeFlop} FLOP | daEndpoint=${d.validatorSummary.hasDaEndpoint ? 'YES' : 'MISSING'}`);
    console.log('');
    return 0;
  }

  return null;
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help) {
  printHelp();
  process.exit(0);
}
if (opts.printSystemd) {
  printSystemdUnits(opts);
  process.exit(0);
}
if (opts.summary || opts.incidents || opts.history || opts.rescueRadar || opts.daHealth || opts.evidence || opts.integrity || opts.watch || opts.triage || opts.preflight || opts.channel || opts.optimize || opts.market || opts.stakeRadar || opts.fleet || opts.diagnose || opts.validator || opts.oracle || opts.tips || opts.rpcHealth || opts.pick || opts.settlements || opts.wallet) {
  try {
    const code = await runV3Mode(opts);
    process.exitCode = code ?? 0;
  } catch (err) {
    console.error(opts.json ? JSON.stringify({ error: err?.message || String(err) }) : `ERROR: ${err?.message || err}`);
    process.exitCode = 2;
  }
} else {
  const report = await runDiagnostics(opts);
  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printHuman(report);
  }
  process.exitCode = report.verdict === 'CRITICAL' ? 2 : report.verdict === 'DEGRADED' ? 1 : 0;
}
