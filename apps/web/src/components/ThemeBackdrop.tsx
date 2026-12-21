import { useEffect } from "react";

/** The page backdrop: one gradient layer and one glow layer (BR-01). */
export function ThemeBackdrop() {
  // The ambient glow pauses while the tab is hidden (BR-01).
  useEffect(() => {
    const root = document.documentElement;
    const onVisibility = () => {
      if (document.hidden) {
        root.dataset.tabHidden = "true";
      } else {
        delete root.dataset.tabHidden;
      }
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      delete root.dataset.tabHidden;
    };
  }, []);

  return (
    <div className="theme-backdrop" aria-hidden="true">
      <i />
    </div>
  );
}
