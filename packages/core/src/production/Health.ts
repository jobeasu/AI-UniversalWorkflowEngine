/**
 * Health.ts
 * 헬스체크 및 상태 진단 시스템
 * 컴포넌트 헬스체크, 의존성 상태 확인, 자동 복구
 */

export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy' | 'unknown' | 'maintenance';
export type CheckType = 'ping' | 'http' | 'database' | 'redis' | 'file_system' | 'memory' | 'cpu' | 'custom';
export type RecoveryAction = 'restart' | 'scale_up' | 'scale_down' | 'circuit_break' | 'failover' | 'alert' | 'custom';

export interface HealthCheck {
    /** 체크 정보 */
    id: string;
    name: string;
    type: CheckType;
    description?: string;
    
    /** 체크 설정 */
    config: {
        endpoint?: string;
        timeout: number;
        interval: number;
        retryCount: number;
        retryDelay: number;
        
        /** 타입별 설정 */
        http?: {
            method: 'GET' | 'POST' | 'HEAD';
            headers?: { [key: string]: string };
            expectedStatus?: number[];
            expectedResponse?: string;
        };
        
        database?: {
            connectionString: string;
            query?: string;
            expectedResult?: any;
        };
        
        redis?: {
            host: string;
            port: number;
            password?: string;
            database?: number;
        };
        
        fileSystem?: {
            path: string;
            permissions?: string[];
            minSize?: number;
            maxSize?: number;
        };
        
        memory?: {
            maxUsage: number; // 퍼센트
            maxResident: number; // MB
        };
        
        cpu?: {
            maxUsage: number; // 퍼센트
            sampleDuration: number; // 밀리초
        };
        
        custom?: {
            script?: string;
            command?: string;
            args?: string[];
            env?: { [key: string]: string };
        };
    };
    
    /** 임계값 */
    thresholds: {
        healthy: { [key: string]: any };
        degraded: { [key: string]: any };
        unhealthy: { [key: string]: any };
    };
    
    /** 의존성 */
    dependencies: string[]; // 다른 헬스체크 ID들
    
    /** 복구 설정 */
    recovery: {
        enabled: boolean;
        maxAttempts: number;
        backoffMultiplier: number;
        actions: Array<{
            type: RecoveryAction;
            config?: any;
            condition?: string;
        }>;
    };
    
    /** 상태 */
    enabled: boolean;
    status: HealthStatus;
    lastCheck?: number;
    consecutiveFailures: number;
    
    /** 메타데이터 */
    tags: string[];
    environment: 'dev' | 'test' | 'staging' | 'prod';
    criticality: 'low' | 'medium' | 'high' | 'critical';
    owner: string;
    createdAt: number;
    updatedAt: number;
}

export interface HealthCheckResult {
    /** 결과 정보 */
    id: string;
    checkId: string;
    timestamp: number;
    duration: number;
    
    /** 상태 */
    status: HealthStatus;
    
    /** 세부 결과 */
    details: {
        message?: string;
        data?: any;
        metrics?: { [key: string]: number };
        error?: string;
        stackTrace?: string;
    };
    
    /** 체크별 특화 결과 */
    checkSpecific?: {
        http?: {
            statusCode: number;
            responseTime: number;
            responseSize: number;
            headers?: { [key: string]: string };
        };
        
        database?: {
            connectionTime: number;
            queryTime: number;
            rowCount?: number;
            result?: any;
        };
        
        redis?: {
            connectionTime: number;
            ping: number;
            memoryUsage?: number;
            connectedClients?: number;
        };
        
        fileSystem?: {
            exists: boolean;
            size: number;
            permissions: string;
            lastModified: number;
        };
        
        memory?: {
            usage: number;
            resident: number;
            heap: number;
            external: number;
        };
        
        cpu?: {
            usage: number;
            load: number[];
            processes: number;
        };
    };
    
    /** 복구 정보 */
    recoveryAttempted?: boolean;
    recoveryActions?: Array<{
        action: RecoveryAction;
        timestamp: number;
        success: boolean;
        error?: string;
    }>;
    
    /** 메타데이터 */
    environment: string;
    correlationId?: string;
}

export interface DependencyMap {
    /** 의존성 그래프 */
    nodes: Array<{
        id: string;
        name: string;
        type: string;
        status: HealthStatus;
        criticality: HealthCheck['criticality'];
    }>;
    
    edges: Array<{
        source: string;
        target: string;
        type: 'depends_on' | 'provides_for';
    }>;
    
    /** 분석 결과 */
    analysis: {
        criticalPath: string[];
        singlePointsOfFailure: string[];
        circularDependencies: string[][];
        isolatedNodes: string[];
    };
    
    /** 영향 분석 */
    impactAnalysis: { [checkId: string]: {
        directDependents: string[];
        indirectDependents: string[];
        totalImpact: number;
    }};
}

export interface HealthSummary {
    /** 전체 상태 */
    overallStatus: HealthStatus;
    lastUpdate: number;
    
    /** 카테고리별 상태 */
    byCategory: {
        [category: string]: {
            status: HealthStatus;
            total: number;
            healthy: number;
            degraded: number;
            unhealthy: number;
            unknown: number;
        };
    };
    
    /** 환경별 상태 */
    byEnvironment: {
        [environment: string]: {
            status: HealthStatus;
            total: number;
            issues: number;
        };
    };
    
    /** 중요도별 상태 */
    byCriticality: {
        [criticality: string]: {
            status: HealthStatus;
            total: number;
            issues: number;
        };
    };
    
