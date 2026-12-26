# P-05: Verification backlog

State: not run
Date: 2026-12-06
Sources: `docs/TEST_PLAN.md`, hosted design, `docs/WINDOWS_APP_PLAN.md` section 15
Rules: TS-01 to TS-04, PV-01, PR-01 to PR-05

---

## 1. What this audit ran (dated baseline, 2026-12-06)

| Check | Result |
|---|---|
| `npm test` (2026-12-06 baseline) | 65 files, 631 tests, exit 0. |
| Backend origin check | `sites-preview/backend.test.mjs`: 39 tests pass. |
| `npm run check:layers` | 199 files pass. |
| `npm run typecheck` | Exit 0. |
| `npm run build` | Exit 0. 567 modules. |
| Key scan of `_archive/logs/keyrig-dev.log` | 0 matches. |

## 2. What this audit did not run

| Check | Why it matters | Command or method |
|---|---|---|
| `npm run lint` | A lint error can hide a real bug. | `npm run lint` |
| `npm run test:e2e` | The browser flows are not covered by unit tests. | Start the fake provider, then `npm run test:e2e`. |
| Hosted model live call | The route calls a real Cloudflare API. | Deploy a preview, unlock `/hosted`, send one prompt. |
| Hosted caps | A cap bug can spend money. | Set a small cap, send until 429, check `Retry-After`. |
| Google link | The browser flow needs a real client id. | Use a test client id, sign in, check the address. |
| GitHub device flow | The device flow needs a real client id. | Connect a test account, read one repository. |
| Accessibility | The app has no recorded audit. | Keyboard, Narrator, NVDA and contrast. |
| DPI | Windows scaling can break the layout. | 100, 125, 150 and 200 percent. |
| Performance | The budgets are not measured. | Cold start, idle memory, first token, arena with 4 models. |
| Offline start | It has an e2e spec, but the spec did not run here. | `e2e/offline.spec.ts` on a production preview. |
| Worker in workerd | A Node test does not prove Workers compatibility. | `wrangler dev` with the local bindings. |
| Two-account isolation | The unit tests cover the store. A live Worker can differ. | Two accounts, one private row each. |
| New BYOK providers | Each new endpoint and its CORS rule needs a real key. | Add a test key for each provider. Send one prompt and read the model list. |
| FreeLLMAPI | The local server and its CORS rule are not tested with a real install. | Start FreeLLMAPI, add the keyrig origin to DASHBOARD_ORIGINS, then send one prompt with `auto`. |

## 3. Unit and build checks

Run in this order:

1. `npm run typecheck`
2. `npm test`
3. `npm run check:layers`
4. `npm run build`
5. `npm run lint`

Pass rule: each command exits 0. Record the output in the pull request.

If a check fails, fix the cause. Do not skip the check. Do not weaken a test.

## 4. Browser end-to-end checks

1. Start the fake provider: `npm run fake-provider`.
2. Start the fake MCP server: `npm run fake-mcp`.
3. Run `npm run test:e2e`.
4. Open the Playwright report.

Pass rule: all 12 specs pass.

The specs cover:

1. Sign-in and the vault.
2. Public pages and the dashboard.
3. Error cards.
4. Two accounts.
5. MCP consent and one call.
6. Offline start.
7. Two tabs.
8. Auto-lock.
9. Vault scene.
10. Vault transfer.
11. Worker network.
12. Model list probe.

## 5. Hosted model live check

Do not put a secret in the chat, the repository or a log. Put each value in the Sites secret store or a local file that stays out of git.

Steps:

1. Build the app.
2. Copy the build into `sites-preview/public`.
3. Remove `_redirects` from the copied folder.
4. Deploy the preview environment.
5. Open `/hosted`. Enter the access code.
6. Open `/app`. Pick keyrig hosted.
7. Send one short prompt.
8. Check: the answer streams, the model is one of the three, the price state is known or unknown, and no token appears in the response.
9. Set the install cap to 2 in a test deployment.
10. Send a third prompt. Check for 429 and `Retry-After`.
11. Remove the `DB` binding in a test deployment. Check for 503, not an uncapped call.
12. Send an unknown model id. Check for a refusal.
13. Send 41 messages. Check for 413.

