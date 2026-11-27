/**
 * Server-side read of GuardianKYA.getTargetRisk(targetHash): the Collective Immune Memory.
 * Import only from server code (API routes).
 */
import { guardianContract } from "./attestation";
import { serverConfig } from "./config";
import {
  collectiveMemoryMessage,
  decodeTargetRisk,
  type CollectiveMemory,
  type TargetRisk,
} from "./immuneMemory";
import { withTimeout } from "./rpc";

/** Reads getTargetRisk. Throws ApiError(503) when unconfigured, or the RPC error. */
export async function readTargetRisk(targetHash: string, timeoutMs = 6000): Promise<TargetRisk> {
  const res = (await withTimeout(guardianContract().getTargetRisk(targetHash), timeoutMs, "getTargetRisk")) as unknown as [
    boolean,
    bigint,
    bigint,
  ];
  return decodeTargetRisk(res[0], res[1], res[2]);
}

/**
 * The `collectiveMemory` block of an audit response. Never throws: a missing deployment or an RPC
 * hiccup must not fail the audit itself.
 */
export async function readCollectiveMemory(targetHash: string): Promise<CollectiveMemory> {
  const chainId = serverConfig.guardianChainId;
  const contract = serverConfig.guardianAddress ?? null;
  if (!contract) {
    return {
      status: "not_configured",
      audited: false,
      latestRiskLevel: null,
      attestationCount: 0,
      chainId,
      contract: null,
      message: "GuardianKYA is not configured on this deployment, so prior on-chain verdicts could not be read.",
    };
  }
  try {
    const risk = await readTargetRisk(targetHash);
    return {
      status: risk.audited ? "recorded" : "none",
      audited: risk.audited,
      latestRiskLevel: risk.level,
      attestationCount: risk.count,
      chainId,
      contract,
      message: collectiveMemoryMessage(risk),
    };
  } catch (e) {
    console.warn("[immune-memory] getTargetRisk failed", (e as Error).message);
    return {
      status: "unavailable",
      audited: false,
      latestRiskLevel: null,
      attestationCount: 0,
      chainId,
      contract,
      message: "Prior on-chain verdicts could not be read right now. Treat this as unknown, not as clean.",
    };
  }
}
