/**
 * On-chain reads + EIP-712 AuditAttestation signing.
 *
 * The signer key ONLY signs read-only audit verdicts. It never holds funds, never sends
 * transactions, and the attestation is only usable by `agent` itself (msg.sender is bound
 * into the digest), so the user submits their own 0-BNB transaction.
 */
import { Contract, Interface, Wallet, getAddress, sha256, toUtf8Bytes, verifyTypedData } from "ethers";
import { serverConfig } from "./config";
import {
  AGENT_ID_ABI,
  ATTESTATION_TTL_SECONDS,
  AUDIT_ATTESTATION_PRIMARY_TYPE,
  AUDIT_ATTESTATION_TYPES,
  GUARDIAN_KYA_ABI,
  MAX_SUMMARY_LENGTH,
  OFFICIAL_AGENT_ID_ADDRESS,
  RiskLevel,
  RiskLevelName,
  TargetType,
  TargetTypeName,
  guardianDomain,
} from "./contract";
import { getGuardianProvider, withTimeout } from "./rpc";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly extra?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function guardianContract(): Contract {
  const address = serverConfig.guardianAddress;
  if (!address) {
    throw new ApiError(
      503,
      "CONTRACT_NOT_CONFIGURED",
      "GUARDIAN_KYA_ADDRESS is not set. Deploy GuardianKYA and add its address to .env.local.",
    );
  }
  return new Contract(getAddress(address), GUARDIAN_KYA_ABI, getGuardianProvider());
}

/** Agent ID contract the deployed GuardianKYA trusts (official one on mainnet, mock on testnets). */
export async function resolveAgentIdContract(): Promise<string> {
  if (!serverConfig.guardianAddress) return OFFICIAL_AGENT_ID_ADDRESS;
  try {
    const addr = (await withTimeout(guardianContract().agentIdContract(), 8000, "agentIdContract()")) as string;
    return getAddress(addr);
  } catch {
    return OFFICIAL_AGENT_ID_ADDRESS;
  }
}

export const AGENT_ID_HELP =
  "This wallet does not hold a .ai Agent ID, which GuardianKYA requires before it will record an audit. " +
  "Claim one in the Binance App: Wallet > Homepage Banner > Agent ID, then retry with the same wallet address.";

export async function assertHoldsAgentId(agent: string): Promise<{ agentIdContract: string; balance: string; skipped: boolean }> {
  const agentIdContract = await resolveAgentIdContract();
  if (serverConfig.devSkipAgentIdCheck) {
    return { agentIdContract, balance: "unchecked", skipped: true };
  }
  let balance: bigint;
  try {
    const c = new Contract(agentIdContract, AGENT_ID_ABI, getGuardianProvider());
    balance = (await withTimeout(c.balanceOf(agent), 10_000, "Agent ID balanceOf")) as bigint;
  } catch (e) {
    throw new ApiError(502, "RPC_UNAVAILABLE", `Could not verify Agent ID on-chain: ${(e as Error).message}`);
  }
  if (balance === 0n) {
    throw new ApiError(403, "NO_AGENT_ID", AGENT_ID_HELP, {
      agentAddress: agent,
      agentIdContract,
      howToClaim: "Binance App → Wallet → Homepage Banner → Agent ID",
    });
  }
  return { agentIdContract, balance: balance.toString(), skipped: false };
}

export async function readNonce(agent: string): Promise<bigint> {
  try {
    return (await withTimeout(guardianContract().nonces(agent), 10_000, "nonces()")) as bigint;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(502, "RPC_UNAVAILABLE", `Could not read nonces(agent) from GuardianKYA: ${(e as Error).message}`);
  }
}

/** summaryHash committed on-chain: "sha256:" + hex(sha256(JSON.stringify(report))). 71 bytes ≤ 128. */
export function computeSummaryHash(report: unknown): string {
  const h = sha256(toUtf8Bytes(JSON.stringify(report))).slice(2);
  const s = `sha256:${h}`;
  if (Buffer.byteLength(s) > MAX_SUMMARY_LENGTH) throw new Error("summaryHash too long");
  return s;
}

