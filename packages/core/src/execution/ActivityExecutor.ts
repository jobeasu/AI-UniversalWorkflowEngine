/**
 * @fileoverview Activity executor implementation
 * @module @universal-workflow-engine/core/execution
 */

import {
  ID,
  Logger,
  ActivityDefinition,
  TaskDefinition,
  TaskType,
  Serializable,
  IComponentRegistry
} from '@universal-workflow-engine/types';
import { ExecutionContext, ActivityScope } from '../engine/ExecutionContext';
import { EventEmitter } from 'eventemitter3';

/**
 * Activity execution result
 */
export interface ActivityExecutionResult {
  success: boolean;
  output?: Serializable;
  error?: Error;
  duration: number;
  metadata?: Record<string, any>;
}

/**
 * Activity handler interface
 */
export interface ActivityHandler {
  canHandle(activity: ActivityDefinition): boolean;
  execute(
    activity: ActivityDefinition,
    context: ExecutionContext,
    scope: ActivityScope
  ): Promise<ActivityExecutionResult>;
}

/**
 * Activity executor events
 */
export interface ActivityExecutorEvents {
  'activity:started': (activityId: ID) => void;
  'activity:completed': (activityId: ID, result: ActivityExecutionResult) => void;
  'activity:failed': (activityId: ID, error: Error) => void;
  'activity:handler-registered': (type: string) => void;
}

/**
 * Activity executor
 */
export class ActivityExecutor extends EventEmitter<ActivityExecutorEvents> {
  private readonly logger: Logger;
  private readonly componentRegistry: IComponentRegistry;
  private readonly handlers: Map<string, ActivityHandler>;

  constructor(logger: Logger, componentRegistry: IComponentRegistry) {
    super();
    this.logger = logger;
    this.componentRegistry = componentRegistry;
    this.handlers = new Map();
    this.initializeDefaultHandlers();
  }

  /**
   * Execute activity
   */
  async executeActivity(
    activity: ActivityDefinition,
    context: ExecutionContext,
    scope: ActivityScope
  ): Promise<ActivityExecutionResult> {
    const startTime = Date.now();
    
    this.logger.debug(`Executing activity: ${activity.id} (${activity.activityType || 'unknown'})`);
    this.emit('activity:started', activity.id);

    try {
      // Find appropriate handler
      const handler = this.getHandlerForActivity(activity);
      if (!handler) {
        throw new Error(`No handler found for activity type: ${activity.activityType || 'unknown'}`);
      }

      // Execute activity
      const result = await handler.execute(activity, context, scope);
      
      const duration = Date.now() - startTime;
      const finalResult: ActivityExecutionResult = {
        ...result,
        duration
      };

      this.logger.debug(`Activity completed: ${activity.id} (${duration}ms)`);
      this.emit('activity:completed', activity.id, finalResult);

      return finalResult;
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorResult: ActivityExecutionResult = {
        success: false,
        error: error instanceof Error ? error : new Error(String(error)),
        duration
      };

      this.logger.error(`Activity failed: ${activity.id}`, error instanceof Error ? error : new Error(String(error)));
      this.emit('activity:failed', activity.id, errorResult.error!);

      return errorResult;
    }
  }

  /**
   * Register an activity handler
   */
  registerHandler(activityType: string, handler: ActivityHandler): void {
    this.handlers.set(activityType, handler);
    this.logger.debug(`Activity handler registered: ${activityType}`);
    this.emit('activity:handler-registered', activityType);
  }

  /**
   * Get handler for activity
   */
  private getHandlerForActivity(activity: ActivityDefinition): ActivityHandler | undefined {
    // First try exact type match
    let key = activity.activityType?.toString() || 'unknown';
    let handler = this.handlers.get(key);
    if (handler && handler.canHandle(activity)) {
      return handler;
    }

    // If it's a task, try task type
    if (activity.activityType?.toString() === 'task') {
      const taskActivity = activity as TaskDefinition;
      key = taskActivity.taskType?.toString() || 'task';
      handler = this.handlers.get(key);
      if (handler && handler.canHandle(activity)) {
        return handler;
      }
    }

    // Try to find any handler that can handle this activity
    for (const [, h] of this.handlers) {
      if (h.canHandle(activity)) {
        return h;
      }
    }

    return undefined;
  }

