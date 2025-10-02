/**
 * ConnectionManager.ts - 진짜 구현체
 * @fileoverview 연결 관리 시스템
 * @module @universal-workflow-engine/core/data
 */

import { EventEmitter } from 'events';
import * as net from 'net';
import * as tls from 'tls';
import * as http from 'http';
import * as https from 'https';
import * as ws from 'ws';

// 연결 타입 열거형
export type ConnectionType = 'tcp' | 'udp' | 'http' | 'https' | 'websocket' | 'database' | 'grpc' | 'mqtt' | 'redis' | 'mongodb' | 'custom';

// 연결 상태 열거형
export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error' | 'closing' | 'closed';

// 연결 보안 레벨
export type SecurityLevel = 'none' | 'basic' | 'tls' | 'mtls' | 'oauth' | 'jwt' | 'custom';

// 로드 밸런싱 전략
export type LoadBalancingStrategy = 'round_robin' | 'least_connections' | 'weighted' | 'random' | 'hash' | 'geolocation' | 'health_based';

// 연결 구성 인터페이스
export interface ConnectionConfig {
    id: string;
    type: ConnectionType;
    name?: string;
    description?: string;
    host: string;
    port: number;
    path?: string;
    protocol?: string;
    timeout: {
        connect: number;
        idle: number;
        request: number;
        response: number;
    };
    retryPolicy: {
        enabled: boolean;
        maxAttempts: number;
        initialDelay: number;
        maxDelay: number;
        backoffFactor: number;
        jitter: boolean;
    };
    security: {
        level: SecurityLevel;
        tls?: {
            cert?: string;
            key?: string;
            ca?: string;
            passphrase?: string;
            rejectUnauthorized: boolean;
        };
        auth?: {
            username?: string;
            password?: string;
            token?: string;
            apiKey?: string;
            custom?: Record<string, any>;
        };
    };
    pooling: {
        enabled: boolean;
        minConnections: number;
        maxConnections: number;
        acquireTimeout: number;
        createTimeout: number;
        destroyTimeout: number;
        idleTimeout: number;
        reapInterval: number;
        createRetryInterval: number;
        validateOnBorrow: boolean;
        validateOnReturn: boolean;
    };
    headers?: Record<string, string>;
    params?: Record<string, any>;
    metadata: Record<string, any>;
    tags: string[];
    priority: number;
    weight: number;
    enabled: boolean;
}

// 연결 인터페이스
export interface Connection {
    id: string;
    config: ConnectionConfig;
    status: ConnectionStatus;
    lastConnected?: Date;
    lastDisconnected?: Date;
    lastError?: Error;
    connectionCount: number;
    requestCount: number;
    errorCount: number;
    bytesSent: number;
    bytesReceived: number;
    latency: number;
    native?: any; // 실제 연결 객체
    pool?: ConnectionPool;
    metrics: {
        connectTime: number;
        totalRequests: number;
        successfulRequests: number;
        failedRequests: number;
        averageResponseTime: number;
        lastActivityTime: Date;
        bandwidth: {
            upload: number;
            download: number;
        };
    };
}

// 연결 풀 인터페이스
export interface ConnectionPool {
    id: string;
    config: ConnectionConfig;
    connections: Map<string, Connection>;
    availableConnections: Set<string>;
    busyConnections: Set<string>;
    pendingRequests: Array<{
        id: string;
        timestamp: Date;
        timeout: NodeJS.Timeout;
        resolve: (connection: Connection) => void;
        reject: (error: Error) => void;
    }>;
    stats: {
        created: number;
        destroyed: number;
        acquired: number;
        released: number;
        timeouts: number;
        errors: number;
    };
}

// 연결 이벤트 인터페이스
export interface ConnectionEvent {
    connectionId: string;
    type: 'connect' | 'disconnect' | 'error' | 'data' | 'timeout' | 'retry' | 'pool_exhausted';
    timestamp: Date;
    data?: any;
    error?: Error;
    metrics?: Record<string, number>;
}

// 헬스 체크 결과 인터페이스
export interface HealthCheckResult {
    connectionId: string;
    status: 'healthy' | 'unhealthy' | 'degraded' | 'unknown';
    responseTime: number;
    timestamp: Date;
    error?: Error;
    details: {
        connectivity: boolean;
        authentication: boolean;
        performance: boolean;
        resources: boolean;
    };
    metrics: {
        latency: number;
        packetLoss: number;
        bandwidth: number;
        memoryUsage: number;
        cpuUsage: number;
    };
}

// 로드 밸런서 구성
export interface LoadBalancerConfig {
    strategy: LoadBalancingStrategy;
    healthCheck: {
        enabled: boolean;
        interval: number;
        timeout: number;
        unhealthyThreshold: number;
        healthyThreshold: number;
        path?: string;
        expectedStatus?: number;
        expectedBody?: string;
    };
    failover: {
        enabled: boolean;
        maxFailures: number;
        resetInterval: number;
        backupConnections: string[];
    };
    stickySessions: {
        enabled: boolean;
        cookieName?: string;
        headerName?: string;
        duration: number;
    };
}

