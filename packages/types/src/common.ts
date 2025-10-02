/**
 * Validation result (shared)
 */
export interface ValidationResult {
  valid: boolean;
  errors?: ValidationIssue[];
  warnings?: ValidationIssue[];
}

/**
 * Validation issue (shared)
 */
export interface ValidationIssue {
  path: string;
  message: string;
  severity: 'error' | 'warning';
  code?: string;
}
/**
 * @fileoverview Common type definitions used across the workflow engine
 * @module @universal-workflow-engine/types/common
 */

/**
 * Unique identifier type
 */
export type ID = string;

/**
 * Timestamp in ISO 8601 format
 */
export type Timestamp = string;

/**
 * Generic result type for operations that can succeed or fail
 */
export type Result<T, E = Error> = 
  | { success: true; value: T }
  | { success: false; error: E };

/**
 * Async result type
 */
export type AsyncResult<T, E = Error> = Promise<Result<T, E>>;

/**
 * Metadata that can be attached to any entity
 */
export interface Metadata {
  [key: string]: unknown;
}

/**
 * Base entity interface with common properties
 */
export interface BaseEntity {
  id: ID;
  name: string;
  description?: string;
  metadata?: Metadata;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Disposable pattern for resource cleanup
 */
export interface Disposable {
  dispose(): void | Promise<void>;
}

/**
 * Observable pattern for event emission
 */
export interface Observable<T> {
  subscribe(observer: Observer<T>): Disposable;
}

/**
 * Observer pattern for event handling
 */
export interface Observer<T> {
  next(value: T): void;
  error?(error: Error): void;
  complete?(): void;
}

/**
 * Cancellation token for async operations
 */
export interface CancellationToken {
  readonly isCancellationRequested: boolean;
  onCancellationRequested(callback: () => void): Disposable;
}

/**
 * Progress reporting for long-running operations
 */
export interface Progress<T> {
  report(value: T): void;
}

/**
 * Logger interface
 */
export interface Logger {
  trace(message: string, ...args: unknown[]): void;
  debug(message: string, ...args: unknown[]): void;
  info(message: string, ...args: unknown[]): void;
  warn(message: string, ...args: unknown[]): void;
  error(message: string, error?: Error, ...args: unknown[]): void;
}

/**
 * Serializable constraint for data that can be persisted
 */
export type Serializable = 
  | string 
  | number 
  | boolean 
  | null
  | undefined
  | SerializableObject
  | SerializableArray;

export interface SerializableObject {
  [key: string]: Serializable;
}

export interface SerializableArray extends Array<Serializable> {}

/**
 * Deep partial type utility
 */
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

/**
 * Deep readonly type utility
 */
export type DeepReadonly<T> = {
  readonly [P in keyof T]: T[P] extends object ? DeepReadonly<T[P]> : T[P];
};

/**
 * Log levels for debugging and monitoring
 */
export enum LogLevel {
  NONE = 0,
  ERROR = 1,
  WARN = 2,
  INFO = 3,
  DEBUG = 4,
  TRACE = 5
}