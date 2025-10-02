/**
 * @fileoverview Browser Infrastructure Implementation
 * @module @universal-workflow-engine/core/platform
 */

import { EventEmitter } from 'events';
import { ConsoleLogger } from '../utils/Logger';
import { AsyncResult, LogLevel } from '@universal-workflow-engine/types';

export interface BrowserInfrastructureConfig {
  webWorkers: {
    maxWorkers?: number;
    scriptPath?: string;
    enableSharedArrayBuffer?: boolean;
  };
  storage: {
    preferredStorage?: 'localStorage' | 'sessionStorage' | 'indexedDB';
    quotaLimit?: number; // in MB
    enableCompression?: boolean;
  };
  performance: {
    enablePerformanceObserver?: boolean;
    trackUserTiming?: boolean;
    memoryMonitoring?: boolean;
  };
  ui: {
    enableProgressIndicator?: boolean;
    theme?: 'light' | 'dark' | 'auto';
    enableNotifications?: boolean;
  };
  security: {
    enableCSP?: boolean;
    allowEval?: boolean;
    trustedOrigins?: string[];
  };
  monitoring: {
    enableAnalytics?: boolean;
    errorTracking?: boolean;
    logging?: LogLevel;
  };
}

export interface BrowserMetrics {
  browser: {
    userAgent: string;
    language: string;
    platform: string;
    cookieEnabled: boolean;
    onLine: boolean;
  };
  performance: {
    navigation: {
      loadTime: number;
      domContentLoaded: number;
      firstPaint?: number;
      firstContentfulPaint?: number;
    };
    memory?: {
      usedJSHeapSize: number;
      totalJSHeapSize: number;
      jsHeapSizeLimit: number;
    };
    timing: {
      requestStart: number;
      responseEnd: number;
      domLoading: number;
      domComplete: number;
    };
  };
  storage: {
    localStorage: {
      available: boolean;
      used: number;
      quota: number;
    };
    sessionStorage: {
      available: boolean;
      used: number;
    };
    indexedDB: {
      available: boolean;
      quota?: number;
      usage?: number;
    };
  };
  webWorkers: {
    supported: boolean;
    active: number;
    maxAllowed: number;
  };
}

export interface WebWorkerInfo {
  id: string;
  worker: Worker | null;
  status: 'idle' | 'busy' | 'terminated' | 'error';
  tasksCompleted: number;
  lastActivity: Date;
  scriptUrl: string;
}

export class BrowserInfrastructure extends EventEmitter {
  private readonly config: BrowserInfrastructureConfig;
  private readonly logger: ConsoleLogger;
  private isInitialized = false;
  private metrics: BrowserMetrics | null = null;
  private webWorkers: Map<string, WebWorkerInfo> = new Map();
  private performanceObserver: PerformanceObserver | null = null;
  private metricsInterval: NodeJS.Timeout | null = null;

  constructor(config: BrowserInfrastructureConfig = {}) {
    super();

    this.config = {
      webWorkers: {
        maxWorkers: navigator.hardwareConcurrency || 4,
        scriptPath: '/worker.js',
        enableSharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
        ...config.webWorkers
      },
      storage: {
        preferredStorage: 'indexedDB',
        quotaLimit: 50, // 50MB default
        enableCompression: true,
        ...config.storage
      },
      performance: {
        enablePerformanceObserver: true,
        trackUserTiming: true,
        memoryMonitoring: 'memory' in performance,
        ...config.performance
      },
      ui: {
        enableProgressIndicator: true,
        theme: 'auto',
        enableNotifications: 'Notification' in window,
        ...config.ui
      },
      security: {
        enableCSP: true,
        allowEval: false,
        trustedOrigins: [window.location.origin],
        ...config.security
      },
      monitoring: {
        enableAnalytics: false,
        errorTracking: true,
        logging: LogLevel.INFO,
        ...config.monitoring
      }
    };

    this.logger = new ConsoleLogger(
      'BrowserInfrastructure',
      this.config.monitoring.logging || LogLevel.INFO
    );
  }

  public async initialize(): Promise<AsyncResult<void>> {
    try {
      this.logger.info('Initializing browser infrastructure...');

      // Check browser capabilities
      await this.validateBrowserCapabilities();

      // Initialize storage
      await this.initializeStorage();

      // Initialize web workers
      if (typeof Worker !== 'undefined') {
        await this.initializeWebWorkers();
      }

      // Initialize performance monitoring
      if (this.config.performance.enablePerformanceObserver) {
        this.initializePerformanceMonitoring();
      }

      // Initialize UI components
      await this.initializeUI();

      // Request permissions if needed
      await this.requestPermissions();

      // Start metrics collection
      this.startMetricsCollection();

      this.isInitialized = true;
      this.logger.info('Browser infrastructure initialized successfully');
      this.emit('initialized');

      return { success: true, value: undefined };
    } catch (error) {
      this.logger.error('Failed to initialize browser infrastructure:', error as Error);
      return { success: false, error: error as Error };
    }
  }

