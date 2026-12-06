# P-08: The keyrig super key

State: implemented
Date: 2026-12-06
Source: owner request on 2026-12-06
Rules: PR-01, PR-02, PR-03, PR-04, D-04, D-21, D-22

---

## 1. Goal

One key in keyrig uses many saved keys. It shows every model that the group can serve. The
owner sets limits on what the key can do.

The key stays in this browser. keyrig has no server in local mode.

## 2. What FreeLLMAPI does

FreeLLMAPI is a local server. The user adds provider keys to its SQLite database. It gives the
user one `freellmapi-...` key. The server picks a model for each request and falls over when a
provider is rate-limited or fails.

The parts that keyrig can copy:

1. One key for many providers.
2. A fallback order.
3. A cooldown after a rate limit or a server failure.
4. A per-key model scope.
5. Monthly request and token caps.
6. A clear record of the provider that served the answer.

The parts that keyrig does not copy:

1. The server. A browser app cannot listen for other OpenAI clients.
2. SQLite. The keyrig vault is already encrypted.
3. A shared dashboard. keyrig is single user on one device.

FreeLLMAPI is now a normal provider in keyrig. The user runs it and adds its key and base URL.
The super key is a separate keyrig feature.

## 3. The super key record

The record lives in the encrypted vault. Its provider id is `keyrig-pool`.

| Field | Meaning |
|---|---|
| `label` | The name that the user sees. |
| `enabled` | The key can route when this is true. |
| `strategy` | `priority`, `balanced` or `cheapest`. |
| `members` | The saved keys that this super key can use. |
| `permissions` | The limits in section 4. |

A member has these fields:

| Field | Meaning |
|---|---|
| `keyId` | The saved key in the vault. |
| `providerId` | The provider of the saved key. |
| `priority` | A low number runs first. |
| `models` | `all`, or a list of model ids. |
| `baseUrl` | Optional. The address of a custom OpenAI-compatible endpoint. An empty value uses the provider default. |

The record holds no secret. The member keys stay in their own encrypted records. A member
`baseUrl` must be a full http(s) address. keyrig checks it before a save and before a send. It
drops a blocked address. The pool router sends each member request to that member address. It
never uses the route address.

Done: `SuperKeyConfig` and its helpers are in `packages/core/src/keys/superKey.ts`. The vault
methods `addSuperKey` and `updateSuperKey` write the encrypted record. A normal key cannot use
the `keyrig-pool` provider id.

## 4. Permissions

The first version has these limits:

1. **Providers.** All, or a list of provider ids.
2. **Models.** All, or a list of model ids. A model must also be allowed by the member.
3. **Tools.** On or off. A tool request skips a member that cannot use tools.
4. **Vision.** On or off. An image request skips a member that cannot read images.
5. **Daily cost.** A USD limit. The pool counts the cost of its own answers.
6. **Daily requests.** A count limit.
7. **Expiry.** A date. The key stops at 00:00 UTC on that date.
8. **Roles.** The account roles that may use the key.

The page checks each limit before a send. The core checks each limit again. A person who edits
browser storage can change a limit. The role record has the same limit. It stops mistakes, not
the device owner.

Done: `SuperKeysPanel` sets the members, the order and every limit. `sendPoolChat` checks the
enabled flag, the expiry, the role, the daily cost, the daily request count, the provider list,
the model list, the tool need and the image need.

## 5. Routing

```text
super key
  -> check enabled, expiry, role and limits
  -> build the eligible member list
  -> sort by the strategy
  -> try one member
       success -> show the provider, the model and the key label
       retryable failure -> cool down the member, try the next member
       final failure -> show one clear error
```

A **retryable failure** is a rate limit, a quota, a network failure, a timeout, a server error
or an empty answer. An **auth failure** tries the next key. A content filter, a context overflow,
a bad request and a cancel stop the run. They are not a reason to send the same prompt to another
provider.

A stream can fail after it sends text. keyrig does not retry after the first delta. A second
answer would duplicate the text.

The answer record names the real provider, model and key. It does not name the super key as the
source. The usage event carries the member provider and key, plus the super key id for the pool
budget.

Done: `sendPoolChat` uses the sorted candidate list. It cools a failed member down for 60
seconds. It stops a retry after the first streamed delta. The answer card shows the member
provider, the member model and the member key label.

## 6. Model list

The route shows `auto` first. `auto` lets the super key choose a member and a model. The route
also shows the union of the catalog models of the member providers. A model that no member can
serve is not shown.

The member model list comes from the catalog. A provider that is not in the catalog can still
use `auto`. A later version can read each provider model list.

Done: the route picker shows `auto` first and then the union of the member catalog models. It
filters the list with the provider and model permissions. The route marks the `keyrig-pool`
provider, so the network model-list call does not run.

## 7. UI

1. Add a **Super keys** tab to the setup shelf.
2. A form sets the label, the members, the strategy and the permissions.
3. The route picker shows `keyrig super key` as a provider.
4. The route key list shows the super keys.
5. The answer card shows the real member route.
6. The inspector shows the pool budget and the last member.

Done: the **Super keys** tab is in the setup shelf. The route picker and the answer card work.
The setup tab shows the daily cost and request counts. The inspector does not yet show a
separate pool budget row. The member label and model on the answer are the source record.

## 8. Work

1. Add the `keyrig-pool` manifest and the `SuperKeyConfig` type.
2. Add the vault record and its versioned read and write.
3. Add `sendPoolChat` to the core. Reuse `sendChat` for each member.
4. Add the model union and the `auto` model.
5. Add the route and the key checks.
6. Add the **Super keys** panel.
7. Add tests for the order, the failover, the limits, the stream rule and the usage record.
8. Update the docs, the test plan and the audit.

Done: `packages/core/src/tests/superKey.test.ts` has 12 tests for the vault record, the order,
the failover, the cooldown, the permissions, the limits, the route metadata and the helper
functions. The store tests add 2 more cases. The full suite has 614 tests in 64 files.

## 9. Not in this plan

- An OpenAI-compatible endpoint on `127.0.0.1` for other apps. That needs a local sidecar. It
  changes D-04 and the key path. Ask the owner first.
- A shared super key between accounts. keyrig is single user on one device.
- A model download or a model host. keyrig sends requests to providers.

## 10. Open question

Should the super key work only inside keyrig, or also as a local endpoint for other apps?

Answered by the owner on 2026-12-06: inside keyrig only. The super key is a browser route. It
has no server and no external endpoint. A local endpoint for other apps needs a new decision
and owner approval.
