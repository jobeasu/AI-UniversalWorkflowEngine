/**
 * @fileoverview Platform Abstraction Layer for multi-environment support
 * @module @universal-workflow-engine/core/platform
 */

import { Logger, LogLevel } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';

/**
 * Platform types supported by the engine
 */
export enum PlatformType {
  NODE = 'node',
  BROWSER = 'browser',
  WORKER = 'worker',
  EDGE = 'edge'
}

/**
 * Platform capabilities
 */
export interface PlatformCapabilities {
  fileSystem: boolean;
  networking: boolean;
  localStorage: boolean;
  webWorkers: boolean;
  crypto: boolean;
  streams: boolean;
}

/**
 * Platform configuration
 */
export interface PlatformConfig {
  type: PlatformType;
  capabilities?: Partial<PlatformCapabilities>;
  features?: string[];
  logLevel?: LogLevel;
}

/**
 * Abstract platform interface
 */
export abstract class Platform {
  protected readonly config: PlatformConfig;
  protected readonly logger: Logger;
  protected readonly capabilities: PlatformCapabilities;

  constructor(config: PlatformConfig) {
    this.config = config;
    this.logger = createLogger('Platform', config.logLevel);
    this.capabilities = this.initializeCapabilities();
  }

  /**
   * Get platform type
   */
  public getType(): PlatformType {
    return this.config.type;
  }

  /**
   * Get platform capabilities
   */
  public getCapabilities(): PlatformCapabilities {
    return { ...this.capabilities };
  }

  /**
   * Check if capability is supported
   */
  public hasCapability(capability: keyof PlatformCapabilities): boolean {
    return this.capabilities[capability] || false;
  }

  /**
   * Initialize platform-specific capabilities
   */
  protected abstract initializeCapabilities(): PlatformCapabilities;

  /**
   * Read file content (if supported)
   */
  public abstract readFile(path: string): Promise<string>;

  /**
   * Write file content (if supported)
   */
  public abstract writeFile(path: string, content: string): Promise<void>;

  /**
   * Make HTTP request (if supported)
   */
  public abstract httpRequest(url: string, options?: any): Promise<any>;

  /**
   * Get storage item (if supported)
   */
  public abstract getStorageItem(key: string): Promise<string | null>;

  /**
   * Set storage item (if supported)
   */
  public abstract setStorageItem(key: string, value: string): Promise<void>;

  /**
   * Remove storage item (if supported)
   */
  public abstract removeStorageItem(key: string): Promise<void>;
}

/**
 * Node.js platform implementation
 */
export class NodePlatform extends Platform {
  constructor(config: Omit<PlatformConfig, 'type'> = {}) {
    super({ ...config, type: PlatformType.NODE });
  }

  protected initializeCapabilities(): PlatformCapabilities {
    return {
      fileSystem: true,
      networking: true,
      localStorage: false,
      webWorkers: false,
      crypto: true,
      streams: true,
      ...this.config.capabilities
    };
  }

  public async readFile(path: string): Promise<string> {
    if (!this.hasCapability('fileSystem')) {
      throw new Error('File system not available on this platform');
    }
    
    try {
      const fs = await import('fs/promises');
      return await fs.readFile(path, 'utf-8');
    } catch (error) {
      this.logger.error(`Failed to read file: ${path}`, error as Error);
      throw error;
    }
  }

  public async writeFile(path: string, content: string): Promise<void> {
    if (!this.hasCapability('fileSystem')) {
      throw new Error('File system not available on this platform');
    }
    
    try {
      const fs = await import('fs/promises');
      await fs.writeFile(path, content, 'utf-8');
    } catch (error) {
      this.logger.error(`Failed to write file: ${path}`, error as Error);
      throw error;
    }
  }

