// Universal Workflow Engine - Advanced Breakpoint Manager
// 고급 브레이크포인트 관리 시스템

import { EventEmitter } from 'events';
import {
  AdvancedBreakpoint,
  BreakpointType,
  BreakpointLocation,
  BreakpointCondition,
  LogpointConfiguration,
  DataBreakpointConfiguration,
  ExceptionBreakpointConfiguration,
  BreakpointHitInfo,
  ExecutionContext,
  CallStackFrame,
  VariableScope,
  BreakpointEvent,
  BreakpointManagerConfig,
  BreakpointState
} from '../../../types/src/advanced-breakpoint';

// 간단한 로거 클래스
class SimpleLogger {
  constructor(private name: string) {}
  
  info(message: string, ...args: any[]): void {
    console.log(`[${this.name}] INFO: ${message}`, ...args);
  }
  
  error(message: string, ...args: any[]): void {
    console.error(`[${this.name}] ERROR: ${message}`, ...args);
  }
  
  warn(message: string, ...args: any[]): void {
    console.warn(`[${this.name}] WARN: ${message}`, ...args);
  }
  
  debug(message: string, ...args: any[]): void {
    console.debug(`[${this.name}] DEBUG: ${message}`, ...args);
  }
}

/**
 * 조건 평가기 - JavaScript 표현식을 안전하게 평가
 */
class ConditionEvaluator {
  private readonly logger = new SimpleLogger('ConditionEvaluator');

  /**
   * 조건 표현식 평가
   */
  async evaluateCondition(
    expression: string,
    context: ExecutionContext,
    variables: VariableScope[],
    timeout: number = 5000
  ): Promise<{ result: boolean; evaluationTime: number; error?: string }> {
    const startTime = Date.now();

    try {
      // 타임아웃 처리
      const result = await Promise.race([
        this.safeEvaluate(expression, context, variables),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Evaluation timeout')), timeout)
        )
      ]);

      const evaluationTime = Date.now() - startTime;
      return { result: Boolean(result), evaluationTime };

    } catch (error) {
      const evaluationTime = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Condition evaluation failed: ${errorMessage}`, { expression });
      return { result: false, evaluationTime, error: errorMessage };
    }
  }

  /**
   * 안전한 표현식 평가
   */
  private async safeEvaluate(
    expression: string,
    context: ExecutionContext,
    variables: VariableScope[]
  ): Promise<any> {
    // 변수 컨텍스트 구성
    const evalContext: Record<string, any> = {
      // 실행 컨텍스트
      workflowId: context.workflowId,
      processInstanceId: context.processInstanceId,
      stepId: context.stepId,
      stepName: context.stepName,
      stepType: context.stepType,
      executionTime: context.executionTime,
      state: context.state,
      input: context.input,
      output: context.output,
    };

    // 변수 스코프에서 변수들 추가
    variables.forEach(scope => {
      scope.variables.forEach((variable: any) => {
        evalContext[variable.name] = variable.value;
      });
    });

    // 안전한 함수들만 허용
    const allowedFunctions = {
      Math,
      Date,
      JSON,
      String,
      Number,
      Boolean,
      Array,
      Object,
      RegExp,
      isNaN,
      isFinite,
      parseInt,
      parseFloat,
      console: { log: console.log, warn: console.warn, error: console.error }
    };

    // Function 생성자를 사용한 안전한 평가
    const func = new Function(
      ...Object.keys(allowedFunctions),
      ...Object.keys(evalContext),
      `"use strict"; return (${expression});`
    );

    return func(
      ...Object.values(allowedFunctions),
      ...Object.values(evalContext)
    );
  }
}

/**
 * 로그포인트 처리기
 */
class LogpointProcessor {
  private readonly logger = new SimpleLogger('LogpointProcessor');

  /**
   * 로그포인트 메시지 생성
   */
  async processLogpoint(
    logpoint: LogpointConfiguration,
    context: ExecutionContext,
    variables: VariableScope[],
    callStack: CallStackFrame[],
    timeout: number = 5000
  ): Promise<string> {
    try {
      let message = logpoint.message;

      // 변수 보간 처리
      for (const interpolation of logpoint.interpolations) {
        const value = await this.evaluateInterpolation(interpolation, context, variables, timeout);
        message = message.replace(`{${interpolation}}`, String(value));
      }

      // 추가 정보 포함
      const additionalInfo: string[] = [];

      if (logpoint.includeCallStack && callStack.length > 0) {
        additionalInfo.push(`CallStack: ${callStack.map(f => f.name).join(' → ')}`);
      }

      if (logpoint.includeVariables) {
        const variableInfo = variables
          .flatMap(scope => scope.variables)
          .map(v => `${v.name}=${JSON.stringify(v.value)}`)
          .join(', ');
        additionalInfo.push(`Variables: {${variableInfo}}`);
      }

      if (additionalInfo.length > 0) {
        message += ` [${additionalInfo.join(', ')}]`;
      }

      return message;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Logpoint processing failed: ${errorMessage}`);
      return `[Logpoint Error: ${errorMessage}]`;
    }
  }

  /**
   * 보간 표현식 평가
   */
  private async evaluateInterpolation(
    expression: string,
    context: ExecutionContext,
    variables: VariableScope[],
    timeout: number
  ): Promise<any> {
    const evaluator = new ConditionEvaluator();
    const result = await evaluator.evaluateCondition(expression, context, variables, timeout);
    
    if (result.error) {
      return `[Error: ${result.error}]`;
    }
    
    return result.result;
  }
}

