# P-07: Codex account connection

State: not started
Date: 2026-12-06
Source: owner request on 2026-12-06
Rules: PR-01, PR-05, D-04, D-07, D-14, D-21

---

## 1. Goal

A user signs in to a ChatGPT or Codex account. keyrig uses the models that the account allows.

This is not an API key. It is an OAuth account link.

## 2. Why it is not built

1. The sign-in returns an access token and a refresh token. Both are credentials. PR-01 says no keyrig server stores a key. A browser store must encrypt both tokens in the vault.
2. The Codex chat route uses the Responses API. keyrig has only the OpenAI Chat Completions adapter.
3. The Codex CLI sends the request through a local proxy. A browser call is not a documented path. A local shell or a proxy is needed.
4. The public OAuth client id belongs to the Codex CLI. A third-party app needs approval to use it.
5. The ChatGPT plan allowance is not a public API contract. The route can change.

## 3. Options

| Option | What it does | Effect on the rules |
|---|---|---|
| Local desktop shell (P-01) | Runs the OAuth callback and the Responses call on the device. | Keeps the token on the device. Fits PR-01. Needs P-01. |
| Worker proxy | Sends the token to keyrig's Worker for each call. | The Worker sees the token. Needs a new decision and user consent. |
| API key only | The user pastes an OpenAI API key. | Works today. It does not use the ChatGPT plan. |

## 4. Work if the owner picks the local shell

1. Add a Responses adapter.
2. Add the Codex OAuth device flow with PKCE.
3. Store the access token and the refresh token in the encrypted vault.
4. Refresh the token before it expires.
5. Add a model list and a clear plan name.
6. Test a full sign-in, one prompt, a token refresh and a sign-out.

## 5. Done when

1. A user signs in without a key.
2. Both tokens stay on the device.
3. One prompt returns and the cost shows a known price, or "included in the plan".
4. Sign-out removes both tokens.
5. The test plan has a live check.
