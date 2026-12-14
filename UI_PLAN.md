# UI_PLAN — the keyrig UI rebuild

Date: 2026-12-14
Branch: `feat/ui-revamp`
Status: **waiting for approval. No Phase 3 work starts before the OK.**
Companion: `UI_AUDIT.md`.

## 1. Goal

Make keyrig calm and clear:

1. One dashboard with one grid and one job per panel.
2. One chat with one input, a quiet source line and no inspector in the way.
3. One Settings and API Keys page. No key form on the dashboard or the chat.
4. One navigation with the vault state and sign-out.
5. One design system, used everywhere.
6. Every current feature still works. No fake data. No core, provider or shared change.

Not in scope: new product features, new server code, new chart libraries, a redesign of the
marketing story, or changes to vault encryption.

## 2. Page map and routes

The app uses the small existing router in `apps/web/src/app/router.tsx`. I will extend it with
path segments. I will not add a routing library; the project does not use one.

| Route | Page | Sign-in | Notes |
|---|---|---|---|
| `/app` | Dashboard | Yes | Four by two grid. Most important panel top left. |
| `/app/chat` | Chat | Yes | New or most recent chat. |
| `/app/chat/:threadId` | Chat | Yes | One saved chat. Back and forward work. |
| `/app/arena` | Model Arena | Yes | Setup and results. |
| `/app/settings` | Settings | See Q2 | Redirects to `/app/settings/keys`. |
| `/app/settings/keys` | Keys | Yes | Key vault, super keys, roles. |
| `/app/settings/providers` | Providers | Yes | Provider packs, default route, base URL. |
| `/app/settings/appearance` | Appearance | No | Theme, motion, density, contrast, accent, font size, width. |
| `/app/settings/chat` | Chat and agent | No | Tools, risk, guardrails, skills, app behavior. |
| `/app/settings/connections` | Connections | No | MCP connectors, Google, GitHub. |
| `/app/settings/account` | Account | Yes | Profile, roles, backend, data, sign out. |
| `/settings` | Old settings | — | Redirect to `/app/settings` (Q2). |
| `/app?view=chat` | Old app view | — | Redirect to `/app/chat`. |
| `/app?view=arena` | Old app view | — | Redirect to `/app/arena`. |
| `/app?view=home` | Old app view | — | Redirect to `/app`. |
| `/` `/providers` `/security` `/marketplace` `/requests` | Public | No | Keep their purpose. Visual polish only. |

One path per page means the browser Back button, reload and a shared link all work.

The app shell keeps the chat pane mounted when you move to another app page. This is the same
hidden-mount pattern that `Site.tsx` uses today. A streaming answer must not stop because you
opened Settings. State stays in one place.

## 3. App shell and navigation

```
+----------------------+--------------------------------------------------+
| keyrig               |  Page title                         [action]      |
| Vault unlocked  •    +--------------------------------------------------+
|                      |                                                  |
| Dashboard            |   page content, max width 1320, gap 16            |
| Chat                 |                                                  |
| Arena                |                                                  |
| Settings             |                                                  |
|                      |                                                  |
| Recent               |                                                  |
|  - Chat title        |                                                  |
|  - Chat title        |                                                  |
|                      |                                                  |
| $0.004 today         |                                                  |
| [Sign out]           |                                                  |
+----------------------+--------------------------------------------------+
```

- One sidebar, 240 px. It is the only navigation.
- The vault state sits under the wordmark: amber dot + "Vault unlocked" or "Locked".
- Nav items: Dashboard, Chat, Arena, Settings. One active item.
- Five recent chats. They help you return without making the rail a second page.
- Budget line at the bottom, from the real daily spend.
- Sign out at the bottom. It locks the vault, as it does today.
- Mobile: the sidebar becomes a sheet behind one menu button. The page head stays.
- Keyboard: a skip link goes to the page content. The sheet closes with Escape and returns focus.
- No top tabs, no setup shelf, no hidden header key button.

The Settings link stays inside the app. The public header points to `/app/settings`.

## 4. Dashboard

### 4.1 Layout