/**
 * 고급 브레이크포인트 매니저
 */
export class AdvancedBreakpointManager extends EventEmitter {
  private readonly logger = new SimpleLogger('AdvancedBreakpointManager');
  private readonly config: BreakpointManagerConfig;
  private readonly breakpoints: Map<string, AdvancedBreakpoint> = new Map();
  private readonly conditionEvaluator = new ConditionEvaluator();
  private readonly logpointProcessor = new LogpointProcessor();

  // 인덱스들
  private locationIndex: Map<string, Set<string>> = new Map(); // location -> breakpoint IDs
  private typeIndex: Map<BreakpointType, Set<string>> = new Map(); // type -> breakpoint IDs

  constructor(config: Partial<BreakpointManagerConfig> = {}) {
    super();
    
    this.config = {
      maxBreakpoints: 1000,
      enableConditionalBreakpoints: true,
      enableLogpoints: true,
      enableDataBreakpoints: true,
      enableExceptionBreakpoints: true,
      conditionTimeout: 5000,
      logpointTimeout: 3000,
      ...config
    };

    this.logger.info('Advanced Breakpoint Manager initialized', this.config);
  }

  /**
   * 브레이크포인트 추가
   */
  async addBreakpoint(
    type: BreakpointType,
    location: BreakpointLocation,
    options: {
      condition?: BreakpointCondition;
      logpoint?: LogpointConfiguration;
      dataBreakpoint?: DataBreakpointConfiguration;
      exceptionBreakpoint?: ExceptionBreakpointConfiguration;
      name?: string;
      description?: string;
      tags?: string[];
    } = {}
  ): Promise<AdvancedBreakpoint> {
    // 최대 브레이크포인트 수 확인
    if (this.breakpoints.size >= this.config.maxBreakpoints) {
      throw new Error(`Maximum number of breakpoints (${this.config.maxBreakpoints}) exceeded`);
    }

    // 기능 지원 확인
    this.validateFeatureSupport(type, options);

    const breakpoint: AdvancedBreakpoint = {
      id: this.generateBreakpointId(),
      type,
      location,
      state: 'pending',
      enabled: true,
      condition: options.condition,
      logpoint: options.logpoint,
      dataBreakpoint: options.dataBreakpoint,
      exceptionBreakpoint: options.exceptionBreakpoint,
      createdAt: new Date(),
      updatedAt: new Date(),
      hitCount: 0,
      name: options.name,
      description: options.description,
      tags: options.tags || []
    };

    // 브레이크포인트 검증
    const validationResult = await this.validateBreakpoint(breakpoint);
    breakpoint.state = validationResult.valid ? 'verified' : 'invalid';

    // 저장 및 인덱싱
    this.breakpoints.set(breakpoint.id, breakpoint);
    this.indexBreakpoint(breakpoint);

    this.logger.info(`Breakpoint added: ${breakpoint.id} (${type}) at ${this.locationToString(location)}`);
    
    // 이벤트 발생
    this.emit('breakpointAdded', {
      type: 'added',
      breakpoint
    } as BreakpointEvent);

    return breakpoint;
  }

