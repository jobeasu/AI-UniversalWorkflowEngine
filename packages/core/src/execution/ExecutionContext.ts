/**
 * @fileoverview Execution context for workflow execution
 * @module @universal-workflow-engine/core/execution
 */

import { EventEmitter } from 'eventemitter3';
import { ID, Logger, LogLevel } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';

/**
 * Variable scope for execution context
 */
export enum VariableScope {
  Process = 'process',
  Activity = 'activity',
  Global = 'global'
}

/**
 * Execution state
 */
export enum ExecutionState {
  Pending = 'pending',
  Running = 'running',
  Completed = 'completed',
  Failed = 'failed',
  Cancelled = 'cancelled',
  Suspended = 'suspended'
}

/**
 * Execution metadata
 */
export interface ExecutionMetadata {
  startTime: Date;
  endTime?: Date;
  duration?: number;
  parentExecutionId?: ID;
  correlationId?: ID;
  userId?: ID;
  sessionId?: ID;
  priority?: number;
  tags?: string[];
}

/**
 * Variable entry
 */
export interface VariableEntry {
  name: string;
  value: any;
  type: string;
  scope: VariableScope;
  updatedAt: Date;
  updatedBy?: ID;
}

/**
 * Execution context events
 */
export interface ExecutionContextEvents {
  'state:changed': (oldState: ExecutionState, newState: ExecutionState) => void;
  'variable:set': (name: string, value: any, scope: VariableScope) => void;
  'variable:deleted': (name: string, scope: VariableScope) => void;
  'error': (error: Error) => void;
}

/**
 * Execution context configuration
 */
export interface ExecutionContextConfig {
  processInstanceId: ID;
  processDefinitionId: ID;
  logLevel?: LogLevel;
  maxVariables?: number;
  enableVariableHistory?: boolean;
}

/**
 * Execution context for managing workflow execution state
 */
export class ExecutionContext extends EventEmitter<ExecutionContextEvents> {
  private readonly config: ExecutionContextConfig;
  private readonly logger: Logger;
  private readonly variables: Map<string, VariableEntry>;
  private readonly variableHistory: Map<string, VariableEntry[]>;
  
  private _state: ExecutionState;
  private _metadata: ExecutionMetadata;
  private _inputs: Record<string, any>;
  private _outputs: Record<string, any>;

