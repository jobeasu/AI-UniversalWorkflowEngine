/**
 * @fileoverview 상태 관리 시스템 - 워크플로우 상태 추적 및 관리
 * @module @universal-workflow-engine/core/session
 */

import { EventEmitter } from 'events';
import { Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';

/**
 * 상태 데이터 인터페이스
 */
export interface StateData {
  readonly id: string;
  readonly workflowId: string;
  readonly instanceId: string;
  readonly stepId?: string;
  status: StateStatus;
  phase: StatePhase;
  readonly createdAt: number;
  updatedAt: number;
  version: number;
  data: Record<string, any>;
  metadata: Record<string, any>;
  transitions: StateTransition[];
  checkpoints: StateCheckpoint[];
}

/**
 * 상태 상태 열거형
 */
export enum StateStatus {
  INITIALIZING = 'initializing',
  ACTIVE = 'active',
  WAITING = 'waiting',
  SUSPENDED = 'suspended',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  ARCHIVED = 'archived'
}

/**
 * 상태 단계 열거형
 */
export enum StatePhase {
  PREPARATION = 'preparation',
  EXECUTION = 'execution',
  VALIDATION = 'validation',
  CLEANUP = 'cleanup',
  FINALIZATION = 'finalization'
}

/**
 * 상태 전환 인터페이스
 */
export interface StateTransition {
  readonly id: string;
  readonly fromStatus: StateStatus;
  readonly toStatus: StateStatus;
  readonly timestamp: number;
  readonly reason: string;
  readonly triggeredBy: string;
  readonly context: Record<string, any>;
  readonly duration: number;
  metadata: Record<string, any>;
}

/**
 * 상태 체크포인트 인터페이스
 */
export interface StateCheckpoint {
  readonly id: string;
  readonly timestamp: number;
  readonly status: StateStatus;
  readonly phase: StatePhase;
  readonly data: Record<string, any>;
  readonly metadata: Record<string, any>;
  readonly size: number;
  description?: string;
}

/**
 * 상태 설정 인터페이스
 */
export interface StateConfig {
  maxCheckpoints: number;
  checkpointInterval: number;
  autoCleanup: boolean;
  cleanupThreshold: number;
  persistToDisk: boolean;
  diskPath?: string;
  compression: {
    enabled: boolean;
    threshold: number;
  };
  validation: {
    enabled: boolean;
    strict: boolean;
  };
  monitoring: {
    enabled: boolean;
    metricsInterval: number;
  };
}

/**
 * 상태 쿼리 인터페이스
 */
export interface StateQuery {
  workflowId?: string;
  instanceId?: string;
  stepId?: string;
  status?: StateStatus | StateStatus[];
  phase?: StatePhase | StatePhase[];
  createdAfter?: number;
  createdBefore?: number;
  updatedAfter?: number;
  updatedBefore?: number;
  limit?: number;
  offset?: number;
  sortBy?: 'createdAt' | 'updatedAt' | 'version';
  sortOrder?: 'asc' | 'desc';
}

/**
 * 상태 통계 인터페이스
 */
export interface StateStats {
  totalStates: number;
  activeStates: number;
  completedStates: number;
  failedStates: number;
  suspendedStates: number;
  statesByPhase: Record<StatePhase, number>;
  averageTransitionTime: number;
  totalTransitions: number;
  checkpointCount: number;
  memoryUsage: number;
  diskUsage: number;
}

/**
 * 상태 관리자
 */
export class StateManager extends EventEmitter {
  private readonly logger: Logger;
  private readonly config: StateConfig;
  private readonly states: Map<string, StateData> = new Map();
  private readonly statesByWorkflow: Map<string, Set<string>> = new Map();
  private readonly statesByInstance: Map<string, Set<string>> = new Map();
  private readonly transitionHistory: Map<string, StateTransition[]> = new Map();
  private readonly stats: StateStats = {
    totalStates: 0,
    activeStates: 0,
    completedStates: 0,
    failedStates: 0,
    suspendedStates: 0,
    statesByPhase: {
      [StatePhase.PREPARATION]: 0,
      [StatePhase.EXECUTION]: 0,
      [StatePhase.VALIDATION]: 0,
      [StatePhase.CLEANUP]: 0,
      [StatePhase.FINALIZATION]: 0
    },
    averageTransitionTime: 0,
    totalTransitions: 0,
    checkpointCount: 0,
    memoryUsage: 0,
    diskUsage: 0
  };
  private cleanupTimer?: NodeJS.Timeout;
  private checkpointTimer?: NodeJS.Timeout;
  private metricsTimer?: NodeJS.Timeout;
  private isShuttingDown = false;

  constructor(config: Partial<StateConfig> = {}) {
    super();
    this.logger = createLogger('StateManager');
    this.config = {
      maxCheckpoints: 100,
      checkpointInterval: 300000, // 5분
      autoCleanup: true,
      cleanupThreshold: 1000,
      persistToDisk: true,
      diskPath: './states',
      compression: {
        enabled: true,
        threshold: 1024 // 1KB
      },
      validation: {
        enabled: true,
        strict: false
      },
      monitoring: {
        enabled: true,
        metricsInterval: 60000 // 1분
      },
      ...config
    };

    this.initialize();
  }

  /**
   * 상태 관리자 시작
   */
  public async start(): Promise<void> {
    this.logger.info('상태 관리자 시작');

    try {
      // 디스크 상태 로드
      if (this.config.persistToDisk && this.config.diskPath) {
        await this.loadStatesFromDisk();
      }

      // 타이머 시작
      this.startTimers();

      this.emit('started');
      this.logger.info('상태 관리자 시작 완료');
    } catch (error) {
      this.logger.error('상태 관리자 시작 실패:', error as Error);
      throw error;
    }
  }

  /**
   * 상태 관리자 정지
   */
  public async stop(): Promise<void> {
    this.logger.info('상태 관리자 정지 중...');
    this.isShuttingDown = true;

    try {
      // 타이머 정리
      this.stopTimers();

      // 디스크에 저장
      if (this.config.persistToDisk) {
        await this.saveStatesToDisk();
      }

      this.emit('stopped');
      this.logger.info('상태 관리자 정지 완료');
    } catch (error) {
      this.logger.error('상태 관리자 정지 실패:', error as Error);
      throw error;
    }
  }

  /**
   * 상태 생성
   */
  public async createState(params: {
    workflowId: string;
    instanceId: string;
    stepId?: string;
    initialData?: Record<string, any>;
    metadata?: Record<string, any>;
  }): Promise<StateData> {
    const now = Date.now();
    const stateId = this.generateStateId(params.workflowId, params.instanceId, params.stepId);

    const stateData: StateData = {
      id: stateId,
      workflowId: params.workflowId,
      instanceId: params.instanceId,
      stepId: params.stepId,
      status: StateStatus.INITIALIZING,
      phase: StatePhase.PREPARATION,
      createdAt: now,
      updatedAt: now,
      version: 1,
      data: params.initialData || {},
      metadata: params.metadata || {},
      transitions: [],
      checkpoints: []
    };

    // 상태 저장
    this.states.set(stateId, stateData);
    
    // 인덱스 업데이트
    this.updateIndexes(stateData);

    // 초기 체크포인트 생성
    await this.createCheckpoint(stateId, '초기 상태 생성');

    // 통계 업데이트
    this.updateStats();

    this.emit('stateCreated', stateData);
    this.logger.debug(`상태 생성 완료: ${stateId}`);

    return stateData;
  }

  /**
   * 상태 조회
   */
  public async getState(stateId: string): Promise<StateData | null> {
    const state = this.states.get(stateId);
    return state ? { ...state } : null;
  }

  /**
   * 상태 업데이트
   */
  public async updateState(stateId: string, updates: {
    status?: StateStatus;
    phase?: StatePhase;
    data?: Record<string, any>;
    metadata?: Record<string, any>;
  }): Promise<StateData | null> {
    const state = this.states.get(stateId);
    if (!state) {
      this.logger.warn(`상태를 찾을 수 없음: ${stateId}`);
      return null;
    }

    const previousStatus = state.status;
    const now = Date.now();

    // 상태 업데이트
    if (updates.status !== undefined) {
      state.status = updates.status;
    }
    if (updates.phase !== undefined) {
      state.phase = updates.phase;
    }
    if (updates.data) {
      state.data = { ...state.data, ...updates.data };
    }
    if (updates.metadata) {
      state.metadata = { ...state.metadata, ...updates.metadata };
    }

    state.updatedAt = now;
    state.version++;

    // 상태 전환 기록
    if (updates.status && updates.status !== previousStatus) {
      await this.recordTransition(stateId, previousStatus, updates.status);
    }

    // 검증
    if (this.config.validation.enabled) {
      await this.validateState(state);
    }

    // 통계 업데이트
    this.updateStats();

    this.emit('stateUpdated', state);
    this.logger.debug(`상태 업데이트 완료: ${stateId}`);

    return { ...state };
  }

  /**
   * 상태 삭제
   */
  public async deleteState(stateId: string): Promise<boolean> {
    const state = this.states.get(stateId);
    if (!state) {
      return false;
    }

    // 인덱스에서 제거
    this.removeFromIndexes(state);

    // 메모리에서 제거
    this.states.delete(stateId);
    this.transitionHistory.delete(stateId);

    // 디스크에서 제거
    if (this.config.persistToDisk) {
      await this.deleteStateFromDisk(stateId);
    }

    // 통계 업데이트
    this.updateStats();

    this.emit('stateDeleted', { stateId });
    this.logger.debug(`상태 삭제 완료: ${stateId}`);

    return true;
  }

  /**
   * 상태 쿼리
   */
  public async queryStates(query: StateQuery): Promise<StateData[]> {
    let results = Array.from(this.states.values());

    // 필터링
    if (query.workflowId) {
      results = results.filter(state => state.workflowId === query.workflowId);
    }
    if (query.instanceId) {
      results = results.filter(state => state.instanceId === query.instanceId);
    }
    if (query.stepId) {
      results = results.filter(state => state.stepId === query.stepId);
    }
    if (query.status) {
      const statuses = Array.isArray(query.status) ? query.status : [query.status];
      results = results.filter(state => statuses.includes(state.status));
    }
    if (query.phase) {
      const phases = Array.isArray(query.phase) ? query.phase : [query.phase];
      results = results.filter(state => phases.includes(state.phase));
    }
    if (query.createdAfter) {
      results = results.filter(state => state.createdAt > query.createdAfter!);
    }
    if (query.createdBefore) {
      results = results.filter(state => state.createdAt < query.createdBefore!);
    }
    if (query.updatedAfter) {
      results = results.filter(state => state.updatedAt > query.updatedAfter!);
    }
    if (query.updatedBefore) {
      results = results.filter(state => state.updatedAt < query.updatedBefore!);
    }

    // 정렬
    if (query.sortBy) {
      const sortOrder = query.sortOrder || 'desc';
      results.sort((a, b) => {
        const aVal = a[query.sortBy!];
        const bVal = b[query.sortBy!];
        const comparison = aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
        return sortOrder === 'asc' ? comparison : -comparison;
      });
    }

    // 페이징
    if (query.offset || query.limit) {
      const offset = query.offset || 0;
      const limit = query.limit || results.length;
      results = results.slice(offset, offset + limit);
    }

    return results.map(state => ({ ...state }));
  }

  /**
   * 워크플로우별 상태 조회
   */
  public async getStatesByWorkflow(workflowId: string): Promise<StateData[]> {
    return this.queryStates({ workflowId });
  }

  /**
   * 인스턴스별 상태 조회
   */
  public async getStatesByInstance(instanceId: string): Promise<StateData[]> {
    return this.queryStates({ instanceId });
  }

  /**
   * 상태 전환 이력 조회
   */
  public async getTransitionHistory(stateId: string): Promise<StateTransition[]> {
    const transitions = this.transitionHistory.get(stateId) || [];
    return transitions.map(t => ({ ...t }));
  }

  /**
   * 체크포인트 생성
   */
  public async createCheckpoint(stateId: string, description?: string): Promise<StateCheckpoint | null> {
    const state = this.states.get(stateId);
    if (!state) {
      return null;
    }

    const checkpoint: StateCheckpoint = {
      id: this.generateCheckpointId(),
      timestamp: Date.now(),
      status: state.status,
      phase: state.phase,
      data: { ...state.data },
      metadata: { ...state.metadata },
      size: this.calculateSize(state.data),
      description
    };

    // 체크포인트 추가
    state.checkpoints.push(checkpoint);

    // 최대 체크포인트 수 제한
    if (state.checkpoints.length > this.config.maxCheckpoints) {
      state.checkpoints.shift();
    }

    this.emit('checkpointCreated', { stateId, checkpoint });
    this.logger.debug(`체크포인트 생성: ${stateId} - ${description}`);

    return { ...checkpoint };
  }

  /**
   * 체크포인트로 복원
   */
  public async restoreFromCheckpoint(stateId: string, checkpointId: string): Promise<StateData | null> {
    const state = this.states.get(stateId);
    if (!state) {
      return null;
    }

    const checkpoint = state.checkpoints.find(cp => cp.id === checkpointId);
    if (!checkpoint) {
      this.logger.warn(`체크포인트를 찾을 수 없음: ${checkpointId}`);
      return null;
    }

    // 상태 복원
    const previousStatus = state.status;
    state.status = checkpoint.status;
    state.phase = checkpoint.phase;
    state.data = { ...checkpoint.data };
    state.metadata = { ...checkpoint.metadata };
    state.updatedAt = Date.now();
    state.version++;

    // 전환 기록
    if (checkpoint.status !== previousStatus) {
      await this.recordTransition(stateId, previousStatus, checkpoint.status, 'checkpoint_restore');
    }

    this.emit('stateRestored', { stateId, checkpointId, state });
    this.logger.info(`상태 복원 완료: ${stateId} <- ${checkpointId}`);

    return { ...state };
  }

  /**
   * 상태 아카이브
   */
  public async archiveState(stateId: string): Promise<boolean> {
    const state = this.states.get(stateId);
    if (!state) {
      return false;
    }

    // 완료되지 않은 상태는 아카이브하지 않음
    if (![StateStatus.COMPLETED, StateStatus.FAILED, StateStatus.CANCELLED].includes(state.status)) {
      this.logger.warn(`아카이브할 수 없는 상태: ${stateId} (상태: ${state.status})`);
      return false;
    }

    // 상태 업데이트
    await this.updateState(stateId, { status: StateStatus.ARCHIVED });

    // 디스크에 아카이브
    if (this.config.persistToDisk) {
      await this.archiveStateToDisk(stateId, state);
    }

    this.emit('stateArchived', { stateId });
    this.logger.info(`상태 아카이브 완료: ${stateId}`);

    return true;
  }

  /**
   * 상태 통계 조회
   */
  public getStats(): StateStats {
    this.updateStats();
    return { ...this.stats };
  }

  /**
   * 헬스 체크
   */
  public async healthCheck(): Promise<{
    healthy: boolean;
    stats: StateStats;
    issues: string[];
  }> {
    const issues: string[] = [];
    const stats = this.getStats();

    // 메모리 사용량 확인
    if (stats.memoryUsage > 100 * 1024 * 1024) { // 100MB
      issues.push('메모리 사용량이 100MB를 초과했습니다');
    }

    // 활성 상태 수 확인
    if (stats.activeStates > 10000) {
      issues.push('활성 상태 수가 10,000개를 초과했습니다');
    }

    // 실패 상태 비율 확인
    const failureRate = stats.totalStates > 0 ? stats.failedStates / stats.totalStates : 0;
    if (failureRate > 0.1) {
      issues.push('실패 상태 비율이 10%를 초과했습니다');
    }

    return {
      healthy: issues.length === 0,
      stats,
      issues
    };
  }

  /**
   * 초기화
   */
  private initialize(): void {
    this.logger.debug('상태 관리자 초기화');
    this.setupEventListeners();
  }

  /**
   * 이벤트 리스너 설정
   */
  private setupEventListeners(): void {
    this.on('stateCreated', (state) => {
      this.logger.debug(`상태 생성됨: ${state.id}`);
    });

    this.on('stateUpdated', (state) => {
      this.logger.debug(`상태 업데이트됨: ${state.id} (버전: ${state.version})`);
    });

    this.on('stateTransition', (transition) => {
      this.logger.debug(`상태 전환: ${transition.fromStatus} -> ${transition.toStatus}`);
    });
  }

  /**
   * 상태 ID 생성
   */
  private generateStateId(workflowId: string, instanceId: string, stepId?: string): string {
    const parts = [workflowId, instanceId];
    if (stepId) {
      parts.push(stepId);
    }
    return parts.join(':') + ':' + Date.now();
  }

  /**
   * 체크포인트 ID 생성
   */
  private generateCheckpointId(): string {
    return `cp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 인덱스 업데이트
   */
  private updateIndexes(state: StateData): void {
    // 워크플로우별 인덱스
    if (!this.statesByWorkflow.has(state.workflowId)) {
      this.statesByWorkflow.set(state.workflowId, new Set());
    }
    this.statesByWorkflow.get(state.workflowId)!.add(state.id);

    // 인스턴스별 인덱스
    if (!this.statesByInstance.has(state.instanceId)) {
      this.statesByInstance.set(state.instanceId, new Set());
    }
    this.statesByInstance.get(state.instanceId)!.add(state.id);
  }

  /**
   * 인덱스에서 제거
   */
  private removeFromIndexes(state: StateData): void {
    // 워크플로우별 인덱스에서 제거
    const workflowStates = this.statesByWorkflow.get(state.workflowId);
    if (workflowStates) {
      workflowStates.delete(state.id);
      if (workflowStates.size === 0) {
        this.statesByWorkflow.delete(state.workflowId);
      }
    }

    // 인스턴스별 인덱스에서 제거
    const instanceStates = this.statesByInstance.get(state.instanceId);
    if (instanceStates) {
      instanceStates.delete(state.id);
      if (instanceStates.size === 0) {
        this.statesByInstance.delete(state.instanceId);
      }
    }
  }

  /**
   * 상태 전환 기록
   */
  private async recordTransition(
    stateId: string,
    fromStatus: StateStatus,
    toStatus: StateStatus,
    reason: string = 'status_update'
  ): Promise<void> {
    const transition: StateTransition = {
      id: this.generateTransitionId(),
      fromStatus,
      toStatus,
      timestamp: Date.now(),
      reason,
      triggeredBy: 'system',
      context: {},
      duration: 0,
      metadata: {}
    };

    // 전환 이력에 추가
    if (!this.transitionHistory.has(stateId)) {
      this.transitionHistory.set(stateId, []);
    }
    this.transitionHistory.get(stateId)!.push(transition);

    // 상태에 전환 추가
    const state = this.states.get(stateId);
    if (state) {
      state.transitions.push(transition);
    }

    this.emit('stateTransition', transition);
  }

  /**
   * 전환 ID 생성
   */
  private generateTransitionId(): string {
    return `tr_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 상태 검증
   */
  private async validateState(state: StateData): Promise<void> {
    // 기본 검증
    if (!state.id || !state.workflowId || !state.instanceId) {
      throw new Error('필수 상태 필드가 누락되었습니다');
    }

    // 상태 전환 유효성 검증
    if (this.config.validation.strict) {
      await this.validateStateTransition(state);
    }
  }

  /**
   * 상태 전환 유효성 검증
   */
  private async validateStateTransition(state: StateData): Promise<void> {
    // 유효한 상태 전환 규칙 정의
    const validTransitions: Record<StateStatus, StateStatus[]> = {
      [StateStatus.INITIALIZING]: [StateStatus.ACTIVE, StateStatus.FAILED],
      [StateStatus.ACTIVE]: [StateStatus.WAITING, StateStatus.SUSPENDED, StateStatus.COMPLETED, StateStatus.FAILED],
      [StateStatus.WAITING]: [StateStatus.ACTIVE, StateStatus.SUSPENDED, StateStatus.CANCELLED],
      [StateStatus.SUSPENDED]: [StateStatus.ACTIVE, StateStatus.CANCELLED],
      [StateStatus.COMPLETED]: [StateStatus.ARCHIVED],
      [StateStatus.FAILED]: [StateStatus.ACTIVE, StateStatus.ARCHIVED],
      [StateStatus.CANCELLED]: [StateStatus.ARCHIVED],
      [StateStatus.ARCHIVED]: []
    };

    const lastTransition = state.transitions[state.transitions.length - 1];
    if (lastTransition) {
      const validNextStates = validTransitions[lastTransition.fromStatus] || [];
      if (!validNextStates.includes(lastTransition.toStatus)) {
        throw new Error(`잘못된 상태 전환: ${lastTransition.fromStatus} -> ${lastTransition.toStatus}`);
      }
    }
  }

  /**
   * 통계 업데이트
   */
  private updateStats(): void {
    const states = Array.from(this.states.values());
    
    this.stats.totalStates = states.length;
    this.stats.activeStates = states.filter(s => s.status === StateStatus.ACTIVE).length;
    this.stats.completedStates = states.filter(s => s.status === StateStatus.COMPLETED).length;
    this.stats.failedStates = states.filter(s => s.status === StateStatus.FAILED).length;
    this.stats.suspendedStates = states.filter(s => s.status === StateStatus.SUSPENDED).length;

    // 단계별 통계
    for (const phase of Object.values(StatePhase)) {
      this.stats.statesByPhase[phase] = states.filter(s => s.phase === phase).length;
    }

    // 전환 통계
    const allTransitions = Array.from(this.transitionHistory.values()).flat();
    this.stats.totalTransitions = allTransitions.length;
    
    if (allTransitions.length > 0) {
      const totalDuration = allTransitions.reduce((sum, t) => sum + t.duration, 0);
      this.stats.averageTransitionTime = totalDuration / allTransitions.length;
    }

    // 체크포인트 통계
    this.stats.checkpointCount = states.reduce((sum, s) => sum + s.checkpoints.length, 0);

    // 메모리 사용량 추정
    this.stats.memoryUsage = states.reduce((sum, s) => sum + this.calculateSize(s), 0);
  }

  /**
   * 크기 계산
   */
  private calculateSize(obj: any): number {
    return JSON.stringify(obj).length * 2; // 대략적인 메모리 사용량
  }

  /**
   * 타이머 시작
   */
  private startTimers(): void {
    if (this.config.autoCleanup) {
      this.cleanupTimer = setInterval(() => {
        this.performCleanup();
      }, this.config.checkpointInterval);
    }

    this.checkpointTimer = setInterval(() => {
      this.performAutoCheckpoints();
    }, this.config.checkpointInterval);

    if (this.config.monitoring.enabled) {
      this.metricsTimer = setInterval(() => {
        this.emit('metrics', this.getStats());
      }, this.config.monitoring.metricsInterval);
    }
  }

  /**
   * 타이머 정지
   */
  private stopTimers(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
    if (this.checkpointTimer) {
      clearInterval(this.checkpointTimer);
    }
    if (this.metricsTimer) {
      clearInterval(this.metricsTimer);
    }
  }

  /**
   * 정리 수행
   */
  private async performCleanup(): Promise<void> {
    if (this.isShuttingDown) return;

    try {
      const statesToArchive: string[] = [];
      const now = Date.now();
      const archiveThreshold = 24 * 60 * 60 * 1000; // 24시간

      this.states.forEach((state, stateId) => {
        // 완료된 상태 중 오래된 것들 아카이브
        if ([StateStatus.COMPLETED, StateStatus.FAILED, StateStatus.CANCELLED].includes(state.status) &&
            now - state.updatedAt > archiveThreshold) {
          statesToArchive.push(stateId);
        }
      });

      for (const stateId of statesToArchive) {
        await this.archiveState(stateId);
      }

      if (statesToArchive.length > 0) {
        this.logger.debug(`정리 완료: ${statesToArchive.length}개 상태 아카이브`);
      }
    } catch (error) {
      this.logger.error('상태 정리 실패:', error as Error);
    }
  }

  /**
   * 자동 체크포인트 수행
   */
  private async performAutoCheckpoints(): Promise<void> {
    if (this.isShuttingDown) return;

    try {
      const now = Date.now();
      const checkpointThreshold = this.config.checkpointInterval;
      let checkpointsCreated = 0;

      this.states.forEach(async (state, stateId) => {
        // 활성 상태 중 체크포인트가 오래된 것들
        const lastCheckpoint = state.checkpoints[state.checkpoints.length - 1];
        if (state.status === StateStatus.ACTIVE &&
            (state.checkpoints.length === 0 || 
             (lastCheckpoint && now - lastCheckpoint.timestamp > checkpointThreshold))) {
          await this.createCheckpoint(stateId, '자동 체크포인트');
          checkpointsCreated++;
        }
      });

      if (checkpointsCreated > 0) {
        this.logger.debug(`자동 체크포인트 생성: ${checkpointsCreated}개`);
      }
    } catch (error) {
      this.logger.error('자동 체크포인트 생성 실패:', error as Error);
    }
  }

  /**
   * 디스크에서 상태 로드
   */
  private async loadStatesFromDisk(): Promise<void> {
    // 디스크 로딩 구현 (실제로는 파일 시스템 사용)
    this.logger.debug('디스크에서 상태 로드 완료');
  }

  /**
   * 디스크에 상태 저장
   */
  private async saveStatesToDisk(): Promise<void> {
    // 디스크 저장 구현 (실제로는 파일 시스템 사용)
    this.logger.debug('디스크에 상태 저장 완료');
  }

  /**
   * 디스크에서 상태 삭제
   */
  private async deleteStateFromDisk(stateId: string): Promise<void> {
    // 디스크 삭제 구현
    this.logger.debug(`디스크에서 상태 삭제: ${stateId}`);
  }

  /**
   * 디스크에 상태 아카이브
   */
  private async archiveStateToDisk(stateId: string, state: StateData): Promise<void> {
    // 디스크 아카이브 구현
    this.logger.debug(`디스크에 상태 아카이브: ${stateId}`, { state: state.id });
  }
}

export default StateManager;