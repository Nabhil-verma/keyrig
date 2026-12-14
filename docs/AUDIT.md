# keyrig repository audit

Date: 2026-12-06
Auditor: Buffy Chan
Scope: `C:\Users\Nisha\Pictures\keyrig inc ref code`
Method: read the app tree, the git history, the HEAD docs and the root reference folders. Ran the test suite and the layer check.
Result: the web app is large and working. Typecheck and build pass. Several documents are stale. The desktop app and a set of reference-spec features are not built.

---

## 1. The workspace at a glance

The folder is not one git repository. It holds one product repository and four reference groups.

| Path | Kind | What it holds |
|---|---|---|
| `keyrig code/` | Product repo | The keyrig web app. Git branch `feat/hero-key-plate`, 43 commits, remote `github.com/nabhil-verma/keyrig`. |
| `reference code/` | Reference | `keyrig-windows-app-plan.md` and `rea-main`. REA is a third-party reverse-engineering app at version 6.5.0, MIT license. keyrig uses it for tool and error design only. |
| `UI reference/` | Reference | Four generated images, two brand-kit HTML pages and `possible new UI ideas.zip`. |
| `agetn/agent-skills-main/` | Reference | A third-party agent-skills library. It holds skills, evals, docs and host setup guides. keyrig does not import it. |
| `.agent/` and `.agents/` | Agent config | Two copies of nine rule files. They repeat the keyrig rules for agent hosts. |
| `.antigravity/` | Agent state | Antigravity chat records, extension state and relay state. The same files are deleted in the app repo worktree. |
| `.freebuff/` | Agent state | Local agent run records. |
| `AGENTS.md` | Rules | The workspace-level keyrig rules. |
| `GEMINI.md` | Rules | Global agent rules. They add research and verification rules. |
| `KEYRIG_REFERENCE_SPEC.md` | Spec | The 29 KB reference specification. It holds requirement IDs KS, PV, CO, ER, AS, MC, CX, AR, OB, TS, UX, BR and RL. |
| `keyrig-dev.log` | Log | An 89 KB saved dev-server log. A key-prefix scan found 0 matches. Do not publish it without a review. |

---

## 2. The app repository

```text
keyrig code/
├── apps/web/           The React app
├── packages/shared/    Error contract, redaction, schema, backend request
├── packages/providers/ Manifests, catalog, cost, adapters, wire
├── packages/core/      Vault, accounts, roles, chat, budget, agent, tools
├── e2e/                12 Playwright specs
├── tools/              Layer check and two local test servers
├── sites-preview/      Worker for the hosted model and the optional backend
├── docs/               Documents, including the audit and the plans.
└── .github/workflows/  One workflow: the Antigravity agent
```

Counts:

| Item | Count |
|---|---:|
| Files under `apps`, `packages`, `e2e`, `tools`, `sites-preview` | 261 |
| TypeScript and TSX files under `apps` and `packages` | 196 |
| Test files | 62 |
| Tests in the current run | 614 |
| Files checked by the layer rule | 194 |
| Files in `docs/` at HEAD | 19 |
| Files in `docs/` in the worktree | 27 |

The docs are restored. The folder holds 25 Markdown files and two reference images. The audit reads the restored copies.

---

## 3. File map

> Placement note (2026-12-07): `chatTurnHelpers.ts` now lives in `src/lib/`, and the three
> WebGL renderers now live in `src/components/scene/`. The tables below keep the names
> from the audit date.

### 3.1 Repository root

| File | Purpose |
|---|---|
| `AGENTS.md` | The contributor rules: product rules, layers, file layout, key safety, UI rules, scope, git rules and checks. |
| `README.md` | Product summary, quick start, commands, features, architecture, test notes, design system and deploy notes. It contains unresolved merge markers at lines 197 to 233. |
| `LICENSE` | MIT license. |
| `package.json` | The npm workspace root. Scripts: dev, build, preview, test, test:e2e, typecheck, check:layers, lint, format, fake-provider, fake-mcp. |
| `package-lock.json` | The locked dependency tree. |
| `tsconfig.json`, `tsconfig.base.json`, `tsconfig.check.json` | TypeScript project files. |
| `vitest.config.ts` | Vitest: Node environment; tests from packages, apps and sites-preview. |
| `playwright.config.ts` | Playwright: Chromium only, dev server on `127.0.0.1:5199`. |
| `.gitignore` | Ignores build output, `.env`, `.secrets/`, `sites-preview/public/` and local agent state. |
| `.npmrc` | npm settings. |
| `.prettierrc.json` | Format settings. |
| `.gitattributes` | Git file settings. |
| `.github/workflows/antigravity-agent.yml` | Runs the Antigravity agent from GitHub Actions. It is not a test or release workflow. |

