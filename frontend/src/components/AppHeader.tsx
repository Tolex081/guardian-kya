"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, BadgeCheck, Bot, ChevronDown, Loader2, LogOut, Plug, Wallet } from "lucide-react";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { GuardianLogo } from "./GuardianLogo";
import { SkillBanner, SkillInstallModal } from "./SkillInstallModal";
import { useGuardianSession } from "./Web3Provider";
import { useAgentIdStatus } from "@/lib/hooks";
import { GUARDIAN_CHAIN_ID, GUARDIAN_CHAIN_LABEL } from "@/lib/wagmi";
import { describeTxError, shortHex } from "@/lib/auditClient";

export function AppHeader() {
  const { address, isConnected, chainId: walletChainId } = useConnection();
  const { status } = useAgentIdStatus(address);
  const [skillOpen, setSkillOpen] = useState(false);

  return (
    <div className="sticky top-0 z-30">
      <header className="border-b border-line bg-obsidian/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <a href="#" className="flex items-center gap-3" aria-label="Guardian KYA home">
            <GuardianLogo size={36} />
            <div className="leading-tight">
              <p className="text-[15px] font-semibold tracking-tight text-ink">Guardian KYA</p>
              <p className="hidden text-[11px] font-medium text-gold-soft sm:block">Pre-Flight AI Security for Agentic Wallets</p>
            </div>
          </a>

          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSkillOpen(true)}
              aria-haspopup="dialog"
              className="flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-semibold text-gold-soft transition hover:border-gold hover:bg-gold/15"
            >
              <Bot className="h-3.5 w-3.5" aria-hidden />
              Agent Skill
            </button>
            <NetworkIndicator isConnected={isConnected} walletChainId={walletChainId} />
            {isConnected && <AgentIdPill status={status} />}
            <ConnectButton />
          </div>
        </div>
      </header>
      <SkillBanner onOpen={() => setSkillOpen(true)} />
      <AgentIdNotice isConnected={isConnected} status={status} />
      <SkillInstallModal open={skillOpen} onClose={() => setSkillOpen(false)} />
    </div>
  );
}