    /** 추세 */
    trends: Array<{
        timestamp: number;
        status: HealthStatus;
        issueCount: number;
        availabilityPercentage: number;
    }>;
    
    /** 경고 */
    warnings: Array<{
        type: 'dependency_failure' | 'repeated_failures' | 'performance_degradation' | 'resource_exhaustion';
        message: string;
        affectedChecks: string[];
        severity: 'low' | 'medium' | 'high';
    }>;
}

export interface RecoveryPlan {
    /** 계획 정보 */
    id: string;
    name: string;
    triggerConditions: Array<{
        checkId: string;
        status: HealthStatus;
        duration: number; // 상태 지속 시간
    }>;
    
    /** 복구 단계 */
    steps: Array<{
        id: string;
        name: string;
        action: RecoveryAction;
        config: any;
        timeout: number;
        retryPolicy: {
            maxAttempts: number;
            backoff: 'fixed' | 'exponential' | 'linear';
            delay: number;
        };
        conditions?: {
            prerequisites?: string[]; // 다른 단계 ID
            skipIf?: string; // 조건식
        };
    }>;
    
    /** 설정 */
    settings: {
        enabled: boolean;
        automaticExecution: boolean;
        requireApproval: boolean;
        notificationChannels: string[];
        cooldownPeriod: number; // 재실행 방지 시간
    };
    
    /** 메타데이터 */
    createdAt: number;
    createdBy: string;
    lastExecuted?: number;
    executionCount: number;
    successRate: number;
}

export class HealthSystem {
    private checks = new Map<string, HealthCheck>();
    private results = new Map<string, HealthCheckResult[]>();
    private recoveryPlans = new Map<string, RecoveryPlan>();
    
    private checkTimers = new Map<string, NodeJS.Timeout>();
    private summaryUpdateTimer?: NodeJS.Timeout;
    
    private currentSummary?: HealthSummary;
    private dependencyMap?: DependencyMap;
    
    private eventListeners: { [event: string]: Function[] } = {};

    constructor(
        private config: {
            maxResultsHistory: number;
            summaryUpdateInterval: number;
            enableAutoRecovery: boolean;
            recoveryNotificationChannels: string[];
            dependencyAnalysisInterval: number;
            defaultTimeout: number;
            defaultRetryCount: number;
            logLevel: 'debug' | 'info' | 'warn' | 'error';
        }
    ) {
        this.startBackgroundTasks();
    }

    /**
     * 헬스체크 관리
     */
    async addHealthCheck(check: Omit<HealthCheck, 'id' | 'status' | 'lastCheck' | 'consecutiveFailures' | 'createdAt' | 'updatedAt'>): Promise<string> {
        const checkId = this.generateCheckId();
        
        const healthCheck: HealthCheck = {
            id: checkId,
            status: 'unknown',
            lastCheck: undefined,
            consecutiveFailures: 0,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ...check
        };
        
        this.checks.set(checkId, healthCheck);
        this.results.set(checkId, []);
        
        if (check.enabled) {
            await this.startHealthCheck(checkId);
        }
        
        // 의존성 맵 재구성
        this.buildDependencyMap();
        
        this.emit('health_check_added', { checkId, check: healthCheck });
        
        this.log('info', `헬스체크 추가됨: ${check.name} (${checkId})`);
        
        return checkId;
    }

    async updateHealthCheck(checkId: string, updates: Partial<HealthCheck>): Promise<boolean> {
        const check = this.checks.get(checkId);
        if (!check) {
            return false;
        }
        
        const wasEnabled = check.enabled;
        const updatedCheck = {
            ...check,
            ...updates,
            updatedAt: Date.now()
        };
        
        this.checks.set(checkId, updatedCheck);
        
        // 헬스체크 활성화/비활성화 처리
        if (wasEnabled && !updatedCheck.enabled) {
            await this.stopHealthCheck(checkId);
        } else if (!wasEnabled && updatedCheck.enabled) {
            await this.startHealthCheck(checkId);
        } else if (updatedCheck.enabled) {
            // 설정 변경으로 재시작
            await this.stopHealthCheck(checkId);
            await this.startHealthCheck(checkId);
        }
        
        // 의존성 변경 시 맵 재구성
        if (updates.dependencies) {
            this.buildDependencyMap();
        }
        
        this.emit('health_check_updated', { checkId, check: updatedCheck });
        
        this.log('info', `헬스체크 업데이트됨: ${check.name}`);
        
        return true;
    }

    async removeHealthCheck(checkId: string): Promise<boolean> {
        const check = this.checks.get(checkId);
        if (!check) {
            return false;
        }
        
        await this.stopHealthCheck(checkId);
        
        this.checks.delete(checkId);
        this.results.delete(checkId);
        
        // 의존성 맵 재구성
        this.buildDependencyMap();
        
        this.emit('health_check_removed', { checkId, check });
        
        this.log('info', `헬스체크 제거됨: ${check.name}`);
        
        return true;
    }

    /**
     * 헬스체크 실행
     */
    private async startHealthCheck(checkId: string): Promise<void> {
        const check = this.checks.get(checkId);
        if (!check || !check.enabled) {
            return;
        }
        
        // 기존 타이머 정리
        const existingTimer = this.checkTimers.get(checkId);
        if (existingTimer) {
            clearInterval(existingTimer);
        }
        
        // 즉시 체크 실행
        await this.performHealthCheck(checkId);
        
        // 주기적 체크 시작
        const timer = setInterval(async () => {
            await this.performHealthCheck(checkId);
        }, check.config.interval);
        
        this.checkTimers.set(checkId, timer);
        
        this.log('debug', `헬스체크 시작: ${check.name} (간격: ${check.config.interval}ms)`);
    }

