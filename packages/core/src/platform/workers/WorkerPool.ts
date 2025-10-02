/**
 * @fileoverview Worker Pool Infrastructure Implementation
 * @module @universal-workflow-engine/core/platform/workers
 */

import { ConsoleLogger } from '../../utils/Logger';
import { AsyncResult, LogLevel } from '@universal-workflow-engine/types';
import { EventEmitter } from 'events';

export interface WorkerTask {
  id: string;
  type: string;
  data: any;
  priority: number;
  timeout?: number;
  retries?: number;
  onProgress?: (progress: number) => void;
  onComplete?: (result: any) => void;
  onError?: (error: Error) => void;
}

export interface WorkerPoolConfig {
  maxWorkers?: number;
  minWorkers?: number;
  idleTimeout?: number;
  taskTimeout?: number;
  maxRetries?: number;
  queueLimit?: number;
  scaling?: {
    enabled: boolean;
    scaleUpThreshold: number;
    scaleDownThreshold: number;
    scaleUpCooldown: number;
    scaleDownCooldown: number;
  };
}

export interface WorkerStats {
  totalWorkers: number;
  activeWorkers: number;
  idleWorkers: number;
  queuedTasks: number;
  completedTasks: number;
  failedTasks: number;
  averageExecutionTime: number;
}

export abstract class BaseWorkerPool extends EventEmitter {
  protected readonly logger: ConsoleLogger;
  protected readonly config: Required<WorkerPoolConfig>;
  protected workers: Map<string, any> = new Map();
  protected taskQueue: WorkerTask[] = [];
  protected activeTasks: Map<string, WorkerTask> = new Map();
  protected stats: WorkerStats;
  protected isInitialized = false;
  protected isShuttingDown = false;
  protected lastScaleAction = 0;

  constructor(config: WorkerPoolConfig = {}) {
    super();
    
    this.config = {
      maxWorkers: config.maxWorkers || 4,
      minWorkers: config.minWorkers || 1,
      idleTimeout: config.idleTimeout || 30000,
      taskTimeout: config.taskTimeout || 60000,
      maxRetries: config.maxRetries || 3,
      queueLimit: config.queueLimit || 1000,
      scaling: {
        enabled: config.scaling?.enabled ?? true,
        scaleUpThreshold: config.scaling?.scaleUpThreshold ?? 0.8,
        scaleDownThreshold: config.scaling?.scaleDownThreshold ?? 0.2,
        scaleUpCooldown: config.scaling?.scaleUpCooldown ?? 30000,
        scaleDownCooldown: config.scaling?.scaleDownCooldown ?? 60000,
        ...config.scaling
      }
    };

    this.logger = new ConsoleLogger('WorkerPool', LogLevel.INFO);
    this.stats = this.initializeStats();
  }

  public async initialize(): Promise<void> {
    if (this.isInitialized) {
      this.logger.warn('Worker pool already initialized');
      return;
    }

    this.logger.info('Initializing worker pool...');

    try {
      // Create minimum workers
      for (let i = 0; i < this.config.minWorkers; i++) {
        await this.createWorker();
      }

      // Start monitoring
      this.startMonitoring();

      this.isInitialized = true;
      this.logger.info(`Worker pool initialized with ${this.workers.size} workers`);
      this.emit('initialized');
    } catch (error) {
      this.logger.error('Failed to initialize worker pool:', error as Error);
      throw error;
    }
  }

  public async shutdown(): Promise<void> {
    if (!this.isInitialized || this.isShuttingDown) {
      return;
    }

    this.logger.info('Shutting down worker pool...');
    this.isShuttingDown = true;

    try {
      // Complete active tasks
      await this.completeActiveTasks();

      // Shutdown all workers
      await this.shutdownAllWorkers();

      this.isInitialized = false;
      this.logger.info('Worker pool shut down successfully');
      this.emit('shutdown');
    } catch (error) {
      this.logger.error('Error during worker pool shutdown:', error as Error);
      throw error;
    }
  }

