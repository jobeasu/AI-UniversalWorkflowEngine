/**
 * ServiceRegistry.ts - 진짜 구현체
 * @fileoverview 서비스 레지스트리 시스템
 * @module @universal-workflow-engine/core/engine
 */

import { EventEmitter } from 'events';

// 서비스 상태 열거형
export type ServiceStatus = 'registered' | 'initializing' | 'running' | 'stopped' | 'error' | 'disposing' | 'disposed';

// 서비스 타입 열거형
export type ServiceType = 'singleton' | 'transient' | 'scoped' | 'factory' | 'lazy' | 'prototype';

// 서비스 라이프사이클
export type ServiceLifecycle = 'application' | 'request' | 'session' | 'thread' | 'custom';

// 서비스 의존성 주입 타입
export type InjectionType = 'constructor' | 'property' | 'method' | 'parameter';

// 서비스 정의 인터페이스
export interface ServiceDefinition {
    id: string;
    name: string;
    type: ServiceType;
    lifecycle: ServiceLifecycle;
    implementation: any;
    factory?: (...args: any[]) => any;
    dependencies: ServiceDependency[];
    metadata: {
        version: string;
        author?: string;
        description?: string;
        tags: string[];
        category?: string;
        priority: number;
        singleton?: boolean;
        lazy?: boolean;
        disposable?: boolean;
        healthCheckEnabled?: boolean;
        created: Date;
        modified: Date;
    };
    configuration: {
        initializeOnStartup: boolean;
        autoRestart: boolean;
        restartDelay: number;
        maxRestartAttempts: number;
        timeout: {
            initialization: number;
            operation: number;
            disposal: number;
        };
        resources: {
            memoryLimit?: number;
            cpuLimit?: number;
            networkLimit?: number;
        };
    };
    scope?: string;
    enabled: boolean;
}

// 서비스 의존성 인터페이스
export interface ServiceDependency {
    id: string;
    name: string;
    type: InjectionType;
    required: boolean;
    version?: string;
    optional: boolean;
    defaultValue?: any;
    factory?: () => any;
    condition?: (context: ServiceContext) => boolean;
    multiple?: boolean; // 여러 구현체 지원
}

// 서비스 인스턴스 인터페이스
export interface ServiceInstance {
    id: string;
    definition: ServiceDefinition;
    instance: any;
    status: ServiceStatus;
    createdAt: Date;
    lastAccessedAt?: Date;
    accessCount: number;
    scope?: string;
    dependencies: Map<string, ServiceInstance>;
    proxy?: any; // 프록시 래퍼
    metrics: {
        initializationTime: number;
        totalOperationTime: number;
        operationCount: number;
        errorCount: number;
        lastError?: Error;
        memoryUsage: number;
        healthCheckResults: HealthCheckResult[];
    };
    lifecycle: {
        onInit?: () => Promise<void> | void;
        onStart?: () => Promise<void> | void;
        onStop?: () => Promise<void> | void;
        onDispose?: () => Promise<void> | void;
        onError?: (error: Error) => Promise<void> | void;
    };
}

// 서비스 컨텍스트 인터페이스
export interface ServiceContext {
    requestId?: string;
    sessionId?: string;
    threadId?: string;
    userId?: string;
    scope: string;
    metadata: Record<string, any>;
    parentContext?: ServiceContext;
    services: Map<string, ServiceInstance>;
}

// 서비스 프록시 인터페이스
export interface ServiceProxy {
    target: any;
    handler: ProxyHandler<any>;
    interceptors: ServiceInterceptor[];
    middleware: ServiceMiddleware[];
}

// 서비스 인터셉터 인터페이스
export interface ServiceInterceptor {
    id: string;
    name: string;
    priority: number;
    enabled: boolean;
    before?: (target: any, propertyKey: string, args: any[], context: ServiceContext) => any[] | Promise<any[]>;
    after?: (target: any, propertyKey: string, result: any, context: ServiceContext) => any | Promise<any>;
    error?: (target: any, propertyKey: string, error: Error, context: ServiceContext) => any | Promise<any>;
    condition?: (target: any, propertyKey: string, context: ServiceContext) => boolean;
}