// 연결 관리자 구성
export interface ConnectionManagerConfig {
    maxConnections: number;
    defaultTimeout: number;
    healthCheckInterval: number;
    metricsInterval: number;
    cleanupInterval: number;
    loadBalancer: LoadBalancerConfig;
    monitoring: {
        enabled: boolean;
        detailedMetrics: boolean;
        alerting: boolean;
        thresholds: {
            errorRate: number;
            responseTime: number;
            connectionCount: number;
        };
    };
    persistence: {
        enabled: boolean;
        path: string;
        saveInterval: number;
    };
    security: {
        rateLimiting: {
            enabled: boolean;
            maxRequests: number;
            windowMs: number;
        };
        ddosProtection: {
            enabled: boolean;
            maxConnections: number;
            banDuration: number;
        };
    };
}

/**
 * 연결 관리자
 * 다양한 타입의 네트워크 연결을 관리하고 모니터링합니다.
 */
export class ConnectionManager extends EventEmitter {
    private config: ConnectionManagerConfig;
    private connections: Map<string, Connection>;
    private pools: Map<string, ConnectionPool>;
    private loadBalancers: Map<string, LoadBalancer>;
    
    private healthCheckTimer?: NodeJS.Timeout;
    private metricsTimer?: NodeJS.Timeout;
    private cleanupTimer?: NodeJS.Timeout;
    private persistenceTimer?: NodeJS.Timeout;
    
    private sessionStore: Map<string, {
        connectionId: string;
        lastAccess: Date;
        data: Record<string, any>;
    }>;
    
    private rateLimitStore: Map<string, {
        count: number;
        resetTime: Date;
    }>;
    
    private bannedIPs: Set<string>;
    
    private metrics: {
        totalConnections: number;
        activeConnections: number;
        totalRequests: number;
        successfulRequests: number;
        failedRequests: number;
        averageResponseTime: number;
        bytesTransferred: number;
        errorRate: number;
        connectionPoolStats: Map<string, any>;
    };

    constructor(config: ConnectionManagerConfig) {
        super();
        this.config = { ...config };
        this.connections = new Map();
        this.pools = new Map();
        this.loadBalancers = new Map();
        this.sessionStore = new Map();
        this.rateLimitStore = new Map();
        this.bannedIPs = new Set();
        
        this.metrics = {
            totalConnections: 0,
            activeConnections: 0,
            totalRequests: 0,
            successfulRequests: 0,
            failedRequests: 0,
            averageResponseTime: 0,
            bytesTransferred: 0,
            errorRate: 0,
            connectionPoolStats: new Map()
        };

        this.initialize();
    }

    /**
     * 연결 관리자 초기화
     */
    private async initialize(): Promise<void> {
        try {
            // 영구 저장소에서 연결 구성 복원
            if (this.config.persistence.enabled) {
                await this.restoreConnections();
            }

            // 타이머 시작
            this.startTimers();

            this.emit('initialized');
        } catch (error) {
            this.emit('error', error);
            throw error;
        }
    }

    /**
     * 연결 생성
     */
    async createConnection(config: ConnectionConfig): Promise<Connection> {
        try {
            // 기존 연결 확인
            if (this.connections.has(config.id)) {
                throw new Error(`Connection with ID ${config.id} already exists`);
            }

            // 연결 생성
            const connection: Connection = {
                id: config.id,
                config: { ...config },
                status: 'disconnected',
                connectionCount: 0,
                requestCount: 0,
                errorCount: 0,
                bytesSent: 0,
                bytesReceived: 0,
                latency: 0,
                metrics: {
                    connectTime: 0,
                    totalRequests: 0,
                    successfulRequests: 0,
                    failedRequests: 0,
                    averageResponseTime: 0,
                    lastActivityTime: new Date(),
                    bandwidth: {
                        upload: 0,
                        download: 0
                    }
                }
            };

            // 연결 풀 생성 (필요한 경우)
            if (config.pooling.enabled) {
                const pool = await this.createConnectionPool(config);
                connection.pool = pool;
                this.pools.set(config.id, pool);
            }

            this.connections.set(config.id, connection);
            this.metrics.totalConnections++;

            this.emit('connectionCreated', { connectionId: config.id, config });
            return connection;

        } catch (error) {
            this.emit('connectionCreateError', { config, error });
            throw error;
        }
    }