export interface AttestationMessage {
  agent: string;
  targetHash: string;
  targetType: number;
  riskLevel: number;
  riskScore: number;
  summaryHash: string;
  nonce: string;
  deadline: string;
}

export interface AttestationPayload {
  domain: { name: string; version: string; chainId: number; verifyingContract: string };
  types: typeof AUDIT_ATTESTATION_TYPES;
  primaryType: typeof AUDIT_ATTESTATION_PRIMARY_TYPE;
  message: AttestationMessage;
  /** Arguments for GuardianKYA.recordAuditAttestation, in order, signature appended by the caller. */
  contractCall: {
    address: string;
    chainId: number;
    functionName: "recordAuditAttestation";
    args: [string, number, number, number, string, string];
    /**
     * The same call ABI-encoded with the signature already appended, for wallets that only take
     * raw calldata (e.g. Binance Agentic Wallet: `baw contract-call preview --inputData <data>`).
     * Send it from `agent` to `address` with `value` 0.
     */
    data: string;
    value: "0";
  };
}

const GUARDIAN_INTERFACE = new Interface(GUARDIAN_KYA_ABI);

export async function signAttestation(params: {
  agent: string;
  targetHash: string;
  targetType: TargetTypeName;
  riskLevel: RiskLevelName;
  riskScore: number;
  summaryHash: string;
  nonce: bigint;
}): Promise<{ payload: AttestationPayload; signature: string; signer: string }> {
  const pk = serverConfig.signerPrivateKey;
  if (!pk) throw new ApiError(503, "SIGNER_NOT_CONFIGURED", "ATTESTATION_SIGNER_PRIVATE_KEY is not set.");
  const verifyingContract = getAddress(serverConfig.guardianAddress!);
  const chainId = serverConfig.guardianChainId;
  const wallet = new Wallet(pk);

  const deadline = BigInt(Math.floor(Date.now() / 1000) + ATTESTATION_TTL_SECONDS);
  const value = {
    agent: getAddress(params.agent),
    targetHash: params.targetHash,
    targetType: TargetType[params.targetType],
    riskLevel: RiskLevel[params.riskLevel],
    riskScore: params.riskScore,
    summaryHash: params.summaryHash,
    nonce: params.nonce,
    deadline,
  };
  const domain = guardianDomain(chainId, verifyingContract);
  const types = { AuditAttestation: [...AUDIT_ATTESTATION_TYPES.AuditAttestation] };
  const signature = await wallet.signTypedData(domain, types, value);

  // Self-check: the signature must recover to the signer.
  const recovered = verifyTypedData(domain, types, value, signature);
  if (recovered !== wallet.address) throw new Error("EIP-712 self-verification failed");

  const message: AttestationMessage = {
    ...value,
    nonce: value.nonce.toString(),
    deadline: value.deadline.toString(),
  };
  return {
    signer: wallet.address,
    signature,
    payload: {
      domain,
      types: AUDIT_ATTESTATION_TYPES,
      primaryType: AUDIT_ATTESTATION_PRIMARY_TYPE,
      message,
      contractCall: {
        address: verifyingContract,
        chainId,
        functionName: "recordAuditAttestation",
        args: [message.targetHash, message.targetType, message.riskLevel, message.riskScore, message.summaryHash, message.deadline],
        data: GUARDIAN_INTERFACE.encodeFunctionData("recordAuditAttestation", [
          value.targetHash,
          value.targetType,
          value.riskLevel,
          value.riskScore,
          value.summaryHash,
          value.deadline,
          signature,
        ]),
        value: "0",
      },
    },
  };
}

/** Optional cross-check that the deployed contract's signer matches our key. */
export async function onChainSignerMatches(signer: string): Promise<boolean | null> {
  try {
    const onChain = (await withTimeout(guardianContract().attestationSigner(), 8000, "attestationSigner()")) as string;
    return getAddress(onChain) === getAddress(signer);
  } catch {
    return null;
  }
}