  public async submitTask(task: WorkerTask): Promise<AsyncResult<any>> {
    if (!this.isInitialized) {
      return { success: false, error: new Error('Worker pool not initialized') };
    }

    if (this.isShuttingDown) {
      return { success: false, error: new Error('Worker pool is shutting down') };
    }

    if (this.taskQueue.length >= this.config.queueLimit) {
      return { success: false, error: new Error('Task queue limit exceeded') };
    }

    this.logger.debug(`Submitting task: ${task.id} (${task.type})`);

    // Add task to queue with defaults
    const enhancedTask: WorkerTask = {
      ...task,
      timeout: task.timeout || this.config.taskTimeout,
      retries: task.retries ?? this.config.maxRetries,
      priority: task.priority || 0
    };

    this.taskQueue.push(enhancedTask);
    this.taskQueue.sort((a, b) => b.priority - a.priority);

    // Try to assign task immediately
    await this.processQueue();

    // Auto-scaling
    if (this.config.scaling.enabled) {
      await this.checkScaling();
    }

    this.emit('taskSubmitted', task);

    return new Promise((resolve) => {
      const originalOnComplete = enhancedTask.onComplete;
      const originalOnError = enhancedTask.onError;

      enhancedTask.onComplete = (result: any) => {
        if (originalOnComplete) originalOnComplete(result);
        resolve({ success: true, value: result });
      };

      enhancedTask.onError = (error: Error) => {
        if (originalOnError) originalOnError(error);
        resolve({ success: false, error });
      };
    });
  }

  public getStats(): WorkerStats {
    return { ...this.stats };
  }

  public getQueueLength(): number {
    return this.taskQueue.length;
  }

  public getActiveTaskCount(): number {
    return this.activeTasks.size;
  }

  protected abstract createWorker(): Promise<string>;
  protected abstract destroyWorker(workerId: string): Promise<void>;
  protected abstract assignTask(workerId: string, task: WorkerTask): Promise<void>;

  protected async processQueue(): Promise<void> {
    if (this.taskQueue.length === 0) {
      return;
    }

    const availableWorkers = Array.from(this.workers.keys()).filter(
      workerId => !this.activeTasks.has(workerId)
    );

    for (const workerId of availableWorkers) {
      if (this.taskQueue.length === 0) break;

      const task = this.taskQueue.shift()!;
      this.activeTasks.set(workerId, task);

      try {
        await this.assignTask(workerId, task);
        this.logger.debug(`Task ${task.id} assigned to worker ${workerId}`);
      } catch (error) {
        this.logger.error(`Failed to assign task ${task.id}:`, error as Error);
        this.handleTaskError(task, error as Error);
        this.activeTasks.delete(workerId);
      }
    }
  }

  protected handleTaskComplete(workerId: string, result: any): void {
    const task = this.activeTasks.get(workerId);
    if (!task) return;

    this.activeTasks.delete(workerId);
    this.stats.completedTasks++;
    this.logger.debug(`Task ${task.id} completed by worker ${workerId}`);

    if (task.onComplete) {
      task.onComplete(result);
    }

    this.emit('taskCompleted', { task, result, workerId });

    // Process next task
    this.processQueue();
  }

  protected handleTaskError(task: WorkerTask, error: Error): void {
    if (task.retries && task.retries > 0) {
      task.retries--;
      this.taskQueue.unshift(task); // Retry with higher priority
      this.logger.debug(`Task ${task.id} failed, retrying (${task.retries} retries left)`);
    } else {
      this.stats.failedTasks++;
      this.logger.error(`Task ${task.id} failed permanently:`, error);

      if (task.onError) {
        task.onError(error);
      }

      this.emit('taskFailed', { task, error });
    }
  }

