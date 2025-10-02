/**
 * EventBus.ts
 * 워크플로우 이벤트 버스
 * 이벤트 기반 워크플로우 통신 및 조정
 */

import { EventEmitter } from 'events';

export interface WorkflowEvent {
    id: string;
    type: string;
    source: string;
    timestamp: Date;
    correlationId: string;
    causationId?: string;
    
    /** 이벤트 데이터 */
    data: any;
    
    /** 이벤트 메타데이터 */
    metadata: {
        version: string;
        contentType: 'application/json' | 'application/xml' | 'text/plain';
        encoding: 'utf-8' | 'base64';
        compression?: 'gzip' | 'deflate';
        encryption?: 'aes-256-gcm';
        priority: number;
        ttl?: number; // Time to live in milliseconds
        retryCount: number;
        maxRetries: number;
        tags: string[];
    };
    
    /** 라우팅 정보 */
    routing: {
        routingKey: string;
        exchange?: string;
        topic?: string;
        partition?: string;
        targetWorkflows?: string[];
        targetSteps?: string[];
        broadcastMode?: 'unicast' | 'multicast' | 'broadcast';
    };
    
    /** 추적 정보 */
    tracing: {
        traceId: string;
        spanId: string;
        parentSpanId?: string;
        flags: number;
        baggage?: { [key: string]: string };
    };
}

export interface EventHandler {
    id: string;
    workflowId?: string;
    stepId?: string;
    eventTypes: string[];
    filter?: EventFilter;
    handler: (event: WorkflowEvent) => Promise<void> | void;
    options: {
        once: boolean;
        priority: number;
        async: boolean;
        timeout: number;
        retryPolicy?: EventRetryPolicy;
    };
}

export interface EventFilter {
    source?: string | string[];
    correlationId?: string;
    data?: { [path: string]: any };
    metadata?: { [key: string]: any };
    timeRange?: {
        start: Date;
        end: Date;
    };
}

export interface EventRetryPolicy {
    maxAttempts: number;
    initialDelay: number;
    maxDelay: number;
    backoffMultiplier: number;
    retryableErrors: string[];
}

export interface EventSubscription {
    id: string;
    handlerId: string;
    eventTypes: string[];
    active: boolean;
    createdAt: Date;
    lastTriggered?: Date;
    triggerCount: number;
}

export interface EventBusConfig {
    /** 큐 설정 */
    queues: {
        maxSize: number;
        priorityLevels: number;
        processingTimeout: number;
        deadLetterQueue: boolean;
        retryQueue: boolean;
    };
    
    /** 라우팅 설정 */
    routing: {
        enableTopicRouting: boolean;
        enablePatternMatching: boolean;
        caseSensitive: boolean;
        wildcardSupport: boolean;
    };
    
    /** 성능 설정 */
    performance: {
        maxConcurrentEvents: number;
        batchSize: number;
        flushInterval: number;
        compressionThreshold: number; // bytes
        enableCompression: boolean;
    };
    
    /** 저장 설정 */
    storage: {
        enabled: boolean;
        type: 'memory' | 'file' | 'database' | 'redis';
        maxEvents: number;
        retention: number; // days
        indexing: boolean;
    };
    
    /** 모니터링 설정 */
    monitoring: {
        enableMetrics: boolean;
        enableTracing: boolean;
        enableHealthCheck: boolean;
        metricsInterval: number;
    };
}

export interface EventMetrics {
    totalEvents: number;
    eventsPerSecond: number;
    eventsByType: { [type: string]: number };
    eventsBySource: { [source: string]: number };
    averageProcessingTime: number;
    failureRate: number;
    queueDepth: number;
    memoryUsage: number;
}

export class EventBus extends EventEmitter {
    private config: EventBusConfig;
    private handlers = new Map<string, EventHandler>();
    private subscriptions = new Map<string, EventSubscription>();
    private eventQueue: WorkflowEvent[] = [];
    private deadLetterQueue: WorkflowEvent[] = [];
    private retryQueue: WorkflowEvent[] = [];
    private processing = false;
    private eventStorage?: EventStorage;
    private metrics: EventMetrics = {
        totalEvents: 0,
        eventsPerSecond: 0,
        eventsByType: {},
        eventsBySource: {},
        averageProcessingTime: 0,
        failureRate: 0,
        queueDepth: 0,
        memoryUsage: 0
    };

