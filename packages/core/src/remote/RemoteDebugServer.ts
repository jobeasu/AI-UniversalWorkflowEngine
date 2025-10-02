// Universal Workflow Engine - Remote Debug Server (초안)
// 설계문서 기반, WebSocket 서버 및 세션 관리

import { WebSocketServer, WebSocket } from 'ws';
import { WorkflowEngine } from '../engine/WorkflowEngine';
import { DebugSession } from '../debug/DebugSession';

export interface RemoteDebugConfig {
    port: number;
    host: string;
    authentication: IAuthenticationProvider;
}

export interface IAuthenticationProvider {
    verify(token: string): Promise<any>;
}

export class RemoteDebugSession {
    id: string;
    debugSession: DebugSession | null = null;
    private socket: WebSocket;
    private eventHandlers: Map<string, Function[]> = new Map();
    constructor(socket: WebSocket) {
        this.socket = socket;
        this.id = Math.random().toString(36).slice(2);
        this.setupMessageHandler();
    }
    on(event: string, handler: Function) {
        if (!this.eventHandlers.has(event)) this.eventHandlers.set(event, []);
        this.eventHandlers.get(event)!.push(handler);
    }
    emit(event: string, data: any) {
        if (this.eventHandlers.has(event)) {
            for (const handler of this.eventHandlers.get(event)!) {
                handler(data);
            }
        }
    }
    sendError(msg: string) {
        this.socket.send(JSON.stringify({ error: msg }));
    }
    send(event: string, data: any) {
        this.socket.send(JSON.stringify({ event, data }));
    }
    sendResponse(id: string, result?: any, error?: string) {
        if (error) {
            this.socket.send(JSON.stringify({ id, error }));
        } else {
            this.socket.send(JSON.stringify({ id, result: result || true }));
        }
    }
    async attach(target: { processInstanceId: string }) {
        // 실제 DebugSession 생성 및 연결
        this.debugSession = new DebugSession(this.id, target.processInstanceId);
        // 브레이크포인트 hit 등 이벤트 발생 시 클라이언트로 전송
        this.debugSession.onEvent((evt) => {
            this.send('debugEvent', evt);
        });
    }
    async setBreakpoint(breakpointId: string) {
        if (this.debugSession) {
            this.debugSession.addBreakpoint(breakpointId);
        }
    }
    // 테스트 편의를 위해 외부에서 hitBreakpoint를 직접 호출할 수 있도록 메서드 노출
    hitBreakpoint(breakpointId: string) {
        if (this.debugSession) {
            this.debugSession.hitBreakpoint(breakpointId);
        }
    }
    async continue() {
        if (this.debugSession) {
            await this.debugSession.continue();
        }
    }
    private setupMessageHandler() {
        this.socket.on('message', (msg) => {
            try {
                const parsed = JSON.parse(msg.toString());
                if (parsed.method && this.eventHandlers.has(parsed.method)) {
                    // 요청 ID를 params에 포함시켜 핸들러에 전달
                    this.emit(parsed.method, { ...parsed.params, _requestId: parsed.id });
                }
            } catch (e) {}
        });
    }
}

/**
 * @public
 */
export class RemoteDebugServer {
    private server: WebSocketServer;
    private sessions: Map<string, RemoteDebugSession>;
    private authentication: IAuthenticationProvider;
    private workflowEngine: WorkflowEngine;

    constructor(config: RemoteDebugConfig & { workflowEngine: WorkflowEngine }) {
        this.server = new WebSocketServer({
            port: config.port,
            host: config.host
        });
        this.sessions = new Map();
        this.authentication = config.authentication;
        this.workflowEngine = config.workflowEngine;
        this.setupServer();
    }

    private setupServer(): void {
        this.server.on('connection', async (socket: WebSocket, request: any) => {
            console.log('[RemoteDebugServer] New WebSocket connection');
            try {
                // 인증
                const token = this.extractToken(request);
                const user = await this.authentication.verify(token);
                if (!user) {
                    socket.close(1008, 'Unauthorized');
                    return;
                }
                // 세션 생성
                const session = new RemoteDebugSession(socket);
                this.sessions.set(session.id, session);
                // 메시지 핸들러 설정
                this.setupSessionHandlers(session);
            } catch (error) {
                socket.close(1011, 'Server error');
            }
        });
    }

    private extractToken(_: any): string {
        // TODO: 헤더에서 토큰 추출
        return '';
    }

    private setupSessionHandlers(session: RemoteDebugSession): void {
        session.on('attach', async (params: any) => {
            console.log('[RemoteDebugServer] Attach request received:', params);
            const debugTarget = await this.findDebugTarget(params.targetId);
            if (!debugTarget) {
                session.sendError('Target not found');
                if (params._requestId) session.sendResponse(params._requestId, null, 'Target not found');
                return;
            }
            await session.attach(debugTarget);
            if (params._requestId) session.sendResponse(params._requestId);
        });
        session.on('setBreakpoint', async (params: any) => {
            console.log('[RemoteDebugServer] setBreakpoint request received:', params);
            if (params && params.breakpointId) {
                await session.setBreakpoint(params.breakpointId);
            }
            if (params._requestId) session.sendResponse(params._requestId);
        });
        session.on('continue', async () => {
            await session.continue();
        });
        // ... 기타 디버그 명령
    }

    private async findDebugTarget(targetId: string): Promise<{ processInstanceId: string } | null> {
        // 실제 워크플로우 엔진에서 인스턴스 조회
        const result = await this.workflowEngine.getProcessInstance(targetId);
        if (result.success && result.value) {
            return { processInstanceId: result.value.id };
        }
        return null;
    }

    public close(): void {
        this.server.close();
    }
}
