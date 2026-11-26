"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Bot, Check, Copy, ExternalLink, ShieldCheck, X } from "lucide-react";
import { normalizeBaseUrl } from "@/lib/skillMarkdown";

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
      className="m-auto w-[min(640px,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-line-strong bg-panel p-0 text-ink shadow-2xl shadow-black/60 backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gold/40 bg-gold/10">
            <Bot className="h-5 w-5 text-gold" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="skill-modal-title" className="text-lg font-semibold tracking-tight">
              Add Guardian KYA to your AI agent
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-dim">
              One skill file gives Claude, OpenClaw or an agentic wallet CLI a pre-flight safety check before it touches your
              assets.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-ink-dim transition hover:bg-white/5 hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <section className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold-soft">Paste this into your agent</p>
          <CopyField value={prompt} label="Copy setup prompt" multiline />
        </section>

        <section className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold-soft">Or point it at the skill URL</p>
          <CopyField value={skillUrl} label="Copy skill URL" mono />
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-faint">
            Same skill with absolute endpoints for this deployment:{" "}
            <a href="/api/skill" target="_blank" rel="noreferrer" className="font-mono text-ink-dim underline-offset-2 hover:underline">
              /api/skill
            </a>
          </p>
        </section>

        <section className="mt-5 rounded-xl border border-line bg-obsidian/60 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-safe" aria-hidden />
            What the skill tells your agent
          </p>
          <ul className="mt-2.5 space-y-1.5">
            {SKILL_RULES.map((r) => (
              <li key={r} className="flex gap-2 text-[13px] leading-relaxed text-ink-dim">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-safe" aria-hidden />
                {r}
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] leading-relaxed text-ink-faint">
            Read it before you load it. Guardian scans its own skill with the same scanner.
          </p>
          <a
            href="/skill.md"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1.5 text-xs font-medium text-ink transition hover:border-gold/60"
          >
            Read skill.md <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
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
    <div className="mt-2">
      <div className="flex items-stretch gap-2">
        <output
          className={`min-w-0 flex-1 select-all rounded-lg border border-line bg-obsidian px-3 py-2.5 text-[13px] leading-relaxed text-ink ${
            mono ? "font-mono" : ""
          } ${multiline ? "break-words" : "truncate"}`}
        >
          {value || "…"}
        </output>
        <button
          type="button"
          onClick={copy}
          disabled={!value}
          aria-label={label}
          className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition disabled:opacity-50 ${
            copied ? "bg-safe/15 text-safe" : "bg-gold text-obsidian hover:bg-gold-soft"
          }`}
        >
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <span aria-live="polite" className="sr-only">
        {copied ? "Copied to clipboard" : ""}
      </span>
      {failed && <p className="mt-1 text-[11px] text-caution">Clipboard blocked by the browser. Select the text and copy it.</p>}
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

/** Slim strip under the header that promotes the agent skill. Dismissal is remembered per browser. */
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
    <div className="border-b border-gold/20 bg-[#0F1420]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2 sm:px-6">
        <Bot className="h-4 w-4 shrink-0 text-gold" aria-hidden />
        <p className="min-w-0 flex-1 text-xs text-ink-dim">
          <span className="font-semibold text-ink">Give your AI agent a pre-flight check.</span>{" "}
          <span className="hidden sm:inline">One line loads the Guardian skill into Claude, OpenClaw or an agentic wallet CLI.</span>
        </p>
        <button
          type="button"
          onClick={onOpen}
          className="shrink-0 rounded-full bg-gold px-3 py-1 text-xs font-semibold text-obsidian transition hover:bg-gold-soft"
        >
          Copy agent prompt
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss agent skill banner"
          className="shrink-0 rounded-md p-1 text-ink-faint transition hover:bg-white/5 hover:text-ink"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
