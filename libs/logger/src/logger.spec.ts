import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureLogger, createLogger, resetLogger } from './logger';
import type { LogRecord } from './types';

afterEach(() => {
  resetLogger();
  vi.restoreAllMocks();
});

describe('createLogger', () => {
  it('emits scoped records above the configured level', () => {
    const records: LogRecord[] = [];
    configureLogger({
      level: 'info',
      sink: (r) => records.push(r),
    });

    const log = createLogger('Ai');
    log.debug('hidden');
    log.info('hello', { n: 1 });
    log.warn('careful');
    log.error('boom', new Error('x'));

    expect(records.map((r) => r.level)).toEqual(['info', 'warn', 'error']);
    expect(records[0]).toMatchObject({
      scope: 'Ai',
      message: 'hello',
      meta: { n: 1 },
    });
    expect(records[2]?.error).toBeInstanceOf(Error);
  });

  it('nests child scopes and rootScope', () => {
    const records: LogRecord[] = [];
    configureLogger({
      level: 'debug',
      rootScope: 'Ps',
      sink: (r) => records.push(r),
    });

    createLogger('Api').child('Redis').info('up');

    expect(records[0]?.scope).toBe('Ps:Api:Redis');
  });

  it('accepts meta-only error() calls', () => {
    const records: LogRecord[] = [];
    configureLogger({ level: 'error', sink: (r) => records.push(r) });

    createLogger('Editor').error('export failed', { format: 'psd' });

    expect(records[0]).toMatchObject({
      message: 'export failed',
      meta: { format: 'psd' },
    });
    expect(records[0]?.error).toBeUndefined();
  });

  it('stays silent when level is silent', () => {
    const sink = vi.fn();
    configureLogger({ level: 'silent', sink });
    const log = createLogger('X');
    log.debug('a');
    log.info('b');
    log.warn('c');
    log.error('d');
    expect(sink).not.toHaveBeenCalled();
  });
});
