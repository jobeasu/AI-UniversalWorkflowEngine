/**
 * DebugSessionManager.ts
 * 디버깅 세션 관리자
 * 다중 디버깅 세션 생명주기 관리
 */

import { EventEmitter } from 'events';
import { Logger } from './utils/SimpleLogger';

export interface DebugSession {
    id: string;
    workflowId: string;
    processId: string;
    userId?: string;
    status: 'active' | 'paused' | 'terminated';
    createdAt: Date;
    lastActivity: Date;
    metadata: {
        debugLevel: string;
        breakpointCount: number;
        watchCount: number;
    };
}

export interface SessionStatistics {
    activeSessions: number;
    totalSessions: number;
    averageSessionDuration: number;
    sessionsCreatedToday: number;
}

export class DebugSessionManager extends EventEmitter {
    private logger: Logger;
    private sessions = new Map<string, DebugSession>();
    private maxSessions: number;
    private sessionTimeout = 3600000; // 1시간
    private cleanupInterval?: NodeJS.Timeout;

    constructor(maxSessions: number = 10) {
        super();
        this.logger = new Logger('DebugSessionManager');
        this.maxSessions = maxSessions;
    }

    async initialize(): Promise<void> {
        this.logger.info('디버깅 세션 매니저 초기화');
        this.startCleanupTimer();
    }

    async createSession(context: any): Promise<string> {
        if (this.sessions.size >= this.maxSessions) {
            throw new Error('최대 세션 수 초과');
        }

        const sessionId = this.generateSessionId();
        const session: DebugSession = {
            id: sessionId,
            workflowId: context.workflowId,
            processId: context.processId,
            userId: context.userId,
            status: 'active',
            createdAt: new Date(),
            lastActivity: new Date(),
            metadata: {
                debugLevel: context.metadata.debugLevel,
                breakpointCount: 0,
                watchCount: 0
            }
        };

        this.sessions.set(sessionId, session);
        this.emit('sessionCreated', { session });
        return sessionId;
    }

    async destroySession(sessionId: string): Promise<void> {
        const session = this.sessions.get(sessionId);
        if (session) {
            session.status = 'terminated';
            this.sessions.delete(sessionId);
            this.emit('sessionDestroyed', { sessionId, session });
        }
    }

    async destroyAllSessions(): Promise<void> {
        const sessionIds = Array.from(this.sessions.keys());
        await Promise.all(sessionIds.map(id => this.destroySession(id)));
    }

    getStatistics(): SessionStatistics {
        const activeSessions = Array.from(this.sessions.values())
            .filter(s => s.status === 'active').length;

        return {
            activeSessions,
            totalSessions: this.sessions.size,
            averageSessionDuration: 0, // 계산 로직 추가 필요
            sessionsCreatedToday: 0 // 계산 로직 추가 필요
        };
    }

    async updateMaxSessions(maxSessions: number): Promise<void> {
        this.maxSessions = maxSessions;
    }

    private generateSessionId(): string {
        return `debug_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private startCleanupTimer(): void {
        this.cleanupInterval = setInterval(() => {
            this.cleanupExpiredSessions();
        }, 300000); // 5분마다
    }

    private cleanupExpiredSessions(): void {
        const now = Date.now();
        for (const [sessionId, session] of this.sessions) {
            if (now - session.lastActivity.getTime() > this.sessionTimeout) {
                this.emit('sessionTimeout', { sessionId, session });
                this.destroySession(sessionId);
            }
        }
    }

    async shutdown(): Promise<void> {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
        }
        await this.destroyAllSessions();
    }
}