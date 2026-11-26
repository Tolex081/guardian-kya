/**
 * Writes public/skill.md from src/lib/skillMarkdown.ts. Runs automatically before `next build`.
 *
 * Base URL, first match wins: SKILL_BASE_URL, NEXT_PUBLIC_SITE_URL, VERCEL_PROJECT_PRODUCTION_URL
 * (set by Vercel at build time). With none set, the file is the generic copy that tells the agent
 * to use the origin it loaded the file from, which is the version committed to git.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { normalizeBaseUrl, renderSkillMarkdown } from "../src/lib/skillMarkdown";

const base = normalizeBaseUrl(
  process.env.SKILL_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL,
);
const out = join(__dirname, "..", "public", "skill.md");
writeFileSync(out, renderSkillMarkdown(base), "utf8");
console.log(`[gen-skill] wrote public/skill.md (${base ?? "generic {BASE_URL}"})`);
