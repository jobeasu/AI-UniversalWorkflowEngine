/**
 * @fileoverview Process instance implementation
 * @module @universal-workflow-engine/core/process
 */

import {
  ID,
  ProcessInstanceState,
  ProcessStatus,
  ProcessDefinition,
  WorkflowDefinition,
  Serializable,
  ProcessStatistics,
  ProcessDiagnostics
} from '@universal-workflow-engine/types';

/**
 * Process instance options
 */
export interface ProcessInstanceOptions {
  id: ID;
  processDefinition: ProcessDefinition;
  workflow?: WorkflowDefinition;
  parentProcessInstanceId?: ID;
  businessKey?: string;
  variables?: Map<string, Serializable>;
}

/**
 * Process instance implementation
 */
export class ProcessInstance {
  private readonly id: ID;
  private readonly processDefinition: ProcessDefinition;
  private readonly workflow?: WorkflowDefinition;
  private readonly parentProcessInstanceId?: ID;
  private readonly businessKey?: string;
  private state: ProcessInstanceState;
  private status: ProcessStatus;
  private variables: Map<string, Serializable>;
  private readonly startTime: number;
  private endTime?: number;
  private error?: Error;
  private currentActivityIds: Set<ID>;
  private completedActivityIds: Set<ID>;
  private readonly activityStatistics: Map<ID, ActivityStatistics>;

  constructor(options: ProcessInstanceOptions) {
    this.id = options.id;
    this.processDefinition = options.processDefinition;
    this.workflow = options.workflow;
    this.parentProcessInstanceId = options.parentProcessInstanceId;
    this.businessKey = options.businessKey;
    this.variables = options.variables || new Map();
    
    this.state = ProcessInstanceState.Created;
    this.status = ProcessStatus.Created;
    this.startTime = Date.now();
    this.currentActivityIds = new Set();
    this.completedActivityIds = new Set();
    this.activityStatistics = new Map();
  }

  /**
   * Get process instance ID
   */
  getId(): ID {
    return this.id;
  }

  /**
   * Get process definition
   */
  getProcessDefinition(): ProcessDefinition {
    return this.processDefinition;
  }

  /**
   * Get workflow definition
   */
  getWorkflow(): WorkflowDefinition | undefined {
    return this.workflow;
  }

  /**
   * Get parent process instance ID
   */
  getParentProcessInstanceId(): ID | undefined {
    return this.parentProcessInstanceId;
  }

  /**
   * Get business key
   */
  getBusinessKey(): string | undefined {
    return this.businessKey;
  }

  /**
   * Get process state
   */
  getState(): ProcessInstanceState {
    return this.state;
  }

  /**
   * Set process state
   */
  setState(state: ProcessInstanceState): void {
    this.state = state;
    this.updateStatus();
  }

  /**
   * Get process status
   */
  getStatus(): ProcessStatus {
    return this.status;
  }

  /**
   * Update status based on state
   */
  private updateStatus(): void {
    switch (this.state) {
      case ProcessInstanceState.Created:
        this.status = ProcessStatus.Created;
        break;
      case ProcessInstanceState.Running:
        this.status = ProcessStatus.Running;
        break;
      case ProcessInstanceState.Suspended:
        this.status = ProcessStatus.Suspended;
        break;
      case ProcessInstanceState.Completed:
        this.status = ProcessStatus.Completed;
        this.endTime = Date.now();
        break;
      case ProcessInstanceState.Failed:
        this.status = ProcessStatus.Failed;
        this.endTime = Date.now();
        break;
      case ProcessInstanceState.Cancelled:
        this.status = ProcessStatus.Cancelled;
        this.endTime = Date.now();
        break;
      case ProcessInstanceState.Terminating:
        this.status = ProcessStatus.Terminating;
        break;
      case ProcessInstanceState.Terminated:
        this.status = ProcessStatus.Terminated;
        this.endTime = Date.now();
        break;
    }
  }

  /**
   * Get variables
   */
  getVariables(): Map<string, Serializable> {
    return new Map(this.variables);
  }

  /**
   * Get variable value
   */
  getVariable(name: string): Serializable | undefined {
    return this.variables.get(name);
  }

  /**
   * Set variable value
   */
  setVariable(name: string, value: Serializable): void {
    this.variables.set(name, value);
  }

  /**
   * Set multiple variables
   */
  setVariables(variables: Map<string, Serializable>): void {
    variables.forEach((value, key) => {
      this.variables.set(key, value);
    });
  }

  /**
   * Get current activity IDs
   */
  getCurrentActivityIds(): Set<ID> {
    return new Set(this.currentActivityIds);
  }

  /**
   * Add current activity
   */
  addCurrentActivity(activityId: ID): void {
    this.currentActivityIds.add(activityId);
    this.initializeActivityStatistics(activityId);
  }

  /**
   * Remove current activity
   */
  removeCurrentActivity(activityId: ID): void {
    this.currentActivityIds.delete(activityId);
  }

  /**
   * Mark activity as completed
   */
  markActivityCompleted(activityId: ID): void {
    this.currentActivityIds.delete(activityId);
    this.completedActivityIds.add(activityId);
    this.updateActivityStatistics(activityId);
  }

