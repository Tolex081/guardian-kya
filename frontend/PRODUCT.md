# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: hackathon judges for the Binance Wallet & BNB Chain Agent ID Hackathon (submission deadline 2026-12-09 08:00 UTC). They arrive cold, need to understand the idea within seconds, and then try the scanner, usually in Demo Mode because most will not hold a .ai Agent ID.

Secondary: people with an agentic wallet and a .ai Agent ID who scan targets and record attestations, and AI agent builders who want the `skill.md` and the audit API.

## Product Purpose

Guardian KYA is a pre-flight security check an AI agent runs before it acts. It scans a smart contract, a `skill.md` file, or raw calldata and returns a plain-English SAFE / CAUTION / DANGER verdict. Wallets that hold a .ai Agent ID can record that verdict on BNB Smart Chain for 0 BNB (gas only), which mints a soulbound Know-Your-Agent passport and builds a public Trust Score.

Success for this page: a judge understands the problem (agents have no instinct for drainers, backdoors or prompt-injection traps), sees the mechanism, and runs a scan.

## Positioning

The agent calls the check itself, through one file (`/skill.md`). A deterministic static scan sets a floor score and an AI judge reviews it, but the final score is `max(aiScore, staticScore)`, so a prompt-injected skill cannot talk the judge down to SAFE. Every verdict is hashed and EIP-712 signed, and the on-chain record is gated by the official, non-transferable SPACE ID Agent ID.

## Operating Context

Single-page Next.js 16 dApp in `frontend/`: intro, an audit scanner (contract address, skill.md URL or text, calldata), a KYA passport card for the connected wallet or one typed 0x address, and audit history. Browser extension wallets only (Binance Wallet, MetaMask, Rabby, Trust Wallet). Demo Mode lets anyone explore without a wallet; scans are report-only and the passport shows sample data. An "Agent Skill" modal shows how to load the skill into an assistant.

## Capabilities and Constraints

- Never asks for seed phrases, private keys or pairing codes; never shows QR logins; never holds funds; no token approvals; zero fees.
- No wallet-lookup directory: a profile is viewable only for the connected wallet or one full address typed in.
- Verdicts are automated risk signals, not guarantees.
- The passport card is exported as an image with html2canvas, so its colors must stay as parseable hex/rgb values.

## Brand Commitments

- Name: Guardian KYA. NFT name: Guardian KYA Passport, symbol GKYA.
- No Binance / BNB brand impersonation. Guardian KYA is an independent open-source project, not affiliated with or endorsed by Binance or SPACE ID.
- No visual elements are binding (confirmed by the user); the current look may be replaced entirely.

## Evidence on Hand

- README.md: the problem statement (prompt-injected skill.md files, malicious contracts, drainer calldata) and the five-step "How it works".
- The live API rates Guardian's own skill SAFE, 0/100.
- Agent ID contract on BSC: `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`.
- No testimonials, users, partners or usage numbers exist. Do not invent them.

## Product Principles

1. The human stays in the loop for anything that touches assets; a SAFE verdict is information, not permission.
2. Show the evidence behind every verdict; never ask for trust on a claim alone.
3. Explore freely, record deliberately: Demo Mode for everything, the wallet only for the on-chain record.
4. Be plain: verdicts and warnings in plain English, no hype.

## Accessibility & Inclusion

No product-specific requirement established beyond WCAG 2.2 AA as a baseline. Verdict state must never rely on color alone.
