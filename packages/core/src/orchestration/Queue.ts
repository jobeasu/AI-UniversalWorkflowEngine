/**
 * Queue.ts
 * 메시지 큐 시스템
 * 비동기 작업, 이벤트 처리, 메시지 라우팅 관리
 */

export type QueueType = 'fifo' | 'lifo' | 'priority' | 'delayed' | 'topic' | 'broadcast';
export type MessageStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'expired' | 'dead_letter';
export type MessagePriority = 'low' | 'normal' | 'high' | 'critical';
export type DeliveryMode = 'at_most_once' | 'at_least_once' | 'exactly_once';
export type RoutingStrategy = 'round_robin' | 'random' | 'hash' | 'broadcast' | 'topic_match';

export interface QueueMessage {
    /** 메시지 정보 */
    id: string;
    queueName: string;
    
    /** 페이로드 */
    payload: any;
    headers: { [key: string]: string };
    
    /** 메타데이터 */
    type: string;
    topic?: string;
    routingKey?: string;
    
    /** 우선순위 및 지연 */
    priority: MessagePriority;
    delayUntil?: number; // 지연 배송 시간
    
    /** 배송 설정 */
    deliveryMode: DeliveryMode;
    ttl?: number; // Time to Live (밀리초)
    maxRetries: number;
    retryCount: number;
    retryDelay: number; // 재시도 간격 (밀리초)
    
    /** 상태 정보 */
    status: MessageStatus;
    createdAt: number;
    scheduledAt?: number;
    deliveredAt?: number;
    completedAt?: number;
    
    /** 추적 정보 */
    correlationId?: string;
    replyTo?: string;
    traceId?: string;
    
    /** 오류 정보 */
    errorMessage?: string;
    errorCount: number;
    lastError?: {
        message: string;
        timestamp: number;
        processorId: string;
    };
}

export interface QueueConfiguration {
    /** 큐 정보 */
    name: string;
    type: QueueType;
    description?: string;
    
    /** 용량 설정 */
    maxSize?: number; // 최대 메시지 수
    maxSizeBytes?: number; // 최대 크기 (바이트)
    
    /** 배송 설정 */
    defaultDeliveryMode: DeliveryMode;
    defaultTTL?: number;
    defaultRetryCount: number;
    defaultRetryDelay: number;
    
    /** 지연 설정 */
    allowDelayed: boolean;
    maxDelay?: number; // 최대 지연 시간
    
    /** Dead Letter Queue */
    deadLetterQueue?: {
        enabled: boolean;
        queueName: string;
        maxRetries: number;
        ttl: number;
    };
    
    /** 우선순위 설정 */
    supportsPriority: boolean;
    priorityLevels?: number; // 우선순위 레벨 수
    
    /** 지속성 */
    persistent: boolean;
    durableMessages: boolean;
    
    /** 라우팅 */
    routingStrategy: RoutingStrategy;
    topicPatterns?: string[]; // 토픽 패턴들
    
    /** 성능 설정 */
    batchSize?: number;
    prefetchCount?: number;
    acknowledgmentTimeout: number; // ACK 타임아웃
    
    /** 메타데이터 */
    createdAt: number;
    updatedAt: number;
    tags: string[];
}

export interface QueueConsumer {
    /** 컨슈머 정보 */
    id: string;
    name: string;
    queueName: string;
    
    /** 처리 설정 */
    handler: (message: QueueMessage) => Promise<void>;
    concurrency: number; // 동시 처리 수
    prefetchCount: number;
    
    /** 필터링 */
    messageFilter?: (message: QueueMessage) => boolean;
    topicSubscriptions?: string[];
    
    /** 상태 */
    active: boolean;
    paused: boolean;
    lastHeartbeat: number;
    
    /** 통계 */
    processedCount: number;
    errorCount: number;
    averageProcessingTime: number;
    
    /** 메타데이터 */
    createdAt: number;
    metadata: { [key: string]: any };
}

export interface QueueStatistics {
    /** 큐 통계 */
    queueName: string;
    totalMessages: number;
    pendingMessages: number;
    processingMessages: number;
    completedMessages: number;
    failedMessages: number;
    deadLetterMessages: number;
    
    /** 성능 통계 */
    messagesPerSecond: number;
    averageProcessingTime: number;
    averageWaitTime: number;
    
    /** 크기 통계 */
    totalSizeBytes: number;
    averageMessageSize: number;
    
    /** 컨슈머 통계 */
    activeConsumers: number;
    totalConsumers: number;
    