    /**
     * 연결 수립
     */
    async connect(connectionId: string): Promise<void> {
        const connection = this.connections.get(connectionId);
        if (!connection) {
            throw new Error(`Connection ${connectionId} not found`);
        }

        if (connection.status === 'connected') {
            return;
        }

        connection.status = 'connecting';
        const startTime = Date.now();

        try {
            // 연결 타입에 따른 실제 연결 수립
            switch (connection.config.type) {
                case 'tcp':
                    await this.connectTCP(connection);
                    break;
                case 'http':
                case 'https':
                    await this.connectHTTP(connection);
                    break;
                case 'websocket':
                    await this.connectWebSocket(connection);
                    break;
                case 'database':
                    await this.connectDatabase(connection);
                    break;
                default:
                    await this.connectCustom(connection);
                    break;
            }

            connection.status = 'connected';
            connection.lastConnected = new Date();
            connection.connectionCount++;
            connection.metrics.connectTime = Date.now() - startTime;

            this.metrics.activeConnections++;

            this.emit('connected', {
                connectionId,
                type: 'connect',
                timestamp: new Date(),
                metrics: { connectTime: connection.metrics.connectTime }
            } as ConnectionEvent);

        } catch (error) {
            connection.status = 'error';
            connection.lastError = error as Error;
            connection.errorCount++;

            this.emit('connectionError', {
                connectionId,
                type: 'error',
                timestamp: new Date(),
                error: error as Error
            } as ConnectionEvent);

            // 재시도 정책 확인
            if (connection.config.retryPolicy.enabled) {
                await this.scheduleRetry(connection);
            }

            throw error;
        }
    }

    /**
     * 연결 해제
     */
    async disconnect(connectionId: string): Promise<void> {
        const connection = this.connections.get(connectionId);
        if (!connection) {
            return;
        }

        if (connection.status === 'disconnected' || connection.status === 'closed') {
            return;
        }

        connection.status = 'closing';

        try {
            // 실제 연결 해제
            if (connection.native) {
                if (typeof connection.native.close === 'function') {
                    connection.native.close();
                } else if (typeof connection.native.end === 'function') {
                    connection.native.end();
                } else if (typeof connection.native.destroy === 'function') {
                    connection.native.destroy();
                }
            }

            connection.status = 'disconnected';
            connection.lastDisconnected = new Date();
            connection.native = undefined;

            if (this.metrics.activeConnections > 0) {
                this.metrics.activeConnections--;
            }

            this.emit('disconnected', {
                connectionId,
                type: 'disconnect',
                timestamp: new Date()
            } as ConnectionEvent);

        } catch (error) {
            connection.status = 'error';
            connection.lastError = error as Error;
            
            this.emit('connectionError', {
                connectionId,
                type: 'error',
                timestamp: new Date(),
                error: error as Error
            } as ConnectionEvent);
        }
    }

    /**
     * 연결 제거
     */
    async removeConnection(connectionId: string): Promise<boolean> {
        const connection = this.connections.get(connectionId);
        if (!connection) {
            return false;
        }

        // 연결이 활성 상태인 경우 먼저 해제
        if (connection.status === 'connected') {
            await this.disconnect(connectionId);
        }

        // 연결 풀 정리
        if (connection.pool) {
            await this.destroyConnectionPool(connectionId);
        }

        this.connections.delete(connectionId);
        this.metrics.totalConnections--;

        this.emit('connectionRemoved', { connectionId });
        return true;
    }

    /**
     * 요청 실행
     */
    async executeRequest(connectionId: string, request: {
        method?: string;
        path?: string;
        headers?: Record<string, string>;
        body?: any;
        timeout?: number;
    }): Promise<any> {
        const connection = this.connections.get(connectionId);
        if (!connection) {
            throw new Error(`Connection ${connectionId} not found`);
        }

        if (connection.status !== 'connected') {
            throw new Error(`Connection ${connectionId} is not connected`);
        }

        const startTime = Date.now();
        connection.requestCount++;
        connection.metrics.totalRequests++;
        this.metrics.totalRequests++;

        try {
            // Rate limiting 확인
            if (this.config.security.rateLimiting.enabled) {
                await this.checkRateLimit(connection);
            }

            // 요청 실행
            const result = await this.executeConnectionRequest(connection, request);

            // 메트릭 업데이트
            const responseTime = Date.now() - startTime;
            connection.latency = responseTime;
            connection.metrics.successfulRequests++;
            connection.metrics.averageResponseTime = 
                (connection.metrics.averageResponseTime * (connection.metrics.successfulRequests - 1) + responseTime) / connection.metrics.successfulRequests;
            connection.metrics.lastActivityTime = new Date();

            this.metrics.successfulRequests++;
            this.updateAverageResponseTime(responseTime);

            return result;

        } catch (error) {
            connection.errorCount++;
            connection.metrics.failedRequests++;
            this.metrics.failedRequests++;

            this.emit('requestError', {
                connectionId,
                type: 'error',
                timestamp: new Date(),
                error: error as Error,
                metrics: { responseTime: Date.now() - startTime }
            } as ConnectionEvent);

            throw error;
        }
    }

