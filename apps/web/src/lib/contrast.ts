/** Contrast checks for a custom accent colour (UX-06, WCAG 2.1). */

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseHexColour(value: string): Rgb | null {
  const match = /^#([0-9a-f]{6})$/i.exec(value.trim());
  const digits = match?.[1];
  if (!digits) {
    return null;
  }
  const n = Number.parseInt(digits, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function channel(value: number): number {
  const v = value / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Return the contrast ratio of two six digit hex colours. Return null for a bad value. */
export function contrastRatio(foreground: string, background: string): number | null {
  const fg = parseHexColour(foreground);
  const bg = parseHexColour(background);
  if (!fg || !bg) {
    return null;
  }
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** A custom accent needs 3:1 against the surface. */
export function hasAccentContrast(accent: string, surface: string, minimum = 3): boolean {
  const ratio = contrastRatio(accent, surface);
  return ratio !== null && ratio >= minimum;
}

/** Pick the dark or light text colour with more contrast on a solid accent. */
export function onAccentColour(accent: string): string {
  const darkInk = "#050506";
  const lightInk = "#FFFFFF";
  const darkRatio = contrastRatio(darkInk, accent) ?? 0;
  const lightRatio = contrastRatio(lightInk, accent) ?? 0;
  return darkRatio >= lightRatio ? darkInk : lightInk;
}

/** Mix a six digit hex colour with black. The factor is the share of the colour. */
export function shadeHex(colour: string, factor = 0.82): string {
  const rgb = parseHexColour(colour);
  if (!rgb) {
    return colour;
  }
  const share = Math.min(1, Math.max(0, factor));
  const byte = (value: number): string => Math.round(value * share).toString(16).padStart(2, "0");
  return `#${byte(rgb.r)}${byte(rgb.g)}${byte(rgb.b)}`;
}
