import { useEffect, useState } from "react";
import type { Variants } from "framer-motion";
import { useSettings } from "../stores/settings";

/** A calm ease-out curve. Every reveal in the web app uses it. */
export const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE_OUT } },
};

/** A parent variant that reveals its children one after another. */
export function stagger(gap = 0.08, delay = 0.05): Variants {
  return {
    hidden: {},
    show: { transition: { staggerChildren: gap, delayChildren: delay } },
  };
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function systemReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(REDUCED_QUERY).matches
  );
}

/** The device setting, the app setting, or both. It updates when either changes. */
export function useReducedMotionPreference(): boolean {
  const settings = useSettings();
  const [system, setSystem] = useState(systemReducedMotion);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      return;
    }
    const query = window.matchMedia(REDUCED_QUERY);
    const update = (): void => setSystem(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return system || settings.motion === "reduced";
}
