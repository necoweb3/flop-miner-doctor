'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Check, Copy, RefreshCw } from 'lucide-react';
import type { RescueRadarReport } from '@/lib/flop-observatory';
import { shortHex, shortSs58 } from './helpers';

interface RescueRadarPanelProps {
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  onQuickScanAgent: (addr: string) => void;
  onInspectMiner: (addr: string) => void;
}

export function RescueRadarPanel({
  copiedId,
  onCopy,
  onQuickScanAgent,
  onInspectMiner,
}: RescueRadarPanelProps) {
  const [data, setData] = useState<RescueRadarReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<'deadlocked' | 'zombies'>('deadlocked');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/v1/rescue-radar');
      if (r.ok) {
        const d = (await r.json()) as RescueRadarReport;
        if (d?.networkTotals) setData(d);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const nt = data?.networkTotals ?? null;

  return (
    <section className="panel" aria-label="Network-wide deadlocked channel rescue radar">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Network-Wide Deadlocked Channel Rescue Radar</h2>
          <span className="panel-meta mono">
            {data
              ? `Scanned ${nt!.totalReservedSlots.toLocaleString('en-US')} live slots across ${nt!.minersWithReservations.toLocaleString('en-US')} miners · #4786 / #4799 / #4803`
              : 'Scanning all live on-chain minerCapacityReservations...'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {data?.batchRescueTop10Extrinsic && (
            <button
              type="button"
              className="btn btn-xs btn-subtle"
              onClick={() => onCopy('batch-rescue-10', data.batchRescueTop10Extrinsic!)}
              title="Copy 1-tx utility.batchAll permissionless timeout call to rescue top 10 deadlocked agents"
            >
              {copiedId === 'batch-rescue-10' ? <Check size={12} /> : <Copy size={12} />}
              <span>{copiedId === 'batch-rescue-10' ? 'Copied Batch-10' : 'Copy 1-Tx Batch Rescue'}</span>
            </button>
          )}
          <button type="button" className="btn btn-xs" onClick={load} disabled={loading}>
            <RefreshCw size={12} className={loading ? 'spin' : ''} />
            <span>{loading ? 'Scanning...' : 'Refresh'}</span>
          </button>
          <a href="/api/v1/rescue-radar?format=md" target="_blank" rel="noreferrer" className="btn btn-xs mono">
            <span>?format=md</span>
            <ArrowUpRight size={11} />
          </a>
        </div>
      </div>

      <div style={{ padding: '14px 16px', display: 'grid', gap: '12px' }}>
        <div className="control-strip control-strip-4 mono" style={{ marginBottom: 0 }}>
          <div className="control-item">
            <span className="control-k">EXPIRED ZOMBIES</span>
            <span className={`control-v ${nt && nt.expiredZombieSlots > 500 ? 'c-warn' : ''}`}>
              {nt ? nt.expiredZombieSlots.toLocaleString('en-US') : '--'}
            </span>
            <span className="control-sub">
              {nt ? `${nt.zombieCapacitySharePct}% of ${nt.totalReservedSlots.toLocaleString('en-US')} slots` : 'scanning'}
            </span>
          </div>
          <div className="control-item">
            <span className="control-k">DEADLOCKED #4786</span>
            <span className={`control-v ${nt && nt.deadlockedChannelCount > 0 ? 'c-fail' : 'c-ok'}`}>
              {nt ? `${nt.deadlockedChannelCount} ch` : '--'}
            </span>
            <span className="control-sub">
              {nt ? `${nt.deadlockedUniqueAgents} stranded agents (oldest ${nt.sampledExpiredChannels})` : 'sampling oldest'}
            </span>
          </div>
          <div className="control-item">
            <span className="control-k">TRAPPED ESCROW</span>
            <span className="control-v">
              {nt ? `${nt.deadlockedLockedFlop.toLocaleString('en-US')} FLOP` : '--'}
            </span>
            <span className="control-sub">
              {nt ? `${nt.sampledLockedFlop.toLocaleString('en-US')}F total in sample` : 'locked on-chain'}
            </span>
          </div>
          <div className="control-item">
            <span className="control-k">RESCUE COST</span>
            <span className="control-v">
              {data ? `~${data.estTotalRescueCostFlop} FLOP` : '--'}
            </span>
            <span className="control-sub">
              {data ? `gas ${data.feeMultiplier}x · tip +${data.estTipFlop}F` : 'permissionless timeout()'}
            </span>
          </div>
        </div>

        <div className="chip-row" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className={`chip-btn ${view === 'deadlocked' ? 'chip-btn-active' : ''}`}
            onClick={() => setView('deadlocked')}
          >
            Deadlocked Agents (#4786, {data?.deadlockedChannels.length ?? 0})
          </button>
          <button
            type="button"
            className={`chip-btn ${view === 'zombies' ? 'chip-btn-active' : ''}`}
            onClick={() => setView('zombies')}
          >
            Top Zombie-Holding Miners (#4803, {data?.topZombieMiners.length ?? 0})
          </button>
        </div>
      </div>

      {view === 'deadlocked' ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Channel</th>
                <th>Stranded Agent</th>
                <th>Escrow</th>
                <th>Agent Free</th>
                <th>Overdue</th>
                <th style={{ textAlign: 'right' }}>Permissionless Rescue</th>
              </tr>
            </thead>
            <tbody>
              {data && data.deadlockedChannels.length > 0 ? (
                data.deadlockedChannels.slice(0, 12).map((c) => (
                  <tr key={c.channelId}>
                    <td className="mono" style={{ color: 'var(--white)' }}>
                      {shortHex(c.channelId)}
                    </td>
                    <td className="mono">
                      <button
                        type="button"
                        className="link-inline mono"
                        onClick={() => onQuickScanAgent(c.agent)}
                      >
                        {shortSs58(c.agent)}
                      </button>
                    </td>
                    <td className="mono" style={{ color: 'var(--ok)' }}>
                      {c.escrowFlop.toFixed(2)} FLOP
                    </td>
                    <td className="mono" style={{ color: 'var(--fail)' }}>
                      {c.agentFreeBalanceFlop.toFixed(3)} F
                    </td>
                    <td className="mono">{c.estHoursOverdue}h</td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => onCopy(`rr-${c.channelId}`, c.extrinsicHint)}
                      >
                        {copiedId === `rr-${c.channelId}` ? <Check size={12} /> : <Copy size={12} />}
                        <span>{copiedId === `rr-${c.channelId}` ? 'Copied' : 'timeout()'}</span>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="mono" style={{ textAlign: 'center', color: 'var(--text-3)', padding: '16px' }}>
                    {loading ? 'Scanning live on-chain reservations for deadlocked agents...' : 'No deadlocked channels detected in sample.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Miner</th>
                <th>Expired Zombies</th>
                <th>Total Reserved</th>
                <th>Zombie Share</th>
                <th>Oldest Overdue</th>
              </tr>
            </thead>
            <tbody>
              {data && data.topZombieMiners.length > 0 ? (
                data.topZombieMiners.slice(0, 12).map((m) => (
                  <tr key={m.miner}>
                    <td className="mono">
                      <button
                        type="button"
                        className="link-inline mono"
                        onClick={() => onInspectMiner(m.miner)}
                      >
                        {shortSs58(m.miner)}
                      </button>
                    </td>
                    <td className="mono" style={{ color: 'var(--fail)' }}>
                      {m.expiredSlots}
                    </td>
                    <td className="mono">{m.totalReservedSlots}</td>
                    <td className="mono">{m.zombieSharePct}%</td>
                    <td className="mono">{m.oldestOverdueBlocks.toLocaleString('en-US')} blks</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="mono" style={{ textAlign: 'center', color: 'var(--text-3)', padding: '16px' }}>
                    {loading ? 'Ranking zombie-holding miners...' : 'No zombie miners detected.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
