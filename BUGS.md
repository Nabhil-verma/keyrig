# BUGS — Phase 5 bug check

Date: 2026-12-13
Branch: `chore/audit-reorg`
Scope: `keyrig code/`
State: report only. No product code was changed.

## How I checked

1. I read `AGENTS.md`, `docs/PRODUCT_RULES.md`, `docs/STYLE.md`, `docs/ARCHITECTURE.md`,
   `docs/DECISIONS.md`, `docs/SECURITY.md` and `docs/TEST_PLAN.md`.
2. I read the vault, key, provider, chat, agent, backend and Worker paths.
3. I ran the tests and the layer check.
4. I ran Node checks for the base URL guard and the Worker key scan.
5. I ran `npm audit --omit=dev`.

## Summary

| ID | Severity | Area | Finding |
|---|---|---|---|
| P5-01 | High | Network and CSP | The production CSP blocks seven bundled providers, GitHub, Google and remote MCP. |
| P5-02 | High | Key safety | The base URL guard accepts metadata and local addresses in two forms. |
| P5-03 | High | Key safety | The Worker key scan misses the FreeLLMAPI prefix and `client_secret` fields. |
| P5-04 | Medium | Cost and usage | A retried empty reply and a failed call lose their tokens and cost. |
| P5-05 | Medium | Accounts | Two admins can remove all owners at the same time. |
| P5-06 | Medium | Backend safety | The body limits run after the full body is read. |
| P5-07 | Medium | Hosted model | The hosted access code has no attempt limit. |
| P5-08 | Low | Offline | The service worker cache name does not change, and the test name is too broad. |
| P5-09 | Low | Browser safety | The meta CSP allows inline script. The production headers do not. |

## Findings

### P5-01 — The production CSP blocks bundled providers and two connections

**Severity:** High

**Rules:** D-21, D-08, D-24

**Evidence**

- `apps/web/public/_headers:4`, `apps/web/vercel.json:9` and `apps/web/index.html:7` allow these
  `connect-src` hosts only: `self`, `api.openai.com`, `api.anthropic.com`, `freebuff.com`,
  `models.dev`, `127.0.0.1` and `localhost`.
- The provider manifests add these hosts:
  - `packages/providers/src/manifests/builtins.ts:88` — `https://api.groq.com`
  - `builtins.ts:111` — `https://api.x.ai`
  - `builtins.ts:134` — `https://generativelanguage.googleapis.com`
  - `builtins.ts:157` — `https://api.deepseek.com`
  - `builtins.ts:180` — `https://openrouter.ai`
  - `builtins.ts:203` — `https://api.cloudflare.com`
  - `builtins.ts:228` — `https://ai-gateway.kilo.ai`
- The GitHub connection uses `https://api.github.com`:
  - `packages/core/src/identity/identity.ts:22`
  - `apps/web/src/services/oauth.ts:310`
  - `packages/core/src/agent/github.ts:221`
- The Google Identity script uses `https://accounts.google.com/gsi/client`:
  - `packages/core/src/identity/identity.ts:23`
- The production policy has `script-src 'self'`, so the Google script is blocked too.
- A remote MCP connector is allowed by `apps/web/src/services/mcp.ts:115` and
  `apps/web/src/services/connectors.test.ts:43` (`https://example.com`). The CSP allows only localhost.
- `apps/web/src/lib/csp.test.ts:14-15` checks only `https://models.dev`. It does not check the seven
  provider hosts, GitHub or Google.

**Impact**

A production build cannot call seven bundled providers. It cannot read the GitHub login or commit.
It cannot load the Google Identity script. It cannot use a remote MCP connector. The user sees a
browser CSP error or a network error. The feature list says these paths work.

**Repro**

1. Build the app.
2. Serve `dist/` on a host that sends `_headers` or `vercel.json`.
3. Add a Groq key and send a prompt. The browser blocks the request to `https://api.groq.com`.
4. Connect GitHub. The browser blocks `https://api.github.com/user`.
5. Open the Google link. The browser blocks the script from `accounts.google.com`.

I did not run this in a browser. The policy and the host list are static evidence.

**Fix**

1. Add every bundled provider host to `connect-src` in `_headers`, `vercel.json` and the meta tag.
2. Add `https://api.github.com` to `connect-src`.
3. Add `https://accounts.google.com` to `script-src` and to `connect-src` if the script needs it.
4. Add the allowed remote MCP hosts, or proxy MCP through the Worker. A wildcard `https:` weakens the policy.
5. Extend `csp.test.ts` to assert each bundled host and the two connection hosts.

### P5-02 — The base URL guard accepts metadata and local addresses in two forms

