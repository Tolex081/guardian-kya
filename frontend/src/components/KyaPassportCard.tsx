"use client";

/**
 * Soulbound KYA Security Passport: the live on-chain AgentProfile for one address, rendered as a
 * shareable card (PNG export via html2canvas, pre-filled X post).
 *
 * The exported card uses inline hex colours only: html2canvas cannot parse the oklch() colours
 * Tailwind 4 emits, so no Tailwind colour utilities are used inside `cardRef`.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Download, Eye, Loader2, Share2 } from "lucide-react";
import { useReadContract } from "wagmi";
import type { Address } from "viem";
import { GUARDIAN_KYA_ABI } from "@/lib/contract";
import { GUARDIAN_CHAIN_ID, GUARDIAN_CHAIN_LABEL, GUARDIAN_KYA_ADDRESS } from "@/lib/wagmi";
import { shortHex, trustTier } from "@/lib/auditClient";
import type { PassportView } from "@/lib/agentLookup";
import { GuardianLogo } from "./GuardianLogo";
import { SweepButton } from "./Sweep";
import { FONT_DISPLAY, FONT_MONO, FONT_TEXT, T } from "@/lib/theme";

export type { PassportView };

/** Passport data read elsewhere (Watch Mode reads it through /api/agent) instead of through wagmi. */
export interface PassportSource {
  view: PassportView | null;
  isLoading: boolean;
  /** Set when the read failed; shown as the empty-state text. */
  errorText: string | null;
}

/** Clearly labelled sample data for Demo Mode (never presented as a real on-chain profile). */
export const DEMO_PASSPORT: PassportView = {
  trustScore: 165,
  totalAudits: 4,
  dangersBlocked: 2,
  passportTokenId: 0,
  lastAuditTimestamp: 0,
  hasActiveAgentID: false,
  image: null,
};

function decodeTokenImage(uri: string | undefined): string | null {
  const prefix = "data:application/json;base64,";
  if (!uri?.startsWith(prefix)) return null;
  try {
    const json = JSON.parse(atob(uri.slice(prefix.length))) as { image?: unknown };
    return typeof json.image === "string" && json.image.startsWith("data:image/svg+xml") ? json.image : null;
  } catch {
    return null;
  }
}

export function usePassport(address: Address | undefined) {
  const enabled = Boolean(address && GUARDIAN_KYA_ADDRESS);
  const profile = useReadContract({
    address: GUARDIAN_KYA_ADDRESS,
    abi: GUARDIAN_KYA_ABI,
    functionName: "getAgentProfile",
    args: address ? [address] : undefined,
    chainId: GUARDIAN_CHAIN_ID,
    query: { enabled },
  });
  const tokenId = profile.data?.[0].passportTokenId ?? 0n;
  const uri = useReadContract({
    address: GUARDIAN_KYA_ADDRESS,
    abi: GUARDIAN_KYA_ABI,
    functionName: "tokenURI",
    args: [tokenId],
    chainId: GUARDIAN_CHAIN_ID,
    query: { enabled: enabled && tokenId > 0n },
  });

  const view: PassportView | null = profile.data
    ? {
        trustScore: Number(profile.data[0].trustScore),
        totalAudits: Number(profile.data[0].totalAudits),
        dangersBlocked: Number(profile.data[0].dangersBlocked),
        passportTokenId: Number(tokenId),
        lastAuditTimestamp: Number(profile.data[0].lastAuditTimestamp),
        hasActiveAgentID: profile.data[1],
        image: decodeTokenImage(uri.data),
      }
    : null;

  return { view, isLoading: enabled && profile.isLoading, isError: profile.isError, error: profile.error };
}

/** Inline hex only inside the exported card: html2canvas cannot parse oklch(). */
const C = {
  bg: T.ground,
  line: T.lineStrong,
  grid: T.line,
  ink: T.ink,
  dim: T.inkDim,
  faint: T.inkFaint,
  accent: T.accent,
  safe: T.safe,
  danger: T.danger,
} as const;

const TIER_COLOR: Record<ReturnType<typeof trustTier>, string> = {
  UNRANKED: C.faint,
  INITIATE: C.dim,
  SENTINEL: C.ink,
  GUARDIAN: C.accent,
  WARDEN: C.accent,
};

