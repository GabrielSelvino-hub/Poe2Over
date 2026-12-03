/**
 * Simple in-memory sliding-window rate limiter per IP + bucket.
 * Protects 4-character invite/share code endpoints against brute force.
 */
interface Bucket {
  hits: number[];
}

const buckets = new Map<string, Bucket>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b) {
    b = { hits: [] };
    buckets.set(key, b);
  }
  b.hits = b.hits.filter((ts) => now - ts < windowMs);
  if (b.hits.length >= maxRequests) {
    const oldest = b.hits[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec };
  }
  b.hits.push(now);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (!v.hits.length || now - v.hits[v.hits.length - 1] > windowMs) buckets.delete(k);
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}
