/**
 * GET /api/skill
 * The Guardian KYA agent skill (`skill.md`) with every endpoint written as an absolute URL for
 * this deployment. `/skill.md` serves the same skill as a static file.
 *
 * Origin: NEXT_PUBLIC_SITE_URL when set (canonical domain), otherwise the origin of the request.
 * Reading the request makes this route dynamic (Cache Components), which is what we want: preview
 * deployments get URLs that point at themselves.
 */
import { normalizeBaseUrl, renderSkillMarkdown, SKILL_NAME, SKILL_VERSION } from "@/lib/skillMarkdown";

export async function GET(req: Request) {
  const origin = normalizeBaseUrl(process.env.NEXT_PUBLIC_SITE_URL) ?? new URL(req.url).origin;
  return new Response(renderSkillMarkdown(origin), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `inline; filename="skill.md"`,
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
      "X-Skill-Name": SKILL_NAME,
      "X-Skill-Version": SKILL_VERSION,
    },
  });
}
