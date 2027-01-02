'use client';

import { useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';
import type {
  ErrorTriageReport,
  MinerOptimizeReport,
  OptimizeGoal,
  PreflightActionType,
  PreflightReport,
} from '@/lib/flop-triage';
import type { ChannelInspectionReport } from '@/lib/flop-rpc';

type ToolMode = 'triage' | 'preflight' | 'channel' | 'optimize';

interface AiToolkitPanelProps {
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

const TRIAGE_PRESETS = [
  { label: '#4782 Stake Slash', text: 'flopPoui.MinerUnderCapacityBonded' },
  { label: '#4786 Turn-1 Gas', text: 'HTTP 400: turn 1 exceeds channel escrow gas budget (est_gas=5.78 FLOP > budget=4.67 FLOP at 71.5x)' },
  { label: '#4787 TOPLOC', text: 'incomplete or mismatched pending close TOPLOC metadata' },
  { label: '#4784 Deadline', text: 'missed cooperative settlement with 120 activations queued' },
];

export function AiToolkitPanel({ copiedId, onCopy }: AiToolkitPanelProps) {
  const [tool, setTool] = useState<ToolMode>('triage');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Triage state
  const [triageInput, setTriageInput] = useState('flopPoui.MinerUnderCapacityBonded');
  const [triageRes, setTriageRes] = useState<ErrorTriageReport | null>(null);

  // Pre-flight state
  const [pfAction, setPfAction] = useState<PreflightActionType>('open');
  const [pfAddress, setPfAddress] = useState('');
  const [pfMiner, setPfMiner] = useState('');
  const [pfEscrow, setPfEscrow] = useState('1.5');
  const [pfRes, setPfRes] = useState<PreflightReport | null>(null);

  // Channel state
  const [channelId, setChannelId] = useState(
    '0x854308453950be62370e4dfbc30e38efc86ec41066e095b062480e4bd78f389c'
  );
  const [channelRes, setChannelRes] = useState<ChannelInspectionReport | null>(null);

  // Optimizer state
  const [optMiner, setOptMiner] = useState('');
  const [optGpu, setOptGpu] = useState('a6000');
  const [optGoal, setOptGoal] = useState<OptimizeGoal>('balanced');
  const [optRes, setOptRes] = useState<MinerOptimizeReport | null>(null);

  const runTriage = async (overrideText?: string) => {
    const q = (overrideText ?? triageInput).trim();
    if (!q) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const r = await fetch(`/api/v1/triage?error=${encodeURIComponent(q)}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d?.error || `HTTP ${r.status}`);
      setTriageRes(d);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Triage request failed.');
    } finally {
      setLoading(false);
    }
  };

  const runPreflight = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({ action: pfAction });
      if (pfAddress.trim()) qs.set('address', pfAddress.trim());
      if (pfMiner.trim()) qs.set('miner', pfMiner.trim());
      if (pfEscrow.trim()) qs.set('escrow', pfEscrow.trim());
      const r = await fetch(`/api/v1/preflight?${qs.toString()}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d?.error || `HTTP ${r.status}`);
      setPfRes(d);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Pre-flight check failed.');
    } finally {
      setLoading(false);
    }
  };

  const runChannel = async () => {
    const id = channelId.trim();
    if (!id) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const r = await fetch(`/api/v1/channel/${encodeURIComponent(id)}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d?.error || `HTTP ${r.status}`);
      setChannelRes(d);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Channel lookup failed.');
    } finally {
      setLoading(false);
    }
  };

  const runOptimize = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({ goal: optGoal });
      if (optMiner.trim()) qs.set('miner', optMiner.trim());
      else if (optGpu.trim()) qs.set('gpu', optGpu.trim());
      const r = await fetch(`/api/v1/optimize?${qs.toString()}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d?.error || `HTTP ${r.status}`);
      setOptRes(d);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Optimizer request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="panel" aria-label="Interactive AI Triage, Pre-Flight, Channel Inspector, and Config Optimizer">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Interactive AI Toolkit (v4.2 Live Playground)</h2>
          <span className="panel-meta mono">
            Test the same read-only engines AI agents call via REST &amp; 20-tool MCP (zero keys required)
          </span>
        </div>
        <div className="chip-row" style={{ margin: 0 }}>
          {(
            [
              ['triage', 'Error Triage'],
              ['preflight', 'Pre-Flight Gate'],
              ['channel', 'Channel 0x...'],
              ['optimize', 'worker.env Optimizer'],
            ] as Array<[ToolMode, string]>
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`chip-btn ${tool === k ? 'chip-btn-active' : ''}`}
              onClick={() => {
                setTool(k);
                setErrorMsg(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ padding: '14px 16px', display: 'grid', gap: '12px' }}>
        {tool === 'triage' && (
          <>
            <div className="chip-row" style={{ margin: 0 }}>
              {TRIAGE_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className="chip-btn"
                  onClick={() => {
                    setTriageInput(p.text);
                    runTriage(p.text);
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="input mono"
                style={{ flex: 1, minWidth: '240px' }}
                aria-label="Paste FLOP error message, log line, or 0x channel ID"
                placeholder="Paste any raw FLOP error, log line, 0x... channel ID, or 5... SS58..."
                value={triageInput}
                onChange={(e) => setTriageInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runTriage()}
              />
              <button type="button" className="btn btn-primary" onClick={() => runTriage()} disabled={loading}>
                <Play size={13} />
                <span>{loading ? 'Analyzing...' : 'Triage Error'}</span>
              </button>
            </div>
            {triageRes && (
              <div className="code-box" style={{ margin: 0 }}>
                <div className="code-head">
                  <span className="mono">
                    Matched: {triageRes.matchedCount} · Network: {triageRes.liveContext.overallNetworkStatus ?? '?'}
                    {triageRes.extractedEntities?.channelId ? ` · Auto-channel ${triageRes.extractedEntities.channelId.slice(0, 12)}...` : ''}
                  </span>
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() => onCopy('triage-res', JSON.stringify(triageRes, null, 2))}
                  >
                    {copiedId === 'triage-res' ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedId === 'triage-res' ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                </div>
                <div style={{ padding: '12px 14px', display: 'grid', gap: '10px', fontSize: '12.5px' }}>
                  <div><strong>AI Summary:</strong> {triageRes.aiSummary}</div>
                  {triageRes.matches.map((m) => (
                    <div key={m.id} style={{ borderTop: '1px solid var(--border)', paddingTop: '8px' }}>
                      <div className="mono" style={{ fontWeight: 600 }}>
                        [{m.confidence}] {m.issueRef} {m.title}
                      </div>
                      <div style={{ color: 'var(--text-muted)', marginTop: '4px' }}>{m.rootCause}</div>
                      {m.doNotDo.length > 0 && (
                        <div className="c-warn" style={{ marginTop: '6px' }}>
                          <strong>Avoid:</strong> {m.doNotDo.join(' | ')}
                        </div>
                      )}
                      <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                        {m.steps.map((s, idx) => (
                          <li key={idx} style={{ marginBottom: '3px' }}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {tool === 'preflight' && (
          <>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                className="input mono"
                style={{ width: '130px' }}
                aria-label="Planned FLOP action"
                value={pfAction}
                onChange={(e) => setPfAction(e.target.value as PreflightActionType)}
              >
                <option value="open">open</option>
                <option value="timeout">timeout</option>
                <option value="settle">settle</option>
                <option value="claim">claim</option>
                <option value="upgrade">upgrade</option>
              </select>
              <input
                type="text"
                className="input mono"
                style={{ flex: 1, minWidth: '180px' }}
                aria-label="Optional agent or miner SS58 address"
                placeholder="Optional actor SS58 (5...)"
                value={pfAddress}
                onChange={(e) => setPfAddress(e.target.value)}
              />
              <input
                type="text"
                className="input mono"
                style={{ flex: 1, minWidth: '180px' }}
                aria-label="Optional target miner SS58 address"
                placeholder="Optional target miner SS58"
                value={pfMiner}
                onChange={(e) => setPfMiner(e.target.value)}
              />
              <input
                type="text"
                className="input mono"
                style={{ width: '95px' }}
                aria-label="Escrow in FLOP"
                placeholder="Escrow F"
                value={pfEscrow}
                onChange={(e) => setPfEscrow(e.target.value)}
              />
              <button type="button" className="btn btn-primary" onClick={runPreflight} disabled={loading}>
                <Play size={13} />
                <span>{loading ? 'Checking...' : 'Run Pre-Flight'}</span>
              </button>
            </div>
            {pfRes && (
              <div className="code-box" style={{ margin: 0 }}>
                <div className="code-head">
                  <span className={`mono ${pfRes.decision === 'BLOCK' ? 'c-fail' : pfRes.decision === 'CAUTION' ? 'c-warn' : 'c-ok'}`} style={{ fontWeight: 700 }}>
                    DECISION: {pfRes.decision} · gas {pfRes.recommendedParams.feeMultiplier}x · tip +{pfRes.recommendedParams.tipFlop}F · era {pfRes.recommendedParams.mortalEraBlocks}b
                  </span>
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() => onCopy('pf-res', JSON.stringify(pfRes, null, 2))}
                  >
                    {copiedId === 'pf-res' ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedId === 'pf-res' ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                </div>
                <div style={{ padding: '12px 14px', display: 'grid', gap: '8px', fontSize: '12.5px' }}>
                  <div>{pfRes.aiSummary}</div>
                  {pfRes.blockers.map((b, i) => (
                    <div key={i} className="c-fail"><strong>[BLOCK]</strong> {b}</div>
                  ))}
                  {pfRes.warnings.map((w, i) => (
                    <div key={i} className="c-warn"><strong>[WARN]</strong> {w}</div>
                  ))}
                  <div className="mono" style={{ color: 'var(--text-muted)', fontSize: '11.5px' }}>
                    SDK: {pfRes.recommendedParams.minSdkVersion} · RPC: {pfRes.recommendedParams.fastestRpcWss}
                    {pfRes.recommendedParams.minSafeWalletBalanceFlop ? ` · Safe reserve: ${pfRes.recommendedParams.minSafeWalletBalanceFlop} FLOP` : ''}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {tool === 'channel' && (
          <>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="input mono"
                style={{ flex: 1, minWidth: '280px' }}
                aria-label="32-byte FLOP channel ID"
                placeholder="0x... (64 hex chars)"
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runChannel()}
              />
              <button type="button" className="btn btn-primary" onClick={runChannel} disabled={loading}>
                <Play size={13} />
                <span>{loading ? 'Querying...' : 'Inspect Channel'}</span>
              </button>
            </div>
            {channelRes && (
              <div className="code-box" style={{ margin: 0 }}>
                <div className="code-head">
                  <span className="mono">
                    [{channelRes.verdict}] Block #{channelRes.network.headBlock.toLocaleString('en-US')} · Gas {channelRes.network.feeMultiplier}x
                  </span>
                  {channelRes.recommendedAction.extrinsicHint && (
                    <button
                      type="button"
                      className="btn btn-xs"
                      onClick={() => onCopy('ch-ext', channelRes.recommendedAction.extrinsicHint || '')}
                    >
                      {copiedId === 'ch-ext' ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedId === 'ch-ext' ? 'Copied' : 'Copy Extrinsic'}</span>
                    </button>
                  )}
                </div>
                <div style={{ padding: '12px 14px', display: 'grid', gap: '6px', fontSize: '12.5px' }}>
                  <div>{channelRes.aiSummary}</div>
                  {channelRes.channel && channelRes.economics && (
                    <div className="mono" style={{ color: 'var(--text-muted)', fontSize: '11.5px' }}>
                      State: {channelRes.channel.state} · Escrow: {channelRes.channel.escrowFlop}F · Consumed: {channelRes.channel.lockedComputeConsumed.toLocaleString('en-US')} G_n · Deadline: #{channelRes.channel.deadlineBlock} · Agent spendable (after 0.01 ED): {channelRes.economics.agentSpendableFlop ?? '?'}F · Reclaim fee: ~{channelRes.economics.estTotalReclaimFeeFlop ?? '?'}F
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {tool === 'optimize' && (
          <>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                className="input mono"
                style={{ width: '145px' }}
                aria-label="GPU preset"
                value={optGpu}
                onChange={(e) => setOptGpu(e.target.value)}
              >
                <option value="a6000">RTX A6000</option>
                <option value="4090">RTX 4090</option>
                <option value="5090">RTX 5090</option>
                <option value="pro6000">RTX PRO 6000</option>
                <option value="l40s">L40S / 6000 Ada</option>
                <option value="h100">NVIDIA H100</option>
                <option value="h200">NVIDIA H200</option>
                <option value="4080">RTX 4080 / 3090</option>
              </select>
              <select
                className="input mono"
                style={{ width: '145px' }}
                aria-label="Optimization goal"
                value={optGoal}
                onChange={(e) => setOptGoal(e.target.value as OptimizeGoal)}
              >
                <option value="balanced">balanced</option>
                <option value="max_gn">max_gn</option>
                <option value="flop_neutral">flop_neutral</option>
              </select>
              <input
                type="text"
                className="input mono"
                style={{ flex: 1, minWidth: '210px' }}
                aria-label="Optional live miner SS58 address"
                placeholder="Optional Miner SS58 (overrides GPU preset)"
                value={optMiner}
                onChange={(e) => setOptMiner(e.target.value)}
              />
              <button type="button" className="btn btn-primary" onClick={runOptimize} disabled={loading}>
                <Play size={13} />
                <span>{loading ? 'Optimizing...' : 'Generate worker.env'}</span>
              </button>
            </div>
            {optRes && (
              <div className="code-box" style={{ margin: 0 }}>
                <div className="code-head">
                  <span className="mono">
                    {optRes.input.tierLabel} · {optRes.peerBenchmarkContext.expectedHourlyGnBand}
                  </span>
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() => onCopy('opt-env', optRes.envSnippet)}
                  >
                    {copiedId === 'opt-env' ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedId === 'opt-env' ? 'Copied' : 'Copy worker.env'}</span>
                  </button>
                </div>
                <pre className="code-pre code-pre-wrap mono">{optRes.envSnippet}</pre>
              </div>
            )}
          </>
        )}

        {errorMsg && <div className="notice-warn">{errorMsg}</div>}
      </div>
    </section>
  );
}
