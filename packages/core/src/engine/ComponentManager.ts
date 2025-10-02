/**
 * ComponentManager.ts
 * 컴포넌트 생명주기 및 의존성 관리 시스템
 * 컴포넌트 등록, 인스턴스화, 의존성 해결, 생명주기 관리
 */

import { EventEmitter } from 'events';

export type ComponentStatus = 'registered' | 'instantiated' | 'initialized' | 'running' | 'stopped' | 'disposed' | 'failed';
export type ComponentScope = 'singleton' | 'prototype' | 'session' | 'request';
export type LifecyclePhase = 'beforeCreate' | 'created' | 'beforeInit' | 'initialized' | 'beforeStart' | 'started' | 'beforeStop' | 'stopped' | 'beforeDispose' | 'disposed';

export interface ComponentDefinition {
    /** 컴포넌트 식별자 */
    id: string;
    /** 컴포넌트 버전 */
    version?: string;
    
    /** 컴포넌트 이름 */
    name: string;
    
    /** 컴포넌트 설명 */
    description?: string;
    
    /** 컴포넌트 생성자 또는 팩토리 함수 */
    factory: ComponentFactory<any>;
    
    /** 의존성 목록 */
    dependencies: string[];
    
    /** 컴포넌트 스코프 */
    scope: ComponentScope;
    
    /** 초기화 우선순위 (낮을수록 먼저 초기화) */
    priority: number;
    
    /** 지연 로딩 여부 */
    lazy: boolean;
    
    /** 컴포넌트 설정 */
    config?: Record<string, any>;
    
    /** 메타데이터 */
    metadata?: Record<string, any>;
    
    /** 생명주기 훅 */
    lifecycle?: {
        beforeCreate?: LifecycleHook;
        created?: LifecycleHook;
        beforeInit?: LifecycleHook;
        initialized?: LifecycleHook;
        beforeStart?: LifecycleHook;
        started?: LifecycleHook;
        beforeStop?: LifecycleHook;
        stopped?: LifecycleHook;
        beforeDispose?: LifecycleHook;
        disposed?: LifecycleHook;
    };
    
    /** 등록 시간 */
    registeredAt: Date;
}

export interface ComponentInstance {
    /** 컴포넌트 정의 참조 */
    definition: ComponentDefinition;
    
    /** 컴포넌트 인스턴스 */
    instance: any;
    
    /** 현재 상태 */
    status: ComponentStatus;
    
    /** 생성 시간 */
    createdAt?: Date;
    
    /** 초기화 시간 */
    initializedAt?: Date;
    
    /** 시작 시간 */
    startedAt?: Date;
    
    /** 중지 시간 */
    stoppedAt?: Date;
    
    /** 해제 시간 */
    disposedAt?: Date;
    
    /** 마지막 에러 */
    lastError?: Error;
    
    /** 실행 메트릭 */
    metrics?: {
        /** 초기화 시간 (밀리초) */
        initializationTime: number;
        
        /** 시작 시간 (밀리초) */
        startupTime: number;
        
        /** 메모리 사용량 */
        memoryUsage?: NodeJS.MemoryUsage;
        
        /** 호출 횟수 */
        callCount: number;
        
        /** 마지막 호출 시간 */
        lastCallAt?: Date;
    };
}

export interface ComponentContext {
    /** 컴포넌트 ID */
    componentId: string;
    
    /** 컴포넌트 매니저 참조 */
    manager: ComponentManager;
    
    /** 의존성 해결된 컴포넌트들 */
    dependencies: Record<string, any>;
    
    /** 설정 */
    config: Record<string, any>;
    
    /** 로거 */
    logger: ComponentLogger;
    
    /** 이벤트 발생 함수 */
    emit: (event: string, ...args: any[]) => void;
}

export interface ComponentLogger {
    info(message: string, ...args: any[]): void;
    warn(message: string, ...args: any[]): void;
    error(message: string, error?: Error, ...args: any[]): void;
    debug(message: string, ...args: any[]): void;
}

export type ComponentFactory<T = any> = (context: ComponentContext) => T | Promise<T>;
export type LifecycleHook = (context: ComponentContext, instance: any) => void | Promise<void>;

export interface ComponentManagerConfig {
    /** 자동 시작 여부 */
    autoStart: boolean;
    
    /** 순환 의존성 허용 여부 */
    allowCircularDependencies: boolean;
    
    /** 최대 초기화 시간 (밀리초) */
    maxInitializationTime: number;
    
