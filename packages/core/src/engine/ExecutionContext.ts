/**
 * @fileoverview Process execution context
 * @module @universal-workflow-engine/core/engine
 */

import {
  ID,
  Logger,
  IComponentRegistry,
  WorkflowDefinition,
  ProcessDefinition,
  Serializable,
  CancellationToken,
  Disposable
} from '@universal-workflow-engine/types';
import { ProcessInstance } from '../process/ProcessInstance';
import { ErrorHandler } from '../error/ErrorHandler';
import { ResourceManager } from '../resource/ResourceManager';
import { VariableManager } from '../data/VariableManager';
import { DataStore } from '../data/DataStore';

/**
 * Execution context options
 */
export interface ExecutionContextOptions {
  processInstance: ProcessInstance;
  componentRegistry: IComponentRegistry;
  errorHandler: ErrorHandler;
  resourceManager: ResourceManager;
  logger: Logger;
  parentContext?: ExecutionContext;
}

/**
 * Execution context for process execution
 */
export class ExecutionContext {
  private readonly processInstance: ProcessInstance;
  private readonly componentRegistry: IComponentRegistry;
  private readonly errorHandler: ErrorHandler;
  private readonly resourceManager: ResourceManager;
  private readonly variableManager: VariableManager;
  private readonly dataStore: DataStore;
  private readonly logger: Logger;
  private readonly parentContext?: ExecutionContext;
  private readonly childContexts: Set<ExecutionContext>;
  private cancellationToken?: CancellationToken;

  constructor(options: ExecutionContextOptions) {
    this.processInstance = options.processInstance;
    this.componentRegistry = options.componentRegistry;
    this.errorHandler = options.errorHandler;
    this.resourceManager = options.resourceManager;
    this.logger = options.logger;
    this.parentContext = options.parentContext;
    this.childContexts = new Set();

    // Initialize variable manager
    this.variableManager = new VariableManager({
      logger: this.logger,
      initialVariables: this.processInstance.getVariables()
    });

    // Initialize data store
    this.dataStore = new DataStore({
      logger: this.logger
    });
  }

  /**
   * Get process instance ID
   */
  getProcessInstanceId(): ID {
    return this.processInstance.getId();
  }

  /**
   * Get process instance
   */
  getProcessInstance(): ProcessInstance {
    return this.processInstance;
  }

  /**
   * Get process definition
   */
  getProcessDefinition(): ProcessDefinition {
    return this.processInstance.getProcessDefinition();
  }

  /**
   * Get workflow definition
   */
  getWorkflowDefinition(): WorkflowDefinition | undefined {
    return this.processInstance.getWorkflow();
  }

  /**
   * Get component registry
   */
  getComponentRegistry(): IComponentRegistry {
    return this.componentRegistry;
  }

  /**
   * Get error handler
   */
  getErrorHandler(): ErrorHandler {
    return this.errorHandler;
  }

  /**
   * Get resource manager
   */
  getResourceManager(): ResourceManager {
    return this.resourceManager;
  }

  /**
   * Get variable manager
   */
  getVariableManager(): VariableManager {
    return this.variableManager;
  }

  /**
   * Get data store
   */
  getDataStore(): DataStore {
    return this.dataStore;
  }

  /**
   * Get logger
   */
  getLogger(): Logger {
    return this.logger;
  }

  /**
   * Get parent context
   */
  getParentContext(): ExecutionContext | undefined {
    return this.parentContext;
  }

  /**
   * Create child context for sub-process
   */
  createChildContext(
    childProcessInstance: ProcessInstance
  ): ExecutionContext {
    const childContext = new ExecutionContext({
      processInstance: childProcessInstance,
      componentRegistry: this.componentRegistry,
      errorHandler: this.errorHandler,
      resourceManager: this.resourceManager,
      logger: this.logger,
      parentContext: this
    });

    this.childContexts.add(childContext);
    return childContext;
  }

  /**
   * Get variable value
   */
  getVariable(name: string): Serializable | undefined {
    // Check local variables first
    const localValue = this.variableManager.get(name);
    if (localValue !== undefined) {
      return localValue;
    }

    // Check parent context
    if (this.parentContext) {
      return this.parentContext.getVariable(name);
    }

    return undefined;
  }

  /**
   * Set variable value
   */
  setVariable(name: string, value: Serializable): void {
    this.variableManager.set(name, value);
  }

  /**
   * Get all variables (including inherited)
   */
  getAllVariables(): Map<string, Serializable> {
    const allVars = new Map<string, Serializable>();

    // Add parent variables
    if (this.parentContext) {
      const parentVars = this.parentContext.getAllVariables();
      parentVars.forEach((value, key) => {
        allVars.set(key, value);
      });
    }

    // Add local variables (override parent)
    const localVars = this.variableManager.getAll();
    localVars.forEach((value, key) => {
      allVars.set(key, value);
    });

    return allVars;
  }

  /**
   * Set cancellation token
   */
  setCancellationToken(token: CancellationToken): void {
    this.cancellationToken = token;
  }

  /**
   * Get cancellation token
   */
  getCancellationToken(): CancellationToken | undefined {
    return this.cancellationToken;
  }

  /**
   * Check if execution is cancelled
   */
  isCancelled(): boolean {
    return this.cancellationToken?.isCancellationRequested ?? false;
  }

  /**
   * Dispose context and cleanup resources
   */
  async dispose(): Promise<void> {
    // Dispose child contexts
    for (const childContext of this.childContexts) {
      await childContext.dispose();
    }
    this.childContexts.clear();

    // Cleanup data store
    await this.dataStore.clear();
  }

  /**
   * Create a scoped context for activity execution
   */
  createActivityScope(activityId: ID): ActivityScope {
    return new ActivityScope(this, activityId);
  }
}

/**
 * Activity execution scope
 */
export class ActivityScope implements Disposable {
  private readonly localVariables: Map<string, Serializable>;

  constructor(
    private readonly context: ExecutionContext,
    private readonly activityId: ID
  ) {
    this.localVariables = new Map();
  }

  /**
   * Get activity ID
   */
  getActivityId(): ID {
    return this.activityId;
  }

  /**
   * Get variable (local first, then context)
   */
  getVariable(name: string): Serializable | undefined {
    const localValue = this.localVariables.get(name);
    if (localValue !== undefined) {
      return localValue;
    }
    return this.context.getVariable(name);
  }

  /**
   * Set local variable
   */
  setLocalVariable(name: string, value: Serializable): void {
    this.localVariables.set(name, value);
  }

  /**
   * Set context variable
   */
  setVariable(name: string, value: Serializable): void {
    this.context.setVariable(name, value);
  }

  /**
   * Get all variables
   */
  getAllVariables(): Map<string, Serializable> {
    const allVars = this.context.getAllVariables();
    
    // Override with local variables
    this.localVariables.forEach((value, key) => {
      allVars.set(key, value);
    });

    return allVars;
  }

  /**
   * Dispose scope
   */
  dispose(): void {
    this.localVariables.clear();
  }
}