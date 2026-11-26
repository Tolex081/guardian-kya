/**
 * GuardianKYA contract surface shared by the API routes and (Phase 3) the dApp UI.
 * Safe to import from client components: contains no secrets.
 */
import { GUARDIAN_KYA_ABI } from "./abi/guardianKya";

export { GUARDIAN_KYA_ABI };

/** Official SPACE ID Agent ID contract (non-transferable ERC-721) on BNB Smart Chain mainnet. */
export const OFFICIAL_AGENT_ID_ADDRESS = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F" as const;

export const BSC_MAINNET_CHAIN_ID = 56;
export const BSC_TESTNET_CHAIN_ID = 97;

/** Minimal Agent ID interface: the gate is balanceOf(agent) > 0. */
export const AGENT_ID_ABI = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "owner", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

/** Mirrors `enum TargetType` in GuardianKYA.sol. */
export const TargetType = { CONTRACT: 0, SKILL_MD: 1, CALLDATA: 2 } as const;
export type TargetTypeName = keyof typeof TargetType;

/** Mirrors `enum RiskLevel` in GuardianKYA.sol. */
export const RiskLevel = { SAFE: 0, CAUTION: 1, DANGER: 2 } as const;
export type RiskLevelName = keyof typeof RiskLevel;

export const RISK_LEVEL_NAMES: readonly RiskLevelName[] = ["SAFE", "CAUTION", "DANGER"];
export const TARGET_TYPE_NAMES: readonly TargetTypeName[] = ["CONTRACT", "SKILL_MD", "CALLDATA"];

/** Contract limits (see constants in GuardianKYA.sol). */
export const MAX_RISK_SCORE = 100;
export const MAX_SUMMARY_LENGTH = 128;
export const MAX_PAGE_SIZE = 100;

/** Score → level mapping used by the analyzer (0–29 SAFE, 30–69 CAUTION, 70–100 DANGER). */
export function riskLevelFromScore(score: number): RiskLevelName {
  if (score >= 70) return "DANGER";
  if (score >= 30) return "CAUTION";
  return "SAFE";
}

// ─── EIP-712 ────────────────────────────────────────────────────────────────

export const EIP712_DOMAIN_NAME = "GuardianKYA";
export const EIP712_DOMAIN_VERSION = "1";

export const AUDIT_ATTESTATION_TYPEHASH_STRING =
  "AuditAttestation(address agent,bytes32 targetHash,uint8 targetType,uint8 riskLevel,uint8 riskScore,string summaryHash,uint256 nonce,uint256 deadline)";

export const AUDIT_ATTESTATION_TYPES = {
  AuditAttestation: [
    { name: "agent", type: "address" },
    { name: "targetHash", type: "bytes32" },
    { name: "targetType", type: "uint8" },
    { name: "riskLevel", type: "uint8" },
    { name: "riskScore", type: "uint8" },
    { name: "summaryHash", type: "string" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

export const AUDIT_ATTESTATION_PRIMARY_TYPE = "AuditAttestation" as const;

export function guardianDomain(chainId: number, verifyingContract: string) {
  return {
    name: EIP712_DOMAIN_NAME,
    version: EIP712_DOMAIN_VERSION,
    chainId,
    verifyingContract,
  };
}

/** Attestation validity window. */
export const ATTESTATION_TTL_SECONDS = 15 * 60;
