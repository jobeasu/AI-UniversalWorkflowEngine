/**
 * @fileoverview Debug interface type definitions
 * @module @universal-workflow-engine/types/debug
 */

import { ID, AsyncResult, Disposable } from './common';
import { ProcessState } from './process';
import { VariableScope } from './inspector';

/**
 * Debug session interface
 */
export interface IDebugSession {
  readonly id: ID;
  readonly processInstanceId: ID;
  readonly state: DebugState;

  /**
   * Start debug session
   */
  start(): AsyncResult<void>;

  /**
   * Stop debug session
   */
  stop(): AsyncResult<void>;

  /**
   * Continue execution
   */
  continue(): AsyncResult<void>;

  /**
   * Step over
   */
  stepOver(): AsyncResult<void>;

  /**
   * Step into
   */
  stepInto(): AsyncResult<void>;

  /**
   * Step out
   */
  stepOut(): AsyncResult<void>;

  /**
   * Pause execution
   */
  pause(): AsyncResult<void>;

  /**
   * Get current state
   */
  getState(): DebugSessionState;

  /**
   * Subscribe to debug events
   */
  onEvent(handler: DebugEventHandler): Disposable;
}

/**
 * Debug states
 */
export enum DebugState {
  IDLE = 'idle',
  RUNNING = 'running',
  PAUSED = 'paused',
  STEPPING = 'stepping',
  TERMINATED = 'terminated'
}

/**
 * Debug session state
 */
export interface DebugSessionState {
  sessionId: ID;
  processInstanceId: ID;
  processState: ProcessState;
  debugState: DebugState;
  currentActivityId?: ID;
  callStack: StackFrame[];
  variables: VariableScope[];
  breakpoints: ID[];
}

/**
 * Stack frame
 */
export interface StackFrame {
  id: ID;
  name: string;
  activityId: ID;
  processId: ID;
  line?: number;
  column?: number;
  source?: string;
}


/**
 * Variable
 */
export interface Variable {
  name: string;
  value: string;
  type?: string;
  variablesReference?: number;
  namedVariables?: number;
  indexedVariables?: number;
  evaluateName?: string;
}

/**
 * Debug event
 */
export interface DebugEvent {
  type: DebugEventType;
  sessionId: ID;
  timestamp: string;
  data?: unknown;
}

/**
 * Debug event types
 */
export enum DebugEventType {
  STARTED = 'started',
  STOPPED = 'stopped',
  CONTINUED = 'continued',
  PAUSED = 'paused',
  STEPPED = 'stepped',
  BREAKPOINT_HIT = 'breakpointHit',
  BREAKPOINT_VALIDATED = 'breakpointValidated',
  EXCEPTION = 'exception',
  OUTPUT = 'output',
  TERMINATED = 'terminated'
}

/**
 * Debug event handler
 */
export type DebugEventHandler = (event: DebugEvent) => void;

/**
 * Debug adapter interface
 */
export interface IDebugAdapter {
  /**
   * Initialize adapter
   */
  initialize(config: DebugConfiguration): AsyncResult<DebugCapabilities>;

  /**
   * Create debug session
   */
  createSession(processInstanceId: ID): AsyncResult<IDebugSession>;

  /**
   * Attach to existing process
   */
  attach(processInstanceId: ID): AsyncResult<IDebugSession>;

  /**
   * Get capabilities
   */
  getCapabilities(): DebugCapabilities;

  /**
   * Set exception breakpoints
   */
  setExceptionBreakpoints(filters: ExceptionFilter[]): AsyncResult<void>;
}

/**
 * Debug configuration
 */
export interface DebugConfiguration {
  type: string;
  request: 'launch' | 'attach';
  name: string;
  processId?: ID;
  stopOnEntry?: boolean;
  trace?: boolean;
  [key: string]: unknown;
}

/**
 * Debug capabilities
 */
export interface DebugCapabilities {
  supportsStepInTargets?: boolean;
  supportsStepBack?: boolean;
  supportsRestartFrame?: boolean;
  supportsConditionalBreakpoints?: boolean;
  supportsHitConditionalBreakpoints?: boolean;
  supportsFunctionBreakpoints?: boolean;
  supportsDataBreakpoints?: boolean;
  supportsLogPoints?: boolean;
  supportsCompletionsRequest?: boolean;
  supportsExceptionOptions?: boolean;
  supportsValueFormattingOptions?: boolean;
  supportsExceptionInfoRequest?: boolean;
  supportsTerminateRequest?: boolean;
  supportsDelayedStackTraceLoading?: boolean;
  supportsLoadedSourcesRequest?: boolean;
  supportsBreakpointLocationsRequest?: boolean;
}

/**
 * Exception filter
 */
export interface ExceptionFilter {
  filter: string;
  label: string;
  default?: boolean;
  supportsCondition?: boolean;
  condition?: string;
}

/**
 * Debug console interface
 */
export interface IDebugConsole {
  /**
   * Log output
   */
  log(message: string, category?: OutputCategory): void;

  /**
   * Clear console
   */
  clear(): void;

  /**
   * Get output history
   */
  getHistory(): OutputMessage[];
}

/**
 * Output categories
 */
export enum OutputCategory {
  CONSOLE = 'console',
  STDOUT = 'stdout',
  STDERR = 'stderr',
  TELEMETRY = 'telemetry'
}

/**
 * Output message
 */
export interface OutputMessage {
  category: OutputCategory;
  output: string;
  timestamp: string;
  source?: string;
  line?: number;
  column?: number;
}