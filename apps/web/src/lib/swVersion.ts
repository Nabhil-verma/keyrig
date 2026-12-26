export const SW_BUILD_PLACEHOLDER = "__KEYRIG_BUILD_ID__";

/** P5-08: put one build id into the service worker cache name. */
export function stampServiceWorker(source: string, buildId: string): string {
  const id = buildId.trim().length > 0 ? buildId.trim() : "dev";
  return source.split(SW_BUILD_PLACEHOLDER).join(id);
}
