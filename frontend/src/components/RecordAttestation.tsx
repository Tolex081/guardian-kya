"use client";

/**
 * "Record Attestation On-Chain" flow: explains the 0-BNB transaction, simulates it (so GuardianKYA's
 * custom errors are decoded before the wallet opens), submits recordAuditAttestation with the
 * backend's EIP-712 signature, waits for the receipt and refreshes the passport + history reads.
 */
import { useState } from "react";
import { CheckCircle2, ExternalLink, Info, Loader2, Lock, ShieldPlus, XCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useConnection, useSwitchChain, useWriteContract } from "wagmi";
import { simulateContract, waitForTransactionReceipt } from "wagmi/actions";
import { isAddressEqual, parseEventLogs, type Hex } from "viem";
import { GUARDIAN_KYA_ABI, RISK_LEVEL_NAMES } from "@/lib/contract";
import { EXPLORER_URL, GUARDIAN_CHAIN_ID, GUARDIAN_CHAIN_LABEL, GUARDIAN_KYA_ADDRESS, wagmiConfig } from "@/lib/wagmi";
import { TRUST_BONUS, describeTxError, shortHex, type AuditResponse } from "@/lib/auditClient";
import { useNowSeconds } from "@/lib/hooks";

type TxState =
  | { kind: "idle" }
  | { kind: "simulating" }
  | { kind: "signing" }
  | { kind: "pending"; hash: Hex }
  | { kind: "confirmed"; hash: Hex; newTrustScore: bigint | null }
  | { kind: "error"; message: string; hash?: Hex };

