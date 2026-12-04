/**
 * Writes the agent skill from src/lib/skillMarkdown.ts. Runs automatically before `next build`.
 *
 * - `public/skill.md`: served at `<site>/skill.md`. Base URL, first match wins: SKILL_BASE_URL,
 *   NEXT_PUBLIC_SITE_URL, VERCEL_PROJECT_PRODUCTION_URL (set by Vercel at build time), else the
 *   canonical production origin. With none set it is byte-identical to the installed copy below.
 * - `<repo>/skills/guardian-kya/SKILL.md`: what `npx skills add Tolex081/guardian-kya` installs.
 *   Always rendered with the canonical origin, because it runs from the user's disk. Written only
 *   when the repo root is present (a Vercel build may see just `frontend/`).
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CANONICAL_SITE_URL, SKILL_NAME, normalizeBaseUrl, renderSkillMarkdown } from "../src/lib/skillMarkdown";

const base = normalizeBaseUrl(
  process.env.SKILL_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL,
);
const out = join(__dirname, "..", "public", "skill.md");
writeFileSync(out, renderSkillMarkdown(base), "utf8");
console.log(`[gen-skill] wrote public/skill.md (${base ?? CANONICAL_SITE_URL})`);

const repoRoot = join(__dirname, "..", "..");
if (existsSync(join(repoRoot, "contracts")) && existsSync(join(repoRoot, "frontend"))) {
  const dir = join(repoRoot, "skills", SKILL_NAME);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "SKILL.md"), renderSkillMarkdown(CANONICAL_SITE_URL), "utf8");
  console.log(`[gen-skill] wrote skills/${SKILL_NAME}/SKILL.md (${CANONICAL_SITE_URL})`);
}
