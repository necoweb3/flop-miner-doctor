'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import type { NetworkIntegrityReport } from '@/lib/flop-observatory';

export function IntegrityObservatoryPanel() {
  const [data, setData] = useState<NetworkIntegrityReport | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/v1/integrity');
      if (r.ok) {
        const d = (await r.json()) as NetworkIntegrityReport;
        if (d?.rewardDistribution) setData(d);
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

  const rd = data?.rewardDistribution ?? null;
  const sf = data?.settlementFlowAudit ?? null;
  const gr = data?.gasRunwayAuditTop500 ?? null;

  return (
    <section className="panel" aria-label="Protocol Decentralization and Integrity Observatory">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Protocol Decentralization &amp; Model Demand Observatory</h2>
          <span className="panel-meta mono">
            {data
              ? `Period #${data.periodIndex} · ${rd!.activeEarningMiners.toLocaleString('en-US')} earning miners · objective on-chain distribution & #4798 demand`
              : 'Computing Period Gini, Top-500 gas runway & per-model demand...'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-xs" onClick={load} disabled={loading}>
            <RefreshCw size={12} className={loading ? 'spin' : ''} />
            <span>{loading ? 'Scanning...' : 'Refresh'}</span>
          </button>
          <a href="/api/v1/integrity?format=md" target="_blank" rel="noreferrer" className="btn btn-xs mono">
            <span>?format=md</span>
            <ArrowUpRight size={11} />
          </a>
        </div>
      </div>

      <div style={{ padding: '14px 16px', display: 'grid', gap: '12px' }}>
        <div className="control-strip control-strip-4 mono" style={{ marginBottom: 0 }}>
          <div className="control-item">
            <span className="control-k">PERIOD GINI</span>
            <span className={`control-v ${rd?.decentralizationVerdict === 'HIGHLY_DECENTRALIZED' ? 'c-ok' : 'c-warn'}`}>
              {rd ? rd.giniCoefficient.toFixed(3) : '--'}
            </span>
            <span className="control-sub">
              {rd ? rd.decentralizationVerdict.replace(/_/g, ' ') : 'loading'}
            </span>
          </div>
          <div className="control-item">
            <span className="control-k">TOP-10 / TOP-50</span>
            <span className="control-v">
              {rd ? `${rd.top10SharePct}% / ${rd.top50SharePct}%` : '--'}
            </span>
            <span className="control-sub">
              {rd ? `Top-100: ${rd.top100SharePct}% of Period G_n` : 'share'}
            </span>
          </div>
          <div className="control-item">
            <span className="control-k">TOP-500 RUNWAY</span>
            <span className={`control-v ${gr && gr.below500FlopCount > 5 ? 'c-warn' : 'c-ok'}`}>
              {gr ? `${gr.below500FlopCount} <500F` : '--'}
            </span>
            <span className="control-sub">
              {gr ? `${gr.below2000FlopCount} miners <2,000 FLOP` : '100x gas watch'}
            </span>
          </div>
          <div className="control-item">
            <span className="control-k">SETTLE PAIR MAX</span>
            <span className={`control-v ${sf?.concentrationFlag === 'NORMAL' ? 'c-ok' : 'c-warn'}`}>
              {sf ? `${sf.maxSinglePairGnSharePct}%` : '--'}
            </span>
            <span className="control-sub">
              {sf
                ? `repeat ${sf.repeatPairSharePct}% · ${sf.singleCounterpartyMinerCount} >80% single-agent · ${sf.uniqueAgents}a/${sf.uniqueMiners}m`
                : '12-block window'}
            </span>
          </div>
          {data?.networkFrictionSummary?.blockTimeCapEfficiencyPct != null && (
            <div className="control-item" style={{ gridColumn: '1 / -1' }}>
              <span className="control-k">#4838 BLOCK-TIME EFFECTIVE CAP EFFICIENCY</span>
              <span className="control-v c-warn">
                {data.networkFrictionSummary.blockTimeCapEfficiencyPct}% realized ceiling @ {data.networkFrictionSummary.avgBlockTimeMs}ms blocks
              </span>
              <span className="control-sub">
                Per-block cap accounting scales realized G_n/s by 1000 / avgBlockTimeMs (#4838) · DA hygiene {data.networkFrictionSummary.daEndpointHygienePct ?? '?'}%
              </span>
            </div>
          )}
        </div>
      </div>

      {data && data.modelDemandEfficiency.length > 0 && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Model (#4798 Demand Audit)</th>
                <th>Earning / Listed</th>
                <th>Median Period Gₙ</th>
                <th>P90 Period Gₙ</th>
                <th>Demand Signal</th>
              </tr>
            </thead>
            <tbody>
              {data.modelDemandEfficiency.slice(0, 8).map((m) => (
                <tr key={m.model}>
                  <td className="mono" style={{ color: 'var(--white)' }}>{m.model}</td>
                  <td className="mono">
                    {m.earningMiners}/{m.totalMiners} ({m.earningSharePct}%)
                  </td>
                  <td className="mono">{(m.medianPeriodGn / 1e6).toFixed(0)}M</td>
                  <td className="mono">{(m.p90PeriodGn / 1e6).toFixed(0)}M</td>
                  <td>
                    <span
                      className={`pill mono ${
                        m.demandStatus === 'HIGH_DEMAND'
                          ? 'pill-pass'
                          : m.demandStatus === 'ZERO_DEMAND_4798'
                            ? 'pill-fail'
                            : 'pill-warn'
                      }`}
                    >
                      {m.demandStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
