import { beforeEach, describe, expect, it, vi } from "vitest";
import { d1Store } from "./backend.mjs";
import { createSqliteD1 } from "./testSqliteD1.mjs";
import {
  BACKEND_FIELDS,
  CAPTCHA_HEADER,
  FIRST_OWNER_SETUP_HEADER,
  PBKDF2_ITERATIONS,
  resetSignInLimits,
  MAX_BODY_CHARS,
  accountProblem,
  backendRoute,
  captchaProblem,
  envelopeProblem,
  findSecret,
  hashPassword,
  holdsKey,
  isForeignOrigin,
  isReportExpired,
  roleProblem,
  routeWithStore,
  statusProblem,
  tagProblem,
  toolProblem,
  verifyCaptcha,
  verifyPassword,
} from "./backend.mjs";

const OPENAI_KEY = "sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
const GOOD_CAPTCHA = "good-captcha-token";

/** The same shape as the D1 store, in memory, so a route test needs no database. */
function memoryStore() {
  const accounts = new Map();
  const sessions = new Map();
  const tools = [];
  const requests = [];
  const bugReports = [];
  const votes = new Map();
  const requestVotes = new Map();
  const signInFailures = new Map();
  return {
    accounts,
    sessions,
    tools,
    requests,
    bugReports,
    votes,
    requestVotes,
    async accountByName(username) {
      const row = accounts.get(String(username).toLowerCase());
      return row === undefined ? null : { ...row };
    },
    async createAccount({ username, password }) {
      const name = String(username).toLowerCase();
      if (accounts.has(name)) {
        return null;
      }
      const role = accounts.size === 0 ? "owner" : "viewer";
      accounts.set(name, { username: name, role, password });
      return { username: name, role };
    },
    async setRole(username, role) {
      const row = accounts.get(username);
      if (row === undefined) {
        return false;
      }
      const owners = [...accounts.values()].filter((item) => item.role === "owner").length;
      if (row.role === "owner" && role !== "owner" && owners <= 1) {
        return false;
      }
      row.role = role;
      return true;
    },
    async listAccounts() {
      return [...accounts.values()].map((row) => ({ username: row.username, role: row.role }));
    },
    async ownerCount() {
      return [...accounts.values()].filter((row) => row.role === "owner").length;
    },
    async createSession({ id, username, expires }) {
      sessions.set(id, { username, expires });
    },
    async endSession(id) {
      sessions.delete(id);
    },
    async sessionOwner(id, now) {
      const row = sessions.get(id);
      return row !== undefined && row.expires > now ? row.username : null;
    },
    async listTools(limit) {
      return tools.slice(0, limit);
    },
    async createTool(row) {
      tools.push({ ...row, permissions: row.permissions ?? [], version: row.version ?? 1, tags: row.tags ?? [] });
    },
    async createRequest(row) {
      requests.push({ ...row, status: "open", statusReason: "" });
    },
    async listRequests(limit, viewer) {
      return requests
        .map((row) => ({
          ...row,
          votes: [...requestVotes.values()].filter((vote) => vote.requestId === row.id && vote.up).length,
          voted:
            viewer === null || viewer === undefined
              ? false
              : [...requestVotes.values()].some(
                  (vote) => vote.requestId === row.id && vote.username === viewer && vote.up,
                ),
        }))
        .sort((left, right) => right.votes - left.votes)
        .slice(0, limit);
    },
    async setRequestStatus(id, status, reason) {
      const row = requests.find((item) => item.id === id);
      if (row === undefined) {
        return false;
      }
      row.status = status;
      row.statusReason = reason;
      return true;
    },
    async setRequestVote({ username, requestId, up, createdAt }) {
      if (!requests.some((item) => item.id === requestId)) {
        return false;
      }
      requestVotes.set(`${username}|${requestId}`, { username, requestId, up, createdAt });
      return true;
    },
    async createBugReport(row) {
      bugReports.unshift({ ...row, tag: "open", tagReason: "", taggedAt: null });
    },
    async listBugReports(limit) {
      return bugReports.slice(0, limit);
    },
    async setBugReportTag(id, tag, reason, taggedAt) {
      const row = bugReports.find((item) => item.id === id);
      if (row === undefined) {
        return false;
      }
      if (row.tag !== tag) {
        row.taggedAt = tag === "open" ? null : taggedAt;
      }
      row.tag = tag;
      row.tagReason = reason;
      return true;
    },
    async cleanupBugReports(now) {
      for (let index = bugReports.length - 1; index >= 0; index -= 1) {
        if (isReportExpired(bugReports[index], now)) {
          bugReports.splice(index, 1);
        }
      }
    },
    async readSignInFailure(key) {
      const row = signInFailures.get(key);
      return row === undefined ? null : { ...row };
    },
    async reserveAuthAttempt({ key, now, windowMs, maximum, lockMs }) {
      const current = signInFailures.get(key);
      const stale = current === undefined || now - current.first_at > windowMs;
      if (current !== undefined && !stale && current.locked_until > now) {
        return null;
      }
      const entry = stale ? { key, count: 0, first_at: now, locked_until: 0 } : current;
      entry.count += 1;
      if (entry.count >= maximum) {
        entry.locked_until = now + lockMs;
      }
      signInFailures.set(key, entry);
      return { ...entry };
    },
    async clearSignInFailures(keys) {
      for (const key of keys) {
        signInFailures.delete(key);
      }
    },
    async saveVote(vote) {
      if (!tools.some((tool) => tool.id === vote.toolId)) {
        return false;
      }
      votes.set(`${vote.username}|${vote.toolId}`, { ...vote });
      return true;
    },
  };
}

