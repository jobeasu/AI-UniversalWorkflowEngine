/**
 * @fileoverview State management system with persistence and synchronization
 * @module @universal-workflow-engine/core/state
 */

import { Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';
import { EventBus } from '../events/EventBus';

/**
 * State change interface
 */
export interface StateChange<T = any> {
  readonly path: string;
  readonly oldValue: T;
  readonly newValue: T;
  readonly timestamp: number;
  readonly metadata?: Record<string, any>;
}

/**
 * State subscription interface
 */
export interface StateSubscription {
  readonly id: string;
  readonly path: string;
  readonly callback: (change: StateChange) => void | Promise<void>;
  readonly options?: StateSubscriptionOptions;
}

/**
 * State subscription options
 */
export interface StateSubscriptionOptions {
  readonly immediate?: boolean; // Call immediately with current value
  readonly deep?: boolean; // Watch nested properties
  readonly debounceMs?: number; // Debounce change notifications
  readonly filter?: (change: StateChange) => boolean; // Filter changes
}

/**
 * State persistence interface
 */
export interface StatePersistence {
  /**
   * Load state from storage
   */
  load(): Promise<any>;
  
  /**
   * Save state to storage
   */
  save(state: any): Promise<void>;
  
  /**
   * Check if persistence is available
   */
  isAvailable(): boolean;
}

/**
 * Memory state persistence implementation
 */
export class MemoryStatePersistence implements StatePersistence {
  private state: any = {};

  public async load(): Promise<any> {
    return this.state;
  }

  public async save(state: any): Promise<void> {
    this.state = structuredClone ? structuredClone(state) : JSON.parse(JSON.stringify(state));
  }

  public isAvailable(): boolean {
    return true;
  }
}

/**
 * Local storage state persistence implementation
 */
export class LocalStorageStatePersistence implements StatePersistence {
  constructor(private readonly key: string = 'universal-workflow-state') {}

  public async load(): Promise<any> {
    try {
      if (typeof localStorage === 'undefined') {
        return {};
      }

      const stored = localStorage.getItem(this.key);
      return stored ? JSON.parse(stored) : {};
    } catch (error) {
      console.warn('Failed to load state from localStorage:', error);
      return {};
    }
  }

  public async save(state: any): Promise<void> {
    try {
      if (typeof localStorage === 'undefined') {
        return;
      }

      localStorage.setItem(this.key, JSON.stringify(state));
    } catch (error) {
      console.warn('Failed to save state to localStorage:', error);
    }
  }

  public isAvailable(): boolean {
    try {
      return typeof localStorage !== 'undefined';
    } catch {
      return false;
    }
  }
}

/**
 * State manager configuration
 */
export interface StateManagerConfig {
  persistence?: StatePersistence;
  enableHistory?: boolean;
  maxHistorySize?: number;
  enablePersistence?: boolean;
  persistenceDelay?: number;
  enableValidation?: boolean;
}

/**
 * State manager for centralized state management
 */
export class StateManager {
  private readonly config: Required<StateManagerConfig>;
  private readonly logger: Logger;
  private readonly eventBus: EventBus;
  private readonly persistence: StatePersistence;
  private readonly subscriptions = new Map<string, StateSubscription>();
  private readonly debounceTimers = new Map<string, NodeJS.Timeout>();
  private readonly history: StateChange[] = [];
  private state: Record<string, any> = {};
  private subscriptionIdCounter = 0;
  private persistenceTimer?: NodeJS.Timeout;
  private isInitialized = false;

  constructor(config: StateManagerConfig = {}) {
    this.config = {
      persistence: new MemoryStatePersistence(),
      enableHistory: true,
      maxHistorySize: 100,
      enablePersistence: false,
      persistenceDelay: 1000,
      enableValidation: false,
      ...config
    };

    this.logger = createLogger('StateManager');
    this.eventBus = new EventBus();
    this.persistence = this.config.persistence;
  }

  /**
   * Initialize state manager
   */
  public async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      // Load state from persistence
      if (this.config.enablePersistence && this.persistence.isAvailable()) {
        const persistedState = await this.persistence.load();
        if (persistedState && typeof persistedState === 'object') {
          this.state = { ...persistedState };
          this.logger.debug('Loaded state from persistence');
        }
      }

      this.isInitialized = true;
      this.logger.info('State manager initialized');

      // Emit event
      await this.eventBus.emit('state.initialized', {
        timestamp: Date.now()
      });

    } catch (error) {
      this.logger.error('Failed to initialize state manager:', error as Error);
      throw error;
    }
  }

  /**
   * Get state value by path
   */
  public get<T = any>(path: string): T | undefined {
    return this.getNestedValue(this.state, path);
  }

  /**
   * Set state value by path
   */
  public async set<T = any>(path: string, value: T, metadata?: Record<string, any>): Promise<void> {
    const oldValue = this.get<T>(path);
    
    // Skip if value hasn't changed
    if (this.deepEqual(oldValue, value)) {
      return;
    }

    // Update state
    this.setNestedValue(this.state, path, value);

    // Create change object
    const change: StateChange<T> = {
      path,
      oldValue: oldValue as T,
      newValue: value,
      timestamp: Date.now(),
      metadata
    };

    // Add to history
    if (this.config.enableHistory) {
      this.addToHistory(change);
    }

    // Notify subscribers
    await this.notifySubscribers(change);

    // Emit event
    await this.eventBus.emit('state.changed', change);

    // Schedule persistence
    if (this.config.enablePersistence) {
      this.schedulePersistence();
    }

    this.logger.debug(`State updated: ${path} = ${JSON.stringify(value)}`);
  }

  /**
   * Update state using partial object
   */
  public async update<T = any>(
    path: string,
    updater: (current: T | undefined) => T,
    metadata?: Record<string, any>
  ): Promise<void> {
    const currentValue = this.get<T>(path);
    const newValue = updater(currentValue);
    await this.set(path, newValue, metadata);
  }

  /**
   * Delete state value by path
   */
  public async delete(path: string, metadata?: Record<string, any>): Promise<boolean> {
    const oldValue = this.get(path);
    
    if (oldValue === undefined) {
      return false;
    }

    // Remove from state
    const removed = this.deleteNestedValue(this.state, path);
    
    if (!removed) {
      return false;
    }

    // Create change object
    const change: StateChange = {
      path,
      oldValue,
      newValue: undefined,
      timestamp: Date.now(),
      metadata
    };

    // Add to history
    if (this.config.enableHistory) {
      this.addToHistory(change);
    }

    // Notify subscribers
    await this.notifySubscribers(change);

    // Emit event
    await this.eventBus.emit('state.deleted', change);

    // Schedule persistence
    if (this.config.enablePersistence) {
      this.schedulePersistence();
    }

    this.logger.debug(`State deleted: ${path}`);
    return true;
  }

  /**
   * Check if state path exists
   */
  public has(path: string): boolean {
    return this.get(path) !== undefined;
  }

  /**
   * Get all state paths
   */
  public getPaths(): string[] {
    return this.getAllPaths(this.state);
  }

  /**
   * Get entire state object (read-only)
   */
  public getState(): Readonly<Record<string, any>> {
    return { ...this.state };
  }

  /**
   * Replace entire state
   */
  public async setState(newState: Record<string, any>, metadata?: Record<string, any>): Promise<void> {
    const oldState = { ...this.state };
    this.state = { ...newState };

    const change: StateChange = {
      path: '',
      oldValue: oldState,
      newValue: newState,
      timestamp: Date.now(),
      metadata
    };

    // Add to history
    if (this.config.enableHistory) {
      this.addToHistory(change);
    }

    // Notify all subscribers
    for (const subscription of this.subscriptions.values()) {
      try {
        await subscription.callback(change);
      } catch (error) {
        this.logger.error(`Subscription callback error for ${subscription.path}:`, error as Error);
      }
    }

    // Emit event
    await this.eventBus.emit('state.replaced', change);

    // Schedule persistence
    if (this.config.enablePersistence) {
      this.schedulePersistence();
    }

    this.logger.debug('State replaced');
  }

  /**
   * Subscribe to state changes
   */
  public subscribe(
    path: string,
    callback: (change: StateChange) => void | Promise<void>,
    options: StateSubscriptionOptions = {}
  ): string {
    const subscription: StateSubscription = {
      id: this.generateSubscriptionId(),
      path,
      callback,
      options
    };

    this.subscriptions.set(subscription.id, subscription);

    // Call immediately if requested
    if (options.immediate) {
      const currentValue = this.get(path);
      if (currentValue !== undefined) {
        const immediateChange: StateChange = {
          path,
          oldValue: undefined,
          newValue: currentValue,
          timestamp: Date.now()
        };

        try {
          const result = callback(immediateChange);
          if (result instanceof Promise) {
            result.catch(error => {
              this.logger.error(`Immediate subscription callback error for ${path}:`, error);
            });
          }
        } catch (error) {
          this.logger.error(`Immediate subscription callback error for ${path}:`, error as Error);
        }
      }
    }

    this.logger.debug(`Subscribed to state path: ${path}`);
    return subscription.id;
  }

  /**
   * Unsubscribe from state changes
   */
  public unsubscribe(subscriptionId: string): boolean {
    const subscription = this.subscriptions.get(subscriptionId);
    
    if (!subscription) {
      return false;
    }

    this.subscriptions.delete(subscriptionId);

    // Clear debounce timer if exists
    const timer = this.debounceTimers.get(subscriptionId);
    if (timer) {
      clearTimeout(timer);
      this.debounceTimers.delete(subscriptionId);
    }

    this.logger.debug(`Unsubscribed from state path: ${subscription.path}`);
    return true;
  }

  /**
   * Get state change history
   */
  public getHistory(): StateChange[] {
    return [...this.history];
  }

  /**
   * Clear state change history
   */
  public clearHistory(): void {
    this.history.length = 0;
    this.logger.debug('State history cleared');
  }

  /**
   * Get state statistics
   */
  public getStats(): {
    pathCount: number;
    subscriptionCount: number;
    historySize: number;
    persistenceEnabled: boolean;
    memoryUsage?: number;
  } {
    const stats = {
      pathCount: this.getPaths().length,
      subscriptionCount: this.subscriptions.size,
      historySize: this.history.length,
      persistenceEnabled: this.config.enablePersistence
    };

    // Add memory usage if available
    if (typeof process !== 'undefined' && process.memoryUsage()) {
      (stats as any).memoryUsage = this.estimateMemoryUsage();
    }

    return stats;
  }

  /**
   * Save state to persistence immediately
   */
  public async persist(): Promise<void> {
    if (!this.config.enablePersistence || !this.persistence.isAvailable()) {
      return;
    }

    try {
      await this.persistence.save(this.state);
      this.logger.debug('State persisted');
    } catch (error) {
      this.logger.error('Failed to persist state:', error as Error);
      throw error;
    }
  }

  /**
   * Reset state manager
   */
  public async reset(): Promise<void> {
    // Clear state
    this.state = {};
    
    // Clear history
    this.history.length = 0;
    
    // Clear subscriptions
    for (const timer of this.debounceTimers.values()) {
      clearTimeout(timer);
    }
    this.subscriptions.clear();
    this.debounceTimers.clear();
    
    // Clear persistence timer
    if (this.persistenceTimer) {
      clearTimeout(this.persistenceTimer);
      this.persistenceTimer = undefined;
    }

    // Persist empty state
    if (this.config.enablePersistence) {
      await this.persist();
    }

    // Emit event
    await this.eventBus.emit('state.reset', {
      timestamp: Date.now()
    });

    this.logger.debug('State manager reset');
  }

  /**
   * Get event bus
   */
  public getEventBus(): EventBus {
    return this.eventBus;
  }

  // Private methods

  private getNestedValue(obj: any, path: string): any {
    if (!path) {
      return obj;
    }

    const keys = path.split('.');
    let value = obj;

    for (const key of keys) {
      value = value?.[key];
      if (value === undefined) {
        break;
      }
    }

    return value;
  }

  private setNestedValue(obj: any, path: string, value: any): void {
    if (!path) {
      return;
    }

    const keys = path.split('.');
    let current: any = obj;

    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      
      if (!key || current[key] === undefined || typeof current[key] !== 'object') {
        current[key] = {};
      }
      
      current = current[key];
    }

    const lastKey = keys[keys.length - 1];
    if (lastKey) {
      current[lastKey] = value;
    }
  }

  private deleteNestedValue(obj: any, path: string): boolean {
    if (!path) {
      return false;
    }

    const keys = path.split('.');
    let current = obj;

    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (!key) continue;
      
      current = current?.[key];
      
      if (current === undefined || typeof current !== 'object') {
        return false;
      }
    }

    const lastKey = keys[keys.length - 1];
    if (current && lastKey && lastKey in current) {
      delete current[lastKey];
      return true;
    }

    return false;
  }

  private getAllPaths(obj: any, prefix: string = ''): string[] {
    const paths: string[] = [];

    for (const key of Object.keys(obj)) {
      const path = prefix ? `${prefix}.${key}` : key;
      paths.push(path);

      if (obj[key] && typeof obj[key] === 'object' && !Array.isArray(obj[key])) {
        paths.push(...this.getAllPaths(obj[key], path));
      }
    }

    return paths;
  }

  private deepEqual(a: any, b: any): boolean {
    if (a === b) {
      return true;
    }

    if (a == null || b == null) {
      return a === b;
    }

    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) {
        return false;
      }

      for (let i = 0; i < a.length; i++) {
        if (!this.deepEqual(a[i], b[i])) {
          return false;
        }
      }

      return true;
    }

    if (typeof a === 'object' && typeof b === 'object') {
      const keysA = Object.keys(a);
      const keysB = Object.keys(b);

      if (keysA.length !== keysB.length) {
        return false;
      }

      for (const key of keysA) {
        if (!keysB.includes(key) || !this.deepEqual(a[key], b[key])) {
          return false;
        }
      }

      return true;
    }

    return false;
  }

  private async notifySubscribers(change: StateChange): Promise<void> {
    const notifiedSubscriptions = new Set<string>();

    for (const subscription of this.subscriptions.values()) {
      // Skip if already notified
      if (notifiedSubscriptions.has(subscription.id)) {
        continue;
      }

      // Check if subscription path matches
      if (!this.pathMatches(change.path, subscription.path, subscription.options?.deep)) {
        continue;
      }

      // Apply filter if provided
      if (subscription.options?.filter && !subscription.options.filter(change)) {
        continue;
      }

      notifiedSubscriptions.add(subscription.id);

      // Handle debouncing
      if (subscription.options?.debounceMs) {
        const existingTimer = this.debounceTimers.get(subscription.id);
        if (existingTimer) {
          clearTimeout(existingTimer);
        }

        const timer = setTimeout(async () => {
          this.debounceTimers.delete(subscription.id);
          try {
            await subscription.callback(change);
          } catch (error) {
            this.logger.error(`Debounced subscription callback error for ${subscription.path}:`, error as Error);
          }
        }, subscription.options.debounceMs);

        this.debounceTimers.set(subscription.id, timer);
      } else {
        // Call immediately
        try {
          await subscription.callback(change);
        } catch (error) {
          this.logger.error(`Subscription callback error for ${subscription.path}:`, error as Error);
        }
      }
    }
  }

  private pathMatches(changePath: string, subscriptionPath: string, deep = false): boolean {
    if (changePath === subscriptionPath) {
      return true;
    }

    if (deep) {
      return changePath.startsWith(subscriptionPath + '.') || subscriptionPath.startsWith(changePath + '.');
    }

    return false;
  }

  private addToHistory(change: StateChange): void {
    this.history.push(change);

    // Trim history if needed
    if (this.history.length > this.config.maxHistorySize) {
      this.history.splice(0, this.history.length - this.config.maxHistorySize);
    }
  }

  private schedulePersistence(): void {
    if (this.persistenceTimer) {
      clearTimeout(this.persistenceTimer);
    }

    this.persistenceTimer = setTimeout(async () => {
      try {
        await this.persist();
      } catch (error) {
        this.logger.error('Scheduled persistence failed:', error as Error);
      }
      this.persistenceTimer = undefined;
    }, this.config.persistenceDelay);
  }

  private generateSubscriptionId(): string {
    return `sub_${++this.subscriptionIdCounter}_${Date.now()}`;
  }

  private estimateMemoryUsage(): number {
    try {
      return JSON.stringify(this.state).length * 2; // Rough estimate
    } catch {
      return 0;
    }
  }
}

/**
 * Default state manager instance
 */
export const defaultStateManager = new StateManager();