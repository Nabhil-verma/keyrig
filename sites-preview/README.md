# Freebuff Sites preview

This folder holds the Worker and the manifest for the Freebuff Sites preview deployment. It is separate
from the `_redirects` and `vercel.json` files, which are for Netlify, Cloudflare Pages and Vercel.

- Site ID: `467484fa-b543-40d5-a8b2-c8f22de38484`
- Preview URL: https://site-d42658630e06403587a2e4d596c4d19b.freebuff.page

## Deploy the preview

1. Build the app from the repository root.

   ```bash
   npm run build
   ```

2. Copy the build into this folder. The Sites deploy tool reads the assets from inside the manifest
   folder, so the copy is necessary.

   ```bash
   cd apps/web
   cp -r dist "../../sites-preview/public"
   ```

3. Deploy `sites-preview/manifest.json` with the preview environment. The deploy tool rejects the
   `_redirects` file in the asset folder, so remove it from `public` before the deploy.

   ```bash
   rm sites-preview/public/_redirects
   ```

4. Publish the preview environment.

`public/` is build output. It stays out of version control.

## What the Worker does

`worker.mjs` serves a file when the path matches one. For every other GET path without a file
extension it returns `index.html` with status 200. That makes `/providers`, `/security` and `/app` work
on a direct visit. A missing asset keeps its 404.

`manifest.json` lists every local module that the Worker imports: `worker.mjs`, `hosted.mjs`,
`backend.mjs`, `githubRelay.mjs` and `body.mjs`. `sites-preview/manifest.test.mjs` fails when an import
is missing from that list.

## Attach the database

The backend stays off until the site has a D1 database bound to the Worker as `DB`.

1. Create a D1 database for this site.
2. Bind the database to the Worker with the variable name `DB`.
3. Deploy the Worker with the binding.
4. Check the attachment:

   ```bash
   curl -i https://<site>/api/backend/tools
   ```

   `503` with `no_database` means the binding is missing. `200` with `{"tools":[]}` means the store is
   attached and the schema is ready.

## The optional backend

`/api/backend/*` holds accounts, roles, the marketplace, feature requests and bug reports (D-07). It is off until the
site has a `DB` binding: without one every call returns 503, so local mode and the hosted model do not
depend on it.

| Route | Method | Who | What |
|---|---|---|---|
| `/api/backend/account` | GET | signed in | The account name and the role. |
| `/api/backend/account?mode=sign-up` | POST | anyone | Create the account. The first account on the site is the owner. |
| `/api/backend/account?mode=sign-in` | POST | anyone | Check the password and set the session cookie. |
| `/api/backend/sign-out` | POST | signed in | End the session cookie. The local vault is not affected. |
| `/api/backend/tools` | GET | anyone | The published tools. |
| `/api/backend/tools` | POST | signed in | Publish one tool. A key-like string refuses the item (PR-01). |
| `/api/backend/requests` | GET | anyone | The feature requests with the vote count and the status. |
| `/api/backend/requests` | POST | signed in | One feature request. |
| `/api/backend/request-votes` | POST | signed in | One vote on one feature request. |
| `/api/backend/request-status` | POST | owner or admin | One request status and its reason. |
| `/api/backend/bug-reports` | GET | anyone | The bug reports with their tags. The cleanup runs first. |
| `/api/backend/bug-reports` | POST | signed in | One bug report. A captcha token is required. |
| `/api/backend/bug-report-tag` | POST | owner or admin | One bug report tag and its reason. |
| `/api/backend/votes` | POST | signed in | One vote on one tool. |
| `/api/backend/roles` | GET | owner or admin | The account list and the role of each account. |
| `/api/backend/roles` | POST | owner or admin | Change one role. |

A mutation with a foreign `Origin` returns 403 with `origin_forbidden`. A request with no `Origin`
header is a non-browser client, so the check allows it.

A suggestion or a bug report needs a passed Cloudflare Turnstile captcha when it goes to the backend. A
suggestion in local mode stays on the device and needs no captcha (D-07). The browser sends the token
in the `x-keyrig-captcha` header. The Worker checks the token at the Turnstile siteverify route. A bad
or missing token returns 403 with `captcha_refused`. A missing `TURNSTILE_SECRET_KEY` returns 503 with
`captcha_not_set_up`, so the route never accepts a report without a captcha. The browser reads the
public site key from `VITE_TURNSTILE_SITE_KEY` at build time.