    /**
     * 로드 밸런서 생성
     */
    createLoadBalancer(name: string, connectionIds: string[], config: LoadBalancerConfig): LoadBalancer {
        const loadBalancer = new LoadBalancer(name, connectionIds, config, this);
        this.loadBalancers.set(name, loadBalancer);
        
        this.emit('loadBalancerCreated', { name, connectionIds });
        return loadBalancer;
    }

    /**
     * 헬스 체크 실행
     */
    async performHealthCheck(connectionId: string): Promise<HealthCheckResult> {
        const connection = this.connections.get(connectionId);
        if (!connection) {
            throw new Error(`Connection ${connectionId} not found`);
        }

        const startTime = Date.now();
        const result: HealthCheckResult = {
            connectionId,
            status: 'unknown',
            responseTime: 0,
            timestamp: new Date(),
            details: {
                connectivity: false,
                authentication: false,
                performance: false,
                resources: false
            },
            metrics: {
                latency: 0,
                packetLoss: 0,
                bandwidth: 0,
                memoryUsage: 0,
                cpuUsage: 0
            }
        };

        try {
            // 연결 상태 확인
            result.details.connectivity = connection.status === 'connected';

            // 인증 확인 (간단한 요청으로)
            if (result.details.connectivity) {
                try {
                    await this.executeRequest(connectionId, {
                        method: 'GET',
                        path: '/health',
                        timeout: 5000
                    });
                    result.details.authentication = true;
                } catch (error) {
                    // 인증 실패 또는 엔드포인트 없음
                    result.details.authentication = false;
                }
            }

            // 성능 확인
            result.responseTime = Date.now() - startTime;
            result.metrics.latency = connection.latency;
            result.details.performance = result.responseTime < 1000; // 1초 이내

            // 리소스 확인 (메모리 사용량 등)
            result.details.resources = process.memoryUsage().heapUsed < 100 * 1024 * 1024; // 100MB 이내

            // 전체 상태 결정
            const healthyCount = Object.values(result.details).filter(Boolean).length;
            if (healthyCount === 4) {
                result.status = 'healthy';
            } else if (healthyCount >= 2) {
                result.status = 'degraded';
            } else {
                result.status = 'unhealthy';
            }

        } catch (error) {
            result.status = 'unhealthy';
            result.error = error as Error;
        }

        this.emit('healthCheckCompleted', { connectionId, result });
        return result;
    }

    // Private 메서드들

    private async restoreConnections(): Promise<void> {
        // 파일에서 연결 구성 복원
        // 구현 생략 (파일 시스템 접근)
    }

    private startTimers(): void {
        // 헬스 체크 타이머
        if (this.config.healthCheckInterval > 0) {
            this.healthCheckTimer = setInterval(async () => {
                await this.performAllHealthChecks();
            }, this.config.healthCheckInterval);
        }

        // 메트릭 수집 타이머
        if (this.config.metricsInterval > 0) {
            this.metricsTimer = setInterval(() => {
                this.collectMetrics();
            }, this.config.metricsInterval);
        }

        // 정리 타이머
        if (this.config.cleanupInterval > 0) {
            this.cleanupTimer = setInterval(() => {
                this.cleanup();
            }, this.config.cleanupInterval);
        }

        // 영구 저장 타이머
        if (this.config.persistence.enabled) {
            this.persistenceTimer = setInterval(async () => {
                await this.persistConnections();
            }, this.config.persistence.saveInterval);
        }
    }

    private async createConnectionPool(config: ConnectionConfig): Promise<ConnectionPool> {
        const pool: ConnectionPool = {
            id: config.id,
            config,
            connections: new Map(),
            availableConnections: new Set(),
            busyConnections: new Set(),
            pendingRequests: [],
            stats: {
                created: 0,
                destroyed: 0,
                acquired: 0,
                released: 0,
                timeouts: 0,
                errors: 0
            }
        };

        // 최소 연결 수만큼 미리 생성
        for (let i = 0; i < config.pooling.minConnections; i++) {
            const connection = await this.createPooledConnection(pool);
            pool.connections.set(connection.id, connection);
            pool.availableConnections.add(connection.id);
            pool.stats.created++;
        }

        return pool;
    }

    private async createPooledConnection(pool: ConnectionPool): Promise<Connection> {
        const connectionId = `${pool.id}_${Date.now()}_${Math.random().toString(36).substring(2)}`;
        
        const connection: Connection = {
            id: connectionId,
            config: pool.config,
            status: 'disconnected',
            connectionCount: 0,
            requestCount: 0,
            errorCount: 0,
            bytesSent: 0,
            bytesReceived: 0,
            latency: 0,
            pool,
            metrics: {
                connectTime: 0,
                totalRequests: 0,
                successfulRequests: 0,
                failedRequests: 0,
                averageResponseTime: 0,
                lastActivityTime: new Date(),
                bandwidth: {
                    upload: 0,
                    download: 0
                }
            }
        };

        // 실제 연결 수립
        await this.connect(connectionId);
        
        return connection;
    }

