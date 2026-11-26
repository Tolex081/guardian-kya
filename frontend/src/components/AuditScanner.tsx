"use client";

/**
 * Pre-flight scanner: three target tabs with quick-test presets, POST /api/audit with a staged
 * progress readout, then the risk verdict card and the on-chain attestation flow.
 */
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Binary,
  Check,
  Download,
  FileCode2,
  FileText,
  Loader2,
  Radar,
  ScanLine,
  Sparkles,
} from "lucide-react";
import { useConnection } from "wagmi";
import type { TargetTypeName } from "@/lib/contract";
import {
  AuditRequestError,
  looksLikeSecret,
  requestAudit,
  type AuditFinding,
  type AuditResponse,
} from "@/lib/auditClient";
import { useAgentIdStatus } from "@/lib/hooks";
import { PRESETS } from "@/lib/presets";
import { useGuardianSession } from "./Web3Provider";
import { RecordAttestation } from "./RecordAttestation";
import { RiskBadge, RiskGauge, RISK_STYLE } from "./RiskBadge";

const TABS: { type: TargetTypeName; label: string; hint: string; icon: typeof FileCode2 }[] = [
  { type: "CONTRACT", label: "Smart Contract", hint: "0x…", icon: FileCode2 },
  { type: "SKILL_MD", label: "skill.md / Prompt File", hint: "Markdown or URL", icon: FileText },
  { type: "CALLDATA", label: "Raw Calldata", hint: "0x…", icon: Binary },
];

const STEPS = ["Fetching on-chain metadata...", "Scanning bytecode & prompt vectors...", "Generating cryptographic verdict..."];
const STEP_AT_MS = [0, 1100, 2300];
const MIN_SCAN_MS = 1500;
const MAX_INPUT_BYTES = 100 * 1024;

function validate(type: TargetTypeName, raw: string): string | null {
  const v = raw.trim();
  if (!v) return "Paste something to scan first, or pick a quick-test preset.";
  if (type === "CONTRACT" && !/^0x[0-9a-fA-F]{40}$/.test(v)) return "A contract address is 0x followed by 40 hex characters.";
  if (type === "CALLDATA" && !/^0x([0-9a-fA-F]{2}){4,}$/.test(v.replace(/\s+/g, "")))
    return "Calldata is 0x followed by an even number of hex characters (at least a 4-byte selector).";
  if (new TextEncoder().encode(v).length > MAX_INPUT_BYTES) return "That input is over 100 KB. Paste the relevant part or link the file by URL.";
  if (looksLikeSecret(v, type))
    return "This looks like a private key or seed phrase. Guardian never needs wallet secrets, and it was not sent anywhere. Never share it.";
  return null;
}

type Phase = "idle" | "scanning" | "done" | "error";

