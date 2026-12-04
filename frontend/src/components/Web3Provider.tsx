"use client";

/**
 * App-wide providers: wagmi (BNB Smart Chain, injected wallets only), TanStack Query, and the
 * Guardian session context (Demo Mode, the skill dialog, and the read-only watch address).
 * The header bar lives in AppHeader.tsx and reads from here.
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider } from "wagmi";
import type { Address } from "viem";
import { MotionConfig } from "motion/react";
import { wagmiConfig } from "@/lib/wagmi";

interface GuardianSession {
  /** Demo Mode: run the scanner and browse the UI without a .ai Agent ID. Never records on-chain. */
  demoMode: boolean;
  setDemoMode: (on: boolean) => void;
  /** The "Add Guardian KYA to your AI agent" dialog, opened from the header or the hero. */
  skillOpen: boolean;
  setSkillOpen: (open: boolean) => void;
  /**
   * Read-only Watch Mode: one 0x address the user typed in (usually their Binance Agentic Wallet,
   * which cannot connect to a browser extension). Null shows the connected wallet instead.
   * It is only ever an address the user already knows: there is no directory to browse.
   */
  watchAddress: Address | null;
  setWatchAddress: (address: Address | null) => void;
}

const GuardianSessionContext = createContext<GuardianSession>({
  demoMode: false,
  setDemoMode: () => {},
  skillOpen: false,
  setSkillOpen: () => {},
  watchAddress: null,
  setWatchAddress: () => {},
});

export function useGuardianSession(): GuardianSession {
  return useContext(GuardianSessionContext);
}

export function Web3Provider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: false, retry: 1 } },
      }),
  );
  const [demoMode, setDemoMode] = useState(false);
  const [skillOpen, setSkillOpen] = useState(false);
  const [watchAddress, setWatchAddress] = useState<Address | null>(null);
  const session = useMemo(
    () => ({ demoMode, setDemoMode, skillOpen, setSkillOpen, watchAddress, setWatchAddress }),
    [demoMode, skillOpen, watchAddress],
  );

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <GuardianSessionContext value={session}>
          <MotionConfig reducedMotion="user">{children}</MotionConfig>
        </GuardianSessionContext>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
