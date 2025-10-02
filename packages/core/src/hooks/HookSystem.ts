/**
 * @fileoverview Hook system for extensible plugin architecture
 * @module @universal-workflow-engine/core/hooks
 */

import { Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';
import { EventBus } from '../events/EventBus';

/**
 * Hook handler function type
 */
export type HookHandler<T = any, R = any> = (
  data: T,
  context: HookContext
) => R | Promise<R>;

/**
 * Hook filter function type
 */
export type HookFilter<T = any> = (
  value: T,
  context: HookContext
) => T | Promise<T>;

/**
 * Hook context interface
 */
export interface HookContext {
  readonly hookName: string;
  readonly priority: number;
  readonly pluginName?: string;
  readonly metadata?: Record<string, any>;
  readonly timestamp: number;
  
  /**
   * Stop propagation to remaining handlers
   */
  stopPropagation(): void;
  
  /**
   * Check if propagation is stopped
   */
  isPropagationStopped(): boolean;
}

/**
 * Hook registration info
 */
export interface HookRegistration<T = any, R = any> {
  readonly id: string;
  readonly hookName: string;
  readonly handler: HookHandler<T, R> | HookFilter<T>;
  readonly priority: number;
  readonly pluginName?: string;
  readonly metadata?: Record<string, any>;
  readonly tags?: string[];
  readonly once?: boolean;
  readonly condition?: (data: T, context: HookContext) => boolean;
}

/**
 * Hook execution result
 */
export interface HookResult<T = any> {
  readonly value: T;
  readonly handlerCount: number;
  readonly executionTime: number;
  readonly stopped: boolean;
  readonly errors: Error[];
}

/**
 * Hook system configuration
 */
export interface HookSystemConfig {
  enableMetrics?: boolean;
  enableErrorHandling?: boolean;
  enableProfiling?: boolean;
  maxExecutionTime?: number;
  maxHandlers?: number;
}

/**
 * Hook context implementation
 */
class HookContextImpl implements HookContext {
  public readonly timestamp: number;
  private _propagationStopped = false;

  constructor(
    public readonly hookName: string,
    public readonly priority: number,
    public readonly pluginName?: string,
    public readonly metadata?: Record<string, any>
  ) {
    this.timestamp = Date.now();
  }

  public stopPropagation(): void {
    this._propagationStopped = true;
  }

  public isPropagationStopped(): boolean {
    return this._propagationStopped;
  }
}

/**
 * Hook system for extensible plugin architecture
 */
export class HookSystem {
  private readonly config: Required<HookSystemConfig>;
  private readonly logger: Logger;
  private readonly eventBus: EventBus;
  private readonly hooks = new Map<string, HookRegistration[]>();
  private readonly metrics = new Map<string, HookMetrics>();
  private hookIdCounter = 0;

  constructor(config: HookSystemConfig = {}) {
    this.config = {
      enableMetrics: true,
      enableErrorHandling: true,
      enableProfiling: false,
      maxExecutionTime: 30000,
      maxHandlers: 100,
      ...config
    };

    this.logger = createLogger('HookSystem');
    this.eventBus = new EventBus();
  }

  /**
   * Register an action hook
   */
  public addAction<T = any>(
    hookName: string,
    handler: HookHandler<T, void>,
    priority: number = 10,
    options: Partial<HookRegistration<T, void>> = {}
  ): string {
    const registration: HookRegistration<T, void> = {
      id: this.generateHookId(),
      hookName,
      handler,
      priority,
      ...options
    };

    this.registerHook(registration);
    this.logger.debug(`Registered action hook: ${hookName} (priority: ${priority})`);

    return registration.id;
  }

  /**
   * Register a filter hook
   */
  public addFilter<T = any>(
    hookName: string,
    filter: HookFilter<T>,
    priority: number = 10,
    options: Partial<HookRegistration<T, T>> = {}
  ): string {
    const registration: HookRegistration<T, T> = {
      id: this.generateHookId(),
      hookName,
      handler: filter,
      priority,
      ...options
    };

    this.registerHook(registration);
    this.logger.debug(`Registered filter hook: ${hookName} (priority: ${priority})`);

    return registration.id;
  }

  /**
   * Execute action hooks
   */
  public async doAction<T = any>(
    hookName: string,
    data: T,
    metadata?: Record<string, any>
  ): Promise<HookResult<T>> {
    const startTime = Date.now();
    const handlers = this.getHookHandlers(hookName);
    const errors: Error[] = [];
    let stopped = false;
    let handlerCount = 0;

    try {
      for (const registration of handlers) {
        if (stopped) break;

        const context = new HookContextImpl(
          hookName,
          registration.priority,
          registration.pluginName,
          { ...registration.metadata, ...metadata }
        );

        try {
          // Check condition
          if (registration.condition && !registration.condition(data, context)) {
            continue;
          }

          // Execute handler
          if (this.config.enableProfiling) {
            console.time(`Hook:${hookName}:${registration.id}`);
          }

          await this.executeHandler(registration, data, context);
          handlerCount++;

          if (this.config.enableProfiling) {
            console.timeEnd(`Hook:${hookName}:${registration.id}`);
          }

          // Check if propagation should stop
          if (context.isPropagationStopped()) {
            stopped = true;
          }

          // Remove once handlers
          if (registration.once) {
            this.removeHook(registration.id);
          }

        } catch (error) {
          const hookError = new Error(`Hook execution failed: ${hookName} (${registration.id})`);
          (hookError as any).originalError = error;
          errors.push(hookError);

          if (!this.config.enableErrorHandling) {
            throw hookError;
          }

          this.logger.error(`Hook execution error:`, hookError);
        }
      }

      // Update metrics
      if (this.config.enableMetrics) {
        this.updateMetrics(hookName, Date.now() - startTime, handlerCount, errors.length);
      }

      // Emit event
      await this.eventBus.emit('hook.executed', {
        hookName,
        handlerCount,
        executionTime: Date.now() - startTime,
        errors: errors.length,
        stopped
      });

      return {
        value: data,
        handlerCount,
        executionTime: Date.now() - startTime,
        stopped,
        errors
      };

    } catch (error) {
      this.logger.error(`Fatal error executing action hooks for ${hookName}:`, error as Error);
      throw error;
    }
  }

  /**
   * Execute filter hooks
   */
  public async applyFilters<T = any>(
    hookName: string,
    value: T,
    metadata?: Record<string, any>
  ): Promise<HookResult<T>> {
    const startTime = Date.now();
    const handlers = this.getHookHandlers(hookName);
    const errors: Error[] = [];
    let stopped = false;
    let handlerCount = 0;
    let currentValue = value;

    try {
      for (const registration of handlers) {
        if (stopped) break;

        const context = new HookContextImpl(
          hookName,
          registration.priority,
          registration.pluginName,
          { ...registration.metadata, ...metadata }
        );

        try {
          // Check condition
          if (registration.condition && !registration.condition(currentValue, context)) {
            continue;
          }

          // Execute filter
          if (this.config.enableProfiling) {
            console.time(`Filter:${hookName}:${registration.id}`);
          }

          const result = await this.executeHandler(registration, currentValue, context);
          if (result !== undefined) {
            currentValue = result;
          }
          handlerCount++;

          if (this.config.enableProfiling) {
            console.timeEnd(`Filter:${hookName}:${registration.id}`);
          }

          // Check if propagation should stop
          if (context.isPropagationStopped()) {
            stopped = true;
          }

          // Remove once handlers
          if (registration.once) {
            this.removeHook(registration.id);
          }

        } catch (error) {
          const hookError = new Error(`Filter execution failed: ${hookName} (${registration.id})`);
          (hookError as any).originalError = error;
          errors.push(hookError);

          if (!this.config.enableErrorHandling) {
            throw hookError;
          }

          this.logger.error(`Filter execution error:`, hookError);
        }
      }

      // Update metrics
      if (this.config.enableMetrics) {
        this.updateMetrics(hookName, Date.now() - startTime, handlerCount, errors.length);
      }

      // Emit event
      await this.eventBus.emit('filter.applied', {
        hookName,
        originalValue: value,
        finalValue: currentValue,
        handlerCount,
        executionTime: Date.now() - startTime,
        errors: errors.length,
        stopped
      });

      return {
        value: currentValue,
        handlerCount,
        executionTime: Date.now() - startTime,
        stopped,
        errors
      };

    } catch (error) {
      this.logger.error(`Fatal error applying filters for ${hookName}:`, error as Error);
      throw error;
    }
  }

  /**
   * Check if hook has handlers
   */
  public hasHandlers(hookName: string): boolean {
    const handlers = this.hooks.get(hookName);
    return handlers !== undefined && handlers.length > 0;
  }

  /**
   * Get handler count for hook
   */
  public getHandlerCount(hookName: string): number {
    const handlers = this.hooks.get(hookName);
    return handlers ? handlers.length : 0;
  }

  /**
   * Remove hook by ID
   */
  public removeHook(hookId: string): boolean {
    for (const [hookName, handlers] of this.hooks.entries()) {
      const index = handlers.findIndex(h => h.id === hookId);
      if (index !== -1) {
        handlers.splice(index, 1);
        
        // Clean up empty hook arrays
        if (handlers.length === 0) {
          this.hooks.delete(hookName);
        }

        this.logger.debug(`Removed hook: ${hookId} from ${hookName}`);
        return true;
      }
    }

    return false;
  }

  /**
   * Remove all hooks for a plugin
   */
  public removePluginHooks(pluginName: string): number {
    let removedCount = 0;

    for (const [hookName, handlers] of this.hooks.entries()) {
      const originalLength = handlers.length;
      
      // Filter out hooks from the plugin
      this.hooks.set(hookName, handlers.filter(h => h.pluginName !== pluginName));
      
      const newLength = this.hooks.get(hookName)!.length;
      removedCount += originalLength - newLength;

      // Clean up empty hook arrays
      if (newLength === 0) {
        this.hooks.delete(hookName);
      }
    }

    this.logger.debug(`Removed ${removedCount} hooks for plugin: ${pluginName}`);
    return removedCount;
  }

  /**
   * Get all hooks for debugging
   */
  public getHooks(): Record<string, HookRegistration[]> {
    const result: Record<string, HookRegistration[]> = {};
    
    for (const [hookName, handlers] of this.hooks.entries()) {
      result[hookName] = [...handlers]; // Shallow copy
    }

    return result;
  }

  /**
   * Get hooks by tag
   */
  public getHooksByTag(tag: string): HookRegistration[] {
    const result: HookRegistration[] = [];

    for (const handlers of this.hooks.values()) {
      for (const handler of handlers) {
        if (handler.tags?.includes(tag)) {
          result.push(handler);
        }
      }
    }

    return result;
  }

  /**
   * Clear all hooks
   */
  public clear(): void {
    this.hooks.clear();
    this.metrics.clear();
    this.logger.debug('Cleared all hooks');
  }

  /**
   * Get hook metrics
   */
  public getMetrics(hookName?: string): Record<string, HookMetrics> {
    if (hookName) {
      const metrics = this.metrics.get(hookName);
      return metrics ? { [hookName]: metrics } : {};
    }

    const result: Record<string, HookMetrics> = {};
    for (const [name, metrics] of this.metrics.entries()) {
      result[name] = { ...metrics };
    }

    return result;
  }

  /**
   * Get event bus
   */
  public getEventBus(): EventBus {
    return this.eventBus;
  }

  /**
   * Get hook system statistics
   */
  public getStats(): {
    totalHooks: number;
    hookNames: number;
    byPriority: Record<number, number>;
    byPlugin: Record<string, number>;
  } {
    const stats = {
      totalHooks: 0,
      hookNames: this.hooks.size,
      byPriority: {} as Record<number, number>,
      byPlugin: {} as Record<string, number>
    };

    for (const handlers of this.hooks.values()) {
      stats.totalHooks += handlers.length;

      for (const handler of handlers) {
        // Count by priority
        stats.byPriority[handler.priority] = (stats.byPriority[handler.priority] || 0) + 1;

        // Count by plugin
        if (handler.pluginName) {
          stats.byPlugin[handler.pluginName] = (stats.byPlugin[handler.pluginName] || 0) + 1;
        }
      }
    }

    return stats;
  }

  // Private methods

  private registerHook(registration: HookRegistration): void {
    // Check max handlers limit
    const currentCount = Array.from(this.hooks.values()).reduce((sum, handlers) => sum + handlers.length, 0);
    if (currentCount >= this.config.maxHandlers) {
      throw new Error(`Maximum hook handlers limit reached: ${this.config.maxHandlers}`);
    }

    if (!this.hooks.has(registration.hookName)) {
      this.hooks.set(registration.hookName, []);
    }

    const handlers = this.hooks.get(registration.hookName)!;
    handlers.push(registration);

    // Sort by priority (higher priority first)
    handlers.sort((a, b) => b.priority - a.priority);
  }

  private getHookHandlers(hookName: string): HookRegistration[] {
    return this.hooks.get(hookName) || [];
  }

  private async executeHandler(
    registration: HookRegistration,
    data: any,
    context: HookContext
  ): Promise<any> {
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(`Hook execution timeout: ${registration.hookName} (${registration.id})`));
      }, this.config.maxExecutionTime);
    });

    const executionPromise = Promise.resolve(registration.handler(data, context));

    return Promise.race([executionPromise, timeoutPromise]);
  }

  private updateMetrics(hookName: string, executionTime: number, handlerCount: number, errorCount: number): void {
    let metrics = this.metrics.get(hookName);
    
    if (!metrics) {
      metrics = {
        executionCount: 0,
        totalExecutionTime: 0,
        averageExecutionTime: 0,
        totalHandlers: 0,
        totalErrors: 0,
        lastExecuted: 0
      };
      this.metrics.set(hookName, metrics);
    }

    metrics.executionCount++;
    metrics.totalExecutionTime += executionTime;
    metrics.averageExecutionTime = metrics.totalExecutionTime / metrics.executionCount;
    metrics.totalHandlers += handlerCount;
    metrics.totalErrors += errorCount;
    metrics.lastExecuted = Date.now();
  }

  private generateHookId(): string {
    return `hook_${++this.hookIdCounter}_${Date.now()}`;
  }
}

/**
 * Hook metrics interface
 */
export interface HookMetrics {
  executionCount: number;
  totalExecutionTime: number;
  averageExecutionTime: number;
  totalHandlers: number;
  totalErrors: number;
  lastExecuted: number;
}

/**
 * Default hook system instance
 */
export const defaultHookSystem = new HookSystem();