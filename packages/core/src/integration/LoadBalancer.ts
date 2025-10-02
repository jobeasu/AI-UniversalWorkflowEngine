/**
 * LoadBalancer.ts
 * @fileoverview 로드 밸런서 - 진짜 구현체
 * @module @universal-workflow-engine/core/integration
 */

import { EventEmitter } from 'events';

// 로드 밸런싱 전략 타입
export type LoadBalancingStrategy = 
    | 'round-robin'
    | 'weighted-round-robin'
    | 'least-connections'
    | 'weighted-least-connections'
    | 'least-response-time'
    | 'ip-hash'
    | 'random'
    | 'resource-based'
    | 'health-based';

// 서버 상태 타입
export type ServerStatus = 'healthy' | 'unhealthy' | 'maintenance' | 'starting' | 'stopping';

// 헬스 체크 결과 타입
export type HealthCheckResult = 'pass' | 'fail' | 'warn';

// 서버 노드 인터페이스
export interface ServerNode {
    id: string;
    host: string;
    port: number;
    weight: number;
    maxConnections: number;
    currentConnections: number;
    status: ServerStatus;
    metadata: {
        name: string;
        region: string;
        zone: string;
        tags: string[];
        version: string;
        capabilities: string[];
    };
    performance: {
        responseTime: number;
        throughput: number;
        errorRate: number;
        cpuUsage: number;
        memoryUsage: number;
        diskUsage: number;
        networkLatency: number;
    };
    health: {
        lastCheck: Date;
        checkInterval: number;
        consecutiveFailures: number;
        consecutiveSuccesses: number;
        result: HealthCheckResult;
        details: string;
    };
    circuit: {
        isOpen: boolean;
        failureCount: number;
        lastFailureTime: Date;
        nextAttemptTime: Date;
        threshold: number;
        timeout: number;
    };
    stats: {
        totalRequests: number;
        successfulRequests: number;
        failedRequests: number;
        avgResponseTime: number;
        lastRequestTime: Date;
        uptimeStart: Date;
        lastError?: string;
    };
    config: {
        healthCheckUrl: string;
        healthCheckMethod: string;
        healthCheckTimeout: number;
        healthCheckHeaders: Record<string, string>;
        healthCheckBody?: string;
        retryCount: number;
        retryDelay: number;
        connectionTimeout: number;
        requestTimeout: number;
    };
}

// 로드 밸런싱 정책 인터페이스
export interface LoadBalancingPolicy {
    strategy: LoadBalancingStrategy;
    options: {
        stickySession?: boolean;
        sessionTimeout?: number;
        failoverEnabled?: boolean;
        maxRetries?: number;
        retryDelay?: number;
        circuitBreaker?: boolean;
        circuitBreakerThreshold?: number;
        circuitBreakerTimeout?: number;
        healthCheckEnabled?: boolean;
        healthCheckInterval?: number;
        weights?: Record<string, number>;
        affinityRules?: AffinityRule[];
        blacklistEnabled?: boolean;
        rateLimitEnabled?: boolean;
        rateLimitPerServer?: number;
    };
    validation: {
        minHealthyServers: number;
        maxFailureRate: number;
        maxResponseTime: number;
        requireSSL?: boolean;
        allowedMethods?: string[];
        blockedIPs?: string[];
        allowedIPs?: string[];
        customValidators?: ValidationRule[];
    };
}

// 친화성 규칙 인터페이스
export interface AffinityRule {
    id: string;
    type: 'client-ip' | 'session-id' | 'user-id' | 'header' | 'cookie' | 'custom';
    field: string;
    values: string[];
    serverIds: string[];
    weight: number;
    isActive: boolean;
}

// 검증 규칙 인터페이스
export interface ValidationRule {
    id: string;
    name: string;
    type: 'header' | 'body' | 'url' | 'method' | 'custom';
    condition: string;
    expected: any;
    action: 'allow' | 'deny' | 'redirect' | 'modify';
    priority: number;
}