export function KyaPassportCard({
  address,
  isOwn,
  demo,
  source,
}: {
  address: Address | undefined;
  isOwn: boolean;
  demo: boolean;
  /** Read-only Watch Mode: data already fetched from /api/agent, so the wagmi reads are skipped. */
  source?: PassportSource;
}) {
  const onChain = usePassport(demo || source ? undefined : address);
  const live = source ? source.view : onChain.view;
  const isLoading = source ? source.isLoading : onChain.isLoading;
  const isError = source ? Boolean(source.errorText) : onChain.isError;
  const cardRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  // The card is a fixed 420px artifact (that is what exports). Narrow columns show it scaled down.
  const [fit, setFit] = useState({ scale: 1, height: 0 });

  useEffect(() => {
    const frame = frameRef.current;
    const card = cardRef.current;
    if (!frame || !card) return;
    const measure = () => {
      const scale = Math.min(1, frame.clientWidth / CARD_WIDTH);
      const height = card.offsetHeight * scale;
      // The observer fires on every size change; skip no-op updates.
      setFit((prev) => (prev.scale === scale && prev.height === height ? prev : { scale, height }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(frame);
    ro.observe(card);
    return () => ro.disconnect();
    // Re-attach only when the card element can have been swapped (empty state vs card).
  }, [demo, address, isLoading, isError]);
  const [exportError, setExportError] = useState<string | null>(null);

  const view = demo ? DEMO_PASSPORT : live;
  const tier = trustTier(view?.trustScore ?? 0);
  const hasPassport = Boolean(view && view.passportTokenId > 0);

  async function downloadPng() {
    if (!cardRef.current) return;
    setExporting(true);
    setExportError(null);
    try {
      // Export at full size: wait for the unscaled render before capturing.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(cardRef.current, { backgroundColor: C.bg, scale: 2, logging: false, useCORS: true });
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Could not encode the PNG.");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `guardian-kya-passport-${demo ? "demo" : (address ?? "card").slice(0, 10)}.png`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setExportError(`PNG export failed: ${(e as Error).message}`);
    } finally {
      setExporting(false);
    }
  }

  function shareOnX() {
    const text =
      demo || !view
        ? "Just ran an AI pre-flight security scan with Guardian KYA on BNB Chain 🛡️ #AgenticWallet #BinanceWalletHackathon"
        : `Just verified my .ai Agentic Wallet with Guardian KYA on BNB Chain — Trust Score: ${view.trustScore} 🛡️ #AgenticWallet #BinanceWalletHackathon`;
    window.open(`https://x.com/intent/tweet?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  // Share is only offered for your own wallet (the post says "my wallet") once it has a score, or in Demo Mode.
  const canShare = demo || (isOwn && Boolean(view && view.totalAudits > 0));

  return (
    <section aria-labelledby="passport-title">
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <h2 id="passport-title" className="bezel text-[1.75rem] leading-none text-ink">
          KYA Security Passport
        </h2>
        {demo && (
          <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-accent">
            <span aria-hidden className="inline-block h-1.5 w-1.5 bg-accent" />
            Demo data
          </span>
        )}
        {!demo && source && (
          <span className="flex shrink-0 items-center gap-2 whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.08em] text-caution">
            <Eye className="h-3.5 w-3.5" aria-hidden />
            Read-only
          </span>
        )}
      </div>

      {!demo && !address ? (
        <EmptyState text="Connect your wallet, or inspect an Agentic Wallet 0x address, to load its soulbound KYA passport." />
      ) : !demo && !source && !GUARDIAN_KYA_ADDRESS ? (
        <EmptyState text="GuardianKYA is not deployed on this environment yet (NEXT_PUBLIC_GUARDIAN_KYA_ADDRESS is empty). Turn on Preview Demo Mode to see the passport card." />
      ) : !demo && isLoading ? (
        <div className="flex h-56 items-center justify-center border-y border-line text-ink-dim">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        </div>
      ) : !demo && isError ? (
        <EmptyState text={source?.errorText ?? `Could not read GuardianKYA on ${GUARDIAN_CHAIN_LABEL}. Check your connection and retry.`} />
      ) : (
        <>
          <div ref={frameRef} style={{ height: exporting || fit.height === 0 ? undefined : fit.height }}>
            <div
              ref={cardRef}
              style={{
                ...cardStyle,
                transform: exporting || fit.scale === 1 ? undefined : `scale(${fit.scale})`,
                transformOrigin: "top left",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <GuardianLogo size={30} />
                <div style={{ lineHeight: 1.2 }}>
                  <div style={{ fontFamily: FONT_DISPLAY, fontSize: 17, fontWeight: 600, letterSpacing: "0.12em", color: C.ink }}>GUARDIAN KYA PASSPORT</div>
                  <div style={{ fontFamily: FONT_DISPLAY, fontSize: 12, fontWeight: 500, letterSpacing: "0.1em", color: C.faint, marginTop: 3 }}>
                    SOULBOUND · {hasPassport ? `GKYA #${view!.passportTokenId}` : demo ? "DEMO PREVIEW" : "NOT MINTED YET"}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 16, marginTop: 16 }}>
                <div style={thumbStyle}>
                  {view?.image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- on-chain data: URI SVG from tokenURI
                    <img src={view.image} alt={`On-chain passport SVG for token ${view.passportTokenId}`} width={124} height={161} style={{ display: "block", width: 124, height: 161 }} />
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 8, padding: 10, textAlign: "center" }}>
                      <GuardianLogo size={54} />
                      <span style={{ fontSize: 12, lineHeight: 1.35, color: C.faint }}>
                        {demo ? "On-chain SVG renders here" : "First recorded audit mints the passport"}
                      </span>
                    </div>
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: FONT_DISPLAY, fontSize: 13, fontWeight: 500, letterSpacing: "0.1em", color: C.faint }}>TRUST SCORE</div>
                  <div style={{ fontFamily: FONT_MONO, fontSize: 40, fontWeight: 500, lineHeight: 1.1, color: C.accent, fontVariantNumeric: "tabular-nums" }}>
                    {view && view.totalAudits > 0 ? view.trustScore : "—"}
                  </div>
                  <div style={{ display: "inline-block", marginTop: 6, padding: "2px 7px", border: `1px solid ${TIER_COLOR[tier]}`, color: TIER_COLOR[tier], fontFamily: FONT_DISPLAY, fontSize: 12, fontWeight: 600, letterSpacing: "0.12em" }}>
                    {tier}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 14, paddingTop: 10, borderTop: `1px solid ${C.grid}` }}>
                    <Stat label="AUDITS" value={view?.totalAudits ?? 0} color={C.ink} />
                    <Stat label="THREATS BLOCKED" value={view?.dangersBlocked ?? 0} color={(view?.dangersBlocked ?? 0) > 0 ? C.danger : C.ink} />
                  </div>
                </div>
              </div>

              <div style={{ marginTop: 16, paddingTop: 12, borderTop: `1px solid ${C.grid}`, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 12 }}>
                <span style={{ fontFamily: FONT_MONO, fontSize: 12, color: C.dim }}>
                  {demo ? "0xDEMO…0000" : address ? shortHex(address, 8, 6) : ""}
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: 5, color: demo ? C.faint : view?.hasActiveAgentID ? C.safe : C.faint }}>
                  {!demo && view?.hasActiveAgentID && (
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden>
                      <path d="M1.5 5.2 L4 7.6 L8.6 2.4" stroke={C.safe} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                  {demo ? GUARDIAN_CHAIN_LABEL : view?.hasActiveAgentID ? ".ai Agent ID holder" : "No active Agent ID"}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <SweepButton variant="secondary" onClick={downloadPng} disabled={exporting}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4 text-accent" aria-hidden />}
              Download KYA Card (PNG)
            </SweepButton>
            <SweepButton
              variant="secondary"
              onClick={shareOnX}
              disabled={!canShare}
              title={canShare ? undefined : "Record at least one audit from your own wallet to share your score."}
            >
              <Share2 className="h-4 w-4 text-accent" aria-hidden />
              Share on X
            </SweepButton>
          </div>
          {exportError && <p role="alert" className="mt-2 text-[13px] text-danger">{exportError}</p>}
          {!demo && view && view.totalAudits === 0 && (
            <p className="mt-4 text-[13px] leading-relaxed text-ink-faint">
              No audits recorded for this address yet. A first recorded audit starts the Trust Score at 100 plus that verdict&apos;s bonus and mints the passport.
            </p>
          )}
        </>
      )}
    </section>
  );
}

const CARD_WIDTH = 420;

const cardStyle: CSSProperties = {
  width: CARD_WIDTH,
  padding: 20,
  border: `1px solid ${C.line}`,
  background: C.bg,
  color: C.ink,
  fontFamily: FONT_TEXT,
};

const thumbStyle: CSSProperties = {
  width: 124,
  height: 161,
  flexShrink: 0,
  overflow: "hidden",
  border: `1px solid ${C.grid}`,
  background: C.bg,
};

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div>
      <div style={{ fontFamily: FONT_DISPLAY, fontSize: 13, fontWeight: 500, letterSpacing: "0.1em", color: C.faint }}>{label}</div>
      <div style={{ fontFamily: FONT_MONO, fontSize: 19, fontWeight: 500, color, fontVariantNumeric: "tabular-nums" }}>{value}</div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex min-h-48 items-center gap-5 border-y border-line py-8">
      <GuardianLogo size={36} color={T.inkFaint} className="shrink-0" />
      <p className="max-w-[40ch] text-[15px] leading-relaxed text-ink-dim">{text}</p>
    </div>
  );
}
