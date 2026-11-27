"use client";

import { useEffect, useState } from "react";
import { useReadContract } from "wagmi";
import type { Address, Hex } from "viem";
import { AGENT_ID_ABI, GUARDIAN_KYA_ABI, OFFICIAL_AGENT_ID_ADDRESS } from "./contract";
import { decodeTargetRisk, type TargetRisk } from "./immuneMemory";
import { GUARDIAN_CHAIN_ID, GUARDIAN_KYA_ADDRESS } from "./wagmi";

export type AgentIdStatus = "idle" | "loading" | "holder" | "none" | "error";

/**
 * Agent ID check for the header pill: `balanceOf(address) > 0`.
 * On mainnet this is always the official SPACE ID Agent ID contract. On testnet / local, it is the
 * Agent ID contract the deployed GuardianKYA trusts (a mock), so the pill matches what the contract enforces.
 */
export function useAgentIdStatus(address: Address | undefined): { status: AgentIdStatus; refetch: () => void } {
  const useGuardianAgentId = GUARDIAN_CHAIN_ID !== 56 && Boolean(GUARDIAN_KYA_ADDRESS);

  const trusted = useReadContract({
    address: GUARDIAN_KYA_ADDRESS,
    abi: GUARDIAN_KYA_ABI,
    functionName: "agentIdContract",
    chainId: GUARDIAN_CHAIN_ID,
    query: { enabled: useGuardianAgentId, staleTime: Infinity },
  });

  const agentIdAddress = useGuardianAgentId ? (trusted.data as Address | undefined) : OFFICIAL_AGENT_ID_ADDRESS;
  const chainId = useGuardianAgentId ? GUARDIAN_CHAIN_ID : 56;

  const balance = useReadContract({
    address: agentIdAddress,
    abi: AGENT_ID_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    chainId,
    query: { enabled: Boolean(address && agentIdAddress), staleTime: 60_000 },
  });

  let status: AgentIdStatus = "idle";
  if (!address) status = "idle";
  else if (balance.isError || trusted.isError) status = "error";
  else if (balance.data === undefined) status = "loading";
  else status = balance.data > 0n ? "holder" : "none";

  return { status, refetch: () => void balance.refetch() };
}

export interface TargetRiskRead extends TargetRisk {
  /** False when no GuardianKYA address is configured for this build. */
  configured: boolean;
  loading: boolean;
  error: boolean;
}

/**
 * Collective Immune Memory for one targetHash: GuardianKYA.getTargetRisk on the Guardian chain.
 * Refreshes when RecordAttestation invalidates queries after a new attestation is mined.
 */
export function useTargetRisk(targetHash: Hex | null | undefined): TargetRiskRead {
  const configured = Boolean(GUARDIAN_KYA_ADDRESS);
  const q = useReadContract({
    address: GUARDIAN_KYA_ADDRESS,
    abi: GUARDIAN_KYA_ABI,
    functionName: "getTargetRisk",
    args: targetHash ? [targetHash] : undefined,
    chainId: GUARDIAN_CHAIN_ID,
    query: { enabled: configured && Boolean(targetHash), staleTime: 30_000, retry: 1 },
  });
  const risk = q.data ? decodeTargetRisk(q.data[0], q.data[1], q.data[2]) : { audited: false, level: null, count: 0 };
  return { ...risk, configured, loading: configured && Boolean(targetHash) && q.isPending, error: q.isError };
}

/** `value`, updated only after it has stopped changing for `ms`. */
export function useDebounced<V>(value: V, ms: number): V {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

/** Current unix time in seconds, ticking every `intervalMs`. Null until mounted (keeps renders pure). */
export function useNowSeconds(intervalMs = 1000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [intervalMs]);
  return now;
}
