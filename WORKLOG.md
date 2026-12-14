# WORKLOG — keyrig audit and reorganisation

Owner: Nabhil
Lead: Buffy Chan
Start date: 2026-12-13
Branch: `chore/audit-reorg`
Scope: the git repository `keyrig code/`. The parent folder holds reference material only.

Method rule: read the goal, choose one method, run the check, write the result. Use the methods in
`AGENTS.md` and `docs/` first.

---

## Phase 0 — safe start

### Goal

Start from a known-good branch. Record the baseline. A failure at this point is a known failure.

### Method

1. Read the git state.
2. Create the branch `chore/audit-reorg`.
3. Run `npm install`.
4. Run `check:layers`, `typecheck`, `lint`, `test`, and `build`.
5. Save each exit code.

### Result

| Item | Result |
|---|---|
| Repository | `keyrig code/` |
| Branch before | `feat/hero-key-plate` at `9d2f245` |
| Working tree before | Clean. No commit was necessary. |
| Branch after | `chore/audit-reorg` |
| Node | v24.21.0 |
| npm | 12.2.3 |
| `npm install` | `up to date in 4s`, exit 0 |

### Baseline checks

| Check | Result | Evidence |
|---|---|---|
| `npm run check:layers` | Pass | `check-layers: 199 files follow the layer order.` Exit 0. |
| `npm run typecheck` | Pass | Exit 0. The layer check also ran. |
| `npm run lint` | Pass | `Found 0 warnings and 0 errors.` 233 files. Exit 0. |
| `npm test` | Pass | 65 test files, 631 tests, 19.95 s. Exit 0. |
| `npm run build` | Pass | 570 modules, 6.91 s. Exit 0. |

### Build sizes at baseline

| File | Size | Gzip |
|---|---:|---:|
| `dist/assets/index-C8NYS0DF.js` | 156.51 kB | 45.81 kB |
| `dist/assets/react-D4cM1eUr.js` | 210.54 kB | 65.69 kB |
| `dist/assets/motion-Bbt5X_Nu.js` | 166.29 kB | 55.77 kB |
| `dist/assets/three-akgfRbgm.js` | 742.73 kB | 187.44 kB |
| `dist/assets/WorkspaceScreen-Cg60Hj6d.js` | 140.12 kB | 40.36 kB |
| `dist/assets/index-CjejYE_r.css` | 95.42 kB | 17.62 kB |

### Known failures

None. All five checks pass at the start.

The raw log is at `/tmp/keyrig-baseline.log`. It is a temporary file, not a repository file.

---

## Phase 1 — read the documents

### Goal

Read every keyrig document. Record its purpose, its state and its links.

### Method

1. List each Markdown file in the repository.
2. Read each file.
3. Compare the statements with the code and the baseline.
4. Write `DOC_MAP.md`.

### Result

| Item | Count |
|---|---:|
| Markdown files in the repository | 31 |
| Lines across those files | 6,111 |
| Document map | `DOC_MAP.md` |

Read in full: every Markdown file in `keyrig code/`. Also read `../AGENTS.md`, `../GEMINI.md`,
`../KEYRIG_REFERENCE_SPEC.md`, and the logo kit README.

Not read in full: the third-party reference folders `agetn/agent-skills-main/` and
`reference code/rea-main/`. They hold more than 450 Markdown files. They are reference libraries,
not keyrig product documents. `DOC_MAP.md` records them as external and out of scope.

### Main findings

1. The README test count is current: 631 tests in 65 files.
2. `docs/AUDIT.md`, `docs/plans/04-release-docs-ci.md` and `docs/plans/05-verification-backlog.md`
   still show 614 tests in 64 files. This is stale text.
3. `docs/RBAC.md` links to `packages/core/src/rbac.ts`. The file is at
   `packages/core/src/identity/rbac.ts`.
4. `packages/providers/README.md` names `src/builtins.ts` and `src/rules.ts`. The files are under
   `src/manifests/`.
5. `docs/plans/01-windows-desktop.md` still calls WD-04 a conflict and names D-07 for the desktop
   shell. `docs/DECISIONS.md` records D-18 for the shell and D-19 for the marketplace.
6. `docs/MAP.md` lists 11 end-to-end specs. The folder holds 12. `probe.spec.ts` is missing.
7. `docs/MAP.md` does not describe `docs/BRAND.md`, `CONNECTIONS.md`, `DECISIONS.md`,
   `INSPIRED_BY.md`, `RBAC.md`, `AGENT_TOOLS.md`, the Windows documents, `plans/`, `superpowers/`
   and `assets-large/`.

