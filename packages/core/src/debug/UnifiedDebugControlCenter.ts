// Universal Workflow Engine - Unified Debugging Control Center
// 통합 디버깅 제어 센터

import { EventEmitter } from 'events';
import { AdvancedBreakpointManager } from './AdvancedBreakpointManager';
import {
  AdvancedBreakpoint,
  BreakpointLocation,
  BreakpointManagerConfig
} from '../../../types/src/advanced-breakpoint';

// 모듈이 존재하는 경우에만 import
let RemoteDebug: any;
let RealtimeMonitoringDashboard: any;

try {
  RemoteDebug = require('./RemoteDebug').RemoteDebug;
} catch {
  // RemoteDebug 모듈이 없는 경우 무시
}

try {
  RealtimeMonitoringDashboard = require('../monitoring/RealtimeMonitoringDashboard').RealtimeMonitoringDashboard;
} catch {
  // RealtimeMonitoringDashboard 모듈이 없는 경우 무시
}

/**
 * 디버깅 세션 정보
 */
export interface DebugSession {
  id: string;
  name: string;
  workflowId: string;
  processId?: string;
  startTime: Date;
  status: 'active' | 'paused' | 'terminated';
  breakpointCount: number;
  lastActivity: Date;
  remotePort?: number;
  monitoringEnabled: boolean;
}

/**
 * 디버깅 통계 정보
 */
export interface DebugStatistics {
  totalSessions: number;
  activeSessions: number;
  totalBreakpoints: number;
  breakpointHits: number;
  remoteConnections: number;
  monitoringClients: number;
  uptime: number;
  memoryUsage: number;
  cpuUsage: number;
}

/**
 * 디버깅 제어 명령
 */
export interface DebugCommand {
  type: 'pause' | 'resume' | 'step' | 'stepOver' | 'stepInto' | 'stepOut' | 'terminate';
  sessionId: string;
  payload?: any;
}

/**
 * 디버깅 이벤트
 */
export interface DebugEvent {
  type: 'sessionCreated' | 'sessionTerminated' | 'breakpointHit' | 'executionPaused' | 
        'executionResumed' | 'remoteConnected' | 'monitoringStarted' | 'error';
  sessionId: string;
  timestamp: Date;
  data?: any;
}

/**
 * 통합 디버깅 제어 센터 설정
 */
export interface UnifiedDebugControlConfig {
  maxSessions: number;
  defaultRemotePort: number;
  enableRealtimeMonitoring: boolean;
  enableAdvancedBreakpoints: boolean;
  enableRemoteDebug: boolean;
  sessionTimeout: number; // minutes
  autoCleanup: boolean;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  breakpointConfig: BreakpointManagerConfig;
}

/**
 * 통합 디버깅 제어 센터
 * 
 * 모든 디버깅 기능을 통합하여 관리하는 중앙 제어 시스템
 * - 고급 브레이크포인트 관리
 * - 원격 디버깅 세션 제어
 * - 실시간 모니터링 대시보드
 * - 디버깅 세션 생명주기 관리
 */
export class UnifiedDebugControlCenter extends EventEmitter {
  private config: UnifiedDebugControlConfig;
  private sessions: Map<string, DebugSession> = new Map();
  private breakpointManager?: AdvancedBreakpointManager;
  private remoteDebugInstances: Map<string, any> = new Map();
  private monitoringDashboard?: any;
  private startTime: Date;
  private sessionCounter: number = 0;
  private cleanupInterval?: NodeJS.Timeout;

  constructor(config: UnifiedDebugControlConfig) {
    super();
    this.config = config;
    this.startTime = new Date();
    
    this.initializeComponents();
    this.setupEventHandlers();
    
    if (this.config.autoCleanup) {
      this.startAutoCleanup();
    }
  }

  /**
   * 컴포넌트 초기화
   */
  private initializeComponents(): void {
    // 고급 브레이크포인트 매니저 초기화
    if (this.config.enableAdvancedBreakpoints) {
      this.breakpointManager = new AdvancedBreakpointManager(this.config.breakpointConfig);
    }

    // 실시간 모니터링 대시보드 초기화
    if (this.config.enableRealtimeMonitoring && RealtimeMonitoringDashboard) {
      this.monitoringDashboard = new RealtimeMonitoringDashboard({
        port: 8080,
        enableCors: true,
        maxClients: 10
      });
    }

    this.log('info', '통합 디버깅 제어 센터 초기화 완료');
  }

