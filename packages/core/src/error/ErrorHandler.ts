/**
 * @fileoverview Error handler implementation
 * @module @universal-workflow-engine/core/error
 */

import {
  ID,
  Logger,
  ErrorData,
  ErrorSeverity,
  RecoveryStrategy,
  ErrorCategory
} from '@universal-workflow-engine/types';
import { EventEmitter } from 'eventemitter3';

/**
 * Error context
 */
export interface ErrorContext {
  processInstanceId?: ID;
  activityId?: ID;
  errorCode?: string;
  errorCategory?: ErrorCategory;
  severity?: ErrorSeverity;
  metadata?: Record<string, any>;
}

/**
 * Error recovery options
 */
export interface ErrorRecoveryOptions {
  strategy: RecoveryStrategy;
  retryCount?: number;
  retryDelay?: number;
  fallbackValue?: any;
}

/**
 * Error handler events
 */
export interface ErrorHandlerEvents {
  error: (error: ErrorData) => void;
  recovery: (error: ErrorData, strategy: RecoveryStrategy) => void;
  fatal: (error: ErrorData) => void;
}

/**
 * Error handler implementation
 */
export class ErrorHandler extends EventEmitter<ErrorHandlerEvents> {
  private readonly logger: Logger;
  private readonly errorHistory: Map<ID, ErrorData[]>;
  private readonly recoveryHandlers: Map<RecoveryStrategy, RecoveryHandler>;

  constructor(logger: Logger) {
    super();
    this.logger = logger;
    this.errorHistory = new Map();
    this.recoveryHandlers = new Map();
    
    // Register default recovery handlers
    this.registerDefaultHandlers();
  }

  /**
   * Handle error
   */
  async handleError(
    error: Error,
    context: ErrorContext,
    recovery?: ErrorRecoveryOptions
  ): Promise<void> {
    const errorData = this.createErrorData(error, context);
    
    // Log error
    this.logError(errorData);
    
    // Save to history
    this.addToHistory(errorData);
    
    // Emit error event
    this.emit('error', errorData);
    
    // Handle recovery if specified
    if (recovery) {
      await this.attemptRecovery(errorData, recovery);
    } else if (errorData.severity === ErrorSeverity.Fatal) {
      this.emit('fatal', errorData);
    }
  }

  /**
   * Create error data from error and context
   */
  private createErrorData(error: Error, context: ErrorContext): ErrorData {
    return {
      id: `error-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
      message: error.message,
      code: context.errorCode || 'UNKNOWN_ERROR',
      category: context.errorCategory || ErrorCategory.System,
      severity: context.severity || ErrorSeverity.Error,
      stack: error.stack,
      processInstanceId: context.processInstanceId,
      activityId: context.activityId,
      metadata: context.metadata
    };
  }

  /**
   * Log error based on severity
   */
  private logError(error: ErrorData): void {
    const logMessage = this.formatErrorMessage(error);
    
    switch (error.severity) {
      case ErrorSeverity.Warning:
        this.logger.warn(logMessage);
        break;
      case ErrorSeverity.Error:
        this.logger.error(logMessage);
        break;
      case ErrorSeverity.Fatal:
        this.logger.error(`FATAL: ${logMessage}`);
        break;
      default:
        this.logger.error(logMessage);
    }
  }

  /**
   * Format error message for logging
   */
  private formatErrorMessage(error: ErrorData): string {
    const parts = [`[${error.code}] ${error.message}`];
    
    if (error.processInstanceId) {
      parts.push(`Process: ${error.processInstanceId}`);
    }
    
    if (error.activityId) {
      parts.push(`Activity: ${error.activityId}`);
    }
    
    return parts.join(' | ');
  }

  /**
   * Add error to history
   */
  private addToHistory(error: ErrorData): void {
    const key = error.processInstanceId || 'global';
    const history = this.errorHistory.get(key) || [];
    history.push(error);
    
    // Keep only last 100 errors per process
    if (history.length > 100) {
      history.shift();
    }
    
    this.errorHistory.set(key, history);
  }

  /**
   * Attempt error recovery
   */
  private async attemptRecovery(
    error: ErrorData,
    options: ErrorRecoveryOptions
  ): Promise<void> {
    const handler = this.recoveryHandlers.get(options.strategy);
    
    if (!handler) {
      this.logger.warn(`No recovery handler for strategy: ${options.strategy}`);
      return;
    }
    
    try {
      await handler(error, options);
      this.emit('recovery', error, options.strategy);
    } catch (recoveryError: any) {
      this.logger.error(`Recovery failed: ${recoveryError?.message || 'Unknown error'}`);
    }
  }

  /**
   * Register recovery handler
   */
  registerRecoveryHandler(
    strategy: RecoveryStrategy,
    handler: RecoveryHandler
  ): void {
    this.recoveryHandlers.set(strategy, handler);
  }

  /**
   * Register default recovery handlers
   */
  private registerDefaultHandlers(): void {
    // Retry handler
    this.registerRecoveryHandler(
      RecoveryStrategy.Retry,
      async (error, options) => {
        const retryCount = options.retryCount || 3;
        const retryDelay = options.retryDelay || 1000;
        
        this.logger.info(`Retrying operation. Attempts: ${retryCount}`);
        
        // Retry logic would be implemented by the calling code
        // This handler just logs the retry attempt
      }
    );
    
    // Skip handler
    this.registerRecoveryHandler(
      RecoveryStrategy.Skip,
      async (error, options) => {
        this.logger.info(`Skipping failed operation for activity: ${error.activityId}`);
      }
    );
    
    // Compensate handler
    this.registerRecoveryHandler(
      RecoveryStrategy.Compensate,
      async (error, options) => {
        this.logger.info(`Initiating compensation for process: ${error.processInstanceId}`);
        // Compensation logic would be handled by process engine
      }
    );
    
    // Fallback handler
    this.registerRecoveryHandler(
      RecoveryStrategy.Fallback,
      async (error, options) => {
        this.logger.info(`Using fallback value: ${JSON.stringify(options.fallbackValue)}`);
      }
    );
  }

  /**
   * Get error history for process
   */
  getErrorHistory(processInstanceId?: ID): ErrorData[] {
    if (processInstanceId) {
      return this.errorHistory.get(processInstanceId) || [];
    }
    
    // Return all errors
    const allErrors: ErrorData[] = [];
    this.errorHistory.forEach(errors => {
      allErrors.push(...errors);
    });
    return allErrors;
  }

  /**
   * Clear error history
   */
  clearErrorHistory(processInstanceId?: ID): void {
    if (processInstanceId) {
      this.errorHistory.delete(processInstanceId);
    } else {
      this.errorHistory.clear();
    }
  }

  /**
   * Check if error is recoverable
   */
  isRecoverable(error: ErrorData): boolean {
    return error.severity !== ErrorSeverity.Fatal &&
           error.category !== ErrorCategory.Validation;
  }

  /**
   * Create error with context
   */
  createError(
    message: string,
    code: string,
    context: ErrorContext
  ): Error {
    const error = new Error(message);
    error.name = code;
    
    // Attach context as metadata
    (error as any).context = context;
    
    return error;
  }
}

/**
 * Recovery handler type
 */
type RecoveryHandler = (
  error: ErrorData,
  options: ErrorRecoveryOptions
) => Promise<void>;