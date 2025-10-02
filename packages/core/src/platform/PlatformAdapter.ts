/**
 * @fileoverview Platform adapter implementation
 * @module @universal-workflow-engine/core/platform
 */

import {
  IPlatformAdapter,
  Platform,
  PlatformInfo,
  PlatformCapabilities,
  ITimerAdapter,
  IConsoleAdapter,
  AsyncResult,
  Logger
} from '@universal-workflow-engine/types';

/**
 * Timer adapter implementation
 */
class TimerAdapter implements ITimerAdapter {
  setTimeout(callback: () => void, delay: number): unknown {
    return setTimeout(callback, delay);
  }

  clearTimeout(id: unknown): void {
    clearTimeout(id as NodeJS.Timeout);
  }

  setInterval(callback: () => void, interval: number): unknown {
    return setInterval(callback, interval);
  }

  clearInterval(id: unknown): void {
    clearInterval(id as NodeJS.Timeout);
  }

  setImmediate(callback: () => void): unknown {
    return setImmediate(callback);
  }

  clearImmediate(id: unknown): void {
    clearImmediate(id as NodeJS.Immediate);
  }
}

/**
 * Console adapter implementation
 */
class ConsoleAdapter implements IConsoleAdapter {
  log(...args: unknown[]): void {
    console.log(...args);
  }

  error(...args: unknown[]): void {
    console.error(...args);
  }

  warn(...args: unknown[]): void {
    console.warn(...args);
  }

  info(...args: unknown[]): void {
    console.info(...args);
  }

  debug(...args: unknown[]): void {
    console.debug(...args);
  }

  trace(...args: unknown[]): void {
    console.trace(...args);
  }

  time(label: string): void {
    console.time(label);
  }

  timeEnd(label: string): void {
    console.timeEnd(label);
  }
}

/**
 * Platform adapter implementation
 */
export class PlatformAdapter implements IPlatformAdapter {
  public readonly platform: Platform;
  public readonly info: PlatformInfo;
  public readonly timer: ITimerAdapter;
  public readonly console: IConsoleAdapter;
  
  private readonly logger: Logger;
  private initialized: boolean = false;

  constructor(options: {
    logger: Logger;
  }) {
    this.logger = options.logger;
    this.platform = this.detectPlatform();
    this.timer = new TimerAdapter();
    this.console = new ConsoleAdapter();
    this.info = this.createPlatformInfo();
  }

  /**
   * Initialize the platform adapter
   */
  async initialize(): AsyncResult<void> {
    try {
      if (this.initialized) {
        return { success: true, value: undefined };
      }

      this.logger.info('Initializing platform adapter...');
      this.initialized = true;
      this.logger.info('Platform adapter initialized successfully');
      
      return { success: true, value: undefined };
    } catch (error) {
      this.logger.error('Failed to initialize platform adapter', error as Error);
      return { success: false, error: error as Error };
    }
  }

  /**
   * Check if a capability is supported
   */
  hasCapability(capability: keyof PlatformCapabilities): boolean {
    return this.info.capabilities[capability];
  }

  /**
   * Dispose the adapter
   */
  async dispose(): AsyncResult<void> {
    try {
      this.initialized = false;
      this.logger.info('Platform adapter disposed');
      return { success: true, value: undefined };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  /**
   * Detect platform
   */
  private detectPlatform(): Platform {
    if (typeof window !== 'undefined') {
      return Platform.BROWSER;
    }
    if (typeof process !== 'undefined' && process.versions?.node) {
      return Platform.NODE;
    }
    return Platform.UNKNOWN;
  }

  /**
   * Create platform info
   */
  private createPlatformInfo(): PlatformInfo {
    return {
      platform: this.platform,
      version: typeof process !== 'undefined' ? process.version : '1.0.0',
      arch: typeof process !== 'undefined' ? process.arch : undefined,
      os: typeof process !== 'undefined' ? process.platform : undefined,
      runtime: 'node',
      capabilities: this.detectCapabilities()
    };
  }

  /**
   * Detect platform capabilities
   */
  private detectCapabilities(): PlatformCapabilities {
    return {
      fileSystem: this.hasFileSystemCapability(),
      networking: this.hasNetworkingCapability(),
      crypto: this.hasCryptoCapability(),
      threading: false, // Node.js worker threads are available but complex
      nativeModules: this.hasNativeModulesCapability(),
      dom: typeof window !== 'undefined',
      localStorage: typeof localStorage !== 'undefined',
      indexedDB: typeof indexedDB !== 'undefined',
      webWorkers: typeof Worker !== 'undefined',
      serviceWorkers: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
      notifications: typeof Notification !== 'undefined',
      clipboard: typeof navigator !== 'undefined' && 'clipboard' in navigator,
      camera: typeof navigator !== 'undefined' && 'mediaDevices' in navigator,
      microphone: typeof navigator !== 'undefined' && 'mediaDevices' in navigator
    };
  }

  /**
   * Check file system capability
   */
  private hasFileSystemCapability(): boolean {
    try {
      return typeof require !== 'undefined' && !!require('fs');
    } catch {
      return false;
    }
  }

  /**
   * Check networking capability
   */
  private hasNetworkingCapability(): boolean {
    try {
      return typeof require !== 'undefined' && !!require('http');
    } catch {
      return false;
    }
  }

  /**
   * Check crypto capability
   */
  private hasCryptoCapability(): boolean {
    try {
      return typeof require !== 'undefined' && !!require('crypto');
    } catch {
      return false;
    }
  }

  /**
   * Check native modules capability
   */
  private hasNativeModulesCapability(): boolean {
    return typeof process !== 'undefined' && typeof require !== 'undefined';
  }


}