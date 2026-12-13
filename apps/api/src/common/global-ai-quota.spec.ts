import { HttpException } from '@nestjs/common';
import { afterEach, describe, expect, it } from 'vitest';
import {
  assertGlobalAiQuota,
  getGlobalAiQuota,
  resetGlobalAiQuota,
} from './global-ai-quota';

describe('global-ai-quota', () => {
  afterEach(() => {
    delete process.env.AI_GLOBAL_LIMIT;
    delete process.env.AI_GLOBAL_TTL_MS;
    resetGlobalAiQuota();
  });

  it('allows up to AI_GLOBAL_LIMIT then throws 429', () => {
    process.env.AI_GLOBAL_LIMIT = '3';
    process.env.AI_GLOBAL_TTL_MS = '60000';
    resetGlobalAiQuota();
    assertGlobalAiQuota();
    assertGlobalAiQuota();
    assertGlobalAiQuota();
    expect(() => assertGlobalAiQuota()).toThrow(HttpException);
    expect(getGlobalAiQuota()).toBeTruthy();
  });
});