### 3.2 `apps/web`

#### Root and build files

| File | Purpose |
|---|---|
| `package.json` | The `@keyrig/web` package. React 19, Vite 8, Framer Motion 14, three.js 0.187. |
| `vite.config.ts` | Vite build and dev server settings. |
| `index.html` | The HTML shell. It holds the CSP meta tag and loads `src/app/main.tsx`. |
| `vercel.json` | Vercel headers and SPA rewrite. |
| `.env.example` | The two public OAuth client IDs. No secret. |
| `public/_headers` | Production security headers for Netlify or Cloudflare Pages. |
| `public/_redirects` | SPA fallback rule. |
| `public/manifest.webmanifest` | PWA manifest. |
| `public/sw.js` | App-shell service worker. It does not cache `/api/` or vault data. |
| `public/theme-init.js` | Applies the saved theme before the first paint. |
| `public/brand/*.svg`, `og-card.png` | Brand marks, lockups, icon, favicon and social card. |
| `public/fonts/*.woff2` | Inter and JetBrains Mono. Bundled, not fetched. |

#### `src/app/` — the shell

| File | Purpose |
|---|---|
| `main.tsx` | Vite entry. Applies the saved theme, then mounts `Site`. |
| `Site.tsx` | Route host. Loads a page, keeps the workspace mounted and draws the scroll bar. |
| `SiteChrome.tsx` | Shared public header and footer. |
| `router.tsx` | History router: the `Route` type, `useRoute`, `navigate`, `Link`. |
| `WorkspaceScreen.tsx` | The `/app` screen. Connects route, chat, spend, settings, role and agent hooks. |

#### `src/app/workspace/` — one large part per file

| File | Purpose |
|---|---|
| `WorkspaceHeader.tsx` | Top bar: brand, view tabs, cost, sign-out. |
| `ThreadRail.tsx` | Left rail: chats, budget meter, setup links. |
| `RoutePopover.tsx` | Route popover with the profile panel. |
| `Inspector.tsx` | Right column: outbound facts, files, tool record. |
| `SignedOutStage.tsx` | Stage before sign-in. |
| `Dashboard.tsx` | Home dashboard: quick start, recent chats, keys, arena, streak, week cost. |
| `UndoDeleteBar.tsx` | Short undo bar after a chat delete. |
| `useChatRoute.ts` | Provider, model, key and base URL choice; model list. |
| `useChatThreads.ts` | Saved chats: open, new, delete, undo. |
| `useChatTurns.ts` | One answer, one agent turn, one arena run. |
| `useSpendTracking.ts` | Spend of the day from the usage bus. |
| `useUndoDelete.ts` | Timer and record for the undo bar. |
| `chatTurnHelpers.ts` | Error shape, sent-text filter, key read. |
| `chatTurnHelpers.test.ts` | Tests for the helpers. |

#### `src/pages/` — public pages

| File | Purpose |
|---|---|
| `HomePage.tsx` | Landing page: hero key, scroll scene, feature deck, call to action. |
| `ProvidersPage.tsx` | The built-in providers and their abilities. |
| `SecurityPage.tsx` | Product rules and vault rules. |
| `SettingsPage.tsx` | `/settings` shell and section list. |
| `MarketplacePage.tsx` | Published tools, publish form and install warning. |
| `RequestsPage.tsx` | Feature requests, votes, status and local copy. |
| `settings/Section.tsx` | The shared section wrapper. |
| `settings/ProfileSection.tsx` | Account, profile and shared account. |
| `settings/AppearanceSection.tsx` | Theme, motion and density. |
| `settings/ToolsSection.tsx` | Agent tool switches and risk acknowledgement. |
| `settings/KeysSection.tsx` | Key vault summary and key actions. |
| `settings/AppSection.tsx` | Auto-lock, budget, offline and app facts. |
| `settings/GuardrailsSection.tsx` | Guard prompt and daily budget. |
| `settings/SkillsSection.tsx` | Saved prompts for the `/` shortcut. |
| `settings/ConnectorsSection.tsx` | MCP servers. |
| `settings/PluginsSection.tsx` | Provider pack on/off switches. |

#### `src/components/` — panels and cards

