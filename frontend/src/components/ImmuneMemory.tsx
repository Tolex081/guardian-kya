"use client";

/**
 * Collective Immune Memory: what .ai Agent ID holders already recorded on-chain for this exact
 * target (GuardianKYA.getTargetRisk), drawn as a scope trace with one pulse per attestation.
 * Plus the "Embed KYA Shield" drawer with the live badge and copy-ready snippets.
 */
import { useState } from "react";
import { motion } from "motion/react";
import { X } from "lucide-react";
import type { Hex } from "viem";
import type { RiskLevelName } from "@/lib/contract";
import type { AuditResponse } from "@/lib/auditClient";
import { shortHex } from "@/lib/auditClient";
import { useTargetRisk } from "@/lib/hooks";
import {
  IMMUNE_MEMORY_ANCHOR,
  badgeLinkTarget,
  buildBadgeEmbed,
  pluralAttestations,
  type CollectiveMemory,
  type TargetRisk,
} from "@/lib/immuneMemory";
import { GUARDIAN_CHAIN_LABEL } from "@/lib/wagmi";
import { EASE_OUT, T } from "@/lib/theme";
import { CopyField, useSiteOrigin } from "./CopyField";
import { RiskBadge, RISK_STYLE } from "./RiskBadge";
import { SweepButton } from "./Sweep";

type Context = "prescan" | "verdict" | "link";

const SEVERITY_RANK: Record<RiskLevelName, number> = { SAFE: 0, CAUTION: 1, DANGER: 2 };

/** Client read first (it refreshes after a new attestation); the API's snapshot fills in when it cannot run. */
function useMemoryState(targetHash: Hex | null, fallback?: CollectiveMemory) {
  const live = useTargetRisk(targetHash);
  if (live.configured && !live.error) {
    return { risk: live as TargetRisk, loading: live.loading, available: true };
  }
  if (fallback && (fallback.status === "recorded" || fallback.status === "none")) {
    return {
      risk: { audited: fallback.audited, level: fallback.latestRiskLevel, count: fallback.attestationCount },
      loading: false,
      available: true,
    };
  }
  return {
    risk: { audited: false, level: null, count: 0 } as TargetRisk,
    loading: live.loading,
    available: false,
    // No GuardianKYA on this deployment (client or API): there is no memory to report, not an outage.
    unconfigured: !live.configured && (!fallback || fallback.status === "not_configured"),
  };
}

