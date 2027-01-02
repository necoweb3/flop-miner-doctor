'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import type { DaConsensusHealthReport } from '@/lib/flop-observatory';
import { shortSs58 } from './helpers';

interface DaObservatoryPanelProps {
  onSelectValidator: (addr: string) => void;
}

export function DaObservatoryPanel({ onSelectValidator }: DaObservatoryPanelProps) {
  const [data, setData] = useState<DaConsensusHealthReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<'producers' | 'da_issues'>('producers');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/v1/da-health');
      if (r.ok) {
        const d = (await r.json()) as DaConsensusHealthReport;
        if (d?.da) setData(d);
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

  const daTone =
    !data
      ? ''
      : data.da.endpointHygienePct >= 95
        ? 'c-ok'
        : data.da.endpointHygienePct >= 85
          ? 'c-warn'
          : 'c-fail';
  const prodTone =
    !data
      ? ''
      : data.consensus.zeroBlockProducers === 0 && data.consensus.underperformingProducers === 0
        ? 'c-ok'
        : data.consensus.zeroBlockProducers >= 4
          ? 'c-fail'
          : 'c-warn';

  return (
    <section className="panel" aria-label="Live DA Custody and Consensus Observatory">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Live DA Custody &amp; Consensus Observatory</h2>
          <span className="panel-meta mono">
            {data
              ? `Session #${data.currentSession} · #${data.headBlock.toLocaleString('en-US')} (lag ${data.finalityLagBlocks}b) · #4805 / #4743 / #4717`
              : 'Querying on-chain daRegistry & 32-seat producerCommittee...'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-xs" onClick={load} disabled={loading}>
            <RefreshCw size={12} className={loading ? 'spin' : ''} />
            <span>{loading ? 'Scanning...' : 'Refresh'}</span>
          </button>
          <a href="/api/v1/da-health?format=md" target="_blank" rel="noreferrer" className="btn btn-xs mono">
            <span>?format=md</span>
            <ArrowUpRight size={11} />
          </a>
        </div>
      </div>

      <div style={{ padding: '14px 16px', display: 'grid', gap: '12px' }}>
        <div className="control-strip control-strip-4 mono" style={{ marginBottom: 0 }}>
          <div className="control-item">
            <span className="control-k">DA VOLUME</span>
            <span className="control-v">
              {data ? `${data.da.totalTerabytesStored.toFixed(2)} TB` : '--'}
            </span>
            <span className="control-sub">
              {data ? `${(data.da.totalBlobs / 1e6).toFixed(1)}M blobs · RF=${data.da.replicationFactor}` : 'loading'}
            </span>
          </div>
          <div className="control-item">
            <span className="control-k">DA HYGIENE</span>
            <span className={`control-v ${daTone}`}>
              {data ? `${data.da.endpointHygienePct}%` : '--'}
            </span>
            <span className="control-sub">
              {data
                ? `${data.da.validPublicEndpoints}/${data.da.registeredEndpointsTotal} valid · ${data.da.invalidOrPrivateEndpoints} bad`
                : 'auditing endpoints'}
            </span>
          </div>
          <div className="control-item">
            <span className="control-k">PRODUCERS</span>
            <span className={`control-v ${prodTone}`}>
              {data ? `${data.consensus.healthyProducers}/${data.consensus.producerSeats} OK` : '--'}
            </span>
            <span className="control-sub">
              {data
                ? `${data.consensus.underperformingProducers} low · ${data.consensus.zeroBlockProducers} zero · ${data.consensus.currentlyBannedCount} ban`
                : '32-seat committee'}
            </span>
          </div>
          <div className="control-item">
            <span className="control-k">DA DEPOSITS</span>
            <span className="control-v">
              {data ? `${(data.da.totalDepositsHeldFlop / 1e3).toFixed(1)}k FLOP` : '--'}
            </span>
            <span className="control-sub">
              {data
                ? `${data.consensus.activeSessionValidators} vals · ${data.consensus.alephCommitteeSize} Aleph`
                : 'on-chain'}
            </span>
          </div>
        </div>

        <div className="chip-row" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className={`chip-btn ${view === 'producers' ? 'chip-btn-active' : ''}`}
            onClick={() => setView('producers')}
          >
            32-Seat Producer Committee ({data?.producers.length ?? 0})
          </button>
          <button
            type="button"
            className={`chip-btn ${view === 'da_issues' ? 'chip-btn-active' : ''}`}
            onClick={() => setView('da_issues')}
          >
            Misconfigured / Private DA Endpoints ({data?.invalidDaValidators.length ?? 0})
          </button>
        </div>
      </div>

      {view === 'producers' ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Validator</th>
                <th>Authored</th>
                <th>Expected</th>
                <th>Rate</th>
                <th>DA Endpoint</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data && data.producers.length > 0 ? (
                data.producers.slice(0, 12).map((p) => (
                  <tr key={p.validator}>
                    <td className="mono">
                      <button
                        type="button"
                        className="link-inline mono"
                        onClick={() => onSelectValidator(p.validator)}
                      >
                        {shortSs58(p.validator)}
                      </button>
                    </td>
                    <td className="mono">{p.authoredBlocks}</td>
                    <td className="mono">{p.expectedBlocks}</td>
                    <td className="mono">{p.productionPct}%</td>
                    <td>
                      <span className={`pill mono ${p.hasValidDaEndpoint ? 'pill-pass' : 'pill-warn'}`}>
                        {p.hasValidDaEndpoint ? 'PUBLIC' : 'MISSING/PRIV'}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`pill mono ${
                          p.status === 'HEALTHY'
                            ? 'pill-pass'
                            : p.status === 'UNDERPERFORMING'
                              ? 'pill-warn'
                              : 'pill-fail'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="mono" style={{ textAlign: 'center', color: 'var(--text-3)', padding: '16px' }}>
                    {loading ? 'Loading 32-seat producer committee...' : 'No producer data available.'}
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
                <th>Validator</th>
                <th>Active Set</th>
                <th>Issue (#4805 / #4743)</th>
                <th>Registered URL</th>
              </tr>
            </thead>
            <tbody>
              {data && data.invalidDaValidators.length > 0 ? (
                data.invalidDaValidators.slice(0, 12).map((v) => (
                  <tr key={v.validator}>
                    <td className="mono">
                      <button
                        type="button"
                        className="link-inline mono"
                        onClick={() => onSelectValidator(v.validator)}
                      >
                        {shortSs58(v.validator)}
                      </button>
                    </td>
                    <td>
                      <span className={`pill mono ${v.inActiveSession ? 'pill-fail' : 'pill-warn'}`}>
                        {v.inActiveSession ? 'ACTIVE' : 'STANDBY'}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-2)' }}>{v.issue}</td>
                    <td className="mono" style={{ color: 'var(--text-3)' }}>
                      {v.endpointUrl ?? 'none'}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="mono" style={{ textAlign: 'center', color: 'var(--text-3)', padding: '16px' }}>
                    {loading ? 'Auditing DA endpoints...' : 'All registered DA endpoints look valid.'}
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
