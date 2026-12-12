import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';

const redisUrl = process.env['UPSTASH_REDIS_REST_URL'] || process.env['KV_REST_API_URL'];
const redisToken = process.env['UPSTASH_REDIS_REST_TOKEN'] || process.env['KV_REST_API_TOKEN'];

let redisClient: Redis | null = null;
if (redisUrl && redisToken) {
  redisClient = new Redis({
    url: redisUrl,
    token: redisToken,
  });
}

const limiterCache = new Map<string, Ratelimit>();

function getRedisLimiter(maxAttempts: number, windowSeconds: number): Ratelimit | null {
  if (!redisClient) return null;
  const cacheKey = `${maxAttempts}:${windowSeconds}`;
  let cached = limiterCache.get(cacheKey);
  if (!cached) {
    cached = new Ratelimit({
      redis: redisClient,
      limiter: Ratelimit.slidingWindow(maxAttempts, `${windowSeconds} s`),
      analytics: true,
      prefix: '@fix/ratelimit',
    });
    limiterCache.set(cacheKey, cached);
  }
  return cached;
}

interface MemoryRecord {
  count: number;
  resetAt: number;
}

const MAX_MEMORY_ENTRIES = 1000;
const memoryStore = new Map<string, MemoryRecord>();

function pruneMemoryStore(now: number): void {
  if (memoryStore.size < MAX_MEMORY_ENTRIES) return;
  Array.from(memoryStore.entries()).forEach(([key, entry]) => {
    if (now > entry.resetAt) {
      memoryStore.delete(key);
    }
  });
  while (memoryStore.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryStore.keys().next().value;
    if (oldestKey === undefined) break;
    memoryStore.delete(oldestKey);
  }
}

/**
 * Error thrown when a caller exceeds a rate limit and wants upper layers to
 * render a friendly retry state instead of a generic 500.
 */
export class RateLimitExceededError extends Error {
  readonly retryAfter?: number;

  constructor(retryAfter?: number) {
    super('Demasiadas solicitudes. Intenta nuevamente en unos minutos.');
    this.name = 'RateLimitExceededError';
    this.retryAfter = retryAfter;
  }
}

/**
 * Universal rate-limiting helper with Upstash Redis and bounded in-memory fallback.
 */
export async function checkActionRateLimit(
  identifier: string,
  prefix: string,
  maxAttempts: number = 5,
  windowSeconds: number = 900 // Default: 15 minutes
): Promise<{ success: boolean; retryAfter?: number }> {
  const key = `${prefix}:${identifier}`;
  const limiter = getRedisLimiter(maxAttempts, windowSeconds);

  if (limiter) {
    try {
      const result = await limiter.limit(key);
      return {
        success: result.success,
        retryAfter: result.success ? undefined : Math.max(1, Math.ceil((result.reset - Date.now()) / 1000)),
      };
    } catch (e) {
      console.warn('[RateLimit] Upstash error, falling back to memory:', e);
    }
  }

  const now = Date.now();
  pruneMemoryStore(now);

  const windowMs = windowSeconds * 1000;
  const record = memoryStore.get(key);

  if (!record || now > record.resetAt) {
    memoryStore.set(key, { count: 1, resetAt: now + windowMs });
    return { success: true };
  }

  if (record.count >= maxAttempts) {
    return {
      success: false,
      retryAfter: Math.max(1, Math.ceil((record.resetAt - now) / 1000)),
    };
  }

  record.count++;
  return { success: true };
}
