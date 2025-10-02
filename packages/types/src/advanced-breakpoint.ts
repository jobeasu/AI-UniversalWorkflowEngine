// Universal Workflow Engine - Advanced Breakpoint System
// 고급 브레이크포인트 시스템 타입 정의

export type BreakpointType = 'line' | 'conditional' | 'logpoint' | 'function' | 'exception' | 'data';

export type BreakpointState = 'enabled' | 'disabled' | 'pending' | 'verified' | 'invalid';

export interface BreakpointLocation {
  workflowId: string;
  processId?: string;
  stepId?: string;
  lineNumber?: number;
  functionName?: string;
}

export interface BreakpointCondition {
  expression: string;
  language: 'javascript' | 'expression';
  hitCount?: number;
  hitCondition?: 'equal' | 'greater' | 'multiple';
}

export interface LogpointConfiguration {
  message: string;
  interpolations: string[]; // 변수 보간을 위한 표현식들
  level: 'info' | 'warn' | 'error' | 'debug';
  includeCallStack?: boolean;
  includeVariables?: boolean;
}

export interface DataBreakpointConfiguration {
  variablePath: string;
  accessType: 'read' | 'write' | 'readwrite';
  oldValue?: any;
  newValue?: any;
}

export interface ExceptionBreakpointConfiguration {
  exceptionTypes: string[];
  caught: boolean;
  uncaught: boolean;
}

export interface AdvancedBreakpoint {
  id: string;
  type: BreakpointType;
  location: BreakpointLocation;
  state: BreakpointState;
  enabled: boolean;
  
  // 조건부 브레이크포인트
  condition?: BreakpointCondition;
  
  // 로그포인트
  logpoint?: LogpointConfiguration;
  
  // 데이터 브레이크포인트
  dataBreakpoint?: DataBreakpointConfiguration;
  
  // 예외 브레이크포인트
  exceptionBreakpoint?: ExceptionBreakpointConfiguration;
  
  // 메타데이터
  createdAt: Date;
  updatedAt: Date;
  hitCount: number;
  lastHit?: Date;
  
  // 사용자 정의
  name?: string;
  description?: string;
  tags?: string[];
}

export interface BreakpointHitInfo {
  breakpointId: string;
  timestamp: Date;
  location: BreakpointLocation;
  executionContext: ExecutionContext;
  callStack: CallStackFrame[];
  variables: VariableScope[];
  hitCount: number;
  
  // 로그포인트의 경우 로그 메시지
  logMessage?: string;
  
  // 조건 평가 결과
  conditionResult?: {
    expression: string;
    result: boolean;
    evaluationTime: number;
    error?: string;
  };
}

export interface ExecutionContext {
  workflowId: string;
  processInstanceId: string;
  stepId: string;
  stepName: string;
  stepType: string;
  executionTime: number;
  state: any;
  input?: any;
  output?: any;
}

export interface CallStackFrame {
  id: string;
  name: string;
  location: BreakpointLocation;
  variables: Record<string, any>;
  source?: string;
}

export interface VariableScope {
  name: string;
  type: 'local' | 'global' | 'parameter' | 'return';
  variables: Variable[];
}

export interface Variable {
  name: string;
  value: any;
  type: string;
  writable: boolean;
  expandable: boolean;
  children?: Variable[];
}

export interface BreakpointEvent {
  type: 'hit' | 'added' | 'removed' | 'changed' | 'verified' | 'error';
  breakpoint: AdvancedBreakpoint;
  hitInfo?: BreakpointHitInfo;
  error?: string;
}

export interface BreakpointManagerConfig {
  maxBreakpoints: number;
  enableConditionalBreakpoints: boolean;
  enableLogpoints: boolean;
  enableDataBreakpoints: boolean;
  enableExceptionBreakpoints: boolean;
  conditionTimeout: number; // ms
  logpointTimeout: number; // ms
}