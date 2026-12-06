# P-06: Personalization and growth

State: partial
Date: 2026-12-06
Sources: `docs/WINDOWS_APP_PLAN.md` sections 8.1 and 8.5, `reference code/keyrig-windows-app-plan.md` section 8, `README.md`
Rules: PR-05, UX-06, BR-01 to BR-04

---

## 1. Goal

Make the app feel personal without a server and without telemetry.

The app already has a theme, motion, density, a home dashboard and a local streak. The plan adds rewards, appearance packs, role-based views and a complete backup.

## 2. Current state

| Item | State | Evidence |
|---|---|---|
| Dark and light theme | Built | `stores/settings.ts`, `lib/theme.ts`, `public/theme-init.js`. |
| Motion setting | Built | `settings.ts` and `prefers-reduced-motion`. |
| Density setting | Built | Comfortable and compact. |
| Home dashboard | Built | `Dashboard.tsx`, `lib/dashboard.ts`. |
| Local streak | Built | `lib/streak.ts`. |
| Streak rewards | Not built | The streak has no reward or unlock. |
| Theme packs and custom gradients | Not built | Two fixed themes. |
| Custom fonts | Not built | Inter and JetBrains Mono are fixed. |
| Lite mode | Not built | The 3D scenes have no global off switch. |
| Role-based dashboard | Not built | One dashboard for every role. |
| Full backup and restore | Partial | Vault export and chat Markdown export. No settings, profiles or skills export. |
| Prefilled GitHub issue | Not built | The requests page uses the backend or a local copy. |
| Skill marketplace | Not built | Only tools publish. See P-03.8. |
| Network activity page | Not built | The outbound panel shows one answer, not the app history. |

## 3. Work items

### 3.1 Streak rewards

Rules:

1. The streak stays on the device (PR-05).
2. A reward is a visual unlock, not money and not a message.
3. The user can turn the streak off. Off means the record is erased.
4. No leaderboard and no share.

Work:

1. Define three rewards: 3 days, 7 days and 30 days.
2. Reward 1: one accent theme.
3. Reward 2: one background pattern for the home dashboard.
4. Reward 3: one vault scene palette.
5. Add an "Unlocked" list in appearance.
6. Keep each reward usable with no network.
7. Add a test that a missed day does not remove an unlocked reward.

Done when: a 7-day streak unlocks one theme and the theme stays after the streak ends.

Tests:

1. `P-06 a 3-day streak unlocks the first theme`
2. `P-06 a missed day does not remove an unlocked theme`
3. `PR-05 the streak record never leaves the device`

### 3.2 Appearance packs

Work:

1. Add a theme pack record: id, name, colors, background, font choice.
2. Ship two packs: the current dark and light themes.
3. Allow one custom accent color. Check the contrast before save.
4. Allow a custom background gradient. Keep the text contrast.
5. Keep Inter for text and JetBrains Mono for code. Do not allow a font that breaks the layout.
6. Add a preview before save.
7. Add a reset to the default.

Done when: a user saves an accent and a gradient, reloads, and sees both.

Tests:

1. `BR-02 an accent never changes the meaning of amber and cyan`
2. `UX-06 a saved accent meets the contrast rule`
3. `P-06 reset returns the default theme`

### 3.3 Lite mode

Work:

1. Add one setting: "Lite mode".
2. Lite mode turns off the hero 3D, the vault scene and the scene renderer.
3. Show a still frame instead.
4. Respect the setting on every route.
5. Add a test that no WebGL context opens in lite mode.

Done when: lite mode loads no three.js scene.

Tests:

1. `P-06 lite mode does not start a WebGL context`
2. `P-06 lite mode keeps the first-run stage usable`
3. `UX-06 lite mode follows reduced motion`

### 3.4 Role-based dashboard

The plan asks for different dashboards for normal users, admins and owners.

Work:

1. Keep the member dashboard as it is.
2. Add an admin card: open requests, published tools, sign-in failures.
3. Add an owner card: accounts, roles, bans and storage state.
4. Hide a card when the role lacks the key.
5. Do not show a count that the role cannot read.
6. The local mode shows the local counts. The backend mode shows the shared counts, with a "stale" note when offline.

Done when: a member sees no admin card and an owner sees both cards.

Tests:

1. `AC-01 a member does not see the admin card`
2. `AC-01 an owner sees the admin counts`
3. `D-07 the backend counts show a stale note when offline`

### 3.5 Full backup and restore

Work:

1. Add one JSON export: settings, profiles, skills, rules and local requests. No key.
2. Add one import with a schema check and a preview of the changes.
3. Keep the vault export separate.
4. Add "Delete all data" with a typed confirm.
5. Show what each file holds before the export.

Done when: a user moves settings, profiles and skills to a second browser.

Tests:

1. `AR-06 the backup holds no key`
2. `AR-06 a newer backup refuses to import`
3. `AR-06 delete all data removes the local records`

### 3.6 Network activity page

The plan says the user can verify PR-05.

Work:

1. Add one local record for each outbound call: time, host, route, purpose, bytes.
2. Do not store a header, a prompt or a key.
3. Show the last 100 calls in settings.
4. Group by host and by purpose: provider, catalog, MCP, backend, hosted model, update.
5. Add a "Copy report" that runs the redactor.

Done when: one chat shows the provider host and the catalog host, and no key.

Tests:

1. `PR-05 the network record holds no prompt or key`
2. `PR-05 the page shows each host`
3. `PR-05 the user can clear the record`

### 3.7 Feature request entry

The plan first named a prefilled GitHub issue. D-07 replaced it with the backend page.

Work:

1. Keep the backend page.
2. Add a "Copy as GitHub issue" action when the backend is off.
3. Do not send data from inside the app.
4. Show the local copy and the shared copy side by side when both exist.

Done when: a user with no backend can copy a request as a GitHub issue.

Tests:

1. `D-07 the request page works with no backend`
2. `PR-05 the copy action sends nothing`
3. `D-07 the local and remote copies do not overwrite each other`

## 4. Order of work

1. Lite mode. It is small and helps low-end devices.
2. Appearance packs. They use the existing tokens.
3. Streak rewards. They need the appearance packs.
4. Full backup and restore.
5. Network activity page.
6. Role dashboards. They depend on P-03.
7. Feature request copy action.

## 5. Rules

1. No telemetry and no leaderboard (PR-05).
2. Amber is the key. Cyan is the AI link. A theme pack must not swap them (BR-02).
3. Respect `prefers-reduced-motion`.
4. A reward is local. It never leaves the device.
5. A theme must pass the contrast check in both themes.

## 6. Done when

1. A user can unlock one reward and keep it.
2. A user can save an accent and a gradient.
3. Lite mode loads no 3D scene.
4. An owner sees an owner card and a member does not.
5. A backup moves settings, profiles and skills.
6. The network page shows each host with no key.
