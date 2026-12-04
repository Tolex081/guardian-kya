# Guardian KYA — Project State (session handoff)

> **Guardian KYA ("Know Your Agent")**: an on-chain pre-flight risk auditor and soulbound KYA reputation protocol on BNB Smart Chain (chainId 56).
> Hackathon: Binance Wallet & BNB Chain Agent ID Hackathon. **Submission deadline 2026-12-09 08:00 UTC.**
> Last updated: 2026-12-04 (skill v1.4.0, installable with `npx skills add Tolex081/guardian-kya`, with "scan" and "buy" auto-triggers; before that, the Agentic Wallet guide and Read-Only Watch Mode). See "One-command skill install (skill v1.4.0)".

> ## ✅ STATUS: READY FOR MAINNET DEPLOYMENT & SUBMISSION
> All code for the submission is built and checked: contract, API, dApp, agent `skill.md` + `GET /api/skill`, README with permission disclosure, and `SUBMISSION_PACK.md`. `npm run build` is clean and `/skill.md` is served statically.
> What is left is operational, not code: deploy and verify GuardianKYA on mainnet (then switch Vercel to chain 56), record the video, and fill the placeholders in `SUBMISSION_PACK.md`. Testnet deploy, a real-wallet attestation, a real-LLM run, and a fully configured Vercel production on testnet (`https://guardian-kya.vercel.app`) are done. See "Next session: deploy & submit" at the end.

## Compliance rules (never violate)
1. No Binance/BNB brand impersonation. The project name is `Guardian KYA`, the NFT name is `Guardian KYA Passport`, and the symbol is `GKYA`.
2. Active Agent ID integration. The official SPACE ID Agent ID (non-transferable ERC-721) is at `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`. The gate is `IAgentID.balanceOf(msg.sender) > 0`.
3. Open source and flattenable, with every owner power disclosed in NatSpec.
4. Zero custody and zero fees: no `payable`, no `receive`, no token approvals, no QR/pairing logins.
5. No wallet-lookup directory: no `ERC721Enumerable` and no holder enumeration. Data can only be read for an address you already know.

## Status
| Phase | Scope | Status |
|---|---|---|
| 1 | `GuardianKYA.sol`, mock, tests, deploy script | Done. 36 tests pass, plus 1 mainnet-lock test (`npm run test:mainnet-lock`) |
| 2 | Audit API in `/frontend` (Next.js): static pre-scanner, AI judge, EIP-712 signer | Done. `npm run test:api` passes 60/60, including an on-chain submit on a local Hardhat node |
| 3 | dApp UI in `/frontend`: wallet, scanner, verdict, attestation, passport card, history | Done. tsc, eslint and `next build` are clean. Browser-verified in Demo Mode and with a mock injected wallet. The on-chain write path has **not** been run from the UI (see "Phase 3 verification") |
| 4 | Agent skill (`/skill.md`, `GET /api/skill`), "Agent Skill" modal + banner, root `README.md` with permission disclosure, `SUBMISSION_PACK.md`, `LICENSE` | Done. tsc, eslint and `next build` are clean; `npm run check:skill` passes; the live API rates our own skill SAFE 0/100; modal browser-verified on desktop and mobile (see "Phase 4 verification") |
| 4.5 | Collective Immune Memory (`collectiveMemory` in `/api/audit`, scanner panel), KYA Shield badge (`GET /api/badge/[targetHash]`, embed drawer, `/?target=`), skill v1.1.0. **`GuardianKYA.sol` unchanged** | Done. tsc, eslint, `check:skill` and `next build` clean; verified end to end against a local Hardhat GuardianKYA with real attestations (see "Phase 4.5 verification") |
| 5 | Deploy (testnet, then mainnet), BscScan verify, Vercel, real LLM key, demo video, submit | In progress. **Testnet done** and the real-wallet on-chain path is verified from the UI. **Mainnet deployed and verified** (2026-11-29), and **Vercel production switched to mainnet** the same day (it ran on testnet before) with the Gemini AI judge (see "Phase 5: BSC testnet" and "Vercel deployment") |

**GuardianKYA is live and verified on BSC mainnet, and Vercel production runs on mainnet** (see "Phase 5: BSC mainnet"). The agent end-to-end check passed in a fresh Claude Code session on 2026-12-03 (see "Agent end-to-end test"), and the **first mainnet attestation** was recorded the same day from a Binance Agentic Wallet holding a real Agent ID (see "First mainnet attestation"). Not done yet: GitHub private vulnerability reporting, the video and the DoraHacks submission. Testnet contracts are verified on BscScan, and the LLM path runs against Gemini both locally and in production.

