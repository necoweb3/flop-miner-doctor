'use client';

import type { ReactNode } from 'react';
import { FLOP_ISSUES_URL, prettifyUnits } from './helpers';

const TOKEN_RE = /(https:\/\/[^\s)]+|#\d{3,5}\b)/g;

/** Render text with typographic Gₙ units and clickable https:// URLs + #NNNN FLOP issue links. */
export function LinkedText({ text }: { text: string }): ReactNode {
  const clean = prettifyUnits(text);
  const parts = clean.split(TOKEN_RE);
  return parts.map((part, idx) => {
    if (part.startsWith('https://')) {
      const stripped = part.replace(/[.,;]+$/, '');
      const trail = part.slice(stripped.length);
      const label = stripped.replace(/^https:\/\//, '');
      return (
        <span key={idx}>
          <a href={stripped} target="_blank" rel="noreferrer" className="inline-link mono">
            {label}
          </a>
          {trail}
        </span>
      );
    }
    if (/^#\d{3,5}$/.test(part)) {
      const num = part.slice(1);
      return (
        <a
          key={idx}
          href={`${FLOP_ISSUES_URL}${num}`}
          target="_blank"
          rel="noreferrer"
          className="inline-link mono"
        >
          {part}
        </a>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}