    private async destroyConnectionPool(poolId: string): Promise<void> {
        const pool = this.pools.get(poolId);
        if (!pool) {
            return;
        }

        // 모든 연결 해제
        for (const connectionId of pool.connections.keys()) {
            await this.disconnect(connectionId);
        }

        // 대기 중인 요청들 처리
        for (const pendingRequest of pool.pendingRequests) {
            clearTimeout(pendingRequest.timeout);
            pendingRequest.reject(new Error('Connection pool destroyed'));
        }

        this.pools.delete(poolId);
    }

    private async connectTCP(connection: Connection): Promise<void> {
        return new Promise((resolve, reject) => {
            const socket = new net.Socket();
            
            socket.setTimeout(connection.config.timeout.connect);
            
            socket.on('connect', () => {
                connection.native = socket;
                resolve();
            });

            socket.on('error', (error) => {
                reject(error);
            });

            socket.on('timeout', () => {
                reject(new Error('Connection timeout'));
            });

            if (connection.config.security.level === 'tls') {
                const tlsSocket = tls.connect({
                    host: connection.config.host,
                    port: connection.config.port,
                    ...connection.config.security.tls
                });
                connection.native = tlsSocket;
            } else {
                socket.connect(connection.config.port, connection.config.host);
            }
        });
    }

    private async connectHTTP(connection: Connection): Promise<void> {
        // HTTP/HTTPS 연결은 요청 시점에 수립되므로 구성만 검증
        const isHttps = connection.config.type === 'https';
        const agent = isHttps ? 
            new https.Agent({
                keepAlive: true,
                maxSockets: connection.config.pooling.maxConnections,
                ...connection.config.security.tls
            }) :
            new http.Agent({
                keepAlive: true,
                maxSockets: connection.config.pooling.maxConnections
            });

        connection.native = { agent, isHttps };
    }

    private async connectWebSocket(connection: Connection): Promise<void> {
        return new Promise((resolve, reject) => {
            const url = `${connection.config.protocol || 'ws'}://${connection.config.host}:${connection.config.port}${connection.config.path || ''}`;
            
            const wsConnection = new ws.WebSocket(url, {
                headers: connection.config.headers,
                ...connection.config.security.tls
            });

            wsConnection.on('open', () => {
                connection.native = wsConnection;
                resolve();
            });

            wsConnection.on('error', (error) => {
                reject(error);
            });

            setTimeout(() => {
                reject(new Error('WebSocket connection timeout'));
            }, connection.config.timeout.connect);
        });
    }

    private async connectDatabase(connection: Connection): Promise<void> {
        // 데이터베이스별 연결 로직 구현
        // 실제 구현에서는 적절한 데이터베이스 드라이버 사용
        throw new Error(`Database connection not implemented for ${connection.config.protocol}`);
    }

    private async connectCustom(connection: Connection): Promise<void> {
        // 커스텀 연결 타입 처리
        throw new Error(`Custom connection type not implemented: ${connection.config.type}`);
    }

    private async scheduleRetry(connection: Connection): Promise<void> {
        const policy = connection.config.retryPolicy;
        let attempt = 0;
        
        const retry = async (): Promise<void> => {
            if (attempt >= policy.maxAttempts) {
                return;
            }

            attempt++;
            const delay = Math.min(
                policy.initialDelay * Math.pow(policy.backoffFactor, attempt - 1),
                policy.maxDelay
            );

            // Jitter 추가
            const finalDelay = policy.jitter ? 
                delay + Math.random() * delay * 0.1 : 
                delay;

            setTimeout(async () => {
                try {
                    connection.status = 'reconnecting';
                    await this.connect(connection.id);
                } catch (error) {
                    await retry();
                }
            }, finalDelay);
        };

        await retry();
    }

    private async executeConnectionRequest(connection: Connection, request: any): Promise<any> {
        switch (connection.config.type) {
            case 'http':
            case 'https':
                return this.executeHTTPRequest(connection, request);
            case 'websocket':
                return this.executeWebSocketRequest(connection, request);
            case 'tcp':
                return this.executeTCPRequest(connection, request);
            default:
                throw new Error(`Request execution not implemented for ${connection.config.type}`);
        }
    }

