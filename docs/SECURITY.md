# Security and data

keyrig has an optional backend on freebuff. It is used only for accounts, roles, the marketplace and
feature requests. Local mode stays complete and works offline. The default is local mode.

There is no server in local mode. See PR-01 and PR-05 in [PRODUCT_RULES.md](PRODUCT_RULES.md) and D-07 in
[DECISIONS.md](DECISIONS.md).

## Where each item lives

A dash means the item does not apply.

| Data | Stays on the device | The backend can store it | The backend can never store it |
|---|---|---|---|
| Provider key | Yes, encrypted in the vault | No | Yes |
| Passphrase | Yes, never saved in clear text | No | Yes |
| GitHub token | Yes, encrypted in the vault | No | Yes; the relay forwards it and stores nothing |
| Chat message and prompt | Yes | No | Yes |
| Chat title and thread | Yes | No | Yes |
| Cost, usage and spend of the day | Yes | No | Yes |
| Streak | Yes | No | Yes |
| Tool arguments and tool output | Yes | No | Yes |
| Workspace file | Yes | No | Yes |
| Account name and role | Yes | Yes, when the user signs in | — |
| Role record | Yes, in local mode | Yes, when the user signs in | — |
| Published tool | Yes | Yes, when the user publishes the tool | — |
| Feature request and vote | Yes | Yes, when the user sends the item | — |

## What a request to the backend holds

A request holds four fields and no others:

1. `account`: the account name and the role.
2. `publishedTools`: the tools that the user publishes.
3. `featureRequests`: the requests that the user sends.
4. `votes`: the votes that the user sends.

`backendRequest` in [packages/shared/src/backend.ts](../packages/shared/src/backend.ts) builds the one
request shape. It drops every other field. It drops an allowed field too when that field holds a key-like
string. It keeps `account.password` because sign-up and sign-in need the password. It still scans the
password and drops the account when the password looks like a provider key. It masks every other secret
field.

## The backend routes

The routes answer under `/api/backend/*` on the same Worker. Without a database binding every call
returns 503, so a site can ship with the backend switched off (local mode is the default).

| Route | Method | Who | What it holds |
|---|---|---|---|
| `/api/backend/account?mode=sign-up` | POST | anyone | One account. The first account on the site is the owner. |
| `/api/backend/account?mode=sign-in` | POST | anyone | The password check and the session cookie. |
| `/api/backend/account` | GET | signed in | The account name and the role. |
| `/api/backend/tools` | GET | anyone | The published tools. |
| `/api/backend/sign-out` | POST | signed in | Ends the session cookie. The local vault is not affected. |
| `/api/backend/tools` | POST | signed in | One published tool: the name, the permissions, the definition, the tags and the version. |
| `/api/backend/requests` | GET | anyone | The feature requests with the vote count and the status. |
| `/api/backend/requests` | POST | signed in | One feature request. |
| `/api/backend/request-votes` | POST | signed in | One vote on one feature request. |
| `/api/backend/request-status` | POST | owner or admin | One request status and its reason. |
| `/api/backend/votes` | POST | signed in | One vote on one tool. |
| `/api/backend/roles` | GET | owner or admin | The account list and the role of each account. |
| `/api/backend/roles` | POST | owner or admin | One role change. |

The password row holds a PBKDF2-SHA-256 salt and hash, never the password. The backend uses 100,000
iterations because Cloudflare Workers caps production PBKDF2 at 100,000. The device vault uses 600,000
iterations in WebCrypto. The session is the signed cookie from `hosted.mjs` under the name
`keyrig_backend`.

Role changes check the last-owner rule in the same SQL statement as the write. Two owner demotions in
one moment cannot remove both owners. A tool vote must name a tool that exists.

### The GitHub relay

`/api/github/device/code` and `/api/github/device/token` forward two fixed GitHub device-flow calls
(D-24). GitHub sends no CORS headers on those endpoints, so the Worker is the only path. The relay
accepts only a POST, these two paths, four form fields and a body under 4,000 characters. A foreign
`Origin` returns 403 (D-20). It returns JSON, stores no token and writes no log. It needs no database
binding and no secret.

## Enforcement

- PR-01. No key goes to the backend, to a tool or into a published item.
- PR-01. The publish flow scans for key-like strings and rejects the item. The browser runs
  `packages/shared/src/publish.ts`; the Worker runs the same scan in `sites-preview/backend.mjs`, because a
  server cannot trust a browser. The item is refused, not masked.
- PR-01. A tool runs in a sandbox with no access to the vault. `createToolSandbox` in
  `packages/core/src/agent/sandbox.ts` refuses a capability object that carries the vault, the keys or the
  passphrase, so the app layer cannot hand a key to a tool.
- PR-05. The backend receives only the four fields above. It never receives a chat, a prompt, a key,
  cost data, usage data or a streak.
- PR-05. The streak is a device record. The backend cannot read it and does not hold it.
- PR-01. The published tool is the code that the person chose. It holds no tool input, no chat and no
  key. The publish scan refuses the whole item when it finds a key-like string.
- D-20. A backend mutation with a foreign `Origin` returns 403 with `origin_forbidden`. A request with no
  `Origin` header is a non-browser client, so the check allows it. The session cookie is `HttpOnly`,
  `Secure` and `SameSite=Lax`.
- D-24. The GitHub relay forwards two fixed calls and stores no token. The routes accept no other path
  and no other form field.

## Tests