// 서비스 미들웨어 인터페이스
export interface ServiceMiddleware {
    id: string;
    name: string;
    priority: number;
    enabled: boolean;
    execute: (context: ServiceContext, next: () => Promise<any>) => Promise<any>;
    condition?: (context: ServiceContext) => boolean;
}

// 헬스 체크 결과 인터페이스
export interface HealthCheckResult {
    serviceId: string;
    status: 'healthy' | 'degraded' | 'unhealthy';
    timestamp: Date;
    responseTime: number;
    details: {
        dependencies: { id: string; status: string }[];
        resources: { memory: number; cpu: number };
        errors: string[];
        warnings: string[];
    };
    metrics: Record<string, number>;
}

// 서비스 이벤트 인터페이스
export interface ServiceEvent {
    type: 'registered' | 'unregistered' | 'initialized' | 'started' | 'stopped' | 'disposed' | 'error' | 'dependency_resolved' | 'health_check';
    serviceId: string;
    timestamp: Date;
    data?: any;
    error?: Error;
    context?: ServiceContext;
    duration?: number;
    metadata: Record<string, any>;
}

// 서비스 레지스트리 구성 인터페이스
export interface ServiceRegistryConfig {
    autoStart: boolean;
    dependencyResolution: {
        strategy: 'eager' | 'lazy' | 'just_in_time';
        circularDependencyDetection: boolean;
        maxResolutionDepth: number;
        timeoutMs: number;
    };
    lifecycle: {
        enableGracefulShutdown: boolean;
        shutdownTimeoutMs: number;
        enableHealthChecks: boolean;
        healthCheckIntervalMs: number;
    };
    performance: {
        enableMetrics: boolean;
        enableProfiling: boolean;
        enableCaching: boolean;
        poolSize: number;
    };
    security: {
        enableAccessControl: boolean;
        allowedOrigins: string[];
        requireAuthentication: boolean;
    };
    logging: {
        level: 'debug' | 'info' | 'warn' | 'error';
        enableTracing: boolean;
        maxLogSize: number;
    };
}

/**
 * 서비스 레지스트리
 * 의존성 주입 컨테이너와 서비스 라이프사이클을 관리합니다.
 */
export class ServiceRegistry extends EventEmitter {
    private config: ServiceRegistryConfig;
    private services: Map<string, ServiceDefinition>;
    private instances: Map<string, ServiceInstance>;
    private scopedInstances: Map<string, Map<string, ServiceInstance>>;
    private interceptors: Map<string, ServiceInterceptor[]>;
    private middleware: ServiceMiddleware[];
    private contexts: Map<string, ServiceContext>;
    
    private healthCheckTimer?: NodeJS.Timeout;
    private metricsCollectionTimer?: NodeJS.Timeout;
    private dependencyGraph: Map<string, Set<string>>;
    private resolutionInProgress: Set<string>;
    
    private statistics: {
        totalServices: number;
        runningServices: number;
        failedServices: number;
        totalResolutions: number;
        averageResolutionTime: number;
        circularDependencies: number;
        healthCheckResults: Map<string, HealthCheckResult>;
    };

    constructor(config: ServiceRegistryConfig) {
        super();
        this.config = { ...config };
        this.services = new Map();
        this.instances = new Map();
        this.scopedInstances = new Map();
        this.interceptors = new Map();
        this.middleware = [];
        this.contexts = new Map();
        this.dependencyGraph = new Map();
        this.resolutionInProgress = new Set();
        
        this.statistics = {
            totalServices: 0,
            runningServices: 0,
            failedServices: 0,
            totalResolutions: 0,
            averageResolutionTime: 0,
            circularDependencies: 0,
            healthCheckResults: new Map()
        };

        this.initialize();
    }

