import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";

dotenv.config();

const DEPLOYER_PRIVATE_KEY = process.env.DEPLOYER_PRIVATE_KEY ?? "";
const accounts = DEPLOYER_PRIVATE_KEY ? [DEPLOYER_PRIVATE_KEY] : [];

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      viaIR: true,
      evmVersion: "cancun",
    },
  },
  networks: {
    // HARDHAT_CHAIN_ID lets test/MainnetLock.test.ts simulate BSC mainnet (56) locally.
    hardhat: { chainId: Number(process.env.HARDHAT_CHAIN_ID ?? 31337) },
    bsc: {
      url: process.env.BSC_MAINNET_RPC_URL ?? "https://bsc-dataseed.binance.org/",
      chainId: 56,
      accounts,
    },
    bscTestnet: {
      url: process.env.BSC_TESTNET_RPC_URL ?? "https://data-seed-prebsc-1-s1.binance.org:8545/",
      chainId: 97,
      accounts,
    },
  },
  // BscScan verification goes through the Etherscan V2 multichain API (one key for all chains).
  etherscan: {
    apiKey: process.env.BSCSCAN_API_KEY ?? process.env.ETHERSCAN_API_KEY ?? "",
  },
  sourcify: { enabled: false },
  gasReporter: { enabled: process.env.REPORT_GAS === "true", currency: "USD" },
};

export default config;