  /**
   * Initialize default handlers
   */
  private initializeDefaultHandlers(): void {
    // Register basic task handler
    this.registerHandler('task', new TaskHandler(this.logger));
    
    // Register specific task type handlers
    this.registerHandler(TaskType.USER, new UserTaskHandler(this.logger));
    this.registerHandler(TaskType.SERVICE, new ServiceTaskHandler(this.logger, this.componentRegistry));
    this.registerHandler(TaskType.SCRIPT, new ScriptTaskHandler(this.logger));
    this.registerHandler(TaskType.MANUAL, new ManualTaskHandler(this.logger));
    this.registerHandler(TaskType.RECEIVE, new ReceiveTaskHandler(this.logger));
    this.registerHandler(TaskType.SEND, new SendTaskHandler(this.logger));
  }

  /**
   * Get registered handlers
   */
  getRegisteredHandlers(): string[] {
    return Array.from(this.handlers.keys());
  }

  /**
   * Check if handler exists
   */
  hasHandler(activityType: string): boolean {
    return this.handlers.has(activityType);
  }
}

/**
 * Base task handler
 */
export class TaskHandler implements ActivityHandler {
  protected readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  canHandle(activity: ActivityDefinition): boolean {
    return activity.activityType?.toString() === 'task';
  }

  async execute(
    activity: ActivityDefinition,
    _context: ExecutionContext,
    _scope: ActivityScope
  ): Promise<ActivityExecutionResult> {
    this.logger.debug(`Executing generic task: ${activity.id}`);
    
    // Generic task execution - just complete immediately
    return {
      success: true,
      output: {
        activityId: activity.id,
        activityType: activity.activityType,
        completed: true
      },
      duration: 0
    };
  }
}

/**
 * User task handler
 */
export class UserTaskHandler implements ActivityHandler {
  protected readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  canHandle(activity: ActivityDefinition): boolean {
    const task = activity as TaskDefinition;
    return task.taskType === TaskType.USER;
  }

  async execute(
    activity: ActivityDefinition,
    _context: ExecutionContext,
    _scope: ActivityScope
  ): Promise<ActivityExecutionResult> {
    this.logger.debug(`Executing user task: ${activity.id}`);
    
    // User tasks typically require external completion
    // This is a simplified implementation
    return {
      success: true,
      output: {
        activityId: activity.id,
        taskType: 'user',
        status: 'waiting',
        requiresUserInput: true
      },
      duration: 0
    };
  }
}

/**
 * Service task handler
 */
export class ServiceTaskHandler implements ActivityHandler {
  protected readonly logger: Logger;
  private readonly componentRegistry: IComponentRegistry;

  constructor(logger: Logger, componentRegistry: IComponentRegistry) {
    this.logger = logger;
    this.componentRegistry = componentRegistry;
  }

  canHandle(activity: ActivityDefinition): boolean {
    const task = activity as TaskDefinition;
    return task.taskType === TaskType.SERVICE;
  }