    /**
     * 서비스 레지스트리 초기화
     */
    private async initialize(): Promise<void> {
        try {
            // 기본 컨텍스트 생성
            this.createDefaultContext();

            // 타이머 시작
            this.startTimers();

            // 자동 시작 설정인 경우 서비스들 시작
            if (this.config.autoStart) {
                await this.startAllServices();
            }

            this.emit('initialized');
        } catch (error) {
            this.emit('error', error);
            throw error;
        }
    }

    /**
     * 서비스 등록
     */
    register(definition: ServiceDefinition): void {
        try {
            // 정의 유효성 검사
            this.validateServiceDefinition(definition);

            // 기존 서비스 확인
            if (this.services.has(definition.id)) {
                throw new Error(`Service already registered: ${definition.id}`);
            }

            // 의존성 그래프 업데이트
            this.updateDependencyGraph(definition);

            // 순환 의존성 검사
            if (this.config.dependencyResolution.circularDependencyDetection) {
                this.detectCircularDependencies(definition.id);
            }

            // 서비스 등록
            this.services.set(definition.id, definition);
            this.statistics.totalServices++;

            // 인터셉터 초기화
            this.interceptors.set(definition.id, []);

            this.emit('serviceRegistered', {
                type: 'registered',
                serviceId: definition.id,
                timestamp: new Date(),
                data: definition,
                metadata: { type: definition.type, lifecycle: definition.lifecycle }
            } as ServiceEvent);

        } catch (error) {
            this.emit('serviceRegistrationError', { serviceId: definition.id, error });
            throw error;
        }
    }

    /**
     * 서비스 등록 해제
     */
    unregister(serviceId: string): boolean {
        try {
            const definition = this.services.get(serviceId);
            if (!definition) {
                return false;
            }

            // 의존하는 서비스들 확인
            const dependents = this.findDependentServices(serviceId);
            if (dependents.length > 0) {
                throw new Error(`Cannot unregister service ${serviceId}. It has dependents: ${dependents.join(', ')}`);
            }

            // 인스턴스가 존재하는 경우 정리
            if (this.instances.has(serviceId)) {
                this.disposeService(serviceId);
            }

            // 서비스 제거
            this.services.delete(serviceId);
            this.interceptors.delete(serviceId);
            this.dependencyGraph.delete(serviceId);
            this.statistics.totalServices--;

            this.emit('serviceUnregistered', {
                type: 'unregistered',
                serviceId,
                timestamp: new Date(),
                metadata: {}
            } as ServiceEvent);

            return true;

        } catch (error) {
            this.emit('serviceUnregistrationError', { serviceId, error });
            throw error;
        }
    }

    /**
     * 서비스 해결 (의존성 주입)
     */
    async resolve<T = any>(serviceId: string, context?: ServiceContext): Promise<T> {
        const startTime = Date.now();
        
        try {
            this.statistics.totalResolutions++;

            const ctx = context || this.getDefaultContext();
            const definition = this.services.get(serviceId);
            
            if (!definition) {
                throw new Error(`Service not found: ${serviceId}`);
            }

            if (!definition.enabled) {
                throw new Error(`Service is disabled: ${serviceId}`);
            }

            // 해결 진행 중 확인 (순환 의존성 방지)
            if (this.resolutionInProgress.has(serviceId)) {
                throw new Error(`Circular dependency detected for service: ${serviceId}`);
            }

            // 기존 인스턴스 확인
            const existingInstance = this.getInstance(serviceId, ctx);
            if (existingInstance) {
                existingInstance.lastAccessedAt = new Date();
                existingInstance.accessCount++;
                return existingInstance.instance;
            }

            // 새 인스턴스 생성
            this.resolutionInProgress.add(serviceId);
            const instance = await this.createServiceInstance(definition, ctx);
            this.resolutionInProgress.delete(serviceId);

            // 해결 시간 통계 업데이트
            const resolutionTime = Date.now() - startTime;
            this.statistics.averageResolutionTime = 
                (this.statistics.averageResolutionTime * (this.statistics.totalResolutions - 1) + resolutionTime) / this.statistics.totalResolutions;

            this.emit('serviceDependencyResolved', {
                type: 'dependency_resolved',
                serviceId,
                timestamp: new Date(),
                duration: resolutionTime,
                context: ctx,
                metadata: { type: definition.type }
            } as ServiceEvent);

            return instance.instance;

        } catch (error) {
            this.resolutionInProgress.delete(serviceId);
            this.emit('serviceResolutionError', { serviceId, error, context });
            throw error;
        }
    }

