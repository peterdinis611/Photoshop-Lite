import { afterEach, describe, expect, it } from 'vitest';
import {
  acquireUpstream,
  isUpstreamOpen,
  resetUpstreamGuards,
  tripUpstream,
  UpstreamLimitedError,
} from './upstream-guard';

describe('upstream-guard', () => {
  afterEach(() => {
    delete process.env.UPSTREAM_OPENVERSE_LIMIT;
    resetUpstreamGuards();
  });

  it('allows calls up to the process-wide budget then blocks', () => {
    process.env.UPSTREAM_OPENVERSE_LIMIT = '2';
    acquireUpstream('openverse');
    acquireUpstream('openverse');
    expect(() => acquireUpstream('openverse')).toThrow(UpstreamLimitedError);
    expect(isUpstreamOpen('openverse')).toBe(true);
  });

  it('opens a circuit after the provider returns 429', () => {
    tripUpstream('nominatim', '30');
    expect(isUpstreamOpen('nominatim')).toBe(true);
    expect(() => acquireUpstream('nominatim')).toThrow(UpstreamLimitedError);
  });
});
