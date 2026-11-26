/**
 * Dogfoods Guardian's own skill scanner on our skill.md (both the generic copy and one rendered
 * with a concrete origin) and checks the confirmation guarantees are present.
 * Fails on any HIGH or MEDIUM finding, or if a required phrase is missing.
 *   npm run check:skill
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeSkillText } from "../src/lib/scanner";
import { REQUIRED_SKILL_PHRASES, renderSkillMarkdown } from "../src/lib/skillMarkdown";

let failed = false;
const variants: Array<[string, string]> = [
  ["public/skill.md", readFileSync(join(__dirname, "..", "public", "skill.md"), "utf8")],
  ["rendered (https://guardian.example)", renderSkillMarkdown("https://guardian.example")],
];

for (const [label, text] of variants) {
  const { findings } = analyzeSkillText(text.replace(/\r\n?/g, "\n").trim());
  const bad = findings.filter((f) => f.severity === "HIGH" || f.severity === "MEDIUM");
  const missing = REQUIRED_SKILL_PHRASES.filter((p) => !text.includes(p));
  const ok = bad.length === 0 && missing.length === 0;
  if (!ok) failed = true;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  for (const f of findings) console.log(`      [${f.severity}] ${f.title}: ${f.detail}`);
  for (const p of missing) console.log(`      missing required phrase: "${p}"`);
}
process.exit(failed ? 1 : 0);
