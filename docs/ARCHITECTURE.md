# Architecture

This document follows rule AR-01.

## Layers

```text
apps/web  ->  core  ->  providers  ->  shared
     \__________\_________/
```

| Layer | Owns | MUST NOT |
|---|---|---|
| `shared` | Error contract, redaction, schema versions | Import a workspace package |
| `providers` | Manifests, catalog, cost, error classification, wire formats | Import `core` or an app |
| `core` | Key vault, accounts, roles, usage bus, chat orchestration | Import an app |
| `apps/*` | Screens and user input | Write settings files directly (AR-04) |

`node tools/check-layers.mjs` reads every import and fails on an upward import.

[MAP.md](MAP.md) names each folder, each file and its job. Read it first when
you look for a file.

## Layers and data flow

The diagram shows the layers and the optional Worker. The Worker is outside the four layers. It never
receives a provider key.

```mermaid
flowchart TB
  subgraph APPS["Apps"]
    WEB["apps/web<br/>React, Vite, Framer Motion"]
  end
  subgraph PKGS["Packages"]
    CORE["packages/core<br/>vault, identity, chat, agent"]
    PROV["packages/providers<br/>manifests, catalog, adapters, stream"]
    SHARED["packages/shared<br/>errors, redaction, schema, storage"]
  end
  WORKER["sites-preview Worker<br/>static host, hosted model, backend, GitHub relay"]

  WEB --> CORE
  CORE --> PROV
  PROV --> SHARED
  WEB -. "optional same-origin calls" .-> WORKER
```

One chat turn:

```mermaid
flowchart LR
  C["Composer"] --> U["useChatTurns"]
  U --> S["core sendChat"]
  S --> R["named rule<br/>provider manifest"]
  R --> A["adapter<br/>OpenAI / Anthropic / Ollama"]
  A --> F["fetch or hosted Worker"]
  F --> D["stream deltas"]
  D --> M["UI message"]
  S --> E["usage event and cost estimate"]
  E --> B["budget and spend store"]
  E --> M
  M --> P["provenance chips<br/>model, key label, tokens, cost"]
```

One key path:

```mermaid
flowchart LR
  PASS["passphrase"] --> KDF["PBKDF2-SHA256<br/>600,000 iterations"]
  KDF --> KEY["AES-GCM key in memory"]
  KEY --> ENC["encrypted vault blob"]
  ENC --> STORE["browser storage"]
  KEY --> CALL["one provider call"]
```

## Data path (PV-03)

Each request goes through three steps. Do not merge the steps.

```text
request intent  ->  named rule  ->  provider wire format
```

- The **intent** is neutral. Example: `{ kind: "chat", stream: true, messages, maxTokens }`.
- The **named rule** comes from the provider manifest. Example: `openai-chat.stream`.
- The **wire format** is one adapter. Example: `providers/src/adapters/openai.ts`.

A new provider adds one manifest and one adapter. It does not change `core`.

## Error path

1. The adapter reads the HTTP status and a bounded part of the response body.
2. `providers/src/wire/classify.ts` maps the status and the text to one category (KS-06, ER-04).
3. `shared/src/errors.ts` builds the error object (ER-02).
4. The UI shows the message and the fix action (ER-05).

Only status 401 and 403 mean "the key failed". The classification code does not read words such as
"unauthorized" for that decision.

## The Worker

The Worker is outside the four layers. It serves the static app and holds the optional routes.

| Route | Holds | Rule |
|---|---|---|
| `/api/ai/v1/*` | The hosted model. keyrig pays. | D-14 |
| `/api/backend/*` | Accounts, roles, published tools, feature requests and votes. | D-07 |
| `/api/github/*` | The GitHub device-flow relay. Two fixed calls. | D-24 |

The Worker never receives a provider key. It forwards the GitHub device flow and stores no token. The
backend never receives a chat, a prompt, a cost, a usage record or a streak (PR-01, PR-05). A mutation
with a foreign `Origin` returns 403 (D-20).

## Key path

```text
passphrase --PBKDF2--> key --AES-GCM--> ciphertext in browser storage
```

- The vault holds one encrypted blob. The blob holds the key records.
- The vault keeps the passphrase key in memory for one session. The lock button drops the key.
- Local mode has no server. The optional backend on freebuff is not on the key path (D-07, PR-01).
