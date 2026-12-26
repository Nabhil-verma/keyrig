# DOC_MAP — keyrig documents

Date: 2026-12-26
Scope: `keyrig-code/` and the parent reference folder.
Method: read each file, compare it with the code, the baseline run and the other documents.

State words:

| Word | Meaning |
|---|---|
| Current | The text matches the code or the baseline run. |
| Current with gaps | The text is useful. A named part is missing or stale. |
| Old | The text is a dated record. Do not use it as the current rule. |
| Duplicate | Another file holds the same content. |

---

## 1. Root of the repository

| File | Purpose | State | Main links |
|---|---|---|---|
| `AGENTS.md` | Contributor rules: product rules, layers, file layout, key safety, UI rules, scope and checks. | Current | `docs/PRODUCT_RULES.md`, `docs/STYLE.md`, `docs/ARCHITECTURE.md`, `docs/MAP.md` |
| `DOC_MAP.md` | This map of the documents and their state. | Current | All documents |
| `README.md` | Product summary, quick start, commands, features, architecture, tests, design system and deploy notes. | Current | All `docs/` files, `packages/*`, `apps/web` |

---

## 2. `docs/`

| File | Purpose | State | Main links |
|---|---|---|---|
| `AGENT_TOOLS.md` | Agent tools, approvals, protected paths, sandbox, tool studio, marketplace and GitHub commit. | Current | `packages/core/src/agent/`, `apps/web/src/components/ToolStudio.tsx` |
| `ARCHITECTURE.md` | Layer order, data path, error path, Worker routes and key path. | Current | `MAP.md`, `packages/*` |
| `archive/README.md` | Archive index: old path and current record for each dated file. | Current | All files in `docs/archive/` |
| `archive/AUDIT-2026-12-06.md` | Repository audit dated 2026-12-06. Holds the old file map, the defects A-01 to A-15 and the fix pass. | Old | `archive/README.md`, `plans/`, `SECURITY.md` |
| `archive/BUGS.md` | Phase 5 audit dated 2026-12-13. Holds the 9 findings and 4 notes with evidence and repro. | Old | `archive/README.md`, `SECURITY.md`, `TEST_PLAN.md` |
| `archive/REPORT.md` | UI rebuild report dated 2026-12-14. | Old | `archive/README.md`, `UI_SYSTEM.md` |
| `archive/UI_AUDIT.md` | UI audit dated 2026-12-14. | Old | `archive/README.md`, `UI_SYSTEM.md` |
| `archive/UI_PLAN.md` | UI rebuild plan dated 2026-12-14. | Old | `archive/README.md`, `UI_SYSTEM.md` |
| `archive/WORKLOG.md` | Dated work log for the audit and the UI rebuild. | Old | `archive/README.md`, `DOC_MAP.md` |
| `BRAND.md` | Brand colors, state colors, fonts, logo geometry and prohibited rules. | Current | `apps/web/src/components/ui/`, `apps/web/public/brand/` |
| `CONNECTIONS.md` | Google recovery address and GitHub device flow. | Current | `apps/web/src/services/oauth.ts`, `sites-preview/githubRelay.mjs` |
| `DECISIONS.md` | Decision records D-01 to D-24, including D-07, D-18, D-19, D-20 and D-24. | Current | `plans/`, `SECURITY.md`, `WINDOWS_APP*.md` |
| `GLOSSARY.md` | One word for one meaning. | Current | `STYLE.md` |
| `INSPIRED_BY.md` | Reference projects and their licenses. | Current | `../KEYRIG_REFERENCE_SPEC.md` |
| `MAP.md` | File map: each folder, each file and its job. | Current | `ARCHITECTURE.md`, `AGENTS.md` |
| `PRODUCT_RULES.md` | PR-01 to PR-05 and their enforcement. | Current | `SECURITY.md`, `ARCHITECTURE.md` |
| `RBAC.md` | Permission keys, roles and local role checks. | Current | `packages/core/src/identity/rbac.ts` |
| `SECURITY.md` | Data table, backend routes, enforcement and threat model. | Current | `sites-preview/`, `PRODUCT_RULES.md` |
| `STYLE.md` | ASD-STE100 writing rules for this repository. | Current | `GLOSSARY.md` |
| `TEST_PLAN.md` | Rule-to-test map plus dated manual checks for layout, contrast, routes and motion. | Current | `packages/*/src/tests/`, `e2e/` |
| `UI_SYSTEM.md` | Design tokens, spacing, type, color and component rules for all pages. | Current | `apps/web/src/styles/`, `docs/BRAND.md` |
| `archive/WINDOWS_APP.md` | Short Windows desktop plan. Status: not started. | Old | `archive/README.md`, `plans/01-windows-desktop.md`, `WINDOWS_APP_PLAN.md` |
| `WINDOWS_APP_PLAN.md` | The detailed Windows master plan. Three owner decisions are open. | Current with gaps | `archive/WINDOWS_APP.md`, `plans/01-windows-desktop.md` |

Known gaps in this folder: none for the links and the counts. `WINDOWS_APP_PLAN.md` still has three open owner decisions: WD-03, WD-06 and WD-07.

---

## 3. `docs/plans/`

