import { ShieldAlert, ShieldCheck, ShieldX } from "lucide-react";
import type { RiskLevelName } from "@/lib/contract";
import { T } from "@/lib/theme";

export const RISK_STYLE: Record<RiskLevelName, { text: string; hex: string; label: string }> = {
  SAFE: { text: "text-safe", hex: T.safe, label: "SAFE" },
  CAUTION: { text: "text-caution", hex: T.caution, label: "CAUTION" },
  DANGER: { text: "text-danger", hex: T.danger, label: "DANGER" },
};

const ICON = { SAFE: ShieldCheck, CAUTION: ShieldAlert, DANGER: ShieldX } as const;

/** Verdict word with its icon, so the state never relies on colour alone. */
export function RiskBadge({ level, score, size = "sm" }: { level: RiskLevelName; score?: number; size?: "sm" | "lg" }) {
  const s = RISK_STYLE[level];
  const Icon = ICON[level];
  if (size === "lg") {
    return (
      <span className={`inline-flex items-center gap-3 ${s.text}`}>
        <Icon className="h-8 w-8" strokeWidth={1.5} aria-hidden />
        <span className="bezel text-[3.5rem] leading-none tracking-[0.06em]">{s.label}</span>
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] ${s.text}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {s.label}
      {score !== undefined && <span className="tabular text-ink-dim">{score}</span>}
    </span>
  );
}

/**
 * The score measured on a 0–100 graticule: ten divisions, the analyzer's thresholds (30 / 70)
 * marked, the trace drawn up to the score and locked there.
 */
export function RiskScale({ score, level }: { score: number; level: RiskLevelName }) {
  const clamped = Math.max(0, Math.min(100, score));
  const color = RISK_STYLE[level].hex;
  return (
    <div role="img" aria-label={`Risk score ${clamped} out of 100, ${RISK_STYLE[level].label}`} className="w-full">
      <div className="flex items-baseline justify-between">
        <span className="readout-label">Risk / 100</span>
        <span className="tabular font-mono text-[13px] text-ink">{clamped}</span>
      </div>
      <svg viewBox="0 0 400 40" preserveAspectRatio="none" className="mt-2 block h-10 w-full">
        {Array.from({ length: 11 }, (_, i) => (
          <line key={i} x1={i * 40} x2={i * 40} y1={i % 5 === 0 ? 4 : 12} y2={36} stroke={T.line} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        <line x1={0} x2={400} y1={36} y2={36} stroke={T.lineStrong} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        {[30, 70].map((p) => (
          <line key={p} x1={p * 4} x2={p * 4} y1={0} y2={40} stroke={T.inkFaint} strokeWidth={1} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
        ))}
        <line
          x1={0}
          x2={clamped * 4}
          y1={22}
          y2={22}
          stroke={color}
          strokeWidth={3}
          vectorEffect="non-scaling-stroke"
          className="motion-safe:transition-[x2] motion-safe:duration-700"
        />
        <line x1={clamped * 4} x2={clamped * 4} y1={10} y2={34} stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="bezel mt-1.5 grid grid-cols-[30fr_40fr_30fr] text-[12px] font-medium tracking-[0.08em]">
        <span className={level === "SAFE" ? "text-safe" : "text-ink-faint"}>Safe 0–29</span>
        <span className={`text-center ${level === "CAUTION" ? "text-caution" : "text-ink-faint"}`}>Caution 30–69</span>
        <span className={`text-right ${level === "DANGER" ? "text-danger" : "text-ink-faint"}`}>Danger 70+</span>
      </div>
    </div>
  );
}
