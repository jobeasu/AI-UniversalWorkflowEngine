/**
 * VisualDebugger.ts
 * 시각적 디버거
 * GUI 기반 디버깅 인터페이스
 */

import { EventEmitter } from 'events';
import { Logger } from '../utils/SimpleLogger';

export interface VisualizationConfig {
    webUIPort: number;
    updateInterval: number;
    maxConnections: number;
    enableRealTimeUpdates: boolean;
    theme: 'light' | 'dark' | 'auto';
}

export interface DebugVisualizationData {
    workflowState: {
        id: string;
        name: string;
        status: 'running' | 'paused' | 'completed' | 'error';
        currentNode?: string;
        executionTime: number;
        totalNodes: number;
        completedNodes: number;
    };
    nodeStates: Map<string, NodeVisualizationState>;
    connections: ConnectionVisualization[];
    breakpoints: BreakpointVisualization[];
    watchedVariables: WatchedVariableVisualization[];
    executionTimeline: ExecutionTimelineEntry[];
}

export interface NodeVisualizationState {
    id: string;
    type: string;
    name: string;
    status: 'pending' | 'running' | 'completed' | 'error' | 'paused';
    position: { x: number; y: number };
    inputs: Record<string, any>;
    outputs: Record<string, any>;
    executionTimeMs?: number;
    errorMessage?: string;
    breakpointActive?: boolean;
}

export interface ConnectionVisualization {
    id: string;
    fromNodeId: string;
    toNodeId: string;
    fromPort: string;
    toPort: string;
    dataType: string;
    isActive: boolean;
    lastDataFlow?: Date;
}

export interface BreakpointVisualization {
    id: string;
    nodeId: string;
    type: 'step' | 'conditional' | 'data';
    condition?: string;
    isActive: boolean;
    hitCount: number;
    createdAt: Date;
}

export interface WatchedVariableVisualization {
    id: string;
    name: string;
    nodeId: string;
    currentValue: any;
    previousValue?: any;
    valueHistory: Array<{ value: any; timestamp: Date }>;
    type: string;
}

export interface ExecutionTimelineEntry {
    timestamp: Date;
    nodeId: string;
    event: 'start' | 'complete' | 'error' | 'pause' | 'resume';
    duration?: number;
    data?: any;
}

export interface WebSocketClient {
    id: string;
    socket: any; // WebSocket 타입 (모킹)
    connectedAt: Date;
    lastActivity: Date;
    subscriptions: string[];
}

export class VisualDebugger extends EventEmitter {
    private config: VisualizationConfig;
    private logger: Logger;
    private isInitialized = false;
    private webServer: any; // HTTP 서버 (모킹)
    private connectedClients: Map<string, WebSocketClient> = new Map();
    private visualizationData: DebugVisualizationData;
    private updateInterval?: NodeJS.Timeout;

    constructor(config: Partial<VisualizationConfig> = {}) {
        super();
        this.config = {
            webUIPort: 3001,
            updateInterval: 1000,
            maxConnections: 10,
            enableRealTimeUpdates: true,
            theme: 'dark',
            ...config
        };
        this.logger = new Logger('VisualDebugger');
        
        // 초기 시각화 데이터 설정
        this.visualizationData = {
            workflowState: {
                id: '',
                name: '',
                status: 'completed',
                executionTime: 0,
                totalNodes: 0,
                completedNodes: 0
            },
            nodeStates: new Map(),
            connections: [],
            breakpoints: [],
            watchedVariables: [],
            executionTimeline: []
        };
    }

    /**
     * 시각적 디버거 초기화
     */
    async initialize(): Promise<void> {
        if (this.isInitialized) {
            this.logger.warn('VisualDebugger가 이미 초기화됨');
            return;
        }

        try {
            // 웹 서버 시작 (모킹)
            await this.startWebServer();
            
            // WebSocket 서버 시작 (모킹)
            await this.startWebSocketServer();
            
            // 실시간 업데이트 시작
            if (this.config.enableRealTimeUpdates) {
                this.startRealTimeUpdates();
            }

            this.isInitialized = true;
            this.logger.info(`VisualDebugger 초기화 완료 (포트: ${this.config.webUIPort})`);
            this.emit('initialized', { port: this.config.webUIPort });
        } catch (error) {
            this.logger.error('VisualDebugger 초기화 실패:', error);
            throw error;
        }
    }

    /**
     * 워크플로우 상태 업데이트
     */
    updateWorkflowState(workflowState: Partial<DebugVisualizationData['workflowState']>): void {
        this.visualizationData.workflowState = {
            ...this.visualizationData.workflowState,
            ...workflowState
        };

        this.broadcastUpdate('workflowState', this.visualizationData.workflowState);
        this.emit('workflowStateUpdated', this.visualizationData.workflowState);
    }

