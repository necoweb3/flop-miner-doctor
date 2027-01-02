'use client';

import { useState } from 'react';
import { Check, FileCheck2 } from 'lucide-react';

interface CopyEvidenceButtonProps {
  address: string;
  type: 'topup' | 'rescue' | 'da';
  label?: string;
}

export function CopyEvidenceButton({
  address,
  type,
  label = 'GitHub Evidence',
}: CopyEvidenceButtonProps) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const handleClick = async () => {
    if (busy || !address) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/v1/evidence?address=${encodeURIComponent(address)}&type=${type}&format=md`
      );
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
      className="btn"
      onClick={handleClick}
      disabled={busy}
      title="Copy cryptographically block-anchored Markdown Evidence Bundle for flop-labs/network GitHub support issues"
    >
      {done ? <Check size={13} /> : <FileCheck2 size={13} />}
      <span>{busy ? 'Building...' : done ? 'Copied Evidence' : label}</span>
    </button>
  );
}
