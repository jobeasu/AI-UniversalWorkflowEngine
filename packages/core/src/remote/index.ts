/**
 * Remote Debugging 엔트리포인트
 * 원격 디버깅 시스템의 모든 구성 요소를 통합 관리
 */

// 핵심 모듈 내보내기
export * from './RemoteDebugServer';
export * from './RemoteDebugClient';

// 추가 유틸리티 및 타입 정의
export interface RemoteDebugConfig {
    server: {
        host: string;
        port: number;
        ssl?: boolean;
        authentication?: {
            enabled: boolean;
            token?: string;
            allowedOrigins?: string[];
        };
    };
    client: {
        reconnectAttempts: number;
        reconnectDelay: number;
        heartbeatInterval: number;
        timeout: number;
    };
    logging: {
        level: 'debug' | 'info' | 'warn' | 'error';
        enableConsole: boolean;
        enableFile?: boolean;
        filePath?: string;
    };
}

export interface RemoteDebugSession {
    id: string;
    clientId: string;
    workflowId?: string;
    startTime: Date; 
    lastActivity: Date;
    status: 'active' | 'paused' | 'terminated';
    breakpoints: string[];
    watchedVariables: string[];
}

export interface RemoteMessage {
    id: string;
    type: 'command' | 'response' | 'event' | 'heartbeat';
    sessionId?: string;
    data: any;
    timestamp: Date;
}

export interface RemoteCommand {
    action: 'start' | 'pause' | 'resume' | 'stop' | 'step' | 'setBreakpoint' | 'removeBreakpoint' | 'getVariables' | 'evaluate';
    workflowId?: string;
    nodeId?: string;
    expression?: string;
    parameters?: Record<string, any>;
}

export interface RemoteEvent {
    type: 'breakpointHit' | 'executionPaused' | 'executionResumed' | 'error' | 'workflowCompleted';
    workflowId?: string;
    nodeId?: string;
    data?: any;
    context?: Record<string, any>;
}

// 기본 설정
export const DEFAULT_REMOTE_DEBUG_CONFIG: RemoteDebugConfig = {
    server: {
        host: 'localhost',
        port: 9229,
        ssl: false,
        authentication: {
            enabled: false,
            allowedOrigins: ['http://localhost:3000', 'http://127.0.0.1:3000']
        }
    },
    client: {
        reconnectAttempts: 5,
        reconnectDelay: 2000,
        heartbeatInterval: 30000,
        timeout: 10000
    },
    logging: {
        level: 'info',
        enableConsole: true,
        enableFile: false
    }
};

// 유틸리티 함수들
export class RemoteDebugUtils {
    /**
     * 안전한 메시지 직렬화
     */
    static serializeMessage(message: RemoteMessage): string {
        try {
            return JSON.stringify(message, (key, value) => {
                // 순환 참조 방지
                if (typeof value === 'object' && value !== null) {
                    if (value.__serialized) return '[Circular]';
                    value.__serialized = true;
                }
                return value;
            });
        } catch (error) {
            return JSON.stringify({
                ...message,
                data: '[Serialization Error]',
                error: error instanceof Error ? error.message : String(error)
            });
        }
    }

    /**
     * 메시지 역직렬화
     */
    static deserializeMessage(data: string): RemoteMessage | null {
        try {
            const parsed = JSON.parse(data);
            return {
                id: parsed.id || this.generateId(),
                type: parsed.type || 'event',
                sessionId: parsed.sessionId,
                data: parsed.data,
                timestamp: parsed.timestamp ? new Date(parsed.timestamp) : new Date()
            };
        } catch (error) {
            console.error('메시지 역직렬화 실패:', error);
            return null;
        }
    }

