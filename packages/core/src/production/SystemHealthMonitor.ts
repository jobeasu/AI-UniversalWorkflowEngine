/**
 * @fileoverview System Health Monitor - Phase 6 Production Component
 * @module @universal-workflow-engine/core/production
 * 
 * 시스템 전체의 건강 상태를 실시간으로 모니터링하고 이상 징후를 감지하는
 * 포괄적인 헬스 체크 시스템입니다.
 */

import { EventEmitter } from 'events';
import { Logger } from '@universal-workflow-engine/types';

/**
 * Health check types
 */
export enum HealthCheckType {
  SYSTEM = 'system',
  COMPONENT = 'component',
  RESOURCE = 'resource',
  CONNECTIVITY = 'connectivity',
  PERFORMANCE = 'performance',
  SECURITY = 'security'
}

/**
 * Health status levels
 */
export enum HealthStatus {
  HEALTHY = 'healthy',
  WARNING = 'warning',
  CRITICAL = 'critical',
  UNKNOWN = 'unknown'
}

/**
 * Health check result
 */
export interface HealthCheckResult {
  id: string;
  name: string;
  type: HealthCheckType;
  status: HealthStatus;
  message: string;
  details: Record<string, any>;
  timestamp: number;
  duration: number;
  metadata: {
    version: string;
    component: string;
    environment: string;
  };
}

/**
 * Health check configuration
 */
export interface HealthCheckConfig {
  id: string;
  name: string;
  type: HealthCheckType;
  enabled: boolean;
  interval: number;
  timeout: number;
  retries: number;
  thresholds: {
    warning: Record<string, number>;
    critical: Record<string, number>;
  };
  dependencies: string[];
  tags: string[];
}

/**
 * System health summary
 */
export interface SystemHealthSummary {
  overall: HealthStatus;
  components: Record<string, HealthStatus>;
  metrics: {
    uptime: number;
    totalChecks: number;
    healthyChecks: number;
    warningChecks: number;
    criticalChecks: number;
  };
  issues: {
    critical: HealthCheckResult[];
    warnings: HealthCheckResult[];
  };
  lastUpdated: number;
}

/**
 * Health check provider interface
 */
export interface HealthCheckProvider {
  execute(): Promise<HealthCheckResult>;
}

/**
 * Built-in health check providers
 */
export class MemoryHealthProvider implements HealthCheckProvider {
  constructor(
    private readonly config: HealthCheckConfig,
    private readonly logger: Logger
  ) {}

  public async execute(): Promise<HealthCheckResult> {
    const start = Date.now();
    
    try {
      const memUsage = process.memoryUsage();
      const totalMem = require('os').totalmem();
      const freeMem = require('os').freemem();
      
      const usedMemory = memUsage.heapUsed / 1024 / 1024; // MB
      const freeMemoryPercent = (freeMem / totalMem) * 100;
      
      let status = HealthStatus.HEALTHY;
      let message = 'Memory usage is normal';
      
      if (usedMemory > (this.config.thresholds.critical?.['memory'] || 1000)) {
        status = HealthStatus.CRITICAL;
        message = `Critical memory usage: ${usedMemory.toFixed(2)} MB`;
      } else if (usedMemory > (this.config.thresholds.warning?.['memory'] || 500)) {
        status = HealthStatus.WARNING;
        message = `High memory usage: ${usedMemory.toFixed(2)} MB`;
      }
      
      return {
        id: this.config.id,
        name: this.config.name,
        type: this.config.type,
        status,
        message,
        details: {
          heapUsed: usedMemory,
          heapTotal: memUsage.heapTotal / 1024 / 1024,
          external: memUsage.external / 1024 / 1024,
          arrayBuffers: memUsage.arrayBuffers / 1024 / 1024,
          freeMemoryPercent: freeMemoryPercent.toFixed(2)
        },
        timestamp: Date.now(),
        duration: Date.now() - start,
        metadata: {
          version: '1.0.0',
          component: 'memory-monitor',
          environment: process.env['NODE_ENV'] || 'development'
        }
      };
    } catch (error) {
      this.logger.error('Memory health check failed:', error as Error);
      
      return {
        id: this.config.id,
        name: this.config.name,
        type: this.config.type,
        status: HealthStatus.CRITICAL,
        message: `Health check failed: ${(error as Error).message}`,
        details: { error: (error as Error).message },
        timestamp: Date.now(),
        duration: Date.now() - start,
        metadata: {
          version: '1.0.0',
          component: 'memory-monitor',
          environment: process.env['NODE_ENV'] || 'development'
        }
      };
    }
  }
}