    private async executeHTTPRequest(connection: Connection, request: any): Promise<any> {
        return new Promise((resolve, reject) => {
            const { agent, isHttps } = connection.native;
            const httpModule = isHttps ? https : http;

            const options = {
                hostname: connection.config.host,
                port: connection.config.port,
                path: request.path || '/',
                method: request.method || 'GET',
                headers: { ...connection.config.headers, ...request.headers },
                agent,
                timeout: request.timeout || connection.config.timeout.request
            };

            const req = httpModule.request(options, (res) => {
                let data = '';
                
                res.on('data', (chunk) => {
                    data += chunk;
                    connection.bytesReceived += chunk.length;
                });

                res.on('end', () => {
                    resolve({
                        statusCode: res.statusCode,
                        headers: res.headers,
                        body: data
                    });
                });
            });

            req.on('error', reject);
            req.on('timeout', () => reject(new Error('Request timeout')));

            if (request.body) {
                const bodyData = typeof request.body === 'string' ? request.body : JSON.stringify(request.body);
                req.write(bodyData);
                connection.bytesSent += bodyData.length;
            }

            req.end();
        });
    }

    private async executeWebSocketRequest(connection: Connection, request: any): Promise<any> {
        return new Promise((resolve, reject) => {
            const ws = connection.native;
            
            if (ws.readyState !== ws.OPEN) {
                reject(new Error('WebSocket not connected'));
                return;
            }

            const timeout = setTimeout(() => {
                reject(new Error('WebSocket request timeout'));
            }, request.timeout || connection.config.timeout.request);

            ws.once('message', (data: any) => {
                clearTimeout(timeout);
                connection.bytesReceived += data.length;
                resolve(data);
            });

            const message = typeof request.body === 'string' ? request.body : JSON.stringify(request.body);
            ws.send(message);
            connection.bytesSent += message.length;
        });
    }

    private async executeTCPRequest(connection: Connection, request: any): Promise<any> {
        return new Promise((resolve, reject) => {
            const socket = connection.native;
            
            const timeout = setTimeout(() => {
                reject(new Error('TCP request timeout'));
            }, request.timeout || connection.config.timeout.request);

            socket.once('data', (data: any) => {
                clearTimeout(timeout);
                connection.bytesReceived += data.length;
                resolve(data);
            });

            const message = typeof request.body === 'string' ? request.body : JSON.stringify(request.body);
            socket.write(message);
            connection.bytesSent += message.length;
        });
    }

    private async checkRateLimit(connection: Connection): Promise<void> {
        const key = connection.config.host;
        const now = new Date();
        const windowMs = this.config.security.rateLimiting.windowMs;
        const maxRequests = this.config.security.rateLimiting.maxRequests;

        let record = this.rateLimitStore.get(key);
        
        if (!record || now.getTime() - record.resetTime.getTime() > windowMs) {
            record = {
                count: 0,
                resetTime: new Date(now.getTime() + windowMs)
            };
            this.rateLimitStore.set(key, record);
        }

        if (record.count >= maxRequests) {
            throw new Error(`Rate limit exceeded for ${key}`);
        }

        record.count++;
    }

    private updateAverageResponseTime(responseTime: number): void {
        const totalRequests = this.metrics.successfulRequests;
        this.metrics.averageResponseTime = 
            (this.metrics.averageResponseTime * (totalRequests - 1) + responseTime) / totalRequests;
    }

    private async performAllHealthChecks(): Promise<void> {
        const promises = Array.from(this.connections.keys()).map(id => 
            this.performHealthCheck(id).catch(error => 
                this.emit('healthCheckError', { connectionId: id, error })
            )
        );

        await Promise.allSettled(promises);
    }

    private collectMetrics(): void {
        // Error rate 계산
        const totalRequests = this.metrics.successfulRequests + this.metrics.failedRequests;
        this.metrics.errorRate = totalRequests > 0 ? this.metrics.failedRequests / totalRequests : 0;

        // 연결 풀 통계 수집
        for (const [poolId, pool] of this.pools.entries()) {
            this.metrics.connectionPoolStats.set(poolId, {
                totalConnections: pool.connections.size,
                availableConnections: pool.availableConnections.size,
                busyConnections: pool.busyConnections.size,
                pendingRequests: pool.pendingRequests.length,
                stats: { ...pool.stats }
            });
        }

        // 알림 확인
        if (this.config.monitoring.alerting) {
            this.checkAlerts();
        }

        this.emit('metricsCollected', { ...this.metrics });
    }

    private checkAlerts(): void {
        const thresholds = this.config.monitoring.thresholds;

        if (this.metrics.errorRate > thresholds.errorRate) {
            this.emit('alert', {
                type: 'high_error_rate',
                value: this.metrics.errorRate,
                threshold: thresholds.errorRate
            });
        }

        if (this.metrics.averageResponseTime > thresholds.responseTime) {
            this.emit('alert', {
                type: 'high_response_time',
                value: this.metrics.averageResponseTime,
                threshold: thresholds.responseTime
            });
        }

        if (this.metrics.activeConnections > thresholds.connectionCount) {
            this.emit('alert', {
                type: 'high_connection_count',
                value: this.metrics.activeConnections,
                threshold: thresholds.connectionCount
            });
        }
    }