  public async shutdown(): Promise<AsyncResult<void>> {
    try {
      this.logger.info('Shutting down browser infrastructure...');

      // Stop metrics collection
      if (this.metricsInterval) {
        clearInterval(this.metricsInterval);
        this.metricsInterval = null;
      }

      // Stop performance observer
      if (this.performanceObserver) {
        this.performanceObserver.disconnect();
        this.performanceObserver = null;
      }

      // Terminate web workers
      await this.shutdownWebWorkers();

      // Clear storage if needed
      await this.cleanupStorage();

      this.isInitialized = false;
      this.logger.info('Browser infrastructure shut down successfully');
      this.emit('shutdown');

      return { success: true, value: undefined };
    } catch (error) {
      this.logger.error('Error during browser infrastructure shutdown:', error as Error);
      return { success: false, error: error as Error };
    }
  }

  public getPlatformType(): 'server' | 'pc' | 'browser' | 'mobile' {
    return 'browser';
  }

  public getCapabilities(): string[] {
    const capabilities = [
      'web-workers',
      'local-storage',
      'session-storage',
      'dom-manipulation',
      'event-handling',
      'ajax-requests'
    ];

    if ('indexedDB' in window) capabilities.push('indexed-db');
    if ('serviceWorker' in navigator) capabilities.push('service-worker');
    if ('WebAssembly' in window) capabilities.push('web-assembly');
    if ('SharedArrayBuffer' in window) capabilities.push('shared-array-buffer');
    if ('Notification' in window) capabilities.push('notifications');
    if ('geolocation' in navigator) capabilities.push('geolocation');

    return capabilities;
  }

  public async getMetrics(): Promise<BrowserMetrics> {
    if (!this.metrics) {
      await this.collectMetrics();
    }
    return this.metrics!;
  }

  public getWebWorkers(): WebWorkerInfo[] {
    return Array.from(this.webWorkers.values());
  }

