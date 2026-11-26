/**
 * Deploy GuardianKYA.
 *
 *   npx hardhat run scripts/deploy.ts --network bscTestnet   (chainId 97)
 *   npx hardhat run scripts/deploy.ts --network bsc          (chainId 56)
 *
 * Env (see .env.example):
 *   DEPLOYER_PRIVATE_KEY        required on live networks
 *   ATTESTATION_SIGNER_ADDRESS  required (analyzer public signing address)
 *   OWNER_ADDRESS               optional, defaults to deployer
 *   AGENT_ID_CONTRACT           testnet/local only; if empty a MockAgentID is deployed
 */
import { ethers, network, run } from "hardhat";

const OFFICIAL_AGENT_ID = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F";
const BSC_MAINNET = 56n;
const LOCAL_CHAINS = new Set([31337n, 1337n]);

async function verify(address: string, constructorArguments: unknown[]) {
  try {
    await run("verify:verify", { address, constructorArguments });
    console.log(`  verified ${address}`);
  } catch (err: any) {
    console.warn(`  verification skipped/failed for ${address}: ${err?.message ?? err}`);
  }
}

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("No deployer account. Set DEPLOYER_PRIVATE_KEY in .env");

  const { chainId } = await ethers.provider.getNetwork();
  const isMainnet = chainId === BSC_MAINNET;
  const isLocal = LOCAL_CHAINS.has(chainId);

  const signerAddress = process.env.ATTESTATION_SIGNER_ADDRESS || (isLocal ? deployer.address : "");
  if (!ethers.isAddress(signerAddress)) throw new Error("ATTESTATION_SIGNER_ADDRESS is missing or invalid");
  const ownerAddress = process.env.OWNER_ADDRESS || deployer.address;
  if (!ethers.isAddress(ownerAddress)) throw new Error("OWNER_ADDRESS is invalid");

  console.log(`Network:   ${network.name} (chainId ${chainId})`);
  console.log(`Deployer:  ${deployer.address}`);
  console.log(`Balance:   ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} BNB`);
  console.log(`Owner:     ${ownerAddress}`);
  console.log(`Signer:    ${signerAddress}`);

  if (isMainnet) {
    const code = await ethers.provider.getCode(OFFICIAL_AGENT_ID);
    if (code === "0x") throw new Error(`No code at official Agent ID contract ${OFFICIAL_AGENT_ID}`);
  }

  const factory = await ethers.getContractFactory("GuardianKYA");
  const kya = await factory.deploy(ownerAddress, signerAddress);
  await kya.waitForDeployment();
  const kyaAddress = await kya.getAddress();
  console.log(`GuardianKYA deployed: ${kyaAddress}`);

  let agentIdAddress = OFFICIAL_AGENT_ID;
  let mockDeployed = false;

  if (!isMainnet) {
    const override = process.env.AGENT_ID_CONTRACT;
    if (override && ethers.isAddress(override)) {
      agentIdAddress = override;
    } else {
      const mock = await (await ethers.getContractFactory("MockAgentID")).deploy();
      await mock.waitForDeployment();
      agentIdAddress = await mock.getAddress();
      mockDeployed = true;
      console.log(`MockAgentID deployed: ${agentIdAddress} (TEST ONLY)`);
    }

    if (ownerAddress.toLowerCase() === deployer.address.toLowerCase()) {
      await (await kya.setAgentIdContract(agentIdAddress)).wait();
      console.log(`agentIdContract set to ${agentIdAddress}`);
    } else {
      console.warn(`Owner != deployer: owner must call setAgentIdContract(${agentIdAddress}) manually.`);
    }
  }

  console.log("\nSummary");
  console.log(JSON.stringify({ chainId: Number(chainId), GuardianKYA: kyaAddress, agentIdContract: agentIdAddress, owner: ownerAddress, attestationSigner: signerAddress }, null, 2));

  if (!isLocal && (process.env.BSCSCAN_API_KEY || process.env.ETHERSCAN_API_KEY)) {
    console.log("\nWaiting for confirmations before BscScan verification...");
    await kya.deploymentTransaction()?.wait(5);
    await verify(kyaAddress, [ownerAddress, signerAddress]);
    if (mockDeployed) await verify(agentIdAddress, []);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