export class CpuHealthProvider implements HealthCheckProvider {
  constructor(
    private readonly config: HealthCheckConfig,
    private readonly logger: Logger
  ) {}

  public async execute(): Promise<HealthCheckResult> {
    const start = Date.now();
    
    try {
      const loadAvg = require('os').loadavg();
      const cpuCount = require('os').cpus().length;
      
      const avgLoad = loadAvg[0] / cpuCount * 100;
      
      let status = HealthStatus.HEALTHY;
      let message = 'CPU usage is normal';
      
      if (avgLoad > (this.config.thresholds.critical?.['cpu'] || 90)) {
        status = HealthStatus.CRITICAL;
        message = `Critical CPU usage: ${avgLoad.toFixed(2)}%`;
      } else if (avgLoad > (this.config.thresholds.warning?.['cpu'] || 70)) {
        status = HealthStatus.WARNING;
        message = `High CPU usage: ${avgLoad.toFixed(2)}%`;
      }
      
      return {
        id: this.config.id,
        name: this.config.name,
        type: this.config.type,
        status,
        message,
        details: {
          loadAvg1m: loadAvg[0],
          loadAvg5m: loadAvg[1],
          loadAvg15m: loadAvg[2],
          cpuCount,
          avgLoadPercent: avgLoad.toFixed(2)
        },
        timestamp: Date.now(),
        duration: Date.now() - start,
        metadata: {
          version: '1.0.0',
          component: 'cpu-monitor',
          environment: process.env['NODE_ENV'] || 'development'
        }
      };
    } catch (error) {
      this.logger.error('CPU health check failed:', error as Error);
      
      return {
        id: this.config.id,
        name: this.config.name,
        type: this.config.type,
        status: HealthStatus.CRITICAL,
        message: `Health check failed: ${(error as Error).message}`,
        details: { error: (error as Error).message },
        timestamp: Date.now(),
        duration: Date.now() - start,
        metadata: {
          version: '1.0.0',
          component: 'cpu-monitor',
          environment: process.env['NODE_ENV'] || 'development'
        }
      };
    }
  }
}

export class DatabaseHealthProvider implements HealthCheckProvider {
  constructor(
    private readonly config: HealthCheckConfig,
    private readonly logger: Logger,
    private readonly connectionString?: string
  ) {}

  public async execute(): Promise<HealthCheckResult> {
    const start = Date.now();
    
    try {
      // Simulate database connectivity check
      const isConnected = this.connectionString ? true : false;
      const responseTime = Math.random() * 100; // Simulated response time
      
      let status = HealthStatus.HEALTHY;
      let message = 'Database connection is healthy';
      
      if (!isConnected) {
        status = HealthStatus.CRITICAL;
        message = 'Database connection failed';
      } else if (responseTime > (this.config.thresholds.critical?.['responseTime'] || 2000)) {
        status = HealthStatus.CRITICAL;
        message = `Database response time critical: ${responseTime.toFixed(2)}ms`;
      } else if (responseTime > (this.config.thresholds.warning?.['responseTime'] || 500)) {
        status = HealthStatus.WARNING;
        message = `Database response time high: ${responseTime.toFixed(2)}ms`;
      }
      
      return {
        id: this.config.id,
        name: this.config.name,
        type: this.config.type,
        status,
        message,
        details: {
          connected: isConnected,
          responseTime: responseTime.toFixed(2),
          connectionString: this.connectionString ? '***' : 'not configured'
        },
        timestamp: Date.now(),
        duration: Date.now() - start,
        metadata: {
          version: '1.0.0',
          component: 'database-monitor',
          environment: process.env['NODE_ENV'] || 'development'
        }
      };
    } catch (error) {
      this.logger.error('Database health check failed:', error as Error);
      
      return {
        id: this.config.id,
        name: this.config.name,
        type: this.config.type,
        status: HealthStatus.CRITICAL,
        message: `Health check failed: ${(error as Error).message}`,
        details: { error: (error as Error).message },
        timestamp: Date.now(),
        duration: Date.now() - start,
        metadata: {
          version: '1.0.0',
          component: 'database-monitor',
          environment: process.env['NODE_ENV'] || 'development'
        }
      };
    }
  }
}