Four equal columns at 1200 px and wider. Two at 720–1199. One below 720.

```
+-------------+-------------+-------------+-------------+
| Keys saved  | Cost week   | Answers     | Today       |
| 2           | $0.0042     | 12          | $0.0040     |
| unlocked    | 7 bars      | 8,412 tok   | of $5.00    |
+-------------+-------------+-------------+-------------+
| Recent      | Arena       | Errors      | Streak      |
| 3 chats     | 2 models    | 0           | 4 days      |
| list        | last run    | 7 days      | best 9      |
+-------------+-------------+-------------+-------------+
```

- Equal cards: same border, padding, title size and minimum height.
- Each card has one number, one label and one small detail or trend.
- Page head: "Good evening, Nabhil." plus the date and one "New chat" action.
- No greeting hero. No quick-start block. The nav is the quick start.
- One accent per card. Amber only for keys. Cyan only for the AI link and model use. Red only for
  errors. No green.
- A trend shows only when both weeks have records. Otherwise the detail says "no earlier data".
  Up is not painted good or bad; cost up is not good. Only over-budget and errors use red.

### 4.2 Panel list

All data comes from this browser through `readDashboardRecords` and `KeyVault`. No panel shows a
number that the app does not hold.

| # | Panel | Main number | Small label | Detail or trend | Real source | Empty state |
|---|---|---|---|---|---|---|
| 1 | Keys saved | `keys.length` | "keys saved" | Vault state; last used time of the newest key | `keys` from the vault view; `KeyVault.hasStoredVault()`; `lastUsedAt` | "No keys yet." Action: "Add a key" → Settings > Keys. |
| 2 | Cost this week | `weekCost().totalUsd` | "this week, estimated" | 7 daily bars; this week vs the 7 days before | `spendStore` 31 days; `weekCost` | "No spend recorded." Bars stay at zero. |
| 3 | Answers | Count of assistant messages | "saved answers" | Input + output tokens; 7-day count vs the 7 days before | `threads[].messages` (`role`, `at`, `inputTokens`, `outputTokens`) | "No answers saved yet." Action: "Start a chat". |
| 4 | Today | Today's spend | "of $X" or "no daily limit" | Meter; percent of the daily budget | `spendStore` today; `settings.dailyBudgetUsd` | "No spend today." With no limit: "No daily limit set." |
| 5 | Recent chats | Count of recent chats | "recent chats" | Up to 3 rows: title, model · key label, time | `recentChats`; extend with the last answer's `model` and `keyLabel` | "No chats yet." Action: "Start a chat". |
| 6 | Arena | Number of models in the last run | "models compared" | Models, cost, time; link to the saved chat | `arenaRuns` (`UX-01`) | "No arena run yet." Action: "Open the Arena". |
| 7 | Errors | Count of saved answers with `error` in 7 days | "errors this week" | Last error code and time; one "Open chat" action | `threads[].messages[].error` | "No errors this week." |
| 8 | Streak | Current streak days | "day streak" | Best streak | `readStreak` | "No streak yet." |

There is no provider uptime panel. The app stores no uptime or health data. A made-up "online"
badge would break the no-fake-data rule. Errors and last use are the real signals we have.

There is no request-count panel. `SpendDay` stores cost only. "Answers" counts saved assistant
messages, which is a number we actually hold. It is labeled "answers", not "requests".

**Live data fix.** Today the dashboard reads storage once on mount, so a chat or arena run can
leave the cards empty until a reload (`15-dashboard.jpg`). The new cards derive from `threads`,
`spendDays`, `streak` and `keys` in the shell. Creating a chat or an arena run updates its card
without a reload. This is the behavior the brief asks for; it is not an invented number.

### 4.3 Chart rules

- The cost card uses 7 bars, one per day, drawn in CSS. No chart library.
- Each bar has an accessible name: "Mon 8 Dec, $0.0021".
- The chart has a text summary for screen readers and a zero baseline.
- Unknown prices do not become zero silently. The card adds "price unknown for 1 day" and uses
  the `pricingKnown` flag (PR-03).
- No animation on load, or a 160 ms fade only when motion is allowed.

