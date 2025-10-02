/**
 * @fileoverview Error type definitions for the workflow engine
 * @module @universal-workflow-engine/types/error
 */

/**
 * Error severity levels
 */
export enum ErrorSeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
  Fatal = 'fatal',
  Warning = 'warning',
  Error = 'error'
}

/**
 * Error categories for classification
 */
export enum ErrorCategory {
  VALIDATION = 'validation',
  RUNTIME = 'runtime',
  CONFIGURATION = 'configuration',
  PLATFORM = 'platform',
  COMPONENT = 'component',
  NETWORK = 'network',
  SECURITY = 'security',
  UNKNOWN = 'unknown',
  System = 'system',
  Validation = 'validation'
}

/**
 * Base workflow error interface
 */
export interface WorkflowError extends Error {
  code: string;
  severity: ErrorSeverity;
  category: ErrorCategory;
  timestamp: string;
  context?: Record<string, unknown>;
  innerError?: Error;
}

/**
 * Validation error for workflow definitions
 */
export interface ValidationError extends WorkflowError {
  category: ErrorCategory.VALIDATION;
  field?: string;
  value?: unknown;
  constraints?: string[];
}

/**
 * Runtime execution error
 */
export interface RuntimeError extends WorkflowError {
  category: ErrorCategory.RUNTIME;
  activityId?: string;
  processInstanceId?: string;
  stackTrace?: string;
}

/**
 * Configuration error
 */
export interface ConfigurationError extends WorkflowError {
  category: ErrorCategory.CONFIGURATION;
  configKey?: string;
  expectedType?: string;
  actualType?: string;
}

/**
 * Platform-specific error
 */
export interface PlatformError extends WorkflowError {
  category: ErrorCategory.PLATFORM;
  platform: string;
  feature?: string;
  fallback?: string;
}

/**
 * Component error
 */
export interface ComponentError extends WorkflowError {
  category: ErrorCategory.COMPONENT;
  componentId: string;
  componentType: string;
  lifecycle?: string;
}

/**
 * Error handler interface
 */
export interface ErrorHandler {
  handleError(error: WorkflowError): void;
  canHandle(error: WorkflowError): boolean;
}

/**
 * Error recovery strategy
 */
export interface ErrorRecoveryStrategy {
  shouldRecover(error: WorkflowError, attempts: number): boolean;
  recover(error: WorkflowError): Promise<void>;
  getRetryDelay(attempts: number): number;
}

/**
 * Error context for debugging
 */
export interface ErrorContext {
  processDefinitionId?: string;
  processInstanceId?: string;
  activityId?: string;
  userId?: string;
  sessionId?: string;
  environment?: string;
  variables?: Record<string, unknown>;
}

/**
 * Error data
 */
export interface ErrorData {
  id: string;
  timestamp: string;
  message: string;
  code: string;
  category: ErrorCategory;
  severity: ErrorSeverity;
  stack?: string;
  processInstanceId?: string;
  activityId?: string;
  metadata?: Record<string, any>;
}

/**
 * Recovery strategy enum
 */
export enum RecoveryStrategy {
  Retry = 'retry',
  Skip = 'skip',
  Compensate = 'compensate',
  Fallback = 'fallback',
  Manual = 'manual'
}