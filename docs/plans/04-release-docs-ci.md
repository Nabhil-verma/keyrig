# P-04: Release, docs and CI

State: partial
Date: 2026-12-06
Sources: `KEYRIG_REFERENCE_SPEC.md` section 3.13, `docs/WINDOWS_APP_PLAN.md` sections 21 and 22, `docs/TEST_PLAN.md`
Rules: RL-01, RL-02, RL-03, RL-04, AR-03

---

## 1. Goal

Make the repository clean, reproducible and shippable.

The app works. The repository is not ready for a release. The docs are restored and the README is fixed. There is no test workflow, no release workflow, no secret scan and no signing.

## 2. Current state

| Item | State | Evidence |
|---|---|---|
| Test workflow in CI | Not built | `.github/workflows/` holds only the Antigravity agent. |
| Release workflow | Not built | No build, sign or publish job. |
| Secret scan | Not built | No gitleaks config or workflow. |
| Dependency audit | Not built | No scheduled audit. |
| SBOM | Not built | No SBOM step. |
| Windows installer | Not built | No `apps/desktop`. See P-01. |
| Code signing | Not built | No certificate and no signing step. |
| Update channel | Not built | No updater and no channel. |
| Winget manifest | Not built | No manifest. |
| Docs | Restored | All 15 docs are back. The drift is fixed. |
| README | Fixed | The merge markers are gone. The test count is current. |
| Windows docs | Not built | `DESKTOP.md`, `PLATFORM_PORT.md`, `SECURITY_DESKTOP.md`, `SANDBOX.md`, `MARKETPLACE.md` and `RELEASE.md` do not exist. |

## 3. Docs restored

All 15 files were restored from git HEAD on 2026-12-06. The table records the update that each one needed. The update is done unless the row says otherwise.

| Doc | Update |
|---|---|
| `docs/MAP.md` | Update the provider count. Add the new `plans/` folder. |
| `docs/ARCHITECTURE.md` | Add the optional Worker backend and the hosted model. |
| `docs/PRODUCT_RULES.md` | Add the D-07 exception. |
| `docs/SECURITY.md` | Check the route table against `sites-preview/backend.mjs`. |
| `docs/STYLE.md` | No change. |
| `docs/GLOSSARY.md` | Add `artifact canvas`, `profile`, `checkpoint`, `moderation log` only when the feature exists. |
| `docs/TEST_PLAN.md` | Update the count and the new tests. |
| `docs/RBAC.md` | Update the roles after P-03.7. |
| `docs/CONNECTIONS.md` | No change. |
| `docs/AGENT_TOOLS.md` | Fix the old file paths. Add the local tool system and the marketplace status. |
| `docs/BRAND.md` | Fix `apps/web/src/ui/` to `apps/web/src/components/ui/`. |
| `docs/INSPIRED_BY.md` | No change. |
| `docs/DECISIONS.md` | Add D-18 for the desktop shell. Record the marketplace answer (M-B in D-19) and the new providers (D-21). |
| `docs/archive/WINDOWS_APP.md` | Archived. The live plan is `docs/plans/01-windows-desktop.md`. |
| `docs/WINDOWS_APP_PLAN.md` | Keep as the master plan. The owner checklist is partly marked. Three decisions are still open. |

## 4. Docs to write

| Doc | Purpose | Needed by |
|---|---|---|
| `docs/DESKTOP.md` | Desktop architecture and build steps. | P-01 Phase 1 |
| `docs/PLATFORM_PORT.md` | Port interface and adapter rules. | P-01 Phase 1 |
| `docs/SECURITY_DESKTOP.md` | Desktop threat model and release gates. | P-01 Phase 2 |
| `docs/SANDBOX.md` | S-1 rules and the allow and deny lists. | P-01 Phase 5 |
| `docs/MARKETPLACE.md` | Package format, signature, hash and permissions. | P-03 |
| `docs/RELEASE.md` | Signing, channels, rollback and winget. | P-04.7 |

