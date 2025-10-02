// Universal Workflow Engine - Remote Debug Client (초안)
// 설계문서 기반, WebSocket 클라이언트 및 요청/응답 관리

import { WebSocket } from 'ws';

export interface BreakpointLocation {
    file: string;
    line: number;
}

export interface Breakpoint {
    id: string;
    location: BreakpointLocation;
}

interface PendingRequest {
    resolve: (value: any) => void;
    reject: (reason?: any) => void;
}

export class RemoteDebugClient {
    private socket!: WebSocket;
    private pendingRequests: Map<string, PendingRequest> = new Map();
    private eventHandlers: Map<string, Function[]> = new Map();

    async connect(url: string, token: string): Promise<void> {
        return new Promise((resolve, reject) => {
            console.log(`[RemoteDebugClient] Connecting to ${url}`);
            this.socket = new WebSocket(url, [token]); // 토큰을 프로토콜로 전달(예시)
            this.socket.onopen = () => {
                console.log('[RemoteDebugClient] Connection opened');
                this.setupMessageHandler();
                resolve();
            };
            this.socket.onerror = (err) => {
                console.error('[RemoteDebugClient] Connection error:', err);
                reject(err);
            };
        });
    }

    async attachToWorkflow(workflowInstanceId: string): Promise<void> {
        return this.sendRequest('attach', { targetId: workflowInstanceId });
    }

    async setBreakpoint(breakpointId: string): Promise<void> {
        return this.sendRequest('setBreakpoint', { breakpointId });
    }

    private sendRequest(method: string, params?: any, timeoutMs: number = 30000): Promise<any> {
        const id = Math.random().toString(36).slice(2);
        return new Promise((resolve, reject) => {
            console.log(`[RemoteDebugClient] Sending request: ${method}`, params);
            this.pendingRequests.set(id, { resolve, reject });
            this.socket.send(JSON.stringify({ id, method, params }));
            setTimeout(() => {
                if (this.pendingRequests.has(id)) {
                    this.pendingRequests.delete(id);
                    reject(new Error('Request timeout'));
                }
            }, timeoutMs);
        });
    }

    private setupMessageHandler() {
        this.socket.on('message', (data) => {
            const msg = JSON.parse(data.toString());
            if (msg.id && this.pendingRequests.has(msg.id)) {
                const { resolve, reject } = this.pendingRequests.get(msg.id)!;
                this.pendingRequests.delete(msg.id);
                if (msg.error) reject(msg.error);
                else resolve(msg.result);
            } else if (msg.event) {
                this.emit(msg.event, msg.data);
            }
        });
    }

    on(event: string, handler: Function) {
        if (!this.eventHandlers.has(event)) this.eventHandlers.set(event, []);
        this.eventHandlers.get(event)!.push(handler);
    }

    private emit(event: string, data: any) {
        if (this.eventHandlers.has(event)) {
            for (const handler of this.eventHandlers.get(event)!) {
                handler(data);
            }
        }
    }
}
