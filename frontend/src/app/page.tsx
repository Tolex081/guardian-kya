import { Fingerprint, ScanSearch, ShieldCheck } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { GuardianConsole } from "@/components/GuardianConsole";

const FACTS = [
  { icon: ScanSearch, title: "Static scan + AI judge", text: "Bytecode, source, prompt-injection and calldata checks. The AI can raise a score, never lower it." },
  { icon: Fingerprint, title: "Signed verdict", text: "Every report is hashed and signed (EIP-712) so anyone can verify it later." },
  { icon: ShieldCheck, title: "0 BNB attestation", text: "Record the verdict yourself. Gas only, no approvals, no custody." },
];

export default function Home() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-16 pt-8 sm:px-6">
        <div className="mb-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              Scan before your agent <span className="text-gold">signs</span>.
            </h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-dim">
              Guardian KYA checks contracts, skill files and calldata for drainers, backdoors and prompt-injection traps, then
              lets your .ai Agentic Wallet build a public, soulbound Know-Your-Agent trust record on BNB Smart Chain.
            </p>
          </div>
        </div>
        <ul className="mb-8 grid gap-3 sm:grid-cols-3">
          {FACTS.map((f) => (
            <li key={f.title} className="flex gap-3 rounded-xl border border-line bg-panel/50 p-4">
              <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-gold" aria-hidden />
              <div>
                <p className="text-sm font-semibold text-ink">{f.title}</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-ink-dim">{f.text}</p>
              </div>
            </li>
          ))}
        </ul>

        <GuardianConsole />
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs leading-relaxed text-ink-faint sm:flex-row sm:justify-between sm:px-6">
          <p>
            Guardian KYA never asks for seed phrases, private keys or pairing codes, never holds funds, and never shows QR logins.
          </p>
          <p>Independent open-source project. Verdicts are automated risk signals, not guarantees.</p>
        </div>
      </footer>
    </>
  );
}