## 5. Repository hygiene

Fix these items from `docs/archive/AUDIT-2026-12-06.md` section 7 before a release.

1. (Done) Remove the merge markers from `README.md`. Keep one test paragraph. State the dated baseline: 631 tests in 65 files.
2. (Done) Restore and update the docs.
3. (Done) Update `AGENTS.md`:
   - Remove budgets, MCP and the coding agent from the "not built" list.
   - Keep desktop, keychain, fallback chain, model migration and artifact canvas.
   - Add the D-07 exception to the server rule.
   - Add the desktop layer rule when P-01 starts.
4. Update `sites-preview/README.md`:
   - The hosted route has a `/hosted` access-code gate.
   - It needs four values: `CF_ACCOUNT_ID`, `CF_AI_TOKEN`, `HOSTED_IP_SALT` and `HOSTED_ACCESS_CODE`.
   - Add the missing backend routes to the table.
5. Add `HOSTED_ACCESS_CODE` to `sites-preview/.env.example`.
6. Record one marketplace answer: M-A or M-B.
7. Mark WD-03, WD-06 and WD-07 in the Windows plan.
8. Remove or ignore `keyrig-dev.log`. A key scan found 0 matches, but it is not product data.

## 6. CI workflow

Add `.github/workflows/ci.yml`.

Steps:

1. Checkout.
2. Set up Node 22.
3. `npm ci`.
4. `npm run typecheck`.
5. `npm test`.
6. `npm run build`.
7. `npm run test:e2e` with the fake provider. Start the provider first.
8. Upload the Playwright report on a failure.

Rules:

1. Pin each action to a commit SHA. The Antigravity workflow already does this.
2. Cache npm with the lockfile.
3. A failing job blocks a merge.
4. No secret is needed for the unit tests. The e2e tests use the fake provider.

Done when: a pull request runs all six checks and shows one status.

## 7. Secret and dependency checks

1. Add `.gitleaks.toml` with the key prefixes from the provider manifests.
2. Add a `secret-scan` job. It scans the full history.
3. Add `npm audit --omit=dev` on a schedule. Do not fail a pull request on a dev-only advisory without a review.
4. Add a license check. The project is MIT. The reference projects are Apache-2.0 and MIT. Do not copy their code.
5. Add a check that no `.env`, `.secrets/` or key-like fixture is tracked.

Done when: a fake key in a test commit fails the secret scan.

## 8. Release pipeline

```text
pull request
  -> CI: typecheck, test, build, e2e
  -> Windows build (x64, then ARM64)
  -> sign
  -> SBOM and hashes
  -> beta channel
  -> stable channel
  -> winget
```

Rules:

1. Sign every public build (WD-07, RL-01).
2. Keep the last version. A failed start offers "go back".
3. Show release notes in the app. Let the user choose when to restart.
4. Send only the app version and the OS version on an update check. Let the user turn the check off.
5. Build an SBOM and save it with the release.
6. Publish a winget manifest after the first stable release.
7. Do not upload source maps, `.env` files, secrets or the dev log.

Done when: a clean Windows 11 machine installs a signed build, updates to the next version and rolls back.

## 9. Release gates

Run these before each public release:

1. `npm test` passes.
2. `npm run check:layers` passes.
3. `npm run typecheck` passes.
4. `npm run build` passes.
5. `npm run test:e2e` passes.
6. `npm audit` has no open high or critical item without a written reason.
7. The secret scan finds no key.
8. A manual search of the data folder finds no key text.
9. The Windows manual checklist passes.
10. The SBOM and the hashes are saved.

## 10. Done when

1. The docs are restored and current.
2. The README has no merge markers.
3. The AGENTS scope list is true.
4. CI runs on each pull request.
5. The secret scan runs.
6. A signed Windows build ships.
7. The update channel works and can roll back.
