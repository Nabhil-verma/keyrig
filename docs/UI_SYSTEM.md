# UI_SYSTEM — the keyrig design system

Date: 2026-12-14
Status: current. Every page uses these rules.
Tokens live in `apps/web/src/styles/styles.css` under `:root` and `[data-theme="light"]`.

## 1. Rule of the system

One job for each panel. One meaning for each color. One scale for space and type.
Amber is always the key. Cyan is always the AI link. Red is always an error or a destructive action.
Dark is the default theme. The light theme uses the same tokens.

## 2. Spacing

Use only these steps.

| Token | Value | Use |
|---|---|---|
| `--space-1` | 4 px | Icon and text gap |
| `--space-2` | 8 px | Tight row gap |
| `--space-3` | 12 px | Control gap |
| `--space-4` | 16 px | Card gap, grid gap |
| `--space-5` | 20 px | Card padding |
| `--space-6` | 24 px | Page gutter, section gap |
| `--space-8` | 32 px | Large section gap |
| `--space-10` | 40 px | Page head gap |
| `--space-12` | 48 px | Large break |
| `--space-16` | 64 px | Page top and bottom |

Rules:

1. Page gutter: 24 px on a wide screen, 16 px on a narrow screen.
2. Card padding: 20 px. Card grid gap: 16 px.
3. Do not use a pixel value outside this scale for space. Add a comment for an optical fix.
4. One idea per panel. Use space to group, not borders.

## 3. Type

Inter for text. JetBrains Mono for codes, models, keys, token counts, prices and times.

| Token | Size | Line height | Use |
|---|---|---|---|
| `--text-2xs` | 11 px | 1.4 | Mono meta, source line, small label |
| `--text-xs` | 12 px | 1.4 | Label, table head |
| `--text-sm` | 13 px | 1.45 | Dense row, hint |
| `--text-base` | 15 px | 1.55 | Body |
| `--text-lg` | 18 px | 1.35 | Card title, section head |
| `--text-xl` | 24 px | 1.25 | Page head |
| `--text-2xl` | 32 px | 1.15 | Large head |
| `--text-3xl` | 48 px | 1.05 | One main number per stat card |

Rules:

1. No text below 11 px.
2. Body text is 15 px. A long description is 13 px.
3. Use tabular numbers for all counts and prices.
4. Use at most three text sizes in one panel.
5. Sentence case for labels and headings. No all-caps except a 11 px mono eyebrow.

## 4. Color

| Token | Dark | Light | Meaning |
|---|---|---|---|
| `--bg` | `#0e1116` | `#f2f4f8` | Page |
| `--bg-deep` | `#0a0d11` | `#e8edf3` | Deep page |
| `--surface` | `#131820` | `#ffffff` | Card |
| `--surface-2` | `#161b22` | `#f7f9fc` | Inset |
| `--surface-3` | `#1b222c` | `#eef2f7` | Hover and press |
| `--line` | `#272e3b` | `#dbe1ea` | Thin border |
| `--line-strong` | `#354052` | `#b9c3d1` | Strong border |
| `--text` | `#f2f4f8` | `#0e1116` | Primary text |
| `--text-soft` | `#c6ced9` | `#2f3844` | Secondary text |
| `--muted` | `#8b93a1` | `#5d6673` | Muted text |
| `--amber` | `#f5b83d` | `#d9961a` | **Key only** |
| `--amber-text` | `#f5b83d` | `#8a5a06` | Key text |
| `--cyan` | `#3dd6c6` | `#0a9396` | **AI link and model only** |
| `--cyan-text` | `#3dd6c6` | `#05706f` | AI text |
| `--danger` | `#f2706b` | `#b42318` | Error and destructive action |
| `--danger-text` | `#f2706b` | `#b42318` | Error text |
| `--danger-soft` | `rgba(242,112,107,.10)` | `rgba(180,35,24,.08)` | Error tint |
| `--danger-line` | `rgba(242,112,107,.34)` | `rgba(180,35,24,.30)` | Error border |

