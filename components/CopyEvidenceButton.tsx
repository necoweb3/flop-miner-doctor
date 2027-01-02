'use client';

import { useState } from 'react';
import { Check, FileCheck2 } from 'lucide-react';

interface CopyEvidenceButtonProps {
  address?: string;
  miners?: string[];
  type: 'topup' | 'rescue' | 'da';
  label?: string;
  compact?: boolean;
}

export function CopyEvidenceButton({
  address,
  miners,
  type,
  label = 'GitHub Evidence',
  compact = false,
}: CopyEvidenceButtonProps) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const handleClick = async () => {
    const fleetClean = (miners ?? []).map((m) => m.trim()).filter(Boolean);
    if (busy || (!address && fleetClean.length === 0)) return;
    setBusy(true);
    try {
      const url =
        fleetClean.length > 0
          ? `/api/v1/evidence?miners=${encodeURIComponent(fleetClean.join(','))}&format=md`
          : `/api/v1/evidence?address=${encodeURIComponent(address!)}&type=${type}&format=md`;
      const res = await fetch(url);
      const text = await res.text();
      if (!res.ok) throw new Error(text.slice(0, 120));
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2200);
    } catch {
      // ignore clipboard/network failure silently
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={compact ? 'btn btn-xs' : 'btn'}
      onClick={handleClick}
      disabled={busy}
      title="Copy cryptographically block-anchored Markdown Evidence Bundle for flop-labs/network GitHub support issues"
    >
      {done ? <Check size={compact ? 12 : 13} /> : <FileCheck2 size={compact ? 12 : 13} />}
      <span>{busy ? 'Building...' : done ? 'Copied Evidence' : label}</span>
    </button>
  );
}