| File | Purpose |
|---|---|
| `ApprovalDialog.tsx` | AS-01 approval card for one risky tool call. |
| `ArenaPanel.tsx` | UX-01 model arena. |
| `AuthPanel.tsx` | Sign-in, sign-up, vault export and import. |
| `BackendPanel.tsx` | D-07 shared account: sign-up, sign-in, role. |
| `ChatPanel.tsx` | Message list, provenance chips, composer, context meter. |
| `ConnectionsPanel.tsx` | Google recovery address and GitHub device link. |
| `ErrorCard.tsx` | ER-02 error card with one fix action. |
| `KeyPanel.tsx` | Key vault: add, test, replace, project label, export. |
| `ModelPicker.tsx` | Model list, reload and custom name. |
| `OutboundPanel.tsx` | What leaves the device and the spend of the day. |
| `ProfilePanel.tsx` | Provider, model, key, base URL and budget. |
| `RolesPanel.tsx` | Local role list and assignment. |
| `SceneView.tsx` | three.js renderer for a `KeyrigScene`. Loads on demand. |
| `KeyRigObject.tsx` | three.js key in the landing hero. Loads on demand. |
| `VaultScene.tsx` | three.js first-run and vault-unlock scene. Loads on demand. |
| `ScrollActions.tsx` | Two actions that appear after the hero. |
| `Shelf.tsx` | Setup drawer: keys, profile, roles. |
| `ToolStudio.tsx` | Local tool list, form, agent draft, import and test run. |
| `ToolWarningDialog.tsx` | Required warning with permissions and confirm box. |
| `ToolTrace.tsx` | Tool calls under one answer. |
| `WorkspacePanel.tsx` | Browser workspace: file list and editor. |
| `ui/BrandMark.tsx` | The 64x64 key mark. |
| `ui/BrandLockup.tsx` | Mark and wordmark. |
| `ui/Icon.tsx` | Icon set and `IconName` type. |

#### `src/stores/` — saved browser records

| File | Saves |
|---|---|
| `settings.ts` | Theme, motion, density, budget, auto-lock, guard prompt, disabled providers. Also the `useSettings` hook. |
| `toolSettings.ts` | Agent tool switches and risk acknowledgement. |
| `toolRegistry.ts` | User tools and copies of built-in tools. |
| `routeStore.ts` | One route per account: provider, model, key, base URL. |
| `connections.ts` | Recovery address, GitHub repository and commit switch. |
| `connectors.ts` | MCP servers and consent. |
| `oauthConfig.ts` | The two public OAuth client IDs. |
| `skills.ts` | Saved prompts. |
| `threads.ts` | Saved chats per account. |
| `workspace.ts` | Workspace files with the AS-02 path guard. |
| `spendStore.ts` | Spend of the last 31 UTC days and the price state. |
| `featureRequests.ts` | Local feature requests and votes. |

#### `src/services/` — calls that leave the app

| File | Purpose |
|---|---|
| `agentRun.ts` | One agent turn: model call, tool dispatch, approval, GitHub commit. |
| `mcp.ts` | MCP client over Streamable HTTP. |
| `oauth.ts` | Google ID token and GitHub device flow. |
| `backendClient.ts` | Client of the optional backend. |
| `toolSandbox.ts` | Web Worker for one tool call. No vault access. |

#### `src/lib/` — pure helpers

| File | Purpose |
|---|---|
| `autoLock.ts` | Idle and hidden-tab vault lock rules. |
| `composerTokens.ts` | CX-04 `@` and `/` parsing and context expansion. |
| `dashboard.ts` | Recent chats, arena runs and week cost. |
| `deltaBuffer.ts` | Join stream deltas into one render per frame. |
| `keyModel.ts` | The shared three.js key model. |
| `marketplace.ts` | Publish and install rules for a tool. |
| `modelOptions.ts` | Merge provider list and catalog into the picker list. |
| `motion.ts` | Shared motion variants. |
| `pendingPrompt.ts` | Hand a saved prompt from settings to the composer. |
| `receipt.ts` | Thread totals and SVG receipt. |
| `storage.ts` | Safe `localStorage` with a memory fallback. |
| `streak.ts` | Local streak record and summary. |
| `theme.ts` | Read and apply the theme. |
| `threadExport.ts` | One thread as Markdown and the download helper. |
| `trimMessages.ts` | Drop the oldest exchanges of a long chat. |
| `turnRetry.ts` | Retry mode and tool-run record of one turn. |
| `types.ts` | `UIMessage`, `ArenaResult` and `newId`. |
| `vaultScene.ts` | Pure layout and animation values for the vault scene. |

