import { EventEmitter } from 'events';
import { Logger } from '../utils/SimpleLogger';

/**
 * 제어 명령 인터페이스
 */
export interface ControlCommand {
    id: string;
    name: string;
    description: string;
    category: 'workflow' | 'system' | 'debug' | 'monitoring' | 'configuration';
    parameters: Array<{
        name: string;
        type: 'string' | 'number' | 'boolean' | 'array' | 'object';
        required: boolean;
        description: string;
        default?: any;
        options?: any[];
    }>;
    handler: (params: any) => Promise<any>;
    permissions?: string[];
    enabled: boolean;
}

/**
 * 제어 세션 인터페이스
 */
export interface ControlSession {
    id: string;
    userId: string;
    userName: string;
    startTime: number;
    lastActivity: number;
    permissions: string[];
    isActive: boolean;
    commandHistory: ControlHistoryEntry[];
}

/**
 * 제어 히스토리 항목 인터페이스
 */
export interface ControlHistoryEntry {
    id: string;
    sessionId: string;
    commandId: string;
    commandName: string;
    parameters: any;
    timestamp: number;
    duration: number;
    success: boolean;
    result?: any;
    error?: string;
    userId: string;
}

/**
 * 제어 패널 구성 인터페이스
 */
export interface ControlPanelConfig {
    layout: 'grid' | 'list' | 'tree';
    theme: 'light' | 'dark' | 'auto';
    autoRefresh: boolean;
    refreshInterval: number;
    maxHistoryEntries: number;
    enablePermissions: boolean;
    logLevel: 'debug' | 'info' | 'warn' | 'error';
}

/**
 * 제어 상태 인터페이스
 */
export interface ControlState {
    systemStatus: 'running' | 'paused' | 'stopped' | 'error';
    activeWorkflows: number;
    totalCommands: number;
    activeSessions: number;
    lastCommand?: {
        name: string;
        timestamp: number;
        success: boolean;
    };
    systemMetrics: {
        cpu: number;
        memory: number;
        disk: number;
        network: number;
    };
}

/**
 * 제어 패널 클래스
 * 워크플로우 엔진의 실시간 제어 및 모니터링을 제공합니다.
 */
export class ControlPanel extends EventEmitter {
    private readonly logger: Logger;
    private readonly commands: Map<string, ControlCommand>;
    private readonly sessions: Map<string, ControlSession>;
    private readonly history: ControlHistoryEntry[];
    private readonly config: ControlPanelConfig;
    private readonly permissionGroups: Map<string, string[]>; // group -> permissions
    private readonly userPermissions: Map<string, string[]>; // user -> permissions
    private isEnabled: boolean;
    private currentState: ControlState;
    private readonly statusUpdateInterval: NodeJS.Timeout;
    private readonly sessionCleanupInterval: NodeJS.Timeout;

    constructor(config?: Partial<ControlPanelConfig>) {
        super();
        this.logger = new Logger('ControlPanel');
        this.commands = new Map();
        this.sessions = new Map();
        this.history = [];
        this.permissionGroups = new Map();
        this.userPermissions = new Map();
        this.isEnabled = true;

        // 기본 설정
        this.config = {
            layout: 'grid',
            theme: 'light',
            autoRefresh: true,
            refreshInterval: 5000,
            maxHistoryEntries: 1000,
            enablePermissions: true,
            logLevel: 'info',
            ...config
        };

        // 초기 상태
        this.currentState = {
            systemStatus: 'running',
            activeWorkflows: 0,
            totalCommands: 0,
            activeSessions: 0,
            systemMetrics: {
                cpu: 0,
                memory: 0,
                disk: 0,
                network: 0
            }
        };

        // 주기적 상태 업데이트
        this.statusUpdateInterval = setInterval(() => {
            this.updateSystemState();
        }, this.config.refreshInterval);

        // 세션 정리
        this.sessionCleanupInterval = setInterval(() => {
            this.cleanupInactiveSessions();
        }, 30000); // 30초마다

        this.setupDefaultCommands();
        this.setupDefaultPermissions();

        this.logger.info('ControlPanel 초기화 완료');
    }

    /**
     * 제어 세션 시작
     */
    public async startSession(userId: string, userName: string, permissions?: string[]): Promise<string> {
        const sessionId = this.generateSessionId();
        const userPermissions = permissions || this.userPermissions.get(userId) || [];

        const session: ControlSession = {
            id: sessionId,
            userId,
            userName,
            startTime: Date.now(),
            lastActivity: Date.now(),
            permissions: userPermissions,
            isActive: true,
            commandHistory: []
        };

        this.sessions.set(sessionId, session);
        this.updateSystemState();

        this.logger.info(`제어 세션 시작: ${userName} (${sessionId})`);
        this.emit('session_started', { session });

        return sessionId;
    }