    /** 시간별 통계 */
    last24Hours: {
        processed: number;
        failed: number;
        averageLatency: number;
    };
    
    /** 기타 */
    oldestMessage?: number;
    newestMessage?: number;
    lastActivity: number;
}

export class WorkflowQueue {
    private queues = new Map<string, QueueConfiguration>();
    private messages = new Map<string, Map<string, QueueMessage>>(); // queueName -> messages
    private consumers = new Map<string, QueueConsumer>();
    private consumersByQueue = new Map<string, Set<string>>(); // queueName -> consumerIds
    
    private processingMessages = new Map<string, QueueMessage>();
    private delayedMessages = new Map<string, QueueMessage>();
    private deadLetterMessages = new Map<string, QueueMessage>();
    
    private timers = new Map<string, NodeJS.Timeout>();
    private intervalHandlers = new Map<string, NodeJS.Timer>();
    
    private statistics = new Map<string, QueueStatistics>();

    constructor(
        private config: {
            maxQueues: number;
            maxConsumersPerQueue: number;
            defaultMessageTTL: number;
            cleanupInterval: number;
            statisticsInterval: number;
            heartbeatInterval: number;
            logLevel: 'debug' | 'info' | 'warn' | 'error';
        }
    ) {
        this.startBackgroundTasks();
    }