  /**
   * 이벤트 핸들러 설정
   */
  private setupEventHandlers(): void {
    // 브레이크포인트 이벤트 처리
    if (this.breakpointManager) {
      this.breakpointManager.on('breakpointAdded', (event) => {
        this.emit('debugEvent', {
          type: 'breakpointHit',
          sessionId: 'global',
          timestamp: new Date(),
          data: event
        } as DebugEvent);
      });

      this.breakpointManager.on('breakpointHit', (event) => {
        this.handleBreakpointHit(event);
      });
    }

    // 모니터링 대시보드 이벤트 처리
    if (this.monitoringDashboard) {
      this.monitoringDashboard.on('clientConnected', (clientInfo: any) => {
        this.log('info', `모니터링 클라이언트 연결: ${clientInfo.id}`);
      });

      this.monitoringDashboard.on('clientDisconnected', (clientInfo: any) => {
        this.log('info', `모니터링 클라이언트 연결 해제: ${clientInfo.id}`);
      });
    }
  }

  /**
   * 디버깅 세션 생성
   */
  async createDebugSession(
    name: string,
    workflowId: string,
    processId?: string,
    options?: {
      enableRemoteDebug?: boolean;
      remotePort?: number;
      enableMonitoring?: boolean;
    }
  ): Promise<DebugSession> {
    if (this.sessions.size >= this.config.maxSessions) {
      throw new Error(`최대 세션 수 초과 (${this.config.maxSessions})`);
    }

    const sessionId = `debug-session-${++this.sessionCounter}-${Date.now()}`;
    const session: DebugSession = {
      id: sessionId,
      name,
      workflowId,
      processId,
      startTime: new Date(),
      status: 'active',
      breakpointCount: 0,
      lastActivity: new Date(),
      monitoringEnabled: options?.enableMonitoring ?? this.config.enableRealtimeMonitoring
    };

    // 원격 디버깅 활성화
    if (options?.enableRemoteDebug && this.config.enableRemoteDebug && RemoteDebug) {
      const remotePort = options.remotePort ?? this.config.defaultRemotePort + this.sessions.size;
      const remoteDebug = new RemoteDebug({
        port: remotePort,
        enableAuth: false
      });

      await remoteDebug.start();
      this.remoteDebugInstances.set(sessionId, remoteDebug);
      session.remotePort = remotePort;

      this.log('info', `원격 디버깅 시작: 세션 ${sessionId}, 포트 ${remotePort}`);
    }

    this.sessions.set(sessionId, session);
    
    // 이벤트 발생
    this.emit('debugEvent', {
      type: 'sessionCreated',
      sessionId,
      timestamp: new Date(),
      data: session
    } as DebugEvent);

    this.log('info', `디버깅 세션 생성: ${sessionId} (${name})`);
    return session;
  }

