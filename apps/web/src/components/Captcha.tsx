import { useEffect, useRef, useState } from "react";

/**
 * D-07: the Cloudflare Turnstile captcha. The widget loads only on a page that
 * waits for a token. A missing site key shows a clear message and blocks send.
 */

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const SCRIPT_MARK = "data-keyrig-turnstile";

interface TurnstileApi {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      theme: "auto";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ): string;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile !== undefined) {
    return Promise.resolve(window.turnstile);
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[${SCRIPT_MARK}]`);
    const script = existing ?? document.createElement("script");
    const onLoad = (): void => {
      if (window.turnstile !== undefined) {
        resolve(window.turnstile);
      } else {
        reject(new Error("The captcha script did not start."));
      }
    };
    const onError = (): void => {
      script.remove();
      reject(new Error("The captcha script did not load."));
    };
    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
    if (existing === null) {
      script.src = SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.setAttribute(SCRIPT_MARK, "true");
      document.head.appendChild(script);
    }
  });
}

interface CaptchaProps {
  /** Receives the token, or an empty string after expiry. */
  onToken: (token: string) => void;
}

export function Captcha({ onToken }: CaptchaProps) {
  const holder = useRef<HTMLDivElement | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const siteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "").trim();

  useEffect(() => {
    if (siteKey.length === 0) {
      return;
    }
    let cancelled = false;
    let widgetId: string | null = null;
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || holder.current === null) {
          return;
        }
        widgetId = turnstile.render(holder.current, {
          sitekey: siteKey,
          theme: "auto",
          callback: (token) => onToken(token),
          "expired-callback": () => onToken(""),
          "error-callback": () => onToken(""),
        });
      })
      .catch(() => {
        if (!cancelled) {
          setProblem("The captcha did not load. Check the network, then reload the page.");
        }
      });
    return () => {
      cancelled = true;
      if (widgetId !== null && window.turnstile !== undefined) {
        window.turnstile.remove(widgetId);
      }
    };
  }, [siteKey, onToken]);

  if (siteKey.length === 0) {
    return (
      <p className="inline-error callout" role="alert">
        The captcha is not set up on this site. Ask the site owner to set the site key.
      </p>
    );
  }

  return (
    <div>
      <div ref={holder} className="captcha-box" />
      {problem !== null ? (
        <p className="inline-error callout" role="alert">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
