/**
 * wagmi config for the dApp (client side). Injected EIP-1193 wallets only: the generic
 * `injected()` connector plus EIP-6963 discovery of installed browser extensions (Binance
 * Wallet, MetaMask, Rabby, Trust Wallet...). No WalletConnect, QR or pairing-code connectors,
 * per Guardian KYA compliance rules.
 */
import { createConfig, fallback, http } from "wagmi";
import { bsc, bscTestnet, hardhat } from "wagmi/chains";
import { injected } from "wagmi/connectors";
import { getAddress, isAddress, type Address } from "viem";

/** Chain GuardianKYA is deployed on: 56 mainnet (default), 97 testnet, 31337 local Hardhat. */
export const GUARDIAN_CHAIN_ID = Number(process.env.NEXT_PUBLIC_GUARDIAN_CHAIN_ID ?? "56") as 56 | 97 | 31337;

const rawGuardianAddress = process.env.NEXT_PUBLIC_GUARDIAN_KYA_ADDRESS ?? "";
/** Deployed GuardianKYA address, or undefined until the contract is deployed. */
export const GUARDIAN_KYA_ADDRESS: Address | undefined = isAddress(rawGuardianAddress)
  ? getAddress(rawGuardianAddress)
  : undefined;

// The local Hardhat chain is only registered when the app is explicitly pointed at it.
const chains = (
  GUARDIAN_CHAIN_ID === 31337 ? [bsc, bscTestnet, hardhat] : [bsc, bscTestnet]
) as unknown as readonly [typeof bsc, typeof bscTestnet, typeof hardhat];

/**
 * Public RPCs tried in order. Some networks cannot resolve Binance's own RPC hosts (DNS blocks),
 * so every chain gets backups from other operators; the configured URL, if any, goes first.
 * These carry only reads (Agent ID check, passport, history, pre-sign simulation, receipts).
 * Transactions are signed and sent by the user's own wallet over its own RPC.
 */
const BSC_RPCS = [
  "https://bsc-dataseed1.defibit.io/",
  "https://bsc-rpc.publicnode.com/",
  "https://bsc-dataseed.binance.org/",
];
const BSC_TESTNET_RPCS = [
  "https://bsc-testnet-rpc.publicnode.com/",
  "https://data-seed-prebsc-1-s1.binance.org:8545/",
];

/** Fail over quickly: a blocked host should cost seconds, not the default 10 s x 3 retries. */
function rpcList(preferred: string | undefined, defaults: string[]) {
  const urls = [...new Set([preferred, ...defaults].filter((u): u is string => !!u))];
  return fallback(urls.map((url) => http(url, { timeout: 6_000, retryCount: 1 })));
}

export const wagmiConfig = createConfig({
  chains,
  connectors: [injected({ shimDisconnect: true })],
  multiInjectedProviderDiscovery: true,
  transports: {
    [bsc.id]: rpcList(process.env.NEXT_PUBLIC_BSC_RPC_URL, BSC_RPCS),
    [bscTestnet.id]: rpcList(process.env.NEXT_PUBLIC_BSC_TESTNET_RPC_URL, BSC_TESTNET_RPCS),
    [hardhat.id]: http(process.env.NEXT_PUBLIC_LOCAL_RPC_URL || "http://127.0.0.1:8545"),
  },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof wagmiConfig;
  }
}

export const GUARDIAN_CHAIN = GUARDIAN_CHAIN_ID === 97 ? bscTestnet : GUARDIAN_CHAIN_ID === 31337 ? hardhat : bsc;

/** Human label for the GuardianKYA chain (viem calls 97 "Binance Smart Chain Testnet"). */
export const GUARDIAN_CHAIN_LABEL =
  GUARDIAN_CHAIN_ID === 97 ? "BNB Smart Chain Testnet" : GUARDIAN_CHAIN_ID === 31337 ? "Local Hardhat" : "BNB Smart Chain";

/** Explorer base URL for GuardianKYA transactions, or null on a local chain. */
export const EXPLORER_URL: string | null =
  GUARDIAN_CHAIN_ID === 97 ? "https://testnet.bscscan.com" : GUARDIAN_CHAIN_ID === 31337 ? null : "https://bscscan.com";
