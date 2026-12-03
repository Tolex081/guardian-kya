"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, BadgeCheck, ChevronDown, Loader2, LogOut, Wallet } from "lucide-react";
import { motion } from "motion/react";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { GuardianLogo } from "./GuardianLogo";
import { SkillBanner, SkillInstallModal } from "./SkillInstallModal";
import { SweepButton, SweepLink } from "./Sweep";
import { useGuardianSession } from "./Web3Provider";
import { useAgentIdStatus } from "@/lib/hooks";
import { GUARDIAN_CHAIN_ID, GUARDIAN_CHAIN_LABEL } from "@/lib/wagmi";
import { describeTxError, shortHex } from "@/lib/auditClient";
import { EASE_OUT, T } from "@/lib/theme";

const RAIL = "mx-auto w-full max-w-[90rem] px-5 sm:px-8 lg:px-12";

export function AppHeader() {
  const { address, isConnected, chainId: walletChainId } = useConnection();
  const { status } = useAgentIdStatus(address);
  const { skillOpen, setSkillOpen } = useGuardianSession();

  return (
    <>
      {/* Only the rail sticks; the notices below scroll away with the page. */}
      <header className="sticky top-0 z-30 border-b border-line bg-ground">
        <div className={`${RAIL} flex flex-wrap items-center gap-x-8 gap-y-2 py-3`}>
          <SweepLink href="#" variant="quiet" aria-label="Guardian KYA home" className="order-1 gap-3 !py-1" tone={{ rest: T.ink, hover: T.ink }}>
            <GuardianLogo size={30} />
            <span className="leading-none">
              <span className="bezel block text-[19px] tracking-[0.1em] text-ink">Guardian KYA</span>
              <span className="mt-1 hidden text-[12px] tracking-normal text-ink-faint sm:block">Pre-Flight AI Security for Agentic Wallets</span>
            </span>
          </SweepLink>

          <div className="order-3 flex w-full flex-wrap items-center gap-x-6 gap-y-1 border-t border-line pt-2 sm:order-2 sm:ml-auto sm:w-auto sm:border-t-0 sm:pt-0">
            <SweepButton variant="quiet" onClick={() => setSkillOpen(true)} aria-haspopup="dialog" className="bezel text-[14px]">
              Agent Skill
            </SweepButton>
            <NetworkIndicator isConnected={isConnected} walletChainId={walletChainId} />
            {isConnected && <AgentIdStatus status={status} />}
          </div>

          <div className="order-2 ml-auto sm:order-3 sm:ml-0">
            <ConnectButton />
          </div>
        </div>
      </header>
      <SkillBanner onOpen={() => setSkillOpen(true)} />
      <AgentIdNotice isConnected={isConnected} status={status} />
      <SkillInstallModal open={skillOpen} onClose={() => setSkillOpen(false)} />
    </>
  );
}

function NetworkIndicator({ isConnected, walletChainId }: { isConnected: boolean; walletChainId: number | undefined }) {
  const { mutate: switchChain, isPending, error } = useSwitchChain();
  const onRightChain = !isConnected || walletChainId === GUARDIAN_CHAIN_ID;

  if (!onRightChain) {
    return (
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-1.5 text-[13px] text-caution">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
          Wrong network
        </span>
        <SweepButton
          variant="secondary"
          onClick={() => switchChain({ chainId: GUARDIAN_CHAIN_ID })}
          disabled={isPending}
          title={error ? describeTxError(error) : undefined}
          className="!px-3 !py-1.5 !text-[13px]"
        >
          {isPending ? "Switching…" : `Switch to ${GUARDIAN_CHAIN_LABEL}`}
        </SweepButton>
      </div>
    );
  }

  return (
    <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-dim">
      <span aria-hidden className={`inline-block h-1.5 w-1.5 ${isConnected ? "bg-accent" : "bg-ink-faint"}`} />
      {GUARDIAN_CHAIN_LABEL}
    </span>
  );
}

function AgentIdStatus({ status }: { status: ReturnType<typeof useAgentIdStatus>["status"] }) {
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
        No Agent ID Detected
      </span>
    );
  }
  if (status === "error") {
    return <span className="text-[13px] text-ink-dim">Agent ID check unavailable</span>;
  }
  return (
    <span className="flex items-center gap-1.5 text-[13px] text-ink-dim">
      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
      Checking Agent ID
    </span>
  );
}

/** Ruled strip under the header for wallets without an Agent ID (or no wallet), with the Demo Mode switch. */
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
    <div className="border-b border-line bg-ground">
      <div className={`${RAIL} flex flex-wrap items-center gap-x-6 gap-y-2 py-2.5`}>
        <p className="flex min-w-[min(100%,18rem)] flex-1 items-center gap-2.5 text-[13px] text-ink-dim">
          <span aria-hidden className={`inline-block h-1.5 w-1.5 shrink-0 ${demoMode ? "bg-accent" : "bg-ink-faint"}`} />
          <span>{message}</span>
        </p>
        <DemoSwitch on={demoMode} onToggle={() => setDemoMode(!demoMode)} />
      </div>
    </div>
  );
}

