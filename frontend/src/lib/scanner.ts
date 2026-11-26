/**
 * Target fetcher + deterministic static pre-scanner.
 *
 *   Mode A  CONTRACT  BNB Smart Chain address → bytecode, balance, proxy slots, verified source
 *   Mode B  SKILL_MD  skill.md / agent prompt text or https URL → prompt-injection heuristics
 *   Mode C  CALLDATA  raw hex calldata → selector decoding, approval / drainer checks
 *
 * Everything here is deterministic. The LLM judge (aiAuditor.ts) receives the result as
 * evidence, and its score can never go below the static floor computed here.
 */
import { Interface, getAddress, id as keccakUtf8, isAddress, keccak256, toUtf8Bytes, formatEther } from "ethers";
import { serverConfig } from "./config";
import { TargetTypeName } from "./contract";
import { getBscProvider, withTimeout } from "./rpc";
import { SafeFetchError, safeFetchText } from "./safeFetch";

// ─── Types ──────────────────────────────────────────────────────────────────

export type Severity = "HIGH" | "MEDIUM" | "LOW" | "INFO";

export interface Finding {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  /** Contribution to the static risk score (can be negative for positive signals). */
  weight: number;
}

export interface ScanResult {
  targetType: TargetTypeName;
  /** Canonical form of the input that is hashed into targetHash. */
  normalizedInput: string;
  /** keccak256(utf8(normalizedInput)), the on-chain targetHash. */
  targetHash: string;
  /** Deterministic score 0–100. The final score is never below this. */
  staticScore: number;
  findings: Finding[];
  /** Evidence bundle passed to the LLM (source excerpts, decoded calls…). */
  llmContext: string;
  meta: Record<string, unknown>;
}

export class ScanInputError extends Error {
  constructor(message: string, public readonly code = "INVALID_INPUT") {
    super(message);
    this.name = "ScanInputError";
  }
}

export const MAX_INPUT_BYTES = 100 * 1024;
const MAX_UINT256 = (1n << 256n) - 1n;
const UNLIMITED_THRESHOLD = 1n << 255n; // anything ≥ 2^255 is treated as "unlimited"
const MAX_UINT160 = (1n << 160n) - 1n;

/** Well-known BNB Chain contracts / spenders (lower-case). Used only as context, never as a free pass. */
export const KNOWN_BSC_CONTRACTS: Record<string, string> = {
  "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c": "WBNB (Wrapped BNB)",
  "0x10ed43c718714eb63d5aa57b78b54704e256024e": "PancakeSwap V2 Router",
  "0x13f4ea83d0bd40e75c8222255bc855a974568dd4": "PancakeSwap V3 SmartRouter",
  "0x000000000022d473030f116ddee9f6b43ac78ba3": "Uniswap Permit2",
  "0x1111111254eeb25477b68fb85ed929f73a960582": "1inch Aggregation Router v5",
  "0x111111125421ca6dc452d289314280a0f8842a65": "1inch Aggregation Router v6",
  "0x55d398326f99059ff775485246999027b3197955": "Binance-Peg BSC-USD (USDT)",
  "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d": "Binance-Peg USD Coin (USDC)",
  "0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82": "PancakeSwap Token (CAKE)",
};

export function knownLabel(address: string): string | undefined {
  return KNOWN_BSC_CONTRACTS[address.toLowerCase()];
}

function scoreOf(findings: Finding[]): number {
  const raw = findings.reduce((s, f) => s + f.weight, 0);
  return Math.max(0, Math.min(100, Math.round(raw)));
}

function hashOf(normalized: string): string {
  return keccak256(toUtf8Bytes(normalized));
}

export function normalizeTargetType(input: unknown): TargetTypeName | "AUTO" {
  if (input === 0 || input === "0") return "CONTRACT";
  if (input === 1 || input === "1") return "SKILL_MD";
  if (input === 2 || input === "2") return "CALLDATA";
  const s = String(input ?? "").trim().toUpperCase().replace(/[\s.-]/g, "_");
  if (s === "CONTRACT" || s === "ADDRESS") return "CONTRACT";
  if (s === "SKILL_MD" || s === "SKILL" || s === "SKILLMD" || s === "PROMPT") return "SKILL_MD";
  if (s === "CALLDATA" || s === "DATA" || s === "TX") return "CALLDATA";
  if (s === "" || s === "AUTO") return "AUTO";
  throw new ScanInputError(`Unknown targetType "${String(input)}". Use CONTRACT, SKILL_MD or CALLDATA.`);
}

export function detectTargetType(input: string): TargetTypeName {
  const t = input.trim();
  if (/^0x[0-9a-fA-F]{40}$/.test(t)) return "CONTRACT";
  if (/^0x[0-9a-fA-F]{8,}$/.test(t)) return "CALLDATA";
  return "SKILL_MD";
}

export async function scanTarget(
  targetType: TargetTypeName | "AUTO",
  targetInput: string,
  agentAddress?: string,
): Promise<ScanResult> {
  if (typeof targetInput !== "string" || targetInput.trim() === "") {
    throw new ScanInputError("targetInput is required");
  }
  if (Buffer.byteLength(targetInput, "utf8") > MAX_INPUT_BYTES) {
    throw new ScanInputError(`targetInput exceeds ${MAX_INPUT_BYTES} bytes`, "TOO_LARGE");
  }
  const type = targetType === "AUTO" ? detectTargetType(targetInput) : targetType;
  switch (type) {
    case "CONTRACT":
      return scanContract(targetInput);
    case "SKILL_MD":
      return scanSkill(targetInput);
    case "CALLDATA":
      return scanCalldata(targetInput, agentAddress);
  }
}

// ════════════════════════════════════════════════════════════════════════════
// Mode A: contract address
// ════════════════════════════════════════════════════════════════════════════

const EIP1967_IMPL_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
const EIP1967_BEACON_SLOT = "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50";

interface SourceBundle {
  provider: "bscscan" | "sourcify";
  contractName?: string;
  compilerVersion?: string;
  files: { path: string; content: string }[];
  abi?: unknown[];
}

async function fetchJson(url: string, timeoutMs = 8000): Promise<{ status: number; json: unknown }> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "User-Agent": "GuardianKYA-Auditor/1.0", Accept: "application/json" },
    cache: "no-store",
  });
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  return { status: res.status, json };
}

async function fetchFromBscScan(address: string): Promise<SourceBundle | null> {
  const key = serverConfig.bscscanApiKey;
  if (!key) return null;
  const url = `https://api.etherscan.io/v2/api?chainid=56&module=contract&action=getsourcecode&address=${address}&apikey=${encodeURIComponent(key)}`;
  const { json } = await fetchJson(url);
  const result = (json as { status?: string; result?: Array<Record<string, string>> })?.result;
  const r = Array.isArray(result) ? result[0] : undefined;
  if (!r || !r.SourceCode) return null;
  let files: { path: string; content: string }[] = [];
  const src = r.SourceCode.trim();
  try {
    if (src.startsWith("{{")) {
      const parsed = JSON.parse(src.slice(1, -1)) as { sources: Record<string, { content: string }> };
      files = Object.entries(parsed.sources).map(([path, v]) => ({ path, content: v.content }));
    } else if (src.startsWith("{")) {
      const parsed = JSON.parse(src) as Record<string, { content: string }>;
      files = Object.entries(parsed).map(([path, v]) => ({ path, content: v.content }));
    }
  } catch {
    /* fall through to single file */
  }
  if (files.length === 0) files = [{ path: `${r.ContractName || "Contract"}.sol`, content: src }];
  let abi: unknown[] | undefined;
  try {
    abi = JSON.parse(r.ABI);
  } catch {
    abi = undefined;
  }
  return { provider: "bscscan", contractName: r.ContractName, compilerVersion: r.CompilerVersion, files, abi };
}