/**
 * System Health Monitor
 */
export class SystemHealthMonitor extends EventEmitter {
  private readonly checks = new Map<string, HealthCheckConfig>();
  private readonly providers = new Map<string, HealthCheckProvider>();
  private readonly results = new Map<string, HealthCheckResult>();
  private readonly intervals = new Map<string, NodeJS.Timeout>();
  
  private isStarted = false;
  private startTime = 0;

  constructor(
    private readonly logger: Logger,
    private readonly options: {
      defaultInterval?: number;
      defaultTimeout?: number;
      maxRetries?: number;
      alertThreshold?: number;
    } = {}
  ) {
    super();
    
    this.options = {
      defaultInterval: 30000, // 30 seconds
      defaultTimeout: 5000,   // 5 seconds
      maxRetries: 3,
      alertThreshold: 0.8,    // 80%
      ...this.options
    };
  }

  /**
   * Register a health check
   */
  public registerCheck(
    config: HealthCheckConfig,
    provider: HealthCheckProvider
  ): void {
    this.checks.set(config.id, config);
    this.providers.set(config.id, provider);
    
    this.logger.info(`Health check registered: ${config.name} (${config.type})`);
    
    if (this.isStarted && config.enabled) {
      this.scheduleCheck(config.id);
    }
  }

  /**
   * Unregister a health check
   */
  public unregisterCheck(checkId: string): void {
    const interval = this.intervals.get(checkId);
    if (interval) {
      clearInterval(interval);
      this.intervals.delete(checkId);
    }
    
    this.checks.delete(checkId);
    this.providers.delete(checkId);
    this.results.delete(checkId);
    
    this.logger.info(`Health check unregistered: ${checkId}`);
  }

  /**
   * Start health monitoring
   */
  public start(): void {
    if (this.isStarted) {
      this.logger.warn('Health monitor already started');
      return;
    }
    
    this.isStarted = true;
    this.startTime = Date.now();
    
    // Schedule all enabled checks
    for (const [checkId, config] of this.checks) {
      if (config.enabled) {
        this.scheduleCheck(checkId);
      }
    }
    
    this.logger.info(`Health monitor started with ${this.checks.size} checks`);
    this.emit('started');
  }

  /**
   * Stop health monitoring
   */
  public stop(): void {
    if (!this.isStarted) {
      return;
    }
    
    this.isStarted = false;
    
    // Clear all intervals
    for (const interval of this.intervals.values()) {
      clearInterval(interval);
    }
    this.intervals.clear();
    
    this.logger.info('Health monitor stopped');
    this.emit('stopped');
  }

  /**
   * Get system health summary
   */
  public getHealthSummary(): SystemHealthSummary {
    const results = Array.from(this.results.values());
    const components: Record<string, HealthStatus> = {};
    
    let healthyCount = 0;
    let warningCount = 0;
    let criticalCount = 0;
    
    const criticalIssues: HealthCheckResult[] = [];
    const warnings: HealthCheckResult[] = [];
    
    for (const result of results) {
      components[result.id] = result.status;
      
      switch (result.status) {
        case HealthStatus.HEALTHY:
          healthyCount++;
          break;
        case HealthStatus.WARNING:
          warningCount++;
          warnings.push(result);
          break;
        case HealthStatus.CRITICAL:
          criticalCount++;
          criticalIssues.push(result);
          break;
      }
    }
    
    let overall = HealthStatus.HEALTHY;
    if (criticalCount > 0) {
      overall = HealthStatus.CRITICAL;
    } else if (warningCount > 0) {
      overall = HealthStatus.WARNING;
    } else if (results.length === 0) {
      overall = HealthStatus.UNKNOWN;
    }
    
    return {
      overall,
      components,
      metrics: {
        uptime: this.startTime ? Date.now() - this.startTime : 0,
        totalChecks: results.length,
        healthyChecks: healthyCount,
        warningChecks: warningCount,
        criticalChecks: criticalCount
      },
      issues: {
        critical: criticalIssues,
        warnings
      },
      lastUpdated: Date.now()
    };
  }