## 5. Chat

```
+------------------------------------------------------------------+
| Chat title                                      [Details]         |
+------------------------------------------------------------------+
|                                                                  |
|  You                                                             |
|  Compare the two answers.                                        |
|                                                                  |
|  keyrig                                       [copy]             |
|  The first answer is ...                                         |
|  gpt-4o-mini · Local test key · 1,204 in / 386 out · $0.0031 est.|
|                                                                  |
+------------------------------------------------------------------+
| gpt-4o-mini · Local test key            [Change]                 |
| +--------------------------------------------------------------+ |
| | Ask anything...                                               | |
| +--------------------------------------------------------------+ |
| 1,204 / 8,192 tokens · Enter to send · Shift+Enter for a line    |
|                                                    [Send]         |
+------------------------------------------------------------------+
```

- One column, max 860 px, centered. No third column.
- The message list is the only scrolling region. The composer stays at the bottom.
- Each answer has one quiet source line under it. It always shows model, key label, input and
  output tokens, and the price state (PR-02, PR-03, UX-04). Unknown price says "price unknown".
- The copy action appears on hover and on keyboard focus. It stays in the DOM for screen readers.
- One route row above the composer: model name, key label, "Change". It opens the existing route
  panel in a popover, restyled. No separate header button.
- One send slot: Send becomes Stop while streaming. No second Stop button.
- Enter sends, Shift+Enter adds a line, Escape closes the route popover and returns focus.
- Errors reuse `ErrorCard`: one fix action plus dismiss (PR-04).
- `Details` opens a 360 px drawer with the current Inspector tabs: Outbound, Files, Tools. Closed
  by default. It traps focus, closes with Escape and returns focus. On narrow it is a full sheet.
- Streaming, partial text, stop, retry, trim, tools, skills, files and scenes keep their current
  behavior. The Phase 6 scroll and memo fixes stay.
- Narrow: the route row wraps; the composer is full width; the details drawer is a sheet.

## 6. Settings and API Keys

A separate app page, not a drawer and not part of the dashboard. A 200 px section index sits
inside the content; the form column is max 760 px.

```
Keys | Providers | Appearance | Chat and agent | Connections | Account
-----------------------------------------------------------------------
Keys
  Vault state: unlocked
  [Add a key]  [Lock the vault and sign out]
  Local test key  ••••test   openai-compatible   last used 2m ago  [Replace] [Remove]
  Super keys ...
  Roles ...
```

- Keys is the first section and the default. It holds the real `KeyPanel`, the super key editor
  and a compact roles view. No key form is left on the dashboard or chat.
- Providers holds provider packs, the default route and the base URL. It reuses the route fields,
  not a copy.
- Appearance holds theme, motion, density, contrast, accent, font size and width.
- Chat and agent holds tools, risk acceptance, auto-approve, guardrails, skills and app behavior
  (remember route, auto-lock, reset).
- Connections holds MCP connectors, Google and GitHub.
- Account holds profile, roles, optional backend, data export/reset and sign out.
- "Lock the vault and sign out" calls the current sign-out path. Sign-out already locks the vault.
  The label says both so the result is clear.
- The public settings sections move here; no feature is dropped. `KeysSection` (read-only) is
  archived because the real key panel is now here.

## 7. Model Arena

- Setup card: prompt, key, model search and checkboxes, Run. One primary action.
- Results: equal cards, one per model. Each card: model, time, cost, tokens, answer, error.
- Paste and pick an answer: keep "Continue with this answer" (UX-01).
- Errors use `ErrorCard` with one action.
- Empty state: "Pick two or more models to compare one prompt."
- Narrow: one column; setup stays above results.

## 8. Public pages

Visual polish only. The story and sections stay.

- One header and footer, aligned to the same 1200 px container.
- The token scale replaces one-off sizes. No 9 px text.
- Focus rings on every link and button.
- Home: the scroll deck stops under reduced motion. Decorative ticker copies get `aria-hidden`.
- Providers: keep all 15 cards; equal card heads and price rows.
- Security: keep the five rules and the shield.
- Marketplace and Requests: align with the same page head and empty states.
- The header "Settings" link goes to `/app/settings`.