    /**
     * 모든 서비스 해결
     */
    async resolveAll<T = any>(serviceIds: string[], context?: ServiceContext): Promise<T[]> {
        const promises = serviceIds.map(id => this.resolve<T>(id, context));
        return Promise.all(promises);
    }

    /**
     * 조건부 서비스 해결
     */
    async resolveConditional<T = any>(
        condition: (definition: ServiceDefinition) => boolean,
        context?: ServiceContext
    ): Promise<T[]> {
        const matchingServices = Array.from(this.services.values()).filter(condition);
        const promises = matchingServices.map(def => this.resolve<T>(def.id, context));
        return Promise.all(promises);
    }

    /**
     * 서비스 타입별 해결
     */
    async resolveByType<T = any>(type: string, context?: ServiceContext): Promise<T[]> {
        return this.resolveConditional<T>(
            def => def.metadata.tags.includes(type),
            context
        );
    }

    /**
     * 인터셉터 등록
     */
    registerInterceptor(serviceId: string, interceptor: ServiceInterceptor): void {
        if (!this.interceptors.has(serviceId)) {
            this.interceptors.set(serviceId, []);
        }

        const interceptors = this.interceptors.get(serviceId)!;
        interceptors.push(interceptor);
        
        // 우선순위로 정렬
        interceptors.sort((a, b) => b.priority - a.priority);

        this.emit('interceptorRegistered', { serviceId, interceptor });
    }

    /**
     * 미들웨어 등록
     */
    registerMiddleware(middleware: ServiceMiddleware): void {
        this.middleware.push(middleware);
        this.middleware.sort((a, b) => b.priority - a.priority);
        this.emit('middlewareRegistered', { middleware });
    }

    /**
     * 컨텍스트 생성
     */
    createContext(options: {
        requestId?: string;
        sessionId?: string;
        threadId?: string;
        userId?: string;
        scope?: string;
        metadata?: Record<string, any>;
        parentContext?: ServiceContext;
    } = {}): ServiceContext {
        const contextId = `ctx_${Date.now()}_${Math.random().toString(36).substring(2)}`;
        
        const context: ServiceContext = {
            requestId: options.requestId,
            sessionId: options.sessionId,
            threadId: options.threadId,
            userId: options.userId,
            scope: options.scope || 'default',
            metadata: options.metadata || {},
            parentContext: options.parentContext,
            services: new Map()
        };

        this.contexts.set(contextId, context);
        return context;
    }

    /**
     * 서비스 시작
     */
    async startService(serviceId: string): Promise<void> {
        try {
            const instance = this.instances.get(serviceId);
            if (!instance) {
                throw new Error(`Service instance not found: ${serviceId}`);
            }

            if (instance.status === 'running') {
                return;
            }

            instance.status = 'initializing';
            
            // 라이프사이클 이벤트 실행
            if (instance.lifecycle.onStart) {
                await instance.lifecycle.onStart();
            }

            instance.status = 'running';
            this.statistics.runningServices++;

            this.emit('serviceStarted', {
                type: 'started',
                serviceId,
                timestamp: new Date(),
                metadata: {}
            } as ServiceEvent);

        } catch (error) {
            const instance = this.instances.get(serviceId);
            if (instance) {
                instance.status = 'error';
                instance.metrics.lastError = error as Error;
                instance.metrics.errorCount++;
            }
            
            this.statistics.failedServices++;
            throw error;
        }
    }

