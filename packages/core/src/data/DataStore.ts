/**
 * @fileoverview Data store implementation
 * @module @universal-workflow-engine/core/data
 */

import { 
  Serializable, 
  Logger 
} from '@universal-workflow-engine/types';
import { EventEmitter } from 'eventemitter3';

/**
 * Data store events
 */
export interface DataStoreEvents {
  'data:set': (key: string, value: Serializable) => void;
  'data:deleted': (key: string) => void;
  'data:cleared': () => void;
  'transaction:started': (transactionId: string) => void;
  'transaction:committed': (transactionId: string) => void;
  'transaction:rolled-back': (transactionId: string) => void;
}

/**
 * Data store options
 */
export interface DataStoreOptions {
  logger: Logger;
  maxSize?: number; // Maximum number of entries
  ttl?: number; // Time to live in milliseconds
}

/**
 * Data entry with metadata
 */
interface DataEntry {
  value: Serializable;
  createdAt: number;
  updatedAt: number;
  expiresAt?: number;
}

/**
 * Transaction state
 */
interface Transaction {
  id: string;
  operations: TransactionOperation[];
  startTime: number;
}

/**
 * Transaction operation
 */
interface TransactionOperation {
  type: 'set' | 'delete';
  key: string;
  value?: Serializable;
  previousValue?: Serializable;
}

/**
 * Data store implementation with transaction support
 */
export class DataStore extends EventEmitter<DataStoreEvents> {
  private readonly logger: Logger;
  private readonly data: Map<string, DataEntry>;
  private readonly maxSize?: number;
  private readonly defaultTtl?: number;
  private currentTransaction?: Transaction;
  private cleanupInterval?: number;

  constructor(options: DataStoreOptions) {
    super();
    this.logger = options.logger;
    this.data = new Map();
    this.maxSize = options.maxSize;
    this.defaultTtl = options.ttl;

    // Start cleanup interval if TTL is enabled
    if (this.defaultTtl) {
      this.startCleanupInterval();
    }
  }

  /**
   * Set data value
   */
  set(key: string, value: Serializable, ttl?: number): void {
    if (this.currentTransaction) {
      this.addTransactionOperation('set', key, value);
      return;
    }

    this.performSet(key, value, ttl);
  }

  /**
   * Perform actual set operation
   */
  private performSet(key: string, value: Serializable, ttl?: number): void {
    // Check size limit
    if (this.maxSize && !this.data.has(key) && this.data.size >= this.maxSize) {
      this.evictOldestEntry();
    }

    const now = Date.now();
    const effectiveTtl = ttl ?? this.defaultTtl;
    
    const entry: DataEntry = {
      value,
      createdAt: this.data.has(key) ? this.data.get(key)!.createdAt : now,
      updatedAt: now,
      expiresAt: effectiveTtl ? now + effectiveTtl : undefined
    };

    this.data.set(key, entry);
    
    this.logger.debug(`Data set: ${key}`);
    this.emit('data:set', key, value);
  }

  /**
   * Get data value
   */
  get(key: string): Serializable | undefined {
    const entry = this.data.get(key);
    if (!entry) {
      return undefined;
    }

    // Check if expired
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.data.delete(key);
      this.logger.debug(`Expired data removed: ${key}`);
      return undefined;
    }

