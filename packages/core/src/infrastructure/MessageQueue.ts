/**
 * MessageQueue.ts
 * 비동기 메시지 큐 시스템
 * 메시지 발행/구독, 큐 관리, 백프레셔 제어, 메시지 지속성
 */

import { EventEmitter } from 'events';

export type QueueType = 'fifo' | 'lifo' | 'priority' | 'delayed';
export type MessageStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'expired' | 'cancelled';
export type DeliveryMode = 'at-most-once' | 'at-least-once' | 'exactly-once';

export interface Message<T = any> {
    /** 메시지 ID */
    id: string;
    
    /** 메시지 내용 */
    payload: T;
    
    /** 메시지 타입 */
    type: string;
    
    /** 우선순위 (높을수록 우선) */
    priority: number;
    
    /** 메시지 헤더 */
    headers: Record<string, any>;
    
    /** 생성 시간 */
    createdAt: Date;
    
    /** 만료 시간 */
    expiresAt?: Date;
    
    /** 지연 처리 시간 */
    delayUntil?: Date;
    
    /** 재시도 횟수 */
    retryCount: number;
    
    /** 최대 재시도 횟수 */
    maxRetries: number;
    
    /** 메시지 상태 */
    status: MessageStatus;
    
    /** 처리 시작 시간 */
    processingStartedAt?: Date;
    
    /** 처리 완료 시간 */
    completedAt?: Date;
    
    /** 에러 정보 */
    error?: Error;
    
    /** 메타데이터 */
    metadata?: Record<string, any>;
}

export interface Queue {
    /** 큐 이름 */
    name: string;
    
    /** 큐 타입 */
    type: QueueType;
    
    /** 전달 모드 */
    deliveryMode: DeliveryMode;
    
    /** 최대 큐 크기 */
    maxSize: number;
    
    /** 최대 메시지 크기 (바이트) */
    maxMessageSize: number;
    
    /** 메시지 TTL (밀리초) */
    messageTTL?: number;
    
    /** 배치 처리 크기 */
    batchSize: number;
    
    /** 처리 타임아웃 (밀리초) */
    processingTimeout: number;
    
    /** 백프레셔 임계값 */
    backpressureThreshold: number;
    
    /** 지속성 여부 */
    persistent: boolean;
    
    /** 생성 시간 */
    createdAt: Date;
    
    /** 메트릭 */
    metrics: {
        /** 총 메시지 수 */
        totalMessages: number;
        
        /** 대기 중인 메시지 수 */
        pendingMessages: number;
        
        /** 처리 중인 메시지 수 */
        processingMessages: number;
        
        /** 완료된 메시지 수 */
        completedMessages: number;
        
        /** 실패한 메시지 수 */
        failedMessages: number;
        
        /** 평균 처리 시간 */
        averageProcessingTime: number;
        
        /** 처리율 (메시지/초) */
        throughput: number;
        
        /** 마지막 업데이트 시간 */
        lastUpdated: Date;
    };
}

export interface Consumer<T = any> {
    /** 컨슈머 ID */
    id: string;
    
    /** 구독하는 큐 이름들 */
    queues: string[];
    
    /** 메시지 처리 핸들러 */
    handler: MessageHandler<T>;
    
    /** 배치 처리 여부 */
    batchProcessing: boolean;
    
    /** 배치 크기 */
    batchSize: number;
    
    /** 동시 처리 수 */
    concurrency: number;
    
    /** 활성 상태 */
    active: boolean;
    
    /** 생성 시간 */
    createdAt: Date;
    
    /** 마지막 활동 시간 */
    lastActivityAt?: Date;
}

export interface MessageContext {
    /** 메시지 정보 */
    message: Message;
    
    /** 큐 정보 */
    queue: Queue;
    
    /** 메시지 확인 함수 */
    ack: () => Promise<void>;
    
    /** 메시지 거부 함수 */
    nack: (requeue?: boolean) => Promise<void>;
    
    /** 메시지 지연 함수 */
    delay: (delayMs: number) => Promise<void>;
}

export type MessageHandler<T = any> = (context: MessageContext & { message: Message<T> }) => Promise<void>;

