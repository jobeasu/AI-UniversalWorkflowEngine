import { IDebugSession, DebugState, DebugSessionState, DebugEvent, DebugEventType, DebugEventHandler } from '../../../types/src/debug';
import { ProcessState } from '../../../types/src/process';
import { AsyncResult, ID } from '../../../types/src/common';

export class DebugSession implements IDebugSession {
  readonly id: ID;
  readonly processInstanceId: ID;
  state: DebugState;
  private breakpoints: Set<string> = new Set();
  private eventHandlers: DebugEventHandler[] = [];

  constructor(id: ID, processInstanceId: ID) {
    this.id = id;
    this.processInstanceId = processInstanceId;
    this.state = DebugState.IDLE;
  }

  async start(): AsyncResult<void> {
    this.state = DebugState.RUNNING;
    return { success: true, value: undefined };
  }

  async stop(): AsyncResult<void> {
    this.state = DebugState.TERMINATED;
    return { success: true, value: undefined };
  }

  async continue(): AsyncResult<void> {
    this.state = DebugState.RUNNING;
    return { success: true, value: undefined };
  }

  async stepOver(): AsyncResult<void> {
    this.state = DebugState.STEPPING;
    return { success: true, value: undefined };
  }

  async stepInto(): AsyncResult<void> {
    this.state = DebugState.STEPPING;
    return { success: true, value: undefined };
  }

  async stepOut(): AsyncResult<void> {
    this.state = DebugState.STEPPING;
    return { success: true, value: undefined };
  }

  async pause(): AsyncResult<void> {
    this.state = DebugState.PAUSED;
    return { success: true, value: undefined };
  }

  addBreakpoint(id: string) {
    this.breakpoints.add(id);
  }

  removeBreakpoint(id: string) {
    this.breakpoints.delete(id);
  }

  getBreakpoints(): string[] {
    return Array.from(this.breakpoints);
  }

  hitBreakpoint(id: string) {
    if (this.breakpoints.has(id)) {
      this.state = DebugState.PAUSED;
      this.emitEvent({
        type: DebugEventType.BREAKPOINT_HIT,
        sessionId: this.id,
        timestamp: new Date().toISOString(),
        data: { breakpointId: id }
      });
    }
  }

  onEvent(handler: DebugEventHandler) {
    this.eventHandlers.push(handler);
    return { dispose: () => {
      this.eventHandlers = this.eventHandlers.filter(h => h !== handler);
    }};
  }

  private emitEvent(event: DebugEvent) {
    for (const handler of this.eventHandlers) {
      handler(event);
    }
  }

  getState(): DebugSessionState {
    return {
      sessionId: this.id,
      processInstanceId: this.processInstanceId,
      processState: ProcessState.READY,
      debugState: this.state,
      callStack: [],
      variables: [],
      breakpoints: this.getBreakpoints()
    };
  }
}