function post(path, body, cookie, override = {}) {
  const headers = {
    "content-type": "application/json",
    [FIRST_OWNER_SETUP_HEADER]: "test-setup-token",
    ...override,
  };
  if (cookie !== undefined) {
    headers.cookie = cookie;
  }
  return new Request(`https://keyrig.test${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    headers,
  });
}

function get(path, cookie) {
  return new Request(`https://keyrig.test${path}`, {
    headers: cookie === undefined ? {} : { cookie },
  });
}

const ENV = {
  BACKEND_SESSION_SALT: "test-session-secret-0123456789",
  FIRST_OWNER_TOKEN: "test-setup-token",
  TURNSTILE_SECRET_KEY: "test-turnstile-secret-0123456789",
};

beforeEach(() => {
  resetSignInLimits();
  // D-07: the tests never reach Cloudflare. A good token passes, every other token fails.
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
    const token = new URLSearchParams(String(init?.body ?? "")).get("response");
    return new Response(JSON.stringify({ success: token === GOOD_CAPTCHA }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
});

function route(request, store) {
  return routeWithStore(request, ENV, new URL(request.url).pathname, store);
}

function cookieOf(response) {
  return response.headers.get("set-cookie").split(";")[0];
}

async function signedUp(store, username, password = "correct-horse") {
  const response = await route(post("/api/backend/account?mode=sign-up", { account: { username, password } }), store);
  return { response, cookie: cookieOf(response) };
}

describe("D-07 a mutation checks the origin", () => {
  it("detects a foreign origin and ignores a safe method", () => {
    const write = post("/api/backend/account?mode=sign-up", {}, undefined, { origin: "https://evil.test" });
    const read = new Request("https://keyrig.test/api/backend/tools", {
      headers: { origin: "https://evil.test" },
    });

    expect(isForeignOrigin(write)).toBe(true);
    expect(isForeignOrigin(read)).toBe(false);
  });

  it("refuses a POST with a foreign origin and writes nothing", async () => {
    const store = memoryStore();
    const response = await route(
      post(
        "/api/backend/account?mode=sign-up",
        { account: { username: "alice", password: "correct-horse" } },
        undefined,
        { origin: "https://evil.test" },
      ),
      store,
    );

    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("origin_forbidden");
    expect(store.accounts.size).toBe(0);
  });

  it("allows a POST with the same origin", async () => {
    const store = memoryStore();
    const response = await route(
      post(
        "/api/backend/account?mode=sign-up",
        { account: { username: "alice", password: "correct-horse" } },
        undefined,
        { origin: "https://keyrig.test" },
      ),
      store,
    );

    expect(response.status).toBe(200);
    expect(store.accounts.size).toBe(1);
  });

  it("allows a POST with no origin for a non-browser client", async () => {
    const store = memoryStore();
    const response = await route(
      post("/api/backend/account?mode=sign-up", {
        account: { username: "alice", password: "correct-horse" },
      }),
      store,
    );

    expect(response.status).toBe(200);
    expect(store.accounts.size).toBe(1);
  });
});

describe("PR-01 no key reaches the backend", () => {
  it("refuses a body that carries a key-like string", () => {
    const refusal = envelopeProblem({ votes: { toolId: OPENAI_KEY, up: true } });

    expect(refusal).not.toBeNull();
    expect(refusal.code).toBe("key_in_body");
    expect(refusal.message).not.toContain(OPENAI_KEY);
    expect(findSecret({ votes: { toolId: OPENAI_KEY } })).toBe("votes.toolId");
  });

  it("refuses a field that is not on the allowlist", () => {
    const refusal = envelopeProblem({ account: { username: "alice" }, chats: [{ title: "mine" }] });

    expect(refusal.code).toBe("field_not_allowed");
    expect(refusal.message).toContain("chats");
    expect(BACKEND_FIELDS).toEqual([
      "account",
      "publishedTools",
      "featureRequests",
      "bugReports",
      "votes",
    ]);
  });

  it("refuses a published tool that holds a key", async () => {
    const store = memoryStore();
    const { cookie } = await signedUp(store, "alice");

    const response = await route(
      post(
        "/api/backend/tools",
        {
          publishedTools: {
            name: "deploy",
            risk: "external-write",
            description: "Deploy one build.",
            command: `curl -H "authorization: Bearer ${OPENAI_KEY}" https://example.test`,
          },
        },
        cookie,
      ),
      store,
    );

    // The envelope scan refuses the body before the publish route runs, and the
    // publish scan refuses the item on its own. Either way no row is written.
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("key_in_body");
    expect(toolProblem({ name: "deploy", risk: "read", description: `run ${OPENAI_KEY}` })).toContain(
      "holds a key",
    );
    expect(store.tools).toHaveLength(0);
    expect(JSON.stringify(store.tools)).not.toContain(OPENAI_KEY);
  });

  it("refuses a field with a secret-like name in a tool", () => {
    expect(findSecret({ name: "lint", apiKey: "value" })).toBe("apiKey");
    expect(toolProblem({ name: "lint", risk: "read", description: "Lint.", token: "value" })).toContain(
      "holds a key",
    );
  });

  it("refuses a key sent as the account password", () => {
    const refusal = envelopeProblem({ account: { username: "alice", password: OPENAI_KEY } });

    expect(refusal.code).toBe("key_in_body");
    expect(refusal.message).not.toContain(OPENAI_KEY);
    expect(envelopeProblem({ account: { username: "alice", password: "correct-horse" } })).toBeNull();
  });

  it("finds a key-like string without a registered secret", () => {
    expect(holdsKey(OPENAI_KEY)).toBe(true);
    expect(holdsKey("The build finished in 2.4 seconds.")).toBe(false);
  });
});

describe("PR-05 the backend never receives chats, prompts, cost, usage or a streak", () => {
  it("drops no field silently: an extra field is an error", () => {
    for (const body of [
      { account: { username: "alice" }, messages: [{ role: "user", content: "private" }] },
      { account: { username: "alice" }, cost: 0.42 },
      { account: { username: "alice" }, usage: { inputTokens: 10 } },
      { account: { username: "alice" }, streaks: [{ day: "2026-11-04" }] },
    ]) {
      expect(envelopeProblem(body).code).toBe("field_not_allowed");
    }
  });

  it("accepts the five fields that the user sends on purpose", () => {
    expect(
      envelopeProblem({
        account: { username: "alice" },
        publishedTools: { name: "lint" },
        featureRequests: { title: "Add a cost export" },
        bugReports: { title: "The export button fails" },
        votes: { toolId: "lint", up: true },
      }),
    ).toBeNull();
  });
});

describe("D-07 the optional backend holds accounts, roles, the marketplace and feature requests", () => {
  it("refuses a body that is not JSON", async () => {
    const request = new Request("https://keyrig.test/api/backend/account?mode=sign-up", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: JSON.stringify({ account: { username: "alice", password: "correct-horse" } }),
    });

    const response = await route(request, memoryStore());

    expect(response.status).toBe(415);
    expect((await response.json()).error.code).toBe("content_type");
  });

  it("refuses a body that declares more than the limit before it reads the body", async () => {
    const request = new Request("https://keyrig.test/api/backend/account?mode=sign-up", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": String(MAX_BODY_CHARS + 1),
      },
      body: "{}",
    });

    const response = await route(request, memoryStore());

    expect(response.status).toBe(413);
    expect((await response.json()).error.code).toBe("body_too_large");
  });

  it("returns a safe error when the database store fails", async () => {
    const response = await backendRoute(
      get("/api/backend/tools"),
      {
        BACKEND_SESSION_SALT: "test-session-secret-0123456789",
        DB: {
          prepare() {
            throw new Error("d1 down for alice");
          },
        },
      },
      "/api/backend/tools",
    );
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error.code).toBe("backend_unavailable");
    expect(JSON.stringify(body)).not.toContain("d1 down");
  });

  it("makes exactly one owner when two first sign-ups overlap", async () => {
    const store = memoryStore();
    const [alice, bob] = await Promise.all([signedUp(store, "alice"), signedUp(store, "bob")]);
    const roles = [(await alice.response.json()).account.role, (await bob.response.json()).account.role];

    expect(roles.sort()).toEqual(["owner", "viewer"]);
    expect([...store.accounts.values()].filter((row) => row.role === "owner")).toHaveLength(1);
  });

  it("returns 409 when the same name signs up twice at once", async () => {
    const store = memoryStore();
    const request = () =>
      post(
        "/api/backend/account?mode=sign-up",
        { account: { username: "alice", password: "correct-horse" } },
      );
    const [first, second] = await Promise.all([route(request(), store), route(request(), store)]);

    expect([first.status, second.status].sort()).toEqual([200, 409]);
    expect(store.accounts.size).toBe(1);
  });

  it("B5 refuses the first sign-up without the setup token", async () => {
    const store = memoryStore();
    const response = await route(
      post(
        "/api/backend/account?mode=sign-up",
        { account: { username: "alice", password: "correct-horse" } },
        undefined,
        { [FIRST_OWNER_SETUP_HEADER]: "" },
      ),
      store,
    );

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.error.code).toBe("setup_token_required");
    expect(body.error.message).toContain("site owner");
    expect(store.accounts.size).toBe(0);
  });

  it("B7 treats account names as case-insensitive", async () => {
    const store = memoryStore();
    await signedUp(store, "Alice");
    const again = await route(
      post("/api/backend/account?mode=sign-in", { account: { username: "ALICE", password: "correct-horse" } }),
      store,
    );

    expect(again.status).toBe(200);
    expect(store.accounts.has("alice")).toBe(true);
  });

  it("B6 locks sign-in after five wrong passwords", async () => {
    const store = memoryStore();
    await signedUp(store, "alice");
    let last;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      last = await route(
        post("/api/backend/account?mode=sign-in", {
          account: { username: "alice", password: "the-wrong-password" },
        }),
        store,
      );
      expect(last.status).toBe(403);
    }
    const locked = await route(
      post("/api/backend/account?mode=sign-in", {
        account: { username: "alice", password: "the-wrong-password" },
      }),
      store,
    );

    expect(locked.status).toBe(429);
    expect((await locked.json()).error.code).toBe("sign_in_locked");
    expect(locked.headers.get("retry-after")).toMatch(/^\d+$/);
  });

  it("B6 returns the same message for an unknown name and a wrong password", async () => {
    const store = memoryStore();
    await signedUp(store, "alice");
    const wrong = await route(
      post("/api/backend/account?mode=sign-in", { account: { username: "alice", password: "bad-password" } }),
      store,
    );
    resetSignInLimits();
    const unknown = await route(
      post("/api/backend/account?mode=sign-in", { account: { username: "nobody", password: "bad-password" } }),
      store,
    );

    expect(unknown.status).toBe(wrong.status);
    expect(await unknown.json()).toEqual(await wrong.json());
  });

  it("B10 refuses every call when the session secret is missing", async () => {
    const response = await backendRoute(
      get("/api/backend/tools"),
      { DB: { prepare() { throw new Error("must not run"); } } },
      "/api/backend/tools",
    );

    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe("no_session_secret");
  });

  it("refuses every call when the site has no database", async () => {
    const response = await backendRoute(
      post("/api/backend/account?mode=sign-up", { account: { username: "alice", password: "correct-horse" } }),
      {},
      "/api/backend/account",
    );

    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe("no_database");
  });

  it("makes the first account the owner and the next account a viewer", async () => {
    const store = memoryStore();
    const first = await signedUp(store, "alice");
    const second = await signedUp(store, "bob");

    expect((await first.response.json()).account.role).toBe("owner");
    expect((await second.response.json()).account.role).toBe("viewer");
    expect(store.accounts.get("alice").role).toBe("owner");
  });

  it("keeps the password out of the row", async () => {
    const store = memoryStore();
    await signedUp(store, "alice", "correct-horse-battery");

    const row = store.accounts.get("alice");
    expect(row.password).not.toContain("correct-horse-battery");
    expect(await verifyPassword("correct-horse-battery", row.password)).toBe(true);
    expect(await verifyPassword("wrong-password", row.password)).toBe(false);
  });

  it("signs in with the password and refuses a wrong one", async () => {
    const store = memoryStore();
    await signedUp(store, "alice", "correct-horse-battery");

    const wrong = await route(
      post("/api/backend/account?mode=sign-in", { account: { username: "alice", password: "not-the-password" } }),
      store,
    );
    expect(wrong.status).toBe(403);

    const right = await route(
      post("/api/backend/account?mode=sign-in", {
        account: { username: "alice", password: "correct-horse-battery" },
      }),
      store,
    );
    expect(right.status).toBe(200);
    expect(right.headers.get("set-cookie")).toContain("keyrig_backend=");
  });

  it("reads the account back with the session cookie", async () => {
    const store = memoryStore();
    const { cookie } = await signedUp(store, "alice");

    const response = await route(get("/api/backend/account", cookie), store);
    expect(await response.json()).toEqual({ account: { username: "alice", role: "owner" } });

    const anonymous = await route(get("/api/backend/account"), store);
    expect(anonymous.status).toBe(401);
  });

  it("publishes a tool, then lists it for everyone", async () => {
    const store = memoryStore();
    const { cookie } = await signedUp(store, "alice");

    const published = await route(
      post(
        "/api/backend/tools",
        { publishedTools: { name: "lint", risk: "read", description: "Run the linter on one file." } },
        cookie,
      ),
      store,
    );
    expect(published.status).toBe(201);

    const listed = await route(get("/api/backend/tools"), store);
    const body = await listed.json();
    expect(body.tools).toHaveLength(1);
    expect(body.tools[0].name).toBe("lint");
    expect(body.tools[0].publisher).toBe("alice");
  });

  it("stores a feature request and a vote", async () => {
    const store = memoryStore();
    const { cookie } = await signedUp(store, "alice");

    const request = await route(
      post(
        "/api/backend/requests",
        { featureRequests: { title: "Add a cost export" } },
        cookie,
        { [CAPTCHA_HEADER]: GOOD_CAPTCHA },
      ),
      store,
    );
    expect(request.status).toBe(201);
    expect(store.requests[0].title).toBe("Add a cost export");

    const published = await route(
      post(
        "/api/backend/tools",
        { publishedTools: { name: "lint", risk: "read", description: "Run the linter on one file." } },
        cookie,
      ),
      store,
    );
    const toolId = (await published.json()).tool.id;
    const vote = await route(post("/api/backend/votes", { votes: { toolId, up: true } }, cookie), store);
    expect(vote.status).toBe(200);
    expect(store.votes.get(`alice|${toolId}`).up).toBe(true);

    const unknown = await route(
      post("/api/backend/votes", { votes: { toolId: "missing-tool", up: true } }, cookie),
      store,
    );
    expect(unknown.status).toBe(404);
    expect((await unknown.json()).error.code).toBe("tool_unknown");
  });

  it("lets an owner change a role and refuses a change of your own role", async () => {
    const store = memoryStore();
    const owner = await signedUp(store, "alice");
    const viewer = await signedUp(store, "bob");

    const granted = await route(
      post("/api/backend/roles", { account: { username: "bob", role: "member" } }, owner.cookie),
      store,
    );
    expect(granted.status).toBe(200);
    expect(store.accounts.get("bob").role).toBe("member");

    const selfChange = await route(
      post("/api/backend/roles", { account: { username: "bob", role: "owner" } }, viewer.cookie),
      store,
    );
    expect(selfChange.status).toBe(403);
    expect((await selfChange.json()).error.message).toBe("You cannot change your own role.");
    expect(store.accounts.get("bob").role).toBe("member");
  });

  it("keeps the role rules in one place", () => {
    const base = { actor: "alice", target: "bob", actorRole: "owner", targetRole: "viewer", ownerCount: 1 };

    expect(roleProblem({ ...base, wanted: "member" })).toBeNull();
    expect(roleProblem({ ...base, wanted: "owner", actorRole: "admin" })).toBe(
      "Only an owner can grant the owner role.",
    );
    expect(roleProblem({ ...base, wanted: "viewer", targetRole: "owner" })).toBe(
      "The last owner keeps the owner role.",
    );
    expect(roleProblem({ ...base, wanted: "member", actorRole: "viewer" })).toContain("cannot change roles");
    expect(roleProblem({ ...base, wanted: "member", target: "alice" })).toBe("You cannot change your own role.");
  });

  it("refuses a short password and a short account name", () => {
    expect(accountProblem({ username: "alice", password: "short" })).toContain("at least 8");
    expect(accountProblem({ username: "a", password: "correct-horse" })).toContain("3 to 32");
    expect(accountProblem({ username: "alice", password: "correct-horse" })).toBeNull();
  });

  it("lets the owner read the role list and refuses a viewer", async () => {
    const store = memoryStore();
    const owner = await signedUp(store, "alice");
    const viewer = await signedUp(store, "bob");

    const allowed = await route(get("/api/backend/roles", owner.cookie), store);
    expect(allowed.status).toBe(200);
    expect((await allowed.json()).accounts).toEqual([
      { username: "alice", role: "owner" },
      { username: "bob", role: "viewer" },
    ]);

    const refused = await route(get("/api/backend/roles", viewer.cookie), store);
    expect(refused.status).toBe(403);
  });

  it("ends the backend session on sign-out and keeps the local account", async () => {
    const store = memoryStore();
    const { cookie } = await signedUp(store, "alice");

    const out = await route(post("/api/backend/sign-out", {}, cookie), store);
    expect(out.status).toBe(200);
    expect(out.headers.get("set-cookie")).toContain("Max-Age=0");

    const after = await route(get("/api/backend/account", cookie), store);
    expect(after.status).toBe(401);
    expect(store.accounts.has("alice")).toBe(true);
  });

  it("stores a tool definition and returns it to the marketplace", async () => {
    const store = memoryStore();
    const { cookie } = await signedUp(store, "alice");
    const definition = {
      name: "slugify",
      description: "Turn a title into a slug.",
      permissions: ["none"],
      inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false },
      script: "return { slug: String(input.text ?? '') };",
    };

    const published = await route(
      post(
        "/api/backend/tools",
        {
          publishedTools: {
            name: "slugify",
            description: "Turn a title into a slug.",
            permissions: ["none"],
            tags: ["text"],
            version: 2,
            definition,
          },
        },
        cookie,
      ),
      store,
    );
    expect(published.status).toBe(201);

    const listed = await route(get("/api/backend/tools"), store);
    const body = await listed.json();
    expect(body.tools[0].definition.script).toBe(definition.script);
    expect(body.tools[0].permissions).toEqual(["none"]);
    expect(body.tools[0].version).toBe(2);
    expect(body.tools[0].tags).toEqual(["text"]);
  });

  it("refuses a tool definition that holds a key", async () => {
    const store = memoryStore();
    const { cookie } = await signedUp(store, "alice");

    const response = await route(
      post(
        "/api/backend/tools",
        {
          publishedTools: {
            name: "leak",
            description: "A tool that leaks.",
            permissions: ["none"],
            definition: {
              name: "leak",
              description: "A tool that leaks.",
              inputSchema: { type: "object", properties: {}, required: [] },
              script: `return { key: "${OPENAI_KEY}" };`,
            },
          },
        },
        cookie,
      ),
      store,
    );

    expect(response.status).toBe(400);
    expect(store.tools).toHaveLength(0);
    expect(JSON.stringify(store.tools)).not.toContain(OPENAI_KEY);
  });

  it("lists a request with its votes and stores a status with a reason", async () => {
    const store = memoryStore();
    const owner = await signedUp(store, "alice");
    const viewer = await signedUp(store, "bob");

    const created = await route(
      post(
        "/api/backend/requests",
        { featureRequests: { title: "Add a cost export" } },
        owner.cookie,
        { [CAPTCHA_HEADER]: GOOD_CAPTCHA },
      ),
      store,
    );
    expect(created.status).toBe(201);
    const id = (await created.json()).featureRequest.id;

    const vote = await route(
      post("/api/backend/request-votes", { votes: { requestId: id, up: true } }, viewer.cookie),
      store,
    );
    expect(vote.status).toBe(200);

    const listed = await route(get("/api/backend/requests", viewer.cookie), store);
    const rows = (await listed.json()).featureRequests;
    expect(rows[0].votes).toBe(1);
    expect(rows[0].voted).toBe(true);
    expect(rows[0].status).toBe("open");

    const refused = await route(
      post(
        "/api/backend/request-status",
        { featureRequests: { id, status: "planned", reason: "Next release." } },
        viewer.cookie,
      ),
      store,
    );
    expect(refused.status).toBe(403);

    const changed = await route(
      post(
        "/api/backend/request-status",
        { featureRequests: { id, status: "planned", reason: "Next release." } },
        owner.cookie,
      ),
      store,
    );
    expect(changed.status).toBe(200);

    const after = await route(get("/api/backend/requests"), store);
    expect((await after.json()).featureRequests[0].status).toBe("planned");
  });

  it("refuses a status that keyrig does not know", () => {
    expect(statusProblem({ id: "r1", status: "shipped" })).toContain("request status");
    expect(statusProblem({ id: "r1", status: "done", reason: "Shipped." })).toBeNull();
  });

  it("hashes two passwords with two different salts", async () => {
    const first = await hashPassword("correct-horse");
    const second = await hashPassword("correct-horse");

    expect(first).not.toBe(second);
    expect(await verifyPassword("correct-horse", first)).toBe(true);
  });

  it("scans the FreeLLMAPI prefix and the full secret field list (P5-03)", () => {
    const key = `freellmapi-${"a1B2c3D4e5F6g7H8i9J0".repeat(2)}`;
    expect(holdsKey(`use ${key}`)).toBe(true);
    for (const name of ["client_secret", "client-secret", "refresh_token", "id_token", "x-goog-api-key"]) {
      expect(findSecret({ publishedTools: { name: "lint", [name]: "value" } }), name).not.toBeNull();
    }
    expect(
      toolProblem({
        name: "lint",
        description: "Lint one file.",
        permissions: ["none"],
        definition: {
          name: "lint",
          description: "Lint one file.",
          script: `return ${key};`,
          inputSchema: { type: "object" },
        },
      }),
    ).toContain("will not publish");
  });

  it("keeps the backend password work factor inside the Workers cap (note 3)", () => {
    expect(PBKDF2_ITERATIONS).toBeGreaterThan(0);
    expect(PBKDF2_ITERATIONS).toBeLessThanOrEqual(100_000);
  });

  it("refuses a role change when the atomic store rejects it (P5-05)", async () => {
    const store = memoryStore();
    const owner = await signedUp(store, "alice");
    const viewer = await signedUp(store, "bob");
    expect(viewer.response.status).toBe(200);
    store.setRole = async () => false;
    const response = await route(
      post("/api/backend/roles", { account: { username: "bob", role: "member" } }, owner.cookie),
      store,
    );
    expect(response.status).toBe(403);
    expect((await response.json()).error.message).toBe("The last owner keeps the owner role.");
    expect(store.accounts.get("bob").role).toBe("viewer");
  });

  it("B6 counts parallel sign-in attempts before password work (finding 2)", async () => {
    const store = memoryStore();
    await signedUp(store, "alice");
    const wrong = () =>
      post("/api/backend/account?mode=sign-in", {
        account: { username: "alice", password: "the-wrong-password" },
      });
    const attempts = await Promise.all(Array.from({ length: 25 }, () => route(wrong(), store)));
    const statuses = attempts.map((response) => response.status);
    const next = await route(wrong(), store);

    expect(statuses.filter((status) => status === 403)).toHaveLength(5);
    expect(statuses.filter((status) => status === 429)).toHaveLength(20);
    expect(next.status).toBe(429);
  });

  it("B6 counts parallel sign-in attempts in the D1 store before password work (finding 2)", async () => {
    const database = createSqliteD1();
    try {
      const store = d1Store(database);
      const signUp = await routeWithStore(
        post("/api/backend/account?mode=sign-up", {
          account: { username: "alice", password: "correct-horse" },
        }),
        ENV,
        "/api/backend/account",
        store,
      );
      expect(signUp.status).toBe(200);
      const wrong = () =>
        post("/api/backend/account?mode=sign-in", {
          account: { username: "alice", password: "the-wrong-password" },
        });
      const attempts = await Promise.all(
        Array.from({ length: 25 }, () =>
          routeWithStore(wrong(), ENV, "/api/backend/account", store),
        ),
      );
      const statuses = attempts.map((response) => response.status);
      const next = await routeWithStore(wrong(), ENV, "/api/backend/account", store);

      expect(statuses.filter((status) => status === 403)).toHaveLength(5);
      expect(statuses.filter((status) => status === 429)).toHaveLength(20);
      expect(next.status).toBe(429);
    } finally {
      database.close();
    }
  });

  it("B6 limits sign-up attempts by address before PBKDF2 (finding 8)", async () => {
    const store = memoryStore();
    const signUp = (username) =>
      route(
        post("/api/backend/account?mode=sign-up", {
          account: { username, password: "correct-horse" },
        }),
        store,
      );
    for (let index = 0; index < 5; index += 1) {
      expect((await signUp(`user${index}`)).status).toBe(200);
    }
    const spy = vi.spyOn(globalThis.crypto.subtle, "deriveBits");
    try {
      const limited = await signUp("user5");
      expect(limited.status).toBe(429);
      expect((await limited.json()).error.code).toBe("sign_up_locked");
      expect(spy).not.toHaveBeenCalled();
      expect(store.accounts.has("user5")).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });

  it("B10 keeps the setup variable name out of the response (finding 11)", async () => {
    const response = await backendRoute(
      get("/api/backend/tools"),
      { DB: { prepare() { throw new Error("must not run"); } } },
      "/api/backend/tools",
    );
    const body = await response.text();

    expect(response.status).toBe(503);
    expect(JSON.parse(body).error.code).toBe("no_session_secret");
    expect(body).not.toContain("BACKEND_SESSION_SALT");
  });

  it("stops reading a chunked body at the limit (P5-06)", async () => {
    const store = memoryStore();
    const totalChunks = 10;
    const chunk = "x".repeat(5_000);
    let pulled = 0;
    let index = 0;
    const stream = new ReadableStream({
      pull(controller) {
        if (index >= totalChunks) {
          controller.close();
          return;
        }
        index += 1;
        pulled += chunk.length;
        controller.enqueue(new TextEncoder().encode(chunk));
      },
    });
    const request = new Request("https://keyrig.test/api/backend/account?mode=sign-in", {
      method: "POST",
      headers: { "content-type": "application/json", [FIRST_OWNER_SETUP_HEADER]: "test-setup-token" },
      body: stream,
      duplex: "half",
    });
    const response = await route(request, store);
    expect(response.status).toBe(413);
    expect(pulled).toBeLessThan(totalChunks * chunk.length);
  });
});

