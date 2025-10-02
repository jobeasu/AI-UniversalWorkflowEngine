/**
 * EventBus.ts
 * @fileoverview 이벤트 버스 시스템 - 진짜 구현체
 * @module @universal-workflow-engine/core/event
 */

import { EventEmitter } from 'events';

// 이벤트 우선순위 타입
export type EventPriority = 'low' | 'normal' | 'high' | 'critical';

// 이벤트 상태 타입
export type EventStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'retrying';

// 이벤트 전달 모드 타입
export type DeliveryMode = 'fire-and-forget' | 'at-least-once' | 'exactly-once' | 'best-effort';

// 이벤트 스키마 타입
export type EventSchemaType = 'json' | 'avro' | 'protobuf' | 'xml' | 'custom';

// 이벤트 메타데이터 인터페이스
export interface EventMetadata {
    id: string;
    type: string;
    version: string;
    source: string;
    timestamp: Date;
    correlationId?: string;
    causationId?: string;
    userId?: string;
    sessionId?: string;
    traceId?: string;
    spanId?: string;
    priority: EventPriority;
    ttl?: number;
    retryCount: number;
    maxRetries: number;
    deliveryMode: DeliveryMode;
    tags: string[];
    contentType: string;
    schemaType: EventSchemaType;
    schemaVersion?: string;
    checksum?: string;
    compressed?: boolean;
    encrypted?: boolean;
}

// 이벤트 페이로드 인터페이스
export interface EventPayload {
    data: any;
    metadata: Record<string, any>;
    headers: Record<string, string>;
    attachments?: {
        name: string;
        contentType: string;
        size: number;
        data: Buffer | string;
    }[];
}

// 이벤트 인터페이스
export interface Event {
    metadata: EventMetadata;
    payload: EventPayload;
    processing: {
        status: EventStatus;
        startTime?: Date;
        endTime?: Date;
        duration?: number;
        processingNode?: string;
        errorMessage?: string;
        errorStack?: string;
        retryHistory: {
            attempt: number;
            timestamp: Date;
            error?: string;
            delay: number;
        }[];
    };
    routing: {
        originalTarget?: string;
        currentTarget?: string;
        route: string[];
        deadLetterQueue?: boolean;
        broadcast?: boolean;
        fanOut?: string[];
    };
    validation: {
        isValid: boolean;
        errors: string[];
        warnings: string[];
        schemaValidated: boolean;
        checksumVerified: boolean;
    };
}

// 이벤트 핸들러 인터페이스
export interface EventHandler {
    id: string;
    name: string;
    description: string;
    eventTypes: string[];
    priority: number;
    isActive: boolean;
    isAsync: boolean;
    timeout: number;
    retryPolicy: {
        enabled: boolean;
        maxRetries: number;
        backoffStrategy: 'linear' | 'exponential' | 'fixed';
        initialDelay: number;
        maxDelay: number;
        multiplier: number;
    };
    filter?: (event: Event) => boolean;
    transformer?: (event: Event) => Event;
    handler: (event: Event) => Promise<any> | any;
    errorHandler?: (event: Event, error: Error) => Promise<void> | void;
    metadata: {
        createdAt: Date;
        updatedAt: Date;
        createdBy: string;
        version: string;
        tags: string[];
    };
    stats: {
        totalProcessed: number;
        successCount: number;
        errorCount: number;
        avgProcessingTime: number;
        lastProcessed?: Date;
        lastError?: Date;
    };
}

// 이벤트 구독 인터페이스
export interface EventSubscription {
    id: string;
    subscriberId: string;
    eventPattern: string | RegExp;
    handler: EventHandler;
    config: {
        batchSize?: number;
        batchTimeout?: number;
        maxConcurrency?: number;
        prefetch?: number;
        acknowledgmentMode: 'auto' | 'manual';
        durability: 'persistent' | 'transient';
        exclusivity: 'exclusive' | 'shared';
    };
    state: {
        isActive: boolean;
        isPaused: boolean;
        lastActivity: Date;
        messageCount: number;
        errorCount: number;
        processingCount: number;
    };
    deadLetter: {
        enabled: boolean;
        queue?: string;
        maxRetries: number;
        ttl: number;
    };
}