---

## Phase 2 — understand the code

### Goal

Map each package and the data flow. Find dead files, duplicate code, unclear names, files in the
wrong place and broken document links.

### Method

1. Read each package entry point and each `package.json`.
2. Read the chat, provider, vault and agent paths.
3. Run a read-only import scan. Count inbound imports for each source file.
4. Hash each file. Find byte-identical copies.
5. Check each relative Markdown link.
6. Compare the file tree with `docs/MAP.md`.

### Package map

| Package | Job | Entry point | Imports |
|---|---|---|---|
| `packages/shared` | Error shape, redaction, schema, storage, publish scan, backend allowlist | `src/index.ts` | No workspace package |
| `packages/providers` | Manifests, catalog, prices, rules, adapters, stream, error classification | `src/index.ts` | `shared` |
| `packages/core` | Vault, accounts, roles, super key, chat turn, budget, usage, agent, tools | `src/index.ts` | `shared`, `providers` |
| `apps/web` | React shell, pages, workspace, stores, services, styles | `index.html` -> `src/app/main.tsx` -> `src/app/Site.tsx` | All three packages |
| `sites-preview` | Optional Worker: static host, hosted model, backend, GitHub relay | `worker.mjs` | Outside the four layers |
| `tools` | Layer check and two local test servers | `check-layers.mjs`, `fake-provider.mjs`, `fake-mcp.mjs` | Node scripts |

### Data flow

```text
composer
  -> useChatTurns
  -> core sendChat
  -> provider manifest rule
  -> adapter (OpenAI / Anthropic / Ollama)
  -> fetch (or the hosted Worker)
  -> stream deltas
  -> usage event + cost estimate
  -> ChatPanel provenance chips
```

The agent path adds the approval card and the tool runner:

```text
user prompt
  -> core agent loop
  -> model tool call
  -> schema and path check
  -> approval card
  -> browser tool, scene, MCP or GitHub call
  -> tool result returns to the model
  -> at most 8 steps
```

### Findings

| Type | Finding | Evidence |
|---|---|---|
| Dead files | None in product source. The scan found only build and test config files with no inbound import. | Import scan |
| Exact duplicates | None in the repository. | SHA-256 scan |
| Duplicate documents | Three Windows plans: `docs/WINDOWS_APP.md`, `docs/WINDOWS_APP_PLAN.md`, `reference code/keyrig-windows-app-plan.md`. | File comparison |
| Duplicate rule sets | `.agent/rules/` and `.agents/rules/` hold the same nine files, byte for byte. | SHA-256 scan |
| Broken links | `docs/RBAC.md` links twice to `packages/core/src/rbac.ts`. | Link scan |
| Old paths | `packages/providers/README.md`: `src/builtins.ts`, `src/rules.ts`. `docs/superpowers/specs/...`: `packages/providers/src/builtins.ts`. | Code search |
| Unclear names | Two `toolRegistry.ts` files with different jobs. Two `storage.ts` files with different jobs. `apps/web/src/lib/types.ts` is a generic name. | File tree |
| Wrong place | `docs/superpowers/specs/` holds a keyrig design document under a third-party skill name. | File tree |
| Missing from map | `e2e/probe.spec.ts`; several docs under `docs/`. | `docs/MAP.md` comparison |

The import scan checked 219 code files. It found no source file that nothing imports.

---

## Conflicts

The rule says: do not choose between two documents. Record the conflict and ask.

| ID | Conflict | Evidence | Effect |
|---|---|---|---|
| C-01 | Sentence length has three rules: 30 words in the workspace `AGENTS.md`, 20 words in the repository `AGENTS.md`, and 20 for an instruction plus 25 for a description in `docs/STYLE.md`. | `../AGENTS.md`; `AGENTS.md`; `docs/STYLE.md` | A writer cannot know which limit applies. |
| C-02 | The project folder is not defined. The workspace holds the git repository, two reference code folders, a UI reference folder and agent state. | Workspace root | A move can touch files outside the product repository. |
| C-03 | Two Windows plans disagree in name only: D-07 and D-18 for the desktop shell, and M-A and M-B for the marketplace. `DECISIONS.md` settles both. The older plan text does not. | `docs/DECISIONS.md`; `docs/plans/01-windows-desktop.md`; `docs/WINDOWS_APP_PLAN.md` | A reader can follow the old decision. |

Owner answers are in the section below. C-01, C-02 and C-03 are resolved.