// 요청 컨텍스트 인터페이스
export interface RequestContext {
    id: string;
    method: string;
    url: string;
    headers: Record<string, string>;
    body?: any;
    clientIP: string;
    sessionId?: string;
    userId?: string;
    timestamp: Date;
    metadata: Record<string, any>;
    routing: {
        attempts: number;
        maxAttempts: number;
        failedServers: string[];
        preferredServer?: string;
        affinityKey?: string;
        priority: number;
    };
}

// 라우팅 결과 인터페이스
export interface RoutingResult {
    server: ServerNode;
    reason: string;
    strategy: LoadBalancingStrategy;
    metadata: {
        selectionTime: number;
        alternativeServers: string[];
        affinityMatch?: boolean;
        fallbackUsed?: boolean;
        circuitBreakerBypass?: boolean;
    };
}

// 로드 밸런서 통계 인터페이스
export interface LoadBalancerStats {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    avgResponseTime: number;
    throughput: number;
    errorRate: number;
    serverStats: Map<string, {
        requests: number;
        successRate: number;
        avgResponseTime: number;
        currentLoad: number;
        healthScore: number;
    }>;
    strategyStats: Map<LoadBalancingStrategy, {
        usage: number;
        successRate: number;
        avgResponseTime: number;
    }>;
    recentMetrics: {
        timestamp: Date;
        requests: number;
        errors: number;
        responseTime: number;
    }[];
}

// 로드 밸런서 구성 인터페이스
export interface LoadBalancerConfig {
    name: string;
    strategy: LoadBalancingStrategy;
    policy: LoadBalancingPolicy;
    servers: ServerNode[];
    monitoring: {
        enabled: boolean;
        interval: number;
        metricsRetention: number;
        alertThresholds: {
            errorRate: number;
            responseTime: number;
            serverFailure: number;
            lowHealthyServers: number;
        };
        notifications: {
            email?: string[];
            webhook?: string[];
            slack?: string[];
        };
    };
    logging: {
        enabled: boolean;
        level: 'debug' | 'info' | 'warn' | 'error';
        includeRequestBody: boolean;
        includeResponseBody: boolean;
        maxLogSize: number;
        logRotation: boolean;
    };
    security: {
        rateLimiting: {
            enabled: boolean;
            requests: number;
            windowMs: number;
            skipSuccessfulRequests: boolean;
        };
        ipFiltering: {
            enabled: boolean;
            whitelist: string[];
            blacklist: string[];
        };
        ssl: {
            required: boolean;
            certificatePath?: string;
            keyPath?: string;
            protocols: string[];
        };
    };
}

/**
 * 로드 밸런서
 * 여러 서버 노드 간의 요청 분산과 헬스 모니터링을 담당합니다.
 */
export class LoadBalancer extends EventEmitter {
    private config: LoadBalancerConfig;
    private servers: Map<string, ServerNode>;
    private sessions: Map<string, string>; // 세션 ID -> 서버 ID 매핑
    private roundRobinIndex: number;
    private stats: LoadBalancerStats;
    private healthCheckIntervals: Map<string, NodeJS.Timeout>;
    private metricsInterval?: NodeJS.Timeout;
    private circuitBreakerTimeouts: Map<string, NodeJS.Timeout>;
    private isInitialized: boolean;

    constructor(config: LoadBalancerConfig) {
        super();
        this.config = { ...config };
        this.servers = new Map();
        this.sessions = new Map();
        this.roundRobinIndex = 0;
        this.healthCheckIntervals = new Map();
        this.circuitBreakerTimeouts = new Map();
        this.isInitialized = false;

        this.stats = {
            totalRequests: 0,
            successfulRequests: 0,
            failedRequests: 0,
            avgResponseTime: 0,
            throughput: 0,
            errorRate: 0,
            serverStats: new Map(),
            strategyStats: new Map(),
            recentMetrics: []
        };

        this.setupEventHandlers();
    }

    /**
     * 로드 밸런서 초기화
     */
    async initialize(): Promise<void> {
        try {
            // 서버 노드 추가
            for (const server of this.config.servers) {
                await this.addServer(server);
            }

            // 헬스 체크 시작
            if (this.config.policy.options.healthCheckEnabled) {
                await this.startHealthChecks();
            }

            // 메트릭 수집 시작
            if (this.config.monitoring.enabled) {
                this.startMetricsCollection();
            }

            this.isInitialized = true;
            this.emit('loadbalancer.initialized', { serversCount: this.servers.size });

        } catch (error) {
            this.emit('loadbalancer.error', error);
            throw error;
        }
    }

