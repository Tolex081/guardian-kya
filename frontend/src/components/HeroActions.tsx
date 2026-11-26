"use client";

import { ArrowDown } from "lucide-react";
import { SweepButton, SweepLink } from "./Sweep";
import { useGuardianSession } from "./Web3Provider";

/** Primary: jump to the scanner and put the cursor in its input. Secondary: open the agent skill. */
export function HeroActions() {
  const { setSkillOpen } = useGuardianSession();

  return (
    <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
      <SweepLink
        variant="primary"
        href="#scanner"
        onClick={() => {
          // Let the anchor scroll, then focus the probe input without jumping again.
          requestAnimationFrame(() => document.getElementById("scanner-input")?.focus({ preventScroll: true }));
        }}
      >
        Run a pre-flight scan <ArrowDown className="h-4 w-4" aria-hidden />
      </SweepLink>
      <SweepButton variant="quiet" onClick={() => setSkillOpen(true)} aria-haspopup="dialog" className="text-[15px]">
        Add the agent skill to Claude or OpenClaw
      </SweepButton>
    </div>
  );
}
