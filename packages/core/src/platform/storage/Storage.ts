/**
 * @fileoverview Storage Infrastructure Implementation
 * @module @universal-workflow-engine/core/platform/storage
 */

import { ConsoleLogger } from '../../utils/Logger';
import { AsyncResult, LogLevel } from '@universal-workflow-engine/types';
import { EventEmitter } from 'events';

export interface StorageQuery {
  filter?: Record<string, any>;
  sort?: Record<string, 1 | -1>;
  limit?: number;
  offset?: number;
  projection?: string[];
}

export interface StorageConfig {
  connectionString?: string;
  database?: string;
  collection?: string;
  table?: string;
  cacheSize?: number;
  timeout?: number;
  retries?: number;
  compression?: boolean;
  encryption?: boolean;
}

export interface StorageStats {
  totalOperations: number;
  successfulOperations: number;
  failedOperations: number;
  averageResponseTime: number;
  cacheHitRate: number;
}

export abstract class BaseStorage extends EventEmitter {
  protected readonly logger: ConsoleLogger;
  protected readonly config: Required<StorageConfig>;
  protected stats: StorageStats;
  protected isInitialized = false;
  protected isShuttingDown = false;
  protected cache: Map<string, { data: any; timestamp: number; ttl: number }> = new Map();

  constructor(config: StorageConfig = {}) {
    super();
    
    this.config = {
      connectionString: config.connectionString || '',
      database: config.database || 'default',
      collection: config.collection || 'data',
      table: config.table || 'data',
      cacheSize: config.cacheSize || 1000,
      timeout: config.timeout || 30000,
      retries: config.retries || 3,
      compression: config.compression ?? false,
      encryption: config.encryption ?? false,
      ...config
    };

    this.logger = new ConsoleLogger('Storage', LogLevel.INFO);
    this.stats = this.initializeStats();
  }

  public abstract initialize(): Promise<void>;
  public abstract shutdown(): Promise<void>;
  public abstract create(data: any): Promise<AsyncResult<string>>;
  public abstract read(id: string): Promise<AsyncResult<any>>;
  public abstract update(id: string, data: any): Promise<AsyncResult<void>>;
  public abstract delete(id: string): Promise<AsyncResult<void>>;
  public abstract query(query: StorageQuery): Promise<AsyncResult<any[]>>;
  public abstract count(query?: StorageQuery): Promise<AsyncResult<number>>;

  public getStats(): StorageStats {
    return { ...this.stats };
  }

  protected updateStats(operation: string, success: boolean, responseTime: number): void {
    this.stats.totalOperations++;
    if (success) {
      this.stats.successfulOperations++;
    } else {
      this.stats.failedOperations++;
    }

    // Update average response time
    const total = this.stats.totalOperations;
    this.stats.averageResponseTime = 
      (this.stats.averageResponseTime * (total - 1) + responseTime) / total;

    this.emit('operationCompleted', { operation, success, responseTime });
  }

  protected getCacheKey(operation: string, params: any): string {
    return `${operation}:${JSON.stringify(params)}`;
  }

  protected getFromCache(key: string): any | null {
    const cached = this.cache.get(key);
    if (!cached) return null;

    if (Date.now() > cached.timestamp + cached.ttl) {
      this.cache.delete(key);
      return null;
    }

    return cached.data;
  }

  protected setCache(key: string, data: any, ttl: number = 300000): void {
    if (this.cache.size >= this.config.cacheSize) {
      // Remove oldest entry
      const firstKey = this.cache.keys().next().value;
      if (firstKey) {
        this.cache.delete(firstKey);
      }
    }

    this.cache.set(key, {
      data: this.cloneData(data),
      timestamp: Date.now(),
      ttl
    });
  }

  protected invalidateCache(pattern?: string): void {
    if (pattern) {
      for (const key of this.cache.keys()) {
        if (key.includes(pattern)) {
          this.cache.delete(key);
        }
      }
    } else {
      this.cache.clear();
    }
  }

  protected generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  protected cloneData(data: any): any {
    try {
      return JSON.parse(JSON.stringify(data));
    } catch {
      return data;
    }
  }

  private initializeStats(): StorageStats {
    return {
      totalOperations: 0,
      successfulOperations: 0,
      failedOperations: 0,
      averageResponseTime: 0,
      cacheHitRate: 0
    };
  }
}

/**
 * In-Memory Storage
 */
export class MemoryStorage extends BaseStorage {
  private data: Map<string, any> = new Map();
  private indices: Map<string, Map<any, Set<string>>> = new Map();

