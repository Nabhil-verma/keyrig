# Decisions

The owner answered the open questions in section 7 of the reference spec on 2026-10-17.

| Number | Question | Decision |
|---|---|---|
| D-01 | First platform | Web and desktop. The web app comes first. Keys use WebCrypto (KS-02). The desktop keychain comes later (KS-01). |
| D-02 | v1 scope | Chat, arena and artifacts. The coding agent comes in Phase 3. |
| D-03 | Day-one providers | OpenAI-compatible, Anthropic and Ollama. |
| D-04 | Server | No server. All data stays on the device. Corrected 2026-10-29: one optional hosted model runs on keyrig's Worker at `/api/ai/v1`. It runs only when the visitor picks it, and every other provider is still called from the browser (D-14). **Amended by D-07 and D-24.** |
| D-05 | License | MIT. |
| D-06 | Teams | No. keyrig is for one user at a time. **Superseded by D-07 for accounts and roles.** |

## Consequences

- KS-02 is the first key rule to build. KS-01 is a later item for the desktop app.
- PR-01 held while the repository had no server code. It changed on 2026-10-29: the Worker holds one route for the optional hosted model. The rule now reads: no keyrig server receives a key, and no keyrig server sees a prompt unless the visitor picks the hosted model.
- The catalog cache lives in the browser. The app must start with the cache when the network is off (PV-01).
- Recorded-traffic tests replace real keys in CI (TS-01).

## Phase 3 decisions (2026-11-01)

| Number | Question | Decision |
|---|---|---|
| D-16 | Sign-in | A username and a password still make the account. Google adds a Gmail recovery address only. GitHub adds a commit account. Neither link signs in to keyrig. |
| D-08 | OAuth without a server | Google Identity Services with a public client id. The GitHub device flow runs through the Worker relay, because GitHub sends no CORS headers (D-24). A browser holds no client secret. |
| D-09 | Agent tools | The tools work on a workspace in the browser. There is no shell tool, because a browser cannot start a process. The limits are in `packages/core/src/agent/tools.ts`. |
| D-10 | 3D modelling | The model sends scene data. keyrig renders it with three.js. The model does not edit geometry in a viewport. |
| D-11 | AI commit | A commit needs the profile switch, a connected account and a per-call approval. A delete and a commit never use auto approval. |

## D-07 (2026-11-04)

keyrig gets an optional backend on freebuff. Accounts, roles, marketplace, and feature requests need it.
Local mode stays complete. The default is local mode.

D-07 replaces D-04 and D-06 for these four features only. It does not change the key path, the hosted
model or the local records.

### What the backend can store

The backend stores one row for each item in this table. Each row belongs to one account.

| Item | The fields that the backend can store |
|---|---|
| Account | The account name, the password salt and hash, the creation date and the last sign-in date. |
| Role | The account name, the role id and the date of the change. |
| Published tool | The name, the description, the permissions, the version, the author, the tags, the tool definition and the install count. |
| Feature request | The title, the description, the category, the status, the status reason, the vote count and the duplicate mark. |
| Vote | The account name, the item id and the date. |
| Moderation log | The actor, the action, the item id and the date. |

The password row holds only a PBKDF2-SHA-256 salt and hash. The backend never stores the password.

### What the backend can never store

- A provider key, a key fragment, a passphrase or a request header.
- A chat, a prompt, a response or a chat title.
- A cost, a usage record, a spend total or a streak.
- A workspace file or a tool argument.
- A local path or a file name from the device.
- A telemetry event of any kind (PR-05).

The request allowlist in [packages/shared/src/backend.ts](../packages/shared/src/backend.ts) keeps four
fields: `account`, `publishedTools`, `featureRequests` and `votes`. The Worker refuses any other field and
any key-like value in [sites-preview/backend.mjs](../sites-preview/backend.mjs).

### Consequences

- An offline start still works. Local mode opens the vault and the saved catalog with no network.
- Recorded-traffic tests still replace real keys (TS-01). The backend changes no test fixture.
- The backend gets only the four fields in [SECURITY.md](SECURITY.md). No chat, prompt, key, cost,
  usage or streak data goes to it (PR-05).
- The key path does not change. No key reaches the backend, a tool or a published item (PR-01).
- The routes live at `/api/backend/*` on the same Worker. They refuse every call with a 503 when the
  site has no database binding, so local mode and the hosted model do not depend on them.
- The backend is optional. An account, a tool and a feature request also work as a local record. A person
  who never signs in to the backend sees the full product.

### The store of each item

| Item | Local mode | Backend mode |
|---|---|---|
| Account and role | Browser storage | The account row and the role row |
| Tool | Browser storage | The published tool rows and the local copy |
| Feature request | Browser storage | The request rows and the local copy |
| Vote | Browser storage | The vote rows and the local copy |