    /**
     * 노드 상태 업데이트
     */
    updateNodeState(nodeId: string, nodeState: Partial<NodeVisualizationState>): void {
        const existingState = this.visualizationData.nodeStates.get(nodeId);
        const newState: NodeVisualizationState = {
            id: nodeId,
            type: 'unknown',
            name: nodeId,
            status: 'pending',
            position: { x: 0, y: 0 },
            inputs: {},
            outputs: {},
            ...existingState,
            ...nodeState
        };

        this.visualizationData.nodeStates.set(nodeId, newState);
        
        // 실행 타임라인에 추가
        if (nodeState.status) {
            this.addTimelineEntry({
                timestamp: new Date(),
                nodeId,
                event: this.getTimelineEventFromStatus(nodeState.status),
                data: { status: nodeState.status }
            });
        }

        this.broadcastUpdate('nodeState', { nodeId, state: newState });
        this.emit('nodeStateUpdated', { nodeId, state: newState });
    }

    /**
     * 연결 상태 업데이트
     */
    updateConnections(connections: ConnectionVisualization[]): void {
        this.visualizationData.connections = connections;
        this.broadcastUpdate('connections', connections);
        this.emit('connectionsUpdated', connections);
    }

    /**
     * 브레이크포인트 추가
     */
    addBreakpoint(breakpoint: Omit<BreakpointVisualization, 'id' | 'hitCount' | 'createdAt'>): string {
        const id = `bp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const newBreakpoint: BreakpointVisualization = {
            id,
            hitCount: 0,
            createdAt: new Date(),
            ...breakpoint
        };

        this.visualizationData.breakpoints.push(newBreakpoint);
        this.broadcastUpdate('breakpointAdded', newBreakpoint);
        this.emit('breakpointAdded', newBreakpoint);

        return id;
    }

    /**
     * 브레이크포인트 제거
     */
    removeBreakpoint(breakpointId: string): boolean {
        const index = this.visualizationData.breakpoints.findIndex(bp => bp.id === breakpointId);
        if (index === -1) {
            this.logger.warn(`존재하지 않는 브레이크포인트: ${breakpointId}`);
            return false;
        }

        const removed = this.visualizationData.breakpoints.splice(index, 1)[0];
        this.broadcastUpdate('breakpointRemoved', removed);
        this.emit('breakpointRemoved', removed);

        return true;
    }

    /**
     * 감시 변수 추가
     */
    addWatchedVariable(variable: Omit<WatchedVariableVisualization, 'id' | 'valueHistory'>): string {
        const id = `watch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const watchedVariable: WatchedVariableVisualization = {
            id,
            valueHistory: [{ value: variable.currentValue, timestamp: new Date() }],
            ...variable
        };

        this.visualizationData.watchedVariables.push(watchedVariable);
        this.broadcastUpdate('watchVariableAdded', watchedVariable);
        this.emit('watchVariableAdded', watchedVariable);

        return id;
    }

    /**
     * 감시 변수 값 업데이트
     */
    updateWatchedVariable(watchId: string, newValue: any): void {
        const variable = this.visualizationData.watchedVariables.find(v => v.id === watchId);
        if (!variable) {
            this.logger.warn(`존재하지 않는 감시 변수: ${watchId}`);
            return;
        }

        variable.previousValue = variable.currentValue;
        variable.currentValue = newValue;
        variable.valueHistory.push({ value: newValue, timestamp: new Date() });

        // 이력 크기 제한
        if (variable.valueHistory.length > 100) {
            variable.valueHistory = variable.valueHistory.slice(-50);
        }

        this.broadcastUpdate('watchVariableUpdated', variable);
        this.emit('watchVariableUpdated', variable);
    }

    /**
     * 현재 시각화 데이터 반환
     */
    getVisualizationData(): DebugVisualizationData {
        return JSON.parse(JSON.stringify(this.visualizationData));
    }

    /**
     * 연결된 클라이언트 수 반환
     */
    getConnectedClientsCount(): number {
        return this.connectedClients.size;
    }

    /**
     * 시각적 디버거 종료
     */
    async shutdown(): Promise<void> {
        if (!this.isInitialized) return;

        try {
            // 실시간 업데이트 중지
            if (this.updateInterval) {
                clearInterval(this.updateInterval);
                this.updateInterval = undefined;
            }

            // 모든 클라이언트 연결 종료
            for (const client of this.connectedClients.values()) {
                if (client.socket && typeof client.socket.close === 'function') {
                    client.socket.close();
                }
            }
            this.connectedClients.clear();

            // 웹 서버 종료 (모킹)
            if (this.webServer && typeof this.webServer.close === 'function') {
                await new Promise<void>((resolve) => {
                    this.webServer.close(() => resolve());
                });
            }

            this.isInitialized = false;
            this.logger.info('VisualDebugger 종료 완료');
            this.emit('shutdown');
        } catch (error) {
            this.logger.error('VisualDebugger 종료 중 오류:', error);
            throw error;
        }
    }

