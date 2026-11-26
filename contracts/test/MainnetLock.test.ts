import { expect } from "chai";
import { ethers } from "hardhat";

/**
 * Runs only when the in-process Hardhat chain is started with chainId 56:
 *   npm run test:mainnet-lock
 * Skipped during the normal `npx hardhat test` run (chainId 31337).
 */
describe("GuardianKYA on BSC mainnet chainId (56)", function () {
  before(async function () {
    const { chainId } = await ethers.provider.getNetwork();
    if (chainId !== 56n) this.skip();
  });

  it("locks setAgentIdContract to the official SPACE ID Agent ID", async function () {
    const [owner, signer, other] = await ethers.getSigners();
    const kya = await (await ethers.getContractFactory("GuardianKYA")).deploy(owner.address, signer.address);
    await expect(kya.connect(owner).setAgentIdContract(other.address)).to.be.revertedWithCustomError(
      kya,
      "AgentIdContractLocked",
    );
    expect(await kya.agentIdContract()).to.equal("0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F");
  });
});