## Gaps

| ID | Gap | Evidence |
|---|---|---|
| G-01 | `docs/MAP.md` omits 11 of the 12 end-to-end specs. | `docs/MAP.md`; `e2e/` |
| G-02 | `docs/MAP.md` does not describe several documents and two document folders. | `docs/MAP.md`; `docs/` |
| G-03 | `docs/RBAC.md` has two broken code links. | `docs/RBAC.md` lines 9 and 86 |
| G-04 | `packages/providers/README.md` names old file paths. | `packages/providers/README.md` lines 5 and 9 |
| G-05 | The hosted-model design names an old manifest path. | `docs/superpowers/specs/2026-10-29-keyrig-hosted-model-design.md` line 130 |
| G-06 | Three documents show 614 tests in 64 files. The current run has 631 tests in 65 files. | `docs/AUDIT.md`; `docs/plans/04`; `docs/plans/05` |
| G-07 | The Windows plan calls WD-04 a conflict and names D-07 for the shell. D-18 and D-19 settle both. | `docs/plans/01-windows-desktop.md` |
| G-08 | The parent `AGENTS.md` and the repository `AGENTS.md` differ: sentence limit, scene folder row, WebGL line, agent names. | `diff ../AGENTS.md AGENTS.md` |

---

## Owner answers (2026-12-13)

| ID | Answer |
|---|---|
| C-01 | Use 20 words or fewer for an instruction. Use 25 words or fewer for a description. |
| C-02 | The project folder is the whole workspace. |
| C-03 | `docs/DECISIONS.md` wins: D-18 for the desktop shell and D-19 for the marketplace. |

## Phase 3 result

`REORG_PLAN.md` is written at the workspace root. It holds the target tree, the move table, the
naming rules, the risks and the order of work.

## Phase 4 group 1 result

Date: 2026-12-13

| Move | Result |
|---|---|
| `keyrig-dev.log` | Moved to `_archive/logs/keyrig-dev.log`. |
| `reference code/keyrig-windows-app-plan.md` | Moved to `_archive/duplicates/`. |
| `agetn/agent-skills-main/` | Moved to `_archive/third-party/`. |
| `reference code/rea-main/` | Moved to `references/rea-main/`. |
| `UI reference/` | Moved to `references/ui/`. |
| `reference code/freellmapi-main/` | Moved to `references/freellmapi-main/` after the lock cleared. |
| `docs/WINDOWS_APP.md` | Moved to `docs/archive/WINDOWS_APP.md`. |
| `docs/AUDIT.md` | Moved to `docs/archive/AUDIT-2026-12-06.md`. |
| `docs/superpowers/specs/...` | Moved to `docs/design/...`. |

Link and text fixes in the same group:

1. `README.md` and `docs/plans/` now point to the archived audit.
2. `docs/plans/01` now uses D-18 and D-19.
3. `docs/RBAC.md` now points to `packages/core/src/identity/rbac.ts`.
4. `packages/providers/README.md` and the hosted design now use the real manifest path.
5. `docs/MAP.md` now lists the probe spec and the document folders.
6. Both `AGENTS.md` files now use the 20/25 word rule.

## Check after group 1 (2026-12-13)

| Check | Result |
|---|---|
| `git diff --check` | Pass. Exit 0. |
| `npm run typecheck` | Pass. Exit 0. |
| `npm run check:layers` | Pass. 199 files. Exit 0. |
| `npm test` | Pass. 65 files, 631 tests, 36.20 s. Exit 0. |
| `npm run build` | Pass. 570 modules, 5.38 s. Exit 0. |
| Markdown link scan | Pass. 0 broken links in the repository. |

## Phase 4 group 2 result

Date: 2026-12-13

| Change | Commit |
|---|---|
| Rename `apps/web/src/stores/toolRegistry.ts` to `toolStore.ts`. | `c002663` |
| Rename `apps/web/src/lib/storage.ts` to `browserStorage.ts`. | `c002663` |
| Rename `apps/web/src/lib/types.ts` to `uiTypes.ts`. | `c002663` |
| Update every import and the three `docs/MAP.md` rows. | `c002663` |
| Add one purpose line for each folder to `docs/MAP.md`. | `ff79aca` |

Checks after the rename:

| Check | Result |
|---|---|
| `npm run typecheck` | Pass. Exit 0. |
| `npm run check:layers` | Pass. 199 files. Exit 0. |
| `npm test` | Pass. 65 files, 631 tests, 34.38 s. Exit 0. |
| `npm run build` | Pass. 570 modules, 2.81 s. Exit 0. |
| `git diff --check` | Pass. Exit 0. |
| Markdown link scan | Pass. 0 broken links. Exit 0. |

