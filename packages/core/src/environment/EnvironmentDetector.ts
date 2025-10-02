/**
 * @fileoverview Environment Detector for runtime environment detection
 * @module @universal-workflow-engine/core/environment
 */

/**
 * Runtime environment types
 */
export enum RuntimeEnvironment {
  NODE = 'node',
  BROWSER = 'browser',
  WORKER = 'worker',
  SERVICE_WORKER = 'service-worker',
  EDGE = 'edge',
  ELECTRON = 'electron',
  REACT_NATIVE = 'react-native',
  UNKNOWN = 'unknown'
}

/**
 * Platform capabilities
 */
export interface PlatformCapabilities {
  hasFileSystem: boolean;
  hasNetworking: boolean;
  hasWebSocket: boolean;
  hasWebWorkers: boolean;
  hasServiceWorkers: boolean;
  hasLocalStorage: boolean;
  hasSessionStorage: boolean;
  hasIndexedDB: boolean;
  hasConsole: boolean;
  hasProcess: boolean;
  hasBuffer: boolean;
  hasStreams: boolean;
  hasTimers: boolean;
  hasPath: boolean;
  hasOs: boolean;
  hasCluster: boolean;
  hasChildProcess: boolean;
  hasVm: boolean;
  hasCrypto: boolean;
}

/**
 * Environment information
 */
export interface EnvironmentInfo {
  environment: RuntimeEnvironment;
  platform: string;
  version?: string;
  userAgent?: string;
  nodeVersion?: string;
  capabilities: PlatformCapabilities;
  isProduction: boolean;
  isDevelopment: boolean;
  supportedFeatures: string[];
}

/**
 * Environment detector for runtime environment detection
 */
export class EnvironmentDetector {
  private static instance: EnvironmentDetector;
  private environmentInfo: EnvironmentInfo | null = null;

  private constructor() {}

  /**
   * Get singleton instance
   */
  public static getInstance(): EnvironmentDetector {
    if (!EnvironmentDetector.instance) {
      EnvironmentDetector.instance = new EnvironmentDetector();
    }
    return EnvironmentDetector.instance;
  }

  /**
   * Detect current environment
   */
  public detect(): EnvironmentInfo {
    if (this.environmentInfo) {
      return this.environmentInfo;
    }

    const environment = this.detectEnvironment();
    const capabilities = this.detectCapabilities();
    const platform = this.detectPlatform();
    const supportedFeatures = this.detectSupportedFeatures();

    this.environmentInfo = {
      environment,
      platform,
      version: this.getVersion(),
      userAgent: this.getUserAgent(),
      nodeVersion: this.getNodeVersion(),
      capabilities,
      isProduction: this.isProduction(),
      isDevelopment: this.isDevelopment(),
      supportedFeatures
    };

    return this.environmentInfo;
  }

  /**
   * Get current environment type
   */
  public getEnvironment(): RuntimeEnvironment {
    return this.detect().environment;
  }

  /**
   * Check if running in specific environment
   */
  public isNode(): boolean {
    return this.getEnvironment() === RuntimeEnvironment.NODE;
  }

  public isBrowser(): boolean {
    return this.getEnvironment() === RuntimeEnvironment.BROWSER;
  }

  public isWorker(): boolean {
    return this.getEnvironment() === RuntimeEnvironment.WORKER;
  }

  public isServiceWorker(): boolean {
    return this.getEnvironment() === RuntimeEnvironment.SERVICE_WORKER;
  }

  public isEdge(): boolean {
    return this.getEnvironment() === RuntimeEnvironment.EDGE;
  }

  public isElectron(): boolean {
    return this.getEnvironment() === RuntimeEnvironment.ELECTRON;
  }

  public isReactNative(): boolean {
    return this.getEnvironment() === RuntimeEnvironment.REACT_NATIVE;
  }

  /**
   * Get platform capabilities
   */
  public getCapabilities(): PlatformCapabilities {
    return this.detect().capabilities;
  }

