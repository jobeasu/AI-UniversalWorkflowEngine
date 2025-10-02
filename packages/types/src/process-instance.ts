/**
 * @fileoverview Process instance type definitions
 * @module @universal-workflow-engine/types
 */

import { ID, Timestamp, Serializable } from './common';

/**
 * Process instance state
 */
export enum ProcessInstanceState {
  Created = 'created',
  Running = 'running',
  Suspended = 'suspended',
  Completed = 'completed',
  Failed = 'failed',
  Cancelled = 'cancelled',
  Terminating = 'terminating',
  Terminated = 'terminated'
}

/**
 * Process status (simplified state)
 */
export enum ProcessStatus {
  Created = 'created',
  Running = 'running',
  Suspended = 'suspended',
  Completed = 'completed',
  Failed = 'failed',
  Cancelled = 'cancelled',
  Terminating = 'terminating',
  Terminated = 'terminated'
}

/**
 * Process statistics
 */
export interface ProcessStatistics {
  startTime: Timestamp;
  endTime?: Timestamp;
  duration?: number;
  totalActivities: number;
  completedActivities: number;
  activeActivities: number;
  variableCount: number;
}

/**
 * Process diagnostics
 */
export interface ProcessDiagnostics {
  processInstanceId: ID;
  processDefinitionId: ID;
  state: ProcessInstanceState;
  status: ProcessStatus;
  currentActivities: ID[];
  completedActivities: ID[];
  variables: Record<string, Serializable>;
  startTime: Timestamp;
  endTime?: Timestamp;
  error?: {
    message: string;
    stack?: string;
  };
}