export interface MessageQueueConfig {
    /** 기본 큐 설정 */
    defaultQueue: {
        type: QueueType;
        maxSize: number;
        messageTTL: number;
        batchSize: number;
        processingTimeout: number;
        backpressureThreshold: number;
        persistent: boolean;
    };
    
    /** 메모리 설정 */
    memory: {
        /** 최대 메모리 사용량 (바이트) */
        maxMemoryUsage: number;
        
        /** 메모리 정리 간격 (밀리초) */
        cleanupInterval: number;
        
        /** GC 임계값 */
        gcThreshold: number;
    };
    
    /** 성능 설정 */
    performance: {
        /** 메트릭 수집 간격 (밀리초) */
        metricsInterval: number;
        
        /** 처리율 계산 윈도우 (밀리초) */
        throughputWindow: number;
        
        /** 배치 처리 활성화 */
        enableBatching: boolean;
        
        /** 압축 활성화 */
        enableCompression: boolean;
    };
    
    /** 지속성 설정 */
    persistence: {
        /** 활성화 여부 */
        enabled: boolean;
        
        /** 저장 경로 */
        dataPath: string;
        
        /** 플러시 간격 (밀리초) */
        flushInterval: number;
        
        /** 압축 활성화 */
        enableCompression: boolean;
    };
}

/**
 * 메시지 큐 클래스
 * 고성능 비동기 메시지 처리를 위한 인메모리 큐 시스템
 */
export class MessageQueue extends EventEmitter {
    private config: MessageQueueConfig;
    private queues: Map<string, Queue> = new Map();
    private messages: Map<string, Message> = new Map();
    private consumers: Map<string, Consumer> = new Map();
    private queueMessages: Map<string, Set<string>> = new Map();
    private processingMessages: Map<string, NodeJS.Timeout> = new Map();
    private isRunning = false;
    private metricsTimer?: NodeJS.Timeout;
    private cleanupTimer?: NodeJS.Timeout;

    constructor(config: Partial<MessageQueueConfig> = {}) {
        super();
        
        this.config = {
            defaultQueue: {
                type: 'fifo',
                maxSize: 10000,
                messageTTL: 3600000, // 1시간
                batchSize: 10,
                processingTimeout: 30000, // 30초
                backpressureThreshold: 8000, // 80% of maxSize
                persistent: false
            },
            memory: {
                maxMemoryUsage: 1024 * 1024 * 1024, // 1GB
                cleanupInterval: 60000, // 1분
                gcThreshold: 0.8
            },
            performance: {
                metricsInterval: 5000, // 5초
                throughputWindow: 60000, // 1분
                enableBatching: true,
                enableCompression: false
            },
            persistence: {
                enabled: false,
                dataPath: './queue-data',
                flushInterval: 1000, // 1초
                enableCompression: true
            },
            ...config
        };
    }

    /**
     * 메시지 큐 시작
     */
    public async start(): Promise<void> {
        if (this.isRunning) {
            throw new Error('MessageQueue is already running');
        }

        console.log('[MessageQueue] Starting message queue...');
        this.isRunning = true;

        // 메트릭 타이머 시작
        this.startMetricsTimer();

        // 정리 타이머 시작
        this.startCleanupTimer();

        // 지속성이 활성화된 경우 데이터 로드
        if (this.config.persistence.enabled) {
            await this.loadPersistedData();
        }

        console.log('[MessageQueue] Message queue started successfully');
        this.emit('started');
    }

    /**
     * 메시지 큐 중지
     */
    public async stop(): Promise<void> {
        if (!this.isRunning) {
            return;
        }

        console.log('[MessageQueue] Stopping message queue...');
        this.isRunning = false;

        // 타이머 정리
        if (this.metricsTimer) {
            clearInterval(this.metricsTimer);
            this.metricsTimer = undefined;
        }

        if (this.cleanupTimer) {
            clearInterval(this.cleanupTimer);
            this.cleanupTimer = undefined;
        }

        // 처리 중인 메시지 타임아웃 정리
        for (const timeout of this.processingMessages.values()) {
            clearTimeout(timeout);
        }
        this.processingMessages.clear();

        // 지속성이 활성화된 경우 데이터 저장
        if (this.config.persistence.enabled) {
            await this.persistData();
        }

        console.log('[MessageQueue] Message queue stopped successfully');
        this.emit('stopped');
    }