    /**
     * 제어 세션 종료
     */
    public async endSession(sessionId: string): Promise<void> {
        const session = this.sessions.get(sessionId);
        if (!session) {
            throw new Error(`세션을 찾을 수 없습니다: ${sessionId}`);
        }

        session.isActive = false;
        this.sessions.delete(sessionId);
        this.updateSystemState();

        this.logger.info(`제어 세션 종료: ${session.userName} (${sessionId})`);
        this.emit('session_ended', { session });
    }

    /**
     * 명령 등록
     */
    public registerCommand(command: ControlCommand): void {
        this.commands.set(command.id, command);
        this.updateSystemState();

        this.logger.info(`명령 등록: ${command.name} (${command.id})`);
        this.emit('command_registered', { command });
    }

    /**
     * 명령 제거
     */
    public unregisterCommand(commandId: string): void {
        const command = this.commands.get(commandId);
        if (command) {
            this.commands.delete(commandId);
            this.updateSystemState();

            this.logger.info(`명령 제거: ${command.name} (${commandId})`);
            this.emit('command_unregistered', { command });
        }
    }

    /**
     * 명령 실행
     */
    public async executeCommand(sessionId: string, commandId: string, parameters: any = {}): Promise<any> {
        const startTime = Date.now();
        const historyId = this.generateHistoryId();

        try {
            // 세션 확인
            const session = this.sessions.get(sessionId);
            if (!session) {
                throw new Error(`세션을 찾을 수 없습니다: ${sessionId}`);
            }

            if (!session.isActive) {
                throw new Error('비활성화된 세션입니다');
            }

            // 명령 확인
            const command = this.commands.get(commandId);
            if (!command) {
                throw new Error(`명령을 찾을 수 없습니다: ${commandId}`);
            }

            if (!command.enabled) {
                throw new Error('비활성화된 명령입니다');
            }

            // 권한 확인
            if (this.config.enablePermissions && command.permissions) {
                const hasPermission = command.permissions.some(perm => 
                    session.permissions.includes(perm)
                );
                if (!hasPermission) {
                    throw new Error('명령 실행 권한이 없습니다');
                }
            }

            // 매개변수 검증
            this.validateCommandParameters(command, parameters);

            // 명령 실행
            const result = await command.handler(parameters);
            const duration = Date.now() - startTime;

            // 세션 활동 업데이트
            session.lastActivity = Date.now();

            // 히스토리 기록
            const historyEntry: ControlHistoryEntry = {
                id: historyId,
                sessionId,
                commandId,
                commandName: command.name,
                parameters,
                timestamp: startTime,
                duration,
                success: true,
                result,
                userId: session.userId
            };

            this.addToHistory(historyEntry);
            session.commandHistory.push(historyEntry);

            this.logger.info(`명령 실행 완료: ${command.name} (${duration}ms)`);
            this.emit('command_executed', { session, command, result, historyEntry });

            return result;

        } catch (error) {
            const duration = Date.now() - startTime;
            const errorMessage = error instanceof Error ? error.message : String(error);

            // 실패 히스토리 기록
            const historyEntry: ControlHistoryEntry = {
                id: historyId,
                sessionId,
                commandId,
                commandName: this.commands.get(commandId)?.name || 'unknown',
                parameters,
                timestamp: startTime,
                duration,
                success: false,
                error: errorMessage,
                userId: this.sessions.get(sessionId)?.userId || 'unknown'
            };

            this.addToHistory(historyEntry);

            const session = this.sessions.get(sessionId);
            if (session) {
                session.commandHistory.push(historyEntry);
            }

            this.logger.error(`명령 실행 실패: ${commandId} - ${errorMessage}`);
            this.emit('command_error', { sessionId, commandId, error: errorMessage, historyEntry });

            throw error;
        }
    }

    /**
     * 명령 매개변수 검증
     */
    private validateCommandParameters(command: ControlCommand, parameters: any): void {
        for (const param of command.parameters) {
            const value = parameters[param.name];

            // 필수 매개변수 검사
            if (param.required && (value === undefined || value === null)) {
                throw new Error(`필수 매개변수가 누락되었습니다: ${param.name}`);
            }

            // 타입 검사
            if (value !== undefined && value !== null) {
                if (!this.validateParameterType(value, param.type)) {
                    throw new Error(`매개변수 타입이 잘못되었습니다: ${param.name} (expected: ${param.type})`);
                }
            }

            // 옵션 검사
            if (param.options && value !== undefined && !param.options.includes(value)) {
                throw new Error(`매개변수 값이 허용된 옵션에 없습니다: ${param.name}`);
            }
        }
    }