| File | Purpose | State | Main links |
|---|---|---|---|
| `README.md` | Index of the nine plans and the state words. | Current | All plan files |
| `01-windows-desktop.md` | Live Windows desktop plan. Tauri 2, Platform Port, OS keychain, installer. | Current | `../WINDOWS_APP_PLAN.md` |
| `02-web-feature-gaps.md` | Web gaps from the reference spec: profiles, fallback, migration, artifacts, checkpoints, hooks, memory, i18n. | Current | `../../KEYRIG_REFERENCE_SPEC.md` |
| `03-backend-trust-and-admin.md` | Backend trust: hash, signature, publisher email, moderation, admin page, bans, role variants. | Current | `../DECISIONS.md` D-07, `../SECURITY.md` |
| `04-release-docs-ci.md` | Release, docs and CI plan. | Current | `../archive/AUDIT-2026-12-06.md`, `.github/workflows/` |
| `05-verification-backlog.md` | Checks that were not run: end-to-end, hosted model, OAuth, accessibility, performance. | Current | `../TEST_PLAN.md` |
| `06-personalization-and-growth.md` | Streak rewards, appearance packs, lite mode, backup, network activity. | Current | `../DECISIONS.md`, `../BRAND.md` |
| `07-codex-account.md` | Codex account connection plan. | Current | `../../KEYRIG_REFERENCE_SPEC.md` |
| `08-super-key.md` | The keyrig super key. State: Built. | Current | `../../packages/core/src/keys/superKey.ts` |
| `THEMES_PLAN.md` | Themes, gradients and effects. State: Built. | Current | `../../apps/web/src/styles/themes.css` |

Known gaps in this folder: none. D-18 and D-19 are applied. The counts are current.

---

## 4. Other repository documents

| File | Purpose | State | Main links |
|---|---|---|---|
| `docs/design/2026-10-29-keyrig-hosted-model-design.md` | Design record for the optional hosted model, access code and caps. | Old | `DECISIONS.md` D-14, `sites-preview/hosted.mjs` |
| `docs/assets-large/README.md` | Note for the two large design images. | Current | `docs/assets-large/*.png` |
| `packages/providers/README.md` | How to add a provider, the quirks rule and the model-name rule. | Current | `src/manifests/`, `src/adapters/` |
| `sites-preview/README.md` | Worker deploy steps, backend routes, GitHub relay and hosted model setup. | Current | `../docs/SECURITY.md`, `manifest.json` |

Known gaps in this section: none.

---

## 5. Parent folder (reference, outside the repository)

| File | Purpose | State | Main links |
|---|---|---|---|
| `AGENTS.md` | Workspace copy of the contributor rules. | Duplicate | `keyrig-code/AGENTS.md`, `GEMINI.md` |
| `GEMINI.md` | Global rules for all projects: ASD-STE100, check first, no guess. | Current | `keyrig-code/AGENTS.md` |
| `KEYRIG_REFERENCE_SPEC.md` | The reference specification. Holds rule IDs KS, PV, CO, ER, AS, MC, CX, AR, OB, TS, UX, BR and RL. | Current | `keyrig-code/docs/` |
| `_archive/logs/keyrig-dev.log` | Saved development-server log, 89 KB. | Archived | `_archive/README.md` |
| `_archive/duplicates/keyrig-windows-app-plan.md` | Early Windows master plan. | Archived | `keyrig-code/docs/WINDOWS_APP_PLAN.md` |
| `references/ui/keyrig-logo-kit/keyrig-logo/README.md` | Logo kit and brand geometry. | Current | `keyrig-code/docs/BRAND.md` |
| `references/rea-main/` | Third-party reference app, MIT license. About 3,900 files. | External | `keyrig-code/docs/INSPIRED_BY.md` |
| `references/freellmapi-main/` | Third-party reference app. | External | `references/README.md` |
| `_archive/third-party/agent-skills-main/` | Third-party agent skill library. About 275 Markdown files. | Archived | `_archive/README.md` |
| `references/ui/` | Four generated images, two brand HTML pages and one ZIP. | Reference | `keyrig-code/docs/BRAND.md` |

I did not read every file in `rea-main/` or the archived agent-skills library. They are third-party libraries.
They are not keyrig product documents. This map records them, but their content is out of scope.

---

## 6. What I learned

### What keyrig is

keyrig is a browser app for AI chats with the user's own provider keys. One key connects to many
models. The app encrypts each key in the browser. Each answer shows the model, the key label, the
token counts and the price state. Local mode needs no keyrig server.

### What is built

1. Encrypted key vault with PBKDF2-SHA256 and AES-GCM.
2. Sixteen provider records, including the super key marker and the optional hosted model.
3. Streaming chat, stop, partial text and one empty-reply retry.
4. Cost estimate, usage bus, daily budget, spend history and super key limits.
5. Model arena.
6. Accounts, local RBAC and the optional shared backend.
7. Agent loop, approvals, protected paths, tool sandbox, local tools and MCP connectors.
8. GitHub commit and the two account links.
9. 3D key, vault scene and scene renderer.
10. Offline app shell, CSP and security headers.
11. 788 tests in 81 files. All pass.

### What is not built

1. Windows desktop app and OS keychain.
2. Provider fallback chain.
3. Model migration table.
4. Artifact canvas.
5. Provider profiles, checkpoints, hooks, ignore list, pin, drop zone, memory and i18n.
6. Backend signatures, publisher email gate, moderation log, admin page and bans.
7. CI, secret scan, release pipeline, installer and signing.
8. Live checks of the hosted model, Google, GitHub and the new providers.

### Decisions that shape the work

1. D-01: web first.
2. D-07: the optional backend holds accounts, roles, published tools, feature requests and votes.
3. D-14: one optional hosted model route runs on the Worker.
4. D-18: the Windows shell uses Tauri 2. The OS keychain is a later phase.
5. D-19: the marketplace uses the live backend.
6. D-20: a mutation checks its origin.
7. D-23: the super key works inside keyrig only.
8. D-24: the Worker relays two fixed GitHub device-flow calls.