    private async stopHealthCheck(checkId: string): Promise<void> {
        const timer = this.checkTimers.get(checkId);
        if (timer) {
            clearInterval(timer);
            this.checkTimers.delete(checkId);
        }
        
        const check = this.checks.get(checkId);
        if (check) {
            this.log('debug', `헬스체크 중지: ${check.name}`);
        }
    }

    private async performHealthCheck(checkId: string): Promise<void> {
        const check = this.checks.get(checkId);
        if (!check) {
            return;
        }
        
        const startTime = Date.now();
        let result: HealthCheckResult;
        
        try {
            // 의존성 체크
            const dependenciesHealthy = await this.checkDependencies(check);
            if (!dependenciesHealthy) {
                result = {
                    id: this.generateResultId(),
                    checkId,
                    timestamp: startTime,
                    duration: Date.now() - startTime,
                    status: 'degraded',
                    details: {
                        message: '의존성 체크 실패',
                        data: { dependenciesStatus: 'unhealthy' }
                    },
                    environment: check.environment
                };
            } else {
                // 실제 헬스체크 수행
                result = await this.executeHealthCheck(check, startTime);
            }
            
        } catch (error) {
            result = {
                id: this.generateResultId(),
                checkId,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status: 'unhealthy',
                details: {
                    error: (error as Error).message,
                    stackTrace: (error as Error).stack
                },
                environment: check.environment
            };
        }
        
        // 결과 저장
        await this.storeResult(result);
        
        // 체크 상태 업데이트
        const previousStatus = check.status;
        check.status = result.status;
        check.lastCheck = result.timestamp;
        
        if (result.status === 'unhealthy') {
            check.consecutiveFailures++;
        } else {
            check.consecutiveFailures = 0;
        }
        
        // 복구 시도 (필요한 경우)
        if (this.config.enableAutoRecovery && result.status === 'unhealthy') {
            await this.attemptRecovery(check, result);
        }
        
        // 상태 변경 이벤트
        if (previousStatus !== result.status) {
            this.emit('status_changed', {
                checkId,
                previousStatus,
                currentStatus: result.status,
                check,
                result
            });
        }
        
        this.emit('health_check_completed', { checkId, check, result });
        
        this.log('debug', `헬스체크 완료: ${check.name} - ${result.status} (${result.duration}ms)`);
    }

    private async executeHealthCheck(check: HealthCheck, startTime: number): Promise<HealthCheckResult> {
        switch (check.type) {
            case 'http':
                return await this.executeHttpCheck(check, startTime);
            case 'database':
                return await this.executeDatabaseCheck(check, startTime);
            case 'redis':
                return await this.executeRedisCheck(check, startTime);
            case 'file_system':
                return await this.executeFileSystemCheck(check, startTime);
            case 'memory':
                return await this.executeMemoryCheck(check, startTime);
            case 'cpu':
                return await this.executeCpuCheck(check, startTime);
            case 'ping':
                return await this.executePingCheck(check, startTime);
            case 'custom':
                return await this.executeCustomCheck(check, startTime);
            default:
                throw new HealthError(`지원되지 않는 체크 타입: ${check.type}`);
        }
    }

