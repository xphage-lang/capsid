# Capsid — UI Design Concept

Official IDE for the XPhage programming language (AeonCoreX).
Status: design concept, stage 1 (editor core). Logo approved 2026-12-13.

## Design direction

Capsid is a professional developer tool in the family of VS Code, Xcode and
JetBrains IDEs. It is **not** cyberpunk and **not** overly futuristic: no neon
glow, no sci-fi chrome, no decorative gradients in the workbench. The XPhage
identity (violet `#6C63FF` → magenta `#E040FB` → cyan `#00E5FF` on deep navy
`#0D0D1A`) appears as a *subtle accent only* — active tab indicator, focus
ring, selection tint, run button, syntax highlights — never as surface fill.

One memorable element, everything else quiet: the capsid mark and the
tri-modular file identity (`.xh` Logic / `.xui` UI / `.xp0` Engine / `.xp`
beginner) are Capsid's distinctive signals. All other chrome follows the
conventions developers already know, so the learning curve stays medium —
the same promise as the language.

Mode: **Operate** (task completion). Scanability, consistency and keyboard
flow lead; decoration recedes.

## Sources used

Downloaded 2026-12-13 to `~/workspace/tools/design-skills/` (shallow clones,
inspected, no downloaded code executed):

| Skill | Source | Licence | Used for |
|---|---|---|---|
| frontend-design | github.com/anthropics/skills | Apache-2.0 | restraint, one memorable element, anti-template critique |
| Impeccable | github.com/pbakaus/impeccable | Apache-2.0 | Operate mode, polish/audit playbooks, brief wins |
| Taste Skill | github.com/Leonxlnx/taste-skill | MIT | anti-slop checks, reference-driven direction |
| web-design-guidelines | github.com/vercel-labs/agent-skills | MIT | pre-ship accessibility/focus/typography review |
| Emil Kowalski skills | github.com/emilkowalski/skills | MIT | motion restraint, Apple-style interaction detail |
| Jakub Krehel skills | github.com/jakubkrehel/skills | MIT | exact polish values: layout grouping, color ramps, typography, accessibility, icon states |

Already present: **UI UX Pro Max** (`~/workspace/custom-skills/ui-ux-pro-max-skill`,
MIT) — a searchable design-system generator (styles, palettes, font pairings).
Comparison: UI UX Pro Max is strong for generating a first design system from a
description, but its output is generic web/product guidance. The downloaded
skills above are stronger for an editor: Krehel gives exact measurable polish
rules, Impeccable gives Operate-mode discipline for tools, Vercel gives a
pre-ship review checklist. Capsid therefore uses UI UX Pro Max for initial
palette/type exploration only, and the Krehel + Impeccable + Vercel rules as
the binding quality floor.

Editor references (ideas only, no assets copied): VS Code workbench layout and
2026 modern UI direction (shared design tokens, layout density, connected
tabs, sentence-case headers), JetBrains IntelliJ UI Guidelines (left-aligned
labels, one/two-column panels, empty states), Xcode navigator/inspector model.

## Layout

```
┌──────────────────────────────────────────────────────────────────┐
│ Title bar: traffic/window controls · project · search · account │
├────┬──────────────┬──────────────────────────────┬───────────────┤
│ A  │ Sidebar      │ Editor tabs (connected)      │ Inspector     │
│ c  │ Explorer /   │ Breadcrumbs                  │ (collapsible, │
│ t  │ Search /     │                              │  context of   │
│ i  │ Source Ctrl  │ Code (Monaco)                │  selection)   │
│ v  │ Run & Debug  │                              │               │
│ i  │ Extensions   │                              │               │
│ t  │ XPM Packages │                              │               │
│ y  │              ├──────────────────────────────┤               │
│    │              │ Panel: Terminal·Problems·    │               │
│    │              │ Output·Debug Console         │               │
├────┴──────────────┴──────────────────────────────┴───────────────┤
│ Status bar: branch · errors/warnings · backend · Ln/Col · UTF-8 │
└──────────────────────────────────────────────────────────────────┘
```

- Activity bar: 48px, icon-only with tooltips, outline icons, filled = active.
- Sidebar: 240px default (180–480 resizable), sentence-case section headers
  with counts, tree rows 24px, tri-modular files carry a small layer chip
  (Logic/UI/Engine) in the accent ramp.
- Editor: connected tabs (active tab joins editor surface), breadcrumbs,
  minimap optional off by default, sticky scroll for realm/forge scope.
- Inspector: 280px, collapsible, one column of label/value rows, labels
  left-aligned; shows symbol definition, type, documentation from LSP hover.
- Bottom panel: 200px default, tabs Terminal / Problems / Output / Debug.
- Toolbar: Run (primary, one filled action per view), Build, Debug split
  button, target/backend selector (transpiler · XIL · LLVM · native),
  command palette search centre.
- Status bar: 24px, quiet surface, accent only for errors and active backend.
- Density: Comfortable default, Compact option (VS Code 2026 model); spacing
  tokens scale, structure never changes.
- Grouping by space first (gap between groups ≥ 2× gap within), hairline
  dividers last. No floating cards, no drop shadows on panels; borders are
  structure, shadows only for overlays (menus, palette, dialogs).

## Color system

Semantic tokens, named by role. Primitives are ramps; components use only
semantic tokens. One color, one meaning: violet = primary/brand action,
cyan = information/links, magenta = language keyword accent in syntax only,
green = success/run, red = error, amber = warning. Gradient is reserved for
the logo and the active-tab indicator (2px), nothing else.

