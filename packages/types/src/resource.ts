/**
 * @fileoverview Resource management type definitions
 * @module @universal-workflow-engine/types/resource
 */

import { ID, AsyncResult, Disposable } from './common';

/**
 * Resource types
 */
export enum ResourceType {
  MEMORY = 'memory',
  FILE = 'file',
  NETWORK = 'network',
  DATABASE = 'database',
  THREAD = 'thread',
  TIMER = 'timer',
  HANDLE = 'handle',
  CUSTOM = 'custom'
}

/**
 * Resource state
 */
export enum ResourceState {
  CREATED = 'created',
  ACQUIRING = 'acquiring',
  ACQUIRED = 'acquired',
  RELEASING = 'releasing',
  RELEASED = 'released',
  ERROR = 'error'
}

/**
 * Resource interface
 */
export interface IResource extends Disposable {
  readonly id: ID;
  readonly type: ResourceType;
  readonly state: ResourceState;
  readonly metadata?: ResourceMetadata;

  acquire(): AsyncResult<void>;
  release(): AsyncResult<void>;
  isAvailable(): boolean;
  getUsage(): ResourceUsage;
}

/**
 * Resource metadata
 */
export interface ResourceMetadata {
  name?: string;
  description?: string;
  createdAt: string;
  lastAccessed?: string;
  owner?: string;
  tags?: string[];
  [key: string]: unknown;
}

/**
 * Resource usage information
 */
export interface ResourceUsage {
  allocated: number;
  used: number;
  available: number;
  unit: string;
  lastUpdated: string;
}

/**
 * Resource manager interface
 */
export interface IResourceManager {
  /**
   * Register a resource
   */
  register(resource: IResource): AsyncResult<void>;

  /**
   * Unregister a resource
   */
  unregister(resourceId: ID): AsyncResult<void>;

  /**
   * Acquire resource
   */
  acquire(resourceId: ID, options?: AcquireOptions): AsyncResult<IResource>;

  /**
   * Release resource
   */
  release(resourceId: ID): AsyncResult<void>;

  /**
   * Get resource
   */
  get(resourceId: ID): IResource | undefined;

  /**
   * List resources
   */
  list(filter?: ResourceFilter): IResource[];

  /**
   * Get resource usage
   */
  getUsage(type?: ResourceType): ResourceUsageSummary;

  /**
   * Set resource limits
   */
  setLimits(limits: ResourceLimits): void;

  /**
   * Check if limits exceeded
   */
  checkLimits(): LimitCheckResult;

  /**
   * Cleanup released resources
   */
  cleanup(): AsyncResult<void>;
}

/**
 * Acquire options
 */
export interface AcquireOptions {
  timeout?: number;
  priority?: number;
  exclusive?: boolean;
  wait?: boolean;
}

/**
 * Resource filter
 */
export interface ResourceFilter {
  type?: ResourceType | ResourceType[];
  state?: ResourceState | ResourceState[];
  owner?: string;
  tags?: string[];
}

/**
 * Resource usage summary
 */
export interface ResourceUsageSummary {
  total: ResourceUsage;
  byType: Record<ResourceType, ResourceUsage>;
  byOwner: Record<string, ResourceUsage>;
}

/**
 * Resource limits
 */
export interface ResourceLimits {
  maxMemory?: number;
  maxFileHandles?: number;
  maxConnections?: number;
  maxThreads?: number;
  maxTimers?: number;
  custom?: Record<string, number>;
}

/**
 * Limit check result
 */
export interface LimitCheckResult {
  withinLimits: boolean;
  exceeded: LimitViolation[];
  usage: ResourceUsageSummary;
}

/**
 * Limit violation
 */
export interface LimitViolation {
  type: ResourceType;
  limit: number;
  current: number;
  percentage: number;
}

/**
 * Resource pool interface
 */
export interface IResourcePool<T extends IResource> {
  /**
   * Acquire resource from pool
   */
  acquire(): AsyncResult<T>;

  /**
   * Release resource back to pool
   */
  release(resource: T): AsyncResult<void>;

  /**
   * Get pool size
   */
  size(): number;

  /**
   * Get available count
   */
  available(): number;

  /**
   * Drain pool
   */
  drain(): AsyncResult<void>;

  /**
   * Clear pool
   */
  clear(): AsyncResult<void>;
}

/**
 * Resource pool configuration
 */
export interface ResourcePoolConfig {
  min: number;
  max: number;
  acquireTimeout?: number;
  idleTimeout?: number;
  evictionInterval?: number;
  validationInterval?: number;
  factory: ResourceFactory<IResource>;
  validator?: ResourceValidator<IResource>;
}

/**
 * Resource factory
 */
export interface ResourceFactory<T extends IResource> {
  create(): AsyncResult<T>;
  destroy(resource: T): AsyncResult<void>;
}

/**
 * Resource validator
 */
export interface ResourceValidator<T extends IResource> {
  validate(resource: T): AsyncResult<boolean>;
}