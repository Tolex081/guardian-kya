"use client";

/**
 * App-wide providers: wagmi (BNB Smart Chain, injected wallets only), TanStack Query, and the
 * Guardian session context (Demo Mode). The header bar lives in AppHeader.tsx and reads from here.
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider } from "wagmi";
import { wagmiConfig } from "@/lib/wagmi";

interface GuardianSession {
  /** Demo Mode: run the scanner and browse the UI without a .ai Agent ID. Never records on-chain. */
  demoMode: boolean;
  setDemoMode: (on: boolean) => void;
}

const GuardianSessionContext = createContext<GuardianSession>({ demoMode: false, setDemoMode: () => {} });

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
  const session = useMemo(() => ({ demoMode, setDemoMode }), [demoMode]);

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <GuardianSessionContext value={session}>{children}</GuardianSessionContext>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
