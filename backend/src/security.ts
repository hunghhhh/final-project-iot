import crypto from "node:crypto";

export const SCADA_API_TOKEN = process.env.SCADA_API_TOKEN || "scada-ot-demo-2026";

export type SecurityThreatType =
  | "sql_injection"
  | "xss"
  | "path_traversal"
  | "unauthorized_control"
  | "rate_limit_flood";

export interface PayloadInspectionResult {
  threat: "sql_injection" | "xss" | "path_traversal";
  riskScore: number;
}

const rateBuckets = new Map<string, number[]>();
let rateCheckOps = 0;

/**
 * Constant-time token validation to guard OT control endpoints & Socket.IO events.
 */
export function isAuthorizedToken(token: unknown): boolean {
  if (typeof token !== "string" || token.length === 0) return false;
  const providedBuf = Buffer.from(token, "utf8");
  const expectedBuf = Buffer.from(SCADA_API_TOKEN, "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Sliding-window rate limiter keyed by client IP or Socket.IO session.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; count: number } {
  const now = Date.now();
  const cutoff = now - windowMs;

  const existing = rateBuckets.get(key) ?? [];
  const active = existing.filter((ts) => ts > cutoff);
  active.push(now);
  rateBuckets.set(key, active);

  // Periodically evict stale keys to keep memory bounded
  rateCheckOps += 1;
  if (rateCheckOps >= 200) {
    rateCheckOps = 0;
    for (const [k, timestamps] of rateBuckets.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        rateBuckets.delete(k);
      } else {
        rateBuckets.set(k, fresh);
      }
    }
  }

  return {
    allowed: active.length <= maxRequests,
    count: active.length,
  };
}

const SQLI_PATTERN =
  /(\bUNION\b.+\bSELECT\b|\bOR\b\s+['"]?\d+['"]?\s*=\s*['"]?\d+|\bDROP\s+TABLE\b|--\s*$|;\s*DELETE\s+FROM\b)/i;
const XSS_PATTERN = /(<script\b|javascript:|on(error|load|click)\s*=|<iframe\b)/i;
const PATH_TRAVERSAL_PATTERN = /(\.\.\/|\.\.\\|%2e%2e%2f|%2e%2e\\)/i;

/**
 * High-precision pattern inspection for HTTP query strings and request bodies.
 */
export function inspectPayload(input: string): PayloadInspectionResult | null {
  if (!input) return null;
  if (SQLI_PATTERN.test(input)) {
    return { threat: "sql_injection", riskScore: 0.96 };
  }
  if (XSS_PATTERN.test(input)) {
    return { threat: "xss", riskScore: 0.94 };
  }
  if (PATH_TRAVERSAL_PATTERN.test(input)) {
    return { threat: "path_traversal", riskScore: 0.9 };
  }
  return null;
}

export function extractClientIp(
  ip: string | undefined,
  forwardedFor: string | string[] | undefined
): string {
  if (typeof forwardedFor === "string" && forwardedFor.trim().length > 0) {
    return forwardedFor.split(",")[0].trim();
  }
  if (Array.isArray(forwardedFor) && forwardedFor.length > 0 && forwardedFor[0].trim().length > 0) {
    return forwardedFor[0].split(",")[0].trim();
  }
  return ip || "unknown";
}

export function sanitizePayload(raw: string, maxLen = 500): string {
  const cleaned = raw.replace(/[\r\n\t]+/g, " ").trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 3)}...` : cleaned;
}
