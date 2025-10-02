/**
 * RealTimeController.ts
 * 실시간 제어기
 * 실행 중 워크플로우 제어 및 매개변수 변경
 */

import { EventEmitter } from 'events';
import { Logger } from '../utils/SimpleLogger';

export interface RealTimeControllerConfig {
    maxControllers: number;
    hotSwapEnabled: boolean;
    controlUpdateInterval: number;
    maxParameterChangesPerSecond: number;
}

export interface ParameterChange {
    nodeId: string;
    parameterName: string;
    oldValue: any;
    newValue: any;
    timestamp: Date;
    appliedBy: string;
}

export interface RuntimeControl {
    id: string;
    type: 'pause' | 'resume' | 'step' | 'restart' | 'parameter_change';
    nodeId?: string;
    parameters?: Record<string, any>;
    timestamp: Date;
    priority: 'low' | 'medium' | 'high' | 'critical';
}

export interface ControllerSession {
    id: string;
    name: string;
    createdAt: Date;
    lastActivity: Date;
    controlsApplied: number;
    isActive: boolean;
    userId?: string;
}

export class RealTimeController extends EventEmitter {
    private workflowEngine: any;
    private config: RealTimeControllerConfig;
    private logger: Logger;
    private activeControllers = 0;
    private controllerSessions: Map<string, ControllerSession> = new Map();
    private parameterHistory: ParameterChange[] = [];
    private pendingControls: RuntimeControl[] = [];
    private isInitialized = false;
    private controlInterval?: NodeJS.Timeout;

    constructor(workflowEngine: any, config: Partial<RealTimeControllerConfig> = {}) {
        super();
        this.workflowEngine = workflowEngine;
        this.config = {
            maxControllers: 5,
            hotSwapEnabled: true,
            controlUpdateInterval: 100,
            maxParameterChangesPerSecond: 10,
            ...config
        };
        this.logger = new Logger('RealTimeController');
    }

    /**
     * 실시간 제어기 초기화
     */
    async initialize(): Promise<void> {
        if (this.isInitialized) {
            this.logger.warn('RealTimeController가 이미 초기화됨');
            return;
        }

        try {
            // 워크플로우 엔진 이벤트 리스너 설정
            this.setupWorkflowEngineListeners();

            // 제어 처리 간격 설정
            this.controlInterval = setInterval(() => {
                this.processControlQueue();
            }, this.config.controlUpdateInterval);

            this.isInitialized = true;
            this.logger.info('RealTimeController 초기화 완료');
            this.emit('initialized');
        } catch (error) {
            this.logger.error('RealTimeController 초기화 실패:', error);
            throw error;
        }
    }