  /**
   * Get specific check result
   */
  public getCheckResult(checkId: string): HealthCheckResult | undefined {
    return this.results.get(checkId);
  }

  /**
   * Run a specific health check immediately
   */
  public async runCheck(checkId: string): Promise<HealthCheckResult> {
    const provider = this.providers.get(checkId);
    if (!provider) {
      throw new Error(`Health check not found: ${checkId}`);
    }
    
    const result = await this.executeCheck(checkId, provider);
    this.results.set(checkId, result);
    
    this.emit('check-completed', result);
    return result;
  }

  /**
   * Run all health checks
   */
  public async runAllChecks(): Promise<HealthCheckResult[]> {
    const results: HealthCheckResult[] = [];
    
    for (const [checkId, provider] of this.providers) {
      try {
        const result = await this.executeCheck(checkId, provider);
        this.results.set(checkId, result);
        results.push(result);
        
        this.emit('check-completed', result);
      } catch (error) {
        this.logger.error(`Failed to run health check ${checkId}:`, error as Error);
      }
    }
    
    return results;
  }

  /**
   * Schedule a health check
   */
  private scheduleCheck(checkId: string): void {
    const config = this.checks.get(checkId);
    const provider = this.providers.get(checkId);
    
    if (!config || !provider) {
      return;
    }
    
    const interval = setInterval(async () => {
      try {
        const result = await this.executeCheck(checkId, provider);
        this.results.set(checkId, result);
        
        this.emit('check-completed', result);
        
        // Emit alerts for critical/warning states
        if (result.status === HealthStatus.CRITICAL) {
          this.emit('critical-alert', result);
        } else if (result.status === HealthStatus.WARNING) {
          this.emit('warning-alert', result);
        }
      } catch (error) {
        this.logger.error(`Health check failed ${checkId}:`, error as Error);
      }
    }, config.interval || this.options.defaultInterval);
    
    this.intervals.set(checkId, interval);
  }

  /**
   * Execute a health check with timeout and retries
   */
  private async executeCheck(
    checkId: string,
    provider: HealthCheckProvider
  ): Promise<HealthCheckResult> {
    const config = this.checks.get(checkId);
    const timeout = config?.timeout || this.options.defaultTimeout || 5000;
    const maxRetries = this.options.maxRetries || 3;
    
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await Promise.race([
          provider.execute(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Health check timeout')), timeout)
          )
        ]);
        
        return result;
      } catch (error) {
        lastError = error as Error;
        
        if (attempt < maxRetries) {
          this.logger.warn(`Health check ${checkId} failed, retrying... (${attempt + 1}/${maxRetries})`);
          await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
        }
      }
    }
    
    throw lastError || new Error('Health check failed after retries');
  }
}

/**
 * Default health check configurations
 */
export const defaultHealthChecks: HealthCheckConfig[] = [
  {
    id: 'memory',
    name: 'Memory Usage',
    type: HealthCheckType.RESOURCE,
    enabled: true,
    interval: 30000,
    timeout: 5000,
    retries: 2,
    thresholds: {
      warning: { memory: 500 }, // 500MB
      critical: { memory: 1000 } // 1GB
    },
    dependencies: [],
    tags: ['system', 'resource']
  },
  {
    id: 'cpu',
    name: 'CPU Usage',
    type: HealthCheckType.PERFORMANCE,
    enabled: true,
    interval: 30000,
    timeout: 5000,
    retries: 2,
    thresholds: {
      warning: { cpu: 70 }, // 70%
      critical: { cpu: 90 }  // 90%
    },
    dependencies: [],
    tags: ['system', 'performance']
  },
  {
    id: 'database',
    name: 'Database Connectivity',
    type: HealthCheckType.CONNECTIVITY,
    enabled: false, // Disabled by default, enable when database is configured
    interval: 60000,
    timeout: 10000,
    retries: 3,
    thresholds: {
      warning: { responseTime: 500 },   // 500ms
      critical: { responseTime: 2000 }  // 2s
    },
    dependencies: [],
    tags: ['database', 'connectivity']
  }
];

export default SystemHealthMonitor;