/**
 * @fileoverview Execution Plan implementation for workflow step orchestration
 * @module @universal-workflow-engine/core/engine
 */

import { WorkflowDefinition, ProcessDefinition, ProcessElement, Logger, LogLevel, ID } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';
import { WorkflowStep } from './ProcessEngine';

/**
 * Execution step with metadata
 */
export interface ExecutionStep {
  step: WorkflowStep;
  dependencies: ID[];
  parallel: boolean;
  optional: boolean;
  condition?: string;
  retryConfig?: RetryConfig;
}

/**
 * Retry configuration for steps
 */
export interface RetryConfig {
  maxRetries: number;
  retryDelay: number;
  backoffMultiplier: number;
}

/**
 * Execution plan configuration
 */
export interface ExecutionPlanConfig {
  enableParallelExecution?: boolean;
  maxParallelSteps?: number;
  stepTimeout?: number;
  logLevel?: LogLevel;
}

/**
 * Step execution state
 */
export enum StepExecutionState {
  PENDING = 'pending',
  READY = 'ready',
  EXECUTING = 'executing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SKIPPED = 'skipped'
}

/**
 * Step execution info
 */
export interface StepExecutionInfo {
  stepId: ID;
  state: StepExecutionState;
  startTime?: Date;
  endTime?: Date;
  error?: Error;
  retryCount: number;
}

/**
 * Execution plan for workflow orchestration
 */
export class ExecutionPlan {
  private readonly config: ExecutionPlanConfig;
  private readonly logger: Logger;
  private readonly executionSteps: Map<ID, ExecutionStep>;
  private readonly stepExecutionInfo: Map<ID, StepExecutionInfo>;
  private readonly dependencyGraph: Map<ID, Set<ID>>;

  constructor(config: ExecutionPlanConfig = {}) {
    this.config = {
      enableParallelExecution: true,
      maxParallelSteps: 5,
      stepTimeout: 30000,
      logLevel: LogLevel.INFO,
      ...config
    };
    this.logger = createLogger('ExecutionPlan', this.config.logLevel);
    this.executionSteps = new Map();
    this.stepExecutionInfo = new Map();
    this.dependencyGraph = new Map();
  }

  /**
   * Add a step to the execution plan
   */
  public addStep(step: ExecutionStep): void {
    this.executionSteps.set(step.step.id, step);
    this.stepExecutionInfo.set(step.step.id, {
      stepId: step.step.id,
      state: StepExecutionState.PENDING,
      retryCount: 0
    });

    // Update dependency graph
    this.updateDependencyGraph(step);
  }

  /**
   * Get steps that are ready for execution
   */
  public getReadySteps(): ExecutionStep[] {
    const readySteps: ExecutionStep[] = [];

    for (const [stepId, executionStep] of this.executionSteps) {
      const stepInfo = this.stepExecutionInfo.get(stepId)!;
      
      if (stepInfo.state === StepExecutionState.PENDING && this.areDependenciesSatisfied(stepId)) {
        stepInfo.state = StepExecutionState.READY;
        readySteps.push(executionStep);
      }
    }

    // Limit parallel execution if configured
    if (!this.config.enableParallelExecution) {
      return readySteps.slice(0, 1);
    }

    return readySteps.slice(0, this.config.maxParallelSteps);
  }

  /**
   * Mark step as executing
   */
  public markStepExecuting(stepId: ID): void {
    const stepInfo = this.stepExecutionInfo.get(stepId);
    if (stepInfo) {
      stepInfo.state = StepExecutionState.EXECUTING;
      stepInfo.startTime = new Date();
      this.logger.debug(`Step ${stepId} marked as executing`);
    }
  }

  /**
   * Mark step as completed
   */
  public markStepCompleted(stepId: ID): void {
    const stepInfo = this.stepExecutionInfo.get(stepId);
    if (stepInfo) {
      stepInfo.state = StepExecutionState.COMPLETED;
      stepInfo.endTime = new Date();
      this.logger.debug(`Step ${stepId} completed`);
    }
  }