    /** 의존성 해결 타임아웃 (밀리초) */
    dependencyResolutionTimeout: number;
    
    /** 컴포넌트 프록시 사용 여부 */
    useProxy: boolean;
    
    /** 개발 모드 */
    developmentMode: boolean;
    
    /** 메트릭 수집 여부 */
    collectMetrics: boolean;
}

/**
 * 컴포넌트 매니저 클래스
 * 컴포넌트의 등록, 생성, 초기화, 생명주기 관리를 담당합니다.
 */
export class ComponentManager extends EventEmitter {
    private config: ComponentManagerConfig;
    private definitions: Map<string, Map<string, ComponentDefinition>> = new Map();
    private instances: Map<string, ComponentInstance> = new Map(); // key: id@version
    private dependencyGraph: Map<string, Set<string>> = new Map();
    private isStarted = false;
    // LRU 캐시 구현 (기본 100개)
    private cacheLimit = 100;
    private lruCache: Map<string, ComponentInstance> = new Map();

    constructor(config: Partial<ComponentManagerConfig> = {}) {
        super();
        
        this.config = {
            autoStart: true,
            allowCircularDependencies: false,
            maxInitializationTime: 30000, // 30초
            dependencyResolutionTimeout: 10000, // 10초
            useProxy: false,
            developmentMode: false,
            collectMetrics: true,
            ...config
        };
    }

    /**
     * 컴포넌트 등록
     */
    public register<T = any>(
        id: string,
        factory: ComponentFactory<T>,
        options: Partial<Omit<ComponentDefinition, 'id' | 'factory' | 'registeredAt'>> = {}
    ): ComponentDefinition {
    const version = options.version || '1.0.0';
        if (!this.definitions.has(id)) {
            this.definitions.set(id, new Map());
        }
        const versionMap = this.definitions.get(id)!;
        if (versionMap.has(version)) {
            throw new Error(`Component with id '${id}' and version '${version}' is already registered`);
        }
        const definition: ComponentDefinition = {
            id,
            version,
            name: options.name || id,
            description: options.description,
            factory,
            dependencies: options.dependencies || [],
            scope: options.scope || 'singleton',
            priority: options.priority || 0,
            lazy: options.lazy ?? false,
            config: options.config || {},
            metadata: options.metadata || {},
            lifecycle: options.lifecycle,
            registeredAt: new Date()
        };
        versionMap.set(version, definition);
        this.updateDependencyGraph(definition);
        console.log(`[ComponentManager] Component registered: ${definition.name} (${id}@${version})`);
        this.emit('componentRegistered', definition);
        // 자동 시작이 활성화되어 있고 이미 시작된 경우, 즉시 초기화
        if (this.config.autoStart && this.isStarted && !definition.lazy) {
            setImmediate(() => this.initializeComponent(id));
        }
        return definition;
    }

    /**
     * 컴포넌트 등록 해제
     */
    public unregister(id: string, version: string = '1.0.0'): boolean {
        const versionMap = this.definitions.get(id);
        if (!versionMap) return false;
        const definition = versionMap.get(version);
        if (!definition) return false;
        // 인스턴스가 있는 경우 해제
        const instanceKey = `${id}@${version}`;
        if (this.instances.has(instanceKey)) {
            this.disposeComponent(instanceKey);
        }
        versionMap.delete(version);
        if (versionMap.size === 0) {
            this.definitions.delete(id);
        }
        this.dependencyGraph.delete(id);
        console.log(`[ComponentManager] Component unregistered: ${definition.name} (${id}@${version})`);
        this.emit('componentUnregistered', definition);
        return true;
    }

    /**
     * 컴포넌트 인스턴스 가져오기
     */
    public async get<T = any>(id: string, version: string = '1.0.0'): Promise<T> {
        const instanceKey = `${id}@${version}`;
        const instance = this.instances.get(instanceKey);
        if (instance && instance.status === 'running') {
            // 메트릭 업데이트
            if (this.config.collectMetrics && instance.metrics) {
                instance.metrics.callCount++;
                instance.metrics.lastCallAt = new Date();
            }
            // LRU 캐시 갱신
            this.updateLRUCache(instanceKey, instance);
            return instance.instance;
        }

        // 지연 로딩된 컴포넌트인 경우 초기화
        await this.initializeComponent(id, version);
        const newInstance = this.instances.get(instanceKey);
        if (!newInstance || newInstance.status !== 'running') {
            throw new Error(`Failed to initialize component '${id}@${version}'`);
        }
        // LRU 캐시 갱신
        this.updateLRUCache(instanceKey, newInstance);
        return newInstance.instance;
    }

