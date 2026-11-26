# Guardian KYA — Project State (session handoff)

> **Guardian KYA ("Know Your Agent")**: an on-chain pre-flight risk auditor and soulbound KYA reputation protocol on BNB Smart Chain (chainId 56).
> Hackathon: Binance Wallet & BNB Chain Agent ID Hackathon. **Submission deadline 2026-12-09 08:00 UTC.**
> Last updated: 2026-11-26 (end of Phase 1).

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
| 2 | Off-chain analyzer + EIP-712 attestation signer service | Next |
| 3 | Frontend dApp (`/frontend`) | Placeholder |

Not done yet: no testnet/mainnet deployment, no BscScan verification, and no git repo initialised.

## Folder tree
```
guardian/
├── PROJECT_STATE.md            <- this file
├── .gitignore
├── frontend/
│   └── README.md               <- Phase 3 placeholder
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
- `targetHash` convention (to be settled in Phase 2): `keccak256(abi.encodePacked(address))` for CONTRACT, `keccak256(utf8 content)` for SKILL_MD, and `keccak256(calldata bytes)` for CALLDATA. It must not be zero.

## Phase 2: instructions for the next session
Goal: build the off-chain **Guardian analyzer + attestation signer** (suggested location `/backend`, Node/TypeScript).
1. API `POST /audit` `{ agent, targetType, target }` runs the risk analysis and returns `{ targetHash, targetType, riskLevel, riskScore, summaryHash, nonce, deadline, signature }`. The agent submits these with `recordAuditAttestation`.
2. Before signing, read `nonces(agent)` and `getAgentProfile(agent).hasActiveAgentID` from chain. Refuse to sign if the agent has no Agent ID, so users don't waste gas on a transaction that will revert.
3. Analyzers:
   - CONTRACT: fetch the bytecode or verified source from BscScan and flag drainer patterns: unlimited `transferFrom` sinks, `selfdestruct`/`delegatecall` to arbitrary addresses, owner-mintable/blacklist/fee-switch tokens, proxies with unverified implementations, and honeypot sell-blocks.
   - SKILL_MD: prompt-injection and exfiltration heuristics: hidden instructions, "ignore previous", requests for private keys or seed phrases, `curl | sh`, approval/permit requests, and base64 blobs.
   - CALLDATA: decode the selector and flag `approve`/`increaseAllowance`/`setApprovalForAll`/`permit`/`transferFrom` to unknown spenders, and nested multicalls.
   - Map score to level, for example 0–29 SAFE, 30–69 CAUTION, 70–100 DANGER.
4. Store the full report off-chain. Put a short reference of at most 128 bytes (`ipfs://…`, `ar://…` or `sha256:<hex>`) in `summaryHash`.
5. Keep the signer key in env or a KMS, never in the repo, and expose only its address. To rotate it, the owner calls `setAttestationSigner`.
6. Write integration tests that sign with the backend code and submit to a local Hardhat node using `MockAgentID`.
7. Stay compliant: no custody, no solicited approvals, no QR/pairing login, and no holder directory or bulk lookups. Lookups are only for the connected wallet or a pasted address.

Phase 3 (frontend): connect wallet → check Agent ID → submit target → call backend → submit `recordAuditAttestation` → render the `tokenURI` SVG passport and the `getAgentAudits` history.