  public async createWebWorker(scriptUrl?: string): Promise<AsyncResult<string>> {
    try {
      if (typeof Worker === 'undefined') {
        return { success: false, error: new Error('Web Workers not supported') };
      }

      if (this.webWorkers.size >= this.config.webWorkers.maxWorkers!) {
        return {
          success: false,
          error: new Error(`Maximum web workers (${this.config.webWorkers.maxWorkers}) reached`)
        };
      }

      const workerId = this.generateWorkerId();
      const workerScriptUrl = scriptUrl || this.config.webWorkers.scriptPath!;
      
      const worker = new Worker(workerScriptUrl);
      const workerInfo: WebWorkerInfo = {
        id: workerId,
        worker,
        status: 'idle',
        tasksCompleted: 0,
        lastActivity: new Date(),
        scriptUrl: workerScriptUrl
      };

      // Set up worker event handlers
      worker.onmessage = (event) => {
        workerInfo.lastActivity = new Date();
        this.emit('worker-message', workerId, event.data);
      };

      worker.onerror = (error) => {
        workerInfo.status = 'error';
        this.logger.error(`Worker ${workerId} error:`, error);
        this.emit('worker-error', workerId, error);
      };

      this.webWorkers.set(workerId, workerInfo);
      this.logger.info(`Web worker created: ${workerId}`);

      return { success: true, value: workerId };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  public async terminateWebWorker(workerId: string): Promise<AsyncResult<void>> {
    try {
      const workerInfo = this.webWorkers.get(workerId);
      if (!workerInfo) {
        return { success: false, error: new Error(`Web worker ${workerId} not found`) };
      }

      if (workerInfo.worker) {
        workerInfo.worker.terminate();
      }

      workerInfo.status = 'terminated';
      this.webWorkers.delete(workerId);
      this.logger.info(`Web worker terminated: ${workerId}`);

      return { success: true, value: undefined };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  public async postToWorker(workerId: string, message: any): Promise<AsyncResult<void>> {
    try {
      const workerInfo = this.webWorkers.get(workerId);
      if (!workerInfo || !workerInfo.worker) {
        return { success: false, error: new Error(`Web worker ${workerId} not available`) };
      }

      workerInfo.worker.postMessage(message);
      workerInfo.status = 'busy';
      workerInfo.lastActivity = new Date();

      return { success: true, value: undefined };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  private async validateBrowserCapabilities(): Promise<void> {
    const capabilities = this.getCapabilities();
    this.logger.info(`Browser capabilities: ${capabilities.join(', ')}`);

    // Check for required features
    if (!('localStorage' in window)) {
      throw new Error('localStorage not supported');
    }

    if (!('sessionStorage' in window)) {
      throw new Error('sessionStorage not supported');
    }
  }

  private async initializeStorage(): Promise<void> {
    this.logger.info(`Initializing ${this.config.storage.preferredStorage} storage...`);
    
    try {
      // Test storage availability
      const testKey = '_workflow_engine_test';
      const testValue = 'test';

      switch (this.config.storage.preferredStorage) {
        case 'localStorage':
          localStorage.setItem(testKey, testValue);
          localStorage.removeItem(testKey);
          break;
        case 'sessionStorage':
          sessionStorage.setItem(testKey, testValue);
          sessionStorage.removeItem(testKey);
          break;
        case 'indexedDB':
          if ('indexedDB' in window) {
            // IndexedDB test would go here
          } else {
            throw new Error('IndexedDB not supported');
          }
          break;
      }

      this.logger.info('Storage initialized successfully');
    } catch (error) {
      throw new Error(`Storage initialization failed: ${(error as Error).message}`);
    }
  }

  private async initializeWebWorkers(): Promise<void> {
    this.logger.info('Initializing web worker support...');
    
    // Web worker initialization logic would go here
    this.logger.info('Web worker support initialized');
  }

  private initializePerformanceMonitoring(): void {
    this.logger.info('Initializing performance monitoring...');
    
    if ('PerformanceObserver' in window) {
      this.performanceObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        this.emit('performance-entries', entries);
      });

      this.performanceObserver.observe({ 
        entryTypes: ['navigation', 'paint', 'measure', 'mark'] 
      });
    }
  }

  private async initializeUI(): Promise<void> {
    this.logger.info('Initializing UI components...');
    
    // UI initialization logic would go here
    if (this.config.ui.enableProgressIndicator) {
      // Create progress indicator
    }

    if (this.config.ui.theme === 'auto') {
      // Detect system theme preference
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      this.logger.info(`Auto theme detected: ${prefersDark ? 'dark' : 'light'}`);
    }
  }

  private async requestPermissions(): Promise<void> {
    if (this.config.ui.enableNotifications && 'Notification' in window) {
      if (Notification.permission === 'default') {
        await Notification.requestPermission();
      }
    }
  }

  private startMetricsCollection(): void {
    this.logger.info('Starting metrics collection...');
    
    this.metricsInterval = setInterval(async () => {
      await this.collectMetrics();
      this.emit('metrics', this.metrics);
    }, 10000); // Collect every 10 seconds
  }

  private async collectMetrics(): Promise<void> {
    const nav = performance.navigation;
    const timing = performance.timing;
    
    this.metrics = {
      browser: {
        userAgent: navigator.userAgent,
        language: navigator.language,
        platform: navigator.platform,
        cookieEnabled: navigator.cookieEnabled,
        onLine: navigator.onLine
      },
      performance: {
        navigation: {
          loadTime: timing.loadEventEnd - timing.navigationStart,
          domContentLoaded: timing.domContentLoadedEventEnd - timing.navigationStart,
          firstPaint: this.getFirstPaint(),
          firstContentfulPaint: this.getFirstContentfulPaint()
        },
        memory: (performance as any).memory ? {
          usedJSHeapSize: (performance as any).memory.usedJSHeapSize,
          totalJSHeapSize: (performance as any).memory.totalJSHeapSize,
          jsHeapSizeLimit: (performance as any).memory.jsHeapSizeLimit
        } : undefined,
        timing: {
          requestStart: timing.requestStart,
          responseEnd: timing.responseEnd,
          domLoading: timing.domLoading,
          domComplete: timing.domComplete
        }
      },
      storage: {
        localStorage: {
          available: 'localStorage' in window,
          used: this.getStorageUsed('localStorage'),
          quota: this.getStorageQuota('localStorage')
        },
        sessionStorage: {
          available: 'sessionStorage' in window,
          used: this.getStorageUsed('sessionStorage')
        },
        indexedDB: {
          available: 'indexedDB' in window,
          quota: undefined, // Would need to query navigator.storage
          usage: undefined
        }
      },
      webWorkers: {
        supported: typeof Worker !== 'undefined',
        active: this.webWorkers.size,
        maxAllowed: this.config.webWorkers.maxWorkers!
      }
    };
  }

  private getFirstPaint(): number | undefined {
    const paintEntries = performance.getEntriesByType('paint');
    const firstPaint = paintEntries.find(entry => entry.name === 'first-paint');
    return firstPaint?.startTime;
  }

  private getFirstContentfulPaint(): number | undefined {
    const paintEntries = performance.getEntriesByType('paint');
    const firstContentfulPaint = paintEntries.find(entry => entry.name === 'first-contentful-paint');
    return firstContentfulPaint?.startTime;
  }

  private getStorageUsed(storageType: 'localStorage' | 'sessionStorage'): number {
    try {
      const storage = storageType === 'localStorage' ? localStorage : sessionStorage;
      let total = 0;
      for (let key in storage) {
        if (storage.hasOwnProperty(key)) {
          total += storage[key].length + key.length;
        }
      }
      return total;
    } catch {
      return 0;
    }
  }

  private getStorageQuota(storageType: 'localStorage' | 'sessionStorage'): number {
    // This is an approximation - actual quota detection is complex
    return 5 * 1024 * 1024; // 5MB typical quota
  }

  private async shutdownWebWorkers(): Promise<void> {
    this.logger.info('Shutting down web workers...');
    
    for (const [workerId] of this.webWorkers) {
      await this.terminateWebWorker(workerId);
    }
    
    this.webWorkers.clear();
  }

  private async cleanupStorage(): Promise<void> {
    this.logger.info('Cleaning up storage...');
    // Storage cleanup logic would go here
  }

  private generateWorkerId(): string {
    return `browser_worker_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}