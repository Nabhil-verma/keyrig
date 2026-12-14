# REPORT — keyrig UI rebuild

Date: 2026-12-14
Branch: `feat/ui-revamp`
Base commit: `8fbb532`
Commits: `c0b86b5` audit and plan, `5ce9a9d` design system, `04a608e` rebuild, `8388af2` arena.
Scope: `apps/web`, `e2e`, docs and `_archive`. No `packages/core`, `packages/providers` or `packages/shared` change.

## Result

keyrig now has four clear app pages, one sidebar and a separate Settings and API Keys page.

1. `/app` is the dashboard. It has eight equal panels.
2. `/app/chat` is the chat. One source line under each answer.
3. `/app/arena` keeps the arena and uses two equal result cards.
4. `/app/settings` holds the key vault, provider packs, appearance, chat and agent settings, connections and account.

The old `/settings` route redirects to `/app/settings`. The old `/app?view=chat` and `/app?view=arena` links redirect too. All settings need sign-in, as agreed.

## Pages and routes

| Route | Page | Sign-in |
|---|---|---|
| `/app` | Dashboard | Yes |
| `/app/chat` | Chat | Yes |
| `/app/arena` | Arena | Yes |
| `/app/settings` | Keys (default) | Yes |
| `/app/settings/keys` | Keys, super keys, roles | Yes |
| `/app/settings/providers` | Provider packs | Yes |
| `/app/settings/appearance` | Theme and display | Yes |
| `/app/settings/chat` | App, tools, guardrails, skills | Yes |
| `/app/settings/connections` | MCP, Google, GitHub | Yes |
| `/app/settings/account` | Profile, backend, sign-out | Yes |
| `/settings` | Redirect | — |
| `/app?view=chat` or `view=arena` | Redirect | — |

Public routes keep their purpose: `/`, `/providers`, `/security`, `/marketplace`, `/requests`.

## What changed

### Navigation

- One 240 px sidebar. It holds the brand, the vault state, Dashboard, Chat, Arena, Settings, recent chats, the budget and sign out.
- The top tabs, the hidden header key button and the setup shelf are gone.
- The sidebar becomes a top bar on a narrow screen. Below 560 px it shows icons only. The amber vault dot stays.
- The chat details panel is a closed drawer. It traps focus, closes with Escape and returns focus to Details.

### Dashboard

- Eight equal cards: keys, cost this week, answers, today, recent chats, arena, errors and streak.
- Every number comes from this browser. Empty records show an empty state.
- The cost card marks an unknown price as "unknown". It never shows `$0.00` for an unknown price (PR-03).
- The dashboard reads live shell state. The old version read storage once and showed "No chat yet" after a saved chat. The smoke test now checks this.
- One accent for each card. Amber marks keys. Cyan marks the AI link and model use. Red marks errors.

### Chat

- One main column. The inspector is not in the layout.
- Each answer keeps model, key label, input and output tokens, and price state in one 11 px line (PR-02, PR-03, UX-04).
- Model and key sit in one route button in the chat head. Details, export and receipt are quiet actions.
- Send uses cyan. Stop is neutral. The composer has one send slot.
- The message body class no longer collides with the shell grid. The answer text is visible.
- Streaming, Stop, retry, errors, tools, files, skills, copy, export and the receipt keep their behavior.

### Settings and keys

- The real key form is on Settings > Keys. It is not on the dashboard or the chat.
- The page reuses `KeyPanel`, `SuperKeysPanel`, `RolesPanel`, `ConnectionsPanel`, `BackendPanel` and the public settings sections. No feature is lost.
- Sign-out is "Lock the vault and sign out". It calls the same vault lock path.
- The old public settings page, its read-only Keys section, the shelf and the old header are archived.

### Design system

- `docs/UI_SYSTEM.md` defines spacing, eight type sizes, colors, borders, radius, shadows, states and motion.
- New tokens are in `styles.css`: danger, spacing, type, radius, duration and easing.
- `.btn--danger` now uses red. It used amber before, which made Delete look like a key action.
- The new shell, settings, chat source line and dashboard use the scale. Legacy public CSS still holds old one-off values. This is an open item.

## Screenshots

Before: `docs/assets-ui/before/` (20 images, dark, light, wide and narrow).
After: `docs/assets-ui/after/` (9 images).

