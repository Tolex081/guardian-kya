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

## Overview

**Creative North Star: "The Signal Bench"**

Guardian KYA is drawn as a bench oscilloscope. A scan target is a probed signal; the static scan and the AI judge are two channels on one graticule, and the verdict is the trace locking at the higher of the two. The page is green-black CRT glass with graticule hairlines as its only structure, phosphor-tinted ink, and one calm phosphor accent that marks the live trace and the primary action.

Structure comes from space, type and thin lines. Sections are separated by a single full-width hairline, content sits in a 12-column field on the glass, and lists are ruled rows rather than cards. Nothing sits on a fill: no panels, no glass cards, no gradients, no glow halos. Type does the hierarchy work: engraved condensed caps for everything that names a thing, a humanist sans for prose, and a monospace reserved for values that are measured.

Motion has one grammar, the sweep: every button and link answers hover left to right, the way a trace crosses the screen. The page carries exactly one scroll-driven moment, the signal path down "How a check runs", where each stage locks as the trace reaches it.

**Key Characteristics:**
- One dark theme, one accent (phosphor green); amber and red exist only as labelled verdict states.
- Hairline rules (1px) are the only structural device; no filled containers behind sections.
- Square corners everywhere (0px).
- Sofia Sans Condensed caps for display and labels, Sofia Sans for prose, Martian Mono for readouts only.
- The sweep on every interactive element; one GSAP scroll moment per page.

## Colors

A near-black green ground, three steps of phosphor-tinted ink, two hairline greys, and a single phosphor accent; amber and coral-red are reserved for verdicts.

### Primary
- **Phosphor Trace** (accent): the live trace on the graticule, the primary button fill, the active tab underline, the scroll trace, locked-stage markers, focus outlines, caret, selection, and the logo stroke. It is also the "Demo Mode" indicator dot. Used sparingly; it should be the brightest thing on any screen.

### Neutral
- **CRT Glass** (ground): the page background, the sticky header, menus, and the dialog. Every surface is this one colour.
- **Graticule** (line): the default hairline: section dividers, ruled list rows, the graticule grid, the scroll rail.
- **Bezel Edge** (line-strong): stronger hairlines: input frames, secondary button borders, menu and dialog frames, graticule minor ticks, the verdict divider.
- **Phosphor Ink** (ink): headings, values, primary text.
- **Dim Ink** (ink-dim): prose, explanations, inactive tabs and quiet links at rest, the CH2 trace.
- **Faint Ink** (ink-faint): engraved labels, axis numerals, threshold dashes, footnotes, placeholders.

### Verdict States
- **Safe** (safe): the SAFE verdict. Same value as the accent; it always appears with the word SAFE and a shield icon.
- **Armed Amber** (caution): the CAUTION verdict and "wrong network / no Agent ID" warnings.
- **Warning Coral** (danger): the DANGER verdict, HIGH findings, errors.

### Named Rules
**The One Phosphor Rule.** There is one accent. A second hue on screen must be a verdict or a warning, never decoration.

**The Labelled State Rule.** Amber and red never appear without a word (SAFE / CAUTION / DANGER, a severity, an error message) and, for verdicts, a shield icon. Colour alone never carries state.

**The Hex Export Rule.** Colours are plain hex in `globals.css` and mirrored in `src/lib/theme.ts`. Anything exported as an image (the KYA passport via html2canvas) or tweened by Motion reads the `T` hex values inline, because html2canvas cannot parse oklch().

## Typography

**Display Font:** Sofia Sans Condensed (with system-ui, sans-serif)
**Body Font:** Sofia Sans (with system-ui, sans-serif)
**Label/Mono Font:** Martian Mono (with ui-monospace, monospace)

**Character:** Engraved instrument caps over a warm humanist sans, with a wide mono that reads like a meter's digits. The condensed caps name things; the sans explains them; the mono measures them.