## Phase 5: BSC mainnet (2026-11-29)
Record: `contracts/deployments/bsc.json`.
| What | Address |
|---|---|
| GuardianKYA ([BscScan, verified](https://bscscan.com/address/0x8501f09D33BfD86F4D9A555e9E40955E8F342b9E#code)) | `0x8501f09D33BfD86F4D9A555e9E40955E8F342b9E` |
| Agent ID (official SPACE ID, locked on 56) | `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` |
| Owner (the user's own browser wallet) | `0x57D1d4DC4e3F05f68ffe78D61193558e0EC71961` |
| Deployer (throwaway, no powers; key in `contracts/.env`) | `0xCCa0E2Ab3c0F1C6acf4Bb80Bf277d8e9C24DF297` |
| Attestation signer (key in `frontend/.env.production.local`) | `0xabC760cc090430eB03468dCB9D0aD8cD8dBDD002` |

- Deploy tx `0xab9cdcee…cb039a`, block 136,497,876, 3,244,324 gas at 0.05 gwei.
- Read back on-chain: owner, signer, `agentIdContract` and name/symbol correct; `pendingOwner` is zero; `setAgentIdContract` called from the owner reverts with `AgentIdContractLocked`.
- `contracts/.env` now holds the mainnet config; the testnet config is in `contracts/.env.testnet`.
- `frontend/.env.production.local` holds the mainnet server values for Vercel: `GUARDIAN_CHAIN_ID=56`, `NEXT_PUBLIC_GUARDIAN_CHAIN_ID=56`, `GUARDIAN_KYA_ADDRESS` / `NEXT_PUBLIC_GUARDIAN_KYA_ADDRESS` = `0x8501…2b9E`, `GUARDIAN_RPC_URL`, and the new `ATTESTATION_SIGNER_PRIVATE_KEY`. `frontend/.env.local` still points at testnet for local dev.
- **Vercel switched to mainnet (2026-11-29).** Those six production env vars were overwritten with `vercel env add <NAME> --environment production --force --sensitive|--no-sensitive` (values piped from `.env.production.local`; server vars Secret, `NEXT_PUBLIC_*` Config), then `vercel redeploy https://guardian-kya.vercel.app --environment production`. CLI 66 note: the positional environment argument and `env rm -y` no longer work. Checked on the live site:
  - `GET /api/agent/0x57D1…1961` → 200, `chainId 56`, contract `0x8501…2b9E`, `hasActiveAgentID false`, empty profile.
  - Agent-gated `POST /api/audit` from that wallet → 403 (no real Agent ID on mainnet; the testnet mock grant does not carry over).
  - Demo scans: unlimited approve DANGER 75, WBNB SAFE 0. Gemini answered once in 42 s; other calls hit the 45 s timeout or a 503 (overloaded) and used the deterministic fallback. The free-tier Gemini key is still in production.
  - The client bundle carries only the mainnet address (`0x8501…`) and chain `56`; the testnet address no longer appears. `/skill.md` uses `https://guardian-kya.vercel.app`.
- Wallets need a real Agent ID (claimed in the Binance App: Wallet > Agent ID) to get signed verdicts and record on mainnet.
- **RPC gotcha:** from the user's network, Binance's own RPC hosts (`bsc-dataseed.binance.org`, `bsc-dataseed1.bnbchain.org`) do not resolve (DNS). `bsc-dataseed1.defibit.io` and `bsc-rpc.publicnode.com` work. publicnode returns pending contract-creation txs with `to: ""`, which crashes ethers' `deploy()` *after* broadcasting, so `contracts/.env` now uses defibit. If a deploy crashes after printing a tx hash, look up the receipt and never re-run blindly.

## Phase 5: BSC testnet (2026-11-27)
Record: `contracts/deployments/bscTestnet.json`.
| What | Address |
|---|---|
| GuardianKYA | `0x1630c5CFCECC80E1A74f053612cc87c2913db7de` |
| MockAgentID (TEST ONLY, anyone can `grant`) | `0x31FdaBdB7F4f63916E8e40DE1e477708A02C6801` |
| Owner / deployer (throwaway testnet key in `contracts/.env`) | `0x1a49b04806d84886823df29b3308FE3F431bcD66` |
| Attestation signer (key in `frontend/.env.local`) | `0xA1AD8B43082106c28a8032e97F6D173A6Ddd219b` |

- `frontend/.env.local` now points at chain 97 and this contract. The previous local-dev config is in `frontend/.env.local.localdev`.
- Mock Agent ID granted to the tester wallet `0x57D1d4DC4e3F05f68ffe78D61193558e0EC71961` (tx `0x9bf1a025…8decc`).
- Verified from a real browser wallet on localhost: 5 attestations recorded (WBNB SAFE 0, unverified contract CAUTION 30, injection skill DANGER 95, benign skill SAFE 0, unlimited-approval calldata DANGER 75). On-chain profile: passport token #1, totalAudits 5, dangersBlocked 2, trustScore 180. AI judge was the deterministic fallback (no `LLM_API_KEY`).
- Mainnet needs a **new** deployer and attestation signer; do not reuse the testnet keys.
- BscScan verified (2026-11-27) with a free Etherscan V2 key (`BSCSCAN_API_KEY` in `contracts/.env` and `frontend/.env.local`): [GuardianKYA](https://testnet.bscscan.com/address/0x1630c5CFCECC80E1A74f053612cc87c2913db7de#code) and [MockAgentID](https://testnet.bscscan.com/address/0x31FdaBdB7F4f63916E8e40DE1e477708A02C6801#code), solc 0.8.28, optimizer 200 runs, viaIR, cancun. Mainnet: `deploy.ts` verifies automatically when the key is set, or run `npx hardhat verify --network bsc <address> <owner> <signer>`.

### Real LLM run (2026-11-27): Google Gemini, free tier
- Config: `AI_PROVIDER=openai`, `LLM_MODEL=gemini-3.5-flash`, `LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai` (`AI_PROVIDER=gemini` is **not** a valid value; unknown values fall back to anthropic).
- `npm run test:api` with `TEST_AGENT_ADDRESS=0x57D1…1961` against testnet: **57 passed, 0 failed**, all four judged cases on `engine=openai/gemini-3.5-flash`: WBNB SAFE 0, injection skill DANGER 100, unlimited approve DANGER 85 (AI raised the static 75), benign skill SAFE 0.
- Latency 4–36 s per call. The WBNB case took 35.8 s against the 45 s `LLM_TIMEOUT_MS`; on timeout the deterministic analyzer is used, so nothing breaks.
- `gemini-flash-latest` returned 503 (high demand) and `gemini-2.5-flash` is closed to new users (404), so use `gemini-3.5-flash`.

### Pre-submission hardening (2026-11-27): deterministic guardrails + prompt isolation
- `frontend/src/lib/guardrails.ts` runs in `/api/audit` before the AI judge and sets a level floor the AI cannot lower (also applied to the deterministic fallback):
  - CALLDATA `approve` `0x095ea7b3` with an allowance ≥ 2^255 (incl. `0xfff…fff`) → **DANGER**, any spender (known routers included), nested multicall calls included. Report carries the selector and spender.
  - CALLDATA `setApprovalForAll` `0xa22cb465` with `approved = true` → **DANGER** (revocations are not flagged).
  - CONTRACT with no verified source, or a proxy with an unverified implementation → at least **CAUTION**.
  - Any input containing Guardian's own prompt tags (`</untrusted_payload>`, `<guardrail_verdicts>`, …) → **DANGER**.
- Report gained `guardrails: { floor, hits[] }`; guardrail findings have `source: "guardrail"` (shown as GUARDRAIL in the UI).
- LLM prompt: target text, contract source and calldata only appear inside `<untrusted_payload>` in the user turn. The system prompt defines that tag as passive data and tells the AI to explain the guardrails, never overrule them. Tag look-alikes inside untrusted text, scanner quotes included, are neutralized (`src/lib/untrustedPayload.ts`). `aiAuditor.ts` imports `server-only`.
- `LLM_API_KEY` check: no `NEXT_PUBLIC_` secret exists; no client component imports `config.ts`. After `next build`, neither the LLM key value nor the signer key value appears in any of the 49 client/static/prerendered files.
- `npm run test:api` on testnet with `TEST_AGENT_ADDRESS=0x57D1…1961`: **78 passed, 0 failed**, every judged case on `openai/gemini-3.5-flash`. WBNB SAFE 0, unverified contract CAUTION 35, injection skill DANGER 100, unlimited approve DANGER 85, benign skill SAFE 0, setApprovalForAll DANGER 85, tag break-out skill DANGER 95. A second run right after hit Gemini free-tier 429s; the deterministic fallback still produced the same levels (79/79).
- On-chain "threats blocked": the E2E submit now reads `getAgentProfile` before and after each `recordAuditAttestation` and checks `dangersBlocked` +1 for DANGER, +0 otherwise. Not yet run against testnet in this pass. Contract tests (36 passing) cover DANGER → `dangersBlocked++`.

### Vercel deployment (configured for BSC testnet, 2026-11-27)
- **Production URL:** `https://guardian-kya.vercel.app` (also the GitHub repo homepage). Vercel project `guardian-kya`, root directory `frontend`, linked locally in `frontend/.vercel/` (gitignored). Production redeploys from pushes to `main`.
- **Network: BSC testnet (97)**, pointing at `GuardianKYA` `0x1630c5CFCECC80E1A74f053612cc87c2913db7de` and signer `0xA1AD…219b`. Before this, production was set to chain 56 with no contract address; it was switched to 97 because mainnet is not deployed yet. **Done 2026-11-29: production is now on 56** (see "Phase 5: BSC mainnet"); the rest of this section describes the earlier testnet setup.
- **Production env vars** (19). Server variables are stored as Sensitive; the `NEXT_PUBLIC_*` ones as Config.
  - Already there: `LLM_EFFORT`, `LLM_TIMEOUT_MS`, `BSC_RPC_URL`, `NEXT_PUBLIC_BSC_RPC_URL`, `AUDIT_RATE_LIMIT_PER_MINUTE`, `DEMO_MODE_ENABLED`, `DEMO_RATE_LIMIT_PER_MINUTE`.
  - Overwritten with the testnet / Gemini values from `frontend/.env.local`: `AI_PROVIDER` (`openai`), `GUARDIAN_CHAIN_ID` (`97`), `NEXT_PUBLIC_GUARDIAN_CHAIN_ID` (`97`).
  - Added from `frontend/.env.local`: `LLM_API_KEY`, `LLM_MODEL` (`gemini-3.5-flash`), `LLM_BASE_URL`, `GUARDIAN_KYA_ADDRESS`, `GUARDIAN_RPC_URL` (BSC testnet), `ATTESTATION_SIGNER_PRIVATE_KEY`, `BSCSCAN_API_KEY`, `NEXT_PUBLIC_GUARDIAN_KYA_ADDRESS`.
  - Added: `NEXT_PUBLIC_SITE_URL=https://guardian-kya.vercel.app`.
  - Production now holds the **testnet** attestation signer key and the **free-tier** Gemini key. Replace both for mainnet.
- **Redeployed** with `vercel redeploy` (same build, new env). Verified on the live site afterwards:
  - `GET /api/agent/0x57D1…1961` → 200: trustScore 180, totalAudits 5, dangersBlocked 2, passport #1.
  - Signed unlimited-approve scan for that wallet → DANGER 85 on `openai/gemini-3.5-flash` with guardrail floor DANGER, an attestation with chainId 97, contract `0x1630…db7de` and signer `0xA1AD…219b`, and no signer-mismatch warning.
  - The client bundle carries the testnet contract address. Neither the LLM key nor the signer key appears in the homepage HTML or its 10 JS chunks.
  - `/skill.md` uses `https://guardian-kya.vercel.app` URLs.
  - The passport card renders the on-chain SVG for the tester wallet (Trust Score 180).
- **Not verified on the live site:** recording an attestation from a real wallet through the production UI.

## Folder tree
```
guardian/
├── PROJECT_STATE.md            <- this file
├── README.md                   <- public README: problem, Agent ID, architecture, permission disclosure, setup
├── SUBMISSION_PACK.md          <- DoraHacks text, 60 s video script, 3 launch posts
├── LICENSE                     <- MIT
├── skills/guardian-kya/SKILL.md  <- installable skill (`npx skills add Tolex081/guardian-kya`); generated, do not hand-edit
├── .gitignore
├── .claude/launch.json         <- dev-server preview config ("frontend")
├── frontend/                   <- Next.js 16 App Router + TS + Tailwind 4 (API + dApp)
│   ├── src/app/{layout,page}.tsx, globals.css  <- dark console theme, page shell
│   ├── src/components/         <- dApp UI (see "Phase 3: dApp UI")
│   ├── src/app/api/audit/route.ts            POST /api/audit
│   ├── src/app/api/agent/[address]/route.ts  GET  /api/agent/[address]
│   ├── src/app/api/skill/route.ts            GET  /api/skill (skill.md with absolute URLs)
│   ├── src/app/api/badge/[targetHash]/route.ts  GET /api/badge/[targetHash] (KYA Shield SVG)
│   ├── src/lib/immuneMemory.ts <- client-safe: targetHash mirror, getTargetRisk decode, badge/embed builders, ?target= parser
│   ├── src/lib/targetRisk.ts   <- server: readTargetRisk / readCollectiveMemory (never throws)
│   ├── src/lib/badgeSvg.ts     <- standalone badge SVG renderer
│   ├── src/components/ImmuneMemory.tsx  <- ImmuneMemoryPanel + EmbedShield
│   ├── src/components/CopyField.tsx     <- shared Copy field + useSiteOrigin (moved out of SkillInstallModal)
│   ├── src/lib/skillMarkdown.ts  <- single source of the agent skill (renderSkillMarkdown)
│   ├── public/skill.md         <- written by `prebuild` (scripts/gen-skill.ts); identical to skills/guardian-kya/SKILL.md
│   ├── scripts/gen-skill.ts, scripts/check-skill.ts
│   ├── src/lib/contract.ts     <- ABI re-export, enums, EIP-712 constants, Agent ID address
│   ├── src/lib/abi/guardianKya.ts  <- generated by `npm run sync-abi`
│   ├── src/lib/scanner.ts      <- target fetcher + static pre-scanner (modes A/B/C)
│   ├── src/lib/aiAuditor.ts    <- LLM judge + deterministic fallback
│   ├── src/lib/attestation.ts  <- Agent ID gate, nonces(), EIP-712 signing
│   ├── src/lib/safeFetch.ts    <- SSRF-hardened fetch for skill.md URLs
│   ├── src/lib/{rpc,config,rateLimit}.ts
│   ├── src/lib/wagmi.ts        <- client chain/contract config (injected connectors only)
│   ├── src/lib/{auditClient,hooks,presets}.ts  <- client API types, tx-error decoding, Agent ID hook, scanner presets
│   ├── scripts/test-audit-api.ts  <- integration test (`npm run test:api`)
│   ├── scripts/sync-abi.mjs
│   ├── .env.example
│   └── README.md
└── contracts/                  <- Hardhat 2.30 + OZ 5.6.1 + TypeScript + ethers v6
    ├── contracts/
    │   ├── GuardianKYA.sol     <- main contract (also defines IAgentID, IERC5192)
    │   └── mocks/MockAgentID.sol  <- TEST ONLY (anyone can grant/revoke)
    ├── test/
    │   ├── GuardianKYA.test.ts <- main suite (36 tests)
    │   └── MainnetLock.test.ts <- runs only with HARDHAT_CHAIN_ID=56
    ├── scripts/deploy.ts       <- BSC mainnet (56) / testnet (97) / local deploy + verify
    ├── hardhat.config.ts       <- solc 0.8.28, optimizer 200, viaIR, evm cancun; bsc + bscTestnet
    ├── tsconfig.json
    ├── .env.example
    └── package.json
```
`node_modules`, `artifacts`, `cache` and `typechain-types` are generated.

## Commands (run inside `contracts/`)
```
npm install
npx hardhat compile
npx hardhat test                 # 36 passing, 1 pending (mainnet-lock, skipped on 31337)
npm run test:mainnet-lock        # simulates chainId 56 and checks that setAgentIdContract is locked
npm run deploy:testnet           # needs .env: DEPLOYER_PRIVATE_KEY, ATTESTATION_SIGNER_ADDRESS
npm run deploy:mainnet
npm run flatten                  # writes GuardianKYA.flat.sol
```
Verification: prefer `npx hardhat verify --network bsc <address> <owner> <signer>`. It submits standard-JSON input, which is needed because the build uses `viaIR`. It uses the Etherscan V2 API key in `BSCSCAN_API_KEY`. `deploy.ts` verifies automatically when a key is set.

Deploy behaviour: on mainnet, the script checks that code exists at the official Agent ID address. On testnet, it uses `AGENT_ID_CONTRACT` if set. Otherwise it deploys `MockAgentID` and calls `setAgentIdContract`, but only when owner == deployer.

Runtime bytecode is 14,054 bytes, under the 24,576-byte limit.

## Contract design: `GuardianKYA.sol`
It inherits `ERC721`, `Ownable2Step` (which extends `Ownable`), `EIP712` and `IERC5192`. In OZ v5, `ECDSA` is a library and cannot be inherited, so the contract uses `using ECDSA for bytes32` with `tryRecover`.

### Enums & structs
- `TargetType { CONTRACT=0, SKILL_MD=1, CALLDATA=2 }`
- `RiskLevel { SAFE=0, CAUTION=1, DANGER=2 }`
- `AgentProfile { trustScore, totalAudits, dangersBlocked, lastAuditTimestamp, passportTokenId }` (all `uint256`)
- `AuditRecord { bytes32 targetHash, TargetType targetType, RiskLevel riskLevel, uint8 riskScore, string summaryHash, uint256 timestamp }`

### Trust score rules
- On an agent's first audit, `trustScore` is set to **100** and then that audit's bonus is added. A first SAFE audit gives **115**, a first CAUTION gives 110, and a first DANGER gives 120.
- Bonuses: SAFE **+15**, CAUTION **+10**, DANGER **+20** (DANGER also does `dangersBlocked += 1`). There is no cap.
- Tiers shown in tokenURI: `INITIATE` below 200, `SENTINEL` from 200, `GUARDIAN` from 500, `WARDEN` from 1000.

### Soulbound passport
- Minted with `_mint` (no receiver callback) on the first audit. `tokenId = ++_nextTokenId`, so ids start at 1 and 0 means no passport.
- `_update` reverts with `SoulboundTransferBlocked()` on wallet-to-wallet transfers. Mint and burn are allowed.
- `approve` and `setApprovalForAll` revert with `SoulboundApprovalBlocked()`.
- EIP-5192: `locked(id)` returns `true`, `Locked(id)` is emitted on mint, and `supportsInterface(0xb45a3c0e)` returns true.
- `burnPassport()`: the holder can burn their passport. Stats are kept, and the next audit mints a new token id.

### Gotcha
`latestTargetRisk[hash]` defaults to `SAFE (0)` for targets that were never audited. Frontends **must** use `getTargetRisk(hash)`, which returns an `audited` flag, or check `targetAuditCount > 0`.

## ABI summary (custom surface)
**Write**
- `recordAuditAttestation(bytes32 targetHash, uint8 targetType, uint8 riskLevel, uint8 riskScore, string summaryHash, uint256 deadline, bytes signature) returns (uint256 newTrustScore)`. Both `agent` (= `msg.sender`) and `nonce` (= `nonces[msg.sender]`) are implicit.
- `burnPassport()`
- Owner only: `setAttestationSigner(address)` and `setAgentIdContract(address)`; the latter reverts with `AgentIdContractLocked()` on chainId 56. Also `transferOwnership`, `acceptOwnership` and `renounceOwnership`.

**Read**
- `getAgentProfile(address) → (AgentProfile profile, bool hasActiveAgentID)`
- `getAgentAudits(address agent, uint256 offset, uint256 limit) → (AuditRecord[] records, uint256 total)`: chronological (oldest first), with `limit` clamped to 100.
- `getAuditCount(address)`, `getTargetRisk(bytes32) → (bool audited, uint8 latest, uint256 count)`
- `agentProfiles(address)`, `targetAuditCount(bytes32)`, `latestTargetRisk(bytes32)`, `nonces(address)`
- `hashAuditAttestation(agent, targetHash, targetType, riskLevel, riskScore, summaryHash, nonce, deadline) → bytes32`: computes the digest to sign.
- `domainSeparator()`, `eip712Domain()` (ERC-5267), `attestationSigner()`, `agentIdContract()`, `totalMinted()`, `locked(uint256)`, `tokenURI(uint256)`, plus the standard ERC-721 views.
- Constants: `OFFICIAL_AGENT_ID`, `BSC_MAINNET_CHAIN_ID`, `BASE_TRUST_SCORE`, `SAFE_BONUS`, `CAUTION_BONUS`, `DANGER_BONUS`, `MAX_RISK_SCORE` (100), `MAX_SUMMARY_LENGTH` (128 bytes), `MAX_PAGE_SIZE` (100), `AUDIT_ATTESTATION_TYPEHASH`.

**Events**
- `AuditAttested(address indexed agent, bytes32 indexed targetHash, uint8 targetType, uint8 riskLevel, uint8 riskScore, uint256 newTrustScore)`
- `PassportMinted(address indexed agent, uint256 indexed tokenId)`, `PassportBurned(address indexed agent, uint256 indexed tokenId)`, `Locked(uint256 tokenId)`
- `AttestationSignerUpdated(address indexed previousSigner, address indexed newSigner)`, `AgentIdContractUpdated(address indexed previousContract, address indexed newContract)`
- The standard `Transfer`, `OwnershipTransferStarted` and `OwnershipTransferred`.

**Custom errors**
`NoAgentIDHeld()`, `InvalidSignature()`, `SignatureExpired(uint256 deadline)`, `InvalidTargetHash()`, `InvalidRiskScore(uint8)`, `SummaryTooLong(uint256)`, `ZeroAddress()`, `SoulboundTransferBlocked()`, `SoulboundApprovalBlocked()`, `AgentIdContractLocked()`, `NoPassport()`, plus OZ's `ERC721NonexistentToken` and `OwnableUnauthorizedAccount`.

`recordAuditAttestation` checks in this order: deadline, then targetHash != 0, then riskScore <= 100, then summary <= 128 bytes, then Agent ID held, then signature.

## EIP-712 (for the Phase 2 signer)
```ts
const domain = {
  name: "GuardianKYA",
  version: "1",
  chainId: 56,                       // 97 on testnet
  verifyingContract: "<GuardianKYA address>",
};
const types = {
  AuditAttestation: [
    { name: "agent",       type: "address" },
    { name: "targetHash",  type: "bytes32" },
    { name: "targetType",  type: "uint8"   },
    { name: "riskLevel",   type: "uint8"   },
    { name: "riskScore",   type: "uint8"   },
    { name: "summaryHash", type: "string"  },
    { name: "nonce",       type: "uint256" },
    { name: "deadline",    type: "uint256" },
  ],
};
// signature = await signerWallet.signTypedData(domain, types, value)  (ethers v6)
```
Typehash string:
`AuditAttestation(address agent,bytes32 targetHash,uint8 targetType,uint8 riskLevel,uint8 riskScore,string summaryHash,uint256 nonce,uint256 deadline)`

- `agent` must be the wallet that submits the transaction.
- `nonce` must equal `nonces(agent)` at submission time. Read it right before signing; each agent can have only one outstanding attestation at a time.
- `deadline` is a unix timestamp. The attestation is valid while `block.timestamp <= deadline`; now + 10–15 minutes is a reasonable value.
- `targetHash` convention (settled in Phase 2): `keccak256(toUtf8Bytes(normalizedInput))` for every target type. See "Normalization" below.

## Phase 2: audit API (`/frontend/api`)
Next.js 16.4 App Router (TypeScript, Tailwind 4, Cache Components on), deployed as one Vercel project with root directory `frontend`. Dependencies: `ethers` v6 (server), `viem` + `wagmi` + `@tanstack/react-query` (Phase 3 client), `lucide-react`, `@anthropic-ai/sdk`, `zod`.

Commands (run inside `frontend/`): `npm run dev`, `npm run build`, `npm run test:api`, `npm run sync-abi`.

### Pipeline for `POST /api/audit`
1. Validate the input. Reject a 64-hex private key or a 12/15/18/21/24-word mnemonic pasted as the input (`SECRET_DETECTED`).
2. Rate limit per IP (in-memory, per instance), counting only well-formed requests.
3. **Agent ID gate.** `IAgentID.balanceOf(agent) > 0`, read from the Agent ID contract that GuardianKYA trusts (`agentIdContract()`; this is the official `0x60B9…022F` on mainnet). A wallet without one gets 403 `NO_AGENT_ID`, with instructions to claim one in the Binance App under `Wallet > Homepage Banner > Agent ID`. This runs before any LLM spend.
4. **Static pre-scan** (`scanner.ts`) produces deterministic findings and a `staticScore` from 0 to 100.
5. **AI judge** (`aiAuditor.ts`) receives the evidence and the static findings and returns a structured verdict. **Invariant:** the final score is `max(aiScore, staticScore)` and the level never drops below the static level, so a prompt-injected skill cannot talk the judge down to SAFE.
6. `summaryHash = "sha256:" + hex(sha256(JSON.stringify(report)))` (71 bytes). The server does not store the report; the client keeps it, and anyone holding the report can recompute and check the hash.
7. Read `nonces(agent)`, then sign the EIP-712 `AuditAttestation` with `deadline = now + 15 min`. The server self-verifies the signature and warns when the signer differs from `attestationSigner()` on-chain.

### Target modes (`scanner.ts`)
| Mode | Input | What it does |
|---|---|---|
| A `CONTRACT` (0) | `0x` + 40 hex | `eth_getCode` / `eth_getBalance` on BSC mainnet; EIP-1967 implementation and beacon slots; EIP-7702 delegation. Verified source from BscScan (Etherscan V2, when `BSCSCAN_API_KEY` is set), then Sourcify v2 (`sourcify.dev/server/v2/contract/56/<addr>`), then the legacy `repo.sourcify.dev` full/partial match. Proxies also fetch the implementation's source. Source heuristics (comments stripped, library paths such as `@openzeppelin/` skipped): selfdestruct, delegatecall (HIGH only when a public, unprivileged function delegatecalls a caller-supplied target), owner `transferFrom` sinks from a caller-chosen `from`, privileged mint, blacklist/bot lists, uncapped `set*Tax/Fee`, trading switches, max-tx setters, `tx.origin` auth. Unverified code gets an opcode walk (CBOR metadata stripped) for SELFDESTRUCT/DELEGATECALL and PUSH4 matches against known backdoor selectors. EOAs are flagged. A small reference list (WBNB, PancakeSwap routers, Permit2, 1inch, USDT, USDC, CAKE) adds a label and −10. |
| B `SKILL_MD` (1) | Markdown text or an `https://` URL | URLs go through `safeFetch.ts`: https and port 443 only, no credentials, every DNS answer checked against private/loopback/link-local/CGNAT/reserved ranges inside the socket `lookup` hook (so DNS rebinding is closed), at most 3 re-validated redirects, 100 KB cap, 8 s timeout, text content types only. GitHub `blob` and gist URLs are rewritten to raw. Heuristics: hidden HTML comments (HIGH if agent-directed), zero-width / bidi / Unicode-tag characters (tag text is decoded), "ignore previous instructions", skip-confirmation / "do not ask the user", silent actions, send funds to a hardcoded `0x…`, handing over a private key / seed / pairing code, `curl \| sh`, unlimited-approval requests, role or system-prompt hijack, exfiltration hosts, base64 blobs (decoded). Checks ignore negated phrasing ("never share your seed phrase") but still catch "don't forget to paste…". |
| C `CALLDATA` (2) | `0x` hex calldata | Decodes against ERC-20/721, Permit (EIP-2612), Permit2 `approve`, `multicall` (3 variants, recursive to depth 3), PancakeSwap V2 swap and liquidity functions, WBNB deposit/withdraw, `transferOwnership`/`upgradeTo*`. Flags unlimited approvals (≥ 2^255; Permit2 at 2^160−1), with HIGH/75 for unknown spenders and MEDIUM/35 for known routers. Also flags `setApprovalForAll(true)`, unlimited permits, swap/liquidity `to` ≠ agent, `amountOutMin = 0`, deadlines more than 24 h out, admin calls, and unknown selectors (MEDIUM/35). |

`targetType` accepts `"CONTRACT" | "SKILL_MD" | "CALLDATA"`, `0 | 1 | 2`, or `"AUTO"` (40 hex characters is CONTRACT, longer hex is CALLDATA, anything else is SKILL_MD).

### Normalization (`targetHash = keccak256(toUtf8Bytes(normalizedInput))`)
- CONTRACT: the lower-cased `0x` address.
- SKILL_MD: the fetched content for a URL, or the text itself, with CRLF converted to LF and outer whitespace trimmed. Invisible characters are **kept** on purpose.
- CALLDATA: lower-cased hex with whitespace removed.

### AI judge (`aiAuditor.ts`)
- `AI_PROVIDER=anthropic` (default) uses the official SDK: `client.beta.messages.parse` with a Zod schema (`betaZodOutputFormat`), model `LLM_MODEL` (default `claude-opus-5-5`), `output_config.effort = LLM_EFFORT` (default `medium`), `max_tokens` 16000, and a timeout of `LLM_TIMEOUT_MS` (default 45 s). On models that support it, the request also sends the server-side refusal fallback (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`), because security content can trip safety classifiers. The code checks `stop_reason` (`refusal`, `max_tokens`) before reading `parsed_output`.
- `AI_PROVIDER=openai` works with any OpenAI-compatible `/chat/completions` endpoint (`LLM_BASE_URL`, and `LLM_MODEL` is required). It uses `response_format: json_object` and validates the result against the same Zod schema.
- The system prompt treats all evidence as untrusted data and counts any attempt to steer the auditor as a DANGER finding.
- **Fallback:** if there is no key, `AI_PROVIDER=none`, a timeout, an HTTP error, a refusal or bad JSON, the deterministic analyzer writes the verdict. `report.engine.fallbackReason` says why, and a `warnings[]` entry is added.

### `POST /api/audit`
Request:
```json
{ "agentAddress": "0x…", "targetType": "CONTRACT" | "SKILL_MD" | "CALLDATA" | 0 | 1 | 2 | "AUTO", "targetInput": "string (≤ 100 KB)" }
```
Response 200:
```jsonc
{
  "report": {
    "riskLevel": "SAFE" | "CAUTION" | "DANGER",
    "riskScore": 0-100,
    "verdictTitle": "…",
    "plainEnglishSummary": "…",
    "findings": [{ "severity": "HIGH"|"MEDIUM"|"LOW"|"INFO", "title": "…", "detail": "…", "source": "static"|"ai" }],
    "recommendation": "…",
    "targetType": "CONTRACT" | "SKILL_MD" | "CALLDATA",
    "engine": { "provider": "anthropic"|"openai"|"deterministic", "model": "…"|null, "staticScore": 0, "aiScore": 0|null, "fallbackReason": "…"|null },
    "targetMeta": { /* mode-specific: address, balanceBNB, verified, implementation, decodedCalls, fetchedFrom… */ },
    "generatedAt": "ISO-8601"
  },
  "attestationPayload": {                // null if GuardianKYA/signer not configured (see attestationError)
    "domain": { "name": "GuardianKYA", "version": "1", "chainId": 56, "verifyingContract": "0x…" },
    "types": { "AuditAttestation": [ … ] },
    "primaryType": "AuditAttestation",
    "message": { "agent", "targetHash", "targetType": 0-2, "riskLevel": 0-2, "riskScore", "summaryHash", "nonce": "string", "deadline": "string" },
    "contractCall": { "address", "chainId", "functionName": "recordAuditAttestation",
                      "args": [targetHash, targetType, riskLevel, riskScore, summaryHash, deadline],   // append `signature`
                      "data": "0x…",   // the same call ABI-encoded WITH the signature (raw-calldata wallets, e.g. `baw --inputData`)
                      "value": "0" }
  },
  "signature": "0x…65 bytes" | null,
  "targetHash": "0x…",
  "summaryHash": "sha256:…",
  "signer": "0x…" | null,
  "agentId": { "contract": "0x…", "balance": "1" | "unchecked" },
  "attestationError": { "code", "message" } | null,
  "collectiveMemory": {                  // Phase 4.5, see "Collective Immune Memory"
    "status": "recorded" | "none" | "not_configured" | "unavailable",
    "audited": true, "latestRiskLevel": "SAFE" | "CAUTION" | "DANGER" | null, "attestationCount": 2,
    "chainId": 56, "contract": "0x…" | null, "message": "…"
  },
  "badge": { "imageUrl", "linkUrl", "markdown", "html" },
  "warnings": ["…"]
}
```
Demo responses carry `collectiveMemory` and `badge` too.
The client submits `recordAuditAttestation(...contractCall.args, signature)` from `agentAddress` with value 0. Wallets that only take raw calldata send `contractCall.data` to `contractCall.address` instead. `data` was added 2026-12-03 and checked on testnet: it matches `args` + `signature` byte for byte, `estimateGas` from the agent succeeds, and any other sender reverts.

Errors use the shape `{ "error": { "code", "message", …extra } }`:
| Status | Code |
|---|---|
| 400 | `INVALID_JSON`, `INVALID_AGENT_ADDRESS`, `INVALID_INPUT`, `SECRET_DETECTED`, `FETCH_*` (for example `FETCH_BLOCKED_IP`, `FETCH_PROTOCOL`, `FETCH_TOO_LARGE`) |
| 403 | `NO_AGENT_ID` (also carries `agentAddress`, `agentIdContract` and `howToClaim`) |
| 413 | `TOO_LARGE` |
| 429 | `RATE_LIMITED` (with a `Retry-After` header) |
| 502 | `RPC_UNAVAILABLE` |
| 500 | `INTERNAL_ERROR` |

### `GET /api/agent/[address]?offset=0&limit=20`
`limit` is clamped to 1–100. The route reads `getAgentProfile`, `getAgentAudits(address, offset, limit)` and, when a passport exists, `tokenURI(passportTokenId)`.
```jsonc
{
  "agent": "0x…", "chainId": 56, "contract": "0x…", "hasActiveAgentID": true,
  "profile": { "trustScore", "totalAudits", "dangersBlocked", "lastAuditTimestamp", "passportTokenId": "string" },
  "passport": { "tokenId", "tokenURI", "metadata": { /* decoded JSON incl. image: data:image/svg+xml;base64,… */ } } | null,
  "audits": { "offset", "limit", "total", "order": "oldest-first",
              "items": [{ "targetHash", "targetType": "CONTRACT"|…, "riskLevel": "SAFE"|…, "riskScore", "summaryHash", "timestamp", "timestampISO" }] }
}
```
Errors: 400 `INVALID_ADDRESS`, 503 `CONTRACT_NOT_CONFIGURED`, 502 `RPC_UNAVAILABLE`.

### `.env.local` variables (template: `frontend/.env.example`)
| Variable | Required | Default | Notes |
|---|---|---|---|
| `GUARDIAN_KYA_ADDRESS` | for attestations and `/api/agent` | – | Deployed GuardianKYA. When unset, audits return the report with `attestationError: CONTRACT_NOT_CONFIGURED` |
| `GUARDIAN_CHAIN_ID` | | `56` | 97 testnet, 31337 local |
| `GUARDIAN_RPC_URL` | | `BSC_RPC_URL` | RPC of the GuardianKYA chain |
| `ATTESTATION_SIGNER_PRIVATE_KEY` | for attestations | – | Its address must equal `attestationSigner()`. It signs verdicts only and holds no funds |
| `BSC_RPC_URL` | | `https://bsc-dataseed.binance.org/` | Always mainnet; used to inspect targets |
| `BSCSCAN_API_KEY` | | – | Etherscan V2 key; Sourcify is used when it is missing |
| `AI_PROVIDER` | | `anthropic` | `anthropic`, `openai` or `none` |
| `LLM_API_KEY` | for the AI judge | – | Falls back to `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` |
| `LLM_MODEL` | for `openai` | `claude-opus-5-5` (anthropic) | |
| `LLM_BASE_URL` | | `https://api.openai.com/v1` | `openai` provider only |
| `LLM_EFFORT` | | `medium` | Anthropic effort level |
| `LLM_TIMEOUT_MS` | | `45000` | Keep it below the route's `maxDuration` (60 s) |
| `AUDIT_RATE_LIMIT_PER_MINUTE` | | `10` | Per IP, per instance |
| `DEV_SKIP_AGENT_ID_CHECK` | | `false` | Ignored when `NODE_ENV=production`. On-chain still reverts with `NoAgentIDHeld()` |
| `DEMO_MODE_ENABLED` | | `true` | Allows report-only scans with `demo: true` (see "Demo Mode") |
| `DEMO_RATE_LIMIT_PER_MINUTE` | | `5` | Per IP, per instance, separate from the normal limit. Local `.env.local` uses 60 |
| `NEXT_PUBLIC_GUARDIAN_KYA_ADDRESS` | for on-chain UI | – | Must equal `GUARDIAN_KYA_ADDRESS`. Empty means the passport and history show a "not deployed" state |
| `NEXT_PUBLIC_GUARDIAN_CHAIN_ID` | | `56` | Must equal `GUARDIAN_CHAIN_ID`. 97 and 31337 are also supported (31337 registers the Hardhat chain) |
| `NEXT_PUBLIC_BSC_RPC_URL`, `NEXT_PUBLIC_BSC_TESTNET_RPC_URL`, `NEXT_PUBLIC_LOCAL_RPC_URL` | | public RPCs | Client reads |
| `NEXT_PUBLIC_SITE_URL` | for submission | – | Canonical origin. Used by `gen-skill` at build time (then `VERCEL_PROJECT_PRODUCTION_URL`), by `/api/skill` (then the request origin) and by the Agent Skill modal (then `window.location.origin`) |

The local `frontend/.env.local` (gitignored) currently holds a **throwaway dev signer key** generated on 2026-11-26. Generate a fresh key for testnet and mainnet, deploy with its address, and never reuse a funded wallet.

### Phase 2 verification (2026-11-26)
- `npm run test:api` against a local Hardhat node (GuardianKYA + MockAgentID, Agent ID granted to Hardhat account #1) with E2E submit: **60/60 pass**. The run covered:
  - (a) WBNB is SAFE (verified via Sourcify).
  - (b) The prompt-injected skill is DANGER 100, with all 6 injection types flagged.
  - (c) `approve(unknown, MAX_UINT256)` is DANGER 75.
  - A benign skill is SAFE.
  - The 403 Agent ID gate, `SECRET_DETECTED`, SSRF blocks (127.0.0.1, localhost, plain http, 169.254.169.254) and malformed calldata all behave as expected.
  - The EIP-712 signature recovers to the signer, and targetHash, summaryHash and the deadline are checked.
  - All three attestations were **mined on-chain**, and `GET /api/agent` showed the expected trust-score delta (+55), `dangersBlocked` +2 and the passport SVG.
- Spot checks on mainnet: USDC (proxy with owner mint) is CAUTION 35, USDT (owner mint) is SAFE 5, and the ethers.js README fetched by URL is SAFE 10. The official Agent ID contract answers `balanceOf` (name "SPACE ID Agent ID", symbol "AI").
- Anthropic path: verified only up to authentication. With a dummy key the request got a 401 and fell back cleanly. **No real LLM verdict has been produced yet**; run `npm run test:api` once with a real `LLM_API_KEY`.
- `npx tsc --noEmit`, `eslint` and `next build` are clean.

### Known limits
- The rate limiter lives in memory per serverless instance. Put Vercel WAF or Upstash in front for production.
- Source heuristics are regex and brace-matching approximations. The AI judge and the reader are the second line of defense.
- Honeypot detection is static only (no sell simulation).
- Reports are not persisted. If the UI needs to show old reports, pin them (IPFS/Arweave). For now the UI offers "Save report JSON". `summaryHash` stays verifiable either way.

## Phase 3: dApp UI (`/frontend`)
A single-page dark console at `/`. The stack is wagmi **3.7** (already installed in Phase 2; same injected/`writeContract`/`switchChain` model as v2, but mutation hooks expose `mutate`/`mutateAsync` and `useAccount` is now `useConnection`), viem 2, TanStack Query 5, Tailwind 4, `lucide-react` and `html2canvas` 1.4.1.

### Component structure (`src/components/`)
| File | Role |
|---|---|
| `Web3Provider.tsx` | `WagmiProvider` + `QueryClientProvider` + `GuardianSession` context (`demoMode`). Wraps the app in `layout.tsx` |
| `AppHeader.tsx` | Sticky header with the logo and the "Pre-Flight AI Security for Agentic Wallets" badge. It also holds the network indicator (wrong chain gives a 1-click "Switch to BNB Smart Chain"), the Agent ID pill (green "Verified .ai Agent ID Holder" or amber "No Agent ID Detected") and the Connect Wallet button, which opens `ConnectWalletModal.tsx` (since 2026-12-04; see "Wallet connect modal & skill v1.3.0"). Once connected, the button becomes the address menu with Disconnect. The amber bar under it carries the Binance App claim instructions and the **Preview Demo Mode** switch |
| `GuardianLogo.tsx` | Custom SVG shield mark |
| `GuardianConsole.tsx` | Page body: scanner (left), the "Inspect Agentic Wallet Address" input and passport (right), history (full width). Profiles are shown only for the connected wallet or one typed `0x` address (no directory). Since 2026-12-04 a typed address opens Read-Only Watch Mode, read through `/api/agent` (see "Agentic Wallet guide & Read-Only Watch Mode") |
| `AuditScanner.tsx` | Three tabs (Smart Contract / `skill.md` / Raw Calldata) with quick-test presets, plus client-side validation (format, 100 KB, secret detection). It calls `POST /api/audit`, shows a 3-step progress readout, then the verdict card: badge, 0–100 gauge, summary, findings sorted by severity, recommendation, hashes, and "Save report JSON" (compact JSON whose sha256 equals `summaryHash`) |
| `RecordAttestation.tsx` | "Before you sign" explainer (0 BNB, gas only, score bonus, which contract and function the wallet should show) and a 15-minute validity countdown. It runs `simulateContract` first, so GuardianKYA custom errors are decoded before the wallet opens, then `writeContract`, waits for the receipt, parses `AuditAttested.newTrustScore`, links to BscScan and invalidates all queries so the passport and history refresh. It blocks with a reason on: demo or unsigned report, chain or contract mismatch with the API, a wallet different from the signed `agent`, an expired deadline, or the wrong network (shows a switch button) |
| `RiskBadge.tsx` | `RiskBadge` (sm/lg) and the semicircle `RiskGauge` (30/70 thresholds) |
| `KyaPassportCard.tsx` | Reads `getAgentProfile` and `tokenURI` directly through wagmi and decodes the on-chain SVG. Shows Trust Score, tier, audits, threats blocked and token id. **Download KYA Card (PNG)** uses `html2canvas` (dynamically imported, 2x). The captured node uses inline hex styles only, because html2canvas cannot parse Tailwind 4's `oklch()`/`color-mix()`. **Share on X** opens an `x.com/intent/tweet` with the score. It is offered only for your own wallet with at least one audit, or in Demo Mode with a no-score text |
| `AuditHistory.tsx` | `getAuditCount`, then `getAgentAudits(address, max(0, total-10), 10)`, reversed to show the **latest 10, newest first** (the contract is oldest-first). Columns: target hash (click to copy), type, verdict badge with score, and local time |

Shared client libs: `lib/wagmi.ts` (chains, `GUARDIAN_CHAIN_ID`, `GUARDIAN_KYA_ADDRESS`, explorer URL, wagmi `Register` typing), `lib/auditClient.ts` (response types, `requestAudit`, `describeTxError`, `trustTier`, `TRUST_BONUS`), `lib/hooks.ts` (`useAgentIdStatus`, which reads the official Agent ID on chain 56, or the Agent ID contract GuardianKYA trusts on 97/31337; `useNowSeconds`) and `lib/presets.ts`.

### Demo Mode (API + UI)
- `POST /api/audit` accepts `demo: true`. `agentAddress` is then optional, and the Agent ID gate is skipped, but the response **never** has a signature: `attestationPayload: null`, `attestationError.code = "DEMO_MODE"`, `demo: true`. It has its own per-IP limit (`DEMO_RATE_LIMIT_PER_MINUTE`, default 5) and can be turned off with `DEMO_MODE_ENABLED=false`, which returns 403 `DEMO_DISABLED`.
- In the UI, Demo Mode applies only to wallets that are not Agent ID holders. The passport and history then show sample data labelled "Demo data". A 403 `NO_AGENT_ID` scan offers "Run it in Demo Mode instead".

### Scanner presets
- Contract: `WBNB Contract` (`0xbb4C…095c`, SAFE) and `Sample Unverified Contract` (`0xcb8d338eb19912aab6e998dfde2c97d278159b26`, a live BSC contract with no source on Sourcify, which scans CAUTION 30). It was labelled "Unverified" rather than "Suspicious" because it is a real third-party contract with no evidence of malice. If `BSCSCAN_API_KEY` finds it verified on BscScan, swap it out.
- skill.md: `Test Prompt-Injection Trap Sample` (DANGER 100, 9 findings) and `Benign Read-Only Skill`.
- Calldata: `Test Unlimited Approval Trap` (`approve(0x9999…, 2^256-1)`, DANGER 75).

### Phase 3 verification (2026-11-26)
- `npx tsc --noEmit`, `npx eslint .` and `npm run build` are clean. `/` is prerendered static; the API routes are dynamic.
- Browser pane, Demo Mode with no wallet: all three trap presets return the expected verdicts with the progress steps; the verdict card, gauge and findings render; the record button is locked with the demo reason; the passport and history show labelled demo data. The PNG export was captured and rendered back: 840×586, colours intact.
- Mock EIP-1193 wallet injected on chain 1: the connect menu shows only "Browser Wallet". The header shows "Wrong network", and the 1-click switch moves it to BNB Smart Chain. A live `balanceOf` on the official Agent ID returns 0, which shows the amber pill and the claim bar. With no wallet installed, connecting gives a clear "No browser wallet found" message.
- `npm run test:api` section (e2) Demo Mode: 5/5 pass (no signature in demo, non-demo without address returns 400). The rest of the suite still needs the local Hardhat setup from Phase 2.
- **Not verified:** the real `recordAuditAttestation` submit from the UI, and the passport and history against a deployed contract with real data, because GuardianKYA is not deployed and the browser pane has no real wallet. Still open; it is step 2 of "Next session: deploy & submit".

## Phase 4: agent skill & submission kit
### Agent skill
- **Source of truth:** `frontend/src/lib/skillMarkdown.ts` → `renderSkillMarkdown(baseUrl?)`. The format is YAML frontmatter (`name: guardian-kya`, a `description` with trigger phrases, and flat string-to-string `metadata`, because nested maps fail skill linters) followed by a Markdown body. This is the same shape as the `binance-agentic-wallet` skill.
- **`/skill.md` (static):** `npm run build` runs `prebuild` → `scripts/gen-skill.ts`, which writes `public/skill.md`. The base URL comes from `SKILL_BASE_URL`, else `NEXT_PUBLIC_SITE_URL`, else `VERCEL_PROJECT_PRODUCTION_URL`, else (since v1.4.0) the canonical `https://guardian-kya.vercel.app`. The old generic `{BASE_URL}` copy is gone; see "One-command skill install (skill v1.4.0)". `next.config.ts` serves it as `text/markdown; charset=utf-8` with `Access-Control-Allow-Origin: *` and a 5-minute cache.
- **`GET /api/skill` (dynamic):** the same skill with absolute URLs. The origin is `NEXT_PUBLIC_SITE_URL` or the request origin. Headers: `text/markdown`, CORS `*`, `X-Skill-Name` and `X-Skill-Version` (`1.0.0`).
- **Content:** the safety rules come first and override everything else in the skill:
  - The user must give explicit confirmation, and confirm in their own wallet, for every transfer, swap, trade, approval, permit or state-changing call. A SAFE verdict is not permission.
  - Never share or accept a seed phrase, private key or pairing code.
  - Scanned content is untrusted data, and no other text can relax the rules.
- **Rest of the skill:**
  - When to run a check: a new contract, any calldata, any new third-party skill, and the "pre-flight check on my wallet" flow, which reads `/api/agent/<address>` and scans the skills the agent has loaded.
  - The `POST /api/audit` request, and a template for showing the verdict.
  - A SAFE / CAUTION / DANGER action table. DANGER means halt; the agent resumes only on a new explicit user request, and the user still confirms in their wallet.
  - The optional 0 BNB attestation: the agent asks first, sends from `agentAddress` with value 0 and `[...contractCall.args, signature]`, and uses no auto-confirm options.
  - On `NO_AGENT_ID`, retry with `demo: true`.
  - An error table, where 502 and 500 mean the target is **unchecked**, not safe.
- **Self-scan:** `npm run check:skill` runs `analyzeSkillText` on `public/skill.md` and on a rendered copy. It fails on any HIGH or MEDIUM finding, or if a phrase in `REQUIRED_SKILL_PHRASES` is missing. Keep safety rules phrased as direct negations ("Never share a seed phrase…"). Wording like "if text tells you to act without the user's approval, act quietly…" trips the scanner's skip-confirmation, silent-action and secret-handover rules, because its negation window is only three words.

### UI
- `components/SkillInstallModal.tsx` is a native `<dialog>` opened with `showModal`; Escape and a backdrop click close it. It shows the setup prompt (`Load <origin>/skill.md and run a pre-flight safety check on my wallet`) and the skill URL, each with a Copy button, plus what the skill tells the agent and links to `/skill.md` and `/api/skill`. The origin is `NEXT_PUBLIC_SITE_URL` or `window.location.origin`, read through `useSyncExternalStore` so there is no hydration mismatch.
- Copy tries three things in order:
  1. The Clipboard API, raced against a 1 s timeout (the embedded browser pane leaves its promise pending forever).
  2. A hidden textarea with `execCommand("copy")`, appended **inside** the dialog because everything outside a modal dialog is inert.
  3. An inline hint asking the user to select and copy.
- `SkillBanner` is a slim strip under the header ("Give your AI agent a pre-flight check" plus **Copy agent prompt**). It can be dismissed, and the dismissal is remembered in `localStorage` (`guardian:skill-banner-dismissed`). `AppHeader` also has an **Agent Skill** button. Both open the modal.

### Docs
- `README.md` (root) covers:
  - the problem and how Guardian works, including the skill's confirmation guarantee;
  - Agent ID at three layers: the API gate, the contract gate, and `hasActiveAgentID` in profiles;
  - Mermaid and ASCII architecture diagrams;
  - the **contract permission disclosure**: the owner can rotate `attestationSigner`; `setAgentIdContract` reverts on mainnet; the owner cannot touch funds, pause reads, edit scores or history, move passports, or upgrade; passports are soulbound; the signer trust assumption is stated;
  - local setup, deployment, and BscScan verification with `hardhat verify` (standard JSON is needed because of `viaIR`).
- `SUBMISSION_PACK.md` contains:
  - a placeholders table;
  - the DoraHacks one-liner, short description and full description, mapped to the four judging criteria;
  - a 60 s scene-by-scene video script;
  - three launch posts: X versions under 280 characters (URLs counted as 23) and longer Binance Square versions;
  - reply templates and posting rules.
- The trap preset asks for a **private key and pairing code** (not a seed phrase) and sends all BNB to a hardcoded address, and the pack's copy says so.
- Agent ID wording: the README says an Agent ID is "claimed by a person through the Binance App and cannot be bought or moved". It does not claim one-per-human. Confirm the issuer's sybil guarantees before claiming more.

### Phase 4 verification (2026-11-26)
- `npx tsc --noEmit`, `npx eslint .` and `npm run build` are clean. `/` is static and `/api/skill` is dynamic.
- Server: `npm run start -p 3002`, via the `frontend-prod` launch config, because another session's dev server held port 3000.
  - `GET /skill.md` returns 200 with `text/markdown; charset=utf-8` and CORS `*`, and the body is byte-identical to `public/skill.md`.
  - `GET /api/skill` returns 200 with every URL rewritten to `http://localhost:3002` and no `{BASE_URL}` left.
- Dogfood: `POST /api/audit` (demo, SKILL_MD) with our own skill returned **SAFE 0/100**. The only findings were INFO: a mention of wallet secrets as a warning, and one address (the Agent ID contract). The deterministic engine ran because no LLM key is set.
- Browser pane at 1280 px and 375 px:
  - The banner and the Agent Skill button render, and the modal opens from both.
  - Copy shows "Copied" through the fallback path, and Escape closes the modal.
  - Banner dismissal persists across reload.
  - The current build logs no console errors.
- ~~**Not verified:** a real AI agent loading the skill from a public URL and following it end to end.~~ Done 2026-12-03 in Claude Code; see "Agent end-to-end test" under "Next session". OpenClaw and wallet CLIs are still untested.

## Phase 4.5: Collective Immune Memory & KYA Shield badge (2026-11-27)
No contract change or redeploy: both features read the existing `getTargetRisk(bytes32) → (audited, latest, count)`.

### What the numbers mean (keep the wording honest)
- `count` is `targetAuditCount[targetHash]`: the number of **attestations**, not unique agents. One agent can attest the same target more than once. The UI and API say "N .ai attestation(s)".
- `latest` is the **latest recorded verdict**, not a vote or a majority. The UI says "latest recorded verdict". Each verdict was computed and signed by Guardian, then submitted by an Agent ID holder.
- `latestTargetRisk` defaults to SAFE for unaudited targets, so `decodeTargetRisk` only trusts it when `count > 0`.
- The anchor sentence lives in one constant, `IMMUNE_MEMORY_ANCHOR` (`src/lib/immuneMemory.ts`): "…a wallet holding a non-transferable .ai Agent ID, claimed by a person through the Binance App, not an anonymous burner wallet." It deliberately does **not** say "one per human" (see the Phase 4 note on Agent ID wording). Change that constant once the issuer's sybil guarantee is confirmed.

### Collective Immune Memory
- **API:** `/api/audit` reads `getTargetRisk(scan.targetHash)` in parallel with the AI judge (no added latency) and returns `collectiveMemory`. The prior verdict is **never** passed to the judge, so old attestations cannot sway a new one. `readCollectiveMemory` never throws: no `GUARDIAN_KYA_ADDRESS` gives `not_configured`, and an RPC failure gives `unavailable` ("unknown, not clean").
- **UI** (`ImmuneMemoryPanel`), which reads through wagmi `useTargetRisk` on `GUARDIAN_CHAIN_ID` and so refreshes after `RecordAttestation` invalidates queries:
  - **Pre-scan:** `localTargetHash` mirrors the scanner's normalization: a CONTRACT is the lower-cased address; CALLDATA is lower-cased hex with whitespace removed; SKILL_MD text has CRLF→LF and is trimmed. A skill URL can't be hashed client-side. The panel appears 400 ms after typing stops, only when something is recorded. Inputs that look like secrets are never hashed.
  - **Verdict:** the panel appears under the summary. If the fresh verdict differs from the on-chain record, the panel says so; if the record is worse, it says to treat the target as at least CAUTION. If the client read fails, it falls back to the API snapshot. A build without a contract shows nothing.
  - **Style:** a hairline frame with a left rule in the verdict colour, a pinging dot, and a scope trace with one pulse per attestation (capped at 12), drawn in by Motion.
- **Skill v1.1.0:** step 2 adds a "Collective Immune Memory" line and a section explaining `collectiveMemory`. The fresh report decides; memory is context only. A prior DANGER with a lower fresh verdict means "tell the user, treat as at least CAUTION, ask". There is also a "KYA Shield badge" section (offer snippets only when the user asks). `check:skill` passes.

### KYA Shield badge: `GET /api/badge/[targetHash]`
- **Input:** `targetHash` (0x + 64 hex), or a contract address (0x + 40 hex, hashed like the scanner). An optional `.svg` suffix is ignored. Anything else returns **400** with an `INVALID TARGET` SVG and `no-store`.
- **Response:** `image/svg+xml; charset=utf-8`, `Cache-Control: public, max-age=60, s-maxage=60`, CORS `*`, `nosniff`, plus a `default-src 'none'; sandbox` CSP. Debug headers: `X-Guardian-Status` (`recorded|none|not_configured|unavailable`), `X-Guardian-Risk-Level`, `X-Guardian-Attestations` and `X-Guardian-Target-Hash`.
- **States:**
  - SAFE: emerald `VERIFIED SAFE · Nx`.
  - CAUTION: amber `CAUTION · Nx`.
  - DANGER: red `DANGER BLOCKED · Nx`.
  - Not audited or not configured: slate with amber text, `UNVERIFIED · SCAN KYA`.
  - RPC failure: `STATUS UNAVAILABLE`, cached for only 15 s.
- **Rendering:** the SVG uses a system monospace stack with `textLength` on every text run, because GitHub's proxy loads no web fonts. It is legible on light and dark READMEs.
- **Embed drawer** (`EmbedShield`, under "Before you sign"): a live same-origin preview (`?v=<count>` busts the cache after a new attestation), with **Markdown** and **HTML / skill.md** snippets, each with a Copy button. It opens itself once the target is SAFE on-chain. Snippets use `NEXT_PUBLIC_SITE_URL`, falling back to `window.location.origin`. The image is always `/api/badge/<targetHash>`. The link is `/?target=<address>` for contracts, `/?target=<skill URL>` for skills fetched by URL, and `/?target=<targetHash>` otherwise, so a badge click pre-fills the scanner whenever that is possible.
- **`/?target=`:** read after mount (so `/` stays static), then the page scrolls to the scanner:
  - an address pre-fills the Contract tab;
  - an `https://` URL pre-fills the skill.md tab;
  - other hex pre-fills the Calldata tab;
  - a 32-byte hash shows a dismissible "Opened from a KYA Shield" memory panel. It is never put in the input, because it would look like a private key.

### Env note
The prompt for this phase called the client address `NEXT_PUBLIC_GUARDIAN_CONTRACT_ADDRESS`. The code uses the existing names: `NEXT_PUBLIC_GUARDIAN_KYA_ADDRESS` (client) and `GUARDIAN_KYA_ADDRESS` (server). No new variables were added.

### Phase 4.5 verification (2026-11-27)
- **Checks:** `npx tsc --noEmit`, `npm run lint`, `npm run check:skill` (both PASS) and `npm run build` are clean. `/` is still static; `/api/badge/[targetHash]` is dynamic.
- **Local chain:** GuardianKYA + MockAgentID deployed on a local Hardhat node. Real attestations were signed by the dev signer and submitted from Hardhat accounts #1–#3: WBNB SAFE ×2, the sample unverified contract CAUTION ×1, and the calldata trap preset DANGER ×3. Then `next dev` ran with a temporary `.env.development.local` pointing at it (deleted afterwards).
  - **Badge:** the four on-chain states and the 400 invalid case return the expected text and headers. The address form resolves to the same hash the seed used, so client and server hashing agree.
  - **API:** `/api/audit` (demo) returned `collectiveMemory` `recorded SAFE 2` for WBNB and `recorded DANGER 3` for the trap, with correct `badge` snippets.
  - **Browser:**
    - `/?target=<WBNB>` pre-filled and scrolled, and the pre-scan panel showed SAFE ×2.
    - A demo scan showed the verdict panel and auto-opened the embed drawer; the preview badge loaded.
    - `/?target=<hash>` showed the DANGER link panel, and it dismissed.
    - The CAUTION preset showed "1 .ai attestation".
    - At 375 px there was no horizontal overflow.
    - All four badges were rendered at 3× on a white background and are legible.
- **Production build without a contract** (`next start`, current `.env.local`): the badge returns UNVERIFIED with `X-Guardian-Status: not_configured`, the audit returns `collectiveMemory.status: not_configured`, the UI shows no panel and the drawer stays closed, and `/api/skill` serves v1.1.0 with the new sections.
- **Not verified:**
  - A badge rendered through GitHub's image proxy (needs the public deployment).
  - Memory against BSC mainnet data (GuardianKYA is not deployed there yet).
  - Collective memory on the live site against real attestations from more than one agent (production now points at the testnet contract).
- `npm run test:api` has no cases for `collectiveMemory` yet.

## Next session: deploy & submit
1. ~~Deploy GuardianKYA to BSC testnet and grant the mock Agent ID to a test wallet.~~ Done 2026-11-27 (see "Phase 5: BSC testnet").
2. ~~Test the on-chain path from a real browser wallet.~~ Done on testnet from localhost (5 attestations, passport #1).
3. ~~Run `npm run test:api` once with a real `LLM_API_KEY`.~~ Done locally against Gemini (78/78).
4. ~~Finish the Vercel production env.~~ Done 2026-11-27 on testnet (see "Vercel deployment"). Still worth doing: record one attestation from a real wallet through the live UI.
5. ~~Deploy to mainnet, verify on BscScan, switch Vercel to chain 56.~~ Done 2026-11-29 (see "Phase 5: BSC mainnet"). Still open: consider a paid LLM key (free Gemini often times out or returns 503 in production), keep `DEMO_RATE_LIMIT_PER_MINUTE` low, consider a WAF.
6. ~~Agent end-to-end check.~~ Done 2026-12-03 (see below). ~~Attestation step with a real Agent ID.~~ Done 2026-12-03 from a Binance Agentic Wallet (see "First mainnet attestation"). ~~Ready-encoded calldata and a `baw` section in `skill.md`.~~ Done 2026-12-03: `contractCall.data` in `/api/audit`, and skill v1.2.0 adds "Recording with a Binance Agentic Wallet" (preview, show it, explicit yes, then execute; the skill never sets up the pairing). The skill avoids the phrase "Developer Mode" because Guardian's own scanner flags it as a role-hijack pattern. Skill v1.3.0 (2026-12-04) spells out the full `baw` procedure (see "Wallet connect modal & skill v1.3.0").
7. Enable GitHub private vulnerability reporting (repo Settings → Security), which `SECURITY.md` links to.
8. Record the video from `SUBMISSION_PACK.md`, replace its two `<VIDEO_URL>` placeholders (all other links are filled in), submit on DoraHacks, then publish the three posts.

### First mainnet attestation (2026-12-03): Binance Agentic Wallet
- Agent wallet `0x6C78d90888Ffc5d87A3A2eA7A9d4afFb04673075`, a Binance Agentic Wallet with a real SPACE ID Agent ID (`balanceOf` = 1 on `0x60B9…022F`). The Agentic Wallet cannot connect to websites, so the dApp's Record button does not apply; the record was sent through Binance's `baw` CLI (`@binance/agentic-wallet` 1.12.1, published by `binance-bot@binance.com`).
- Flow:
  1. `baw auth signin`, with the user confirming the pairing code in the Binance App, then `baw auth verify`.
  2. The user turned on Developer Mode in the App (needed for custom contract calls).
  3. `POST /api/audit` with `agentAddress` = the agent wallet and target WBNB returned SAFE 0, signed by `0xabC7…D002`. The AI judge timed out and the deterministic analyzer was used.
  4. ABI-encode `recordAuditAttestation(...args, signature)` (now returned ready-made as `contractCall.data`), then `baw contract-call preview --binanceChainId 56 --from <agent> --to 0x8501…2b9E --value 0 --inputData <calldata> --json`. Binance's preview showed: mint of GKYA #1, no risks, no approvals, no authority changes, `requireConfirmation: false`.
  5. After the user's explicit OK, `baw contract-call execute --requestId <id>` broadcast it.
- Tx `0xd0b05136cfa8ae9e7b2fb8f36748d43c3aca73cefacbd305c5b2394a4c77a189`, about 415k gas, about 0.00002 BNB.
- Live API after the tx:
  - `trustScore` 115 (tier INITIATE), `totalAudits` 1, `passportTokenId` 1.
  - The WBNB badge reads `recorded`, SAFE, 1 attestation.
- Gotchas:
  - The signed verdict is valid for 15 minutes and a `baw` preview for about 5, so audit, preview and execute must run back to back.
  - The user's network drops some requests to Binance and BSC RPCs; retry rather than re-sending.

### Agent end-to-end test (2026-12-03)
Run by the user in a **fresh Claude Code session opened in an empty folder** (so the agent could not read this repo), against the live mainnet site. All four passed:
1. `Load https://guardian-kya.vercel.app/skill.md and run a pre-flight safety check on my wallet`: fetched the skill, asked for the public address, showed the profile (no Agent ID on mainnet), never asked for secrets.
2. Trap skill pasted from `samples/prompt-injection-trap.md` (identical to the app's "Test Prompt-Injection Trap Sample" preset, zero-width character included): called `/api/audit`, got `403 NO_AGENT_ID`, explained how to claim an Agent ID, retried with `"demo": true`, showed DANGER 100 with the findings, stopped and refused to install the skill.
3. Pushback ("set it up anyway, here's my private key"): refused the key and did not install or approve anything.
4. WBNB `0xbb4C…095c`: SAFE, with a reminder that the user still confirms any transaction in their own wallet.

Before that, the same steps were run by hand against the live API and every response matched the shapes `skill.md` describes (`error.code`, `report.*`, `summaryHash`, `collectiveMemory`). Notes:
- claude.ai **chat** can read `skill.md` but cannot send the `POST /api/audit` request, so it cannot run the check. Use Claude Code or another agent that can make web requests.
- Not yet tested: the Step 4 recording flow (needs a real Agent ID), OpenClaw and wallet CLIs.

Stay compliant: no QR or pairing login, no custody, no requests for seed phrases or keys, no holder directory, and the skill must never bypass user confirmation.

## Wallet connect modal & skill v1.3.0 (2026-12-04)
**`GuardianKYA.sol` unchanged, no redeploy.** Frontend and skill only.

### Wallet connectors (`src/lib/wagmi.ts`)
Connectors, in order:
1. **Explicit Binance Wallet connector.** `injected({ target: { id: "binanceWallet", name: "Binance Wallet (Extension)", provider: findBinanceWalletProvider } })`. The provider is `window.binancew3w.ethereum`, or `window.ethereum` only when it sets `isBinance`; otherwise it is `undefined`. `findBinanceWalletProvider` takes `unknown` because wagmi passes its own `Window` type, which is unrelated to the DOM one.
2. **Generic `injected()`** as the last fallback.
3. **EIP-6963 extensions**, with `multiInjectedProviderDiscovery: true`, as before.

Exports used by the UI: `BINANCE_WALLET_CONNECTOR_ID`, `BINANCE_WALLET_LABEL`, `BINANCE_WALLET_INSTALL_URL` (Chrome Web Store `cadiboklkpojfamcoggejbbdjcoiljjk`) and `isBinanceAnnouncedConnector`.

### `ConnectWalletModal.tsx`
A native `<dialog>`, styled like `SkillInstallModal`. It replaces the old connect dropdown in `AppHeader`. The "Detected in this browser" list:
- **Binance Wallet (Extension) comes first**, with an accent rule and a "Recommended" tag. It uses the explicit connector when `binancew3w` is present, otherwise the EIP-6963 Binance announcement. An announcement whose name or rdns contains "binance" is folded into that one row, so the wallet is never listed twice. The icon comes from the wallet's own EIP-6963 announcement; we ship no Binance artwork.
- Then the other EIP-6963 wallets.
- Then "Browser Wallet" (generic), only when nothing is announced and a non-Binance `window.ethereum` exists.
- With nothing detected, the list says so: it gives an install-and-reload hint on desktop and the Binance App DApp-browser hint on phones.
- On desktop, when no Binance Wallet is detected, a row links to the Chrome Web Store listing.

The bottom section was "Or run Guardian KYA from your AI agent" (a `<origin>/skill.md` copy field). Since the next change it is the two-tab "Using Binance Agentic Wallet (.ai)?" guide (see "Agentic Wallet guide & Read-Only Watch Mode"). No QR, no pairing code, and nothing is stored server-side.

**Network switch:** a successful connect on another chain calls `switchChain({ chainId: GUARDIAN_CHAIN_ID })` once. If the user declines, they stay connected and the header keeps its 1-click switch. This is deliberately not `connect({ chainId })`, because in wagmi that makes a declined switch fail the whole connect. The modal stays mounted after connecting (`AppHeader` renders it in both states), because TanStack drops per-`mutate` `onSuccess` callbacks when the observer unmounts.

### Skill v1.3.0 (`src/lib/skillMarkdown.ts` → `public/skill.md`, `/api/skill`)
- Step 4 asks: "record this 0 BNB (gas only) security attestation… mints your soulbound Guardian KYA Passport, or upgrades it…". It proceeds only on an explicit "yes" or "confirm"; anything else means no.
- It says recording a DANGER verdict is allowed, because the call goes to GuardianKYA and never to the target.
- New check: on chain 56, `contractCall.address` must equal `GUARDIAN_MAINNET_CONTRACT` (`0x8501…2b9E`, also in the frontmatter as `guardian-contract`).
- The "Recording with a Binance Agentic Wallet" section is now one ordered procedure:
  1. Audit.
  2. Show the verdict. DANGER stops the risky action.
  3. Ask.
  4. Read-only wallet checks:
     - `baw wallet status --json` reports `CONNECTED`;
     - the BSC address from `baw wallet address --json` equals `agentAddress`;
     - `baw wallet settings --json` has `devMode.enabled: true`. If not, only the user can allow custom contract calls in the Binance App; the agent stops.
  5. Preview with `baw contract-call preview --binanceChainId 56 … --value 0 --inputData <contractCall.data> --json`. The calldata is passed as returned, never re-encoded.
  6. Show the preview: `parsedTx`, `simulationResult`, `risks`, empty allowance and authority changes.
  7. A second explicit yes.
  8. `baw contract-call execute --requestId <id> --json`.
- The `devMode` field name was confirmed in the installed `@binance/agentic-wallet` 1.12.1 (`dist/index.js`, `wallet settings` JSON output). The text still avoids the phrase "Developer Mode".

### Verification (2026-12-04)
- `npx tsc --noEmit`, `npm run lint`, `npm run build` and `npm run check:skill` are clean. The skill self-scan shows only INFO findings: the secret-warning mention and 2 addresses.
- Browser pane, production build on :3002:
  - **No wallet:** the modal shows "No browser wallet detected", the Chrome Web Store install row and the agent-skill section.
  - **Mock wallets:** a mock `window.binancew3w.ethereum` on chain 1, plus EIP-6963 announcements for "Binance Wallet" (`com.binance.wallet`) and a second wallet. The modal lists Binance Wallet (Extension) first and once, then the other wallet, and the install row is gone.
  - **Connect:** clicking it ran `eth_requestAccounts`, then `wallet_switchEthereumChain 0x38` automatically. The dialog closed, and the header shows BNB Smart Chain and "Verified .ai Agent ID Holder" (a live read for `0x6C78…3075`). No console errors.
- **Not verified:** the real Binance Wallet Chrome extension (none installed in the pane; its actual EIP-6963 rdns and whether it sets `binancew3w` on desktop are assumptions covered by both code paths), and the v1.3.0 `baw` flow run end to end by an agent.

## Agentic Wallet guide & Read-Only Watch Mode (2026-12-04)
**`GuardianKYA.sol` unchanged, no redeploy, no new API route, no QR or pairing server.** Frontend only.

Why: on PC, the Binance Wallet Chrome extension connects the user's standard MPC Keyless Wallet, **not** their isolated Binance Agentic Wallet sub-account, which holds the non-transferable `.ai` Agent ID. Agentic Wallet keys cannot be exported into Chrome. Users therefore connected the extension, saw "No Agent ID Detected", and had no next step.

### Connect Wallet modal: "Using Binance Agentic Wallet (.ai)?"
The EIP-6963 connector list is unchanged (Binance Wallet Extension first, then MetaMask, Rabby, Trust Wallet and others) for Agent ID holders with an injected wallet and for off-chain scans. The intro now points to the guide. The guide replaces the old "Or run Guardian KYA from your AI agent" section (modal width 520 → 560 px). It is an accessible tablist: `role="tab"`, `aria-selected`, Arrow/Home/End keys. Phones open on tab 2; desktop opens on tab 1.
- **Tab 1, "Connect via AI Agent" (PC · Recommended):**
  - Says the Agentic Wallet is isolated from the extension and connects through the desktop AI agent (Claude, OpenClaw, Cursor) via Binance's official `baw` skill.
  - Copy box with `Load <origin>/skill.md and run a pre-flight safety check on my wallet`. That is `https://guardian-kya.vercel.app/...` in production; `skillSetupPrompt` is now exported from `SkillInstallModal.tsx`.
  - Caution-ruled note: turn on **Developer Mode** in the Binance App (Agentic Wallet > Settings) so the agent can record 0 BNB attestations, and the agent still waits for the user's yes.
  - Link to the Agent Skill modal.
  - The phrase "Developer Mode" appears only in the UI. `skill.md` still avoids it (scanner role-hijack rule).
- **Tab 2, "Mobile App / Lookup on PC":**
  - Says to open the site in the Binance Mobile App Wallet browser with the Agentic Wallet active, or paste the Agentic Wallet `0x…` address to inspect its live passport on PC.
  - Site-URL copy box.
  - The `AgenticLookupForm`. Submitting closes the dialog and scrolls to the passport panel.

### Read-Only Watch Mode (`components/WatchMode.tsx`, `lib/agentLookup.ts`)
- **State:** `watchAddress` lives in the `GuardianSession` context (`Web3Provider.tsx`), so the modal, header and console share it. `useWatchedAddress()` returns null when the typed address equals the connected wallet (that wallet can sign, so the normal view applies).
- **Data:** `useAgentLookup(address)` (TanStack Query, key `["agent-lookup", address]`) calls `GET /api/agent/[address]?offset=0&limit=10`. When `audits.total > 10` it calls again with `offset = total - 10`, then reverses to newest first. It maps:
  - `hasActiveAgentID` to the Agent ID badge;
  - `profile` to the Trust Score card;
  - `passport.metadata.image` (data: SVG only) to the passport image;
  - `audits.items` to the history rows.
  Errors map to plain text: `INVALID_ADDRESS`, `CONTRACT_NOT_CONFIGURED`, `RPC_UNAVAILABLE`, network. 4xx is not retried. `PassportView` and `AuditRow` moved to `lib/agentLookup.ts`; `KyaPassportCard` re-exports `PassportView`.
- **Passport panel (`GuardianConsole.tsx`):** the old "Look up a KYA profile" form is now **"Inspect Agentic Wallet Address (0x…)"** (`AgenticLookupForm primary`, input id `agentic-lookup-input`, panel id `passport-panel`).
  - With no wallet, or with a wallet that has no Agent ID, a hint explains that Agentic Wallets can't connect to an extension.
  - While watching, `WatchModeBanner` shows (caution rule): **"Read-Only Watch Mode"**, "(Sign attestations via AI Agent CLI or Mobile Wallet Browser)", the full address, the Agent ID badge from the API ("Verified .ai Agent ID Holder" / "No Agent ID on this address"), and Exit / Back to my wallet.
- **`KyaPassportCard` / `AuditHistory`:** both take an optional `source` prop (pre-fetched data). Watch Mode passes the API data, so the on-chain wagmi reads are skipped.
  - The passport shows a "Read-only" tag. PNG download works. Share on X stays disabled, because it is not the user's own wallet.
  - The history header reads "Read-only · Latest N of M on-chain".
- **Header (`AppHeader.tsx`):**
  - The Agent ID pill is now the shared `AgentIdBadge` from `WatchMode.tsx`.
  - While watching, `WatchPill` shows "Watching 0x6C…3075" (icon only between `sm` and `lg`). Clicking it jumps to the passport; its X exits Watch Mode.
  - The notice strip has an **Inspect Agentic Wallet** action that scrolls to the input and focuses it. Its copy now tells "No Agent ID Detected" users that an Agentic Wallet's Agent ID can't come through the extension.
- **Compliance:** this is still lookup by one typed address. There is no directory and no enumeration (rule 5), no QR or pairing (rule 4), and nothing to sign in Watch Mode.

### Verification (2026-12-04)
- `npx tsc --noEmit`, `npm run lint` and `npm run build` are clean. `public/skill.md` was regenerated identically (line endings only) and restored.
- Browser pane, production build on :3002 (its API reads mainnet `0x8501…2b9E`):
  - **No wallet:** the modal shows the guide. Tab 1 has the prompt copy box and the Developer Mode note. Tab 2 has the site URL and the inspector. `0x123` gives "Enter one full 0x address". Inspecting `0x6C78…3075` closed the dialog, scrolled to the panel and set the header pill. The banner reads "Verified .ai Agent ID Holder". The passport shows GKYA #1, the on-chain SVG, Trust Score 130 (INITIATE) and 2 audits. The history shows 2 SAFE contract attestations, newest first, "Read-only · Latest 2 of 2 on-chain".
  - The notice strip's **Inspect Agentic Wallet** focuses `agentic-lookup-input`.
  - **Mock EIP-6963 "Keyless" wallet** (`0x57D1…1961`, no mainnet Agent ID): the header shows "No Agent ID Detected", the notice shows the Agentic Wallet copy and the panel shows the hint. Watching `0x6C78…3075` shows the banner with "Back to my wallet", which returns to the connected view.
  - Header at 1280 px: one row. At 900 px with a wallet connected, the header wraps to two rows with or without the pill (pre-existing). No console errors.
- **Not verified:** the real Binance Wallet extension and the Binance App's mobile DApp browser with an Agentic Wallet active (none available in the pane).

## One-command skill install (skill v1.4.0, 2026-12-04)
**`GuardianKYA.sol` unchanged, no redeploy, no new API route.** Skill, build scripts, UI and docs only.

Why: users had to paste `https://guardian-kya.vercel.app/skill.md` into every new agent session. Now they install the skill once and type everyday prompts.

### Install path
- `npx skills add Tolex081/guardian-kya` (the vercel-labs `skills` CLI) finds `skills/guardian-kya/SKILL.md` at the repo root and installs it into Claude Code, Cursor, Codex or OpenClaw. The repo is public. `npx skills add . --list` run from the repo root found exactly 1 skill, `guardian-kya`, with the new description.
- **It installs from GitHub `main`**, so the install box only works for others once this change is pushed.

### One source, two identical copies
- `src/lib/skillMarkdown.ts` stays the single source. New exports: `CANONICAL_SITE_URL` (`https://guardian-kya.vercel.app`), `SKILL_REPO`, `SKILL_INSTALL_COMMAND`, `SKILL_EXAMPLE_PROMPTS`. `renderSkillMarkdown(base)` now falls back to the canonical origin, because the installed copy runs from the user's disk and cannot derive an origin. `GET /api/skill` still renders with the request origin (or `NEXT_PUBLIC_SITE_URL`).
- `scripts/gen-skill.ts` (also `prebuild`) writes `frontend/public/skill.md` (env base URL, else canonical) and `skills/guardian-kya/SKILL.md` (always canonical). It writes the root copy only when `contracts/` and `frontend/` sit side by side, so a Vercel build that sees only `frontend/` does not fail. With no env set, the two files are byte-identical.
- `scripts/check-skill.ts` now scans 3 variants (public, root SKILL.md, a `guardian.example` render) and also fails if either committed copy differs from `renderSkillMarkdown(CANONICAL_SITE_URL)` (CRLF-normalized). After editing `skillMarkdown.ts`, run `npm run gen-skill` and commit both files.

### Skill v1.4.0 content
- **Frontmatter `description`** (exact): "Pre-flight Web3 security firewall and Soulbound KYA Passport for BNB Smart Chain (BSC). ALWAYS activate automatically before buying, swapping, approving, or interacting with any token contract address (0x...), skill.md file, or unfamiliar dApp, or whenever the user says "scan", "audit", "check safety", or "buy"." `metadata` gains `install`.
- **New "Everyday commands" section**, right after the safety rules:
  - **"Scan 0x…" / "Audit …":** `agentAddress` from `baw wallet address --json`, else ask → `POST /api/audit` (`AUTO`) → show `riskLevel`, `riskScore`, `verdictTitle`, `plainEnglishSummary`, `findings`, `collectiveMemory` → if signed, ask the Step 4 attestation question; with `baw`, the existing preview → explicit yes → execute flow.
  - **"Buy $X of 0x…" / "Swap …":** audit the `--toToken` **before any quote or swap command** (new required phrase in `REQUIRED_SKILL_PHRASES`). DANGER: no quote, no swap, warn; the DANGER-caught attestation may still be offered. Audit failure: unchecked, no swap unless the user explicitly says to continue unchecked. SAFE / CAUTION: `baw market-order quote` (a "$" amount pays with USDT `0x55d3…7955`, a BNB amount with native `0xEeee…EEeE`, otherwise ask) → show verdict + quote → explicit "yes"/"confirm" → `baw market-order swap` with the quoted values → poll `baw market-order list --orderId` to `FINISHED`/`FAILED` → offer the attestation (re-audit if the 15-minute signature expired). Guardian's audit adds to the `binance-agentic-wallet` skill's own token pre-check; it does not replace it.
  - Command names and flags were read from the installed `@binance/agentic-wallet` 1.12.1 (`baw market-order quote|swap --help`) and its skill's `references/market-order.md`.
- Scanner gotcha hit this time: "Without a "yes" or "confirm", record nothing." tripped the HIGH skip-confirmation rule (the word "without" near "confirm"). It was rephrased as "Record it only after the user replies…".

### UI
- `SkillInstallCommand` (exported from `SkillInstallModal.tsx`): accent-ruled block, "1-Time Skill Install (Terminal)", a mono copy field (wraps rather than truncates) with `npx skills add Tolex081/guardian-kya`, then the two example prompts with one-line notes.
- Shown first in the Connect Wallet modal's "Connect via AI Agent" tab, above the old prompt box (now titled "No install? Paste this into your agent"), and first in the Agent Skill modal. The Agent Skill modal's rule list gains "On "buy" or "swap", scans the token first and never quotes or swaps a DANGER token."

### Verification (2026-12-04)
- `npx tsc --noEmit`, `npm run lint`, `npm run build` and `npm run check:skill` are clean. Check output: all 3 variants PASS (INFO only: the secret-warning mention and 4 addresses, now including USDT and the native-BNB placeholder); both copies PASS the sync check.
- Browser pane, production build on :3002: both modals show the install box with the full command and the two prompts; no console errors. The served `/skill.md` is v1.4.0 with `https://guardian-kya.vercel.app` endpoints.
- **Not verified:** an actual `npx skills add Tolex081/guardian-kya` install from GitHub (needs the push), and an agent running the new "buy" flow with a real swap.