    private cleanup(): void {
        // 비활성 세션 정리
        const now = new Date();
        for (const [sessionId, session] of this.sessionStore.entries()) {
            if (now.getTime() - session.lastAccess.getTime() > 30 * 60 * 1000) { // 30분
                this.sessionStore.delete(sessionId);
            }
        }

        // Rate limit 정리
        for (const [key, record] of this.rateLimitStore.entries()) {
            if (now > record.resetTime) {
                this.rateLimitStore.delete(key);
            }
        }

        // Ban 목록 정리 (필요시)
        // this.bannedIPs.clear();
    }

    private async persistConnections(): Promise<void> {
        // 연결 구성을 파일에 저장
        // 구현 생략 (파일 시스템 접근)
    }

    /**
     * 통계 조회
     */
    getMetrics(): typeof this.metrics {
        this.collectMetrics();
        return { ...this.metrics };
    }

    /**
     * 연결 상태 조회
     */
    getConnectionStatus(connectionId: string): Connection | undefined {
        return this.connections.get(connectionId);
    }

    /**
     * 모든 연결 조회
     */
    getAllConnections(): Map<string, Connection> {
        return new Map(this.connections);
    }

    /**
     * 리소스 정리
     */
    async destroy(): Promise<void> {
        // 타이머 정리
        if (this.healthCheckTimer) clearInterval(this.healthCheckTimer);
        if (this.metricsTimer) clearInterval(this.metricsTimer);
        if (this.cleanupTimer) clearInterval(this.cleanupTimer);
        if (this.persistenceTimer) clearInterval(this.persistenceTimer);

        // 모든 연결 해제
        const disconnectPromises = Array.from(this.connections.keys()).map(id => 
            this.disconnect(id).catch(() => {}) // 에러 무시
        );
        await Promise.allSettled(disconnectPromises);

        // 로드 밸런서 정리
        for (const loadBalancer of this.loadBalancers.values()) {
            loadBalancer.destroy();
        }

        // 데이터 정리
        this.connections.clear();
        this.pools.clear();
        this.loadBalancers.clear();
        this.sessionStore.clear();
        this.rateLimitStore.clear();
        this.bannedIPs.clear();

        // 마지막 영구 저장
        if (this.config.persistence.enabled) {
            await this.persistConnections();
        }

        this.emit('destroyed');
        this.removeAllListeners();
    }
}

/**
 * 로드 밸런서 클래스
 */
export class LoadBalancer extends EventEmitter {
    private name: string;
    private connectionIds: string[];
    private config: LoadBalancerConfig;
    private connectionManager: ConnectionManager;
    private currentIndex: number = 0;
    private connectionWeights: Map<string, number>;
    private connectionHealthStatus: Map<string, boolean>;
    private sessionAffinityMap: Map<string, string>;

    constructor(name: string, connectionIds: string[], config: LoadBalancerConfig, connectionManager: ConnectionManager) {
        super();
        this.name = name;
        this.connectionIds = [...connectionIds];
        this.config = { ...config };
        this.connectionManager = connectionManager;
        this.connectionWeights = new Map();
        this.connectionHealthStatus = new Map();
        this.sessionAffinityMap = new Map();

        // 초기 가중치 및 헬스 상태 설정
        for (const connectionId of connectionIds) {
            this.connectionWeights.set(connectionId, 1);
            this.connectionHealthStatus.set(connectionId, true);
        }

        this.startHealthChecks();
    }

    /**
     * 요청에 대한 연결 선택
     */
    selectConnection(request?: {
        sessionId?: string;
        clientIP?: string;
        headers?: Record<string, string>;
    }): string | null {
        const healthyConnections = this.connectionIds.filter(id => 
            this.connectionHealthStatus.get(id) === true
        );

        if (healthyConnections.length === 0) {
            return null;
        }

        // 세션 친화성 확인
        if (this.config.stickySessions.enabled && request?.sessionId) {
            const stickyConnection = this.sessionAffinityMap.get(request.sessionId);
            if (stickyConnection && healthyConnections.includes(stickyConnection)) {
                return stickyConnection;
            }
        }

        // 전략에 따른 연결 선택
        let selectedConnection: string;

        switch (this.config.strategy) {
            case 'round_robin':
                selectedConnection = this.selectRoundRobin(healthyConnections);
                break;
            case 'least_connections':
                selectedConnection = this.selectLeastConnections(healthyConnections);
                break;
            case 'weighted':
                selectedConnection = this.selectWeighted(healthyConnections);
                break;
            case 'random':
                selectedConnection = this.selectRandom(healthyConnections);
                break;
            case 'hash':
                selectedConnection = this.selectHash(healthyConnections, request);
                break;
            default:
                if (healthyConnections.length === 0) {
                    throw new Error('No healthy connections available');
                }
                selectedConnection = healthyConnections[0]!;
        }

        // 세션 친화성 저장
        if (this.config.stickySessions.enabled && request?.sessionId) {
            this.sessionAffinityMap.set(request.sessionId, selectedConnection);
        }

        return selectedConnection;
    }

