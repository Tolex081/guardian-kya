"use client";

/**
 * How it works, as the path a signal takes through Guardian. The page's one scroll moment:
 * GSAP ScrollTrigger scrubs a trace down the left rail and each stage locks (lights) when the
 * trace reaches it. Everything is visible by default; under reduced motion the trace is simply
 * drawn in full and every stage is lit.
 */
import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const STAGES: { title: string; body: ReactNode }[] = [
  {
    title: "The agent loads the skill",
    body: (
      <>
        The user pastes one line into Claude, OpenClaw or an agentic wallet CLI:{" "}
        <code className="font-mono text-[12px] text-ink">Load …/skill.md and run a pre-flight safety check on my wallet</code>.
      </>
    ),
  },
  {
    title: "Before acting, it calls the audit API",
    body: (
      <>
        <code className="font-mono text-[12px] text-ink">POST /api/audit</code> with the contract address, the skill URL or text, or
        the calldata it is about to sign.
      </>
    ),
  },
  {
    title: "Static pre-scan, then the AI judge",
    body: (
      <>
        A deterministic scanner produces findings and a floor score. An LLM judge reviews the evidence, but the final score is{" "}
        <code className="font-mono text-[12px] text-ink">max(aiScore, staticScore)</code>: a prompt-injected skill cannot talk the
        judge down to SAFE.
      </>
    ),
  },
  {
    title: "The agent shows the verdict",
    body: (
      <>
        On <span className="text-danger">DANGER</span> it halts. On <span className="text-caution">CAUTION</span> it asks. On{" "}
        <span className="text-safe">SAFE</span> it may prepare the action, which the user still confirms in their own wallet.
      </>
    ),
  },
  {
    title: "Optional on-chain record",
    body: (
      <>
        The server signs an EIP-712 attestation. The user submits it from their own wallet for 0 BNB, which mints a soulbound
        passport on the first audit and raises their public Trust Score.
      </>
    ),
  },
];

export function SignalPath() {
  const root = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    gsap.registerPlugin(ScrollTrigger);

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const trace = el.querySelector<HTMLElement>("[data-trace]");
      const stages = gsap.utils.toArray<HTMLElement>("[data-stage]", el);

      gsap.fromTo(
        trace,
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: "none",
          scrollTrigger: { trigger: el, start: "top 70%", end: "bottom 55%", scrub: 0.6 },
        },
      );

      stages.forEach((stage) => {
        stage.dataset.locked = "false";
        ScrollTrigger.create({
          trigger: stage,
          start: "top 62%",
          onEnter: () => (stage.dataset.locked = "true"),
          onLeaveBack: () => (stage.dataset.locked = "false"),
        });
      });

      return () => stages.forEach((s) => (s.dataset.locked = "true"));
    });

    return () => mm.revert();
  }, []);

  return (
    <ol ref={root} className="relative">
      {/* Rail and the trace that runs down it */}
      <span aria-hidden className="absolute bottom-3 left-[7px] top-3 w-px bg-line" />
      <span aria-hidden data-trace className="absolute bottom-3 left-[7px] top-3 w-px origin-top bg-accent" />

      {STAGES.map((s, i) => (
        <li
          key={s.title}
          data-stage
          data-locked="true"
          className="group relative grid grid-cols-[15px_minmax(0,1fr)] gap-x-6 pb-10 last:pb-0 sm:grid-cols-[15px_5.5rem_minmax(0,1fr)]"
        >
          <span
            aria-hidden
            className="relative z-10 mt-[7px] h-[15px] w-[15px] border border-line-strong bg-ground transition-colors duration-500 ease-out-expo group-data-[locked=true]:border-accent group-data-[locked=true]:bg-accent"
          />
          <span className="readout-label hidden pt-2.5 transition-colors duration-500 ease-out-expo group-data-[locked=true]:text-accent sm:block">
            Stage {i + 1}
          </span>
          <div className="col-start-2 max-w-[62ch] sm:col-start-3">
            <h3 className="bezel text-[22px] leading-tight text-ink-dim transition-colors duration-500 ease-out-expo group-data-[locked=true]:text-ink">
              {s.title}
            </h3>
            <p className="mt-2 text-[16px] leading-relaxed text-ink-dim">{s.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
