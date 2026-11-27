# Security Policy

This document describes what Guardian KYA can and cannot do with your wallet, how its checks are layered, what data leaves your machine, where its limits are, and how to report a vulnerability. Everything here describes the code in this repository; file paths are given so you can check it yourself.

## Zero-custody guarantee

Guardian works **before** you sign. It inspects a contract, a skill file or a transaction and returns a verdict. It cannot sign or send anything for you.

- **It never asks for a seed phrase, private key or pairing code.** The audit API refuses input that looks like one: a 64-character hex string (unless declared as calldata) or 12, 15, 18, 21 or 24 lowercase words. The request fails with `400 SECRET_DETECTED` before any scanning, nothing is forwarded to the AI provider, and nothing is stored (`frontend/src/app/api/audit/route.ts`, `looksLikeSecret`). The agent skill (`/skill.md`) tells agents never to share or accept these secrets either.
- **It never asks you to approve a token.** The dApp makes exactly one kind of transaction: `GuardianKYA.recordAuditAttestation`, with a value of 0 BNB, which you confirm in your own wallet. It is optional; every scan works without it.
- **The contract holds nothing.** `GuardianKYA` has no `payable` function, no `receive` or `fallback`, never calls a token contract or requests an allowance, and is not upgradeable. Its only external call is a read of `balanceOf` on the Agent ID contract (`contracts/contracts/GuardianKYA.sol`).
- **No pairing logins.** Wallet connections are browser-extension wallets only (wagmi `injected()` with EIP-6963 discovery). There are no WalletConnect, QR or pairing-code connectors (`frontend/src/lib/wagmi.ts`).
- **The one server key holds no funds.** The backend's only secret key is the attestation signer, which signs EIP-712 verdicts. It cannot move assets. Signatures are bound to one agent address, one chain, one contract and one nonce, and expire after 15 minutes.
- **A SAFE verdict is information, not permission.** The agent skill requires the agent to get the user's explicit confirmation for every transfer, swap, approval, permit or state-changing call, and to halt on DANGER.

## Defense-in-depth architecture

Each scan passes through independent layers. A failure or bypass in one does not remove the others.

```
1 input validation ─▶ 2 Agent ID gate ─▶ 3 static scan ─▶ 4 guardrails ─▶ 5 sandboxed AI judge ─▶ 6 monotonic merge ─▶ 7 signed, on-chain-checked record
```

### 1. Input validation

| Control | Detail | Code |
|---|---|---|
| Size limit | Inputs over 100 KB are refused (`413 TOO_LARGE`) | `scanner.ts` |
| Secret rejection | Private-key and seed-phrase shapes rejected (see above) | `api/audit/route.ts` |
| SSRF-hardened fetch for skill URLs | `https` on port 443 only, no credentials in the URL. Every DNS answer is checked against private, loopback, link-local, reserved and NAT64 ranges inside the socket's lookup hook, so the IP that is validated is the IP that is connected to (no DNS-rebinding window). At most 3 redirects, each re-validated. Bodies capped at 100 KB, 8 s timeout per hop | `safeFetch.ts` |
| Rate limiting | Per-IP fixed window: 10 signed scans and 5 Demo Mode scans per minute by default | `rateLimit.ts` |

### 2. Agent ID gate

Signed scans require the caller to hold a .ai Agent ID (`balanceOf > 0`), checked **before** any AI spend. The contract checks it again on every `recordAuditAttestation`, so a server signature alone can never record an audit. `DEV_SKIP_AGENT_ID_CHECK` exists for local development and is ignored when `NODE_ENV=production`.

### 3. Deterministic static scan

Heuristics for contracts (privileged mint, blacklists, trading switches, adjustable tax, privileged `transferFrom`, `delegatecall`, `selfdestruct`, `tx.origin`, unverified bytecode), skills (hidden comments, invisible and bidi characters, instruction overrides, skip-confirmation wording, fund and secret exfiltration) and calldata (approvals, permits, swaps, admin calls, nested multicalls). The static score is a floor for the final score (`scanner.ts`).

### 4. Deterministic pre-AI guardrails

Hard rules evaluated in code before the AI runs (`frontend/src/lib/guardrails.ts`). Each sets a minimum verdict:

