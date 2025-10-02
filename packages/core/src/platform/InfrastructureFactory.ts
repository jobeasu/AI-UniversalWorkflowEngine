/**
 * @fileoverview Infrastructure Factory Implementation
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

export interface InfrastructureConfig {
  server?: ServerInfrastructureConfig;
  pc?: PCInfrastructureConfig;
  browser?: BrowserInfrastructureConfig;
  mobile?: MobileInfrastructureConfig;
  logging?: LogLevel;
  autoDetect?: boolean;
  fallback?: PlatformType;
}

export type InfrastructureInstance = 
  | ServerInfrastructure 
  | PCInfrastructure 
  | BrowserInfrastructure 
  | MobileInfrastructure;

export class InfrastructureFactory {
  private static instance: InfrastructureFactory | null = null;
  private readonly logger: ConsoleLogger;
  private readonly config: InfrastructureConfig;
  private currentInfrastructure: InfrastructureInstance | null = null;
  private environmentDetection: EnvironmentDetection | null = null;

  private constructor(config: InfrastructureConfig = {}) {
    this.config = {
      autoDetect: true,
      fallback: 'pc',
      logging: LogLevel.INFO,
      ...config
    };

    this.logger = new ConsoleLogger(
      'InfrastructureFactory', 
      this.config.logging || LogLevel.INFO
    );
  }

  public static getInstance(config?: InfrastructureConfig): InfrastructureFactory {
    if (!InfrastructureFactory.instance) {
      InfrastructureFactory.instance = new InfrastructureFactory(config);
    }
    return InfrastructureFactory.instance;
  }

  public static reset(): void {
    InfrastructureFactory.instance = null;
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
          infrastructure = new ServerInfrastructure(this.config.server || {});
          break;
        case 'pc':
          infrastructure = new PCInfrastructure(this.config.pc || {});
          break;
        case 'browser':
          infrastructure = new BrowserInfrastructure(this.config.browser || {});
          break;
        case 'mobile':
          infrastructure = new MobileInfrastructure(this.config.mobile || {});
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
                             process.versions && 
                             process.versions.node !== undefined;

    // Browser detection
    detection.runtime.browser = typeof window !== 'undefined' && 
                                typeof document !== 'undefined';

    // Electron detection
    if (detection.runtime.node) {
      detection.runtime.electronMain = process.type === 'browser';
      detection.runtime.electronRenderer = process.type === 'renderer';
    }

    // React Native detection
    detection.runtime.reactNative = typeof navigator !== 'undefined' && 
                                   navigator.product === 'ReactNative';

    // Cordova/PhoneGap detection
    detection.runtime.cordova = typeof window !== 'undefined' && 
                               typeof (window as any).cordova !== 'undefined';

    // NW.js detection
    detection.runtime.nwjs = typeof process !== 'undefined' && 
                            typeof (process as any).versions.nw !== 'undefined';
  }

  private detectFeatures(detection: EnvironmentDetection): void {
    // File system access
    detection.features.fileSystem = typeof require !== 'undefined' && 
                                   (() => {
                                     try {
                                       require('fs');
                                       return true;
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
                                     'localStorage' in window;

    // Clustering (Node.js)
    detection.features.clustering = detection.runtime.node && 
                                   (() => {
                                     try {
                                       require('cluster');
                                       return true;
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
  stop(): Promise<void>;
}

/**
 * 인프라스트럭처 팩토리 - 인프라 컴포넌트들을 생성하고 관리
 */
export class InfrastructureFactory extends EventEmitter {
  private readonly logger = new SimpleLogger('InfrastructureFactory');
  private readonly components: Map<string, InfraComponent> = new Map();
  private readonly config: InfraConfig;
  private isInitialized = false;

  constructor(config: InfraConfig = {}) {
    super();
    this.config = config;
  }

  /**
   * 팩토리 초기화
   */
  public async initialize(): Promise<void> {
    if (this.isInitialized) {
      this.logger.warn('InfrastructureFactory is already initialized');
      return;
    }

    this.logger.info('Initializing infrastructure factory...');

    try {
      // 기본 인프라 컴포넌트들 생성
      await this.createDefaultComponents();
      
      this.isInitialized = true;
      this.logger.info('Infrastructure factory initialized successfully');
      this.emit('initialized');
    } catch (error) {
      this.logger.error('Failed to initialize infrastructure factory', error as Error);
      throw error;
    }
  }

