# DESIGN.md: FLOP Doctor (`flopdoctor.xyz`)

## 1. Product Philosophy & Aesthetic Direction
**FLOP Doctor** (formerly `flop-miner-doctor`) is a precision engineering diagnostic instrument for FLOP Network Testnet miner, agent, and validator operators. It pairs a zero-dependency local host CLI with a live on-chain + endpoint web diagnostic console.

- **Visual DNA:** Directly anchored in FLOP Network's native visual language (`flop.network` `#0A1128` deep navy-obsidian & `#00B4D8` surgical cyan + `testnet.flopscan.io` `Inter` UI typography & `Space Mono` telemetry).
- **Design Benchmark:** Swiss-minimal engineering instrument panel (Linear / Vercel / Stripe developer console precision). Every pixel conveys live telemetry or actionable remediation.

## 2. Color Tokens (WCAG AA+ Verified)
| Token | Hex / Value | Usage |
|---|---|---|
| `--bg-canvas` | `#090D16` | Page background |
| `--bg-surface` | `#0F1522` | Cards, panels, table surfaces |
| `--bg-elevated` | `#151D2E` | Inputs, code blocks, hover rows |
| `--border-subtle` | `#1E293B` | `1px solid` hairline dividers |
| `--border-strong` | `#334155` | Focused inputs, interactive borders |
| `--text-primary` | `#F1F5F9` | Headings, primary telemetry values (>15:1 contrast) |
| `--text-secondary` | `#94A3B8` | Descriptions, column labels (>6.5:1 contrast) |
| `--text-muted` | `#7C8EA6` | Placeholders, secondary metadata (>=4.5:1 contrast) |
| `--accent` | `#00B4D8` | Primary CTA, active focus ring, key interactive links |
| `--accent-hover` | `#22C8EA` | Primary CTA hover |
| `--accent-fg` | `#04101B` | High-contrast text on `--accent` |
| `--status-ok` | `#34D399` | Healthy status text (`bg: rgba(16,185,129,0.10)`, `border: rgba(16,185,129,0.28)`) |
| `--status-warn` | `#FBBF24` | Warning status text (`bg: rgba(245,158,11,0.10)`, `border: rgba(245,158,11,0.28)`) |
| `--status-fail` | `#FB7185` | Critical failure text (`bg: rgba(244,63,94,0.10)`, `border: rgba(244,63,94,0.28)`) |

## 3. Typography & Numeric Precision
- **UI & Headings:** `Inter`, system-ui, sans-serif (`letter-spacing: -0.02em` on headings).
- **Telemetry, SS58, Hashes, Blocks, CLI:** `Space Mono`, ui-monospace, monospace with **`font-variant-numeric: tabular-nums`** everywhere numbers appear.
- **Scale:** Page title `22px–24px` (600), Section titles `13px` uppercase tracked (`0.06em`), Body `14px`, Table cells `13px`, Monospace metrics `20px–22px` (700).

## 4. Brand Mark
- Minimal `24×24` custom inline SVG mark: geometric hexagonal node housing a precision diagnostic pulse line (`stroke="currentColor"`, `strokeWidth="1.75"`, zero gradients or drop shadows).

## 5. Spacing, Grid & Motion
- **Grid:** `4px` / `8px` base unit; max content width `1080px`, `24px` desktop gutter (`16px` mobile).
- **Borders:** Strictly `1px solid var(--border-subtle)`, `6px` border-radius on panels, `4px` on badges/inputs.
- **Motion:** Functional micro-transitions only (`120ms ease` color/border hover, subtle pulse dot on live chain indicator, `prefers-reduced-motion` respected). Zero scroll-jacking or bounce animations.

## 6. Accessibility & Interaction Rules
- Minimum `44px` click/tap targets on primary buttons and inputs.
- Visible `2px` `--accent` keyboard focus ring (`:focus-visible`).
- Semantic `<main>`, `<header>`, `<section>`, `<table>` with `scope="col"`, `aria-live="polite"` on diagnostic scan updates.
- Horizontally scrollable responsive tables with sticky/clean alignment on mobile (`375px+`).

## 7. Strictly Forbidden (Zero AI Slop Contract)
- NO purple/violet/indigo/neon gradients or background glow blobs.
- NO glassmorphism (`backdrop-filter: blur`).
- NO marketing hero slogans or fluff copy above the tool.
- NO emoji icons in UI chrome, badges, or headings.
- NO fake/placeholder telemetry — 100% live FLOP Testnet RPC + live HTTP offer probing.
