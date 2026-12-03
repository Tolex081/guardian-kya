/**
 * Client-side types and helpers for POST /api/audit. Mirrors the response documented in
 * PROJECT_STATE.md; safe to import from client components (no server imports).
 */
import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError, type Hex } from "viem";
import type { RiskLevelName, TargetTypeName } from "./contract";
import type { BadgeEmbed, CollectiveMemory } from "./immuneMemory";

export type Severity = "HIGH" | "MEDIUM" | "LOW" | "INFO";

export interface AuditFinding {
  severity: Severity;
  title: string;
  detail: string;
  source: "guardrail" | "static" | "ai";
}

export interface AuditReport {
  riskLevel: RiskLevelName;
  riskScore: number;
  verdictTitle: string;
  plainEnglishSummary: string;
  findings: AuditFinding[];
  recommendation: string;
  targetType: TargetTypeName;
  engine: {
    provider: "anthropic" | "openai" | "deterministic";
    model: string | null;
    staticScore: number;
    aiScore: number | null;
    fallbackReason: string | null;
  };
  /** Deterministic pre-AI rules that fired and the minimum level they imposed. */
  guardrails?: {
    floor: RiskLevelName | null;
    hits: { id: string; minLevel: RiskLevelName; selector?: string; signature?: string; spender?: string; amount?: string; depth?: number }[];
  };
  targetMeta: Record<string, unknown>;
  generatedAt: string;
}

export interface AttestationPayload {
  domain: { name: string; version: string; chainId: number; verifyingContract: `0x${string}` };
  message: {
    agent: `0x${string}`;
    targetHash: Hex;
    targetType: number;
    riskLevel: number;
    riskScore: number;
    summaryHash: string;
    nonce: string;
    deadline: string;
  };
  contractCall: {
    address: `0x${string}`;
    chainId: number;
    functionName: "recordAuditAttestation";
    args: [Hex, number, number, number, string, string];
    /** ABI-encoded call with the signature appended (for raw-calldata wallets such as Binance Agentic Wallet). */
    data?: Hex;
    value?: "0";
  };
}

export interface AuditResponse {
  report: AuditReport;
  attestationPayload: AttestationPayload | null;
  signature: Hex | null;
  targetHash: Hex;
  summaryHash: string;
  signer: string | null;
  agentId: { contract: string; balance: string };
  attestationError: { code: string; message: string } | null;
  /** Prior on-chain verdicts for this targetHash (GuardianKYA.getTargetRisk). */
  collectiveMemory?: CollectiveMemory;
  /** Embeddable KYA Shield badge for this targetHash. */
  badge?: BadgeEmbed;
  warnings: string[];
  demo?: boolean;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  howToClaim?: string;
}

export class AuditRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly howToClaim?: string,
  ) {
    super(message);
    this.name = "AuditRequestError";
  }
}

export async function requestAudit(params: {
  agentAddress?: string;
  targetType: TargetTypeName;
  targetInput: string;
  demo: boolean;
  signal?: AbortSignal;
}): Promise<AuditResponse> {
  let res: Response;
  try {
    res = await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentAddress: params.agentAddress,
        targetType: params.targetType,
        targetInput: params.targetInput,
        demo: params.demo || undefined,
      }),
      signal: params.signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new AuditRequestError(0, "NETWORK", "Could not reach the Guardian audit API. Check your connection and retry.");
  }
  const json = (await res.json().catch(() => null)) as (AuditResponse & { error?: ApiErrorBody }) | null;
  if (!res.ok || !json || json.error) {
    const err = json?.error;
    throw new AuditRequestError(res.status, err?.code ?? "HTTP_" + res.status, err?.message ?? `Audit failed (HTTP ${res.status}).`, err?.howToClaim);
  }
  return json;
}

/**
 * Client-side mirror of the server's secret check: never even send something that looks like a
 * private key or a BIP-39 mnemonic.
 */
export function looksLikeSecret(input: string, targetType: TargetTypeName): boolean {
  const t = input.trim();
  if (targetType !== "CALLDATA" && /^(0x)?[0-9a-fA-F]{64}$/.test(t)) return true;
  const words = t.toLowerCase().split(/\s+/);
  return [12, 15, 18, 21, 24].includes(words.length) && words.every((w) => /^[a-z]{3,8}$/.test(w));
}

const REVERT_MESSAGES: Record<string, string> = {
  NoAgentIDHeld: "This wallet does not hold a .ai Agent ID, so GuardianKYA cannot record the audit.",
  InvalidSignature:
    "The attestation no longer matches this wallet's nonce (another audit was recorded first, or a different wallet is connected). Run the scan again.",
  SignatureExpired: "The attestation expired (valid for 15 minutes). Run the scan again to get a fresh one.",
  InvalidTargetHash: "The attestation has an empty target hash. Run the scan again.",
  InvalidRiskScore: "The attestation has an out-of-range risk score.",
  SummaryTooLong: "The report hash is longer than the contract allows.",
};

/** Turns a viem/wagmi error into one plain sentence, decoding GuardianKYA custom errors. */
export function describeTxError(err: unknown): string {
  if (err instanceof BaseError) {
    if (err.walk((e) => e instanceof UserRejectedRequestError)) {
      return "You declined the request in your wallet. Nothing was sent.";
    }
    const revert = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      if (name && REVERT_MESSAGES[name]) return REVERT_MESSAGES[name];
      if (name) return `GuardianKYA rejected the call: ${name}.`;
      if (revert.reason) return `GuardianKYA rejected the call: ${revert.reason}`;
    }
    if (/user (rejected|denied)/i.test(err.message)) return "You declined the request in your wallet. Nothing was sent.";
    return err.shortMessage || err.message;
  }
  if (err && typeof err === "object" && "code" in err && (err as { code: unknown }).code === 4001) {
    return "You declined the request in your wallet. Nothing was sent.";
  }
  return err instanceof Error ? err.message : "Something went wrong.";
}

export function shortHex(value: string, head = 6, tail = 4): string {
  if (value.length <= head + tail + 2) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

/** Tier names baked into GuardianKYA.tokenURI. */
export function trustTier(score: number): "UNRANKED" | "INITIATE" | "SENTINEL" | "GUARDIAN" | "WARDEN" {
  if (score <= 0) return "UNRANKED";
  if (score >= 1000) return "WARDEN";
  if (score >= 500) return "GUARDIAN";
  if (score >= 200) return "SENTINEL";
  return "INITIATE";
}

/** On-chain score bonus per verdict (see GuardianKYA.sol). */
export const TRUST_BONUS: Record<RiskLevelName, number> = { SAFE: 15, CAUTION: 10, DANGER: 20 };
