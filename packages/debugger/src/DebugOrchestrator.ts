/**
 * DebugOrchestrator.ts
 * 디버깅 총괄 제어기
 * 통합 디버깅 관리 및 다중 세션 조율
 */

import { EventEmitter } from 'events';
import { Logger } from './utils/SimpleLogger';
// import { WorkflowEngine } from '../../core/src/engine/WorkflowEngine';
import { DebugSessionManager } from './DebugSessionManager';
import { BreakpointController } from './BreakpointController';
import { WatchManager } from './WatchManager';
import { RealTimeController } from './realtime/RealTimeController';
import { VisualDebugger } from './visualization/VisualDebugger';

export interface DebugConfiguration {
    /** 디버그 레벨 */
    level: 'trace' | 'debug' | 'info' | 'warn' | 'error';
    
    /** 최대 세션 수 */
    maxSessions: number;
    
    /** 브레이크포인트 설정 */
    breakpoints: {
        maxCount: number;
        autoCleanup: boolean;
        persistEnabled: boolean;
    };
    
    /** 실시간 제어 설정 */
    realtime: {
        enabled: boolean;
        maxControllers: number;
        hotSwapEnabled: boolean;
    };
    
    /** 시각화 설정 */
    visualization: {
        enabled: boolean;
        webUIPort: number;
        updateInterval: number;
    };
    
    /** 보안 설정 */
    security: {
        allowRemoteDebug: boolean;
        maxRemoteConnections: number;
        authRequired: boolean;
        allowedIPs: string[];
    };
}

export interface DebugContext {
    sessionId: string;
    workflowId: string;
    processId: string;
    userId?: string;
    metadata: {
        startTime: Date;
        lastActivity: Date;
        debugLevel: string;
    };
}

export interface DebugStatus {
    activeSessionCount: number;
    totalBreakpoints: number;
    activeBreakpoints: number;
    watchedVariables: number;
    realtimeControllers: number;
    systemHealth: 'healthy' | 'warning' | 'error';
    performance: {
        cpuUsage: number;
        memoryUsage: number;
        debugOverhead: number;
    };
}

export class DebugOrchestrator extends EventEmitter {
    private logger: Logger;
    private workflowEngine: any;
    private internalSessionManager?: DebugSessionManager;
    private internalBreakpointController?: BreakpointController;
    private internalWatchManager?: WatchManager;
    private internalRealtimeController?: RealTimeController;
    private internalVisualDebugger?: VisualDebugger;
    private configuration: DebugConfiguration;
    private isInitialized = false;
    private healthCheckInterval?: NodeJS.Timeout;

    constructor(
        workflowEngine: any,
        configuration: Partial<DebugConfiguration> = {}
    ) {
        super();
        this.workflowEngine = workflowEngine;
        this.logger = new Logger('DebugOrchestrator');
        this.configuration = this.mergeConfiguration(configuration);
        
        this.initializeComponents();
        this.setupEventHandlers();
    }

    /**
     * 기본 설정과 사용자 설정 병합
     */
    private mergeConfiguration(config: Partial<DebugConfiguration>): DebugConfiguration {
        return {
            level: 'debug',
            maxSessions: 10,
            breakpoints: {
                maxCount: 100,
                autoCleanup: true,
                persistEnabled: true
            },
            realtime: {
                enabled: true,
                maxControllers: 5,
                hotSwapEnabled: true
            },
            visualization: {
                enabled: true,
                webUIPort: 8080,
                updateInterval: 1000
            },
            security: {
                allowRemoteDebug: false,
                maxRemoteConnections: 3,
                authRequired: true,
                allowedIPs: ['127.0.0.1', '::1']
            },
            ...config
        };
    }