**Severity:** High

**Rules:** KS-07, PR-01

**Evidence**

`checkBaseUrl` reads the host name, then checks the metadata set and the private ranges.

- `packages/providers/src/manifests/manifest.ts:96` — `METADATA_HOSTS`
- `manifest.ts:124` — `isPrivateHost`
- `manifest.ts:148` — `checkBaseUrl`
- `manifest.ts:171` — the metadata check

I ran the function with Node. These results show the guard:

| URL | Result |
|---|---|
| `https://169.254.169.254/` | blocked |
| `https://[::ffff:169.254.169.254]/` | allowed, no warning |
| `https://metadata.google.internal./` | allowed, no warning |
| `https://localhost./` | allowed, no warning |
| `https://[::ffff:127.0.0.1]/` | allowed, no warning |

Node normalises the mapped address to `[::ffff:a9fe:a9fe]`. `isPrivateHost` sees a colon and returns
false. A trailing dot also stops the exact host match.

**Impact**

A custom base URL or a super key member can point at a cloud metadata address or a local service.
The app gives no local/private warning. The browser may block some private network requests from a
public origin. A local development origin and some browsers allow them. The guard is not complete.

A DNS name that resolves to a metadata address is also not blocked, because the browser code does not
resolve DNS. That is a residual risk, not a code fix in the browser.

**Repro**

```bash
cd "keyrig code"
node --experimental-strip-types --input-type=module -e 'import { checkBaseUrl } from "./packages/providers/src/manifests/manifest.ts"; for (const u of ["https://[::ffff:169.254.169.254]/","https://metadata.google.internal./","https://localhost./"]) console.log(u, checkBaseUrl(u));'
```

**Fix**

1. Remove a trailing dot from the host before every check.
2. Parse IPv4-mapped IPv6 addresses. Map `::ffff:a.b.c.d` to the IPv4 address before the range check.
3. Block the mapped form of `169.254.0.0/16`.
4. Add a test for each form in the table.
5. Keep the DNS residual risk in `docs/SECURITY.md`.

`packages/providers/src/tests/manifest.test.ts:180-187` tests the exact hosts only. It does not test
the mapped or trailing-dot forms.

### P5-03 — The Worker key scan misses the FreeLLMAPI prefix and `client_secret`

**Severity:** High

**Rules:** PR-01, KS-03

**Evidence**

- `packages/shared/src/redact.ts:38` has the `freellmapi-` prefix.
- `sites-preview/backend.mjs:85` starts the Worker pattern list. The list has no `freellmapi-` pattern.
- `sites-preview/backend.mjs:105` defines `SECRET_NAMES`. It has no `client_secret` or `refresh_token`.
- `packages/shared/src/publish.ts:16` has the same field list. It also has no `client_secret`.
- `packages/shared/src/redact.ts:77` has the same `SENSITIVE_KEYS` gap.

I ran the Worker functions with Node:

```text
worker freellmapi holdsKey: false
worker openai holdsKey: true
worker client_secret: null
worker key field: key
```

**Impact**

A direct POST to `/api/backend/tools` can publish a tool whose script holds a FreeLLMAPI key. The
Worker accepts the item. The browser check catches this key, but the server cannot trust the browser.

A tool or error detail with a `client_secret` field passes both scans. The value can be a real secret
if it has no known provider prefix.

**Repro**

1. Send a POST to `/api/backend/tools` with a signed-in session.
2. Put `freellmapi-` plus 30 characters in `publishedTools.definition.script`.
3. The Worker returns 201. It should return 400.
4. Put `{ "client_secret": "abc" }` in a tool definition. The Worker accepts it.

**Fix**

1. Add `freellmapi-[A-Za-z0-9_-]{20,}` to the Worker pattern list.
2. Add `client_secret`, `refresh_token`, `id_token` and `x-goog-api-key` to `SECRET_NAMES` in
   `publish.ts` and `backend.mjs`.
3. Add the same names to `SENSITIVE_KEYS` in `redact.ts`.
4. Add one test for each name and one test for the FreeLLMAPI key.
5. Keep the shared and Worker lists in step with a test, or move the list to a shared file.

### P5-04 — A retried empty reply and a failed call lose their tokens and cost

**Severity:** Medium

**Rules:** PR-03, CO-04

**Evidence**

- `packages/core/src/chat/chat.ts:190` makes the first call.
- `chat.ts:191-192` retries one empty reply.
- `chat.ts:203` estimates the cost from the last result only.
- `chat.ts:214` emits one usage event.
- `packages/core/src/chat/usage.ts:4` says the core emits one usage event after each model call.
- `packages/core/src/tests/chat.test.ts:169-187` checks `call === 2`. It does not check the tokens or
  the usage events.

