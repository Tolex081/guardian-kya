/**
 * GET /api/agent/[address]?offset=0&limit=20
 * Reads getAgentProfile, getAgentAudits and tokenURI(passportTokenId) from GuardianKYA.
 * Lookup-by-known-address only (no enumeration / directory).
 */
import { NextResponse } from "next/server";
import { getAddress, isAddress } from "ethers";
import { ApiError, guardianContract } from "@/lib/attestation";
import { serverConfig } from "@/lib/config";
import { MAX_PAGE_SIZE, RISK_LEVEL_NAMES, TARGET_TYPE_NAMES } from "@/lib/contract";
import { withTimeout } from "@/lib/rpc";

function decodeTokenUri(uri: string): unknown {
  const prefix = "data:application/json;base64,";
  if (!uri.startsWith(prefix)) return null;
  try {
    return JSON.parse(Buffer.from(uri.slice(prefix.length), "base64").toString("utf8"));
  } catch {
    return null;
  }
}

export async function GET(req: Request, ctx: RouteContext<"/api/agent/[address]">) {
  const { address } = await ctx.params;
  if (!isAddress(address)) {
    return NextResponse.json({ error: { code: "INVALID_ADDRESS", message: "Not a valid 0x EVM address" } }, { status: 400 });
  }
  const agent = getAddress(address);
  const url = new URL(req.url);
  const offset = Math.max(0, Number.parseInt(url.searchParams.get("offset") ?? "0", 10) || 0);
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Number.parseInt(url.searchParams.get("limit") ?? "20", 10) || 20));

  try {
    const c = guardianContract();
    const [profileRes, auditsRes] = await withTimeout(
      Promise.all([c.getAgentProfile(agent), c.getAgentAudits(agent, offset, limit)]),
      12_000,
      "GuardianKYA reads",
    );

    const p = profileRes[0];
    const hasActiveAgentID = Boolean(profileRes[1]);
    const passportTokenId = BigInt(p.passportTokenId);

    let passport: Record<string, unknown> | null = null;
    if (passportTokenId > 0n) {
      const tokenURI = (await withTimeout(c.tokenURI(passportTokenId), 12_000, "tokenURI")) as string;
      passport = { tokenId: passportTokenId.toString(), tokenURI, metadata: decodeTokenUri(tokenURI) };
    }

    const [records, total] = [auditsRes[0] as Array<Record<string, unknown> & unknown[]>, BigInt(auditsRes[1])];
    const audits = records.map((r) => ({
      targetHash: String(r[0]),
      targetType: TARGET_TYPE_NAMES[Number(r[1])] ?? Number(r[1]),
      riskLevel: RISK_LEVEL_NAMES[Number(r[2])] ?? Number(r[2]),
      riskScore: Number(r[3]),
      summaryHash: String(r[4]),
      timestamp: Number(r[5]),
      timestampISO: new Date(Number(r[5]) * 1000).toISOString(),
    }));

    return NextResponse.json(
      {
        agent,
        chainId: serverConfig.guardianChainId,
        contract: serverConfig.guardianAddress,
        hasActiveAgentID,
        profile: {
          trustScore: Number(p.trustScore),
          totalAudits: Number(p.totalAudits),
          dangersBlocked: Number(p.dangersBlocked),
          lastAuditTimestamp: Number(p.lastAuditTimestamp),
          passportTokenId: passportTokenId.toString(),
        },
        passport,
        audits: { offset, limit, total: Number(total), order: "oldest-first", items: audits },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: e.status });
    }
    console.error("[api/agent] read failed", e);
    return NextResponse.json(
      { error: { code: "RPC_UNAVAILABLE", message: `Could not read GuardianKYA: ${(e as Error).message}` } },
      { status: 502 },
    );
  }
}
