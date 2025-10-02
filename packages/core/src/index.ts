/**
 * @fileoverview Core workflow engine exports
 * @module @universal-workflow-engine/core
 */

// Core engine exports
export * from './engine/ExecutionContext';
export * from './engine/WorkflowEngine';
export * from './engine/ProcessEngine';

// Execution exports
export * from './execution/ProcessExecutor';
export * from './execution/ActivityExecutor';
export * from './execution/GatewayHandler';

// Event management exports
export * from './event/EventManager';

// Data management exports
export * from './data/DataStore';
export * from './data/VariableManager';

// Error handling exports
export * from './error/ErrorHandler';

// Utility exports
export * from './utils/IdGenerator';
export * from './utils/Logger';

// Component system exports (Phase 3)
export * from './component';

// Platform abstractions
export * from './platform/PlatformAbstraction';

// Configuration management
export * from './config/ConfigurationManager';

// Session management
export * from './session/SessionManager';

// State management
export * from './state/StateManager';

// Production exports (Phase 4-6)  
export * from './production/PerformanceProfiler';
export * from './production/DeploymentManager';
export * from './production/SystemHealthMonitor';
export * from './production/WorkflowOptimizationEngine';

// Component system exports
export * from './component/ComponentRegistry';
export * from './platform/PlatformAdapter';