  private async checkScaling(): Promise<void> {
    const now = Date.now();
    const { scaling } = this.config;

    // Check cooldown
    if (now - this.lastScaleAction < scaling.scaleUpCooldown) {
      return;
    }

    const utilizationRate = this.activeTasks.size / this.workers.size;

    // Scale up
    if (utilizationRate >= scaling.scaleUpThreshold && 
        this.workers.size < this.config.maxWorkers &&
        this.taskQueue.length > 0) {
      
      await this.createWorker();
      this.lastScaleAction = now;
      this.logger.info(`Scaled up to ${this.workers.size} workers`);
      this.emit('scaledUp', this.workers.size);
    }
    // Scale down
    else if (utilizationRate <= scaling.scaleDownThreshold && 
             this.workers.size > this.config.minWorkers &&
             now - this.lastScaleAction >= scaling.scaleDownCooldown) {
      
      const idleWorkers = Array.from(this.workers.keys()).filter(
        workerId => !this.activeTasks.has(workerId)
      );

      if (idleWorkers.length > 0) {
        const workerToRemove = idleWorkers[0];
        if (workerToRemove) {
          await this.destroyWorker(workerToRemove);
          this.lastScaleAction = now;
          this.logger.info(`Scaled down to ${this.workers.size} workers`);
          this.emit('scaledDown', this.workers.size);
        }
      }
    }
  }

  private startMonitoring(): void {
    const monitoringInterval = setInterval(() => {
      if (!this.isInitialized || this.isShuttingDown) {
        clearInterval(monitoringInterval);
        return;
      }

      this.updateStats();
      this.emit('stats', this.getStats());
    }, 5000);
  }

  private updateStats(): void {
    this.stats.totalWorkers = this.workers.size;
    this.stats.activeWorkers = this.activeTasks.size;
    this.stats.idleWorkers = this.workers.size - this.activeTasks.size;
    this.stats.queuedTasks = this.taskQueue.length;
  }

  private async completeActiveTasks(): Promise<void> {
    const timeout = 30000; // 30 seconds
    const startTime = Date.now();

    while (this.activeTasks.size > 0 && Date.now() - startTime < timeout) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    if (this.activeTasks.size > 0) {
      this.logger.warn(`${this.activeTasks.size} tasks still active during shutdown`);
    }
  }

  private async shutdownAllWorkers(): Promise<void> {
    const shutdownPromises = Array.from(this.workers.keys()).map(
      workerId => this.destroyWorker(workerId)
    );

    await Promise.allSettled(shutdownPromises);
  }

  private initializeStats(): WorkerStats {
    return {
      totalWorkers: 0,
      activeWorkers: 0,
      idleWorkers: 0,
      queuedTasks: 0,
      completedTasks: 0,
      failedTasks: 0,
      averageExecutionTime: 0
    };
  }
}

/**
 * Thread Pool Worker (Node.js)
 */
export class ThreadPoolWorker extends BaseWorkerPool {
  private readonly workerThreadModule: any;

  constructor(config: WorkerPoolConfig = {}) {
    super(config);
    
    try {
      this.workerThreadModule = require('worker_threads');
    } catch (error) {
      this.logger.warn('Worker threads not available, falling back to basic implementation');
    }
  }