export function RecordAttestation({ result }: { result: AuditResponse }) {
  const { address, chainId } = useConnection();
  const { mutateAsync: writeContractAsync } = useWriteContract();
  const { mutate: switchChain, isPending: switching } = useSwitchChain();
  const queryClient = useQueryClient();
  const now = useNowSeconds();
  const [tx, setTx] = useState<TxState>({ kind: "idle" });

  const payload = result.attestationPayload;
  const signature = result.signature;
  const level = result.report.riskLevel;
  const bonus = TRUST_BONUS[level];

  // Why the button is unavailable, if it is (checked in order of what the user can fix).
  let blocker: string | null = null;
  let needsSwitch = false;
  const secondsLeft = payload && now !== null ? Number(payload.message.deadline) - now : null;

  if (!payload || !signature) {
    blocker = result.attestationError?.message ?? "This report came back without an attestation signature.";
  } else if (payload.contractCall.chainId !== GUARDIAN_CHAIN_ID) {
    blocker = `The audit API signs for chain ${payload.contractCall.chainId}, but this app is set to ${GUARDIAN_CHAIN_LABEL}. Check NEXT_PUBLIC_GUARDIAN_CHAIN_ID.`;
  } else if (GUARDIAN_KYA_ADDRESS && !isAddressEqual(GUARDIAN_KYA_ADDRESS, payload.contractCall.address)) {
    blocker = "The audit API and this app point at different GuardianKYA deployments. Check NEXT_PUBLIC_GUARDIAN_KYA_ADDRESS.";
  } else if (!address) {
    blocker = "Connect the wallet this audit was signed for to record it.";
  } else if (!isAddressEqual(address, payload.message.agent)) {
    blocker = `This attestation was signed for ${shortHex(payload.message.agent)}, not the connected wallet. Run the scan again.`;
  } else if (secondsLeft !== null && secondsLeft <= 0 && tx.kind !== "confirmed") {
    blocker = "This attestation expired (valid for 15 minutes). Run the scan again for a fresh one.";
  } else if (chainId !== GUARDIAN_CHAIN_ID) {
    needsSwitch = true;
  }

  async function record() {
    if (!payload || !signature || !address) return;
    const m = payload.message;
    try {
      setTx({ kind: "simulating" });
      const { request } = await simulateContract(wagmiConfig, {
        address: payload.contractCall.address,
        abi: GUARDIAN_KYA_ABI,
        functionName: "recordAuditAttestation",
        args: [m.targetHash, m.targetType, m.riskLevel, m.riskScore, m.summaryHash, BigInt(m.deadline), signature],
        account: address,
        chainId: GUARDIAN_CHAIN_ID,
      });
      setTx({ kind: "signing" });
      const hash = await writeContractAsync(request);
      setTx({ kind: "pending", hash });
      const receipt = await waitForTransactionReceipt(wagmiConfig, { hash, chainId: GUARDIAN_CHAIN_ID });
      if (receipt.status !== "success") {
        setTx({ kind: "error", message: "The transaction was mined but reverted.", hash });
        return;
      }
      const [event] = parseEventLogs({ abi: GUARDIAN_KYA_ABI, logs: receipt.logs, eventName: "AuditAttested" });
      setTx({ kind: "confirmed", hash, newTrustScore: event?.args.newTrustScore ?? null });
      await queryClient.invalidateQueries();
    } catch (e) {
      setTx({ kind: "error", message: describeTxError(e) });
    }
  }

  const busy = tx.kind === "simulating" || tx.kind === "signing" || tx.kind === "pending";

  if (tx.kind === "confirmed") {
    return (
      <div className="rounded-xl border border-safe/40 bg-safe/[0.07] p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-safe">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Attestation recorded on {GUARDIAN_CHAIN_LABEL}
        </p>
        <p className="mt-1.5 text-sm text-ink-dim">
          {tx.newTrustScore !== null ? (
            <>
              Your KYA Trust Score is now <span className="font-mono font-semibold text-ink">{tx.newTrustScore.toString()}</span>.
            </>
          ) : (
            "Your KYA Trust Score has been updated."
          )}{" "}
          The passport and audit history below have been refreshed.
        </p>
        <TxLink hash={tx.hash} />
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-gold/30 bg-gold/[0.05] p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
        <Info className="h-4 w-4 text-gold" aria-hidden /> Before you sign
      </p>
      <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-ink-dim">
        <li>
          <span className="font-semibold text-ink">0 BNB.</span> This transaction sends no BNB and approves no tokens. You only pay the
          network gas fee, which your wallet shows before you confirm.
        </li>
        <li>
          It publicly records this <RiskWord level={level} /> verdict&apos;s hash in GuardianKYA and adds{" "}
          <span className="font-mono text-ink">+{bonus}</span> to your public KYA Trust Score. Your first audit also mints your
          soulbound passport.
        </li>
        {payload && (
          <li>
            Your wallet should show <span className="font-mono text-ink">recordAuditAttestation</span> on{" "}
            <span className="font-mono text-ink">{shortHex(payload.contractCall.address, 8, 6)}</span>. If it shows anything else, reject it.
          </li>
        )}
      </ul>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {needsSwitch ? (
          <button
            type="button"
            onClick={() => switchChain({ chainId: GUARDIAN_CHAIN_ID })}
            disabled={switching}
            className="rounded-lg bg-gold px-4 py-2.5 text-sm font-semibold text-obsidian transition hover:bg-gold-soft disabled:opacity-60"
          >
            {switching ? "Switching…" : `Switch to ${GUARDIAN_CHAIN_LABEL}`}
          </button>
        ) : (
          <button
            type="button"
            onClick={record}
            disabled={Boolean(blocker) || busy}
            className="flex items-center gap-2 rounded-lg bg-gold px-4 py-2.5 text-sm font-semibold text-obsidian shadow-[0_0_0_1px_rgba(245,158,11,0.4),0_8px_24px_-8px_rgba(245,158,11,0.55)] transition hover:bg-gold-soft disabled:cursor-not-allowed disabled:bg-[#3A3020] disabled:text-[#9C8A66] disabled:shadow-none"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : blocker ? <Lock className="h-4 w-4" aria-hidden /> : <ShieldPlus className="h-4 w-4" aria-hidden />}
            {tx.kind === "simulating"
              ? "Checking attestation…"
              : tx.kind === "signing"
                ? "Confirm in your wallet…"
                : tx.kind === "pending"
                  ? "Waiting for block…"
                  : "Record Attestation On-Chain (0 BNB + Gas)"}
          </button>
        )}
        {secondsLeft !== null && secondsLeft > 0 && !blocker && (
          <span className="font-mono text-xs text-ink-faint">
            valid for {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
          </span>
        )}
      </div>

      {blocker && <p className="mt-3 text-xs leading-relaxed text-ink-dim">{blocker}</p>}
      {tx.kind === "pending" && <TxLink hash={tx.hash} />}
      {tx.kind === "error" && (
        <div role="alert" className="mt-3 flex items-start gap-2 text-xs text-danger">
          <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            {tx.message}
            {tx.hash && <TxLink hash={tx.hash} />}
          </span>
        </div>
      )}
    </div>
  );
}

function RiskWord({ level }: { level: (typeof RISK_LEVEL_NAMES)[number] }) {
  const cls = level === "SAFE" ? "text-safe" : level === "CAUTION" ? "text-caution" : "text-danger";
  return <span className={`font-semibold ${cls}`}>{level}</span>;
}

function TxLink({ hash }: { hash: Hex }) {
  if (!EXPLORER_URL) return <span className="mt-2 block font-mono text-xs text-ink-faint">tx {shortHex(hash, 10, 8)}</span>;
  return (
    <a
      href={`${EXPLORER_URL}/tx/${hash}`}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 flex w-fit items-center gap-1.5 font-mono text-xs text-gold-soft underline-offset-4 hover:underline"
    >
      View on BscScan {shortHex(hash, 10, 8)} <ExternalLink className="h-3 w-3" aria-hidden />
    </a>
  );
}