    /**
     * 고유 ID 생성
     */
    static generateId(): string {
        return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 세션 ID 생성
     */
    static generateSessionId(clientId: string): string {
        return `session-${clientId}-${Date.now()}`;
    }

    /**
     * 안전한 표현식 평가 (기본 검증)
     */
    static validateExpression(expression: string): boolean {
        // 위험한 패턴 검사
        const dangerousPatterns = [
            /require\s*\(/,
            /import\s*\(/,
            /eval\s*\(/,
            /Function\s*\(/,
            /process\./,
            /global\./,
            /__dirname/,
            /__filename/,
            /fs\./,
            /child_process/
        ];

        return !dangerousPatterns.some(pattern => pattern.test(expression));
    }

    /**
     * WebSocket 연결 상태 확인
     */
    static isWebSocketReady(ws: any): boolean {
        return ws && ws.readyState === 1; // WebSocket.OPEN
    }

    /**
     * 에러 정보 안전하게 추출
     */
    static extractErrorInfo(error: any): { message: string; stack?: string; type: string } {
        if (error instanceof Error) {
            return {
                message: error.message,
                stack: error.stack,
                type: error.constructor.name
            };
        }
        
        return {
            message: String(error),
            type: 'Unknown'
        };
    }

    /**
     * 디버그 컨텍스트 생성
     */
    static createDebugContext(workflowId: string, nodeId?: string, variables?: Record<string, any>): Record<string, any> {
        return {
            workflowId,
            nodeId: nodeId || 'unknown',
            timestamp: new Date().toISOString(),
            variables: variables || {},
            callStack: this.getCurrentCallStack(),
            memoryUsage: this.getMemoryUsage()
        };
    }

    /**
     * 현재 호출 스택 정보 (시뮬레이션)
     */
    private static getCurrentCallStack(): string[] {
        return [
            'WorkflowEngine.execute()',
            'NodeExecutor.run()',
            'ComponentManager.executeComponent()',
            'RemoteDebugSession.handleBreakpoint()'
        ];
    }

    /**
     * 메모리 사용량 정보
     */
    private static getMemoryUsage(): { used: number; total: number; percentage: number } {
        if (typeof process !== 'undefined' && process.memoryUsage) {
            const usage = process.memoryUsage();
            return {
                used: usage.heapUsed,
                total: usage.heapTotal,
                percentage: Math.round((usage.heapUsed / usage.heapTotal) * 100)
            };
        }
        
        // 브라우저 환경 또는 시뮬레이션
        return {
            used: Math.floor(Math.random() * 50) + 10, // 10-60MB
            total: 100,
            percentage: Math.floor(Math.random() * 60) + 20 // 20-80%
        };
    }
}

// 상수 정의
export const REMOTE_DEBUG_EVENTS = {
    CONNECTED: 'connected',
    DISCONNECTED: 'disconnected',
    SESSION_STARTED: 'sessionStarted',
    SESSION_ENDED: 'sessionEnded',
    BREAKPOINT_HIT: 'breakpointHit',
    EXECUTION_PAUSED: 'executionPaused',
    EXECUTION_RESUMED: 'executionResumed',
    ERROR_OCCURRED: 'errorOccurred',
    HEARTBEAT: 'heartbeat'
} as const;

export const REMOTE_DEBUG_COMMANDS = {
    START_DEBUG: 'startDebug',
    STOP_DEBUG: 'stopDebug',
    PAUSE_EXECUTION: 'pauseExecution',
    RESUME_EXECUTION: 'resumeExecution',
    STEP_OVER: 'stepOver',
    STEP_INTO: 'stepInto',
    STEP_OUT: 'stepOut',
    SET_BREAKPOINT: 'setBreakpoint',
    REMOVE_BREAKPOINT: 'removeBreakpoint',
    GET_VARIABLES: 'getVariables',
    EVALUATE_EXPRESSION: 'evaluateExpression',
    GET_CALL_STACK: 'getCallStack'
} as const;

// 타입 가드 함수들
export function isRemoteCommand(obj: any): obj is RemoteCommand {
    return obj && typeof obj.action === 'string' && 
           Object.values(REMOTE_DEBUG_COMMANDS).includes(obj.action);
}

export function isRemoteEvent(obj: any): obj is RemoteEvent {
    return obj && typeof obj.type === 'string' &&
           ['breakpointHit', 'executionPaused', 'executionResumed', 'error', 'workflowCompleted'].includes(obj.type);
}

export function isRemoteMessage(obj: any): obj is RemoteMessage {
    return obj && typeof obj.id === 'string' && 
           typeof obj.type === 'string' && 
           obj.timestamp instanceof Date;
}

// 디버그 세션 팩토리
export class RemoteDebugSessionFactory {
    static create(clientId: string, workflowId?: string): RemoteDebugSession {
        return {
            id: RemoteDebugUtils.generateSessionId(clientId),
            clientId,
            workflowId,
            startTime: new Date(),
            lastActivity: new Date(),
            status: 'active',
            breakpoints: [],
            watchedVariables: []
        };
    }
}

// 메시지 팩토리
export class RemoteMessageFactory {
    static createCommand(action: string, parameters?: Record<string, any>): RemoteMessage {
        return {
            id: RemoteDebugUtils.generateId(),
            type: 'command',
            data: { action, parameters },
            timestamp: new Date()
        };
    }

    static createResponse(requestId: string, data: any): RemoteMessage {
        return {
            id: RemoteDebugUtils.generateId(),
            type: 'response',
            data: { requestId, ...data },
            timestamp: new Date()
        };
    }

    static createEvent(eventType: string, data?: any): RemoteMessage {
        return {
            id: RemoteDebugUtils.generateId(),
            type: 'event',
            data: { eventType, ...data },
            timestamp: new Date()
        };
    }

    static createHeartbeat(sessionId?: string): RemoteMessage {
        return {
            id: RemoteDebugUtils.generateId(),
            type: 'heartbeat',
            sessionId,
            data: { timestamp: new Date() },
            timestamp: new Date()
        };
    }
}