| Page | Before | After |
|---|---|---|
| Dashboard | `before/15-dashboard.jpg` | `after/06-dashboard.jpg` |
| Chat | `before/13-chat.jpg` | `after/04-chat.jpg` |
| Settings and keys | `before/06-public-settings.jpg` | `after/03-settings-keys.jpg` |
| Narrow dashboard | `before/19-dashboard-narrow.jpg` | `after/08-dashboard-narrow.jpg` |
| Narrow chat | `before/18-chat-narrow.jpg` | `after/09-chat-narrow.jpg` |

![Dashboard after](docs/assets-ui/after/06-dashboard.jpg)
![Chat after](docs/assets-ui/after/04-chat.jpg)
![Settings after](docs/assets-ui/after/03-settings-keys.jpg)

The narrow screenshots were taken before the last vault-dot CSS change. The final narrow bar keeps the amber vault dot.

## Archived files

Moved to `_archive/ui-2026-12-14/` with a README:

| File | Replaced by |
|---|---|
| `apps/web/src/app/workspace/WorkspaceHeader.tsx` | Sidebar and page heads |
| `apps/web/src/components/Shelf.tsx` | Settings page |
| `apps/web/src/pages/SettingsPage.tsx` | `app/settings/SettingsScreen.tsx` |
| `apps/web/src/pages/settings/KeysSection.tsx` | Real `KeyPanel` on Settings > Keys |

No feature is removed. The other settings sections are still imported by the new page.

## Checks

| Check | Result |
|---|---|
| `npm run check:layers` | Pass. 196 files after the archive. |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass. 0 warnings, 0 errors. |
| `npm test` | Pass. 631 tests in 65 files. |
| `npm run build` | Pass. Last build 7.20 s. |
| Full `npx playwright test` | 24 passed in 7.5 m. This run included one temporary screenshot spec. |
| Product e2e | 23 tests. All 23 passed inside that run. The temporary spec is removed. |
| Screenshot spec | Passed, 1.6 m, then removed. |

The brief said 134 tests. The repository has 631 unit tests and 23 product e2e tests. We agreed to keep the real suite green.

## Features checked

- PR-01: add a key, label it, use it, and lock it by sign-out. The key form is only on Settings.
- PR-02 and UX-04: every chat answer shows model, key label and token counts. The smoke test asserts these.
- PR-03: an unknown price shows "unknown" in the chat and the dashboard. The fake provider has no catalog price.
- PR-04: the error card shows one fix action. The error tests and connector test pass.
- PR-05: no telemetry. The sidebar says "Local only".
- UX-01: the arena runs two models, saves the run and offers "Continue with this answer".
- UX-06: the details drawer traps focus and closes with Escape. This code is not manually tested with a keyboard.
- CX-01: the composer keeps the token meter.
- KS-04: keys show only a label and the last four characters.
- Vault transfer, auto-lock, two-tab lock, offline start and the worker network test pass in the full e2e run.

## Known problems and open questions

1. The public marketing pages did not get a full visual pass. Only the header and footer Settings links moved to `/app/settings`. Their old type sizes and spacing remain.
2. Settings > Providers lists the provider packs. The model, key and base URL for a chat still live in the chat route button. A separate default-route form is not built.
3. The keyboard focus trap is implemented, but no manual Tab pass was done. The e2e tests use the mouse.
4. The narrow nav is icon-only below 560 px. Each icon keeps an `aria-label`. The screenshot predates the final vault dot.
5. The new surfaces use the design tokens. Legacy CSS still has one-off sizes and spaces.
6. Signed-out users can no longer open theme, tools, skills or connectors. This follows the agreed `/settings` decision.
7. There is no provider uptime panel. The browser stores no uptime data, so the dashboard shows saved errors only.

## Undo

Undo the code commits, newest first:

```bash
git revert 8388af2 04a608e 5ce9a9d c0b86b5
```

Restore an archived file:

```bash
git mv _archive/ui-2026-12-14/apps/web/src/components/Shelf.tsx apps/web/src/components/Shelf.tsx
```

A hard reset is destructive. Use it only on a copy:

```bash
git switch -c backup-ui-revamp
git switch feat/ui-revamp
git reset --hard 8fbb532
```

Remove the new docs and after screenshots if you do not want them:

```bash
rm -rf docs/assets-ui/after REPORT.md UI_PLAN.md UI_AUDIT.md docs/UI_SYSTEM.md
```

Do not remove `docs/assets-ui/before/` if you need the baseline record.
