/**
 * Dogfoods Guardian's own skill scanner on our skill (the static /skill.md, the installable
 * skills/guardian-kya/SKILL.md, and a copy rendered with another origin) and checks that the
 * confirmation guarantees are present and that the two committed copies are in sync.
 * Fails on any HIGH or MEDIUM finding, a missing required phrase, or a stale copy.
 *   npm run check:skill
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeSkillText } from "../src/lib/scanner";
import { CANONICAL_SITE_URL, REQUIRED_SKILL_PHRASES, SKILL_NAME, renderSkillMarkdown } from "../src/lib/skillMarkdown";

const norm = (t: string) => t.replace(/\r\n?/g, "\n");
const expected = renderSkillMarkdown(CANONICAL_SITE_URL);
const publicCopy = readFileSync(join(__dirname, "..", "public", "skill.md"), "utf8");
const installCopy = readFileSync(join(__dirname, "..", "..", "skills", SKILL_NAME, "SKILL.md"), "utf8");

let failed = false;
const variants: Array<[string, string]> = [
  ["public/skill.md", publicCopy],
  [`skills/${SKILL_NAME}/SKILL.md`, installCopy],
  ["rendered (https://guardian.example)", renderSkillMarkdown("https://guardian.example")],
];

for (const [label, text] of variants) {
  const { findings } = analyzeSkillText(norm(text).trim());
  const bad = findings.filter((f) => f.severity === "HIGH" || f.severity === "MEDIUM");
  const missing = REQUIRED_SKILL_PHRASES.filter((p) => !text.includes(p));
  const ok = bad.length === 0 && missing.length === 0;
  if (!ok) failed = true;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  for (const f of findings) console.log(`      [${f.severity}] ${f.title}: ${f.detail}`);
  for (const p of missing) console.log(`      missing required phrase: "${p}"`);
}

for (const [label, text] of [
  ["public/skill.md", publicCopy],
  [`skills/${SKILL_NAME}/SKILL.md`, installCopy],
] as const) {
  const inSync = norm(text) === expected;
  if (!inSync) failed = true;
  console.log(`${inSync ? "PASS" : "FAIL"}  ${label} matches skillMarkdown.ts (${CANONICAL_SITE_URL})${inSync ? "" : ": run npm run gen-skill"}`);
}
process.exit(failed ? 1 : 0);