    /**
     * 컴포넌트 초기화
     */
    private initializeComponents(): void {
        try {
            // 세션 매니저 초기화
            this.internalSessionManager = new DebugSessionManager(this.configuration.maxSessions);
            
            // 브레이크포인트 컨트롤러 초기화
            this.internalBreakpointController = new BreakpointController(
                this.configuration.breakpoints
            );
            
            // 감시 매니저 초기화
            this.internalWatchManager = new WatchManager();
            
            // 실시간 컨트롤러 초기화
            if (this.configuration.realtime.enabled) {
                this.internalRealtimeController = new RealTimeController(
                    this.workflowEngine,
                    this.configuration.realtime
                );
            }
            
            // 시각적 디버거 초기화
            if (this.configuration.visualization.enabled) {
                this.internalVisualDebugger = new VisualDebugger(
                    this.configuration.visualization
                );
            }
            
            this.logger.info('디버깅 컴포넌트 초기화 완료');
        } catch (error) {
            this.logger.error('컴포넌트 초기화 실패', error);
            throw error;
        }
    }

    /**
     * 이벤트 핸들러 설정
     */
    private setupEventHandlers(): void {
        // 워크플로우 엔진 이벤트 (임시 주석 처리)
        // this.workflowEngine.on('processStarted', this.handleProcessStarted.bind(this));
        // this.workflowEngine.on('processCompleted', this.handleProcessCompleted.bind(this));
        // this.workflowEngine.on('processError', this.handleProcessError.bind(this));
        // this.workflowEngine.on('componentExecuted', this.handleComponentExecuted.bind(this));

        // 세션 매니저 이벤트
        if (this.internalSessionManager) {
            this.internalSessionManager.on('sessionCreated', this.handleSessionCreated.bind(this));
            this.internalSessionManager.on('sessionDestroyed', this.handleSessionDestroyed.bind(this));
            this.internalSessionManager.on('sessionTimeout', this.handleSessionTimeout.bind(this));
        }

        // 브레이크포인트 이벤트
        if (this.internalBreakpointController) {
            this.internalBreakpointController.on('breakpointHit', this.handleBreakpointHit.bind(this));
            this.internalBreakpointController.on('breakpointAdded', this.handleBreakpointAdded.bind(this));
            this.internalBreakpointController.on('breakpointRemoved', this.handleBreakpointRemoved.bind(this));
        }

        // 감시 변수 이벤트
        if (this.internalWatchManager) {
            this.internalWatchManager.on('variableChanged', this.handleVariableChanged.bind(this));
            this.internalWatchManager.on('watchAdded', this.handleWatchAdded.bind(this));
            this.internalWatchManager.on('watchRemoved', this.handleWatchRemoved.bind(this));
        }

        // 실시간 컨트롤러 이벤트
        if (this.internalRealtimeController) {
            this.internalRealtimeController.on('parameterChanged', this.handleParameterChanged.bind(this));
            this.internalRealtimeController.on('componentSwapped', this.handleComponentSwapped.bind(this));
            this.internalRealtimeController.on('configurationChanged', this.handleConfigurationChanged.bind(this));
        }
    }

    /**
     * 디버깅 시스템 초기화
     */
    async initialize(): Promise<void> {
        if (this.isInitialized) {
            this.logger.warn('디버깅 시스템이 이미 초기화됨');
            return;
        }

        try {
            this.logger.info('디버깅 시스템 초기화 시작');

            // 각 컴포넌트 초기화
            if (this.internalSessionManager) await this.internalSessionManager.initialize();
            if (this.internalBreakpointController) await this.internalBreakpointController.initialize();
            if (this.internalWatchManager) await this.internalWatchManager.initialize();

            if (this.internalRealtimeController) {
                await this.internalRealtimeController.initialize();
            }

            if (this.internalVisualDebugger) {
                await this.internalVisualDebugger.initialize();
            }

            // 헬스 체크 시작
            this.startHealthCheck();

            this.isInitialized = true;
            this.logger.info('디버깅 시스템 초기화 완료');
            this.emit('initialized');

        } catch (error) {
            this.logger.error('디버깅 시스템 초기화 실패', error);
            throw error;
        }
    }