Pass rule: each step behaves as written. No key or token appears in the browser, the response or the logs.

## 6. OAuth live checks

### Google recovery address

1. Set `VITE_GOOGLE_CLIENT_ID` in a local `.env`.
2. Start the app.
3. Open Profile, then Connections.
4. Sign in with a Gmail test account.
5. Check: the address is stored, the issuer and audience are checked, the expiry is checked, and the address is a Gmail address.
6. Check: the Google link does not sign in to keyrig.

### GitHub device flow

1. Set `VITE_GITHUB_CLIENT_ID`.
2. Open Profile, then Connections.
3. Press Connect GitHub.
4. Open `https://github.com/login/device` and enter the code.
5. Check: the token goes into the vault under `github`.
6. Check: the token never goes to a provider.
7. Make one commit to a test repository with the profile switch on and one approval.
8. Check: the commit is a child of the branch head.
9. Disconnect. Check: the token leaves the vault.

Pass rule: each step works. The test account uses a separate repository.

## 7. Accessibility checks

1. Use only the keyboard on `/`, `/providers`, `/security`, `/settings`, `/marketplace`, `/requests` and `/app`.
2. Check the focus order and the focus ring on each page.
3. Check the composer, the send button, the stop button and the model picker.
4. Check the approval card with Narrator and NVDA.
5. Check the light and dark contrast of each token.
6. Check a 200 percent zoom.
7. Check a 320 px width.
8. Check `prefers-reduced-motion` on the landing page and the vault scene.

Pass rule: no blocker. Each finding has a fix and a test where possible.

## 8. Windows checks

These checks need the desktop app (P-01).

1. Clean install on Windows 11.
2. Install on Windows 10 22H2.
3. Start with WebView2 absent. The installer installs it.
4. Start at 100, 125, 150 and 200 percent.
5. Tray, hotkey and Quick Ask.
6. Local model finder with Ollama.
7. Folder grant and a write outside the grant.
8. Deep link and a reload.
9. Offline start.
10. Uninstall, with and without data removal.
11. A second Windows account cannot read the key entry.

Pass rule: each step works. Record the result in `apps/desktop/README.md`.

## 9. Performance checks

| Metric | Target |
|---|---|
| Cold start to a usable window | Less than 1.5 s (desktop). |
| Idle memory with only the tray | Less than 80 MB. |
| Idle CPU | Less than 1 percent. |
| Quick Ask open | Less than 300 ms. |
| First token to the UI | Less than 50 ms after the provider sends it. |
| Arena with 4 models | No dropped frames. |
| Landing page with 3D | 60 FPS on integrated graphics, or the scene turns off. |

Method: use the browser performance panel for the web app and a Windows performance counter for the desktop app. Record the machine, the build and the result.

## 10. Worker checks

Before a preview deploy:

1. Run the Worker in `wrangler dev` with the local D1 binding.
2. Check the static files and the SPA fallback.
3. Check `/api/ai/v1/models` with and without the cookie.
4. Check `/api/backend/tools` with and without the DB binding.
5. Check a signed-out 401.
6. Check a foreign-origin 403 on a mutation. The unit check passes. Repeat it on the deployed origin.
7. Create two accounts. Check that each sees only its own row.
8. Complete a sign-in, a session read and a sign-out.
9. Check the cookie flags: HttpOnly, SameSite=Lax, Secure on the deployed origin.

Pass rule: each check behaves as written. A successful upload alone is not proof.

## 11. Record the result

Add one section to `docs/TEST_PLAN.md` for each run:

1. Date.
2. Build or commit.
3. Command.
4. Result.
5. Any failure and its fix.

Do not write "done" when a check fails. Report the failure and the fix.
