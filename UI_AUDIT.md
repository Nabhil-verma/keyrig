# UI_AUDIT — the current keyrig UI

Date: 2026-12-14
Branch: `feat/ui-revamp`
Scope: `apps/web` and the documents that shape the UI.
State: audit only. No product code changed in Phase 0 or Phase 1.

## 1. Baseline

`feat/ui-revamp` starts at commit `8fbb532`. It holds the Phase 5 report and the Phase 6 chat fix.

| Check | Result |
|---|---|
| `npm run check:layers` | Pass. 199 files follow the layer order. |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass. 0 warnings, 0 errors. |
| `npm test` | Pass. 631 tests in 65 files. |
| `npm run build` | Pass. 570 modules. The lazy `three` chunk is 742.73 kB (187.44 kB gzip). |
| Screenshots | 20 files in `docs/assets-ui/before/`. |

The brief says "All 134 tests". The repository holds 631 unit and integration tests in 65 files,
plus 22 Playwright tests in 12 specs. This is a document conflict. I use the real suite and ask
for a decision in `UI_PLAN.md`.

## 2. Current page map

| Path | Page | Sign-in | Notes |
|---|---|---|---|
| `/` | Home | No | Long marketing page. Hero with a 3D key, ticker, ledger, scroll deck, features, steps, security band, CTA. |
| `/providers` | Providers | No | 15 provider cards. Each shows wire format, price source, base URL and abilities. |
| `/security` | Security | No | Five product rules, vault points and a shield drawing. |
| `/settings` | Settings | No | Nine sections in one long page: profile, appearance, tools, keys, app, guardrails, skills, connectors, plugins. |
| `/marketplace` | Marketplace | No | Needs the optional backend. |
| `/requests` | Requests | No | Local feature requests and votes. |
| `/app` | Workspace | Yes | One screen with three internal views: home, chat, arena. The view is React state, not a URL. |
| any other path | Not found | No | 404 page. |

`apps/web/src/app/router.tsx:3-19` lists seven paths. `/app` is the only app path.
`WorkspaceScreen.tsx` holds `view` in state. The browser Back button cannot move between
dashboard, chat and arena. A reload returns to the dashboard.

`Site.tsx:85-121` keeps the workspace mounted and hidden while a public page shows. A chat and an
unlocked vault survive a trip to a public page. This behavior must stay.

### Screenshots

| Page | File |
|---|---|
| Home | `docs/assets-ui/before/01-home.jpg` |
| Providers | `docs/assets-ui/before/02-providers.jpg` |
| Security | `docs/assets-ui/before/03-security.jpg` |
| Public settings | `docs/assets-ui/before/06-public-settings.jpg` |
| App, signed out | `docs/assets-ui/before/07-app-signed-out.jpg` |
| Dashboard | `docs/assets-ui/before/15-dashboard.jpg` |
| Chat | `docs/assets-ui/before/13-chat.jpg` |
| Arena | `docs/assets-ui/before/14-arena.jpg` |
| Keys drawer | `docs/assets-ui/before/08-keys-drawer.jpg` |
| Light dashboard | `docs/assets-ui/before/16-dashboard-light.jpg` |
| Narrow chat | `docs/assets-ui/before/18-chat-narrow.jpg` |

![Dashboard](docs/assets-ui/before/15-dashboard.jpg)
![Chat](docs/assets-ui/before/13-chat.jpg)
![Public settings](docs/assets-ui/before/06-public-settings.jpg)
![Narrow chat](docs/assets-ui/before/18-chat-narrow.jpg)

## 3. What is messy

### 3.1 There are two settings systems

| System | File | Holds |
|---|---|---|
| Public settings page | `pages/SettingsPage.tsx` | Profile, appearance, tools, keys, app behavior, guardrails, skills, connectors, plugins. |
| Workspace drawer | `components/Shelf.tsx` | Keys, super keys, profile, roles. |

The two systems overlap:

- `ProfileSection` shows the display name and accounts. `ProfilePanel` shows the route and key.
  The names are close. The jobs are different. A person cannot tell which one to open.
- `KeysSection` shows only vault facts and a link back to the app. `KeyPanel` holds the real key
  form. A key task starts on one page and ends on another.
- Theme, contrast, font size and density live only on the public page. The chat cannot reach them.
- Roles and super keys live only in the drawer.

`e2e/connectors.spec.ts:4` opens `/settings` without sign-in. A redirect of `/settings` to the app
would break this test and remove signed-out access to device settings.

### 3.2 Navigation has four layers

1. Public top bar with five links and "Open app".
2. Workspace top bar with Home, Chat, Arena, export, receipt, theme, sign out.
3. Left chat rail with 50 chats, search, budget and Keys, Profile, Roles, Settings.
4. A setup drawer and a route popover over the chat.