See [SECURITY.md](SECURITY.md) for the route list and the enforcement notes.

## D-17 Phase 7 is removed (2026-11-04)

The owner removed Phase 7 from the brief. keyrig does not build the Feature Scout, the `/scout` route
or the ranked backlog, and no building starts without an approval in any case. Phase 6 is the last
phase of this brief. There is no route, no store and no test for Phase 7.

## D-18 The desktop shell (2026-12-06)

The Windows desktop app uses Tauri 2. The shell is thin. It loads `apps/web` through the Platform Port.
The OS keychain (KS-01) is a later phase. The app is not built. The open decisions are WD-03, WD-06 and
WD-07.

The older Windows plan called this decision D-07. D-07 is the optional backend. Use D-18 for the desktop
shell.

## D-19 The marketplace uses the live backend (2026-12-06)

The marketplace uses the live D-07 backend (option M-B). The older Windows plan chose a static signed
index (M-A). The owner note and D-07 replace that choice. A package still needs a hash. Signatures and the
publisher recovery-email gate are open work in [plans/03-backend-trust-and-admin.md](plans/03-backend-trust-and-admin.md).

## D-20 A mutation checks its origin (2026-12-06)

The backend refuses a POST from a foreign `Origin` with 403. A request with no `Origin` header is a
non-browser client, so the check allows it. The session cookie uses `HttpOnly`, `Secure` and `SameSite=Lax`.
The check is `isForeignOrigin` in `sites-preview/backend.mjs`.

## D-21 Seven more BYOK providers (2026-12-06)

keyrig adds Groq, Grok (xAI), Google AI Studio, DeepSeek, OpenRouter, Cloudflare Workers AI
and Kilo Gateway as API-key providers. All seven use the OpenAI chat adapter. Cloudflare
Workers AI reads its account ID from the key record.

Codex account sign-in is not built. It needs an OAuth token store, a token refresh path and
a Responses adapter. The Codex CLI uses a local proxy, not a public browser endpoint. See
[plans/07-codex-account.md](plans/07-codex-account.md).

## D-22 FreeLLMAPI and the super key (2026-12-06)

FreeLLMAPI is a local provider. The user runs it, then adds its unified key and base URL in
keyrig. keyrig does not bundle the FreeLLMAPI server. The browser calls the local server, so
the server must allow the keyrig origin in `DASHBOARD_ORIGINS`.

The keyrig super key is a separate plan. It groups keys that are already in the vault. The
browser routes each request and keeps every key on the device. It is not an OpenAI-compatible
endpoint for other apps. See [plans/08-super-key.md](plans/08-super-key.md).

## D-23 The super key works inside keyrig only (2026-12-06)

The owner chose the inside-only form. A super key is a vault record with the provider id
`keyrig-pool`. The browser routes each request to a member key. It sets provider, model, tool,
image, daily cost, daily request, expiry and role limits. The core checks every limit again.

There is no local OpenAI-compatible endpoint and no second server. A future endpoint needs a new
decision and owner approval. The record holds no secret. The member keys remain in their own
encrypted records.

## D-24 The Worker relays the GitHub device flow (2026-12-06)

GitHub sends no CORS headers on `github.com/login/device/code` and
`github.com/login/oauth/access_token`. A browser cannot read their answers. The device flow cannot run
from the page alone.

The Worker now holds two fixed relay routes: `/api/github/device/code` and
`/api/github/device/token`. Each route forwards one POST to GitHub and returns the JSON. The relay
accepts only these two paths, a POST, four form fields and a body under 4,000 characters. A foreign
`Origin` returns 403 (D-20). It returns JSON, stores no token and writes no log. It needs no database
binding and no secret.

The connection works only on the Worker host. Local mode has no relay, so it has no GitHub link. The
browser still holds no client secret. The owner approved this change on 2026-12-06.

## D-25 Themes change colour and motion only (2026-12-17)

keyrig has nine themes. Obsidian is the default and Legacy keeps the first look. A theme changes
colour and motion only. Layout, spacing and type stay the same. Amber stays the key and cyan stays
the AI link in every theme: a theme changes their hue, not their role. Tokens live in
`apps/web/src/styles/themes.css`.

The saved palette and mode apply on `<html>` from `public/theme-init.js` before React starts, so a
reload does not flash. A user theme or Mode change uses a 520 ms circular View Transitions reveal
from the click point, or from the card centre for a keyboard action. Reduced motion and browsers
without View Transitions apply the change at once. Scene materials and the grid read theme tokens and
update in place. They do not create a second scene.
