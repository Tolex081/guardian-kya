/**
 * Server-side configuration, read lazily from process.env so `next build` never
 * needs secrets. Import only from server code (API routes, lib/*.ts used by them).
 */

export type AiProvider = "anthropic" | "openai" | "none";

function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export const serverConfig = {
  /** RPC used to inspect audit TARGETS. Always BNB Smart Chain mainnet. */
  get bscRpcUrl() {
    return env("BSC_RPC_URL") ?? "https://bsc-dataseed.binance.org/";
  },
  /** RPC of the chain where GuardianKYA is deployed (defaults to the BSC mainnet RPC). */
  get guardianRpcUrl() {
    return env("GUARDIAN_RPC_URL") ?? this.bscRpcUrl;
  },
  /** Chain id of the GuardianKYA deployment: 56 mainnet, 97 testnet, 31337 local Hardhat. */
  get guardianChainId(): number {
    return Number(env("GUARDIAN_CHAIN_ID") ?? "56");
  },
  /** Deployed GuardianKYA address. Unset until the contract is deployed. */
  get guardianAddress(): string | undefined {
    return env("GUARDIAN_KYA_ADDRESS");
  },
  get signerPrivateKey(): string | undefined {
    return env("ATTESTATION_SIGNER_PRIVATE_KEY");
  },
  get bscscanApiKey(): string | undefined {
    return env("BSCSCAN_API_KEY");
  },
  get aiProvider(): AiProvider {
    const p = (env("AI_PROVIDER") ?? "anthropic").toLowerCase();
    if (p === "openai" || p === "none") return p;
    return "anthropic";
  },
  get llmApiKey(): string | undefined {
    return env("LLM_API_KEY") ?? (this.aiProvider === "anthropic" ? env("ANTHROPIC_API_KEY") : env("OPENAI_API_KEY"));
  },
  get llmModel(): string | undefined {
    return env("LLM_MODEL");
  },
  /** Base URL for the OpenAI-compatible provider (OpenAI, OpenRouter, Together, Groq, local vLLM...). */
  get llmBaseUrl(): string {
    return env("LLM_BASE_URL") ?? "https://api.openai.com/v1";
  },
  /**
   * Local-dev escape hatch: skip the Agent ID gate so the API can be exercised from wallets
   * that hold no Agent ID. Ignored when NODE_ENV === "production". An attestation signed in
   * this mode still reverts on-chain with NoAgentIDHeld(), because the contract re-checks.
   */
  get devSkipAgentIdCheck(): boolean {
    return process.env.NODE_ENV !== "production" && env("DEV_SKIP_AGENT_ID_CHECK") === "true";
  },
  get rateLimitPerMinute(): number {
    return Number(env("AUDIT_RATE_LIMIT_PER_MINUTE") ?? "10");
  },
  /**
   * Demo Mode lets visitors without a .ai Agent ID run the scanner. Demo requests skip the
   * Agent ID gate but NEVER receive an attestation signature, so nothing can be recorded on-chain.
   * They have their own, stricter per-IP limit because they still spend RPC calls and LLM tokens.
   */
  get demoModeEnabled(): boolean {
    return env("DEMO_MODE_ENABLED") !== "false";
  },
  get demoRateLimitPerMinute(): number {
    return Number(env("DEMO_RATE_LIMIT_PER_MINUTE") ?? "5");
  },
};