    /**
     * 큐 생성
     */
    public createQueue(name: string, options: Partial<Omit<Queue, 'name' | 'createdAt' | 'metrics'>> = {}): Queue {
        if (this.queues.has(name)) {
            throw new Error(`Queue '${name}' already exists`);
        }

        const queue: Queue = {
            name,
            type: options.type || this.config.defaultQueue.type,
            deliveryMode: options.deliveryMode || 'at-least-once',
            maxSize: options.maxSize || this.config.defaultQueue.maxSize,
            maxMessageSize: options.maxMessageSize || 1024 * 1024, // 1MB
            messageTTL: options.messageTTL || this.config.defaultQueue.messageTTL,
            batchSize: options.batchSize || this.config.defaultQueue.batchSize,
            processingTimeout: options.processingTimeout || this.config.defaultQueue.processingTimeout,
            backpressureThreshold: options.backpressureThreshold || this.config.defaultQueue.backpressureThreshold,
            persistent: options.persistent ?? this.config.defaultQueue.persistent,
            createdAt: new Date(),
            metrics: {
                totalMessages: 0,
                pendingMessages: 0,
                processingMessages: 0,
                completedMessages: 0,
                failedMessages: 0,
                averageProcessingTime: 0,
                throughput: 0,
                lastUpdated: new Date()
            }
        };

        this.queues.set(name, queue);
        this.queueMessages.set(name, new Set());

        console.log(`[MessageQueue] Queue created: ${name}`);
        this.emit('queueCreated', queue);

        return queue;
    }

    /**
     * 큐 삭제
     */
    public async deleteQueue(name: string, force: boolean = false): Promise<boolean> {
        const queue = this.queues.get(name);
        if (!queue) {
            return false;
        }

        const queueMessageIds = this.queueMessages.get(name) || new Set();
        
        if (!force && queueMessageIds.size > 0) {
            throw new Error(`Queue '${name}' contains ${queueMessageIds.size} messages. Use force=true to delete.`);
        }

        // 큐의 모든 메시지 삭제
        for (const messageId of queueMessageIds) {
            this.messages.delete(messageId);
            
            // 처리 중인 메시지 타임아웃 정리
            const timeout = this.processingMessages.get(messageId);
            if (timeout) {
                clearTimeout(timeout);
                this.processingMessages.delete(messageId);
            }
        }

        this.queues.delete(name);
        this.queueMessages.delete(name);

        console.log(`[MessageQueue] Queue deleted: ${name}`);
        this.emit('queueDeleted', { name, messageCount: queueMessageIds.size });

        return true;
    }

    /**
     * 메시지 발행
     */
    public async publish<T = any>(
        queueName: string,
        payload: T,
        options: Partial<Omit<Message<T>, 'id' | 'payload' | 'createdAt' | 'status' | 'retryCount'>> = {}
    ): Promise<string> {
        const queue = this.queues.get(queueName);
        if (!queue) {
            throw new Error(`Queue '${queueName}' does not exist`);
        }

        const queueMessageIds = this.queueMessages.get(queueName)!;
        
        // 백프레셔 체크
        if (queueMessageIds.size >= queue.backpressureThreshold) {
            this.emit('backpressure', queueName, queueMessageIds.size);
            
            if (queueMessageIds.size >= queue.maxSize) {
                throw new Error(`Queue '${queueName}' is full (${queue.maxSize} messages)`);
            }
        }

        const messageId = this.generateMessageId();
        const now = new Date();
        
        const message: Message<T> = {
            id: messageId,
            payload,
            type: options.type || 'default',
            priority: options.priority || 0,
            headers: options.headers || {},
            createdAt: now,
            expiresAt: options.expiresAt || (queue.messageTTL ? new Date(now.getTime() + queue.messageTTL) : undefined),
            delayUntil: options.delayUntil,
            retryCount: 0,
            maxRetries: options.maxRetries || 3,
            status: options.delayUntil && options.delayUntil > now ? 'pending' : 'pending',
            metadata: options.metadata
        };

        // 메시지 크기 검증
        const messageSize = this.estimateMessageSize(message);
        if (messageSize > queue.maxMessageSize) {
            throw new Error(`Message size (${messageSize} bytes) exceeds limit (${queue.maxMessageSize} bytes)`);
        }

        this.messages.set(messageId, message);
        
        // 지연 메시지가 아닌 경우 즉시 큐에 추가
        if (!message.delayUntil || message.delayUntil <= now) {
            queueMessageIds.add(messageId);
        } else {
            // 지연 메시지 스케줄링
            setTimeout(() => {
                if (this.messages.has(messageId)) {
                    queueMessageIds.add(messageId);
                    this.emit('messageReady', message, queue);
                }
            }, message.delayUntil.getTime() - now.getTime());
        }

        // 메트릭 업데이트
        queue.metrics.totalMessages++;
        queue.metrics.pendingMessages = queueMessageIds.size;
        queue.metrics.lastUpdated = new Date();

        console.log(`[MessageQueue] Message published: ${messageId} to queue: ${queueName}`);
        this.emit('messagePublished', message, queue);

        // 컨슈머에게 알림
        this.notifyConsumers(queueName);

        return messageId;
    }