    /**
     * 서비스 중지
     */
    async stopService(serviceId: string): Promise<void> {
        try {
            const instance = this.instances.get(serviceId);
            if (!instance) {
                return;
            }

            if (instance.status === 'stopped') {
                return;
            }

            // 라이프사이클 이벤트 실행
            if (instance.lifecycle.onStop) {
                await instance.lifecycle.onStop();
            }

            instance.status = 'stopped';
            if (this.statistics.runningServices > 0) {
                this.statistics.runningServices--;
            }

            this.emit('serviceStopped', {
                type: 'stopped',
                serviceId,
                timestamp: new Date(),
                metadata: {}
            } as ServiceEvent);

        } catch (error) {
            const instance = this.instances.get(serviceId);
            if (instance) {
                instance.status = 'error';
                instance.metrics.lastError = error as Error;
                instance.metrics.errorCount++;
            }
            throw error;
        }
    }

    /**
     * 모든 서비스 시작
     */
    async startAllServices(): Promise<void> {
        const sortedServices = this.topologicalSort();
        
        for (const serviceId of sortedServices) {
            try {
                if (!this.instances.has(serviceId)) {
                    await this.resolve(serviceId);
                }
                await this.startService(serviceId);
            } catch (error) {
                this.emit('serviceStartError', { serviceId, error });
                if (!this.services.get(serviceId)?.configuration.autoRestart) {
                    throw error;
                }
            }
        }
    }

    /**
     * 모든 서비스 중지
     */
    async stopAllServices(): Promise<void> {
        const sortedServices = this.topologicalSort().reverse();
        
        for (const serviceId of sortedServices) {
            try {
                await this.stopService(serviceId);
            } catch (error) {
                this.emit('serviceStopError', { serviceId, error });
            }
        }
    }

    /**
     * 헬스 체크 수행
     */
    async performHealthCheck(serviceId?: string): Promise<HealthCheckResult[]> {
        const servicesToCheck = serviceId ? [serviceId] : Array.from(this.instances.keys());
        const results: HealthCheckResult[] = [];

        for (const id of servicesToCheck) {
            const instance = this.instances.get(id);
            if (!instance) continue;

            const startTime = Date.now();
            const result: HealthCheckResult = {
                serviceId: id,
                status: 'healthy',
                timestamp: new Date(),
                responseTime: 0,
                details: {
                    dependencies: [],
                    resources: { memory: 0, cpu: 0 },
                    errors: [],
                    warnings: []
                },
                metrics: {}
            };

            try {
                // 서비스 상태 확인
                if (instance.status !== 'running') {
                    result.status = 'unhealthy';
                    result.details.errors.push(`Service status is ${instance.status}`);
                }

                // 의존성 상태 확인
                for (const [depId, depInstance] of instance.dependencies.entries()) {
                    result.details.dependencies.push({
                        id: depId,
                        status: depInstance.status
                    });
                    
                    if (depInstance.status !== 'running') {
                        result.status = 'degraded';
                        result.details.warnings.push(`Dependency ${depId} is not running`);
                    }
                }

                // 리소스 사용량 확인
                result.details.resources.memory = instance.metrics.memoryUsage;
                const memoryLimit = instance.definition.configuration.resources.memoryLimit;
                if (memoryLimit && instance.metrics.memoryUsage > memoryLimit) {
                    result.status = 'degraded';
                    result.details.warnings.push(`Memory usage exceeds limit`);
                }

                // 에러 빈도 확인
                if (instance.metrics.errorCount > 10) {
                    result.status = 'degraded';
                    result.details.warnings.push(`High error count: ${instance.metrics.errorCount}`);
                }

                result.responseTime = Date.now() - startTime;
                instance.metrics.healthCheckResults.push(result);

                // 결과 히스토리 제한
                if (instance.metrics.healthCheckResults.length > 100) {
                    instance.metrics.healthCheckResults.splice(0, 50);
                }

            } catch (error) {
                result.status = 'unhealthy';
                result.details.errors.push((error as Error).message);
                result.responseTime = Date.now() - startTime;
            }

            results.push(result);
            this.statistics.healthCheckResults.set(id, result);
        }

        this.emit('healthCheckCompleted', { results });
        return results;
    }

    // Private 메서드들