### Dark theme (default)

| Token | Value | Use | Contrast on bg |
|---|---|---|---|
| `--bg` | `#14161F` | editor background | — |
| `--surface` | `#1B1E2A` | sidebar, panels | — |
| `--surface-raised` | `#222635` | menus, palette, hover | — |
| `--border` | `#2A2E40` | hairlines | — |
| `--text` | `#E6E9F2` | primary text | 14.86:1 |
| `--text-secondary` | `#A7AEC2` | labels, metadata | 8.14:1 |
| `--text-muted` | `#8B93A7` | placeholders, line numbers | 5.87:1 |
| `--accent` | `#5A52E0` | primary button fill (white text 5.65:1) | — |
| `--accent-text` | `#B9A7FF` | links, active icons | 8.62:1 |
| `--info` | `#7EE8FA` | info, types in syntax | 12.72:1 |
| `--error` | `#FF8A9B` | errors (always with icon + text) | 8.04:1 |
| `--success` | `#8FE3B0` | success, run state | 11.84:1 |

Brand `#6C63FF` itself is used only for large/graphic elements (white on it
is 4.32:1, below the 4.5:1 text floor — measured, so button fill uses the
darker ramp step `#5A52E0`).

### Light theme

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--bg` | `#FFFFFF` | editor | — |
| `--surface` | `#F7F8FA` | sidebar, panels | — |
| `--border` | `#E2E5EC` | hairlines | — |
| `--text` | `#1A1D29` | primary | 15.79:1 on surface |
| `--text-secondary` | `#4A5064` | labels | 7.54:1 on surface |
| `--accent` | `#5248D6` | primary fill (white text 6.45:1) | — |

High-contrast theme follows the same tokens with forced-colors support:
every shadow ring keeps a `1px solid transparent` border so edges survive
forced-colors mode.

### Syntax theme (both modes, one visual system with chrome)

Keywords (`pulse`, `forge`, `realm`, `beam`, `probe`, `atom`, `shadow`,
`flux`) violet; types (`int`, `str`, forge names) cyan; strings green;
numbers amber; comments muted italic; functions blue-white. Syntax colors
meet 4.5:1 on the editor background; color is never the only cue (errors get
squiggle + Problems entry + status count).

## Typography

- UI: system sans per platform (Segoe UI / SF Pro / Inter fallback), 13px
  body, 12px labels, 11px metadata, 600 weight for headers. Sentence case
  everywhere; no tracked-out ALL-CAPS eyebrows.
- Code: JetBrains Mono / Cascadia Code / SF Mono fallback stack, 13.5px,
  line-height 1.55, ligatures optional off by default.
- Terminal: same mono stack, 12.5px.
- Tabular numbers in status bar, Problems counts, build times.
- Truncation always has a way back: tooltip + keyboard-reachable full text.

## Spacing, radius, icons

- 4px base grid; steps 4/8/12/16/24/32. One spacing step per nesting level.
- Radius: 6px controls, 8px menus/dialogs, 4px chips; nested radius = inner
  radius + padding. No single radius on everything.
- Icons: one library, 16px in chrome, stroke 1.5px at 400 text weight,
  `currentColor`, outline default / filled active, optical alignment nudges
  (play triangle shifted toward point, icon-side padding −2px).

## Interaction and motion

- Keyboard-first: command palette (Ctrl/Cmd+Shift+P), quick open, every
  toolbar action has a shortcut shown in its tooltip; visible focus ring
  (2px accent outline, offset) on every interactive element.
- Motion answers actions only: panel open/close 150ms ease-out, palette
  120ms fade+scale 0.98→1, tab switch instant. No ambient animation, no
  hover theatrics; `prefers-reduced-motion` disables all non-essential motion.
- Hover styling only under `@media (hover: hover)`; hit areas ≥ 24px in
  chrome, ≥ 40px on touch layouts (Android/iOS stage).
- Errors announce (aria-live), explain what happened and the fix in plain
  language; empty states invite the next action (New project / Open folder /
  Clone), never mood copy.
- Scroll containment in overlays; editor scroll never chains to panels.

## XPhage-specific surfaces

- Tri-modular awareness: `.xh/.xui/.xp0` sibling grouping in Explorer, layer
  chips, "Go to sibling layer" command, realm outline in breadcrumbs.
- Backend selector with honest capability notes; run output shows backend and
  exit code; diagnostics use XP codes with `--explain` text in Problems.
- XPM panel: dependencies from `xpm.toml`, Spore search, install state.
- Formatter on save via `xphage fmt`; docs preview via `xphage doc`.
- Stage plan: 1 editor core (Monaco + LSP + run) → 2 build environment
  (XPM, debug DAP, profiler) → 3 Fusion UI designer + game preview →
  4 Android native, iOS via XIL interpreter, web/WASM later.

## Quality floor (pre-ship checklist)

- Contrast measured for every text/background pair in both themes (≥4.5:1
  text, ≥3:1 large text and control boundaries).
- Full keyboard walk: palette, sidebar, tabs, panel, inspector, dialogs;
  focus trap + restore in modals.
- 200% zoom and smallest window (1024×640) without clipped critical actions;
  sidebar/inspector collapse in order, editor keeps priority.
- Both themes and high-contrast checked by screenshot in CI; UI automation
  on Linux virtual display, Windows/macOS via CI builds.
- Copy review: sentence case, active voice, action names consistent through
  the flow ("Run" → "Running" → exit code), no filler.
