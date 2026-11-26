import { ShieldCheck } from "lucide-react";

const endpoints = [
  {
    method: "POST",
    path: "/api/audit",
    body: '{ "agentAddress": "0x…", "targetType": "CONTRACT" | "SKILL_MD" | "CALLDATA", "targetInput": "…" }',
    desc: "Static pre-scan + AI security judge, then an EIP-712 AuditAttestation you submit yourself (0 BNB).",
  },
  {
    method: "GET",
    path: "/api/agent/[address]",
    body: "?offset=0&limit=20",
    desc: "Trust score, audit history and soulbound passport (tokenURI) for a known address.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-6 py-20">
      <header className="flex items-center gap-3">
        <ShieldCheck className="h-8 w-8 text-emerald-500" aria-hidden />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Guardian KYA</h1>
          <p className="text-sm text-zinc-500">Pre-flight risk auditor for Agentic Wallets on BNB Smart Chain</p>
        </div>
      </header>

      <section className="flex flex-col gap-4">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">API</h2>
        {endpoints.map((e) => (
          <article key={e.path} className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
            <p className="font-mono text-sm">
              <span className="mr-2 rounded bg-zinc-900 px-1.5 py-0.5 text-xs text-white dark:bg-zinc-100 dark:text-black">
                {e.method}
              </span>
              {e.path}
            </p>
            <p className="mt-2 break-all font-mono text-xs text-zinc-500">{e.body}</p>
            <p className="mt-2 text-sm">{e.desc}</p>
          </article>
        ))}
      </section>

      <p className="text-xs text-zinc-500">
        Guardian never asks for seed phrases, private keys or pairing codes, and never holds funds or sessions. The
        dApp UI arrives in Phase 3.
      </p>
    </main>
  );
}
