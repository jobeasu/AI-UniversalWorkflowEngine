/**
 * @fileoverview Platform Infrastructure Factory
 * @module @universal-workflow-engine/core/platform
 */

import { ConsoleLogger } from '../utils/Logger';
import { AsyncResult, LogLevel } from '@universal-workflow-engine/types';
import { ServerInfrastructure, ServerInfrastructureConfig } from './ServerInfrastructure';
import { PCInfrastructure, PCInfrastructureConfig } from './PCInfrastructure';
import { BrowserInfrastructure, BrowserInfrastructureConfig } from './BrowserInfrastructure';
import { MobileInfrastructure, MobileInfrastructureConfig } from './MobileInfrastructure';

export type PlatformType = 'server' | 'pc' | 'browser' | 'mobile';

export interface EnvironmentDetection {
  platform: PlatformType;
  confidence: number; // 0-1
  capabilities: string[];
  runtime: {
    node?: boolean;
    browser?: boolean;
    electronMain?: boolean;
    electronRenderer?: boolean;
    reactNative?: boolean;
    cordova?: boolean;
    nwjs?: boolean;
  };
  features: {
    fileSystem: boolean;
    webWorkers: boolean;
    sharedArrayBuffer: boolean;
    serviceWorker: boolean;
    indexedDB: boolean;
    localStorage: boolean;
    clustering: boolean;
    processEnv: boolean;
  };
}

export interface PlatformInfrastructureConfig {
  server?: Partial<ServerInfrastructureConfig>;
  pc?: Partial<PCInfrastructureConfig>;
  browser?: Partial<BrowserInfrastructureConfig>;
  mobile?: Partial<MobileInfrastructureConfig>;
  logging?: LogLevel;
  autoDetect?: boolean;
  fallback?: PlatformType;
}

export type InfrastructureInstance = 
  | ServerInfrastructure 
  | PCInfrastructure 
  | BrowserInfrastructure 
  | MobileInfrastructure;

export class PlatformInfrastructureFactory {
  private static instance: PlatformInfrastructureFactory | null = null;
  private readonly logger: ConsoleLogger;
  private readonly config: PlatformInfrastructureConfig;
  private currentInfrastructure: InfrastructureInstance | null = null;
  private environmentDetection: EnvironmentDetection | null = null;

  private constructor(config: PlatformInfrastructureConfig = {}) {
    this.config = {
      autoDetect: true,
      fallback: 'pc',
      logging: LogLevel.INFO,
      ...config
    };

    this.logger = new ConsoleLogger(
      'PlatformInfrastructureFactory', 
      this.config.logging || LogLevel.INFO
    );
  }

  public static getInstance(config?: PlatformInfrastructureConfig): PlatformInfrastructureFactory {
    if (!PlatformInfrastructureFactory.instance) {
      PlatformInfrastructureFactory.instance = new PlatformInfrastructureFactory(config);
    }
    return PlatformInfrastructureFactory.instance;
  }

  public static reset(): void {
    PlatformInfrastructureFactory.instance = null;
  }

  public async createInfrastructure(
    targetPlatform?: PlatformType
  ): Promise<AsyncResult<InfrastructureInstance>> {
    try {
      this.logger.info('Creating infrastructure...');

      // Detect environment if not specified
      let platform = targetPlatform;
      if (!platform && this.config.autoDetect) {
        const detection = await this.detectEnvironment();
        platform = detection.platform;
        this.logger.info(`Auto-detected platform: ${platform} (confidence: ${Math.round(detection.confidence * 100)}%)`);
      }

      // Use fallback if still no platform
      if (!platform) {
        platform = this.config.fallback!;
        this.logger.warn(`Using fallback platform: ${platform}`);
      }

      // Create appropriate infrastructure
      const infrastructure = await this.createPlatformInfrastructure(platform);
      if (!infrastructure.success) {
        return infrastructure;
      }

      this.currentInfrastructure = infrastructure.value;
      this.logger.info(`Infrastructure created successfully: ${platform}`);

      return infrastructure;
    } catch (error) {
      this.logger.error('Failed to create infrastructure:', error as Error);
      return { success: false, error: error as Error };
    }
  }

