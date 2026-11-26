// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";

/**
 * @title IAgentID
 * @notice Minimal view of the SPACE ID Agent ID contract on BNB Smart Chain
 *         (`0x60b9262456de011f7d15a54cdd8c48baaa8b022f`). Agent IDs are non-transferable
 *         ERC-721 `.ai` identities issued one per KYC-verified human.
 */
interface IAgentID {
    function balanceOf(address owner) external view returns (uint256);
}

/**
 * @title IERC5192
 * @notice Minimal Soulbound NFT interface (EIP-5192). Interface id `0xb45a3c0e`.
 */
interface IERC5192 {
    /// @notice Emitted when the locking status of a token is set to locked.
    event Locked(uint256 tokenId);
    /// @notice Emitted when the locking status of a token is set to unlocked (never emitted here).
    event Unlocked(uint256 tokenId);

    /// @notice Returns the locking status of a Soulbound Token.
    function locked(uint256 tokenId) external view returns (bool);
}

/**
 * @title Guardian KYA ("Know Your Agent")
 * @author Guardian KYA
 * @notice On-chain pre-flight risk auditor & soulbound KYA reputation protocol.
 *
 *         An AI agent operator who holds a SPACE ID Agent ID submits a pre-flight security
 *         audit (of a contract, a SKILL.md file, or raw calldata) to the Guardian off-chain
 *         analyzer. The analyzer returns an EIP-712 attestation signed by `attestationSigner`.
 *         The operator records that attestation here, which:
 *           1. mints (once) a non-transferable "KYA Security Passport" NFT to the operator,
 *           2. updates the operator's public Trust Score and audit statistics,
 *           3. updates the public risk record of the scanned target.
 *
 *         USER GUARANTEES
 *         - Zero custody: this contract never receives, holds or moves BNB or tokens. No
 *           function is `payable`, and no token approvals are ever requested.
 *         - Zero fees: every user interaction is a gas-only state attestation.
 *         - No directory: there is no enumeration of holders; data can only be read for an
 *           address the caller already knows.
 *
 *         OWNER ROLE (fully disclosed — these are the ONLY privileged powers)
 *         - `setAttestationSigner(address)`: rotate the off-chain analyzer's signing key.
 *           A compromised/rotated key can only affect *future* attestations; it cannot move
 *           funds (there are none), transfer passports, or edit past audit records.
 *         - `setAgentIdContract(address)`: point the Agent ID check at a different contract.
 *           Intended ONLY for local Hardhat / testnet deployments; it is hard-disabled on BNB
 *           Smart Chain mainnet (`block.chainid == 56`), where the official SPACE ID Agent ID
 *           contract is immutable for all practical purposes.
 *         - Ownership is transferred via the two-step `Ownable2Step` flow
 *           (`transferOwnership` + `acceptOwnership`) and may be renounced, which permanently
 *           freezes the signer.
 *         The owner CANNOT: mint or burn passports, edit trust scores or audit history,
 *         transfer anyone's passport, pause the contract, or upgrade it (not a proxy).
 *
 * @dev Soulbound behaviour: `_update` allows mint (from == 0) and burn (to == 0) only.
 *      Approvals are disabled. Implements EIP-5192 (`locked` always returns true).
 *      `ECDSA` is an OpenZeppelin v5 library (not inheritable) and is attached via `using`.
 */
