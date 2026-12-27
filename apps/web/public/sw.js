// PV-01: keyrig starts offline from the app shell.
//
// Only the app shell and static build assets are cached: the HTML, the
// manifest, the theme file and the bundled assets. API responses, keys and
// vault data are never cached. The vault is encrypted in localStorage, which
// this worker does not read. A new deploy stamps a new cache name, so the old
// shell is removed on activation.

const CACHE = "keyrig-shell-__KEYRIG_BUILD_ID__";
const SHELL = ["/", "/index.html", "/theme-init.js", "/manifest.webmanifest"];
const SHELL_PATHS = new Set(SHELL);
const CACHEABLE_PREFIXES = ["/assets/", "/fonts/", "/brand/"];

function isCacheable(pathname) {
  return (
    SHELL_PATHS.has(pathname) ||
    CACHEABLE_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

// The hosted unlock page and files with an extension are not app shell routes.
function isAppRoute(pathname) {
  return pathname !== "/hosted" && !/\.[a-z0-9]+$/i.test(pathname);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") {
    return;
  }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  // Never cache an API response. The hosted model and the backend use /api/.
  if (url.pathname.startsWith("/api/")) {
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === "basic" && isAppRoute(url.pathname)) {
            const copy = response.clone();
            void caches.open(CACHE).then((cache) => cache.put("/index.html", copy));
          }
          return response;
        })
        .catch(() => caches.match("/index.html").then((cached) => cached ?? Response.error())),
    );
    return;
  }
  // Do not intercept or cache any other same-origin path.
  if (!isCacheable(url.pathname)) {
    return;
  }
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached !== undefined) {
        return cached;
      }
      return fetch(request).then((response) => {
        if (response.ok && response.type === "basic") {
          const copy = response.clone();
          void caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
