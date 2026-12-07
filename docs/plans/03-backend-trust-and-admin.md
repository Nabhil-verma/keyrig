# P-03: Backend trust and admin

State: partial
Date: 2026-12-06
Sources: `docs/DECISIONS.md` D-07, `docs/SECURITY.md`, `docs/WINDOWS_APP_PLAN.md` section 8, `reference code/keyrig-windows-app-plan.md` section 8
Rules: PR-01, PR-05, MC-05, MC-06, D-07

---

## 1. Goal

Make the optional backend safe to run as a public service. Add the admin tools that the plan names.

The backend is already live in code. It holds accounts, roles, published tools, feature requests and votes. It does not yet hold the trust and moderation data that the plan requires.

## 2. Current state

| Part | State | Evidence |
|---|---|---|
| Accounts | Built | `backend_accounts` table, sign-up and sign-in routes. |
| Session cookie | Built | Signed cookie `keyrig_backend`, salt required. |
| First owner | Built | `FIRST_OWNER_TOKEN` and one SQL statement. |
| Sign-in limits | Built | 5 failures for a name and 20 for an address in 15 minutes. |
| Case-insensitive names | Built | Lower-case write and lookup, non-destructive migration. |
| Roles | Built | Owner, admin, member and viewer. `GET` and `POST /api/backend/roles`. |
| Published tools | Built | Tool row and tool data row. The publish scan rejects a key-like item. |
| Feature requests | Built | List, create, status and votes. |
| Tool votes | Built | `/api/backend/votes`. |
| Install count | Not built | `backend_tools` has no count column. |
| Package signature and hash | Not built | No signature or hash field. |
| Publisher recovery email | Not built | No email column. The Google address stays on the device. |
| Moderation log | Not built | No table and no route. |
| Admin dashboard | Not built | No page. `RolesPanel.tsx` is local only. |
| Ban by name or email | Not built | No ban field and no check. |
| Role variants | Partial | Four fixed roles. The plan asks for more variation. |
| Duplicate request mark | Partial | `duplicate_of` exists in the table. The UI does not show it. |
| Skill marketplace | Not built | Only tools can be published. A skill is a local saved prompt. |
| Origin check on a mutation | Built | `isForeignOrigin` in `backend.mjs` checks every POST. Four tests. |

## 3. Security rules that do not change

1. The backend stores no key, key fragment, passphrase or header (PR-01).
2. The backend stores no chat, prompt, response or title (PR-05).
3. The backend stores no cost, usage, spend or streak (PR-05).
4. The backend stores no workspace file or tool argument (PR-05).
5. The publish scan runs in the browser and again in the Worker. A key-like item is refused, not masked.
6. A role check runs in the Worker. A client check is not enough.
7. A signed-out call to a protected route returns 401.
8. A mutation checks the `Origin` header. A foreign origin returns 403. A request with no `Origin` is a non-browser client, so the check allows it. The cookie is `SameSite=Lax`.

## 4. Work items

### 4.1 Package signature and hash

A published tool is code that a user runs. The plan requires a signature and a hash.

Work:

1. Add `signature` and `hash` to `backend_tool_data`.
2. The Worker computes a SHA-256 hash of the definition on publish.
3. The client checks the hash before an install. A mismatch refuses the install.
4. Decide the signature authority. Option A: keyrig signs with a server key. Option B: the publisher signs with a key that keyrig issued. Option C: no signature in v1, with a visible "unsigned" label.
5. If the plan keeps signatures, add a public key to the client and a verify step.
6. Show "Signed by" or "Unsigned" in the marketplace card.
7. Do not auto-install and do not auto-update a permission.

Done when: an install checks a hash, and a modified definition is refused.

Tests:

1. `MC-06 a changed definition fails the hash check`
2. `MC-06 an unsigned package shows the unsigned label` (if option C)
3. `MC-06 a signed package shows its signer`
4. `PR-01 a published package with a key is refused`

### 4.2 Publisher recovery email

The plan says a publisher must have a recovery email. The current backend has no email field.

Work:

1. Decide the source of the email. The local Google link is not proof to the server.
2. Option A: add an email to the account and verify it with a one-time code.
3. Option B: require the GitHub account and use its verified address.
4. Option C: require a recovery email in the account record, with no server check. This is weaker. Record the choice.
5. Add `email` and `email_verified` to `backend_accounts` only if the choice needs it.
6. Refuse a publish from an account with no verified email.
7. Show the reason and one fix action.

Done when: an account with no verified email cannot publish.

Tests:

1. `D-07 a publish needs a verified recovery email`
2. `D-07 a verified email allows one publish`
3. `PR-01 the email row holds no key`

### 4.3 Install count

D-07 names an install count. The table has no column.

Work:

1. Add `install_count` to `backend_tools`.
2. Add `POST /api/backend/tool-installs` with one increment for one account and one tool.
3. Show the count in the marketplace.
4. Do not count a local install when the backend is off.

Done when: two installs show a count of 2.

Tests:

1. `D-07 one install adds one to the count`
2. `D-07 a second install by the same account does not add twice`
3. `D-07 the count works with no key in the item`

### 4.4 Moderation log

D-07 names a moderation log. It does not exist.

Work:

1. Add `backend_moderation`: actor, action, item type, item id, reason, created_at.
2. Write one row for a status change, a hide, a restore and a ban.
3. Add `GET /api/backend/moderation` for an owner or an admin.
4. Show the last 100 rows in the admin page.
5. Never store a chat, a prompt or a key in the log.

Done when: an owner changes a request status and the log shows the action.

Tests:

