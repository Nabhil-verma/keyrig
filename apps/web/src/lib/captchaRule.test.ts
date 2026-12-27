import { describe, expect, it } from "vitest";
import { captchaNeededFor } from "./captchaRule";

describe("D-07 the captcha applies only to a backend submission", () => {
  it("D-07 asks for a captcha only when the item goes to the backend", () => {
    expect(captchaNeededFor("remote")).toBe(true);
    expect(captchaNeededFor("local")).toBe(false);
    expect(captchaNeededFor("off")).toBe(false);
    expect(captchaNeededFor("loading")).toBe(false);
    expect(captchaNeededFor("error")).toBe(false);
  });
});
