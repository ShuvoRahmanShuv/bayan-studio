# Bayan Studio v5 — Visual Design System

Bayan Studio v5 establishes a calm, high-craft editorial identity distinct from Captions.ai: **Midnight Obsidian & Warm Ivory surfaces** accented with restrained **Burnished Gold** derived directly from the Bayan Studio emblem, supporting both **Light Mode** and **Dark Mode** via `color-scheme: light dark` and CSS `light-dark()`.

---

## 1. Color System (Semantic Tokens — WCAG AA >= 4.5:1)

| Token | Light Mode Value | Dark Mode Value | Purpose |
|---|---|---|---|
| `--bg-canvas` | `#FAF9F6` *(Warm Editorial Ivory)* | `#0A0D14` *(Deep Midnight Obsidian)* | Primary page canvas |
| `--bg-surface` | `#FFFFFF` | `#111622` | Cards, panels, inspector, sidebar |
| `--bg-elevated` | `#F3F1EC` | `#181F2F` | Secondary buttons, inputs, subtle containers |
| `--bg-subtle` | `#ECE9E1` | `#1F283B` | Hover states, table headers, subtle pills |
| `--text-primary` | `#14161A` | `#F5F4F0` | Headings, primary readable copy (`> 14:1` contrast) |
| `--text-secondary` | `#4E545F` | `#A3ACBD` | Descriptions, labels, secondary metadata (`> 6:1`) |
| `--text-muted` | `#747B88` | `#7B8599` | Captions, timestamps, helper text (`>= 4.5:1`) |
| `--border-subtle` | `rgba(20, 22, 26, 0.09)` | `rgba(245, 244, 240, 0.09)` | Crisp `1px` architectural hairlines |
| `--border-strong` | `rgba(20, 22, 26, 0.18)` | `rgba(245, 244, 240, 0.18)` | Active inputs, hover cards |
| `--accent-gold` | `#A67C1E` *(High-contrast light-mode burnished gold)* | `#E2BE5B` *(Warm satin gold)* | Brand accent, active tab indicators, subtle highlights |
| `--accent-gold-bg` | `#14161A` *(Editorial Obsidian CTA on light)* | `#E2BE5B` *(Satin Gold CTA on dark)* | Primary CTA button fill |
| `--accent-gold-ink` | `#FAF9F6` | `#0A0D14` | Primary CTA button text (`> 10:1` contrast) |
| `--status-ok` | `#157A54` | `#34D399` | Verified offline / WebGPU ready / export completed |
| `--status-warn` | `#A16207` | `#FBBF24` | Fast CPS warning, first-run download notice |
| `--status-danger` | `#B91C1C` | `#F87171` | Destructive actions, errors |

---

## 2. Typography Scale

- **Display / Editorial Headlines (`--font-display`):** `'Instrument Serif', 'Newsreader', Georgia, serif`
  - Marketing H1: `clamp(2.65rem, 5.6vw, 4.75rem)`, `line-height: 1.04`, `letter-spacing: -0.025em`, `font-weight: 400`
  - Section H2: `clamp(1.95rem, 3.6vw, 3.05rem)`, `line-height: 1.1`, `letter-spacing: -0.02em`
- **UI & Body Sans (`--font-sans`):** `'Plus Jakarta Sans', 'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif`
  - Body Lead: `1.125rem` (`18px`), `line-height: 1.6`
  - Standard Body: `0.95rem` (`15.2px`), `line-height: 1.58`
  - Compact Studio UI: `0.85rem` (`13.6px`), `line-height: 1.45`
- **Arabic / Urdu / Persian RTL (`--font-rtl`):** `'Noto Naskh Arabic', 'Tahoma', serif`, `direction: rtl`, `unicode-bidi: isolate`
- **Timecodes & Metrics (`--font-mono`):** `'IBM Plex Mono', ui-monospace, monospace`, `font-variant-numeric: tabular-nums`

---

## 3. Spatial Rhythm, Radii & Elevation

- **Spacing Scale:** `4px`, `8px`, `12px`, `16px`, `24px`, `32px`, `48px`, `72px`, `104px` (marketing section vertical cadence `clamp(4.5rem, 8vw, 7.5rem)`).
- **Corner Radii (Restrained & Consistent):**
  - `--radius-xs: 6px` (compact chips, editor timecode inputs)
  - `--radius-sm: 10px` (buttons, form inputs, timeline blocks)
  - `--radius-md: 14px` (cards, inspector panels, modals)
  - `--radius-lg: 20px` (hero showcase window, feature frames)
  - `--radius-pill: 999px` (nav pill bar, status badges, CTA pills)
- **Shadows & Borders:**
  - Hairline `1px solid var(--border-subtle)` defines hierarchy before shadow.
  - `--shadow-sm` for resting interactive controls; `--shadow-lg` reserved exclusively for the floating nav pill, hero product frame, and modal dialogs.
  - Zero neon glow, zero heavy blur stacks, zero arbitrary gradients inside body cards.
- **Motion & Accessibility:**
  - Crisp `160ms cubic-bezier(0.2, 0.8, 0.2, 1)` hover/focus transitions; automatically disabled under `@media (prefers-reduced-motion: reduce)`.
  - High-visibility `2px solid var(--accent-gold)` `:focus-visible` outlines with `2px` offset across every interactive control.