    constructor(config: EventBusConfig) {
        super();
        this.config = config;
        
        if (config.storage.enabled) {
            this.eventStorage = new EventStorage(config.storage);
        }
        
        this.startEventProcessor();
        this.startMetricsCollector();
        this.setupHealthCheck();
    }

    /**
     * 이벤트 발행
     */
    async publish(event: Omit<WorkflowEvent, 'id' | 'timestamp'>): Promise<string> {
        const fullEvent: WorkflowEvent = {
            id: `event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            timestamp: new Date(),
            ...event
        };

        // 이벤트 검증
        this.validateEvent(fullEvent);

        // 압축 처리
        if (this.config.performance.enableCompression && 
            JSON.stringify(fullEvent.data).length > this.config.performance.compressionThreshold) {
            fullEvent.metadata.compression = 'gzip';
        }

        // 큐에 추가
        this.enqueueEvent(fullEvent);

        // 통계 업데이트
        this.updateMetrics(fullEvent);

        // 저장
        if (this.eventStorage) {
            await this.eventStorage.store(fullEvent);
        }

        this.emit('eventPublished', fullEvent);
        return fullEvent.id;
    }

    /**
     * 이벤트 핸들러 등록
     */
    registerHandler(handler: Omit<EventHandler, 'id'>): string {
        const handlerId = `handler_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        const fullHandler: EventHandler = {
            id: handlerId,
            ...handler
        };

        this.handlers.set(handlerId, fullHandler);

        // 구독 생성
        const subscription: EventSubscription = {
            id: `sub_${handlerId}`,
            handlerId,
            eventTypes: handler.eventTypes,
            active: true,
            createdAt: new Date(),
            triggerCount: 0
        };

        this.subscriptions.set(subscription.id, subscription);
        
        this.emit('handlerRegistered', { handlerId, handler: fullHandler });
        return handlerId;
    }

    /**
     * 이벤트 핸들러 제거
     */
    unregisterHandler(handlerId: string): boolean {
        const handler = this.handlers.get(handlerId);
        if (!handler) {
            return false;
        }

        this.handlers.delete(handlerId);
        
        // 관련 구독 제거
        for (const [subId, sub] of this.subscriptions.entries()) {
            if (sub.handlerId === handlerId) {
                this.subscriptions.delete(subId);
            }
        }

        this.emit('handlerUnregistered', { handlerId });
        return true;
    }

    /**
     * 구독 활성화/비활성화
     */
    toggleSubscription(subscriptionId: string, active: boolean): boolean {
        const subscription = this.subscriptions.get(subscriptionId);
        if (!subscription) {
            return false;
        }

        subscription.active = active;
        this.emit('subscriptionToggled', { subscriptionId, active });
        return true;
    }

    /**
     * 이벤트 쿼리
     */
    async queryEvents(query: {
        eventTypes?: string[];
        sources?: string[];
        correlationIds?: string[];
        timeRange?: {
            start: Date;
            end: Date;
        };
        limit?: number;
        offset?: number;
    }): Promise<WorkflowEvent[]> {
        if (!this.eventStorage) {
            throw new Error('이벤트 저장소가 활성화되지 않았습니다');
        }

        return await this.eventStorage.query(query);
    }

    /**
     * 대기 중인 이벤트 조회
     */
    getPendingEvents(): WorkflowEvent[] {
        return [...this.eventQueue];
    }

    /**
     * 데드레터 큐 이벤트 조회
     */
    getDeadLetterEvents(): WorkflowEvent[] {
        return [...this.deadLetterQueue];
    }

    /**
     * 재시도 큐 이벤트 조회
     */
    getRetryEvents(): WorkflowEvent[] {
        return [...this.retryQueue];
    }

    /**
     * 통계 조회
     */
    getMetrics(): EventMetrics {
        return { ...this.metrics };
    }

    /**
     * 헬스체크
     */
    getHealthStatus(): {
        status: 'healthy' | 'degraded' | 'unhealthy';
        details: {
            queueDepth: number;
            processingRate: number;
            errorRate: number;
            memoryUsage: number;
            uptime: number;
        };
    } {
        const queueDepth = this.eventQueue.length;
        const errorRate = this.metrics.failureRate;
        
        let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';
        
        if (queueDepth > this.config.queues.maxSize * 0.8 || errorRate > 0.1) {
            status = 'degraded';
        }
        
        if (queueDepth > this.config.queues.maxSize || errorRate > 0.5) {
            status = 'unhealthy';
        }

        return {
            status,
            details: {
                queueDepth,
                processingRate: this.metrics.eventsPerSecond,
                errorRate,
                memoryUsage: this.metrics.memoryUsage,
                uptime: process.uptime()
            }
        };
    }

    /**
     * 프라이빗 메소드들
     */

    private validateEvent(event: WorkflowEvent): void {
        if (!event.type) {
            throw new Error('이벤트 타입이 필요합니다');
        }
        
        if (!event.source) {
            throw new Error('이벤트 소스가 필요합니다');
        }
        
        if (!event.correlationId) {
            throw new Error('상관관계 ID가 필요합니다');
        }

        // TTL 체크
        if (event.metadata.ttl && event.metadata.ttl < Date.now() - event.timestamp.getTime()) {
            throw new Error('이벤트가 만료되었습니다');
        }
    }

    private enqueueEvent(event: WorkflowEvent): void {
        // 큐 크기 제한 체크
        if (this.eventQueue.length >= this.config.queues.maxSize) {
            if (this.config.queues.deadLetterQueue) {
                this.deadLetterQueue.push(this.eventQueue.shift()!);
            } else {
                this.eventQueue.shift(); // 오래된 이벤트 제거
            }
        }

        // 우선순위에 따라 삽입
        const insertIndex = this.findInsertIndex(event);
        this.eventQueue.splice(insertIndex, 0, event);
    }

    private findInsertIndex(event: WorkflowEvent): number {
        const priority = event.metadata.priority;
        
        for (let i = 0; i < this.eventQueue.length; i++) {
            if (this.eventQueue[i].metadata.priority < priority) {
                return i;
            }
        }
        
        return this.eventQueue.length;
    }

    private startEventProcessor(): void {
        setInterval(async () => {
            if (!this.processing && this.eventQueue.length > 0) {
                await this.processEvents();
            }
        }, this.config.performance.flushInterval);
    }

    private async processEvents(): Promise<void> {
        this.processing = true;
        
        try {
            const batchSize = Math.min(
                this.config.performance.batchSize,
                this.eventQueue.length,
                this.config.performance.maxConcurrentEvents
            );

            const batch = this.eventQueue.splice(0, batchSize);
            const promises = batch.map(event => this.processEvent(event));
            
            await Promise.allSettled(promises);
            
        } catch (error) {
            console.error('이벤트 처리 오류:', error);
        } finally {
            this.processing = false;
        }
    }

    private async processEvent(event: WorkflowEvent): Promise<void> {
        const startTime = Date.now();
        
        try {
            // 매칭되는 핸들러 찾기
            const matchingHandlers = this.findMatchingHandlers(event);
            
            if (matchingHandlers.length === 0) {
                this.emit('eventUnhandled', event);
                return;
            }

            // 핸들러 실행
            const promises = matchingHandlers.map(handler => this.executeHandler(handler, event));
            const results = await Promise.allSettled(promises);
            
            // 실패한 핸들러 처리
            const failures = results.filter(r => r.status === 'rejected');
            if (failures.length > 0) {
                await this.handleEventFailures(event, failures);
            }

        } catch (error) {
            await this.handleEventError(event, error);
        } finally {
            // 처리 시간 업데이트
            const processingTime = Date.now() - startTime;
            this.updateProcessingTime(processingTime);
        }
    }

    private findMatchingHandlers(event: WorkflowEvent): EventHandler[] {
        const matchingHandlers: EventHandler[] = [];
        
        for (const [handlerId, handler] of this.handlers.entries()) {
            const subscription = Array.from(this.subscriptions.values())
                .find(sub => sub.handlerId === handlerId);
                
            if (!subscription || !subscription.active) {
                continue;
            }

            // 이벤트 타입 매칭
            if (!this.matchesEventType(event.type, handler.eventTypes)) {
                continue;
            }

            // 필터 적용
            if (handler.filter && !this.matchesFilter(event, handler.filter)) {
                continue;
            }

            matchingHandlers.push(handler);
        }

        // 우선순위 정렬
        return matchingHandlers.sort((a, b) => b.options.priority - a.options.priority);
    }

    private matchesEventType(eventType: string, handlerTypes: string[]): boolean {
        for (const handlerType of handlerTypes) {
            if (this.config.routing.enablePatternMatching) {
                if (this.matchesPattern(eventType, handlerType)) {
                    return true;
                }
            } else {
                const matches = this.config.routing.caseSensitive
                    ? eventType === handlerType
                    : eventType.toLowerCase() === handlerType.toLowerCase();
                
                if (matches) {
                    return true;
                }
            }
        }
        
        return false;
    }

    private matchesPattern(eventType: string, pattern: string): boolean {
        if (!this.config.routing.wildcardSupport) {
            return eventType === pattern;
        }

        // 간단한 와일드카드 지원 (* 및 ?)
        const regex = pattern
            .replace(/\*/g, '.*')
            .replace(/\?/g, '.');
            
        const flags = this.config.routing.caseSensitive ? '' : 'i';
        
        return new RegExp(`^${regex}$`, flags).test(eventType);
    }

    private matchesFilter(event: WorkflowEvent, filter: EventFilter): boolean {
        // 소스 필터
        if (filter.source) {
            const sources = Array.isArray(filter.source) ? filter.source : [filter.source];
            if (!sources.includes(event.source)) {
                return false;
            }
        }

        // 상관관계 ID 필터
        if (filter.correlationId && filter.correlationId !== event.correlationId) {
            return false;
        }

        // 시간 범위 필터
        if (filter.timeRange) {
            if (event.timestamp < filter.timeRange.start || 
                event.timestamp > filter.timeRange.end) {
                return false;
            }
        }

        // 데이터 필터
        if (filter.data) {
            for (const [path, value] of Object.entries(filter.data)) {
                if (this.getNestedValue(event.data, path) !== value) {
                    return false;
                }
            }
        }

        // 메타데이터 필터
        if (filter.metadata) {
            for (const [key, value] of Object.entries(filter.metadata)) {
                if ((event.metadata as any)[key] !== value) {
                    return false;
                }
            }
        }

        return true;
    }

    private async executeHandler(handler: EventHandler, event: WorkflowEvent): Promise<void> {
        const timeout = handler.options.timeout || 30000;
        
        const promise = handler.options.async
            ? Promise.resolve(handler.handler(event))
            : new Promise<void>((resolve, reject) => {
                try {
                    const result = handler.handler(event);
                    if (result instanceof Promise) {
                        result.then(resolve).catch(reject);
                    } else {
                        resolve();
                    }
                } catch (error) {
                    reject(error);
                }
            });

        // 타임아웃 처리
        const timeoutPromise = new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error('핸들러 실행 타임아웃')), timeout);
        });

        await Promise.race([promise, timeoutPromise]);

        // 구독 통계 업데이트
        const subscription = Array.from(this.subscriptions.values())
            .find(sub => sub.handlerId === handler.id);
            
        if (subscription) {
            subscription.lastTriggered = new Date();
            subscription.triggerCount++;
        }

        // 한 번만 실행 핸들러 제거
        if (handler.options.once) {
            this.unregisterHandler(handler.id);
        }
    }

    private async handleEventFailures(event: WorkflowEvent, failures: any[]): Promise<void> {
        console.error(`이벤트 처리 실패 (${failures.length}개 핸들러):`, event.id);
        
        // 재시도 로직
        if (event.metadata.retryCount < event.metadata.maxRetries) {
            event.metadata.retryCount++;
            
            // 재시도 큐에 추가
            if (this.config.queues.retryQueue) {
                this.retryQueue.push(event);
                this.scheduleRetry(event);
            } else {
                this.enqueueEvent(event);
            }
        } else {
            // 데드레터 큐로 이동
            if (this.config.queues.deadLetterQueue) {
                this.deadLetterQueue.push(event);
            }
            
            this.emit('eventFailed', { event, failures });
        }
    }

    private async handleEventError(event: WorkflowEvent, error: any): Promise<void> {
        console.error('이벤트 처리 오류:', error);
        
        if (this.config.queues.deadLetterQueue) {
            this.deadLetterQueue.push(event);
        }
        
        this.emit('eventError', { event, error });
    }

    private scheduleRetry(event: WorkflowEvent): void {
        const delay = Math.min(
            1000 * Math.pow(2, event.metadata.retryCount - 1),
            60000 // 최대 1분
        );

        setTimeout(() => {
            const index = this.retryQueue.indexOf(event);
            if (index !== -1) {
                this.retryQueue.splice(index, 1);
                this.enqueueEvent(event);
            }
        }, delay);
    }

    private updateMetrics(event: WorkflowEvent): void {
        this.metrics.totalEvents++;
        this.metrics.eventsByType[event.type] = (this.metrics.eventsByType[event.type] || 0) + 1;
        this.metrics.eventsBySource[event.source] = (this.metrics.eventsBySource[event.source] || 0) + 1;
        this.metrics.queueDepth = this.eventQueue.length;
    }

    private updateProcessingTime(processingTime: number): void {
        const currentAvg = this.metrics.averageProcessingTime;
        const totalEvents = this.metrics.totalEvents;
        
        this.metrics.averageProcessingTime = 
            (currentAvg * (totalEvents - 1) + processingTime) / totalEvents;
    }

    private startMetricsCollector(): void {
        if (this.config.monitoring.enableMetrics) {
            setInterval(() => {
                this.collectMetrics();
            }, this.config.monitoring.metricsInterval);
        }
    }

    private collectMetrics(): void {
        // EPS 계산
        const now = Date.now();
        const oneSecondAgo = now - 1000;
        const recentEvents = this.eventQueue.filter(e => 
            e.timestamp.getTime() > oneSecondAgo
        ).length;
        
        this.metrics.eventsPerSecond = recentEvents;
        
        // 메모리 사용량
        this.metrics.memoryUsage = process.memoryUsage().heapUsed / (1024 * 1024);
        
        this.emit('metricsCollected', this.metrics);
    }

    private setupHealthCheck(): void {
        if (this.config.monitoring.enableHealthCheck) {
            setInterval(() => {
                const health = this.getHealthStatus();
                this.emit('healthCheck', health);
            }, 30000); // 30초마다
        }
    }

    private getNestedValue(obj: any, path: string): any {
        return path.split('.').reduce((current, key) => 
            current && current[key] !== undefined ? current[key] : undefined, obj
        );
    }
}