export function ImmuneMemoryPanel({
  targetHash,
  context,
  fallback,
  freshLevel,
  onDismiss,
}: {
  targetHash: Hex | null;
  context: Context;
  fallback?: CollectiveMemory;
  /** The verdict of the scan just run, to call out a disagreement with the on-chain record. */
  freshLevel?: RiskLevelName;
  onDismiss?: () => void;
}) {
  const { risk, loading, available, unconfigured } = useMemoryState(targetHash, fallback);
  if (!targetHash) return null;

  const recorded = risk.audited && risk.level !== null;

  if (!recorded) {
    // Live typing stays quiet until there is something to say; so does a build without a contract.
    if (context === "prescan" || loading || (unconfigured && context !== "link")) return null;
    return (
      <div className="mt-8 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-y border-line py-3" aria-live="polite">
        <p className="text-[13px] leading-relaxed text-ink-dim">
          <span className="readout-label mr-3">Immune memory</span>
          {unconfigured
            ? "GuardianKYA is not configured on this deployment, so on-chain verdicts cannot be shown here."
            : !available
            ? "Prior on-chain verdicts could not be read right now. Treat this target as unknown, not as clean."
            : context === "link"
              ? `No .ai agent has recorded a verdict for ${shortHex(targetHash, 8, 6)} on-chain yet.`
              : "No .ai agent has recorded a verdict for this exact target yet. Record yours to start its memory."}
        </p>
        {onDismiss && <DismissButton onClick={onDismiss} />}
      </div>
    );
  }

  const level = risk.level as RiskLevelName;
  const tone = RISK_STYLE[level];
  const disagrees = freshLevel !== undefined && freshLevel !== level;
  const priorWorse = disagrees && SEVERITY_RANK[level] > SEVERITY_RANK[freshLevel];

  const headline =
    level === "DANGER"
      ? "Agents holding .ai Agent IDs already flagged this exact target as DANGER on-chain."
      : level === "CAUTION"
        ? "Agents holding .ai Agent IDs already recorded CAUTION for this exact target."
        : "Agents holding .ai Agent IDs already recorded this exact target as SAFE.";

  return (
    <section
      aria-label="Collective immune memory"
      aria-live="polite"
      className="@container mt-8 border border-line-strong"
      style={{ borderLeftColor: tone.hex, borderLeftWidth: 2 }}
    >
      <header className="flex items-center justify-between gap-4 border-b border-line px-4 py-2.5">
        <span className="readout-label flex items-center gap-2.5 !text-ink">
          <span aria-hidden className="relative inline-flex h-1.5 w-1.5">
            <span className="absolute inset-0 motion-safe:animate-ping" style={{ backgroundColor: tone.hex, opacity: 0.6 }} />
            <span className="relative h-1.5 w-1.5" style={{ backgroundColor: tone.hex }} />
          </span>
          Collective immune memory
        </span>
        <span className="flex items-center gap-3">
          <span className="hidden font-mono text-[10.5px] text-ink-faint @md:inline">getTargetRisk · {GUARDIAN_CHAIN_LABEL}</span>
          {onDismiss && <DismissButton onClick={onDismiss} />}
        </span>
      </header>

      <div className="grid items-center gap-x-6 gap-y-4 px-4 py-4 @xl:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <RiskBadge level={level} />
            <span className="tabular font-mono text-[12px] text-ink">{pluralAttestations(risk.count)}</span>
            <span className="font-mono text-[11px] text-ink-faint">latest recorded verdict</span>
          </p>
          <p className="mt-2.5 max-w-[60ch] text-[15px] leading-snug text-ink">{headline}</p>
          <p className="mt-1.5 max-w-[66ch] text-[13px] leading-relaxed text-ink-dim">{IMMUNE_MEMORY_ANCHOR}</p>
          {context === "prescan" && (
            <p className="mt-1.5 max-w-[66ch] text-[13px] leading-relaxed text-ink-faint">
              Context only: run the scan for a fresh verdict before acting.
            </p>
          )}
          {context === "link" && (
            <p className="mt-1.5 max-w-[66ch] text-[13px] leading-relaxed text-ink-faint">
              Opened from a KYA Shield for target <span className="font-mono">{shortHex(targetHash, 8, 6)}</span>. Paste the original
              contract, skill or calldata below to re-scan it.
            </p>
          )}
          {disagrees && (
            <p className={`mt-2 max-w-[66ch] text-[13px] leading-relaxed ${priorWorse ? "text-caution" : "text-ink-dim"}`}>
              This scan reads {freshLevel}; the latest on-chain record reads {level}.
              {priorWorse ? " Treat it as at least CAUTION and review the findings before you continue." : ""}
            </p>
          )}
        </div>
        <ScopeTrace count={risk.count} color={tone.hex} level={level} />
      </div>
    </section>
  );
}

function DismissButton({ onClick }: { onClick: () => void }) {
  return (
    <SweepButton variant="icon" onClick={onClick} aria-label="Dismiss immune memory readout" className="-my-1 shrink-0">
      <X className="h-3.5 w-3.5" aria-hidden />
    </SweepButton>
  );
}

const MAX_PULSES = 12;

