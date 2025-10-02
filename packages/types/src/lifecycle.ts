/**
 * @fileoverview Component lifecycle type definitions
 * @module @universal-workflow-engine/types/lifecycle
 */

import { ID, AsyncResult } from './common';
import { IComponent } from './component';

/**
 * Component lifecycle states
 */
export enum LifecycleState {
  CREATED = 'created',
  INITIALIZING = 'initializing',
  INITIALIZED = 'initialized',
  STARTING = 'starting',
  STARTED = 'started',
  RUNNING = 'running',
  PAUSING = 'pausing',
  PAUSED = 'paused',
  RESUMING = 'resuming',
  STOPPING = 'stopping',
  STOPPED = 'stopped',
  DISPOSING = 'disposing',
  DISPOSED = 'disposed',
  ERROR = 'error'
}

/**
 * Lifecycle manager interface
 */
export interface ILifecycleManager {
  /**
   * Initialize component
   */
  initialize(component: IComponent): AsyncResult<void>;

  /**
   * Start component
   */
  start(componentId: ID): AsyncResult<void>;

  /**
   * Stop component
   */
  stop(componentId: ID): AsyncResult<void>;

  /**
   * Pause component
   */
  pause(componentId: ID): AsyncResult<void>;

  /**
   * Resume component
   */
  resume(componentId: ID): AsyncResult<void>;

  /**
   * Dispose component
   */
  dispose(componentId: ID): AsyncResult<void>;

  /**
   * Get component state
   */
  getState(componentId: ID): LifecycleState;

  /**
   * Register lifecycle hooks
   */
  registerHooks(componentId: ID, hooks: LifecycleHooks): void;

  /**
   * Check if transition is allowed
   */
  canTransition(componentId: ID, targetState: LifecycleState): boolean;
}

/**
 * Lifecycle hooks
 */
export interface LifecycleHooks {
  beforeInitialize?: () => AsyncResult<void>;
  afterInitialize?: () => AsyncResult<void>;
  beforeStart?: () => AsyncResult<void>;
  afterStart?: () => AsyncResult<void>;
  beforeStop?: () => AsyncResult<void>;
  afterStop?: () => AsyncResult<void>;
  beforePause?: () => AsyncResult<void>;
  afterPause?: () => AsyncResult<void>;
  beforeResume?: () => AsyncResult<void>;
  afterResume?: () => AsyncResult<void>;
  beforeDispose?: () => AsyncResult<void>;
  afterDispose?: () => AsyncResult<void>;
  onError?: (error: Error) => AsyncResult<void>;
}

/**
 * Lifecycle event
 */
export interface LifecycleEvent {
  componentId: ID;
  previousState: LifecycleState;
  currentState: LifecycleState;
  timestamp: string;
  error?: Error;
}

/**
 * Lifecycle transition
 */
export interface LifecycleTransition {
  from: LifecycleState;
  to: LifecycleState;
  trigger: LifecycleTrigger;
  condition?: () => boolean;
  action?: () => AsyncResult<void>;
}

/**
 * Lifecycle triggers
 */
export enum LifecycleTrigger {
  INITIALIZE = 'initialize',
  START = 'start',
  STOP = 'stop',
  PAUSE = 'pause',
  RESUME = 'resume',
  DISPOSE = 'dispose',
  ERROR = 'error',
  RECOVER = 'recover'
}

/**
 * State machine configuration
 */
export interface StateMachineConfig {
  initialState: LifecycleState;
  transitions: LifecycleTransition[];
  guards?: StateGuard[];
  actions?: StateAction[];
}

/**
 * State guard
 */
export interface StateGuard {
  state: LifecycleState;
  condition: () => boolean;
  message?: string;
}

/**
 * State action
 */
export interface StateAction {
  state: LifecycleState;
  action: () => AsyncResult<void>;
  onError?: (error: Error) => void;
}

/**
 * Lifecycle policy
 */
export interface LifecyclePolicy {
  autoStart?: boolean;
  autoDispose?: boolean;
  restartOnError?: boolean;
  maxRestartAttempts?: number;
  restartDelay?: number;
  timeouts?: LifecycleTimeouts;
}

/**
 * Lifecycle timeouts
 */
export interface LifecycleTimeouts {
  initialize?: number;
  start?: number;
  stop?: number;
  pause?: number;
  resume?: number;
  dispose?: number;
}