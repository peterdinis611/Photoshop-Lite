import { describe, expect, it } from 'vitest';
import { WorkspaceThrottlerGuard } from './workspace-throttler.guard';

describe('WorkspaceThrottlerGuard', () => {
  it('keys tracker by client IP, ignoring workspace header rotation', async () => {
    const guard = Object.create(WorkspaceThrottlerGuard.prototype) as WorkspaceThrottlerGuard;
    const getTracker = (
      WorkspaceThrottlerGuard.prototype as unknown as {
        getTracker: (req: unknown) => Promise<string>;
      }
    ).getTracker.bind(guard);

    const a = await getTracker({
      headers: { 'x-workspace-id': 'ws_rotate_1', 'x-forwarded-for': '203.0.113.9' },
      ip: '10.0.0.1',
      socket: { remoteAddress: '10.0.0.1' },
    });
    const b = await getTracker({
      headers: { 'x-workspace-id': 'ws_rotate_2', 'x-forwarded-for': '203.0.113.9' },
      ip: '10.0.0.1',
      socket: { remoteAddress: '10.0.0.1' },
    });
    expect(a).toBe('ip:203.0.113.9');
    expect(b).toBe('ip:203.0.113.9');
  });
});
