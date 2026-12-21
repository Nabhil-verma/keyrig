import { useEffect, useRef } from "react";
import { isEffectOn, useReducedMotionPreference, useSettings, writeSettings } from "../../stores/settings";
import { Icon } from "../../components/ui/Icon";
import { ThemePicker } from "../../components/ThemePicker";
import { hasAccentContrast } from "../../lib/contrast";
import { isDarkOnlyPalette, type PaletteId } from "../../lib/palettes";
import {
  startThemeTransition,
  themeOriginFromEvent,
  type ThemeOrigin,
} from "../../lib/themeTransition";
import { Section } from "./Section";

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  hint,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T, origin?: ThemeOrigin) => void;
  disabled?: boolean;
  hint?: string | undefined;
}) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="segmented" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className="segmented-item"
            aria-pressed={value === option.value}
            disabled={disabled}
            onClick={(event) => onChange(option.value, themeOriginFromEvent(event))}
          >
            {option.label}
          </button>
        ))}
      </div>
      {hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

/** Read a token that the selected theme wrote to the document (UX-06). */
function readColourToken(name: string): string {
  if (typeof window === "undefined" || typeof window.getComputedStyle !== "function") {
    return "";
  }
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function AppearanceSection() {
  const settings = useSettings();
  // Mode changes run behind a view transition, so the saved value lags a fast
  // click sequence. Read and update the pending choice first (UX-06).
  const modePending = useRef<"dark" | "light" | "system" | null>(null);
  const modeValue = modePending.current ?? settings.theme;
  const reducedMotion = useReducedMotionPreference();
  const darkOnly = isDarkOnlyPalette(settings.palette);
  const legacy = settings.palette === "legacy";
  const cursorOn = isEffectOn(settings, "cursor");
  const clickOn = isEffectOn(settings, "click");
  const themeKeyColour = readColourToken("--amber") || "#000000";
  const colourValue = settings.accent ?? themeKeyColour;
  const surface = readColourToken("--surface");
  const weakAccent = settings.accent !== null && surface.length > 0 && !hasAccentContrast(settings.accent, surface);

  const reveal = (apply: () => void, origin?: ThemeOrigin): void => {
    const point = origin ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    startThemeTransition(apply, reducedMotion, point);
  };

  useEffect(() => {
    if (modePending.current === settings.theme) {
      modePending.current = null;
    }
  }, [settings.theme]);

  const choosePalette = (palette: PaletteId, origin?: ThemeOrigin): void => {
    reveal(() => writeSettings({ palette }), origin);
  };

  return (
    <Section
      id="appearance"
      eyebrow="Appearance"
      title="How keyrig looks"
      text="The theme, the mode, the motion, the density and the accent stay on this device."
    >
      <ThemePicker value={settings.palette} onChange={choosePalette} />
      <Segmented
        label="Mode"
        value={modeValue}
        disabled={darkOnly}
        hint={darkOnly ? "This theme has a dark mode only." : undefined}
        onChange={(theme, origin) => {
          const active = modePending.current ?? settings.theme;
          if (theme === active) {
            return;
          }
          modePending.current = theme === settings.theme ? null : theme;
          reveal(() => writeSettings({ theme }), origin);
        }}
        options={[
          { value: "dark", label: "Dark" },
          { value: "light", label: "Light" },
          { value: "system", label: "System" },
        ]}
      />

      <div className="settings-row">
        <div className="settings-row-copy">
          <strong>Cursor effect</strong>
          <p>A small mark follows the pointer in themes that have a cursor effect.</p>
        </div>
        <button
          type="button"
          className="settings-switch"
          aria-label="Cursor effect"
          aria-pressed={cursorOn}
          disabled={legacy}
          onClick={() => writeSettings({ cursorFx: settings.cursorFx === "on" ? "off" : "on" })}
        >
          <span className="settings-switch-dot" />
          {cursorOn ? "On" : "Off"}
        </button>
      </div>

      <div className="settings-row">
        <div className="settings-row-copy">
          <strong>Click effect</strong>
          <p>A small burst shows at the click point in themes that have a click effect.</p>
        </div>
        <button
          type="button"
          className="settings-switch"
          aria-label="Click effect"
          aria-pressed={clickOn}
          disabled={legacy}
          onClick={() => writeSettings({ clickFx: settings.clickFx === "on" ? "off" : "on" })}
        >
          <span className="settings-switch-dot" />
          {clickOn ? "On" : "Off"}
        </button>
      </div>

      {legacy || reducedMotion ? (
        <div className="hint-group">
          {legacy ? (
            <>
              <p className="hint">Legacy sets the effects to off. You can turn them on.</p>
              <p className="hint">Choose another theme to use them.</p>
            </>
          ) : null}
          {reducedMotion ? <p className="hint">Reduced motion stops all effects.</p> : null}
        </div>
      ) : null}

      <Segmented
        label="Motion"
        value={settings.motion}
        onChange={(motion) => writeSettings({ motion })}
        options={[
          { value: "full", label: "Full" },
          { value: "reduced", label: "Reduced" },
        ]}
      />
      <Segmented
        label="Density"
        value={settings.density}
        onChange={(density) => writeSettings({ density })}
        options={[
          { value: "comfortable", label: "Comfortable" },
          { value: "compact", label: "Compact" },
        ]}
      />
      <Segmented
        label="Font size"
        value={settings.fontSize}
        onChange={(fontSize) => writeSettings({ fontSize })}
        options={[
          { value: "small", label: "Small" },
          { value: "medium", label: "Medium" },
          { value: "large", label: "Large" },
        ]}
      />
      <Segmented
        label="Layout width"
        value={settings.layoutWidth}
        onChange={(layoutWidth) => writeSettings({ layoutWidth })}
        options={[
          { value: "cozy", label: "Cozy" },
          { value: "wide", label: "Wide" },
        ]}
      />
      <Segmented
        label="Accent contrast"
        value={settings.accentContrast}
        onChange={(accentContrast) => writeSettings({ accentContrast })}
        options={[
          { value: "normal", label: "Normal" },
          { value: "high", label: "High" },
        ]}
      />
      <p className="hint">
        A high contrast makes the key and link lines stronger. It does not change their meaning.
      </p>

      <div className="field">
        <label htmlFor="accent">Accent</label>
        <div className="settings-accent">
          <input
            id="accent"
            type="color"
            className="settings-color"
            value={colourValue}
            onChange={(event) => writeSettings({ accent: event.target.value })}
          />
          <span className="mono settings-accent-value">{colourValue}</span>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={settings.accent === null}
            onClick={() => writeSettings({ accent: null })}
          >
            Reset
          </button>
        </div>
        {weakAccent ? (
          <p className="settings-warn" role="status">
            <Icon name="alert" size={12} />
            This accent is hard to see. Choose a different colour.
          </p>
        ) : null}
        <p className="hint">
          The key colour follows the theme. A custom accent replaces the key colour. The link colour stays the
          same.
        </p>
      </div>
    </Section>
  );
}