    /**
     * 컨슈머 등록
     */
    public registerConsumer<T = any>(
        id: string,
        queues: string[],
        handler: MessageHandler<T>,
        options: Partial<Omit<Consumer<T>, 'id' | 'queues' | 'handler' | 'createdAt'>> = {}
    ): Consumer<T> {
        if (this.consumers.has(id)) {
            throw new Error(`Consumer '${id}' already exists`);
        }

        // 큐 존재 확인
        for (const queueName of queues) {
            if (!this.queues.has(queueName)) {
                throw new Error(`Queue '${queueName}' does not exist`);
            }
        }

        const consumer: Consumer<T> = {
            id,
            queues,
            handler,
            batchProcessing: options.batchProcessing || false,
            batchSize: options.batchSize || this.config.defaultQueue.batchSize,
            concurrency: options.concurrency || 1,
            active: options.active ?? true,
            createdAt: new Date()
        };

        this.consumers.set(id, consumer);

        console.log(`[MessageQueue] Consumer registered: ${id} for queues: ${queues.join(', ')}`);
        this.emit('consumerRegistered', consumer);

        // 활성 컨슈머인 경우 즉시 처리 시작
        if (consumer.active) {
            this.startProcessingForConsumer(consumer);
        }

        return consumer;
    }

    /**
     * 컨슈머 등록 해제
     */
    public unregisterConsumer(id: string): boolean {
        const consumer = this.consumers.get(id);
        if (!consumer) {
            return false;
        }

        this.consumers.delete(id);

        console.log(`[MessageQueue] Consumer unregistered: ${id}`);
        this.emit('consumerUnregistered', consumer);

        return true;
    }

    /**
     * 컨슈머에게 메시지 처리 알림
     */
    private notifyConsumers(queueName: string): void {
        for (const consumer of this.consumers.values()) {
            if (consumer.active && consumer.queues.includes(queueName)) {
                setImmediate(() => this.processMessagesForConsumer(consumer, queueName));
            }
        }
    }

    /**
     * 컨슈머별 메시지 처리 시작
     */
    private startProcessingForConsumer(consumer: Consumer): void {
        for (const queueName of consumer.queues) {
            setImmediate(() => this.processMessagesForConsumer(consumer, queueName));
        }
    }

    /**
     * 특정 컨슈머와 큐에 대한 메시지 처리
     */
    private async processMessagesForConsumer(consumer: Consumer, queueName: string): Promise<void> {
        if (!this.isRunning || !consumer.active) {
            return;
        }

        const queue = this.queues.get(queueName);
        if (!queue) {
            return;
        }

        const messages = this.getAvailableMessages(queueName);

        if (messages.length === 0) {
            return;
        }

        // 배치 처리 또는 단일 메시지 처리
        if (consumer.batchProcessing && messages.length > 1) {
            const batchSize = Math.min(consumer.batchSize, messages.length);
            const batch = messages.slice(0, batchSize);
            await this.processBatch(consumer, queue, batch);
        } else {
            const message = messages[0];
            if (message) {
                await this.processMessage(consumer, queue, message);
            }
        }
    }