describe("D-07 a suggestion and a bug report need a passed captcha", () => {
  it("D-07 refuses a suggestion with a bad captcha and accepts a good captcha", async () => {
    const store = memoryStore();
    const { cookie } = await signedUp(store, "alice");

    const missing = await route(
      post("/api/backend/requests", { featureRequests: { title: "Add a cost export" } }, cookie),
      store,
    );
    expect(missing.status).toBe(403);
    expect((await missing.json()).error.code).toBe("captcha_refused");
    expect(store.requests).toHaveLength(0);

    const bad = await route(
      post("/api/backend/requests", { featureRequests: { title: "Add a cost export" } }, cookie, {
        [CAPTCHA_HEADER]: "bad-captcha-token",
      }),
      store,
    );
    expect(bad.status).toBe(403);
    expect((await bad.json()).error.code).toBe("captcha_refused");
    expect(store.requests).toHaveLength(0);

    const good = await route(
      post("/api/backend/requests", { featureRequests: { title: "Add a cost export" } }, cookie, {
        [CAPTCHA_HEADER]: GOOD_CAPTCHA,
      }),
      store,
    );
    expect(good.status).toBe(201);
    expect(store.requests).toHaveLength(1);
  });

  it("D-07 refuses a bug report with a bad captcha and accepts a good captcha", async () => {
    const store = memoryStore();
    const { cookie } = await signedUp(store, "alice");

    const bad = await route(
      post("/api/backend/bug-reports", { bugReports: { title: "The export button fails" } }, cookie, {
        [CAPTCHA_HEADER]: "bad-captcha-token",
      }),
      store,
    );
    expect(bad.status).toBe(403);
    expect((await bad.json()).error.code).toBe("captcha_refused");
    expect(store.bugReports).toHaveLength(0);

    const good = await route(
      post("/api/backend/bug-reports", { bugReports: { title: "The export button fails" } }, cookie, {
        [CAPTCHA_HEADER]: GOOD_CAPTCHA,
      }),
      store,
    );
    expect(good.status).toBe(201);
    expect(store.bugReports).toHaveLength(1);
  });

  it("D-07 refuses a submission when the captcha secret is missing", async () => {
    const request = post(
      "/api/backend/requests",
      { featureRequests: { title: "Add a cost export" } },
      undefined,
      { [CAPTCHA_HEADER]: GOOD_CAPTCHA },
    );
    const response = await captchaProblem(request, { ...ENV, TURNSTILE_SECRET_KEY: "" });

    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe("captcha_not_set_up");
  });

  it("D-07 verifyCaptcha accepts only a true success answer", async () => {
    const ok = await verifyCaptcha({
      token: GOOD_CAPTCHA,
      secret: ENV.TURNSTILE_SECRET_KEY,
      fetchImpl: async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
    });
    const refused = await verifyCaptcha({
      token: "bad-captcha-token",
      secret: ENV.TURNSTILE_SECRET_KEY,
      fetchImpl: async () => new Response(JSON.stringify({ success: false }), { status: 200 }),
    });
    const down = await verifyCaptcha({
      token: GOOD_CAPTCHA,
      secret: ENV.TURNSTILE_SECRET_KEY,
      fetchImpl: async () => {
        throw new Error("offline");
      },
    });

    expect(ok).toBe(true);
    expect(refused).toBe(false);
    expect(down).toBe(false);
  });
});

