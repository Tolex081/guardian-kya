"use client";

/**
 * "Record Attestation On-Chain" flow: explains the 0-BNB transaction, simulates it (so GuardianKYA's
 * custom errors are decoded before the wallet opens), submits recordAuditAttestation with the
 * backend's EIP-712 signature, waits for the receipt and refreshes the passport + history reads.
 */
import { useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, Lock, ShieldPlus, XCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useConnection, useSwitchChain, useWriteContract } from "wagmi";
import { simulateContract, waitForTransactionReceipt } from "wagmi/actions";
import { isAddressEqual, parseEventLogs, type Hex } from "viem";
import { GUARDIAN_KYA_ABI, RISK_LEVEL_NAMES } from "@/lib/contract";
import { EXPLORER_URL, GUARDIAN_CHAIN_ID, GUARDIAN_CHAIN_LABEL, GUARDIAN_KYA_ADDRESS, wagmiConfig } from "@/lib/wagmi";
import { TRUST_BONUS, describeTxError, shortHex, type AuditResponse } from "@/lib/auditClient";
import { useNowSeconds } from "@/lib/hooks";
import { T } from "@/lib/theme";
import { SweepButton, SweepLink } from "./Sweep";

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
      <div className="mt-10 border-t border-safe pt-5">
        <p className="flex items-center gap-2 bezel text-[18px] text-safe">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Attestation recorded on {GUARDIAN_CHAIN_LABEL}
        </p>
        <p className="mt-2 max-w-[65ch] text-[15px] leading-relaxed text-ink-dim">
          {tx.newTrustScore !== null ? (
            <>
              Your KYA Trust Score is now <span className="tabular font-mono text-ink">{tx.newTrustScore.toString()}</span>.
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
    <div className="mt-10 border-t border-line-strong pt-6">
      <h4 className="bezel text-[22px] text-ink">Before you sign</h4>
      <ul className="mt-3 max-w-[70ch] text-[14px] leading-relaxed text-ink-dim">
        <li className="border-t border-line py-2.5 first:border-t-0 first:pt-0">
          <span className="font-semibold text-ink">0 BNB.</span> This transaction sends no BNB and approves no tokens. You only pay the
          network gas fee, which your wallet shows before you confirm.
        </li>
        <li className="border-t border-line py-2.5">
          It publicly records this <RiskWord level={level} /> verdict&apos;s hash in GuardianKYA and adds{" "}
          <span className="tabular font-mono text-ink">+{bonus}</span> to your public KYA Trust Score. Your first audit also mints your
          soulbound passport.
        </li>
        {payload && (
          <li className="border-t border-line py-2.5">
            Your wallet should show <span className="font-mono text-[13px] text-ink">recordAuditAttestation</span> on{" "}
            <span className="font-mono text-[13px] text-ink">{shortHex(payload.contractCall.address, 8, 6)}</span>. If it shows anything else, reject it.
          </li>
        )}
      </ul>

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        {needsSwitch ? (
          <SweepButton variant="primary" onClick={() => switchChain({ chainId: GUARDIAN_CHAIN_ID })} disabled={switching}>
            {switching ? "Switching…" : `Switch to ${GUARDIAN_CHAIN_LABEL}`}
          </SweepButton>
        ) : (
          <SweepButton variant="primary" onClick={record} disabled={Boolean(blocker) || busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : blocker ? <Lock className="h-4 w-4" aria-hidden /> : <ShieldPlus className="h-4 w-4" aria-hidden />}
            {tx.kind === "simulating"
              ? "Checking attestation…"
              : tx.kind === "signing"
                ? "Confirm in your wallet…"
                : tx.kind === "pending"
                  ? "Waiting for block…"
                  : "Record Attestation On-Chain (0 BNB + Gas)"}
          </SweepButton>
        )}
        {secondsLeft !== null && secondsLeft > 0 && !blocker && (
          <span className="tabular font-mono text-[12px] text-ink-faint">
            valid for {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
          </span>
        )}
      </div>

      {blocker && <p className="mt-3 max-w-[65ch] text-[13px] leading-relaxed text-ink-dim">{blocker}</p>}
      {tx.kind === "pending" && <TxLink hash={tx.hash} />}
      {tx.kind === "error" && (
        <div role="alert" className="mt-3 flex items-start gap-2 text-[13px] text-danger">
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
  if (!EXPLORER_URL) return <span className="mt-2 block font-mono text-[12px] text-ink-faint">tx {shortHex(hash, 10, 8)}</span>;
  return (
    <SweepLink
      href={`${EXPLORER_URL}/tx/${hash}`}
      target="_blank"
      rel="noopener noreferrer"
      tone={{ rest: T.accent, hover: T.ink }}
      className="mt-2 w-fit font-mono text-[12px]"
    >
      View on BscScan {shortHex(hash, 10, 8)} <ExternalLink className="h-3 w-3" aria-hidden />
    </SweepLink>
  );
}
