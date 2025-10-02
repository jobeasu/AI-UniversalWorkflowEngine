/**
 * @fileoverview 엔터프라이즈급 로깅 시스템
 * @module @universal-workflow-engine/core/utils
 */

import { Logger, LogLevel } from '@universal-workflow-engine/types';

/**
 * 로그 전송 인터페이스
 */
export interface LogTransport {
  name: string;
  level: LogLevel;
  write(level: LogLevel, message: string, ...args: unknown[]): void;
}

/**
 * 콘솔 전송 구현
 */
export class ConsoleTransport implements LogTransport {
  readonly name = 'console';
  
  constructor(public readonly level: LogLevel = LogLevel.INFO) {}
  
  write(level: LogLevel, message: string, ...args: unknown[]): void {
    if (level < this.level) return;
    
    const timestamp = new Date().toISOString();
    const levelName = LogLevel[level].padEnd(5);
    const formatted = `${timestamp} [${levelName}] ${message}`;
    
    switch (level) {
      case LogLevel.ERROR:
        console.error(formatted, ...args);
        break;
      case LogLevel.WARN:
        console.warn(formatted, ...args);
        break;
      case LogLevel.INFO:
        console.info(formatted, ...args);
        break;
      case LogLevel.DEBUG:
      case LogLevel.TRACE:
        console.debug(formatted, ...args);
        break;
    }
  }
}

/**
 * 엔터프라이즈 로거 구현
 */
export class EnterpriseLogger implements Logger {
  private transports: LogTransport[] = [];
  
  constructor(
    private readonly name: string,
    private readonly level: LogLevel = LogLevel.INFO,
    transports?: LogTransport[]
  ) {
    this.transports = transports || [new ConsoleTransport(level)];
  }
  
  addTransport(transport: LogTransport): void {
    this.transports.push(transport);
  }
  
  trace(message: string, ...args: unknown[]): void {
    this.log(LogLevel.TRACE, message, ...args);
  }
  
  debug(message: string, ...args: unknown[]): void {
    this.log(LogLevel.DEBUG, message, ...args);
  }
  
  info(message: string, ...args: unknown[]): void {
    this.log(LogLevel.INFO, message, ...args);
  }
  
  warn(message: string, ...args: unknown[]): void {
    this.log(LogLevel.WARN, message, ...args);
  }
  
  error(message: string, error?: Error, ...args: unknown[]): void {
    const allArgs = error ? [error, ...args] : args;
    this.log(LogLevel.ERROR, message, ...allArgs);
  }
  
  private log(level: LogLevel, message: string, ...args: unknown[]): void {
    if (level < this.level) return;
    
    const formattedMessage = `[${this.name}] ${message}`;
    
    for (const transport of this.transports) {
      try {
        transport.write(level, formattedMessage, ...args);
      } catch (error) {
        console.error('Transport error:', error);
      }
    }
  }
}

/**
 * Console logger implementation (호환성 유지)
 */
export class ConsoleLogger implements Logger {
  private readonly enterpriseLogger: EnterpriseLogger;
  
  constructor(
    private readonly name: string,
    private readonly level: LogLevel = LogLevel.INFO
  ) {
    this.enterpriseLogger = new EnterpriseLogger(name, level);
  }

  trace(message: string, ...args: unknown[]): void {
    this.enterpriseLogger.trace(message, ...args);
  }

  debug(message: string, ...args: unknown[]): void {
    this.enterpriseLogger.debug(message, ...args);
  }

  info(message: string, ...args: unknown[]): void {
    this.enterpriseLogger.info(message, ...args);
  }

  warn(message: string, ...args: unknown[]): void {
    this.enterpriseLogger.warn(message, ...args);
  }

  error(message: string, error?: Error, ...args: unknown[]): void {
    this.enterpriseLogger.error(message, error, ...args);
  }
}

/**
 * 로거 팩토리
 */
export class LoggerFactory {
  private static loggers = new Map<string, Logger>();
  private static defaultLevel: LogLevel = LogLevel.INFO;
  
  static setDefaultLevel(level: LogLevel): void {
    this.defaultLevel = level;
  }
  
  static create(name: string, level?: LogLevel): Logger {
    const cacheKey = `${name}:${level || this.defaultLevel}`;
    
    if (!this.loggers.has(cacheKey)) {
      const logger = new EnterpriseLogger(name, level || this.defaultLevel);
      this.loggers.set(cacheKey, logger);
    }
    
    return this.loggers.get(cacheKey)!;
  }
  
  static clear(): void {
    this.loggers.clear();
  }
}

/**
 * 기본 로거 생성 함수
 */
export function createLogger(name: string, level: LogLevel = LogLevel.INFO): Logger {
  return LoggerFactory.create(name, level);
}

export default LoggerFactory;