    /**
     * 디버깅 세션 시작
     */
    async startDebugSession(
        workflowId: string,
        processId: string,
        userId?: string
    ): Promise<string> {
        try {
            const context: DebugContext = {
                sessionId: '', // 세션 매니저에서 생성
                workflowId,
                processId,
                userId,
                metadata: {
                    startTime: new Date(),
                    lastActivity: new Date(),
                    debugLevel: this.configuration.level
                }
            };

            if (!this.internalSessionManager) {
                throw new Error('세션 매니저가 초기화되지 않음');
            }

            const sessionId = await this.internalSessionManager.createSession(context);
            context.sessionId = sessionId;

            this.logger.info(`디버깅 세션 시작: ${sessionId}`);
            this.emit('debugSessionStarted', { sessionId, context });

            return sessionId;

        } catch (error) {
            this.logger.error('디버깅 세션 시작 실패', error);
            throw error;
        }
    }

    /**
     * 디버깅 세션 종료
     */
    async stopDebugSession(sessionId: string): Promise<void> {
        try {
            if (this.internalSessionManager) {
                await this.internalSessionManager.destroySession(sessionId);
            }
            
            // 관련 브레이크포인트 정리
            if (this.internalBreakpointController) {
                await this.internalBreakpointController.clearSessionBreakpoints(sessionId);
            }
            
            // 관련 감시 변수 정리
            if (this.internalWatchManager) {
                await this.internalWatchManager.clearSessionWatches(sessionId);
            }

            this.logger.info(`디버깅 세션 종료: ${sessionId}`);
            this.emit('debugSessionStopped', { sessionId });

        } catch (error) {
            this.logger.error('디버깅 세션 종료 실패', error);
            throw error;
        }
    }

    /**
     * 시스템 상태 가져오기
     */
    getStatus(): DebugStatus {
        const sessionStats = this.internalSessionManager?.getStatistics() || { activeSessions: 0 };
        const breakpointStats = this.internalBreakpointController?.getStatistics() || { totalBreakpoints: 0, activeBreakpoints: 0 };
        const watchStats = this.internalWatchManager?.getStatistics() || { totalWatches: 0 };
        
        return {
            activeSessionCount: sessionStats.activeSessions,
            totalBreakpoints: breakpointStats.totalBreakpoints,
            activeBreakpoints: breakpointStats.activeBreakpoints,
            watchedVariables: watchStats.totalWatches,
            realtimeControllers: this.internalRealtimeController ? 
                this.internalRealtimeController.getActiveControllers() : 0,
            systemHealth: this.determineSystemHealth(),
            performance: this.getPerformanceMetrics()
        };
    }

    /**
     * 설정 업데이트
     */
    async updateConfiguration(
        newConfig: Partial<DebugConfiguration>
    ): Promise<void> {
        try {
            const oldConfig = { ...this.configuration };
            this.configuration = this.mergeConfiguration(newConfig);

            // 컴포넌트들에 새 설정 적용
            await this.applyConfigurationChanges(oldConfig);

            this.logger.info('디버깅 설정 업데이트 완료');
            this.emit('configurationUpdated', { oldConfig, newConfig: this.configuration });

        } catch (error) {
            this.logger.error('설정 업데이트 실패', error);
            throw error;
        }
    }

    /**
     * 시스템 종료
     */
    async shutdown(): Promise<void> {
        try {
            this.logger.info('디버깅 시스템 종료 시작');

            // 헬스 체크 중지
            if (this.healthCheckInterval) {
                clearInterval(this.healthCheckInterval);
            }

            // 모든 세션 종료
            if (this.internalSessionManager) {
                await this.internalSessionManager.destroyAllSessions();
            }

            // 컴포넌트들 종료
            await Promise.all([
                this.internalBreakpointController?.shutdown(),
                this.internalWatchManager?.shutdown(),
                this.internalRealtimeController?.shutdown(),
                this.internalVisualDebugger?.shutdown()
            ].filter(Boolean));

            this.isInitialized = false;
            this.logger.info('디버깅 시스템 종료 완료');
            this.emit('shutdown');

        } catch (error) {
            this.logger.error('시스템 종료 실패', error);
            throw error;
        }
    }

