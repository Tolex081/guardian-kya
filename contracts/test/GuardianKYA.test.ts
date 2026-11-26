import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import type { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import type { GuardianKYA, MockAgentID } from "../typechain-types";

const OFFICIAL_AGENT_ID = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F";

enum TargetType {
  CONTRACT = 0,
  SKILL_MD = 1,
  CALLDATA = 2,
}
enum RiskLevel {
  SAFE = 0,
  CAUTION = 1,
  DANGER = 2,
}

const ATTESTATION_TYPES = {
  AuditAttestation: [
    { name: "agent", type: "address" },
    { name: "targetHash", type: "bytes32" },
    { name: "targetType", type: "uint8" },
    { name: "riskLevel", type: "uint8" },
    { name: "riskScore", type: "uint8" },
    { name: "summaryHash", type: "string" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
};

interface Attestation {
  agent: string;
  targetHash: string;
  targetType: number;
  riskLevel: number;
  riskScore: number;
  summaryHash: string;
  nonce: bigint;
  deadline: bigint;
}

const targetHashOf = (label: string) => ethers.keccak256(ethers.toUtf8Bytes(label));

async function domainOf(kya: GuardianKYA) {
  const { chainId } = await ethers.provider.getNetwork();
  return {
    name: "GuardianKYA",
    version: "1",
    chainId,
    verifyingContract: await kya.getAddress(),
  };
}

async function deployFixture() {
  const [owner, signer, agent, agent2, stranger, newSigner] = await ethers.getSigners();

  const mock = (await (await ethers.getContractFactory("MockAgentID")).deploy()) as unknown as MockAgentID;
  const kya = (await (
    await ethers.getContractFactory("GuardianKYA")
  ).deploy(owner.address, signer.address)) as unknown as GuardianKYA;

  await kya.connect(owner).setAgentIdContract(await mock.getAddress());
  await mock.grant(agent.address);
  await mock.grant(agent2.address);

  return { kya, mock, owner, signer, agent, agent2, stranger, newSigner };
}

/** Build + sign an attestation for `agent` using its current on-chain nonce. */
async function buildAttestation(
  kya: GuardianKYA,
  signer: HardhatEthersSigner,
  agent: string,
  overrides: Partial<Attestation> = {},
): Promise<{ att: Attestation; signature: string }> {
  const att: Attestation = {
    agent,
    targetHash: targetHashOf("0x000000000000000000000000000000000000dEaD"),
    targetType: TargetType.CONTRACT,
    riskLevel: RiskLevel.SAFE,
    riskScore: 5,
    summaryHash: "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
    nonce: await kya.nonces(agent),
    deadline: BigInt(await time.latest()) + 3600n,
    ...overrides,
  };
  const signature = await signer.signTypedData(await domainOf(kya), ATTESTATION_TYPES, att);
  return { att, signature };
}

function submit(kya: GuardianKYA, caller: HardhatEthersSigner, att: Attestation, signature: string) {
  return kya
    .connect(caller)
    .recordAuditAttestation(
      att.targetHash,
      att.targetType,
      att.riskLevel,
      att.riskScore,
      att.summaryHash,
      att.deadline,
      signature,
    );
}

async function attest(
  kya: GuardianKYA,
  signer: HardhatEthersSigner,
  caller: HardhatEthersSigner,
  overrides: Partial<Attestation> = {},
) {
  const { att, signature } = await buildAttestation(kya, signer, caller.address, overrides);
  return submit(kya, caller, att, signature);
}

function decodeDataUri(uri: string, mime: string): string {
  const prefix = `data:${mime};base64,`;
  expect(uri.startsWith(prefix), `expected ${prefix} prefix`).to.equal(true);
  return Buffer.from(uri.slice(prefix.length), "base64").toString("utf8");
}

async function readMetadata(kya: GuardianKYA, tokenId: bigint) {
  const json = JSON.parse(decodeDataUri(await kya.tokenURI(tokenId), "application/json"));
  const svg = decodeDataUri(json.image, "image/svg+xml");
  const attr = (name: string) => json.attributes.find((a: any) => a.trait_type === name)?.value;
  return { json, svg, attr };
}

describe("GuardianKYA", function () {
  describe("Deployment", function () {
    it("initialises roles, metadata and the official Agent ID address", async function () {
      const [owner, signer] = await ethers.getSigners();
      const kya = await (await ethers.getContractFactory("GuardianKYA")).deploy(owner.address, signer.address);

      expect(await kya.owner()).to.equal(owner.address);
      expect(await kya.attestationSigner()).to.equal(signer.address);
      expect(await kya.agentIdContract()).to.equal(OFFICIAL_AGENT_ID);
      expect(await kya.OFFICIAL_AGENT_ID()).to.equal(OFFICIAL_AGENT_ID);
      expect(await kya.name()).to.equal("Guardian KYA Passport");
      expect(await kya.symbol()).to.equal("GKYA");
      expect(await kya.totalMinted()).to.equal(0n);
    });

    it("rejects a zero attestation signer", async function () {
      const [owner] = await ethers.getSigners();
      const factory = await ethers.getContractFactory("GuardianKYA");
      await expect(factory.deploy(owner.address, ethers.ZeroAddress)).to.be.revertedWithCustomError(
        factory,
        "ZeroAddress",
      );
    });

    it("supports ERC-165, ERC-721, ERC-721 Metadata and ERC-5192 interfaces", async function () {
      const { kya } = await loadFixture(deployFixture);
      expect(await kya.supportsInterface("0x01ffc9a7")).to.equal(true); // ERC-165
      expect(await kya.supportsInterface("0x80ac58cd")).to.equal(true); // ERC-721
      expect(await kya.supportsInterface("0x5b5e139f")).to.equal(true); // ERC-721 Metadata
      expect(await kya.supportsInterface("0xb45a3c0e")).to.equal(true); // ERC-5192
      expect(await kya.supportsInterface("0x780e9d63")).to.equal(false); // NOT Enumerable (no directory)
    });

    it("exposes the EIP-712 domain via ERC-5267", async function () {
      const { kya } = await loadFixture(deployFixture);
      const d = await kya.eip712Domain();
      expect(d.name).to.equal("GuardianKYA");
      expect(d.version).to.equal("1");
      expect(d.chainId).to.equal((await ethers.provider.getNetwork()).chainId);
      expect(d.verifyingContract).to.equal(await kya.getAddress());
      expect(await kya.domainSeparator()).to.equal(ethers.TypedDataEncoder.hashDomain(await domainOf(kya)));
    });

    it("never accepts BNB (zero custody)", async function () {
      const { kya, agent } = await loadFixture(deployFixture);
      await expect(agent.sendTransaction({ to: await kya.getAddress(), value: 1n })).to.be.reverted;
    });
  });

  describe("Agent ID gating", function () {
    it("reverts with NoAgentIDHeld when the caller holds no Agent ID", async function () {
      const { kya, signer, stranger } = await loadFixture(deployFixture);
      await expect(attest(kya, signer, stranger)).to.be.revertedWithCustomError(kya, "NoAgentIDHeld");
    });

    it("reverts after the caller's Agent ID is revoked", async function () {
      const { kya, mock, signer, agent } = await loadFixture(deployFixture);
      await attest(kya, signer, agent);
      await mock.revoke(agent.address);
      await expect(attest(kya, signer, agent)).to.be.revertedWithCustomError(kya, "NoAgentIDHeld");
    });

    it("fails closed (no undecodable revert) when the Agent ID contract has no code", async function () {
      const [owner, signer, agent] = await ethers.getSigners();
      const kya = (await (
        await ethers.getContractFactory("GuardianKYA")
      ).deploy(owner.address, signer.address)) as unknown as GuardianKYA;
      // Official mainnet address has no code on the local Hardhat chain.
      const [, hasId] = await kya.getAgentProfile(agent.address);
      expect(hasId).to.equal(false);
      await expect(attest(kya, signer, agent)).to.be.revertedWithCustomError(kya, "NoAgentIDHeld");
    });

    it("reports hasActiveAgentID in getAgentProfile", async function () {
      const { kya, agent, stranger } = await loadFixture(deployFixture);
      expect((await kya.getAgentProfile(agent.address)).hasActiveAgentID).to.equal(true);
      expect((await kya.getAgentProfile(stranger.address)).hasActiveAgentID).to.equal(false);
    });
  });

  describe("Attestations & trust score", function () {
    it("mints a soulbound passport and sets trust score on the first SAFE audit", async function () {
      const { kya, signer, agent } = await loadFixture(deployFixture);
      const { att, signature } = await buildAttestation(kya, signer, agent.address);

      await expect(submit(kya, agent, att, signature))
        .to.emit(kya, "Transfer")
        .withArgs(ethers.ZeroAddress, agent.address, 1n)
        .and.to.emit(kya, "Locked")
        .withArgs(1n)
        .and.to.emit(kya, "PassportMinted")
        .withArgs(agent.address, 1n)
        .and.to.emit(kya, "AuditAttested")
        .withArgs(agent.address, att.targetHash, TargetType.CONTRACT, RiskLevel.SAFE, 5, 115n);

      expect(await kya.ownerOf(1n)).to.equal(agent.address);
      expect(await kya.balanceOf(agent.address)).to.equal(1n);
      expect(await kya.locked(1n)).to.equal(true);
      expect(await kya.nonces(agent.address)).to.equal(1n);

      const [profile, hasId] = await kya.getAgentProfile(agent.address);
      expect(hasId).to.equal(true);
      expect(profile.trustScore).to.equal(115n); // 100 base + 15 SAFE
      expect(profile.totalAudits).to.equal(1n);
      expect(profile.dangersBlocked).to.equal(0n);
      expect(profile.passportTokenId).to.equal(1n);
      expect(profile.lastAuditTimestamp).to.equal(BigInt(await time.latest()));
    });

    it("applies +10 for CAUTION and +20 (and dangersBlocked++) for DANGER", async function () {
      const { kya, signer, agent, agent2 } = await loadFixture(deployFixture);

      await attest(kya, signer, agent, { riskLevel: RiskLevel.CAUTION, riskScore: 45 });
      expect((await kya.agentProfiles(agent.address)).trustScore).to.equal(110n);

      await attest(kya, signer, agent2, { riskLevel: RiskLevel.DANGER, riskScore: 97 });
      const p2 = await kya.agentProfiles(agent2.address);
      expect(p2.trustScore).to.equal(120n);
      expect(p2.dangersBlocked).to.equal(1n);
    });

    it("accumulates across audits while keeping exactly one passport", async function () {
      const { kya, signer, agent } = await loadFixture(deployFixture);
      await attest(kya, signer, agent, { riskLevel: RiskLevel.SAFE }); // 115
      await attest(kya, signer, agent, { riskLevel: RiskLevel.CAUTION, targetType: TargetType.SKILL_MD }); // 125
      const tx = attest(kya, signer, agent, { riskLevel: RiskLevel.DANGER, targetType: TargetType.CALLDATA }); // 145
      await expect(tx).to.not.emit(kya, "PassportMinted");

      const p = await kya.agentProfiles(agent.address);
      expect(p.trustScore).to.equal(145n);
      expect(p.totalAudits).to.equal(3n);
      expect(p.dangersBlocked).to.equal(1n);
      expect(p.passportTokenId).to.equal(1n);
      expect(await kya.balanceOf(agent.address)).to.equal(1n);
      expect(await kya.totalMinted()).to.equal(1n);
    });

    it("assigns sequential passport ids to different agents", async function () {
      const { kya, signer, agent, agent2 } = await loadFixture(deployFixture);
      await attest(kya, signer, agent);
      await attest(kya, signer, agent2);
      expect((await kya.agentProfiles(agent2.address)).passportTokenId).to.equal(2n);
      expect(await kya.ownerOf(2n)).to.equal(agent2.address);
    });

    it("tracks per-target audit counts and latest risk", async function () {
      const { kya, signer, agent, agent2 } = await loadFixture(deployFixture);
      const target = targetHashOf("drainer-contract");

      let [audited, , count] = await kya.getTargetRisk(target);
      expect(audited).to.equal(false);
      expect(count).to.equal(0n);

      await attest(kya, signer, agent, { targetHash: target, riskLevel: RiskLevel.CAUTION });
      await attest(kya, signer, agent2, { targetHash: target, riskLevel: RiskLevel.DANGER, riskScore: 100 });

      expect(await kya.targetAuditCount(target)).to.equal(2n);
      expect(await kya.latestTargetRisk(target)).to.equal(RiskLevel.DANGER);
      let latest;
      [audited, latest, count] = await kya.getTargetRisk(target);
      expect(audited).to.equal(true);
      expect(latest).to.equal(RiskLevel.DANGER);
      expect(count).to.equal(2n);
    });

    it("hashAuditAttestation matches the off-chain EIP-712 digest", async function () {
      const { kya, signer, agent } = await loadFixture(deployFixture);
      const { att } = await buildAttestation(kya, signer, agent.address);
      const onchain = await kya.hashAuditAttestation(
        att.agent,
        att.targetHash,
        att.targetType,
        att.riskLevel,
        att.riskScore,
        att.summaryHash,
        att.nonce,
        att.deadline,
      );
      expect(onchain).to.equal(ethers.TypedDataEncoder.hash(await domainOf(kya), ATTESTATION_TYPES, att));
    });

    it("validates inputs (risk score, target hash, summary length)", async function () {
      const { kya, signer, agent } = await loadFixture(deployFixture);
      await expect(attest(kya, signer, agent, { riskScore: 101 }))
        .to.be.revertedWithCustomError(kya, "InvalidRiskScore")
        .withArgs(101);
      await expect(attest(kya, signer, agent, { targetHash: ethers.ZeroHash })).to.be.revertedWithCustomError(
        kya,
        "InvalidTargetHash",
      );
      await expect(attest(kya, signer, agent, { summaryHash: "x".repeat(129) }))
        .to.be.revertedWithCustomError(kya, "SummaryTooLong")
        .withArgs(129);
      await expect(attest(kya, signer, agent, { summaryHash: "x".repeat(128), riskScore: 100 })).to.not.be.reverted;
    });
  });

  describe("EIP-712 signature & replay protection", function () {
    it("rejects signatures from anyone other than attestationSigner", async function () {
      const { kya, agent, stranger } = await loadFixture(deployFixture);
      await expect(attest(kya, stranger, agent)).to.be.revertedWithCustomError(kya, "InvalidSignature");
    });

    it("rejects tampered fields", async function () {
      const { kya, signer, agent } = await loadFixture(deployFixture);
      const { att, signature } = await buildAttestation(kya, signer, agent.address, {
        riskLevel: RiskLevel.DANGER,
      });
      await expect(submit(kya, agent, { ...att, riskLevel: RiskLevel.SAFE }, signature)).to.be.revertedWithCustomError(
        kya,
        "InvalidSignature",
      );
      await expect(submit(kya, agent, { ...att, summaryHash: "ipfs://other" }, signature)).to.be.revertedWithCustomError(
        kya,
        "InvalidSignature",
      );
    });

    it("binds the signature to the agent (cannot be used by another Agent ID holder)", async function () {
      const { kya, signer, agent, agent2 } = await loadFixture(deployFixture);
      const { att, signature } = await buildAttestation(kya, signer, agent.address);
      await expect(submit(kya, agent2, att, signature)).to.be.revertedWithCustomError(kya, "InvalidSignature");
    });

    it("rejects malformed signatures with InvalidSignature", async function () {
      const { kya, signer, agent } = await loadFixture(deployFixture);
      const { att } = await buildAttestation(kya, signer, agent.address);
      await expect(submit(kya, agent, att, "0x1234")).to.be.revertedWithCustomError(kya, "InvalidSignature");
      await expect(submit(kya, agent, att, "0x" + "00".repeat(65))).to.be.revertedWithCustomError(
        kya,
        "InvalidSignature",
      );
    });

    it("prevents replaying a used signature (nonce consumed)", async function () {
      const { kya, signer, agent } = await loadFixture(deployFixture);
      const { att, signature } = await buildAttestation(kya, signer, agent.address);
      await submit(kya, agent, att, signature);
      expect(await kya.nonces(agent.address)).to.equal(1n);
      await expect(submit(kya, agent, att, signature)).to.be.revertedWithCustomError(kya, "InvalidSignature");
      expect((await kya.agentProfiles(agent.address)).totalAudits).to.equal(1n);
    });

    it("rejects a signature for a nonce other than the current one", async function () {
      const { kya, signer, agent } = await loadFixture(deployFixture);
      const { att, signature } = await buildAttestation(kya, signer, agent.address, { nonce: 5n });
      await expect(submit(kya, agent, att, signature)).to.be.revertedWithCustomError(kya, "InvalidSignature");
    });

    it("rejects an expired deadline and accepts deadline == block.timestamp", async function () {
      const { kya, signer, agent } = await loadFixture(deployFixture);
      const now = BigInt(await time.latest());

      const expired = await buildAttestation(kya, signer, agent.address, { deadline: now + 60n });
      await time.increase(120);
      await expect(submit(kya, agent, expired.att, expired.signature))
        .to.be.revertedWithCustomError(kya, "SignatureExpired")
        .withArgs(now + 60n);

      const edgeDeadline = BigInt(await time.latest()) + 10n;
      const edge = await buildAttestation(kya, signer, agent.address, { deadline: edgeDeadline });
      await time.setNextBlockTimestamp(edgeDeadline);
      await expect(submit(kya, agent, edge.att, edge.signature)).to.not.be.reverted;
    });

    it("honours signer rotation", async function () {
      const { kya, owner, signer, newSigner, agent } = await loadFixture(deployFixture);
      await expect(kya.connect(owner).setAttestationSigner(newSigner.address))
        .to.emit(kya, "AttestationSignerUpdated")
        .withArgs(signer.address, newSigner.address);
      await expect(attest(kya, signer, agent)).to.be.revertedWithCustomError(kya, "InvalidSignature");
      await expect(attest(kya, newSigner, agent)).to.not.be.reverted;
    });
  });

  describe("Soulbound passport", function () {
    async function mintedFixture() {
      const base = await deployFixture();
      await attest(base.kya, base.signer, base.agent);
      return base;
    }

    it("reverts transferFrom and safeTransferFrom", async function () {
      const { kya, agent, stranger } = await loadFixture(mintedFixture);
      await expect(
        kya.connect(agent).transferFrom(agent.address, stranger.address, 1n),
      ).to.be.revertedWithCustomError(kya, "SoulboundTransferBlocked");
      await expect(
        kya.connect(agent)["safeTransferFrom(address,address,uint256)"](agent.address, stranger.address, 1n),
      ).to.be.revertedWithCustomError(kya, "SoulboundTransferBlocked");
      await expect(
        kya
          .connect(agent)
          ["safeTransferFrom(address,address,uint256,bytes)"](agent.address, stranger.address, 1n, "0x"),
      ).to.be.revertedWithCustomError(kya, "SoulboundTransferBlocked");
      expect(await kya.ownerOf(1n)).to.equal(agent.address);
    });

    it("disables approvals", async function () {
      const { kya, agent, stranger } = await loadFixture(mintedFixture);
      await expect(kya.connect(agent).approve(stranger.address, 1n)).to.be.revertedWithCustomError(
        kya,
        "SoulboundApprovalBlocked",
      );
      await expect(kya.connect(agent).setApprovalForAll(stranger.address, true)).to.be.revertedWithCustomError(
        kya,
        "SoulboundApprovalBlocked",
      );
    });

    it("reports locked() and reverts for nonexistent tokens", async function () {
      const { kya } = await loadFixture(mintedFixture);
      expect(await kya.locked(1n)).to.equal(true);
      await expect(kya.locked(99n)).to.be.revertedWithCustomError(kya, "ERC721NonexistentToken");
    });

    it("lets the holder burn their passport, keeps stats, and re-mints on next audit", async function () {
      const { kya, signer, agent, stranger } = await loadFixture(mintedFixture);
      await expect(kya.connect(stranger).burnPassport()).to.be.revertedWithCustomError(kya, "NoPassport");

      await expect(kya.connect(agent).burnPassport())
        .to.emit(kya, "Transfer")
        .withArgs(agent.address, ethers.ZeroAddress, 1n)
        .and.to.emit(kya, "PassportBurned")
        .withArgs(agent.address, 1n);

      const p = await kya.agentProfiles(agent.address);
      expect(p.passportTokenId).to.equal(0n);
      expect(p.trustScore).to.equal(115n);
      expect(await kya.balanceOf(agent.address)).to.equal(0n);
      await expect(kya.ownerOf(1n)).to.be.revertedWithCustomError(kya, "ERC721NonexistentToken");

      await expect(attest(kya, signer, agent)).to.emit(kya, "PassportMinted").withArgs(agent.address, 2n);
      expect((await kya.agentProfiles(agent.address)).trustScore).to.equal(130n);
    });
  });

  describe("Audit history pagination", function () {
    it("returns paginated chronological history", async function () {
      const { kya, signer, agent, stranger } = await loadFixture(deployFixture);
      for (let i = 0; i < 5; i++) {
        await attest(kya, signer, agent, {
          targetHash: targetHashOf(`target-${i}`),
          riskScore: i * 10,
          summaryHash: `sha256:${i}`,
        });
      }
      expect(await kya.getAuditCount(agent.address)).to.equal(5n);

      let [records, total] = await kya.getAgentAudits(agent.address, 0, 2);
      expect(total).to.equal(5n);
      expect(records.length).to.equal(2);
      expect(records[0].targetHash).to.equal(targetHashOf("target-0"));
      expect(records[1].riskScore).to.equal(10n);
      expect(records[1].summaryHash).to.equal("sha256:1");

      [records] = await kya.getAgentAudits(agent.address, 4, 10);
      expect(records.length).to.equal(1);
      expect(records[0].targetHash).to.equal(targetHashOf("target-4"));
      expect(records[0].timestamp).to.be.greaterThan(0n);

      [records] = await kya.getAgentAudits(agent.address, 0, 1_000_000);
      expect(records.length).to.equal(5);

      [records, total] = await kya.getAgentAudits(agent.address, 5, 10);
      expect(records.length).to.equal(0);
      expect(total).to.equal(5n);

      [records, total] = await kya.getAgentAudits(stranger.address, 0, 10);
      expect(records.length).to.equal(0);
      expect(total).to.equal(0n);
    });
  });

  describe("On-chain tokenURI", function () {
    it("returns Base64 JSON with an embedded, well-formed Base64 SVG", async function () {
      const { kya, signer, agent } = await loadFixture(deployFixture);
      await attest(kya, signer, agent);
      const { json, svg, attr } = await readMetadata(kya, 1n);

      expect(json.name).to.equal("Guardian KYA Passport #1");
      expect(json.description).to.contain("Soulbound");
      expect(attr("Tier")).to.equal("INITIATE");
      expect(attr("Trust Score")).to.equal(115);
      expect(attr("Total Audits")).to.equal(1);
      expect(attr("Dangers Blocked")).to.equal(0);
      expect(attr("Soulbound")).to.equal("Yes");

      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).to.equal(true);
      expect(svg.endsWith("</svg>")).to.equal(true);
      expect(svg).to.contain("GUARDIAN KYA");
      expect(svg).to.contain("TRUST SCORE");
      expect(svg).to.contain(">115<");
      expect(svg).to.contain("PASSPORT #1<");
      expect(svg).to.contain(agent.address.toLowerCase());
      // crude well-formedness: every opened <text> is closed
      expect(svg.match(/<text\b/g)?.length).to.equal(svg.match(/<\/text>/g)?.length);
      expect(svg).to.not.match(/[^\x20-\x7e]/); // printable ASCII only
    });

    it("upgrades dynamically as the holder runs more checks", async function () {
      const { kya, signer, agent } = await loadFixture(deployFixture);
      await attest(kya, signer, agent); // 115 INITIATE
      for (let i = 0; i < 5; i++) {
        await attest(kya, signer, agent, { riskLevel: RiskLevel.DANGER, riskScore: 90 }); // +20 each
      }
      const { svg, attr } = await readMetadata(kya, 1n);
      expect(attr("Trust Score")).to.equal(215);
      expect(attr("Total Audits")).to.equal(6);
      expect(attr("Dangers Blocked")).to.equal(5);
      expect(attr("Tier")).to.equal("SENTINEL");
      expect(attr("Last Audit")).to.equal(await time.latest());
      expect(svg).to.contain(">215<");
      expect(svg).to.contain("SENTINEL");
      expect(svg).to.contain("#38bdf8");
    });

    it("reverts for a nonexistent token", async function () {
      const { kya } = await loadFixture(deployFixture);
      await expect(kya.tokenURI(1n)).to.be.revertedWithCustomError(kya, "ERC721NonexistentToken");
    });
  });

  describe("Owner administration", function () {
    it("restricts admin functions to the owner", async function () {
      const { kya, stranger } = await loadFixture(deployFixture);
      await expect(kya.connect(stranger).setAttestationSigner(stranger.address))
        .to.be.revertedWithCustomError(kya, "OwnableUnauthorizedAccount")
        .withArgs(stranger.address);
      await expect(kya.connect(stranger).setAgentIdContract(stranger.address))
        .to.be.revertedWithCustomError(kya, "OwnableUnauthorizedAccount")
        .withArgs(stranger.address);
    });

    it("rejects zero addresses", async function () {
      const { kya, owner } = await loadFixture(deployFixture);
      await expect(kya.connect(owner).setAttestationSigner(ethers.ZeroAddress)).to.be.revertedWithCustomError(
        kya,
        "ZeroAddress",
      );
      await expect(kya.connect(owner).setAgentIdContract(ethers.ZeroAddress)).to.be.revertedWithCustomError(
        kya,
        "ZeroAddress",
      );
    });

    it("emits AgentIdContractUpdated off mainnet", async function () {
      const { kya, mock, owner, stranger } = await loadFixture(deployFixture);
      await expect(kya.connect(owner).setAgentIdContract(stranger.address))
        .to.emit(kya, "AgentIdContractUpdated")
        .withArgs(await mock.getAddress(), stranger.address);
    });

    it("transfers ownership in two steps", async function () {
      const { kya, owner, stranger } = await loadFixture(deployFixture);
      await kya.connect(owner).transferOwnership(stranger.address);
      expect(await kya.owner()).to.equal(owner.address);
      expect(await kya.pendingOwner()).to.equal(stranger.address);
      await kya.connect(stranger).acceptOwnership();
      expect(await kya.owner()).to.equal(stranger.address);
    });
  });
});
