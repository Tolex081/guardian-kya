"use client";

/**
 * Audit history for one known address, read straight from GuardianKYA.getAgentAudits.
 * The contract returns records oldest-first, so we read the total first and fetch the latest 10.
 */
import { Copy, History, Loader2 } from "lucide-react";
import { useReadContract } from "wagmi";
import type { Address, Hex } from "viem";
import { GUARDIAN_KYA_ABI, RISK_LEVEL_NAMES, TARGET_TYPE_NAMES, type RiskLevelName, type TargetTypeName } from "@/lib/contract";
import { GUARDIAN_CHAIN_ID, GUARDIAN_KYA_ADDRESS } from "@/lib/wagmi";
import { shortHex } from "@/lib/auditClient";
import { RiskBadge } from "./RiskBadge";

const PAGE = 10n;

interface Row {
  targetHash: Hex;
  targetType: TargetTypeName;
  riskLevel: RiskLevelName;
  riskScore: number;
  timestamp: number;
}

/** Clearly labelled sample rows for Demo Mode. */
const DEMO_ROWS: Row[] = [
  { targetHash: "0x3f1c9a0d2b7e44c1a9f0e8d7c6b5a4938271605f4e3d2c1b0a99887766554433", targetType: "SKILL_MD", riskLevel: "DANGER", riskScore: 100, timestamp: 1795651200 },
  { targetHash: "0x8a2e61f0c4d93b7a5e1f0c2d4b6a8e9f1c3d5b7a9e0f2c4d6b8a0e1f3c5d7b9a", targetType: "CALLDATA", riskLevel: "DANGER", riskScore: 75, timestamp: 1795647600 },
  { targetHash: "0xb1d4e7a0c3f6b9d2e5a8c1f4b7d0e3a6c9f2b5d8e1a4c7f0b3d6e9a2c5f8b1d4", targetType: "CONTRACT", riskLevel: "SAFE", riskScore: 5, timestamp: 1795644000 },
];

const TYPE_LABEL: Record<TargetTypeName, string> = { CONTRACT: "Contract", SKILL_MD: "skill.md", CALLDATA: "Calldata" };

export function AuditHistory({ address, demo }: { address: Address | undefined; demo: boolean }) {
  const enabled = !demo && Boolean(address && GUARDIAN_KYA_ADDRESS);

  const count = useReadContract({
    address: GUARDIAN_KYA_ADDRESS,
    abi: GUARDIAN_KYA_ABI,
    functionName: "getAuditCount",
    args: address ? [address] : undefined,
    chainId: GUARDIAN_CHAIN_ID,
    query: { enabled },
  });
  const total = count.data ?? 0n;
  const offset = total > PAGE ? total - PAGE : 0n;

  const audits = useReadContract({
    address: GUARDIAN_KYA_ADDRESS,
    abi: GUARDIAN_KYA_ABI,
    functionName: "getAgentAudits",
    args: address ? [address, offset, PAGE] : undefined,
    chainId: GUARDIAN_CHAIN_ID,
    query: { enabled: enabled && count.data !== undefined },
  });

  const rows: Row[] = demo
    ? DEMO_ROWS
    : (audits.data?.[0] ?? [])
        .map((r) => ({
          targetHash: r.targetHash,
          targetType: TARGET_TYPE_NAMES[r.targetType] ?? "CONTRACT",
          riskLevel: RISK_LEVEL_NAMES[r.riskLevel] ?? "SAFE",
          riskScore: r.riskScore,
          timestamp: Number(r.timestamp),
        }))
        .reverse();

  const loading = enabled && (count.isLoading || audits.isLoading);
  const failed = enabled && (count.isError || audits.isError);

  return (
    <section aria-labelledby="history-title" className="glass-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 id="history-title" className="flex items-center gap-2 text-lg font-semibold tracking-tight text-ink">
          <History className="h-5 w-5 text-gold" aria-hidden /> Verified Audit History
        </h2>
        <span className="text-xs text-ink-faint">
          {demo ? "Demo data" : enabled ? `Latest ${rows.length} of ${total.toString()} on-chain` : ""}
        </span>
      </div>

      {!demo && !address ? (
        <p className="px-5 py-8 text-center text-sm text-ink-dim">Connect your wallet or look up an address to see its recorded audits.</p>
      ) : !demo && !GUARDIAN_KYA_ADDRESS ? (
        <p className="px-5 py-8 text-center text-sm text-ink-dim">GuardianKYA is not deployed on this environment yet, so there is no on-chain history to read.</p>
      ) : loading ? (
        <div className="flex justify-center py-10 text-ink-dim">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        </div>
      ) : failed ? (
        <p className="px-5 py-8 text-center text-sm text-danger">Could not read audit history from GuardianKYA. Retry in a moment.</p>
      ) : rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-dim">No verified audits recorded for this address yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-[0.14em] text-ink-faint">
                <th scope="col" className="px-5 py-2.5 font-medium">Target hash</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Type</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Verdict</th>
                <th scope="col" className="px-5 py-2.5 text-right font-medium">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r, i) => (
                <tr key={`${r.targetHash}-${r.timestamp}-${i}`} className="hover:bg-white/[0.02]">
                  <td className="px-5 py-3">
                    <button
                      type="button"
                      onClick={() => void navigator.clipboard?.writeText(r.targetHash)}
                      title={`Copy ${r.targetHash}`}
                      className="group flex items-center gap-1.5 font-mono text-xs text-ink-dim hover:text-ink"
                    >
                      {shortHex(r.targetHash, 10, 8)}
                      <Copy className="h-3 w-3 opacity-0 transition group-hover:opacity-100" aria-hidden />
                    </button>
                  </td>
                  <td className="px-3 py-3 text-xs text-ink-dim">{TYPE_LABEL[r.targetType]}</td>
                  <td className="px-3 py-3">
                    <RiskBadge level={r.riskLevel} score={r.riskScore} />
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs text-ink-dim">
                    <time dateTime={new Date(r.timestamp * 1000).toISOString()}>{formatTime(r.timestamp)}</time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function formatTime(unix: number): string {
  return new Date(unix * 1000).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
