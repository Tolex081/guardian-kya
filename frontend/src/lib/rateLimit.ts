/**
 * Best-effort, in-memory fixed-window rate limiter keyed by client IP.
 * Per serverless instance only (no shared store, no user sessions). It exists to stop a single
 * client from burning the LLM budget; put a real limiter (e.g. Vercel WAF / Upstash) in front
 * for production traffic.
 */
const windows = new Map<string, { start: number; count: number }>();

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

export function rateLimit(key: string, limit: number, windowMs = 60_000): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (windows.size > 5000) {
    for (const [k, w] of windows) if (now - w.start > windowMs) windows.delete(k);
  }
  const w = windows.get(key);
  if (!w || now - w.start > windowMs) {
    windows.set(key, { start: now, count: 1 });
    return { ok: true, retryAfterSec: 0 };
  }
  w.count++;
  if (w.count > limit) return { ok: false, retryAfterSec: Math.ceil((w.start + windowMs - now) / 1000) };
  return { ok: true, retryAfterSec: 0 };
}
