/**
 * Signal Bench palette as plain hex. Components that are exported as images (html2canvas) or drive
 * Motion colour tweens read these values directly; globals.css mirrors them as Tailwind tokens.
 */
export const T = {
  ground: "#0C100E",
  line: "#26302B",
  lineStrong: "#3A463F",
  ink: "#E4ECE6",
  inkDim: "#A6B3AB",
  inkFaint: "#85928A",
  accent: "#7FE0A0",
  accentTint: "rgba(127, 224, 160, 0.10)",
  safe: "#7FE0A0",
  caution: "#E8B04A",
  danger: "#F07A62",
} as const;

export const FONT_DISPLAY = "var(--font-sofia-condensed), 'Sofia Sans Condensed', system-ui, sans-serif";
export const FONT_TEXT = "var(--font-sofia), 'Sofia Sans', system-ui, sans-serif";
export const FONT_MONO = "var(--font-martian), 'Martian Mono', ui-monospace, monospace";

/** One easing for the whole page: exponential ease-out. */
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
