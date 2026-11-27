/**
 * Collective Immune Memory + KYA Shield badge: shared, client-safe helpers.
 *
 * GuardianKYA already stores, per targetHash, how many attestations were recorded
 * (`targetAuditCount`) and the latest recorded verdict (`latestTargetRisk`), exposed together by
 * `getTargetRisk(targetHash) → (audited, latest, count)`. Every attestation is a Guardian-signed
 * verdict submitted by a wallet that holds a non-transferable .ai Agent ID, so this is a shared,
 * hard-to-farm threat memory. No contract changes are needed to read it.
 *
 * Plain module (viem only): used by the API routes, the badge route and the dApp.
 */
import { keccak256, stringToBytes, type Hex } from "viem";
import { RISK_LEVEL_NAMES, type RiskLevelName, type TargetTypeName } from "./contract";

/** One sentence on why the count is meaningful. Kept in one place so the claim stays consistent. */
export const IMMUNE_MEMORY_ANCHOR =
  "Each attestation is a Guardian-signed verdict recorded by a wallet holding a non-transferable .ai Agent ID, claimed by a person through the Binance App, not an anonymous burner wallet.";

export type CollectiveMemoryStatus = "recorded" | "none" | "not_configured" | "unavailable";

/** `collectiveMemory` in the POST /api/audit response. */
export interface CollectiveMemory {
  status: CollectiveMemoryStatus;
  audited: boolean;
  /** Latest verdict recorded on-chain for this exact targetHash, or null when there is none. */
  latestRiskLevel: RiskLevelName | null;
  /** Number of on-chain attestations for this targetHash (each from a .ai Agent ID holder). */
  attestationCount: number;
  chainId: number;
  contract: string | null;
  message: string;
}

export interface BadgeEmbed {
  imageUrl: string;
  linkUrl: string;
  markdown: string;
  html: string;
}

/** Decoded `getTargetRisk` result. */
export interface TargetRisk {
  audited: boolean;
  level: RiskLevelName | null;
  count: number;
}

export function decodeTargetRisk(audited: boolean, latest: number | bigint, count: number | bigint): TargetRisk {
  const n = Number(count);
  const isAudited = Boolean(audited) && n > 0;
  // latestTargetRisk defaults to SAFE (0) for never-audited targets: only trust it when audited.
  return { audited: isAudited, level: isAudited ? (RISK_LEVEL_NAMES[Number(latest)] ?? null) : null, count: isAudited ? n : 0 };
}

export function pluralAttestations(n: number): string {
  return `${n} .ai attestation${n === 1 ? "" : "s"}`;
}

export function collectiveMemoryMessage(risk: TargetRisk): string {
  if (!risk.audited || !risk.level) {
    return "No .ai agent has recorded a verdict for this exact target on-chain yet. This scan is the first line of memory.";
  }
  return `Collective Immune Memory: ${pluralAttestations(risk.count)} on-chain; latest recorded verdict ${risk.level}. ${IMMUNE_MEMORY_ANCHOR}`;
}

// ─── targetHash (mirrors scanner.ts normalization) ──────────────────────────

const HASH_RE = /^0x[0-9a-fA-F]{64}$/;
const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const CALLDATA_RE = /^0x([0-9a-fA-F]{2}){4,}$/;
const URL_RE = /^https?:\/\/\S+$/i;

export function isTargetHash(v: string): v is Hex {
  return HASH_RE.test(v);
}

function hashUtf8(s: string): Hex {
  return keccak256(stringToBytes(s));
}

/** The targetHash of a contract address: keccak256(utf8(lower-cased address)). */
export function contractTargetHash(address: string): Hex {
  return hashUtf8(address.trim().toLowerCase());
}

/**
 * targetHash the API will compute for this input, or null when it can only be known server-side
 * (a skill URL is hashed over the fetched content) or the input is not valid yet.
 */
export function localTargetHash(type: TargetTypeName, raw: string): Hex | null {
  if (type === "CONTRACT") {
    const t = raw.trim();
    return ADDRESS_RE.test(t) ? contractTargetHash(t) : null;
  }
  if (type === "CALLDATA") {
    const t = raw.replace(/\s+/g, "");
    return CALLDATA_RE.test(t) ? hashUtf8(t.toLowerCase()) : null;
  }
  const t = raw.trim();
  if (!t || URL_RE.test(t)) return null;
  return hashUtf8(raw.replace(/\r\n?/g, "\n").trim());
}

/**
 * Parses the identifier in `/api/badge/<id>` or `/?target=<id>`: a 32-byte target hash, or a
 * contract address (hashed the same way the scanner does). Returns null for anything else.
 */
export function resolveTargetId(raw: string): { targetHash: Hex; address: string | null } | null {
  const t = raw.trim().replace(/\.svg$/i, "");
  if (HASH_RE.test(t)) return { targetHash: t.toLowerCase() as Hex, address: null };
  if (ADDRESS_RE.test(t)) return { targetHash: contractTargetHash(t), address: t.toLowerCase() };
  return null;
}

/** What `?target=` in a link means for the scanner. */
export type TargetParam =
  | { kind: "input"; type: TargetTypeName; value: string }
  | { kind: "hash"; targetHash: Hex };

export function parseTargetParam(raw: string | null): TargetParam | null {
  if (!raw) return null;
  const t = raw.trim();
  if (!t || t.length > 2048) return null;
  if (HASH_RE.test(t)) return { kind: "hash", targetHash: t.toLowerCase() as Hex };
  if (ADDRESS_RE.test(t)) return { kind: "input", type: "CONTRACT", value: t };
  if (/^https:\/\/\S+$/i.test(t)) return { kind: "input", type: "SKILL_MD", value: t };
  if (CALLDATA_RE.test(t)) return { kind: "input", type: "CALLDATA", value: t };
  return null;
}

/**
 * Most useful `?target=` value for a scanned target: the contract address or skill URL pre-fills
 * the scanner, anything else falls back to the hash (which shows its on-chain memory).
 */
export function badgeLinkTarget(targetType: TargetTypeName, targetHash: string, meta: Record<string, unknown> | undefined): string {
  if (targetType === "CONTRACT" && typeof meta?.address === "string" && ADDRESS_RE.test(meta.address)) return meta.address;
  if (targetType === "SKILL_MD" && typeof meta?.sourceUrl === "string" && /^https:\/\/\S+$/i.test(meta.sourceUrl)) return meta.sourceUrl;
  return targetHash;
}

export function buildBadgeEmbed(origin: string, targetHash: string, linkTarget: string = targetHash): BadgeEmbed {
  const imageUrl = `${origin}/api/badge/${targetHash}`;
  const linkUrl = `${origin}/?target=${encodeURIComponent(linkTarget)}`;
  return {
    imageUrl,
    linkUrl,
    markdown: `[![Guardian KYA Verified](${imageUrl})](${linkUrl})`,
    html: `<a href="${linkUrl}" title="Guardian KYA pre-flight verdict, recorded on BNB Smart Chain"><img src="${imageUrl}" alt="Guardian KYA Verified" height="22"></a>`,
  };
}
