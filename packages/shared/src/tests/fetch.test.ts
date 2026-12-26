import { describe, expect, it } from "vitest";
import { bindFetch } from "../fetch";

function fakeFetch(): typeof fetch {
  return function (this: unknown) {
    if (this !== globalThis) {
      throw new TypeError("Illegal invocation");
    }
    return Promise.resolve(new Response("ok"));
  } as unknown as typeof fetch;
}

describe("N-07 bindFetch keeps a valid receiver", () => {
  it("works when the result is called as an object method", async () => {
    const holder = { call: bindFetch(fakeFetch()) };
    const response = await holder.call("https://example.test");
    expect(await response.text()).toBe("ok");
  });

  it("works when the result is called detached", async () => {
    const bound = bindFetch(fakeFetch());
    const call = bound;
    const response = await call("https://example.test");
    expect(await response.text()).toBe("ok");
  });
});