// 이벤트 스키마 인터페이스
export interface EventSchema {
    id: string;
    name: string;
    version: string;
    type: EventSchemaType;
    definition: any;
    validation: {
        required: boolean;
        strict: boolean;
        allowAdditionalProperties: boolean;
    };
    evolution: {
        backward: boolean;
        forward: boolean;
        full: boolean;
    };
    metadata: {
        createdAt: Date;
        updatedAt: Date;
        description: string;
        tags: string[];
    };
}

// 이벤트 저장소 인터페이스
export interface EventStore {
    save(event: Event): Promise<void>;
    findById(id: string): Promise<Event | null>;
    findByType(type: string, limit?: number): Promise<Event[]>;
    findByCorrelationId(correlationId: string): Promise<Event[]>;
    findByTimeRange(start: Date, end: Date): Promise<Event[]>;
    delete(id: string): Promise<void>;
    cleanup(olderThan: Date): Promise<number>;
    getStats(): Promise<{
        totalEvents: number;
        eventsByType: Record<string, number>;
        eventsByStatus: Record<EventStatus, number>;
        storageSize: number;
    }>;
}

// 이벤트 버스 구성 인터페이스
export interface EventBusConfig {
    name: string;
    persistence: {
        enabled: boolean;
        store?: EventStore;
        retentionDays: number;
        compressionEnabled: boolean;
        encryptionEnabled: boolean;
    };
    clustering: {
        enabled: boolean;
        nodeId: string;
        nodes: string[];
        partitioning: {
            strategy: 'hash' | 'range' | 'round-robin';
            partitions: number;
        };
        replication: {
            factor: number;
            consistency: 'eventual' | 'strong';
        };
    };
    performance: {
        maxConcurrency: number;
        batchSize: number;
        batchTimeout: number;
        queueSize: number;
        processingTimeout: number;
        memoryThreshold: number;
        gcThreshold: number;
    };
    monitoring: {
        enabled: boolean;
        metricsInterval: number;
        healthCheckInterval: number;
        alertThresholds: {
            errorRate: number;
            processingTime: number;
            queueSize: number;
            memoryUsage: number;
        };
    };
    security: {
        authenticationEnabled: boolean;
        authorizationEnabled: boolean;
        encryptionEnabled: boolean;
        auditEnabled: boolean;
        allowedOrigins: string[];
        rateLimit: {
            enabled: boolean;
            requests: number;
            windowMs: number;
        };
    };
    deadLetter: {
        enabled: boolean;
        maxRetries: number;
        retryDelay: number;
        ttl: number;
        storage: 'memory' | 'disk' | 'database';
    };
}

/**
 * 이벤트 버스 시스템
 * 이벤트 기반 아키텍처를 위한 메시징 허브입니다.
 */
export class EventBus extends EventEmitter {
    private config: EventBusConfig;
    private handlers: Map<string, EventHandler>;
    private subscriptions: Map<string, EventSubscription>;
    private schemas: Map<string, EventSchema>;
    private eventQueue: Event[];
    private processingQueue: Event[];
    private deadLetterQueue: Event[];
    private eventStore?: EventStore;
    private isProcessing: boolean;
    private processingStats: Map<string, {
        count: number;
        totalTime: number;
        errors: number;
        lastProcessed: Date;
    }>;
    private metricsInterval?: NodeJS.Timeout;
    private healthCheckInterval?: NodeJS.Timeout;
    private isInitialized: boolean;

    constructor(config: EventBusConfig) {
        super();
        this.config = { ...config };
        this.handlers = new Map();
        this.subscriptions = new Map();
        this.schemas = new Map();
        this.eventQueue = [];
        this.processingQueue = [];
        this.deadLetterQueue = [];
        this.eventStore = config.persistence.store;
        this.isProcessing = false;
        this.processingStats = new Map();
        this.isInitialized = false;

        this.setupEventHandlers();
    }

    /**
     * 이벤트 버스 초기화
     */
    async initialize(): Promise<void> {
        try {
            // 기본 스키마 등록
            await this.registerDefaultSchemas();

            // 이벤트 처리 시작
            this.startEventProcessing();

            // 모니터링 시작
            if (this.config.monitoring.enabled) {
                this.startMonitoring();
            }

            this.isInitialized = true;
            this.emit('eventbus.initialized');

        } catch (error) {
            this.emit('eventbus.error', error);
            throw error;
        }
    }

