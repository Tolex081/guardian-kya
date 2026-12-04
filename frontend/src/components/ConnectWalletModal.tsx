"use client";

/**
 * Connect Wallet dialog. Browser wallets only (injected EIP-1193 providers): the Binance Wallet
 * extension first, then every other EIP-6963 extension, then a generic fallback. It never shows a
 * QR code and never asks for a pairing code, seed phrase or private key (compliance rule 4).
 * After a successful connect on the wrong network it asks the wallet to switch to BNB Smart Chain.
 */
import { useEffect, useRef, useSyncExternalStore } from "react";
import { ExternalLink, Loader2, Wallet, X } from "lucide-react";
import { useConnect, useConnectors, useSwitchChain, type Connector } from "wagmi";
import { CopyField, useSiteOrigin } from "./CopyField";
import { SweepButton, SweepLink } from "./Sweep";
import { useGuardianSession } from "./Web3Provider";
import { describeTxError } from "@/lib/auditClient";
import {
  BINANCE_WALLET_CONNECTOR_ID,
  BINANCE_WALLET_INSTALL_URL,
  BINANCE_WALLET_LABEL,
  GUARDIAN_CHAIN_ID,
  GUARDIAN_CHAIN_LABEL,
  findBinanceWalletProvider,
  isBinanceAnnouncedConnector,
} from "@/lib/wagmi";

/** Phone users have no extensions; wallet apps' built-in browsers inject a provider instead (no QR or pairing). */
export const MOBILE_WALLET_HINT =
  "On your phone? Open this page in the Binance App's built-in browser (Wallet, then the DApp browser) and connect from there. Your .ai Agent ID wallet lives in that app.";

const noopSubscribe = () => () => {};

interface BrowserWallets {
  binancePresent: boolean;
  /** A `window.ethereum` that is not the Binance Wallet (served by the generic connector). */
  otherInjectedPresent: boolean;
  mobile: boolean;
}

const SERVER_WALLETS: BrowserWallets = { binancePresent: false, otherInjectedPresent: false, mobile: false };
let cachedWallets: BrowserWallets = SERVER_WALLETS;

function readBrowserWallets(): BrowserWallets {
  const eth = (window as { ethereum?: { isBinance?: boolean } }).ethereum;
  const next: BrowserWallets = {
    binancePresent: !!findBinanceWalletProvider(window),
    otherInjectedPresent: !!eth && !eth.isBinance,
    mobile: /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent),
  };
  // useSyncExternalStore needs a stable snapshot while nothing changed.
  const same =
    next.binancePresent === cachedWallets.binancePresent &&
    next.otherInjectedPresent === cachedWallets.otherInjectedPresent &&
    next.mobile === cachedWallets.mobile;
  if (!same) cachedWallets = next;
  return cachedWallets;
}

