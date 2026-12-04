"use client";

/**
 * Read-only Watch Mode for Binance Agentic Wallets.
 *
 * An Agentic Wallet keeps its keys in Binance's MPC setup and cannot connect to a browser
 * extension, and its .ai Agent ID cannot be moved to one. So the page lets the user paste that
 * wallet's 0x address and shows its live passport and attestations, read through
 * `GET /api/agent/[address]`. Signing stays with the AI agent's `baw` CLI or the Binance App's
 * built-in browser. One typed address at a time: there is no directory to browse.
 */
import { useId, useState, type FormEvent } from "react";
import { AlertTriangle, BadgeCheck, Eye, Loader2, Search, X } from "lucide-react";
import { useConnection } from "wagmi";
import { getAddress, isAddress, isAddressEqual, type Address } from "viem";
import { shortHex } from "@/lib/auditClient";
import type { AgentIdStatus } from "@/lib/hooks";
import { T } from "@/lib/theme";
import { SweepButton } from "./Sweep";
import { useGuardianSession } from "./Web3Provider";

export const WATCH_MODE_LABEL = "Read-Only Watch Mode";
export const WATCH_MODE_HINT = "Sign attestations via AI Agent CLI or Mobile Wallet Browser";

export const PASSPORT_PANEL_ID = "passport-panel";
const LOOKUP_INPUT_ID = "agentic-lookup-input";

/** Scrolls to the passport panel; with `focusInput`, also puts the cursor in the address field. */
export function revealPassportPanel(focusInput = false) {
  // Wait a frame so a closing <dialog> has released focus and the page is no longer inert.
  requestAnimationFrame(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(PASSPORT_PANEL_ID)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    if (focusInput) document.getElementById(LOOKUP_INPUT_ID)?.focus({ preventScroll: true });
  });
}

/**
 * The address being watched, or null. An address equal to the connected wallet is not "watched":
 * that wallet can sign here, so the normal view applies.
 */
export function useWatchedAddress(): Address | null {
  const { address } = useConnection();
  const { watchAddress } = useGuardianSession();
  if (!watchAddress) return null;
  return address && isAddressEqual(address, watchAddress) ? null : watchAddress;
}

/** "Inspect Agentic Wallet Address (0x…)" input. Used in the passport panel and the connect dialog. */
export function AgenticLookupForm({
  primary = false,
  onInspect,
  className = "",
}: {
  /** The panel copy owns the page-wide input id (the header's "Inspect" link focuses it). */
  primary?: boolean;
  /** Runs after a valid address is set, e.g. to close the dialog. */
  onInspect?: (address: Address) => void;
  className?: string;
}) {
  const { setWatchAddress } = useGuardianSession();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const autoId = useId();
  const inputId = primary ? LOOKUP_INPUT_ID : `${autoId}-lookup`;
  const errorId = `${inputId}-error`;

  function submit(e: FormEvent) {
    e.preventDefault();
    const v = draft.trim();
    if (!isAddress(v, { strict: false })) {
      setError("Enter one full 0x address (40 hex characters).");
      return;
    }
    const checksummed = getAddress(v);
    setError(null);
    setWatchAddress(checksummed);
    setDraft("");
    onInspect?.(checksummed);
  }

  return (
    <form onSubmit={submit} className={className} role="search" aria-label="Inspect an Agentic Wallet address">
      <label htmlFor={inputId} className="readout-label">
        Inspect Agentic Wallet Address (0x…)
      </label>
      <div className="mt-2 flex items-stretch">
        <input
          id={inputId}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError(null);
          }}
          placeholder="0x…"
          spellCheck={false}
          autoComplete="off"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className="probe-input min-w-0 flex-1 border-r-0 !py-2.5"
        />
        <SweepButton type="submit" variant="secondary" className="shrink-0 !px-4">
          <Search className="h-3.5 w-3.5" aria-hidden /> Inspect
        </SweepButton>
      </div>
      {error && (
        <p id={errorId} className="mt-2 text-[13px] text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

/** Agent ID verdict for one address, in the header's wording. */
export function AgentIdBadge({ status, subject = "wallet" }: { status: AgentIdStatus; subject?: "wallet" | "address" }) {
  if (status === "holder") {
    return (
      <span className="flex items-center gap-1.5 text-[13px] text-safe">
        <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
        Verified .ai Agent ID Holder
      </span>
    );
  }
  if (status === "none") {
    return (
      <span className="flex items-center gap-1.5 text-[13px] text-caution">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
        {subject === "wallet" ? "No Agent ID Detected" : "No Agent ID on this address"}
      </span>
    );
  }
  if (status === "error") {
    return <span className="text-[13px] text-ink-dim">Agent ID check unavailable</span>;
  }
  if (status === "idle") return null;
  return (
    <span className="flex items-center gap-1.5 text-[13px] text-ink-dim">
      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
      Checking Agent ID
    </span>
  );
}

/** Ruled strip above the passport while an address is being watched. */
export function WatchModeBanner({ address, agentId }: { address: Address; agentId: AgentIdStatus }) {
  const { setWatchAddress } = useGuardianSession();
  const { address: connected } = useConnection();

  return (
    <div className="mt-4 border-y border-r border-line border-l-2 border-l-caution px-4 py-3.5" role="status" aria-live="polite">
      <div className="flex items-start justify-between gap-4">
        <p className="flex items-center gap-2 text-caution">
          <Eye className="h-4 w-4 shrink-0" aria-hidden />
          <span className="bezel text-[15px]">{WATCH_MODE_LABEL}</span>
        </p>
        <SweepButton
          variant="quiet"
          tone={{ rest: T.accent, hover: T.ink }}
          onClick={() => setWatchAddress(null)}
          className="-mt-0.5 shrink-0 text-[13px]"
        >
          <X className="h-3 w-3" aria-hidden /> {connected ? "Back to my wallet" : "Exit"}
        </SweepButton>
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-dim">({WATCH_MODE_HINT})</p>
      <p className="mt-3 break-all font-mono text-[12px] text-ink">{address}</p>
      <div className="mt-2">
        <AgentIdBadge status={agentId} subject="address" />
      </div>
    </div>
  );
}

/** Compact header pill: which address is being watched; click to jump to it, X to stop. */
export function WatchPill() {
  const watched = useWatchedAddress();
  const { setWatchAddress } = useGuardianSession();
  if (!watched) return null;

  return (
    <span className="flex items-center border border-line-strong">
      <SweepButton
        variant="quiet"
        tone={{ rest: T.caution, hover: T.ink }}
        onClick={() => revealPassportPanel()}
        title={`${WATCH_MODE_LABEL}: ${watched}`}
        aria-label={`${WATCH_MODE_LABEL}: watching ${watched}. Show its passport.`}
        className="!min-h-0 px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] before:hidden"
      >
        <Eye className="h-3.5 w-3.5" aria-hidden />
        {/* Mid-width headers are tight: icon only there; the banner by the passport names the address. */}
        <span className="hidden max-sm:inline lg:inline">
          <span className="hidden xl:inline">Watching </span>
          {shortHex(watched, 4, 4)}
        </span>
      </SweepButton>
      <SweepButton
        variant="icon"
        onClick={() => setWatchAddress(null)}
        aria-label="Exit read-only watch mode"
        className="border-l border-line-strong !p-1.5"
      >
        <X className="h-3 w-3" aria-hidden />
      </SweepButton>
    </span>
  );
}