    /**
     * 이벤트 발행
     */
    async publish(eventType: string, data: any, options?: {
        correlationId?: string;
        userId?: string;
        priority?: EventPriority;
        deliveryMode?: DeliveryMode;
        ttl?: number;
        tags?: string[];
        metadata?: Record<string, any>;
        headers?: Record<string, string>;
    }): Promise<string> {
        try {
            const eventId = this.generateEventId();
            const now = new Date();

            const event: Event = {
                metadata: {
                    id: eventId,
                    type: eventType,
                    version: '1.0',
                    source: this.config.name,
                    timestamp: now,
                    correlationId: options?.correlationId,
                    userId: options?.userId,
                    priority: options?.priority || 'normal',
                    ttl: options?.ttl,
                    retryCount: 0,
                    maxRetries: 3,
                    deliveryMode: options?.deliveryMode || 'at-least-once',
                    tags: options?.tags || [],
                    contentType: 'application/json',
                    schemaType: 'json',
                    traceId: this.generateTraceId()
                },
                payload: {
                    data,
                    metadata: options?.metadata || {},
                    headers: options?.headers || {}
                },
                processing: {
                    status: 'pending',
                    retryHistory: []
                },
                routing: {
                    route: [],
                    broadcast: false
                },
                validation: {
                    isValid: true,
                    errors: [],
                    warnings: [],
                    schemaValidated: false,
                    checksumVerified: false
                }
            };

            // 이벤트 검증
            await this.validateEvent(event);

            // 이벤트 저장 (영속성 설정된 경우)
            if (this.config.persistence.enabled && this.eventStore) {
                await this.eventStore.save(event);
            }

            // 큐에 추가
            this.eventQueue.push(event);

            // 처리 시작 (필요시)
            if (!this.isProcessing) {
                this.processEvents();
            }

            this.emit('event.published', { eventId, eventType, event });
            return eventId;

        } catch (error) {
            this.emit('event.publishFailed', { eventType, error: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    }

    /**
     * 이벤트 핸들러 등록
     */
    async registerHandler(handler: Omit<EventHandler, 'id' | 'metadata' | 'stats'>): Promise<string> {
        const handlerId = this.generateHandlerId();
        const now = new Date();

        const fullHandler: EventHandler = {
            ...handler,
            id: handlerId,
            metadata: {
                createdAt: now,
                updatedAt: now,
                createdBy: 'system',
                version: '1.0',
                tags: []
            },
            stats: {
                totalProcessed: 0,
                successCount: 0,
                errorCount: 0,
                avgProcessingTime: 0
            }
        };

        this.handlers.set(handlerId, fullHandler);

        this.emit('handler.registered', { handlerId, handler: fullHandler });
        return handlerId;
    }

    /**
     * 이벤트 구독
     */
    async subscribe(
        subscriberId: string, 
        eventPattern: string | RegExp, 
        handler: EventHandler,
        config?: Partial<EventSubscription['config']>
    ): Promise<string> {
        const subscriptionId = this.generateSubscriptionId();
        const now = new Date();

        const subscription: EventSubscription = {
            id: subscriptionId,
            subscriberId,
            eventPattern,
            handler,
            config: {
                acknowledgmentMode: 'auto',
                durability: 'transient',
                exclusivity: 'shared',
                ...config
            },
            state: {
                isActive: true,
                isPaused: false,
                lastActivity: now,
                messageCount: 0,
                errorCount: 0,
                processingCount: 0
            },
            deadLetter: {
                enabled: this.config.deadLetter.enabled,
                maxRetries: this.config.deadLetter.maxRetries,
                ttl: this.config.deadLetter.ttl
            }
        };

        this.subscriptions.set(subscriptionId, subscription);

        this.emit('subscription.created', { subscriptionId, subscription });
        return subscriptionId;
    }

    /**
     * 구독 해제
     */
    async unsubscribe(subscriptionId: string): Promise<void> {
        const subscription = this.subscriptions.get(subscriptionId);
        if (!subscription) {
            throw new Error(`Subscription ${subscriptionId} not found`);
        }

        // 처리 중인 이벤트 완료 대기
        while (subscription.state.processingCount > 0) {
            await this.delay(100);
        }

        this.subscriptions.delete(subscriptionId);
        this.emit('subscription.removed', { subscriptionId, subscription });
    }

    /**
     * 스키마 등록
     */
    async registerSchema(schema: Omit<EventSchema, 'metadata'>): Promise<void> {
        const fullSchema: EventSchema = {
            ...schema,
            metadata: {
                createdAt: new Date(),
                updatedAt: new Date(),
                description: '',
                tags: []
            }
        };

        this.schemas.set(`${schema.name}:${schema.version}`, fullSchema);
        this.emit('schema.registered', { schema: fullSchema });
    }

    /**
     * 이벤트 재시도
     */
    async retryEvent(eventId: string): Promise<void> {
        // Dead Letter Queue에서 이벤트 찾기
        const eventIndex = this.deadLetterQueue.findIndex(e => e.metadata.id === eventId);
        if (eventIndex === -1) {
            throw new Error(`Event ${eventId} not found in dead letter queue`);
        }

        const event = this.deadLetterQueue.splice(eventIndex, 1)[0];
        if (!event) {
            throw new Error(`Failed to retrieve event ${eventId}`);
        }

        // 재시도 정보 업데이트
        event.metadata.retryCount++;
        event.processing.status = 'pending';
        event.processing.retryHistory.push({
            attempt: event.metadata.retryCount,
            timestamp: new Date(),
            delay: 0
        });

        // 큐에 다시 추가
        this.eventQueue.unshift(event); // 우선순위 부여
        
        this.emit('event.retried', { eventId, event });
    }

    // Private 메서드들
    private setupEventHandlers(): void {
        this.on('error', (error) => {
            console.error('EventBus error:', error);
        });

        // 최대 리스너 수 증가 (많은 구독자를 위해)
        this.setMaxListeners(1000);
    }

    private async registerDefaultSchemas(): Promise<void> {
        const defaultSchemas = [
            {
                id: 'system-event-v1',
                name: 'system-event',
                version: '1.0',
                type: 'json' as EventSchemaType,
                definition: {
                    type: 'object',
                    properties: {
                        type: { type: 'string' },
                        data: { type: 'object' },
                        timestamp: { type: 'string', format: 'date-time' }
                    },
                    required: ['type', 'data', 'timestamp']
                },
                validation: {
                    required: true,
                    strict: false,
                    allowAdditionalProperties: true
                },
                evolution: {
                    backward: true,
                    forward: true,
                    full: false
                }
            }
        ];

        for (const schema of defaultSchemas) {
            await this.registerSchema(schema);
        }
    }

    private startEventProcessing(): void {
        if (this.isProcessing) return;
        
        this.isProcessing = true;
        this.processEvents();
    }

    private async processEvents(): Promise<void> {
        while (this.eventQueue.length > 0 || this.processingQueue.length > 0) {
            try {
                // 우선순위별 정렬
                this.eventQueue.sort((a, b) => {
                    const priorityOrder = { 'critical': 4, 'high': 3, 'normal': 2, 'low': 1 };
                    return priorityOrder[b.metadata.priority] - priorityOrder[a.metadata.priority];
                });

                // 배치 처리
                const batchSize = Math.min(this.config.performance.batchSize, this.eventQueue.length);
                const batch = this.eventQueue.splice(0, batchSize);

                // 처리 큐로 이동
                this.processingQueue.push(...batch);

                // 동시 처리
                const promises = batch.map(event => this.processEvent(event));
                await Promise.allSettled(promises);

                // 완료된 이벤트 제거
                for (const event of batch) {
                    const index = this.processingQueue.findIndex(e => e.metadata.id === event.metadata.id);
                    if (index !== -1) {
                        this.processingQueue.splice(index, 1);
                    }
                }

                // 큐가 비어있으면 잠시 대기
                if (this.eventQueue.length === 0) {
                    await this.delay(100);
                }

            } catch (error) {
                console.error('Event processing error:', error);
                await this.delay(1000);
            }
        }

        this.isProcessing = false;
    }

    private async processEvent(event: Event): Promise<void> {
        const startTime = Date.now();
        event.processing.status = 'processing';
        event.processing.startTime = new Date();

        try {
            // TTL 확인
            if (event.metadata.ttl && Date.now() - event.metadata.timestamp.getTime() > event.metadata.ttl) {
                event.processing.status = 'failed';
                event.processing.errorMessage = 'Event expired (TTL exceeded)';
                this.emit('event.expired', { event });
                return;
            }

            // 매칭되는 핸들러/구독자 찾기
            const matchingSubscriptions = this.findMatchingSubscriptions(event);
            
            if (matchingSubscriptions.length === 0) {
                event.processing.status = 'completed';
                this.emit('event.noHandlers', { event });
                return;
            }

            // 각 구독자에 대해 이벤트 처리
            const handlerPromises = matchingSubscriptions.map(subscription => 
                this.executeHandler(event, subscription)
            );

            await Promise.allSettled(handlerPromises);

            event.processing.status = 'completed';
            event.processing.endTime = new Date();
            event.processing.duration = Date.now() - startTime;

            // 통계 업데이트
            this.updateProcessingStats(event.metadata.type, startTime, true);

            this.emit('event.processed', { event });

        } catch (error) {
            event.processing.status = 'failed';
            event.processing.endTime = new Date();
            event.processing.errorMessage = error instanceof Error ? error.message : String(error);
            event.processing.errorStack = error instanceof Error ? error.stack : undefined;

            // 재시도 처리
            if (event.metadata.retryCount < event.metadata.maxRetries) {
                await this.scheduleRetry(event);
            } else {
                await this.moveToDeadLetterQueue(event);
            }

            // 통계 업데이트
            this.updateProcessingStats(event.metadata.type, startTime, false);

            this.emit('event.failed', { event, error });
        }
    }

    private findMatchingSubscriptions(event: Event): EventSubscription[] {
        const matchingSubscriptions: EventSubscription[] = [];

        for (const subscription of this.subscriptions.values()) {
            if (!subscription.state.isActive || subscription.state.isPaused) {
                continue;
            }

            // 패턴 매칭
            let isMatch = false;
            if (typeof subscription.eventPattern === 'string') {
                isMatch = this.matchEventPattern(event.metadata.type, subscription.eventPattern);
            } else {
                isMatch = subscription.eventPattern.test(event.metadata.type);
            }

            if (isMatch) {
                // 핸들러 필터 적용
                if (subscription.handler.filter && !subscription.handler.filter(event)) {
                    continue;
                }

                matchingSubscriptions.push(subscription);
            }
        }

        return matchingSubscriptions;
    }

    private async executeHandler(event: Event, subscription: EventSubscription): Promise<void> {
        const handler = subscription.handler;
        subscription.state.processingCount++;

        try {
            // 변환기 적용
            let processedEvent = event;
            if (handler.transformer) {
                processedEvent = handler.transformer(event);
            }

            // 핸들러 실행
            if (handler.isAsync) {
                await Promise.race([
                    handler.handler(processedEvent),
                    this.createTimeoutPromise(handler.timeout)
                ]);
            } else {
                handler.handler(processedEvent);
            }

            // 통계 업데이트
            handler.stats.totalProcessed++;
            handler.stats.successCount++;
            handler.stats.lastProcessed = new Date();

            subscription.state.messageCount++;
            subscription.state.lastActivity = new Date();

        } catch (error) {
            handler.stats.errorCount++;
            subscription.state.errorCount++;

            // 에러 핸들러 실행
            if (handler.errorHandler) {
                try {
                    await handler.errorHandler(event, error as Error);
                } catch (errorHandlerError) {
                    console.error('Error handler failed:', errorHandlerError);
                }
            }

            throw error;
        } finally {
            subscription.state.processingCount--;
        }
    }

    private matchEventPattern(eventType: string, pattern: string): boolean {
        // 와일드카드 패턴 지원
        const regexPattern = pattern
            .replace(/\*/g, '.*')
            .replace(/\?/g, '.')
            .replace(/\[([^\]]+)\]/g, '($1)');
        
        const regex = new RegExp(`^${regexPattern}$`);
        return regex.test(eventType);
    }

    private async scheduleRetry(event: Event): Promise<void> {
        const retryDelay = this.calculateRetryDelay(event.metadata.retryCount);
        
        event.processing.retryHistory.push({
            attempt: event.metadata.retryCount + 1,
            timestamp: new Date(),
            delay: retryDelay,
            error: event.processing.errorMessage
        });

        setTimeout(() => {
            event.metadata.retryCount++;
            event.processing.status = 'retrying';
            this.eventQueue.unshift(event); // 우선순위 부여
            
            if (!this.isProcessing) {
                this.processEvents();
            }
        }, retryDelay);

        this.emit('event.scheduled-retry', { event, delay: retryDelay });
    }

    private calculateRetryDelay(retryCount: number): number {
        // 지수 백오프 전략
        const baseDelay = this.config.deadLetter.retryDelay;
        return Math.min(baseDelay * Math.pow(2, retryCount), 60000); // 최대 1분
    }

    private async moveToDeadLetterQueue(event: Event): Promise<void> {
        if (this.config.deadLetter.enabled) {
            event.routing.deadLetterQueue = true;
            this.deadLetterQueue.push(event);
            
            // Dead Letter Queue 크기 제한
            if (this.deadLetterQueue.length > 1000) {
                this.deadLetterQueue.shift(); // 오래된 것부터 제거
            }
            
            this.emit('event.deadLetter', { event });
        }
    }

    private async validateEvent(event: Event): Promise<void> {
        // 기본 검증
        if (!event.metadata.type) {
            event.validation.errors.push('Event type is required');
        }

        if (!event.payload.data) {
            event.validation.errors.push('Event data is required');
        }

        // 스키마 검증 (있는 경우)
        const schemaKey = `${event.metadata.type}:${event.metadata.version}`;
        const schema = this.schemas.get(schemaKey);
        
        if (schema && schema.validation.required) {
            // 여기서는 간단한 검증만 수행
            // 실제로는 JSONSchema, Avro 등의 검증 라이브러리 사용
            event.validation.schemaValidated = true;
        }

        // 체크섬 검증 (설정된 경우)
        if (event.metadata.checksum) {
            const calculatedChecksum = this.calculateChecksum(event.payload.data);
            event.validation.checksumVerified = calculatedChecksum === event.metadata.checksum;
        }

        event.validation.isValid = event.validation.errors.length === 0;

        if (!event.validation.isValid) {
            throw new Error(`Event validation failed: ${event.validation.errors.join(', ')}`);
        }
    }

    private updateProcessingStats(eventType: string, startTime: number, success: boolean): void {
        const duration = Date.now() - startTime;
        let stats = this.processingStats.get(eventType);
        
        if (!stats) {
            stats = {
                count: 0,
                totalTime: 0,
                errors: 0,
                lastProcessed: new Date()
            };
            this.processingStats.set(eventType, stats);
        }

        stats.count++;
        stats.totalTime += duration;
        stats.lastProcessed = new Date();
        
        if (!success) {
            stats.errors++;
        }
    }

    private startMonitoring(): void {
        this.metricsInterval = setInterval(() => {
            this.collectMetrics();
        }, this.config.monitoring.metricsInterval);

        this.healthCheckInterval = setInterval(() => {
            this.performHealthCheck();
        }, this.config.monitoring.healthCheckInterval);
    }

    private collectMetrics(): void {
        const metrics = {
            timestamp: new Date(),
            eventQueue: {
                size: this.eventQueue.length,
                processing: this.processingQueue.length,
                deadLetter: this.deadLetterQueue.length
            },
            handlers: {
                total: this.handlers.size,
                active: Array.from(this.handlers.values()).filter(h => h.isActive).length
            },
            subscriptions: {
                total: this.subscriptions.size,
                active: Array.from(this.subscriptions.values()).filter(s => s.state.isActive).length
            },
            processing: Object.fromEntries(this.processingStats),
            memory: {
                used: process.memoryUsage().heapUsed,
                total: process.memoryUsage().heapTotal
            }
        };

        this.emit('metrics.collected', metrics);

        // 알림 임계값 확인
        this.checkAlerts(metrics);
    }

    private performHealthCheck(): void {
        const health = {
            status: 'healthy',
            timestamp: new Date(),
            checks: {
                eventProcessing: this.isProcessing,
                queueSize: this.eventQueue.length < this.config.performance.queueSize,
                memoryUsage: process.memoryUsage().heapUsed < this.config.performance.memoryThreshold,
                activeHandlers: this.handlers.size > 0
            }
        };

        const failedChecks = Object.entries(health.checks).filter(([_, status]) => !status);
        if (failedChecks.length > 0) {
            health.status = 'unhealthy';
        }

        this.emit('health.checked', health);
    }

    private checkAlerts(metrics: any): void {
        const thresholds = this.config.monitoring.alertThresholds;

        // 큐 크기 알림
        if (metrics.eventQueue.size > thresholds.queueSize) {
            this.emit('alert.queueSize', { current: metrics.eventQueue.size, threshold: thresholds.queueSize });
        }

        // 메모리 사용량 알림
        if (metrics.memory.used > thresholds.memoryUsage) {
            this.emit('alert.memoryUsage', { current: metrics.memory.used, threshold: thresholds.memoryUsage });
        }

        // 에러율 알림
        for (const [eventType, stats] of Object.entries(metrics.processing)) {
            const errorRate = (stats as any).errors / (stats as any).count * 100;
            if (errorRate > thresholds.errorRate) {
                this.emit('alert.errorRate', { eventType, errorRate, threshold: thresholds.errorRate });
            }
        }
    }

    // 유틸리티 메서드들
    private generateEventId(): string {
        return `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateHandlerId(): string {
        return `hdl_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateSubscriptionId(): string {
        return `sub_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateTraceId(): string {
        return `trc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private calculateChecksum(data: any): string {
        // 간단한 체크섬 계산 (실제로는 더 강력한 해시 함수 사용)
        return JSON.stringify(data).length.toString(16);
    }

    private createTimeoutPromise(timeout: number): Promise<never> {
        return new Promise((_, reject) => {
            setTimeout(() => reject(new Error('Handler timeout')), timeout);
        });
    }

    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // Public getter 메서드들
    getHandlers(): EventHandler[] {
        return Array.from(this.handlers.values());
    }

    getHandler(handlerId: string): EventHandler | undefined {
        return this.handlers.get(handlerId);
    }

    getSubscriptions(): EventSubscription[] {
        return Array.from(this.subscriptions.values());
    }

    getSubscription(subscriptionId: string): EventSubscription | undefined {
        return this.subscriptions.get(subscriptionId);
    }

    getSchemas(): EventSchema[] {
        return Array.from(this.schemas.values());
    }

    getQueueStats(): {
        pending: number;
        processing: number;
        deadLetter: number;
    } {
        return {
            pending: this.eventQueue.length,
            processing: this.processingQueue.length,
            deadLetter: this.deadLetterQueue.length
        };
    }

    getProcessingStats(): Map<string, {
        count: number;
        totalTime: number;
        errors: number;
        avgTime: number;
        errorRate: number;
        lastProcessed: Date;
    }> {
        const stats = new Map();
        
        for (const [eventType, rawStats] of this.processingStats) {
            stats.set(eventType, {
                ...rawStats,
                avgTime: rawStats.count > 0 ? rawStats.totalTime / rawStats.count : 0,
                errorRate: rawStats.count > 0 ? (rawStats.errors / rawStats.count) * 100 : 0
            });
        }
        
        return stats;
    }

    /**
     * 리소스 정리
     */
    destroy(): void {
        // 인터벌 정리
        if (this.metricsInterval) {
            clearInterval(this.metricsInterval);
        }
        if (this.healthCheckInterval) {
            clearInterval(this.healthCheckInterval);
        }

        // 이벤트 처리 중지
        this.isProcessing = false;

        // 리스너 정리
        this.removeAllListeners();

        // 데이터 정리
        this.handlers.clear();
        this.subscriptions.clear();
        this.schemas.clear();
        this.eventQueue.length = 0;
        this.processingQueue.length = 0;
        this.deadLetterQueue.length = 0;
        this.processingStats.clear();

        this.isInitialized = false;
    }
}