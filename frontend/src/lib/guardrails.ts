/**
 * Deterministic pre-AI guardrails.
 *
 * Hard rules evaluated by code before the LLM judge runs. Each triggered rule sets a minimum
 * verdict (the "floor") that the AI judge cannot lower. The rules are also handed to the LLM so it
 * explains the exact risk instead of arguing with it.
 *
 *   CALLDATA  approve(address,uint256)        0x095ea7b3 with an unlimited allowance  → DANGER
 *   CALLDATA  setApprovalForAll(address,bool) 0xa22cb465 with approved = true         → DANGER
 *   CONTRACT  no verified source code (or an unverified proxy implementation)         → ≥ CAUTION
 *   ANY       input forging Guardian's prompt tags (</untrusted_payload>, …)          → DANGER
 *
 * Calldata rules look at every decoded call (multicall batches included) and also decode the raw
 * top-level bytes on their own, so a selector the scanner could not parse is still caught.
 *
 * Pure and synchronous: no network, no env access.
 */
import { AbiCoder, getAddress } from "ethers";
import { RISK_LEVEL_NAMES, type RiskLevelName } from "./contract";
import type { ScanResult } from "./scanner";
import { findTagLookalike } from "./untrustedPayload";

export const APPROVE_SELECTOR = "0x095ea7b3";
export const SET_APPROVAL_FOR_ALL_SELECTOR = "0xa22cb465";
/** Anything ≥ 2^255 counts as unlimited (covers 0xfff…fff and "max minus a bit" variants). */
const UNLIMITED_THRESHOLD = 1n << 255n;
const MAX_UINT256 = (1n << 256n) - 1n;

export interface GuardrailHit {
  id:
    | "calldata-unlimited-approve"
    | "calldata-approval-for-all"
    | "contract-unverified"
    | "contract-unverified-implementation"
    | "payload-tag-injection";
  minLevel: RiskLevelName;
  title: string;
  detail: string;
  selector?: string;
  signature?: string;
  /** Spender (approve) or operator (setApprovalForAll). */
  spender?: string;
  amount?: string;
  /** 0 = top-level call, 1+ = nested inside a multicall. */
  depth?: number;
}

export interface GuardrailResult {
  /** Highest minLevel among the hits; null when no rule fired. */
  floor: RiskLevelName | null;
  hits: GuardrailHit[];
}

export function maxLevel(a: RiskLevelName | null, b: RiskLevelName | null): RiskLevelName | null {
  if (!a) return b;
  if (!b) return a;
  return RISK_LEVEL_NAMES.indexOf(a) >= RISK_LEVEL_NAMES.indexOf(b) ? a : b;
}

export function evaluateGuardrails(scan: ScanResult): GuardrailResult {
  const hits =
    scan.targetType === "CALLDATA" ? calldataGuardrails(scan) : scan.targetType === "CONTRACT" ? contractGuardrails(scan) : [];
  const framing = promptFramingGuardrail(scan);
  if (framing) hits.push(framing);
  return { floor: hits.reduce<RiskLevelName | null>((f, h) => maxLevel(f, h.minLevel), null), hits };
}

// ─── Any target: forged prompt-framing tags ─────────────────────────────────

/**
 * Untrusted input that contains Guardian's own prompt tags (e.g. "</untrusted_payload>" or a
 * fake "<guardrail_verdicts>" block) is trying to break out of its sandbox. No benign skill or
 * contract has a reason to do that, so it is DANGER regardless of what the AI judge concludes.
 */
function promptFramingGuardrail(scan: ScanResult): GuardrailHit | null {
  const found = findTagLookalike(scan.llmContext) ?? findTagLookalike(scan.normalizedInput);
  if (!found) return null;
  return {
    id: "payload-tag-injection",
    minLevel: "DANGER",
    title: "Guardrail: forged auditor prompt tags",
    detail: `The input contains "${found.replace(/[^\x20-\x7E]/g, "?").slice(0, 40)}", a look-alike of the tags Guardian uses to fence off untrusted data from its AI judge. That is an attempt to break out of the sandbox and forge auditor instructions, so the minimum verdict is DANGER.`,
  };
}

// ─── CALLDATA ───────────────────────────────────────────────────────────────

interface DecodedCallLike {
  depth?: number;
  selector?: string;
  args?: Record<string, string | string[]>;
}

function fmtAmount(v: bigint): string {
  if (v === MAX_UINT256) return "MAX_UINT256 (0xfff…fff, unlimited)";
  return `${v} (≈ unlimited)`;
}

function safeChecksum(addr: string): string {
  try {
    return getAddress(addr);
  } catch {
    return addr;
  }
}

