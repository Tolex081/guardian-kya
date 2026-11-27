/**
 * POST /api/audit
 * Body: { agentAddress: "0x…", targetType: "CONTRACT" | "SKILL_MD" | "CALLDATA" | 0 | 1 | 2 | "AUTO", targetInput: string }
 * Returns: { report, attestationPayload, signature, targetHash, collectiveMemory, badge, ... }
 *
 * `collectiveMemory` is the prior on-chain record for this exact targetHash (GuardianKYA.getTargetRisk):
 * how many attestations from .ai Agent ID holders already exist, and the latest recorded verdict.
 * `badge` holds the embeddable KYA Shield URLs (GET /api/badge/[targetHash]).
 *
 * Read-only: no user sessions, no custody, never asks for keys. The backend key only signs the
 * EIP-712 verdict; the agent submits recordAuditAttestation itself (0 BNB value).
 */
import { NextResponse } from "next/server";
import { ZeroAddress, getAddress, isAddress } from "ethers";
import { OFFICIAL_AGENT_ID_ADDRESS } from "@/lib/contract";
import { runAiAudit } from "@/lib/aiAuditor";
import { evaluateGuardrails } from "@/lib/guardrails";
import {
  ApiError,
  assertHoldsAgentId,
  computeSummaryHash,
  onChainSignerMatches,
  readNonce,
  signAttestation,
} from "@/lib/attestation";
import { serverConfig } from "@/lib/config";
import { ScanInputError, normalizeTargetType, scanTarget } from "@/lib/scanner";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { badgeLinkTarget, buildBadgeEmbed } from "@/lib/immuneMemory";
import { normalizeBaseUrl } from "@/lib/skillMarkdown";
import { readCollectiveMemory } from "@/lib/targetRisk";

// Requests run at request time (Cache Components: POST handlers are never prerendered).
export const maxDuration = 60;