The header has a key button, but `.ws-top-keys` is `display: none` on a wide screen
(`styles/workspace.css:64`). The rail holds the same action. One action has two controls and one
is hidden.

`/app` has no view URL. `navigate("/settings")` leaves the app shell. The workspace stays mounted
but hidden, so this works. It is not a clear page structure.

### 3.3 The dashboard is a set of mixed cards

`app/workspace/Dashboard.tsx` is 406 lines. It shows:

1. A large greeting hero.
2. A wide Quick start card with four large buttons.
3. Recent chats.
4. Key status.
5. Last arena runs.
6. Streak.
7. Cost this week (a CSS bar chart).

The cards have different sizes, heads, icons, spacing and text sizes. The key card has no vault
lock state. The greeting and the wide quick-start card push the useful facts below the fold.
There is no main number, no equal grid and no small change indicator. The target style asks for
one clear number in each card.

**Stale data.** `15-dashboard.jpg` was taken after a saved chat and a completed arena run. The
left rail shows the chat, but Recent chats and Last arena still show their empty states.
`Dashboard.tsx` reads the records once in the `load` effect and keeps that snapshot in `loaded`.
A later chat updates the `threads` prop, but `loaded.recent` wins, so the card stays empty until a
reload. The new dashboard must derive every card from the live shell state, or reload when a
record changes.

### 3.4 The chat is crowded

`components/ChatPanel.tsx` is 546 lines. The workspace is a three-column grid:
`264px | main | 320px` (`styles/workspace.css:68`). At 1440 px the chat loses 584 px to the rail
and the inspector.

The chat has:

- A message head with brand, model and key chip.
- A message body.
- A meta footer with model, key, tokens, cache counts, price and stop reason as separate spans.
- A copy button in every footer.
- An inspector with Outbound, Files and Tools tabs.
- A route popover with provider, model, key and base URL.
- A composer with a token meter, input estimate, key hint and send/stop.

The model and key choice is behind a button in the page head. It is important but hard to find.
Every answer repeats its source in a chip row. The rule PR-02 needs the source. The row can be
smaller and quieter.

### 3.5 The visual system is not one system

| Item | Current state | Evidence |
|---|---|---|
| CSS files | 3 files, 7,068 lines | `styles.css` 4,092, `workspace.css` 1,571, `home.css` 1,405 |
| Text sizes | 23 different pixel sizes, from 8.5 px to 28 px | `grep -oh "font-size: [0-9.]*px"` |
| Raw colors | 32 unique hex values outside the tokens | `grep -oh "#[0-9a-fA-F]\{3,8\}"` |
| Card styles | `.panel`, `.dash-card`, `.settings-panel`, `.provider-card`, `.key-card`, `.arena-result` each set their own border, radius, padding and head | styles |
| Control styles | `.btn`, `.icon-button`, `.settings-switch`, `.segmented-item`, `.ws-top-tab`, `.dash-quick-item`, `.ws-thread`, `.model-option`, `.field-action` | styles |
| Focus | 4 `:focus-visible` rules and 4 `outline: none` rules | styles |
| Reduced motion | 3 `prefers-reduced-motion` blocks, plus `MotionConfig` in `Site.tsx` | `styles.css`, `Site.tsx:88` |
| Inline styles | 7, mostly dynamic bar heights | `code_search style={{` |

The design tokens in `styles.css:24-103` are a strong base. Amber and cyan already have one
meaning. The problem is that many components do not use the scale.

### 3.6 Accessibility risks

- Text at 8.5 to 10 px appears in labels, chips and table heads. Small text is hard to read and
  can fail contrast on tinted surfaces.
- `ToolWarningDialog` has no focus trap and no Escape handler. This is already recorded as a
  low-risk note in `BUGS.md`.
- Tabs are buttons with `role="tab"`, but they do not handle arrow keys.
- The SPA has no skip link. Keyboard users cross the top bar and rail on each page.
- Some dialogs set `aria-modal` but do not move focus into the dialog.
- Icon buttons mostly have `aria-label`. This is good.

### 3.7 Motion

`MotionConfig` in `Site.tsx:88` respects the `motion` setting. The vault scene stops with reduced
motion. The home page has a scroll-linked card deck, a looping provider ticker and a pointer glow.
Scroll-linked values in `HomePage.tsx:349-375` may still move when reduced motion is on. This
needs a browser check.

### 3.8 Duplicate or circular links

- Public settings links to the workspace profile and the key vault.
- The workspace rail links back to public settings.
- The header key button is hidden; the rail has the same action.
- `/settings` and the shelf both show the account profile.
- `Marketplace` and `Requests` are public pages with no app link in the rail.

## 4. Features that must keep working