  /**
   * Check if feature is supported
   */
  public hasFeature(feature: string): boolean {
    const capabilities = this.getCapabilities();
    return (capabilities as any)[feature] === true || 
           this.detect().supportedFeatures.includes(feature);
  }

  /**
   * Get environment information
   */
  public getInfo(): EnvironmentInfo {
    return this.detect();
  }

  /**
   * Reset cached environment information
   */
  public reset(): void {
    this.environmentInfo = null;
  }

  /**
   * Detect runtime environment
   */
  private detectEnvironment(): RuntimeEnvironment {
    try {
      // Node.js
      if (typeof process !== 'undefined' && 
          process.versions && 
          process.versions.node) {
        
        // Electron
        if (process.versions['electron']) {
          return RuntimeEnvironment.ELECTRON;
        }
        
        return RuntimeEnvironment.NODE;
      }

      // Service Worker
      if (typeof self !== 'undefined' && 
          'importScripts' in self) {
        return RuntimeEnvironment.SERVICE_WORKER;
      }

      // Web Worker
      if (typeof self !== 'undefined' && 
          typeof (self as any).importScripts !== 'undefined') {
        return RuntimeEnvironment.WORKER;
      }

      // React Native
      if (typeof navigator !== 'undefined' && 
          navigator.product === 'ReactNative') {
        return RuntimeEnvironment.REACT_NATIVE;
      }

      // Edge Runtime (Vercel, Cloudflare Workers)  
      if (typeof globalThis !== 'undefined' && 
          'EdgeRuntime' in globalThis) {
        return RuntimeEnvironment.EDGE;
      }

      // Browser
      if (typeof window !== 'undefined' && 
          typeof document !== 'undefined') {
        return RuntimeEnvironment.BROWSER;
      }

      return RuntimeEnvironment.UNKNOWN;

    } catch (error) {
      return RuntimeEnvironment.UNKNOWN;
    }
  }

  /**
   * Detect platform capabilities
   */
  private detectCapabilities(): PlatformCapabilities {
    return {
      hasFileSystem: this.hasFileSystem(),
      hasNetworking: this.hasNetworking(),
      hasWebSocket: this.hasWebSocket(),
      hasWebWorkers: this.hasWebWorkers(),
      hasServiceWorkers: this.hasServiceWorkers(),
      hasLocalStorage: this.hasLocalStorage(),
      hasSessionStorage: this.hasSessionStorage(),
      hasIndexedDB: this.hasIndexedDB(),
      hasConsole: this.hasConsole(),
      hasProcess: this.hasProcess(),
      hasBuffer: this.hasBuffer(),
      hasStreams: this.hasStreams(),
      hasTimers: this.hasTimers(),
      hasPath: this.hasPath(),
      hasOs: this.hasOs(),
      hasCluster: this.hasCluster(),
      hasChildProcess: this.hasChildProcess(),
      hasVm: this.hasVm(),
      hasCrypto: this.hasCrypto()
    };
  }

  /**
   * Detect platform
   */
  private detectPlatform(): string {
    try {
      if (typeof process !== 'undefined' && process.platform) {
        return process.platform;
      }
      
      if (typeof navigator !== 'undefined' && navigator.platform) {
        return navigator.platform;
      }
      
      return 'unknown';
    } catch (error) {
      return 'unknown';
    }
  }

