export type BadgeTone = 'ok' | 'warn' | 'fail' | 'neutral' | 'info';

const TONE_COLORS: Record<BadgeTone, { bg: string; text: string }> = {
  ok: { bg: '#15803d', text: '#ffffff' },
  warn: { bg: '#b45309', text: '#ffffff' },
  fail: { bg: '#b91c1c', text: '#ffffff' },
  info: { bg: '#1d4ed8', text: '#ffffff' },
  neutral: { bg: '#27272a', text: '#f4f4f5' },
};

function escapeXml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function measureTextWidth(text: string): number {
  let w = 0;
  for (const ch of text) {
    if ('ilI|!.,:; '.includes(ch)) w += 4.2;
    else if ('mwMW@#%'.includes(ch)) w += 8.4;
    else w += 6.5;
  }
  return Math.ceil(w);
}

export function renderStatusBadgeSvg(opts: {
  label: string;
  value: string;
  tone: BadgeTone;
  ariaLabel?: string;
}): string {
  const safeLabel = opts.label.slice(0, 40);
  const safeValue = opts.value.slice(0, 80);
  const palette = TONE_COLORS[opts.tone] ?? TONE_COLORS.neutral;

  const padX = 10;
  const leftWidth = Math.max(54, measureTextWidth(safeLabel) + padX * 2);
  const rightWidth = Math.max(54, measureTextWidth(safeValue) + padX * 2);
  const totalWidth = leftWidth + rightWidth;
  const height = 22;

  const leftCenter = (leftWidth / 2).toFixed(1);
  const rightCenter = (leftWidth + rightWidth / 2).toFixed(1);
  const titleText = escapeXml(opts.ariaLabel ?? `${safeLabel}: ${safeValue}`);
  const xmlLabel = escapeXml(safeLabel);
  const xmlValue = escapeXml(safeValue);

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${height}" viewBox="0 0 ${totalWidth} ${height}" role="img" aria-label="${titleText}">`,
    `  <title>${titleText}</title>`,
    `  <defs>`,
    `    <linearGradient id="g" x2="0" y2="100%">`,
    `      <stop offset="0" stop-color="#ffffff" stop-opacity="0.06"/>`,
    `      <stop offset="1" stop-color="#000000" stop-opacity="0.12"/>`,
    `    </linearGradient>`,
    `    <clipPath id="r"><rect width="${totalWidth}" height="${height}" rx="4" fill="#fff"/></clipPath>`,
    `  </defs>`,
    `  <g clip-path="url(#r)">`,
    `    <rect width="${leftWidth}" height="${height}" fill="#111317"/>`,
    `    <rect x="${leftWidth}" width="${rightWidth}" height="${height}" fill="${palette.bg}"/>`,
    `    <rect width="${totalWidth}" height="${height}" fill="url(#g)"/>`,
    `  </g>`,
    `  <rect x="0.5" y="0.5" width="${totalWidth - 1}" height="${height - 1}" rx="3.5" fill="none" stroke="#ffffff" stroke-opacity="0.12"/>`,
    `  <g font-family="ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace" font-size="11" text-anchor="middle">`,
    `    <text x="${leftCenter}" y="15" fill="#e4e4e7" font-weight="600">${xmlLabel}</text>`,
    `    <text x="${rightCenter}" y="15" fill="${palette.text}" font-weight="700">${xmlValue}</text>`,
    `  </g>`,
    `</svg>`,
  ].join('\n');
}

export function svgBadgeHeaders(maxAgeSec = 120): Record<string, string> {
  return {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': `public, max-age=${Math.min(60, maxAgeSec)}, s-maxage=${maxAgeSec}, stale-while-revalidate=${maxAgeSec * 3}`,
    'Cloudflare-CDN-Cache-Control': `public, max-age=${maxAgeSec * 2}, stale-while-revalidate=${maxAgeSec * 4}`,
    'CDN-Cache-Control': `public, max-age=${maxAgeSec * 2}, stale-while-revalidate=${maxAgeSec * 4}`,
    'X-Content-Type-Options': 'nosniff',
  };
}