    /**
     * 새로운 제어 세션 생성
     */
    createControllerSession(name: string, userId?: string): string {
        if (this.activeControllers >= this.config.maxControllers) {
            throw new Error(`최대 제어기 수 초과 (${this.config.maxControllers})`);
        }

        const sessionId = `ctrl_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const session: ControllerSession = {
            id: sessionId,
            name,
            createdAt: new Date(),
            lastActivity: new Date(),
            controlsApplied: 0,
            isActive: true,
            userId
        };

        this.controllerSessions.set(sessionId, session);
        this.activeControllers++;

        this.logger.info(`새 제어 세션 생성: ${name} (${sessionId})`);
        this.emit('sessionCreated', session);

        return sessionId;
    }

    /**
     * 제어 세션 종료
     */
    destroyControllerSession(sessionId: string): boolean {
        const session = this.controllerSessions.get(sessionId);
        if (!session) {
            this.logger.warn(`존재하지 않는 세션: ${sessionId}`);
            return false;
        }

        session.isActive = false;
        this.controllerSessions.delete(sessionId);
        this.activeControllers--;

        this.logger.info(`제어 세션 종료: ${session.name} (${sessionId})`);
        this.emit('sessionDestroyed', session);

        return true;
    }

    /**
     * 워크플로우 실행 일시정지
     */
    async pauseWorkflow(sessionId: string, nodeId?: string): Promise<boolean> {
        if (!this.validateSession(sessionId)) return false;

        const control: RuntimeControl = {
            id: `pause_${Date.now()}`,
            type: 'pause',
            nodeId,
            timestamp: new Date(),
            priority: 'high'
        };

        return this.applyControl(sessionId, control);
    }

    /**
     * 워크플로우 실행 재개
     */
    async resumeWorkflow(sessionId: string, nodeId?: string): Promise<boolean> {
        if (!this.validateSession(sessionId)) return false;

        const control: RuntimeControl = {
            id: `resume_${Date.now()}`,
            type: 'resume',
            nodeId,
            timestamp: new Date(),
            priority: 'high'
        };

        return this.applyControl(sessionId, control);
    }

    /**
     * 단계별 실행
     */
    async stepForward(sessionId: string, nodeId: string): Promise<boolean> {
        if (!this.validateSession(sessionId)) return false;

        const control: RuntimeControl = {
            id: `step_${Date.now()}`,
            type: 'step',
            nodeId,
            timestamp: new Date(),
            priority: 'medium'
        };

        return this.applyControl(sessionId, control);
    }

    /**
     * 워크플로우 재시작
     */
    async restartWorkflow(sessionId: string): Promise<boolean> {
        if (!this.validateSession(sessionId)) return false;

        const control: RuntimeControl = {
            id: `restart_${Date.now()}`,
            type: 'restart',
            timestamp: new Date(),
            priority: 'critical'
        };

        return this.applyControl(sessionId, control);
    }

    /**
     * 실시간 매개변수 변경
     */
    async changeParameter(
        sessionId: string,
        nodeId: string,
        parameterName: string,
        newValue: any
    ): Promise<boolean> {
        if (!this.validateSession(sessionId)) return false;

        if (!this.config.hotSwapEnabled) {
            this.logger.warn('Hot swap이 비활성화됨');
            return false;
        }

        // 변경 이력 확인 (속도 제한)
        const recentChanges = this.parameterHistory.filter(
            change => Date.now() - change.timestamp.getTime() < 1000
        );

        if (recentChanges.length >= this.config.maxParameterChangesPerSecond) {
            this.logger.warn('매개변수 변경 속도 제한 초과');
            return false;
        }

        const control: RuntimeControl = {
            id: `param_${Date.now()}`,
            type: 'parameter_change',
            nodeId,
            parameters: { [parameterName]: newValue },
            timestamp: new Date(),
            priority: 'medium'
        };

        return this.applyControl(sessionId, control);
    }

    /**
     * 현재 활성 제어기 수 반환
     */
    getActiveControllers(): number {
        return this.activeControllers;
    }

    /**
     * 제어 세션 목록 반환
     */
    getControllerSessions(): ControllerSession[] {
        return Array.from(this.controllerSessions.values());
    }

    /**
     * 매개변수 변경 이력 반환
     */
    getParameterHistory(nodeId?: string, limit: number = 100): ParameterChange[] {
        let history = this.parameterHistory;
        
        if (nodeId) {
            history = history.filter(change => change.nodeId === nodeId);
        }

        return history
            .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
            .slice(0, limit);
    }

    /**
     * 실시간 제어기 종료
     */
    async shutdown(): Promise<void> {
        if (!this.isInitialized) return;

        // 모든 제어 세션 종료
        for (const sessionId of this.controllerSessions.keys()) {
            this.destroyControllerSession(sessionId);
        }

        // 제어 간격 정리
        if (this.controlInterval) {
            clearInterval(this.controlInterval);
            this.controlInterval = undefined;
        }

        this.isInitialized = false;
        this.activeControllers = 0;
        this.logger.info('RealTimeController 종료 완료');
        this.emit('shutdown');
    }

    /**
     * 워크플로우 엔진 이벤트 리스너 설정
     */
    private setupWorkflowEngineListeners(): void {
        if (!this.workflowEngine) return;

        // 워크플로우 엔진의 이벤트를 모킹하여 처리
        if (typeof this.workflowEngine.on === 'function') {
            this.workflowEngine.on('nodeExecuted', (nodeData: any) => {
                this.emit('nodeExecuted', nodeData);
            });

            this.workflowEngine.on('workflowCompleted', (result: any) => {
                this.emit('workflowCompleted', result);
            });

            this.workflowEngine.on('error', (error: any) => {
                this.emit('workflowError', error);
            });
        }
    }

    /**
     * 세션 유효성 검증
     */
    private validateSession(sessionId: string): boolean {
        const session = this.controllerSessions.get(sessionId);
        if (!session || !session.isActive) {
            this.logger.warn(`유효하지 않은 세션: ${sessionId}`);
            return false;
        }

        // 세션 활동 시간 업데이트
        session.lastActivity = new Date();
        return true;
    }

    /**
     * 제어 명령 적용
     */
    private async applyControl(sessionId: string, control: RuntimeControl): Promise<boolean> {
        try {
            // 제어 명령을 큐에 추가
            this.pendingControls.push(control);
            
            // 세션 카운터 업데이트
            const session = this.controllerSessions.get(sessionId);
            if (session) {
                session.controlsApplied++;
            }

            this.logger.info(`제어 명령 적용: ${control.type} (${control.id})`);
            this.emit('controlApplied', { sessionId, control });

            return true;
        } catch (error) {
            this.logger.error('제어 명령 적용 실패:', error);
            return false;
        }
    }

    /**
     * 제어 큐 처리
     */
    private processControlQueue(): void {
        if (this.pendingControls.length === 0) return;

        // 우선순위별 정렬
        this.pendingControls.sort((a, b) => {
            const priorityMap = { critical: 4, high: 3, medium: 2, low: 1 };
            return priorityMap[b.priority] - priorityMap[a.priority];
        });

        const control = this.pendingControls.shift();
        if (!control) return;

        try {
            switch (control.type) {
                case 'pause':
                    this.executeControlCommand('pause', control);
                    break;
                case 'resume':
                    this.executeControlCommand('resume', control);
                    break;
                case 'step':
                    this.executeControlCommand('step', control);
                    break;
                case 'restart':
                    this.executeControlCommand('restart', control);
                    break;
                case 'parameter_change':
                    this.executeParameterChange(control);
                    break;
            }
        } catch (error) {
            this.logger.error(`제어 명령 실행 실패: ${control.type}`, error);
        }
    }

    /**
     * 제어 명령 실행
     */
    private executeControlCommand(command: string, control: RuntimeControl): void {
        // 실제 워크플로우 엔진 제어 (모킹)
        this.logger.info(`${command} 명령 실행: ${control.nodeId || 'all'}`);
        
        if (this.workflowEngine && typeof this.workflowEngine[command] === 'function') {
            this.workflowEngine[command](control.nodeId);
        }

        this.emit('commandExecuted', { command, control });
    }

    /**
     * 매개변수 변경 실행
     */
    private executeParameterChange(control: RuntimeControl): void {
        if (!control.nodeId || !control.parameters) return;

        // 현재 값 가져오기 (모킹)
        const currentValue = this.getCurrentParameterValue(control.nodeId, Object.keys(control.parameters)[0]);
        
        // 변경 이력 기록
        for (const [paramName, newValue] of Object.entries(control.parameters)) {
            const change: ParameterChange = {
                nodeId: control.nodeId,
                parameterName: paramName,
                oldValue: currentValue,
                newValue,
                timestamp: new Date(),
                appliedBy: 'system' // 실제로는 세션 ID나 사용자 ID
            };

            this.parameterHistory.push(change);
            
            // 이력 크기 제한
            if (this.parameterHistory.length > 1000) {
                this.parameterHistory = this.parameterHistory.slice(-500);
            }
        }

        // 워크플로우 엔진에 매개변수 적용 (모킹)
        if (this.workflowEngine && typeof this.workflowEngine.setNodeParameters === 'function') {
            this.workflowEngine.setNodeParameters(control.nodeId, control.parameters);
        }

        this.logger.info(`매개변수 변경 완료: ${control.nodeId}`, control.parameters);
        this.emit('parameterChanged', { control, changes: this.parameterHistory.slice(-1) });
    }

    /**
     * 현재 매개변수 값 조회 (모킹)
     */
    private getCurrentParameterValue(nodeId: string, paramName: string): any {
        // 실제로는 워크플로우 엔진에서 값을 가져옴
        return `mock_value_${nodeId}_${paramName}`;
    }
}