    /**
     * 웹 서버 시작 (모킹)
     */
    private async startWebServer(): Promise<void> {
        // 실제로는 Express 서버나 다른 HTTP 서버를 시작
        this.webServer = {
            port: this.config.webUIPort,
            close: (callback: () => void) => callback(),
            // 모킹된 서버 객체
        };

        this.logger.info(`웹 UI 서버 시작: http://localhost:${this.config.webUIPort}`);
    }

    /**
     * WebSocket 서버 시작 (모킹)
     */
    private async startWebSocketServer(): Promise<void> {
        // 실제로는 WebSocket 서버를 시작
        // 모킹된 WebSocket 서버 설정

        this.setupWebSocketHandlers();
        this.logger.info('WebSocket 서버 시작 완료');
    }

    /**
     * WebSocket 이벤트 핸들러 설정
     */
    private setupWebSocketHandlers(): void {
        // 클라이언트 연결 처리 (모킹)
        setTimeout(() => {
            this.handleClientConnection();
        }, 1000);
    }

    /**
     * 클라이언트 연결 처리 (모킹)
     */
    private handleClientConnection(): void {
        const clientId = `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        if (this.connectedClients.size >= this.config.maxConnections) {
            this.logger.warn('최대 연결 수 초과');
            return;
        }

        const client: WebSocketClient = {
            id: clientId,
            socket: {
                send: (_data: string) => {
                    // 모킹된 WebSocket send
                },
                close: () => {
                    // 모킹된 WebSocket close
                }
            },
            connectedAt: new Date(),
            lastActivity: new Date(),
            subscriptions: []
        };

        this.connectedClients.set(clientId, client);
        this.logger.info(`클라이언트 연결: ${clientId}`);
        this.emit('clientConnected', client);

        // 초기 데이터 전송
        this.sendToClient(clientId, 'initialData', this.visualizationData);
    }

    /**
     * 실시간 업데이트 시작
     */
    private startRealTimeUpdates(): void {
        this.updateInterval = setInterval(() => {
            this.processRealTimeUpdates();
        }, this.config.updateInterval);
    }

    /**
     * 실시간 업데이트 처리
     */
    private processRealTimeUpdates(): void {
        // 연결된 클라이언트들에게 주기적 업데이트 전송
        const updateData = {
            timestamp: new Date(),
            connectedClients: this.connectedClients.size,
            workflowStatus: this.visualizationData.workflowState.status
        };

        this.broadcastUpdate('heartbeat', updateData);
    }

    /**
     * 모든 클라이언트에게 업데이트 브로드캐스트
     */
    private broadcastUpdate(type: string, data: any): void {
        const message = JSON.stringify({ type, data, timestamp: new Date() });
        
        for (const client of this.connectedClients.values()) {
            try {
                if (client.socket && typeof client.socket.send === 'function') {
                    client.socket.send(message);
                    client.lastActivity = new Date();
                }
            } catch (error) {
                this.logger.error(`클라이언트 ${client.id}에게 메시지 전송 실패:`, error);
            }
        }
    }

    /**
     * 특정 클라이언트에게 메시지 전송
     */
    private sendToClient(clientId: string, type: string, data: any): void {
        const client = this.connectedClients.get(clientId);
        if (!client) return;

        const message = JSON.stringify({ type, data, timestamp: new Date() });
        
        try {
            if (client.socket && typeof client.socket.send === 'function') {
                client.socket.send(message);
                client.lastActivity = new Date();
            }
        } catch (error) {
            this.logger.error(`클라이언트 ${clientId}에게 메시지 전송 실패:`, error);
        }
    }

    /**
     * 타임라인 엔트리 추가
     */
    private addTimelineEntry(entry: ExecutionTimelineEntry): void {
        this.visualizationData.executionTimeline.push(entry);
        
        // 타임라인 크기 제한
        if (this.visualizationData.executionTimeline.length > 1000) {
            this.visualizationData.executionTimeline = this.visualizationData.executionTimeline.slice(-500);
        }
    }

    /**
     * 노드 상태에서 타임라인 이벤트 유형 변환
     */
    private getTimelineEventFromStatus(status: string): ExecutionTimelineEntry['event'] {
        switch (status) {
            case 'running':
                return 'start';
            case 'completed':
                return 'complete';
            case 'error':
                return 'error';
            case 'paused':
                return 'pause';
            default:
                return 'start';
        }
    }
}