    private async executeHttpCheck(check: HealthCheck, startTime: number): Promise<HealthCheckResult> {
        const httpConfig = check.config.http!;
        const endpoint = check.config.endpoint!;
        
        try {
            // 실제 구현에서는 HTTP 클라이언트 사용
            const responseTime = Math.random() * 1000;
            const statusCode = 200; // 스텁
            const responseSize = Math.floor(Math.random() * 10000);
            
            let status: HealthStatus = 'healthy';
            
            // 상태 코드 확인
            if (httpConfig.expectedStatus && !httpConfig.expectedStatus.includes(statusCode)) {
                status = 'unhealthy';
            }
            
            // 응답 시간 확인
            if (responseTime > check.config.timeout) {
                status = 'degraded';
            }
            
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status,
                details: {
                    message: `HTTP 체크 완료: ${statusCode}`,
                    metrics: { response_time: responseTime, status_code: statusCode }
                },
                checkSpecific: {
                    http: {
                        statusCode,
                        responseTime,
                        responseSize,
                        headers: { 'content-type': 'application/json' }
                    }
                },
                environment: check.environment
            };
            
        } catch (error) {
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status: 'unhealthy',
                details: {
                    error: (error as Error).message,
                    data: { endpoint }
                },
                environment: check.environment
            };
        }
    }

    private async executeDatabaseCheck(check: HealthCheck, startTime: number): Promise<HealthCheckResult> {
        const dbConfig = check.config.database!;
        
        try {
            const connectionTime = Math.random() * 100;
            const queryTime = Math.random() * 500;
            const rowCount = Math.floor(Math.random() * 1000);
            
            let status: HealthStatus = 'healthy';
            
            if (connectionTime > 5000) {
                status = 'unhealthy';
            } else if (connectionTime > 1000 || queryTime > 2000) {
                status = 'degraded';
            }
            
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status,
                details: {
                    message: `데이터베이스 체크 완료`,
                    metrics: { connection_time: connectionTime, query_time: queryTime }
                },
                checkSpecific: {
                    database: {
                        connectionTime,
                        queryTime,
                        rowCount,
                        result: { status: 'connected' }
                    }
                },
                environment: check.environment
            };
            
        } catch (error) {
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status: 'unhealthy',
                details: {
                    error: (error as Error).message,
                    data: { connectionString: dbConfig.connectionString }
                },
                environment: check.environment
            };
        }
    }

    private async executeRedisCheck(check: HealthCheck, startTime: number): Promise<HealthCheckResult> {
        const redisConfig = check.config.redis!;
        
        try {
            const connectionTime = Math.random() * 50;
            const ping = Math.random() * 10;
            const memoryUsage = Math.random() * 100;
            const connectedClients = Math.floor(Math.random() * 100);
            
            let status: HealthStatus = 'healthy';
            
            if (connectionTime > 1000 || ping > 100) {
                status = 'degraded';
            }
            
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status,
                details: {
                    message: `Redis 체크 완료`,
                    metrics: { connection_time: connectionTime, ping }
                },
                checkSpecific: {
                    redis: {
                        connectionTime,
                        ping,
                        memoryUsage,
                        connectedClients
                    }
                },
                environment: check.environment
            };
            
        } catch (error) {
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status: 'unhealthy',
                details: {
                    error: (error as Error).message,
                    data: { host: redisConfig.host, port: redisConfig.port }
                },
                environment: check.environment
            };
        }
    }

    private async executeFileSystemCheck(check: HealthCheck, startTime: number): Promise<HealthCheckResult> {
        const fsConfig = check.config.fileSystem!;
        
        try {
            const exists = Math.random() > 0.1; // 90% 확률로 존재
            const size = Math.floor(Math.random() * 1000000);
            const permissions = 'rw-r--r--';
            const lastModified = Date.now() - Math.random() * 86400000;
            
            let status: HealthStatus = 'healthy';
            
            if (!exists) {
                status = 'unhealthy';
            } else if (fsConfig.minSize && size < fsConfig.minSize) {
                status = 'degraded';
            } else if (fsConfig.maxSize && size > fsConfig.maxSize) {
                status = 'degraded';
            }
            
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status,
                details: {
                    message: `파일 시스템 체크 완료`,
                    metrics: { file_size: size }
                },
                checkSpecific: {
                    fileSystem: {
                        exists,
                        size,
                        permissions,
                        lastModified
                    }
                },
                environment: check.environment
            };
            
        } catch (error) {
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status: 'unhealthy',
                details: {
                    error: (error as Error).message,
                    data: { path: fsConfig.path }
                },
                environment: check.environment
            };
        }
    }

    private async executeMemoryCheck(check: HealthCheck, startTime: number): Promise<HealthCheckResult> {
        const memConfig = check.config.memory!;
        
        try {
            const usage = Math.random() * 100;
            const resident = Math.random() * 1024; // MB
            const heap = Math.random() * 512;
            const external = Math.random() * 64;
            
            let status: HealthStatus = 'healthy';
            
            if (usage > memConfig.maxUsage || resident > memConfig.maxResident) {
                status = 'unhealthy';
            } else if (usage > memConfig.maxUsage * 0.8 || resident > memConfig.maxResident * 0.8) {
                status = 'degraded';
            }
            
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status,
                details: {
                    message: `메모리 체크 완료`,
                    metrics: { memory_usage: usage, resident_mb: resident }
                },
                checkSpecific: {
                    memory: {
                        usage,
                        resident,
                        heap,
                        external
                    }
                },
                environment: check.environment
            };
            
        } catch (error) {
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status: 'unhealthy',
                details: {
                    error: (error as Error).message
                },
                environment: check.environment
            };
        }
    }

    private async executeCpuCheck(check: HealthCheck, startTime: number): Promise<HealthCheckResult> {
        const cpuConfig = check.config.cpu!;
        
        try {
            const usage = Math.random() * 100;
            const load = [Math.random() * 2, Math.random() * 2, Math.random() * 2];
            const processes = Math.floor(Math.random() * 200) + 50;
            
            let status: HealthStatus = 'healthy';
            
            if (usage > cpuConfig.maxUsage) {
                status = 'unhealthy';
            } else if (usage > cpuConfig.maxUsage * 0.8) {
                status = 'degraded';
            }
            
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status,
                details: {
                    message: `CPU 체크 완료`,
                    metrics: { cpu_usage: usage, load_1m: load[0] || 0 }
                },
                checkSpecific: {
                    cpu: {
                        usage,
                        load,
                        processes
                    }
                },
                environment: check.environment
            };
            
        } catch (error) {
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status: 'unhealthy',
                details: {
                    error: (error as Error).message
                },
                environment: check.environment
            };
        }
    }

    private async executePingCheck(check: HealthCheck, startTime: number): Promise<HealthCheckResult> {
        try {
            const responseTime = Math.random() * 100;
            const packetLoss = Math.random() * 5;
            
            let status: HealthStatus = 'healthy';
            
            if (responseTime > check.config.timeout || packetLoss > 5) {
                status = 'unhealthy';
            } else if (responseTime > check.config.timeout * 0.8 || packetLoss > 1) {
                status = 'degraded';
            }
            
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status,
                details: {
                    message: `핑 체크 완료`,
                    metrics: { response_time: responseTime, packet_loss: packetLoss }
                },
                environment: check.environment
            };
            
        } catch (error) {
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status: 'unhealthy',
                details: {
                    error: (error as Error).message,
                    data: { endpoint: check.config.endpoint }
                },
                environment: check.environment
            };
        }
    }

    private async executeCustomCheck(check: HealthCheck, startTime: number): Promise<HealthCheckResult> {
        const customConfig = check.config.custom!;
        
        try {
            // 실제 구현에서는 커스텀 스크립트/명령 실행
            const exitCode = Math.random() > 0.9 ? 1 : 0;
            
            const status: HealthStatus = exitCode === 0 ? 'healthy' : 'unhealthy';
            
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status,
                details: {
                    message: `커스텀 체크 완료: exit code ${exitCode}`,
                    data: { exitCode, script: customConfig.script }
                },
                environment: check.environment
            };
            
        } catch (error) {
            return {
                id: this.generateResultId(),
                checkId: check.id,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status: 'unhealthy',
                details: {
                    error: (error as Error).message,
                    data: customConfig
                },
                environment: check.environment
            };
        }
    }

    /**
     * 의존성 관리
     */
    private async checkDependencies(check: HealthCheck): Promise<boolean> {
        if (check.dependencies.length === 0) {
            return true;
        }
        
        for (const depId of check.dependencies) {
            const depCheck = this.checks.get(depId);
            if (!depCheck) {
                continue;
            }
            
            if (depCheck.status === 'unhealthy') {
                return false;
            }
        }
        
        return true;
    }

    private buildDependencyMap(): void {
        const nodes = Array.from(this.checks.values()).map(check => ({
            id: check.id,
            name: check.name,
            type: check.type,
            status: check.status,
            criticality: check.criticality
        }));
        
        const edges: DependencyMap['edges'] = [];
        
        for (const check of this.checks.values()) {
            for (const depId of check.dependencies) {
                edges.push({
                    source: check.id,
                    target: depId,
                    type: 'depends_on'
                });
                
                edges.push({
                    source: depId,
                    target: check.id,
                    type: 'provides_for'
                });
            }
        }
        
        // 분석 수행
        const analysis = this.analyzeDependencies(nodes, edges);
        const impactAnalysis = this.analyzeImpact(nodes, edges);
        
        this.dependencyMap = {
            nodes,
            edges,
            analysis,
            impactAnalysis
        };
        
        this.log('info', `의존성 맵 업데이트됨: ${nodes.length}개 노드, ${edges.length}개 엣지`);
    }

    private analyzeDependencies(nodes: DependencyMap['nodes'], edges: DependencyMap['edges']): DependencyMap['analysis'] {
        // 임계 경로 찾기
        const criticalPath = this.findCriticalPath(nodes, edges);
        
        // 단일 장애점 찾기
        const singlePointsOfFailure = this.findSinglePointsOfFailure(nodes, edges);
        
        // 순환 의존성 찾기
        const circularDependencies = this.findCircularDependencies(nodes, edges);
        
        // 고립된 노드 찾기
        const isolatedNodes = nodes
            .filter(node => !edges.some(edge => edge.source === node.id || edge.target === node.id))
            .map(node => node.id);
        
        return {
            criticalPath,
            singlePointsOfFailure,
            circularDependencies,
            isolatedNodes
        };
    }

    private findCriticalPath(nodes: DependencyMap['nodes'], edges: DependencyMap['edges']): string[] {
        // 중요도가 높고 많은 의존성을 가진 경로 찾기
        const criticalNodes = nodes
            .filter(node => node.criticality === 'critical')
            .sort((a, b) => {
                const aEdges = edges.filter(edge => edge.source === a.id).length;
                const bEdges = edges.filter(edge => edge.source === b.id).length;
                return bEdges - aEdges;
            });
        
        return criticalNodes.slice(0, 5).map(node => node.id);
    }

    private findSinglePointsOfFailure(nodes: DependencyMap['nodes'], edges: DependencyMap['edges']): string[] {
        const spofs: string[] = [];
        
        for (const node of nodes) {
            // 이 노드를 제거했을 때 연결이 끊어지는지 확인
            const dependents = edges
                .filter(edge => edge.target === node.id && edge.type === 'depends_on')
                .map(edge => edge.source);
            
            if (dependents.length > 1) {
                spofs.push(node.id);
            }
        }
        
        return spofs;
    }

    private findCircularDependencies(nodes: DependencyMap['nodes'], edges: DependencyMap['edges']): string[][] {
        const cycles: string[][] = [];
        const visited = new Set<string>();
        const recursionStack = new Set<string>();
        
        const dfs = (nodeId: string, path: string[]): void => {
            if (recursionStack.has(nodeId)) {
                // 순환 발견
                const cycleStart = path.indexOf(nodeId);
                if (cycleStart >= 0) {
                    cycles.push(path.slice(cycleStart));
                }
                return;
            }
            
            if (visited.has(nodeId)) {
                return;
            }
            
            visited.add(nodeId);
            recursionStack.add(nodeId);
            path.push(nodeId);
            
            const dependencies = edges
                .filter(edge => edge.source === nodeId && edge.type === 'depends_on')
                .map(edge => edge.target);
            
            for (const depId of dependencies) {
                dfs(depId, [...path]);
            }
            
            recursionStack.delete(nodeId);
        };
        
        for (const node of nodes) {
            if (!visited.has(node.id)) {
                dfs(node.id, []);
            }
        }
        
        return cycles;
    }

    private analyzeImpact(nodes: DependencyMap['nodes'], edges: DependencyMap['edges']): DependencyMap['impactAnalysis'] {
        const impactAnalysis: DependencyMap['impactAnalysis'] = {};
        
        for (const node of nodes) {
            const directDependents = edges
                .filter(edge => edge.target === node.id && edge.type === 'depends_on')
                .map(edge => edge.source);
            
            const indirectDependents = this.findIndirectDependents(node.id, edges, new Set());
            
            impactAnalysis[node.id] = {
                directDependents,
                indirectDependents: Array.from(indirectDependents),
                totalImpact: directDependents.length + indirectDependents.size
            };
        }
        
        return impactAnalysis;
    }

    private findIndirectDependents(nodeId: string, edges: DependencyMap['edges'], visited: Set<string>): Set<string> {
        if (visited.has(nodeId)) {
            return new Set();
        }
        
        visited.add(nodeId);
        const indirectDependents = new Set<string>();
        
        const directDependents = edges
            .filter(edge => edge.target === nodeId && edge.type === 'depends_on')
            .map(edge => edge.source);
        
        for (const dependent of directDependents) {
            indirectDependents.add(dependent);
            
            const subDependents = this.findIndirectDependents(dependent, edges, new Set(visited));
            subDependents.forEach(dep => indirectDependents.add(dep));
        }
        
        return indirectDependents;
    }

    /**
     * 자동 복구
     */
    private async attemptRecovery(check: HealthCheck, result: HealthCheckResult): Promise<void> {
        if (!check.recovery.enabled || check.consecutiveFailures < 2) {
            return;
        }
        
        if (check.consecutiveFailures > check.recovery.maxAttempts) {
            this.log('warn', `복구 시도 횟수 초과: ${check.name} (${check.consecutiveFailures}회)`);
            return;
        }
        
        const recoveryActions: HealthCheckResult['recoveryActions'] = [];
        
        for (const recoveryAction of check.recovery.actions) {
            try {
                const success = await this.executeRecoveryAction(check, recoveryAction, result);
                
                recoveryActions.push({
                    action: recoveryAction.type,
                    timestamp: Date.now(),
                    success,
                    error: success ? undefined : 'Recovery action failed'
                });
                
                if (success) {
                    this.log('info', `복구 성공: ${check.name} - ${recoveryAction.type}`);
                    break;
                } else {
                    this.log('warn', `복구 실패: ${check.name} - ${recoveryAction.type}`);
                }
                
            } catch (error) {
                recoveryActions.push({
                    action: recoveryAction.type,
                    timestamp: Date.now(),
                    success: false,
                    error: (error as Error).message
                });
                
                this.log('error', `복구 오류: ${check.name} - ${recoveryAction.type}: ${(error as Error).message}`);
            }
        }
        
        // 복구 정보를 결과에 추가
        result.recoveryAttempted = true;
        result.recoveryActions = recoveryActions;
        
        this.emit('recovery_attempted', { checkId: check.id, check, result, actions: recoveryActions });
    }

    private async executeRecoveryAction(check: HealthCheck, action: HealthCheck['recovery']['actions'][0], result: HealthCheckResult): Promise<boolean> {
        switch (action.type) {
            case 'restart':
                return await this.executeRestartAction(check, action, result);
            case 'scale_up':
                return await this.executeScaleUpAction(check, action, result);
            case 'scale_down':
                return await this.executeScaleDownAction(check, action, result);
            case 'circuit_break':
                return await this.executeCircuitBreakAction(check, action, result);
            case 'failover':
                return await this.executeFailoverAction(check, action, result);
            case 'alert':
                return await this.executeAlertAction(check, action, result);
            case 'custom':
                return await this.executeCustomRecoveryAction(check, action, result);
            default:
                return false;
        }
    }

    private async executeRestartAction(check: HealthCheck, _action: HealthCheck['recovery']['actions'][0], _result: HealthCheckResult): Promise<boolean> {
        // 실제 구현에서는 서비스 재시작
        this.log('info', `재시작 액션 실행: ${check.name}`);
        return Math.random() > 0.3; // 70% 성공률
    }

    private async executeScaleUpAction(check: HealthCheck, _action: HealthCheck['recovery']['actions'][0], _result: HealthCheckResult): Promise<boolean> {
        // 실제 구현에서는 리소스 확장
        this.log('info', `스케일 업 액션 실행: ${check.name}`);
        return Math.random() > 0.2; // 80% 성공률
    }

    private async executeScaleDownAction(check: HealthCheck, _action: HealthCheck['recovery']['actions'][0], _result: HealthCheckResult): Promise<boolean> {
        // 실제 구현에서는 리소스 축소
        this.log('info', `스케일 다운 액션 실행: ${check.name}`);
        return Math.random() > 0.1; // 90% 성공률
    }

    private async executeCircuitBreakAction(check: HealthCheck, _action: HealthCheck['recovery']['actions'][0], _result: HealthCheckResult): Promise<boolean> {
        // 실제 구현에서는 회로 차단기 활성화
        this.log('info', `회로 차단 액션 실행: ${check.name}`);
        return Math.random() > 0.4; // 60% 성공률
    }

    private async executeFailoverAction(check: HealthCheck, _action: HealthCheck['recovery']['actions'][0], _result: HealthCheckResult): Promise<boolean> {
        // 실제 구현에서는 장애 조치
        this.log('info', `장애 조치 액션 실행: ${check.name}`);
        return Math.random() > 0.5; // 50% 성공률
    }

    private async executeAlertAction(check: HealthCheck, _action: HealthCheck['recovery']['actions'][0], _result: HealthCheckResult): Promise<boolean> {
        // 실제 구현에서는 알림 전송
        this.log('info', `알림 액션 실행: ${check.name}`);
        return true; // 알림은 항상 성공
    }

    private async executeCustomRecoveryAction(check: HealthCheck, _action: HealthCheck['recovery']['actions'][0], _result: HealthCheckResult): Promise<boolean> {
        // 실제 구현에서는 커스텀 스크립트 실행
        this.log('info', `커스텀 복구 액션 실행: ${check.name}`);
        return Math.random() > 0.3; // 70% 성공률
    }

    /**
     * 결과 저장
     */
    private async storeResult(result: HealthCheckResult): Promise<void> {
        const checkResults = this.results.get(result.checkId) || [];
        checkResults.push(result);
        
        // 히스토리 제한
        if (checkResults.length > this.config.maxResultsHistory) {
            checkResults.splice(0, checkResults.length - this.config.maxResultsHistory);
        }
        
        this.results.set(result.checkId, checkResults);
    }

    /**
     * 상태 요약
     */
    private async updateHealthSummary(): Promise<void> {
        const checks = Array.from(this.checks.values());
        const now = Date.now();
        
        // 전체 상태 계산
        const overallStatus = this.calculateOverallStatus(checks);
        
        // 카테고리별 상태
        const categories = new Set(checks.map(c => c.tags.find(tag => tag.startsWith('category:'))?.substring(9) || 'default'));
        const byCategory: HealthSummary['byCategory'] = {};
        
        for (const category of categories) {
            const categoryChecks = checks.filter(c => 
                c.tags.find(tag => tag.startsWith('category:'))?.substring(9) === category || 
                (category === 'default' && !c.tags.some(tag => tag.startsWith('category:')))
            );
            
            byCategory[category] = {
                status: this.calculateOverallStatus(categoryChecks),
                total: categoryChecks.length,
                healthy: categoryChecks.filter(c => c.status === 'healthy').length,
                degraded: categoryChecks.filter(c => c.status === 'degraded').length,
                unhealthy: categoryChecks.filter(c => c.status === 'unhealthy').length,
                unknown: categoryChecks.filter(c => c.status === 'unknown').length
            };
        }
        
        // 환경별 상태
        const environments = new Set(checks.map(c => c.environment));
        const byEnvironment: HealthSummary['byEnvironment'] = {};
        
        for (const env of environments) {
            const envChecks = checks.filter(c => c.environment === env);
            const issues = envChecks.filter(c => c.status === 'unhealthy' || c.status === 'degraded').length;
            
            byEnvironment[env] = {
                status: this.calculateOverallStatus(envChecks),
                total: envChecks.length,
                issues
            };
        }
        
        // 중요도별 상태
        const criticalities: HealthCheck['criticality'][] = ['low', 'medium', 'high', 'critical'];
        const byCriticality: HealthSummary['byCriticality'] = {};
        
        for (const criticality of criticalities) {
            const critChecks = checks.filter(c => c.criticality === criticality);
            const issues = critChecks.filter(c => c.status === 'unhealthy' || c.status === 'degraded').length;
            
            byCriticality[criticality] = {
                status: this.calculateOverallStatus(critChecks),
                total: critChecks.length,
                issues
            };
        }
        
        // 추세 계산 (간단화된 버전)
        const trends: HealthSummary['trends'] = [];
        for (let i = 6; i >= 0; i--) {
            const date = new Date(now - i * 24 * 60 * 60 * 1000);
            trends.push({
                timestamp: date.getTime(),
                status: overallStatus,
                issueCount: checks.filter(c => c.status === 'unhealthy' || c.status === 'degraded').length,
                availabilityPercentage: (checks.filter(c => c.status === 'healthy').length / checks.length) * 100
            });
        }
        
        // 경고 생성
        const warnings = this.generateWarnings(checks);
        
        this.currentSummary = {
            overallStatus,
            lastUpdate: now,
            byCategory,
            byEnvironment,
            byCriticality,
            trends,
            warnings
        };
        
        this.emit('summary_updated', { summary: this.currentSummary });
    }

    private calculateOverallStatus(checks: HealthCheck[]): HealthStatus {
        if (checks.length === 0) {
            return 'unknown';
        }
        
        const criticalUnhealthy = checks.filter(c => c.criticality === 'critical' && c.status === 'unhealthy').length;
        const anyUnhealthy = checks.filter(c => c.status === 'unhealthy').length;
        const anyDegraded = checks.filter(c => c.status === 'degraded').length;
        
        if (criticalUnhealthy > 0) {
            return 'unhealthy';
        } else if (anyUnhealthy > 0) {
            return 'degraded';
        } else if (anyDegraded > 0) {
            return 'degraded';
        } else {
            return 'healthy';
        }
    }

    private generateWarnings(checks: HealthCheck[]): HealthSummary['warnings'] {
        const warnings: HealthSummary['warnings'] = [];
        
        // 반복적 실패
        const repeatedFailures = checks.filter(c => c.consecutiveFailures >= 3);
        if (repeatedFailures.length > 0) {
            warnings.push({
                type: 'repeated_failures',
                message: `${repeatedFailures.length}개 체크에서 반복적 실패 발생`,
                affectedChecks: repeatedFailures.map(c => c.id),
                severity: 'high'
            });
        }
        
        // 의존성 실패
        if (this.dependencyMap) {
            const spofs = this.dependencyMap.analysis.singlePointsOfFailure;
            const unhealthySpofs = spofs.filter(spofId => {
                const check = this.checks.get(spofId);
                return check && check.status === 'unhealthy';
            });
            
            if (unhealthySpofs.length > 0) {
                warnings.push({
                    type: 'dependency_failure',
                    message: `${unhealthySpofs.length}개 단일 장애점에서 문제 발생`,
                    affectedChecks: unhealthySpofs,
                    severity: 'high'
                });
            }
        }
        
        // 성능 저하
        const degradedChecks = checks.filter(c => c.status === 'degraded');
        if (degradedChecks.length > checks.length * 0.3) {
            warnings.push({
                type: 'performance_degradation',
                message: `전체 체크의 ${Math.round((degradedChecks.length / checks.length) * 100)}%에서 성능 저하`,
                affectedChecks: degradedChecks.map(c => c.id),
                severity: 'medium'
            });
        }
        
        return warnings;
    }

    /**
     * 조회 메소드들
     */
    getHealthCheck(checkId: string): HealthCheck | null {
        return this.checks.get(checkId) || null;
    }

    getHealthChecks(filter?: {
        status?: HealthStatus;
        type?: CheckType;
        environment?: string;
        criticality?: HealthCheck['criticality'];
        tags?: string[];
    }): HealthCheck[] {
        let checks = Array.from(this.checks.values());
        
        if (filter) {
            if (filter.status) {
                checks = checks.filter(c => c.status === filter.status);
            }
            
            if (filter.type) {
                checks = checks.filter(c => c.type === filter.type);
            }
            
            if (filter.environment) {
                checks = checks.filter(c => c.environment === filter.environment);
            }
            
            if (filter.criticality) {
                checks = checks.filter(c => c.criticality === filter.criticality);
            }
            
            if (filter.tags && filter.tags.length > 0) {
                checks = checks.filter(c => filter.tags!.some(tag => c.tags.includes(tag)));
            }
        }
        
        return checks;
    }

    getHealthCheckResults(checkId: string, limit?: number): HealthCheckResult[] {
        const results = this.results.get(checkId) || [];
        
        if (limit) {
            return results.slice(-limit);
        }
        
        return [...results];
    }

    getHealthSummary(): HealthSummary | null {
        return this.currentSummary || null;
    }

    getDependencyMap(): DependencyMap | null {
        return this.dependencyMap || null;
    }

    getHealthStatistics(): any {
        const checks = Array.from(this.checks.values());
        
        return {
            total: checks.length,
            enabled: checks.filter(c => c.enabled).length,
            byStatus: {
                healthy: checks.filter(c => c.status === 'healthy').length,
                degraded: checks.filter(c => c.status === 'degraded').length,
                unhealthy: checks.filter(c => c.status === 'unhealthy').length,
                unknown: checks.filter(c => c.status === 'unknown').length,
                maintenance: checks.filter(c => c.status === 'maintenance').length
            },
            byType: this.countByField(checks, 'type'),
            byEnvironment: this.countByField(checks, 'environment'),
            byCriticality: this.countByField(checks, 'criticality'),
            totalResults: Array.from(this.results.values()).reduce((sum, arr) => sum + arr.length, 0),
            recoveryPlans: this.recoveryPlans.size
        };
    }

    private countByField<T>(items: T[], field: keyof T): { [key: string]: number } {
        const counts: { [key: string]: number } = {};
        
        for (const item of items) {
            const value = String(item[field]);
            counts[value] = (counts[value] || 0) + 1;
        }
        
        return counts;
    }

    /**
     * 백그라운드 작업
     */
    private startBackgroundTasks(): void {
        // 요약 업데이트
        this.summaryUpdateTimer = setInterval(() => {
            this.updateHealthSummary();
        }, this.config.summaryUpdateInterval);
        
        // 의존성 분석
        setInterval(() => {
            this.buildDependencyMap();
        }, this.config.dependencyAnalysisInterval);
    }

    /**
     * 이벤트 시스템
     */
    on(event: string, listener: Function): void {
        if (!this.eventListeners[event]) {
            this.eventListeners[event] = [];
        }
        this.eventListeners[event].push(listener);
    }

    private emit(event: string, data: any): void {
        const listeners = this.eventListeners[event] || [];
        for (const listener of listeners) {
            try {
                listener(data);
            } catch (error) {
                this.log('error', `이벤트 리스너 오류: ${event} - ${(error as Error).message}`);
            }
        }
    }

    /**
     * 정리
     */
    dispose(): void {
        // 체크 타이머 정리
        for (const timer of this.checkTimers.values()) {
            clearInterval(timer);
        }
        this.checkTimers.clear();
        
        // 백그라운드 타이머 정리
        if (this.summaryUpdateTimer) {
            clearInterval(this.summaryUpdateTimer);
        }
        
        // 데이터 정리
        this.checks.clear();
        this.results.clear();
        this.recoveryPlans.clear();
        this.eventListeners = {};
        this.currentSummary = undefined;
        this.dependencyMap = undefined;
    }

    /**
     * 유틸리티 메소드들
     */
    private generateCheckId(): string {
        return `check_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateResultId(): string {
        return `result_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private log(level: 'debug' | 'info' | 'warn' | 'error', message: string): void {
        if (this.shouldLog(level)) {
            console.log(`[${level.toUpperCase()}] ${new Date().toISOString()} - ${message}`);
        }
    }

    private shouldLog(level: 'debug' | 'info' | 'warn' | 'error'): boolean {
        const levels = { debug: 0, info: 1, warn: 2, error: 3 };
        return levels[level] >= levels[this.config.logLevel];
    }
}

/**
 * 헬스 예외 클래스
 */
export class HealthError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'HealthError';
    }
}