  /**
   * 컴포넌트 생성
   */
  public async createComponent<T extends InfraComponent>(
    type: InfraComponentType,
    id: string,
    options?: any
  ): Promise<T> {
    this.logger.info(`Creating component: ${type} (${id})`);

    let component: InfraComponent;

    switch (type) {
      case 'messageQueue':
        component = this.createMessageQueue(options);
        break;
      case 'workerPool':
        component = this.createWorkerPool(options);
        break;
      case 'monitoring':
        component = this.createMonitoringSystem(options);
        break;
      case 'security':
        component = this.createSecurityContext(options);
        break;
      case 'resourceLimiter':
        component = this.createResourceLimiter(options);
        break;
      case 'cache':
        component = this.createCacheManager(options);
        break;
      case 'logging':
        component = this.createLoggingManager(options);
        break;
      case 'storage':
        component = this.createStorageManager(options);
        break;
      default:
        throw new Error(`Unknown component type: ${type}`);
    }

    // 컴포넌트 등록
    this.components.set(id, component);
    
    this.logger.info(`Component created successfully: ${type} (${id})`);
    this.emit('componentCreated', { type, id, component });

    return component as T;
  }

  /**
   * 컴포넌트 조회
   */
  public getComponent<T extends InfraComponent>(id: string): T | null {
    const component = this.components.get(id);
    return component ? (component as T) : null;
  }

  /**
   * 컴포넌트 제거
   */
  public async removeComponent(id: string): Promise<void> {
    const component = this.components.get(id);
    if (!component) {
      return;
    }

    try {
      await component.stop();
      this.components.delete(id);
      this.logger.info(`Component removed: ${id}`);
      this.emit('componentRemoved', { id });
    } catch (error) {
      this.logger.error(`Error removing component ${id}`, error as Error);
      throw error;
    }
  }

  /**
   * 모든 컴포넌트 시작
   */
  public async startAll(): Promise<void> {
    this.logger.info('Starting all components...');
    
    const startPromises = Array.from(this.components.entries()).map(async ([id, component]) => {
      try {
        await component.start();
        this.logger.info(`Component started: ${id}`);
      } catch (error) {
        this.logger.error(`Failed to start component ${id}`, error as Error);
        throw error;
      }
    });

    await Promise.all(startPromises);
    this.logger.info('All components started successfully');
    this.emit('allStarted');
  }

  /**
   * 모든 컴포넌트 중지
   */
  public async stopAll(): Promise<void> {
    this.logger.info('Stopping all components...');
    
    const stopPromises = Array.from(this.components.entries()).map(async ([id, component]) => {
      try {
        await component.stop();
        this.logger.info(`Component stopped: ${id}`);
      } catch (error) {
        this.logger.error(`Error stopping component ${id}`, error as Error);
      }
    });

    await Promise.allSettled(stopPromises);
    this.logger.info('All components stopped');
    this.emit('allStopped');
  }

  /**
   * 컴포넌트 상태 조회
   */
  public getComponentStatus(): { id: string; type: string; status: string }[] {
    const status: { id: string; type: string; status: string }[] = [];
    
    for (const [id, component] of this.components) {
      // 간단한 상태 체크 (실제로는 각 컴포넌트의 상태 인터페이스를 사용)
      const isRunning = this.isComponentRunning(component);
      
      status.push({
        id,
        type: this.getComponentType(component),
        status: isRunning ? 'running' : 'stopped'
      });
    }
    
    return status;
  }

  /**
   * 헬스체크
   */
  public async healthCheck(): Promise<{
    healthy: boolean;
    components: Array<{ id: string; healthy: boolean; error?: string }>;
  }> {
    const componentHealth: Array<{ id: string; healthy: boolean; error?: string }> = [];
    let overallHealthy = true;

    for (const [id, component] of this.components) {
      try {
        // 각 컴포넌트의 헬스체크 (실제로는 각 컴포넌트가 healthCheck 메서드를 가져야 함)
        const healthy = await this.checkComponentHealth(component);
        componentHealth.push({ id, healthy });
        
        if (!healthy) {
          overallHealthy = false;
        }
      } catch (error) {
        componentHealth.push({ 
          id, 
          healthy: false, 
          error: (error as Error).message 
        });
        overallHealthy = false;
      }
    }

    return {
      healthy: overallHealthy,
      components: componentHealth
    };
  }

  /**
   * 기본 컴포넌트들 생성
   */
  private async createDefaultComponents(): Promise<void> {
    // MessageQueue 생성
    if (!this.components.has('defaultMessageQueue')) {
      await this.createComponent('messageQueue', 'defaultMessageQueue', this.config.messageQueue);
    }

    // WorkerPool 생성  
    if (!this.components.has('defaultWorkerPool')) {
      await this.createComponent('workerPool', 'defaultWorkerPool', this.config.workerPool);
    }

    // MonitoringSystem 생성
    if (!this.components.has('defaultMonitoring')) {
      await this.createComponent('monitoring', 'defaultMonitoring', this.config.monitoring);
    }
  }