function errorResponse(status: number, code: string, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: { code, message, ...extra } }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return errorResponse(400, "INVALID_JSON", "Request body must be JSON");
  }

  const { agentAddress, targetType, targetInput } = body;
  const demo = body.demo === true;
  if (demo && !serverConfig.demoModeEnabled) {
    return errorResponse(403, "DEMO_DISABLED", "Demo Mode is turned off on this deployment. Connect a wallet that holds a .ai Agent ID.");
  }
  // Demo requests may omit the address (visitor without a wallet); everyone else must send one.
  const hasAddress = typeof agentAddress === "string" && isAddress(agentAddress);
  if (!hasAddress && !(demo && (agentAddress === undefined || agentAddress === null || agentAddress === ""))) {
    return errorResponse(400, "INVALID_AGENT_ADDRESS", "agentAddress must be a valid 0x EVM address (your public wallet address only).");
  }
  if (typeof targetInput !== "string" || targetInput.trim() === "") {
    return errorResponse(400, "INVALID_INPUT", "targetInput is required");
  }
  // Compliance: refuse anything that looks like a private key / seed phrase being sent to us.
  if (looksLikeSecret(targetInput, targetType)) {
    return errorResponse(
      400,
      "SECRET_DETECTED",
      "This looks like a private key or seed phrase. Guardian never needs wallet secrets. Do not share them with anyone. Nothing was stored.",
    );
  }

  // Rate limit only well-formed requests: they are the ones that cost RPC calls and LLM tokens.
  const rl = demo
    ? rateLimit(`audit-demo:${clientIp(req)}`, serverConfig.demoRateLimitPerMinute)
    : rateLimit(`audit:${clientIp(req)}`, serverConfig.rateLimitPerMinute);
  if (!rl.ok) {
    return NextResponse.json(
      { error: { code: "RATE_LIMITED", message: `Too many audits. Retry in ${rl.retryAfterSec}s.` } },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec), "Cache-Control": "no-store" } },
    );
  }

  const agent = hasAddress ? getAddress(agentAddress as string) : ZeroAddress;
  const warnings: string[] = [];
  const origin = normalizeBaseUrl(process.env.NEXT_PUBLIC_SITE_URL) ?? new URL(req.url).origin;

  try {
    const type = normalizeTargetType(targetType);

    if (demo) {
      // Demo Mode: report only. No Agent ID gate, and never an attestation signature.
      const scan = await scanTarget(type, targetInput, agent);
      // Deterministic guardrails run before the AI judge; their floor cannot be lowered by it.
      const guardrails = evaluateGuardrails(scan);
      // Prior on-chain verdicts are read alongside the AI judge, never fed into it.
      const [report, collectiveMemory] = await Promise.all([runAiAudit(scan, guardrails), readCollectiveMemory(scan.targetHash)]);
      if (report.engine.fallbackReason) warnings.push(`AI judge unavailable (${report.engine.fallbackReason}); deterministic analyzer used.`);
      return NextResponse.json(
        {
          report,
          attestationPayload: null,
          signature: null,
          targetHash: scan.targetHash,
          summaryHash: computeSummaryHash(report),
          signer: null,
          agentId: { contract: OFFICIAL_AGENT_ID_ADDRESS, balance: "unchecked" },
          attestationError: {
            code: "DEMO_MODE",
            message: "Demo Mode: this report was not signed. Only wallets holding a .ai Agent ID can record attestations on-chain.",
          },
          collectiveMemory,
          badge: buildBadgeEmbed(origin, scan.targetHash, badgeLinkTarget(scan.targetType, scan.targetHash, scan.meta)),
          warnings,
          demo: true,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    // 1. Agent ID gate (cheap, before any LLM spend)
    const agentId = await assertHoldsAgentId(agent);
    if (agentId.skipped) warnings.push("DEV_SKIP_AGENT_ID_CHECK is on: Agent ID was not verified (local dev only).");

    // 2. Static pre-scan + deterministic guardrails + 3. AI judge
    const scan = await scanTarget(type, targetInput, agent);
    const guardrails = evaluateGuardrails(scan);
    // Collective Immune Memory: prior on-chain verdicts for this exact target. Read alongside the
    // AI judge (no added latency) and never passed to it, so earlier verdicts cannot sway this one.
    const [report, collectiveMemory] = await Promise.all([runAiAudit(scan, guardrails), readCollectiveMemory(scan.targetHash)]);
    if (report.engine.fallbackReason) warnings.push(`AI judge unavailable (${report.engine.fallbackReason}); deterministic analyzer used.`);

    const summaryHash = computeSummaryHash(report);

    // 4. Nonce (read right before signing) + 5. EIP-712 signature
    let attestationPayload = null;
    let signature: string | null = null;
    let signer: string | null = null;
    let attestationError: { code: string; message: string } | null = null;
    try {
      const nonce = await readNonce(agent);
      const signed = await signAttestation({
        agent,
        targetHash: scan.targetHash,
        targetType: scan.targetType,
        riskLevel: report.riskLevel,
        riskScore: report.riskScore,
        summaryHash,
        nonce,
      });
      attestationPayload = signed.payload;
      signature = signed.signature;
      signer = signed.signer;
      const matches = await onChainSignerMatches(signed.signer);
      if (matches === false) {
        warnings.push(`Signer ${signed.signer} is not GuardianKYA.attestationSigner(); the transaction would revert with InvalidSignature().`);
      }
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      if (e.code === "RPC_UNAVAILABLE") throw e;
      attestationError = { code: e.code, message: e.message };
      warnings.push(`Report generated without an attestation: ${e.message}`);
    }

    return NextResponse.json(
      {
        report,
        attestationPayload,
        signature,
        targetHash: scan.targetHash,
        summaryHash,
        signer,
        agentId: { contract: agentId.agentIdContract, balance: agentId.balance },
        attestationError,
        collectiveMemory,
        badge: buildBadgeEmbed(origin, scan.targetHash, badgeLinkTarget(scan.targetType, scan.targetHash, scan.meta)),
        warnings,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof ApiError) return errorResponse(e.status, e.code, e.message, e.extra);
    if (e instanceof ScanInputError) {
      const status = e.code === "RPC_UNAVAILABLE" ? 502 : e.code === "TOO_LARGE" ? 413 : 400;
      return errorResponse(status, e.code, e.message);
    }
    console.error("[api/audit] unexpected error", e);
    return errorResponse(500, "INTERNAL_ERROR", "Audit failed unexpectedly. Please retry.");
  }
}

/**
 * Detects raw private keys / BIP-39 mnemonics pasted as the whole input. A 32-byte hex string
 * is only treated as a secret when the caller did not declare it as calldata.
 */
function looksLikeSecret(input: string, targetType: unknown): boolean {
  const t = input.trim();
  const declaredCalldata = String(targetType ?? "").toUpperCase() === "CALLDATA" || targetType === 2;
  if (!declaredCalldata && /^(0x)?[0-9a-fA-F]{64}$/.test(t)) return true;
  const words = t.toLowerCase().split(/\s+/);
  if ([12, 15, 18, 21, 24].includes(words.length) && words.every((w) => /^[a-z]{3,8}$/.test(w))) return true;
  return false;
}
