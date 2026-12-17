import type { KeyboardEvent } from "react";
import { useRef } from "react";
import { PALETTES, paletteForKey, type PaletteId } from "../lib/palettes";
import { Icon } from "./ui/Icon";

interface ThemePickerProps {
  value: PaletteId;
  onChange: (palette: PaletteId) => void;
}

/** The nine theme cards. Tab enters the group and arrow keys move the selection (UX-06). */
export function ThemePicker({ value, onChange }: ThemePickerProps) {
  const cards = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const next = paletteForKey(value, event.key);
    if (next === null) {
      return;
    }
    event.preventDefault();
    if (next !== value) {
      onChange(next);
    }
    const index = PALETTES.findIndex((palette) => palette.id === next);
    cards.current[index]?.focus();
  };

  return (
    <div className="field theme-picker">
      <span className="field-label" id="theme-picker-label">
        Theme
      </span>
      <div className="theme-grid" role="radiogroup" aria-labelledby="theme-picker-label" onKeyDown={onKeyDown}>
        {PALETTES.map((palette, index) => {
          const selected = palette.id === value;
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
              onClick={() => {
                if (!selected) {
                  onChange(palette.id);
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