  /**
   * MessageQueue 생성
   */
  private createMessageQueue(options: any = {}): MessageQueue {
    const config = {
      maxQueueSize: options.maxQueueSize || 10000,
      backpressureThreshold: options.backpressureThreshold || 8000,
      ...options
    };
    
    return new MessageQueue(config);
  }

  /**
   * WorkerPool 생성
   */
  private createWorkerPool(options: any = {}): WorkerPool {
    const config = {
      maxWorkers: options.maxWorkers || 4,
      minWorkers: options.minWorkers || 1,
      ...options
    };
    
    return new WorkerPool(config);
  }

  /**
   * MonitoringSystem 생성
   */
  private createMonitoringSystem(options: any = {}): MonitoringSystem {
    return new MonitoringSystem(options);
  }

  /**
   * SecurityContext 생성
   */
  private createSecurityContext(options: any = {}): SecurityContext {
    return new SecurityContext(options);
  }

  /**
   * ResourceLimiter 생성
   */
  private createResourceLimiter(options: any = {}): ResourceLimiter {
    const limits: ResourceLimits = {
      maxCpu: options.maxCpu || 80,
      maxMemory: options.maxMemory || 1024 * 1024 * 1024, // 1GB
      maxDisk: options.maxDisk || 10 * 1024 * 1024 * 1024, // 10GB
      maxNetwork: options.maxNetwork || 100 * 1024 * 1024, // 100MB/s
      maxConcurrentTasks: options.maxConcurrentTasks || 100,
      maxRequestsPerSecond: options.maxRequestsPerSecond || 1000
    };
    
    return new ResourceLimiter(limits, options);
  }

  /**
   * CacheManager 생성 (스텁 구현)
   */
  private createCacheManager(_options: any = {}): InfraComponent {
    return {
      async start(): Promise<void> {
        console.log('[CacheManager] Started');
      },
      async stop(): Promise<void> {
        console.log('[CacheManager] Stopped');
      }
    };
  }

  /**
   * LoggingManager 생성 (스텁 구현)
   */
  private createLoggingManager(_options: any = {}): InfraComponent {
    return {
      async start(): Promise<void> {
        console.log('[LoggingManager] Started');
      },
      async stop(): Promise<void> {
        console.log('[LoggingManager] Stopped');
      }
    };
  }

  /**
   * StorageManager 생성 (스텁 구현)
   */
  private createStorageManager(_options: any = {}): InfraComponent {
    return {
      async start(): Promise<void> {
        console.log('[StorageManager] Started');
      },
      async stop(): Promise<void> {
        console.log('[StorageManager] Stopped');
      }
    };
  }

  /**
   * 컴포넌트 실행 상태 확인
   */
  private isComponentRunning(_component: InfraComponent): boolean {
    // 실제로는 각 컴포넌트가 상태 정보를 제공해야 함
    // 여기서는 간단한 체크만 수행
    return true;
  }

  /**
   * 컴포넌트 타입 추정
   */
  private getComponentType(component: InfraComponent): string {
    if (component instanceof MessageQueue) return 'messageQueue';
    if (component instanceof WorkerPool) return 'workerPool';
    if (component instanceof MonitoringSystem) return 'monitoring';
    if (component instanceof SecurityContext) return 'security';
    if (component instanceof ResourceLimiter) return 'resourceLimiter';
    return 'unknown';
  }

  /**
   * 컴포넌트 헬스체크
   */
  private async checkComponentHealth(_component: InfraComponent): Promise<boolean> {
    // 실제로는 각 컴포넌트의 healthCheck 메서드 호출
    // 여기서는 간단한 체크만 수행
    return true;
  }

  /**
   * 등록된 컴포넌트 수 조회
   */
  public get componentCount(): number {
    return this.components.size;
  }

  /**
   * 초기화 상태 확인
   */
  public get initialized(): boolean {
    return this.isInitialized;
  }

  /**
   * 컴포넌트 ID 목록 조회
   */
  public getComponentIds(): string[] {
    return Array.from(this.components.keys());
  }
}

/**
 * 기본 로거 구현
 */
class SimpleLogger {
  constructor(private context: string) {}
  
  info(message: string): void {
    console.log(`[${this.context}] INFO: ${message}`);
  }
  
  warn(message: string): void {
    console.log(`[${this.context}] WARN: ${message}`);
  }
  
  error(message: string, error?: Error): void {
    console.log(`[${this.context}] ERROR: ${message}`, error ? error.message : '');
  }
  
  debug(message: string): void {
    console.log(`[${this.context}] DEBUG: ${message}`);
  }
}