    /**
     * 매개변수 타입 검증
     */
    private validateParameterType(value: any, expectedType: string): boolean {
        switch (expectedType) {
            case 'string':
                return typeof value === 'string';
            case 'number':
                return typeof value === 'number' && !isNaN(value);
            case 'boolean':
                return typeof value === 'boolean';
            case 'array':
                return Array.isArray(value);
            case 'object':
                return typeof value === 'object' && value !== null && !Array.isArray(value);
            default:
                return true;
        }
    }

    /**
     * 권한 그룹 설정
     */
    public setPermissionGroup(groupName: string, permissions: string[]): void {
        this.permissionGroups.set(groupName, permissions);
        this.logger.info(`권한 그룹 설정: ${groupName}`);
        this.emit('permission_group_set', { groupName, permissions });
    }

    /**
     * 사용자 권한 설정
     */
    public setUserPermissions(userId: string, permissions: string[]): void {
        this.userPermissions.set(userId, permissions);
        this.logger.info(`사용자 권한 설정: ${userId}`);
        this.emit('user_permissions_set', { userId, permissions });
    }

    /**
     * 사용자에게 그룹 권한 부여
     */
    public assignUserToGroup(userId: string, groupName: string): void {
        const groupPermissions = this.permissionGroups.get(groupName);
        if (!groupPermissions) {
            throw new Error(`권한 그룹을 찾을 수 없습니다: ${groupName}`);
        }

        const currentPermissions = this.userPermissions.get(userId) || [];
        const newPermissions = [...new Set([...currentPermissions, ...groupPermissions])];
        
        this.userPermissions.set(userId, newPermissions);
        this.logger.info(`사용자 그룹 할당: ${userId} -> ${groupName}`);
        this.emit('user_assigned_to_group', { userId, groupName, permissions: newPermissions });
    }

    /**
     * 시스템 상태 업데이트
     */
    private updateSystemState(): void {
        this.currentState = {
            systemStatus: this.isEnabled ? 'running' : 'paused',
            activeWorkflows: this.getActiveWorkflowsCount(),
            totalCommands: this.commands.size,
            activeSessions: this.sessions.size,
            lastCommand: this.getLastCommand(),
            systemMetrics: this.getSystemMetrics()
        };

        this.emit('state_updated', { state: this.currentState });
    }

    /**
     * 활성 워크플로우 수 조회
     */
    private getActiveWorkflowsCount(): number {
        // 실제 구현에서는 워크플로우 엔진에서 상태 조회
        return 0;
    }

    /**
     * 마지막 명령 정보 조회
     */
    private getLastCommand(): ControlState['lastCommand'] {
        if (this.history.length === 0) return undefined;

        const last = this.history[this.history.length - 1];
        if (!last) return undefined;
        
        return {
            name: last.commandName,
            timestamp: last.timestamp,
            success: last.success
        };
    }

    /**
     * 시스템 메트릭 조회
     */
    private getSystemMetrics(): ControlState['systemMetrics'] {
        // 실제 구현에서는 시스템 메트릭 수집
        return {
            cpu: Math.random() * 100,
            memory: Math.random() * 100,
            disk: Math.random() * 100,
            network: Math.random() * 100
        };
    }

    /**
     * 비활성 세션 정리
     */
    private cleanupInactiveSessions(): void {
        const cutoffTime = Date.now() - (30 * 60 * 1000); // 30분 전
        const sessionsToRemove: string[] = [];

        for (const [sessionId, session] of this.sessions.entries()) {
            if (session.lastActivity < cutoffTime) {
                sessionsToRemove.push(sessionId);
            }
        }

        for (const sessionId of sessionsToRemove) {
            const session = this.sessions.get(sessionId);
            if (session) {
                session.isActive = false;
                this.sessions.delete(sessionId);
                this.logger.info(`비활성 세션 정리: ${session.userName} (${sessionId})`);
                this.emit('session_cleaned_up', { session });
            }
        }

        if (sessionsToRemove.length > 0) {
            this.updateSystemState();
        }
    }

