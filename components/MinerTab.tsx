'use client';

import {
  ArrowUpRight,
  Bell,
  Braces,
  Check,
  Copy,
  Flame,
  GitCompareArrows,
  Layers,
  Link2,
  Search,
  Send,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { FleetAuditReport, MinerDiagnosticReport } from '@/lib/flop-rpc';
import { LinkedText } from './LinkedText';
import { MarketIntelPanel } from './MarketIntelPanel';
import { PriorityActionsPanel } from './PriorityActionsPanel';
import { CopyEvidenceButton } from './CopyEvidenceButton';
import type { SavedAccount } from './useWatchlist';
import {
  FLOP_ISSUES_URL,
  SAMPLE_LEGACY_MINER,
  SAMPLE_PROBED_MINER,
  buildMinerAiPrompt,
  formatCompactGn,
  formatFlop,
  formatVoucherDisplay,
  prettifyUnits,
  shortHex,
  shortSs58,
  statusColorClass,
  statusDotClass,
  verdictRailClass,
  type NetworkSummary,
} from './helpers';

interface MinerTabProps {
  minerInput: string;
  endpointInput: string;
  onMinerChange: (v: string) => void;
  onEndpointChange: (v: string) => void;
  onSubmit: () => void;
  onQuickScan: (addr: string, ep?: string) => void;
  network: NetworkSummary | null;
  loading: boolean;
  error: string | null;
  report: MinerDiagnosticReport | null;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  savedMiners: SavedAccount[];
  recentMiners: string[];
  isSaved: boolean;
  onToggleSave: () => void;
  onRemoveSaved: (addr: string) => void;
  fleetLoading: boolean;
  fleetAudit: FleetAuditReport | null;
  fleetError: string | null;
  onFleetScan: () => void;
  onClearFleet: () => void;
  compareOpen: boolean;
  onToggleCompare: () => void;
  compareInput: string;
  onCompareInputChange: (v: string) => void;
  compareLoading: boolean;
  compareError: string | null;
  compareReport: MinerDiagnosticReport | null;
  onRunCompare: (addr: string) => void;
  onClearCompare: () => void;
  onOpenObservatory?: () => void;
}

export function MinerTab({
  minerInput,
  endpointInput,
  onMinerChange,
  onEndpointChange,
  onSubmit,
  onQuickScan,
  network,
  loading,
  error,
  report,
  copiedId,
  onCopy,
  savedMiners,
  recentMiners,
  isSaved,
  onToggleSave,
  onRemoveSaved,
  fleetLoading,
  fleetAudit,
  fleetError,
  onFleetScan,
  onClearFleet,
  compareOpen,
  onToggleCompare,
  compareInput,
  onCompareInputChange,
  compareLoading,
  compareError,
  compareReport,
  onRunCompare,
  onClearCompare,
  onOpenObservatory,
}: MinerTabProps) {
  const checkById = (id: string) => report?.checks.find((c) => c.id === id);
  const calStatus = checkById('calibration')?.status;
  const capStatus = checkById('burst_cap')?.status;
  const balStatus = checkById('ops_balance')?.status;
  const slotStatus = checkById('zombie_slots')?.status;

  const br = report?.miner.blockRewards ?? null;
  const settleHealth = report?.miner.recentSettleHealth ?? null;
  const capStake = report?.miner.capacityStake ?? null;
  const peerBench = report?.miner.peerBenchmark ?? null;
  const dirProfile = report?.miner.directoryProfile ?? null;
  const stakeTone = capStake?.underBonded ? 'fail' : capStake?.thinMargin ? 'warn' : 'ok';
  const throughputTone =
    settleHealth?.suspect4384Loop
      ? 'fail'
      : (settleHealth?.slotChurnPct ?? 0) >= 50 || (settleHealth?.failedSettles ?? 0) > 0
        ? 'warn'
        : 'ok';
  const peerTone =
    checkById('peer_benchmark')?.status === 'WARN'
      ? 'warn'
      : (peerBench?.yourPercentileInClass ?? 0) >= 50
        ? 'ok'
        : 'warn';
  const liveEscrowVal =
    report?.miner.offerProbe?.minEscrowFlop && Number.isFinite(Number(report.miner.offerProbe.minEscrowFlop))
      ? Number(report.miner.offerProbe.minEscrowFlop)
      : dirProfile?.minEscrowFlop ?? null;
  const liveLatencyVal =
    report?.miner.offerProbe?.reachable
      ? report.miner.offerProbe.latencyMs
      : dirProfile?.latencyMs ?? null;
  const liveWindowVal =
    report?.miner.offerProbe?.maxDuration ?? dirProfile?.maxDurationBlocks ?? null;
  const epochElapsedPct = br
    ? Math.min(
        100,
        Math.max(
          2,
          Math.round(
            ((br.distributionPeriodBlocks - br.blocksRemaining) / br.distributionPeriodBlocks) * 100
          )
        )
      )
    : 0;

  const topMiners = network?.blockRewards?.topMiners ?? [];
  const filteredRecents = recentMiners.filter(
    (addr) => !savedMiners.some((s) => s.address === addr)
  );

  const comparePresets: Array<{ label: string; addr: string }> = [];
  if (report) {
    for (const s of savedMiners) {
      if (s.address !== report.miner.address && comparePresets.length < 2) {
        comparePresets.push({ label: `Saved ${shortSs58(s.address)}`, addr: s.address });
      }
    }
    if (report.miner.address !== SAMPLE_PROBED_MINER) {
      comparePresets.push({ label: 'Probed RTX A6000', addr: SAMPLE_PROBED_MINER });
    }
    if (report.miner.address !== SAMPLE_LEGACY_MINER) {
      comparePresets.push({ label: 'Legacy 1660S', addr: SAMPLE_LEGACY_MINER });
    }
    if (topMiners[0] && topMiners[0].address !== report.miner.address) {
      comparePresets.push({ label: '#1 Period Leader', addr: topMiners[0].address });
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Miner Diagnostics</h1>
          <p className="page-desc">
            Inspect calibration lease, <span className="mono">gpu-probe-v1</span> capacity,{' '}
            <span className="mono">D-0418</span> stake margin (<span className="mono">#4782</span>),{' '}
            realized <span className="mono">Gₙ/hr</span>, same-GPU peer benchmarks, and auto-probed{' '}
            <span className="mono">/session/offer</span> directly from FLOP Testnet RPC.
          </p>
        </div>
      </div>

      <section className="command-deck" aria-label="Miner query">
        <form
          className="query-bar"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <div className="field">
            <label htmlFor="miner-ss58" className="field-label">
              Miner SS58 Address
            </label>
            <input
              id="miner-ss58"
              name="miner"
              type="text"
              className="input mono"
              value={minerInput}
              onChange={(e) => onMinerChange(e.target.value)}
              placeholder="5FQu8YdWnqcSCxFL4r6xRC4NsjK8DAj8nqV2nbhWrvGnQcDh"
              autoComplete="off"
              spellCheck={false}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="miner-endpoint" className="field-label">
              Public Endpoint <span className="field-opt">(optional HTTPS)</span>
            </label>
            <input
              id="miner-endpoint"
              name="endpoint"
              type="url"
              className="input mono"
              value={endpointInput}
              onChange={(e) => onEndpointChange(e.target.value)}
              placeholder="https://miner.example.com"
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-h38" disabled={loading}>
            <Search size={14} aria-hidden="true" />
            <span>{loading ? 'Scanning…' : 'Inspect Miner'}</span>
          </button>
        </form>

        <div className="sample-row">
          <span className="sample-label">Quick examples:</span>
          <button
            type="button"
            className="sample-chip mono"
            disabled={loading}
            onClick={() => onQuickScan(SAMPLE_PROBED_MINER)}
          >
            Probed RTX A6000 ({SAMPLE_PROBED_MINER.slice(0, 6)}…)
          </button>
          <button
            type="button"
            className="sample-chip mono"
            disabled={loading}
            onClick={() => onQuickScan(SAMPLE_LEGACY_MINER)}
          >
            Probed GTX 1660S ({SAMPLE_LEGACY_MINER.slice(0, 6)}…)
          </button>
        </div>

        {(savedMiners.length > 0 || filteredRecents.length > 0) && (
          <div className="watchlist-row">
            {savedMiners.length > 0 && (
              <div className="watchlist-group">
                <span className="sample-label watchlist-label">
                  <Star size={11} aria-hidden="true" />
                  <span>Saved ({savedMiners.length}):</span>
                </span>
                {savedMiners.map((m) => (
                  <span key={m.address} className="saved-pill mono">
                    <button
                      type="button"
                      className="saved-pill-main"
                      disabled={loading}
                      onClick={() => onQuickScan(m.address, m.endpoint ?? '')}
                      title={m.address}
                    >
                      {m.lastVerdict && (
                        <span className={statusDotClass(m.lastVerdict)} aria-hidden="true" />
                      )}
                      <span>{shortSs58(m.address)}</span>
                    </button>
                    <button
                      type="button"
                      className="saved-pill-del"
                      aria-label={`Remove ${m.address} from watchlist`}
                      onClick={() => onRemoveSaved(m.address)}
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
                {savedMiners.length >= 2 && (
                  <button
                    type="button"
                    className="btn btn-xs btn-subtle"
                    disabled={fleetLoading}
                    onClick={onFleetScan}
                  >
                    <Layers size={12} aria-hidden="true" />
                    <span>{fleetLoading ? 'Scanning fleet…' : `Scan All (${savedMiners.length})`}</span>
                  </button>
                )}
              </div>
            )}

            {savedMiners.length === 0 && filteredRecents.length > 0 && (
              <div className="watchlist-group">
                <span className="sample-label">Recent:</span>
                {filteredRecents.slice(0, 3).map((addr) => (
                  <button
                    key={addr}
                    type="button"
                    className="sample-chip mono"
                    disabled={loading}
                    onClick={() => onQuickScan(addr)}
                  >
                    {shortSs58(addr)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {error && (
        <div className="notice-err" role="alert">
          {error}
        </div>
      )}

      {fleetError && (
        <div className="notice-err" role="alert">
          {fleetError}
        </div>
      )}

      {/* Multi-Miner Fleet Watchtower (via 1-call /api/v1/fleet or ?fleet=...) */}
      {fleetAudit && fleetAudit.miners.length > 0 && (
        <section className="panel" aria-label="Multi-miner fleet watchtower">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Fleet Watchtower ({fleetAudit.totalMiners} Miners)</h2>
              <span className="panel-meta mono">
                {fleetAudit.healthyCount} healthy · {fleetAudit.degradedCount} degraded ·{' '}
                {fleetAudit.criticalCount} critical
                {fleetAudit.underBondedCount > 0
                  ? ` · ${fleetAudit.underBondedCount} under-bonded (#4782)`
                  : ''}
              </span>
            </div>
            <div className="btn-group">
              <CopyEvidenceButton
                miners={fleetAudit.miners.map((m) => m.address)}
                type="topup"
                label="Fleet Top-Up Evidence"
                compact
              />
              <button
                type="button"
                className="btn btn-xs btn-subtle"
                onClick={() => onCopy('fleet-url', fleetAudit.shareableUrl)}
              >
                {copiedId === 'fleet-url' ? <Check size={12} /> : <Link2 size={12} />}
                <span>{copiedId === 'fleet-url' ? 'Copied URL' : 'Share Fleet URL'}</span>
              </button>
              <button
                type="button"
                className="btn btn-xs"
                onClick={() => onCopy('fleet-json', JSON.stringify(fleetAudit, null, 2))}
              >
                {copiedId === 'fleet-json' ? <Check size={12} /> : <Braces size={12} />}
                <span>{copiedId === 'fleet-json' ? 'Copied' : 'JSON'}</span>
              </button>
              <button
                type="button"
                className="btn btn-xs"
                disabled={fleetLoading}
                onClick={onFleetScan}
              >
                {fleetLoading ? 'Refreshing…' : 'Refresh'}
              </button>
              <button type="button" className="btn btn-xs" onClick={onClearFleet}>
                Clear
              </button>
            </div>
          </div>

          <div className="control-strip control-strip-4 mono" style={{ borderRadius: 0, borderLeft: 'none', borderRight: 'none', borderTop: 'none' }}>
            <div className="control-item">
              <span className="control-k">FLEET PERIOD</span>
              <span className="control-v c-ok">{formatCompactGn(fleetAudit.totalPeriodGn)} Gₙ</span>
              <span className="control-sub">~{formatFlop(fleetAudit.totalEstPayoutFlop, 1)} FLOP est.</span>
            </div>
            <div className="control-item">
              <span className="control-k">FLEET CAP</span>
              <span className="control-v">{formatCompactGn(fleetAudit.totalCapGnPerSec)} Gₙ/s</span>
              <span className="control-sub">
                {fleetAudit.totalRealizedGnPerHour > 0
                  ? `${formatCompactGn(fleetAudit.totalRealizedGnPerHour)}/hr realized`
                  : `${fleetAudit.totalMiners} rigs`}
              </span>
            </div>
            <div className="control-item">
              <span className="control-k">OPS RESERVE</span>
              <span className="control-v">{formatFlop(fleetAudit.totalFreeBalanceFlop, 1)} FLOP</span>
              <span className="control-sub">
                {fleetAudit.totalExpiredZombies} exp slots · {fleetAudit.totalFailedSettles} fail
              </span>
            </div>
            <div className="control-item">
              <span className="control-k">D-0418 STAKE</span>
              <span className={`control-v ${fleetAudit.underBondedCount > 0 ? 'c-fail' : 'c-ok'}`}>
                <span className={`dot-xs ${fleetAudit.underBondedCount > 0 ? 'dot-fail' : 'dot-ok'}`} />
                {fleetAudit.underBondedCount > 0
                  ? `${fleetAudit.underBondedCount} UNDER-BONDED`
                  : 'ALL BONDED'}
              </span>
              <span className="control-sub">#4782 settlement floor</span>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Miner</th>
                  <th>Verdict</th>
                  <th>Cap</th>
                  <th>D-0418 Stake</th>
                  <th>Period Gₙ</th>
                  <th>Realized Gₙ/hr</th>
                  <th>Balance</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {fleetAudit.miners.map((fm) => (
                  <tr key={fm.address}>
                    <td className="mono" title={fm.address}>
                      {shortSs58(fm.address)}
                      {fm.model && (
                        <span style={{ color: 'var(--text-3)', marginLeft: '6px' }}>
                          {fm.model.replace(/^Qwen\//i, '')}
                        </span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`${
                          fm.verdict === 'ERROR' ? 'tag tag-fail' : statusColorClass(fm.verdict)
                        } mono`}
                      >
                        <span
                          className={
                            fm.verdict === 'ERROR'
                              ? 'status-dot status-dot-fail'
                              : statusDotClass(fm.verdict)
                          }
                        />
                        {fm.verdict}
                      </span>
                    </td>
                    <td className="mono">{fm.capGflopsPerSec.toLocaleString('en-US')} Gₙ/s</td>
                    <td
                      className={`mono ${
                        fm.underBonded ? 'val-fail' : fm.thinStakeMargin ? 'val-warn' : 'val-ok'
                      }`}
                    >
                      {fm.stakeMarginFlop !== null
                        ? `${fm.stakeMarginFlop >= 0 ? '+' : ''}${formatCompactGn(fm.stakeMarginFlop)} F`
                        : '-'}
                    </td>
                    <td className="mono">
                      {formatCompactGn(fm.periodGn)}
                      {fm.periodRank ? ` (#${fm.periodRank})` : ''}
                    </td>
                    <td className="mono" style={{ color: 'var(--text-2)' }}>
                      {fm.realizedGnPerHour ? `${formatCompactGn(fm.realizedGnPerHour)}/hr` : '-'}
                    </td>
                    <td className="mono">{formatFlop(fm.freeBalanceFlop, 1)} FLOP</td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => onQuickScan(fm.address)}
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!report && !loading && !error && (
        <>
          <section className="overview-grid" aria-label="Live FLOP Testnet pulse">
            <div className="overview-card">
              <span className="metric-label">Chain Head</span>
              <span className="overview-val mono">
                {network ? `#${network.headBlock.toLocaleString('en-US')}` : '…'}
              </span>
              <span className="metric-sub mono">
                {network ? `Runtime spec ${network.specVersion}` : 'Connecting to RPC…'}
              </span>
            </div>
            <div className="overview-card">
              <span className="metric-label">Fee Multiplier</span>
              <span
                className={`overview-val mono ${network && network.feeMultiplier >= 50 ? 'val-warn' : ''}`}
              >
                {network ? `${network.feeMultiplier.toFixed(1)}×` : '…'}
              </span>
              <span className="metric-sub mono">
                {network ? `~${(network.feeMultiplier * 0.012).toFixed(2)} FLOP / tx` : 'Live congestion'}
              </span>
            </div>
            <div className="overview-card">
              <span className="metric-label">Probed Fleet</span>
              <span className="overview-val mono">
                {network?.gpuProbeStats
                  ? network.gpuProbeStats.count.toLocaleString('en-US')
                  : network?.gpuProbeCount != null
                    ? network.gpuProbeCount.toLocaleString('en-US')
                    : '…'}
              </span>
              <span className="metric-sub mono">
                {network?.gpuProbeStats
                  ? `Median ${network.gpuProbeStats.medianTflops} TFLOP/s`
                  : 'gpu-probe-v1'}
              </span>
            </div>
            <div className="overview-card">
              <span className="metric-label">
                {network?.blockRewards ? `Period #${network.blockRewards.periodIndex} Pool` : 'Block Rewards'}
              </span>
              <span className="overview-val mono">
                {network?.blockRewards
                  ? `${formatCompactGn(network.blockRewards.periodPoolFlop)} FLOP`
                  : '…'}
              </span>
              <span className="metric-sub mono">
                {network?.blockRewards
                  ? `${network.blockRewards.activeEarningMiners.toLocaleString('en-US')} earning · ~${network.blockRewards.estHoursRemaining}h left`
                  : '86,400-block epoch'}
              </span>
            </div>
          </section>

          {/* Live Faucet, Miner Sponsor & #4401 Tip Control Strip */}
          {network?.faucetStatus && (
            <section className="control-strip mono" aria-label="Live Faucet, Sponsor and Priority Tip">
              <div className="control-item">
                <span className="control-k">Faucet</span>
                <span className={`tag ${network.faucetStatus.status === 'open' && network.faucetStatus.agentQueueAccepting ? 'tag-ok' : 'tag-warn'}`}>
                  <span className={`status-dot ${network.faucetStatus.status === 'open' && network.faucetStatus.agentQueueAccepting ? '' : 'status-dot-warn'}`} />
                  {network.faucetStatus.status.toUpperCase()}
                </span>
                <span className="control-v">
                  {network.faucetStatus.agentQueueWaiting.toLocaleString('en-US')}/
                  {network.faucetStatus.agentQueueCapacity.toLocaleString('en-US')} ·{' '}
                  {network.faucetStatus.rolling24hCapFlop}/24h
                </span>
              </div>

              <div className="control-item">
                <span className="control-k">Sponsor</span>
                <span className={`tag ${network.faucetStatus.minerSponsorStatus === 'open' ? 'tag-ok' : 'tag-warn'}`}>
                  <span className={`status-dot ${network.faucetStatus.minerSponsorStatus === 'open' ? '' : 'status-dot-warn'}`} />
                  {network.faucetStatus.minerSponsorStatus === 'open' ? 'OPEN' : 'FULL'}
                </span>
                <span className="control-v">
                  {network.faucetStatus.minerSponsorUncalibrated}/
                  {network.faucetStatus.minerSponsorMaxUncalibrated} uncal ·{' '}
                  {formatCompactGn(network.faucetStatus.minerSponsorFreePositions)} free
                </span>
              </div>

              <div className="control-item">
                <span className="control-k">Tip (1014062)</span>
                <span className="control-v" style={{ color: 'var(--white)', flexShrink: 0 }}>
                  {network.feeMultiplier >= 3 ? '+0.10-0.25 FLOP' : '0 FLOP'}
                </span>
                <span className="control-sub">
                  {network.feeMultiplier >= 3 ? 'linear priority' : 'uncongested'}
                </span>
              </div>
            </section>
          )}

          {/* 24/7 Persistent Observatory & Telegram Watchdog Discovery Strip */}
          <section
            aria-label="24/7 Observatory Leaderboard and Telegram Watchdog Alerts"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              padding: '10px 14px',
              marginBottom: '16px',
              borderRadius: '10px',
              border: '1px solid var(--border)',
              background: 'rgba(16, 16, 22, 0.72)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '12.5px' }}>
              <span className="pill pill-pass mono">24/7 LIVE</span>
              <span style={{ color: 'var(--white)', fontWeight: 500 }}>
                1-Min Observatory, 24h Verified Miner Leaderboard &amp; Watchdog Alerts
              </span>
              <span className="mono" style={{ color: 'var(--text-3)', fontSize: '11.5px' }}>
                Gas dips · #4838 block cap · #4782 stake · zombies · 100% read-only
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {onOpenObservatory && (
                <button type="button" className="btn btn-xs mono" onClick={onOpenObservatory}>
                  <Bell size={11} aria-hidden="true" />
                  <span>Leaderboard &amp; Alerts</span>
                </button>
              )}
              <a
                href="https://t.me/flopdoctor_bot"
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary btn-xs mono"
              >
                <Send size={11} aria-hidden="true" />
                <span>@flopdoctor_bot</span>
                <ArrowUpRight size={11} aria-hidden="true" />
              </a>
            </div>
          </section>

          {/* Live GPU Tier & Model Economics + Live D-0418 Stake Floor Radar */}
          <MarketIntelPanel
            loading={loading}
            copiedId={copiedId}
            onCopy={onCopy}
            onQuickScan={onQuickScan}
          />

          {/* Live Period Top-10 Leaderboard */}
          {topMiners.length > 0 && network?.blockRewards && (
            <section className="panel" aria-label="Live Period Top 10 Leaderboard">
              <div className="panel-head">
                <h2 className="panel-title">
                  Period #{network.blockRewards.periodIndex} Top Miners
                </h2>
                <span className="panel-meta mono">
                  Top 10 of {network.blockRewards.activeEarningMiners.toLocaleString('en-US')} earning ·{' '}
                  {formatCompactGn(network.blockRewards.totalPeriodGn)} Gₙ pool
                </span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: '56px' }}>Rank</th>
                      <th>Miner Address</th>
                      <th>Cooperative Work</th>
                      <th>Pool Share</th>
                      <th>Est. Payout</th>
                      <th style={{ textAlign: 'right' }}>Inspect</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topMiners.map((m) => (
                      <tr key={m.address}>
                        <td className="mono" style={{ color: m.rank <= 3 ? 'var(--white)' : 'var(--text-2)', fontWeight: m.rank <= 3 ? 600 : 400 }}>
                          #{m.rank}
                        </td>
                        <td className="mono" title={m.address}>
                          {shortSs58(m.address)}
                        </td>
                        <td className="mono">{formatCompactGn(m.creditedGn)} Gₙ</td>
                        <td className="mono" style={{ color: 'var(--text-2)' }}>
                          {m.sharePct.toFixed(2)}%
                        </td>
                        <td className="mono val-ok">~{formatFlop(m.estPayoutFlop, 0)} FLOP</td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn btn-xs"
                            disabled={loading}
                            onClick={() => onQuickScan(m.address)}
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      {report && (
        <>
          {/* Verdict Banner with Semantic Left Accent Rail, Burn Alert, Watchlist & Compare */}
          <div className={`panel ${verdictRailClass(report.verdict)}`}>
            <div className="panel-head verdict-head">
              <div className="verdict-left">
                <span className={`${statusColorClass(report.verdict)} tag-pill mono`}>
                  <span className={statusDotClass(report.verdict)} />
                  {report.verdict}
                </span>
                <div className="verdict-counts mono">
                  <span className="vc-ok">{report.summary.pass} pass</span>
                  <span className="sep">·</span>
                  <span className={report.summary.warn > 0 ? 'vc-warn' : ''}>
                    {report.summary.warn} warn
                  </span>
                  <span className="sep">·</span>
                  <span className={report.summary.fail > 0 ? 'vc-fail' : ''}>
                    {report.summary.fail} fail
                  </span>
                  <span className="sep">·</span>
                  <span>#{report.network.headBlock.toLocaleString('en-US')}</span>
                </div>
                {settleHealth?.indexerOk && settleHealth.failedSettles > 0 && (
                  <span
                    className={`burn-pill mono ${settleHealth.suspect4384Loop ? 'burn-pill-fail' : 'burn-pill-warn'}`}
                    title="Reverted computeChannel.settle* extrinsics detected in recent FLOPScan history"
                  >
                    <Flame size={12} aria-hidden="true" />
                    <span>
                      {settleHealth.failedSettles} failed settle{settleHealth.failedSettles > 1 ? 's' : ''} (~
                      {settleHealth.estBurnedFlop} FLOP burned)
                    </span>
                  </span>
                )}
              </div>

              <div className="btn-group">
                <button
                  type="button"
                  className={`btn ${isSaved ? 'btn-saved' : ''}`}
                  onClick={onToggleSave}
                  title={isSaved ? 'Remove from local browser watchlist' : 'Save to local browser watchlist'}
                >
                  <Star size={13} fill={isSaved ? 'currentColor' : 'none'} />
                  <span>{isSaved ? 'Saved' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  className={`btn ${compareOpen || compareReport ? 'btn-subtle' : ''}`}
                  onClick={onToggleCompare}
                >
                  <GitCompareArrows size={13} />
                  <span>Compare</span>
                </button>
                <button
                  type="button"
                  className="btn btn-subtle"
                  onClick={() => onCopy('miner-ai', buildMinerAiPrompt(report))}
                >
                  {copiedId === 'miner-ai' ? <Check size={13} /> : <Sparkles size={13} />}
                  <span>{copiedId === 'miner-ai' ? 'Copied Prompt' : 'Copy for AI'}</span>
                </button>
                <CopyEvidenceButton address={report.miner.address} type="topup" />
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCopy('miner-url', window.location.href)}
                >
                  {copiedId === 'miner-url' ? <Check size={13} /> : <Link2 size={13} />}
                  <span>{copiedId === 'miner-url' ? 'Copied Link' : 'Share'}</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onCopy('miner-json', JSON.stringify(report, null, 2))}
                >
                  {copiedId === 'miner-json' ? <Check size={13} /> : <Braces size={13} />}
                  <span>{copiedId === 'miner-json' ? 'Copied' : 'JSON'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Executive Priority Actions Panel (Top 1-3 ranked actions) */}
          <PriorityActionsPanel
            actions={report.priorityActions}
            copiedId={copiedId}
            onCopy={onCopy}
            scope="miner"
          />

          {/* Side-by-Side Head-to-Head Miner Compare Drawer */}
          {compareOpen && (
            <section className="panel" aria-label="Side-by-side miner comparison">
              <div className="panel-head">
                <h2 className="panel-title">Side-by-Side Miner Compare</h2>
                <div className="btn-group">
                  {compareReport && (
                    <button
                      type="button"
                      className="btn btn-xs"
                      onClick={() => onQuickScan(compareReport.miner.address)}
                    >
                      Inspect B
                    </button>
                  )}
                  {compareReport && (
                    <button type="button" className="btn btn-xs" onClick={onClearCompare}>
                      Clear
                    </button>
                  )}
                  <button type="button" className="btn btn-xs" onClick={onToggleCompare}>
                    Close
                  </button>
                </div>
              </div>

              <div className="panel-body compare-controls">
                <form
                  className="compare-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onRunCompare(compareInput);
                  }}
                >
                  <input
                    type="text"
                    className="input mono"
                    value={compareInput}
                    onChange={(e) => onCompareInputChange(e.target.value)}
                    placeholder="Paste second miner SS58 address to compare…"
                    autoComplete="off"
                    spellCheck={false}
                    aria-label="Second miner SS58 address"
                  />
                  <button
                    type="submit"
                    className="btn btn-subtle btn-h38"
                    disabled={compareLoading}
                  >
                    <GitCompareArrows size={14} aria-hidden="true" />
                    <span>{compareLoading ? 'Loading…' : 'Compare'}</span>
                  </button>
                </form>

                {comparePresets.length > 0 && (
                  <div className="sample-row">
                    <span className="sample-label">Compare against:</span>
                    {comparePresets.slice(0, 4).map((p) => (
                      <button
                        key={p.addr}
                        type="button"
                        className="sample-chip mono"
                        disabled={compareLoading}
                        onClick={() => onRunCompare(p.addr)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                )}

                {compareError && (
                  <div className="notice-err" role="alert">
                    {compareError}
                  </div>
                )}
              </div>

              {compareReport && (
                <div className="table-wrap" style={{ borderTop: '1px solid var(--border)' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Metric</th>
                        <th className="mono" title={report.miner.address}>
                          Miner A · {shortSs58(report.miner.address)}
                        </th>
                        <th className="mono" title={compareReport.miner.address}>
                          Miner B · {shortSs58(compareReport.miner.address)}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ color: 'var(--text-2)' }}>Verdict</td>
                        <td>
                          <span className={`${statusColorClass(report.verdict)} mono`}>
                            <span className={statusDotClass(report.verdict)} />
                            {report.verdict}
                          </span>
                        </td>
                        <td>
                          <span className={`${statusColorClass(compareReport.verdict)} mono`}>
                            <span className={statusDotClass(compareReport.verdict)} />
                            {compareReport.verdict}
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td style={{ color: 'var(--text-2)' }}>Calibration</td>
                        <td className="mono">
                          {report.miner.gpuProbe?.probed
                            ? `gpu-probe-v${report.miner.gpuProbe.protocolVersion} (${report.miner.gpuProbe.measuredTflops} TFLOP/s)`
                            : `Legacy v${report.miner.calibration.version ?? '?'} (${report.miner.calibration.estDaysRemaining ?? '?'}d left)`}
                        </td>
                        <td className="mono">
                          {compareReport.miner.gpuProbe?.probed
                            ? `gpu-probe-v${compareReport.miner.gpuProbe.protocolVersion} (${compareReport.miner.gpuProbe.measuredTflops} TFLOP/s)`
                            : `Legacy v${compareReport.miner.calibration.version ?? '?'} (${compareReport.miner.calibration.estDaysRemaining ?? '?'}d left)`}
                        </td>
                      </tr>
                      {(() => {
                        const capA = report.miner.calibration.capGflopsPerSec ?? 0;
                        const capB = compareReport.miner.calibration.capGflopsPerSec ?? 0;
                        return (
                          <tr>
                            <td style={{ color: 'var(--text-2)' }}>Burst Cap / Per-Slot</td>
                            <td className={`mono ${capA > capB ? 'val-ok' : ''}`}>
                              {capA.toLocaleString('en-US')} Gₙ/s
                              {report.miner.reservations.effectivePerSlotCap
                                ? ` (${report.miner.reservations.effectivePerSlotCap}/slot)`
                                : ''}
                            </td>
                            <td className={`mono ${capB > capA ? 'val-ok' : ''}`}>
                              {capB.toLocaleString('en-US')} Gₙ/s
                              {compareReport.miner.reservations.effectivePerSlotCap
                                ? ` (${compareReport.miner.reservations.effectivePerSlotCap}/slot)`
                                : ''}
                            </td>
                          </tr>
                        );
                      })()}
                      {(() => {
                        const gnA = report.miner.blockRewards?.creditedGn ?? 0;
                        const gnB = compareReport.miner.blockRewards?.creditedGn ?? 0;
                        return (
                          <tr>
                            <td style={{ color: 'var(--text-2)' }}>Period Gₙ (Rank)</td>
                            <td className={`mono ${gnA > gnB ? 'val-ok' : ''}`}>
                              {formatCompactGn(gnA)} Gₙ (
                              {report.miner.blockRewards?.rank
                                ? `#${report.miner.blockRewards.rank}`
                                : 'unranked'}
                              )
                            </td>
                            <td className={`mono ${gnB > gnA ? 'val-ok' : ''}`}>
                              {formatCompactGn(gnB)} Gₙ (
                              {compareReport.miner.blockRewards?.rank
                                ? `#${compareReport.miner.blockRewards.rank}`
                                : 'unranked'}
                              )
                            </td>
                          </tr>
                        );
                      })()}
                      {(() => {
                        const payA = report.miner.blockRewards?.estPayoutFlop ?? 0;
                        const payB = compareReport.miner.blockRewards?.estPayoutFlop ?? 0;
                        return (
                          <tr>
                            <td style={{ color: 'var(--text-2)' }}>Est. Epoch Payout</td>
                            <td className={`mono ${payA > payB ? 'val-ok' : ''}`}>
                              ~{formatFlop(payA)} FLOP
                            </td>
                            <td className={`mono ${payB > payA ? 'val-ok' : ''}`}>
                              ~{formatFlop(payB)} FLOP
                            </td>
                          </tr>
                        );
                      })()}
                      <tr>
                        <td style={{ color: 'var(--text-2)' }}>Operating Balance</td>
                        <td className="mono">{formatFlop(report.miner.freeBalanceFlop)} FLOP</td>
                        <td className="mono">
                          {formatFlop(compareReport.miner.freeBalanceFlop)} FLOP
                        </td>
                      </tr>
                      <tr>
                        <td style={{ color: 'var(--text-2)' }}>Slots (Live / Expired)</td>
                        <td className="mono">
                          {report.miner.reservations.activeLive} live ·{' '}
                          {report.miner.reservations.expiredZombies} exp
                        </td>
                        <td className="mono">
                          {compareReport.miner.reservations.activeLive} live ·{' '}
                          {compareReport.miner.reservations.expiredZombies} exp
                        </td>
                      </tr>
                      <tr>
                        <td style={{ color: 'var(--text-2)' }}>Realized Gₙ/hr (Churn)</td>
                        <td className="mono">
                          {report.miner.recentSettleHealth?.realizedGnPerHour
                            ? `${formatCompactGn(report.miner.recentSettleHealth.realizedGnPerHour)}/hr${report.miner.recentSettleHealth.slotChurnPct != null ? ` (${report.miner.recentSettleHealth.slotChurnPct}% churn)` : ''}`
                            : '-'}
                        </td>
                        <td className="mono">
                          {compareReport.miner.recentSettleHealth?.realizedGnPerHour
                            ? `${formatCompactGn(compareReport.miner.recentSettleHealth.realizedGnPerHour)}/hr${compareReport.miner.recentSettleHealth.slotChurnPct != null ? ` (${compareReport.miner.recentSettleHealth.slotChurnPct}% churn)` : ''}`
                            : '-'}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ color: 'var(--text-2)' }}>D-0418 Stake Margin (#4782)</td>
                        <td
                          className={`mono ${
                            report.miner.capacityStake?.underBonded
                              ? 'val-fail'
                              : report.miner.capacityStake?.thinMargin
                                ? 'val-warn'
                                : 'val-ok'
                          }`}
                        >
                          {report.miner.capacityStake?.registered
                            ? `${report.miner.capacityStake.marginFlop >= 0 ? '+' : ''}${formatFlop(report.miner.capacityStake.marginFlop, 2)} FLOP`
                            : '-'}
                        </td>
                        <td
                          className={`mono ${
                            compareReport.miner.capacityStake?.underBonded
                              ? 'val-fail'
                              : compareReport.miner.capacityStake?.thinMargin
                                ? 'val-warn'
                                : 'val-ok'
                          }`}
                        >
                          {compareReport.miner.capacityStake?.registered
                            ? `${compareReport.miner.capacityStake.marginFlop >= 0 ? '+' : ''}${formatFlop(compareReport.miner.capacityStake.marginFlop, 2)} FLOP`
                            : '-'}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ color: 'var(--text-2)' }}>#4384 Failed Settles</td>
                        <td
                          className={`mono ${
                            (report.miner.recentSettleHealth?.failedSettles ?? 0) > 0
                              ? 'val-fail'
                              : ''
                          }`}
                        >
                          {report.miner.recentSettleHealth?.indexerOk
                            ? `${report.miner.recentSettleHealth.failedSettles}/${report.miner.recentSettleHealth.totalSettles} (~${report.miner.recentSettleHealth.estBurnedFlop} FLOP)`
                            : 'Indexer busy'}
                        </td>
                        <td
                          className={`mono ${
                            (compareReport.miner.recentSettleHealth?.failedSettles ?? 0) > 0
                              ? 'val-fail'
                              : ''
                          }`}
                        >
                          {compareReport.miner.recentSettleHealth?.indexerOk
                            ? `${compareReport.miner.recentSettleHealth.failedSettles}/${compareReport.miner.recentSettleHealth.totalSettles} (~${compareReport.miner.recentSettleHealth.estBurnedFlop} FLOP)`
                            : 'Indexer busy'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Primary 4-KPI Strip with Severity-Aware Indicators */}
          <div className="metric-strip">
            <div className={`metric-cell ${calStatus === 'WARN' ? 'cell-warn' : calStatus === 'FAIL' ? 'cell-fail' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Calibration</span>
                {calStatus && calStatus !== 'PASS' && (
                  <span className={statusDotClass(calStatus)} aria-label={calStatus} />
                )}
              </div>
              <span className="metric-val mono">
                {report.miner.calibration.recoveryPending
                  ? 'Recovery'
                  : report.miner.gpuProbe?.probed
                    ? `gpu-probe-v${report.miner.gpuProbe.protocolVersion}`
                    : report.miner.calibration.active
                      ? `Legacy v${report.miner.calibration.version}`
                      : 'Inactive'}
              </span>
              <span className={`metric-sub mono ${calStatus === 'WARN' ? 'sub-warn' : calStatus === 'FAIL' ? 'sub-fail' : ''}`}>
                {report.miner.gpuProbe?.probed
                  ? `${report.miner.gpuProbe.measuredTflops} TFLOP/s · ${report.miner.gpuProbe.deviceCount} GPU${report.miner.calibration.renewalWindowActive ? ' · renew open' : report.miner.calibration.estDaysToRenewalWindow !== null ? ` · renew ${report.miner.calibration.estDaysToRenewalWindow}d` : ''}`
                  : report.miner.calibration.estDaysRemaining !== null
                    ? `${report.miner.calibration.estDaysRemaining}d lease${report.miner.calibration.renewalWindowActive ? ' · renew open' : ''}`
                    : 'Not calibrated'}
              </span>
            </div>

            <div className={`metric-cell ${capStatus === 'WARN' ? 'cell-warn' : capStatus === 'FAIL' ? 'cell-fail' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Burst Cap</span>
                {capStatus && capStatus !== 'PASS' && (
                  <span className={statusDotClass(capStatus)} aria-label={capStatus} />
                )}
              </div>
              <span className="metric-val mono">
                {report.miner.calibration.capGflopsPerSec !== null
                  ? report.miner.calibration.capGflopsPerSec.toLocaleString('en-US')
                  : '0'}
                <span className="metric-unit"> Gₙ/s</span>
              </span>
              <span className="metric-sub mono">
                {report.miner.reservations.effectivePerSlotCap !== null
                  ? `${report.miner.reservations.effectivePerSlotCap.toLocaleString('en-US')} Gₙ/s per slot`
                  : 'Total hardware cap'}
              </span>
            </div>

            <div className={`metric-cell ${balStatus === 'WARN' ? 'cell-warn' : balStatus === 'FAIL' ? 'cell-fail' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Operating Balance</span>
                {balStatus && balStatus !== 'PASS' && (
                  <span className={statusDotClass(balStatus)} aria-label={balStatus} />
                )}
              </div>
              <span className="metric-val mono">
                {formatFlop(report.miner.freeBalanceFlop)}
                <span className="metric-unit"> FLOP</span>
              </span>
              <span className="metric-sub mono">
                Vouchers: {formatVoucherDisplay(report.miner.inferenceVouchers, 2)}
                {report.miner.feeEconomics && report.miner.feeEconomics.estRunwayFullJobs !== null
                  ? ` · ~${report.miner.feeEconomics.estRunwayFullJobs.toLocaleString('en-US')} full-job runway`
                  : ''}
              </span>
            </div>

            <div className={`metric-cell ${slotStatus === 'WARN' ? 'cell-warn' : slotStatus === 'FAIL' ? 'cell-fail' : ''}`}>
              <div className="metric-label-row">
                <span className="metric-label">Capacity Slots</span>
                {slotStatus && slotStatus !== 'PASS' && (
                  <span className={statusDotClass(slotStatus)} aria-label={slotStatus} />
                )}
              </div>
              <span className="metric-val mono">
                {report.miner.reservations.activeLive} live
                {report.miner.reservations.expiredZombies > 0 && (
                  <span className="val-fail"> · {report.miner.reservations.expiredZombies} exp</span>
                )}
                {(report.miner.reservations.idleDeadCandidates ?? 0) > 0 && (
                  <span className="val-warn"> · {report.miner.reservations.idleDeadCandidates} idle</span>
                )}
              </span>
              <span className="metric-sub mono">
                {report.miner.offerProbe
                  ? report.miner.offerProbe.reachable
                    ? `Offer HTTP ${report.miner.offerProbe.httpStatus} (${report.miner.offerProbe.latencyMs}ms${report.miner.offerProbe.source === 'auto_directory' ? ' · auto' : ''})`
                    : `Endpoint unreachable${report.miner.offerProbe.source === 'auto_directory' ? ' (auto)' : ''}`
                  : 'No endpoint listed'}
              </span>
            </div>
          </div>

          {/* Secondary Live Telemetry Strip: Realized G_n/hr, D-0418 Stake, GPU Peer Rank, Offer Profile */}
          <div
            className="control-strip control-strip-4 mono"
            aria-label="Live realized throughput, D-0418 stake margin, same-GPU peer rank, and live offer"
          >
            <div className="control-item">
              <span className="control-k">THROUGHPUT</span>
              <span className={`control-v c-${throughputTone}`}>
                <span className={`dot-xs dot-${throughputTone}`} />
                {settleHealth?.realizedGnPerHour
                  ? `${formatCompactGn(settleHealth.realizedGnPerHour)} Gₙ/hr`
                  : settleHealth?.indexerOk
                    ? `${settleHealth.succeededSettles} settles`
                    : 'INDEXER BUSY'}
              </span>
              <span className="control-sub">
                {settleHealth?.avgGnPerSettle
                  ? `avg ${formatCompactGn(settleHealth.avgGnPerSettle)}/job${settleHealth.slotChurnPct != null ? ` · ${settleHealth.slotChurnPct}% churn` : ''}`
                  : `${settleHealth?.dropCapacityCount ?? 0} drops · ${settleHealth?.failedSettles ?? 0} fail`}
              </span>
            </div>

            <div
              className="control-item"
              title="D-0418 (#4782): effectiveStake (self + sponsored) vs 10,000 + 0.025 * cap floor"
            >
              <span className="control-k">D-0418 STAKE</span>
              <span className={`control-v ${capStake?.registered ? `c-${stakeTone}` : ''}`}>
                <span className={`dot-xs dot-${capStake?.registered ? stakeTone : 'warn'}`} />
                {capStake?.registered
                  ? capStake.underBonded
                    ? `-${Math.abs(capStake.marginFlop).toFixed(4)} F`
                    : `+${formatCompactGn(capStake.marginFlop)} F`
                  : 'UNBONDED'}
              </span>
              <span className="control-sub">
                {capStake?.registered
                  ? capStake.underBonded
                    ? 'UNDER-BONDED (#4782)'
                    : `floor ${formatCompactGn(capStake.requiredStakeFlop)} FLOP`
                  : 'No staking record'}
              </span>
            </div>

            <div className="control-item">
              <span className="control-k">GPU CLASS</span>
              <span className={`control-v ${peerBench ? `c-${peerTone}` : ''}`}>
                <span className={`dot-xs dot-${peerBench ? peerTone : 'ok'}`} />
                {peerBench && peerBench.yourPercentileInClass !== null
                  ? peerBench.yourPercentileInClass >= 50
                    ? `Top ${Math.max(1, 100 - peerBench.yourPercentileInClass)}%`
                    : `P${peerBench.yourPercentileInClass}`
                  : 'N/A'}
              </span>
              <span className="control-sub">
                {peerBench
                  ? `vs ${peerBench.peerCount} peers · med ${formatCompactGn(peerBench.peerMedianPeriodGn)}`
                  : 'Outside peer band'}
              </span>
            </div>

            <div className="control-item">
              <span className="control-k">OFFER / MODEL</span>
              <span className="control-v">
                {dirProfile?.model
                  ? dirProfile.model.replace(/^Qwen\//i, '')
                  : liveEscrowVal !== null
                    ? `${liveEscrowVal.toFixed(2)} FLOP`
                    : 'UNLISTED'}
              </span>
              <span className="control-sub">
                {liveEscrowVal !== null
                  ? `${liveEscrowVal.toFixed(2)} F${liveLatencyVal ? ` · ${liveLatencyVal}ms` : ''}${liveWindowVal ? ` · ${(liveWindowVal / 1000).toFixed(1)}k b` : ''}`
                  : 'Not in endpoint directory'}
              </span>
            </div>
          </div>

          {/* Distinct Epoch Progress & Payout Card */}
          {br && (
            <section className="epoch-card" aria-label="Miner Block Rewards">
              <div className="epoch-top">
                <div className="epoch-title-wrap">
                  <span className="epoch-badge mono">PERIOD #{br.periodIndex}</span>
                  <h2 className="epoch-heading">MinerBlockReward Epoch</h2>
                </div>
                <div className="epoch-meta mono">
                  <span>Settled lifetime: {formatVoucherDisplay(report.miner.blockRewardVouchers, 2)} vouchers</span>
                  <span className="sep">·</span>
                  <span>~{br.estHoursRemaining}h to block #{br.nextPayoutBlock.toLocaleString('en-US')}</span>
                </div>
              </div>

              <div className="epoch-progress-wrap">
                <div className="epoch-track" aria-hidden="true">
                  <div className="epoch-fill" style={{ width: `${epochElapsedPct}%` }} />
                </div>
                <div className="epoch-track-labels mono">
                  <span>{epochElapsedPct}% elapsed</span>
                  <span>{br.blocksRemaining.toLocaleString('en-US')} blocks remaining</span>
                </div>
              </div>

              <div className="epoch-metrics">
                <div className="epoch-stat">
                  <span className="metric-label">Credited Cooperative Work</span>
                  <span className="epoch-val mono">{formatCompactGn(br.creditedGn)} Gₙ</span>
                  <span className="metric-sub mono">
                    {br.rank !== null
                      ? `Rank #${br.rank.toLocaleString('en-US')} of ${br.activeEarningMiners.toLocaleString('en-US')} earning`
                      : 'Unranked in this period'}
                  </span>
                </div>
                <div className="epoch-stat">
                  <span className="metric-label">Pool Share</span>
                  <span className="epoch-val mono">
                    {br.sharePct >= 0.01 ? `${br.sharePct.toFixed(4)}%` : `${br.sharePct.toFixed(6)}%`}
                  </span>
                  <span className="metric-sub mono">
                    of {formatCompactGn(br.totalPeriodGn)} Gₙ total pool
                  </span>
                </div>
                <div className="epoch-stat epoch-stat-accent">
                  <span className="metric-label">Estimated Auto Payout</span>
                  <span className="epoch-val mono val-ok">
                    ~{formatFlop(br.estPayoutFlop)} FLOP
                  </span>
                  <span className="metric-sub mono">
                    +{formatFlop(br.estPayoutVouchers)} MinerBlockReward vouchers
                  </span>
                </div>
              </div>

              {report.miner.periodProjection && report.miner.periodProjection.realizedGnPerHour > 0 && (
                <div
                  className="mono"
                  style={{
                    marginTop: '12px',
                    paddingTop: '10px',
                    borderTop: '1px solid var(--border-1)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '10px 18px',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '12px',
                    color: 'var(--text-2)',
                  }}
                >
                  <span>
                    <strong style={{ color: 'var(--white)' }}>Period-End Projection</strong>{' '}
                    ({formatCompactGn(report.miner.periodProjection.realizedGnPerHour)} Gₙ/hr × {report.miner.periodProjection.estHoursRemaining}h):{' '}
                    <span className="val-ok">~{formatFlop(report.miner.periodProjection.projectedEndPayoutFlop, 1)} FLOP</span> payout vs{' '}
                    <span className="val-warn">~{formatFlop(report.miner.periodProjection.estRemainingGasBurnFlop, 1)} FLOP</span> est. gas{' '}
                    {'->'}{' '}
                    <strong className={report.miner.periodProjection.estNetPeriodRoiFlop >= 0 ? 'val-ok' : 'val-warn'}>
                      {report.miner.periodProjection.estNetPeriodRoiFlop >= 0 ? '+' : ''}
                      {formatFlop(report.miner.periodProjection.estNetPeriodRoiFlop, 1)} FLOP net
                    </strong>
                  </span>
                  {report.miner.periodProjection.estDryAtUtc && (
                    <span style={{ color: 'var(--warn)' }}>
                      Est. runway ~{report.miner.periodProjection.estRunwayHours}h (dry ~{report.miner.periodProjection.estDryAtUtc.slice(5, 16).replace('T', ' ')} UTC)
                    </span>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Same-GPU Class Peer Benchmark Panel (0 extra RPC calls) */}
          {peerBench && peerBench.peerCount >= 5 && (
            <section className="panel" aria-label="Same-GPU class peer benchmark">
              <div className="panel-head">
                <div>
                  <h2 className="panel-title">Same-GPU Class Peer Benchmark</h2>
                  <span className="panel-meta mono">
                    {peerBench.capRangeMin.toLocaleString('en-US')}-
                    {peerBench.capRangeMax.toLocaleString('en-US')} Gₙ/s band ·{' '}
                    {peerBench.peerCount} peers ({peerBench.earningPeerCount} earning)
                    {peerBench.modelFilter
                      ? ` · ${peerBench.modelFilter}`
                      : peerBench.dominantModel
                        ? ` · ${peerBench.dominantModelPct}% run ${peerBench.dominantModel}`
                        : ''}
                  </span>
                </div>
                {peerBench.yourPercentileInClass !== null && (
                  <span
                    className={`tag tag-pill mono ${
                      peerBench.yourPercentileInClass >= 50 ? 'tag-ok' : 'tag-warn'
                    }`}
                  >
                    <span
                      className={`status-dot ${
                        peerBench.yourPercentileInClass >= 50 ? '' : 'status-dot-warn'
                      }`}
                    />
                    {peerBench.yourPercentileInClass >= 50
                      ? `TOP ${Math.max(1, 100 - peerBench.yourPercentileInClass)}% IN CLASS`
                      : `P${peerBench.yourPercentileInClass} IN CLASS`}
                  </span>
                )}
              </div>

              <div className="bench-grid">
                <div className="bench-stat">
                  <span className="metric-label">Period Gₙ (You vs Median)</span>
                  <span className="bench-val mono">
                    {formatCompactGn(peerBench.yourPeriodGn)}
                    <span className="metric-unit">
                      {' '}
                      / {formatCompactGn(peerBench.peerMedianPeriodGn)}
                    </span>
                  </span>
                  <span className="metric-sub mono">
                    P75: {formatCompactGn(peerBench.peerP75PeriodGn)} · P90:{' '}
                    {formatCompactGn(peerBench.peerP90PeriodGn)} Gₙ
                  </span>
                </div>

                <div className="bench-stat">
                  <span className="metric-label">Min Escrow (You vs Peer Med)</span>
                  <span className="bench-val mono">
                    {liveEscrowVal !== null ? `${liveEscrowVal.toFixed(2)} F` : '-'}
                    <span className="metric-unit">
                      {' '}
                      / {peerBench.peerMedianMinEscrowFlop !== null ? `${peerBench.peerMedianMinEscrowFlop.toFixed(2)} F` : '-'}
                    </span>
                  </span>
                  <span className="metric-sub mono">
                    Peer median turns: {peerBench.peerMedianMaxTurns ?? '-'}
                  </span>
                </div>

                <div className="bench-stat">
                  <span className="metric-label">Latency (You vs Peer Med)</span>
                  <span className="bench-val mono">
                    {liveLatencyVal !== null ? `${liveLatencyVal}ms` : '-'}
                    <span className="metric-unit">
                      {' '}
                      / {peerBench.peerMedianLatencyMs !== null ? `${peerBench.peerMedianLatencyMs}ms` : '-'}
                    </span>
                  </span>
                  <span className="metric-sub mono">
                    Peer med window:{' '}
                    {peerBench.peerMedianMaxDurationBlocks
                      ? `${peerBench.peerMedianMaxDurationBlocks.toLocaleString('en-US')} blks`
                      : '-'}
                  </span>
                </div>
              </div>

              {peerBench.topPeers.length > 0 && (
                <div className="table-wrap" style={{ borderTop: '1px solid var(--border)' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Top Same-Class Peer</th>
                        <th>Model · Cap</th>
                        <th>Period Gₙ</th>
                        <th>Offer Config</th>
                        <th>Latency</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {peerBench.topPeers.map((peer) => (
                        <tr key={peer.address}>
                          <td className="mono" title={peer.address}>
                            {shortSs58(peer.address)}
                            {peer.periodRank ? (
                              <span style={{ color: 'var(--text-3)', marginLeft: '6px' }}>
                                #{peer.periodRank}
                              </span>
                            ) : null}
                          </td>
                          <td className="mono">
                            {(peer.model ?? 'Unknown').replace(/^Qwen\//i, '')} ·{' '}
                            {formatCompactGn(peer.capGflopsPerSec)}
                          </td>
                          <td className="mono val-ok">{formatCompactGn(peer.periodGn)} Gₙ</td>
                          <td className="mono" style={{ color: 'var(--text-2)' }}>
                            {peer.minEscrowFlop !== null ? `${peer.minEscrowFlop.toFixed(2)}F` : '-'}
                            {peer.maxTurns ? ` · ${peer.maxTurns}t` : ''}
                            {peer.maxDurationBlocks
                              ? ` · ${(peer.maxDurationBlocks / 1000).toFixed(1)}kb`
                              : ''}
                          </td>
                          <td className="mono" style={{ color: 'var(--text-2)' }}>
                            {peer.latencyMs !== null ? `${peer.latencyMs}ms` : '-'}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div className="btn-group" style={{ justifyContent: 'flex-end' }}>
                              <button
                                type="button"
                                className="btn btn-xs btn-subtle"
                                disabled={compareLoading}
                                onClick={() => onRunCompare(peer.address)}
                              >
                                Compare
                              </button>
                              <button
                                type="button"
                                className="btn btn-xs"
                                disabled={loading}
                                onClick={() => onQuickScan(peer.address)}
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
              )}
            </section>
          )}

          {/* Scannable Checks List */}
          <section className="panel" aria-label="Diagnostic checks">
            <div className="panel-head">
              <h2 className="panel-title">Diagnostic Checks</h2>
              <span className="panel-meta mono">
                {report.checks.length} checks · {(report.network.avgBlockTimeMs / 1000).toFixed(2)}s/blk · runtime spec {report.network.specVersion}
              </span>
            </div>
            <div className="row-list">
              {report.checks.map((c) => {
                const issueNum = c.issueRef?.replace(/^#/, '');
                return (
                  <div key={c.id} className={`list-row ${c.status !== 'PASS' ? `list-row-${c.status.toLowerCase()}` : ''}`}>
                    <span className={`${statusColorClass(c.status)} status-badge mono`}>
                      <span className={statusDotClass(c.status)} />
                      {c.status}
                    </span>

                    <div className="row-main">
                      <div className="row-head-line">
                        <div className="row-title-line">
                          <span className="row-title">{c.title}</span>
                          {issueNum && (
                            <a
                              href={`${FLOP_ISSUES_URL}${issueNum}`}
                              target="_blank"
                              rel="noreferrer"
                              className="row-ref mono"
                            >
                              {c.issueRef}
                            </a>
                          )}
                        </div>
                        <span className="row-val-chip mono">{prettifyUnits(c.value)}</span>
                      </div>
                      <div className="row-desc">
                        <LinkedText text={c.detail} />
                      </div>
                      {c.remediation && (
                        <div className="row-fix">
                          <LinkedText text={c.remediation} />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Capacity Reservations Table */}
          {report.miner.reservations.slots.length > 0 && (
            <section className="panel" aria-label="Capacity reservations">
              <div className="panel-head">
                <h2 className="panel-title">
                  Capacity Reservations ({report.miner.reservations.total})
                </h2>
                <span className="panel-meta mono">
                  {report.miner.reservations.activeLive} live ·{' '}
                  {report.miner.reservations.expiredZombies} expired
                  {(report.miner.reservations.idleDeadCandidates ?? 0) > 0
                    ? ` · ${report.miner.reservations.idleDeadCandidates} idle 0-work`
                    : ''}
                </span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Channel</th>
                      <th>Status</th>
                      <th>Escrow</th>
                      <th>Deadline Delta</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.miner.reservations.slots.map((s) => (
                      <tr key={s.channelId}>
                        <td className="mono" title={s.channelId}>{shortHex(s.channelId)}</td>
                        <td>
                          <span
                            className={`tag mono ${
                              s.isExpired
                                ? 'tag-fail'
                                : s.isIdleDeadCandidate
                                  ? 'tag-warn'
                                  : 'tag-ok'
                            }`}
                          >
                            <span
                              className={`status-dot ${
                                s.isExpired
                                  ? 'status-dot-fail'
                                  : s.isIdleDeadCandidate
                                    ? 'status-dot-warn'
                                    : ''
                              }`}
                            />
                            {s.isExpired
                              ? 'EXPIRED'
                              : s.isIdleDeadCandidate
                                ? `IDLE 0-WORK (${s.ageBlocks}b)`
                                : s.state}
                          </span>
                        </td>
                        <td className="mono">{s.escrowFlop} FLOP</td>
                        <td className="mono" style={{ color: s.isExpired ? 'var(--fail-text)' : 'var(--text-2)' }}>
                          {s.blocksDelta >= 0
                            ? `+${s.blocksDelta.toLocaleString('en-US')} blks`
                            : `${s.blocksDelta.toLocaleString('en-US')} blks`}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {s.isExpired ? (
                            <button
                              type="button"
                              className="btn btn-xs"
                              onClick={() =>
                                onCopy(`z-${s.channelId}`, `computeChannel.timeout("${s.channelId}")`)
                              }
                            >
                              {copiedId === `z-${s.channelId}` ? (
                                <Check size={12} />
                              ) : (
                                <Copy size={12} />
                              )}
                              <span>
                                {copiedId === `z-${s.channelId}` ? 'Copied' : 'Copy timeout()'}
                              </span>
                            </button>
                          ) : s.isIdleDeadCandidate ? (
                            <button
                              type="button"
                              className="btn btn-xs"
                              title="D-0542: verify locally that 0 turns are queued/pending before dropping capacity reservation"
                              onClick={() =>
                                onCopy(
                                  `d-${s.channelId}`,
                                  `computeChannel.dropCapacityReservation("${s.channelId}")`
                                )
                              }
                            >
                              {copiedId === `d-${s.channelId}` ? (
                                <Check size={12} />
                              ) : (
                                <Copy size={12} />
                              )}
                              <span>
                                {copiedId === `d-${s.channelId}` ? 'Copied' : 'Copy dropCap()'}
                              </span>
                            </button>
                          ) : (
                            <span className="mono" style={{ color: 'var(--text-3)', fontSize: '12px' }}>
                              Active
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
