import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

const sources = [
  ["development meta", read("../../index.html")],
  ["Netlify headers", read("../../public/_headers")],
  ["Vercel headers", read("../../vercel.json")],
] as const;

const CONNECT_HOSTS = [
  "https://api.openai.com",
  "https://api.anthropic.com",
  "https://freebuff.com",
  "https://models.dev",
  "https://api.groq.com",
  "https://api.x.ai",
  "https://generativelanguage.googleapis.com",
  "https://api.deepseek.com",
  "https://openrouter.ai",
  "https://api.cloudflare.com",
  "https://ai-gateway.kilo.ai",
  "https://api.github.com",
  "https://accounts.google.com",
] as const;

describe("P5-01 and P5-09 the Content-Security-Policy keeps the known hosts", () => {
  it.each(sources)("allows the catalog host in the %s", (_name, text) => {
    expect(text).toContain("connect-src");
    expect(text).toContain("https://models.dev");
  });

  it.each(sources)("allows every bundled provider host in the %s", (_name, text) => {
    expect(text).toContain("connect-src");
    for (const host of CONNECT_HOSTS) {
      expect(text).toContain(host);
    }
  });

  it.each(sources)("allows HTTPS for remote MCP and custom base URLs in the %s", (_name, text) => {
    expect(text).toMatch(/connect-src[^;]*\shttps:\s/);
  });

  it.each(sources)("allows the Google script and frame in the %s", (_name, text) => {
    expect(text).toContain("script-src 'self' https://accounts.google.com");
    expect(text).toContain("frame-src 'self' blob: https://accounts.google.com");
  });

  it.each(sources)("allows the captcha script and frame in the %s (D-07)", (_name, text) => {
    expect(text).toMatch(/script-src[^;]*https:\/\/challenges\.cloudflare\.com/);
    expect(text).toMatch(/frame-src[^;]*https:\/\/challenges\.cloudflare\.com/);
  });

  it.each(sources)("uses no unsafe script source in the %s", (_name, text) => {
    expect(text).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(text).not.toContain("unsafe-eval");
  });
});

describe("finding 5 the HSTS header uses a short max-age without preload", () => {
  const configs = [
    ["Netlify headers", read("../../public/_headers")],
    ["Vercel headers", read("../../vercel.json")],
  ] as const;

  it.each(configs)("sets Strict-Transport-Security in the %s", (_name, text) => {
    expect(text).toMatch(/strict-transport-security/i);
    expect(text).toContain("max-age=300");
    expect(text.toLowerCase()).not.toContain("preload");
  });
});