## Phase 5 result

Date: 2026-12-13

Goal: find bugs in the vault, key safety, providers, network safety, chat, arena, offline start, UI,
code quality and dependencies.

Method:

1. Read the rules and the code.
2. Run the tests and the layer check.
3. Reproduce the high-risk guard and scan paths with Node.
4. Write `BUGS.md`.

Result: 9 findings. 3 High, 4 Medium and 2 Low. `BUGS.md` holds the evidence, the repro and the fix.

Checks after the report: `npm run typecheck` pass. `npm test` pass, 631 tests in 65 files.
`npm run check:layers` pass, 199 files. `npm audit --omit=dev` 0 vulnerabilities.
Markdown link scan 0 broken links. `git diff --check` pass.

## Phase 6 result

Date: 2026-12-14

Goal: measure the chat render, the build chunks and the 3D scene. Improve the slowest part.

Method:

1. Ran `npm run build` and recorded each chunk.
2. Ran a temporary Playwright measurement on the production preview. It loaded 60 saved messages
   and streamed 600 chunks from a local provider.
3. Recorded frame times and long tasks. Recorded a CPU profile with the DevTools Protocol.
4. Measured the home key scene and the vault scene in the same browser.

Measurements:

| Target | Result |
|---|---|
| Build chunks | `three` 742.73 kB (187.44 kB gzip), loaded on demand. `react` 210.54 kB, `motion` 166.29 kB, app 156.51 kB, workspace 140.94 kB. Vite warns about the lazy three chunk. |
| Chat before | 346 frames. p50 16.8 ms, p95 33.4 ms. 171 frames over 20 ms (49%). One long task of 123 ms. |
| Chat after, low load | 477 frames. p50 16.7 ms, p95 33.4 ms. 65 frames over 20 ms (14%). Two long tasks, 238 ms in total. |
| Chat after, 70% to 87% machine load | 52% to 55% of frames over 20 ms. The frame numbers are not stable under this load. |
| Home key scene | 20 fps. 58 of 59 frames over 20 ms. No long task. |
| Vault scene | 30 fps. 73 of 120 frames over 20 ms. |

The browser used SwiftShader, a software renderer. The 3D frame rates are not hardware GPU
results. The home scene is slower in this environment, but its cost is the software rasterizer.
The chat cost grows with the message count, so the chat was the fixable part.

Cause:

1. Every stream frame re-rendered all 60 message rows and the full workspace.
2. The full conversation was one `aria-live` region. Each token changed it.
3. `scrollIntoView` ran every 250 ms and laid out the page again.

Fix in `apps/web/src/components/ChatPanel.tsx`:

1. One memoized `ChatMessage` row. React skips the rows that did not change.
2. Stable copy and error handlers with `useCallback` and refs. A memoized skill list.
3. The stream follows the bottom with a direct `scrollTop` write.
4. The conversation is not a live region. One hidden status announces "The answer is ready."
   after a successful answer.

Checks:

| Check | Result |
|---|---|
| `npm run typecheck` | Pass. 199 layer files. |
| `npm test` | Pass. 65 files, 631 tests. |
| `npm run build` | Pass. 570 modules. |
| `npx playwright test e2e/smoke.spec.ts e2e/errors.spec.ts` | Pass. 7 tests. |
| `git diff --check` | Pass. |

Not checked: a real GPU, a physical phone, or a browser profile with a screen reader. The frame
numbers on this machine vary too much to claim a stable frame-rate gain. The CPU profile shows
less render work: the `WorkspaceScreen` self time fell from 192 samples to about 50 to 76, and the
motion work from about 106 to 16 to 27.

## Phase status

| Phase | State |
|---|---|
| Phase 0 safe start | Done. All baseline checks pass. |
| Phase 1 read | Done. `DOC_MAP.md` written. |
| Phase 2 understand | Done. Diagram added to `docs/ARCHITECTURE.md`. |
| Phase 3 plan | Done. `REORG_PLAN.md` written. |
| Phase 4 organise | Done. Group 1 and group 2 are committed. |
| Phase 5 bug check | Done. `BUGS.md` written. |
| Phase 6 performance | Done. The chat render is measured and improved. |

The performance work is recorded above. The next step needs the owner review.

---

# UI revamp — `feat/ui-revamp`

One entry per step: goal, method, check, result.