    /**
     * 컴포넌트 존재 여부 확인
     */
    public has(id: string, version: string = '1.0.0'): boolean {
        return this.definitions.has(id) && this.definitions.get(id)!.has(version);
    }

    /**
     * 실행 중인 컴포넌트 인스턴스 존재 여부 확인
     */
    public isRunning(id: string, version: string = '1.0.0'): boolean {
        const instanceKey = `${id}@${version}`;
        const instance = this.instances.get(instanceKey);
        return instance?.status === 'running';
    }

    /**
     * 모든 컴포넌트 시작
     */
    public async start(): Promise<void> {
        if (this.isStarted) {
            throw new Error('ComponentManager is already started');
        }

        console.log('[ComponentManager] Starting component manager...');
        this.isStarted = true;

        try {
            // 순환 의존성 검사
            if (!this.config.allowCircularDependencies) {
                this.checkCircularDependencies();
            }

            // 우선순위 순으로 정렬된 컴포넌트 목록
            // 모든 버전의 컴포넌트 정의를 우선순위 순으로 정렬
            const allDefs: ComponentDefinition[] = [];
            for (const versionMap of this.definitions.values()) {
                for (const def of versionMap.values()) {
                    if (!def.lazy) allDefs.push(def);
                }
            }
            const sortedComponents = allDefs.sort((a, b) => a.priority - b.priority);

            // 컴포넌트 초기화
            for (const definition of sortedComponents) {
                await this.initializeComponent(definition.id, definition.version);
            }

            console.log('[ComponentManager] Component manager started successfully');
            this.emit('started');

        } catch (error) {
            this.isStarted = false;
            console.error('[ComponentManager] Failed to start component manager', error);
            this.emit('startFailed', error);
            throw error;
        }
    }

    /**
     * 모든 컴포넌트 중지
     */
    public async stop(): Promise<void> {
        if (!this.isStarted) {
            return;
        }

        console.log('[ComponentManager] Stopping component manager...');
        this.isStarted = false;

        try {
            // 의존성 역순으로 중지
            const sortedInstances = Array.from(this.instances.values())
                .filter(instance => instance.status === 'running')
                .sort((a, b) => b.definition.priority - a.definition.priority);

            for (const instance of sortedInstances) {
                await this.stopComponent(instance.definition.id);
            }

            console.log('[ComponentManager] Component manager stopped successfully');
            this.emit('stopped');

        } catch (error) {
            console.error('[ComponentManager] Failed to stop component manager', error);
            this.emit('stopFailed', error);
            throw error;
        }
    }

    /**
     * 특정 컴포넌트 초기화
     */
    private async initializeComponent(id: string, version: string = '1.0.0'): Promise<void> {
        const versionMap = this.definitions.get(id);
        if (!versionMap) {
            throw new Error(`Component '${id}' is not registered`);
        }
        const definition = versionMap.get(version);
        if (!definition) {
            throw new Error(`Component '${id}@${version}' is not registered`);
        }
        const instanceKey = `${id}@${version}`;
        // 이미 초기화된 경우
        const existingInstance = this.instances.get(instanceKey);
        if (existingInstance && existingInstance.status === 'running') {
            return;
        }
        console.log(`[ComponentManager] Initializing component: ${definition.name} (${instanceKey})`);
        const startTime = Date.now();
        try {
            // 의존성 해결
            const dependencies = await this.resolveDependencies(definition);
            // 컨텍스트 생성
            const context: ComponentContext = {
                componentId: id,
                manager: this,
                dependencies,
                config: definition.config || {},
                logger: this.createComponentLogger(id),
                emit: (event: string, ...args: any[]) => {
                    this.emit(`component:${id}:${event}`, ...args);
                }
            };
            // 컴포넌트 인스턴스 생성
            const instance: ComponentInstance = {
                definition: definition,
                instance: null,
                status: 'registered',
                metrics: this.config.collectMetrics ? {
                    initializationTime: 0,
                    startupTime: 0,
                    callCount: 0
                } : undefined
            };
            this.instances.set(instanceKey, instance);
            // 생명주기: beforeCreate
            await this.executeLifecycleHook(definition.lifecycle?.beforeCreate, context, null);
            // 인스턴스 생성
            instance.status = 'instantiated';
            instance.createdAt = new Date();
            instance.instance = await definition.factory(context);
            // 생명주기: created
            await this.executeLifecycleHook(definition.lifecycle?.created, context, instance.instance);
            // 초기화
            await this.executeLifecycleHook(definition.lifecycle?.beforeInit, context, instance.instance);
            instance.status = 'initialized';
            instance.initializedAt = new Date();
            await this.executeLifecycleHook(definition.lifecycle?.initialized, context, instance.instance);
            // 시작
            await this.executeLifecycleHook(definition.lifecycle?.beforeStart, context, instance.instance);
            instance.status = 'running';
            instance.startedAt = new Date();
            await this.executeLifecycleHook(definition.lifecycle?.started, context, instance.instance);
            // 메트릭 업데이트
            if (this.config.collectMetrics && instance.metrics) {
                instance.metrics.initializationTime = Date.now() - startTime;
                instance.metrics.startupTime = instance.metrics.initializationTime;
            }
            // LRU 캐시 갱신
            this.updateLRUCache(instanceKey, instance);
            console.log(`[ComponentManager] Component initialized: ${definition.name} (${instanceKey}) in ${Date.now() - startTime}ms`);
            this.emit('componentInitialized', instance);
        } catch (error) {
            const failedInstance = this.instances.get(`${id}@${version}`);
            if (failedInstance) {
                failedInstance.status = 'failed';
                failedInstance.lastError = error instanceof Error ? error : new Error(String(error));
            }
            console.error(`[ComponentManager] Failed to initialize component: ${definition ? definition.name : id} (${id}@${version})`, error);
            this.emit('componentInitializationFailed', definition, error);
            throw error;
        }
    }