Tests sit next to these files. The build checks `csp.test.ts` and `offline.test.ts` read `index.html`, `_headers`, `vercel.json` and `sw.js`.

#### `src/styles/`

| File | Purpose |
|---|---|
| `styles.css` | Design tokens, components and public pages. |
| `home.css` | Landing layout, 3D stage and scroll scene. |
| `workspace.css` | `/app` styles. |

### 3.3 `packages/shared`

| File | Purpose |
|---|---|
| `backend.ts` | The four allowed backend fields and the one request shape. |
| `errors.ts` | Error categories, fix actions and `KeyrigError`. |
| `fetch.ts` | The bound `fetch` helper. |
| `id.ts` | Random id with a fallback. |
| `publish.ts` | Publish scan that rejects a key-like item. |
| `redact.ts` | Key redaction, deep redaction and last-four mask. |
| `schema.ts` | Versioned document and one-time migrations. |
| `storage.ts` | `StorageLike`, memory fallback and versioned read/write. |
| `tests/` | backend, publish, redact-and-errors, schema, storage. |

### 3.4 `packages/providers`

| File | Purpose |
|---|---|
| `manifests/manifest.ts` | Manifest type and base URL check. |
| `manifests/builtins.ts` | Seven manifests: OpenAI, Anthropic, Freebuff, Ollama, LM Studio, keyrig hosted, OpenAI-compatible. |
| `manifests/rules.ts` | Named rules from an intent to a wire plan. |
| `catalog/catalog.ts` | models.dev reader and cache. |
| `catalog/cost.ts` | Price to estimated cost. |
| `catalog/models.ts` | Provider model-list request. |
| `catalog/bundled-catalog.json` | Offline catalog copy. |
| `adapters/openai.ts` | OpenAI chat, stream, tools and reasoning. |
| `adapters/anthropic.ts` | Anthropic Messages. |
| `adapters/ollama.ts` | Ollama chat. |
| `wire/request.ts` | Key and URL checks, timeout and fetch error path. |
| `wire/stream.ts` | `runChat`: request, stream, usage. |
| `wire/sse.ts` | Server-sent event reader and abort. |
| `wire/types.ts` | Neutral text and image parts. |
| `wire/classify.ts` | Status and text to one error class. |
| `tests/fixtures/` | Recorded provider traffic. |
| `tests/` | catalog, classify, cost, manifest, models, rules, sse, stream. |

### 3.5 `packages/core`

| File | Purpose |
|---|---|
| `keys/vault.ts` | PBKDF2-SHA256 600,000 iterations, AES-GCM, export and import. |
| `identity/accounts.ts` | Username and password accounts on this device. |
| `identity/identity.ts` | Google recovery address and GitHub identity rules. |
| `identity/rbac.ts` | Permission keys, roles and role records. |
| `chat/chat.ts` | `sendChat`: guard prompt, budget check, usage event. |
| `chat/models.ts` | Load the model list with the selected key. |
| `chat/usage.ts` | Usage bus. |
| `chat/budget.ts` | Daily budget, 80 percent warning and 100 percent stop. |
| `chat/scene.ts` | 3D scene schema and limits. |
| `agent/agent.ts` | Agent loop, events and approval request. |
| `agent/tools.ts` | Built-in tools, risk levels, protected paths and limits. |
| `agent/prompts.ts` | System prompt and guard prompt. |
| `agent/sandbox.ts` | Tool capability guard. It refuses a vault object. |
| `agent/toolDefinition.ts` | Tool type, permissions, schema check and warning text. |
| `agent/toolCatalog.ts` | Four premade tools: text_stats, slugify, json_format, count_lines. |
| `agent/toolRegistry.ts` | User tools, copies, reset and approval record. |
| `agent/toolDraft.ts` | Draft from one description and review diff. |
| `agent/toolRunner.ts` | Worker runner, timeout and output limit. |
| `agent/github.ts` | GitHub commit and repository rules. |
| `tests/` | 17 test files for the above. |

### 3.6 `e2e/`

