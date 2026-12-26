import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "./worker.mjs";

function post(path, fields, origin = "https://keyrig.test") {
  return new Request(`https://keyrig.test${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", origin },
    body: new URLSearchParams(fields).toString(),
  });
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("D-24 the GitHub relay", () => {
  it("forwards a device code request and drops an unknown field", async () => {
    const calls = [];
    vi.stubGlobal("fetch", async (url, init) => {
      calls.push({ url: String(url), body: String(init?.body) });
      return json({
        device_code: "device",
        user_code: "ABCD-1234",
        verification_uri: "https://github.com/login/device",
        expires_in: 900,
        interval: 5,
      });
    });

    const response = await worker.fetch(
      post("/api/github/device/code", { client_id: "Ov23li", scope: "repo", login: "alice" }),
      { GITHUB_CLIENT_ID: "Ov23li" },
    );

    expect(response.status).toBe(200);
    expect((await response.json()).user_code).toBe("ABCD-1234");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://github.com/login/device/code");
    const sent = new URLSearchParams(calls[0].body);
    expect(sent.get("client_id")).toBe("Ov23li");
    expect(sent.get("scope")).toBe("repo");
    expect(sent.get("login")).toBeNull();
  });

  it("forwards a token poll to the token endpoint", async () => {
    const calls = [];
    vi.stubGlobal("fetch", async (url) => {
      calls.push(String(url));
      return json({ access_token: "gho_test" });
    });

    const response = await worker.fetch(
      post("/api/github/device/token", {
        client_id: "Ov23li",
        device_code: "device",
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      }),
      { GITHUB_CLIENT_ID: "Ov23li" },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ access_token: "gho_test" });
    expect(calls[0]).toBe("https://github.com/login/oauth/access_token");
  });

  it("refuses a foreign origin, a GET and an unknown path", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const foreign = await worker.fetch(
      post("/api/github/device/code", { client_id: "Ov23li" }, "https://evil.test"),
      {},
    );
    expect(foreign.status).toBe(403);
    expect((await foreign.json()).error.code).toBe("origin_forbidden");

    const get = await worker.fetch(new Request("https://keyrig.test/api/github/device/code"), {});
    expect(get.status).toBe(405);

    const unknown = await worker.fetch(post("/api/github/other", { client_id: "Ov23li" }), {});
    expect(unknown.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a large body and a missing client id", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const large = await worker.fetch(
      post("/api/github/device/code", { client_id: "Ov23li", scope: "x".repeat(5_000) }),
      {},
    );
    expect(large.status).toBe(413);

    const missing = await worker.fetch(post("/api/github/device/code", { scope: "repo" }), {});
    expect(missing.status).toBe(400);
    expect((await missing.json()).error.code).toBe("client_id_missing");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stops reading a chunked body at the limit (P5-06)", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const chunk = "x".repeat(1_000);
    const totalChunks = 6;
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
    const request = new Request("https://keyrig.test/api/github/device/code", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: stream,
      duplex: "half",
    });
    const response = await worker.fetch(request, { GITHUB_CLIENT_ID: "Ov23li" });
    expect(response.status).toBe(413);
    expect(pulled).toBeLessThan(totalChunks * chunk.length);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("turns a GitHub failure and a bad answer into one JSON error", async () => {
    vi.stubGlobal("fetch", async () => json({ error: "Not Found" }, 404));
    const refused = await worker.fetch(post("/api/github/device/code", { client_id: "bad" }), {
      GITHUB_CLIENT_ID: "bad",
    });
    expect(refused.status).toBe(502);
    expect((await refused.json()).error.code).toBe("github_refused");

    vi.stubGlobal("fetch", async () => new Response("<html>no</html>", { status: 200 }));
    const bad = await worker.fetch(post("/api/github/device/code", { client_id: "Ov23li" }), {
      GITHUB_CLIENT_ID: "Ov23li",
    });
    expect(bad.status).toBe(502);
    expect((await bad.json()).error.code).toBe("github_bad_answer");
  });

  it("refuses every call when the site has no client id, or a different one", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const unset = await worker.fetch(post("/api/github/device/code", { client_id: "Ov23li" }), {});
    expect(unset.status).toBe(503);
    expect((await unset.json()).error.code).toBe("relay_not_configured");

    const other = await worker.fetch(post("/api/github/device/code", { client_id: "Ov23other" }), {
      GITHUB_CLIENT_ID: "Ov23li",
    });
    expect(other.status).toBe(403);
    expect((await other.json()).error.code).toBe("client_id_forbidden");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
