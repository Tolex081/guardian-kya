# Guardian KYA: frontend + API (`/frontend`)

Next.js 16 (App Router, TypeScript, Tailwind 4) app that holds the Phase 2 audit API and, in Phase 3, the dApp UI. It deploys to Vercel as a single project with the root directory set to `frontend`.

Full API reference, schemas and environment variables are in [`../PROJECT_STATE.md`](../PROJECT_STATE.md#phase-2-audit-api-frontendapi).

## Setup

```bash
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev                  # http://localhost:3000
```

Minimum `.env.local` for useful output:

| Variable | Why |
|---|---|
| `GUARDIAN_KYA_ADDRESS`, `GUARDIAN_CHAIN_ID` | Without them, `/api/audit` returns a report with no attestation and `/api/agent` returns 503 |
| `ATTESTATION_SIGNER_PRIVATE_KEY` | Must match `GuardianKYA.attestationSigner()` |
| `LLM_API_KEY` (+ `AI_PROVIDER`) | Without it, the deterministic analyzer writes the report |
| `BSCSCAN_API_KEY` | Optional. Sourcify is used when it is missing |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `npm run build` | Next.js dev server / production build |
| `npm run test:api` | Integration test against a running server (`BASE_URL`, default `http://localhost:3000`) |
| `npm run sync-abi` | Regenerates `src/lib/abi/guardianKya.ts` from `../contracts/artifacts` after `npx hardhat compile` |

## Local end-to-end test (Hardhat + MockAgentID)

This signs real attestations and submits them on a local chain:

```bash
# terminal 1
cd ../contracts && npx hardhat node

# terminal 2: deploy with your dev signer's ADDRESS
cd ../contracts
ATTESTATION_SIGNER_ADDRESS=<address of ATTESTATION_SIGNER_PRIVATE_KEY> npx hardhat run scripts/deploy.ts --network localhost
# then call MockAgentID.grant(<agent>) for the test agent (Hardhat account #1)

# .env.local
GUARDIAN_KYA_ADDRESS=<GuardianKYA from deploy output>
GUARDIAN_CHAIN_ID=31337
GUARDIAN_RPC_URL=http://127.0.0.1:8545

# terminal 3
npm run dev
TEST_AGENT_ADDRESS=<agent> E2E_RPC_URL=http://127.0.0.1:8545 E2E_AGENT_PRIVATE_KEY=<Hardhat account #1 key> npm run test:api
```

Audit targets (contracts) are always read from BNB Smart Chain mainnet (`BSC_RPC_URL`), even when GuardianKYA runs locally.

## Layout

```
src/
├── app/
│   ├── api/audit/route.ts            POST /api/audit
│   ├── api/agent/[address]/route.ts  GET  /api/agent/:address
│   ├── api/skill/route.ts            GET  /api/skill (agent skill, absolute URLs)
│   └── page.tsx                      dApp console
└── lib/
    ├── contract.ts      ABI re-export, enums, EIP-712 domain/types, Agent ID address
    ├── abi/guardianKya.ts  generated ABI (npm run sync-abi)
    ├── scanner.ts       target fetcher + deterministic static pre-scanner (modes A/B/C)
    ├── aiAuditor.ts     LLM judge (Anthropic / OpenAI-compatible) + deterministic fallback
    ├── attestation.ts   Agent ID gate, nonces(), EIP-712 signing
    ├── safeFetch.ts     SSRF-hardened https fetch for skill.md URLs
    ├── rpc.ts           ethers providers (BSC mainnet + GuardianKYA chain)
    ├── rateLimit.ts     per-IP in-memory limiter
    ├── config.ts        server env access
    └── wagmi.ts         wagmi config (injected wallets only) for Phase 3
scripts/
├── test-audit-api.ts
└── sync-abi.mjs
```