/** One pulse per attestation on a graticule, amplitude by verdict. Decorative: the text above carries the data. */
function ScopeTrace({ count, color, level }: { count: number; color: string; level: RiskLevelName }) {
  const W = 240;
  const H = 56;
  const mid = H / 2;
  const pulses = Math.min(count, MAX_PULSES);
  const amp = level === "DANGER" ? 22 : level === "CAUTION" ? 15 : 9;
  const step = W / (pulses + 1);
  let d = `M0 ${mid}`;
  for (let i = 1; i <= pulses; i++) {
    const x = i * step;
    d += ` L${(x - 6).toFixed(1)} ${mid} L${(x - 3).toFixed(1)} ${mid - amp} L${(x + 1).toFixed(1)} ${mid + amp * 0.55} L${(x + 4).toFixed(1)} ${mid}`;
  }
  d += ` L${W} ${mid}`;

  return (
    <div aria-hidden className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-14 w-full" preserveAspectRatio="none">
        {Array.from({ length: 9 }, (_, i) => (
          <line key={`v${i}`} x1={(i * W) / 8} x2={(i * W) / 8} y1={0} y2={H} stroke={T.line} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={`h${f}`}
            x1={0}
            x2={W}
            y1={H * f}
            y2={H * f}
            stroke={f === 0.5 ? T.lineStrong : T.line}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <motion.path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={1.6}
          vectorEffect="non-scaling-stroke"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.1, ease: EASE_OUT }}
        />
      </svg>
      <p className="mt-1 flex justify-between font-mono text-[10.5px] text-ink-faint">
        <span>{count > MAX_PULSES ? `${MAX_PULSES} of ${count} shown` : "1 pulse = 1 attestation"}</span>
        <span>{GUARDIAN_CHAIN_LABEL === "BNB Smart Chain" ? "BSC 56" : GUARDIAN_CHAIN_LABEL}</span>
      </p>
    </div>
  );
}

// ─── Embed KYA Shield ────────────────────────────────────────────────────────

export function EmbedShield({ result }: { result: AuditResponse }) {
  const origin = useSiteOrigin();
  const targetHash = result.targetHash;
  const risk = useTargetRisk(targetHash);
  const recorded = risk.configured && !risk.error ? risk.audited : Boolean(result.collectiveMemory?.audited);
  const level = risk.configured && !risk.error ? risk.level : (result.collectiveMemory?.latestRiskLevel ?? null);
  const count = risk.configured && !risk.error ? risk.count : (result.collectiveMemory?.attestationCount ?? 0);
  const onChainSafe = recorded && level === "SAFE";

  // Opens itself once a SAFE attestation is on-chain, until the user toggles it.
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? onChainSafe;

  const embed = buildBadgeEmbed(origin, targetHash, badgeLinkTarget(result.report.targetType, targetHash, result.report.targetMeta));
  // Same-origin preview so local and preview builds show their own chain state; `v` busts the cache per attestation.
  const previewSrc = `/api/badge/${targetHash}?v=${count}`;

  return (
    <details
      open={open}
      onToggle={(e) => setToggled(e.currentTarget.open)}
      className="group mt-8 border-y border-line py-3"
    >
      <motion.summary
        initial="rest"
        animate="rest"
        whileHover="hover"
        variants={{ rest: { color: open ? T.ink : T.inkDim }, hover: { color: T.ink } }}
        transition={{ duration: 0.3, ease: EASE_OUT }}
        className="cursor-pointer select-none bezel text-[14px] marker:text-ink-faint"
      >
        Embed KYA Shield
        {onChainSafe && <span className="ml-3 font-mono text-[11px] normal-case tracking-normal text-safe">SAFE on-chain · ready to embed</span>}
      </motion.summary>

      <div className="mt-4">
        <p className="max-w-[66ch] text-[14px] leading-relaxed text-ink-dim">
          Put this target&apos;s live on-chain verdict in a GitHub README or a <span className="font-mono text-[13px]">skill.md</span>. The badge
          reads GuardianKYA directly and refreshes within a minute of each new attestation.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="readout-label">Live preview</span>
          {/* eslint-disable-next-line @next/next/no-img-element -- dynamic SVG from our own API, not an optimizable asset */}
          <img src={previewSrc} alt={`Guardian KYA shield for ${shortHex(targetHash, 8, 6)}`} height={22} className="h-[22px] w-auto" />
        </div>

        <div className="mt-5">
          <h5 className="readout-label">Markdown badge</h5>
          <CopyField value={embed.markdown} label="Copy Markdown badge" mono multiline />
        </div>
        <div className="mt-4">
          <h5 className="readout-label">HTML / skill.md snippet</h5>
          <CopyField value={embed.html} label="Copy HTML snippet" mono multiline />
        </div>

        <p className="mt-3 max-w-[66ch] text-[12.5px] leading-relaxed text-ink-faint">
          {recorded
            ? `Currently shows ${level} from ${pluralAttestations(count)}. It follows the latest recorded verdict, so it changes if a later scan finds a problem.`
            : "Until a .ai agent records an attestation for this target, the badge reads UNVERIFIED · SCAN KYA."}
        </p>
      </div>
    </details>
  );
}
