---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["src/components/GuardianConsole.tsx"]
---

# Home (single page: pitch, then console)

Scope: `src/app/page.tsx` and the console components it renders. Visitor mode: Persuade (pitch), with the console operated below it.

Audience and job: hackathon judges arriving cold. They need the problem and mechanism in seconds, then a scan in Demo Mode. Secondary: Agent ID holders recording attestations; agent builders copying the skill.

User brief (binding): no gradients; no boxes or card grids, organise with space, type and thin lines; one calm color theme with one accent; a distinctive font pair (not Inter, not Arial); smooth Motion hover states on every link and button; exactly one GSAP scroll animation that fits the content; keep all content and links. User chose "Pitch, then tool": an editorial intro (problem, how it works) above the console.

## Direction contract

THESIS: Guardian KYA is a signal bench. A target is a probed signal; the static scan and the AI judge are two channels on one graticule, and the verdict is the trace locking at max(static, AI). Refuses the category default: dark dashboard of rounded glass panels, pills and a feature-card row.

OWN-WORLD: green-black CRT glass ground (#0c100e), graticule hairlines (#26302b / #3a463f) as the only structure, phosphor-tinted ink, one calm phosphor accent (#7fe0a0) for the live trace and primary action; armed amber and warning red only as verdict states, always labelled. Sofia Sans Condensed engraved caps for display and labels, Sofia Sans for prose, Martian Mono for readouts, hashes and measurements only. Square controls, no fills behind sections, no glow halos.

STORY: The visitor reads the hook, sees the two-channel readout explain max(static, AI), learns the three threats and the five-step path, then runs a scan, reads the verdict, and (optionally) records it or copies the agent skill.

FIRST VIEWPORT: Header rail (wordmark left; Agent Skill, network, connect right) over a hairline. Left 5 columns: display headline "Scan before your agent signs." at ~5.5rem condensed caps, lead paragraph, primary "Run a pre-flight scan" (jumps to the scanner input) and "Add the agent skill". Right 7 columns: a 10-division graticule with CH1 static and CH2 AI traces and the locked verdict line, labelled as an example readout, with the three facts as a measurements row under it.

FORM: Signal Bench (catalog challenger, chosen by the user), #6 of seven candidates offered; seed: seed:8e14c6da7aeb0ba3. Signature interaction: the sweep, a left-to-right fill on every button and underline on every link (Motion). Scroll moment (GSAP ScrollTrigger, scrubbed): the signal trace runs down How it works and each of the five stages locks as the trace reaches it; drawn in full under reduced motion.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