    /**
     * 큐 관리
     */
    async createQueue(config: Omit<QueueConfiguration, 'createdAt' | 'updatedAt'>): Promise<boolean> {
        if (this.queues.has(config.name)) {
            throw new QueueError(`Queue already exists: ${config.name}`);
        }
        
        if (this.queues.size >= this.config.maxQueues) {
            throw new QueueError('Maximum queues limit reached');
        }
        
        const queueConfig: QueueConfiguration = {
            ...config,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        
        this.queues.set(config.name, queueConfig);
        this.messages.set(config.name, new Map());
        this.consumersByQueue.set(config.name, new Set());
        
        // 통계 초기화
        this.statistics.set(config.name, {
            queueName: config.name,
            totalMessages: 0,
            pendingMessages: 0,
            processingMessages: 0,
            completedMessages: 0,
            failedMessages: 0,
            deadLetterMessages: 0,
            messagesPerSecond: 0,
            averageProcessingTime: 0,
            averageWaitTime: 0,
            totalSizeBytes: 0,
            averageMessageSize: 0,
            activeConsumers: 0,
            totalConsumers: 0,
            last24Hours: {
                processed: 0,
                failed: 0,
                averageLatency: 0
            },
            lastActivity: Date.now()
        });
        
        // Dead Letter Queue 생성 (필요시)
        if (queueConfig.deadLetterQueue?.enabled && queueConfig.deadLetterQueue.queueName) {
            const dlqName = queueConfig.deadLetterQueue.queueName;
            if (!this.queues.has(dlqName)) {
                await this.createQueue({
                    name: dlqName,
                    type: 'fifo',
                    description: `Dead Letter Queue for ${config.name}`,
                    defaultDeliveryMode: 'at_least_once',
                    defaultRetryCount: 0,
                    defaultRetryDelay: 0,
                    allowDelayed: false,
                    supportsPriority: false,
                    persistent: true,
                    durableMessages: true,
                    routingStrategy: 'round_robin',
                    acknowledgmentTimeout: 30000,
                    tags: ['dead-letter-queue']
                });
            }
        }
        
        this.log('info', `큐 생성됨: ${config.name} (${config.type})`);
        
        return true;
    }

    async deleteQueue(queueName: string, force: boolean = false): Promise<boolean> {
        const queue = this.queues.get(queueName);
        if (!queue) {
            return false;
        }
        
        const queueMessages = this.messages.get(queueName);
        const hasMessages = queueMessages && queueMessages.size > 0;
        
        // 메시지가 있는 경우 force 옵션 확인
        if (hasMessages && !force) {
            throw new QueueError(`Queue has ${queueMessages!.size} messages. Use force=true to delete anyway.`);
        }
        
        // 활성 컨슈머 정리
        const consumerIds = this.consumersByQueue.get(queueName) || new Set();
        for (const consumerId of consumerIds) {
            await this.unregisterConsumer(consumerId);
        }
        
        // 데이터 정리
        this.queues.delete(queueName);
        this.messages.delete(queueName);
        this.consumersByQueue.delete(queueName);
        this.statistics.delete(queueName);
        
        // 타이머 정리
        const timer = this.timers.get(queueName);
        if (timer) {
            clearTimeout(timer);
            this.timers.delete(queueName);
        }
        
        this.log('info', `큐 삭제됨: ${queueName}`);
        
        return true;
    }

    getQueue(queueName: string): QueueConfiguration | null {
        return this.queues.get(queueName) || null;
    }

    listQueues(filter?: {
        type?: QueueType;
        tags?: string[];
        pattern?: string;
    }): QueueConfiguration[] {
        let queues = Array.from(this.queues.values());
        
        if (filter) {
            if (filter.type) {
                queues = queues.filter(q => q.type === filter.type);
            }
            
            if (filter.tags) {
                queues = queues.filter(q => 
                    filter.tags!.some(tag => q.tags.includes(tag))
                );
            }
            
            if (filter.pattern) {
                const regex = new RegExp(filter.pattern, 'i');
                queues = queues.filter(q => regex.test(q.name));
            }
        }
        
        return queues.sort((a, b) => a.name.localeCompare(b.name));
    }

    /**
     * 메시지 발송
     */
    async sendMessage(queueName: string, message: {
        payload: any;
        headers?: { [key: string]: string };
        type?: string;
        topic?: string;
        routingKey?: string;
        priority?: MessagePriority;
        delayUntil?: number;
        deliveryMode?: DeliveryMode;
        ttl?: number;
        maxRetries?: number;
        retryDelay?: number;
        correlationId?: string;
        replyTo?: string;
        traceId?: string;
    }): Promise<string> {
        const queue = this.queues.get(queueName);
        if (!queue) {
            throw new QueueError(`Queue not found: ${queueName}`);
        }
        
        // 큐 용량 확인
        const queueMessages = this.messages.get(queueName)!;
        if (queue.maxSize && queueMessages.size >= queue.maxSize) {
            throw new QueueError(`Queue is full: ${queueName}`);
        }
        
        const messageId = this.generateMessageId();
        const now = Date.now();
        
        const queueMessage: QueueMessage = {
            id: messageId,
            queueName,
            payload: message.payload,
            headers: message.headers || {},
            type: message.type || 'default',
            topic: message.topic,
            routingKey: message.routingKey,
            priority: message.priority || 'normal',
            delayUntil: message.delayUntil,
            deliveryMode: message.deliveryMode || queue.defaultDeliveryMode,
            ttl: message.ttl || queue.defaultTTL,
            maxRetries: message.maxRetries || queue.defaultRetryCount,
            retryCount: 0,
            retryDelay: message.retryDelay || queue.defaultRetryDelay,
            status: 'pending',
            createdAt: now,
            correlationId: message.correlationId,
            replyTo: message.replyTo,
            traceId: message.traceId,
            errorCount: 0
        };
        
        // 지연 메시지 처리
        if (queueMessage.delayUntil && queueMessage.delayUntil > now) {
            if (!queue.allowDelayed) {
                throw new QueueError(`Delayed messages not supported: ${queueName}`);
            }
            
            queueMessage.scheduledAt = queueMessage.delayUntil;
            this.delayedMessages.set(messageId, queueMessage);
            
            // 지연 타이머 설정
            const delay = queueMessage.delayUntil - now;
            this.timers.set(messageId, setTimeout(() => {
                this.moveDelayedMessageToQueue(messageId);
            }, delay));
            
            this.log('debug', `지연 메시지 예약됨: ${messageId} (${delay}ms 지연)`);
        } else {
            // 즉시 큐에 추가
            queueMessages.set(messageId, queueMessage);
            
            // 통계 업데이트
            this.updateStatistics(queueName, 'message_added', queueMessage);
            
            // 컨슈머에게 알림
            this.notifyConsumers(queueName);
        }
        
        this.log('debug', `메시지 전송됨: ${messageId} -> ${queueName}`);
        
        return messageId;
    }

    async sendBatch(queueName: string, messages: Array<Parameters<typeof this.sendMessage>[1]>): Promise<string[]> {
        const messageIds: string[] = [];
        
        for (const message of messages) {
            const messageId = await this.sendMessage(queueName, message);
            messageIds.push(messageId);
        }
        
        return messageIds;
    }

    /**
     * 컨슈머 관리
     */
    async registerConsumer(consumer: Omit<QueueConsumer, 'id' | 'createdAt' | 'lastHeartbeat' | 'processedCount' | 'errorCount' | 'averageProcessingTime'>): Promise<string> {
        const queue = this.queues.get(consumer.queueName);
        if (!queue) {
            throw new QueueError(`Queue not found: ${consumer.queueName}`);
        }
        
        const consumerId = this.generateConsumerId();
        const now = Date.now();
        
        const queueConsumer: QueueConsumer = {
            id: consumerId,
            name: consumer.name,
            queueName: consumer.queueName,
            handler: consumer.handler,
            concurrency: consumer.concurrency,
            prefetchCount: consumer.prefetchCount,
            messageFilter: consumer.messageFilter,
            topicSubscriptions: consumer.topicSubscriptions,
            active: consumer.active,
            paused: consumer.paused,
            lastHeartbeat: now,
            processedCount: 0,
            errorCount: 0,
            averageProcessingTime: 0,
            createdAt: now,
            metadata: consumer.metadata || {}
        };
        
        this.consumers.set(consumerId, queueConsumer);
        
        const queueConsumers = this.consumersByQueue.get(consumer.queueName)!;
        queueConsumers.add(consumerId);
        
        // 즉시 메시지 처리 시작
        if (queueConsumer.active && !queueConsumer.paused) {
            this.startMessageProcessing(consumerId);
        }
        
        this.log('info', `컨슈머 등록됨: ${consumer.name} (${consumerId}) -> ${consumer.queueName}`);
        
        return consumerId;
    }

    async unregisterConsumer(consumerId: string): Promise<boolean> {
        const consumer = this.consumers.get(consumerId);
        if (!consumer) {
            return false;
        }
        
        // 활성 상태 비활성화
        consumer.active = false;
        
        // 처리 중인 메시지들 다시 큐에 넣기
        for (const [messageId, message] of this.processingMessages.entries()) {
            if (message.queueName === consumer.queueName) {
                await this.requeueMessage(messageId, 'Consumer unregistered');
            }
        }
        
        // 컨슈머 제거
        this.consumers.delete(consumerId);
        
        const queueConsumers = this.consumersByQueue.get(consumer.queueName);
        if (queueConsumers) {
            queueConsumers.delete(consumerId);
        }
        
        this.log('info', `컨슈머 등록 해제됨: ${consumer.name} (${consumerId})`);
        
        return true;
    }

    getConsumer(consumerId: string): QueueConsumer | null {
        return this.consumers.get(consumerId) || null;
    }

    listConsumers(queueName?: string): QueueConsumer[] {
        let consumers = Array.from(this.consumers.values());
        
        if (queueName) {
            consumers = consumers.filter(c => c.queueName === queueName);
        }
        
        return consumers.sort((a, b) => a.name.localeCompare(b.name));
    }

    /**
     * 메시지 처리
     */
    private async startMessageProcessing(consumerId: string): Promise<void> {
        const consumer = this.consumers.get(consumerId);
        if (!consumer || !consumer.active || consumer.paused) {
            return;
        }
        
        const queue = this.queues.get(consumer.queueName);
        if (!queue) {
            return;
        }
        
        // 동시 처리 수만큼 메시지 처리 시작
        const promises: Promise<void>[] = [];
        for (let i = 0; i < consumer.concurrency; i++) {
            promises.push(this.processMessagesForConsumer(consumerId));
        }
        
        await Promise.all(promises);
    }

    private async processMessagesForConsumer(consumerId: string): Promise<void> {
        const consumer = this.consumers.get(consumerId);
        if (!consumer) {
            return;
        }
        
        while (consumer.active && !consumer.paused) {
            try {
                const message = await this.getNextMessage(consumer);
                if (!message) {
                    // 메시지가 없으면 잠시 대기
                    await new Promise(resolve => setTimeout(resolve, 100));
                    continue;
                }
                
                // 메시지 처리
                await this.processMessage(message, consumer);
                
            } catch (error) {
                this.log('error', `메시지 처리 오류 (${consumerId}): ${error.message}`);
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }
    }

    private async getNextMessage(consumer: QueueConsumer): Promise<QueueMessage | null> {
        const queue = this.queues.get(consumer.queueName);
        if (!queue) {
            return null;
        }
        
        const queueMessages = this.messages.get(consumer.queueName);
        if (!queueMessages || queueMessages.size === 0) {
            return null;
        }
        
        // 큐 타입에 따른 메시지 선택
        let selectedMessage: QueueMessage | null = null;
        
        switch (queue.type) {
            case 'fifo':
                selectedMessage = this.getOldestMessage(queueMessages);
                break;
                
            case 'lifo':
                selectedMessage = this.getNewestMessage(queueMessages);
                break;
                
            case 'priority':
                selectedMessage = this.getHighestPriorityMessage(queueMessages);
                break;
                
            case 'topic':
                selectedMessage = this.getTopicMatchMessage(queueMessages, consumer);
                break;
                
            default:
                selectedMessage = this.getOldestMessage(queueMessages);
                break;
        }
        
        if (selectedMessage) {
            // 메시지 필터링
            if (consumer.messageFilter && !consumer.messageFilter(selectedMessage)) {
                return null;
            }
            
            // TTL 확인
            if (this.isMessageExpired(selectedMessage)) {
                await this.handleExpiredMessage(selectedMessage);
                return null;
            }
            
            // 큐에서 제거하고 처리 중 목록에 추가
            queueMessages.delete(selectedMessage.id);
            selectedMessage.status = 'processing';
            selectedMessage.deliveredAt = Date.now();
            this.processingMessages.set(selectedMessage.id, selectedMessage);
            
            return selectedMessage;
        }
        
        return null;
    }

    private async processMessage(message: QueueMessage, consumer: QueueConsumer): Promise<void> {
        const startTime = Date.now();
        
        try {
            this.log('debug', `메시지 처리 시작: ${message.id} (${consumer.name})`);
            
            // 핸들러 실행
            await consumer.handler(message);
            
            // 성공 처리
            message.status = 'completed';
            message.completedAt = Date.now();
            
            // 처리 중 목록에서 제거
            this.processingMessages.delete(message.id);
            
            // 컨슈머 통계 업데이트
            consumer.processedCount++;
            const processingTime = Date.now() - startTime;
            consumer.averageProcessingTime = 
                (consumer.averageProcessingTime * (consumer.processedCount - 1) + processingTime) / 
                consumer.processedCount;
            
            // 큐 통계 업데이트
            this.updateStatistics(message.queueName, 'message_completed', message, processingTime);
            
            this.log('debug', `메시지 처리 완료: ${message.id} (${processingTime}ms)`);
            
        } catch (error) {
            this.log('error', `메시지 처리 실패: ${message.id} - ${error.message}`);
            
            // 실패 처리
            message.errorCount++;
            message.lastError = {
                message: error.message,
                timestamp: Date.now(),
                processorId: consumer.id
            };
            
            // 재시도 또는 Dead Letter Queue 처리
            if (message.retryCount < message.maxRetries) {
                await this.scheduleRetry(message);
            } else {
                await this.moveToDeadLetterQueue(message);
            }
            
            // 컨슈머 통계 업데이트
            consumer.errorCount++;
            
            // 큐 통계 업데이트
            this.updateStatistics(message.queueName, 'message_failed', message);
        } finally {
            // 하트비트 업데이트
            consumer.lastHeartbeat = Date.now();
        }
    }

    private async scheduleRetry(message: QueueMessage): Promise<void> {
        message.retryCount++;
        message.status = 'pending';
        message.deliveredAt = undefined;
        
        // 재시도 지연
        const retryDelay = this.calculateRetryDelay(message);
        
        this.processingMessages.delete(message.id);
        
        if (retryDelay > 0) {
            // 지연된 재시도
            message.delayUntil = Date.now() + retryDelay;
            this.delayedMessages.set(message.id, message);
            
            this.timers.set(message.id, setTimeout(() => {
                this.moveDelayedMessageToQueue(message.id);
            }, retryDelay));
            
            this.log('debug', `메시지 재시도 예약됨: ${message.id} (${retryDelay}ms 후)`);
        } else {
            // 즉시 재시도
            const queueMessages = this.messages.get(message.queueName)!;
            queueMessages.set(message.id, message);
            
            this.log('debug', `메시지 즉시 재시도: ${message.id}`);
        }
    }

    private async moveToDeadLetterQueue(message: QueueMessage): Promise<void> {
        const queue = this.queues.get(message.queueName);
        if (!queue || !queue.deadLetterQueue?.enabled) {
            // Dead Letter Queue가 없으면 그냥 제거
            this.processingMessages.delete(message.id);
            message.status = 'failed';
            this.updateStatistics(message.queueName, 'message_failed_final', message);
            return;
        }
        
        message.status = 'dead_letter';
        this.processingMessages.delete(message.id);
        
        // Dead Letter Queue로 이동
        const dlqName = queue.deadLetterQueue.queueName;
        await this.sendMessage(dlqName, {
            payload: message.payload,
            headers: {
                ...message.headers,
                'x-original-queue': message.queueName,
                'x-death-reason': 'max-retries-exceeded',
                'x-death-count': message.retryCount.toString()
            },
            type: message.type,
            correlationId: message.correlationId,
            traceId: message.traceId
        });
        
        this.deadLetterMessages.set(message.id, message);
        this.updateStatistics(message.queueName, 'message_dead_letter', message);
        
        this.log('info', `메시지가 Dead Letter Queue로 이동됨: ${message.id} -> ${dlqName}`);
    }

    /**
     * 메시지 조회 및 관리
     */
    getMessage(messageId: string): QueueMessage | null {
        // 모든 큐에서 메시지 검색
        for (const queueMessages of this.messages.values()) {
            const message = queueMessages.get(messageId);
            if (message) {
                return message;
            }
        }
        
        // 처리 중, 지연, Dead Letter Queue에서도 검색
        return this.processingMessages.get(messageId) ||
               this.delayedMessages.get(messageId) ||
               this.deadLetterMessages.get(messageId) ||
               null;
    }

    listMessages(queueName: string, filter?: {
        status?: MessageStatus;
        priority?: MessagePriority;
        topic?: string;
        correlationId?: string;
        limit?: number;
        offset?: number;
    }): QueueMessage[] {
        const queueMessages = this.messages.get(queueName);
        if (!queueMessages) {
            return [];
        }
        
        let messages = Array.from(queueMessages.values());
        
        // 처리 중인 메시지도 포함
        for (const message of this.processingMessages.values()) {
            if (message.queueName === queueName) {
                messages.push(message);
            }
        }
        
        if (filter) {
            if (filter.status) {
                messages = messages.filter(m => m.status === filter.status);
            }
            
            if (filter.priority) {
                messages = messages.filter(m => m.priority === filter.priority);
            }
            
            if (filter.topic) {
                messages = messages.filter(m => m.topic === filter.topic);
            }
            
            if (filter.correlationId) {
                messages = messages.filter(m => m.correlationId === filter.correlationId);
            }
        }
        
        // 생성 시간 순 정렬
        messages.sort((a, b) => a.createdAt - b.createdAt);
        
        // 페이지네이션
        if (filter?.offset) {
            messages = messages.slice(filter.offset);
        }
        
        if (filter?.limit) {
            messages = messages.slice(0, filter.limit);
        }
        
        return messages;
    }

    async purgeQueue(queueName: string): Promise<number> {
        const queueMessages = this.messages.get(queueName);
        if (!queueMessages) {
            return 0;
        }
        
        const count = queueMessages.size;
        queueMessages.clear();
        
        // 처리 중인 메시지들도 정리
        for (const [messageId, message] of this.processingMessages.entries()) {
            if (message.queueName === queueName) {
                this.processingMessages.delete(messageId);
            }
        }
        
        // 지연 메시지들도 정리
        for (const [messageId, message] of this.delayedMessages.entries()) {
            if (message.queueName === queueName) {
                this.delayedMessages.delete(messageId);
                const timer = this.timers.get(messageId);
                if (timer) {
                    clearTimeout(timer);
                    this.timers.delete(messageId);
                }
            }
        }
        
        this.log('info', `큐 정리됨: ${queueName} (${count}개 메시지)`);
        
        return count;
    }

    /**
     * 통계 및 모니터링
     */
    getQueueStatistics(queueName: string): QueueStatistics | null {
        return this.statistics.get(queueName) || null;
    }

    getAllStatistics(): { [queueName: string]: QueueStatistics } {
        const result: { [queueName: string]: QueueStatistics } = {};
        
        for (const [queueName, stats] of this.statistics.entries()) {
            result[queueName] = { ...stats };
        }
        
        return result;
    }

    /**
     * 정리
     */
    dispose(): void {
        // 모든 타이머 정리
        for (const timer of this.timers.values()) {
            clearTimeout(timer);
        }
        this.timers.clear();
        
        for (const interval of this.intervalHandlers.values()) {
            clearInterval(interval);
        }
        this.intervalHandlers.clear();
        
        // 모든 컨슈머 정지
        for (const consumer of this.consumers.values()) {
            consumer.active = false;
        }
        
        // 데이터 정리
        this.queues.clear();
        this.messages.clear();
        this.consumers.clear();
        this.consumersByQueue.clear();
        this.processingMessages.clear();
        this.delayedMessages.clear();
        this.deadLetterMessages.clear();
        this.statistics.clear();
    }

    /**
     * 프라이빗 메소드들
     */

    private startBackgroundTasks(): void {
        // 정리 작업
        this.intervalHandlers.set('cleanup', setInterval(() => {
            this.performCleanup();
        }, this.config.cleanupInterval));
        
        // 통계 업데이트
        this.intervalHandlers.set('statistics', setInterval(() => {
            this.updateAllStatistics();
        }, this.config.statisticsInterval));
        
        // 하트비트 확인
        this.intervalHandlers.set('heartbeat', setInterval(() => {
            this.checkConsumerHeartbeats();
        }, this.config.heartbeatInterval));
    }

    private performCleanup(): void {
        const now = Date.now();
        
        // 만료된 메시지 정리
        for (const [queueName, queueMessages] of this.messages.entries()) {
            const expiredMessages: string[] = [];
            
            for (const [messageId, message] of queueMessages.entries()) {
                if (this.isMessageExpired(message)) {
                    expiredMessages.push(messageId);
                }
            }
            
            for (const messageId of expiredMessages) {
                const message = queueMessages.get(messageId)!;
                queueMessages.delete(messageId);
                this.handleExpiredMessage(message);
            }
        }
        
        // 처리 중인 메시지 타임아웃 확인
        for (const [messageId, message] of this.processingMessages.entries()) {
            const queue = this.queues.get(message.queueName);
            if (queue && message.deliveredAt) {
                const processingTime = now - message.deliveredAt;
                if (processingTime > queue.acknowledgmentTimeout) {
                    this.requeueMessage(messageId, 'Processing timeout');
                }
            }
        }
    }

    private updateAllStatistics(): void {
        for (const [queueName, stats] of this.statistics.entries()) {
            const queueMessages = this.messages.get(queueName);
            const queue = this.queues.get(queueName);
            
            if (queueMessages && queue) {
                // 메시지 수 업데이트
                stats.pendingMessages = queueMessages.size;
                
                // 처리 중인 메시지 수
                stats.processingMessages = Array.from(this.processingMessages.values())
                    .filter(m => m.queueName === queueName).length;
                
                // 활성 컨슈머 수
                const queueConsumers = this.consumersByQueue.get(queueName) || new Set();
                stats.activeConsumers = Array.from(queueConsumers)
                    .filter(id => {
                        const consumer = this.consumers.get(id);
                        return consumer && consumer.active && !consumer.paused;
                    }).length;
                
                stats.totalConsumers = queueConsumers.size;
                
                // 활동 시간 업데이트
                stats.lastActivity = Date.now();
            }
        }
    }

    private checkConsumerHeartbeats(): void {
        const now = Date.now();
        const heartbeatTimeout = this.config.heartbeatInterval * 3;
        
        for (const consumer of this.consumers.values()) {
            if (consumer.active && (now - consumer.lastHeartbeat) > heartbeatTimeout) {
                this.log('warn', `컨슈머 하트비트 타임아웃: ${consumer.name} (${consumer.id})`);
                consumer.active = false;
                consumer.paused = true;
            }
        }
    }

    private updateStatistics(queueName: string, event: string, message: QueueMessage, processingTime?: number): void {
        const stats = this.statistics.get(queueName);
        if (!stats) {
            return;
        }
        
        switch (event) {
            case 'message_added':
                stats.totalMessages++;
                stats.pendingMessages++;
                break;
                
            case 'message_completed':
                stats.completedMessages++;
                if (processingTime) {
                    stats.averageProcessingTime = 
                        (stats.averageProcessingTime * (stats.completedMessages - 1) + processingTime) / 
                        stats.completedMessages;
                }
                break;
                
            case 'message_failed':
                stats.failedMessages++;
                break;
                
            case 'message_dead_letter':
                stats.deadLetterMessages++;
                break;
        }
        
        // 메시지 크기 통계
        const messageSize = JSON.stringify(message.payload).length;
        stats.totalSizeBytes += messageSize;
        stats.averageMessageSize = stats.totalSizeBytes / stats.totalMessages;
    }

    private notifyConsumers(queueName: string): void {
        const consumerIds = this.consumersByQueue.get(queueName);
        if (!consumerIds) {
            return;
        }
        
        for (const consumerId of consumerIds) {
            const consumer = this.consumers.get(consumerId);
            if (consumer && consumer.active && !consumer.paused) {
                // 컨슈머에게 새 메시지 알림 (실제 구현에서는 이벤트 발생)
                this.log('debug', `새 메시지 알림: ${consumer.name}`);
            }
        }
    }

    private moveDelayedMessageToQueue(messageId: string): void {
        const message = this.delayedMessages.get(messageId);
        if (!message) {
            return;
        }
        
        this.delayedMessages.delete(messageId);
        this.timers.delete(messageId);
        
        const queueMessages = this.messages.get(message.queueName);
        if (queueMessages) {
            message.status = 'pending';
            message.delayUntil = undefined;
            queueMessages.set(messageId, message);
            
            this.updateStatistics(message.queueName, 'message_added', message);
            this.notifyConsumers(message.queueName);
            
            this.log('debug', `지연 메시지가 큐로 이동됨: ${messageId}`);
        }
    }

    private async requeueMessage(messageId: string, reason: string): Promise<void> {
        const message = this.processingMessages.get(messageId);
        if (!message) {
            return;
        }
        
        this.processingMessages.delete(messageId);
        message.status = 'pending';
        message.deliveredAt = undefined;
        message.errorCount++;
        message.lastError = {
            message: reason,
            timestamp: Date.now(),
            processorId: 'system'
        };
        
        const queueMessages = this.messages.get(message.queueName);
        if (queueMessages) {
            queueMessages.set(messageId, message);
            this.log('debug', `메시지 재큐잉됨: ${messageId} (${reason})`);
        }
    }

    private isMessageExpired(message: QueueMessage): boolean {
        if (!message.ttl) {
            return false;
        }
        
        const now = Date.now();
        return (now - message.createdAt) > message.ttl;
    }

    private async handleExpiredMessage(message: QueueMessage): Promise<void> {
        message.status = 'expired';
        this.updateStatistics(message.queueName, 'message_expired', message);
        this.log('debug', `메시지 만료됨: ${message.id}`);
    }

    private calculateRetryDelay(message: QueueMessage): number {
        // 지수 백오프 적용
        const baseDelay = message.retryDelay || 1000;
        return baseDelay * Math.pow(2, message.retryCount - 1);
    }

    // 메시지 선택 메소드들
    private getOldestMessage(queueMessages: Map<string, QueueMessage>): QueueMessage | null {
        let oldest: QueueMessage | null = null;
        
        for (const message of queueMessages.values()) {
            if (!oldest || message.createdAt < oldest.createdAt) {
                oldest = message;
            }
        }
        
        return oldest;
    }

    private getNewestMessage(queueMessages: Map<string, QueueMessage>): QueueMessage | null {
        let newest: QueueMessage | null = null;
        
        for (const message of queueMessages.values()) {
            if (!newest || message.createdAt > newest.createdAt) {
                newest = message;
            }
        }
        
        return newest;
    }

    private getHighestPriorityMessage(queueMessages: Map<string, QueueMessage>): QueueMessage | null {
        const priorityOrder: { [key in MessagePriority]: number } = {
            critical: 4,
            high: 3,
            normal: 2,
            low: 1
        };
        
        let highest: QueueMessage | null = null;
        let highestPriority = 0;
        
        for (const message of queueMessages.values()) {
            const priority = priorityOrder[message.priority];
            if (priority > highestPriority || 
                (priority === highestPriority && (!highest || message.createdAt < highest.createdAt))) {
                highest = message;
                highestPriority = priority;
            }
        }
        
        return highest;
    }

    private getTopicMatchMessage(queueMessages: Map<string, QueueMessage>, consumer: QueueConsumer): QueueMessage | null {
        if (!consumer.topicSubscriptions) {
            return this.getOldestMessage(queueMessages);
        }
        
        for (const message of queueMessages.values()) {
            if (message.topic && this.matchesTopic(message.topic, consumer.topicSubscriptions)) {
                return message;
            }
        }
        
        return null;
    }

    private matchesTopic(messageTopic: string, subscriptions: string[]): boolean {
        return subscriptions.some(subscription => {
            // 간단한 패턴 매칭 (실제 구현에서는 더 정교한 매칭 사용)
            const pattern = subscription.replace('*', '.*');
            const regex = new RegExp(`^${pattern}$`);
            return regex.test(messageTopic);
        });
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

    // 유틸리티 메소드들
    private generateMessageId(): string {
        return `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateConsumerId(): string {
        return `consumer_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
}

/**
 * 큐 예외 클래스
 */
export class QueueError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'QueueError';
    }
}