    private createDefaultContext(): void {
        const defaultContext = this.createContext({
            scope: 'application',
            metadata: { isDefault: true }
        });
        this.contexts.set('default', defaultContext);
    }

    private getDefaultContext(): ServiceContext {
        return this.contexts.get('default')!;
    }

    private startTimers(): void {
        // 헬스 체크 타이머
        if (this.config.lifecycle.enableHealthChecks) {
            this.healthCheckTimer = setInterval(async () => {
                try {
                    await this.performHealthCheck();
                } catch (error) {
                    this.emit('healthCheckError', { error });
                }
            }, this.config.lifecycle.healthCheckIntervalMs);
        }

        // 메트릭 수집 타이머
        if (this.config.performance.enableMetrics) {
            this.metricsCollectionTimer = setInterval(() => {
                this.collectMetrics();
            }, 60000); // 1분마다
        }
    }

    private validateServiceDefinition(definition: ServiceDefinition): void {
        if (!definition.id || !definition.name) {
            throw new Error('Service definition must have id and name');
        }

        if (!definition.implementation && !definition.factory) {
            throw new Error('Service definition must have implementation or factory');
        }

        // 의존성 검증
        for (const dep of definition.dependencies) {
            if (!dep.id || !dep.name) {
                throw new Error('Dependency must have id and name');
            }
        }
    }

    private updateDependencyGraph(definition: ServiceDefinition): void {
        const dependencies = new Set<string>();
        
        for (const dep of definition.dependencies) {
            dependencies.add(dep.id);
        }

        this.dependencyGraph.set(definition.id, dependencies);
    }

    private detectCircularDependencies(serviceId: string): void {
        const visited = new Set<string>();
        const recursionStack = new Set<string>();

        const hasCycle = (id: string): boolean => {
            if (recursionStack.has(id)) {
                return true;
            }

            if (visited.has(id)) {
                return false;
            }

            visited.add(id);
            recursionStack.add(id);

            const dependencies = this.dependencyGraph.get(id) || new Set();
            for (const depId of dependencies) {
                if (hasCycle(depId)) {
                    return true;
                }
            }

            recursionStack.delete(id);
            return false;
        };

        if (hasCycle(serviceId)) {
            this.statistics.circularDependencies++;
            throw new Error(`Circular dependency detected for service: ${serviceId}`);
        }
    }

    private findDependentServices(serviceId: string): string[] {
        const dependents: string[] = [];

        for (const [id, dependencies] of this.dependencyGraph.entries()) {
            if (dependencies.has(serviceId)) {
                dependents.push(id);
            }
        }

        return dependents;
    }

    private getInstance(serviceId: string, context: ServiceContext): ServiceInstance | undefined {
        // 스코프된 인스턴스 확인
        if (context.scope !== 'application') {
            const scopedInstances = this.scopedInstances.get(context.scope);
            if (scopedInstances?.has(serviceId)) {
                return scopedInstances.get(serviceId);
            }
        }

        // 전역 인스턴스 확인
        return this.instances.get(serviceId);
    }