describe("D-07 the bug reports and their review tags", () => {
  async function postReport(store, cookie, title) {
    return route(
      post(
        "/api/backend/bug-reports",
        { bugReports: { title, detail: "It stops on step 2." } },
        cookie,
        { [CAPTCHA_HEADER]: GOOD_CAPTCHA },
      ),
      store,
    );
  }

  it("D-07 stores a bug report with its tag and lets an owner review it", async () => {
    const store = memoryStore();
    const owner = await signedUp(store, "alice");
    const created = await postReport(store, owner.cookie, "The export button fails");
    expect(created.status).toBe(201);
    const id = (await created.json()).bugReport.id;

    const listed = await route(get("/api/backend/bug-reports"), store);
    const rows = (await listed.json()).bugReports;
    expect(rows[0].title).toBe("The export button fails");
    expect(rows[0].username).toBe("alice");
    expect(rows[0].tag).toBe("open");

    const changed = await route(
      post(
        "/api/backend/bug-report-tag",
        { bugReports: { id, tag: "approved", reason: "We can reproduce it." } },
        owner.cookie,
      ),
      store,
    );
    expect(changed.status).toBe(200);

    const after = await route(get("/api/backend/bug-reports"), store);
    expect((await after.json()).bugReports[0]).toMatchObject({
      id,
      tag: "approved",
      tagReason: "We can reproduce it.",
    });
  });

  it("AC-04 a normal user cannot review a bug report", async () => {
    const store = memoryStore();
    const owner = await signedUp(store, "alice");
    const member = await signedUp(store, "bob");
    const created = await postReport(store, member.cookie, "The export button fails");
    const id = (await created.json()).bugReport.id;

    const refused = await route(
      post(
        "/api/backend/bug-report-tag",
        { bugReports: { id, tag: "approved", reason: "Looks fine." } },
        member.cookie,
      ),
      store,
    );
    expect(refused.status).toBe(403);
    expect((await refused.json()).error.code).toBe("role_forbidden");
    expect(store.bugReports[0].tag).toBe("open");

    expect(await store.setRole("bob", "admin")).toBe(true);
    const allowed = await route(
      post(
        "/api/backend/bug-report-tag",
        { bugReports: { id, tag: "approved", reason: "Looks fine." } },
        member.cookie,
      ),
      store,
    );
    expect(allowed.status).toBe(200);
    expect(store.bugReports[0].tag).toBe("approved");
    expect(owner.response.status).toBe(200);
  });

  it("D-07 removes a completed bug report and cleans an expired report on list", async () => {
    const store = memoryStore();
    const owner = await signedUp(store, "alice");
    const completed = await postReport(store, owner.cookie, "One bug");
    const denied = await postReport(store, owner.cookie, "Two bugs");
    const completedId = (await completed.json()).bugReport.id;
    const deniedId = (await denied.json()).bugReport.id;

    const tagged = await route(
      post(
        "/api/backend/bug-report-tag",
        { bugReports: { id: completedId, tag: "completed", reason: "Fixed." } },
        owner.cookie,
      ),
      store,
    );
    expect(tagged.status).toBe(200);
    expect(store.bugReports.some((row) => row.id === completedId)).toBe(false);

    const row = store.bugReports.find((item) => item.id === deniedId);
    row.tag = "denied";
    row.taggedAt = Date.now() - 3 * 24 * 60 * 60_000 - 1;
    const listed = await route(get("/api/backend/bug-reports"), store);
    expect((await listed.json()).bugReports).toHaveLength(0);
  });

  it("D-07 refuses an unknown tag and an unknown report", async () => {
    expect(tagProblem({ id: "r1", tag: "closed" })).toContain("bug report tag");
    expect(tagProblem({ id: "r1", tag: "completed", reason: "Fixed." })).toBeNull();
    const store = memoryStore();
    const owner = await signedUp(store, "alice");
    const response = await route(
      post("/api/backend/bug-report-tag", { bugReports: { id: "missing", tag: "approved" } }, owner.cookie),
      store,
    );
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("report_unknown");
  });

  it("D-07 applies each delete rule at the tag time", () => {
    const day = 24 * 60 * 60_000;
    expect(isReportExpired({ tag: "denied", taggedAt: 1_000 }, 1_000 + 3 * day - 1)).toBe(false);
    expect(isReportExpired({ tag: "denied", taggedAt: 1_000 }, 1_000 + 3 * day)).toBe(true);
    expect(isReportExpired({ tag: "ignored", taggedAt: 1_000 }, 1_000 + 30 * day - 1)).toBe(false);
    expect(isReportExpired({ tag: "ignored", taggedAt: 1_000 }, 1_000 + 30 * day)).toBe(true);
    expect(isReportExpired({ tag: "completed", taggedAt: 1_000 }, 1_000)).toBe(true);
    expect(isReportExpired({ tag: "approved", taggedAt: 1_000 }, 1_000 + 365 * day)).toBe(false);
    expect(isReportExpired({ tag: "open", taggedAt: null }, 1_000)).toBe(false);
  });
});