- `packages/shared/src/tests/backend.test.ts`: PR-01 and PR-05 for a request to the backend.
- `packages/shared/src/tests/publish.test.ts`: PR-01 for the publish scan.
- `packages/core/src/tests/sandbox.test.ts`: PR-01 for the tool sandbox.
- `sites-preview/backend.test.mjs`: the allowlist, the publish scan, the accounts, the roles, the marketplace,
  the feature requests, the votes, the setup token, the sign-in limits, the same-origin check and the
  missing secret.
- `sites-preview/d1-migration.test.mjs`: the case-insensitive account-name migration, including the
  conflict case that deletes nothing.
- `sites-preview/githubRelay.test.mjs`: the two paths, the field allowlist, the origin check, the body
  limit and the JSON errors.
- `sites-preview/hosted.test.mjs`: the hosted salt requirement and the hosted session.
- `npm run check:layers`: the guards stay in `shared` and `core`, and neither imports a higher layer.

## Threat model (2026-11-04)

### What keyrig protects

- The backend from a cross-site mutation. `isForeignOrigin` refuses a POST from another origin (D-20).

- A provider key in the browser. It is encrypted with AES-GCM and a PBKDF2 key from the passphrase. The
  vault never writes plain text, a label or the last four characters (KS-02, KS-04).
- A key in any text that leaves a subsystem: errors, logs, exports, MCP replies, tool results and
  published items. The one redactor in `packages/shared/src/redact.ts` masks every known provider prefix
  (KS-03).
- The vault from a tool. A tool runs in a worker with no vault object. The worker global has no network
  path unless the tool holds the `network` permission (PR-01).
- A second tab from overwriting a newer vault. Every write checks a generation counter, and a `storage`
  event signs the other tab out (B8).
- A new deployment from the first visitor. The first account needs `FIRST_OWNER_TOKEN` (B5).
- The backend from missing configuration. It refuses every call without `BACKEND_SESSION_SALT` (B10).
- The hosted page from a forged session. It signs with `HOSTED_IP_SALT`, has no literal fallback, and
  refuses the unlock form when the salt is missing or shorter than 16 characters (B10).

### What keyrig does not protect

- A person with the browser profile and the passphrase. They can read the vault. Keyrig is not a defense
  against the device owner.
- A malicious provider. A request sends the prompt to the provider that the person chose.
- A tool with the `network` permission. That permission exists to send data, and the warning says so.
- A custom remote base URL or a remote MCP server. keyrig allows any HTTPS endpoint that the user
  configures, so a malicious endpoint can receive the prompt and key that the user sends to it. The user
  chooses the address.
- XSS in the app itself. The CSP helps, and script sources are limited to the site and
  `https://accounts.google.com`. The app has no nonce-based policy.

### Changes in this pass

- B1. The vault stores the work factor that opened it. `persist` writes that value, `changePassphrase`
  writes the build default, and an old count is upgraded at unlock. A count outside 1,000 to 2,000,000 is
  a hard error. The vault format and `VAULT_SCHEMA_VERSION` are unchanged.
- B2. The worker deletes `fetch`, `XMLHttpRequest`, `EventSource`, `WebSocket`, `WebTransport`,
  `RTCPeerConnection`, `importScripts`, nested workers, `BroadcastChannel`, the storage globals and
  `navigator.sendBeacon`. The properties are non-writable and the global is frozen. The tool body is put
  in the worker source, so the sandbox needs no `eval` or `new Function`. A real Chromium Worker test
  covers the blocked paths and the permitted network path.
- B3. `index.html` has a CSP meta tag. `vercel.json` and `public/_headers` send the production policy:
  `script-src 'self' https://accounts.google.com`, `worker-src 'self' blob:`, `object-src 'none'`,
  `frame-ancestors 'none'` and a `connect-src` that lists every bundled provider host,
  `https://models.dev`, `https://api.github.com`, `https://accounts.google.com` and localhost. The meta
  tag has no `unsafe-inline` script source. `connect-src` also has `https:` so a user-chosen HTTPS
  provider or remote MCP server can connect. `public/_redirects` keeps the SPA rule, because that file
  takes no headers.
- B4. The redactor patterns come from `PROVIDER_KEY_PREFIXES`, and every manifest names its prefixes or
  an explicit empty list.
- B5. The first owner is decided in one SQL statement. A first sign-up needs the setup token.
- B6. Sign-in allows 5 failures for a name and 20 for an address in 15 minutes, then locks for 15
  minutes. An unknown name runs the same PBKDF2 work and returns the same message.
- B7. Account names are lower-case on write and lookup. A migration moves old names when no two rows
  differ only by case. If two rows do, keyrig changes nothing and records `account_case_conflict`.
- B8. A generation counter is checked before every vault write and again right before the write, after
  encryption. Another tab's write signs this tab out. A failed account-list write removes the new vault.
- P5-05. A role change uses one SQL statement that refuses to demote the last owner.
- P5-06. Backend, hosted and GitHub relay routes read a request body as a stream and stop at the limit.
- P5-07. The hosted unlock form counts wrong codes by hashed address in `hosted_unlock` in one SQL
  statement: 10 failures in 15 minutes lock the address for 15 minutes. A correct code clears the count.
- PR-01. The tool warning and the marketplace card show `Can send data out` for the network permission.
- PV-01. The service worker caches the shell and static build assets only. A new build id changes the
  cache name. It never caches `/api/`, another same-origin path or the vault.
