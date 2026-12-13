export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

export type LogMeta = Record<string, unknown>;

export type LogRecord = {
  level: Exclude<LogLevel, 'silent'>;
  scope: string;
  message: string;
  meta?: LogMeta;
  error?: unknown;
  time: number;
};

export type LogSink = (record: LogRecord) => void;

export type LoggerOptions = {
  /** Minimum level that will be emitted. Default: `info` in prod-like, `debug` otherwise. */
  level?: LogLevel;
  /** Replace console output. */
  sink?: LogSink;
  /** Prefix every scope, e.g. `PhotoshopLite`. */
  rootScope?: string;
};

export type Logger = {
  readonly scope: string;
  debug: (message: string, meta?: LogMeta) => void;
  info: (message: string, meta?: LogMeta) => void;
  warn: (message: string, meta?: LogMeta) => void;
  error: (message: string, errorOrMeta?: unknown, meta?: LogMeta) => void;
  child: (scope: string) => Logger;
};