  /**
   * 디버깅 세션 종료
   */
  async terminateDebugSession(sessionId: string): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return false;
    }

    // 원격 디버깅 인스턴스 정리
    const remoteDebug = this.remoteDebugInstances.get(sessionId);
    if (remoteDebug) {
      await remoteDebug.stop();
      this.remoteDebugInstances.delete(sessionId);
    }

    // 세션 관련 브레이크포인트 정리
    if (this.breakpointManager) {
      const sessionBreakpoints = this.breakpointManager.getAllBreakpoints()
        .filter(bp => bp.location.workflowId === session.workflowId);
      
      for (const bp of sessionBreakpoints) {
        await this.breakpointManager.removeBreakpoint(bp.id);
      }
    }

    session.status = 'terminated';
    this.sessions.delete(sessionId);

    // 이벤트 발생
    this.emit('debugEvent', {
      type: 'sessionTerminated',
      sessionId,
      timestamp: new Date(),
      data: { reason: 'manual termination' }
    } as DebugEvent);

    this.log('info', `디버깅 세션 종료: ${sessionId}`);
    return true;
  }

  /**
   * 디버깅 명령 실행
   */
  async executeDebugCommand(command: DebugCommand): Promise<boolean> {
    const session = this.sessions.get(command.sessionId);
    if (!session) {
      this.log('error', `세션을 찾을 수 없음: ${command.sessionId}`);
      return false;
    }

    try {
      switch (command.type) {
        case 'pause':
          return await this.pauseSession(command.sessionId);
        case 'resume':
          return await this.resumeSession(command.sessionId);
        case 'step':
        case 'stepOver':
        case 'stepInto':
        case 'stepOut':
          return await this.stepExecution(command.sessionId, command.type);
        case 'terminate':
          return await this.terminateDebugSession(command.sessionId);
        default:
          this.log('error', `알 수 없는 명령: ${command.type}`);
          return false;
      }
    } catch (error) {
      this.log('error', `명령 실행 오류: ${error}`);
      return false;
    }
  }

  /**
   * 브레이크포인트 추가 (세션별)
   */
  async addSessionBreakpoint(
    sessionId: string,
    type: 'line' | 'conditional' | 'logpoint' | 'function' | 'exception' | 'data',
    location: BreakpointLocation,
    options?: any
  ): Promise<AdvancedBreakpoint | null> {
    const session = this.sessions.get(sessionId);
    if (!session || !this.breakpointManager) {
      return null;
    }

    // 세션의 워크플로우와 일치하는지 확인
    if (location.workflowId !== session.workflowId) {
      throw new Error('브레이크포인트 위치가 세션의 워크플로우와 일치하지 않음');
    }

    const breakpoint = await this.breakpointManager.addBreakpoint(type, location, options);
    session.breakpointCount++;
    session.lastActivity = new Date();

    this.log('info', `세션 브레이크포인트 추가: ${sessionId} -> ${breakpoint.id}`);
    return breakpoint;
  }

  /**
   * 디버깅 통계 조회
   */
  getDebugStatistics(): DebugStatistics {
    const now = Date.now();
    const uptime = Math.floor((now - this.startTime.getTime()) / 1000);
    
    return {
      totalSessions: this.sessionCounter,
      activeSessions: this.sessions.size,
      totalBreakpoints: this.breakpointManager?.getAllBreakpoints().length ?? 0,
      breakpointHits: this.getTotalBreakpointHits(),
      remoteConnections: this.remoteDebugInstances.size,
      monitoringClients: this.monitoringDashboard?.getConnectedClientsCount() ?? 0,
      uptime,
      memoryUsage: this.getMemoryUsage(),
      cpuUsage: this.getCpuUsage()
    };
  }

  /**
   * 활성 세션 목록 조회
   */
  getActiveSessions(): DebugSession[] {
    return Array.from(this.sessions.values());
  }

  /**
   * 특정 세션 조회
   */
  getSession(sessionId: string): DebugSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * 모든 세션의 브레이크포인트 조회
   */
  getAllSessionBreakpoints(): AdvancedBreakpoint[] {
    return this.breakpointManager?.getAllBreakpoints() ?? [];
  }

  /**
   * 실시간 모니터링 대시보드 시작
   */
  async startMonitoringDashboard(): Promise<boolean> {
    if (!this.monitoringDashboard) {
      this.log('error', '모니터링 대시보드가 비활성화됨');
      return false;
    }

    try {
      await this.monitoringDashboard.start();
      this.log('info', '실시간 모니터링 대시보드 시작됨');
      return true;
    } catch (error) {
      this.log('error', `모니터링 대시보드 시작 실패: ${error}`);
      return false;
    }
  }

  /**
   * 실시간 모니터링 대시보드 중지
   */
  async stopMonitoringDashboard(): Promise<boolean> {
    if (!this.monitoringDashboard) {
      return false;
    }

    try {
      await this.monitoringDashboard.stop();
      this.log('info', '실시간 모니터링 대시보드 중지됨');
      return true;
    } catch (error) {
      this.log('error', `모니터링 대시보드 중지 실패: ${error}`);
      return false;
    }
  }

  /**
   * 통합 디버깅 제어 센터 종료
   */
  async shutdown(): Promise<void> {
    this.log('info', '통합 디버깅 제어 센터 종료 시작');

    // 자동 정리 중지
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }

    // 모든 세션 종료
    const sessionIds = Array.from(this.sessions.keys());
    for (const sessionId of sessionIds) {
      await this.terminateDebugSession(sessionId);
    }

    // 모니터링 대시보드 중지
    if (this.monitoringDashboard) {
      await this.stopMonitoringDashboard();
    }

    // 모든 브레이크포인트 정리
    if (this.breakpointManager) {
      this.breakpointManager.clearAllBreakpoints();
    }

    this.log('info', '통합 디버깅 제어 센터 종료 완료');
  }

  // Private Methods

  /**
   * 세션 일시정지
   */
  private async pauseSession(sessionId: string): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    session.status = 'paused';
    session.lastActivity = new Date();

    this.emit('debugEvent', {
      type: 'executionPaused',
      sessionId,
      timestamp: new Date()
    } as DebugEvent);

    return true;
  }

  /**
   * 세션 재개
   */
  private async resumeSession(sessionId: string): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    session.status = 'active';
    session.lastActivity = new Date();

    this.emit('debugEvent', {
      type: 'executionResumed',
      sessionId,
      timestamp: new Date()
    } as DebugEvent);

    return true;
  }

  /**
   * 단계별 실행
   */
  private async stepExecution(
    sessionId: string, 
    stepType: 'step' | 'stepOver' | 'stepInto' | 'stepOut'
  ): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    session.lastActivity = new Date();
    this.log('debug', `단계별 실행: ${sessionId} (${stepType})`);

    // 실제 단계별 실행 로직은 워크플로우 엔진과 연동하여 구현
    return true;
  }

  /**
   * 브레이크포인트 히트 처리
   */
  private handleBreakpointHit(event: any): void {
    // 해당 브레이크포인트가 속한 세션 찾기
    const breakpoint = event.breakpoint as AdvancedBreakpoint;
    const session = Array.from(this.sessions.values())
      .find(s => s.workflowId === breakpoint.location.workflowId);

    if (session) {
      session.status = 'paused';
      session.lastActivity = new Date();

      this.emit('debugEvent', {
        type: 'breakpointHit',
        sessionId: session.id,
        timestamp: new Date(),
        data: event
      } as DebugEvent);

      this.log('info', `브레이크포인트 히트: 세션 ${session.id}, 브레이크포인트 ${breakpoint.id}`);
    }
  }

  /**
   * 자동 정리 시작
   */
  private startAutoCleanup(): void {
    this.cleanupInterval = setInterval(() => {
      this.performAutoCleanup();
    }, 5 * 60 * 1000); // 5분마다 실행
  }

  /**
   * 자동 정리 수행
   */
  private performAutoCleanup(): void {
    const now = Date.now();
    const timeoutMs = this.config.sessionTimeout * 60 * 1000;
    
    for (const [sessionId, session] of this.sessions) {
      const inactiveTime = now - session.lastActivity.getTime();
      
      if (inactiveTime > timeoutMs && session.status !== 'active') {
        this.log('info', `비활성 세션 자동 정리: ${sessionId}`);
        this.terminateDebugSession(sessionId);
      }
    }
  }

  /**
   * 총 브레이크포인트 히트 수 계산
   */
  private getTotalBreakpointHits(): number {
    if (!this.breakpointManager) return 0;
    
    return this.breakpointManager.getAllBreakpoints()
      .reduce((total, bp) => total + bp.hitCount, 0);
  }

  /**
   * 메모리 사용량 조회 (MB)
   */
  private getMemoryUsage(): number {
    const usage = process.memoryUsage();
    return Math.round(usage.heapUsed / 1024 / 1024);
  }

  /**
   * CPU 사용량 조회 (간단한 구현)
   */
  private getCpuUsage(): number {
    // 실제 구현에서는 더 정확한 CPU 사용량 측정 로직 필요
    return Math.random() * 100; // 임시 구현
  }

  /**
   * 로그 출력
   */
  private log(level: string, message: string): void {
    const levels = ['debug', 'info', 'warn', 'error'];
    const currentLevelIndex = levels.indexOf(this.config.logLevel);
    const messageLevelIndex = levels.indexOf(level);

    if (messageLevelIndex >= currentLevelIndex) {
      const timestamp = new Date().toISOString();
      console.log(`[${timestamp}] [${level.toUpperCase()}] [DebugControlCenter] ${message}`);
    }
  }
}