  public async initialize(): Promise<void> {
    if (this.isInitialized) {
      this.logger.warn('Memory storage already initialized');
      return;
    }

    this.logger.info('Initializing memory storage...');
    this.isInitialized = true;
    
    this.logger.info('Memory storage initialized');
    this.emit('initialized');
  }

  public async shutdown(): Promise<void> {
    if (!this.isInitialized || this.isShuttingDown) {
      return;
    }

    this.logger.info('Shutting down memory storage...');
    this.isShuttingDown = true;

    this.data.clear();
    this.indices.clear();
    this.cache.clear();
    
    this.isInitialized = false;
    this.logger.info('Memory storage shut down');
    this.emit('shutdown');
  }

  public async create(data: any): Promise<AsyncResult<string>> {
    const startTime = Date.now();
    
    try {
      if (!this.isInitialized) {
        return { success: false, error: new Error('Storage not initialized') };
      }

      const id = this.generateId();
      const record = { id, ...data, createdAt: new Date(), updatedAt: new Date() };
      
      this.data.set(id, record);
      this.updateIndices(id, record);
      this.invalidateCache('query');

      const responseTime = Date.now() - startTime;
      this.updateStats('create', true, responseTime);

      this.logger.debug(`Created record: ${id}`);
      this.emit('recordCreated', { id, data: record });

      return { success: true, value: id };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateStats('create', false, responseTime);
      return { success: false, error: error as Error };
    }
  }

  public async read(id: string): Promise<AsyncResult<any>> {
    const startTime = Date.now();
    const cacheKey = this.getCacheKey('read', { id });
    
    try {
      if (!this.isInitialized) {
        return { success: false, error: new Error('Storage not initialized') };
      }

      // Check cache first
      const cached = this.getFromCache(cacheKey);
      if (cached) {
        this.stats.cacheHitRate = (this.stats.cacheHitRate * this.stats.totalOperations + 1) / (this.stats.totalOperations + 1);
        return { success: true, value: cached };
      }

      const record = this.data.get(id);
      if (!record) {
        return { success: false, error: new Error(`Record not found: ${id}`) };
      }

      this.setCache(cacheKey, record);

      const responseTime = Date.now() - startTime;
      this.updateStats('read', true, responseTime);

      return { success: true, value: this.cloneData(record) };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateStats('read', false, responseTime);
      return { success: false, error: error as Error };
    }
  }

  public async update(id: string, data: any): Promise<AsyncResult<void>> {
    const startTime = Date.now();
    
    try {
      if (!this.isInitialized) {
        return { success: false, error: new Error('Storage not initialized') };
      }

      const existing = this.data.get(id);
      if (!existing) {
        return { success: false, error: new Error(`Record not found: ${id}`) };
      }

      const updated = { ...existing, ...data, updatedAt: new Date() };
      this.data.set(id, updated);
      this.updateIndices(id, updated);
      this.invalidateCache();

      const responseTime = Date.now() - startTime;
      this.updateStats('update', true, responseTime);

      this.logger.debug(`Updated record: ${id}`);
      this.emit('recordUpdated', { id, data: updated });

      return { success: true, value: undefined };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateStats('update', false, responseTime);
      return { success: false, error: error as Error };
    }
  }

  public async delete(id: string): Promise<AsyncResult<void>> {
    const startTime = Date.now();
    
    try {
      if (!this.isInitialized) {
        return { success: false, error: new Error('Storage not initialized') };
      }

      const record = this.data.get(id);
      if (!record) {
        return { success: false, error: new Error(`Record not found: ${id}`) };
      }

      this.data.delete(id);
      this.removeFromIndices(id, record);
      this.invalidateCache();

      const responseTime = Date.now() - startTime;
      this.updateStats('delete', true, responseTime);

      this.logger.debug(`Deleted record: ${id}`);
      this.emit('recordDeleted', { id });

      return { success: true, value: undefined };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateStats('delete', false, responseTime);
      return { success: false, error: error as Error };
    }
  }

  public async query(query: StorageQuery): Promise<AsyncResult<any[]>> {
    const startTime = Date.now();
    const cacheKey = this.getCacheKey('query', query);
    
    try {
      if (!this.isInitialized) {
        return { success: false, error: new Error('Storage not initialized') };
      }

      // Check cache first
      const cached = this.getFromCache(cacheKey);
      if (cached) {
        this.stats.cacheHitRate = (this.stats.cacheHitRate * this.stats.totalOperations + 1) / (this.stats.totalOperations + 1);
        return { success: true, value: cached };
      }

      let results = Array.from(this.data.values());

      // Apply filter
      if (query.filter) {
        results = results.filter(record => this.matchesFilter(record, query.filter!));
      }

      // Apply sort
      if (query.sort) {
        results = this.applySorting(results, query.sort);
      }

      // Apply pagination
      if (query.offset) {
        results = results.slice(query.offset);
      }
      if (query.limit) {
        results = results.slice(0, query.limit);
      }

      // Apply projection
      if (query.projection) {
        results = results.map(record => this.applyProjection(record, query.projection!));
      }

      const clonedResults = results.map(record => this.cloneData(record));
      this.setCache(cacheKey, clonedResults);

      const responseTime = Date.now() - startTime;
      this.updateStats('query', true, responseTime);

      return { success: true, value: clonedResults };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateStats('query', false, responseTime);
      return { success: false, error: error as Error };
    }
  }

