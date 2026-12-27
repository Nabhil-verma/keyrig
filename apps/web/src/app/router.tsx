import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from "react";

export const APP_SECTIONS = ["keys", "providers", "appearance", "chat", "connections", "account"] as const;
export type AppSection = (typeof APP_SECTIONS)[number];

/** The pages of the web app. Any other path shows the not-found page. */
export type Route =
  | "/"
  | "/providers"
  | "/security"
  | "/marketplace"
  | "/requests"
  | "/help"
  | "/app"
  | "/app/chat"
  | "/app/arena"
  | "/app/settings"
  | `/app/settings/${AppSection}`
  | "not-found";

export type WorkspaceView = "home" | "chat" | "arena" | "settings";

const KNOWN_PATHS: readonly string[] = [
  "/",
  "/providers",
  "/security",
  "/marketplace",
  "/requests",
  "/help",
  "/app",
  "/app/chat",
  "/app/arena",
  "/app/settings",
];
const NAVIGATE_EVENT = "keyrig:navigate";

function readPath(): string {
  const path = window.location.pathname.replace(/\/+$/, "");
  return path.length === 0 ? "/" : path;
}

/** `/settings` and `/app?view=chat` move to the new paths without a reload. */
function normalizeLegacyPath(): void {
  const url = new URL(window.location.href);
  let next = url.pathname.replace(/\/+$/, "") || "/";
  if (next === "/settings") {
    next = "/app/settings";
  }
  if (next === "/app") {
    const view = url.searchParams.get("view");
    if (view === "chat" || view === "arena") {
      next = `/app/${view}`;
    }
  }
  if (next !== url.pathname || (next === "/app" && url.search.length > 0)) {
    window.history.replaceState(window.history.state, "", next);
  }
}

function resolveRoute(path: string): Route {
  if (KNOWN_PATHS.includes(path)) {
    return path as Route;
  }
  const settingsPrefix = "/app/settings/";
  if (path.startsWith(settingsPrefix)) {
    const section = path.slice(settingsPrefix.length);
    if ((APP_SECTIONS as readonly string[]).includes(section)) {
      return path as Route;
    }
  }
  return "not-found";
}

function currentPath(): string {
  normalizeLegacyPath();
  return readPath();
}

/** Returns the current page and updates when the history changes. */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => resolveRoute(currentPath()));

  useEffect(() => {
    const sync = (): void => setRoute(resolveRoute(currentPath()));
    window.addEventListener("popstate", sync);
    window.addEventListener(NAVIGATE_EVENT, sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener(NAVIGATE_EVENT, sync);
    };
  }, []);

  return route;
}

/** The app view for a route. A public route returns null. */
export function appView(route: Route): WorkspaceView | null {
  if (route === "/app") {
    return "home";
  }
  if (route === "/app/chat") {
    return "chat";
  }
  if (route === "/app/arena") {
    return "arena";
  }
  if (route === "/app/settings" || route.startsWith("/app/settings/")) {
    return "settings";
  }
  return null;
}

export function navigate(to: Route): void {
  normalizeLegacyPath();
  if (readPath() !== to) {
    window.history.pushState(null, "", to);
  }
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
  window.scrollTo(0, 0);
}

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  to: Route;
}

/** A link that changes the page without a reload. Modified clicks keep the browser default. */
export function Link({ to, onClick, ...rest }: LinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>): void => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    navigate(to);
  };
  return <a href={to} {...rest} onClick={handleClick} />;
}
