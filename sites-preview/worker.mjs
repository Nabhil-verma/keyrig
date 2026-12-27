// Static asset worker for the keyrig SPA, with the optional hosted model.
//
// It serves the built file when the path matches one. Otherwise it returns
// index.html with status 200, so /providers, /security and /app work on a
// direct visit. Assets with a file extension keep their 404.
//
// /api/ai/v1/* is the hosted model. It forwards to the Workers AI REST API
// with the owner's token. The route needs an access code, exchanged for a
// signed cookie at /hosted. Every call is counted before it runs, and a
// missing database refuses the call, so the route never runs uncapped.
//
// /api/backend/* is the optional backend for accounts, roles, the marketplace
// and feature requests (D-07). It refuses every call without a database
// binding, so local mode and the hosted model do not depend on it.
//
// /api/github/* relays the two GitHub device-flow calls. GitHub sends no CORS
// headers on those endpoints, so the browser cannot read the answers (D-24).
import { backendRoute } from "./backend.mjs";
import { readTextLimited } from "./body.mjs";
import { githubRelayRoute } from "./githubRelay.mjs";
import {
  MAX_BODY_CHARS,
  accessCodeVersion,
  bodyProblem,
  dayKey,
  exceededScope,
  hashAddress,
  issueSession,
  modelListResponse,
  readCookie,
  readSession,
  safeEqual,
  secondsUntilReset,
  sessionCookie,
  unlockPage,
  upstreamBody,
} from "./hosted.mjs";

const ACCOUNT_PATTERN = /^[a-f0-9]{32}$/i;
const UPSTREAM = "https://api.cloudflare.com/client/v4/accounts";
const NOT_SET_UP = "The hosted model is not set up on this site.";
const SIGN_IN = "Open /hosted once to unlock the hosted model in this browser.";
const USAGE_TABLE =
  "CREATE TABLE IF NOT EXISTS hosted_usage (day TEXT NOT NULL, scope TEXT NOT NULL, key TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, scope, key)); CREATE TABLE IF NOT EXISTS hosted_unlock (key TEXT PRIMARY KEY, count INTEGER NOT NULL, first_at INTEGER NOT NULL, locked_until INTEGER NOT NULL)";

/** P5-07: hosted unlock limits. One address, one window, one lock. */
export const HOSTED_UNLOCK_WINDOW_MS = 15 * 60_000;
export const HOSTED_UNLOCK_LOCK_MS = 15 * 60_000;
export const HOSTED_UNLOCK_MAX_FAILURES = 10;
const HOSTED_UNLOCK_DELAY_MS = 100;

// One schema promise for each database binding, so a new test database runs it.
const schemas = new WeakMap();

function ensureSchema(db) {
  let schema = schemas.get(db);
  if (schema === undefined) {
    schema = db.exec(USAGE_TABLE).catch((error) => {
      schemas.delete(db);
      throw error;
    });
    schemas.set(db, schema);
  }
  return schema;
}

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "strict-transport-security": "max-age=300",
      ...headers,
    },
  });
}

function html(status, body, headers = {}) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      "referrer-policy": "strict-origin-when-cross-origin",
      "permissions-policy": "camera=(), microphone=(), geolocation=()",
      "strict-transport-security": "max-age=300",
      ...headers,
    },
  });
}

function problem(status, code, message, headers = {}) {
  return json(status, { error: { message, type: "hosted_model", code } }, headers);
}

function countOf(result) {
  const value = result?.results?.[0]?.calls;
  return typeof value === "number" ? value : 0;
}

/** The route needs all four values. A short code counts as missing. */
function configured(env) {
  return (
    typeof env.CF_ACCOUNT_ID === "string" &&
    ACCOUNT_PATTERN.test(env.CF_ACCOUNT_ID) &&
    typeof env.CF_AI_TOKEN === "string" &&
    env.CF_AI_TOKEN.length > 0 &&
    typeof env.HOSTED_ACCESS_CODE === "string" &&
    env.HOSTED_ACCESS_CODE.length >= 8 &&
    typeof env.HOSTED_IP_SALT === "string" &&
    env.HOSTED_IP_SALT.length >= 16
  );
}