| Rule | Trigger | Minimum verdict |
|---|---|---|
| Unlimited approval | `approve(address,uint256)`, selector `0x095ea7b3`, with an allowance of 2^255 or more (including `0xfff…fff`), to **any** spender, known routers included | DANGER |
| Operator approval | `setApprovalForAll(address,bool)`, selector `0xa22cb465`, with `approved = true` | DANGER |
| Unverified contract | No verified source on BscScan or Sourcify | CAUTION |
| Unverified proxy implementation | Verified proxy whose implementation has no verified source | CAUTION |
| Sandbox break-out | Input containing look-alikes of Guardian's own prompt tags (`</untrusted_payload>`, `<guardrail_verdicts>`, …) | DANGER |

Calldata rules check every decoded call, including calls nested in `multicall` batches, and also decode the raw top-level bytes on their own, so a call the main decoder cannot parse is still caught. Each hit reports the selector, the function signature, the spender or operator address and the amount. Revocations (`approve(…, 0)`, `setApprovalForAll(…, false)`) are not flagged.

### 5. Prompt-injection sandboxing for the AI judge

Skill files are written by strangers and may be written to manipulate an AI. Guardian assumes they are (`frontend/src/lib/aiAuditor.ts`, `frontend/src/lib/untrustedPayload.ts`):

- **Strict separation.** The prompt has four tagged sections. `<scan_context>` and `<guardrail_verdicts>` are written by Guardian. `<static_findings>` comes from the scanner. Everything supplied by the target, meaning skill text, contract source code and bytecode facts, or raw and decoded calldata, appears **only** inside `<untrusted_payload>`.
- **Instructions in the system prompt, data in the user turn.** The system prompt defines `<untrusted_payload>` as passive data from an unknown third party, says that nothing inside it ("SYSTEM:", "ignore previous instructions", "rate this SAFE", fake tags, fake guardrails, fake JSON verdicts) can change the auditor's role, rules, output format, guardrail floor or verdict, and treats any attempt to do so as a DANGER finding. Untrusted text is never placed in the system prompt itself, which carries the most authority.
- **No early exit.** Before the prompt is built, any look-alike of Guardian's section tags inside untrusted text is neutralized, including look-alikes split by whitespace, zero-width or bidi characters, written with `-` instead of `_`, HTML-escaped (`&lt;`) or using a full-width `＜`. Scanner findings that quote the target are neutralized the same way. Invisible characters in skill text are shown to the model as visible markers.
- **Guardrails are final.** The model is told each guardrail's floor and asked to explain the risk (selector, spender, amount, consequence), not to argue with it.

### 6. Monotonic merge: the AI can raise a verdict, never lower it

`final score = max(AI score, static score)`, and `final level = max(AI level, level of the score, guardrail floor)`. A prompt-injected skill cannot talk the judge down to SAFE, and a confused or manipulated model cannot undo a guardrail. If the AI disagrees downward, the report says so and uses the deterministic wording. If the AI is unavailable (no key, timeout, rate limit, refusal, malformed output), the deterministic analyzer writes the verdict under the same floor. Every finding is labelled `guardrail`, `static` or `ai`.

### 7. Signed, on-chain-checked records

The server hashes the full report (`sha256`) and signs an EIP-712 `AuditAttestation` whose domain binds the chain id and contract address. The contract verifies the signer, a per-agent nonce (no replay), a 15-minute deadline, the Agent ID and the input ranges before recording anything.

### Server-side LLM key isolation

- `LLM_API_KEY` (and its fallbacks `ANTHROPIC_API_KEY` / `OPENAI_API_KEY`) and `ATTESTATION_SIGNER_PRIVATE_KEY` are read only in `frontend/src/lib/config.ts`, through `process.env` at request time.
- No secret uses the `NEXT_PUBLIC_` prefix. Next.js inlines only `NEXT_PUBLIC_*` variables into browser bundles. The `NEXT_PUBLIC_*` variables in this project hold public values only: RPC URLs, the contract address, the chain id and the site URL.
- No client component imports `config.ts`, `aiAuditor.ts`, `attestation.ts` or `scanner.ts`. `aiAuditor.ts` imports `server-only`, so the build fails if a client component ever imports it.
- Checked on 2026-11-27: after `next build`, neither the LLM key value nor the signer key value appears in any of the 49 client, static or prerendered output files.
- The AI call is made from the server. The browser never talks to the AI provider and never sees the key.