## 9. Design system

`docs/UI_SYSTEM.md` comes before any page work. It holds these rules.

### 9.1 Spacing

`4, 8, 12, 16, 20, 24, 32, 40, 48, 64` px.
Page gutter: 24 px wide, 16 px narrow. Card padding: 20 px. Card gap: 16 px.
No other pixel gaps. One-off optical fixes need a comment.

### 9.2 Type

Inter for text and numbers. JetBrains Mono for codes, models, keys and meta.

| Token | Size | Line | Use |
|---|---|---|---|
| `--text-2xs` | 11 px | 1.4 | Mono meta, source lines, labels |
| `--text-xs` | 12 px | 1.4 | Small labels, table heads |
| `--text-sm` | 13 px | 1.45 | Dense rows, hints |
| `--text-base` | 15 px | 1.55 | Body |
| `--text-lg` | 18 px | 1.35 | Card titles, section heads |
| `--text-xl` | 24 px | 1.25 | Page heads |
| `--text-2xl` | 32 px | 1.15 | Dashboard greeting, large heads |
| `--text-3xl` | 48 px | 1.05 | One main number per stat card |

Eight sizes replace 23. No text below 11 px. Numbers use tabular figures.

### 9.3 Color

Keep the current tokens and their meaning. Add a danger token; today `.btn--danger` uses amber,
which makes a destructive action look like a key action.

| Role | Dark | Light | Meaning |
|---|---|---|---|
| `--bg` | `#0e1116` | `#f2f4f8` | Page |
| `--surface` | `#131820` | `#ffffff` | Card |
| `--surface-2` | `#161b22` | `#f7f9fc` | Inset |
| `--line` | `#272e3b` | `#dbe1ea` | Thin border |
| `--text` | `#f2f4f8` | `#0e1116` | Primary text |
| `--muted` | `#8b93a1` | `#5d6673` | Secondary text |
| `--amber` | `#f5b83d` | `#d9961a` | **Key only** |
| `--cyan` | `#3dd6c6` | `#0a9396` | **AI link and model only** |
| `--danger` | `#f2706b` | `#b42318` | Error and destructive |
| `--danger-soft` | `rgba(242,112,107,.10)` | `rgba(180,35,24,.08)` | Error tint |
| `--danger-line` | `rgba(242,112,107,.34)` | `rgba(180,35,24,.30)` | Error border |

No new hue. No green. "OK" uses muted text and a neutral dot. Amber and cyan never swap.
The existing 32 raw hex values move to these tokens.

### 9.4 Border, radius, shadow

- Border: 1 px. Cards use `--line`; controls use `--control-line`; selected uses the role line.
- Radius: 10 px cards, 7 px controls, 999 px pills. No 2 px / 4 px one-offs.
- Shadow: only popovers, dialogs and the mobile sheet, using `--shadow`. Cards have no shadow.
- No gradients on controls. No glass effect.

### 9.5 States

| State | Rule |
|---|---|
| Hover | Surface step or border step. No movement. |
| Focus | 2 px cyan ring with 2 px offset. Always visible. |
| Pressed | One surface step darker. No scale. |
| Disabled | 45% opacity, no pointer events, `aria-disabled` kept. |
| Selected | Role line + soft tint; amber for keys, cyan for model. |
| Error | `--danger` border and text; one action. |
| Loading | Text "Working…" plus a quiet spinner. No skeleton with fake content. |
| Empty | Icon or label, one sentence, one action. |

### 9.6 Motion

- 120 ms color, 160 ms transform, 220 ms drawer. Ease `cubic-bezier(.2,.7,.2,1)`.
- No looping motion except a 1.6 s status pulse that stops after 3 cycles.
- `prefers-reduced-motion` and the app motion setting both stop transforms, the home deck and the
  ticker. Opacity changes only, or no motion.

## 10. Components

### Create