  public async detectEnvironment(): Promise<EnvironmentDetection> {
    if (this.environmentDetection) {
      return this.environmentDetection;
    }

    this.logger.info('Detecting runtime environment...');

    const detection: EnvironmentDetection = {
      platform: 'pc',
      confidence: 0,
      capabilities: [],
      runtime: {},
      features: {
        fileSystem: false,
        webWorkers: false,
        sharedArrayBuffer: false,
        serviceWorker: false,
        indexedDB: false,
        localStorage: false,
        clustering: false,
        processEnv: false
      }
    };

    // Detect runtime environment
    this.detectRuntime(detection);

    // Detect available features
    this.detectFeatures(detection);

    // Determine platform based on runtime and features
    this.determinePlatform(detection);

    // Calculate capabilities
    this.calculateCapabilities(detection);

    this.environmentDetection = detection;
    this.logger.info(`Environment detected: ${detection.platform} (${detection.capabilities.length} capabilities)`);

    return detection;
  }

  public getCurrentInfrastructure(): InfrastructureInstance | null {
    return this.currentInfrastructure;
  }

  public async switchInfrastructure(
    newPlatform: PlatformType
  ): Promise<AsyncResult<InfrastructureInstance>> {
    try {
      this.logger.info(`Switching infrastructure to: ${newPlatform}`);

      // Shutdown current infrastructure
      if (this.currentInfrastructure) {
        await this.currentInfrastructure.shutdown();
      }

      // Create new infrastructure
      const result = await this.createPlatformInfrastructure(newPlatform);
      if (result.success) {
        this.currentInfrastructure = result.value;
        // Initialize the new infrastructure
        await this.currentInfrastructure.initialize();
      }

      return result;
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  public getEnvironmentInfo(): EnvironmentDetection | null {
    return this.environmentDetection;
  }

  public getSupportedPlatforms(): PlatformType[] {
    return ['server', 'pc', 'browser', 'mobile'];
  }

  public async validatePlatform(platform: PlatformType): Promise<boolean> {
    const detection = await this.detectEnvironment();
    
    switch (platform) {
      case 'server':
        return detection.runtime.node === true && detection.features.clustering;
      case 'pc':
        return detection.runtime.node === true || detection.runtime.electronMain === true;
      case 'browser':
        return detection.runtime.browser === true && detection.features.localStorage;
      case 'mobile':
        return detection.runtime.reactNative === true || detection.runtime.cordova === true;
      default:
        return false;
    }
  }

  private async createPlatformInfrastructure(
    platform: PlatformType
  ): Promise<AsyncResult<InfrastructureInstance>> {
    try {
      let infrastructure: InfrastructureInstance;

      switch (platform) {
        case 'server':
          infrastructure = new ServerInfrastructure(
            this.config.server as ServerInfrastructureConfig
          );
          break;
        case 'pc':
          infrastructure = new PCInfrastructure(this.config.pc as PCInfrastructureConfig);
          break;
        case 'browser':
          infrastructure = new BrowserInfrastructure(this.config.browser as BrowserInfrastructureConfig);
          break;
        case 'mobile':
          infrastructure = new MobileInfrastructure(this.config.mobile as MobileInfrastructureConfig);
          break;
        default:
          return { 
            success: false, 
            error: new Error(`Unsupported platform: ${platform}`) 
          };
      }

      return { success: true, value: infrastructure };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  private detectRuntime(detection: EnvironmentDetection): void {
    // Node.js detection
    detection.runtime.node = typeof process !== 'undefined' && 
                             process.versions !== undefined && 
                             (process.versions as any).node !== undefined;

    // Browser detection
    detection.runtime.browser = typeof window !== 'undefined' && 
                                typeof document !== 'undefined';

    // Electron detection
    if (detection.runtime.node) {
      const processType = (process as any).type;
      detection.runtime.electronMain = processType === 'browser';
      detection.runtime.electronRenderer = processType === 'renderer';
    }

    // React Native detection
    detection.runtime.reactNative = typeof navigator !== 'undefined' && 
                                   (navigator as any).product === 'ReactNative';

    // Cordova/PhoneGap detection
    detection.runtime.cordova = typeof window !== 'undefined' && 
                               typeof (window as any).cordova !== 'undefined';

    // NW.js detection
    detection.runtime.nwjs = typeof process !== 'undefined' && 
                            typeof (process as any).versions?.nw !== 'undefined';
  }

  private detectFeatures(detection: EnvironmentDetection): void {
    // File system access
    detection.features.fileSystem = (() => {
      try {
        return typeof require !== 'undefined' && require('fs') !== undefined;
      } catch {
        return false;
      }
    })();

    // Web Workers
    detection.features.webWorkers = typeof Worker !== 'undefined';

    // SharedArrayBuffer
    detection.features.sharedArrayBuffer = typeof SharedArrayBuffer !== 'undefined';

    // Service Worker
    detection.features.serviceWorker = typeof navigator !== 'undefined' && 
                                      'serviceWorker' in navigator;

    // IndexedDB
    detection.features.indexedDB = typeof window !== 'undefined' && 
                                  'indexedDB' in window;

    // LocalStorage
    detection.features.localStorage = typeof window !== 'undefined' && 
                                     typeof (window as any).localStorage !== 'undefined';

    // Clustering (Node.js)
    detection.features.clustering = (() => {
      try {
        return detection.runtime.node === true && 
               typeof require !== 'undefined' && 
               require('cluster') !== undefined;
      } catch {
        return false;
      }
    })();

    // Process environment
    detection.features.processEnv = typeof process !== 'undefined' && 
                                   typeof process.env !== 'undefined';
  }

  private determinePlatform(detection: EnvironmentDetection): void {
    let platform: PlatformType = 'pc';
    let confidence = 0;

    // Server detection (highest confidence)
    if (detection.runtime.node && 
        detection.features.clustering && 
        detection.features.fileSystem && 
        !detection.runtime.electronMain &&
        !detection.runtime.electronRenderer) {
      platform = 'server';
      confidence = 0.9;
    }
    // Mobile detection
    else if (detection.runtime.reactNative || detection.runtime.cordova) {
      platform = 'mobile';
      confidence = 0.95;
    }
    // Browser detection
    else if (detection.runtime.browser && 
             detection.features.localStorage && 
             !detection.runtime.electronRenderer) {
      platform = 'browser';
      confidence = 0.85;
    }
    // PC detection (includes Electron)
    else if (detection.runtime.node || 
             detection.runtime.electronMain || 
             detection.runtime.electronRenderer ||
             detection.runtime.nwjs) {
      platform = 'pc';
      confidence = 0.8;
    }

    detection.platform = platform;
    detection.confidence = confidence;
  }

  private calculateCapabilities(detection: EnvironmentDetection): void {
    const capabilities: string[] = [];

    // Platform-specific capabilities
    switch (detection.platform) {
      case 'server':
        capabilities.push('clustering', 'file-system', 'process-management', 'networking');
        break;
      case 'pc':
        capabilities.push('file-system', 'native-apis', 'multi-threading');
        if (detection.features.webWorkers) capabilities.push('web-workers');
        break;
      case 'browser':
        capabilities.push('dom-manipulation', 'ajax-requests');
        if (detection.features.webWorkers) capabilities.push('web-workers');
        if (detection.features.serviceWorker) capabilities.push('service-worker');
        if (detection.features.indexedDB) capabilities.push('indexed-db');
        break;
      case 'mobile':
        capabilities.push('touch-interface', 'sensors', 'camera', 'gps');
        break;
    }

    // Common capabilities
    if (detection.features.localStorage) capabilities.push('local-storage');
    if (detection.features.sharedArrayBuffer) capabilities.push('shared-memory');
    if (detection.features.processEnv) capabilities.push('environment-variables');

    detection.capabilities = capabilities;
  }
}