export function ConnectWalletModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const connectors = useConnectors();
  const { mutate: connect, isPending, variables, error, reset } = useConnect();
  const { mutate: switchChain } = useSwitchChain();
  const { setSkillOpen } = useGuardianSession();
  const origin = useSiteOrigin();
  // Re-read on every render: EIP-6963 announcements re-render this through useConnectors.
  const { binancePresent, otherInjectedPresent, mobile } = useSyncExternalStore(noopSubscribe, readBrowserWallets, () => SERVER_WALLETS);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const announced = connectors.filter((c) => c.id !== "injected" && c.id !== BINANCE_WALLET_CONNECTOR_ID);
  const binanceAnnounced = announced.find(isBinanceAnnouncedConnector);
  const others = announced.filter((c) => !isBinanceAnnouncedConnector(c));
  const binanceConnector = binancePresent ? connectors.find((c) => c.id === BINANCE_WALLET_CONNECTOR_ID) : binanceAnnounced;
  const generic = !binanceConnector && others.length === 0 && otherInjectedPresent ? connectors.find((c) => c.id === "injected") : undefined;
  const nothingDetected = !binanceConnector && others.length === 0 && !generic;

  const close = () => {
    reset();
    onClose();
  };

  const pick = (connector: Connector) => {
    connect(
      { connector },
      {
        onSuccess: (data) => {
          onClose();
          // One automatic prompt; if the user declines, the header keeps its 1-click switch.
          if (data.chainId !== GUARDIAN_CHAIN_ID) switchChain({ chainId: GUARDIAN_CHAIN_ID });
        },
      },
    );
  };

  const pendingId = isPending && variables && "uid" in variables.connector ? variables.connector.uid : null;

  const openSkill = () => {
    close();
    setSkillOpen(true);
  };

  return (
    <dialog
      ref={ref}
      onClose={close}
      onClick={(e) => e.target === ref.current && close()}
      aria-labelledby="connect-modal-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(520px,calc(100vw-2rem))] overflow-y-auto border border-line-strong bg-ground p-0 text-ink shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop:bg-[#050706]/80"
    >
      <div className="flex items-start gap-6 border-b border-line px-6 py-5">
        <div className="min-w-0 flex-1">
          <h2 id="connect-modal-title" className="bezel text-[26px] leading-none">
            Connect a browser wallet
          </h2>
          <p className="mt-3 text-[14px] leading-relaxed text-ink-dim">
            Guardian connects to the wallet already installed in this browser, then asks it to use {GUARDIAN_CHAIN_LABEL}. No QR codes, no pairing codes, and never your seed phrase or private key.
          </p>
        </div>
        <SweepButton variant="icon" onClick={close} aria-label="Close" className="-mr-1.5 -mt-0.5">
          <X className="h-4 w-4" aria-hidden />
        </SweepButton>
      </div>

      <section className="px-6 pt-5" aria-label="Detected wallets">
        <h3 className="readout-label">Detected in this browser</h3>
        <ul className="mt-2 border-y border-line">
          {binanceConnector && (
            <li className="border-l-2 border-accent">
              <WalletRow
                name={BINANCE_WALLET_LABEL}
                icon={binanceAnnounced?.icon ?? binanceConnector.icon}
                tag="Recommended"
                pending={pendingId === binanceConnector.uid}
                disabled={isPending}
                onClick={() => pick(binanceConnector)}
              />
            </li>
          )}
          {others.map((c) => (
            <li key={c.uid} className="border-t border-line first:border-t-0">
              <WalletRow name={c.name} icon={c.icon} pending={pendingId === c.uid} disabled={isPending} onClick={() => pick(c)} />
            </li>
          ))}
          {generic && (
            <li>
              <WalletRow name="Browser Wallet" pending={pendingId === generic.uid} disabled={isPending} onClick={() => pick(generic)} />
            </li>
          )}
          {nothingDetected && (
            <li className="px-3 py-3 text-[13px] leading-relaxed text-ink-dim">
              No browser wallet detected. {mobile ? MOBILE_WALLET_HINT : "Install one, reload this page, and it will appear here."}
            </li>
          )}
          {!binanceConnector && !mobile && (
            <li className="border-t border-line">
              <SweepLink
                href={BINANCE_WALLET_INSTALL_URL}
                target="_blank"
                rel="noreferrer"
                variant="row"
                className="!text-[14px]"
              >
                <Wallet className="h-4 w-4 text-accent" aria-hidden />
                <span className="flex-1">Install {BINANCE_WALLET_LABEL} for Chrome</span>
                <ExternalLink className="h-3.5 w-3.5 text-ink-dim" aria-hidden />
              </SweepLink>
            </li>
          )}
        </ul>
        {isPending && <p className="mt-3 text-[13px] text-ink-dim">Check your wallet and approve the connection there.</p>}
        {error && (
          <p role="alert" className="mt-3 border border-danger p-3 text-[13px] leading-relaxed text-danger">
            {/ProviderNotFound|Provider not found/i.test(error.message)
              ? "That wallet is not available in this browser. Install or unlock it, reload the page, and try again."
              : describeTxError(error)}
          </p>
        )}
        {!mobile && !nothingDetected && <p className="mt-3 text-[12px] leading-relaxed text-ink-faint">{MOBILE_WALLET_HINT}</p>}
      </section>

      <section className="mt-5 border-t border-line px-6 py-5" aria-labelledby="connect-agent-title">
        <h3 id="connect-agent-title" className="bezel text-[17px]">
          Or run Guardian KYA from your AI agent
        </h3>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-dim">
          A desktop agent (Claude Code, or a Binance Agentic Wallet through its <code className="font-mono text-[12px]">baw</code> CLI) can load the skill, scan before it acts, and record attestations that you confirm yourself.
        </p>
        <CopyField value={`${origin}/skill.md`} label="Copy skill URL" mono />
        <SweepButton variant="quiet" onClick={openSkill} className="mt-2 text-[13px]">
          How the agent skill works
        </SweepButton>
      </section>
    </dialog>
  );
}

function WalletRow({
  name,
  icon,
  tag,
  pending,
  disabled,
  onClick,
}: {
  name: string;
  icon?: string;
  tag?: string;
  pending: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <SweepButton variant="row" onClick={onClick} disabled={disabled} className="!text-[14px] disabled:cursor-wait">
      {icon ? (
        // eslint-disable-next-line @next/next/no-img-element -- wallet-provided data: URI icon
        <img src={icon} alt="" className="h-5 w-5" />
      ) : (
        <Wallet className="h-4 w-4 text-accent" aria-hidden />
      )}
      <span className="flex-1">{name}</span>
      {pending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-dim" aria-hidden />
      ) : (
        tag && <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-accent">{tag}</span>
      )}
    </SweepButton>
  );
}