### Hierarchy
- **Display** (600, uppercase, 0.92): the hero headline only, stepping display-sm (3.25rem) to display-md (4.5rem, sm) to display (5.5rem, xl).
- **Verdict** (600, 3.5rem, 1, 0.06em, uppercase): the verdict word beside its shield, in its state colour.
- **Headline** (600, 2.5rem, 0.95, uppercase): section titles ("How a check runs", "Pre-Flight Security Scanner"). headline-sm (1.75rem) for console sub-sections (passport, history); headline-dialog (28px) for the dialog title.
- **Title** (600, uppercase): title-lg (22px) for stage titles and "Before you sign"; title-md (19px) for threat titles and the wordmark; title-sm (18px) for dialog sub-heads and the recorded-attestation line. The verdict sentence uses Sofia Sans 600 at title-lg.
- **Body** (400, 1.625): body (16px) for prose, capped at 36–65ch; body-lead (17px) for the hero lead and verdict summary; body-sm (15px) for dense explanations, fact terms and definitions, and the primary button label.
- **Label** (uppercase condensed caps): label-lg (600, 14px, 0.08em) for secondary buttons, tabs-adjacent controls and header links (tabs themselves run at 16px); label (500, 13px, 0.1em, faint ink) is the engraved label above a measured value or a control group.
- **Caption** (Sofia Sans 400, 12px): menu notes, lookup status, scale legends, passport footers.
- **Readout** (Martian Mono, tabular): readout-lg (500, 40px) for the passport trust score; readout (24px) for channel values; readout-sm (12.5px) for progress steps and copy fields; readout-input (11.5px, 13px from sm) for probe inputs; readout-xs (11px, uppercase 0.06–0.08em for status) for axis numerals, severities, network names and demo indicators. Inline code and addresses run at 12px.

### Named Rules
**The Measured-Only Mono Rule.** Martian Mono is for values a machine produced: scores, hashes, addresses, calldata, code, measurements. Never for headings or prose.

**The Engraved Caps Rule.** Everything that names a thing (headings, buttons, labels) is Sofia Sans Condensed in uppercase with tracking (0.08–0.1em, tighter at display size). Prose is never set in caps.

## Layout

A centred field, max 90rem, with side gutters of 20px / 32px / 48px (base / sm / lg). Main sections sit on a 12-column grid: the hero splits 5 / 7 (text, then the graticule instrument); problem and process sections split 4 / 8 with the title column sticky in "How a check runs". The console is a two-column split (scanner, then a 27–30rem passport column divided by a vertical hairline) with history spanning below.

Sections are separated by one full-width top hairline and 80px (96px lg) of vertical padding. Within a section, lists are definition rows: a fixed term column (11.5–14rem) beside prose, each row ruled by a top hairline with 14–24px vertical padding. The header is a sticky rail with a bottom hairline; notice strips under it scroll away.

On phones the grids collapse to one column, the header's secondary controls drop to a second ruled row, tab labels shorten, and the graticule's labels stay HTML so they remain legible as the SVG scales.

## Elevation & Depth

The system is flat. Every surface is the ground colour, and depth is conveyed by hairlines and ink contrast, not by fills or shadows. The one exception is transient overlays (wallet menus and the agent-skill dialog), which carry a single deep, diffuse shadow so they read as lifted above the glass, plus a darkened backdrop for the dialog.

### Shadow Vocabulary
- **Menu lift** (`box-shadow: 0 18px 40px -12px rgba(0,0,0,0.7)`): dropdown menus under the connect button.
- **Dialog lift** (`box-shadow: 0 30px 80px -20px rgba(0,0,0,0.8)`, backdrop `#050706` at 80%): the agent-skill dialog.

### Named Rules
**The Flat Glass Rule.** Nothing in the page flow casts a shadow or sits on a fill. Only overlays that float above the page lift.

## Shapes

Square corners throughout (0px): buttons, inputs, menus, the dialog, the passport card, status dots and switch knobs. Borders are 1px hairlines; the only heavier strokes are the active-tab underline (2px), the live trace (2px), and the risk-scale trace (3px). Status indicators are small solid squares (6px). The logo is a single-hairline shield crossed by a trace that settles flat.

## Components

