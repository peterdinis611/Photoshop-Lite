import type { LogLevel, LogMeta, LogRecord, LogSink, Logger, LoggerOptions } from './types';

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

function defaultLevel(): LogLevel {
  try {
    const env =
      typeof process !== 'undefined' ? process.env?.LOG_LEVEL?.trim().toLowerCase() : undefined;
    if (env && env in LEVEL_RANK) return env as LogLevel;
    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'production') return 'info';
  } catch {
    // ignore — browser / locked-down env
  }
  return 'debug';
}

function defaultSink(record: LogRecord): void {
  const tag = record.scope ? `[${record.scope}]` : '';
  const prefix = tag ? `${tag} ${record.message}` : record.message;
  const extras: unknown[] = [];
  if (record.meta && Object.keys(record.meta).length > 0) extras.push(record.meta);
  if (record.error !== undefined) extras.push(record.error);

  switch (record.level) {
    case 'debug':
      console.debug(prefix, ...extras);
      break;
    case 'info':
      console.info(prefix, ...extras);
      break;
    case 'warn':
      console.warn(prefix, ...extras);
      break;
    case 'error':
      console.error(prefix, ...extras);
      break;
  }
}

type LoggerState = {
  level: LogLevel;
  sink: LogSink;
  rootScope: string;
};

const state: LoggerState = {
  level: defaultLevel(),
  sink: defaultSink,
  rootScope: '',
};

function joinScope(parent: string, child: string): string {
  const c = child.trim();
  if (!c) return parent;
  if (!parent) return c;
  return `${parent}:${c}`;
}

function shouldEmit(level: Exclude<LogLevel, 'silent'>): boolean {
  return LEVEL_RANK[level] >= LEVEL_RANK[state.level];
}

function emit(
  scope: string,
  level: Exclude<LogLevel, 'silent'>,
  message: string,
  meta?: LogMeta,
  error?: unknown
): void {
  if (!shouldEmit(level)) return;
  const fullScope = joinScope(state.rootScope, scope);
  const record: LogRecord = {
    level,
    scope: fullScope,
    message,
    time: Date.now(),
  };
  if (meta && Object.keys(meta).length > 0) record.meta = meta;
  if (error !== undefined) record.error = error;
  state.sink(record);
}

function isPlainMeta(value: unknown): value is LogMeta {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Error)
  );
}

function createScopedLogger(scope: string): Logger {
  return {
    scope,
    debug(message, meta) {
      emit(scope, 'debug', message, meta);
    },
    info(message, meta) {
      emit(scope, 'info', message, meta);
    },
    warn(message, meta) {
      emit(scope, 'warn', message, meta);
    },
    error(message, errorOrMeta, meta) {
      if (isPlainMeta(errorOrMeta) && meta === undefined) {
        emit(scope, 'error', message, errorOrMeta);
        return;
      }
      emit(scope, 'error', message, meta, errorOrMeta);
    },
    child(childScope) {
      return createScopedLogger(joinScope(scope, childScope));
    },
  };
}

/** Update global logger defaults (level, sink, root scope). */
export function configureLogger(options: LoggerOptions): void {
  if (options.level !== undefined) state.level = options.level;
  if (options.sink !== undefined) state.sink = options.sink;
  if (options.rootScope !== undefined) state.rootScope = options.rootScope.trim();
}

/** Reset to env-derived defaults (useful in tests). */
export function resetLogger(): void {
  state.level = defaultLevel();
  state.sink = defaultSink;
  state.rootScope = '';
}

/** Create a scoped logger (`createLogger('AiEngine')`). */
export function createLogger(scope = ''): Logger {
  return createScopedLogger(scope.trim());
}

/** Root logger with empty scope. Prefer `createLogger(name)` in modules. */
export const logger = createLogger();