  constructor(config: ExecutionContextConfig, inputs: Record<string, any> = {}) {
    super();
    this.config = {
      maxVariables: 1000,
      enableVariableHistory: true,
      logLevel: LogLevel.INFO,
      ...config
    };
    
    this.logger = createLogger(`ExecutionContext[${config.processInstanceId}]`, this.config.logLevel);
    this.variables = new Map();
    this.variableHistory = new Map();
    
    this._state = ExecutionState.Pending;
    this._metadata = {
      startTime: new Date(),
      correlationId: `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    };
    this._inputs = { ...inputs };
    this._outputs = {};

    // Initialize input variables
    this.initializeInputVariables();
  }

  /**
   * Get current execution state
   */
  get state(): ExecutionState {
    return this._state;
  }

  /**
   * Get execution metadata
   */
  get metadata(): ExecutionMetadata {
    return { ...this._metadata };
  }

  /**
   * Get inputs
   */
  get inputs(): Record<string, any> {
    return { ...this._inputs };
  }

  /**
   * Get outputs
   */
  get outputs(): Record<string, any> {
    return { ...this._outputs };
  }

  /**
   * Get process instance ID
   */
  get processInstanceId(): ID {
    return this.config.processInstanceId;
  }

  /**
   * Get process definition ID
   */
  get processDefinitionId(): ID {
    return this.config.processDefinitionId;
  }

  /**
   * Change execution state
   */
  setState(newState: ExecutionState): void {
    const oldState = this._state;
    this._state = newState;
    
    // Update metadata based on state change
    switch (newState) {
      case ExecutionState.Running:
        if (!this._metadata.startTime) {
          this._metadata.startTime = new Date();
        }
        break;
      
      case ExecutionState.Completed:
      case ExecutionState.Failed:
      case ExecutionState.Cancelled:
        this._metadata.endTime = new Date();
        this._metadata.duration = this._metadata.endTime.getTime() - this._metadata.startTime.getTime();
        break;
    }
    
    this.logger.debug(`State changed: ${oldState} -> ${newState}`);
    this.emit('state:changed', oldState, newState);
  }

  /**
   * Set variable value
   */
  setVariable(
    name: string, 
    value: any, 
    scope: VariableScope = VariableScope.Process,
    updatedBy?: ID
  ): void {
    // Check variable limit
    if (this.variables.size >= this.config.maxVariables! && !this.variables.has(name)) {
      throw new Error(`Maximum variables limit (${this.config.maxVariables}) exceeded`);
    }

    const entry: VariableEntry = {
      name,
      value,
      type: this.getValueType(value),
      scope,
      updatedAt: new Date(),
      updatedBy
    };

    // Save to history if enabled
    if (this.config.enableVariableHistory) {
      const history = this.variableHistory.get(name) || [];
      const oldEntry = this.variables.get(name);
      if (oldEntry) {
        history.push({ ...oldEntry });
      }
      this.variableHistory.set(name, history);
    }

    this.variables.set(name, entry);
    this.logger.debug(`Variable set: ${name} = ${JSON.stringify(value)} (${scope})`);
    this.emit('variable:set', name, value, scope);
  }

  /**
   * Get variable value
   */
  getVariable(name: string): any {
    const entry = this.variables.get(name);
    return entry ? entry.value : undefined;
  }

  /**
   * Get variable entry with metadata
   */
  getVariableEntry(name: string): VariableEntry | undefined {
    const entry = this.variables.get(name);
    return entry ? { ...entry } : undefined;
  }

  /**
   * Check if variable exists
   */
  hasVariable(name: string): boolean {
    return this.variables.has(name);
  }

  /**
   * Delete variable
   */
  deleteVariable(name: string): boolean {
    const entry = this.variables.get(name);
    if (entry) {
      this.variables.delete(name);
      this.logger.debug(`Variable deleted: ${name}`);
      this.emit('variable:deleted', name, entry.scope);
      return true;
    }
    return false;
  }

  /**
   * Get all variables by scope
   */
  getVariablesByScope(scope: VariableScope): Record<string, any> {
    const result: Record<string, any> = {};
    this.variables.forEach((entry, name) => {
      if (entry.scope === scope) {
        result[name] = entry.value;
      }
    });
    return result;
  }

  /**
   * Get all variables
   */
  getAllVariables(): Record<string, any> {
    const result: Record<string, any> = {};
    this.variables.forEach((entry, name) => {
      result[name] = entry.value;
    });
    return result;
  }

  /**
   * Set output value
   */
  setOutput(name: string, value: any): void {
    this._outputs[name] = value;
    this.setVariable(name, value, VariableScope.Process);
  }

  /**
   * Get variable history
   */
  getVariableHistory(name: string): VariableEntry[] {
    return this.variableHistory.get(name)?.slice() || [];
  }

  /**
   * Update metadata
   */
  updateMetadata(updates: Partial<ExecutionMetadata>): void {
    this._metadata = { ...this._metadata, ...updates };
  }

  /**
   * Create child execution context
   */
  createChildContext(activityId: ID): ExecutionContext {
    const childConfig: ExecutionContextConfig = {
      processInstanceId: activityId,
      processDefinitionId: this.config.processDefinitionId,
      logLevel: this.config.logLevel,
      maxVariables: this.config.maxVariables,
      enableVariableHistory: this.config.enableVariableHistory
    };

    const childContext = new ExecutionContext(childConfig, this.getAllVariables());
    childContext.updateMetadata({
      ...this._metadata,
      parentExecutionId: this.config.processInstanceId,
      startTime: new Date()
    });

    return childContext;
  }

  /**
   * Merge variables from another context
   */
  mergeVariables(otherContext: ExecutionContext, scope: VariableScope = VariableScope.Process): void {
    const variables = otherContext.getVariablesByScope(scope);
    Object.entries(variables).forEach(([name, value]) => {
      this.setVariable(name, value, scope);
    });
  }

  /**
   * Snapshot current state
   */
  createSnapshot(): ExecutionContextSnapshot {
    return {
      processInstanceId: this.config.processInstanceId,
      processDefinitionId: this.config.processDefinitionId,
      state: this._state,
      metadata: { ...this._metadata },
      inputs: { ...this._inputs },
      outputs: { ...this._outputs },
      variables: this.getAllVariables(),
      timestamp: new Date()
    };
  }

  /**
   * Restore from snapshot
   */
  restoreFromSnapshot(snapshot: ExecutionContextSnapshot): void {
    this._state = snapshot.state;
    this._metadata = { ...snapshot.metadata };
    this._inputs = { ...snapshot.inputs };
    this._outputs = { ...snapshot.outputs };
    
    // Clear and restore variables
    this.variables.clear();
    Object.entries(snapshot.variables).forEach(([name, value]) => {
      this.setVariable(name, value, VariableScope.Process);
    });
  }

  /**
   * Initialize input variables
   */
  private initializeInputVariables(): void {
    Object.entries(this._inputs).forEach(([name, value]) => {
      this.setVariable(name, value, VariableScope.Process);
    });
  }

  /**
   * Get value type
   */
  private getValueType(value: any): string {
    if (value === null) return 'null';
    if (value === undefined) return 'undefined';
    if (Array.isArray(value)) return 'array';
    return typeof value;
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.variables.clear();
    this.variableHistory.clear();
    this.removeAllListeners();
    this.logger.debug('ExecutionContext cleaned up');
  }
}

/**
 * Execution context snapshot
 */
export interface ExecutionContextSnapshot {
  processInstanceId: ID;
  processDefinitionId: ID;
  state: ExecutionState;
  metadata: ExecutionMetadata;
  inputs: Record<string, any>;
  outputs: Record<string, any>;
  variables: Record<string, any>;
  timestamp: Date;
}