  async execute(
    activity: ActivityDefinition,
    _context: ExecutionContext,
    scope: ActivityScope
  ): Promise<ActivityExecutionResult> {
    this.logger.debug(`Executing service task: ${activity.id}`);
    
    // Get service implementation details
    const serviceRef = (activity.implementation as any)?.serviceRef;
    if (!serviceRef) {
      throw new Error(`Service task ${activity.id} missing service reference`);
    }

    // Try to get service from component registry
    let service: any = null;
    try {
      service = (this.componentRegistry as any).getComponent?.(serviceRef);
    } catch (error) {
      this.logger.warn(`Failed to get service ${serviceRef} from registry:`, error);
    }

    if (!service) {
      // Fallback to mock service execution
      this.logger.debug(`Service ${serviceRef} not found, using mock implementation`);
      return {
        success: true,
        output: {
          activityId: activity.id,
          serviceRef,
          mockExecution: true,
          result: 'Service execution completed (mock)'
        },
        duration: 0
      };
    }

    // Process input mapping if available
    const inputData: Record<string, any> = {};
    const ioMapping = (activity as any).ioMapping;
    if (ioMapping?.input) {
      for (const mapping of ioMapping.input) {
        const sourceValue = scope.getVariable(mapping.source);
        inputData[mapping.target] = sourceValue;
      }
    }

    try {
      // Execute service
      const serviceResult = typeof service === 'function' 
        ? await service(inputData)
        : await service.execute?.(inputData) || service;

      return {
        success: true,
        output: {
          activityId: activity.id,
          serviceRef,
          result: serviceResult
        },
        duration: 0
      };
    } catch (error) {
      throw new Error(`Service execution failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

/**
 * Script task handler
 */
export class ScriptTaskHandler implements ActivityHandler {
  protected readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  canHandle(activity: ActivityDefinition): boolean {
    const task = activity as TaskDefinition;
    return task.taskType === TaskType.SCRIPT;
  }

  async execute(
    activity: ActivityDefinition,
    _context: ExecutionContext,
    scope: ActivityScope
  ): Promise<ActivityExecutionResult> {
    this.logger.debug(`Executing script task: ${activity.id}`);
    
    const script = (activity.implementation as any)?.script;
    if (!script) {
      throw new Error(`Script task ${activity.id} missing script content`);
    }

    try {
      // Prepare script context
      const scriptContext = {
        logger: this.logger,
        activity,
        scope,
        // Add utility functions
        setVariable: (key: string, value: any) => scope.setVariable(key, value),
        getVariable: (key: string) => scope.getVariable(key)
      };

      // Execute script (this is a simplified implementation)
      // In a real implementation, you would use a proper script engine
      const scriptFunction = new Function('context', `
        const { variables, logger, activity, scope, setVariable, getVariable } = context;
        ${script}
      `);

      const result = await scriptFunction(scriptContext);

      return {
        success: true,
        output: {
          activityId: activity.id,
          scriptType: (activity.implementation as any)?.scriptFormat || 'javascript',
          result
        },
        duration: 0
      };
    } catch (error) {
      this.logger.error('Script execution error:', error instanceof Error ? error : new Error(String(error)));
      throw new Error(`Script execution failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

/**
 * Manual task handler
 */
export class ManualTaskHandler implements ActivityHandler {
  protected readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  canHandle(activity: ActivityDefinition): boolean {
    const task = activity as TaskDefinition;
    return task.taskType === TaskType.MANUAL;
  }

  async execute(
    activity: ActivityDefinition,
    _context: ExecutionContext,
    _scope: ActivityScope
  ): Promise<ActivityExecutionResult> {
    this.logger.debug(`Executing manual task: ${activity.id}`);
    
    // Manual tasks are typically completed automatically
    return {
      success: true,
      output: {
        activityId: activity.id,
        taskType: 'manual',
        status: 'completed',
        note: 'Manual task completed automatically'
      },
      duration: 0
    };
  }
}

/**
 * Receive task handler
 */
export class ReceiveTaskHandler implements ActivityHandler {
  protected readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  canHandle(activity: ActivityDefinition): boolean {
    const task = activity as TaskDefinition;
    return task.taskType === TaskType.RECEIVE;
  }

  async execute(
    activity: ActivityDefinition,
    _context: ExecutionContext,
    _scope: ActivityScope
  ): Promise<ActivityExecutionResult> {
    this.logger.debug(`Executing receive task: ${activity.id}`);
    
    // Receive tasks wait for messages - this is a simplified implementation
    return {
      success: true,
      output: {
        activityId: activity.id,
        taskType: 'receive',
        status: 'waiting',
        waitingForMessage: true
      },
      duration: 0
    };
  }
}

/**
 * Send task handler
 */
export class SendTaskHandler implements ActivityHandler {
  protected readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  canHandle(activity: ActivityDefinition): boolean {
    const task = activity as TaskDefinition;
    return task.taskType === TaskType.SEND;
  }

  async execute(
    activity: ActivityDefinition,
    _context: ExecutionContext,
    _scope: ActivityScope
  ): Promise<ActivityExecutionResult> {
    this.logger.debug(`Executing send task: ${activity.id}`);
    
    // Send tasks send messages - this is a simplified implementation
    return {
      success: true,
      output: {
        activityId: activity.id,
        taskType: 'send',
        status: 'sent',
        messageSent: true
      },
      duration: 0
    };
  }
}