### Buttons
Square, flat, and answering hover with the sweep: a fill or underline that scales in from the left over 0.42s on the exponential ease-out (`cubic-bezier(0.16, 1, 0.3, 1)`), with a 0.985 press scale. Focus triggers the same sweep plus the 1px accent outline.
- **Shape:** square (0px).
- **Primary:** phosphor fill, ground-coloured condensed caps at 15px, 10px 20px padding. Hover sweeps Phosphor Ink across behind the label. Disabled: bezel-edge fill, faint text. One per context (hero, scan action).
- **Secondary:** no fill, 1px bezel-edge border, ink caps at 14px, 8px 16px padding. Hover sweeps a 10% accent tint in and turns the border accent.
- **Quiet (link):** no box; dim ink at rest, ink on hover, with a 1px accent underline that sweeps in from the left. Used for header links, tabs, presets, and inline links.
- **Row / Icon:** full-width menu rows and the dialog close button sweep the 10% accent tint.

### Inputs / Fields
- **Style (probe input):** transparent, 1px bezel-edge frame, 12px 16px padding, Martian Mono at 11.5px (13px sm), faint placeholder, accent caret.
- **Focus:** the frame turns accent over 0.3s; no glow.
- **Paired with a button:** the input drops its right border and a secondary button closes the frame (address lookup, copy fields).

### Tabs
Condensed caps at 16px on a bottom hairline. Inactive tabs are quiet links; the active tab is ink with a 2px accent underline that slides between tabs (Motion layout, 0.4s).

### Navigation
A sticky header rail on the ground colour with a bottom hairline: logo and wordmark (19px caps, 0.1em) left; "Agent Skill", the network readout (mono 11px with a square status dot), Agent ID status and the connect button right. Menus drop below as square bezel-edged panels with the menu lift.

### Signal Readout (signature)
The hero instrument: a 10x10-division graticule in line hairlines with minor ticks on the centre axes, dashed threshold lines at 30 and 70 in faint ink, CH1 drawn as a solid 2px accent trace and CH2 as a dashed dim-ink trace, and a dotted trigger line where the verdict locks. A ruled three-column measurements row sits below (label, then a 24px mono value). It is always captioned as an example readout.

### Signal Path (signature, the scroll moment)
Five stages on a 1px rail. A GSAP ScrollTrigger trace (scrubbed) draws down the rail in accent; each 15px square marker fills accent and its stage title brightens from dim to ink as the trace reaches it. Under reduced motion the trace is drawn in full and every stage is lit.

### Verdict and Risk Scale
The verdict word in 3.5rem engraved caps with a shield icon, in its state colour, beside a 0–100 scale: ten divisions, dashed thresholds at 30 and 70, and a trace drawn to the score. Findings are ruled rows: a mono severity column (state-coloured) beside a semibold title and dim detail.

### KYA Passport Card
The one bordered object in the page flow: a 420px card with a bezel-edge hairline frame, built with inline hex styles so it exports as a PNG. Engraved caps header (17px), engraved condensed labels at 12–13px, a readout-lg accent mono trust score, mono stat values, and a hairline-framed tier tag in ink tones or, for the top tier, the accent; amber stays out of the card except as a verdict.

## Do's and Don'ts

### Do:
- **Do** organise with space, type and 1px hairlines in Graticule (line) or Bezel Edge (line-strong).
- **Do** keep every surface on CRT Glass (ground) and every corner square (0px).
- **Do** give every button and link the sweep: left-to-right fill or underline, 0.42s, `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Do** set measured values (scores, hashes, addresses, calldata) in Martian Mono with tabular figures.
- **Do** pair every verdict colour with its word, and verdicts with a shield icon.
- **Do** read colours from `src/lib/theme.ts` (`T`) in anything html2canvas exports or Motion tweens.
- **Do** keep one scroll-driven moment per page, with a fully drawn reduced-motion state.

### Don't:
- **Don't** use gradients.
- **Don't** put sections or lists in filled boxes or card grids; the passport card is the one framed object because it is exported as an image.
- **Don't** add a second accent hue, or use amber or red as decoration.
- **Don't** round corners or add glow halos around the accent.
- **Don't** use Martian Mono for headings or prose, or set prose in caps.
- **Don't** add shadows to anything in the page flow; only floating overlays lift.