| Component | Job |
|---|---|
| `ui/PageHeader.tsx` | Title, one sentence, one action. |
| `ui/Panel.tsx` | One card: title, optional action, body. |
| `ui/StatCard.tsx` | One number, one label, one detail or trend. |
| `ui/MiniBars.tsx` | Seven accessible bars. |
| `ui/Meter.tsx` | Budget use with a text value. |
| `ui/EmptyState.tsx` | One sentence and one action. |
| `ui/Field.tsx` | Label, hint, error, control. |
| `ui/Switch.tsx` | One checked control with `aria-pressed`. |
| `ui/Segmented.tsx` | 2–4 exclusive choices. |
| `ui/Badge.tsx` | One small state word. |
| `ui/Drawer.tsx` | Focus trap, Escape, return focus. |
| `ui/SectionNav.tsx` | Settings section index with current state. |
| `ui/RouteControl.tsx` | Model, key label and Change. |

`components/ui/` is documented as brand marks and icons. I will add one line to the folder table in
`AGENTS.md` and `docs/MAP.md` to include shared primitives. This is a docs change, not a new folder.

### Change

- `app/WorkspaceScreen.tsx`: split into `AppShell`, `Sidebar`, `TopBar`; keep state at the shell.
- `app/workspace/Dashboard.tsx`: rebuild on the 8 panels.
- `components/ChatPanel.tsx`: new layout, one source line, one send slot, route row.
- `components/ArenaPanel.tsx`: equal result cards, quieter setup.
- `components/KeyPanel.tsx`, `SuperKeysPanel.tsx`, `ProfilePanel.tsx`, `RolesPanel.tsx`,
  `ConnectionsPanel.tsx`, `BackendPanel.tsx`, `ToolStudio.tsx`: restyle for Settings; no logic
  change.
- `pages/SettingsPage.tsx`: move to `app/settings/`; reuse the sections.
- `pages/HomePage.tsx`, `ProvidersPage.tsx`, `SecurityPage.tsx`, `MarketplacePage.tsx`,
  `RequestsPage.tsx`: token and spacing polish only.
- `styles/*.css`: use the tokens, remove one-off card heads, add danger and state tokens.

### Archive (move, not delete)

To `/_archive/ui-2026-12-14/` after the replacement works:

- `components/Shelf.tsx` — replaced by the Settings page.
- `pages/settings/KeysSection.tsx` — replaced by the real key panel.
- `app/workspace/ThreadRail.tsx` — replaced by `Sidebar`, if it is unused.
- Any CSS block that no selector uses. Each entry is listed in `REPORT.md`.

`Inspector.tsx`, `ThreadRail` logic, and all panels stay as files until their features work in the
new place.

## 11. Data and product rules

| Rule | Where the plan keeps it |
|---|---|
| PR-01 user owns the keys | Keys live only in Settings. The vault stays local. No key secret is shown. |
| PR-02 source on every answer | Chat source line; dashboard recent chats use model and key label. |
| PR-03 every request shows cost | Chat source line; cost cards mark estimates; unknown stays "unknown". |
| PR-04 clear failure, one action | `ErrorCard` in chat, arena and settings. |
| PR-05 telemetry off | No analytics, no new network calls. |
| UX-04 provenance | The source line is always visible, not hidden in the inspector. |
| UX-06 keyboard and screen readers | Skip link, focus trap, arrow keys on tabs, contrast checks. |
| CX-01 token meter | The composer meter stays. |
| UX-01 arena | The arena keeps saved runs and "continue with this answer". |

The dashboard never invents a request count, an uptime, a provider status or a trend. A trend needs
two real weeks. A missing week shows "no earlier data".

## 12. Tests

New tests name the rule they prove.

| Test | Rule |
|---|---|
| Router renders each app path and redirects the old paths | Requested page map |
| Back and forward move between dashboard, chat, arena and settings | Requested page map |
| A signed-out settings visit shows device sections and a sign-in prompt for keys | PR-01 |
| The dashboard shows only stored data; empty records show empty states | PR-05 |
| A new chat or arena run updates its dashboard card without a reload | PR-05, UX-01 |
| Unknown price shows "unknown", never `$0.00` | PR-03 |
| The chat source line shows model, key label, in/out tokens and price state | PR-02, UX-04 |
| Stop keeps the partial answer | PR-04 |
| An error shows one fix action and dismiss | PR-04 |
| No key form on dashboard or chat; the form is on Settings > Keys | PR-01 |
| Add, remove and lock a key on Settings | PR-01, KS-04 |
| The token meter shows used, limit and cache | CX-01 |
| The arena saves a run and continues with one answer | UX-01 |
| Tab order, focus return and Escape on the drawer | UX-06 |