    // === 이벤트 핸들러들 ===

    private handleSessionCreated(event: any): void {
        this.emit('sessionCreated', event);
    }

    private handleSessionDestroyed(event: any): void {
        this.emit('sessionDestroyed', event);
    }

    private handleSessionTimeout(event: any): void {
        this.emit('sessionTimeout', event);
    }

    private handleBreakpointHit(event: any): void {
        this.emit('breakpointHit', event);
    }

    private handleBreakpointAdded(event: any): void {
        this.emit('breakpointAdded', event);
    }

    private handleBreakpointRemoved(event: any): void {
        this.emit('breakpointRemoved', event);
    }

    private handleVariableChanged(event: any): void {
        this.emit('variableChanged', event);
    }

    private handleWatchAdded(event: any): void {
        this.emit('watchAdded', event);
    }

    private handleWatchRemoved(event: any): void {
        this.emit('watchRemoved', event);
    }

    private handleParameterChanged(event: any): void {
        this.emit('parameterChanged', event);
    }

    private handleComponentSwapped(event: any): void {
        this.emit('componentSwapped', event);
    }

    private handleConfigurationChanged(event: any): void {
        this.emit('configurationChanged', event);
    }

    // === 헬퍼 메소드들 ===

    private startHealthCheck(): void {
        this.healthCheckInterval = setInterval(() => {
            const status = this.getStatus();
            this.emit('healthCheck', status);
            
            if (status.systemHealth === 'error') {
                this.logger.error('시스템 상태 이상 감지', status);
            }
        }, 30000); // 30초마다 체크
    }

    private determineSystemHealth(): 'healthy' | 'warning' | 'error' {
        const sessionStats = this.internalSessionManager?.getStatistics() || { activeSessions: 0 };
        const performance = this.getPerformanceMetrics();
        
        if (performance.cpuUsage > 80 || performance.memoryUsage > 80) {
            return 'error';
        }
        
        if (performance.debugOverhead > 20 || sessionStats.activeSessions > this.configuration.maxSessions * 0.8) {
            return 'warning';
        }
        
        return 'healthy';
    }

    private getPerformanceMetrics() {
        // 실제 구현에서는 시스템 메트릭을 수집
        return {
            cpuUsage: Math.random() * 100,
            memoryUsage: Math.random() * 100,
            debugOverhead: Math.random() * 30
        };
    }

    private async applyConfigurationChanges(oldConfig: DebugConfiguration): Promise<void> {
        // 설정 변경사항을 각 컴포넌트에 적용
        if (oldConfig.maxSessions !== this.configuration.maxSessions && this.internalSessionManager) {
            await this.internalSessionManager.updateMaxSessions(this.configuration.maxSessions);
        }

        if (JSON.stringify(oldConfig.breakpoints) !== JSON.stringify(this.configuration.breakpoints) && this.internalBreakpointController) {
            await this.internalBreakpointController.updateConfiguration(this.configuration.breakpoints);
        }
    }

    // === Getter 메소드들 ===

    get isRunning(): boolean {
        return this.isInitialized;
    }

    get config(): DebugConfiguration {
        return { ...this.configuration };
    }

    get sessionManager(): DebugSessionManager | undefined {
        return this.internalSessionManager;
    }

    get breakpointController(): BreakpointController | undefined {
        return this.internalBreakpointController;
    }

    get watchManager(): WatchManager | undefined {
        return this.internalWatchManager;
    }

    get realtimeController(): RealTimeController | undefined {
        return this.internalRealtimeController;
    }

    get visualDebugger(): VisualDebugger | undefined {
        return this.internalVisualDebugger;
    }
}