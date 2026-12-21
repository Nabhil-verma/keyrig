import { flushSync } from "react-dom";

/** A point in the viewport where the theme reveal starts (UX-06). */
export interface ThemeOrigin {
  x: number;
  y: number;
}

interface ViewTransition {
  ready: Promise<void>;
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => ViewTransition;
};

/** The distance from a point to the farthest viewport corner. */
export function themeRevealRadius(x: number, y: number, width: number, height: number): number {
  return Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
}

/** Use the pointer point, or the centre of the control for a keyboard action. */
export function themeOriginFromEvent(event: {
  clientX: number;
  clientY: number;
  detail: number;
  currentTarget: Element;
}): ThemeOrigin {
  if (event.detail !== 0) {
    return { x: event.clientX, y: event.clientY };
  }
  const rect = event.currentTarget.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/**
 * Run a theme or Mode change behind the circular view transition (UX-06).
 * Without View Transitions, or with reduced motion, the change applies at once.
 */
export function startThemeTransition(
  apply: () => void,
  reduced: boolean,
  origin: ThemeOrigin,
): void {
  if (typeof document === "undefined" || typeof window === "undefined" || reduced) {
    apply();
    return;
  }
  const viewDocument = document as ViewTransitionDocument;
  if (typeof viewDocument.startViewTransition !== "function") {
    apply();
    return;
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const x = Math.min(width, Math.max(0, origin.x));
  const y = Math.min(height, Math.max(0, origin.y));
  const r = themeRevealRadius(x, y, width, height);
  const transition = viewDocument.startViewTransition(() => flushSync(apply));
  transition.ready
    .then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        {
          duration: 520,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      ),
    )
    .catch(() => {});
}
