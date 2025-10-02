/**
 * index.ts
 * Advanced Debugging System - Main Entry Point
 */

export { DebugOrchestrator } from './DebugOrchestrator';
export { DebugSessionManager } from './DebugSessionManager';
export { BreakpointController } from './BreakpointController';
export { WatchManager } from './WatchManager';
export { RealTimeController } from './realtime/RealTimeController';
export { VisualDebugger } from './visualization/VisualDebugger';
export { Logger } from './utils/SimpleLogger';

// Types exports
export type {
    DebugConfiguration,
    DebugContext,
    DebugStatus
} from './DebugOrchestrator';

export type {
    DebugSession,
    SessionStatistics
} from './DebugSessionManager';

export type {
    Breakpoint,
    BreakpointStatistics
} from './BreakpointController';

export type {
    WatchVariable,
    WatchStatistics
} from './WatchManager';