A bug report is tagged `open`, `approved`, `denied`, `completed` or `ignored`. Only an owner or an admin
sets a tag. The cleanup removes a `completed` report at once, a `denied` report 3 days after the tag and
an `ignored` report 30 days after the tag. An `approved` report stays until it gets `completed`. The
cleanup runs on each bug report route call.

The password row holds a PBKDF2-SHA-256 salt and hash with 100,000 iterations. Cloudflare Workers caps
production PBKDF2 at 100,000 iterations, so do not raise this value. The device vault uses 600,000
iterations in WebCrypto. The session is the signed cookie from `hosted.mjs` under the name
`keyrig_backend`.

`BACKEND_SESSION_SALT` is required and must be at least 16 characters. There is no fallback: without it
the backend refuses every call with `no_session_secret`.

`FIRST_OWNER_TOKEN` is required for the first sign-up on a new deployment. Send it in the
`x-keyrig-setup-token` header. A site with no accounts refuses the first sign-up when the token is
missing or wrong, so the first visitor cannot claim a new deployment.

Account names are case-insensitive. The backend writes and reads the lower-case form. On the first
call, an old mixed-case row is moved to lower case when no two rows differ only by case. If two rows do
differ only by case, keyrig changes nothing and writes an `account_case_conflict` note in
`backend_meta`; no account is deleted.

Sign-in is limited to 5 failures in 15 minutes for one account name and 20 for one address, with a
15-minute lock. A wrong password and an unknown name return the same message, and an unknown name runs
the same PBKDF2 work.

The rows live in `backend_accounts`, `backend_sessions`, `backend_tools`, `backend_tool_data`,
`backend_requests`, `backend_request_meta`, `backend_request_votes`, `backend_bug_reports` and
`backend_votes`. The Worker
creates the tables and their read indexes on the first call. A tool and its data, or a request and its
metadata, are written in one batch, so a partial row cannot remain after a failed write. Expired sessions
are removed when a new session is created. There is no key, chat, prompt, cost, usage or streak table
(PR-05). See [../docs/SECURITY.md](../docs/SECURITY.md).

## The GitHub relay

`/api/github/device/code` and `/api/github/device/token` forward the two GitHub device-flow calls (D-24).
GitHub sends no CORS headers on those endpoints, so the browser cannot read the answers. The relay
accepts only these two paths, a POST, four form fields and a body under 4,000 characters. A foreign
`Origin` returns 403. It returns JSON, stores no token and writes no log. It needs no database binding
and no secret. The GitHub connection works only when the app runs on this Worker.

## The hosted model

`/api/ai/v1/models` and `/api/ai/v1/chat/completions` are the one server route. The Worker forwards an
OpenAI-shaped body to the Workers AI REST API and returns its stream, so the browser keeps the
`openai-chat` wire format. Three models are allowed, `max_tokens` is clamped to 700, and every call is
counted in D1 before it runs.

The route needs four values, set in Sites → Secrets:

| Name | Value |
|---|---|
| `CF_ACCOUNT_ID` | The Cloudflare account id that owns Workers AI. |
| `CF_AI_TOKEN` | An API token with the Workers AI Read and Edit permissions. |
| `HOSTED_IP_SALT` | Any long random text, used to hash an address. |
| `HOSTED_ACCESS_CODE` | The code that opens `/hosted`. At least 8 characters. |

Copy `.env.example` for the full list. Do not commit a real value.

Until all four are set, both paths return 503 with "The hosted model is not set up on this site."
A missing `DB` binding returns the same 503, so the route never runs uncapped.

The visitor enters the access code at `/hosted`. The Worker sets a signed `HttpOnly`, `SameSite=Lax`
cookie. The route refuses a call without the cookie. A wrong code counts by hashed address in
`hosted_unlock`: 10 failures in 15 minutes lock the address for 15 minutes. The Worker waits 100 ms on a
wrong code. A correct code clears the count.

The counters live in `hosted_usage`, which the Worker creates on the first call: 30 requests a day for
each install, 120 for each address, and 500 for the site. The site-wide cap is the real ceiling. Request
bodies on the backend, hosted and GitHub relay routes are read as a stream and stop at the limit.