contract GuardianKYA is ERC721, Ownable2Step, EIP712, IERC5192 {
    using ECDSA for bytes32;
    using Strings for uint256;
    using Strings for address;

    // ─────────────────────────────────────────────────────────────────────────
    // Types
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice What kind of artefact was scanned.
    enum TargetType {
        CONTRACT,
        SKILL_MD,
        CALLDATA
    }

    /// @notice Analyzer verdict.
    enum RiskLevel {
        SAFE,
        CAUTION,
        DANGER
    }

    /// @notice Public reputation profile of an agent operator.
    struct AgentProfile {
        uint256 trustScore;
        uint256 totalAudits;
        uint256 dangersBlocked;
        uint256 lastAuditTimestamp;
        uint256 passportTokenId;
    }

    /// @notice A single recorded pre-flight audit.
    struct AuditRecord {
        bytes32 targetHash;
        TargetType targetType;
        RiskLevel riskLevel;
        uint8 riskScore;
        string summaryHash;
        uint256 timestamp;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Constants
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice Official SPACE ID Agent ID contract on BNB Smart Chain mainnet.
    address public constant OFFICIAL_AGENT_ID = 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F;

    /// @notice BNB Smart Chain mainnet chain id (agent ID contract is locked here).
    uint256 public constant BSC_MAINNET_CHAIN_ID = 56;

    /// @notice Trust score assigned on an agent's first verified audit (before that audit's bonus).
    uint256 public constant BASE_TRUST_SCORE = 100;
    /// @notice Trust bonus for recording a SAFE audit.
    uint256 public constant SAFE_BONUS = 15;
    /// @notice Trust bonus for recording a CAUTION audit.
    uint256 public constant CAUTION_BONUS = 10;
    /// @notice Trust bonus for catching / avoiding a DANGER target.
    uint256 public constant DANGER_BONUS = 20;

    /// @notice Maximum risk score (100 = critical drain / injection).
    uint8 public constant MAX_RISK_SCORE = 100;
    /// @notice Maximum byte length of `summaryHash` (fits CIDv1, ar://, sha256:<hex>).
    uint256 public constant MAX_SUMMARY_LENGTH = 128;
    /// @notice Maximum page size returned by `getAgentAudits`.
    uint256 public constant MAX_PAGE_SIZE = 100;

    /// @notice EIP-712 typehash of an audit attestation.
    bytes32 public constant AUDIT_ATTESTATION_TYPEHASH = keccak256(
        "AuditAttestation(address agent,bytes32 targetHash,uint8 targetType,uint8 riskLevel,uint8 riskScore,string summaryHash,uint256 nonce,uint256 deadline)"
    );

    /// @dev EIP-5192 interface id.
    bytes4 private constant _INTERFACE_ID_ERC5192 = 0xb45a3c0e;

    // ─────────────────────────────────────────────────────────────────────────
    // Storage
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice Off-chain analyzer key whose EIP-712 signatures are accepted. Owner-rotatable.
    address public attestationSigner;

    /// @notice Agent ID contract checked on every attestation. Defaults to `OFFICIAL_AGENT_ID`.
    address public agentIdContract;

    /// @dev Last minted passport id (ids start at 1; 0 means "no passport").
    uint256 private _nextTokenId;

    /// @notice Reputation profile per agent operator.
    mapping(address => AgentProfile) public agentProfiles;

    /// @dev Chronological audit history per agent operator. Read via `getAgentAudits`.
    mapping(address => AuditRecord[]) private agentAuditHistory;

    /// @notice Number of recorded audits per target hash.
    mapping(bytes32 => uint256) public targetAuditCount;

    /// @notice Latest verdict per target hash.
    /// @dev Defaults to SAFE (0) for never-audited targets. ALWAYS check
    ///      `targetAuditCount[targetHash] > 0` (or use `getTargetRisk`) before trusting it.
    mapping(bytes32 => RiskLevel) public latestTargetRisk;

    /// @notice Per-agent EIP-712 nonce (replay protection).
    mapping(address => uint256) public nonces;

    // ─────────────────────────────────────────────────────────────────────────
    // Events
    // ─────────────────────────────────────────────────────────────────────────

    /// @notice Emitted for every recorded audit attestation.
    event AuditAttested(
        address indexed agent,
        bytes32 indexed targetHash,
        TargetType targetType,
        RiskLevel riskLevel,
        uint8 riskScore,
        uint256 newTrustScore
    );

    /// @notice Emitted when an agent's soulbound passport is minted.
    event PassportMinted(address indexed agent, uint256 indexed tokenId);

    /// @notice Emitted when an agent voluntarily burns their passport.
    event PassportBurned(address indexed agent, uint256 indexed tokenId);

    /// @notice Emitted when the owner rotates the attestation signer.
    event AttestationSignerUpdated(address indexed previousSigner, address indexed newSigner);

    /// @notice Emitted when the owner changes the Agent ID contract (non-mainnet only).
    event AgentIdContractUpdated(address indexed previousContract, address indexed newContract);

    // ─────────────────────────────────────────────────────────────────────────
    // Errors
    // ─────────────────────────────────────────────────────────────────────────

    error NoAgentIDHeld();
    error InvalidSignature();
    error SignatureExpired(uint256 deadline);
    error InvalidTargetHash();
    error InvalidRiskScore(uint8 riskScore);
    error SummaryTooLong(uint256 length);
    error ZeroAddress();
    error SoulboundTransferBlocked();
    error SoulboundApprovalBlocked();
    error AgentIdContractLocked();
    error NoPassport();

    // ─────────────────────────────────────────────────────────────────────────
    // Constructor
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @param initialOwner Address receiving the owner role (see OWNER ROLE in contract NatSpec).
     * @param initialSigner Off-chain analyzer signing address.
     */
    constructor(address initialOwner, address initialSigner)
        ERC721("Guardian KYA Passport", "GKYA")
        Ownable(initialOwner)
        EIP712("GuardianKYA", "1")
    {
        if (initialSigner == address(0)) revert ZeroAddress();
        attestationSigner = initialSigner;
        agentIdContract = OFFICIAL_AGENT_ID;
        emit AttestationSignerUpdated(address(0), initialSigner);
        emit AgentIdContractUpdated(address(0), OFFICIAL_AGENT_ID);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Core: attestations
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @notice Record a pre-flight audit signed by the Guardian analyzer.
     * @dev The signed `agent` is always `msg.sender` and the signed `nonce` is always
     *      `nonces[msg.sender]`, so a signature cannot be replayed or front-run by anyone else.
     *      Not payable; never transfers value.
     * @param targetHash keccak256 of the scanned contract address / skill content / calldata.
     * @param targetType What was scanned.
     * @param riskLevel Analyzer verdict.
     * @param riskScore 0 (safest) … 100 (critical).
     * @param summaryHash Short off-chain report reference (IPFS CID, ar://, sha256:…).
     * @param deadline Unix timestamp after which the attestation is no longer valid.
     * @param signature 65-byte EIP-712 signature from `attestationSigner`.
     * @return newTrustScore The caller's trust score after this audit.
     */
    function recordAuditAttestation(
        bytes32 targetHash,
        TargetType targetType,
        RiskLevel riskLevel,
        uint8 riskScore,
        string calldata summaryHash,
        uint256 deadline,
        bytes calldata signature
    ) external returns (uint256 newTrustScore) {
        if (block.timestamp > deadline) revert SignatureExpired(deadline);
        if (targetHash == bytes32(0)) revert InvalidTargetHash();
        if (riskScore > MAX_RISK_SCORE) revert InvalidRiskScore(riskScore);
        if (bytes(summaryHash).length > MAX_SUMMARY_LENGTH) revert SummaryTooLong(bytes(summaryHash).length);
        if (!_holdsAgentID(msg.sender)) revert NoAgentIDHeld();

        uint256 nonce = nonces[msg.sender];
        bytes32 digest = hashAuditAttestation(
            msg.sender, targetHash, targetType, riskLevel, riskScore, summaryHash, nonce, deadline
        );
        (address recovered, ECDSA.RecoverError err,) = digest.tryRecover(signature);
        if (err != ECDSA.RecoverError.NoError || recovered != attestationSigner) revert InvalidSignature();

        unchecked {
            nonces[msg.sender] = nonce + 1;
        }

        // ── effects: profile ──
        AgentProfile storage profile = agentProfiles[msg.sender];
        if (profile.totalAudits == 0) profile.trustScore = BASE_TRUST_SCORE;

        if (riskLevel == RiskLevel.SAFE) {
            profile.trustScore += SAFE_BONUS;
        } else if (riskLevel == RiskLevel.CAUTION) {
            profile.trustScore += CAUTION_BONUS;
        } else {
            profile.trustScore += DANGER_BONUS;
            profile.dangersBlocked += 1;
        }
        profile.totalAudits += 1;
        profile.lastAuditTimestamp = block.timestamp;
        newTrustScore = profile.trustScore;

        // ── effects: history & target ──
        agentAuditHistory[msg.sender].push(
            AuditRecord({
                targetHash: targetHash,
                targetType: targetType,
                riskLevel: riskLevel,
                riskScore: riskScore,
                summaryHash: summaryHash,
                timestamp: block.timestamp
            })
        );
        targetAuditCount[targetHash] += 1;
        latestTargetRisk[targetHash] = riskLevel;

        // ── passport (no receiver callback: `_mint`, not `_safeMint`) ──
        if (profile.passportTokenId == 0) {
            uint256 tokenId = ++_nextTokenId;
            profile.passportTokenId = tokenId;
            _mint(msg.sender, tokenId);
            emit Locked(tokenId);
            emit PassportMinted(msg.sender, tokenId);
        }

        emit AuditAttested(msg.sender, targetHash, targetType, riskLevel, riskScore, newTrustScore);
    }

    /**
     * @notice Voluntarily burn your own passport. Reputation stats are kept; a new passport
     *         is minted on your next recorded audit.
     */
    function burnPassport() external {
        AgentProfile storage profile = agentProfiles[msg.sender];
        uint256 tokenId = profile.passportTokenId;
        if (tokenId == 0) revert NoPassport();
        profile.passportTokenId = 0;
        _burn(tokenId);
        emit PassportBurned(msg.sender, tokenId);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Views
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @notice EIP-712 digest the analyzer must sign for an attestation.
     * @dev `summaryHash` is encoded as `keccak256(bytes(summaryHash))` per EIP-712 `string` rules.
     */
    function hashAuditAttestation(
        address agent,
        bytes32 targetHash,
        TargetType targetType,
        RiskLevel riskLevel,
        uint8 riskScore,
        string calldata summaryHash,
        uint256 nonce,
        uint256 deadline
    ) public view returns (bytes32) {
        return _hashTypedDataV4(
            keccak256(
                abi.encode(
                    AUDIT_ATTESTATION_TYPEHASH,
                    agent,
                    targetHash,
                    uint8(targetType),
                    uint8(riskLevel),
                    riskScore,
                    keccak256(bytes(summaryHash)),
                    nonce,
                    deadline
                )
            )
        );
    }

    /// @notice The EIP-712 domain separator (also see ERC-5267 `eip712Domain()`).
    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    /**
     * @notice Profile of a known agent address plus whether it currently holds an Agent ID.
     */
    function getAgentProfile(address agent)
        external
        view
        returns (AgentProfile memory profile, bool hasActiveAgentID)
    {
        profile = agentProfiles[agent];
        hasActiveAgentID = _holdsAgentID(agent);
    }

    /**
     * @notice Paginated, chronological (oldest first) audit history of a known agent address.
     * @param limit Clamped to `MAX_PAGE_SIZE`.
     * @return records The requested page (empty if `offset >= total`).
     * @return total Total number of audits recorded by `agent`.
     */
    function getAgentAudits(address agent, uint256 offset, uint256 limit)
        external
        view
        returns (AuditRecord[] memory records, uint256 total)
    {
        AuditRecord[] storage history = agentAuditHistory[agent];
        total = history.length;
        if (offset >= total || limit == 0) return (new AuditRecord[](0), total);
        if (limit > MAX_PAGE_SIZE) limit = MAX_PAGE_SIZE;
        uint256 end = offset + limit;
        if (end > total) end = total;
        records = new AuditRecord[](end - offset);
        for (uint256 i = offset; i < end; ++i) {
            records[i - offset] = history[i];
        }
    }

    /// @notice Number of audits recorded by `agent`.
    function getAuditCount(address agent) external view returns (uint256) {
        return agentAuditHistory[agent].length;
    }

    /**
     * @notice Safe accessor for a target's risk record.
     * @return audited Whether the target was ever audited (if false, ignore `latest`).
     * @return latest Latest verdict.
     * @return count Number of audits recorded for the target.
     */
    function getTargetRisk(bytes32 targetHash)
        external
        view
        returns (bool audited, RiskLevel latest, uint256 count)
    {
        count = targetAuditCount[targetHash];
        audited = count > 0;
        latest = latestTargetRisk[targetHash];
    }

    /// @notice Total passports ever minted (including burned ones).
    function totalMinted() external view returns (uint256) {
        return _nextTokenId;
    }

    /// @inheritdoc IERC5192
    function locked(uint256 tokenId) external view returns (bool) {
        _requireOwned(tokenId);
        return true;
    }

    /// @inheritdoc ERC721
    function supportsInterface(bytes4 interfaceId) public view override returns (bool) {
        return interfaceId == _INTERFACE_ID_ERC5192 || super.supportsInterface(interfaceId);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // On-chain metadata
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @notice Fully on-chain Base64 JSON metadata with an embedded Base64 SVG that reflects the
     *         holder's live trust score, audit count, and dangers blocked.
     * @dev Only numeric/address values are interpolated (no user-supplied strings), so the SVG
     *      and JSON cannot be injected into.
     */
    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        address holder = _requireOwned(tokenId);
        AgentProfile memory p = agentProfiles[holder];
        (string memory tierName, string memory accent) = _tier(p.trustScore);

        string memory image = Base64.encode(bytes(_renderSVG(tokenId, holder, p, tierName, accent)));

        string memory json = string.concat(
            '{"name":"Guardian KYA Passport #',
            tokenId.toString(),
            '","description":"Soulbound KYA (Know Your Agent) Security Passport. Reflects this AI agent operator\'s live on-chain pre-flight audit reputation. Non-transferable.",',
            '"image":"data:image/svg+xml;base64,',
            image,
            '",',
            _renderAttributes(p, tierName),
            "}"
        );
        return string.concat("data:application/json;base64,", Base64.encode(bytes(json)));
    }

    function _renderAttributes(AgentProfile memory p, string memory tierName) private pure returns (string memory) {
        return string.concat(
            '"attributes":[{"trait_type":"Tier","value":"',
            tierName,
            '"},{"trait_type":"Trust Score","display_type":"number","value":',
            p.trustScore.toString(),
            '},{"trait_type":"Total Audits","display_type":"number","value":',
            p.totalAudits.toString(),
            '},{"trait_type":"Dangers Blocked","display_type":"number","value":',
            p.dangersBlocked.toString(),
            '},{"trait_type":"Last Audit","display_type":"date","value":',
            p.lastAuditTimestamp.toString(),
            '},{"trait_type":"Soulbound","value":"Yes"}]'
        );
    }

    function _renderSVG(
        uint256 tokenId,
        address holder,
        AgentProfile memory p,
        string memory tierName,
        string memory accent
    ) private pure returns (string memory) {
        return string.concat(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520" width="400" height="520">',
            '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">',
            '<stop offset="0" stop-color="#0b1220"/><stop offset="1" stop-color="#16213b"/></linearGradient></defs>',
            '<rect width="400" height="520" rx="24" fill="url(#bg)"/>',
            '<rect x="12" y="12" width="376" height="496" rx="16" fill="none" stroke="',
            accent,
            '" stroke-opacity="0.55" stroke-width="2"/>',
            '<text x="32" y="54" font-family="monospace" font-size="15" font-weight="bold" fill="#e2e8f0" letter-spacing="3">GUARDIAN KYA</text>',
            '<text x="32" y="76" font-family="monospace" font-size="11" fill="#94a3b8">SOULBOUND SECURITY PASSPORT #',
            tokenId.toString(),
            "</text>",
            _renderShield(p.trustScore, tierName, accent),
            _renderStats(p, holder, accent),
            "</svg>"
        );
    }

    function _renderShield(uint256 trustScore, string memory tierName, string memory accent)
        private
        pure
        returns (string memory)
    {
        return string.concat(
            '<path d="M200 104 L284 136 V206 C284 258 248 294 200 314 C152 294 116 258 116 206 V136 Z" fill="',
            accent,
            '" fill-opacity="0.14" stroke="',
            accent,
            '" stroke-width="3"/>',
            '<text x="200" y="214" text-anchor="middle" font-family="monospace" font-size="46" font-weight="bold" fill="#f8fafc">',
            trustScore.toString(),
            "</text>",
            '<text x="200" y="240" text-anchor="middle" font-family="monospace" font-size="11" fill="#94a3b8" letter-spacing="2">TRUST SCORE</text>',
            '<text x="200" y="352" text-anchor="middle" font-family="monospace" font-size="18" font-weight="bold" fill="',
            accent,
            '" letter-spacing="4">',
            tierName,
            "</text>"
        );
    }

    function _renderStats(AgentProfile memory p, address holder, string memory accent)
        private
        pure
        returns (string memory)
    {
        return string.concat(
            '<line x1="32" y1="378" x2="368" y2="378" stroke="#334155"/>',
            '<text x="32" y="410" font-family="monospace" font-size="12" fill="#94a3b8">AUDITS</text>',
            '<text x="368" y="410" text-anchor="end" font-family="monospace" font-size="14" fill="#f8fafc">',
            p.totalAudits.toString(),
            "</text>",
            '<text x="32" y="438" font-family="monospace" font-size="12" fill="#94a3b8">DANGERS BLOCKED</text>',
            '<text x="368" y="438" text-anchor="end" font-family="monospace" font-size="14" fill="',
            accent,
            '">',
            p.dangersBlocked.toString(),
            "</text>",
            '<line x1="32" y1="458" x2="368" y2="458" stroke="#334155"/>',
            '<text x="200" y="486" text-anchor="middle" font-family="monospace" font-size="10" fill="#64748b">',
            holder.toHexString(),
            "</text>"
        );
    }

    /// @dev Tier name and accent colour by trust score.
    function _tier(uint256 trustScore) private pure returns (string memory name, string memory accent) {
        if (trustScore >= 1000) return ("WARDEN", "#fbbf24");
        if (trustScore >= 500) return ("GUARDIAN", "#a78bfa");
        if (trustScore >= 200) return ("SENTINEL", "#38bdf8");
        return ("INITIATE", "#94a3b8");
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Owner (see OWNER ROLE in contract NatSpec)
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * @notice OWNER ONLY. Rotate the off-chain analyzer signing key.
     * @dev Affects only future attestations; past records are immutable.
     */
    function setAttestationSigner(address newSigner) external onlyOwner {
        if (newSigner == address(0)) revert ZeroAddress();
        emit AttestationSignerUpdated(attestationSigner, newSigner);
        attestationSigner = newSigner;
    }

    /**
     * @notice OWNER ONLY, NON-MAINNET ONLY. Point the Agent ID check at another contract
     *         (e.g. a mock on Hardhat / BSC testnet).
     * @dev Reverts with `AgentIdContractLocked` on BNB Smart Chain mainnet (chain id 56),
     *      where `OFFICIAL_AGENT_ID` is always used.
     */
    function setAgentIdContract(address newContract) external onlyOwner {
        if (block.chainid == BSC_MAINNET_CHAIN_ID) revert AgentIdContractLocked();
        if (newContract == address(0)) revert ZeroAddress();
        emit AgentIdContractUpdated(agentIdContract, newContract);
        agentIdContract = newContract;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Soulbound enforcement
    // ─────────────────────────────────────────────────────────────────────────

    /// @dev Allows mint (from == 0) and burn (to == 0); reverts on any wallet-to-wallet transfer.
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) revert SoulboundTransferBlocked();
        return super._update(to, tokenId, auth);
    }

    /// @notice Disabled: passports are soulbound.
    function approve(address, uint256) public pure override {
        revert SoulboundApprovalBlocked();
    }

    /// @notice Disabled: passports are soulbound.
    function setApprovalForAll(address, bool) public pure override {
        revert SoulboundApprovalBlocked();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Internal
    // ─────────────────────────────────────────────────────────────────────────

    /// @dev Low-level staticcall so a missing/non-conforming Agent ID contract (e.g. on a
    ///      testnet without it) yields `false` instead of an undecodable revert.
    function _holdsAgentID(address account) internal view returns (bool) {
        (bool ok, bytes memory ret) =
            agentIdContract.staticcall(abi.encodeCall(IAgentID.balanceOf, (account)));
        if (!ok || ret.length < 32) return false;
        return abi.decode(ret, (uint256)) > 0;
    }
}
