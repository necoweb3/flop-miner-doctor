/**
 * Strict input sanitization and POSIX shell-safe command construction for
 * untrusted third-party offer indexer / directory fields (endpoint, model, miner).
 */

const SS58_RE = /^[1-9A-HJ-NP-Za-km-z]{46,50}$/;
const MODEL_LABEL_RE = /^[a-zA-Z0-9][a-zA-Z0-9._/:+-]{0,119}$/;
const MODEL_HASH_PREFIX_RE = /^0x[0-9a-fA-F]{8,64}$/;
const SAFE_PATH_RE = /^\/[a-zA-Z0-9._/-]*$/;
const SAFE_HOSTNAME_RE = /^[a-zA-Z0-9.-]+$/;
const SHELL_META_RE = /[\s'"`$\\;&|<>(){}[\]!*?#\u0000-\u001f\u007f]/;

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '::' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.localhost')
  ) {
    return true;
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (h.includes(':')) {
    // Reject IPv6 literals to avoid loopback/ULA/bracket shell edge cases
    return true;
  }
  return false;
}

/**
 * Validate a public miner SS58 address from external offer feeds.
 * Returns normalized Base58 string or null if malformed/unsafe.
 */
export function sanitizeSs58Miner(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!SS58_RE.test(trimmed)) return null;
  return trimmed;
}

/**
 * Validate an external miner endpoint URL strictly:
 * - https:// (or http://) public origin only
 * - zero credentials, query string, fragment, control chars, or shell metacharacters
 * - rejects loopback, RFC1918, link-local, .local, .internal, and IPv6 literals
 * - rejects path traversal (..) or unsafe path characters
 */
export function sanitizePublicMinerEndpoint(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 256) return null;
  if (SHELL_META_RE.test(trimmed) || trimmed.includes('..')) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.search || parsed.hash) return null;
  if (!SAFE_HOSTNAME_RE.test(parsed.hostname)) return null;
  if (isPrivateOrLocalHost(parsed.hostname)) return null;

  const pathname = parsed.pathname || '/';
  if (!SAFE_PATH_RE.test(pathname) || pathname.includes('..')) return null;

  const normalized =
    pathname === '/' ? parsed.origin : `${parsed.origin}${pathname.replace(/\/+$/, '')}`;
  if (SHELL_META_RE.test(normalized)) return null;
  return normalized;
}

/**
 * Validate a feed-derived model display slug strictly against an ASCII allowlist.
 * Falls back to a safe 0x... modelHash prefix if the feed value contains unsafe characters.
 */
export function sanitizeModelLabel(raw: unknown, fallbackModelHash?: unknown): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (MODEL_LABEL_RE.test(trimmed) && !trimmed.includes('..')) {
      return trimmed;
    }
  }
  if (typeof fallbackModelHash === 'string') {
    const h = fallbackModelHash.trim().toLowerCase();
    if (MODEL_HASH_PREFIX_RE.test(h)) {
      return h.slice(0, 14);
    }
  }
  return 'unknown-model';
}

/**
 * POSIX single-quote shell escaping. Inside single quotes, no shell expansion
 * ($(...), `...`, $VAR, \, ", *, ?, ;) can execute in sh/bash/zsh.
 */
export function shellSingleQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export interface SafeMinerCommands {
  miner: string;
  model: string;
  endpoint: string;
  cliCommand: string;
  brokerAdmitCommand: string;
  directOfferCurl: string;
}

/**
 * Build shell-safe CLI, Broker admit, and direct-offer curl snippets using
 * strictly validated fields and POSIX single-quoted arguments.
 */
export function buildSafeMinerCommands(params: {
  miner: unknown;
  model: unknown;
  modelHash?: unknown;
  endpoint: unknown;
  escrowFlop: number;
  indexerUrl?: string;
}): SafeMinerCommands | null {
  const safeMiner = sanitizeSs58Miner(params.miner);
  const safeEndpoint = sanitizePublicMinerEndpoint(params.endpoint);
  if (!safeMiner || !safeEndpoint) return null;

  const safeModel = sanitizeModelLabel(params.model, params.modelHash);
  const safeEscrow = Number.isFinite(params.escrowFlop) && params.escrowFlop > 0 ? params.escrowFlop : 1;
  const indexerUrl = sanitizePublicMinerEndpoint(params.indexerUrl ?? 'https://flopdoctor.xyz') ?? 'https://flopdoctor.xyz';
  const bareOrigin = new URL(safeEndpoint).origin;

  const maxOpen = Math.min(10, Math.max(safeEscrow, 1)).toFixed(2);
  const maxExp = Math.min(100, Math.max(safeEscrow * 5, 10)).toFixed(2);

  return {
    miner: safeMiner,
    model: safeModel,
    endpoint: safeEndpoint,
    cliCommand: `FLOP_INDEXER_URL=${shellSingleQuote(indexerUrl)} flop session run --miner ${shellSingleQuote(safeMiner)} --model ${shellSingleQuote(safeModel)} --max-flop ${safeEscrow.toFixed(2)}`,
    brokerAdmitCommand: `FLOP_INDEXER_URL=${shellSingleQuote(indexerUrl)} GATEWAY_BROKER_MAX_OPENING_ESCROW_FLOP=${maxOpen} GATEWAY_BROKER_MAX_EXPOSURE_FLOP=${maxExp} node static-miner.mjs admit ${shellSingleQuote(safeModel)} ${shellSingleQuote(safeMiner)} ${shellSingleQuote(bareOrigin)}`,
    directOfferCurl: `curl -sS -X POST ${shellSingleQuote(`${safeEndpoint}/session/offer`)} -H 'content-type: application/json' -d '{}'`,
  };
}