  /**
   * Get version information
   */
  private getVersion(): string | undefined {
    try {
      if (typeof process !== 'undefined' && process.version) {
        return process.version;
      }
      
      if (typeof navigator !== 'undefined' && navigator.userAgent) {
        const match = navigator.userAgent.match(/Chrome\/(\d+\.\d+\.\d+\.\d+)/);
        if (match) return match[1];
      }
      
      return undefined;
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Get user agent
   */
  private getUserAgent(): string | undefined {
    try {
      if (typeof navigator !== 'undefined' && navigator.userAgent) {
        return navigator.userAgent;
      }
      return undefined;
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Get Node.js version
   */
  private getNodeVersion(): string | undefined {
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        return process.versions.node;
      }
      return undefined;
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Check if production environment
   */
  private isProduction(): boolean {
    try {
      if (typeof process !== 'undefined' && process.env?.['NODE_ENV'] === 'production') {
        return true;
      }
      return false;
    } catch (error) {
      return false;
    }
  }

  /**
   * Check if development environment
   */
  private isDevelopment(): boolean {
    try {
      if (typeof process !== 'undefined' && 
          (process.env?.['NODE_ENV'] === 'development' || !process.env?.['NODE_ENV'])) {
        return true;
      }
      return false;
    } catch (error) {
      return false;
    }
  }

  /**
   * Detect supported features
   */
  private detectSupportedFeatures(): string[] {
    const features: string[] = [];
    
    // ES6+ Features
    if (typeof Symbol !== 'undefined') features.push('symbols');
    if (typeof Promise !== 'undefined') features.push('promises');
    if (typeof Map !== 'undefined') features.push('map');
    if (typeof Set !== 'undefined') features.push('set');
    if (typeof WeakMap !== 'undefined') features.push('weakmap');
    if (typeof WeakSet !== 'undefined') features.push('weakset');
    if (typeof Proxy !== 'undefined') features.push('proxy');
    if (typeof Reflect !== 'undefined') features.push('reflect');
    
    // Async/await
    try {
      eval('(async () => {})');
      features.push('async-await');
    } catch (e) {}
    
    // Modules
    if (typeof module !== 'undefined') features.push('commonjs');
    
    // Timers
    if (typeof setTimeout !== 'undefined') features.push('settimeout');
    if (typeof setInterval !== 'undefined') features.push('setinterval');
    if (typeof setImmediate !== 'undefined') features.push('setimmediate');
    
    return features;
  }

  // Capability detection methods
  private hasFileSystem(): boolean {
    try {
      return typeof require !== 'undefined' && 
             require.resolve && 
             !!require.resolve('fs');
    } catch (error) {
      return false;
    }
  }

  private hasNetworking(): boolean {
    return typeof XMLHttpRequest !== 'undefined' || 
           typeof fetch !== 'undefined' ||
           (typeof require !== 'undefined' && this.moduleExists('http'));
  }

  private hasWebSocket(): boolean {
    return typeof WebSocket !== 'undefined' ||
           (typeof require !== 'undefined' && this.moduleExists('ws'));
  }

  private hasWebWorkers(): boolean {
    return typeof Worker !== 'undefined';
  }

  private hasServiceWorkers(): boolean {
    return typeof navigator !== 'undefined' && 
           'serviceWorker' in navigator;
  }

  private hasLocalStorage(): boolean {
    try {
      return typeof localStorage !== 'undefined' && localStorage !== null;
    } catch (error) {
      return false;
    }
  }

  private hasSessionStorage(): boolean {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage !== null;
    } catch (error) {
      return false;
    }
  }

  private hasIndexedDB(): boolean {
    return typeof indexedDB !== 'undefined';
  }

  private hasConsole(): boolean {
    return typeof console !== 'undefined';
  }

  private hasProcess(): boolean {
    return typeof process !== 'undefined';
  }

  private hasBuffer(): boolean {
    return typeof Buffer !== 'undefined';
  }

  private hasStreams(): boolean {
    return this.moduleExists('stream');
  }

  private hasTimers(): boolean {
    return typeof setTimeout !== 'undefined';
  }

  private hasPath(): boolean {
    return this.moduleExists('path');
  }

  private hasOs(): boolean {
    return this.moduleExists('os');
  }

  private hasCluster(): boolean {
    return this.moduleExists('cluster');
  }

  private hasChildProcess(): boolean {
    return this.moduleExists('child_process');
  }

  private hasVm(): boolean {
    return this.moduleExists('vm');
  }

  private hasCrypto(): boolean {
    return typeof crypto !== 'undefined' || this.moduleExists('crypto');
  }

  private moduleExists(moduleName: string): boolean {
    try {
      return typeof require !== 'undefined' && 
             require.resolve && 
             !!require.resolve(moduleName);
    } catch (error) {
      return false;
    }
  }
}

/**
 * Default export - singleton instance
 */
export default EnvironmentDetector.getInstance();