"use client";

/**
 * Connect Wallet dialog. Browser wallets only (injected EIP-1193 providers): the Binance Wallet
 * extension first, then every other EIP-6963 extension, then a generic fallback. It never shows a
 * QR code and never asks for a pairing code, seed phrase or private key (compliance rule 4).
 * After a successful connect on the wrong network it asks the wallet to switch to BNB Smart Chain.
 * Below the list, a two-tab guide explains that a Binance Agentic Wallet does not connect here: it
 * works through the user's AI agent (`baw` CLI) or the Binance App browser, or is inspected read-only.
 */
import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { ExternalLink, Info, Loader2, Wallet, X } from "lucide-react";
import { useConnect, useConnectors, useSwitchChain, type Connector } from "wagmi";
import { CopyField, useSiteOrigin } from "./CopyField";
import { SkillInstallCommand, skillSetupPrompt } from "./SkillInstallModal";
import { SweepButton, SweepLink } from "./Sweep";
import { AgenticLookupForm, WATCH_MODE_HINT, WATCH_MODE_LABEL, revealPassportPanel } from "./WatchMode";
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
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(560px,calc(100vw-2rem))] overflow-y-auto border border-line-strong bg-ground p-0 text-ink shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop:bg-[#050706]/80"
    >
      <div className="flex items-start gap-6 border-b border-line px-6 py-5">
        <div className="min-w-0 flex-1">
          <h2 id="connect-modal-title" className="bezel text-[26px] leading-none">
            Connect a browser wallet
          </h2>
          <p className="mt-3 text-[14px] leading-relaxed text-ink-dim">
            Guardian connects to the wallet already installed in this browser, then asks it to use {GUARDIAN_CHAIN_LABEL}. No QR codes, no pairing codes, and never your seed phrase or private key. Is your .ai Agent ID in a Binance Agentic Wallet? See the guide below the list.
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

      <AgenticWalletGuide
        origin={origin}
        mobile={mobile}
        onOpenSkill={openSkill}
        onInspect={() => {
          close();
          revealPassportPanel();
        }}
      />
    </dialog>
  );
}

type GuideTab = "agent" | "mobile";

const GUIDE_TABS: { id: GuideTab; label: string; tag: string }[] = [
  { id: "agent", label: "Connect via AI Agent", tag: "PC · Recommended" },
  { id: "mobile", label: "Mobile App / Lookup on PC", tag: "Phone · Read-only on PC" },
];

/**
 * "Using Binance Agentic Wallet (.ai)?" An Agentic Wallet keeps its keys in Binance's MPC setup:
 * it is not the wallet the Chrome extension connects, and its .ai Agent ID cannot be exported.
 * So it works through the user's AI agent (the `baw` CLI) or the Binance App's built-in browser,
 * and a PC can still inspect its passport read-only by address.
 */
