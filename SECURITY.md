# Security Policy

**FLOP Doctor** (`flopdoctor.xyz`, npm package `flop-miner-doctor`) is an unofficial, MIT-licensed community diagnostic and oracle tool for FLOP Network Testnet. It is **not** affiliated with or audited by FLOP Labs.

## Trust & Execution Boundaries

| Component | Access Level | Keys / Wallet / On-Chain Txs | Side Effects |
|---|---|---|---|
| **Web Console** (`flopdoctor.xyz`) | **Strictly Read-Only** | Never requested, read, or signed | None (queries public RPC / indexers only) |
| **HTTP API & `/summary.md`** | **Strictly Read-Only** | Never requested, read, or signed | None |
| **Remote & Stdio MCP (`/mcp`, `mcp/server.mjs`)** | **Strictly Read-Only** | Never requested, read, or signed | None |
| **CLI default modes** (`--oracle`, `--tips`, `--pick`, `--check-probe`, host check) | **Strictly Read-Only** | Never reads mnemonics, seeds, or signing keys | None (`--worker-env` only reads an explicit allowlist of non-secret config keys) |
| **CLI `--fix` mode (opt-in only)** | **Local Host Maintenance** | Never touches keys, mnemonics, or chain txs | Archives mortal-expired `.signer-fence` / stale `.da-publication` files, trims `>64` `.offer-inventory.json`, reaps hung DA PIDs, or restarts wedged local services when explicitly passed `--fix` |

## Safe Usage Guidelines

1. **Hosted Web / API / MCP:** Only uses public SS58 addresses and public HTTPS endpoints. Public endpoint probing (`/api/diagnose?endpoint=...`) enforces `https://` only and blocks loopback, private RFC1918, `.local`, `.internal`, and raw IP targets. All 13 Remote & Stdio MCP tools declare standard MCP `annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true }`.
2. **CLI Local Auth & `--fix` Guards:** Local bearer tokens (`.session-auth-token`, `INFERENCE_API_KEY`) are strictly locked to loopback hosts (`127.0.0.1`, `localhost`, `::1`) and are never transmitted to remote URLs. Systemd unit names are validated (`^[a-zA-Z0-9][a-zA-Z0-9_.@-]{0,127}$`), and `/tmp` pruning only removes `/tmp/flop-session-da-*` directories. Never run `--fix` blindly on a live miner: preview first with `--fix --dry-run` and inspect [`cli/flop-miner-doctor.mjs`](./cli/flop-miner-doctor.mjs).
3. **No Single Point of Failure (SPOF):** Treat `https://flopdoctor.xyz` as a convenience oracle/aggregator. Keep official endpoints (`wss://testnet.flop.network`, `https://mailbox.testnet.flop.network`) as fallbacks, or self-host this MIT repository directly.

## Reporting a Vulnerability

If you discover a security bug (SSRF bypass, injection, unsafe file handling in `--fix`, or dependency issue):

- Please open a private [GitHub Security Advisory](https://github.com/necoweb3/flop-miner-doctor/security/advisories/new) on `necoweb3/flop-miner-doctor` rather than posting exploit details publicly.
- Include reproduction steps, affected component (`web`, `api`, `mcp`, or `cli`), and impact.