    private selectRoundRobin(connections: string[]): string {
        if (connections.length === 0) {
            throw new Error('No connections available');
        }
        const connection = connections[this.currentIndex % connections.length];
        this.currentIndex++;
        return connection!;
    }

    private selectLeastConnections(connections: string[]): string {
        if (connections.length === 0) {
            throw new Error('No connections available');
        }
        
        let leastConnections = Infinity;
        let selectedConnection = connections[0];

        for (const connectionId of connections) {
            const connection = this.connectionManager.getConnectionStatus(connectionId);
            const activeConnections = connection?.requestCount || 0;
            
            if (activeConnections < leastConnections) {
                leastConnections = activeConnections;
                selectedConnection = connectionId;
            }
        }

        return selectedConnection!;
    }

    private selectWeighted(connections: string[]): string {
        const totalWeight = connections.reduce((sum, id) => 
            sum + (this.connectionWeights.get(id) || 1), 0
        );

        let random = Math.random() * totalWeight;
        
        for (const connectionId of connections) {
            const weight = this.connectionWeights.get(connectionId) || 1;
            random -= weight;
            if (random <= 0) {
                return connectionId;
            }
        }

        if (connections.length === 0) {
            throw new Error('No connections available');
        }
        return connections[0]!;
    }

    private selectRandom(connections: string[]): string {
        if (connections.length === 0) {
            throw new Error('No connections available');
        }
        const index = Math.floor(Math.random() * connections.length);
        return connections[index]!;
    }

    private selectHash(connections: string[], request?: any): string {
        if (connections.length === 0) {
            throw new Error('No connections available');
        }
        const hashKey = request?.clientIP || request?.sessionId || Math.random().toString();
        const hash = this.simpleHash(hashKey);
        const index = hash % connections.length;
        return connections[index]!;
    }

    private simpleHash(str: string): number {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // 32bit integer 변환
        }
        return Math.abs(hash);
    }

    private startHealthChecks(): void {
        if (!this.config.healthCheck.enabled) {
            return;
        }

        setInterval(async () => {
            const healthPromises = this.connectionIds.map(async (connectionId) => {
                try {
                    const result = await this.connectionManager.performHealthCheck(connectionId);
                    const isHealthy = result.status === 'healthy' || result.status === 'degraded';
                    this.connectionHealthStatus.set(connectionId, isHealthy);
                    
                    this.emit('healthCheckResult', { connectionId, result });
                } catch (error) {
                    this.connectionHealthStatus.set(connectionId, false);
                    this.emit('healthCheckError', { connectionId, error });
                }
            });

            await Promise.allSettled(healthPromises);
        }, this.config.healthCheck.interval);
    }

    /**
     * 연결 가중치 설정
     */
    setConnectionWeight(connectionId: string, weight: number): void {
        if (this.connectionIds.includes(connectionId)) {
            this.connectionWeights.set(connectionId, weight);
            this.emit('weightUpdated', { connectionId, weight });
        }
    }

    /**
     * 연결 추가
     */
    addConnection(connectionId: string, weight: number = 1): void {
        if (!this.connectionIds.includes(connectionId)) {
            this.connectionIds.push(connectionId);
            this.connectionWeights.set(connectionId, weight);
            this.connectionHealthStatus.set(connectionId, true);
            this.emit('connectionAdded', { connectionId, weight });
        }
    }

    /**
     * 연결 제거
     */
    removeConnection(connectionId: string): void {
        const index = this.connectionIds.indexOf(connectionId);
        if (index !== -1) {
            this.connectionIds.splice(index, 1);
            this.connectionWeights.delete(connectionId);
            this.connectionHealthStatus.delete(connectionId);
            
            // 세션 친화성에서 제거
            for (const [sessionId, affineConnectionId] of this.sessionAffinityMap.entries()) {
                if (affineConnectionId === connectionId) {
                    this.sessionAffinityMap.delete(sessionId);
                }
            }
            
            this.emit('connectionRemoved', { connectionId });
        }
    }

    /**
     * 통계 조회
     */
    getStats() {
        return {
            name: this.name,
            strategy: this.config.strategy,
            totalConnections: this.connectionIds.length,
            healthyConnections: Array.from(this.connectionHealthStatus.values()).filter(Boolean).length,
            sessionCount: this.sessionAffinityMap.size,
            connectionWeights: Object.fromEntries(this.connectionWeights),
            healthStatus: Object.fromEntries(this.connectionHealthStatus)
        };
    }

    /**
     * 리소스 정리
     */
    destroy(): void {
        this.connectionIds.length = 0;
        this.connectionWeights.clear();
        this.connectionHealthStatus.clear();
        this.sessionAffinityMap.clear();
        this.removeAllListeners();
        this.emit('destroyed');
    }
}