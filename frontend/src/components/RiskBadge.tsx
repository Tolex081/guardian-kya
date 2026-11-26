import { ShieldAlert, ShieldCheck, ShieldX } from "lucide-react";
import type { RiskLevelName } from "@/lib/contract";

export const RISK_STYLE: Record<RiskLevelName, { text: string; ring: string; bg: string; hex: string; label: string }> = {
  SAFE: { text: "text-safe", ring: "border-safe/45", bg: "bg-safe/10", hex: "#10B981", label: "SAFE" },
  CAUTION: { text: "text-caution", ring: "border-caution/45", bg: "bg-caution/10", hex: "#F59E0B", label: "CAUTION" },
  DANGER: { text: "text-danger", ring: "border-danger/50", bg: "bg-danger/10", hex: "#F43F5E", label: "DANGER" },
};

const ICON = { SAFE: ShieldCheck, CAUTION: ShieldAlert, DANGER: ShieldX } as const;

export function RiskBadge({ level, score, size = "sm" }: { level: RiskLevelName; score?: number; size?: "sm" | "lg" }) {
  const s = RISK_STYLE[level];
  const Icon = ICON[level];
  if (size === "lg") {
    return (
      <span className={`inline-flex items-center gap-2.5 rounded-xl border ${s.ring} ${s.bg} px-4 py-2 ${s.text}`}>
        <Icon className="h-6 w-6" aria-hidden />
        <span className="text-2xl font-bold tracking-[0.12em]">{s.label}</span>
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md border ${s.ring} ${s.bg} px-2 py-0.5 text-[11px] font-semibold tracking-wide ${s.text}`}>
      <Icon className="h-3 w-3" aria-hidden />
      {s.label}
      {score !== undefined && <span className="font-mono font-medium opacity-80">{score}</span>}
    </span>
  );
}

/** Semicircular 0–100 risk gauge with the analyzer's level thresholds (30 / 70) marked. */
export function RiskGauge({ score, level }: { score: number; level: RiskLevelName }) {
  const clamped = Math.max(0, Math.min(100, score));
  const color = RISK_STYLE[level].hex;
  const tick = (pct: number) => {
    const a = Math.PI * (1 - pct / 100);
    return { x1: 60 + 44 * Math.cos(a), y1: 62 - 44 * Math.sin(a), x2: 60 + 37 * Math.cos(a), y2: 62 - 37 * Math.sin(a) };
  };
  return (
    <div className="relative w-[168px]" role="img" aria-label={`Risk score ${clamped} out of 100`}>
      <svg viewBox="0 0 120 70" className="w-full">
        <path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="#1F2937" strokeWidth="9" strokeLinecap="round" />
        <path
          d="M10 62 A50 50 0 0 1 110 62"
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${Math.max(clamped, 0.5)} 100`}
          className="motion-safe:transition-[stroke-dasharray] motion-safe:duration-700"
        />
        {[30, 70].map((p) => {
          const t = tick(p);
          return <line key={p} {...t} stroke="#4B5563" strokeWidth="1.4" />;
        })}
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
        <span className="font-mono text-4xl font-semibold leading-none text-ink">{clamped}</span>
        <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.2em] text-ink-faint">Risk / 100</span>
      </div>
    </div>
  );
}
