/**
 * SSRF-hardened fetch for untrusted, user-supplied URLs (skill.md links).
 *
 * - https only, default port only, no credentials in the URL.
 * - Every DNS answer is checked against private / loopback / link-local / reserved ranges
 *   *inside the socket's lookup hook*, so the IP that is validated is the IP that is
 *   connected to (no DNS-rebinding window). IP-literal hosts are checked up front.
 * - Redirects are followed manually (max 3) and each hop is re-validated.
 * - Body is streamed and aborted past `maxBytes`; total timeout per hop.
 */
import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import type { LookupFunction } from "node:net";

export class SafeFetchError extends Error {
  constructor(message: string, public readonly code: string) {
    super(message);
    this.name = "SafeFetchError";
  }
}

const blockList = new net.BlockList();
// IPv4
for (const [addr, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blockList.addSubnet(addr, prefix, "ipv4");
}
// IPv6
for (const [addr, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96], // NAT64 (could embed a private v4)
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  blockList.addSubnet(addr, prefix, "ipv6");
}

export function isBlockedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return blockList.check(ip, "ipv4");
  if (family === 6) {
    const lower = ip.toLowerCase();
    // IPv4-mapped / compatible IPv6 (::ffff:10.0.0.1)
    const mapped = lower.match(/^(?:::ffff:|::)(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return blockList.check(mapped[1], "ipv4");
    return blockList.check(ip, "ipv6");
  }
  return true; // not an IP at all → refuse
}

const safeLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return (callback as (e: NodeJS.ErrnoException | null) => void)(err);
    const list = addresses as dns.LookupAddress[];
    if (list.length === 0) {
      return (callback as (e: Error) => void)(new SafeFetchError(`No DNS records for ${hostname}`, "DNS_EMPTY"));
    }
    const blocked = list.find((a) => isBlockedIp(a.address));
    if (blocked) {
      return (callback as (e: Error) => void)(
        new SafeFetchError(`Refusing to connect to non-public address for ${hostname}`, "BLOCKED_IP"),
      );
    }
    if (options.all) {
      (callback as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    } else {
      (callback as (e: null, a: string, f: number) => void)(null, list[0].address, list[0].family);
    }
  });
};

/** Rewrites common "pretty" Markdown hosting URLs to their raw-content equivalents. */
export function toRawUrl(input: string): string {
  const u = new URL(input);
  if (u.hostname === "github.com") {
    // github.com/{owner}/{repo}/blob/{ref}/{path}  →  raw.githubusercontent.com/{owner}/{repo}/{ref}/{path}
    const m = u.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
    if (m) return `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`;
  }
  if (u.hostname === "gist.github.com") {
    const m = u.pathname.match(/^\/([^/]+)\/([0-9a-f]+)\/?$/i);
    if (m) return `https://gist.githubusercontent.com/${m[1]}/${m[2]}/raw`;
  }
  return u.toString();
}

function validateUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new SafeFetchError("Invalid URL", "INVALID_URL");
  }
  if (u.protocol !== "https:") throw new SafeFetchError("Only https:// URLs are allowed", "PROTOCOL");
  if (u.username || u.password) throw new SafeFetchError("Credentials in URLs are not allowed", "CREDENTIALS");
  if (u.port && u.port !== "443") throw new SafeFetchError("Only the default https port is allowed", "PORT");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && isBlockedIp(host)) {
    throw new SafeFetchError("Refusing to fetch a non-public IP address", "BLOCKED_IP");
  }
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) {
    throw new SafeFetchError("Refusing to fetch an internal hostname", "BLOCKED_HOST");
  }
  return u;
}

interface HopResult {
  status: number;
  location?: string;
  body?: Buffer;
  contentType?: string;
}

function requestOnce(u: URL, maxBytes: number, timeoutMs: number): Promise<HopResult> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      u,
      {
        method: "GET",
        lookup: safeLookup,
        headers: {
          "User-Agent": "GuardianKYA-Auditor/1.0",
          Accept: "text/markdown, text/plain, text/*;q=0.9, */*;q=0.1",
          "Accept-Encoding": "identity",
        },
        timeout: timeoutMs,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ status, location: res.headers.location });
        }
        const declared = Number(res.headers["content-length"] ?? "0");
        if (declared > maxBytes) {
          res.destroy();
          return reject(new SafeFetchError(`Content exceeds ${maxBytes} bytes`, "TOO_LARGE"));
        }
        const chunks: Buffer[] = [];
        let total = 0;
        res.on("data", (chunk: Buffer) => {
          total += chunk.length;
          if (total > maxBytes) {
            res.destroy();
            reject(new SafeFetchError(`Content exceeds ${maxBytes} bytes`, "TOO_LARGE"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () =>
          resolve({ status, body: Buffer.concat(chunks), contentType: String(res.headers["content-type"] ?? "") }),
        );
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new SafeFetchError("Request timed out", "TIMEOUT")));
    req.on("error", (e) => reject(e instanceof SafeFetchError ? e : new SafeFetchError(e.message, "NETWORK")));
    req.end();
  });
}

export async function safeFetchText(
  rawUrl: string,
  { maxBytes = 100 * 1024, timeoutMs = 8000, maxRedirects = 3 } = {},
): Promise<{ finalUrl: string; text: string; contentType: string }> {
  let current = validateUrl(toRawUrl(rawUrl));
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const res = await requestOnce(current, maxBytes, timeoutMs);
    if (res.location) {
      current = validateUrl(new URL(res.location, current).toString());
      continue;
    }
    if (res.status < 200 || res.status >= 300) {
      throw new SafeFetchError(`Upstream responded with HTTP ${res.status}`, "HTTP_STATUS");
    }
    const body = res.body ?? Buffer.alloc(0);
    if (body.includes(0)) throw new SafeFetchError("Response is binary, expected Markdown/text", "BINARY");
    const ct = res.contentType ?? "";
    if (ct && !/^(text\/|application\/(json|octet-stream|x-markdown|markdown))/i.test(ct)) {
      throw new SafeFetchError(`Unsupported content-type: ${ct}`, "CONTENT_TYPE");
    }
    return { finalUrl: current.toString(), text: body.toString("utf8"), contentType: ct };
  }
  throw new SafeFetchError("Too many redirects", "REDIRECTS");
}