  /**
   * 브레이크포인트 제거
   */
  removeBreakpoint(breakpointId: string): boolean {
    const breakpoint = this.breakpoints.get(breakpointId);
    if (!breakpoint) {
      return false;
    }

    this.breakpoints.delete(breakpointId);
    this.unindexBreakpoint(breakpoint);

    this.logger.info(`Breakpoint removed: ${breakpointId}`);
    
    // 이벤트 발생
    this.emit('breakpointRemoved', {
      type: 'removed',
      breakpoint
    } as BreakpointEvent);

    return true;
  }

  /**
   * 브레이크포인트 업데이트
   */
  async updateBreakpoint(
    breakpointId: string,
    updates: Partial<Pick<AdvancedBreakpoint, 'enabled' | 'condition' | 'logpoint' | 'name' | 'description' | 'tags'>>
  ): Promise<AdvancedBreakpoint | null> {
    const breakpoint = this.breakpoints.get(breakpointId);
    if (!breakpoint) {
      return null;
    }

    // 기존 인덱스에서 제거
    this.unindexBreakpoint(breakpoint);

    // 업데이트 적용
    Object.assign(breakpoint, updates, { updatedAt: new Date() });

    // 재검증
    if (updates.condition || updates.logpoint) {
      const validationResult = await this.validateBreakpoint(breakpoint);
      breakpoint.state = validationResult.valid ? 'verified' : 'invalid';
    }

    // 재인덱싱
    this.indexBreakpoint(breakpoint);

    this.logger.info(`Breakpoint updated: ${breakpointId}`);
    
    // 이벤트 발생
    this.emit('breakpointChanged', {
      type: 'changed',
      breakpoint
    } as BreakpointEvent);

    return breakpoint;
  }

  /**
   * 브레이크포인트 조회
   */
  getBreakpoint(breakpointId: string): AdvancedBreakpoint | undefined {
    return this.breakpoints.get(breakpointId);
  }

  /**
   * 모든 브레이크포인트 조회
   */
  getAllBreakpoints(): AdvancedBreakpoint[] {
    return Array.from(this.breakpoints.values());
  }

  /**
   * 위치별 브레이크포인트 조회
   */
  getBreakpointsByLocation(location: BreakpointLocation): AdvancedBreakpoint[] {
    const locationKey = this.locationToString(location);
    const breakpointIds = this.locationIndex.get(locationKey) || new Set();
    
    return Array.from(breakpointIds)
      .map(id => this.breakpoints.get(id))
      .filter((bp): bp is AdvancedBreakpoint => bp !== undefined);
  }

  /**
   * 타입별 브레이크포인트 조회
   */
  getBreakpointsByType(type: BreakpointType): AdvancedBreakpoint[] {
    const breakpointIds = this.typeIndex.get(type) || new Set();
    
    return Array.from(breakpointIds)
      .map(id => this.breakpoints.get(id))
      .filter((bp): bp is AdvancedBreakpoint => bp !== undefined);
  }

  /**
   * 브레이크포인트 히트 처리
   */
  async handleBreakpointHit(
    location: BreakpointLocation,
    context: ExecutionContext,
    callStack: CallStackFrame[],
    variables: VariableScope[]
  ): Promise<BreakpointHitInfo[]> {
    const applicableBreakpoints = this.getBreakpointsByLocation(location)
      .filter(bp => bp.enabled && bp.state === 'verified');

    const hitInfos: BreakpointHitInfo[] = [];

    for (const breakpoint of applicableBreakpoints) {
      try {
        const hitInfo = await this.processBreakpointHit(breakpoint, context, callStack, variables);
        if (hitInfo) {
          hitInfos.push(hitInfo);
          
          // 이벤트 발생
          this.emit('breakpointHit', {
            type: 'hit',
            breakpoint,
            hitInfo
          } as BreakpointEvent);
        }
      } catch (error) {
        this.logger.error(`Error processing breakpoint hit: ${breakpoint.id}`, error);
        
        // 에러 이벤트 발생
        this.emit('breakpointError', {
          type: 'error',
          breakpoint,
          error: error instanceof Error ? error.message : String(error)
        } as BreakpointEvent);
      }
    }

    return hitInfos;
  }