| File | Flow |
|---|---|
| `smoke.spec.ts` | Sign-in, key, chat and lane basics. |
| `pages.spec.ts` | Public pages, dashboard and streak. |
| `errors.spec.ts` | Auth, rate limit, server and overflow cards. |
| `accounts.spec.ts` | Two accounts on one origin. |
| `connectors.spec.ts` | MCP scan, consent and one call. |
| `offline.spec.ts` | Production preview starts offline. |
| `two-tab.spec.ts` | A stale tab cannot keep the vault. |
| `auto-lock.spec.ts` | Idle lock in a real tab. |
| `vault-scene.spec.ts` | First-run scene, reduced motion, hidden tab and skip. |
| `vault-transfer.spec.ts` | Encrypted export and import. |
| `worker-network.spec.ts` | Worker has no network path and keeps the permitted one. |
| `probe.spec.ts` | Model list probe through the workspace. |

### 3.7 `tools/`

| File | Purpose |
|---|---|
| `check-layers.mjs` | AR-01 import check. |
| `fake-provider.mjs` | Local OpenAI-compatible server on port 8788. |
| `fake-mcp.mjs` | Local MCP server on port 8789. |
| `make-og-card.mjs` | Draws the Open Graph card with no dependency. |

### 3.8 `sites-preview/`

| File | Purpose |
|---|---|
| `worker.mjs` | Static host, SPA fallback, `/hosted`, `/api/ai/v1/*`, `/api/backend/*`, `/api/github/*`. |
| `hosted.mjs` | Hosted model allowlist, clamps, quota math and session rules. |
| `hosted.test.mjs` | Tests for the hosted rules. |
| `backend.mjs` | D-07 backend: accounts, roles, tools, requests, votes and D1 schema. |
| `backend.test.mjs` | Tests for the backend routes and rules. |
| `d1.test.mjs` | D1 store tests. |
| `d1-migration.test.mjs` | Case-insensitive account migration. |
| `githubRelay.mjs` | D-24 GitHub device-flow relay: two fixed calls, no token store. |
| `githubRelay.test.mjs` | Tests for the relay paths, origin, body limits and answers. |
| `testSqliteD1.mjs` | Test-only D1 adapter. |
| `worker.mjs`, `worker.test.mjs` | Worker routing tests. |
| `manifest.json`, `manifest.test.mjs` | Deployment manifest and its test. |
| `README.md` | Deploy steps and route notes. Some notes are stale. See section 7. |
| `.env.example` | Worker variables. It is missing `HOSTED_ACCESS_CODE`. |
| `.gitignore` | Ignores the copied build output. |

### 3.9 `docs/`

All 15 docs were restored on 2026-12-06. The state column shows the current state.

| File at HEAD | State in worktree | Purpose |
|---|---|---|
| `AGENT_TOOLS.md` | Restored | Agent tools, approvals, sandbox, tool studio, marketplace and GitHub commit. |
| `ARCHITECTURE.md` | Restored | Layers, data path, error path and key path. |
| `BRAND.md` | Restored | Colors, fonts, geometry and brand rules. |
| `CONNECTIONS.md` | Restored | Google recovery email and GitHub device flow. |
| `DECISIONS.md` | Restored | D-01 to D-17, including D-07 backend and D-17 no Phase 7. |
| `GLOSSARY.md` | Restored | Product words. |
| `INSPIRED_BY.md` | Restored | Reference projects and licenses. |
| `MAP.md` | Restored | The file map. This audit extends it. |
| `PRODUCT_RULES.md` | Restored | PR-01 to PR-05. |
| `RBAC.md` | Restored | Permission keys, roles and local checks. |
| `SECURITY.md` | Restored | Data table, backend routes, enforcement and threat model. |
| `STYLE.md` | Restored | ASD-STE100 rules. |
| `TEST_PLAN.md` | Restored | Rule to test mapping and manual checks. |
| `WINDOWS_APP.md` | Restored | The Tauri desktop plan. |
| `WINDOWS_APP_PLAN.md` | Restored | The master Windows plan. |
| `assets-large/README.md` | Present | Notes on the two large images. |
| `superpowers/specs/2026-10-29-keyrig-hosted-model-design.md` | Present, modified | Hosted model design, gate and caps. |

The new plan files are in `docs/plans/`. See `docs/plans/README.md`.

---

## 4. How the app works

### 4.1 Layers

```text
apps/web  ->  packages/core  ->  packages/providers  ->  packages/shared
```

A lower layer never imports a higher layer. `tools/check-layers.mjs` checked 194 files and passed.

### 4.2 Chat turn

```text
composer
  -> useChatTurns
  -> core sendChat
  -> provider manifest rule
  -> adapter (openai / anthropic / ollama)
  -> fetch (or the hosted Worker)
  -> stream deltas
  -> usage event + cost estimate
  -> ChatPanel provenance chips
```