function AgenticWalletGuide({
  origin,
  mobile,
  onOpenSkill,
  onInspect,
}: {
  origin: string;
  mobile: boolean;
  onOpenSkill: () => void;
  onInspect: () => void;
}) {
  const [picked, setPicked] = useState<GuideTab | null>(null);
  // Phones land on the tab that works there; the choice is the user's once they pick one.
  const tab: GuideTab = picked ?? (mobile ? "mobile" : "agent");
  const base = useId();
  const tabId = (t: GuideTab) => `${base}-tab-${t}`;
  const panelId = (t: GuideTab) => `${base}-panel-${t}`;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const i = GUIDE_TABS.findIndex((t) => t.id === tab);
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? GUIDE_TABS.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + GUIDE_TABS.length) % GUIDE_TABS.length;
    setPicked(GUIDE_TABS[next].id);
    document.getElementById(tabId(GUIDE_TABS[next].id))?.focus();
  };

  return (
    <section className="mt-5 border-t border-line px-6 py-5" aria-labelledby={`${base}-title`}>
      <div className="border border-line-strong">
        <div className="border-b border-line px-4 pb-3 pt-4">
          <h3 id={`${base}-title`} className="bezel text-[17px]">
            Using Binance Agentic Wallet (<span className="font-mono text-[15px] normal-case tracking-normal text-accent">.ai</span>)?
          </h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-ink-dim">
            Its keys stay in the Binance App and its .ai Agent ID can&apos;t be exported, so the Chrome extension above connects a different wallet (your Keyless Wallet). Use one of these instead.
          </p>
        </div>

        <div role="tablist" aria-label="Ways to use a Binance Agentic Wallet" className="grid grid-cols-2 border-b border-line" onKeyDown={onKeyDown}>
          {GUIDE_TABS.map((t) => {
            const active = t.id === tab;
            return (
              <button
                key={t.id}
                id={tabId(t.id)}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={panelId(t.id)}
                tabIndex={active ? 0 : -1}
                onClick={() => setPicked(t.id)}
                className={`relative px-4 py-3 text-left transition-colors duration-300 ease-out-expo first:border-r first:border-line focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent ${
                  active ? "bg-accent/[0.06] text-ink" : "text-ink-dim hover:text-ink"
                }`}
              >
                <span className="bezel block text-[14px] leading-tight">{t.label}</span>
                <span className={`mt-1 block font-mono text-[10px] uppercase tracking-[0.08em] ${active ? "text-accent" : "text-ink-faint"}`}>{t.tag}</span>
                <span aria-hidden className={`absolute inset-x-0 -bottom-px h-0.5 ${active ? "bg-accent" : "bg-transparent"}`} />
              </button>
            );
          })}
        </div>

        {tab === "agent" ? (
          <div role="tabpanel" id={panelId("agent")} aria-labelledby={tabId("agent")} tabIndex={0} className="px-4 py-4 focus-visible:outline-none">
            <p className="text-[13px] leading-relaxed text-ink-dim">
              Your Binance Agentic Wallet is isolated from the Chrome extension and connects through your desktop AI agent (Claude, OpenClaw, Cursor) via Binance&apos;s official{" "}
              <code className="font-mono text-[12px] text-ink">baw</code> skill.
            </p>
            <SkillInstallCommand className="mt-4" />
            <h4 className="readout-label mt-5">No install? Paste this into your agent</h4>
            <CopyField value={skillSetupPrompt(origin)} label="Copy agent setup prompt" multiline />
            <p className="mt-3 flex gap-2.5 border-l-2 border-caution py-0.5 pl-3 text-[12.5px] leading-relaxed text-ink-dim">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-caution" aria-hidden />
              <span>
                To let your agent record 0 BNB on-chain attestations, turn on <strong className="font-semibold text-ink">Developer Mode</strong> in your Binance App (Agentic Wallet &gt; Settings). The agent still shows you each transaction and waits for your yes.
              </span>
            </p>
            <SweepButton variant="quiet" onClick={onOpenSkill} className="mt-3 text-[13px]">
              How the agent skill works
            </SweepButton>
          </div>
        ) : (
          <div role="tabpanel" id={panelId("mobile")} aria-labelledby={tabId("mobile")} tabIndex={0} className="px-4 py-4 focus-visible:outline-none">
            <p className="text-[13px] leading-relaxed text-ink-dim">
              Open <span className="font-mono text-[12px] text-ink">{origin || "this site"}</span> inside your Binance Mobile App Wallet browser with your Agentic Wallet active, or paste your Agentic Wallet{" "}
              <span className="font-mono text-[12px] text-ink">0x…</span> address below to inspect your live KYA Passport on PC.
            </p>
            <CopyField value={origin} label="Copy site URL" mono />
            <AgenticLookupForm className="mt-4" onInspect={onInspect} />
            <p className="mt-2.5 text-[12px] leading-relaxed text-ink-faint">
              {WATCH_MODE_LABEL}: nothing to sign on PC. {WATCH_MODE_HINT}.
            </p>
          </div>
        )}
      </div>
    </section>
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