The e2e suite uses role and label selectors first. The current specs use `.ws-*` and `.dash-*`.
I keep those class names where practical, and update a spec only when a UI element really moved.
Every updated assertion gets the rule ID in its name.

## 13. Build order

| Step | Work | Check | Commit |
|---|---|---|---|
| 0 | `docs/UI_SYSTEM.md`, tokens, danger, focus and spacing | typecheck, build, a visual pass | `Add the UI system and tokens` |
| 1 | Router, app shell, sidebar, redirects, mobile sheet | layers, typecheck, lint, tests, build | `Add the app shell and page routes` |
| 2 | Settings and Keys; move the key form; archive the old starts | all checks, e2e smoke, light and dark, Keyboard | `Move settings and keys to their own page` |
| 3 | Chat layout, source line, route row, details drawer | all checks, streaming and stop e2e, narrow | `Simplify the chat layout` |
| 4 | Dashboard, eight panels, real trends and empty states | all checks, dashboard unit tests, narrow | `Rebuild the dashboard grid` |
| 5 | Arena | all checks, arena e2e | `Clean up the model arena` |
| 6 | Public pages polish and reduced motion | all checks, home reduced motion | `Polish the public pages` |
| 7 | Phase 4 verification and screenshots | full suite and every feature | `Verify the UI rebuild` |
| 8 | `REPORT.md` | compare with baseline | docs commit |

After each step: `npm run check:layers`, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build`. No step goes on with a red check.

## 14. Risks

| Risk | Impact | Action |
|---|---|---|
| App routes unmount the chat and stop a stream | Lost answer | Keep the chat pane mounted in the shell; test a route change during streaming. |
| `/settings` becomes app-only | Signed-out device settings and `connectors.spec` break | Q2; update the spec only after the behavior is agreed. |
| Moving settings breaks `.settings-item` selectors | E2E fails | Keep the class on the new rows; update tests with the rule ID. |
| Big WorkspaceScreen split | State bugs | Move state, do not copy it. One shell holds session, threads, keys and route. |
| Key form in Settings needs the vault view | Form cannot work | Pass the existing props and callbacks from the shell; no vault change. |
| Dashboard trends need last week | Fake data | Show a trend only when both weeks exist; otherwise "no earlier data". |
| Charts and 48 px numbers on narrow | Overflow | 2/1 column grid; test at 390 px. |
| Focus traps and sheets | Keyboard trap | One `Drawer`; test Tab, Shift+Tab, Escape and focus return. |
| Public page polish grows | Scope creep | Tokens, spacing and motion only; no new sections. |
| 631 vs 134 tests | Wrong pass claim | Q1. |

## 15. Questions

1. **Test count.** The brief says 134 tests. The suite has 631 unit tests in 65 files and 22 e2e
   tests. May I use the current suite as the baseline and keep all of it green?
2. **The old `/settings` route.** The brief says old routes redirect and Settings moves into the
   app. Today `/settings` works signed out and `e2e/connectors.spec.ts` depends on that. Which
   behavior do you want?
   - A (recommended): `/settings` redirects to `/app/settings`. That page shows Appearance, Chat
     and agent, and Connections signed out. Keys and Account show a sign-in prompt.
   - B: `/settings` stays a public device-settings page. `/app/settings` is the signed-in page for
     keys, account and the same settings. More code, two entry points.
   - C: `/settings` redirects and the whole settings page needs sign-in. Signed-out users lose
     theme, tools, skills and connectors until they sign in.
3. **Dashboard panels.** Approve the eight panels in section 4.2, or name the ones to cut or add.
   I will not build a provider uptime panel because no real data exists for it.