  protected async createWorker(): Promise<string> {
    const workerId = `worker-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    if (this.workerThreadModule) {
      const { Worker } = this.workerThreadModule;
      const worker = new Worker(`
        const { parentPort } = require('worker_threads');
        
        parentPort.on('message', async (task) => {
          try {
            // Process task based on type
            const result = await processTask(task);
            parentPort.postMessage({ type: 'success', taskId: task.id, result });
          } catch (error) {
            parentPort.postMessage({ 
              type: 'error', 
              taskId: task.id, 
              error: error.message 
            });
          }
        });
        
        async function processTask(task) {
          // Basic task processing
          return { processed: true, data: task.data };
        }
      `, { eval: true });

      worker.on('message', (message: any) => {
        if (message.type === 'success') {
          this.handleTaskComplete(workerId, message.result);
        } else if (message.type === 'error') {
          const task = this.activeTasks.get(workerId);
          if (task) {
            this.handleTaskError(task, new Error(message.error));
          }
        }
      });

      worker.on('error', (error: Error) => {
        this.logger.error(`Worker ${workerId} error:`, error);
        const task = this.activeTasks.get(workerId);
        if (task) {
          this.handleTaskError(task, error);
        }
      });

      this.workers.set(workerId, worker);
    } else {
      // Fallback to simple async processing
      this.workers.set(workerId, { type: 'simple' });
    }

    this.logger.debug(`Created worker: ${workerId}`);
    return workerId;
  }

  protected async destroyWorker(workerId: string): Promise<void> {
    const worker = this.workers.get(workerId);
    if (!worker) return;

    if (worker.terminate) {
      await worker.terminate();
    }

    this.workers.delete(workerId);
    this.logger.debug(`Destroyed worker: ${workerId}`);
  }

  protected async assignTask(workerId: string, task: WorkerTask): Promise<void> {
    const worker = this.workers.get(workerId);
    if (!worker) {
      throw new Error(`Worker ${workerId} not found`);
    }

    if (worker.postMessage) {
      worker.postMessage(task);
    } else {
      // Fallback processing
      setTimeout(async () => {
        try {
          const result = { processed: true, data: task.data };
          this.handleTaskComplete(workerId, result);
        } catch (error) {
          this.handleTaskError(task, error as Error);
        }
      }, Math.random() * 1000 + 500); // Simulate processing time
    }
  }
}

/**
 * Web Worker Pool (Browser)
 */
export class WebWorkerPool extends BaseWorkerPool {
  private readonly workerScript: string;

  constructor(config: WorkerPoolConfig & { workerScript?: string } = {}) {
    super(config);
    
    this.workerScript = config.workerScript || this.getDefaultWorkerScript();
  }

  protected async createWorker(): Promise<string> {
    const workerId = `webworker-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    if (typeof Worker !== 'undefined') {
      const blob = new Blob([this.workerScript], { type: 'application/javascript' });
      const workerUrl = URL.createObjectURL(blob);
      const worker = new Worker(workerUrl);

      worker.onmessage = (event) => {
        const { type, result, error } = event.data;
        
        if (type === 'success') {
          this.handleTaskComplete(workerId, result);
        } else if (type === 'error') {
          const task = this.activeTasks.get(workerId);
          if (task) {
            this.handleTaskError(task, new Error(error));
          }
        }
      };

      worker.onerror = (errorEvent) => {
        const errorMessage = errorEvent.message || 'Worker error';
        this.logger.error(`Web worker ${workerId} error: ${errorMessage}`);
        const task = this.activeTasks.get(workerId);
        if (task) {
          this.handleTaskError(task, new Error(errorMessage));
        }
      };

      this.workers.set(workerId, { worker, url: workerUrl });
    } else {
      // Fallback to main thread processing
      this.workers.set(workerId, { type: 'main-thread' });
    }

    this.logger.debug(`Created web worker: ${workerId}`);
    return workerId;
  }

  protected async destroyWorker(workerId: string): Promise<void> {
    const workerData = this.workers.get(workerId);
    if (!workerData) return;

    if (workerData.worker) {
      workerData.worker.terminate();
      if (workerData.url) {
        URL.revokeObjectURL(workerData.url);
      }
    }

    this.workers.delete(workerId);
    this.logger.debug(`Destroyed web worker: ${workerId}`);
  }

  protected async assignTask(workerId: string, task: WorkerTask): Promise<void> {
    const workerData = this.workers.get(workerId);
    if (!workerData) {
      throw new Error(`Web worker ${workerId} not found`);
    }

    if (workerData.worker) {
      workerData.worker.postMessage(task);
    } else {
      // Fallback processing in main thread
      setTimeout(async () => {
        try {
          const result = { processed: true, data: task.data };
          this.handleTaskComplete(workerId, result);
        } catch (error) {
          this.handleTaskError(task, error as Error);
        }
      }, Math.random() * 1000 + 500);
    }
  }

  private getDefaultWorkerScript(): string {
    return `
      self.onmessage = function(event) {
        const task = event.data;
        
        try {
          // Process task based on type
          const result = processTask(task);
          
          self.postMessage({ 
            type: 'success', 
            taskId: task.id, 
            result: result 
          });
        } catch (error) {
          self.postMessage({ 
            type: 'error', 
            taskId: task.id, 
            error: error.message 
          });
        }
      };
      
      function processTask(task) {
        // Basic task processing
        return { processed: true, data: task.data };
      }
    `;
  }
}