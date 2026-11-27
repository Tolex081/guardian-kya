"use client";

/** Copy-to-clipboard field and the canonical site origin, shared by the skill modal and the KYA Shield embed. */
import { useEffect, useState, useSyncExternalStore } from "react";
import { Check, Copy } from "lucide-react";
import { normalizeBaseUrl } from "@/lib/skillMarkdown";
import { SweepButton } from "./Sweep";

const noopSubscribe = () => () => {};

/** Canonical site origin: NEXT_PUBLIC_SITE_URL when set, else the origin this page was loaded from. */
export function useSiteOrigin(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => normalizeBaseUrl(process.env.NEXT_PUBLIC_SITE_URL) ?? window.location.origin,
    () => normalizeBaseUrl(process.env.NEXT_PUBLIC_SITE_URL) ?? "",
  );
}

export function CopyField({ value, label, mono, multiline }: { value: string; label: string; mono?: boolean; multiline?: boolean }) {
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
