import { NextRequest } from 'next/server';

interface RateLimitEntry {
  timestamps: number[];
}

export interface RateLimitOptions {
  maxRequests: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();
const MAX_STORE_SIZE = 5000;

function pruneStore(now: number, windowMs: number): void {
  if (rateLimitStore.size < MAX_STORE_SIZE) {
    return;
  }

  const cutoff = now - windowMs;
  for (const [key, entry] of rateLimitStore.entries()) {
    const active = entry.timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      rateLimitStore.delete(key);
    } else {
      entry.timestamps = active;
    }
  }
}

export function checkRateLimit(key: string, options: RateLimitOptions): RateLimitResult {
  const now = Date.now();
  const cutoff = now - options.windowMs;

  pruneStore(now, options.windowMs);

  const existing = rateLimitStore.get(key);
  const recentTimestamps = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (recentTimestamps.length >= options.maxRequests) {
    const oldestRelevant = recentTimestamps[0] ?? now;
    const retryAfterMs = Math.max(1000, oldestRelevant + options.windowMs - now);
    rateLimitStore.set(key, { timestamps: recentTimestamps });

    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  recentTimestamps.push(now);
  rateLimitStore.set(key, { timestamps: recentTimestamps });

  return {
    allowed: true,
    remaining: Math.max(0, options.maxRequests - recentTimestamps.length),
    retryAfterSeconds: 0,
  };
}

export function getClientIp(req: NextRequest): string {
  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const firstIp = forwardedFor.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }

  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  return 'unknown';
}

export function resetRateLimitStore(): void {
  rateLimitStore.clear();
}
