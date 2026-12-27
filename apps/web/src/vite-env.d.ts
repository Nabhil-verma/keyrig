/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** D-07: the public Cloudflare Turnstile site key for the captcha widget. */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}