export function AuditScanner() {
  const { address, isConnected } = useConnection();
  const { demoMode, setDemoMode } = useGuardianSession();
  const { status: agentIdStatus } = useAgentIdStatus(address);

  const [tab, setTab] = useState<TargetTypeName>("CONTRACT");
  const [inputs, setInputs] = useState<Record<TargetTypeName, string>>({ CONTRACT: "", SKILL_MD: "", CALLDATA: "" });
  const [phase, setPhase] = useState<Phase>("idle");
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<AuditResponse | null>(null);
  const [error, setError] = useState<AuditRequestError | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const verdictRef = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      timersRef.current.forEach(clearTimeout);
    },
    [],
  );

  const input = inputs[tab];
  // Agent ID holders always get a signed attestation; Demo Mode only applies to everyone else.
  const useDemo = demoMode && agentIdStatus !== "holder";

  async function runScan(opts?: { forceDemo?: boolean }) {
    const demo = opts?.forceDemo ?? useDemo;
    const problem = validate(tab, input);
    if (problem) {
      setError(new AuditRequestError(0, "INVALID_INPUT", problem));
      setPhase("error");
      return;
    }
    if (!demo && !isConnected) {
      setError(
        new AuditRequestError(
          0,
          "NOT_CONNECTED",
          "Connect a browser wallet that holds a .ai Agent ID to get a signed verdict, or turn on Preview Demo Mode to try the scanner.",
        ),
      );
      setPhase("error");
      return;
    }

    abortRef.current?.abort();
    timersRef.current.forEach(clearTimeout);
    const controller = new AbortController();
    abortRef.current = controller;

    setPhase("scanning");
    setStep(0);
    setError(null);
    setResult(null);
    timersRef.current = STEP_AT_MS.slice(1).map((ms, i) => setTimeout(() => setStep(i + 1), ms));
    const started = performance.now();

    try {
      const res = await requestAudit({
        agentAddress: address,
        targetType: tab,
        targetInput: tab === "CALLDATA" ? input.replace(/\s+/g, "") : input.trim(),
        demo,
        signal: controller.signal,
      });
      const elapsed = performance.now() - started;
      if (elapsed < MIN_SCAN_MS) await new Promise((r) => setTimeout(r, MIN_SCAN_MS - elapsed));
      if (controller.signal.aborted) return;
      timersRef.current.forEach(clearTimeout);
      setStep(STEPS.length);
      setResult(res);
      setPhase("done");
      requestAnimationFrame(() => verdictRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    } catch (e) {
      if (controller.signal.aborted) return;
      timersRef.current.forEach(clearTimeout);
      setError(e instanceof AuditRequestError ? e : new AuditRequestError(0, "UNKNOWN", (e as Error).message));
      setPhase("error");
    }
  }

  const scanning = phase === "scanning";

  return (
    <section aria-labelledby="scanner-title" className="glass-card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 pb-4 pt-5">
        <div>
          <h2 id="scanner-title" className="flex items-center gap-2 text-lg font-semibold tracking-tight text-ink">
            <Radar className="h-5 w-5 text-gold" aria-hidden /> Pre-Flight Security Scanner
          </h2>
          <p className="mt-1 text-sm text-ink-dim">Check a contract, a skill file or raw calldata before your agent signs anything.</p>
        </div>
        {useDemo && (
          <span className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-gold-soft">
            Demo Mode
          </span>
        )}
      </div>

      <div role="tablist" aria-label="Target type" className="grid grid-cols-3 border-b border-line">
        {TABS.map((t) => {
          const active = t.type === tab;
          const Icon = t.icon;
          return (
            <button
              key={t.type}
              role="tab"
              type="button"
              aria-selected={active}
              aria-controls="scanner-panel"
              onClick={() => setTab(t.type)}
              className={`relative flex flex-col items-start gap-0.5 px-4 py-3 text-left transition sm:flex-row sm:items-center sm:gap-2.5 ${
                active ? "bg-white/[0.03] text-ink" : "text-ink-dim hover:bg-white/[0.02] hover:text-ink"
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? "text-gold" : ""}`} aria-hidden />
              <span className="text-[13px] font-medium leading-tight">{t.label}</span>
              <span className="hidden font-mono text-[11px] text-ink-faint 2xl:inline">{t.hint}</span>
              {active && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-gold" />}
            </button>
          );
        })}
      </div>

      <div id="scanner-panel" role="tabpanel" className="space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-ink-faint">Quick test</span>
          {PRESETS[tab].map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.hint}
              onClick={() => {
                setInputs((prev) => ({ ...prev, [tab]: p.input }));
                if (phase === "error") setPhase("idle");
              }}
              className="flex items-center gap-1.5 rounded-lg border border-line-strong bg-obsidian/60 px-2.5 py-1.5 text-xs text-ink transition hover:border-gold/60 hover:text-gold-soft"
            >
              <Sparkles className="h-3 w-3 text-gold" aria-hidden />
              {p.label}
            </button>
          ))}
        </div>

        <label className="block">
          <span className="sr-only">{TABS.find((t) => t.type === tab)?.label} input</span>
          {tab === "SKILL_MD" ? (
            <textarea
              value={input}
              onChange={(e) => setInputs((prev) => ({ ...prev, SKILL_MD: e.target.value }))}
              rows={9}
              spellCheck={false}
              placeholder={"Paste skill.md / prompt Markdown here, or an https:// link to it\n(GitHub blob and gist links are fetched as raw text)."}
              className="console-input min-h-[200px] resize-y leading-relaxed"
            />
          ) : (
            <textarea
              value={input}
              onChange={(e) => setInputs((prev) => ({ ...prev, [tab]: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && tab === "CONTRACT") {
                  e.preventDefault();
                  if (!scanning) void runScan();
                }
              }}
              rows={tab === "CONTRACT" ? 1 : 4}
              spellCheck={false}
              placeholder={tab === "CONTRACT" ? "0x… contract address on BNB Smart Chain" : "0x… hex calldata your agent is about to sign"}
              className={`console-input break-all ${tab === "CONTRACT" ? "resize-none" : "min-h-[110px] resize-y"}`}
            />
          )}
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void runScan()}
            disabled={scanning}
            className="flex items-center gap-2 rounded-lg bg-gold px-5 py-2.5 text-sm font-semibold text-obsidian transition hover:bg-gold-soft disabled:opacity-70"
          >
            {scanning ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ScanLine className="h-4 w-4" aria-hidden />}
            {scanning ? "Scanning…" : "Run AI Pre-Flight Scan"}
          </button>
          <p className="text-xs text-ink-faint">
            Read-only. Guardian never asks for seed phrases, private keys or pairing codes.
          </p>
        </div>

        {scanning && <ScanProgress step={step} />}

        {phase === "error" && error && (
          <ScanError
            error={error}
            onDemo={() => {
              setDemoMode(true);
              void runScan({ forceDemo: true });
            }}
          />
        )}
      </div>

      {phase === "done" && result && (
        <div ref={verdictRef} className="border-t border-line">
          <VerdictCard result={result} />
        </div>
      )}
    </section>
  );
}