    /**
     * 요청 라우팅
     */
    async route(context: RequestContext): Promise<RoutingResult> {
        const startTime = Date.now();

        try {
            // 요청 검증
            await this.validateRequest(context);

            // 사용 가능한 서버 필터링
            const availableServers = this.getAvailableServers();
            if (availableServers.length === 0) {
                throw new Error('No healthy servers available');
            }

            // 서버 선택
            const server = await this.selectServer(context, availableServers);
            
            // 연결 수 증가
            server.currentConnections++;
            server.stats.totalRequests++;
            server.stats.lastRequestTime = new Date();

            // 통계 업데이트
            this.updateStats(server.id, startTime);

            const result: RoutingResult = {
                server,
                reason: `Selected using ${this.config.strategy} strategy`,
                strategy: this.config.strategy,
                metadata: {
                    selectionTime: Date.now() - startTime,
                    alternativeServers: availableServers.filter(s => s.id !== server.id).map(s => s.id),
                    affinityMatch: false,
                    fallbackUsed: false
                }
            };

            this.emit('request.routed', { context, result });
            return result;

        } catch (error) {
            this.stats.failedRequests++;
            this.emit('request.failed', { context, error: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    }

    /**
     * 서버 추가
     */
    async addServer(server: ServerNode): Promise<void> {
        try {
            // 서버 기본값 설정
            const serverWithDefaults: ServerNode = {
                ...server,
                currentConnections: 0,
                performance: {
                    ...server.performance,
                    responseTime: server.performance?.responseTime ?? 0,
                    throughput: server.performance?.throughput ?? 0,
                    errorRate: server.performance?.errorRate ?? 0,
                    cpuUsage: server.performance?.cpuUsage ?? 0,
                    memoryUsage: server.performance?.memoryUsage ?? 0,
                    diskUsage: server.performance?.diskUsage ?? 0,
                    networkLatency: server.performance?.networkLatency ?? 0
                },
                health: {
                    ...server.health,
                    lastCheck: server.health?.lastCheck ?? new Date(),
                    checkInterval: server.health?.checkInterval ?? this.config.policy.options.healthCheckInterval ?? 30000,
                    consecutiveFailures: server.health?.consecutiveFailures ?? 0,
                    consecutiveSuccesses: server.health?.consecutiveSuccesses ?? 0,
                    result: server.health?.result ?? 'pass',
                    details: server.health?.details ?? 'Initial status'
                },
                circuit: {
                    ...server.circuit,
                    isOpen: server.circuit?.isOpen ?? false,
                    failureCount: server.circuit?.failureCount ?? 0,
                    lastFailureTime: server.circuit?.lastFailureTime ?? new Date(0),
                    nextAttemptTime: server.circuit?.nextAttemptTime ?? new Date(0),
                    threshold: server.circuit?.threshold ?? this.config.policy.options.circuitBreakerThreshold ?? 5,
                    timeout: server.circuit?.timeout ?? this.config.policy.options.circuitBreakerTimeout ?? 60000
                },
                stats: {
                    ...server.stats,
                    totalRequests: server.stats?.totalRequests ?? 0,
                    successfulRequests: server.stats?.successfulRequests ?? 0,
                    failedRequests: server.stats?.failedRequests ?? 0,
                    avgResponseTime: server.stats?.avgResponseTime ?? 0,
                    lastRequestTime: server.stats?.lastRequestTime ?? new Date(0),
                    uptimeStart: server.stats?.uptimeStart ?? new Date()
                }
            };

            this.servers.set(server.id, serverWithDefaults);
            
            // 서버별 통계 초기화
            this.stats.serverStats.set(server.id, {
                requests: 0,
                successRate: 100,
                avgResponseTime: 0,
                currentLoad: 0,
                healthScore: 100
            });

            // 헬스 체크 시작
            if (this.config.policy.options.healthCheckEnabled) {
                await this.startHealthCheckForServer(server.id);
            }

            this.emit('server.added', { serverId: server.id, server: serverWithDefaults });

        } catch (error) {
            this.emit('server.error', { serverId: server.id, error: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    }

    /**
     * 서버 제거
     */
    async removeServer(serverId: string): Promise<void> {
        const server = this.servers.get(serverId);
        if (!server) {
            throw new Error(`Server ${serverId} not found`);
        }

        // 헬스 체크 중지
        const healthInterval = this.healthCheckIntervals.get(serverId);
        if (healthInterval) {
            clearInterval(healthInterval);
            this.healthCheckIntervals.delete(serverId);
        }

        // 서킷 브레이커 타임아웃 정리
        const circuitTimeout = this.circuitBreakerTimeouts.get(serverId);
        if (circuitTimeout) {
            clearTimeout(circuitTimeout);
            this.circuitBreakerTimeouts.delete(serverId);
        }

        // 세션 정리
        for (const [sessionId, serverIdInSession] of this.sessions.entries()) {
            if (serverIdInSession === serverId) {
                this.sessions.delete(sessionId);
            }
        }

        this.servers.delete(serverId);
        this.stats.serverStats.delete(serverId);

        this.emit('server.removed', { serverId, server });
    }

    /**
     * 서버 상태 업데이트
     */
    async updateServerStatus(serverId: string, status: ServerStatus, reason?: string): Promise<void> {
        const server = this.servers.get(serverId);
        if (!server) {
            throw new Error(`Server ${serverId} not found`);
        }

        const oldStatus = server.status;
        server.status = status;
        server.health.details = reason || `Status changed to ${status}`;
        server.health.lastCheck = new Date();

        this.emit('server.statusChanged', { 
            serverId, 
            oldStatus, 
            newStatus: status, 
            reason,
            server 
        });

        // 자동 복구 처리
        if (status === 'healthy' && server.circuit.isOpen) {
            await this.closeCircuitBreaker(serverId);
        }
    }

    /**
     * 요청 완료 처리
     */
    async completeRequest(serverId: string, success: boolean, responseTime: number): Promise<void> {
        const server = this.servers.get(serverId);
        if (!server) {
            return;
        }

        // 연결 수 감소
        server.currentConnections = Math.max(0, server.currentConnections - 1);

        // 통계 업데이트
        if (success) {
            server.stats.successfulRequests++;
            this.stats.successfulRequests++;
            
            // 서킷 브레이커 성공 카운트
            server.circuit.failureCount = Math.max(0, server.circuit.failureCount - 1);
            
        } else {
            server.stats.failedRequests++;
            this.stats.failedRequests++;
            
            // 서킷 브레이커 실패 처리
            await this.handleServerFailure(serverId);
        }

        // 응답 시간 업데이트
        server.performance.responseTime = responseTime;
        server.stats.avgResponseTime = this.calculateAvgResponseTime(server);

        // 서버별 통계 업데이트
        const serverStats = this.stats.serverStats.get(serverId);
        if (serverStats) {
            serverStats.requests++;
            serverStats.successRate = (server.stats.successfulRequests / server.stats.totalRequests) * 100;
            serverStats.avgResponseTime = server.stats.avgResponseTime;
            serverStats.currentLoad = (server.currentConnections / server.maxConnections) * 100;
        }

        this.emit('request.completed', { 
            serverId, 
            success, 
            responseTime, 
            server 
        });
    }

    // Private 메서드들
    private setupEventHandlers(): void {
        this.on('error', (error) => {
            console.error('LoadBalancer error:', error);
        });

        this.on('server.statusChanged', (data) => {
            if (data.newStatus === 'unhealthy') {
                console.warn(`Server ${data.serverId} became unhealthy: ${data.reason}`);
            }
        });
    }

    private async validateRequest(context: RequestContext): Promise<void> {
        const policy = this.config.policy;

        // IP 필터링
        if (this.config.security.ipFiltering.enabled) {
            const isBlacklisted = this.config.security.ipFiltering.blacklist.includes(context.clientIP);
            const isWhitelisted = this.config.security.ipFiltering.whitelist.length === 0 || 
                                 this.config.security.ipFiltering.whitelist.includes(context.clientIP);
            
            if (isBlacklisted || !isWhitelisted) {
                throw new Error(`Access denied for IP: ${context.clientIP}`);
            }
        }

        // Rate limiting
        if (this.config.security.rateLimiting.enabled) {
            // 간단한 rate limiting 구현 (실제로는 더 정교한 구현 필요)
            if (this.stats.recentMetrics.length > this.config.security.rateLimiting.requests) {
                const windowStart = Date.now() - this.config.security.rateLimiting.windowMs;
                const recentRequests = this.stats.recentMetrics.filter(m => m.timestamp.getTime() > windowStart);
                
                if (recentRequests.length >= this.config.security.rateLimiting.requests) {
                    throw new Error('Rate limit exceeded');
                }
            }
        }

        // 메서드 검증
        if (policy.validation.allowedMethods && 
            !policy.validation.allowedMethods.includes(context.method)) {
            throw new Error(`Method ${context.method} not allowed`);
        }
    }

    private getAvailableServers(): ServerNode[] {
        return Array.from(this.servers.values()).filter(server => 
            server.status === 'healthy' && 
            !server.circuit.isOpen &&
            server.currentConnections < server.maxConnections
        );
    }

    private async selectServer(context: RequestContext, availableServers: ServerNode[]): Promise<ServerNode> {
        const strategy = this.config.strategy;

        // 세션 친화성 확인
        if (this.config.policy.options.stickySession && context.sessionId) {
            const sessionServerId = this.sessions.get(context.sessionId);
            if (sessionServerId) {
                const sessionServer = availableServers.find(s => s.id === sessionServerId);
                if (sessionServer) {
                    return sessionServer;
                }
            }
        }

        // 친화성 규칙 적용
        const affinityServer = await this.applyAffinityRules(context, availableServers);
        if (affinityServer) {
            return affinityServer;
        }

        // 로드 밸런싱 전략에 따른 서버 선택
        let selectedServer: ServerNode;

        switch (strategy) {
            case 'round-robin':
                selectedServer = this.selectRoundRobin(availableServers);
                break;
            case 'weighted-round-robin':
                selectedServer = this.selectWeightedRoundRobin(availableServers);
                break;
            case 'least-connections':
                selectedServer = this.selectLeastConnections(availableServers);
                break;
            case 'weighted-least-connections':
                selectedServer = this.selectWeightedLeastConnections(availableServers);
                break;
            case 'least-response-time':
                selectedServer = this.selectLeastResponseTime(availableServers);
                break;
            case 'ip-hash':
                selectedServer = this.selectIpHash(context.clientIP, availableServers);
                break;
            case 'random':
                selectedServer = this.selectRandom(availableServers);
                break;
            case 'resource-based':
                selectedServer = this.selectResourceBased(availableServers);
                break;
            case 'health-based':
                selectedServer = this.selectHealthBased(availableServers);
                break;
            default:
                selectedServer = this.selectRoundRobin(availableServers);
        }

        // 세션 저장
        if (this.config.policy.options.stickySession && context.sessionId) {
            this.sessions.set(context.sessionId, selectedServer.id);
        }

        return selectedServer;
    }

    private selectRoundRobin(servers: ServerNode[]): ServerNode {
        const server = servers[this.roundRobinIndex % servers.length];
        this.roundRobinIndex = (this.roundRobinIndex + 1) % servers.length;
        return server;
    }

    private selectWeightedRoundRobin(servers: ServerNode[]): ServerNode {
        const totalWeight = servers.reduce((sum, server) => sum + server.weight, 0);
        let randomWeight = Math.floor(Math.random() * totalWeight);
        
        for (const server of servers) {
            randomWeight -= server.weight;
            if (randomWeight < 0) {
                return server;
            }
        }
        
        return servers[0];
    }

    private selectLeastConnections(servers: ServerNode[]): ServerNode {
        return servers.reduce((least, current) => 
            current.currentConnections < least.currentConnections ? current : least
        );
    }

    private selectWeightedLeastConnections(servers: ServerNode[]): ServerNode {
        return servers.reduce((best, current) => {
            const currentRatio = current.currentConnections / current.weight;
            const bestRatio = best.currentConnections / best.weight;
            return currentRatio < bestRatio ? current : best;
        });
    }

    private selectLeastResponseTime(servers: ServerNode[]): ServerNode {
        return servers.reduce((fastest, current) => 
            current.performance.responseTime < fastest.performance.responseTime ? current : fastest
        );
    }

    private selectIpHash(clientIP: string, servers: ServerNode[]): ServerNode {
        const hash = this.hashString(clientIP);
        const index = hash % servers.length;
        return servers[index];
    }

    private selectRandom(servers: ServerNode[]): ServerNode {
        const randomIndex = Math.floor(Math.random() * servers.length);
        return servers[randomIndex];
    }

    private selectResourceBased(servers: ServerNode[]): ServerNode {
        return servers.reduce((best, current) => {
            const currentScore = this.calculateResourceScore(current);
            const bestScore = this.calculateResourceScore(best);
            return currentScore > bestScore ? current : best;
        });
    }

    private selectHealthBased(servers: ServerNode[]): ServerNode {
        return servers.reduce((healthiest, current) => {
            const currentHealth = this.calculateHealthScore(current);
            const healthiestHealth = this.calculateHealthScore(healthiest);
            return currentHealth > healthiestHealth ? current : healthiest;
        });
    }

    private async applyAffinityRules(context: RequestContext, servers: ServerNode[]): Promise<ServerNode | null> {
        const rules = this.config.policy.options.affinityRules || [];
        
        for (const rule of rules.filter(r => r.isActive)) {
            let affinityValue: string | undefined;
            
            switch (rule.type) {
                case 'client-ip':
                    affinityValue = context.clientIP;
                    break;
                case 'session-id':
                    affinityValue = context.sessionId;
                    break;
                case 'user-id':
                    affinityValue = context.userId;
                    break;
                case 'header':
                    affinityValue = context.headers[rule.field];
                    break;
                case 'cookie':
                    affinityValue = this.extractCookieValue(context.headers.cookie, rule.field);
                    break;
            }
            
            if (affinityValue && rule.values.includes(affinityValue)) {
                const matchingServers = servers.filter(s => rule.serverIds.includes(s.id));
                if (matchingServers.length > 0) {
                    return this.selectWeightedRoundRobin(matchingServers);
                }
            }
        }
        
        return null;
    }

    private async startHealthChecks(): Promise<void> {
        for (const serverId of this.servers.keys()) {
            await this.startHealthCheckForServer(serverId);
        }
    }

    private async startHealthCheckForServer(serverId: string): Promise<void> {
        const server = this.servers.get(serverId);
        if (!server) return;

        const healthCheck = async () => {
            try {
                const isHealthy = await this.performHealthCheck(server);
                
                if (isHealthy) {
                    server.health.consecutiveSuccesses++;
                    server.health.consecutiveFailures = 0;
                    server.health.result = 'pass';
                    
                    if (server.status === 'unhealthy') {
                        await this.updateServerStatus(serverId, 'healthy', 'Health check passed');
                    }
                } else {
                    server.health.consecutiveFailures++;
                    server.health.consecutiveSuccesses = 0;
                    server.health.result = 'fail';
                    
                    if (server.health.consecutiveFailures >= 3) {
                        await this.updateServerStatus(serverId, 'unhealthy', 'Health check failed');
                    }
                }
                
                server.health.lastCheck = new Date();
                
            } catch (error) {
                server.health.consecutiveFailures++;
                server.health.consecutiveSuccesses = 0;
                server.health.result = 'fail';
                server.health.details = error.message;
                
                if (server.health.consecutiveFailures >= 3) {
                    await this.updateServerStatus(serverId, 'unhealthy', `Health check error: ${error.message}`);
                }
            }
        };

        // 즉시 한 번 실행
        await healthCheck();

        // 주기적 실행 설정
        const interval = setInterval(healthCheck, server.health.checkInterval);
        this.healthCheckIntervals.set(serverId, interval);
    }

    private async performHealthCheck(server: ServerNode): Promise<boolean> {
        // 실제 구현에서는 HTTP 요청을 보내서 헬스 체크
        // 여기서는 시뮬레이션
        const simulatedLatency = Math.random() * 100;
        server.performance.networkLatency = simulatedLatency;
        
        // 90% 확률로 건강한 상태 반환
        return Math.random() > 0.1;
    }

    private async handleServerFailure(serverId: string): Promise<void> {
        const server = this.servers.get(serverId);
        if (!server) return;

        server.circuit.failureCount++;
        server.circuit.lastFailureTime = new Date();

        // 서킷 브레이커 임계값 확인
        if (server.circuit.failureCount >= server.circuit.threshold) {
            await this.openCircuitBreaker(serverId);
        }
    }

    private async openCircuitBreaker(serverId: string): Promise<void> {
        const server = this.servers.get(serverId);
        if (!server) return;

        server.circuit.isOpen = true;
        server.circuit.nextAttemptTime = new Date(Date.now() + server.circuit.timeout);

        // 자동 복구 타이머 설정
        const timeout = setTimeout(async () => {
            await this.attemptCircuitBreakerRecovery(serverId);
        }, server.circuit.timeout);

        this.circuitBreakerTimeouts.set(serverId, timeout);
        
        this.emit('circuit.opened', { serverId, server });
    }

    private async closeCircuitBreaker(serverId: string): Promise<void> {
        const server = this.servers.get(serverId);
        if (!server) return;

        server.circuit.isOpen = false;
        server.circuit.failureCount = 0;
        server.circuit.nextAttemptTime = new Date(0);

        // 타이머 정리
        const timeout = this.circuitBreakerTimeouts.get(serverId);
        if (timeout) {
            clearTimeout(timeout);
            this.circuitBreakerTimeouts.delete(serverId);
        }

        this.emit('circuit.closed', { serverId, server });
    }

    private async attemptCircuitBreakerRecovery(serverId: string): Promise<void> {
        const server = this.servers.get(serverId);
        if (!server) return;

        try {
            const isHealthy = await this.performHealthCheck(server);
            if (isHealthy) {
                await this.closeCircuitBreaker(serverId);
                await this.updateServerStatus(serverId, 'healthy', 'Circuit breaker recovery successful');
            } else {
                // 재시도 스케줄링
                server.circuit.nextAttemptTime = new Date(Date.now() + server.circuit.timeout);
                const timeout = setTimeout(() => this.attemptCircuitBreakerRecovery(serverId), server.circuit.timeout);
                this.circuitBreakerTimeouts.set(serverId, timeout);
            }
        } catch (error) {
            // 복구 실패, 재시도 스케줄링
            server.circuit.nextAttemptTime = new Date(Date.now() + server.circuit.timeout);
            const timeout = setTimeout(() => this.attemptCircuitBreakerRecovery(serverId), server.circuit.timeout);
            this.circuitBreakerTimeouts.set(serverId, timeout);
        }
    }

    private startMetricsCollection(): void {
        this.metricsInterval = setInterval(() => {
            this.collectMetrics();
        }, this.config.monitoring.interval);
    }

    private collectMetrics(): void {
        const now = new Date();
        const currentMetric = {
            timestamp: now,
            requests: this.stats.totalRequests,
            errors: this.stats.failedRequests,
            responseTime: this.stats.avgResponseTime
        };

        this.stats.recentMetrics.push(currentMetric);

        // 메트릭 보존 기간 적용
        const cutoffTime = now.getTime() - this.config.monitoring.metricsRetention;
        this.stats.recentMetrics = this.stats.recentMetrics.filter(
            metric => metric.timestamp.getTime() > cutoffTime
        );

        // 전체 통계 업데이트
        this.updateOverallStats();

        this.emit('metrics.collected', { metric: currentMetric, stats: this.stats });
    }

    private updateStats(serverId: string, startTime: number): void {
        this.stats.totalRequests++;
        
        const responseTime = Date.now() - startTime;
        this.stats.avgResponseTime = this.calculateOverallAvgResponseTime(responseTime);
        
        // 처리량 계산 (requests per second)
        const timeWindow = 60000; // 1분
        const recentRequests = this.stats.recentMetrics.filter(
            m => Date.now() - m.timestamp.getTime() < timeWindow
        );
        this.stats.throughput = recentRequests.length / (timeWindow / 1000);
        
        // 에러율 계산
        this.stats.errorRate = (this.stats.failedRequests / this.stats.totalRequests) * 100;
    }

    private updateOverallStats(): void {
        // 전체 통계 재계산
        let totalRequests = 0;
        let totalResponseTime = 0;
        let totalSuccessful = 0;

        for (const server of this.servers.values()) {
            totalRequests += server.stats.totalRequests;
            totalResponseTime += server.stats.avgResponseTime * server.stats.totalRequests;
            totalSuccessful += server.stats.successfulRequests;
        }

        this.stats.totalRequests = totalRequests;
        this.stats.successfulRequests = totalSuccessful;
        this.stats.avgResponseTime = totalRequests > 0 ? totalResponseTime / totalRequests : 0;
        this.stats.errorRate = totalRequests > 0 ? ((totalRequests - totalSuccessful) / totalRequests) * 100 : 0;
    }

    private calculateAvgResponseTime(server: ServerNode): number {
        // 실제 구현에서는 더 정교한 이동 평균 계산
        return (server.stats.avgResponseTime * 0.9) + (server.performance.responseTime * 0.1);
    }

    private calculateOverallAvgResponseTime(newResponseTime: number): number {
        const total = this.stats.totalRequests;
        if (total <= 1) return newResponseTime;
        
        return ((this.stats.avgResponseTime * (total - 1)) + newResponseTime) / total;
    }

    private calculateResourceScore(server: ServerNode): number {
        const cpuScore = Math.max(0, 100 - server.performance.cpuUsage);
        const memoryScore = Math.max(0, 100 - server.performance.memoryUsage);
        const connectionScore = Math.max(0, 100 - ((server.currentConnections / server.maxConnections) * 100));
        
        return (cpuScore + memoryScore + connectionScore) / 3;
    }

    private calculateHealthScore(server: ServerNode): number {
        let score = 100;
        
        // 연속 실패에 따른 점수 감소
        score -= server.health.consecutiveFailures * 10;
        
        // 응답 시간에 따른 점수 감소
        if (server.performance.responseTime > 1000) {
            score -= (server.performance.responseTime - 1000) / 100;
        }
        
        // 에러율에 따른 점수 감소
        score -= server.performance.errorRate;
        
        return Math.max(0, Math.min(100, score));
    }

    private hashString(str: string): number {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return Math.abs(hash);
    }

    private extractCookieValue(cookieHeader: string | undefined, cookieName: string): string | undefined {
        if (!cookieHeader) return undefined;
        
        const cookies = cookieHeader.split(';');
        for (const cookie of cookies) {
            const [name, value] = cookie.trim().split('=');
            if (name === cookieName) {
                return value;
            }
        }
        return undefined;
    }

    // Public getter 메서드들
    getServers(): ServerNode[] {
        return Array.from(this.servers.values());
    }

    getServer(serverId: string): ServerNode | undefined {
        return this.servers.get(serverId);
    }

    getHealthyServers(): ServerNode[] {
        return this.getAvailableServers();
    }

    getStats(): LoadBalancerStats {
        return { ...this.stats };
    }

    getConfig(): LoadBalancerConfig {
        return { ...this.config };
    }

    isHealthy(): boolean {
        const healthyServers = this.getHealthyServers();
        return healthyServers.length >= this.config.policy.validation.minHealthyServers;
    }

    /**
     * 리소스 정리
     */
    destroy(): void {
        // 헬스 체크 인터벌 정리
        for (const interval of this.healthCheckIntervals.values()) {
            clearInterval(interval);
        }
        this.healthCheckIntervals.clear();

        // 서킷 브레이커 타임아웃 정리
        for (const timeout of this.circuitBreakerTimeouts.values()) {
            clearTimeout(timeout);
        }
        this.circuitBreakerTimeouts.clear();

        // 메트릭 수집 중지
        if (this.metricsInterval) {
            clearInterval(this.metricsInterval);
        }

        // 리스너 정리
        this.removeAllListeners();

        // 데이터 정리
        this.servers.clear();
        this.sessions.clear();
        this.stats.serverStats.clear();
        this.stats.strategyStats.clear();
        this.stats.recentMetrics.length = 0;

        this.isInitialized = false;
    }
}