## UI-0 — Safe start (Phase 0)

**Goal.** Start from a clean, known state. Record the baseline. Capture every page.

**Method.**
- Branch `feat/ui-revamp` from `chore/audit-reorg`.
- Commit the uncommitted Phase 5/6 work as `8fbb532` ("Add the Phase 5 audit and the chat render fix").
- Run `npm install`, `npm run check:layers`, `npm run typecheck`, `npm run lint`, `npm test`,
  `npm run build`.
- Run the app on `127.0.0.1:5199` against the fake provider (`8788`) and fake MCP (`8789`).
- Capture public pages at 1440 × 1000 and app pages after sign-up, a key, a chat and an arena run.
- Use a temporary Playwright spec. Remove it when the shots are done.

**Check.**

| Check | Result |
|---|---|
| `check:layers` | Pass, 199 files |
| `typecheck` | Pass |
| `lint` | Pass, 0 warnings, 0 errors |
| `test` | Pass, 631 tests in 65 files |
| `build` | Pass, 570 modules, 4.75 s |
| Screenshots | 20 files in `docs/assets-ui/before/` |

The app screenshot pass failed once after the chat step: the arena model checkbox was absent.
The fix was to use the fake provider's manual model list. The rerun passed in 56 s. All 20 shots
exist. The temporary spec and `test-results/` were removed before Phase 3.

**Result.** Baseline is green. Branch and commit are recorded. No product code changed.

## UI-1 — Read and audit (Phase 1)

**Goal.** Find what is messy, what is duplicated and what must keep working.

**Method.**
- Read `AGENTS.md`, `docs/PRODUCT_RULES.md`, `docs/STYLE.md`, `docs/MAP.md`, `BUGS.md` and the
  UI code in `apps/web`.
- Map every route, app view, panel, settings section and store.
- Count the CSS sizes and colors. List the duplicate settings surfaces.
- Compare the screenshots with the stated rules.

**Check.**
- `font-size` values: 23 unique pixel sizes.
- Raw hex colors: 32 unique values.
- CSS: 3 files, 7,068 lines.
- Focus rules: 4 `:focus-visible`, 4 `outline: none`.
- Reduced motion: 3 CSS blocks plus `MotionConfig`.
- `.ws-top-keys` is hidden on a wide screen (`styles/workspace.css:64`).
- `/app` is the only app path (`router.tsx:3-19`); the app view is state.
- `/settings` is public and `e2e/connectors.spec.ts:4` opens it signed out.
- `631` unit tests plus `22` e2e tests, not the `134` in the brief.

**Result.** `UI_AUDIT.md` lists the page map, nine problem areas, the feature inventory, the
component inventory and the evidence. The audit found no fake data in the current dashboard, but
it also found that no uptime data exists. The dashboard plan does not invent one.

The screenshot pass found a real bug: after a saved chat and an arena run, the dashboard still
showed "No chat yet" and "No arena run yet". `Dashboard.tsx` reads the records once on mount and
keeps that snapshot. The rebuild derives each card from live shell state.

## UI-2 — Plan (Phase 2)

**Goal.** Turn the audit into a build plan that keeps every feature and every rule.

**Method.**
- Define the route map, the app shell and one navigation.
- List eight dashboard panels. For each panel, name the real source and the empty state.
- Define the Settings sections and move the key form there.
- Define chat layout, source line, route row and details drawer.
- Define the design tokens: eight type sizes, spacing scale, colors, borders, radius, shadows and
  states.
- Name the shared components, the files to change and the files to archive.
- Name the tests and the rule IDs. Name the checks and commits for each build step.

**Check.**
- Every panel has a source in `apps/web` and an empty state.
- No panel uses a request count or an uptime that does not exist.
- No change to `packages/core`, `packages/providers` or `packages/shared`.
- Every PR rule has a place in the plan.
- The plan keeps streaming, Stop, arena, vault, super keys and sign-out.
- Light theme, narrow screens, keyboard and reduced motion are in the checks.

**Result.** `UI_PLAN.md` is ready. Phase 3 is blocked until Nabhil answers Q1–Q3:
the test count, the old `/settings` behavior and the dashboard panel list.

## UI-3 — Plan approved (2026-12-14)

**Goal.** Record the three answers before UI code changes.

**Result.** Keep 631 unit and 22 e2e tests green. `/settings` redirects to `/app/settings`; all settings need sign-in. Approve all eight dashboard panels. Phase 3 starts with the design system.

## UI-4 — Design system and tokens (Phase 3, step 0)

