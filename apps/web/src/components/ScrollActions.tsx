import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "../app/router";
import { EASE_OUT } from "../lib/motion";
import { Icon } from "./ui/Icon";

/**
 * Two actions that appear once the visitor scrolls past the hero. They stay in
 * reach for the rest of the page, so a reader can open the app without a trip
 * back to the top. The actions hide again when the page returns to the top.
 */
export function ScrollActions() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = (): void => {
      setVisible(window.scrollY > 560);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          className="hp-scroll-actions"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 18 }}
          transition={{ duration: 0.3, ease: EASE_OUT }}
        >
          <Link to="/app" className="btn btn--primary btn--glow">
            Open keyrig
            <Icon name="arrow" size={14} />
          </Link>
          <Link to="/security" className="btn btn--ghost">
            Security
          </Link>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