**Impact**

A provider can charge for the first empty answer. The app shows only the second answer's tokens and
cost. The daily spend and the super key daily limit are too low. The same loss happens when a stream
returns usage and then fails, because the core throws before it emits the event.

**Repro**

1. Return an empty stream with usage `100 in / 1 out` on the first call.
2. Return a good stream with usage `10 in / 2 out` on the second call.
3. The answer shows `10 in / 2 out`. The first 100 tokens are missing.

**Fix**

1. Sum the usage of every attempt.
2. Emit one usage event for each HTTP call, or one event with an `attempts` list.
3. Emit the known usage before a content-filter or stream error.
4. Add a test with a first empty reply that reports usage.

### P5-05 — Two admins can remove all owners at the same time

**Severity:** Medium

**Rules:** AC-05

**Evidence**

- `sites-preview/backend.mjs:373-395` — `roleProblem` refuses a demotion when `ownerCount <= 1`.
- `backend.mjs:807-818` — `rolesRoute` reads `ownerCount`, then calls `store.setRole`.
- `backend.mjs:959` — `setRole` is a separate `UPDATE`.
- `sites-preview/backend.test.mjs:611-623` — the unit test calls `roleProblem` with one owner. It does
  not run two requests at the same time.

**Impact**

Two owner demotions can interleave. Both requests read `ownerCount = 2`, both pass the check, and both
write. The site is left with no owner. No one can change roles until a database edit.

**Repro**

1. Make two accounts owners.
2. Make a third account an admin.
3. Send two role changes at the same time: demote owner A and demote owner B.
4. Both requests return 200. The owner count is 0.

I did not run this against a live D1 database. The code shows the check and the write are separate.

**Fix**

1. Put the owner-count check and the update in one SQL statement, or one D1 batch.
2. Re-check the owner count inside the write statement.
3. Add a test with two concurrent demotions.

### P5-06 — The body limits run after the full body is read

**Severity:** Medium

**Rules:** PR-04, D-07, D-24

**Evidence**

- `sites-preview/backend.mjs:465-478` checks `content-length`, reads `request.text()`, then checks the
  text length.
- `sites-preview/worker.mjs:151-156` does the same for the hosted model.
- `sites-preview/githubRelay.mjs:81-85` does the same for the GitHub relay.
- `sites-preview/worker.mjs:128-131` reads the whole `/hosted` form, then checks 2,000 characters.

**Impact**

A chunked request can omit `content-length`. The Worker reads the whole body into memory before it
returns 413. The route limit is 20,000, 200,000 or 4,000 characters. The actual read can be much larger.
Cloudflare has its own request limit, but this code allows a body larger than its own limit.

**Repro**

1. Send a POST with `Transfer-Encoding: chunked` and no `Content-Length`.
2. Send 10 MB of JSON.
3. The route reads the body, then returns 413.

I did not send this request. The code path is clear.

**Fix**

1. Read the body stream with a byte counter.
2. Cancel the stream when the count passes the limit.
3. Or refuse a chunked body on these routes.
4. Add a test with a body larger than the limit and no `Content-Length`.

### P5-07 — The hosted access code has no attempt limit

**Severity:** Medium

**Rules:** D-14, PR-04

**Evidence**

- `sites-preview/worker.mjs:116-135` — `hostedPage` reads the form and compares the code with
  `safeEqual`.
- `worker.mjs:95-96` — the only code rule is a length of 8 or more.
- There is no delay, no failure counter and no lockout.
- The backend has sign-in limits in `backend.mjs`, but the hosted unlock does not.

**Impact**

An attacker can try access codes without a limit. A correct code gives the attacker the owner-paid
hosted model. A short code is weak against an online guess.

**Repro**

1. Send POST requests to `/hosted` with different `code` values.
2. Each request returns 401. No delay or lockout appears.

**Fix**

1. Add a per-address failure counter and a lockout, like the backend sign-in path.
2. Add a small delay after a wrong code.
3. Require a longer code, or a code with more entropy.
4. Add a test for the limit.

### P5-08 — The service worker cache name does not change, and the test name is too broad

**Severity:** Low

**Rules:** PV-01

**Evidence**

- `apps/web/public/sw.js:8` — `const CACHE = "keyrig-shell-v1";` The name is constant.
- `sw.js:39` — the fetch handler skips `/api/`.
- `sw.js:64` — every other same-origin GET response is cached, not only the four shell files.
- `apps/web/src/lib/offline.test.ts:8-13` — the test checks the API guard and the same-origin guard. It
  does not check "only the shell".