  public async count(query?: StorageQuery): Promise<AsyncResult<number>> {
    const startTime = Date.now();
    
    try {
      if (!this.isInitialized) {
        return { success: false, error: new Error('Storage not initialized') };
      }

      let results = Array.from(this.data.values());

      if (query?.filter) {
        results = results.filter(record => this.matchesFilter(record, query.filter!));
      }

      const responseTime = Date.now() - startTime;
      this.updateStats('count', true, responseTime);

      return { success: true, value: results.length };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateStats('count', false, responseTime);
      return { success: false, error: error as Error };
    }
  }

  private matchesFilter(record: any, filter: Record<string, any>): boolean {
    for (const [key, value] of Object.entries(filter)) {
      if (record[key] !== value) {
        return false;
      }
    }
    return true;
  }

  private applySorting(records: any[], sort: Record<string, 1 | -1>): any[] {
    return records.sort((a, b) => {
      for (const [key, direction] of Object.entries(sort)) {
        const aVal = a[key];
        const bVal = b[key];
        
        if (aVal < bVal) return direction === 1 ? -1 : 1;
        if (aVal > bVal) return direction === 1 ? 1 : -1;
      }
      return 0;
    });
  }

  private applyProjection(record: any, projection: string[]): any {
    const result: any = {};
    for (const field of projection) {
      if (record.hasOwnProperty(field)) {
        result[field] = record[field];
      }
    }
    return result;
  }

  private updateIndices(id: string, record: any): void {
    // Simple indexing implementation
    for (const [key, value] of Object.entries(record)) {
      if (!this.indices.has(key)) {
        this.indices.set(key, new Map());
      }
      
      const index = this.indices.get(key)!;
      if (!index.has(value)) {
        index.set(value, new Set());
      }
      
      index.get(value)!.add(id);
    }
  }

  private removeFromIndices(id: string, record: any): void {
    for (const [key, value] of Object.entries(record)) {
      const index = this.indices.get(key);
      if (index) {
        const valueSet = index.get(value);
        if (valueSet) {
          valueSet.delete(id);
          if (valueSet.size === 0) {
            index.delete(value);
          }
        }
      }
    }
  }
}

/**
 * Local Storage (Browser)
 */
export class LocalStorage extends BaseStorage {
  private storageKey: string;

  constructor(config: StorageConfig & { storageKey?: string } = {}) {
    super(config);
    this.storageKey = config.storageKey || 'universal-workflow-engine-data';
  }

  public async initialize(): Promise<void> {
    if (this.isInitialized) {
      this.logger.warn('Local storage already initialized');
      return;
    }

    if (typeof window === 'undefined' || !window.localStorage) {
      throw new Error('LocalStorage not available');
    }

    this.logger.info('Initializing local storage...');
    this.isInitialized = true;
    
    this.logger.info('Local storage initialized');
    this.emit('initialized');
  }

  public async shutdown(): Promise<void> {
    if (!this.isInitialized || this.isShuttingDown) {
      return;
    }

    this.logger.info('Shutting down local storage...');
    this.isShuttingDown = true;
    
    this.cache.clear();
    this.isInitialized = false;
    this.logger.info('Local storage shut down');
    this.emit('shutdown');
  }

  public async create(data: any): Promise<AsyncResult<string>> {
    const startTime = Date.now();
    
    try {
      if (!this.isInitialized) {
        return { success: false, error: new Error('Storage not initialized') };
      }

      const store = this.getStore();
      const id = this.generateId();
      const record = { id, ...data, createdAt: new Date(), updatedAt: new Date() };
      
      store[id] = record;
      this.saveStore(store);
      this.invalidateCache();

      const responseTime = Date.now() - startTime;
      this.updateStats('create', true, responseTime);

      this.logger.debug(`Created record in localStorage: ${id}`);
      return { success: true, value: id };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateStats('create', false, responseTime);
      return { success: false, error: error as Error };
    }
  }