  /**
   * Mark step as failed
   */
  public markStepFailed(stepId: ID, error: Error): void {
    const stepInfo = this.stepExecutionInfo.get(stepId);
    if (stepInfo) {
      stepInfo.state = StepExecutionState.FAILED;
      stepInfo.endTime = new Date();
      stepInfo.error = error;
      this.logger.error(`Step ${stepId} failed: ${error.message}`);
    }
  }

  /**
   * Mark step as skipped
   */
  public markStepSkipped(stepId: ID): void {
    const stepInfo = this.stepExecutionInfo.get(stepId);
    if (stepInfo) {
      stepInfo.state = StepExecutionState.SKIPPED;
      stepInfo.endTime = new Date();
      this.logger.debug(`Step ${stepId} skipped`);
    }
  }

  /**
   * Check if a step should be retried
   */
  public shouldRetryStep(stepId: ID): boolean {
    const stepInfo = this.stepExecutionInfo.get(stepId);
    const executionStep = this.executionSteps.get(stepId);

    if (!stepInfo || !executionStep || stepInfo.state !== StepExecutionState.FAILED) {
      return false;
    }

    const retryConfig = executionStep.retryConfig;
    if (!retryConfig) {
      return false;
    }

    return stepInfo.retryCount < retryConfig.maxRetries;
  }

  /**
   * Retry a failed step
   */
  public retryStep(stepId: ID): void {
    const stepInfo = this.stepExecutionInfo.get(stepId);
    if (stepInfo) {
      stepInfo.retryCount++;
      stepInfo.state = StepExecutionState.PENDING;
      stepInfo.error = undefined;
      this.logger.info(`Retrying step ${stepId} (attempt ${stepInfo.retryCount})`);
    }
  }

  /**
   * Check if all steps are completed
   */
  public isCompleted(): boolean {
    for (const stepInfo of this.stepExecutionInfo.values()) {
      if (stepInfo.state !== StepExecutionState.COMPLETED && 
          stepInfo.state !== StepExecutionState.SKIPPED && 
          stepInfo.state !== StepExecutionState.FAILED) {
        return false;
      }
    }
    return true;
  }

  /**
   * Get execution statistics
   */
  public getExecutionStats(): {
    total: number;
    completed: number;
    failed: number;
    skipped: number;
    pending: number;
    executing: number;
  } {
    const stats = {
      total: 0,
      completed: 0,
      failed: 0,
      skipped: 0,
      pending: 0,
      executing: 0
    };

    for (const stepInfo of this.stepExecutionInfo.values()) {
      stats.total++;
      switch (stepInfo.state) {
        case StepExecutionState.COMPLETED:
          stats.completed++;
          break;
        case StepExecutionState.FAILED:
          stats.failed++;
          break;
        case StepExecutionState.SKIPPED:
          stats.skipped++;
          break;
        case StepExecutionState.PENDING:
        case StepExecutionState.READY:
          stats.pending++;
          break;
        case StepExecutionState.EXECUTING:
          stats.executing++;
          break;
      }
    }

    return stats;
  }

  /**
   * Update dependency graph
   */
  private updateDependencyGraph(step: ExecutionStep): void {
    const dependencies = new Set(step.dependencies);
    this.dependencyGraph.set(step.step.id, dependencies);
  }

  /**
   * Check if step dependencies are satisfied
   */
  private areDependenciesSatisfied(stepId: ID): boolean {
    const dependencies = this.dependencyGraph.get(stepId);
    if (!dependencies || dependencies.size === 0) {
      return true;
    }

    for (const depId of dependencies) {
      const depInfo = this.stepExecutionInfo.get(depId);
      if (!depInfo || depInfo.state !== StepExecutionState.COMPLETED) {
        return false;
      }
    }

    return true;
  }

  /**
   * Get step execution info
   */
  public getStepInfo(stepId: ID): StepExecutionInfo | undefined {
    return this.stepExecutionInfo.get(stepId);
  }

  /**
   * Get all step execution info
   */
  public getAllStepInfo(): StepExecutionInfo[] {
    return Array.from(this.stepExecutionInfo.values());
  }

  /**
   * Clear execution plan
   */
  public clear(): void {
    this.executionSteps.clear();
    this.stepExecutionInfo.clear();
    this.dependencyGraph.clear();
  }
}