  public async httpRequest(url: string, options: any = {}): Promise<any> {
    if (!this.hasCapability('networking')) {
      throw new Error('Networking not available on this platform');
    }
    
    try {
      const https = await import('https');
      const http = await import('http');
      
      const client = url.startsWith('https:') ? https : http;
      
      return new Promise((resolve, reject) => {
        const req = client.request(url, options, (res) => {
          let data = '';
          res.on('data', (chunk) => data += chunk);
          res.on('end', () => resolve({ status: res.statusCode, data }));
        });
        
        req.on('error', reject);
        
        if (options.body) {
          req.write(options.body);
        }
        
        req.end();
      });
    } catch (error) {
      this.logger.error(`HTTP request failed: ${url}`, error as Error);
      throw error;
    }
  }

  public async getStorageItem(_key: string): Promise<string | null> {
    // Node.js doesn't have localStorage, could use file-based storage
    this.logger.warn('LocalStorage not available in Node.js platform');
    return null;
  }

  public async setStorageItem(_key: string, _value: string): Promise<void> {
    // Node.js doesn't have localStorage, could use file-based storage
    this.logger.warn('LocalStorage not available in Node.js platform');
  }

  public async removeStorageItem(_key: string): Promise<void> {
    // Node.js doesn't have localStorage, could use file-based storage
    this.logger.warn('LocalStorage not available in Node.js platform');
  }
}

/**
 * Browser platform implementation
 */
export class BrowserPlatform extends Platform {
  constructor(config: Omit<PlatformConfig, 'type'> = {}) {
    super({ ...config, type: PlatformType.BROWSER });
  }

  protected initializeCapabilities(): PlatformCapabilities {
    return {
      fileSystem: false,
      networking: true,
      localStorage: typeof localStorage !== 'undefined',
      webWorkers: typeof Worker !== 'undefined',
      crypto: typeof crypto !== 'undefined',
      streams: typeof ReadableStream !== 'undefined',
      ...this.config.capabilities
    };
  }

  public async readFile(_path: string): Promise<string> {
    throw new Error('File system not available in browser platform');
  }

  public async writeFile(_path: string, _content: string): Promise<void> {
    throw new Error('File system not available in browser platform');
  }

  public async httpRequest(url: string, options: any = {}): Promise<any> {
    if (!this.hasCapability('networking')) {
      throw new Error('Networking not available on this platform');
    }
    
    try {
      const response = await fetch(url, options);
      const data = await response.text();
      return { status: response.status, data };
    } catch (error) {
      this.logger.error(`HTTP request failed: ${url}`, error as Error);
      throw error;
    }
  }

  public async getStorageItem(key: string): Promise<string | null> {
    if (!this.hasCapability('localStorage')) {
      throw new Error('LocalStorage not available on this platform');
    }
    
    return localStorage.getItem(key);
  }

  public async setStorageItem(key: string, value: string): Promise<void> {
    if (!this.hasCapability('localStorage')) {
      throw new Error('LocalStorage not available on this platform');
    }
    
    localStorage.setItem(key, value);
  }

  public async removeStorageItem(key: string): Promise<void> {
    if (!this.hasCapability('localStorage')) {
      throw new Error('LocalStorage not available on this platform');
    }
    
    localStorage.removeItem(key);
  }
}

/**
 * Platform factory
 */
export class PlatformFactory {
  /**
   * Create platform instance based on environment
   */
  public static create(config?: Partial<PlatformConfig>): Platform {
    // Auto-detect platform if not specified
    let platformType = config?.type;
    
    if (!platformType) {
      if (typeof window !== 'undefined') {
        platformType = PlatformType.BROWSER;
      } else if (typeof process !== 'undefined' && process.versions?.node) {
        platformType = PlatformType.NODE;
      } else {
        platformType = PlatformType.WORKER;
      }
    }

    const platformConfig = { ...config, type: platformType } as PlatformConfig;

    switch (platformType) {
      case PlatformType.NODE:
        return new NodePlatform(platformConfig);
      
      case PlatformType.BROWSER:
        return new BrowserPlatform(platformConfig);
      
      default:
        throw new Error(`Unsupported platform type: ${platformType}`);
    }
  }
}