  /**
   * Get completed activity IDs
   */
  getCompletedActivityIds(): Set<ID> {
    return new Set(this.completedActivityIds);
  }

  /**
   * Check if process is running
   */
  isRunning(): boolean {
    return this.state === ProcessInstanceState.Running;
  }

  /**
   * Check if process is suspended
   */
  isSuspended(): boolean {
    return this.state === ProcessInstanceState.Suspended;
  }

  /**
   * Check if process has ended
   */
  hasEnded(): boolean {
    return [
      ProcessInstanceState.Completed,
      ProcessInstanceState.Failed,
      ProcessInstanceState.Cancelled,
      ProcessInstanceState.Terminated
    ].includes(this.state);
  }

  /**
   * Get error if process failed
   */
  getError(): Error | undefined {
    return this.error;
  }

  /**
   * Set error
   */
  setError(error: Error): void {
    this.error = error;
    this.state = ProcessInstanceState.Failed;
    this.updateStatus();
  }

  /**
   * Get start time
   */
  getStartTime(): number {
    return this.startTime;
  }

  /**
   * Get end time
   */
  getEndTime(): number | undefined {
    return this.endTime;
  }

  /**
   * Get duration
   */
  getDuration(): number | undefined {
    if (!this.endTime) {
      return undefined;
    }
    return this.endTime - this.startTime;
  }

  /**
   * Initialize activity statistics
   */
  private initializeActivityStatistics(activityId: ID): void {
    if (!this.activityStatistics.has(activityId)) {
      this.activityStatistics.set(activityId, {
        executions: 0,
        totalDuration: 0,
        averageDuration: 0,
        lastExecutionTime: Date.now()
      });
    }
  }

  /**
   * Update activity statistics
   */
  private updateActivityStatistics(activityId: ID): void {
    const stats = this.activityStatistics.get(activityId);
    if (stats) {
      stats.executions++;
      const duration = Date.now() - stats.lastExecutionTime;
      stats.totalDuration += duration;
      stats.averageDuration = stats.totalDuration / stats.executions;
      stats.lastExecutionTime = Date.now();
    }
  }

  /**
   * Get process statistics
   */
  getStatistics(): ProcessStatistics {
    const duration = this.getDuration();
    
    return {
  startTime: String(this.startTime),
  endTime: this.endTime !== undefined ? String(this.endTime) : undefined,
      duration,
      totalActivities: this.processDefinition.activities.length,
      completedActivities: this.completedActivityIds.size,
      activeActivities: this.currentActivityIds.size,
      variableCount: this.variables.size
    };
  }

  /**
   * Get process diagnostics
   */
  getDiagnostics(): ProcessDiagnostics {
    return {
      processInstanceId: this.id,
      processDefinitionId: this.processDefinition.id,
      state: this.state,
      status: this.status,
      currentActivities: Array.from(this.currentActivityIds),
      completedActivities: Array.from(this.completedActivityIds),
      variables: Object.fromEntries(this.variables),
  startTime: String(this.startTime),
  endTime: this.endTime !== undefined ? String(this.endTime) : undefined,
      error: this.error ? {
        message: this.error.message,
        stack: this.error.stack
      } : undefined
    };
  }

  /**
   * Create a snapshot of the process instance
   */
  createSnapshot(): ProcessInstanceSnapshot {
    return {
      id: this.id,
      processDefinitionId: this.processDefinition.id,
      state: this.state,
      status: this.status,
      variables: new Map(this.variables),
      currentActivityIds: new Set(this.currentActivityIds),
      completedActivityIds: new Set(this.completedActivityIds),
      startTime: this.startTime,
      endTime: this.endTime,
      error: this.error
    };
  }

  /**
   * Restore from snapshot
   */
  static fromSnapshot(
    snapshot: ProcessInstanceSnapshot,
    processDefinition: ProcessDefinition,
    workflow?: WorkflowDefinition
  ): ProcessInstance {
    const instance = new ProcessInstance({
      id: snapshot.id,
      processDefinition,
      workflow,
      variables: snapshot.variables
    });

    instance.state = snapshot.state;
    instance.status = snapshot.status;
    instance.currentActivityIds = new Set(snapshot.currentActivityIds);
    instance.completedActivityIds = new Set(snapshot.completedActivityIds);
    if (snapshot.endTime) {
      instance.endTime = snapshot.endTime;
    }
    if (snapshot.error) {
      instance.error = snapshot.error;
    }

    return instance;
  }
}

/**
 * Activity statistics
 */
interface ActivityStatistics {
  executions: number;
  totalDuration: number;
  averageDuration: number;
  lastExecutionTime: number;
}

/**
 * Process instance snapshot
 */
export interface ProcessInstanceSnapshot {
  id: ID;
  processDefinitionId: ID;
  state: ProcessInstanceState;
  status: ProcessStatus;
  variables: Map<string, Serializable>;
  currentActivityIds: Set<ID>;
  completedActivityIds: Set<ID>;
  startTime: number;
  endTime?: number;
  error?: Error;
}