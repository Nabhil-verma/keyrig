// The GitHub device-flow relay (D-24).
//
// github.com/login/device/code and github.com/login/oauth/access_token send no
// CORS headers, so a browser cannot read their answers. This route forwards the
// two fixed calls and returns their JSON.
//
// It is not a general proxy. It accepts two paths, a POST, four form fields and
// a body under 4,000 characters. It stores no token and writes no log.

import { readTextLimited } from "./body.mjs";

const GITHUB_TARGETS = new Map([
  ["/api/github/device/code", "https://github.com/login/device/code"],
  ["/api/github/device/token", "https://github.com/login/oauth/access_token"],
]);
const ALLOWED_FIELDS = ["client_id", "scope", "device_code", "grant_type"];
const MAX_BODY_CHARS = 4_000;

function reply(status, body, headers = {}) {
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

function failure(status, code, message, headers = {}) {
  return reply(status, { error: { code, message } }, headers);
}

/** D-20: a browser mutation must come from this site. No Origin is a client. */
function isForeignOrigin(request) {
  const origin = request.headers.get("origin");
  return origin !== null && origin !== new URL(request.url).origin;
}

/** A best-effort local throttle. A new isolate starts with an empty list. */
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 30;
const recentHits = new Map();

function throttled(request, now) {
  const address = request.headers.get("cf-connecting-ip") ?? "unknown";
  const hits = (recentHits.get(address) ?? []).filter((at) => now - at < RATE_WINDOW_MS);
  if (hits.length >= RATE_MAX) {
    recentHits.set(address, hits);
    return true;
  }
  hits.push(now);
  recentHits.set(address, hits);
  if (recentHits.size > 1_000) {
    for (const [key, list] of recentHits) {
      if (list.every((at) => now - at >= RATE_WINDOW_MS)) {
        recentHits.delete(key);
      }
    }
  }
  return false;
}

export async function githubRelayRoute(request, env) {
  const target = GITHUB_TARGETS.get(new URL(request.url).pathname);
  if (target === undefined) {
    return failure(404, "no_route", "keyrig has no GitHub relay at this address.");
  }
  if (request.method !== "POST") {
    return failure(405, "method_not_allowed", "Use POST for the GitHub relay.", { allow: "POST" });
  }
  if (isForeignOrigin(request)) {
    return failure(403, "origin_forbidden", "The GitHub relay accepts only the keyrig site.");
  }
  if (throttled(request, Date.now())) {
    return failure(429, "github_rate_limited", "Too many GitHub requests. Wait a minute, then try again.", {
      "retry-after": "60",
    });
  }

  const read = await readTextLimited(request, MAX_BODY_CHARS);
  if (read.tooLarge) {
    return failure(413, "body_too_large", "The GitHub request is too large.");
  }
  if (read.unreadable) {
    return failure(400, "unreadable_body", "keyrig could not read the request body.");
  }
  const text = read.text;

  // Rebuild the body from a short list. A caller cannot add a field.
  const input = new URLSearchParams(text);
  const body = new URLSearchParams();
  for (const name of ALLOWED_FIELDS) {
    const value = input.get(name);
    if (value !== null) {
      body.set(name, value);
    }
  }
  const clientId = body.get("client_id");
  if (clientId === null || clientId.trim().length === 0) {
    return failure(400, "client_id_missing", "The GitHub client id is missing.");
  }
  // D-24: the relay serves only the keyrig GitHub app. A site with no client
  // id is not set up, so it refuses the call. It never forwards for any id.
  const allowedClientId =
    typeof env?.GITHUB_CLIENT_ID === "string" ? env.GITHUB_CLIENT_ID.trim() : "";
  if (allowedClientId.length === 0) {
    return failure(
      503,
      "relay_not_configured",
      "The GitHub relay is not set up on this site. Ask the site owner to set the client id.",
    );
  }
  if (clientId !== allowedClientId) {
    return failure(403, "client_id_forbidden", "The GitHub relay accepts only the keyrig client id.");
  }

  let upstream;
  try {
    upstream = await fetch(target, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });
  } catch {
    return failure(502, "github_unreachable", "keyrig cannot reach GitHub. Check the network, then try again.");
  }

  let answer;
  try {
    answer = await upstream.json();
  } catch {
    return failure(502, "github_bad_answer", "GitHub sent an answer that keyrig cannot read. Try again.");
  }

  if (!upstream.ok) {
    const retryAfter = upstream.headers.get("retry-after");
    if (upstream.status === 429) {
      return failure(429, "github_rate_limited", "GitHub is busy. Wait a moment, then try again.", {
        "retry-after": retryAfter ?? "10",
      });
    }
    const message =
      upstream.status >= 500
        ? "GitHub failed. Try again in a moment."
        : "GitHub refused the request. Check the client id, then try again.";
    return failure(502, "github_refused", message);
  }
  return reply(200, answer);
}