// B10: no literal fallback. A short or missing salt signs no session.
function saltOf(env) {
  const salt = env === undefined || env === null ? undefined : env.HOSTED_IP_SALT;
  return typeof salt === "string" && salt.length >= 16 ? salt : null;
}

async function sessionOf(request, env) {
  const salt = saltOf(env);
  if (salt === null || typeof env.HOSTED_ACCESS_CODE !== "string") {
    return null;
  }
  const version = await accessCodeVersion(env.HOSTED_ACCESS_CODE);
  return readSession(readCookie(request.headers.get("cookie")), salt, Date.now(), {
    scope: "hosted",
    version,
  });
}

async function hostedPage(request, env) {
  if (request.method === "GET") {
    const id = await sessionOf(request, env);
    return html(200, unlockPage({ signedIn: id !== null }));
  }
  if (request.method !== "POST") {
    return html(405, unlockPage({ signedIn: false, error: "Use the form to unlock." }), { allow: "GET, POST" });
  }
  if (!configured(env)) {
    return html(503, unlockPage({ signedIn: false, error: NOT_SET_UP }));
  }
  if (env.DB === undefined || env.DB === null) {
    return html(503, unlockPage({ signedIn: false, error: NOT_SET_UP }));
  }
  const salt = saltOf(env);
  if (salt === null) {
    return html(503, unlockPage({ signedIn: false, error: NOT_SET_UP }));
  }
  try {
    await ensureSchema(env.DB);
  } catch {
    return html(503, unlockPage({ signedIn: false, error: NOT_SET_UP }));
  }

  const read = await readTextLimited(request, 2_000);
  if (read.tooLarge) {
    return html(413, unlockPage({ signedIn: false, error: "The form was too large." }));
  }
  if (read.unreadable) {
    return html(400, unlockPage({ signedIn: false, error: "keyrig could not read the form." }));
  }
  const code = new URLSearchParams(read.text).get("code") ?? "";
  const address = await hashAddress(request.headers.get("cf-connecting-ip") ?? "unknown", salt);
  const key = `unlock:${address}`;
  const now = Date.now();

  let row;
  try {
    row = await env.DB.prepare(
      "SELECT count, first_at, locked_until FROM hosted_unlock WHERE key = ?",
    )
      .bind(key)
      .first();
  } catch {
    return html(503, unlockPage({ signedIn: false, error: NOT_SET_UP }));
  }
  const lockedUntil = Number(row?.locked_until ?? 0);
  if (lockedUntil > now) {
    const wait = Math.max(1, Math.ceil((lockedUntil - now) / 1000));
    return html(429, unlockPage({ signedIn: false, error: "Too many tries. Wait, then try again." }), {
      "retry-after": String(wait),
    });
  }

  if (!safeEqual(code, env.HOSTED_ACCESS_CODE)) {
    // P5-07: count the failure in one statement, so parallel tries cannot lose counts.
    let lockUntil = 0;
    try {
      const failed = await env.DB.prepare(
        "INSERT INTO hosted_unlock (key, count, first_at, locked_until) VALUES (?, 1, ?, 0) " +
          "ON CONFLICT(key) DO UPDATE SET " +
          "count = CASE WHEN ? - first_at > ? THEN 1 ELSE count + 1 END, " +
          "first_at = CASE WHEN ? - first_at > ? THEN ? ELSE first_at END, " +
          "locked_until = CASE WHEN (CASE WHEN ? - first_at > ? THEN 1 ELSE count + 1 END) >= ? THEN ? ELSE 0 END " +
          "RETURNING locked_until",
      )
        .bind(
          key,
          now,
          now,
          HOSTED_UNLOCK_WINDOW_MS,
          now,
          HOSTED_UNLOCK_WINDOW_MS,
          now,
          now,
          HOSTED_UNLOCK_WINDOW_MS,
          HOSTED_UNLOCK_MAX_FAILURES,
          now + HOSTED_UNLOCK_LOCK_MS,
        )
        .first();
      if (failed === null || failed === undefined) {
        return html(503, unlockPage({ signedIn: false, error: NOT_SET_UP }));
      }
      lockUntil = Number(failed.locked_until ?? 0);
    } catch {
      return html(503, unlockPage({ signedIn: false, error: NOT_SET_UP }));
    }
    if (lockUntil > now) {
      const wait = Math.ceil(HOSTED_UNLOCK_LOCK_MS / 1000);
      return html(429, unlockPage({ signedIn: false, error: "Too many tries. Wait, then try again." }), {
        "retry-after": String(wait),
      });
    }
    await new Promise((resolve) => setTimeout(resolve, HOSTED_UNLOCK_DELAY_MS));
    return html(401, unlockPage({ signedIn: false, error: "That code is not right." }));
  }

  try {
    await env.DB.prepare("DELETE FROM hosted_unlock WHERE key = ?").bind(key).run();
  } catch {
    // A cleared counter is best effort. The correct code still opens the route.
  }
  const version = await accessCodeVersion(env.HOSTED_ACCESS_CODE);
  // One user id for one hashed address, so a re-unlock cannot reset the daily user limit.
  const session = await issueSession(salt, Date.now(), {
    scope: "hosted",
    version,
    id: address.slice(0, 32),
  });
  return new Response(null, {
    status: 303,
    headers: {
      location: "/app",
      "set-cookie": sessionCookie(session.value),
      "cache-control": "no-store",
      "strict-transport-security": "max-age=300",
    },
  });
}