    /**
     * 기본 명령들 설정
     */
    private setupDefaultCommands(): void {
        // 시스템 상태 조회 명령
        this.registerCommand({
            id: 'system.status',
            name: '시스템 상태 조회',
            description: '현재 시스템 상태를 조회합니다',
            category: 'system',
            parameters: [],
            handler: async () => this.currentState,
            permissions: ['system.read'],
            enabled: true
        });

        // 워크플로우 목록 조회 명령
        this.registerCommand({
            id: 'workflow.list',
            name: '워크플로우 목록',
            description: '등록된 워크플로우 목록을 조회합니다',
            category: 'workflow',
            parameters: [
                {
                    name: 'status',
                    type: 'string',
                    required: false,
                    description: '필터링할 상태',
                    options: ['running', 'stopped', 'paused', 'error']
                }
            ],
            handler: async (params) => {
                // 실제 구현에서는 워크플로우 엔진에서 목록 조회
                return { workflows: [], filter: params.status };
            },
            permissions: ['workflow.read'],
            enabled: true
        });

        // 명령 히스토리 조회
        this.registerCommand({
            id: 'control.history',
            name: '명령 히스토리',
            description: '최근 실행된 명령 히스토리를 조회합니다',
            category: 'monitoring',
            parameters: [
                {
                    name: 'limit',
                    type: 'number',
                    required: false,
                    description: '조회할 항목 수',
                    default: 50
                }
            ],
            handler: async (params) => {
                const limit = params.limit || 50;
                return this.history.slice(-limit);
            },
            permissions: ['control.read'],
            enabled: true
        });
    }

    /**
     * 기본 권한 설정
     */
    private setupDefaultPermissions(): void {
        // 관리자 그룹
        this.setPermissionGroup('admin', [
            'system.read', 'system.write',
            'workflow.read', 'workflow.write', 'workflow.execute',
            'control.read', 'control.write',
            'debug.read', 'debug.write',
            'monitoring.read', 'monitoring.write',
            'configuration.read', 'configuration.write'
        ]);

        // 운영자 그룹
        this.setPermissionGroup('operator', [
            'system.read',
            'workflow.read', 'workflow.execute',
            'control.read',
            'monitoring.read'
        ]);

        // 읽기 전용 그룹
        this.setPermissionGroup('viewer', [
            'system.read',
            'workflow.read',
            'monitoring.read'
        ]);
    }

    /**
     * 히스토리에 항목 추가
     */
    private addToHistory(entry: ControlHistoryEntry): void {
        this.history.push(entry);
        
        // 히스토리 크기 제한
        if (this.history.length > this.config.maxHistoryEntries) {
            this.history.shift();
        }
    }

    /**
     * 세션 ID 생성
     */
    private generateSessionId(): string {
        return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 히스토리 ID 생성
     */
    private generateHistoryId(): string {
        return `cmd_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 활성화/비활성화
     */
    public setEnabled(enabled: boolean): void {
        this.isEnabled = enabled;
        this.updateSystemState();
        this.logger.info(`ControlPanel ${enabled ? '활성화' : '비활성화'}`);
        this.emit('enabled_changed', { enabled });
    }

    /**
     * 설정 업데이트
     */
    public updateConfig(newConfig: Partial<ControlPanelConfig>): void {
        Object.assign(this.config, newConfig);
        this.logger.info('ControlPanel 설정 업데이트');
        this.emit('config_updated', { config: this.config });
    }

    /**
     * 현재 상태 반환
     */
    public getState(): ControlState {
        return { ...this.currentState };
    }

    /**
     * 활성 세션 목록 조회
     */
    public getActiveSessions(): ControlSession[] {
        return Array.from(this.sessions.values()).filter(session => session.isActive);
    }

    /**
     * 등록된 명령 목록 조회
     */
    public getCommands(category?: string): ControlCommand[] {
        const commands = Array.from(this.commands.values());
        return category ? commands.filter(cmd => cmd.category === category) : commands;
    }

    /**
     * 명령 히스토리 조회
     */
    public getHistory(filter?: {
        sessionId?: string;
        commandId?: string;
        userId?: string;
        success?: boolean;
        limit?: number;
    }): ControlHistoryEntry[] {
        let filtered = this.history;

        if (filter) {
            if (filter.sessionId) {
                filtered = filtered.filter(h => h.sessionId === filter.sessionId);
            }
            if (filter.commandId) {
                filtered = filtered.filter(h => h.commandId === filter.commandId);
            }
            if (filter.userId) {
                filtered = filtered.filter(h => h.userId === filter.userId);
            }
            if (filter.success !== undefined) {
                filtered = filtered.filter(h => h.success === filter.success);
            }
            if (filter.limit) {
                filtered = filtered.slice(-filter.limit);
            }
        }

        return filtered.sort((a, b) => b.timestamp - a.timestamp);
    }

    /**
     * 정리 작업
     */
    public async cleanup(): Promise<void> {
        // 인터벌 정리
        if (this.statusUpdateInterval) {
            clearInterval(this.statusUpdateInterval);
        }
        if (this.sessionCleanupInterval) {
            clearInterval(this.sessionCleanupInterval);
        }

        // 모든 세션 종료
        for (const sessionId of this.sessions.keys()) {
            await this.endSession(sessionId);
        }

        this.commands.clear();
        this.sessions.clear();
        this.history.length = 0;
        this.permissionGroups.clear();
        this.userPermissions.clear();

        this.logger.info('ControlPanel 정리 완료');
        this.emit('cleanup');
    }
}