/**
 * @fileoverview Breakpoint type definitions
 * @module @universal-workflow-engine/types/breakpoint
 */

import { ID, AsyncResult } from './common';

/**
 * Breakpoint interface
 */
export interface IBreakpoint {
  readonly id: ID;
  readonly type: BreakpointType;
  readonly enabled: boolean;
  readonly verified: boolean;
  readonly location: BreakpointLocation;
  readonly condition?: string;
  readonly hitCondition?: string;
  readonly logMessage?: string;
}

/**
 * Breakpoint types
 */
export enum BreakpointType {
  ACTIVITY = 'activity',
  EVENT = 'event',
  GATEWAY = 'gateway',
  EXCEPTION = 'exception',
  FUNCTION = 'function',
  DATA = 'data',
  CONDITIONAL = 'conditional'
}

/**
 * Breakpoint location
 */
export interface BreakpointLocation {
  processId?: ID;
  activityId?: ID;
  elementId?: ID;
  line?: number;
  column?: number;
  source?: string;
}

/**
 * Breakpoint manager interface
 */
export interface IBreakpointManager {
  /**
   * Set breakpoints
   */
  setBreakpoints(breakpoints: BreakpointRequest[]): AsyncResult<IBreakpoint[]>;

  /**
   * Remove breakpoints
   */
  removeBreakpoints(breakpointIds: ID[]): AsyncResult<void>;

  /**
   * Get all breakpoints
   */
  getBreakpoints(): IBreakpoint[];

  /**
   * Get breakpoint by ID
   */
  getBreakpoint(breakpointId: ID): IBreakpoint | undefined;

  /**
   * Enable/disable breakpoint
   */
  setEnabled(breakpointId: ID, enabled: boolean): AsyncResult<void>;

  /**
   * Clear all breakpoints
   */
  clearAll(): AsyncResult<void>;

  /**
   * Validate breakpoint
   */
  validate(breakpoint: IBreakpoint): AsyncResult<boolean>;

  /**
   * Hit breakpoint
   */
  hit(breakpointId: ID, context: BreakpointContext): AsyncResult<BreakpointAction>;
}

/**
 * Breakpoint request
 */
export interface BreakpointRequest {
  type: BreakpointType;
  location: BreakpointLocation;
  condition?: string;
  hitCondition?: string;
  logMessage?: string;
  enabled?: boolean;
}

/**
 * Breakpoint context when hit
 */
export interface BreakpointContext {
  processInstanceId: ID;
  activityInstanceId?: ID;
  variables: Map<string, unknown>;
  timestamp: string;
}

/**
 * Breakpoint action when hit
 */
export enum BreakpointAction {
  PAUSE = 'pause',
  LOG = 'log',
  CONTINUE = 'continue',
  STEP = 'step'
}

/**
 * Activity breakpoint
 */
export interface ActivityBreakpoint extends IBreakpoint {
  type: BreakpointType.ACTIVITY;
  activityTypes?: string[];
  onEntry?: boolean;
  onExit?: boolean;
}

/**
 * Event breakpoint
 */
export interface EventBreakpoint extends IBreakpoint {
  type: BreakpointType.EVENT;
  eventTypes?: string[];
  eventNames?: string[];
}

/**
 * Exception breakpoint
 */
export interface ExceptionBreakpoint extends IBreakpoint {
  type: BreakpointType.EXCEPTION;
  exceptionTypes?: string[];
  caught?: boolean;
  uncaught?: boolean;
}

/**
 * Data breakpoint
 */
export interface DataBreakpoint extends IBreakpoint {
  type: BreakpointType.DATA;
  variableName: string;
  accessType: DataAccessType;
}

/**
 * Data access types
 */
export enum DataAccessType {
  READ = 'read',
  WRITE = 'write',
  READ_WRITE = 'readWrite'
}

/**
 * Conditional breakpoint
 */
export interface ConditionalBreakpoint extends IBreakpoint {
  type: BreakpointType.CONDITIONAL;
  condition: string;
}

/**
 * Breakpoint hit event
 */
export interface BreakpointHitEvent {
  breakpoint: IBreakpoint;
  context: BreakpointContext;
  action: BreakpointAction;
  timestamp: string;
}

/**
 * Breakpoint validation result
 */
export interface BreakpointValidationResult {
  valid: boolean;
  breakpoint: IBreakpoint;
  message?: string;
  actualLocation?: BreakpointLocation;
}