  /**
   * 개별 브레이크포인트 히트 처리
   */
  private async processBreakpointHit(
    breakpoint: AdvancedBreakpoint,
    context: ExecutionContext,
    callStack: CallStackFrame[],
    variables: VariableScope[]
  ): Promise<BreakpointHitInfo | null> {
    const timestamp = new Date();

    // 조건부 브레이크포인트 처리
    if (breakpoint.condition) {
      const conditionResult = await this.conditionEvaluator.evaluateCondition(
        breakpoint.condition.expression,
        context,
        variables,
        this.config.conditionTimeout
      );

      // 히트 카운트 조건 확인
      const hitCountMet = this.checkHitCountCondition(breakpoint, breakpoint.condition);

      if (!conditionResult.result || !hitCountMet) {
        // 조건이 맞지 않으면 히트하지 않음
        return null;
      }

      // 히트 정보 생성 시 조건 결과 포함
      const hitInfo: BreakpointHitInfo = {
        breakpointId: breakpoint.id,
        timestamp,
        location: breakpoint.location,
        executionContext: context,
        callStack,
        variables,
        hitCount: ++breakpoint.hitCount,
        conditionResult: {
          expression: breakpoint.condition.expression,
          ...conditionResult
        }
      };

      breakpoint.lastHit = timestamp;
      return hitInfo;
    }

    // 로그포인트 처리
    if (breakpoint.logpoint) {
      const logMessage = await this.logpointProcessor.processLogpoint(
        breakpoint.logpoint,
        context,
        variables,
        callStack,
        this.config.logpointTimeout
      );

      // 로그 출력
      this.outputLogpointMessage(breakpoint.logpoint, logMessage);

      const hitInfo: BreakpointHitInfo = {
        breakpointId: breakpoint.id,
        timestamp,
        location: breakpoint.location,
        executionContext: context,
        callStack,
        variables,
        hitCount: ++breakpoint.hitCount,
        logMessage
      };

      breakpoint.lastHit = timestamp;
      return hitInfo;
    }

    // 일반 브레이크포인트
    const hitInfo: BreakpointHitInfo = {
      breakpointId: breakpoint.id,
      timestamp,
      location: breakpoint.location,
      executionContext: context,
      callStack,
      variables,
      hitCount: ++breakpoint.hitCount
    };

    breakpoint.lastHit = timestamp;
    return hitInfo;
  }

  /**
   * 히트 카운트 조건 확인
   */
  private checkHitCountCondition(breakpoint: AdvancedBreakpoint, condition: BreakpointCondition): boolean {
    if (!condition.hitCount || !condition.hitCondition) {
      return true;
    }

    const currentHitCount = breakpoint.hitCount + 1; // 이번 히트 포함

    switch (condition.hitCondition) {
      case 'equal':
        return currentHitCount === condition.hitCount;
      case 'greater':
        return currentHitCount >= condition.hitCount;
      case 'multiple':
        return currentHitCount % condition.hitCount === 0;
      default:
        return true;
    }
  }

  /**
   * 로그포인트 메시지 출력
   */
  private outputLogpointMessage(logpoint: LogpointConfiguration, message: string): void {
    switch (logpoint.level) {
      case 'info':
        console.info(`[LOGPOINT] ${message}`);
        break;
      case 'warn':
        console.warn(`[LOGPOINT] ${message}`);
        break;
      case 'error':
        console.error(`[LOGPOINT] ${message}`);
        break;
      case 'debug':
        console.debug(`[LOGPOINT] ${message}`);
        break;
    }
  }

  /**
   * 기능 지원 확인
   */
  private validateFeatureSupport(type: BreakpointType, options: any): void {
    if (type === 'conditional' && !this.config.enableConditionalBreakpoints) {
      throw new Error('Conditional breakpoints are not enabled');
    }
    if (type === 'logpoint' && !this.config.enableLogpoints) {
      throw new Error('Logpoints are not enabled');
    }
    if (type === 'data' && !this.config.enableDataBreakpoints) {
      throw new Error('Data breakpoints are not enabled');
    }
    if (type === 'exception' && !this.config.enableExceptionBreakpoints) {
      throw new Error('Exception breakpoints are not enabled');
    }
    
    // options 사용 (컴파일러 경고 방지)
    void options;
  }