    /**
     * 특정 컴포넌트 중지 (버전 지원)
     */
    private async stopComponent(id: string, version: string = '1.0.0'): Promise<void> {
        const instanceKey = `${id}@${version}`;
        const instance = this.instances.get(instanceKey);
        if (!instance || instance.status !== 'running') {
            return;
        }
        console.log(`[ComponentManager] Stopping component: ${instance.definition.name} (${instanceKey})`);
        try {
            instance.status = 'stopped';
            instance.stoppedAt = new Date();
            const context: ComponentContext = {
                componentId: id,
                manager: this,
                dependencies: {},
                config: instance.definition.config || {},
                logger: this.createComponentLogger(id),
                emit: (event: string, ...args: any[]) => {
                    this.emit(`component:${id}:${event}`, ...args);
                }
            };
            // 생명주기: beforeStop
            await this.executeLifecycleHook(instance.definition.lifecycle?.beforeStop, context, instance.instance);
            // 컴포넌트에 stop 메서드가 있으면 호출
            if (instance.instance && typeof instance.instance.stop === 'function') {
                await instance.instance.stop(context);
            }
            // 생명주기: stopped
            await this.executeLifecycleHook(instance.definition.lifecycle?.stopped, context, instance.instance);
            console.log(`[ComponentManager] Component stopped: ${instance.definition.name} (${instanceKey})`);
            this.emit('componentStopped', instance);
        } catch (error) {
            instance.status = 'failed';
            instance.lastError = error as Error;
            console.error(`[ComponentManager] Failed to stop component: ${instance.definition.name} (${instanceKey})`, error);
            this.emit('componentStopFailed', instance, error);
            throw error;
        }
    }
    /**
     * LRU 캐시 갱신
     */
    private updateLRUCache(instanceKey: string, instance: ComponentInstance) {
        if (this.lruCache.has(instanceKey)) {
            this.lruCache.delete(instanceKey);
        }
        this.lruCache.set(instanceKey, instance);
        // 캐시 크기 초과 시 가장 오래된 항목 제거
        if (this.lruCache.size > this.cacheLimit) {
            const oldestKey = this.lruCache.keys().next().value;
            if (typeof oldestKey === 'string') {
                this.lruCache.delete(oldestKey);
            }
        }
    }

