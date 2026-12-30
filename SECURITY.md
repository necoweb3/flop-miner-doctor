# Security Policy

`flop-miner-doctor` is an unofficial, MIT-licensed community diagnostic and oracle tool for FLOP Network Testnet. It is **not** affiliated with or audited by FLOP Labs.

## Trust & Execution Boundaries

| Component | Access Level | Keys / Wallet / On-Chain Txs | Side Effects |
|---|---|---|---|
| **Web Console** (`flop-miner-doctor.vercel.app`) | **Strictly Read-Only** | Never requested, read, or signed | None (queries public RPC / indexers only) |
| **HTTP API & `/summary.md`** | **Strictly Read-Only** | Never requested, read, or signed | None |
| **Remote & Stdio MCP (`/mcp`, `mcp/server.mjs`)** | **Strictly Read-Only** | Never requested, read, or signed | None |
| **CLI default modes** (`--oracle`, `--tips`, `--pick`, `--check-probe`, host check) | **Strictly Read-Only** | Never reads mnemonics, seeds, or signing keys | None (`--worker-env` only reads an explicit allowlist of non-secret config keys) |
| **CLI `--fix` mode (opt-in only)** | **Local Host Maintenance** | Never touches keys, mnemonics, or chain txs | Archives mortal-expired `.signer-fence` / stale `.da-publication` files, trims `>64` `.offer-inventory.json`, reaps hung DA PIDs, or restarts wedged local services when explicitly passed `--fix` |

## Safe Usage Guidelines

1. **Hosted Web / API / MCP:** Only uses public SS58 addresses and public HTTPS endpoints. Public endpoint probing (`/api/diagnose?endpoint=...`) enforces `https://` only and blocks loopback, private RFC1918, `.local`, `.internal`, and raw IP targets.
2. **CLI `--fix` Auditing:** Never run `--fix` blindly on a live miner. Always preview first with `--fix --dry-run` and inspect the single-file, zero-dependency implementation in [`cli/flop-miner-doctor.mjs`](./cli/flop-miner-doctor.mjs).
3. **No Single Point of Failure (SPOF):** Treat `https://flop-miner-doctor.vercel.app` as a convenience oracle/aggregator. Keep official endpoints (`wss://testnet.flop.network`, `https://mailbox.testnet.flop.network`) as fallbacks, or self-host this MIT repository directly.

## Reporting a Vulnerability

If you discover a security bug (SSRF bypass, injection, unsafe file handling in `--fix`, or dependency issue):

- Please open a private [GitHub Security Advisory](https://github.com/necoweb3/flop-miner-doctor/security/advisories/new) on `necoweb3/flop-miner-doctor` rather than posting exploit details publicly.
- Include reproduction steps, affected component (`web`, `api`, `mcp`, or `cli`), and impact.