    /**
     * 사용 가능한 메시지 목록 가져오기
     */
    private getAvailableMessages(queueName: string): Message[] {
        const queue = this.queues.get(queueName);
        if (!queue) {
            return [];
        }

        const queueMessageIds = this.queueMessages.get(queueName)!;
        const messages: Message[] = [];
        const now = new Date();

        for (const messageId of queueMessageIds) {
            const message = this.messages.get(messageId);
            if (!message) {
                // 메시지가 없으면 큐에서 제거
                queueMessageIds.delete(messageId);
                continue;
            }

            // 만료된 메시지 체크
            if (message.expiresAt && message.expiresAt < now) {
                this.handleExpiredMessage(message, queue);
                continue;
            }

            // 처리 대기 중인 메시지만 포함
            if (message.status === 'pending') {
                messages.push(message);
            }
        }

        // 큐 타입에 따른 정렬
        return this.sortMessagesByQueueType(messages, queue.type);
    }

    /**
     * 큐 타입에 따른 메시지 정렬
     */
    private sortMessagesByQueueType(messages: Message[], queueType: QueueType): Message[] {
        switch (queueType) {
            case 'fifo':
                return messages.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
            
            case 'lifo':
                return messages.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
            
            case 'priority':
                return messages.sort((a, b) => {
                    if (a.priority !== b.priority) {
                        return b.priority - a.priority; // 높은 우선순위부터
                    }
                    return a.createdAt.getTime() - b.createdAt.getTime(); // 같은 우선순위면 FIFO
                });
            
            case 'delayed':
                const now = new Date();
                return messages
                    .filter(m => !m.delayUntil || m.delayUntil <= now)
                    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
            
            default:
                return messages;
        }
    }

    /**
     * 단일 메시지 처리
     */
    private async processMessage(consumer: Consumer, queue: Queue, message: Message): Promise<void> {
        const startTime = Date.now();
        
        try {
            message.status = 'processing';
            message.processingStartedAt = new Date();

            // 처리 타임아웃 설정
            const timeout = setTimeout(() => {
                this.handleProcessingTimeout(message, queue);
            }, queue.processingTimeout);

            this.processingMessages.set(message.id, timeout);

            // 메시지 컨텍스트 생성
            const context: MessageContext = {
                message,
                queue,
                ack: () => this.ackMessage(message.id),
                nack: (requeue = true) => this.nackMessage(message.id, requeue),
                delay: (delayMs: number) => this.delayMessage(message.id, delayMs)
            };

            // 핸들러 실행
            await consumer.handler(context);

            // 성공한 경우 자동 ack (명시적으로 ack/nack이 호출되지 않은 경우)
            if (message.status === 'processing') {
                await this.ackMessage(message.id);
            }

        } catch (error) {
            console.error(`[MessageQueue] Error processing message ${message.id}:`, error);
            await this.nackMessage(message.id, true, error as Error);
        } finally {
            // 처리 시간 기록
            const processingTime = Date.now() - startTime;
            this.updateProcessingMetrics(queue, processingTime);

            // 타임아웃 해제
            const timeout = this.processingMessages.get(message.id);
            if (timeout) {
                clearTimeout(timeout);
                this.processingMessages.delete(message.id);
            }

            // 컨슈머 활동 시간 업데이트
            consumer.lastActivityAt = new Date();
        }
    }

    /**
     * 배치 메시지 처리
     */
    private async processBatch(consumer: Consumer, queue: Queue, batch: Message[]): Promise<void> {
        console.log(`[MessageQueue] Processing batch of ${batch.length} messages for consumer ${consumer.id}`);
        
        // 각 메시지를 개별적으로 처리 (실제로는 배치 처리 로직을 구현할 수 있음)
        for (const message of batch) {
            await this.processMessage(consumer, queue, message);
        }
    }

