import { HttpException, HttpStatus } from '@nestjs/common';

function envInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/**
 * Process-wide AI request budget (all IPs combined).
 * Complements per-IP ThrottlerGuard so a botnet cannot burn shared provider credits
 * by rotating clients under the IP limit.
 */
export class GlobalAiQuota {
  private windowStart = Date.now();
  private hits = 0;

  constructor(
    private readonly limit: number,
    private readonly ttlMs: number
  ) {}

  assert(): void {
    const now = Date.now();
    if (now - this.windowStart >= this.ttlMs) {
      this.windowStart = now;
      this.hits = 0;
    }
    if (this.hits >= this.limit) {
      const retryAfter = Math.max(
        1,
        Math.ceil((this.ttlMs - (now - this.windowStart)) / 1000)
      );
      throw new HttpException(
        {
          error: `Global AI rate limit reached (${this.limit}/${Math.round(this.ttlMs / 1000)}s). Retry shortly.`,
          code: 'RATE_LIMITED',
          retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS
      );
    }
    this.hits += 1;
  }

  /** Test helper */
  reset(): void {
    this.windowStart = Date.now();
    this.hits = 0;
  }
}

let globalAiQuota: GlobalAiQuota | null = null;

export function getGlobalAiQuota(): GlobalAiQuota {
  if (!globalAiQuota) {
    globalAiQuota = new GlobalAiQuota(
      envInt('AI_GLOBAL_LIMIT', 120),
      envInt('AI_GLOBAL_TTL_MS', 60_000)
    );
  }
  return globalAiQuota;
}

export function resetGlobalAiQuota(): void {
  globalAiQuota = null;
}

export function assertGlobalAiQuota(): void {
  getGlobalAiQuota().assert();
}
