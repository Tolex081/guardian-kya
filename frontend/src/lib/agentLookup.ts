"use client";

/**
 * Read-only Watch Mode data: one known address, read through `GET /api/agent/[address]`.
 * Used for wallets that cannot connect to this page, above all a Binance Agentic Wallet, whose
 * keys stay in Binance's MPC setup and never reach a browser extension.
 * Lookup by an address the user typed only: there is no directory or enumeration.
 */
import { useQuery } from "@tanstack/react-query";
import type { Address, Hex } from "viem";
import { RISK_LEVEL_NAMES, TARGET_TYPE_NAMES, type RiskLevelName, type TargetTypeName } from "./contract";

/** How many of the latest attestations Watch Mode shows (same as the connected-wallet history). */
export const WATCH_HISTORY_PAGE = 10;

/** Passport data shared by the on-chain reader (connected wallet) and the API reader (Watch Mode). */
export interface PassportView {
  trustScore: number;
  totalAudits: number;
  dangersBlocked: number;
  passportTokenId: number;
  lastAuditTimestamp: number;
  hasActiveAgentID: boolean;
  image: string | null;
}

/** One recorded attestation, as the audit history table shows it. */
export interface AuditRow {
  targetHash: Hex;
  targetType: TargetTypeName;
  riskLevel: RiskLevelName;
  riskScore: number;
  timestamp: number;
}

export interface AgentLookup {
  agent: Address;
  chainId: number;
  passport: PassportView;
  /** Latest attestations, newest first. */
  audits: AuditRow[];
  totalAudits: number;
}

interface ApiAudit {
  targetHash: string;
  targetType: TargetTypeName | number;
  riskLevel: RiskLevelName | number;
  riskScore: number;
  timestamp: number;
}

interface ApiAgent {
  agent: Address;
  chainId: number;
  hasActiveAgentID: boolean;
  profile: { trustScore: number; totalAudits: number; dangersBlocked: number; lastAuditTimestamp: number; passportTokenId: string };
  passport: { tokenId: string; metadata: unknown } | null;
  audits: { total: number; items: ApiAudit[] };
}

export class AgentLookupError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const FRIENDLY: Record<string, string> = {
  INVALID_ADDRESS: "That is not a valid 0x address.",
  CONTRACT_NOT_CONFIGURED: "GuardianKYA is not deployed on this environment yet, so there is no passport to read.",
  RPC_UNAVAILABLE: "Could not reach BNB Smart Chain to read this passport. Retry in a moment.",
};

async function fetchAgent(address: Address, offset: number, signal: AbortSignal): Promise<ApiAgent> {
  let res: Response;
  try {
    res = await fetch(`/api/agent/${address}?offset=${offset}&limit=${WATCH_HISTORY_PAGE}`, { signal, cache: "no-store" });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new AgentLookupError("NETWORK", 0, "Network error while reading this passport. Check your connection and retry.");
  }
  const body = (await res.json().catch(() => null)) as (ApiAgent & { error?: { code?: string; message?: string } }) | null;
  if (!res.ok || !body || body.error) {
    const code = body?.error?.code ?? `HTTP_${res.status}`;
    throw new AgentLookupError(code, res.status, FRIENDLY[code] ?? body?.error?.message ?? `Lookup failed (HTTP ${res.status}).`);
  }
  return body;
}

function svgImage(metadata: unknown): string | null {
  const image = (metadata as { image?: unknown } | null)?.image;
  return typeof image === "string" && image.startsWith("data:image/svg+xml") ? image : null;
}

function toRow(a: ApiAudit): AuditRow {
  return {
    targetHash: a.targetHash as Hex,
    targetType: typeof a.targetType === "number" ? (TARGET_TYPE_NAMES[a.targetType] ?? "CONTRACT") : a.targetType,
    riskLevel: typeof a.riskLevel === "number" ? (RISK_LEVEL_NAMES[a.riskLevel] ?? "SAFE") : a.riskLevel,
    riskScore: a.riskScore,
    timestamp: a.timestamp,
  };
}

async function lookup(address: Address, signal: AbortSignal): Promise<AgentLookup> {
  // The contract returns attestations oldest-first; read the total, then the latest page.
  let data = await fetchAgent(address, 0, signal);
  if (data.audits.total > WATCH_HISTORY_PAGE) data = await fetchAgent(address, data.audits.total - WATCH_HISTORY_PAGE, signal);

  return {
    agent: data.agent,
    chainId: data.chainId,
    passport: {
      trustScore: data.profile.trustScore,
      totalAudits: data.profile.totalAudits,
      dangersBlocked: data.profile.dangersBlocked,
      passportTokenId: Number(data.profile.passportTokenId),
      lastAuditTimestamp: data.profile.lastAuditTimestamp,
      hasActiveAgentID: data.hasActiveAgentID,
      image: svgImage(data.passport?.metadata),
    },
    audits: data.audits.items.map(toRow).reverse(),
    totalAudits: data.audits.total,
  };
}

/** Live KYA profile for one typed-in address. Disabled while `address` is null. */
export function useAgentLookup(address: Address | null) {
  return useQuery({
    queryKey: ["agent-lookup", address],
    queryFn: ({ signal }) => lookup(address as Address, signal),
    enabled: Boolean(address),
    staleTime: 30_000,
    // A bad address or a missing deployment will not fix itself; an RPC hiccup might.
    retry: (count, e) => count < 1 && !(e instanceof AgentLookupError && e.status >= 400 && e.status < 500),
  });
}
