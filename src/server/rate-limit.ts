import { Redis } from "ioredis";
import { Errors } from "./errors";
import { logger } from "./logger";

/**
 * Fixed-window rate limiter. Uses Redis when REDIS_URL is set (shared across
 * instances), otherwise an in-process map (fine for a single dev server).
 */
let redis: Redis | null | undefined;
let retryAfter = 0;
function client(): Redis | null {
  if (redis === null && Date.now() < retryAfter) return null;
  if (redis) return redis;
  if (!process.env.REDIS_URL) return (redis = null);
  const r = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    // Give up quickly instead of reconnecting forever; we fall back to memory and retry in 5 min.
    retryStrategy: (times) => (times > 2 ? null : 200 * times),
  });
  r.on("error", () => {});
  r.on("end", () => {
    if (redis === r) {
      logger.warn("rate-limit: Redis unreachable, using in-memory limiter for 5 minutes");
      redis = null;
      retryAfter = Date.now() + 5 * 60_000;
    }
  });
  return (redis = r);
}

const memory = new Map<string, { count: number; resetAt: number }>();

export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<void> {
  const r = client();
  if (r) {
    try {
      const k = `rl:${key}:${Math.floor(Date.now() / (windowSeconds * 1000))}`;
      const n = await r.incr(k);
      if (n === 1) await r.expire(k, windowSeconds);
      if (n > limit) throw Errors.rateLimited();
      return;
    } catch (e) {
      if ((e as { code?: string }).code === "RATE_LIMITED") throw e;
      // Fall through to memory limiter if Redis is unavailable.
    }
  }
  const now = Date.now();
  const entry = memory.get(key);
  if (!entry || entry.resetAt < now) {
    memory.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return;
  }
  entry.count++;
  if (entry.count > limit) throw Errors.rateLimited();
}