**Goal.** Write the one design system and add the missing tokens.

**Method.** Add `docs/UI_SYSTEM.md`. Add danger, space, type, radius and motion tokens to `styles.css`. Change `.btn--danger` to the danger tokens, because amber means a key.

**Check.** `check:layers` 199, typecheck pass, lint 0/0, 631 tests in 65 files, build 5.40 s. The 180 s shell limit cut the first build short; the separate build passed.

**Result.** The system is documented. The tokens exist. Page work starts next.

## UI-5 — Routes, shell, settings, chat and dashboard (Phase 3, steps 1–4)

**Goal.** One navigation and four clear app pages. Keys live only on Settings. Chat shows the source line. The dashboard shows eight live panels.

**Method.**
- Add `/app`, `/app/chat`, `/app/arena`, `/app/settings` and six settings sections. Redirect `/settings` and `/app?view=...` to the new paths.
- Replace the top tabs and the setup shelf with one sidebar: brand, vault state, four links, recent chats, budget and sign out.
- Add `SettingsScreen`. It reuses the key vault, super keys, roles, profile, appearance, tools, guardrails, skills, connectors, plugins and backend.
- Move the inspector into a closed-by-default details drawer.
- Rename the chat message body class so it cannot collide with the shell grid.
- Rebuild the dashboard on eight equal panels from live `threads`, `spendDays`, `keys` and the streak store.
- Keep amber for keys, cyan for the AI link, red for errors. Send and New chat use cyan. Delete uses red.

**Check.**
- `check:layers`: 200 files pass.
- Typecheck: pass.
- Lint: 0 warnings, 0 errors.
- Build: pass each time.
- `e2e/smoke.spec.ts`: pass. It adds a key on Settings, sends a chat, runs two arena models and reads the live dashboard.
- `e2e/pages.spec.ts` and `e2e/connectors.spec.ts`: 5 passed after the route change.
- Screenshots: `docs/assets-ui/after/` shows wide, light, narrow, chat, details and settings.

**Result.** The app has one shell and four pages. The dashboard updates without a reload. The chat answer is visible and keeps model, key label, tokens and price state. The separate key form works. The full e2e suite is still running; its result goes in `REPORT.md`.

## UI-6 — Verify and report (Phase 4 and 5)

**Goal.** Prove that every current feature still works and record the result.

**Method.**
- Run the full unit suite and the full Playwright suite.
- Check the app at 1440 px and 390 px in dark and light themes.
- Archive the replaced files. Run the layer check again.
- Capture the after screenshots and write `REPORT.md`.

**Check.**
- Layers: 196 files pass after four files move to `_archive`.
- Typecheck: pass.
- Lint: 0 warnings, 0 errors.
- Unit tests: 631 in 65 files pass.
- Build: pass, 7.20 s.
- Full e2e: 24 passed in 7.5 m. One test was the temporary screenshot spec. The 23 product tests all passed.
- The new `/settings` redirect test passes.
- The smoke test now checks the live dashboard after a chat and an arena run.
- Light and narrow screenshots are in `docs/assets-ui/after/`.

**Result.** The UI rebuild is complete within the approved scope. `REPORT.md` lists the known gaps: the chat route stays the place to set the base URL and no manual keyboard pass was done. No core, provider or shared file changed.

---

## Public page visual pass (2026-12-14)

**Goal.** Finish the public pages with the new type and space tokens. Keep every section and check reduced motion.

**Method.**
- Move the public header, hero, cards, principles, empty states and footer onto `--text-*`, `--space-*`, `--radius-card` and `--radius-control`.
- Keep the home sections, scroll deck and ticker. Make the deck, count-up, shield and pointer glow static when the device or app asks for less motion.
- Capture `/`, `/providers`, `/security`, `/marketplace` and `/requests` at 1440 px and 390 px, in dark and light, and the home deck with reduced motion.

**Check.**
- Move `useReducedMotionPreference` into `apps/web/src/stores/settings.ts` so `apps/web/src/lib/motion.ts` stays a pure helper.
- Typecheck and layers: pass, 196 files.
- Lint: 0 warnings, 0 errors.
- Unit tests: 631 in 65 files pass.
- Build: pass, 4.14 s.
- Full e2e: 24 passed in 6.6 m (`npm run test:e2e`).
- Viewed the public pages. The security cards fill one row at 1440 px. The narrow kicker keeps its separator. The fixed home actions clear the footer.

**Result.** The public pages now use one type and space scale without losing a section. The report no longer lists the public pass as an open item.