Rules:

1. Amber marks a key, a key action or a key state. Do not use amber for Send, Stop or a general
   primary button.
2. Cyan marks the model, the route, the AI link and the cost of an AI request.
3. Red marks an error or a destructive action. Do not use amber for Delete.
4. There is no green. "OK" uses muted text and a neutral dot.
5. Do not use a raw hex value in a component. Use a token.
6. One accent per panel. A card with an amber key number has no cyan. A card with a cyan chart has
   no amber.

Contrast:

1. Text at 11 px must reach 4.5:1 on its surface.
2. A border that carries meaning must reach 3:1.
3. Check both themes. Do not trust a value because it looks right.

## 5. Border, radius and shadow

| Token | Value | Use |
|---|---|---|
| `--radius-card` | 10 px | Card, panel, dialog |
| `--radius-control` | 7 px | Button, input, select |
| `--radius-pill` | 999 px | Badge, chip |
| `--shadow` | theme value | Popover, dialog, mobile sheet only |

Rules:

1. Border: 1 px. A card uses `--line`. A control uses `--control-line`.
2. A selected control uses the role line and soft tint: amber for a key, cyan for a model.
3. Cards have no shadow. A shadow means the element floats above the page.
4. No gradient on a control. No glass effect.
5. A divider is 1 px `--line-soft`. Do not use a heavy rule.

## 6. States

| State | Rule |
|---|---|
| Rest | Surface and 1 px line. |
| Hover | One surface step, or one line step. No movement. |
| Focus | 2 px cyan ring, 2 px offset. Always visible. |
| Pressed | One surface step darker. No scale. |
| Disabled | 45% opacity, no pointer events, `aria-disabled` stays. |
| Selected | Role line and a soft tint. |
| Error | `--danger` border and text. One action. |
| Loading | "Working…" and a quiet spinner. No fake content. |
| Empty | One sentence and one action. No fake data. |

Keyboard:

1. Every action works with Tab and Enter or Space.
2. A dialog traps focus. Escape closes it. Focus returns to the opener.
3. A popover closes with Escape and returns focus.
4. A tab list uses arrow keys.
5. Every icon button has an `aria-label`.

## 7. Motion

| Token | Value |
|---|---|
| `--duration-fast` | 120 ms |
| `--duration-base` | 160 ms |
| `--duration-slow` | 220 ms |
| `--ease-ui` | `cubic-bezier(.2,.7,.2,1)` |

Rules:

1. Motion shows a change: a panel opens, a message arrives, a value updates.
2. No looping motion. A status pulse stops after three cycles.
3. With `prefers-reduced-motion`, stop transforms, the home deck and the ticker. Use opacity or no
   motion.
4. The app motion setting also stops motion. Both conditions apply.

## 8. Components

1. A panel has one title, one action at most, and one job.
2. A stat card has one number, one label and one detail or trend.
3. A trend appears only when two real periods exist. Otherwise show "no earlier data".
4. A chart has an accessible text summary and a zero baseline.
5. A form field has a label, a hint and one error at a time.
6. An error shows what happened and one fix action (PR-04).
7. A source line shows model, key label, token counts and price state (PR-02, PR-03).
8. An empty state uses one sentence and one action. It never shows a zero that looks like data.

## 9. Page rules

1. One `h1` for each page.
2. Page head: title, one sentence, one primary action.
3. Settings: section index at 200 px, form at 760 px maximum.
4. Chat: one column at 860 px maximum. One input. One send slot.
5. Dashboard: four equal columns at 1200 px and wider. Two at 720–1199. One below 720.
6. Public pages: same container, same header and footer, same focus ring.

## 10. Check

Before a page is done:

1. View it in dark and light theme.
2. View it at 1440 px and at 390 px.
3. Use only the keyboard.
4. Turn on reduced motion.
5. Run the layer check, typecheck, lint, tests and build.
6. Compare the result with this document. Fix the code, not the document.
