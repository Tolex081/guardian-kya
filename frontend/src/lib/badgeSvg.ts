/**
 * KYA Shield badge (`GET /api/badge/[targetHash]`), drawn as a standalone SVG in the Signal Bench
 * palette. It is rendered by GitHub's image proxy and other Markdown viewers, which load no web
 * fonts, so it uses a system monospace stack and pins every text run with `textLength`.
 */
import type { RiskLevelName } from "./contract";
import { T } from "./theme";

export type BadgeState = { kind: "audited"; level: RiskLevelName; count: number } | { kind: "unverified" } | { kind: "unavailable" } | { kind: "invalid" };

const LABEL = "GUARDIAN KYA";
const H = 22;
const FONT_SIZE = 11;
/** Advance width of one monospace glyph at 11px (0.6em) plus the letter-spacing we draw with. */
const CHAR_W = 6.6 + 0.4;
const PAD = 8;
const ICON_W = 18;

const VALUE: Record<RiskLevelName, string> = {
  SAFE: "VERIFIED SAFE",
  CAUTION: "CAUTION",
  DANGER: "DANGER BLOCKED",
};

const FILL: Record<RiskLevelName, string> = { SAFE: T.safe, CAUTION: T.caution, DANGER: T.danger };

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function badgeText(state: BadgeState): string {
  switch (state.kind) {
    case "audited":
      return `${VALUE[state.level]} · ${state.count}x`;
    case "unverified":
      return "UNVERIFIED · SCAN KYA";
    case "unavailable":
      return "STATUS UNAVAILABLE";
    case "invalid":
      return "INVALID TARGET";
  }
}

export function renderBadgeSvg(state: BadgeState): string {
  const value = badgeText(state);
  const valueFill = state.kind === "audited" ? FILL[state.level] : T.line;
  const valueInk = state.kind === "audited" ? T.ground : state.kind === "unverified" ? T.caution : T.inkDim;
  const iconStroke = state.kind === "audited" ? FILL[state.level] : T.accent;

  const labelW = Math.round(LABEL.length * CHAR_W);
  const valueW = Math.round(value.length * CHAR_W);
  const leftW = PAD + ICON_W + labelW + PAD;
  const rightW = PAD + valueW + PAD;
  const W = leftW + rightW;
  const textY = 15;
  const aria = `Guardian KYA: ${value}`;

  // Shield glyph (10 x 12) with a check for SAFE, a bang for CAUTION/DANGER, a dot otherwise.
  const glyph =
    state.kind === "audited" && state.level === "SAFE"
      ? `<path d="M11.3 11.1l1.9 1.9 3.4-3.6" fill="none" stroke="${iconStroke}" stroke-width="1.3" stroke-linecap="square"/>`
      : state.kind === "audited"
        ? `<path d="M14 8.2v3.6M14 13.4v.9" stroke="${iconStroke}" stroke-width="1.3"/>`
        : `<rect x="13.4" y="10.4" width="1.2" height="1.2" fill="${iconStroke}"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}">
<title>${esc(aria)}</title>
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="2" fill="${T.ground}" stroke="${T.lineStrong}"/>
<rect x="${leftW}" y="0.5" width="${rightW - 0.5}" height="${H - 1}" fill="${valueFill}"/>
<path d="M${W - 2.5} 0.5a2 2 0 0 1 2 2v${H - 5}a2 2 0 0 1-2 2" fill="none" stroke="${valueFill}"/>
<line x1="${PAD}" x2="${leftW - PAD}" y1="${H - 3.5}" y2="${H - 3.5}" stroke="${T.line}" stroke-dasharray="1 3"/>
<path d="M14 4.6l5 1.9v4c0 3.1-2.1 5.3-5 6.7-2.9-1.4-5-3.6-5-6.7v-4z" fill="none" stroke="${iconStroke}" stroke-width="1.2"/>
${glyph}
<g font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,'DejaVu Sans Mono','Liberation Mono',monospace" font-size="${FONT_SIZE}" font-weight="700" letter-spacing="0.4">
<text x="${PAD + ICON_W}" y="${textY}" fill="${T.ink}" textLength="${labelW}" lengthAdjust="spacingAndGlyphs">${LABEL}</text>
<text x="${leftW + PAD}" y="${textY}" fill="${valueInk}" textLength="${valueW}" lengthAdjust="spacingAndGlyphs">${esc(value)}</text>
</g>
</svg>`;
}
