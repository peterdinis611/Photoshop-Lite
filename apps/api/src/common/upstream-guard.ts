import { HttpException, HttpStatus } from '@nestjs/common';

function envInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export type UpstreamName =
  | 'openverse'
  | 'unsplash'
  | 'pexels'
  | 'pixabay'
  | 'nominatim'
  | 'polyhaven'
  | 'picsum'
  | 'dicebear'
  | 'colormind'
  | 'thecolorapi'
  | 'googlefonts'
  | 'media';

type BucketConfig = {
  /** Process-wide calls allowed per window. */
  limit: number;
  ttlMs: number;
  /** How long to stop calling the provider after HTTP 429. */
  tripMs: number;
};

type BucketState = {
  hits: number;
  windowStart: number;
  openUntil: number;
};

const DEFAULTS: Record<UpstreamName, BucketConfig> = {
  openverse: { limit: 24, ttlMs: 60_000, tripMs: 120_000 },
  unsplash: { limit: 40, ttlMs: 60_000, tripMs: 60_000 },
  pexels: { limit: 40, ttlMs: 60_000, tripMs: 60_000 },
  pixabay: { limit: 40, ttlMs: 60_000, tripMs: 60_000 },
  nominatim: { limit: 20, ttlMs: 60_000, tripMs: 180_000 },
  polyhaven: { limit: 8, ttlMs: 60_000, tripMs: 60_000 },
  picsum: { limit: 30, ttlMs: 60_000, tripMs: 60_000 },
  dicebear: { limit: 60, ttlMs: 60_000, tripMs: 60_000 },
  colormind: { limit: 20, ttlMs: 60_000, tripMs: 60_000 },
  thecolorapi: { limit: 20, ttlMs: 60_000, tripMs: 60_000 },
  googlefonts: { limit: 8, ttlMs: 60_000, tripMs: 60_000 },
  media: { limit: 180, ttlMs: 60_000, tripMs: 30_000 },
};

const ENV_LIMIT: Record<UpstreamName, string> = {
  openverse: 'UPSTREAM_OPENVERSE_LIMIT',
  unsplash: 'UPSTREAM_UNSPLASH_LIMIT',
  pexels: 'UPSTREAM_PEXELS_LIMIT',
  pixabay: 'UPSTREAM_PIXABAY_LIMIT',
  nominatim: 'UPSTREAM_NOMINATIM_LIMIT',
  polyhaven: 'UPSTREAM_POLYHAVEN_LIMIT',
  picsum: 'UPSTREAM_PICSUM_LIMIT',
  dicebear: 'UPSTREAM_DICEBEAR_LIMIT',
  colormind: 'UPSTREAM_COLORMIND_LIMIT',
  thecolorapi: 'UPSTREAM_COLORAPI_LIMIT',
  googlefonts: 'UPSTREAM_FONTS_LIMIT',
  media: 'UPSTREAM_MEDIA_LIMIT',
};

const states = new Map<UpstreamName, BucketState>();

function configFor(name: UpstreamName): BucketConfig {
  const base = DEFAULTS[name];
  return { ...base, limit: envInt(ENV_LIMIT[name], base.limit) };
}

function stateFor(name: UpstreamName): BucketState {
  let state = states.get(name);
  if (!state) {
    state = { hits: 0, windowStart: Date.now(), openUntil: 0 };
    states.set(name, state);
  }
  return state;
}

function retryAfterSeconds(until: number, now: number): number {
  return Math.max(1, Math.ceil((until - now) / 1000));
}

export class UpstreamLimitedError extends Error {
  readonly status = 429;
  readonly retryAfter: number;

  constructor(provider: UpstreamName, retryAfter: number) {
    super(`${provider} upstream is rate-limited`);
    this.name = 'UpstreamLimitedError';
    this.retryAfter = retryAfter;
  }
}

/** True when this process must not call the provider. */
export function isUpstreamOpen(name: UpstreamName, now = Date.now()): boolean {
  const state = stateFor(name);
  if (now < state.openUntil) return true;
  const cfg = configFor(name);
  if (now - state.windowStart >= cfg.ttlMs) return false;
  return state.hits >= cfg.limit;
}

/**
 * Reserve one process-wide upstream call.
 * Throws UpstreamLimitedError when the shared budget or 429 circuit is open.
 */
export function acquireUpstream(name: UpstreamName, now = Date.now()): void {
  const state = stateFor(name);
  const cfg = configFor(name);

  if (now < state.openUntil) {
    throw new UpstreamLimitedError(name, retryAfterSeconds(state.openUntil, now));
  }

  if (now - state.windowStart >= cfg.ttlMs) {
    state.windowStart = now;
    state.hits = 0;
  }

  if (state.hits >= cfg.limit) {
    const until = state.windowStart + cfg.ttlMs;
    throw new UpstreamLimitedError(name, retryAfterSeconds(until, now));
  }

  state.hits += 1;
}

/** Open the circuit after the provider itself returns 429 / 503. */
export function tripUpstream(
  name: UpstreamName,
  retryAfterHeader?: string | null,
  now = Date.now()
): void {
  const cfg = configFor(name);
  let tripMs = cfg.tripMs;
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader);
    if (Number.isFinite(seconds) && seconds > 0) {
      tripMs = Math.min(Math.max(seconds * 1000, 5_000), 15 * 60_000);
    }
  }
  const state = stateFor(name);
  state.openUntil = Math.max(state.openUntil, now + tripMs);
}

export function noteUpstreamResponse(
  name: UpstreamName,
  res: { status: number; headers?: { get?: (key: string) => string | null } }
): void {
  if (res.status === 429 || res.status === 503) {
    tripUpstream(name, res.headers?.get?.('retry-after') ?? null);
  }
}

/** Client-facing 429 when a shared upstream budget is exhausted. */
export function throwUpstreamHttpLimit(name: UpstreamName, retryAfter: number): never {
  throw new HttpException(
    {
      error: `Shared ${name} budget exhausted. Retry shortly.`,
      code: 'RATE_LIMITED',
      retryAfter,
    },
    HttpStatus.TOO_MANY_REQUESTS
  );
}

const NOMINATIM_GAP_MS = 1_100;
let nominatimChain: Promise<void> = Promise.resolve();
let nominatimLastAt = 0;

/** Nominatim usage policy: at most one request per second from this process. */
export function waitForNominatimSlot(): Promise<void> {
  const run = nominatimChain.then(async () => {
    const wait = Math.max(0, NOMINATIM_GAP_MS - (Date.now() - nominatimLastAt));
    if (wait > 0) {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    nominatimLastAt = Date.now();
  });
  nominatimChain = run.catch(() => undefined);
  return run;
}

/** Test helper */
export function resetUpstreamGuards(): void {
  states.clear();
  nominatimChain = Promise.resolve();
  nominatimLastAt = 0;
}