    return entry.value;
  }

  /**
   * Check if key exists
   */
  has(key: string): boolean {
    const entry = this.data.get(key);
    if (!entry) {
      return false;
    }

    // Check if expired
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.data.delete(key);
      this.logger.debug(`Expired data removed: ${key}`);
      return false;
    }

    return true;
  }

  /**
   * Delete data entry
   */
  delete(key: string): boolean {
    if (this.currentTransaction) {
      const previousValue = this.get(key);
      this.addTransactionOperation('delete', key, undefined, previousValue);
      return this.data.has(key);
    }

    return this.performDelete(key);
  }

  /**
   * Perform actual delete operation
   */
  private performDelete(key: string): boolean {
    const existed = this.data.delete(key);
    
    if (existed) {
      this.logger.debug(`Data deleted: ${key}`);
      this.emit('data:deleted', key);
    }
    
    return existed;
  }

  /**
   * Get all keys
   */
  keys(): string[] {
    this.cleanupExpired();
    return Array.from(this.data.keys());
  }

  /**
   * Get all values
   */
  values(): Serializable[] {
    this.cleanupExpired();
    return Array.from(this.data.values()).map(entry => entry.value);
  }

  /**
   * Get all entries as object
   */
  toObject(): Record<string, Serializable> {
    this.cleanupExpired();
    const result: Record<string, Serializable> = {};
    this.data.forEach((entry, key) => {
      result[key] = entry.value;
    });
    return result;
  }

  /**
   * Get data size
   */
  size(): number {
    this.cleanupExpired();
    return this.data.size;
  }

  /**
   * Clear all data
   */
  async clear(): Promise<void> {
    this.data.clear();
    this.logger.debug('Data store cleared');
    this.emit('data:cleared');
  }

  /**
   * Start transaction
   */
  beginTransaction(): string {
    if (this.currentTransaction) {
      throw new Error('Transaction already in progress');
    }

    const transactionId = `tx-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.currentTransaction = {
      id: transactionId,
      operations: [],
      startTime: Date.now()
    };

    this.logger.debug(`Transaction started: ${transactionId}`);
    this.emit('transaction:started', transactionId);
    
    return transactionId;
  }

  /**
   * Commit transaction
   */
  commitTransaction(): void {
    if (!this.currentTransaction) {
      throw new Error('No transaction in progress');
    }

    const transaction = this.currentTransaction;
    
    // Apply all operations
    for (const operation of transaction.operations) {
      if (operation.type === 'set') {
        this.performSet(operation.key, operation.value!);
      } else if (operation.type === 'delete') {
        this.performDelete(operation.key);
      }
    }

    this.logger.debug(`Transaction committed: ${transaction.id} (${transaction.operations.length} operations)`);
    this.emit('transaction:committed', transaction.id);
    
    this.currentTransaction = undefined;
  }

  /**
   * Rollback transaction
   */
  rollbackTransaction(): void {
    if (!this.currentTransaction) {
      throw new Error('No transaction in progress');
    }

    const transaction = this.currentTransaction;
    
    this.logger.debug(`Transaction rolled back: ${transaction.id} (${transaction.operations.length} operations discarded)`);
    this.emit('transaction:rolled-back', transaction.id);
    
    this.currentTransaction = undefined;
  }

  /**
   * Add operation to current transaction
   */
  private addTransactionOperation(
    type: 'set' | 'delete',
    key: string,
    value?: Serializable,
    previousValue?: Serializable
  ): void {
    if (!this.currentTransaction) {
      return;
    }

    this.currentTransaction.operations.push({
      type,
      key,
      value,
      previousValue
    });
  }

  /**
   * Evict oldest entry when size limit is reached
   */
  private evictOldestEntry(): void {
    let oldestKey: string | undefined;
    let oldestTime = Date.now();

    for (const [key, entry] of this.data) {
      if (entry.createdAt < oldestTime) {
        oldestTime = entry.createdAt;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.data.delete(oldestKey);
      this.logger.debug(`Evicted oldest entry: ${oldestKey}`);
    }
  }

  /**
   * Start cleanup interval for expired entries
   */
  private startCleanupInterval(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanupExpired();
    }, 60000) as any; // Run every minute
  }

  /**
   * Clean up expired entries
   */
  private cleanupExpired(): void {
    if (!this.defaultTtl) {
      return;
    }

    const now = Date.now();
    const expiredKeys: string[] = [];

    this.data.forEach((entry, key) => {
      if (entry.expiresAt && now > entry.expiresAt) {
        expiredKeys.push(key);
      }
    });

    if (expiredKeys.length > 0) {
      expiredKeys.forEach(key => {
        this.data.delete(key);
      });
      this.logger.debug(`Cleaned up ${expiredKeys.length} expired entries`);
    }
  }

  /**
   * Get entry metadata
   */
  getMetadata(key: string): DataEntryMetadata | undefined {
    const entry = this.data.get(key);
    if (!entry) {
      return undefined;
    }

    return {
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
      expiresAt: entry.expiresAt,
      isExpired: entry.expiresAt ? Date.now() > entry.expiresAt : false
    };
  }

  /**
   * Set TTL for existing entry
   */
  setTTL(key: string, ttl: number): boolean {
    const entry = this.data.get(key);
    if (!entry) {
      return false;
    }

    entry.expiresAt = Date.now() + ttl;
    this.logger.debug(`TTL set for ${key}: ${ttl}ms`);
    return true;
  }

  /**
   * Remove TTL from entry
   */
  removeTTL(key: string): boolean {
    const entry = this.data.get(key);
    if (!entry) {
      return false;
    }

    entry.expiresAt = undefined;
    this.logger.debug(`TTL removed for ${key}`);
    return true;
  }

  /**
   * Get store statistics
   */
  getStats(): DataStoreStats {
    const now = Date.now();
    let totalSize = 0;
    let expiredCount = 0;

    this.data.forEach((entry, key) => {
      totalSize += key.length + JSON.stringify(entry.value).length;
      if (entry.expiresAt && now > entry.expiresAt) {
        expiredCount++;
      }
    });

    return {
      totalEntries: this.data.size,
      expiredEntries: expiredCount,
      estimatedSizeBytes: totalSize,
      hasActiveTransaction: !!this.currentTransaction,
      maxSize: this.maxSize,
      defaultTtl: this.defaultTtl
    };
  }

  /**
   * Dispose data store
   */
  dispose(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = undefined;
    }
    
    this.removeAllListeners();
    this.data.clear();
    this.currentTransaction = undefined;
  }
}

/**
 * Data entry metadata
 */
export interface DataEntryMetadata {
  createdAt: number;
  updatedAt: number;
  expiresAt?: number;
  isExpired: boolean;
}

/**
 * Data store statistics
 */
export interface DataStoreStats {
  totalEntries: number;
  expiredEntries: number;
  estimatedSizeBytes: number;
  hasActiveTransaction: boolean;
  maxSize?: number;
  defaultTtl?: number;
}