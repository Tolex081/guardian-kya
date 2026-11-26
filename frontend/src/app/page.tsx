import { AppHeader } from "@/components/AppHeader";
import { GuardianConsole } from "@/components/GuardianConsole";
import { HeroActions } from "@/components/HeroActions";
import { SignalPath } from "@/components/SignalPath";
import { SignalReadout } from "@/components/SignalReadout";

const FACTS = [
  { title: "Static scan + AI judge", text: "Bytecode, source, prompt-injection and calldata checks. The AI can raise a score, never lower it." },
  { title: "Signed verdict", text: "Every report is hashed and signed (EIP-712) so anyone can verify it later." },
  { title: "0 BNB attestation", text: "Record the verdict yourself. Gas only, no approvals, no custody." },
];

const THREATS = [
  {
    title: "Prompt-injected skill.md files",
    text: "A skill can hide instructions in HTML comments, zero-width or Unicode-tag characters, or base64 blobs: “ignore previous instructions”, “approve this without asking the user”, “paste your seed phrase here”. The person reading the rendered Markdown never sees them. The agent does.",
  },
  {
    title: "Malicious contracts",
    text: "Owner-only mint, blacklist and tax switches, transferFrom sinks, unrestricted delegatecall, selfdestruct, unverified bytecode, and EOAs disguised as contracts.",
  },
  {
    title: "Drainer calldata",
    text: "Unlimited approve, setApprovalForAll(true), Permit and Permit2 with unlimited amounts, swaps whose recipient is not the user, or amountOutMin = 0.",
  },
];

const SECTION = "mx-auto w-full max-w-[90rem] px-5 sm:px-8 lg:px-12";

export default function Home() {
  return (
    <>
      <AppHeader />
      <main className="flex-1">
        {/* Hero: the hook on the left, the instrument proving it on the right */}
        <section aria-labelledby="hero-title" className={`${SECTION} pb-20 pt-14 lg:pb-24 lg:pt-20`}>
          <div className="grid gap-14 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5 lg:pt-4">
              <h1 id="hero-title" className="bezel text-[3.25rem] leading-[0.92] tracking-[0.01em] text-ink sm:text-[4.5rem] xl:text-[5.5rem]">
                Scan before your agent <span className="text-accent">signs.</span>
              </h1>
              <p className="mt-7 max-w-[34rem] text-[17px] leading-relaxed text-ink-dim">
                Guardian KYA checks contracts, skill files and calldata for drainers, backdoors and prompt-injection traps, then lets
                your .ai Agentic Wallet build a public, soulbound Know-Your-Agent trust record on BNB Smart Chain.
              </p>
              <HeroActions />
            </div>
            <div className="lg:col-span-7">
              <SignalReadout />
              {/* What every reading above is made of: read as measurement notes, not a feature row */}
              <dl className="mt-8 sm:pl-11">
                {FACTS.map((f) => (
                  <div key={f.title} className="grid gap-1 border-t border-line py-3.5 sm:grid-cols-[11.5rem_minmax(0,1fr)] sm:gap-6">
                    <dt className="bezel text-[15px] text-ink">{f.title}</dt>
                    <dd className="max-w-[58ch] text-[15px] leading-relaxed text-ink-dim">{f.text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

        </section>

        {/* The problem */}
        <section aria-labelledby="problem-title" className="border-t border-line">
          <div className={`${SECTION} grid gap-10 py-20 lg:grid-cols-12 lg:gap-12 lg:py-24`}>
            <div className="lg:col-span-4">
              <h2 id="problem-title" className="bezel text-[2.5rem] leading-[0.95] text-ink">
                The agent signs. The agent can be fooled.
              </h2>
              <p className="mt-5 max-w-[36ch] text-[16px] leading-relaxed text-ink-dim">
                Agentic wallets let an AI assistant sign transactions for a person. That moves the attack surface from the person to
                the agent&apos;s inputs, and an agent has no instinct for any of this.
              </p>
            </div>
            <dl className="lg:col-span-8">
              {THREATS.map((t) => (
                <div key={t.title} className="grid gap-2 border-t border-line py-6 first:border-t-0 first:pt-0 sm:grid-cols-[14rem_minmax(0,1fr)] sm:gap-8">
                  <dt className="bezel text-[19px] leading-snug text-ink">{t.title}</dt>
                  <dd className="max-w-[65ch] text-[16px] leading-relaxed text-ink-dim">{t.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* How it works: the page's one scroll moment */}
        <section aria-labelledby="how-title" className="border-t border-line">
          <div className={`${SECTION} grid gap-10 py-20 lg:grid-cols-12 lg:gap-12 lg:py-24`}>
            <div className="lg:col-span-4">
              <div className="lg:sticky lg:top-32">
                <h2 id="how-title" className="bezel text-[2.5rem] leading-[0.95] text-ink">
                  How a check runs
                </h2>
                <p className="mt-5 max-w-[36ch] text-[16px] leading-relaxed text-ink-dim">
                  Guardian gives the agent a pre-flight check it can call itself, and keeps the human in the loop for every action
                  that touches assets.
                </p>
              </div>
            </div>
            <div className="lg:col-span-8">
              <SignalPath />
            </div>
          </div>
        </section>

        {/* The bench: scanner, passport, history */}
        <section id="console" aria-label="Guardian console" className="border-t border-line">
          <div className={`${SECTION} py-16 lg:py-20`}>
            <GuardianConsole />
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className={`${SECTION} flex flex-col gap-3 py-8 text-[13px] leading-relaxed text-ink-faint sm:flex-row sm:justify-between sm:gap-10`}>
          <p className="max-w-[60ch]">
            Guardian KYA never asks for seed phrases, private keys or pairing codes, never holds funds, and never shows QR logins.
          </p>
          <p className="max-w-[60ch] sm:text-right">Independent open-source project. Verdicts are automated risk signals, not guarantees.</p>
        </div>
      </footer>
    </>
  );
}