| Area | Features |
|---|---|
| Vault | Add a key, label it, replace the secret, delete it, export the encrypted vault, last four characters, project or account ID, role permission. |
| Keys | Super key groups, member keys, permissions, limits, expiry, daily cost and request caps. |
| Account | Sign up, sign in, import a vault, sign out and lock, idle lock, hidden-tab lock, roles, optional backend. |
| Chat | Streaming, Stop, partial text, empty-reply retry, retry with another key, trim context, change prompt, errors with one action, tool approval, tool trace, scene, copy, markdown export, receipt, `/` skills, `@` files. |
| Arena | One prompt to many models, time, cost, tokens, error per model, pick an answer, saved run. |
| Inspector | Outbound request facts, spend history, usage events, workspace files, tool record. |
| Dashboard | Greeting, role, recent chats, key status, arena, streak, week cost, quick start. |
| Settings | Profile, appearance, tools and risk, agent switches, keys, app behavior, guardrails, skills, MCP connectors, provider packs, backend. |
| Public | Home, providers, security, marketplace, requests, settings. Offline shell, themes, reduced motion. |

## 5. Component inventory

| File | Lines | Job | Audit note |
|---|---|---|---|
| `app/WorkspaceScreen.tsx` | 768 | All workspace state and layout | Too large. Holds chat, arena, dashboard, inspector, shelf and header. |
| `components/ChatPanel.tsx` | 546 | Message list and composer | Crowded meta and composer. Rows are memoized after Phase 6. |
| `components/SuperKeysPanel.tsx` | 649 | Super key editor | Large form. Reuse in Settings. |
| `components/ToolStudio.tsx` | 547 | Local tool editor | Reuse in Settings. |
| `components/KeyPanel.tsx` | 353 | Key vault form | The real key form. Move to Settings. |
| `components/ConnectionsPanel.tsx` | 331 | Google and GitHub links | Reuse in Settings. |
| `components/BackendPanel.tsx` | 285 | Optional backend | Reuse in Settings. |
| `components/AuthPanel.tsx` | 268 | Sign up, sign in, import | Keep. Restyle only. |
| `components/ArenaPanel.tsx` | 259 | Arena setup and results | Keep. Equal cards and quieter chrome. |
| `components/ProfilePanel.tsx` | 226 | Route, model, key, base URL | Keep. Use a compact route control and a Settings panel. |
| `pages/HomePage.tsx` | 720 | Marketing home | Polish only. Check reduced motion. |
| `pages/SettingsPage.tsx` | 73 | Public settings shell | Move account sections into the app. |
| `app/workspace/Dashboard.tsx` | 406 | Dashboard cards | Rebuild in the target grid. The one-shot `load` snapshot shows stale empty states after a chat or arena run. |
| `app/workspace/ThreadRail.tsx` | 144 | Chat list, budget, setup links | Becomes the app sidebar. |
| `app/workspace/Inspector.tsx` | 96 | Outbound, files, tools | Moves to a closed-by-default drawer. |
| `components/Shelf.tsx` | 80 | Setup drawer | Archive after Settings moves. |

## 6. Evidence

Commands:

```text
npm run check:layers      199 files
npm run typecheck         pass
npm run lint              0 warnings, 0 errors
npm test                  631 tests in 65 files
npm run build             570 modules
grep font sizes           23 unique pixel sizes
grep raw hex colors       32 unique values
wc -l styles              7068 lines
```

Files:

- `apps/web/src/app/router.tsx:3-19` — seven paths, `/app` only.
- `apps/web/src/app/WorkspaceScreen.tsx` — internal `view` state and three-column layout.
- `apps/web/src/app/Site.tsx:85-121` — workspace mounted and hidden on public pages.
- `apps/web/src/pages/SettingsPage.tsx:15-25` — nine settings sections.
- `apps/web/src/components/Shelf.tsx:9-14` — four drawer tabs.
- `apps/web/src/components/KeyPanel.tsx` — real key form.
- `apps/web/src/pages/settings/KeysSection.tsx` — read-only key section.
- `apps/web/src/styles/workspace.css:64` — hidden header key button.
- `apps/web/src/styles/workspace.css:68` — 264 px + main + 320 px grid.
- `apps/web/src/styles/styles.css:24-103` — the color tokens.
- `e2e/connectors.spec.ts:4` — signed-out `/settings` visit.
- `BUGS.md` P5 low-risk note — dialog focus.

## 7. Conflicts and open questions

1. **Test count.** The brief says 134 tests. The suite has 631 unit tests and 22 e2e tests.
   Confirm that "all tests" means the current suite.
2. **The old `/settings` route.** The brief wants Settings in the app and old routes kept with
   redirects. `e2e/connectors.spec.ts` uses `/settings` signed out. A redirect to
   `/app/settings` would require sign-in and change this behavior. The plan asks for a decision.
3. **Folder rule.** `AGENTS.md` says `components/ui/` holds a brand mark or an icon. The plan adds
   small shared controls there. This needs a one-line change to the folder table in `AGENTS.md`
   and `docs/MAP.md`.