  /**
   * 브레이크포인트 검증
   */
  private async validateBreakpoint(breakpoint: AdvancedBreakpoint): Promise<{ valid: boolean; error?: string }> {
    try {
      // 위치 검증
      if (!breakpoint.location.workflowId) {
        return { valid: false, error: 'Workflow ID is required' };
      }

      // 조건 검증
      if (breakpoint.condition) {
        if (!breakpoint.condition.expression.trim()) {
          return { valid: false, error: 'Condition expression cannot be empty' };
        }
      }

      // 로그포인트 검증
      if (breakpoint.logpoint) {
        if (!breakpoint.logpoint.message.trim()) {
          return { valid: false, error: 'Logpoint message cannot be empty' };
        }
      }

      return { valid: true };
      
    } catch (error) {
      return { 
        valid: false, 
        error: error instanceof Error ? error.message : 'Unknown validation error' 
      };
    }
  }

  /**
   * 브레이크포인트 인덱싱
   */
  private indexBreakpoint(breakpoint: AdvancedBreakpoint): void {
    // 위치 인덱스
    const locationKey = this.locationToString(breakpoint.location);
    if (!this.locationIndex.has(locationKey)) {
      this.locationIndex.set(locationKey, new Set());
    }
    this.locationIndex.get(locationKey)!.add(breakpoint.id);

    // 타입 인덱스
    if (!this.typeIndex.has(breakpoint.type)) {
      this.typeIndex.set(breakpoint.type, new Set());
    }
    this.typeIndex.get(breakpoint.type)!.add(breakpoint.id);
  }

  /**
   * 브레이크포인트 인덱스 해제
   */
  private unindexBreakpoint(breakpoint: AdvancedBreakpoint): void {
    // 위치 인덱스에서 제거
    const locationKey = this.locationToString(breakpoint.location);
    const locationSet = this.locationIndex.get(locationKey);
    if (locationSet) {
      locationSet.delete(breakpoint.id);
      if (locationSet.size === 0) {
        this.locationIndex.delete(locationKey);
      }
    }

    // 타입 인덱스에서 제거
    const typeSet = this.typeIndex.get(breakpoint.type);
    if (typeSet) {
      typeSet.delete(breakpoint.id);
      if (typeSet.size === 0) {
        this.typeIndex.delete(breakpoint.type);
      }
    }
  }

  /**
   * 위치를 문자열로 변환
   */
  private locationToString(location: BreakpointLocation): string {
    const parts = [location.workflowId];
    
    if (location.processId) parts.push(location.processId);
    if (location.stepId) parts.push(location.stepId);
    if (location.lineNumber) parts.push(location.lineNumber.toString());
    if (location.functionName) parts.push(location.functionName);
    
    return parts.join(':');
  }

  /**
   * 브레이크포인트 ID 생성
   */
  private generateBreakpointId(): string {
    return `bp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 통계 정보 조회
   */
  getStatistics(): {
    total: number;
    byType: Record<BreakpointType, number>;
    byState: Record<BreakpointState, number>;
    enabled: number;
    disabled: number;
  } {
    const stats = {
      total: this.breakpoints.size,
      byType: {} as Record<BreakpointType, number>,
      byState: {} as Record<BreakpointState, number>,
      enabled: 0,
      disabled: 0
    };

    for (const breakpoint of this.breakpoints.values()) {
      // 타입별 통계
      stats.byType[breakpoint.type] = (stats.byType[breakpoint.type] || 0) + 1;
      
      // 상태별 통계
      stats.byState[breakpoint.state] = (stats.byState[breakpoint.state] || 0) + 1;
      
      // 활성화 상태
      if (breakpoint.enabled) {
        stats.enabled++;
      } else {
        stats.disabled++;
      }
    }

    return stats;
  }

  /**
   * 모든 브레이크포인트 제거
   */
  clearAllBreakpoints(): number {
    const count = this.breakpoints.size;
    
    this.breakpoints.clear();
    this.locationIndex.clear();
    this.typeIndex.clear();

    this.logger.info(`All breakpoints cleared: ${count} breakpoints removed`);
    
    return count;
  }
}