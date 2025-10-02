/**
 * @fileoverview Inspector type definitions for workflow debugging
 * @module @universal-workflow-engine/types/inspector
 */

import { ID, AsyncResult } from './common';
import { ProcessState } from './process';

/**
 * Inspector interface
 */
export interface IInspector {
  /**
   * Inspect process instance
   */
  inspectProcess(processInstanceId: ID): AsyncResult<ProcessInspection>;

  /**
   * Inspect activity instance
   */
  inspectActivity(activityInstanceId: ID): AsyncResult<ActivityInspection>;

  /**
   * Inspect variables
   */
  inspectVariables(scope: VariableScope): AsyncResult<VariableInspection>;

  /**
   * Evaluate expression
   */
  evaluate(expression: string, context: EvaluationContext): AsyncResult<EvaluationResult>;

  /**
   * Get execution history
   */
  getHistory(processInstanceId: ID, options?: HistoryOptions): AsyncResult<ExecutionHistory>;

  /**
   * Watch expression
   */
  watch(expression: string, context: EvaluationContext): AsyncResult<IWatcher>;

  /**
   * Get performance metrics
   */
  getMetrics(processInstanceId: ID): AsyncResult<PerformanceMetrics>;
}

/**
 * Process inspection result
 */
export interface ProcessInspection {
  processInstanceId: ID;
  processDefinitionId: ID;
  state: ProcessState;
  startTime: string;
  endTime?: string;
  parentProcessInstanceId?: ID;
  activeActivities: ActivityState[];
  variables: Map<string, unknown>;
  tokens: Token[];
  errors: ProcessError[];
}

/**
 * Activity state
 */
export interface ActivityState {
  activityInstanceId: ID;
  activityDefinitionId: ID;
  state: ActivityExecutionState;
  startTime: string;
  endTime?: string;
  retries?: number;
  error?: Error;
}

/**
 * Activity execution states
 */
export enum ActivityExecutionState {
  READY = 'ready',
  ACTIVE = 'active',
  COMPLETING = 'completing',
  COMPLETED = 'completed',
  FAILING = 'failing',
  FAILED = 'failed',
  TERMINATING = 'terminating',
  TERMINATED = 'terminated',
  COMPENSATING = 'compensating',
  COMPENSATED = 'compensated'
}

/**
 * Activity inspection result
 */
export interface ActivityInspection {
  activityInstanceId: ID;
  activityDefinitionId: ID;
  processInstanceId: ID;
  type: string;
  state: ActivityExecutionState;
  input: Map<string, unknown>;
  output?: Map<string, unknown>;
  localVariables: Map<string, unknown>;
  startTime: string;
  endTime?: string;
  duration?: number;
  error?: Error;
}

/**
 * Variable scope for inspection
 */
export interface VariableScope {
  type: ScopeType;
  id: ID;
  parentScope?: VariableScope;
}

/**
 * Scope types
 */
export enum ScopeType {
  PROCESS = 'process',
  ACTIVITY = 'activity',
  SUB_PROCESS = 'subProcess',
  GLOBAL = 'global',
  LOCAL = 'local'
}

/**
 * Variable inspection result
 */
export interface VariableInspection {
  scope: VariableScope;
  variables: VariableDetails[];
  inheritedVariables?: VariableDetails[];
}

/**
 * Variable details
 */
export interface VariableDetails {
  name: string;
  value: unknown;
  type: string;
  scope: ScopeType;
  modifiable: boolean;
  history?: VariableHistory[];
}

/**
 * Variable history
 */
export interface VariableHistory {
  timestamp: string;
  oldValue: unknown;
  newValue: unknown;
  modifiedBy?: string;
  activityId?: ID;
}

/**
 * Evaluation context
 */
export interface EvaluationContext {
  processInstanceId?: ID;
  activityInstanceId?: ID;
  variables?: Map<string, unknown>;
  includeGlobals?: boolean;
}

/**
 * Evaluation result
 */
export interface EvaluationResult {
  value: unknown;
  type: string;
  formattedValue: string;
  error?: Error;
}

/**
 * History options
 */
export interface HistoryOptions {
  startTime?: string;
  endTime?: string;
  activityIds?: ID[];
  includeVariables?: boolean;
  includeDetails?: boolean;
  limit?: number;
}

/**
 * Execution history
 */
export interface ExecutionHistory {
  processInstanceId: ID;
  events: HistoryEvent[];
  summary: ExecutionSummary;
}

/**
 * History event
 */
export interface HistoryEvent {
  id: ID;
  timestamp: string;
  type: HistoryEventType;
  activityId?: ID;
  details?: Record<string, unknown>;
}

/**
 * History event types
 */
export enum HistoryEventType {
  PROCESS_STARTED = 'processStarted',
  PROCESS_COMPLETED = 'processCompleted',
  PROCESS_TERMINATED = 'processTerminated',
  ACTIVITY_STARTED = 'activityStarted',
  ACTIVITY_COMPLETED = 'activityCompleted',
  ACTIVITY_FAILED = 'activityFailed',
  GATEWAY_ACTIVATED = 'gatewayActivated',
  EVENT_TRIGGERED = 'eventTriggered',
  VARIABLE_CREATED = 'variableCreated',
  VARIABLE_UPDATED = 'variableUpdated',
  ERROR_RAISED = 'errorRaised'
}

/**
 * Execution summary
 */
export interface ExecutionSummary {
  totalActivities: number;
  completedActivities: number;
  failedActivities: number;
  averageActivityDuration: number;
  totalDuration: number;
  errorCount: number;
}

/**
 * Watcher interface
 */
export interface IWatcher {
  readonly id: ID;
  readonly expression: string;
  readonly value: unknown;
  
  onChange(handler: (newValue: unknown, oldValue: unknown) => void): void;
  dispose(): void;
}

/**
 * Performance metrics
 */
export interface PerformanceMetrics {
  processInstanceId: ID;
  startTime: string;
  endTime?: string;
  totalDuration: number;
  activityMetrics: ActivityMetrics[];
  resourceUsage: ResourceUsageMetrics;
  bottlenecks: Bottleneck[];
}

/**
 * Activity metrics
 */
export interface ActivityMetrics {
  activityId: ID;
  executionCount: number;
  totalDuration: number;
  averageDuration: number;
  minDuration: number;
  maxDuration: number;
}

/**
 * Resource usage metrics
 */
export interface ResourceUsageMetrics {
  cpuUsage: number;
  memoryUsage: number;
  ioOperations: number;
  networkRequests: number;
}

/**
 * Bottleneck information
 */
export interface Bottleneck {
  activityId: ID;
  severity: BottleneckSeverity;
  duration: number;
  reason: string;
  suggestions: string[];
}

/**
 * Bottleneck severity levels
 */
export enum BottleneckSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

/**
 * Process error
 */
export interface ProcessError {
  timestamp: string;
  activityId?: ID;
  error: Error;
  handled: boolean;
}

/**
 * Token for process flow
 */
export interface Token {
  id: ID;
  currentElement: ID;
  previousElement?: ID;
  state: TokenState;
}

/**
 * Token states
 */
export enum TokenState {
  ACTIVE = 'active',
  WAITING = 'waiting',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled'
}