1. `D-07 a status change writes one moderation row`
2. `D-07 a member cannot read the moderation log`
3. `PR-05 the moderation log holds no chat or key`

### 4.5 Admin dashboard

The plan asks for a dashboard, monitoring, and bans by email or username.

Work:

1. Add `/admin` as a page. It is visible only to an owner or an admin.
2. Show counts: accounts, published tools, requests, votes, sign-in failures and open reports.
3. Add a table of accounts: name, role, created date, last sign-in, state.
4. Add a table of requests: title, status, votes, duplicate mark.
5. Add a table of tools: name, publisher, version, permissions, installs, state.
6. Add one action for each row: change role, hide, restore, ban.
7. Add a local copy of the last read. The page works offline for the last data, with a clear "stale" note.

Done when: an owner sees the four tables and changes one role and one status.

Tests:

1. `D-07 an owner reads the admin counts`
2. `D-07 a member gets 403 on the admin route`
3. `D-07 a role change updates the account row`

### 4.6 Ban by name or email

Work:

1. Add `banned_at` and `ban_reason` to `backend_accounts`.
2. A banned account gets 403 on sign-in with one fix action: contact the owner.
3. A ban ends every session of that account.
4. A ban does not delete the account, the tools, the requests or the votes.
5. The owner cannot ban the last owner.

Done when: a banned account cannot sign in, and the owner can unban it.

Tests:

1. `D-07 a banned account cannot sign in`
2. `D-07 a ban ends the sessions`
3. `D-07 the last owner cannot be banned`

### 4.7 Role variants

The plan asks for more roles and more power levels. The current roles are owner, admin, member and viewer.

Work:

1. Write one permission matrix: chat, keys, route, arena, publish, moderate, roles, ban, settings.
2. Decide the roles. Suggested: owner, admin, moderator, publisher, member, viewer, guest.
3. Keep the rule that a feature checks one permission key, not a role name (AC-01).
4. Add the keys to `packages/core/src/identity/rbac.ts` and the Worker.
5. Show the matrix in `docs/RBAC.md`.

Done when: a moderator can hide a tool but cannot change a role.

Tests:

1. `AC-01 a moderator can hide a tool and cannot change a role`
2. `AC-01 a publisher can publish and cannot moderate`
3. `AC-05 the last owner keeps the owner role`

### 4.8 Skill marketplace

The plan says "tool and skill marketplace". The backend publishes tools only. A skill is a saved prompt.

Work:

1. Decide whether a skill is a package. A skill is text, so the risk is lower but the injection risk is real.
2. Add a `kind` field to a package: `tool` or `skill`.
3. A skill install adds a saved prompt. It does not run code.
4. Show the skill text before install.
5. Run the publish scan on the text.
6. Add the warning card for a skill that changes a prompt.

Done when: a user publishes a skill, a second user installs it, and the prompt appears in the `/` list.

Tests:

1. `MC-05 a skill package needs a name and a prompt`
2. `PR-01 a skill with a key is refused`
3. `AS-06 a skill cannot change a permission`

### 4.9 Same-origin check for a mutation

State: built on 2026-12-06.

`isForeignOrigin` in `backend.mjs` checks every POST: account, sign-out, tools, requests, request-status, request-votes, votes and roles. A foreign origin returns 403 with `origin_forbidden`. A request with no `Origin` header is a non-browser client, so the check allows it. The session cookie is `HttpOnly`, `Secure` and `SameSite=Lax`.

Done: a POST with a foreign origin gets 403 and writes nothing.

Tests in `sites-preview/backend.test.mjs`:

1. `D-07 a mutation checks the origin`: "detects a foreign origin and ignores a safe method"
2. `D-07 a mutation checks the origin`: "refuses a POST with a foreign origin and writes nothing"
3. `D-07 a mutation checks the origin`: "allows a POST with the same origin"
4. `D-07 a mutation checks the origin`: "allows a POST with no origin for a non-browser client"

### 4.10 Duplicate request mark

Work:

1. Show `duplicate_of` in the request row.
2. Add "Mark as duplicate" to the status form.
3. Link the duplicate to the main request.
4. Keep the votes on the main request. Do not merge them in silence.

Done when: an owner marks a request as a duplicate and the list shows the link.

Tests:

1. `D-07 a duplicate request shows the main request`
2. `D-07 a duplicate keeps its votes`
3. `D-07 a member cannot mark a duplicate`

## 5. Order of work

1. Hash check on install. It is small and protects every install. (The same-origin check on a mutation is built.)
2. Moderation log and admin dashboard. They are the base for every admin action.
3. Ban by name or email.
4. Role matrix and variants.
5. Recovery email gate. It needs a decision first.
6. Signatures. They need a key and a rotation plan.
7. Skill marketplace.
8. Install count and duplicate mark. They are small and can go earlier.

## 6. Tests and checks

1. Add each route test to `sites-preview/backend.test.mjs`.
2. Add each page test to a new `e2e/admin.spec.ts`.
3. Keep the two-account isolation test. One account must not read another account's private row.
4. Run `npm test`, `npm run check:layers` and `npm run test:e2e`.
5. Run the deploy check in workerd before a publish.

## 7. Done when

1. A published package has a hash. The install checks it.
2. Done. A mutation with a foreign origin is refused with 403.
3. The marketplace shows signed or unsigned.
4. A publisher needs a verified recovery email.
5. The owner has an admin page with accounts, tools, requests and moderation.
6. A ban works and the last owner is safe.
7. The permission matrix is in `docs/RBAC.md`.
8. PR-01 and PR-05 still hold.