    /**
     * 메시지 확인 (ACK)
     */
    private async ackMessage(messageId: string): Promise<void> {
        const message = this.messages.get(messageId);
        if (!message || message.status !== 'processing') {
            return;
        }

        message.status = 'completed';
        message.completedAt = new Date();

        // 큐에서 메시지 제거
        for (const queueMessageIds of this.queueMessages.values()) {
            queueMessageIds.delete(messageId);
        }

        // 메시지 삭제 (또는 완료된 메시지 저장소로 이동)
        this.messages.delete(messageId);

        console.log(`[MessageQueue] Message acknowledged: ${messageId}`);
        this.emit('messageAcknowledged', messageId);
    }

    /**
     * 메시지 거부 (NACK)
     */
    private async nackMessage(messageId: string, requeue: boolean = true, error?: Error): Promise<void> {
        const message = this.messages.get(messageId);
        if (!message) {
            return;
        }

        message.error = error;
        message.retryCount++;

        if (requeue && message.retryCount <= message.maxRetries) {
            // 재시도
            message.status = 'pending';
            console.log(`[MessageQueue] Message requeued for retry (${message.retryCount}/${message.maxRetries}): ${messageId}`);
            this.emit('messageRequeued', message);
        } else {
            // 최대 재시도 초과 또는 재큐잉하지 않는 경우
            message.status = 'failed';
            
            // 큐에서 메시지 제거
            for (const queueMessageIds of this.queueMessages.values()) {
                queueMessageIds.delete(messageId);
            }

            console.log(`[MessageQueue] Message failed: ${messageId}`);
            this.emit('messageFailed', message);

            // DLQ로 이동하거나 삭제
            this.messages.delete(messageId);
        }
    }

    /**
     * 메시지 지연
     */
    private async delayMessage(messageId: string, delayMs: number): Promise<void> {
        const message = this.messages.get(messageId);
        if (!message) {
            return;
        }

        message.delayUntil = new Date(Date.now() + delayMs);
        message.status = 'pending';

        // 큐에서 일시적으로 제거
        for (const queueMessageIds of this.queueMessages.values()) {
            queueMessageIds.delete(messageId);
        }

        // 지연 후 다시 큐에 추가
        setTimeout(() => {
            if (this.messages.has(messageId)) {
                for (const [queueName, _queue] of this.queues.entries()) {
                    // 메시지가 원래 속한 큐 찾기 (실제 구현에서는 메시지에 큐 정보 저장)
                    if (message.type === 'default' || message.headers['queueName'] === queueName) {
                        this.queueMessages.get(queueName)?.add(messageId);
                        break;
                    }
                }
                this.emit('messageDelayed', message);
            }
        }, delayMs);

        console.log(`[MessageQueue] Message delayed: ${messageId} for ${delayMs}ms`);
    }

    /**
     * 처리 타임아웃 처리
     */
    private handleProcessingTimeout(message: Message, _queue: Queue): void {
        if (message.status === 'processing') {
            console.warn(`[MessageQueue] Message processing timeout: ${message.id}`);
            this.nackMessage(message.id, true, new Error('Processing timeout'));
        }
    }

    /**
     * 만료된 메시지 처리
     */
    private handleExpiredMessage(message: Message, queue: Queue): void {
        message.status = 'expired';
        
        // 큐에서 메시지 제거
        const queueMessageIds = this.queueMessages.get(queue.name);
        if (queueMessageIds) {
            queueMessageIds.delete(message.id);
        }

        this.messages.delete(message.id);

        console.log(`[MessageQueue] Message expired: ${message.id}`);
        this.emit('messageExpired', message);
    }

    /**
     * 처리 메트릭 업데이트
     */
    private updateProcessingMetrics(queue: Queue, processingTime: number): void {
        const metrics = queue.metrics;
        
        // 평균 처리 시간 업데이트
        if (metrics.completedMessages === 0) {
            metrics.averageProcessingTime = processingTime;
        } else {
            metrics.averageProcessingTime = (
                (metrics.averageProcessingTime * metrics.completedMessages + processingTime) /
                (metrics.completedMessages + 1)
            );
        }

        metrics.completedMessages++;
        metrics.lastUpdated = new Date();
    }