**Impact**

A new deploy does not change the cache name. Old static assets can stay in the cache. The test name
"caches only the shell" gives false confidence. The code does not cache API responses or vault data.

**Fix**

1. Put the build hash or the deploy date in the cache name.
2. Restrict the cache to the shell, or change the test and the docs to say "no API and no key data".
3. Add a test for the cache name change.

### P5-09 — The meta CSP allows inline script

**Severity:** Low

**Rules:** B3

**Evidence**

- `apps/web/index.html:7` — `script-src 'self' 'unsafe-inline'`.
- `apps/web/public/_headers:4` and `apps/web/vercel.json:9` — `script-src 'self'`.
- `apps/web/src/lib/csp.test.ts:22` checks the two production files only. It does not check the meta tag.

**Impact**

A host that ignores `_headers` and `vercel.json` uses the meta policy. Inline script is allowed there.
The app has no inline script, so the exception is not needed. The strict claim in `docs/SECURITY.md` is
not true for that host.

**Fix**

1. Remove `'unsafe-inline'` from `script-src` in the meta tag.
2. Add a test for the meta tag.
3. Keep `style-src 'unsafe-inline'` only if React style attributes need it.

## Low-risk notes

| Note | Evidence | Why it is not a main finding |
|---|---|---|
| The backend password hash uses 100,000 PBKDF2 iterations. | `sites-preview/backend.mjs:30`; `packages/core/src/keys/vault.ts:31` uses 600,000. | The 600,000 rule is for vault keys. The backend password is not a vault key. Raise it if the backend holds real accounts. |
| A tool vote does not check that the tool exists. | `sites-preview/backend.mjs` `votesRoute` calls `store.saveVote` with the given `toolId`. | The vote is a row for an unknown id. It does not change a shown count. It is a data-quality gap. |
| The stream parsers have no maximum line or answer size. | `packages/providers/src/wire/sse.ts` keeps `buffer += text`. | The provider is chosen by the user. A hostile provider can use memory. Add a cap if the threat model includes a hostile provider. |
| `ToolWarningDialog` has no focus trap and no Escape handler. | `apps/web/src/components/ToolWarningDialog.tsx` has `role="alertdialog"` and a backdrop, but no key handler. | The confirm button needs a checked box. The keyboard can leave the dialog. A UI review should confirm. |

## Checked with no finding

| Area | Result |
|---|---|
| Vault | PBKDF2-SHA256 with 600,000 iterations. AES-GCM with a new random IV. A generation counter stops a stale tab. The stored blob holds no plaintext key, label or last four characters. A wrong passphrase is a clear error. |
| Key safety | `KeyrigError.toJSON` redacts the message and every detail. The thread export and the usage bus redact. No product source writes a key to the console. No test fixture holds a real key. |
| Providers | The adapters parse OpenAI, Anthropic and Ollama streams. Only status 401 and 403 mean auth. A 429 token limit is not an overflow. Recorded traffic drives the tests. |
| Network safety | The tests inject `fetch`. No test opens a real provider connection. The browser tests use the local fake provider. No analytics or remote logging code exists. |
| Chat | Stop keeps the partial text. A tool turn is not retried. A content filter is a clear error. The empty-reply retry is the P5-04 cost gap. |
| Arena | One model failure becomes one `ArenaResult` with an error. The panel shows one error card for that model. A pool runs the models one by one. |
| Offline | The service worker skips `/api/`. It does not read the vault. The offline test checks the shell and the API guard. See P5-08 for the cache name. |
| UI | The error card shows the message and one action. The rate-limit action has a timer. The tool warning needs a checked box. The key field uses a password input. |
| Code quality | No dead source file. No `any` or `ts-ignore` in product source. No `console` in product source. Lint reports 0 warnings and 0 errors. |
| Dependencies | `npm audit --omit=dev` reports 0 vulnerabilities. |

## Checks run

| Check | Result |
|---|---|
| `npm test` | Pass. 65 files, 631 tests. |
| `npm run check:layers` | Pass. 199 files. |
| `npm run typecheck` | Pass. |
| `npm audit --omit=dev` | Pass. 0 vulnerabilities. |
| `git diff --check` | Pass. |

## Not checked

1. I did not run a production browser. The CSP findings are from the policy and the manifest list.
2. I did not run the Worker with a live D1 database. The role race and body limits are code findings.
3. I did not run the Playwright suite or a visual review.
4. I did not test a hostile provider stream with a large body.
5. I did not change code, commit, or push.

## Next

Phase 6 is the performance check. It should measure the chat render, the build chunks and the 3D scene.
Fix the High findings before a release.