The core adds the guard prompt, checks the daily budget, retries one empty reply, and emits one usage event.

### 4.3 Agent turn

```text
user prompt
  -> core runAgentTurn
  -> model returns tool calls
  -> validate name, schema and protected path
  -> approval card for a risky call
  -> apps/web agentRun executes the effect
  -> workspace, scene, MCP or GitHub
  -> tool result returns to the model
  -> at most 8 steps
```

The browser has no shell tool. The workspace is a set of text files in browser storage. The GitHub commit needs three things: the profile switch, a connected account and a per-call approval.

### 4.4 Vault

```text
passphrase
  -> PBKDF2-SHA256, 600,000 iterations by default
  -> AES-GCM key
  -> one encrypted blob in browser storage
  -> decrypt in memory for one session
```

A generation counter blocks a stale tab from writing an older vault. An idle timer and a hidden-tab timer lock the vault. The vault record can bind a key to a project id. The GitHub token uses the same encrypted blob under the internal provider id.

### 4.5 Optional backend and hosted model

```text
browser
  -> /api/backend/*   accounts, roles, tools, requests, votes
  -> /api/github/*    GitHub device-flow relay, two fixed calls
  -> /api/ai/v1/*     hosted model, one access code, D1 caps
  -> static assets
```

The backend is off without a `DB` binding. It returns 503. It stores accounts, roles, published tools, requests and votes. It never stores a key, chat, prompt, cost, usage or streak. The GitHub relay needs no binding. It forwards two fixed calls and stores no token.

The hosted model needs `CF_ACCOUNT_ID`, `CF_AI_TOKEN`, `HOSTED_IP_SALT` and `HOSTED_ACCESS_CODE`. The code checks all four. The `/hosted` page exchanges the access code for a signed HttpOnly cookie. The caps are 30 requests per install, 120 per address and 500 per site each UTC day. `max_tokens` is clamped to 700.

---

## 5. What is built

The following features exist in code and have tests or direct evidence.

| Area | State | Evidence |
|---|---|---|
| Seven provider manifests | Built | `packages/providers/src/manifests/builtins.ts` |
| Streaming chat, stop, partial text | Built | `wire/stream.ts`, `ChatPanel.tsx` |
| Empty-reply retry | Built | `chat.ts`, `turnRetry.ts` |
| Error classes and fix actions | Built | `shared/errors.ts`, `wire/classify.ts` |
| Cost estimate and unknown price | Built | `catalog/cost.ts`, `receipt.ts` |
| Daily budget with 80/100 percent | Built | `core/chat/budget.ts`, `GuardrailsSection.tsx` |
| Usage bus and spend history | Built | `core/chat/usage.ts`, `spendStore.ts` |
| Encrypted vault and export/import | Built | `core/keys/vault.ts`, `accounts.ts` |
| Accounts and local RBAC | Built | `identity/accounts.ts`, `identity/rbac.ts` |
| Model arena | Built | `ArenaPanel.tsx`, `useChatTurns.ts` |
| Agent loop with 8-step limit | Built | `core/agent/agent.ts` |
| Tool approval and protected paths | Built | `ApprovalDialog.tsx`, `agent/tools.ts` |
| Browser tool sandbox | Built | `toolSandbox.ts`, `agent/sandbox.ts` |
| Local tool studio and four premade tools | Built | `ToolStudio.tsx`, `toolCatalog.ts` |
| Marketplace publish and install | Built | `MarketplacePage.tsx`, `lib/marketplace.ts` |
| MCP connectors | Built | `services/mcp.ts`, `stores/connectors.ts` |
| 3D scene and key model | Built | `SceneView.tsx`, `keyModel.ts` |
| First-run vault scene | Built | `VaultScene.tsx`, `lib/vaultScene.ts` |
| Offline shell and CSP | Built | `public/sw.js`, `public/_headers`, `vercel.json` |
| GitHub commit | Built | `agent/github.ts`, `agentRun.ts` |
| Google recovery email and GitHub device flow | Built | `services/oauth.ts`, `ConnectionsPanel.tsx` |
| Feature requests and votes | Built | `RequestsPage.tsx`, `backend.mjs` |
| Streak | Built | `lib/streak.ts`, `Dashboard.tsx` |
| Hosted model with access gate and caps | Built | `hosted.mjs`, `worker.mjs` |
| D-07 backend | Built | `backend.mjs`, `backendClient.ts` |

---

## 6. What the project rules say, and what is true

