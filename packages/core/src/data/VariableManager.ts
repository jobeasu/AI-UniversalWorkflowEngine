/**
 * @fileoverview Variable manager implementation
 * @module @universal-workflow-engine/core/data
 */

import {
  Serializable, 
  Logger 
} from '@universal-workflow-engine/types';
import { EventEmitter } from 'eventemitter3';

/**
 * Variable manager events
 */
export interface VariableManagerEvents {
  'variable:set': (name: string, value: Serializable) => void;
  'variable:deleted': (name: string) => void;
  'variable:cleared': () => void;
}

/**
 * Variable manager options
 */
export interface VariableManagerOptions {
  logger: Logger;
  initialVariables?: Map<string, Serializable>;
  caseSensitive?: boolean;
  allowUndefined?: boolean;
}

/**
 * Variable manager implementation
 */
export class VariableManager extends EventEmitter<VariableManagerEvents> {
  private readonly logger: Logger;
  private readonly variables: Map<string, Serializable>;
  private readonly caseSensitive: boolean;
  private readonly allowUndefined: boolean;

  constructor(options: VariableManagerOptions) {
    super();
    this.logger = options.logger;
    this.caseSensitive = options.caseSensitive ?? true;
    this.allowUndefined = options.allowUndefined ?? false;
    
    // Initialize variables
    this.variables = new Map();
    if (options.initialVariables) {
      options.initialVariables.forEach((value, key) => {
        this.variables.set(this.normalizeKey(key), value);
      });
    }
  }

  /**
   * Normalize variable key based on case sensitivity
   */
  private normalizeKey(key: string): string {
    return this.caseSensitive ? key : key.toLowerCase();
  }

  /**
   * Set variable value
   */
  set(name: string, value: Serializable): void {
    if (name == null || name === '') {
      throw new Error('Variable name cannot be empty or null');
    }

    if (value === undefined && !this.allowUndefined) {
      throw new Error('Variable value cannot be undefined');
    }

    const normalizedKey = this.normalizeKey(name);
    
    this.variables.set(normalizedKey, value);
    
    this.logger.debug(`Variable set: ${name} = ${JSON.stringify(value)}`);
    this.emit('variable:set', name, value);
  }

  /**
   * Get variable value
   */
  get(name: string): Serializable | undefined {
    const normalizedKey = this.normalizeKey(name);
    return this.variables.get(normalizedKey);
  }

  /**
   * Check if variable exists
   */
  has(name: string): boolean {
    const normalizedKey = this.normalizeKey(name);
    return this.variables.has(normalizedKey);
  }

  /**
   * Delete variable
   */
  delete(name: string): boolean {
    const normalizedKey = this.normalizeKey(name);
    const existed = this.variables.delete(normalizedKey);
    
    if (existed) {
      this.logger.debug(`Variable deleted: ${name}`);
      this.emit('variable:deleted', name);
    }
    
    return existed;
  }

  /**
   * Get all variables as a new Map
   */
  getAll(): Map<string, Serializable> {
    return new Map(this.variables);
  }

  /**
   * Get variable names
   */
  getNames(): string[] {
    return Array.from(this.variables.keys());
  }

  /**
   * Get variable count
   */
  size(): number {
    return this.variables.size;
  }

  /**
   * Clear all variables
   */
  clear(): void {
    this.variables.clear();
    this.logger.debug('All variables cleared');
    this.emit('variable:cleared');
  }

  /**
   * Set multiple variables at once
   */
  setAll(variables: Map<string, Serializable> | Record<string, Serializable>): void {
    if (variables instanceof Map) {
      variables.forEach((value, key) => {
        this.set(key, value);
      });
    } else {
      Object.entries(variables).forEach(([key, value]) => {
        this.set(key, value);
      });
    }
  }

  /**
   * Get variables as plain object
   */
  toObject(): Record<string, Serializable> {
    const result: Record<string, Serializable> = {};
    this.variables.forEach((value, key) => {
      result[key] = value;
    });
    return result;
  }

  /**
   * Load variables from object
   */
  fromObject(obj: Record<string, Serializable>): void {
    this.clear();
    this.setAll(obj);
  }

  /**
   * Clone variable manager
   */
  clone(): VariableManager {
    return new VariableManager({
      logger: this.logger,
      initialVariables: new Map(this.variables),
      caseSensitive: this.caseSensitive,
      allowUndefined: this.allowUndefined
    });
  }

  /**
   * Filter variables by predicate
   */
  filter(predicate: (value: Serializable, key: string) => boolean): Map<string, Serializable> {
    const filtered = new Map<string, Serializable>();
    this.variables.forEach((value, key) => {
      if (predicate(value, key)) {
        filtered.set(key, value);
      }
    });
    return filtered;
  }

  /**
   * Transform variable values
   */
  map<T>(transform: (value: Serializable, key: string) => T): Map<string, T> {
    const transformed = new Map<string, T>();
    this.variables.forEach((value, key) => {
      transformed.set(key, transform(value, key));
    });
    return transformed;
  }

  /**
   * Find variable by condition
   */
  find(predicate: (value: Serializable, key: string) => boolean): [string, Serializable] | undefined {
    for (const [key, value] of this.variables) {
      if (predicate(value, key)) {
        return [key, value];
      }
    }
    return undefined;
  }

  /**
   * Check if any variable matches condition
   */
  some(predicate: (value: Serializable, key: string) => boolean): boolean {
    for (const [key, value] of this.variables) {
      if (predicate(value, key)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Check if all variables match condition
   */
  every(predicate: (value: Serializable, key: string) => boolean): boolean {
    for (const [key, value] of this.variables) {
      if (!predicate(value, key)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Create snapshot of current state
   */
  createSnapshot(): VariableSnapshot {
    return {
      variables: this.toObject(),
      timestamp: Date.now()
    };
  }

  /**
   * Restore from snapshot
   */
  restoreFromSnapshot(snapshot: VariableSnapshot): void {
    this.fromObject(snapshot.variables);
    this.logger.debug(`Variables restored from snapshot (timestamp: ${snapshot.timestamp})`);
  }

  /**
   * Get memory usage estimation
   */
  getMemoryUsage(): VariableMemoryUsage {
    let totalSize = 0;
    let stringCount = 0;
    let numberCount = 0;
    let booleanCount = 0;
    let objectCount = 0;
    let arrayCount = 0;

    this.variables.forEach((value, key) => {
      totalSize += key.length * 2; // Key string size (assuming UTF-16)
      
      if (typeof value === 'string') {
        stringCount++;
        totalSize += value.length * 2;
      } else if (typeof value === 'number') {
        numberCount++;
        totalSize += 8; // 64-bit number
      } else if (typeof value === 'boolean') {
        booleanCount++;
        totalSize += 1;
      } else if (Array.isArray(value)) {
        arrayCount++;
        totalSize += JSON.stringify(value).length * 2;
      } else if (typeof value === 'object') {
        objectCount++;
        totalSize += JSON.stringify(value).length * 2;
      }
    });

    return {
      totalVariables: this.variables.size,
      estimatedBytes: totalSize,
      typeBreakdown: {
        string: stringCount,
        number: numberCount,
        boolean: booleanCount,
        object: objectCount,
        array: arrayCount
      }
    };
  }
}

/**
 * Variable snapshot interface
 */
export interface VariableSnapshot {
  variables: Record<string, Serializable>;
  timestamp: number;
}

/**
 * Variable memory usage interface
 */
export interface VariableMemoryUsage {
  totalVariables: number;
  estimatedBytes: number;
  typeBreakdown: {
    string: number;
    number: number;
    boolean: number;
    object: number;
    array: number;
  };
}