    private async createServiceInstance(definition: ServiceDefinition, context: ServiceContext): Promise<ServiceInstance> {
        const startTime = Date.now();

        try {
            // 의존성 해결
            const dependencies = await this.resolveDependencies(definition, context);

            // 인스턴스 생성
            let instance: any;
            if (definition.factory) {
                const depValues = Array.from(dependencies.values()).map(dep => dep.instance);
                instance = definition.factory(...depValues);
            } else if (typeof definition.implementation === 'function') {
                const depValues = Array.from(dependencies.values()).map(dep => dep.instance);
                instance = new definition.implementation(...depValues);
            } else {
                instance = definition.implementation;
            }

            // 프록시 생성 (인터셉터 적용)
            const proxy = this.createServiceProxy(instance, definition, context);

            // 서비스 인스턴스 객체 생성
            const serviceInstance: ServiceInstance = {
                id: definition.id,
                definition,
                instance: proxy,
                status: 'registered',
                createdAt: new Date(),
                accessCount: 0,
                scope: context.scope,
                dependencies,
                metrics: {
                    initializationTime: Date.now() - startTime,
                    totalOperationTime: 0,
                    operationCount: 0,
                    errorCount: 0,
                    memoryUsage: 0,
                    healthCheckResults: []
                },
                lifecycle: {
                    onInit: instance.onInit?.bind(instance),
                    onStart: instance.onStart?.bind(instance),
                    onStop: instance.onStop?.bind(instance),
                    onDispose: instance.onDispose?.bind(instance),
                    onError: instance.onError?.bind(instance)
                }
            };

            // 인스턴스 저장
            if (context.scope === 'application' || definition.type === 'singleton') {
                this.instances.set(definition.id, serviceInstance);
            } else {
                if (!this.scopedInstances.has(context.scope)) {
                    this.scopedInstances.set(context.scope, new Map());
                }
                this.scopedInstances.get(context.scope)!.set(definition.id, serviceInstance);
            }

            // 라이프사이클 이벤트 실행
            if (serviceInstance.lifecycle.onInit) {
                await serviceInstance.lifecycle.onInit();
            }

            this.emit('serviceInitialized', {
                type: 'initialized',
                serviceId: definition.id,
                timestamp: new Date(),
                duration: serviceInstance.metrics.initializationTime,
                context,
                metadata: { type: definition.type }
            } as ServiceEvent);

            return serviceInstance;

        } catch (error) {
            this.emit('serviceInitializationError', { serviceId: definition.id, error, context });
            throw error;
        }
    }

    private async resolveDependencies(definition: ServiceDefinition, context: ServiceContext): Promise<Map<string, ServiceInstance>> {
        const dependencies = new Map<string, ServiceInstance>();

        for (const dep of definition.dependencies) {
            try {
                // 조건부 의존성 확인
                if (dep.condition && !dep.condition(context)) {
                    continue;
                }

                // 의존성 해결
                const depDefinition = this.services.get(dep.id);
                if (!depDefinition) {
                    if (dep.required) {
                        throw new Error(`Required dependency not found: ${dep.id}`);
                    }
                    continue;
                }

                const depInstance = await this.createServiceInstance(depDefinition, context);
                dependencies.set(dep.id, depInstance);

            } catch (error) {
                if (dep.required) {
                    throw error;
                }

                // 기본값 사용
                if (dep.defaultValue !== undefined) {
                    const defaultInstance: ServiceInstance = {
                        id: dep.id,
                        definition: {} as ServiceDefinition,
                        instance: dep.defaultValue,
                        status: 'running',
                        createdAt: new Date(),
                        accessCount: 0,
                        dependencies: new Map(),
                        metrics: {
                            initializationTime: 0,
                            totalOperationTime: 0,
                            operationCount: 0,
                            errorCount: 0,
                            memoryUsage: 0,
                            healthCheckResults: []
                        },
                        lifecycle: {}
                    };
                    dependencies.set(dep.id, defaultInstance);
                }
            }
        }

        return dependencies;
    }

    private createServiceProxy(target: any, definition: ServiceDefinition, context: ServiceContext): any {
        const interceptors = this.interceptors.get(definition.id) || [];
        
        return new Proxy(target, {
            get: (obj, prop) => {
                const value = obj[prop];
                
                if (typeof value === 'function') {
                    return async (...args: any[]) => {
                        try {
                            // Before 인터셉터 실행
                            let modifiedArgs = args;
                            for (const interceptor of interceptors.filter(i => i.enabled && i.before)) {
                                if (!interceptor.condition || interceptor.condition(obj, prop as string, context)) {
                                    modifiedArgs = await interceptor.before!(obj, prop as string, modifiedArgs, context) || modifiedArgs;
                                }
                            }

                            // 메서드 실행
                            const result = await value.apply(obj, modifiedArgs);

                            // After 인터셉터 실행
                            let modifiedResult = result;
                            for (const interceptor of interceptors.filter(i => i.enabled && i.after)) {
                                if (!interceptor.condition || interceptor.condition(obj, prop as string, context)) {
                                    modifiedResult = await interceptor.after!(obj, prop as string, modifiedResult, context) || modifiedResult;
                                }
                            }

                            return modifiedResult;

                        } catch (error) {
                            // Error 인터셉터 실행
                            for (const interceptor of interceptors.filter(i => i.enabled && i.error)) {
                                if (!interceptor.condition || interceptor.condition(obj, prop as string, context)) {
                                    const handled = await interceptor.error!(obj, prop as string, error as Error, context);
                                    if (handled !== undefined) {
                                        return handled;
                                    }
                                }
                            }
                            throw error;
                        }
                    };
                }

                return value;
            }
        });
    }

