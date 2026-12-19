import type { KeyboardEvent } from "react";
import { useEffect, useRef } from "react";
import { PALETTES, paletteForKey, type PaletteId } from "../lib/palettes";
import { themeOriginFromEvent, type ThemeOrigin } from "../lib/themeTransition";
import { Icon } from "./ui/Icon";

interface ThemePickerProps {
  value: PaletteId;
  onChange: (palette: PaletteId, origin?: ThemeOrigin) => void;
}

/** The nine theme cards. Tab enters the group and arrow keys move the selection (UX-06). */
export function ThemePicker({ value, onChange }: ThemePickerProps) {
  const cards = useRef<Array<HTMLButtonElement | null>>([]);
  // A theme change runs behind a view transition, so the prop lags a fast key
  // sequence. Read and update the pending choice first (UX-06).
  const pending = useRef<PaletteId | null>(null);
  const current = pending.current ?? value;

  useEffect(() => {
    if (pending.current === value) {
      pending.current = null;
    }
  }, [value]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const active = pending.current ?? value;
    const next = paletteForKey(active, event.key);
    if (next === null) {
      return;
    }
    event.preventDefault();
    const index = PALETTES.findIndex((palette) => palette.id === next);
    const nextCard = cards.current[index];
    const rect = nextCard?.getBoundingClientRect();
    const origin =
      rect !== undefined
        ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
        : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    if (next !== active) {
      pending.current = next === value ? null : next;
      onChange(next, origin);
    }
    nextCard?.focus();
  };

  return (
    <div className="field theme-picker">
      <span className="field-label" id="theme-picker-label">
        Theme
      </span>
      <div className="theme-grid" role="radiogroup" aria-labelledby="theme-picker-label" onKeyDown={onKeyDown}>
        {PALETTES.map((palette, index) => {
          const selected = palette.id === current;
          return (
            <button
              key={palette.id}
              ref={(node) => {
                cards.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected ? 0 : -1}
              className="theme-card"
              onClick={(event) => {
                const active = pending.current ?? value;
                if (palette.id !== active) {
                  pending.current = palette.id === value ? null : palette.id;
                  onChange(palette.id, themeOriginFromEvent(event));
                }
              }}
            >
              <span className="theme-card-art" data-palette={palette.id} data-theme="dark" aria-hidden="true">
                <span className="theme-card-glow" />
                <span className="theme-card-mini">
                  <span className="theme-card-link" />
                  <span className="theme-card-key" />
                </span>
              </span>
              <span className="theme-card-copy">
                <span className="theme-card-name">{palette.name}</span>
                <span className="theme-card-note">{palette.description}</span>
              </span>
              {selected ? (
                <span className="theme-card-check" aria-hidden="true">
                  <Icon name="check" size={12} />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