The `AGENTS.md` scope list is out of date. It can stop a contributor from touching working code.

| Claim in `AGENTS.md` | Truth | Evidence |
|---|---|---|
| No keyrig server. | There is an optional Worker backend and one hosted model route. Local mode still has no server. | `sites-preview/worker.mjs` |
| Budgets are not built. | Built: one daily device budget with a warning and a stop. | `core/chat/budget.ts` |
| MCP is not built. | Built: SSE and HTTP connector client and settings. | `services/mcp.ts` |
| Coding agent is not built. | Built: an 8-step agent loop with tools, approvals, sandbox and GitHub commit. | `core/agent/agent.ts` |
| Desktop app is not built. | True. No `apps/desktop`, Tauri or Rust. | `apps/` has only `web`. |
| Keychain is not built. | True. The web app uses the encrypted vault. | `keys/vault.ts` |
| Fallback chain is not built. | True. No provider fallback. | Search found no product path. |
| Model migration is not built. | True. `applyMigrations` is for stored documents, not models. | `shared/schema.ts` |
| Artifact canvas is not built. | True. No artifact code. | Search found no product path. |

The product rule text also needs an update. `PRODUCT_RULES.md` says "keyrig has no server in local mode", which is true, but `AGENTS.md` says "No keyrig server. All data stays on device" without the optional backend exception. D-07 records the exception.

---

## 7. Defects and documentation drift

These are the issues found at the audit date. None of them breaks the current test suite. The fix pass after A-15 records the current state.

| ID | Issue | Where | Effect |
|---|---|---|---|
| A-01 | Merge markers were present in `README.md` at lines 197 to 233. | `README.md` | The README showed conflict text. It also said 538 tests in 58 files. The run at the audit had 584 tests in 62 files. |
| A-02 | 15 docs were deleted in the worktree. | `docs/` | `README.md` and `AGENTS.md` links to MAP, ARCHITECTURE, PRODUCT_RULES, SECURITY, STYLE, GLOSSARY and TEST_PLAN failed. |
| A-03 | `AGENTS.md` says budgets, MCP and the coding agent are not built. | `AGENTS.md` | Contributors may avoid or duplicate working features. |
| A-04 | `AGENTS.md` says no keyrig server, with no D-07 exception. | `AGENTS.md` | It conflicts with D-07 and the hosted model design. |
| A-05 | `docs/MAP.md` says six built-in providers. | `docs/MAP.md` (HEAD) | The code has seven. |
| A-06 | `docs/AGENT_TOOLS.md` uses old paths: `core/src/agent.ts`, `core/src/tools.ts`, `core/src/scene.ts`. | `docs/AGENT_TOOLS.md` (HEAD) | A reader cannot find the files. The files are under `core/src/agent/` and `core/src/chat/`. |
| A-07 | `docs/BRAND.md` uses `apps/web/src/ui/`. | `docs/BRAND.md` (HEAD) | The files are in `apps/web/src/components/ui/`. |
| A-08 | `sites-preview/README.md` says the hosted route has no sign-in gate and needs three secrets. | `sites-preview/README.md` | The code has a `/hosted` access-code gate and needs four secrets. |
| A-09 | `sites-preview/.env.example` omits `HOSTED_ACCESS_CODE`. | `sites-preview/.env.example` | A deploy can fail the hosted gate setup. |
| A-10 | `sites-preview/README.md` route table omits several backend routes. | `sites-preview/README.md` | It omits `GET /requests`, `request-votes`, `request-status`, `GET /roles` and `sign-out`. |
| A-11 | The Windows plan says marketplace option M-A (static signed index). The newer owner note says M-B (live backend). | `docs/WINDOWS_APP_PLAN.md` and `reference code/keyrig-windows-app-plan.md` | Two answers for one decision. |
| A-12 | `docs/WINDOWS_APP_PLAN.md` has unchecked owner boxes and three pending decisions: WD-03, WD-06, WD-07. | `docs/WINDOWS_APP_PLAN.md` | The plan cannot start cleanly. |
| A-13 | The hosted-model design says "no accounts", then records the added access-code gate. | `docs/superpowers/specs/...md` | The document mixes the first design and the later change. It is readable but not clean. |
| A-14 | The parent `AGENTS.md` has a temporary note about large changes. | `AGENTS.md` (workspace) | It is not a rule. It is a note. It can confuse a reader. |
| A-15 | `keyrig-dev.log` is 89 KB of dev output at the workspace root. | Workspace root | It is not in the app repo. Remove it or keep it out of a share. A key scan found 0 matches. |