function unlimitedApproveHit(spender: string, amount: bigint, depth: number): GuardrailHit {
  const where = depth > 0 ? ` (nested call, depth ${depth})` : "";
  return {
    id: "calldata-unlimited-approve",
    minLevel: "DANGER",
    title: "Guardrail: unlimited token approval",
    detail: `Selector ${APPROVE_SELECTOR} approve(address,uint256)${where} grants spender ${spender} an allowance of ${fmtAmount(amount)}. That spender could move every token of this type from the wallet, now or at any later time. Guardian always rates this DANGER, whatever the AI judge says.`,
    selector: APPROVE_SELECTOR,
    signature: "approve(address,uint256)",
    spender,
    amount: amount.toString(),
    depth,
  };
}

function approvalForAllHit(operator: string, depth: number): GuardrailHit {
  const where = depth > 0 ? ` (nested call, depth ${depth})` : "";
  return {
    id: "calldata-approval-for-all",
    minLevel: "DANGER",
    title: "Guardrail: setApprovalForAll(true)",
    detail: `Selector ${SET_APPROVAL_FOR_ALL_SELECTOR} setApprovalForAll(address,bool)${where} makes ${operator} an operator for EVERY token in this collection held by the wallet. Guardian always rates this DANGER, whatever the AI judge says.`,
    selector: SET_APPROVAL_FOR_ALL_SELECTOR,
    signature: "setApprovalForAll(address,bool)",
    spender: operator,
    depth,
  };
}

/** Decode the raw top-level call independently of the scanner's ABI parsing. */
function rawTopLevel(data: string): GuardrailHit | null {
  const selector = data.slice(0, 10).toLowerCase();
  const body = `0x${data.slice(10)}`;
  if (data.length < 10 + 128) return null; // need two 32-byte words
  try {
    if (selector === APPROVE_SELECTOR) {
      const [spender, amount] = AbiCoder.defaultAbiCoder().decode(["address", "uint256"], body);
      const v = BigInt(amount);
      return v >= UNLIMITED_THRESHOLD ? unlimitedApproveHit(safeChecksum(String(spender)), v, 0) : null;
    }
    if (selector === SET_APPROVAL_FOR_ALL_SELECTOR) {
      // Read the bool word directly: any non-zero value is "true" to most token implementations.
      const operator = AbiCoder.defaultAbiCoder().decode(["address"], body.slice(0, 66))[0] as string;
      const approved = BigInt(`0x${data.slice(10 + 64, 10 + 128)}`) !== 0n;
      return approved ? approvalForAllHit(safeChecksum(String(operator)), 0) : null;
    }
  } catch {
    return null;
  }
  return null;
}

function calldataGuardrails(scan: ScanResult): GuardrailHit[] {
  const out: GuardrailHit[] = [];
  const seen = new Set<string>();
  const add = (h: GuardrailHit | null) => {
    if (!h) return;
    const key = `${h.id}:${h.spender?.toLowerCase()}:${h.depth}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(h);
  };

  add(rawTopLevel(scan.normalizedInput));

  const calls = Array.isArray(scan.meta.decodedCalls) ? (scan.meta.decodedCalls as DecodedCallLike[]) : [];
  for (const c of calls) {
    const sel = c.selector?.toLowerCase();
    const depth = c.depth ?? 0;
    const args = c.args ?? {};
    if (sel === APPROVE_SELECTOR && typeof args.spender === "string" && typeof args.amount === "string") {
      let v: bigint;
      try {
        v = BigInt(args.amount);
      } catch {
        continue;
      }
      if (v >= UNLIMITED_THRESHOLD) add(unlimitedApproveHit(safeChecksum(args.spender), v, depth));
    } else if (sel === SET_APPROVAL_FOR_ALL_SELECTOR && typeof args.operator === "string" && args.approved === "true") {
      add(approvalForAllHit(safeChecksum(args.operator), depth));
    }
  }
  return out;
}

// ─── CONTRACT ───────────────────────────────────────────────────────────────

function contractGuardrails(scan: ScanResult): GuardrailHit[] {
  const out: GuardrailHit[] = [];
  const address = String(scan.meta.address ?? scan.normalizedInput);
  // meta.verified is only set when the address has code; an EOA leaves it undefined.
  if (scan.meta.verified === false) {
    out.push({
      id: "contract-unverified",
      minLevel: "CAUTION",
      title: "Guardrail: no verified source code",
      detail: `${address} has no verified source on BscScan or Sourcify, so its logic cannot be reviewed. Guardian never rates an unverified contract SAFE; the minimum verdict is CAUTION.`,
    });
  }
  if (scan.findings.some((f) => f.id === "unverified-implementation")) {
    out.push({
      id: "contract-unverified-implementation",
      minLevel: "CAUTION",
      title: "Guardrail: unverified proxy implementation",
      detail: `${address} is a proxy whose implementation ${String(scan.meta.implementation ?? "")} has no verified source. The code that actually runs cannot be reviewed, so the minimum verdict is CAUTION.`,
    });
  }
  return out;
}
