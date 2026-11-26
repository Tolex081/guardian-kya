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
import { useGuardianSession } from "./Web3Provider";
import { AuditScanner } from "./AuditScanner";
import { KyaPassportCard } from "./KyaPassportCard";
import { AuditHistory } from "./AuditHistory";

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
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_470px]">
      <div className="min-w-0">
        <AuditScanner />
      </div>

      <div className="min-w-0 space-y-4">
        <form onSubmit={submit} className="glass-card flex flex-col gap-2 p-3" role="search" aria-label="Look up a KYA profile by address">
          <div className="flex items-center gap-2">
            <Search className="ml-1 h-4 w-4 shrink-0 text-ink-faint" aria-hidden />
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Look up a KYA profile: 0x…"
              spellCheck={false}
              aria-label="Agent address"
              className="min-w-0 flex-1 bg-transparent py-1.5 font-mono text-xs text-ink placeholder:text-ink-faint focus:outline-none"
            />
            <button type="submit" className="rounded-md bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-white/10">
              View
            </button>
          </div>
          {lookup && (
            <p className="flex items-center justify-between gap-2 px-1 text-[11px] text-ink-dim">
              <span className="truncate font-mono">Viewing {lookup}</span>
              <button
                type="button"
                onClick={() => {
                  setLookup(null);
                  setDraft("");
                }}
                className="flex shrink-0 items-center gap-1 text-gold-soft hover:underline"
              >
                <X className="h-3 w-3" aria-hidden /> {address ? "Back to my wallet" : "Clear"}
              </button>
            </p>
          )}
          {lookupError && <p className="px-1 text-[11px] text-danger">{lookupError}</p>}
        </form>

        <KyaPassportCard address={viewed} isOwn={isOwn} demo={demoProfile} />
      </div>

      <div className="min-w-0 lg:col-span-2">
        <AuditHistory address={viewed} demo={demoProfile} />
      </div>
    </div>
  );
}
