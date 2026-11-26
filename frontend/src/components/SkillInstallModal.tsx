"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, Copy, ExternalLink, X } from "lucide-react";
import { normalizeBaseUrl } from "@/lib/skillMarkdown";
import { SweepButton, SweepLink } from "./Sweep";
import { T } from "@/lib/theme";

const noopSubscribe = () => () => {};

/** Canonical site origin: NEXT_PUBLIC_SITE_URL when set, else the origin this page was loaded from. */
function useSiteOrigin(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => normalizeBaseUrl(process.env.NEXT_PUBLIC_SITE_URL) ?? window.location.origin,
    () => normalizeBaseUrl(process.env.NEXT_PUBLIC_SITE_URL) ?? "",
  );
}

function skillSetupPrompt(origin: string): string {
  return `Load ${origin}/skill.md and run a pre-flight safety check on my wallet`;
}

const SKILL_RULES = [
  "Scans every new contract, approval, swap and third-party skill.md before acting on it.",
  "Shows you the SAFE / CAUTION / DANGER verdict and its findings in plain English.",
  "Halts on DANGER and never builds the transaction.",
  "Never signs or sends anything without your confirmation in your own wallet.",
  "Never asks for your seed phrase, private key or pairing code. Only your public address.",
  "Offers an optional 0 BNB attestation (gas only) that you confirm yourself.",
];

export function SkillInstallModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const origin = useSiteOrigin();
  const skillUrl = `${origin}/skill.md`;
  const prompt = skillSetupPrompt(origin);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="skill-modal-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(680px,calc(100vw-2rem))] overflow-y-auto border border-line-strong bg-ground p-0 text-ink shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop:bg-[#050706]/80"
    >
      <div className="flex items-start gap-6 border-b border-line px-6 py-5 sm:px-8">
        <div className="min-w-0 flex-1">
          <h2 id="skill-modal-title" className="bezel text-[28px] leading-none">
            Add Guardian KYA to your AI agent
          </h2>
          <p className="mt-3 max-w-[56ch] text-[15px] leading-relaxed text-ink-dim">
            One skill file gives Claude, OpenClaw or an agentic wallet CLI a pre-flight safety check before it touches your assets.
          </p>
        </div>
        <SweepButton variant="icon" onClick={onClose} aria-label="Close" className="-mr-1.5 -mt-0.5">
          <X className="h-4 w-4" aria-hidden />
        </SweepButton>
      </div>

      <div className="px-6 sm:px-8">
        <section className="border-b border-line py-5">
          <h3 className="readout-label">Paste this into your agent</h3>
          <CopyField value={prompt} label="Copy setup prompt" multiline />
        </section>

        <section className="border-b border-line py-5">
          <h3 className="readout-label">Or point it at the skill URL</h3>
          <CopyField value={skillUrl} label="Copy skill URL" mono />
          <p className="mt-2.5 text-[13px] leading-relaxed text-ink-faint">
            Same skill with absolute endpoints for this deployment:{" "}
            <SweepLink href="/api/skill" target="_blank" rel="noreferrer" className="font-mono text-[12px]">
              /api/skill
            </SweepLink>
          </p>
        </section>

        <section className="py-5">
          <h3 className="bezel text-[18px]">What the skill tells your agent</h3>
          <ul className="mt-3">
            {SKILL_RULES.map((r) => (
              <li key={r} className="flex gap-3 border-t border-line py-2.5 text-[14px] leading-relaxed text-ink-dim first:border-t-0">
                <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-safe" aria-hidden />
                {r}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line px-6 py-4 sm:px-8">
        <p className="text-[13px] leading-relaxed text-ink-faint">Read it before you load it. Guardian scans its own skill with the same scanner.</p>
        <SweepLink href="/skill.md" target="_blank" rel="noreferrer" variant="secondary" className="!py-1.5 !text-[13px]">
          Read skill.md <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </SweepLink>
      </div>
    </dialog>
  );
}

function CopyField({ value, label, mono, multiline }: { value: string; label: string; mono?: boolean; multiline?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy(e: React.MouseEvent<HTMLButtonElement>) {
    let ok = false;
    const host = e.currentTarget.parentElement ?? document.body;
    try {
      // Some embedded browsers leave this promise pending forever; give up after 1s.
      await Promise.race([
        navigator.clipboard.writeText(value),
        new Promise((_, reject) => setTimeout(() => reject(new Error("clipboard timeout")), 1000)),
      ]);
      ok = true;
    } catch {
      // Clipboard API needs a secure context and permission. Fall back to a temporary textarea,
      // appended next to the button because everything outside an open modal <dialog> is inert.
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:absolute;opacity:0;pointer-events:none;width:1px;height:1px";
      host.appendChild(ta);
      ta.select();
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      ta.remove();
    }
    setFailed(!ok);
    setCopied(ok);
  }

  return (
    <div className="mt-2.5">
      <div className="flex items-stretch">
        <output
          className={`min-w-0 flex-1 select-all border border-r-0 border-line-strong px-3.5 py-3 text-[14px] leading-relaxed text-ink ${
            mono ? "font-mono text-[12.5px]" : ""
          } ${multiline ? "break-words" : "truncate"}`}
        >
          {value || "…"}
        </output>
        <SweepButton
          variant={copied ? "secondary" : "primary"}
          onClick={copy}
          disabled={!value}
          aria-label={label}
          className={`shrink-0 !px-4 !text-[14px] ${copied ? "!border-accent !text-accent" : ""}`}
        >
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </SweepButton>
      </div>
      <span aria-live="polite" className="sr-only">
        {copied ? "Copied to clipboard" : ""}
      </span>
      {failed && <p className="mt-1.5 text-[12px] text-caution">Clipboard blocked by the browser. Select the text and copy it.</p>}
    </div>
  );
}

// ─── Header banner ───────────────────────────────────────────────────────────

const BANNER_KEY = "guardian:skill-banner-dismissed";
const BANNER_EVENT = "guardian:skill-banner";

function subscribeBanner(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(BANNER_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(BANNER_EVENT, cb);
  };
}

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(BANNER_KEY) === "1";
  } catch {
    return false;
  }
}

/** Ruled strip under the header that promotes the agent skill. Dismissal is remembered per browser. */
export function SkillBanner({ onOpen }: { onOpen: () => void }) {
  const dismissed = useSyncExternalStore(subscribeBanner, readDismissed, () => false);
  if (dismissed) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(BANNER_KEY, "1");
    } catch {
      /* private mode: hide for this page view only */
    }
    window.dispatchEvent(new Event(BANNER_EVENT));
  };

  return (
    <div className="border-b border-line bg-ground">
      <div className="mx-auto flex w-full max-w-[90rem] items-center gap-5 px-5 py-2.5 sm:px-8 lg:px-12">
        <p className="min-w-0 flex-1 text-[13px] text-ink-dim">
          <span className="text-ink">Give your AI agent a pre-flight check.</span>{" "}
          <span className="hidden sm:inline">One line loads the Guardian skill into Claude, OpenClaw or an agentic wallet CLI.</span>
        </p>
        <SweepButton variant="quiet" onClick={onOpen} className="bezel shrink-0 text-[14px]" tone={{ rest: T.accent, hover: T.ink }}>
          Copy agent prompt
        </SweepButton>
        <SweepButton variant="icon" onClick={dismiss} aria-label="Dismiss agent skill banner" className="shrink-0">
          <X className="h-3.5 w-3.5" aria-hidden />
        </SweepButton>
      </div>
    </div>
  );
}
