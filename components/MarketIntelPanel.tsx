'use client';

import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, ShieldAlert } from 'lucide-react';
import type { GpuMarketEconomicsReport, StakeRadarReport } from '@/lib/flop-rpc';
import { FLOP_ISSUES_URL, formatCompactGn, formatFlop, shortSs58 } from './helpers';

interface MarketIntelPanelProps {
  loading: boolean;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  onQuickScan: (addr: string) => void;
}

export function MarketIntelPanel({
  loading,
  copiedId,
  onCopy,
  onQuickScan,
}: MarketIntelPanelProps) {
  const [market, setMarket] = useState<GpuMarketEconomicsReport | null>(null);
  const [radar, setRadar] = useState<StakeRadarReport | null>(null);
  const [marketView, setMarketView] = useState<'tiers' | 'models'>('tiers');
  const [showZeroMargin, setShowZeroMargin] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/market')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && Array.isArray(d.tiers)) setMarket(d);
      })
      .catch(() => {});
    fetch('/api/v1/stake-radar')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && typeof d.scannedMiners === 'number') setRadar(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      {/* Live GPU Tier & Model Economics Panel */}
      {market && market.tiers.length > 0 && (
        <section className="panel" aria-label="Live GPU tier and model economics">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Live GPU Tier &amp; Model Economics</h2>
              <span className="panel-meta mono">
                {market.totalDirectoryMiners.toLocaleString('en-US')} directory miners ·{' '}
                {market.totalEarningDirectoryMiners.toLocaleString('en-US')} earning in Period #
                {market.periodIndex ?? '?'} · API: /api/v1/market
              </span>
            </div>
            <div className="btn-group">
              <button
                type="button"
                className={`btn btn-xs ${marketView === 'tiers' ? 'btn-subtle' : ''}`}
                onClick={() => setMarketView('tiers')}
              >
                By GPU Tier
              </button>
              <button
                type="button"
                className={`btn btn-xs ${marketView === 'models' ? 'btn-subtle' : ''}`}
                onClick={() => setMarketView('models')}
              >
                By Model ({market.models.length})
              </button>
            </div>
          </div>

          <div className="table-wrap">
            {marketView === 'tiers' ? (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Hardware Tier</th>
                    <th>Earning</th>
                    <th>Med / P90 Gₙ</th>
                    <th>Est. Payout (Med / P90)</th>
                    <th>Escrow (Med / Top 10%)</th>
                    <th>D-0418 Floor</th>
                    <th>Dominant Model</th>
                  </tr>
                </thead>
                <tbody>
                  {market.tiers
                    .filter((t) => t.totalMiners > 0)
                    .map((t) => (
                      <tr key={t.id}>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--white)' }}>{t.label}</div>
                          <div className="mono" style={{ fontSize: '11px', color: 'var(--text-3)' }}>
                            {t.examples}
                          </div>
                        </td>
                        <td className="mono" style={{ color: 'var(--text-2)' }}>
                          {t.earningMiners.toLocaleString('en-US')}/{t.totalMiners.toLocaleString('en-US')}
                        </td>
                        <td className="mono">
                          {formatCompactGn(t.medianPeriodGn)}{' '}
                          <span style={{ color: 'var(--text-3)' }}>
                            / {formatCompactGn(t.p90PeriodGn)}
                          </span>
                        </td>
                        <td className="mono val-ok">
                          ~{formatFlop(t.medianEstPayoutFlop, 0)}F{' '}
                          <span style={{ color: 'var(--text-2)' }}>
                            / ~{formatFlop(t.p90EstPayoutFlop, 0)}F
                          </span>
                        </td>
                        <td className="mono">
                          {t.medianMinEscrowFlop !== null ? `${t.medianMinEscrowFlop.toFixed(2)}F` : '-'}
                          <span style={{ color: 'var(--text-3)' }}>
                            {' '}
                            /{' '}
                            {t.topDecileMedianEscrowFlop !== null
                              ? `${t.topDecileMedianEscrowFlop.toFixed(2)}F`
                              : '-'}
                          </span>
                        </td>
                        <td className="mono" style={{ color: 'var(--text-2)' }}>
                          {t.minD0418StakeFlop.toLocaleString('en-US')} F
                        </td>
                        <td className="mono" style={{ color: 'var(--text-2)' }}>
                          {t.dominantModel ?? '-'}
                          {t.dominantModelPct ? ` (${t.dominantModelPct}%)` : ''}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Model</th>
                    <th>Fleet Share</th>
                    <th>Earning</th>
                    <th>Med Cap</th>
                    <th>Med / P90 Gₙ</th>
                    <th>Est. Payout (Med / P90)</th>
                    <th>Escrow (Med / Top 10%)</th>
                  </tr>
                </thead>
                <tbody>
                  {market.models.map((m) => (
                    <tr key={m.model}>
                      <td className="mono" style={{ color: 'var(--white)', fontWeight: 600 }}>
                        {m.model}
                      </td>
                      <td className="mono" style={{ color: 'var(--text-2)' }}>
                        {m.shareOfFleetPct}% ({m.totalMiners})
                      </td>
                      <td className="mono" style={{ color: 'var(--text-2)' }}>
                        {m.earningMiners}/{m.totalMiners}
                      </td>
                      <td className="mono">{formatCompactGn(m.medianCapGflops)} Gₙ/s</td>
                      <td className="mono">
                        {formatCompactGn(m.medianPeriodGn)}{' '}
                        <span style={{ color: 'var(--text-3)' }}>
                          / {formatCompactGn(m.p90PeriodGn)}
                        </span>
                      </td>
                      <td className="mono val-ok">
                        ~{formatFlop(m.medianEstPayoutFlop, 0)}F{' '}
                        <span style={{ color: 'var(--text-2)' }}>
                          / ~{formatFlop(m.p90EstPayoutFlop, 0)}F
                        </span>
                      </td>
                      <td className="mono">
                        {m.medianMinEscrowFlop !== null ? `${m.medianMinEscrowFlop.toFixed(2)}F` : '-'}
                        <span style={{ color: 'var(--text-3)' }}>
                          {' '}
                          /{' '}
                          {m.topDecileMedianEscrowFlop !== null
                            ? `${m.topDecileMedianEscrowFlop.toFixed(2)}F`
                            : '-'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* Live Fleet-Wide D-0418 Stake Floor Radar (#4782) */}
      {radar && (
        <section className="panel" aria-label="Live D-0418 Stake Floor Radar">
          <div className="panel-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 className="panel-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                <ShieldAlert size={14} aria-hidden="true" />
                <span>Live D-0418 Stake Floor Radar</span>
              </h2>
              <a
                href={`${FLOP_ISSUES_URL}4782`}
                target="_blank"
                rel="noreferrer"
                className="row-ref mono"
              >
                #4782
              </a>
              <span className="panel-meta mono">
                {radar.scannedMiners.toLocaleString('en-US')} active miners verified on-chain ·{' '}
                {radar.atRiskPct}% at risk
              </span>
            </div>

            <div className="btn-group">
              <span
                className={`tag tag-pill mono ${
                  radar.underBondedCount > 0 ? 'tag-fail' : 'tag-ok'
                }`}
              >
                <span
                  className={`status-dot ${radar.underBondedCount > 0 ? 'status-dot-fail' : ''}`}
                />
                {radar.underBondedCount} under-bonded
              </span>
              <span className="tag tag-pill tag-warn mono">
                <span className="status-dot status-dot-warn" />
                {radar.zeroMarginCount} zero-margin (&lt;0.05F)
              </span>
              {radar.zeroMarginSample.length > 0 && (
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => setShowZeroMargin((v) => !v)}
                >
                  <span>{showZeroMargin ? 'Hide Zero-Margin' : 'Zero-Margin List'}</span>
                  {showZeroMargin ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
              )}
            </div>
          </div>

          {radar.underBondedMiners.length > 0 ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Under-Bonded Miner (Settles Refused)</th>
                    <th>Cap</th>
                    <th>Shortfall</th>
                    <th>Period Gₙ</th>
                    <th style={{ textAlign: 'right' }}>Recovery Action</th>
                  </tr>
                </thead>
                <tbody>
                  {radar.underBondedMiners.slice(0, 8).map((u) => (
                    <tr key={u.address}>
                      <td className="mono" title={u.address}>
                        {shortSs58(u.address)}
                        {u.model && (
                          <span style={{ color: 'var(--text-3)', marginLeft: '6px' }}>
                            {u.model.replace(/^Qwen\//i, '')}
                          </span>
                        )}
                      </td>
                      <td className="mono">{u.capGflopsPerSec.toLocaleString('en-US')} Gₙ/s</td>
                      <td className="mono val-fail">{u.marginFlop.toFixed(4)} FLOP</td>
                      <td className="mono">
                        {formatCompactGn(u.periodGn)} Gₙ
                        {u.periodRank ? ` (#${u.periodRank})` : ''}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn btn-xs btn-subtle"
                            onClick={() => onCopy(`sr-${u.address}`, u.topUpExtrinsicHint)}
                          >
                            {copiedId === `sr-${u.address}` ? <Check size={12} /> : <Copy size={12} />}
                            <span>
                              {copiedId === `sr-${u.address}`
                                ? 'Copied'
                                : `Copy +${u.recommendedTopUpFlop}F topUp`}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-xs"
                            disabled={loading}
                            onClick={() => onQuickScan(u.address)}
                          >
                            Inspect
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="panel-body" style={{ color: 'var(--text-2)', fontSize: '12.5px' }}>
              0 active miners currently under-bonded on-chain. {radar.zeroMarginCount} miners have{' '}
              <span className="mono">&lt;0.05 FLOP</span> margin above the D-0418 floor (1 micro-slash away from{' '}
              <span className="mono">MinerUnderCapacityBonded</span>).
            </div>
          )}

          {showZeroMargin && radar.zeroMarginSample.length > 0 && (
            <div className="table-wrap" style={{ borderTop: '1px solid var(--border)' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Top Zero-Margin Miners (&lt;0.05 FLOP Cushion)</th>
                    <th>Cap</th>
                    <th>Margin</th>
                    <th>Period Gₙ</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {radar.zeroMarginSample.slice(0, 10).map((z) => (
                    <tr key={z.address}>
                      <td className="mono" title={z.address}>
                        {shortSs58(z.address)}
                      </td>
                      <td className="mono">{z.capGflopsPerSec.toLocaleString('en-US')} Gₙ/s</td>
                      <td className="mono val-warn">+{z.marginFlop.toFixed(4)} FLOP</td>
                      <td className="mono">
                        {formatCompactGn(z.periodGn)} Gₙ
                        {z.periodRank ? ` (#${z.periodRank})` : ''}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-xs"
                          disabled={loading}
                          onClick={() => onQuickScan(z.address)}
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}