function NetworkIndicator({ isConnected, walletChainId }: { isConnected: boolean; walletChainId: number | undefined }) {
  const { mutate: switchChain, isPending, error } = useSwitchChain();
  const onRightChain = !isConnected || walletChainId === GUARDIAN_CHAIN_ID;

  if (!onRightChain) {
    return (
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 rounded-full border border-caution/40 bg-caution/10 px-3 py-1.5 text-xs font-medium text-caution">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
          Wrong network
        </span>
        <button
          type="button"
          onClick={() => switchChain({ chainId: GUARDIAN_CHAIN_ID })}
          disabled={isPending}
          title={error ? describeTxError(error) : undefined}
          className="rounded-full bg-gold px-3 py-1.5 text-xs font-semibold text-obsidian transition hover:bg-gold-soft disabled:opacity-60"
        >
          {isPending ? "Switching…" : `Switch to ${GUARDIAN_CHAIN_LABEL}`}
        </button>
      </div>
    );
  }

  return (
    <span
      className="flex items-center gap-2 rounded-full border border-line bg-panel/70 px-3 py-1.5 text-xs font-medium text-ink-dim"
    >
      <span className="relative flex h-2 w-2">
        {isConnected && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-safe opacity-50" />}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${isConnected ? "bg-safe" : "bg-ink-faint"}`} />
      </span>
      {GUARDIAN_CHAIN_LABEL}
    </span>
  );
}

function AgentIdPill({ status }: { status: ReturnType<typeof useAgentIdStatus>["status"] }) {
  if (status === "holder") {
    return (
      <span className="flex items-center gap-1.5 rounded-full border border-safe/40 bg-safe/10 px-3 py-1.5 text-xs font-semibold text-safe">
        <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
        Verified .ai Agent ID Holder
      </span>
    );
  }
  if (status === "none") {
    return (
      <span className="flex items-center gap-1.5 rounded-full border border-caution/40 bg-caution/10 px-3 py-1.5 text-xs font-semibold text-caution">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
        No Agent ID Detected
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="rounded-full border border-line bg-panel/70 px-3 py-1.5 text-xs text-ink-dim">Agent ID check unavailable</span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 rounded-full border border-line bg-panel/70 px-3 py-1.5 text-xs text-ink-dim">
      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
      Checking Agent ID
    </span>
  );
}

/** Amber bar under the header for wallets without an Agent ID (or no wallet), with the Demo Mode toggle. */
function AgentIdNotice({ isConnected, status }: { isConnected: boolean; status: ReturnType<typeof useAgentIdStatus>["status"] }) {
  const { demoMode, setDemoMode } = useGuardianSession();
  if (isConnected && status !== "none" && !demoMode) return null;

  const message =
    isConnected && status === "none"
      ? "No Agent ID Detected — Claim yours in Binance App (Wallet > Banner > Agent ID)"
      : demoMode
        ? "Demo Mode is on: scans are report-only, the passport shows sample data, and nothing is recorded on-chain."
        : "Connect a browser wallet that holds a .ai Agent ID to record attestations, or explore everything in Demo Mode.";

  return (
    <div className="border-b border-caution/25 bg-[#1A1408]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-xs text-[#FCD9A0]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-caution" aria-hidden />
          <span>{message}</span>
        </p>
        <label className="flex cursor-pointer select-none items-center gap-2.5 text-xs font-medium text-ink">
          Preview Demo Mode
          <button
            type="button"
            role="switch"
            aria-label="Preview Demo Mode"
            aria-checked={demoMode}
            onClick={() => setDemoMode(!demoMode)}
            className={`relative h-5 w-9 rounded-full border transition-colors ${
              demoMode ? "border-gold bg-gold" : "border-line-strong bg-panel"
            }`}
          >
            <span
              className={`absolute top-0.5 h-3.5 w-3.5 rounded-full transition-all ${
                demoMode ? "left-[18px] bg-obsidian" : "left-0.5 bg-ink-dim"
              }`}
            />
          </button>
        </label>
      </div>
    </div>
  );
}

function ConnectButton() {
  const { address, isConnected, connector } = useConnection();
  const connectors = useConnectors();
  const { mutate: connect, isPending, error, reset } = useConnect();
  const { mutate: disconnect } = useDisconnect();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // EIP-6963 announced extensions first; the generic injected connector is the fallback.
  const discovered = connectors.filter((c) => c.id !== "injected");
  const options = discovered.length > 0 ? discovered : connectors;

  if (isConnected && address) {
    return (
      <div className="relative" ref={ref}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-2 rounded-full border border-line-strong bg-panel px-3 py-1.5 font-mono text-xs text-ink transition hover:border-gold/60"
          aria-haspopup="menu"
          aria-expanded={open}
        >
          <Wallet className="h-3.5 w-3.5 text-gold" aria-hidden />
          {shortHex(address)}
          <ChevronDown className="h-3.5 w-3.5 text-ink-dim" aria-hidden />
        </button>
        {open && (
          <div role="menu" className="absolute right-0 mt-2 w-60 rounded-xl border border-line bg-panel p-2 shadow-2xl shadow-black/50">
            <p className="px-2 pb-2 pt-1 text-[11px] text-ink-faint">Connected with {connector?.name ?? "browser wallet"}</p>
            <p className="break-all px-2 pb-2 font-mono text-[11px] text-ink-dim">{address}</p>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                disconnect();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-ink hover:bg-white/5"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden /> Disconnect
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          reset();
          setOpen((o) => !o);
        }}
        className="flex items-center gap-2 rounded-full bg-gold px-4 py-1.5 text-xs font-semibold text-obsidian transition hover:bg-gold-soft"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Plug className="h-3.5 w-3.5" aria-hidden />}
        {isPending ? "Check your wallet…" : "Connect Wallet"}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-72 rounded-xl border border-line bg-panel p-2 shadow-2xl shadow-black/50">
          <p className="px-2 pb-2 pt-1 text-[11px] leading-relaxed text-ink-faint">
            Browser extension wallets only. Guardian never shows QR codes, never asks for pairing codes, seed phrases or private keys.
          </p>
          {options.map((c) => (
            <button
              key={c.uid}
              type="button"
              role="menuitem"
              onClick={() => {
                connect({ connector: c });
                setOpen(false);
              }}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm text-ink hover:bg-white/5"
            >
              {c.icon ? (
                // eslint-disable-next-line @next/next/no-img-element -- wallet-provided data: URI icon
                <img src={c.icon} alt="" className="h-5 w-5 rounded" />
              ) : (
                <Wallet className="h-5 w-5 text-gold" aria-hidden />
              )}
              {c.id === "injected" ? "Browser Wallet" : c.name}
            </button>
          ))}
          <p className="px-2 pt-2 text-[11px] text-ink-faint">Works with Binance Wallet extension, MetaMask, Rabby and Trust Wallet.</p>
        </div>
      )}
      {error && !open && (
        <p role="alert" className="absolute right-0 mt-2 w-72 rounded-lg border border-danger/40 bg-panel p-2 text-[11px] text-danger">
          {/ProviderNotFound|Provider not found/i.test(error.message)
            ? "No browser wallet found. Install the Binance Wallet, MetaMask, Rabby or Trust Wallet extension, or use Demo Mode."
            : describeTxError(error)}
        </p>
      )}
    </div>
  );
}
