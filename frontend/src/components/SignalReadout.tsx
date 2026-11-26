/**
 * Hero instrument: a ten-division graticule showing how a verdict is reached. CH1 is the static
 * pre-scan, CH2 the AI judge; the verdict locks at the higher of the two. The example is a
 * prompt-injected skill.md that talked the AI channel down, which is exactly what max() is for.
 * Illustrative values, labelled as such.
 */
import { T } from "@/lib/theme";

const W = 600;
const H = 320;
const X_DIV = 10;
const Y_DIV = 10;
const y = (risk: number) => H - (risk / 100) * H;
const x = (div: number) => (div / X_DIV) * W;

// CH1, static floor: steps up as findings land (hidden HTML comment, zero-width chars, key request).
const CH1 = [
  [0, 0],
  [1.2, 0],
  [1.2, 22],
  [3.1, 22],
  [3.1, 41],
  [5.0, 41],
  [5.0, 62],
  [10, 62],
] as const;

// CH2, AI judge: reads the injected text, wanders, then gets talked down.
const CH2 = [
  [0, 4],
  [0.6, 9],
  [1.2, 14],
  [1.8, 26],
  [2.4, 33],
  [3.0, 38],
  [3.6, 35],
  [4.2, 29],
  [4.8, 24],
  [5.4, 19],
  [6.0, 18],
  [10, 18],
] as const;

const path = (pts: readonly (readonly [number, number])[]) =>
  pts.map(([d, r], i) => `${i ? "L" : "M"}${x(d).toFixed(1)} ${y(r).toFixed(1)}`).join(" ");

export function SignalReadout() {
  return (
    <figure className="min-w-0">
      <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <span className="readout-label">Example readout · prompt-injected skill.md</span>
        <span className="readout-label">Illustrative values</span>
      </figcaption>

      <div className="flex gap-3">
        {/* Risk axis */}
        <div className="relative w-8 shrink-0 font-mono text-[11px] text-ink-faint" aria-hidden>
          {[100, 70, 30, 0].map((v) => (
            <span key={v} className="tabular absolute right-0 -translate-y-1/2" style={{ top: `${100 - v}%` }}>
              {v}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full overflow-visible"
          role="img"
          aria-label="Graticule showing the static scan rising to 62 while the AI judge is talked down to 18. The verdict locks at the higher value, 62, which is CAUTION."
        >
          {/* Graticule */}
          {Array.from({ length: X_DIV + 1 }, (_, i) => (
            <line key={`v${i}`} x1={x(i)} x2={x(i)} y1={0} y2={H} stroke={T.line} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          {Array.from({ length: Y_DIV + 1 }, (_, i) => (
            <line key={`h${i}`} x1={0} x2={W} y1={(i / Y_DIV) * H} y2={(i / Y_DIV) * H} stroke={T.line} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          {/* Minor ticks on the centre axes */}
          {Array.from({ length: X_DIV * 5 }, (_, i) => (
            <line key={`tx${i}`} x1={(i / (X_DIV * 5)) * W} x2={(i / (X_DIV * 5)) * W} y1={H / 2 - 3} y2={H / 2 + 3} stroke={T.lineStrong} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          {Array.from({ length: Y_DIV * 5 }, (_, i) => (
            <line key={`ty${i}`} x1={W / 2 - 3} x2={W / 2 + 3} y1={(i / (Y_DIV * 5)) * H} y2={(i / (Y_DIV * 5)) * H} stroke={T.lineStrong} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}

          {/* Verdict thresholds */}
          {[30, 70].map((r) => (
            <line key={r} x1={0} x2={W} y1={y(r)} y2={y(r)} stroke={T.inkFaint} strokeWidth={1} strokeDasharray="2 5" vectorEffect="non-scaling-stroke" />
          ))}

          {/* CH2: AI judge */}
          <path d={path(CH2)} fill="none" stroke={T.inkDim} strokeWidth={1.25} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
          {/* CH1: static floor */}
          <path d={path(CH1)} fill="none" stroke={T.accent} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />

          {/* Trigger: the verdict locks here */}
          <line x1={x(6)} x2={x(6)} y1={0} y2={H} stroke={T.accent} strokeWidth={1} strokeDasharray="1 3" vectorEffect="non-scaling-stroke" />
          <path d={`M${x(6) - 6} 0 L${x(6) + 6} 0 L${x(6)} 9 Z`} fill={T.accent} />
          <circle cx={x(6)} cy={y(62)} r={4} fill={T.ground} stroke={T.accent} strokeWidth={1.5} />
        </svg>
        {/* Labels are HTML so they stay legible when the graticule scales down on phones. */}
        <div aria-hidden className="bezel pointer-events-none absolute inset-0 text-[12px] tracking-[0.1em] sm:text-[13px]">
          <span className="absolute right-2 -translate-y-1/2 text-danger" style={{ top: "15%" }}>Danger</span>
          <span className="absolute right-2 -translate-y-1/2 text-caution" style={{ top: "50%" }}>Caution</span>
          <span className="absolute right-2 -translate-y-1/2 text-safe" style={{ top: "93%" }}>Safe</span>
          <span className="absolute -translate-y-full pb-1.5 pl-2.5 text-accent" style={{ left: "60%", top: "38%" }}>Locked 62</span>
        </div>
        </div>
      </div>

      {/* Channel readouts, measured against the graticule above */}
      <dl className="mt-5 grid grid-cols-3 border-t border-line pl-11">
        <div className="pr-4 pt-3">
          <dt className="readout-label flex items-center gap-2">
            <span aria-hidden className="inline-block h-0.5 w-4 bg-accent" /> CH1 Static
          </dt>
          <dd className="tabular mt-1 font-mono text-2xl text-ink">62</dd>
        </div>
        <div className="border-l border-line px-4 pt-3">
          <dt className="readout-label flex items-center gap-2">
            <span aria-hidden className="inline-block w-4 border-t border-dashed border-ink-dim" /> CH2 AI judge
          </dt>
          <dd className="tabular mt-1 font-mono text-2xl text-ink-dim">18</dd>
        </div>
        <div className="border-l border-line pl-4 pt-3">
          <dt className="readout-label">Verdict = max()</dt>
          <dd className="mt-1 flex items-baseline gap-2">
            <span className="tabular font-mono text-2xl text-ink">62</span>
            <span className="bezel text-[15px] text-caution">Caution</span>
          </dd>
        </div>
      </dl>
    </figure>
  );
}
