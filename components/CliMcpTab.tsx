'use client';

import { useState } from 'react';
import { ArrowUpRight, Check, Copy } from 'lucide-react';
import { REPO_URL } from './helpers';

type SnippetKey = 'preflight' | 'fix' | 'systemd' | 'mcp';

const SNIPPETS: Record<SnippetKey, { label: string; desc: string; code: string }> = {
  preflight: {
    label: 'GPU Pre-Flight',
    desc: 'Checks NVIDIA driver, CUDA, free VRAM, live kappa, and calibration lease.',
    code: `curl -sSL https://raw.githubusercontent.com/necoweb3/flop-miner-doctor/main/cli/flop-miner-doctor.mjs \\
  -o flop-miner-doctor.mjs

node flop-miner-doctor.mjs --check-probe --miner <YOUR_MINER_SS58>`,
  },
  fix: {
    label: 'Auto-Heal (--fix)',
    desc: 'Safely repairs expired .signer-fence locks, >64 .offer-inventory.json (#4381), wedged vLLM, hung DA PIDs, and stale /tmp.',
    code: `# Preview safe local-only actions first
node flop-miner-doctor.mjs \\
  --state-dir /opt/flop-miner/.flop-miner-state \\
  --service flop-miner.service \\
  --backend-service flop-backend.service \\
  --fix --dry-run

# Apply local repairs (never touches private keys or chain txs)
node flop-miner-doctor.mjs ... --fix`,
  },
  systemd: {
    label: 'Systemd Timer',
    desc: 'Generate ready-to-install 5-minute self-heal systemd units.',
    code: `node flop-miner-doctor.mjs \\
  --state-dir /opt/flop-miner/.flop-miner-state \\
  --service flop-miner.service \\
  --backend-service flop-backend.service \\
  --print-systemd`,
  },
  mcp: {
    label: 'MCP & Agent Skill',
    desc: 'Install as an AI Agent Skill (skills.sh) or wire the zero-dependency stdio MCP server into Claude Code, Cursor, Antigravity, or OpenClaw.',
    code: `# 1) Install as an Agent Skill (Claude Code / Cursor / Antigravity / OpenClaw)
npx skills add necoweb3/flop-miner-doctor

# 2) Or add the zero-dependency stdio MCP server directly:
{
  "mcpServers": {
    "flop-miner-doctor": {
      "command": "node",
      "args": ["/path/to/flop-miner-doctor/mcp/server.mjs"]
    }
  }
}

# Exposes 5 read-only tools:
# get_flop_testnet_status | diagnose_flop_miner | diagnose_flop_agent | get_healthy_flop_miners | get_flop_upgrade_runbook`,
  },
};

const ENDPOINTS = [
  { method: 'GET', path: '/api/diagnose?miner=<SS58>', desc: 'Miner calibration, gpu-probe-v1, #4384 settle-burn detector, block rewards & zombie slots' },
  { method: 'GET', path: '/api/agent?agent=<SS58>', desc: 'Locked agent channels, live paymentInfo() fee P/L & live 0.425 FLOP spend-gate check' },
  { method: 'GET', path: '/api/miners', desc: 'Live vetted healthy miners ready for agents (model, minEscrow, per-slot cap, Period Gₙ)' },
  { method: 'GET', path: '/api/upgrade', desc: 'Live releases.json versions, official docs & cap-preservation rules' },
  { method: 'GET', path: '/api/network', desc: 'Chain head, fee multiplier, 24-bin probe histogram & Period Top-10 leaderboard' },
  { method: 'GET', path: '/llms-full.txt', desc: 'Complete AI agent error-signature lookup & JSON contract playbook' },
  { method: 'GET', path: '/.well-known/mcp/server-card.json', desc: 'Machine-readable MCP server discovery card' },
];

interface CliMcpTabProps {
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

export function CliMcpTab({ copiedId, onCopy }: CliMcpTabProps) {
  const [mode, setMode] = useState<SnippetKey>('preflight');
  const active = SNIPPETS[mode];

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">CLI &amp; MCP Server</h1>
          <p className="page-desc">
            Zero-dependency Node.js 18+ host CLI, stdio MCP server, and CORS-enabled read-only JSON
            endpoints.
          </p>
        </div>
        <a href={REPO_URL} target="_blank" rel="noreferrer" className="btn">
          <span>Source on GitHub</span>
          <ArrowUpRight size={13} />
        </a>
      </div>

      <div className="chip-row">
        {(Object.keys(SNIPPETS) as SnippetKey[]).map((k) => (
          <button
            key={k}
            type="button"
            className={`chip-btn ${mode === k ? 'chip-btn-active' : ''}`}
            onClick={() => setMode(k)}
          >
            {SNIPPETS[k].label}
          </button>
        ))}
      </div>

      <div className="code-box">
        <div className="code-head">
          <span>{active.desc}</span>
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => onCopy(`cli-${mode}`, active.code)}
          >
            {copiedId === `cli-${mode}` ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedId === `cli-${mode}` ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        <pre className="code-pre code-pre-wrap mono">{active.code}</pre>
      </div>

      <section className="panel" aria-label="Read-only API endpoints">
        <div className="panel-head">
          <h2 className="panel-title">Read-Only HTTP Endpoints</h2>
          <span className="panel-meta mono">CORS * enabled · no auth</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '72px' }}>Method</th>
                <th>Endpoint</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {ENDPOINTS.map((e) => (
                <tr key={e.path}>
                  <td>
                    <span className="method-pill mono">{e.method}</span>
                  </td>
                  <td className="mono" style={{ color: 'var(--white)' }}>
                    {e.path}
                  </td>
                  <td style={{ color: 'var(--text-2)' }}>{e.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