function ScanProgress({ step }: { step: number }) {
  return (
    <div className="rounded-xl border border-line bg-obsidian/60 p-4" aria-live="polite">
      <div className="relative mb-4 h-1 overflow-hidden rounded-full bg-line">
        <div
          className="h-full rounded-full bg-gold transition-[width] duration-700 ease-out"
          style={{ width: `${Math.min(100, ((step + 0.6) / STEPS.length) * 100)}%` }}
        />
      </div>
      <ol className="space-y-2.5">
        {STEPS.map((label, i) => {
          const state = i < step ? "done" : i === step ? "active" : "pending";
          return (
            <li key={label} className="flex items-center gap-3 font-mono text-[13px]">
              {state === "done" ? (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-safe/15">
                  <Check className="h-3 w-3 text-safe" aria-hidden />
                </span>
              ) : state === "active" ? (
                <Loader2 className="h-5 w-5 animate-spin text-gold" aria-hidden />
              ) : (
                <span className="h-5 w-5 rounded-full border border-line-strong" />
              )}
              <span className={state === "pending" ? "text-ink-faint" : state === "active" ? "text-ink" : "text-ink-dim"}>{label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ScanError({ error, onDemo }: { error: AuditRequestError; onDemo: () => void }) {
  const noAgentId = error.code === "NO_AGENT_ID";
  return (
    <div role="alert" className={`rounded-xl border p-4 ${noAgentId ? "border-caution/40 bg-caution/[0.07]" : "border-danger/40 bg-danger/[0.07]"}`}>
      <p className={`flex items-center gap-2 text-sm font-semibold ${noAgentId ? "text-caution" : "text-danger"}`}>
        <AlertTriangle className="h-4 w-4" aria-hidden />
        {noAgentId ? "No Agent ID on this wallet" : error.code === "SECRET_DETECTED" ? "Secret detected, nothing sent" : "Scan could not run"}
      </p>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-dim">{error.message}</p>
      {(noAgentId || error.code === "NOT_CONNECTED") && (
        <button
          type="button"
          onClick={onDemo}
          className="mt-3 rounded-lg border border-gold/50 px-3 py-1.5 text-xs font-semibold text-gold-soft transition hover:bg-gold/10"
        >
          Run it in Demo Mode instead
        </button>
      )}
    </div>
  );
}

const SEVERITY_STYLE: Record<AuditFinding["severity"], string> = {
  HIGH: "border-danger/50 bg-danger/10 text-danger",
  MEDIUM: "border-caution/50 bg-caution/10 text-caution",
  LOW: "border-[#60A5FA]/40 bg-[#60A5FA]/10 text-[#93C5FD]",
  INFO: "border-line-strong bg-white/[0.03] text-ink-dim",
};

const SEVERITY_ORDER: Record<AuditFinding["severity"], number> = { HIGH: 0, MEDIUM: 1, LOW: 2, INFO: 3 };

function VerdictCard({ result }: { result: AuditResponse }) {
  const r = result.report;
  const style = RISK_STYLE[r.riskLevel];
  const findings = [...r.findings].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  const meta = Object.entries(r.targetMeta ?? {}).filter(
    ([, v]) => typeof v === "string" || typeof v === "number" || typeof v === "boolean",
  ) as [string, string | number | boolean][];

  function saveReport() {
    // Compact JSON: sha256 of these exact bytes is the summaryHash committed on-chain.
    const blob = new Blob([JSON.stringify(r)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `guardian-report-${result.targetHash.slice(2, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5 p-5">
      <div className="flex flex-wrap items-center gap-6">
        <RiskGauge score={r.riskScore} level={r.riskLevel} />
        <div className="min-w-0 flex-1 space-y-2">
          <RiskBadge level={r.riskLevel} size="lg" />
          <h3 className="text-lg font-semibold leading-snug text-ink">{r.verdictTitle}</h3>
          <p className="text-[11px] text-ink-faint">
            {r.engine.provider === "deterministic"
              ? "Deterministic analyzer + static pre-scan"
              : `AI judge ${r.engine.model ?? r.engine.provider} + static pre-scan`}{" "}
            · static {r.engine.staticScore}
            {r.engine.aiScore !== null ? ` · AI ${r.engine.aiScore}` : ""} · {r.targetType}
          </p>
        </div>
      </div>

      <p className={`border-l-2 pl-4 text-[15px] leading-relaxed text-ink`} style={{ borderColor: style.hex }}>
        {r.plainEnglishSummary}
      </p>

      {findings.length > 0 && (
        <div>
          <h4 className="mb-2 text-[11px] font-medium uppercase tracking-[0.16em] text-ink-faint">
            Security findings ({findings.length})
          </h4>
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {findings.map((f, i) => (
              <li key={`${f.title}-${i}`} className="flex gap-3 bg-obsidian/40 px-4 py-3">
                <span className={`mt-0.5 h-fit shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${SEVERITY_STYLE[f.severity]}`}>
                  {f.severity}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">
                    {f.title}
                    <span className="ml-2 font-mono text-[10px] uppercase text-ink-faint">{f.source === "ai" ? "AI" : "static"}</span>
                  </p>
                  <p className="mt-0.5 break-words text-[13px] leading-relaxed text-ink-dim">{f.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {r.recommendation && (
        <div className="rounded-xl border border-line bg-obsidian/40 p-4">
          <h4 className="text-[11px] font-medium uppercase tracking-[0.16em] text-ink-faint">Recommendation</h4>
          <p className="mt-1.5 text-sm leading-relaxed text-ink">{r.recommendation}</p>
        </div>
      )}

      <details className="group rounded-xl border border-line bg-obsidian/40 px-4 py-3 text-xs">
        <summary className="cursor-pointer select-none text-ink-dim marker:text-ink-faint">Target details & hashes</summary>
        <dl className="mt-3 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 font-mono">
          <dt className="text-ink-faint">targetHash</dt>
          <dd className="break-all text-ink-dim">{result.targetHash}</dd>
          <dt className="text-ink-faint">summaryHash</dt>
          <dd className="break-all text-ink-dim">{result.summaryHash}</dd>
          {meta.slice(0, 10).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-faint">{k}</dt>
              <dd className="break-all text-ink-dim">{String(v).length > 140 ? `${String(v).slice(0, 140)}…` : String(v)}</dd>
            </div>
          ))}
        </dl>
        {result.warnings.length > 0 && (
          <ul className="mt-3 space-y-1 text-ink-faint">
            {result.warnings.map((w) => (
              <li key={w}>· {w}</li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={saveReport}
          className="mt-3 flex items-center gap-1.5 rounded-md border border-line-strong px-2.5 py-1 text-ink-dim transition hover:text-ink"
        >
          <Download className="h-3 w-3" aria-hidden /> Save report JSON (hash-verifiable)
        </button>
      </details>

      <RecordAttestation result={result} />
    </div>
  );
}