    /**
     * 메트릭 타이머 시작
     */
    private startMetricsTimer(): void {
        this.metricsTimer = setInterval(() => {
            this.updateMetrics();
        }, this.config.performance.metricsInterval);
    }

    /**
     * 정리 타이머 시작
     */
    private startCleanupTimer(): void {
        this.cleanupTimer = setInterval(() => {
            this.performCleanup();
        }, this.config.memory.cleanupInterval);
    }

    /**
     * 메트릭 업데이트
     */
    private updateMetrics(): void {
        for (const [queueName, queue] of this.queues.entries()) {
            const queueMessageIds = this.queueMessages.get(queueName)!;
            queue.metrics.pendingMessages = queueMessageIds.size;
            
            // 처리율 계산 (간단한 구현)
            // 실제 구현에서는 시간 윈도우 내의 처리된 메시지 수를 카운트
            queue.metrics.throughput = queue.metrics.completedMessages / (this.config.performance.throughputWindow / 1000);
            
            queue.metrics.lastUpdated = new Date();
        }

        this.emit('metricsUpdated', this.getMetrics());
    }

    /**
     * 정리 작업 수행
     */
    private performCleanup(): void {
        const now = new Date();
        let cleanedCount = 0;

        // 만료된 메시지 정리
        for (const [_messageId, message] of this.messages.entries()) {
            if (message.expiresAt && message.expiresAt < now) {
                this.handleExpiredMessage(message, this.queues.get(message.headers['queueName'] || '')!);
                cleanedCount++;
            }
        }

        // 메모리 사용량 체크
        const memoryUsage = process.memoryUsage();
        if (memoryUsage.heapUsed > this.config.memory.maxMemoryUsage * this.config.memory.gcThreshold) {
            console.warn(`[MessageQueue] High memory usage: ${Math.round(memoryUsage.heapUsed / 1024 / 1024)}MB`);
            this.emit('highMemoryUsage', memoryUsage);
            
            // 강제 가비지 컬렉션 (Node.js에서 --expose-gc 옵션 필요)
            if (global.gc) {
                global.gc();
            }
        }

        if (cleanedCount > 0) {
            console.log(`[MessageQueue] Cleaned up ${cleanedCount} expired messages`);
        }
    }

    /**
     * 지속성 데이터 로드
     */
    private async loadPersistedData(): Promise<void> {
        // 실제 구현에서는 파일이나 데이터베이스에서 데이터 로드
        console.log('[MessageQueue] Loading persisted data...');
        // TODO: 실제 지속성 구현
    }

    /**
     * 데이터 지속성 저장
     */
    private async persistData(): Promise<void> {
        // 실제 구현에서는 파일이나 데이터베이스에 데이터 저장
        console.log('[MessageQueue] Persisting data...');
        // TODO: 실제 지속성 구현
    }

    /**
     * 메시지 ID 생성
     */
    private generateMessageId(): string {
        return `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 메시지 크기 추정
     */
    private estimateMessageSize(message: Message): number {
        // 간단한 크기 추정 (실제로는 JSON.stringify 사용 등)
        return JSON.stringify(message).length;
    }

    /**
     * 큐 목록 조회
     */
    public getQueues(): Queue[] {
        return Array.from(this.queues.values());
    }

    /**
     * 컨슈머 목록 조회
     */
    public getConsumers(): Consumer[] {
        return Array.from(this.consumers.values());
    }

    /**
     * 특정 큐 조회
     */
    public getQueue(name: string): Queue | undefined {
        return this.queues.get(name);
    }

    /**
     * 큐 메트릭 조회
     */
    public getQueueMetrics(name: string): Queue['metrics'] | undefined {
        return this.queues.get(name)?.metrics;
    }

    /**
     * 전체 메트릭 조회
     */
    public getMetrics() {
        const totalQueues = this.queues.size;
        const totalMessages = Array.from(this.messages.values()).length;
        const totalConsumers = this.consumers.size;
        
        return {
            totalQueues,
            totalMessages,
            totalConsumers,
            memoryUsage: process.memoryUsage(),
            queues: Array.from(this.queues.values()).map(q => ({
                name: q.name,
                metrics: q.metrics
            }))
        };
    }
}

export default MessageQueue;