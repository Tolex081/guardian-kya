"use client";

/**
 * Pre-flight scanner: three target tabs with quick-test presets, POST /api/audit with a staged
 * progress readout, then the risk verdict and the on-chain attestation flow.
 */
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Download, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { useConnection } from "wagmi";
import type { TargetTypeName } from "@/lib/contract";
import {
  AuditRequestError,
  looksLikeSecret,
  requestAudit,
  type AuditFinding,
  type AuditResponse,
} from "@/lib/auditClient";
import type { Hex } from "viem";
import { useAgentIdStatus, useDebounced } from "@/lib/hooks";
import { localTargetHash, parseTargetParam } from "@/lib/immuneMemory";
import { PRESETS } from "@/lib/presets";
import { EASE_OUT, T } from "@/lib/theme";
import { EmbedShield, ImmuneMemoryPanel } from "./ImmuneMemory";
import { useGuardianSession } from "./Web3Provider";
import { RecordAttestation } from "./RecordAttestation";
import { RiskBadge, RiskScale } from "./RiskBadge";
import { SweepButton } from "./Sweep";

const TABS: { type: TargetTypeName; label: string; short: string; hint: string }[] = [
  { type: "CONTRACT", label: "Smart Contract", short: "Contract", hint: "0x…" },
  { type: "SKILL_MD", label: "skill.md / Prompt File", short: "skill.md", hint: "Markdown or URL" },
  { type: "CALLDATA", label: "Raw Calldata", short: "Calldata", hint: "0x…" },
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
  const sectionRef = useRef<HTMLElement>(null);
  /** Target hash carried by a KYA Shield link (`/?target=0x…64`): its on-chain memory, not an input. */
  const [linkedHash, setLinkedHash] = useState<Hex | null>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      timersRef.current.forEach(clearTimeout);
    },
    [],
  );

  // `/?target=` (from a KYA Shield badge): pre-fill the matching tab, or show the hash's memory.
  // Read after mount so `/` stays statically prerendered.
  useEffect(() => {
    const t = setTimeout(() => {
      const param = parseTargetParam(new URLSearchParams(window.location.search).get("target"));
      if (!param) return;
      if (param.kind === "hash") {
        setLinkedHash(param.targetHash);
      } else {
        setTab(param.type);
        setInputs((prev) => ({ ...prev, [param.type]: param.value }));
      }
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const input = inputs[tab];
  // Pre-scan immune memory: hash what the API would hash, once typing settles.
  const settledInput = useDebounced(input, 400);
  const liveHash = settledInput === input && !looksLikeSecret(input, tab) ? localTargetHash(tab, input) : null;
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
    <section ref={sectionRef} id="scanner" aria-labelledby="scanner-title" className="@container">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 id="scanner-title" className="bezel text-[2.5rem] leading-[0.95] text-ink">
            Pre-Flight Security Scanner
          </h2>
          <p className="mt-3 max-w-[60ch] text-[16px] leading-relaxed text-ink-dim">
            Check a contract, a skill file or raw calldata before your agent signs anything.
          </p>
        </div>
        {useDemo && (
          <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-accent">
            <span aria-hidden className="inline-block h-1.5 w-1.5 bg-accent" />
            Demo Mode
          </span>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Target type"
        className="mt-8 flex gap-x-6 border-b border-line @xl:gap-x-8"
        onKeyDown={(e) => {
          // Arrow keys move between tabs (WAI-ARIA tabs pattern); focus follows selection.
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
          e.preventDefault();
          const i = TABS.findIndex((t) => t.type === tab);
          const next =
            e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
          setTab(TABS[next].type);
          (e.currentTarget.querySelectorAll("[role=tab]")[next] as HTMLElement | undefined)?.focus();
        }}
      >
        {TABS.map((t) => {
          const active = t.type === tab;
          return (
            <SweepButton
              key={t.type}
              role="tab"
              variant="quiet"
              aria-selected={active}
              aria-controls="scanner-panel"
              tabIndex={active ? 0 : -1}
              onClick={() => setTab(t.type)}
              tone={active ? { rest: T.ink, hover: T.ink } : undefined}
              className="!items-baseline !gap-2.5 !pb-3"
            >
              <span className="bezel text-[16px]">
                <span className="whitespace-nowrap @xl:hidden">{t.short}</span>
                <span className="hidden whitespace-nowrap @xl:inline">{t.label}</span>
              </span>
              <span className="hidden whitespace-nowrap font-mono text-[11px] text-ink-faint @3xl:inline">{t.hint}</span>
              {active && (
                <motion.span
                  layoutId="scanner-tab"
                  transition={{ duration: 0.4, ease: EASE_OUT }}
                  className="absolute inset-x-0 -bottom-px h-0.5 bg-accent"
                />
              )}
            </SweepButton>
          );
        })}
      </div>

      <div id="scanner-panel" role="tabpanel" className="pt-6">
        {phase !== "done" && linkedHash && (
          <div className="-mt-6 mb-8">
            <ImmuneMemoryPanel targetHash={linkedHash} context="link" onDismiss={() => setLinkedHash(null)} />
          </div>
        )}
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
          <span className="readout-label">Quick test</span>
          {PRESETS[tab].map((p) => (
            <SweepButton
              key={p.id}
              variant="quiet"
              title={p.hint}
              tone={{ rest: T.inkDim, hover: T.accent }}
              onClick={() => {
                setInputs((prev) => ({ ...prev, [tab]: p.input }));
                if (phase === "error") setPhase("idle");
              }}
              className="text-[14px]"
            >
              {p.label}
            </SweepButton>
          ))}
        </div>

        <label className="mt-4 block">
          <span className="sr-only">{TABS.find((t) => t.type === tab)?.label} input</span>
          {tab === "SKILL_MD" ? (
            <textarea
              id="scanner-input"
              value={input}
              onChange={(e) => setInputs((prev) => ({ ...prev, SKILL_MD: e.target.value }))}
              rows={9}
              spellCheck={false}
              placeholder={"Paste skill.md / prompt Markdown here, or an https:// link to it\n(GitHub blob and gist links are fetched as raw text)."}
              className="probe-input min-h-[200px] resize-y"
            />
          ) : (
            <textarea
              id="scanner-input"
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
              placeholder={tab === "CONTRACT" ? "0x… contract on BNB Smart Chain" : "0x… hex calldata your agent is about to sign"}
              className={`probe-input break-all ${tab === "CONTRACT" ? "resize-none" : "min-h-[110px] resize-y"}`}
            />
          )}
        </label>

        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <SweepButton variant="primary" onClick={() => void runScan()} disabled={scanning}>
            {scanning && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {scanning ? "Scanning…" : "Run AI Pre-Flight Scan"}
          </SweepButton>
          <p className="text-[13px] text-ink-faint">Read-only. Guardian never asks for seed phrases, private keys or pairing codes.</p>
        </div>

        {phase !== "done" && liveHash && liveHash !== linkedHash && <ImmuneMemoryPanel targetHash={liveHash} context="prescan" />}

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
        <div ref={verdictRef} className="mt-10 border-t border-line-strong">
          <VerdictReadout result={result} />
        </div>
      )}
    </section>
  );
}

function ScanProgress({ step }: { step: number }) {
  return (
    <div className="mt-8" aria-live="polite">
      <div className="relative h-px bg-line">
        <div
          className="absolute inset-y-0 left-0 bg-accent transition-[width] duration-700 ease-out-expo"
          style={{ width: `${Math.min(100, ((step + 0.6) / STEPS.length) * 100)}%` }}
        />
      </div>
      <ol className="mt-4 space-y-2.5">
        {STEPS.map((label, i) => {
          const state = i < step ? "done" : i === step ? "active" : "pending";
          return (
            <li key={label} className="flex items-center gap-3 font-mono text-[12.5px]">
              {state === "done" ? (
                <Check className="h-3.5 w-3.5 text-accent" aria-hidden />
              ) : state === "active" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden />
              ) : (
                <span aria-hidden className="mx-[3px] h-2 w-2 border border-line-strong" />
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
    <div role="alert" className={`mt-8 border-t pt-4 ${noAgentId ? "border-caution" : "border-danger"}`}>
      <p className={`flex items-center gap-2 bezel text-[17px] ${noAgentId ? "text-caution" : "text-danger"}`}>
        <AlertTriangle className="h-4 w-4" aria-hidden />
        {noAgentId ? "No Agent ID on this wallet" : error.code === "SECRET_DETECTED" ? "Secret detected, nothing sent" : "Scan could not run"}
      </p>
      <p className="mt-1.5 max-w-[65ch] text-[15px] leading-relaxed text-ink-dim">{error.message}</p>
      {(noAgentId || error.code === "NOT_CONNECTED") && (
        <SweepButton variant="secondary" onClick={onDemo} className="mt-4">
          Run it in Demo Mode instead
        </SweepButton>
      )}
    </div>
  );
}

const SEVERITY_TEXT: Record<AuditFinding["severity"], string> = {
  HIGH: "text-danger",
  MEDIUM: "text-caution",
  LOW: "text-ink",
  INFO: "text-ink-faint",
};

const SEVERITY_ORDER: Record<AuditFinding["severity"], number> = { HIGH: 0, MEDIUM: 1, LOW: 2, INFO: 3 };

function VerdictReadout({ result }: { result: AuditResponse }) {
  const r = result.report;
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
    <div className="@container pt-8">
      <div className="grid gap-8 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] @2xl:items-end">
        <div className="min-w-0">
          <RiskBadge level={r.riskLevel} size="lg" />
          <h3 className="mt-4 max-w-[40ch] text-[22px] font-semibold leading-snug text-ink">{r.verdictTitle}</h3>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-ink-faint">
            {r.engine.provider === "deterministic"
              ? "Deterministic analyzer + static pre-scan"
              : `AI judge ${r.engine.model ?? r.engine.provider} + static pre-scan`}{" "}
            · static {r.engine.staticScore}
            {r.engine.aiScore !== null ? ` · AI ${r.engine.aiScore}` : ""} · {r.targetType}
          </p>
        </div>
        <RiskScale score={r.riskScore} level={r.riskLevel} />
      </div>

      <p className="mt-8 max-w-[68ch] text-[17px] leading-relaxed text-ink">{r.plainEnglishSummary}</p>

      <ImmuneMemoryPanel targetHash={result.targetHash} context="verdict" fallback={result.collectiveMemory} freshLevel={r.riskLevel} />

      {findings.length > 0 && (
        <div className="mt-10">
          <h4 className="readout-label">Security findings ({findings.length})</h4>
          <ul className="mt-3 border-y border-line">
            {findings.map((f, i) => (
              <li key={`${f.title}-${i}`} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-4 border-t border-line py-4 first:border-t-0">
                <span className={`pt-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] ${SEVERITY_TEXT[f.severity]}`}>{f.severity}</span>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-ink">
                    {f.title}
                    <span className="ml-2 font-mono text-[11px] font-normal uppercase text-ink-faint">{f.source === "ai" ? "AI" : f.source === "guardrail" ? "guardrail" : "static"}</span>
                  </p>
                  <p className="mt-1 max-w-[70ch] break-words text-[14px] leading-relaxed text-ink-dim">{f.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {r.recommendation && (
        <div className="mt-8">
          <h4 className="readout-label">Recommendation</h4>
          <p className="mt-2 max-w-[68ch] text-[15px] leading-relaxed text-ink">{r.recommendation}</p>
        </div>
      )}

      <details className="group mt-8 border-y border-line py-3 text-[12px]">
        <motion.summary
          initial="rest"
          animate="rest"
          whileHover="hover"
          variants={{ rest: { color: T.inkDim }, hover: { color: T.ink } }}
          transition={{ duration: 0.3, ease: EASE_OUT }}
          className="cursor-pointer select-none bezel text-[14px] marker:text-ink-faint"
        >
          Target details &amp; hashes
        </motion.summary>
        <dl className="mt-3 grid grid-cols-[max-content_1fr] gap-x-5 gap-y-1.5 font-mono">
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
        <SweepButton variant="quiet" onClick={saveReport} className="mt-4 text-[13px]">
          <Download className="h-3.5 w-3.5" aria-hidden /> Save report JSON (hash-verifiable)
        </SweepButton>
      </details>

      <RecordAttestation result={result} />

      <EmbedShield result={result} />
    </div>
  );
}