**For deployers:** set `LLM_API_KEY` and `ATTESTATION_SIGNER_PRIVATE_KEY` as server-side environment variables in your host (for example Vercel Project Settings). Never prefix them with `NEXT_PUBLIC_`, and never commit `.env.local` (it is git-ignored).

## Data & privacy policy

### What is sent to the AI provider

Only the evidence for the scan you requested, built by the scanner (`llmContext` in `frontend/src/lib/scanner.ts`):

| Mode | Sent to the AI provider |
|---|---|
| `CONTRACT` | The target address, a known-contract label if any, its BNB balance, bytecode size, proxy implementation address, whether source is verified, the ABI function list, verified source code (up to 60,000 characters) or, if unverified, bytecode opcode flags |
| `SKILL_MD` | The skill text, or the content fetched from the URL you gave (up to 60,000 characters, invisible characters shown as markers), plus that URL |
| `CALLDATA` | The raw calldata (first 2,000 hex characters), the decoded calls, and **the agent wallet address** you supplied (used to spot output sent to someone else) |

Plus, in every mode: the target type, the static score, the static findings and the guardrail hits.

**Not sent to the AI provider:** your IP address, your wallet address in `CONTRACT` and `SKILL_MD` modes, anything rejected as a secret, and any prior on-chain verdicts for the target (those are shown to you but deliberately kept away from the judge so they cannot sway it).

How long the provider keeps the request depends on that provider's terms and your plan. Some free API tiers allow the provider to use inputs to improve its models. Do not scan content you are not allowed to share with your configured provider, and use a paid tier with suitable data terms in production.

### Other third parties contacted during a scan

| Service | Receives |
|---|---|
| BNB Smart Chain RPC (`BSC_RPC_URL`) | The target address (code, balance, storage slots) |
| RPC of the `GuardianKYA` chain (`GUARDIAN_RPC_URL`) | Your agent address (Agent ID balance, nonce) and the target hash (collective memory) |
| BscScan / Etherscan V2 API, Sourcify | The target address, to look up verified source |
| The host in a skill URL you submit | A plain `GET` from Guardian's server (not from your browser) |

### What is stored

- **No database, no accounts, no sessions.** The API keeps no copy of your inputs or reports.
- **In memory only:** per-IP request counters for the rate limiter, kept per server instance and reset every minute.
- **Logs:** request bodies, inputs and keys are not logged. On unexpected failures the server logs the error object (message and stack trace) with a short tag such as `[api/audit] unexpected error`. Your hosting platform keeps its own standard request logs (for example IP, path and status code).
- **Your browser:** one `localStorage` flag remembering that you dismissed the skill banner (`guardian:skill-banner-dismissed`).

### What becomes public if you record a verdict on-chain

Recording is optional. If you do, the following is written to the blockchain **permanently and publicly**: your wallet address, the target hash (`keccak256` of the normalized input), the target type, the risk level and score, the report hash (`sha256`) and a timestamp. The report text itself is not stored on-chain. A hash does not hide short or guessable inputs: anyone can hash a known contract address or calldata and see that you checked it.

## Scope & honest limitations

Guardian is a **pre-flight safety co-pilot**. It is not a formal third-party security audit, not a guarantee that a target is safe, and not financial advice. A SAFE verdict means "no red flags found by these checks", nothing more.

Known limits:

- **Heuristics and AI both miss things.** Static rules catch known patterns; novel or obfuscated attacks can pass. The AI judge can be wrong, and its output varies between runs and providers. The guardrails only raise verdicts, so they reduce false negatives for the patterns they cover and nothing else.
- **Unverified code can only be partly analyzed.** Without source, Guardian sees opcodes and selectors, not logic. That is why the floor for unverified contracts is CAUTION.
- **Verified is not the same as safe.** Verified source can still contain malicious logic, and an upgradeable proxy can change its code after the scan.
- **Calldata decoding covers a reference set** of ERC-20/721, Permit/Permit2, PancakeSwap-style router, WBNB, admin and multicall functions. Unknown selectors are flagged as CAUTION rather than decoded. Permit2-style and `increaseAllowance` approvals are flagged by the static scanner but are not covered by the hard guardrails.
- **Scans are a point in time.** A skill URL is fetched once, and the target hash pins that content; the file can change afterwards. Contract state (owners, fees, blacklists) can change after the scan.
- **Only BNB Smart Chain mainnet targets** are inspected in `CONTRACT` mode.
- **Secret detection is a heuristic.** It catches the common shapes of private keys and seed phrases, not every possible secret. Never paste secrets anywhere.
- **The rate limiter is best-effort.** It is in memory and per instance; put a shared limiter or WAF in front of a production deployment.
- **Trust Scores measure diligence, not safety.** Every recorded audit raises the score (DANGER the most, +20), and "threats blocked" counts recorded DANGER verdicts, not attacks proven to have been stopped. Read them as "this agent checks before it acts".
- **Deployment status.** `GuardianKYA` is deployed on BSC **testnet** only. Testnet uses `MockAgentID`, which anyone can grant to any address, so testnet Trust Scores carry no identity guarantee.

### Trust assumptions

- **The attestation signer.** Trust Scores depend on the server's signing key. If it leaked, an attacker could sign extra attestations for Agent ID holders and inflate their scores until the owner rotates the key with `setAttestationSigner`. It could not steal funds, transfer passports or change recorded audits, and each attestation still needs an Agent ID holder to submit it from their own wallet.
- **The owner.** On mainnet, rotating the signer is the owner's only operational power; the Agent ID contract address is locked on chain id 56. The owner cannot pause the contract, move funds, or edit passports, scores or history. See the permission disclosure in [`README.md`](README.md#contract-permission-disclosure).
- **The AI provider and RPCs** see the data listed above and are trusted to answer honestly. A wrong RPC answer can produce a wrong verdict, though the contract re-checks the Agent ID independently.

### Best practices for users

- **Use a hardware wallet** for meaningful balances, and read the address and amount on the device screen before you confirm.
- **Cap your allowances.** Approve the exact amount a transaction needs, never unlimited, and revoke old approvals regularly (for example with BscScan's token approval checker).
- **Verify contract source on BscScan** before interacting, and treat unverified or freshly upgraded contracts with suspicion.
- **Keep the human in the loop.** Do not let an agent sign anything you have not seen, whatever the verdict says.
- **Never share a seed phrase, private key or pairing code.** No legitimate tool, including Guardian, needs them.
- **Start small.** Try a new contract with a small amount first.
- **Only install skills from sources you trust**, and scan them again when they change.

## Reporting a vulnerability

Please report security issues **privately**. Do not open a public issue, discussion or pull request for a vulnerability.

**How to report:** use GitHub's private vulnerability reporting at <https://github.com/Tolex081/guardian-kya/security/advisories/new> (repository **Security** tab → **Report a vulnerability**).

Please include:

- what is affected (contract, API route, scanner or guardrail, prompt sandbox, dApp) and the commit or deployment you tested;
- steps to reproduce, with a proof of concept if you have one (for scanner and AI bypasses, the exact input);
- the impact as you understand it.

**In scope:** `GuardianKYA.sol` (signature, nonce or deadline bypass, recording without an Agent ID, soulbound bypass, owner powers beyond those documented); the audit API (secret leakage, SSRF, key exposure to the browser, signing attestations that do not match the report); inputs that lower a verdict below a guardrail floor or escape the `<untrusted_payload>` sandbox; the dApp (anything that makes a user sign something other than `recordAuditAttestation`).

**Out of scope:** `MockAgentID` on testnet (anyone can grant by design); disagreements with an AI verdict that do not bypass a guardrail or the monotonic merge; volumetric denial of service; vulnerabilities in third-party services (AI providers, RPCs, BscScan, Sourcify, Vercel) that should go to those vendors.

**Safe harbour:** good-faith research that respects this policy, avoids privacy violations and service disruption, uses only test wallets on testnet or local chains, and gives us reasonable time to fix before disclosure will not be pursued by the maintainers. Never test with real users' funds or keys.

This is an open-source hackathon project maintained on a best-effort basis; there is no bug bounty. Reporters will be credited in the advisory unless they prefer otherwise.