async function hostedChat(request, env, userId) {
  if (env.DB === undefined || env.DB === null) {
    return problem(503, "no_database", NOT_SET_UP);
  }

  const read = await readTextLimited(request, MAX_BODY_CHARS);
  if (read.tooLarge) {
    return problem(413, "body_too_large", `The request is larger than ${MAX_BODY_CHARS} characters.`);
  }
  if (read.unreadable) {
    return problem(400, "unreadable_body", "keyrig could not read the request body.");
  }

  let body;
  try {
    body = JSON.parse(read.text);
  } catch {
    return problem(400, "invalid_json", "The request body is not valid JSON.");
  }

  const refusal = bodyProblem(body);
  if (refusal !== null) {
    return problem(refusal.status, "invalid_request", refusal.message);
  }

  try {
    await ensureSchema(env.DB);
  } catch {
    return problem(503, "no_database", NOT_SET_UP);
  }

  const day = dayKey();
  const address = await hashAddress(request.headers.get("cf-connecting-ip") ?? "unknown", saltOf(env));
  const dayRow = (scope, key) =>
    env.DB.prepare("SELECT calls FROM hosted_usage WHERE day = ? AND scope = ? AND key = ?").bind(
      day,
      scope,
      key,
    );

  // Count the call before it runs. A slow stream cannot outrun the counter.
  const bump = (itemScope, key) =>
    env.DB.prepare(
      "INSERT INTO hosted_usage (day, scope, key, calls) VALUES (?, ?, ?, 1) ON CONFLICT(day, scope, key) DO UPDATE SET calls = calls + 1",
    ).bind(day, itemScope, key);
  const unbump = (itemScope, key) =>
    env.DB.prepare(
      "UPDATE hosted_usage SET calls = CASE WHEN calls > 0 THEN calls - 1 ELSE 0 END WHERE day = ? AND scope = ? AND key = ?",
    ).bind(day, itemScope, key);
  const scopes = [
    ["user", userId],
    ["address", address],
    ["site", "all"],
  ];
  const refund = async () => {
    try {
      await env.DB.batch(scopes.map(([itemScope, key]) => unbump(itemScope, key)));
    } catch {
      // A high count is safe. A lost count is not.
    }
  };
  try {
    await env.DB.batch(scopes.map(([itemScope, key]) => bump(itemScope, key)));
  } catch {
    return problem(503, "no_database", NOT_SET_UP);
  }

  let rows;
  try {
    rows = await env.DB.batch(scopes.map(([itemScope, key]) => dayRow(itemScope, key)));
  } catch {
    await refund();
    return problem(503, "no_database", NOT_SET_UP);
  }

  // The bump already added this call. Compare the count before it.
  const scope = exceededScope({
    user: Math.max(0, countOf(rows[0]) - 1),
    address: Math.max(0, countOf(rows[1]) - 1),
    site: Math.max(0, countOf(rows[2]) - 1),
  });
  if (scope !== null) {
    await refund();
    const message =
      scope === "site"
        ? "The hosted model reached its limit for today. Use your own key, or come back tomorrow."
        : "You reached the hosted limit for today. Use your own key, or come back tomorrow.";
    return problem(429, "hosted_limit", message, { "retry-after": String(secondsUntilReset()) });
  }

  const target = `${UPSTREAM}/${env.CF_ACCOUNT_ID}/ai/v1/chat/completions`;
  let response;
  try {
    response = await fetch(target, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.CF_AI_TOKEN}`,
        "content-type": "application/json",
        accept: "text/event-stream",
      },
      body: JSON.stringify(upstreamBody(body)),
      signal: request.signal,
    });
  } catch {
    await refund();
    return problem(502, "hosted_unreachable", "keyrig could not reach the hosted model. Try again.");
  }

  if (!response.ok) {
    // A failed upstream call did not use the model. Give the call back.
    await refund();
    // Never pass the upstream body on: it can name the account, not the caller.
    if (response.status === 401 || response.status === 403) {
      return problem(502, "hosted_auth", "The hosted model is not configured correctly on this site.");
    }
    if (response.status === 429) {
      return problem(429, "hosted_busy", "The hosted model is busy. Try again in a moment.", {
        "retry-after": "10",
      });
    }
    return problem(
      response.status >= 500 ? 502 : 400,
      "hosted_upstream",
      response.status >= 500
        ? "The hosted model failed. Try again."
        : `The hosted model refused the request (status ${response.status}).`,
    );
  }

  if (!response.body) {
    await refund();
    return problem(502, "hosted_empty", "The hosted model sent no answer. Try again.");
  }

  return new Response(response.body, {
    status: 200,
    headers: {
      "content-type": response.headers.get("content-type") ?? "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "strict-transport-security": "max-age=300",
    },
  });
}

async function hostedRoute(request, env, pathname) {
  if (pathname === "/hosted") {
    return hostedPage(request, env);
  }
  if (!configured(env)) {
    return problem(503, "not_configured", NOT_SET_UP);
  }

  const userId = await sessionOf(request, env);
  if (userId === null) {
    return problem(403, "hosted_sign_in", SIGN_IN);
  }

  if (pathname === "/api/ai/v1/models") {
    if (request.method !== "GET") {
      return problem(405, "method_not_allowed", "Use GET for the model list.", { allow: "GET" });
    }
    return json(200, modelListResponse());
  }

  if (request.method !== "POST") {
    return problem(405, "method_not_allowed", "Use POST for a chat request.", { allow: "POST" });
  }
  return hostedChat(request, env, userId);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (
      url.pathname === "/hosted" ||
      url.pathname === "/api/ai/v1/models" ||
      url.pathname === "/api/ai/v1/chat/completions"
    ) {
      return hostedRoute(request, env, url.pathname);
    }
    if (url.pathname === "/api/github" || url.pathname.startsWith("/api/github/")) {
      return githubRelayRoute(request, env);
    }
    if (url.pathname === "/api/backend" || url.pathname.startsWith("/api/backend/")) {
      return backendRoute(request, env, url.pathname);
    }

    const response = await env.ASSETS.fetch(request);
    if (response.status !== 404 || request.method !== "GET") {
      return response;
    }
    if (/\.[a-z0-9]+$/i.test(url.pathname)) {
      return response;
    }
    // A new GET for the root. The old request cannot be the init argument.
    return env.ASSETS.fetch(new Request(new URL("/", url), { method: "GET" }));
  },
};
