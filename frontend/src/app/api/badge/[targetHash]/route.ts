/**
 * GET /api/badge/[targetHash]
 * Embeddable "KYA Shield": an SVG badge showing the latest verdict that .ai Agent ID holders
 * recorded on-chain for a target (GuardianKYA.getTargetRisk).
 *
 * `targetHash` is the 32-byte hash from an audit (0x + 64 hex). A contract address (0x + 40 hex)
 * is also accepted and hashed the same way the scanner does. An optional `.svg` suffix is ignored.
 *
 * Read-only and public: no wallet, no user data. Cached for 60 s at the browser and the CDN.
 */
import { renderBadgeSvg, type BadgeState } from "@/lib/badgeSvg";
import { serverConfig } from "@/lib/config";
import { resolveTargetId } from "@/lib/immuneMemory";
import { readTargetRisk } from "@/lib/targetRisk";

const CACHE = "public, max-age=60, s-maxage=60";

function svg(state: BadgeState, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(renderBadgeSvg(state), {
    status,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": status === 200 ? CACHE : "no-store",
      "Access-Control-Allow-Origin": "*",
      "X-Content-Type-Options": "nosniff",
      // The SVG is static markup: no scripts, no external loads, even when opened directly.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      ...extra,
    },
  });
}

export async function GET(_req: Request, ctx: RouteContext<"/api/badge/[targetHash]">) {
  const { targetHash: raw } = await ctx.params;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    /* keep the raw segment; it fails validation below */
  }
  const target = decoded.length <= 80 ? resolveTargetId(decoded) : null;
  if (!target) return svg({ kind: "invalid" }, 400);

  const headers = { "X-Guardian-Target-Hash": target.targetHash };
  // Not deployed on this environment: nothing is verified on-chain.
  if (!serverConfig.guardianAddress) return svg({ kind: "unverified" }, 200, { ...headers, "X-Guardian-Status": "not_configured" });

  try {
    const risk = await readTargetRisk(target.targetHash);
    if (!risk.audited || !risk.level) return svg({ kind: "unverified" }, 200, { ...headers, "X-Guardian-Status": "none" });
    return svg({ kind: "audited", level: risk.level, count: risk.count }, 200, {
      ...headers,
      "X-Guardian-Status": "recorded",
      "X-Guardian-Risk-Level": risk.level,
      "X-Guardian-Attestations": String(risk.count),
    });
  } catch (e) {
    console.warn("[api/badge] getTargetRisk failed", (e as Error).message);
    // Short-lived: an RPC hiccup should not stick to README badges.
    const res = svg({ kind: "unavailable" }, 200, { ...headers, "X-Guardian-Status": "unavailable" });
    res.headers.set("Cache-Control", "public, max-age=15, s-maxage=15");
    return res;
  }
}
