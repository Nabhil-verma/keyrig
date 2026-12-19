/**
 * Motion policy for the 3D scenes (BR-01, UX-06).
 *
 * A scene stops its animation when the app Motion setting is reduced or the
 * system asks for reduced motion. The scene listens for both changes.
 */

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Combine the app Motion setting with the system reduced-motion preference. */
export function isSceneMotionReduced(appMotion: string | null | undefined, systemReduced: boolean): boolean {
  return appMotion === "reduced" || systemReduced;
}

/** Read the current motion state. Without a document, motion is not reduced. */
export function readSceneMotionReduced(): boolean {
  if (
    typeof document === "undefined" ||
    typeof window === "undefined" ||
    document.documentElement === undefined
  ) {
    return false;
  }
  const system =
    typeof window.matchMedia === "function" &&
    window.matchMedia(REDUCED_MOTION_QUERY).matches === true;
  return isSceneMotionReduced(document.documentElement.dataset.motion, system);
}

/** Call onChange when the app Motion setting or the system preference changes. */
export function observeSceneMotion(onChange: () => void): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
    return () => {};
  }
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-motion"],
  });
  const query =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(REDUCED_MOTION_QUERY)
      : null;
  query?.addEventListener("change", onChange);
  return () => {
    observer.disconnect();
    query?.removeEventListener("change", onChange);
  };
}
