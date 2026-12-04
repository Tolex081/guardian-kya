"use client";

/**
 * Audit history for one known address, read straight from GuardianKYA.getAgentAudits.
 * The contract returns records oldest-first, so we read the total first and fetch the latest 10.
 */
import { useEffect, useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { useReadContract } from "wagmi";
import type { Address, Hex } from "viem";
import { GUARDIAN_KYA_ABI, RISK_LEVEL_NAMES, TARGET_TYPE_NAMES, type TargetTypeName } from "@/lib/contract";
import type { AuditRow } from "@/lib/agentLookup";
import { GUARDIAN_CHAIN_ID, GUARDIAN_KYA_ADDRESS } from "@/lib/wagmi";
import { shortHex } from "@/lib/auditClient";
import { RiskBadge } from "./RiskBadge";
import { SweepButton } from "./Sweep";

const PAGE = 10n;

type Row = AuditRow;

/** History already fetched elsewhere (Watch Mode reads it through /api/agent), newest first. */
export interface HistorySource {
  rows: AuditRow[];
  total: number;
  loading: boolean;
  errorText: string | null;
}

/** Clearly labelled sample rows for Demo Mode. */
const DEMO_ROWS: Row[] = [
  { targetHash: "0x3f1c9a0d2b7e44c1a9f0e8d7c6b5a4938271605f4e3d2c1b0a99887766554433", targetType: "SKILL_MD", riskLevel: "DANGER", riskScore: 100, timestamp: 1795651200 },
  { targetHash: "0x8a2e61f0c4d93b7a5e1f0c2d4b6a8e9f1c3d5b7a9e0f2c4d6b8a0e1f3c5d7b9a", targetType: "CALLDATA", riskLevel: "DANGER", riskScore: 75, timestamp: 1795647600 },
  { targetHash: "0xb1d4e7a0c3f6b9d2e5a8c1f4b7d0e3a6c9f2b5d8e1a4c7f0b3d6e9a2c5f8b1d4", targetType: "CONTRACT", riskLevel: "SAFE", riskScore: 5, timestamp: 1795644000 },
];

const TYPE_LABEL: Record<TargetTypeName, string> = { CONTRACT: "Contract", SKILL_MD: "skill.md", CALLDATA: "Calldata" };

export function AuditHistory({ address, demo, source }: { address: Address | undefined; demo: boolean; source?: HistorySource }) {
  const enabled = !demo && !source && Boolean(address && GUARDIAN_KYA_ADDRESS);
  const [copied, setCopied] = useState<Hex | null>(null);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  async function copyHash(hash: Hex) {
    try {
      await navigator.clipboard.writeText(hash);
      setCopied(hash);
    } catch {
      setCopied(null);
    }
  }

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
    : source
      ? source.rows
      : (audits.data?.[0] ?? [])
        .map((r) => ({
          targetHash: r.targetHash,
          targetType: TARGET_TYPE_NAMES[r.targetType] ?? "CONTRACT",
          riskLevel: RISK_LEVEL_NAMES[r.riskLevel] ?? "SAFE",
          riskScore: r.riskScore,
          timestamp: Number(r.timestamp),
        }))
        .reverse();

  const loading = source && !demo ? source.loading : enabled && (count.isLoading || audits.isLoading);
  const failed = source && !demo ? Boolean(source.errorText) : enabled && (count.isError || audits.isError);
  const shownTotal = source ? String(source.total) : total.toString();

  return (
    <section aria-labelledby="history-title" className="border-t border-line pt-12">
      <span aria-live="polite" className="sr-only">
        {copied ? "Target hash copied" : ""}
      </span>
      <div className="flex flex-wrap items-baseline justify-between gap-3 pb-4">
        <h2 id="history-title" className="bezel text-[1.75rem] leading-none text-ink">
          Verified Audit History
        </h2>
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-faint">
          {demo
            ? "Demo data"
            : enabled || (source && !source.loading && !source.errorText)
              ? `${source ? "Read-only · " : ""}Latest ${rows.length} of ${shownTotal} on-chain`
              : ""}
        </span>
      </div>

      {!demo && !address ? (
        <p className="border-y border-line py-8 text-[15px] text-ink-dim">Connect your wallet or look up an address to see its recorded audits.</p>
      ) : !demo && !source && !GUARDIAN_KYA_ADDRESS ? (
        <p className="border-y border-line py-8 text-[15px] text-ink-dim">GuardianKYA is not deployed on this environment yet, so there is no on-chain history to read.</p>
      ) : loading ? (
        <div className="flex justify-center border-y border-line py-10 text-ink-dim">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        </div>
      ) : failed ? (
        <p className="border-y border-line py-8 text-[15px] text-danger">
          {source?.errorText ?? "Could not read audit history from GuardianKYA. Retry in a moment."}
        </p>
      ) : rows.length === 0 ? (
        <p className="border-y border-line py-8 text-[15px] text-ink-dim">No verified audits recorded for this address yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-y border-line text-left text-sm">
            <thead>
              <tr className="readout-label border-b border-line-strong">
                <th scope="col" className="py-3 pr-3 font-normal">Target hash</th>
                <th scope="col" className="px-3 py-3 font-normal">Type</th>
                <th scope="col" className="px-3 py-3 font-normal">Verdict</th>
                <th scope="col" className="py-3 pl-3 text-right font-normal">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r, i) => (
                <tr key={`${r.targetHash}-${r.timestamp}-${i}`}>
                  <td className="py-3.5 pr-3">
                    <SweepButton
                      variant="quiet"
                      onClick={() => void copyHash(r.targetHash)}
                      title={`Copy ${r.targetHash}`}
                      aria-label={`Copy target hash ${r.targetHash}`}
                      className="font-mono text-[12px]"
                    >
                      {shortHex(r.targetHash, 10, 8)}
                      {copied === r.targetHash ? <Check className="h-3 w-3 text-accent" aria-hidden /> : <Copy className="h-3 w-3" aria-hidden />}
                    </SweepButton>
                  </td>
                  <td className="px-3 py-3.5 text-[13px] text-ink-dim">{TYPE_LABEL[r.targetType]}</td>
                  <td className="px-3 py-3.5">
                    <RiskBadge level={r.riskLevel} score={r.riskScore} />
                  </td>
                  <td className="tabular py-3.5 pl-3 text-right font-mono text-[12px] text-ink-dim">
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