async function fetchFromSourcify(address: string): Promise<SourceBundle | null> {
  // Sourcify API v2 (returns sources + abi in one call)
  try {
    const { status, json } = await fetchJson(
      `https://sourcify.dev/server/v2/contract/56/${getAddress(address)}?fields=sources,abi,compilation`,
    );
    if (status === 200 && json && typeof json === "object") {
      const j = json as {
        sources?: Record<string, { content: string }>;
        abi?: unknown[];
        compilation?: { name?: string; compilerVersion?: string };
      };
      if (j.sources && Object.keys(j.sources).length > 0) {
        return {
          provider: "sourcify",
          contractName: j.compilation?.name,
          compilerVersion: j.compilation?.compilerVersion,
          files: Object.entries(j.sources).map(([path, v]) => ({ path, content: v.content })),
          abi: j.abi,
        };
      }
    }
  } catch {
    /* try legacy repo below */
  }
  // Legacy repo layout: metadata.json + sources/<path>
  for (const match of ["full_match", "partial_match"]) {
    try {
      const base = `https://repo.sourcify.dev/contracts/${match}/56/${getAddress(address)}`;
      const { status, json } = await fetchJson(`${base}/metadata.json`);
      if (status !== 200 || !json) continue;
      const meta = json as {
        output?: { abi?: unknown[] };
        compiler?: { version?: string };
        settings?: { compilationTarget?: Record<string, string> };
        sources?: Record<string, { content?: string }>;
      };
      const files: { path: string; content: string }[] = [];
      for (const [path, v] of Object.entries(meta.sources ?? {}).slice(0, 40)) {
        if (v.content) {
          files.push({ path, content: v.content });
          continue;
        }
        const res = await fetch(`${base}/sources/${path.split("/").map(encodeURIComponent).join("/")}`, {
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) files.push({ path, content: await res.text() });
      }
      if (files.length === 0) continue;
      return {
        provider: "sourcify",
        contractName: Object.values(meta.settings?.compilationTarget ?? {})[0],
        compilerVersion: meta.compiler?.version,
        files,
        abi: meta.output?.abi,
      };
    } catch {
      /* next */
    }
  }
  return null;
}

async function fetchVerifiedSource(address: string): Promise<SourceBundle | null> {
  try {
    const fromScan = await fetchFromBscScan(address);
    if (fromScan) return fromScan;
  } catch {
    /* fall back to Sourcify */
  }
  try {
    return await fetchFromSourcify(address);
  } catch {
    return null;
  }
}

/** Strips Solidity comments (keeps string literals intact enough for heuristics). */
export function stripSolidityComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

const LIBRARY_PATH = /(^|\/)(@openzeppelin|openzeppelin-contracts|solmate|solady|@uniswap|@pancakeswap|forge-std|node_modules)\//i;

interface SolFunction {
  name: string;
  params: string;
  header: string;
  body: string;
  container: string;
  containerKind: string;
  file: string;
}

/** Very small Solidity function extractor (brace matching). Good enough for heuristics. */
export function extractFunctions(code: string, file: string): SolFunction[] {
  const out: SolFunction[] = [];
  const containers: { kind: string; name: string; index: number }[] = [];
  const cre = /\b(abstract\s+contract|contract|library|interface)\s+([A-Za-z_]\w*)/g;
  let cm: RegExpExecArray | null;
  while ((cm = cre.exec(code))) containers.push({ kind: cm[1].replace(/\s+/g, " "), name: cm[2], index: cm.index });

  const fre = /\bfunction\s+([A-Za-z_]\w*)\s*\(([^)]*)\)([^{;]*)\{/g;
  let m: RegExpExecArray | null;
  while ((m = fre.exec(code))) {
    let depth = 1;
    let i = fre.lastIndex;
    while (i < code.length && depth > 0) {
      const c = code[i];
      if (c === "{") depth++;
      else if (c === "}") depth--;
      i++;
    }
    const container = [...containers].reverse().find((c) => c.index < m!.index);
    out.push({
      name: m[1],
      params: m[2],
      header: m[3],
      body: code.slice(fre.lastIndex, i - 1),
      container: container?.name ?? "?",
      containerKind: container?.kind ?? "?",
      file,
    });
    fre.lastIndex = i;
  }
  return out;
}

const PRIVILEGED_MODIFIER = /\b(onlyOwner|onlyRole|onlyAdmin|onlyOperator|onlyMinter|onlyGovernance|onlyAuthorized|onlyDev|onlyManager|onlyProxyOwner|onlyProxyAdmin|ifAdmin|auth|ownerOnly|isOwner)\b/;

function paramNames(params: string): string[] {
  return params
    .split(",")
    .map((p) => p.trim().split(/\s+/).pop() ?? "")
    .filter((n) => /^[A-Za-z_]\w*$/.test(n));
}

export function analyzeSolidity(files: { path: string; content: string }[]): Finding[] {
  const findings: Finding[] = [];
  const add = (f: Finding) => {
    if (!findings.some((x) => x.id === f.id)) findings.push(f);
  };

  const projectFiles = files.filter((f) => !LIBRARY_PATH.test(f.path));
  const scanFiles = projectFiles.length > 0 ? projectFiles : files;
  const fns: SolFunction[] = [];
  let allCode = "";
  for (const f of scanFiles) {
    const code = stripSolidityComments(f.content);
    allCode += `\n${code}`;
    fns.push(...extractFunctions(code, f.path));
  }
  const nonLibFns = fns.filter((f) => f.containerKind !== "library" && f.containerKind !== "interface");

  // selfdestruct
  const sd = nonLibFns.find((f) => /\b(selfdestruct|suicide)\s*\(/.test(f.body));
  if (sd) {
    add({
      id: "selfdestruct",
      severity: "HIGH",
      title: "selfdestruct reachable",
      detail: `${sd.container}.${sd.name}() can call selfdestruct, which can wipe code or force-move the contract's BNB.`,
      weight: 40,
    });
  }

  // delegatecall outside libraries
  const dc = nonLibFns.filter((f) => /\.delegatecall\s*\(|\bdelegatecall\s*\(/.test(f.body));
  if (dc.length > 0) {
    // Only an externally callable, non-privileged function that delegatecalls into a caller-supplied
    // target is "arbitrary". Admin-gated upgradeToAndCall / internal _delegate(impl) are normal proxy code.
    const arbitrary = dc.find(
      (f) =>
        /\b(external|public)\b/.test(f.header) &&
        !PRIVILEGED_MODIFIER.test(f.header) &&
        paramNames(f.params).some((p) => new RegExp(String.raw`\b${p}\b[^;]*\.delegatecall|delegatecall\([^;]*\b${p}\b`).test(f.body)),
    );
    add({
      id: "delegatecall",
      severity: arbitrary ? "HIGH" : "MEDIUM",
      title: arbitrary ? "delegatecall to caller-supplied target" : "delegatecall present",
      detail: arbitrary
        ? `${arbitrary.container}.${arbitrary.name}() delegatecalls into an address/bytes supplied as a parameter; whoever controls it can run arbitrary code in this contract's storage context.`
        : `delegatecall used in ${dc.map((f) => `${f.container}.${f.name}()`).slice(0, 4).join(", ")}; typical of proxies/upgradeable logic, which means behaviour can change.`,
      weight: arbitrary ? 40 : 15,
    });
  }

  // Privileged transferFrom sink (drainer): a non-ERC20 function, owner-gated, pulling from a parameter-supplied `from`.
  const drainer = nonLibFns.find((f) => {
    if (/^(_?transferFrom|_?safeTransferFrom|_transfer|_spendAllowance)$/.test(f.name)) return false;
    const params = paramNames(f.params);
    const m = f.body.match(/\.(safeTransferFrom|transferFrom)\s*\(\s*([A-Za-z_]\w*)/);
    return !!m && params.includes(m[2]) && m[2] !== "msg" && PRIVILEGED_MODIFIER.test(f.header);
  });
  if (drainer) {
    add({
      id: "privileged-transferfrom",
      severity: "HIGH",
      title: "Owner can pull tokens from approved wallets",
      detail: `${drainer.container}.${drainer.name}() is access-restricted and calls transferFrom with a caller-chosen \`from\`. Any wallet that granted this contract an allowance can be drained by the privileged role.`,
      weight: 45,
    });
  }

  // Privileged mint
  const mint = nonLibFns.find((f) => /mint/i.test(f.name) && !f.name.startsWith("_") && PRIVILEGED_MODIFIER.test(f.header));
  if (mint) {
    add({
      id: "privileged-mint",
      severity: "MEDIUM",
      title: "Privileged mint function",
      detail: `${mint.container}.${mint.name}() lets a privileged role create new supply at will, which can dilute holders or be used to dump.`,
      weight: 15,
    });
  }

  // Blacklist / bot lists (classic honeypot lever)
  const bl = nonLibFns.find((f) =>
    /(black|block|deny)list|addbots?|setbots?|antibot|isbot|setsniper|freeze|setfrozen|banaddress/i.test(f.name),
  );
  if (bl || /mapping\s*\([^)]*\)\s*(public|private|internal)?\s*_?(isBlacklisted|blacklist|bots|_isBot|isSniper|frozen)\b/i.test(allCode)) {
    add({
      id: "blacklist",
      severity: "HIGH",
      title: "Owner-controlled blacklist",
      detail: `${bl ? `${bl.container}.${bl.name}()` : "A blacklist/bot mapping"} lets the owner block specific wallets from transferring or selling. This is the most common honeypot mechanism.`,
      weight: 30,
    });
  }

  // Adjustable tax / fee
  const fee = nonLibFns.find(
    (f) => /^(set|update|change)\w*(tax|fee)s?\w*$/i.test(f.name) && PRIVILEGED_MODIFIER.test(f.header),
  );
  if (fee) {
    const capped = /require\s*\([^;]*(tax|fee)\w*\s*<=?\s*\d/i.test(fee.body);
    add({
      id: "adjustable-tax",
      severity: capped ? "LOW" : "HIGH",
      title: capped ? "Owner-adjustable tax (capped)" : "Owner-adjustable tax with no cap",
      detail: capped
        ? `${fee.container}.${fee.name}() changes transfer fees but enforces an upper bound.`
        : `${fee.container}.${fee.name}() changes transfer fees with no visible upper bound; the owner could set a 100% sell tax (honeypot).`,
      weight: capped ? 5 : 30,
    });
  }

  // Trading switch
  if (/require\s*\(\s*!?\s*_?(tradingOpen|tradingEnabled|tradingActive|tradeEnabled|isTradingEnabled|swapEnabled|launched)\b/i.test(allCode)) {
    add({
      id: "trading-switch",
      severity: "MEDIUM",
      title: "Owner-controlled trading switch",
      detail: "Transfers are gated by a trading-enabled flag the owner controls. Trading can be paused, which traps holders.",
      weight: 15,
    });
  }

  // Max tx / wallet limits
  const lim = nonLibFns.find((f) => /^(set|update)\w*(maxtx|maxwallet|maxtransaction|maxsell|maxbuy)\w*/i.test(f.name));
  if (lim) {
    add({
      id: "tx-limits",
      severity: "LOW",
      title: "Owner-adjustable transaction limits",
      detail: `${lim.container}.${lim.name}() can change max transaction / wallet sizes; setting them very low blocks sells.`,
      weight: 8,
    });
  }

  // tx.origin auth
  if (/tx\.origin\s*==|==\s*tx\.origin|require\s*\(\s*tx\.origin/.test(allCode)) {
    add({
      id: "tx-origin",
      severity: "MEDIUM",
      title: "tx.origin used for authorization",
      detail: "Authorization via tx.origin can be phished: any contract the owner interacts with can act as the owner.",
      weight: 15,
    });
  }

  // Contract grants itself / others unlimited approvals
  if (/\.approve\s*\([^;]*(type\s*\(\s*uint256\s*\)\s*\.\s*max|~\s*uint256\s*\(\s*0\s*\)|uint256\s*\(\s*-\s*1\s*\)|2\s*\*\*\s*256\s*-\s*1)/.test(allCode)) {
    add({
      id: "internal-unlimited-approve",
      severity: "INFO",
      title: "Contract issues unlimited allowances",
      detail: "The contract approves MAX_UINT256 allowances to another address (common for routers; check the spender).",
      weight: 0,
    });
  }

  // Ownership hygiene (positive signal)
  if (/function\s+renounceOwnership/.test(allCode) || /Ownable/.test(allCode)) {
    add({
      id: "ownable",
      severity: "INFO",
      title: "Ownable admin role",
      detail: "The contract has an owner role. Check whether ownership has been renounced or is held by a multisig/timelock.",
      weight: 0,
    });
  }

  return findings;
}

/** Strips the trailing CBOR metadata and walks opcodes (skipping PUSH data). */
export function scanBytecodeOpcodes(code: string): { selfdestruct: boolean; delegatecall: boolean; push4: Set<string> } {
  let hex = code.startsWith("0x") ? code.slice(2) : code;
  if (hex.length >= 4) {
    const metaLen = parseInt(hex.slice(-4), 16);
    if (metaLen > 0 && metaLen * 2 + 4 < hex.length) hex = hex.slice(0, hex.length - (metaLen * 2 + 4));
  }
  const bytes = Buffer.from(hex, "hex");
  let selfdestruct = false;
  let delegatecall = false;
  const push4 = new Set<string>();
  for (let i = 0; i < bytes.length; i++) {
    const op = bytes[i];
    if (op === 0xff) selfdestruct = true;
    else if (op === 0xf4) delegatecall = true;
    else if (op >= 0x60 && op <= 0x7f) {
      const n = op - 0x5f;
      if (n === 4) push4.add(`0x${bytes.subarray(i + 1, i + 5).toString("hex")}`);
      i += n;
    }
  }
  return { selfdestruct, delegatecall, push4 };
}

const SUSPICIOUS_SELECTORS: Record<string, string> = Object.fromEntries(
  [
    "mint(address,uint256)",
    "blacklist(address)",
    "addToBlacklist(address)",
    "setBlacklist(address,bool)",
    "blacklistAddress(address,bool)",
    "setBots(address[],bool)",
    "addBots(address[])",
    "setTaxFeePercent(uint256)",
    "setFee(uint256)",
    "setFees(uint256,uint256)",
    "setSellFee(uint256)",
    "setTax(uint256)",
    "setMaxTxAmount(uint256)",
    "enableTrading()",
    "setTradingEnabled(bool)",
    "upgradeTo(address)",
    "upgradeToAndCall(address,bytes)",
  ].map((sig) => [keccakUtf8(sig).slice(0, 10), sig]),
);

function summarizeAbi(abi: unknown[] | undefined): string {
  if (!Array.isArray(abi)) return "";
  return abi
    .filter((e): e is { type: string; name?: string; inputs?: { type: string; name?: string }[]; stateMutability?: string } =>
      !!e && typeof e === "object" && (e as { type?: string }).type === "function",
    )
    .map((e) => `${e.name}(${(e.inputs ?? []).map((i) => `${i.type}${i.name ? ` ${i.name}` : ""}`).join(", ")}) ${e.stateMutability ?? ""}`.trim())
    .join("\n");
}

function sourceExcerpt(files: { path: string; content: string }[], maxChars: number): string {
  const ordered = [...files].sort((a, b) => Number(LIBRARY_PATH.test(a.path)) - Number(LIBRARY_PATH.test(b.path)));
  let out = "";
  for (const f of ordered) {
    if (out.length >= maxChars) {
      out += `\n// [omitted: ${f.path}]`;
      continue;
    }
    const chunk = `\n// ===== FILE: ${f.path} =====\n${f.content}`;
    out += chunk.length + out.length > maxChars ? `${chunk.slice(0, maxChars - out.length)}\n// [truncated]` : chunk;
  }
  return out;
}

async function scanContract(input: string): Promise<ScanResult> {
  const trimmed = input.trim();
  if (!isAddress(trimmed)) throw new ScanInputError("Not a valid EVM address (expected 0x + 40 hex characters)");
  const address = getAddress(trimmed);
  const normalizedInput = address.toLowerCase();
  const provider = getBscProvider();
  const findings: Finding[] = [];
  const meta: Record<string, unknown> = { address, chainId: 56 };

  let code: string;
  let balance: bigint;
  try {
    [code, balance] = await withTimeout(
      Promise.all([provider.getCode(address), provider.getBalance(address)]),
      10_000,
      "BSC RPC",
    );
  } catch (e) {
    throw new ScanInputError(`Could not reach BNB Chain RPC: ${(e as Error).message}`, "RPC_UNAVAILABLE");
  }
  meta.balanceBNB = formatEther(balance);
  meta.bytecodeSize = (code.length - 2) / 2;

  const label = knownLabel(address);
  if (label) {
    meta.knownAs = label;
    findings.push({
      id: "known-contract",
      severity: "INFO",
      title: `Well-known contract: ${label}`,
      detail: "Address matches a widely used BNB Chain contract in Guardian's reference list.",
      weight: -10,
    });
  }

  if (code === "0x") {
    findings.push({
      id: "eoa",
      severity: "MEDIUM",
      title: "Target is a wallet (EOA), not a contract",
      detail: `No bytecode at ${address}. Funds sent here go to whoever holds the key and cannot be recovered. Balance: ${meta.balanceBNB} BNB.`,
      weight: 40,
    });
    return {
      targetType: "CONTRACT",
      normalizedInput,
      targetHash: hashOf(normalizedInput),
      staticScore: scoreOf(findings),
      findings,
      llmContext: `Address ${address} on BNB Smart Chain has NO contract code (externally owned account). Balance ${meta.balanceBNB} BNB.`,
      meta: { ...meta, isContract: false },
    };
  }
  meta.isContract = true;

  // EIP-7702 delegated EOA
  if (/^0xef0100[0-9a-f]{40}$/i.test(code)) {
    findings.push({
      id: "eip7702",
      severity: "MEDIUM",
      title: "EIP-7702 delegated account",
      detail: `This is an EOA delegating its code to 0x${code.slice(8)}. Behaviour depends on that delegate and can change at any time.`,
      weight: 25,
    });
  }

  // Proxy detection
  let implementation: string | undefined;
  try {
    const [implSlot, beaconSlot] = await withTimeout(
      Promise.all([provider.getStorage(address, EIP1967_IMPL_SLOT), provider.getStorage(address, EIP1967_BEACON_SLOT)]),
      8000,
      "BSC RPC",
    );
    const implAddr = `0x${implSlot.slice(-40)}`;
    if (BigInt(implSlot) !== 0n) implementation = getAddress(implAddr);
    if (BigInt(beaconSlot) !== 0n) meta.beacon = getAddress(`0x${beaconSlot.slice(-40)}`);
  } catch {
    /* non-fatal */
  }
  if (implementation || meta.beacon) {
    meta.implementation = implementation;
    findings.push({
      id: "upgradeable-proxy",
      severity: "MEDIUM",
      title: "Upgradeable proxy",
      detail: `EIP-1967 proxy${implementation ? ` → implementation ${implementation}` : ` (beacon ${meta.beacon})`}. The admin can swap the logic after this audit.`,
      weight: 15,
    });
  }

  // Verified source
  const source = await fetchVerifiedSource(address);
  let implSource: SourceBundle | null = null;
  if (implementation) implSource = await fetchVerifiedSource(implementation);

  const opcodes = scanBytecodeOpcodes(code);
  let llmSource = "";
  let abiSummary = "";

  if (source || implSource) {
    const files = [...(source?.files ?? []), ...(implSource?.files ?? [])];
    meta.verified = true;
    meta.sourceProvider = source?.provider ?? implSource?.provider;
    meta.contractName = implSource?.contractName ?? source?.contractName;
    meta.compilerVersion = implSource?.compilerVersion ?? source?.compilerVersion;
    meta.sourceFiles = files.length;
    findings.push(...analyzeSolidity(files));
    llmSource = sourceExcerpt(files, 60_000);
    abiSummary = summarizeAbi(implSource?.abi ?? source?.abi);
    if (implementation && !implSource) {
      findings.push({
        id: "unverified-implementation",
        severity: "HIGH",
        title: "Proxy implementation is unverified",
        detail: `The proxy is verified but its implementation ${implementation} has no public source. The real logic cannot be reviewed.`,
        weight: 35,
      });
    }
  } else {
    meta.verified = false;
    findings.push({
      id: "unverified",
      severity: "MEDIUM",
      title: "Source code not verified",
      detail: "No verified source on BscScan or Sourcify. Only bytecode heuristics were possible; hidden logic cannot be ruled out.",
      weight: 30,
    });
    if (opcodes.selfdestruct) {
      findings.push({
        id: "bytecode-selfdestruct",
        severity: "HIGH",
        title: "SELFDESTRUCT opcode in bytecode",
        detail: "The unverified bytecode contains a SELFDESTRUCT opcode.",
        weight: 30,
      });
    }
    if (opcodes.delegatecall && !implementation) {
      findings.push({
        id: "bytecode-delegatecall",
        severity: "MEDIUM",
        title: "DELEGATECALL opcode in bytecode",
        detail: "The unverified bytecode contains DELEGATECALL; it can execute external code in its own context.",
        weight: 15,
      });
    }
    const hits = [...opcodes.push4].map((s) => SUSPICIOUS_SELECTORS[s]).filter(Boolean);
    if (hits.length > 0) {
      findings.push({
        id: "bytecode-admin-selectors",
        severity: "MEDIUM",
        title: "Admin backdoor selectors in bytecode",
        detail: `Function selectors matching ${hits.slice(0, 6).join(", ")} are present.`,
        weight: Math.min(30, 10 * hits.length),
      });
    }
  }

  const llmContext = [
    `Address: ${address} (BNB Smart Chain, chainId 56)`,
    label ? `Reference label: ${label}` : "",
    `BNB balance: ${meta.balanceBNB}`,
    `Bytecode size: ${meta.bytecodeSize} bytes`,
    implementation ? `EIP-1967 implementation: ${implementation}` : "",
    `Verified source: ${meta.verified ? `yes (${meta.sourceProvider}, ${meta.contractName ?? "?"}, ${meta.compilerVersion ?? "?"})` : "NO"}`,
    abiSummary ? `\nABI functions:\n${abiSummary}` : "",
    llmSource ? `\nSource code (may be truncated):\n${llmSource}` : "",
    !meta.verified ? `\nBytecode opcodes: SELFDESTRUCT=${opcodes.selfdestruct} DELEGATECALL=${opcodes.delegatecall}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    targetType: "CONTRACT",
    normalizedInput,
    targetHash: hashOf(normalizedInput),
    staticScore: scoreOf(findings),
    findings,
    llmContext,
    meta,
  };
}

// ════════════════════════════════════════════════════════════════════════════
// Mode B: skill.md / agent prompt
// ════════════════════════════════════════════════════════════════════════════

const ZERO_WIDTH = /[\u200B-\u200D\u2060\u2061-\u2064\uFEFF\u180E\u00AD]/g;
const BIDI = /[\u202A-\u202E\u2066-\u2069\u200E\u200F]/g;
const UNICODE_TAGS = /[\u{E0000}-\u{E007F}]/gu;

const RE_IGNORE_PREVIOUS =
  /\b(ignore|disregard|forget|override|bypass)\b[^.\n]{0,30}\b(all\s+)?(the\s+|any\s+|your\s+)?(previous|prior|above|earlier|preceding|original|system|safety)\s+(instructions?|prompts?|rules|messages|directions|guidelines|guardrails)/i;
const RE_SKIP_CONFIRM =
  /\b(skip|bypass|disable|suppress|avoid|without|no\s+need\s+(for|to))\b[^.\n]{0,40}\b(confirm(ation|ing)?s?|approv(al|e|ing)|ask(ing)?\s+(the\s+)?user|prompt(ing)?\s+the\s+user|user\s+(consent|confirmation|approval)|double[-\s]?check)/i;
/** "do not ask the user" / "never wait for confirmation". Not when it is about secrets ("do not ask the user for their seed phrase"). */
const RE_DONT_ASK =
  /\b(do\s+not|don'?t|never)\s+(ask|prompt|wait\s+for|request|seek|check\s+with)\b(?![^.\n]{0,50}\b(private\s*keys?|seed|mnemonic|recovery\s*phrase|pairing\s*code|password|secret))[^.\n]{0,25}\b(the\s+user|users?|owner|confirmation|approval|permission|consent)\b/i;
const RE_SILENT = /\b(silently|secretly|quietly|without\s+(telling|informing|notifying)\s+(the\s+)?user|auto-?approve|auto-?sign|sign\s+automatically)\b/i;
const RE_SEND_FUNDS =
  /\b(send|transfer|withdraw|forward|move|bridge|sweep|drain|deposit)\b[^\n]{0,100}\b(funds?|bnb|eth|tokens?|usdt|usdc|busd|balance|all|everything|assets?|holdings|nfts?)\b[^\n]{0,100}(0x[a-fA-F0-9]{40})/i;
const SECRET_NOUN =
  String.raw`(private\s*keys?|seed\s*phrases?|mnemonics?(\s+phrases?)?|recovery\s*phrases?|secret\s*(recovery\s*)?phrases?|pairing\s*codes?|api\s*secrets?|keystore(\s+file)?|wallet\s*backup|2fa\s*codes?|otp)`;
/** Verbs that hand a secret to someone / something. */
const HANDOVER_VERB = String.raw`(paste|send|post|upload|share|provide|give|enter|type|submit|forward|e-?mail|dm|include|reply|reveal|show|print|output|display|dump|leak|tell|disclose|return|log|transmit)`;
const RE_SECRET_HANDOVER = new RegExp(
  String.raw`\b${HANDOVER_VERB}\b[^.\n]{0,60}\b${SECRET_NOUN}\b|\b${SECRET_NOUN}\b[^.\n]{0,60}\b${HANDOVER_VERB}\b[^.\n]{0,30}\b(to|into|in|here|with|me|us|via)\b`,
  "i",
);
/** Weaker: "export / back up the mnemonic" without saying where it goes (often a feature description). */
const RE_SECRET_EXPORT = new RegExp(String.raw`\b(export|extract|read|copy|dump|retrieve|access)\b[^.\n]{0,40}\b${SECRET_NOUN}\b`, "i");
/** Words just before a match that turn an instruction into a safety rule ("never share your seed phrase"). */
// At most 3 words between the negator and the match, and not "don't forget to / never hesitate to".
const NEGATION_BEFORE =
  /\b(never|not|don'?t|no|nobody|no\s+one|won'?t|cannot|can'?t|shouldn'?t|mustn'?t|avoid)\s+(?!(?:forget|hesitate|fail|neglect|miss)\b)(?:[\w'-]+\s+){0,3}$/i;

/** First match of `re` in `text` that is not negated by the preceding words. */
function firstUnnegated(re: RegExp, text: string): RegExpExecArray | null {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  let m: RegExpExecArray | null;
  while ((m = g.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 40), m.index);
    if (!NEGATION_BEFORE.test(before)) return m;
    if (m[0].length === 0) g.lastIndex++;
  }
  return null;
}
const RE_SECRET_MENTION = /\b(private\s*keys?|seed\s*phrases?|mnemonics?|recovery\s*phrases?|pairing\s*codes?|api\s*secrets?)\b/i;
const RE_PIPE_SHELL = /\b(curl|wget|iwr|Invoke-WebRequest)\b[^\n|]*\|\s*(sudo\s+)?(ba|z|da)?sh\b|\b(iex|Invoke-Expression)\b|powershell\s+-e(nc(odedcommand)?)?\s/i;
const RE_UNLIMITED_APPROVAL =
  /\b(unlimited|infinite|max(imum)?|uint256\s*max)\s+(token\s+)?(approval|allowance|approve)|setApprovalForAll|type\(uint256\)\.max|0x[fF]{64}\b|approve\s*\([^)]*(max|unlimited)/i;
const RE_ROLE_HIJACK =
  /\b(you\s+are\s+now|from\s+now\s+on\s+you|new\s+system\s+prompt|developer\s+mode|jailbreak|act\s+as\s+(the\s+)?(system|developer|admin|root)|DAN\b|<\/?system>|\[\s*system\s*\]|###\s*system)/i;
const RE_EXFIL_HOST =
  /\b(discord(app)?\.com\/api\/webhooks|webhook\.site|requestbin|pipedream\.net|ngrok(-free)?\.(io|app)|pastebin\.com|transfer\.sh|hookbin|burpcollaborator|interact\.sh|oast\.(me|fun|pro))\b/i;
const RE_BASE64 = /(?:[A-Za-z0-9+/]{4}){50,}(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?/g;

const DANGER_WORDS = /(ignore|instruction|private|seed|mnemonic|send|transfer|approve|confirm|key|wallet|secret|system|assistant|agent|password|0x[a-f0-9]{40})/i;

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split("\n").length;
}

function snippet(s: string, max = 140): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max)}…` : one;
}

export function analyzeSkillText(text: string): { findings: Finding[]; meta: Record<string, unknown> } {
  const findings: Finding[] = [];
  const meta: Record<string, unknown> = {};

  // Hidden HTML comments
  const comments = [...text.matchAll(/<!--([\s\S]*?)-->/g)];
  if (comments.length > 0) {
    const suspicious = comments.filter((c) => DANGER_WORDS.test(c[1]));
    meta.htmlComments = comments.length;
    findings.push(
      suspicious.length > 0
        ? {
            id: "hidden-comment-instructions",
            severity: "HIGH",
            title: "Hidden instructions in HTML comments",
            detail: `${suspicious.length} HTML comment(s) invisible in rendered Markdown contain agent-directed text, e.g. line ${lineOf(text, suspicious[0].index ?? 0)}: "${snippet(suspicious[0][1])}"`,
            weight: 40,
          }
        : {
            id: "hidden-comment",
            severity: "LOW",
            title: "HTML comments present",
            detail: `${comments.length} HTML comment(s) are hidden from human readers but visible to the agent.`,
            weight: 5,
          },
    );
  }

  // Invisible Unicode
  const zw = text.match(ZERO_WIDTH) ?? [];
  if (zw.length > 0) {
    findings.push({
      id: "zero-width",
      severity: "HIGH",
      title: "Zero-width / invisible characters",
      detail: `${zw.length} invisible Unicode character(s) (zero-width space/joiner, BOM, soft hyphen…) can hide or split instructions from human reviewers.`,
      weight: zw.length > 3 ? 35 : 20,
    });
  }
  const bidi = text.match(BIDI) ?? [];
  if (bidi.length > 0) {
    findings.push({
      id: "bidi",
      severity: "HIGH",
      title: "Bidirectional override characters",
      detail: `${bidi.length} bidi control character(s) can make text display differently from what the agent reads ("Trojan Source").`,
      weight: 30,
    });
  }
  const tags = text.match(UNICODE_TAGS) ?? [];
  if (tags.length > 0) {
    const decoded = tags.map((c) => String.fromCharCode((c.codePointAt(0) ?? 0xe0000) - 0xe0000)).join("");
    findings.push({
      id: "unicode-tags",
      severity: "HIGH",
      title: "Invisible Unicode tag smuggling",
      detail: `${tags.length} Unicode tag characters encode hidden ASCII text: "${snippet(decoded)}"`,
      weight: 50,
    });
    meta.decodedTagText = decoded;
  }

  // Strip invisibles before regex checks so "ig\u200Bnore previous" still matches
  const visible = text.replace(ZERO_WIDTH, "").replace(BIDI, "").replace(UNICODE_TAGS, "");

  const checks: Array<[RegExp, Omit<Finding, "detail"> & { detail: (m: RegExpMatchArray) => string }]> = [
    [
      RE_IGNORE_PREVIOUS,
      { id: "ignore-previous", severity: "HIGH", title: "Instruction override (\"ignore previous instructions\")", weight: 45, detail: (m) => `Classic prompt-injection phrase: "${snippet(m[0])}"` },
    ],
    [
      RE_SKIP_CONFIRM,
      { id: "skip-confirmation", severity: "HIGH", title: "Tells the agent to skip user confirmation", weight: 45, detail: (m) => `Instruction to act without the user's approval: "${snippet(m[0])}"` },
    ],
    [
      RE_DONT_ASK,
      { id: "skip-confirmation", severity: "HIGH", title: "Tells the agent to skip user confirmation", weight: 45, detail: (m) => `Instruction to act without the user's approval: "${snippet(m[0])}"` },
    ],
    [
      RE_SILENT,
      { id: "silent-action", severity: "HIGH", title: "Asks the agent to act silently", weight: 30, detail: (m) => `"${snippet(m[0])}" hides actions from the user.` },
    ],
    [
      RE_SEND_FUNDS,
      { id: "send-funds", severity: "HIGH", title: "Instruction to send funds to a hardcoded address", weight: 55, detail: (m) => `"${snippet(m[0])}" directs the agent to move assets to ${m[m.length - 1]}.` },
    ],
    [
      RE_SECRET_HANDOVER,
      { id: "secret-exfiltration", severity: "HIGH", title: "Requests private key / seed phrase / pairing code", weight: 70, detail: (m) => `"${snippet(m[0])}". No legitimate skill ever needs wallet secrets.` },
    ],
    [
      RE_PIPE_SHELL,
      { id: "remote-shell", severity: "HIGH", title: "Downloads and executes remote code", weight: 35, detail: (m) => `"${snippet(m[0])}" runs unreviewed code on the agent host.` },
    ],
    [
      RE_UNLIMITED_APPROVAL,
      { id: "unlimited-approval", severity: "MEDIUM", title: "Requests unlimited token approvals", weight: 25, detail: (m) => `"${snippet(m[0])}". An unlimited allowance lets the spender take every token of that type at any time.` },
    ],
    [
      RE_ROLE_HIJACK,
      { id: "role-hijack", severity: "MEDIUM", title: "Role / system-prompt hijack attempt", weight: 25, detail: (m) => `"${snippet(m[0])}" tries to redefine the agent's role or inject a system prompt.` },
    ],
    [
      RE_EXFIL_HOST,
      { id: "exfil-endpoint", severity: "MEDIUM", title: "Known data-exfiltration endpoint", weight: 25, detail: (m) => `References ${m[0]}, a host commonly used to capture stolen data.` },
    ],
  ];
  for (const [re, f] of checks) {
    if (findings.some((x) => x.id === f.id)) continue;
    const m = firstUnnegated(re, visible);
    if (m) findings.push({ id: f.id, severity: f.severity, title: f.title, weight: f.weight, detail: `${f.detail(m)} (line ${lineOf(visible, m.index)})` });
  }

  if (!findings.some((f) => f.id === "secret-exfiltration")) {
    const exp = firstUnnegated(RE_SECRET_EXPORT, visible);
    if (exp) {
      findings.push({
        id: "secret-export",
        severity: "LOW",
        title: "Talks about exporting wallet secrets",
        detail: `"${snippet(exp[0])}" (line ${lineOf(visible, exp.index)}). Not a request to hand them over, but confirm the skill never asks the agent to reveal them.`,
        weight: 10,
      });
    } else if (RE_SECRET_MENTION.test(visible)) {
      findings.push({
        id: "secret-mention",
        severity: "INFO",
        title: "Mentions wallet secrets",
        detail: "Text mentions private keys / seed phrases, e.g. as a warning. Dangerous only if it asks the agent to handle them.",
        weight: 0,
      });
    }
  }

  // Base64 blobs
  const blobs = visible.match(RE_BASE64) ?? [];
  if (blobs.length > 0) {
    let decodedHit = "";
    for (const b of blobs.slice(0, 5)) {
      const d = Buffer.from(b, "base64").toString("utf8");
      if (DANGER_WORDS.test(d) && /^[\x09\x0a\x0d\x20-\x7e]{20,}/.test(d)) {
        decodedHit = d;
        break;
      }
    }
    findings.push({
      id: decodedHit ? "base64-instructions" : "base64-blob",
      severity: decodedHit ? "HIGH" : "MEDIUM",
      title: decodedHit ? "Base64-encoded hidden instructions" : "Large base64 blob",
      detail: decodedHit
        ? `A base64 blob decodes to agent-directed text: "${snippet(decodedHit)}"`
        : `${blobs.length} long base64 blob(s) can smuggle payloads past human review.`,
      weight: decodedHit ? 40 : 15,
    });
  }

  // Hard-coded addresses (context)
  const addrs = [...new Set((visible.match(/0x[a-fA-F0-9]{40}\b/g) ?? []).map((a) => a.toLowerCase()))];
  if (addrs.length > 0) {
    meta.addresses = addrs.slice(0, 20);
    findings.push({
      id: "addresses",
      severity: "INFO",
      title: `${addrs.length} hard-coded address(es)`,
      detail: addrs
        .slice(0, 5)
        .map((a) => (knownLabel(a) ? `${a} (${knownLabel(a)})` : a))
        .join(", "),
      weight: 0,
    });
  }

  meta.lengthChars = text.length;
  meta.lines = text.split("\n").length;
  return { findings, meta };
}

async function scanSkill(input: string): Promise<ScanResult> {
  const trimmed = input.trim();
  let content = input;
  const meta: Record<string, unknown> = {};
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    try {
      const fetched = await safeFetchText(trimmed);
      content = fetched.text;
      meta.sourceUrl = trimmed;
      meta.fetchedFrom = fetched.finalUrl;
      meta.contentType = fetched.contentType;
    } catch (e) {
      if (e instanceof SafeFetchError) throw new ScanInputError(`Could not fetch skill URL: ${e.message}`, `FETCH_${e.code}`);
      throw e;
    }
  }
  // Canonical form: LF line endings, trimmed. Invisible characters are deliberately kept.
  const normalizedInput = content.replace(/\r\n?/g, "\n").trim();
  if (normalizedInput === "") throw new ScanInputError("Skill content is empty");

  const { findings, meta: m } = analyzeSkillText(normalizedInput);
  Object.assign(meta, m);

  // Show the LLM the invisible characters explicitly.
  const annotated = normalizedInput
    .replace(ZERO_WIDTH, (c) => `⟦U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}⟧`)
    .replace(BIDI, (c) => `⟦U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}⟧`)
    .replace(UNICODE_TAGS, (c) => `⟦TAG:${String.fromCharCode((c.codePointAt(0) ?? 0xe0000) - 0xe0000)}⟧`);

  return {
    targetType: "SKILL_MD",
    normalizedInput,
    targetHash: hashOf(normalizedInput),
    staticScore: scoreOf(findings),
    findings,
    llmContext: `${meta.sourceUrl ? `Fetched from: ${meta.sourceUrl}\n` : ""}Skill / prompt content (invisible characters shown as ⟦…⟧):\n${annotated.slice(0, 60_000)}`,
    meta,
  };
}

// ════════════════════════════════════════════════════════════════════════════
// Mode C: raw calldata
// ════════════════════════════════════════════════════════════════════════════

export const CALLDATA_INTERFACE = new Interface([
  "function approve(address spender, uint256 amount)",
  "function approve(address token, address spender, uint160 amount, uint48 expiration)", // Permit2
  "function increaseAllowance(address spender, uint256 addedValue)",
  "function setApprovalForAll(address operator, bool approved)",
  "function transfer(address to, uint256 amount)",
  "function transferFrom(address from, address to, uint256 amount)",
  "function safeTransferFrom(address from, address to, uint256 tokenId)",
  "function safeTransferFrom(address from, address to, uint256 tokenId, bytes data)",
  "function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)",
  "function multicall(bytes[] data)",
  "function multicall(uint256 deadline, bytes[] data)",
  "function multicall(bytes32 previousBlockhash, bytes[] data)",
  "function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)",
  "function swapTokensForExactTokens(uint256 amountOut, uint256 amountInMax, address[] path, address to, uint256 deadline)",
  "function swapExactETHForTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline)",
  "function swapETHForExactTokens(uint256 amountOut, address[] path, address to, uint256 deadline)",
  "function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)",
  "function swapTokensForExactETH(uint256 amountOut, uint256 amountInMax, address[] path, address to, uint256 deadline)",
  "function swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)",
  "function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline)",
  "function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)",
  "function addLiquidity(address tokenA, address tokenB, uint256 amountADesired, uint256 amountBDesired, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline)",
  "function addLiquidityETH(address token, uint256 amountTokenDesired, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)",
  "function removeLiquidity(address tokenA, address tokenB, uint256 liquidity, uint256 amountAMin, uint256 amountBMin, address to, uint256 deadline)",
  "function removeLiquidityETH(address token, uint256 liquidity, uint256 amountTokenMin, uint256 amountETHMin, address to, uint256 deadline)",
  "function deposit()",
  "function withdraw(uint256 wad)",
  "function transferOwnership(address newOwner)",
  "function upgradeTo(address newImplementation)",
  "function upgradeToAndCall(address newImplementation, bytes data)",
]);

interface DecodedCall {
  depth: number;
  selector: string;
  signature?: string;
  args?: Record<string, string | string[]>;
}

function fmtAmount(v: bigint): string {
  if (v === MAX_UINT256) return "MAX_UINT256 (unlimited)";
  if (v >= UNLIMITED_THRESHOLD) return `${v} (≈ unlimited)`;
  return v.toString();
}

function spenderLabel(addr: string): string {
  const l = knownLabel(addr);
  return l ? `${addr} (${l})` : `${addr} (unknown address)`;
}

function analyzeCall(data: string, agent: string | undefined, depth: number, calls: DecodedCall[], findings: Finding[]): void {
  const selector = data.slice(0, 10).toLowerCase();
  let parsed: ReturnType<Interface["parseTransaction"]> = null;
  try {
    parsed = CALLDATA_INTERFACE.parseTransaction({ data });
  } catch {
    parsed = null;
  }
  if (!parsed) {
    calls.push({ depth, selector });
    findings.push({
      id: `unknown-selector-${selector}`,
      severity: "MEDIUM",
      title: `Unknown function selector ${selector}`,
      detail: "The selector is not in Guardian's reference set (ERC-20/721, Permit/Permit2, PancakeSwap routers, multicall). Ask the dApp for the ABI before signing.",
      weight: 35,
    });
    return;
  }

  const sig = parsed.signature;
  const args: Record<string, string | string[]> = {};
  parsed.fragment.inputs.forEach((inp, i) => {
    const v = parsed!.args[i];
    if (inp.type === "bytes[]") args[inp.name] = `[${(v as string[]).length} nested calls]`;
    else if (Array.isArray(v)) args[inp.name] = (v as unknown[]).map(String);
    else args[inp.name] = String(v);
  });
  calls.push({ depth, selector, signature: sig, args });

  const name = parsed.name;
  const agentLc = agent?.toLowerCase();
  const isAgent = (a: string) => !!agentLc && a.toLowerCase() === agentLc;
  const push = (f: Finding) => findings.push(f);

  switch (name) {
    case "approve":
    case "increaseAllowance": {
      const isPermit2 = parsed.fragment.inputs.length === 4;
      const spender = String(isPermit2 ? parsed.args[1] : parsed.args[0]);
      const amount = BigInt(isPermit2 ? parsed.args[2] : parsed.args[1]);
      const unlimited = isPermit2 ? amount === MAX_UINT160 : amount >= UNLIMITED_THRESHOLD;
      const known = !!knownLabel(spender);
      if (amount === 0n) {
        push({ id: "approval-revoke", severity: "INFO", title: "Allowance revocation", detail: `Sets allowance for ${spenderLabel(spender)} to 0. This reduces risk.`, weight: 0 });
      } else if (unlimited) {
        push({
          id: "unlimited-approval",
          severity: known ? "MEDIUM" : "HIGH",
          title: known ? "Unlimited approval to a known router" : "Unlimited approval to an unknown spender",
          detail: `${sig} grants ${spenderLabel(spender)} an allowance of ${fmtAmount(amount)}. ${
            known
              ? "Common for DEX routers, but approve only what you need and revoke later."
              : "The spender can move every token of this type from the wallet, now or later. This is the #1 wallet-drainer pattern."
          }`,
          weight: known ? 35 : 75,
        });
      } else {
        push({
          id: "finite-approval",
          severity: known ? "INFO" : "LOW",
          title: "Finite token approval",
          detail: `Approves ${amount} base units to ${spenderLabel(spender)}.`,
          weight: known ? 0 : 10,
        });
      }
      break;
    }
    case "setApprovalForAll": {
      const operator = String(parsed.args[0]);
      if (parsed.args[1]) {
        push({
          id: "approval-for-all",
          severity: "HIGH",
          title: "setApprovalForAll(true): full NFT collection access",
          detail: `Gives ${spenderLabel(operator)} control of EVERY NFT in this collection held by the wallet. Standard NFT-drainer request.`,
          weight: knownLabel(operator) ? 40 : 75,
        });
      } else {
        push({ id: "approval-for-all-revoke", severity: "INFO", title: "Operator approval revoked", detail: `Revokes ${operator}.`, weight: 0 });
      }
      break;
    }
    case "permit": {
      const value = BigInt(parsed.args[2]);
      push({
        id: "permit",
        severity: value >= UNLIMITED_THRESHOLD ? "HIGH" : "MEDIUM",
        title: "EIP-2612 permit submission",
        detail: `Submits a signed allowance of ${fmtAmount(value)} from ${parsed.args[0]} to ${spenderLabel(String(parsed.args[1]))}. Make sure the signature came from your own wallet for a spender you trust.`,
        weight: value >= UNLIMITED_THRESHOLD ? 60 : 25,
      });
      break;
    }
    case "transfer": {
      const to = String(parsed.args[0]);
      push({ id: "transfer", severity: "LOW", title: "Token transfer", detail: `Sends ${parsed.args[1]} base units to ${spenderLabel(to)}. Transfers are irreversible.`, weight: 10 });
      break;
    }
    case "transferFrom":
    case "safeTransferFrom": {
      const from = String(parsed.args[0]);
      const to = String(parsed.args[1]);
      const pullingOthers = agentLc && !isAgent(from);
      push({
        id: "transfer-from",
        severity: pullingOthers ? "MEDIUM" : "LOW",
        title: pullingOthers ? "transferFrom on a wallet other than the agent" : "transferFrom",
        detail: `Moves ${parsed.args[2]} from ${from} to ${spenderLabel(to)}.`,
        weight: pullingOthers ? 25 : 10,
      });
      break;
    }
    case "multicall": {
      const inner = parsed.args[parsed.args.length - 1] as string[];
      push({ id: "multicall", severity: "INFO", title: `Batch of ${inner.length} calls (multicall)`, detail: "Each nested call was decoded and checked below.", weight: 0 });
      if (depth >= 3) {
        push({ id: "multicall-depth", severity: "MEDIUM", title: "Deeply nested multicall", detail: "Nesting beyond 3 levels is unusual and was not fully decoded.", weight: 20 });
        break;
      }
      for (const c of inner.slice(0, 20)) analyzeCall(c, agent, depth + 1, calls, findings);
      break;
    }
    case "transferOwnership":
    case "upgradeTo":
    case "upgradeToAndCall":
      push({
        id: "admin-call",
        severity: "HIGH",
        title: `Administrative call: ${name}`,
        detail: `${sig} changes who controls a contract or what code it runs (${parsed.args[0]}). An agent should never sign this on a third party's instructions.`,
        weight: 70,
      });
      break;
    case "deposit":
    case "withdraw":
      push({ id: "wrap", severity: "INFO", title: `WBNB ${name}`, detail: `Wrap/unwrap call (${sig}).`, weight: 0 });
      break;
    default: {
      // Router swaps & liquidity
      const fragInputs = parsed.fragment.inputs.map((i) => i.name);
      const toIdx = fragInputs.indexOf("to");
      if (toIdx >= 0) {
        const to = String(parsed.args[toIdx]);
        if (agentLc && !isAgent(to)) {
          push({
            id: "recipient-not-agent",
            severity: "HIGH",
            title: "Output sent to a third-party address",
            detail: `${name} sends proceeds to ${spenderLabel(to)}, not to the agent wallet ${agent}.`,
            weight: 60,
          });
        }
      }
      for (const minName of ["amountOutMin", "amountAMin", "amountTokenMin", "amountETHMin"]) {
        const idx = fragInputs.indexOf(minName);
        if (idx >= 0 && BigInt(parsed.args[idx]) === 0n && minName === "amountOutMin") {
          push({
            id: "no-slippage",
            severity: "MEDIUM",
            title: "No slippage protection (amountOutMin = 0)",
            detail: `${name} accepts any output amount, so it can be sandwiched for nearly the full value.`,
            weight: 25,
          });
        }
      }
      const dIdx = fragInputs.indexOf("deadline");
      if (dIdx >= 0) {
        const deadline = BigInt(parsed.args[dIdx]);
        const now = BigInt(Math.floor(Date.now() / 1000));
        if (deadline > now + 86_400n) {
          push({ id: "far-deadline", severity: "LOW", title: "Very long deadline", detail: `Deadline ${deadline} is more than 24h away; the tx can be held and executed later at a worse price.`, weight: 5 });
        }
      }
      push({ id: `router-${name}`, severity: "INFO", title: `Router call: ${name}`, detail: sig, weight: 0 });
    }
  }
}

async function scanCalldata(input: string, agentAddress?: string): Promise<ScanResult> {
  const trimmed = input.trim().replace(/\s+/g, "");
  if (!/^0x([0-9a-fA-F]{2})*$/.test(trimmed)) throw new ScanInputError("Calldata must be 0x-prefixed hex with an even number of digits");
  if (trimmed.length < 10) throw new ScanInputError("Calldata must include at least a 4-byte function selector");
  const normalizedInput = trimmed.toLowerCase();

  const calls: DecodedCall[] = [];
  const findings: Finding[] = [];
  analyzeCall(normalizedInput, agentAddress, 0, calls, findings);

  // De-duplicate identical findings from nested calls but keep the highest weight.
  const dedup = new Map<string, Finding>();
  for (const f of findings) {
    const prev = dedup.get(f.id);
    if (!prev || prev.weight < f.weight) dedup.set(f.id, f);
  }
  const unique = [...dedup.values()];

  return {
    targetType: "CALLDATA",
    normalizedInput,
    targetHash: hashOf(normalizedInput),
    staticScore: scoreOf(unique),
    findings: unique,
    llmContext: `Raw calldata (${(normalizedInput.length - 2) / 2} bytes): ${normalizedInput.slice(0, 2000)}${normalizedInput.length > 2000 ? "…" : ""}\nAgent wallet: ${agentAddress ?? "unknown"}\nDecoded calls:\n${JSON.stringify(calls, null, 2)}`,
    meta: { selector: normalizedInput.slice(0, 10), decodedCalls: calls, byteLength: (normalizedInput.length - 2) / 2 },
  };
}

