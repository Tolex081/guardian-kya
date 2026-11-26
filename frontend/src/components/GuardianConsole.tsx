"use client";

/**
 * Page body: scanner on the left, passport on the right, audit history below.
 * Profiles can only be viewed for the connected wallet or one 0x address typed in directly:
 * there is no browsable directory of agents.
 */
import { useState, type FormEvent } from "react";
import { Search, X } from "lucide-react";
import { useConnection } from "wagmi";
import { getAddress, isAddress, isAddressEqual, type Address } from "viem";
import { useAgentIdStatus } from "@/lib/hooks";
import { T } from "@/lib/theme";
import { useGuardianSession } from "./Web3Provider";
import { AuditScanner } from "./AuditScanner";
import { KyaPassportCard } from "./KyaPassportCard";
import { AuditHistory } from "./AuditHistory";
import { SweepButton } from "./Sweep";

export function GuardianConsole() {
  const { address } = useConnection();
  const { demoMode } = useGuardianSession();
  const { status } = useAgentIdStatus(address);
  const [lookup, setLookup] = useState<Address | null>(null);
  const [draft, setDraft] = useState("");
  const [lookupError, setLookupError] = useState<string | null>(null);

  const viewed = lookup ?? address;
  const isOwn = Boolean(address && viewed && isAddressEqual(address, viewed));
  // Demo data only stands in for "my profile" when there is no real one to show.
  const demoProfile = demoMode && !lookup && status !== "holder";

  function submit(e: FormEvent) {
    e.preventDefault();
    const v = draft.trim();
    if (!isAddress(v)) {
      setLookupError("Enter one full 0x address (40 hex characters).");
      return;
    }
    setLookupError(null);
    setLookup(getAddress(v));
  }

  return (
    <div className="grid gap-y-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:gap-x-12 xl:grid-cols-[minmax(0,1fr)_30rem] xl:gap-x-16">
      <div className="min-w-0">
        <AuditScanner />
      </div>

      <div className="min-w-0 lg:border-l lg:border-line lg:pl-12 xl:pl-16">
        <form onSubmit={submit} className="mb-10" role="search" aria-label="Look up a KYA profile by address">
          <label htmlFor="lookup-input" className="readout-label">
            Look up a KYA profile
          </label>
          <div className="mt-2 flex items-stretch">
            <input
              id="lookup-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="0x…"
              spellCheck={false}
              className="probe-input min-w-0 flex-1 border-r-0 !py-2.5"
            />
            <SweepButton type="submit" variant="secondary" className="shrink-0 !px-4">
              <Search className="h-3.5 w-3.5" aria-hidden /> View
            </SweepButton>
          </div>
          {lookup && (
            <p className="mt-2 flex items-center justify-between gap-3 text-[12px] text-ink-dim">
              <span className="truncate font-mono">Viewing {lookup}</span>
              <SweepButton
                variant="quiet"
                tone={{ rest: T.accent, hover: T.ink }}
                onClick={() => {
                  setLookup(null);
                  setDraft("");
                }}
                className="shrink-0 text-[13px]"
              >
                <X className="h-3 w-3" aria-hidden /> {address ? "Back to my wallet" : "Clear"}
              </SweepButton>
            </p>
          )}
          {lookupError && <p className="mt-2 text-[13px] text-danger">{lookupError}</p>}
        </form>

        <KyaPassportCard address={viewed} isOwn={isOwn} demo={demoProfile} />
      </div>

      <div className="min-w-0 lg:col-span-2">
        <AuditHistory address={viewed} demo={demoProfile} />
      </div>
    </div>
  );
}
