/**
 * @fileoverview Error Handler implementation for workflow engine
 * @module @universal-workflow-engine/core/engine
 */

import { Logger, LogLevel } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';

/**
 * Error severity levels
 */
export enum ErrorSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

/**
 * Error context information
 */
export interface ErrorContext {
  processId?: string;
  stepId?: string;
  userId?: string;
  timestamp: Date;
  additionalData?: Record<string, any>;
}

/**
 * Workflow error with context
 */
export interface WorkflowError extends Error {
  code: string;
  severity: ErrorSeverity;
  context: ErrorContext;
  originalError?: Error;
  retryable: boolean;
}

/**
 * Error handler configuration
 */
export interface ErrorHandlerConfig {
  enableRetry?: boolean;
  maxRetries?: number;
  retryDelay?: number;
  logLevel?: LogLevel;
}

/**
 * Error handling result
 */
export interface ErrorHandlingResult {
  handled: boolean;
  retry: boolean;
  error?: WorkflowError;
  recoveryAction?: string;
}

/**
 * Error handler for workflow engine
 */
export class ErrorHandler {
  private readonly config: ErrorHandlerConfig;
  private readonly logger: Logger;
  private readonly errorCount: Map<string, number>;

  constructor(config: ErrorHandlerConfig = {}) {
    this.config = {
      enableRetry: true,
      maxRetries: 3,
      retryDelay: 1000,
      logLevel: LogLevel.ERROR,
      ...config
    };
    this.logger = createLogger('ErrorHandler', this.config.logLevel);
    this.errorCount = new Map();
  }

  /**
   * Handle an error with context
   */
  public handleError(error: Error, context: ErrorContext): ErrorHandlingResult {
    const workflowError = this.createWorkflowError(error, context);
    
    this.logger.error(`Error in workflow: ${workflowError.message}`, workflowError);

    // Check if error is retryable
    const shouldRetry = this.shouldRetry(workflowError);
    
    if (shouldRetry) {
      this.incrementErrorCount(workflowError);
    }

    return {
      handled: true,
      retry: shouldRetry,
      error: workflowError,
      recoveryAction: this.determineRecoveryAction(workflowError)
    };
  }

  /**
   * Create a workflow error from a standard error
   */
  private createWorkflowError(error: Error, context: ErrorContext): WorkflowError {
    const workflowError = error as WorkflowError;
    
    workflowError.code = workflowError.code || 'UNKNOWN_ERROR';
    workflowError.severity = workflowError.severity || this.determineSeverity(error);
    workflowError.context = context;
    workflowError.originalError = error !== workflowError ? error : undefined;
    workflowError.retryable = workflowError.retryable !== false;

    return workflowError;
  }

  /**
   * Determine if an error should be retried
   */
  private shouldRetry(error: WorkflowError): boolean {
    if (!this.config.enableRetry || !error.retryable) {
      return false;
    }

    const errorKey = this.getErrorKey(error);
    const currentRetries = this.errorCount.get(errorKey) || 0;
    
    return currentRetries < this.config.maxRetries!;
  }

  /**
   * Determine error severity
   */
  private determineSeverity(error: Error): ErrorSeverity {
    // Simple heuristic - could be made more sophisticated
    if (error.name === 'TypeError' || error.name === 'ReferenceError') {
      return ErrorSeverity.HIGH;
    }
    
    if (error.message.toLowerCase().includes('timeout')) {
      return ErrorSeverity.MEDIUM;
    }
    
    if (error.message.toLowerCase().includes('network')) {
      return ErrorSeverity.MEDIUM;
    }

    return ErrorSeverity.LOW;
  }

  /**
   * Determine recovery action for error
   */
  private determineRecoveryAction(error: WorkflowError): string {
    switch (error.severity) {
      case ErrorSeverity.CRITICAL:
        return 'ABORT_PROCESS';
      case ErrorSeverity.HIGH:
        return 'FAIL_STEP';
      case ErrorSeverity.MEDIUM:
        return 'RETRY_STEP';
      case ErrorSeverity.LOW:
        return 'LOG_AND_CONTINUE';
      default:
        return 'LOG_AND_CONTINUE';
    }
  }

  /**
   * Get unique key for error tracking
   */
  private getErrorKey(error: WorkflowError): string {
    return `${error.context.processId || 'unknown'}_${error.context.stepId || 'unknown'}_${error.code}`;
  }

  /**
   * Increment error count for tracking
   */
  private incrementErrorCount(error: WorkflowError): void {
    const errorKey = this.getErrorKey(error);
    const currentCount = this.errorCount.get(errorKey) || 0;
    this.errorCount.set(errorKey, currentCount + 1);
  }

  /**
   * Reset error count for a specific error
   */
  public resetErrorCount(processId: string, stepId?: string): void {
    const pattern = stepId 
      ? `${processId}_${stepId}_` 
      : `${processId}_`;

    for (const key of this.errorCount.keys()) {
      if (key.startsWith(pattern)) {
        this.errorCount.delete(key);
      }
    }
  }

  /**
   * Get current error statistics
   */
  public getErrorStats(): Record<string, number> {
    const stats: Record<string, number> = {};
    for (const [key, count] of this.errorCount.entries()) {
      stats[key] = count;
    }
    return stats;
  }
}