/**
 * 이벤트 저장소 클래스
 */
export class EventStorage {
    private config: EventBusConfig['storage'];
    private events = new Map<string, WorkflowEvent>();
    private indices = new Map<string, Set<string>>();

    constructor(config: EventBusConfig['storage']) {
        this.config = config;
        this.setupCleanup();
    }

    async store(event: WorkflowEvent): Promise<void> {
        this.events.set(event.id, event);
        
        if (this.config.indexing) {
            this.updateIndices(event);
        }
        
        // 크기 제한 체크
        if (this.events.size > this.config.maxEvents) {
            await this.cleanup();
        }
    }

    async query(query: any): Promise<WorkflowEvent[]> {
        let results = Array.from(this.events.values());

        // 필터 적용
        if (query.eventTypes && query.eventTypes.length > 0) {
            results = results.filter(e => query.eventTypes.includes(e.type));
        }

        if (query.sources && query.sources.length > 0) {
            results = results.filter(e => query.sources.includes(e.source));
        }

        if (query.correlationIds && query.correlationIds.length > 0) {
            results = results.filter(e => query.correlationIds.includes(e.correlationId));
        }

        if (query.timeRange) {
            results = results.filter(e => 
                e.timestamp >= query.timeRange.start && 
                e.timestamp <= query.timeRange.end
            );
        }

        // 정렬
        results.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

        // 페이징
        const offset = query.offset || 0;
        const limit = query.limit || 100;
        
        return results.slice(offset, offset + limit);
    }

    private updateIndices(event: WorkflowEvent): void {
        // 타입별 인덱스
        if (!this.indices.has(`type:${event.type}`)) {
            this.indices.set(`type:${event.type}`, new Set());
        }
        this.indices.get(`type:${event.type}`)!.add(event.id);

        // 소스별 인덱스
        if (!this.indices.has(`source:${event.source}`)) {
            this.indices.set(`source:${event.source}`, new Set());
        }
        this.indices.get(`source:${event.source}`)!.add(event.id);
    }

    private setupCleanup(): void {
        setInterval(() => {
            this.cleanup();
        }, 60 * 60 * 1000); // 1시간마다
    }

    private async cleanup(): Promise<void> {
        const now = Date.now();
        const retentionPeriod = this.config.retention * 24 * 60 * 60 * 1000;
        const cutoffTime = now - retentionPeriod;

        for (const [eventId, event] of this.events.entries()) {
            if (event.timestamp.getTime() < cutoffTime) {
                this.events.delete(eventId);
                
                // 인덱스 정리
                for (const [indexKey, eventIds] of this.indices.entries()) {
                    eventIds.delete(eventId);
                    if (eventIds.size === 0) {
                        this.indices.delete(indexKey);
                    }
                }
            }
        }
    }
}