---
name: Guardian KYA
description: Pre-flight AI security for agentic wallets, drawn as a signal bench.
colors:
  ground: "#0c100e"
  line: "#26302b"
  line-strong: "#3a463f"
  ink: "#e4ece6"
  ink-dim: "#a6b3ab"
  ink-faint: "#85928a"
  accent: "#7fe0a0"
  safe: "#7fe0a0"
  caution: "#e8b04a"
  danger: "#f07a62"
typography:
  display:
    fontFamily: "Sofia Sans Condensed, system-ui, sans-serif"
    fontSize: "5.5rem"
    fontWeight: 600
    lineHeight: 0.92
    letterSpacing: "0.01em"
  display-md:
    fontFamily: "Sofia Sans Condensed, system-ui, sans-serif"
    fontSize: "4.5rem"
    fontWeight: 600
    lineHeight: 0.92
    letterSpacing: "0.01em"
  display-sm:
    fontFamily: "Sofia Sans Condensed, system-ui, sans-serif"
    fontSize: "3.25rem"
    fontWeight: 600
    lineHeight: 0.92
    letterSpacing: "0.01em"
  verdict:
    fontFamily: "Sofia Sans Condensed, system-ui, sans-serif"
    fontSize: "3.5rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.06em"
  headline:
    fontFamily: "Sofia Sans Condensed, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: "0.08em"
  headline-sm:
    fontFamily: "Sofia Sans Condensed, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.08em"
  headline-dialog:
    fontFamily: "Sofia Sans Condensed, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.08em"
  title-lg:
    fontFamily: "Sofia Sans Condensed, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.08em"
  title-md:
    fontFamily: "Sofia Sans Condensed, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 600
    lineHeight: 1.375
    letterSpacing: "0.08em"
  title-sm:
    fontFamily: "Sofia Sans Condensed, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.375
    letterSpacing: "0.08em"
  body-lead:
    fontFamily: "Sofia Sans, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: "Sofia Sans, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.625
  body-sm:
    fontFamily: "Sofia Sans, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.625
  label-lg:
    fontFamily: "Sofia Sans Condensed, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.08em"
  label:
    fontFamily: "Sofia Sans Condensed, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: "0.1em"
  caption:
    fontFamily: "Sofia Sans, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
  readout-lg:
    fontFamily: "Martian Mono, ui-monospace, monospace"
    fontSize: "40px"
    fontWeight: 500
    lineHeight: 1.1
    fontFeature: "tnum"
  readout:
    fontFamily: "Martian Mono, ui-monospace, monospace"
    fontSize: "24px"
    fontWeight: 400
    lineHeight: 1.33
    fontFeature: "tnum"
  readout-sm:
    fontFamily: "Martian Mono, ui-monospace, monospace"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.5
  readout-input:
    fontFamily: "Martian Mono, ui-monospace, monospace"
    fontSize: "11.5px"
    fontWeight: 400
    lineHeight: 1.625
  readout-xs:
    fontFamily: "Martian Mono, ui-monospace, monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0.08em"
rounded:
  none: "0px"
spacing:
  gutter-sm: "20px"
  gutter-md: "32px"
  gutter-lg: "48px"
  section: "80px"
  section-lg: "96px"
  rule-row: "14px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.ground}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.none}"
    padding: "10px 20px"
  button-primary-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "8px 16px"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.ink-dim}"
    padding: "4px 0"
  button-quiet-hover:
    textColor: "{colors.ink}"
  input-probe:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.readout-input}"
    rounded: "{rounded.none}"
    padding: "12px 16px"
  tab:
    backgroundColor: "transparent"
    textColor: "{colors.ink-dim}"
    padding: "4px 0 12px"
  tab-active:
    textColor: "{colors.ink}"
---

# Design System: Guardian KYA

<!-- impeccable:design-map -->
Name: Guardian KYA
Colors: primary: accent #7fe0a0; neutral: ground #0c100e; state: safe #7fe0a0; neutral: line #26302b; neutral: line-strong #3a463f; neutral: ink #e4ece6; neutral: ink-dim #a6b3ab (+3 more in the sidecar)
Fonts: Sofia Sans Condensed (display, display-md, display-sm, verdict, headline, headline-sm, headline-dialog, title-lg, title-md, title-sm, label-lg, label); Sofia Sans (body-lead, body, body-sm, caption); Martian Mono (readout-lg, readout, readout-sm, readout-input, readout-xs)
Spacing: gutter-sm 20px, gutter-md 32px, gutter-lg 48px, section 80px, section-lg 96px, rule-row 14px
Radius: none 0px
North Star: "The Signal Bench"
Rules:
- The One Phosphor Rule. There is one accent.
- The Labelled State Rule. Amber and red never appear without a word (SAFE / CAUTION / DANGER, a severity, an error message) and, for verdicts, a shield icon.
- The Hex Export Rule. Colours are plain hex in `globals.css` and mirrored in `src/lib/theme.ts`.
- The Measured-Only Mono Rule. Martian Mono is for values a machine produced: scores, hashes, addresses, calldata, code, measurements.
- The Engraved Caps Rule. Everything that names a thing (headings, buttons, labels) is Sofia Sans Condensed in uppercase with tracking (0.08–0.1em, tighter at display size).
- The Flat Glass Rule. Nothing in the page flow casts a shadow or sits on a fill.
Elevation:
- Menu lift: 0 18px 40px -12px rgba(0,0,0,0.7)
- Dialog lift: 0 30px 80px -20px rgba(0,0,0,0.8)
Don't:
- Don't use gradients.
- Don't put sections or lists in filled boxes or card grids; the passport card is the one framed object because it is exported as an image.
- Don't add a second accent hue, or use amber or red as decoration.
- Don't round corners or add glow halos around the accent.
- Don't use Martian Mono for headings or prose, or set prose in caps.
- Don't add shadows to anything in the page flow; only floating overlays lift.
Do:
- Do organise with space, type and 1px hairlines in Graticule (line) or Bezel Edge (line-strong).
- Do keep every surface on CRT Glass (ground) and every corner square (0px).
- Do give every button and link the sweep: left-to-right fill or underline, 0.42s, `cubic-bezier(0.16, 1, 0.3, 1)`.
- (+4 more)
Map: src/lib/theme.ts
Full: .impeccable/design-full.md (read a section when you need its detail)