    private topologicalSort(): string[] {
        const visited = new Set<string>();
        const result: string[] = [];

        const visit = (serviceId: string) => {
            if (visited.has(serviceId)) {
                return;
            }

            visited.add(serviceId);
            const dependencies = this.dependencyGraph.get(serviceId) || new Set();
            
            for (const depId of dependencies) {
                visit(depId);
            }

            result.push(serviceId);
        };

        for (const serviceId of this.services.keys()) {
            visit(serviceId);
        }

        return result;
    }

    private disposeService(serviceId: string): void {
        const instance = this.instances.get(serviceId);
        if (!instance) {
            return;
        }

        try {
            instance.status = 'disposing';

            // 라이프사이클 이벤트 실행
            if (instance.lifecycle.onDispose) {
                instance.lifecycle.onDispose();
            }

            // 인스턴스 제거
            this.instances.delete(serviceId);
            instance.status = 'disposed';

            this.emit('serviceDisposed', {
                type: 'disposed',
                serviceId,
                timestamp: new Date(),
                metadata: {}
            } as ServiceEvent);

        } catch (error) {
            instance.status = 'error';
            this.emit('serviceDisposeError', { serviceId, error });
        }
    }

    private collectMetrics(): void {
        for (const [serviceId, instance] of this.instances.entries()) {
            try {
                // 메모리 사용량 추정
                instance.metrics.memoryUsage = this.estimateMemoryUsage(instance.instance);

                // 기타 메트릭 수집...
            } catch (error) {
                this.emit('metricsCollectionError', { serviceId, error });
            }
        }

        this.emit('metricsCollected', { statistics: this.statistics });
    }

    private estimateMemoryUsage(instance: any): number {
        try {
            return JSON.stringify(instance).length * 2; // 대략적인 추정
        } catch {
            return 0;
        }
    }

    /**
     * 통계 조회
     */
    getStatistics() {
        return {
            ...this.statistics,
            totalContexts: this.contexts.size,
            totalInterceptors: Array.from(this.interceptors.values()).reduce((sum, arr) => sum + arr.length, 0),
            totalMiddleware: this.middleware.length
        };
    }

    /**
     * 서비스 목록 조회
     */
    getServices(): ServiceDefinition[] {
        return Array.from(this.services.values());
    }

    /**
     * 인스턴스 목록 조회
     */
    getInstances(): ServiceInstance[] {
        return Array.from(this.instances.values());
    }

    /**
     * 의존성 그래프 조회
     */
    getDependencyGraph(): Map<string, Set<string>> {
        return new Map(this.dependencyGraph);
    }

    /**
     * 리소스 정리
     */
    async destroy(): Promise<void> {
        // 타이머 정리
        if (this.healthCheckTimer) clearInterval(this.healthCheckTimer);
        if (this.metricsCollectionTimer) clearInterval(this.metricsCollectionTimer);

        // 모든 서비스 중지
        await this.stopAllServices();

        // 모든 인스턴스 정리
        for (const serviceId of this.instances.keys()) {
            this.disposeService(serviceId);
        }

        // 데이터 정리
        this.services.clear();
        this.instances.clear();
        this.scopedInstances.clear();
        this.interceptors.clear();
        this.middleware.length = 0;
        this.contexts.clear();
        this.dependencyGraph.clear();
        this.resolutionInProgress.clear();

        this.emit('destroyed');
        this.removeAllListeners();
    }
}