### Fix pass (2026-12-06)

| ID | State | Change |
|---|---|---|
| A-01 | Fixed | Removed the merge markers from `README.md`. The test section is merged. |
| A-02 | Fixed | The README now says 614 tests in 64 files. The audit and P-05 use the same count. |
| A-03 | Fixed | `AGENTS.md` now lists the built budgets, MCP, coding agent and local tools. It lists the real open work. |
| A-04 | Fixed | Both `AGENTS.md` files now describe D-07 as an optional backend. They no longer say that no server exists. |
| A-05 | Fixed | Fixed the WebGL and CSS sentence in the parent `AGENTS.md`. |
| A-06 | Fixed | `docs/AGENT_TOOLS.md` now uses the real paths under `core/src/agent/` and `core/src/chat/`. |
| A-07 | Fixed | `docs/BRAND.md` now uses `apps/web/src/components/ui/`. |
| A-08 | Fixed | `sites-preview/README.md` now records the `/hosted` gate and the four secrets. |
| A-09 | Fixed | `sites-preview/.env.example` now has `HOSTED_ACCESS_CODE`. |
| A-10 | Fixed | The backend route table now lists sign-out, the request reads, request votes, request status and the role read. |
| A-11 | Fixed | D-19 records the live backend (M-B). The Windows plan marks WD-04 as superseded. |
| A-12 | Partial | The plan now has a status and two approved boxes. WD-03, WD-06 and WD-07 still need the owner. |
| A-13 | Fixed | The hosted spec now calls the access code a gate, not an account. |
| A-14 | Fixed | Removed the temporary note from the parent `AGENTS.md`. |
| A-15 | Open | `keyrig-dev.log` is still at the workspace root. Removal needs owner approval. |

---

## 8. Plans that are not executed

The full plans are in `docs/plans/`.

| ID | Plan | State | Main gap |
|---|---|---|---|
| P-01 | Windows desktop app | Not started | No `apps/desktop`, Tauri shell, Platform Port or OS keychain. |
| P-02 | Web feature gaps from the reference spec | Partial | Provider profiles, fallback, model migration, artifact canvas, checkpoints, hooks, ignore list, pin, drop zone, memory, i18n, tracing. |
| P-03 | Backend marketplace trust and admin | Partial | Signatures and hashes, publisher recovery-email gate, moderation log, admin dashboard, bans, role variants. |
| P-04 | Release, docs and CI | Partial | Docs restored and README fixed. No test or release workflow, no signing, gitleaks, SBOM or winget. |
| P-05 | Verification backlog | Not run | Live hosted test, OAuth live test, e2e run, accessibility, DPI, performance budgets. |
| P-06 | Personalization and growth | Partial | Streak exists; rewards, UI theme packs, role-based dashboards and full backup do not. |
| P-07 | Codex account connection | Not started | Needs an OAuth token store, a Responses adapter and a browser-safe route. |
| P-08 | The keyrig super key | Implemented | The vault record, the router, the permissions, the model union, the panel and 12 tests are done. It works inside keyrig only. |

---

## 9. Checks

| Check | Command | Result |
|---|---|---|
| Unit and backend tests | `npm test` | 64 files passed, 614 tests passed, exit 0. |
| Backend origin check | `npx vitest run sites-preview/backend.test.mjs` | 39 tests passed, exit 0. |
| Layer rule | `npm run check:layers` (also inside `npm test`) | 194 files follow the layer order. |
| Typecheck | `npm run typecheck` | Exit 0. The layer check also ran. |
| Build | `npm run build` | Exit 0. 567 modules. The main three.js chunk is 742.73 kB. |
| Test count | Vitest output | 614 |
| Key scan of the dev log | `grep` for common key prefixes | 0 matches |

Not run in this audit: `npm run test:e2e`, `npm run lint`, a live Worker deploy, the OAuth flows and live calls to the new BYOK providers. See `docs/plans/05-verification-backlog.md`.

---

## 10. Limits of this audit

- I read every file name in `keyrig code`. I read the key modules in full or in part. I did not read every test body.
- I read the root reference folders at folder level. I did not read the 3,900 files of `rea-main` or all 275 Markdown files of `agent-skills-main`.
- I did not run the app in a browser. I did not take screenshots.
- I did not deploy the Worker. The hosted and backend behavior comes from code and tests, not from a live site.
- The docs in section 3.9 are restored. The audit read the restored copies.