function DemoSwitch({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      initial="rest"
      animate="rest"
      whileHover="hover"
      whileFocus="hover"
      whileTap={{ scale: 0.98 }}
      className="flex min-h-8 items-center gap-3 text-[13px]"
    >
      <motion.span
        variants={{ rest: { color: T.inkDim }, hover: { color: T.ink } }}
        transition={{ duration: 0.3, ease: EASE_OUT }}
        className="bezel text-[14px]"
      >
        Preview Demo Mode
      </motion.span>
      <motion.span
        aria-hidden
        variants={{
          rest: { borderColor: on ? T.accent : T.lineStrong },
          hover: { borderColor: T.accent },
        }}
        transition={{ duration: 0.3, ease: EASE_OUT }}
        className="relative flex h-[18px] w-9 items-center border px-[3px]"
      >
        <motion.span
          layout
          transition={{ duration: 0.35, ease: EASE_OUT }}
          className={`block h-2.5 w-2.5 ${on ? "ml-auto bg-accent" : "bg-ink-dim"}`}
        />
      </motion.span>
      <span aria-hidden className="w-6 font-mono text-[11px] uppercase text-ink-faint">
        {on ? "On" : "Off"}
      </span>
    </motion.button>
  );
}

/** Phone users have no extensions; wallet apps' built-in browsers inject a provider instead (no QR or pairing). */
const MOBILE_WALLET_HINT =
  "On your phone? Open this page in the Binance App's built-in browser (Wallet, then the DApp browser) and connect from there. Your .ai Agent ID wallet lives in that app.";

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
        <SweepButton
          variant="secondary"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={open}
          className="!px-3 !py-1.5 font-mono !text-[12px] !normal-case !tracking-normal"
        >
          <Wallet className="h-3.5 w-3.5 text-accent" aria-hidden />
          {shortHex(address)}
          <ChevronDown className="h-3.5 w-3.5 text-ink-dim" aria-hidden />
        </SweepButton>
        {open && (
          <div role="menu" className="absolute right-0 mt-2 w-64 border border-line-strong bg-ground py-2 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.7)]">
            <p className="px-3 pb-1 text-[12px] text-ink-faint">Connected with {connector?.name ?? "browser wallet"}</p>
            <p className="break-all px-3 pb-2 font-mono text-[11px] text-ink-dim">{address}</p>
            <div className="border-t border-line pt-1">
              <SweepButton
                variant="row"
                role="menuitem"
                onClick={() => {
                  disconnect();
                  setOpen(false);
                }}
              >
                <LogOut className="h-3.5 w-3.5 text-ink-dim" aria-hidden /> Disconnect
              </SweepButton>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <SweepButton
        variant="secondary"
        onClick={() => {
          reset();
          setOpen((o) => !o);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        className="!px-4 !py-2 !text-[14px]"
      >
        {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
        {isPending ? "Check your wallet…" : "Connect Wallet"}
      </SweepButton>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-76 border border-line-strong bg-ground py-2 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.7)]">
          <p className="px-3 pb-2 text-[12px] leading-relaxed text-ink-faint">
            Browser wallets only: an extension, or a wallet app&apos;s built-in browser. Guardian never shows QR codes, never asks for pairing codes, seed phrases or private keys.
          </p>
          <div className="border-y border-line py-1">
            {options.map((c) => (
              <SweepButton
                key={c.uid}
                variant="row"
                role="menuitem"
                onClick={() => {
                  connect({ connector: c });
                  setOpen(false);
                }}
              >
                {c.icon ? (
                  // eslint-disable-next-line @next/next/no-img-element -- wallet-provided data: URI icon
                  <img src={c.icon} alt="" className="h-5 w-5" />
                ) : (
                  <Wallet className="h-4 w-4 text-accent" aria-hidden />
                )}
                {c.id === "injected" ? "Browser Wallet" : c.name}
              </SweepButton>
            ))}
          </div>
          <p className="px-3 pt-2 text-[12px] text-ink-faint">Works with Binance Wallet extension, MetaMask, Rabby and Trust Wallet.</p>
          <p className="px-3 pt-2 text-[12px] leading-relaxed text-ink-dim">{MOBILE_WALLET_HINT}</p>
        </div>
      )}
      {error && !open && (
        <p role="alert" className="absolute right-0 mt-2 w-72 border border-danger bg-ground p-3 text-[12px] leading-relaxed text-danger">
          {/ProviderNotFound|Provider not found/i.test(error.message)
            ? `No browser wallet found. Install the Binance Wallet, MetaMask, Rabby or Trust Wallet extension, or use Demo Mode. ${MOBILE_WALLET_HINT}`
            : describeTxError(error)}
        </p>
      )}
    </div>
  );
}
