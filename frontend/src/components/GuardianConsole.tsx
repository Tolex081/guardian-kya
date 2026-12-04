"use client";

/**
 * Page body: scanner on the left, passport on the right, audit history below.
 * Profiles can only be viewed for the connected wallet or one 0x address typed in directly
 * (Read-Only Watch Mode, read through /api/agent): there is no browsable directory of agents.
 */
import { useConnection } from "wagmi";
import { useAgentIdStatus, type AgentIdStatus } from "@/lib/hooks";
import { AgentLookupError, useAgentLookup } from "@/lib/agentLookup";
import { useGuardianSession } from "./Web3Provider";
import { AuditScanner } from "./AuditScanner";
import { KyaPassportCard } from "./KyaPassportCard";
import { AuditHistory } from "./AuditHistory";
import { AgenticLookupForm, PASSPORT_PANEL_ID, WatchModeBanner, useWatchedAddress } from "./WatchMode";

export function GuardianConsole() {
  const { address } = useConnection();
  const { demoMode } = useGuardianSession();
  const { status } = useAgentIdStatus(address);
  const watched = useWatchedAddress();
  const lookup = useAgentLookup(watched);

  const viewed = watched ?? address;
  const isOwn = Boolean(address && !watched);
  // Demo data only stands in for "my profile" when there is no real one to show.
  const demoProfile = demoMode && !watched && status !== "holder";

  const errorText = lookup.error
    ? lookup.error instanceof AgentLookupError
      ? lookup.error.message
      : "Could not read this passport. Retry in a moment."
    : null;
  const loading = lookup.isPending && !lookup.error;
  const watchAgentId: AgentIdStatus = loading ? "loading" : lookup.data ? (lookup.data.passport.hasActiveAgentID ? "holder" : "none") : "error";

  // The Agentic Wallet hint is for people whose .ai Agent ID is not in the connected wallet.
  const showHint = !watched && (!address || status === "none");

  return (
    <div className="grid gap-y-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:gap-x-12 xl:grid-cols-[minmax(0,1fr)_30rem] xl:gap-x-16">
      <div className="min-w-0">
        <AuditScanner />
      </div>

      <div id={PASSPORT_PANEL_ID} className="min-w-0 scroll-mt-24 lg:border-l lg:border-line lg:pl-12 xl:pl-16">
        <div className="mb-10">
          <AgenticLookupForm primary />
          {showHint && (
            <p className="mt-2.5 text-[13px] leading-relaxed text-ink-faint">
              A Binance Agentic Wallet can&apos;t connect to a browser extension. Paste its 0x address to see its .ai Agent ID, Trust Score
              and attestations read-only.
            </p>
          )}
          {watched && <WatchModeBanner address={watched} agentId={watchAgentId} />}
        </div>

        <KyaPassportCard
          address={viewed}
          isOwn={isOwn}
          demo={demoProfile}
          source={watched ? { view: lookup.data?.passport ?? null, isLoading: loading, errorText } : undefined}
        />
      </div>

      <div className="min-w-0 lg:col-span-2">
        <AuditHistory
          address={viewed}
          demo={demoProfile}
          source={
            watched ? { rows: lookup.data?.audits ?? [], total: lookup.data?.totalAudits ?? 0, loading, errorText } : undefined
          }
        />
      </div>
    </div>
  );
}