    /**
     * 특정 컴포넌트 해제
     */
    private async disposeComponent(id: string): Promise<void> {
        const instance = this.instances.get(id);
        if (!instance) {
            return;
        }

        // 실행 중인 경우 먼저 중지
        if (instance.status === 'running') {
            await this.stopComponent(id);
        }

        console.log(`[ComponentManager] Disposing component: ${instance.definition.name} (${id})`);

        try {
            instance.status = 'disposed';
            instance.disposedAt = new Date();

            const context: ComponentContext = {
                componentId: id,
                manager: this,
                dependencies: {},
                config: instance.definition.config || {},
                logger: this.createComponentLogger(id),
                emit: (event: string, ...args: any[]) => {
                    this.emit(`component:${id}:${event}`, ...args);
                }
            };

            // 생명주기: beforeDispose
            await this.executeLifecycleHook(instance.definition.lifecycle?.beforeDispose, context, instance.instance);

            // 컴포넌트에 dispose 메서드가 있으면 호출
            if (instance.instance && typeof instance.instance.dispose === 'function') {
                await instance.instance.dispose(context);
            }

            // 생명주기: disposed
            await this.executeLifecycleHook(instance.definition.lifecycle?.disposed, context, instance.instance);

            // 인스턴스 제거
            this.instances.delete(id);

            console.log(`[ComponentManager] Component disposed: ${instance.definition.name} (${id})`);
            this.emit('componentDisposed', instance);

        } catch (error) {
            instance.status = 'failed';
            instance.lastError = error as Error;

            console.error(`[ComponentManager] Failed to dispose component: ${instance.definition.name} (${id})`, error);
            this.emit('componentDisposeFailed', instance, error);
            throw error;
        }
    }

    /**
     * 의존성 해결
     */
    private async resolveDependencies(definition: ComponentDefinition): Promise<Record<string, any>> {
        const dependencies: Record<string, any> = {};
        const timeout = setTimeout(() => {
            throw new Error(`Dependency resolution timeout for component '${definition.id}'`);
        }, this.config.dependencyResolutionTimeout);

        try {
            for (const dependencyId of definition.dependencies) {
                if (!this.definitions.has(dependencyId)) {
                    throw new Error(`Dependency '${dependencyId}' is not registered`);
                }

                dependencies[dependencyId] = await this.get(dependencyId);
            }

            clearTimeout(timeout);
            return dependencies;

        } catch (error) {
            clearTimeout(timeout);
            throw error;
        }
    }

    /**
     * 의존성 그래프 업데이트
     */
    private updateDependencyGraph(definition: ComponentDefinition): void {
        this.dependencyGraph.set(definition.id, new Set(definition.dependencies));
    }

    /**
     * 순환 의존성 검사
     */
    private checkCircularDependencies(): void {
        const visited = new Set<string>();
        const recursionStack = new Set<string>();

        const dfs = (componentId: string): boolean => {
            if (recursionStack.has(componentId)) {
                throw new Error(`Circular dependency detected involving component '${componentId}'`);
            }

            if (visited.has(componentId)) {
                return false;
            }

            visited.add(componentId);
            recursionStack.add(componentId);

            const dependencies = this.dependencyGraph.get(componentId) || new Set();
            for (const dependencyId of dependencies) {
                if (dfs(dependencyId)) {
                    return true;
                }
            }

            recursionStack.delete(componentId);
            return false;
        };

        for (const componentId of this.definitions.keys()) {
            if (!visited.has(componentId)) {
                dfs(componentId);
            }
        }
    }

    /**
     * 생명주기 훅 실행
     */
    private async executeLifecycleHook(
        hook: LifecycleHook | undefined,
        context: ComponentContext,
        instance: any
    ): Promise<void> {
        if (hook) {
            await hook(context, instance);
        }
    }

    /**
     * 컴포넌트별 로거 생성
     */
    private createComponentLogger(componentId: string): ComponentLogger {
        return {
            info: (message: string, ...args: any[]) => {
                console.log(`[Component:${componentId}] INFO: ${message}`, ...args);
            },
            warn: (message: string, ...args: any[]) => {
                console.warn(`[Component:${componentId}] WARN: ${message}`, ...args);
            },
            error: (message: string, error?: Error, ...args: any[]) => {
                if (error) {
                    console.error(`[Component:${componentId}] ERROR: ${message}`, error, ...args);
                } else {
                    console.error(`[Component:${componentId}] ERROR: ${message}`, ...args);
                }
            },
            debug: (message: string, ...args: any[]) => {
                console.debug(`[Component:${componentId}] DEBUG: ${message}`, ...args);
            }
        };
    }

    /**
     * 컴포넌트 목록 조회
     */
    public getRegisteredComponents(): ComponentDefinition[] {
        const result: ComponentDefinition[] = [];
        for (const versionMap of this.definitions.values()) {
            for (const def of versionMap.values()) {
                result.push(def);
            }
        }
        return result;
    }
}