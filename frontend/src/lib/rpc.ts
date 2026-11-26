import { JsonRpcProvider, Network } from "ethers";
import { serverConfig } from "./config";
import { BSC_MAINNET_CHAIN_ID } from "./contract";

let bscProvider: JsonRpcProvider | undefined;
let guardianProvider: JsonRpcProvider | undefined;

/** Provider for inspecting audit targets on BNB Smart Chain mainnet. */
export function getBscProvider(): JsonRpcProvider {
  if (!bscProvider) {
    bscProvider = new JsonRpcProvider(serverConfig.bscRpcUrl, BSC_MAINNET_CHAIN_ID, {
      staticNetwork: Network.from(BSC_MAINNET_CHAIN_ID),
      batchMaxCount: 1,
    });
  }
  return bscProvider;
}

/** Provider for the chain hosting the GuardianKYA deployment (56 / 97 / 31337). */
export function getGuardianProvider(): JsonRpcProvider {
  if (!guardianProvider) {
    const chainId = serverConfig.guardianChainId;
    if (chainId === BSC_MAINNET_CHAIN_ID && serverConfig.guardianRpcUrl === serverConfig.bscRpcUrl) {
      guardianProvider = getBscProvider();
    } else {
      guardianProvider = new JsonRpcProvider(serverConfig.guardianRpcUrl, chainId, {
        staticNetwork: Network.from(chainId),
        batchMaxCount: 1,
      });
    }
  }
  return guardianProvider;
}

export async function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
