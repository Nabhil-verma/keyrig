/**
 * D-07: the captcha applies only when a suggestion or a bug report goes to the
 * backend. A local suggestion sends nothing, so local mode stays complete offline.
 */
type SubmitMode = "loading" | "remote" | "local" | "off" | "error";

export function captchaNeededFor(mode: SubmitMode): boolean {
  return mode === "remote";
}