  public async read(id: string): Promise<AsyncResult<any>> {
    const startTime = Date.now();
    
    try {
      if (!this.isInitialized) {
        return { success: false, error: new Error('Storage not initialized') };
      }

      const store = this.getStore();
      const record = store[id];
      
      if (!record) {
        return { success: false, error: new Error(`Record not found: ${id}`) };
      }

      const responseTime = Date.now() - startTime;
      this.updateStats('read', true, responseTime);

      return { success: true, value: this.cloneData(record) };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateStats('read', false, responseTime);
      return { success: false, error: error as Error };
    }
  }

  public async update(id: string, data: any): Promise<AsyncResult<void>> {
    const startTime = Date.now();
    
    try {
      if (!this.isInitialized) {
        return { success: false, error: new Error('Storage not initialized') };
      }

      const store = this.getStore();
      if (!store[id]) {
        return { success: false, error: new Error(`Record not found: ${id}`) };
      }

      store[id] = { ...store[id], ...data, updatedAt: new Date() };
      this.saveStore(store);
      this.invalidateCache();

      const responseTime = Date.now() - startTime;
      this.updateStats('update', true, responseTime);

      return { success: true, value: undefined };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateStats('update', false, responseTime);
      return { success: false, error: error as Error };
    }
  }

  public async delete(id: string): Promise<AsyncResult<void>> {
    const startTime = Date.now();
    
    try {
      if (!this.isInitialized) {
        return { success: false, error: new Error('Storage not initialized') };
      }

      const store = this.getStore();
      if (!store[id]) {
        return { success: false, error: new Error(`Record not found: ${id}`) };
      }

      delete store[id];
      this.saveStore(store);
      this.invalidateCache();

      const responseTime = Date.now() - startTime;
      this.updateStats('delete', true, responseTime);

      return { success: true, value: undefined };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateStats('delete', false, responseTime);
      return { success: false, error: error as Error };
    }
  }

  public async query(query: StorageQuery): Promise<AsyncResult<any[]>> {
    const startTime = Date.now();
    
    try {
      if (!this.isInitialized) {
        return { success: false, error: new Error('Storage not initialized') };
      }

      const store = this.getStore();
      let results = Object.values(store);

      // Apply filter
      if (query.filter) {
        results = results.filter(record => this.matchesFilter(record, query.filter!));
      }

      // Apply sort
      if (query.sort) {
        results = this.applySorting(results, query.sort);
      }

      // Apply pagination
      if (query.offset) {
        results = results.slice(query.offset);
      }
      if (query.limit) {
        results = results.slice(0, query.limit);
      }

      // Apply projection
      if (query.projection) {
        results = results.map(record => this.applyProjection(record, query.projection!));
      }

      const responseTime = Date.now() - startTime;
      this.updateStats('query', true, responseTime);

      return { success: true, value: results };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateStats('query', false, responseTime);
      return { success: false, error: error as Error };
    }
  }

  public async count(query?: StorageQuery): Promise<AsyncResult<number>> {
    const startTime = Date.now();
    
    try {
      if (!this.isInitialized) {
        return { success: false, error: new Error('Storage not initialized') };
      }

      const store = this.getStore();
      let results = Object.values(store);

      if (query?.filter) {
        results = results.filter(record => this.matchesFilter(record, query.filter!));
      }

      const responseTime = Date.now() - startTime;
      this.updateStats('count', true, responseTime);

      return { success: true, value: results.length };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updateStats('count', false, responseTime);
      return { success: false, error: error as Error };
    }
  }

  private getStore(): any {
    try {
      const data = localStorage.getItem(this.storageKey);
      return data ? JSON.parse(data) : {};
    } catch {
      return {};
    }
  }

  private saveStore(store: any): void {
    localStorage.setItem(this.storageKey, JSON.stringify(store));
  }

  private matchesFilter(record: any, filter: Record<string, any>): boolean {
    for (const [key, value] of Object.entries(filter)) {
      if (record[key] !== value) {
        return false;
      }
    }
    return true;
  }

  private applySorting(records: any[], sort: Record<string, 1 | -1>): any[] {
    return records.sort((a, b) => {
      for (const [key, direction] of Object.entries(sort)) {
        const aVal = a[key];
        const bVal = b[key];
        
        if (aVal < bVal) return direction === 1 ? -1 : 1;
        if (aVal > bVal) return direction === 1 ? 1 : -1;
      }
      return 0;
    });
  }

  private applyProjection(record: any, projection: string[]): any {
    const result: any = {};
    for (const field of projection) {
      if (record.hasOwnProperty(field)) {
        result[field] = record[field];
      }
    }
    return result;
  }
}