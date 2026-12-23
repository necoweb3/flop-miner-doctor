'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink, Terminal, Wrench } from 'lucide-react';
import { REPO_URL } from './helpers';

type SnippetMode = 'preflight' | 'fix' | 'systemd' | 'mcp';

const SNIPPETS: Record<SnippetMode, { label: string; desc: string; code: string }> = {
  preflight: {
    label: 'GPU Pre-Flight',
    desc: 'Zero-dependency Node.js 18+ check for NVIDIA driver, CUDA, free VRAM, and lease expiry.',
    code: `# Download single-file CLI (no npm install)
curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs -o flop-miner-doctor.mjs

# Run gpu-probe-v1 pre-flight + live BlockRewards check
node flop-miner-doctor.mjs --check-probe --miner <YOUR_MINER_SS58>`,
  },
  fix: {
    label: 'Auto-Heal (--fix)',
    desc: 'Safely fixes expired .signer-fence locks, wedged false-200 vLLM, hung DA PIDs, and stale /tmp.',
    code: `# 1) Preview safe local repairs first (read-only)
node flop-miner-doctor.mjs \\
  --state-dir /opt/flop-miner/.flop-miner-state \\
  --service flop-miner.service \\
  --backend-service flop-backend.service \\
  --fix --dry-run

# 2) Apply safe local repairs (never touches keys or chain txs)
node flop-miner-doctor.mjs ... --fix`,
  },
  systemd: {
    label: '5m Timer',
    desc: 'Generate ready-to-install systemd service + 5-minute self-heal timer units.',
    code: `node flop-miner-doctor.mjs \\
  --state-dir /opt/flop-miner/.flop-miner-state \\
  --service flop-miner.service \\
  --backend-service flop-backend.service \\
  --print-systemd`,
  },
  mcp: {
    label: 'AI Agent MCP',
    desc: 'Connect Claude Code, Cursor, Antigravity, or OpenClaw (4 read-only tools, zero npm install).',
    code: `{
  "mcpServers": {
    "flop-miner-doctor": {
      "command": "node",
      "args": ["/path/to/flop-miner-doctor/mcp/server.mjs"]
    }
  }
}

// Exposes:
// 1) get_flop_testnet_status
// 2) diagnose_flop_miner
// 3) diagnose_flop_agent
// 4) get_flop_upgrade_runbook`,
  },
};

interface CliMcpTabProps {
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

export function CliMcpTab({ copiedId, onCopy }: CliMcpTabProps) {
  const [mode, setMode] = useState<SnippetMode>('preflight');
  const active = SNIPPETS[mode];

  return (
    <div className="section-stack">
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <Terminal size={16} style={{ color: 'var(--accent)' }} />
            <div>
              <h2 className="card-title">Host CLI &amp; AI Agent MCP Server</h2>
              <p className="card-sub">
                Single-file Node.js 18+ tools — zero external dependencies, never reads private keys.
              </p>
            </div>
          </div>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="btn btn-secondary">
            <ExternalLink size={14} />
            <span>View Source</span>
          </a>
        </div>

        <div className="card-pad section-stack">
          <div className="preset-chips">
            {(Object.keys(SNIPPETS) as SnippetMode[]).map((k) => (
              <button
                key={k}
                type="button"
                className={`preset-chip ${mode === k ? 'preset-chip-active' : ''}`}
                onClick={() => setMode(k)}
              >
                {SNIPPETS[k].label}
              </button>
            ))}
          </div>

          <div className="code-shell">
            <div className="code-bar">
              <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                {active.desc}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onCopy(`cli-${mode}`, active.code)}
              >
                {copiedId === `cli-${mode}` ? <Check size={12} /> : <Copy size={12} />}
                <span>{copiedId === `cli-${mode}` ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="code-pre mono">{active.code}</pre>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <Wrench size={15} style={{ color: 'var(--accent)' }} />
            <h2 className="card-title">Read-Only JSON APIs &amp; Agent Specs</h2>
          </div>
        </div>
        <div className="card-pad">
          <div className="rule-grid">
            <div className="rule-card">
              <span className="rule-title mono">GET /api/diagnose?miner=&lt;SS58&gt;</span>
              <p className="rule-desc">
                Full miner health, gpu-probe-v1 record, MinerBlockReward rank, and zombie slots.
              </p>
            </div>
            <div className="rule-card">
              <span className="rule-title mono">GET /api/agent?agent=&lt;SS58&gt;</span>
              <p className="rule-desc">
                Locked/expired agent channels, live recovery gas fee P/L, and break-even multiplier.
              </p>
            </div>
            <div className="rule-card">
              <span className="rule-title mono">GET /api/upgrade</span>
              <p className="rule-desc">
                Live releases.json image versions, official upgrade docs, and cap-preservation rules.
              </p>
            </div>
            <div className="rule-card">
              <span className="rule-title mono">GET /llms.txt · SKILL.md</span>
              <p className="rule-desc">
                Machine-readable specs for Claude Code, Cursor, OpenClaw, and autonomous agents.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
