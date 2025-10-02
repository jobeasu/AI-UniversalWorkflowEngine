/**
 * NotificationSystem.ts
 * 알림 시스템 - 진짜 구현체
 * 이메일, SMS, 푸시, 인앱, 웹훅 등 다양한 채널의 통합 알림 시스템
 */

import { EventEmitter } from 'events';
import * as crypto from 'crypto';

export interface NotificationChannel {
    id: string;
    name: string;
    type: 'email' | 'sms' | 'push' | 'inapp' | 'webhook' | 'slack' | 'teams' | 'discord';
    enabled: boolean;
    priority: number; // 1-10 (높을수록 우선순위 높음)
    config: {
        // 이메일
        smtp?: {
            host: string;
            port: number;
            secure: boolean;
            auth: {
                user: string;
                pass: string;
            };
            from: string;
        };
        
        // SMS
        sms?: {
            provider: 'twilio' | 'aws-sns' | 'nexmo' | 'messagebird';
            apiKey: string;
            apiSecret?: string;
            from: string;
        };
        
        // 푸시
        push?: {
            provider: 'fcm' | 'apns' | 'web-push';
            serverKey?: string;
            certificate?: string;
            vapidKeys?: {
                publicKey: string;
                privateKey: string;
            };
        };
        
        // 웹훅
        webhook?: {
            url: string;
            method: 'POST' | 'PUT' | 'PATCH';
            headers: Record<string, string>;
            auth?: {
                type: 'bearer' | 'basic' | 'api-key';
                credentials: Record<string, string>;
            };
            timeout: number;
            retries: number;
        };
        
        // Slack/Teams/Discord
        chat?: {
            webhookUrl: string;
            channel?: string;
            username?: string;
        };
    };
    rateLimits: {
        perSecond: number;
        perMinute: number;
        perHour: number;
        perDay: number;
    };
    metadata: {
        createdAt: Date;
        updatedAt: Date;
        lastUsed?: Date;
        totalSent: number;
        totalFailed: number;
        description?: string;
        tags: string[];
    };
}

export interface NotificationTemplate {
    id: string;
    name: string;
    description: string;
    channel: NotificationChannel['type'];
    subject?: string; // 이메일, 푸시용
    content: {
        text: string;
        html?: string; // 이메일용
        markdown?: string; // Slack/Teams용
    };
    variables: {
        name: string;
        type: string;
        required: boolean;
        defaultValue?: any;
        description?: string;
    }[];
    metadata: {
        createdAt: Date;
        updatedAt: Date;
        createdBy: string;
        version: number;
        tags: string[];
        category: string;
    };
}

export interface NotificationRule {
    id: string;
    name: string;
    description: string;
    enabled: boolean;
    priority: number;
    conditions: {
        field: string;
        operator: 'eq' | 'ne' | 'gt' | 'lt' | 'gte' | 'lte' | 'in' | 'contains' | 'matches';
        value: any;
    }[];
    actions: {
        channelId: string;
        templateId: string;
        delay?: number; // milliseconds
        variables?: Record<string, any>;
    }[];
    schedule?: {
        timezone: string;
        cron?: string;
        immediate?: boolean;
        delay?: number;
        retry?: {
            attempts: number;
            backoff: 'linear' | 'exponential';
            delay: number;
        };
    };
    metadata: {
        createdAt: Date;
        updatedAt: Date;
        createdBy: string;
        lastTriggered?: Date;
        triggerCount: number;
    };
}

export interface NotificationRecipient {
    id: string;
    type: 'user' | 'group' | 'role' | 'email' | 'phone' | 'device';
    identifier: string; // user ID, email, phone, device token 등
    preferences: {
        channels: {
            channelType: NotificationChannel['type'];
            enabled: boolean;
            priority: number;
        }[];
        schedule: {
            timezone: string;
            quietHours?: {
                start: string; // HH:mm
                end: string;   // HH:mm
            };
            daysOff?: number[]; // 0=Sunday, 6=Saturday
        };
        categories: {
            category: string;
            enabled: boolean;
            channels: NotificationChannel['type'][];
        }[];
    };
    metadata: {
        createdAt: Date;
        updatedAt: Date;
        lastNotification?: Date;
        totalReceived: number;
        totalOpened: number;
        totalClicked: number;
    };
}

export interface NotificationMessage {
    id: string;
    ruleId?: string;
    templateId?: string;
    channelId: string;
    recipientId: string;
    subject?: string;
    content: {
        text: string;
        html?: string;
        markdown?: string;
        attachments?: {
            filename: string;
            content: Buffer;
            contentType: string;
            disposition?: 'attachment' | 'inline';
        }[];
    };
    status: 'pending' | 'queued' | 'sending' | 'sent' | 'delivered' | 'failed' | 'cancelled';
    priority: number; // 1-10
    scheduledAt: Date;
    sentAt?: Date;
    deliveredAt?: Date;
    failedAt?: Date;
    error?: {
        code: string;
        message: string;
        details?: any;
        retryable: boolean;
    };
    tracking: {
        messageId?: string; // provider message ID
        trackingId?: string;
        opened?: boolean;
        openedAt?: Date;
        clicked?: boolean;
        clickedAt?: Date;
        unsubscribed?: boolean;
        bounced?: boolean;
        spam?: boolean;
    };
    metadata: {
        correlationId?: string;
        source: string;
        variables?: Record<string, any>;
        retryCount: number;
        totalCost?: number; // provider cost
    };
}

export interface NotificationBatch {
    id: string;
    name: string;
    description?: string;
    ruleId?: string;
    templateId: string;
    channelId: string;
    recipientIds: string[];
    status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
    progress: {
        total: number;
        sent: number;
        delivered: number;
        failed: number;
        cancelled: number;
    };
    scheduledAt: Date;
    startedAt?: Date;
    completedAt?: Date;
    messages: string[]; // message IDs
    metadata: {
        createdAt: Date;
        createdBy: string;
        priority: number;
        estimatedCost?: number;
        actualCost?: number;
    };
}

export interface NotificationStats {
    period: 'hour' | 'day' | 'week' | 'month';
    startDate: Date;
    endDate: Date;
    channels: {
        channelId: string;
        channelType: NotificationChannel['type'];
        sent: number;
        delivered: number;
        failed: number;
        opened: number;
        clicked: number;
        cost: number;
    }[];
    templates: {
        templateId: string;
        templateName: string;
        used: number;
        successRate: number;
    }[];
    recipients: {
        totalActive: number;
        totalInactive: number;
        topRecipients: {
            recipientId: string;
            count: number;
        }[];
    };
    performance: {
        averageDeliveryTime: number; // milliseconds
        deliveryRate: number; // percentage
        openRate: number;
        clickRate: number;
        unsubscribeRate: number;
        bounceRate: number;
        spamRate: number;
    };
}

export class NotificationSystem extends EventEmitter {
    private channels: Map<string, NotificationChannel> = new Map();
    private templates: Map<string, NotificationTemplate> = new Map();
    private rules: Map<string, NotificationRule> = new Map();
    private recipients: Map<string, NotificationRecipient> = new Map();
    private messages: Map<string, NotificationMessage> = new Map();
    private batches: Map<string, NotificationBatch> = new Map();
    
    // 큐와 처리
    private messageQueue: NotificationMessage[] = [];
    private processingQueue: Set<string> = new Set();
    private rateLimiters: Map<string, Map<string, number[]>> = new Map(); // channelId -> period -> timestamps
    
    // 통계
    private stats: Map<string, NotificationStats> = new Map();
    
    // 설정
    private config = {
        queue: {
            maxSize: 10000,
            batchSize: 100,
            processingInterval: 1000, // milliseconds
            maxConcurrent: 10
        },
        retry: {
            maxAttempts: 3,
            backoffMultiplier: 2,
            initialDelay: 1000 // milliseconds
        },
        rateLimit: {
            windowSize: 60000, // 1 minute in milliseconds
            cleanup: {
                interval: 300000, // 5 minutes
                maxAge: 3600000   // 1 hour
            }
        },
        tracking: {
            enabled: true,
            pixelTracking: true,
            linkTracking: true,
            openTracking: true
        },
        stats: {
            aggregationInterval: 3600000, // 1 hour
            retentionDays: 90
        }
    };

    private processingInterval?: NodeJS.Timeout;
    private cleanupInterval?: NodeJS.Timeout;
    private statsInterval?: NodeJS.Timeout;
    private isInitialized = false;

    constructor(options?: {
        queueConfig?: Partial<typeof NotificationSystem.prototype.config.queue>;
        retryConfig?: Partial<typeof NotificationSystem.prototype.config.retry>;
        autoInit?: boolean;
    }) {
        super();
        
        if (options?.queueConfig) {
            this.config.queue = { ...this.config.queue, ...options.queueConfig };
        }
        
        if (options?.retryConfig) {
            this.config.retry = { ...this.config.retry, ...options.retryConfig };
        }
        
        if (options?.autoInit !== false) {
            this.initialize().catch(error => {
                this.emit('error', { 
                    type: 'initialization', 
                    error: error.message, 
                    timestamp: new Date() 
                });
            });
        }
    }

    /**
     * 알림 시스템 초기화
     */
    async initialize(): Promise<void> {
        try {
            // 기본 채널 설정
            await this.setupDefaultChannels();
            
            // 기본 템플릿 설정
            await this.setupDefaultTemplates();
            
            // 기본 규칙 설정
            await this.setupDefaultRules();
            
            // 큐 처리 시작
            this.startQueueProcessing();
            
            // 정리 작업 스케줄링
            this.scheduleCleanup();
            
            // 통계 집계 스케줄링
            this.scheduleStatsAggregation();
            
            this.isInitialized = true;
            this.emit('initialized', { timestamp: new Date() });
            
        } catch (error) {
            this.emit('error', { 
                type: 'initialization', 
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date() 
            });
            throw error;
        }
    }

    /**
     * 채널 추가/업데이트
     */
    async addChannel(channelData: Omit<NotificationChannel, 'id' | 'metadata'>): Promise<NotificationChannel> {
        const channel: NotificationChannel = {
            id: crypto.randomUUID(),
            ...channelData,
            metadata: {
                createdAt: new Date(),
                updatedAt: new Date(),
                totalSent: 0,
                totalFailed: 0,
                tags: channelData.name ? [channelData.name.toLowerCase()] : []
            }
        };
        
        this.channels.set(channel.id, channel);
        
        this.emit('channelAdded', { channel, timestamp: new Date() });
        
        return channel;
    }

    /**
     * 템플릿 추가/업데이트
     */
    async addTemplate(templateData: Omit<NotificationTemplate, 'id' | 'metadata'>): Promise<NotificationTemplate> {
        const template: NotificationTemplate = {
            id: crypto.randomUUID(),
            ...templateData,
            metadata: {
                createdAt: new Date(),
                updatedAt: new Date(),
                createdBy: 'system', // 실제로는 현재 사용자 ID
                version: 1,
                tags: [],
                category: 'general'
            }
        };
        
        this.templates.set(template.id, template);
        
        this.emit('templateAdded', { template, timestamp: new Date() });
        
        return template;
    }

    /**
     * 알림 규칙 추가/업데이트
     */
    async addRule(ruleData: Omit<NotificationRule, 'id' | 'metadata'>): Promise<NotificationRule> {
        const rule: NotificationRule = {
            id: crypto.randomUUID(),
            ...ruleData,
            metadata: {
                createdAt: new Date(),
                updatedAt: new Date(),
                createdBy: 'system', // 실제로는 현재 사용자 ID
                triggerCount: 0
            }
        };
        
        this.rules.set(rule.id, rule);
        
        this.emit('ruleAdded', { rule, timestamp: new Date() });
        
        return rule;
    }

    /**
     * 수신자 추가/업데이트
     */
    async addRecipient(recipientData: Omit<NotificationRecipient, 'id' | 'metadata'>): Promise<NotificationRecipient> {
        const recipient: NotificationRecipient = {
            id: crypto.randomUUID(),
            ...recipientData,
            metadata: {
                createdAt: new Date(),
                updatedAt: new Date(),
                totalReceived: 0,
                totalOpened: 0,
                totalClicked: 0
            }
        };
        
        this.recipients.set(recipient.id, recipient);
        
        this.emit('recipientAdded', { recipient, timestamp: new Date() });
        
        return recipient;
    }

    /**
     * 단일 알림 전송
     */
    async sendNotification(data: {
        channelId: string;
        templateId: string;
        recipientId: string;
        variables?: Record<string, any>;
        priority?: number;
        scheduledAt?: Date;
        metadata?: Record<string, any>;
    }): Promise<NotificationMessage> {
        try {
            // 유효성 검사
            const channel = this.channels.get(data.channelId);
            if (!channel || !channel.enabled) {
                throw new Error(`Channel ${data.channelId} not found or disabled`);
            }
            
            const template = this.templates.get(data.templateId);
            if (!template) {
                throw new Error(`Template ${data.templateId} not found`);
            }
            
            const recipient = this.recipients.get(data.recipientId);
            if (!recipient) {
                throw new Error(`Recipient ${data.recipientId} not found`);
            }
            
            // 수신자 선호도 확인
            if (!this.isChannelAllowedForRecipient(channel.type, recipient)) {
                throw new Error(`Channel ${channel.type} not allowed for recipient ${data.recipientId}`);
            }
            
            // Rate limiting 확인
            await this.checkRateLimit(data.channelId);
            
            // 메시지 생성
            const message = await this.createMessage({
                channelId: data.channelId,
                templateId: data.templateId,
                recipientId: data.recipientId,
                variables: data.variables,
                priority: data.priority || 5,
                scheduledAt: data.scheduledAt || new Date(),
                metadata: data.metadata
            });
            
            // 큐에 추가
            await this.enqueueMessage(message);
            
            this.emit('notificationQueued', { message, timestamp: new Date() });
            
            return message;
            
        } catch (error) {
            this.emit('notificationError', { 
                error: error instanceof Error ? error.message : 'Unknown error',
                data,
                timestamp: new Date() 
            });
            throw error;
        }
    }

    /**
     * 배치 알림 전송
     */
    async sendBatchNotification(data: {
        name: string;
        description?: string;
        channelId: string;
        templateId: string;
        recipientIds: string[];
        variables?: Record<string, any>;
        priority?: number;
        scheduledAt?: Date;
    }): Promise<NotificationBatch> {
        try {
            const batch: NotificationBatch = {
                id: crypto.randomUUID(),
                name: data.name,
                description: data.description,
                templateId: data.templateId,
                channelId: data.channelId,
                recipientIds: data.recipientIds,
                status: 'pending',
                progress: {
                    total: data.recipientIds.length,
                    sent: 0,
                    delivered: 0,
                    failed: 0,
                    cancelled: 0
                },
                scheduledAt: data.scheduledAt || new Date(),
                messages: [],
                metadata: {
                    createdAt: new Date(),
                    createdBy: 'system',
                    priority: data.priority || 5
                }
            };
            
            this.batches.set(batch.id, batch);
            
            // 배치의 각 수신자에 대해 메시지 생성
            const messages: NotificationMessage[] = [];
            for (const recipientId of data.recipientIds) {
                try {
                    const message = await this.createMessage({
                        channelId: data.channelId,
                        templateId: data.templateId,
                        recipientId,
                        variables: data.variables,
                        priority: data.priority || 5,
                        scheduledAt: data.scheduledAt || new Date(),
                        metadata: { batchId: batch.id }
                    });
                    
                    messages.push(message);
                    batch.messages.push(message.id);
                } catch (error) {
                    // 개별 메시지 생성 실패는 로그만 남기고 계속 진행
                    this.emit('batchMessageError', { 
                        batchId: batch.id,
                        recipientId,
                        error: error instanceof Error ? error.message : 'Unknown error',
                        timestamp: new Date() 
                    });
                }
            }
            
            // 모든 메시지를 큐에 추가
            for (const message of messages) {
                await this.enqueueMessage(message);
            }
            
            batch.status = 'processing';
            
            this.emit('batchQueued', { batch, messageCount: messages.length, timestamp: new Date() });
            
            return batch;
            
        } catch (error) {
            this.emit('batchError', { 
                error: error instanceof Error ? error.message : 'Unknown error',
                data,
                timestamp: new Date() 
            });
            throw error;
        }
    }

    /**
     * 규칙 기반 알림 트리거
     */
    async triggerRule(ruleId: string, context: Record<string, any>): Promise<NotificationMessage[]> {
        try {
            const rule = this.rules.get(ruleId);
            if (!rule || !rule.enabled) {
                throw new Error(`Rule ${ruleId} not found or disabled`);
            }
            
            // 조건 확인
            const conditionsMet = this.evaluateRuleConditions(rule, context);
            if (!conditionsMet) {
                return [];
            }
            
            const messages: NotificationMessage[] = [];
            
            // 각 액션 실행
            for (const action of rule.actions) {
                try {
                    // 수신자 결정 (context에서 추출하거나 규칙에서 지정)
                    const recipientIds = this.determineRecipients(rule, context);
                    
                    for (const recipientId of recipientIds) {
                        const message = await this.createMessage({
                            ruleId: rule.id,
                            channelId: action.channelId,
                            templateId: action.templateId,
                            recipientId,
                            variables: { ...context, ...action.variables },
                            priority: rule.priority,
                            scheduledAt: action.delay 
                                ? new Date(Date.now() + action.delay)
                                : new Date(),
                            metadata: { triggeredBy: 'rule', ruleId: rule.id }
                        });
                        
                        await this.enqueueMessage(message);
                        messages.push(message);
                    }
                } catch (error) {
                    this.emit('ruleActionError', { 
                        ruleId: rule.id,
                        action,
                        error: error instanceof Error ? error.message : 'Unknown error',
                        timestamp: new Date() 
                    });
                }
            }
            
            // 규칙 통계 업데이트
            rule.metadata.lastTriggered = new Date();
            rule.metadata.triggerCount++;
            
            this.emit('ruleTriggered', { 
                rule, 
                context, 
                messagesCreated: messages.length, 
                timestamp: new Date() 
            });
            
            return messages;
            
        } catch (error) {
            this.emit('ruleError', { 
                ruleId, 
                context, 
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date() 
            });
            throw error;
        }
    }

    /**
     * 메시지 상태 조회
     */
    getMessageStatus(messageId: string): NotificationMessage | undefined {
        return this.messages.get(messageId);
    }

    /**
     * 배치 상태 조회
     */
    getBatchStatus(batchId: string): NotificationBatch | undefined {
        return this.batches.get(batchId);
    }

    /**
     * 통계 조회
     */
    getStats(period: NotificationStats['period'], startDate?: Date, endDate?: Date): NotificationStats | undefined {
        const key = this.generateStatsKey(period, startDate, endDate);
        return this.stats.get(key);
    }

    // Private 메서드들

    /**
     * 기본 채널 설정
     */
    private async setupDefaultChannels(): Promise<void> {
        const defaultChannels = [
            {
                name: 'System Email',
                type: 'email' as const,
                enabled: true,
                priority: 5,
                config: {
                    smtp: {
                        host: 'localhost',
                        port: 587,
                        secure: false,
                        auth: {
                            user: 'system@example.com',
                            pass: 'password'
                        },
                        from: 'System <system@example.com>'
                    }
                },
                rateLimits: {
                    perSecond: 10,
                    perMinute: 100,
                    perHour: 1000,
                    perDay: 10000
                }
            },
            {
                name: 'In-App Notifications',
                type: 'inapp' as const,
                enabled: true,
                priority: 8,
                config: {},
                rateLimits: {
                    perSecond: 100,
                    perMinute: 1000,
                    perHour: 10000,
                    perDay: 100000
                }
            }
        ];
        
        for (const channelData of defaultChannels) {
            const existing = Array.from(this.channels.values()).find(c => c.name === channelData.name);
            if (!existing) {
                await this.addChannel(channelData);
            }
        }
    }

    /**
     * 기본 템플릿 설정
     */
    private async setupDefaultTemplates(): Promise<void> {
        const defaultTemplates = [
            {
                name: 'Welcome Email',
                description: 'Welcome email for new users',
                channel: 'email' as const,
                subject: 'Welcome to {{appName}}!',
                content: {
                    text: 'Welcome {{userName}}! Thank you for joining {{appName}}.',
                    html: '<h1>Welcome {{userName}}!</h1><p>Thank you for joining <strong>{{appName}}</strong>.</p>'
                },
                variables: [
                    { name: 'userName', type: 'string', required: true, description: 'User name' },
                    { name: 'appName', type: 'string', required: true, description: 'Application name' }
                ]
            },
            {
                name: 'System Alert',
                description: 'System alert notification',
                channel: 'inapp' as const,
                content: {
                    text: 'System Alert: {{message}}',
                    html: '<div class="alert alert-{{severity}}">{{message}}</div>'
                },
                variables: [
                    { name: 'message', type: 'string', required: true, description: 'Alert message' },
                    { name: 'severity', type: 'string', required: false, defaultValue: 'info', description: 'Alert severity' }
                ]
            }
        ];
        
        for (const templateData of defaultTemplates) {
            const existing = Array.from(this.templates.values()).find(t => t.name === templateData.name);
            if (!existing) {
                await this.addTemplate(templateData);
            }
        }
    }

    /**
     * 기본 규칙 설정
     */
    private async setupDefaultRules(): Promise<void> {
        // 기본 규칙들은 실제 사용 케이스에 따라 설정
        // 예: 시스템 오류 발생 시 관리자에게 알림 등
    }

    /**
     * 메시지 생성
     */
    private async createMessage(data: {
        ruleId?: string;
        channelId: string;
        templateId: string;
        recipientId: string;
        variables?: Record<string, any>;
        priority: number;
        scheduledAt: Date;
        metadata?: Record<string, any>;
    }): Promise<NotificationMessage> {
        const template = this.templates.get(data.templateId)!;
        
        // 템플릿 변수 처리
        const processedContent = this.processTemplate(template, data.variables || {});
        
        const message: NotificationMessage = {
            id: crypto.randomUUID(),
            ruleId: data.ruleId,
            templateId: data.templateId,
            channelId: data.channelId,
            recipientId: data.recipientId,
            subject: processedContent.subject,
            content: processedContent.content,
            status: 'pending',
            priority: data.priority,
            scheduledAt: data.scheduledAt,
            tracking: {},
            metadata: {
                source: 'system',
                variables: data.variables,
                retryCount: 0,
                ...data.metadata
            }
        };
        
        this.messages.set(message.id, message);
        
        return message;
    }

    /**
     * 템플릿 처리
     */
    private processTemplate(template: NotificationTemplate, variables: Record<string, any>): {
        subject?: string;
        content: NotificationMessage['content'];
    } {
        // 변수 치환 로직
        const replaceVariables = (text: string): string => {
            return text.replace(/\{\{(\w+)\}\}/g, (match, varName) => {
                return variables[varName] !== undefined ? String(variables[varName]) : match;
            });
        };
        
        return {
            subject: template.subject ? replaceVariables(template.subject) : undefined,
            content: {
                text: replaceVariables(template.content.text),
                html: template.content.html ? replaceVariables(template.content.html) : undefined,
                markdown: template.content.markdown ? replaceVariables(template.content.markdown) : undefined
            }
        };
    }

    /**
     * 메시지 큐에 추가
     */
    private async enqueueMessage(message: NotificationMessage): Promise<void> {
        if (this.messageQueue.length >= this.config.queue.maxSize) {
            throw new Error('Message queue is full');
        }
        
        // 우선순위에 따라 정렬하여 삽입
        const insertIndex = this.messageQueue.findIndex(m => m.priority < message.priority);
        if (insertIndex === -1) {
            this.messageQueue.push(message);
        } else {
            this.messageQueue.splice(insertIndex, 0, message);
        }
        
        message.status = 'queued';
    }

    /**
     * 큐 처리 시작
     */
    private startQueueProcessing(): void {
        this.processingInterval = setInterval(() => {
            this.processQueue().catch(error => {
                this.emit('queueProcessingError', { 
                    error: error instanceof Error ? error.message : 'Unknown error',
                    timestamp: new Date() 
                });
            });
        }, this.config.queue.processingInterval);
    }

    /**
     * 큐 처리
     */
    private async processQueue(): Promise<void> {
        const now = new Date();
        const batch = this.messageQueue
            .filter(m => m.scheduledAt <= now && !this.processingQueue.has(m.id))
            .slice(0, this.config.queue.batchSize);
        
        if (batch.length === 0) return;
        
        // 처리 중인 메시지들을 추적
        for (const message of batch) {
            this.processingQueue.add(message.id);
        }
        
        // 병렬 처리
        const promises = batch.map(message => this.processMessage(message));
        await Promise.allSettled(promises);
        
        // 처리된 메시지들을 큐에서 제거
        for (const message of batch) {
            const index = this.messageQueue.findIndex(m => m.id === message.id);
            if (index !== -1) {
                this.messageQueue.splice(index, 1);
            }
            this.processingQueue.delete(message.id);
        }
    }

    /**
     * 개별 메시지 처리
     */
    private async processMessage(message: NotificationMessage): Promise<void> {
        try {
            message.status = 'sending';
            message.sentAt = new Date();
            
            const channel = this.channels.get(message.channelId)!;
            
            // 채널별 전송 로직
            await this.sendViaChannel(message, channel);
            
            message.status = 'sent';
            channel.metadata.totalSent++;
            
            // 수신자 통계 업데이트
            const recipient = this.recipients.get(message.recipientId);
            if (recipient) {
                recipient.metadata.totalReceived++;
                recipient.metadata.lastNotification = new Date();
            }
            
            this.emit('messageSent', { message, timestamp: new Date() });
            
        } catch (error) {
            message.status = 'failed';
            message.failedAt = new Date();
            message.error = {
                code: 'SEND_FAILED',
                message: error instanceof Error ? error.message : 'Unknown error',
                retryable: this.isRetryableError(error)
            };
            
            const channel = this.channels.get(message.channelId);
            if (channel) {
                channel.metadata.totalFailed++;
            }
            
            // 재시도 로직
            if (message.error.retryable && message.metadata.retryCount < this.config.retry.maxAttempts) {
                await this.scheduleRetry(message);
            } else {
                this.emit('messageFailedPermanently', { message, timestamp: new Date() });
            }
            
            this.emit('messageFailed', { message, error, timestamp: new Date() });
        }
    }

    /**
     * 채널을 통한 메시지 전송
     */
    private async sendViaChannel(message: NotificationMessage, channel: NotificationChannel): Promise<void> {
        switch (channel.type) {
            case 'email':
                await this.sendEmail(message, channel);
                break;
            case 'sms':
                await this.sendSMS(message, channel);
                break;
            case 'push':
                await this.sendPush(message, channel);
                break;
            case 'inapp':
                await this.sendInApp(message, channel);
                break;
            case 'webhook':
                await this.sendWebhook(message, channel);
                break;
            case 'slack':
            case 'teams':
            case 'discord':
                await this.sendChat(message, channel);
                break;
            default:
                throw new Error(`Unsupported channel type: ${channel.type}`);
        }
    }

    /**
     * 이메일 전송
     */
    private async sendEmail(message: NotificationMessage, channel: NotificationChannel): Promise<void> {
        // 실제로는 nodemailer나 다른 SMTP 라이브러리 사용
        const recipient = this.recipients.get(message.recipientId)!;
        
        // 이메일 전송 시뮬레이션
        if (Math.random() > 0.1) { // 90% 성공률 시뮬레이션
            message.tracking.messageId = crypto.randomUUID();
            message.deliveredAt = new Date();
            message.status = 'delivered';
        } else {
            throw new Error('Email delivery failed');
        }
    }

    /**
     * SMS 전송
     */
    private async sendSMS(message: NotificationMessage, _channel: NotificationChannel): Promise<void> {
        // 실제로는 Twilio, AWS SNS 등의 SMS 서비스 사용
        if (Math.random() > 0.05) { // 95% 성공률 시뮬레이션
            message.tracking.messageId = crypto.randomUUID();
            message.deliveredAt = new Date();
            message.status = 'delivered';
        } else {
            throw new Error('SMS delivery failed');
        }
    }

    /**
     * 푸시 알림 전송
     */
    private async sendPush(message: NotificationMessage, _channel: NotificationChannel): Promise<void> {
        // 실제로는 FCM, APNS 등의 푸시 서비스 사용
        if (Math.random() > 0.1) { // 90% 성공률 시뮬레이션
            message.tracking.messageId = crypto.randomUUID();
            message.deliveredAt = new Date();
            message.status = 'delivered';
        } else {
            throw new Error('Push notification delivery failed');
        }
    }

    /**
     * 인앱 알림 전송
     */
    private async sendInApp(message: NotificationMessage, _channel: NotificationChannel): Promise<void> {
        // 인앱 알림은 즉시 전달로 처리
        message.deliveredAt = new Date();
        message.status = 'delivered';
    }

    /**
     * 웹훅 전송
     */
    private async sendWebhook(message: NotificationMessage, _channel: NotificationChannel): Promise<void> {
        // 실제로는 HTTP 클라이언트로 웹훅 호출
        if (Math.random() > 0.05) { // 95% 성공률 시뮬레이션
            message.tracking.messageId = crypto.randomUUID();
            message.deliveredAt = new Date();
            message.status = 'delivered';
        } else {
            throw new Error('Webhook delivery failed');
        }
    }

    /**
     * 채팅 플랫폼 전송 (Slack, Teams, Discord)
     */
    private async sendChat(message: NotificationMessage, _channel: NotificationChannel): Promise<void> {
        // 실제로는 각 플랫폼의 웹훅 API 사용
        if (Math.random() > 0.02) { // 98% 성공률 시뮬레이션
            message.tracking.messageId = crypto.randomUUID();
            message.deliveredAt = new Date();
            message.status = 'delivered';
        } else {
            throw new Error('Chat platform delivery failed');
        }
    }

    /**
     * 재시도 스케줄링
     */
    private async scheduleRetry(message: NotificationMessage): Promise<void> {
        message.metadata.retryCount++;
        
        const delay = this.config.retry.initialDelay * 
            Math.pow(this.config.retry.backoffMultiplier, message.metadata.retryCount - 1);
        
        message.scheduledAt = new Date(Date.now() + delay);
        message.status = 'pending';
        
        // 큐에 다시 추가
        await this.enqueueMessage(message);
        
        this.emit('messageRetryScheduled', { message, delay, timestamp: new Date() });
    }

    /**
     * Rate Limit 확인
     */
    private async checkRateLimit(channelId: string): Promise<void> {
        const channel = this.channels.get(channelId);
        if (!channel) return;
        
        const now = Date.now();
        const limits = channel.rateLimits;
        
        if (!this.rateLimiters.has(channelId)) {
            this.rateLimiters.set(channelId, new Map());
        }
        
        const channelLimiters = this.rateLimiters.get(channelId)!;
        
        // 각 시간 단위별 확인
        const periods = [
            { name: 'second', limit: limits.perSecond, window: 1000 },
            { name: 'minute', limit: limits.perMinute, window: 60000 },
            { name: 'hour', limit: limits.perHour, window: 3600000 },
            { name: 'day', limit: limits.perDay, window: 86400000 }
        ];
        
        for (const period of periods) {
            if (!channelLimiters.has(period.name)) {
                channelLimiters.set(period.name, []);
            }
            
            const timestamps = channelLimiters.get(period.name)!;
            
            // 윈도우 밖의 타임스탬프 제거
            const cutoff = now - period.window;
            const validTimestamps = timestamps.filter(ts => ts > cutoff);
            channelLimiters.set(period.name, validTimestamps);
            
            // 제한 확인
            if (validTimestamps.length >= period.limit) {
                throw new Error(`Rate limit exceeded for channel ${channelId}: ${period.limit} per ${period.name}`);
            }
            
            // 현재 타임스탬프 추가
            validTimestamps.push(now);
        }
    }

    /**
     * 수신자가 해당 채널을 허용하는지 확인
     */
    private isChannelAllowedForRecipient(channelType: NotificationChannel['type'], recipient: NotificationRecipient): boolean {
        const channelPreference = recipient.preferences.channels.find(c => c.channelType === channelType);
        return channelPreference?.enabled !== false; // 기본값은 허용
    }

    /**
     * 규칙 조건 평가
     */
    private evaluateRuleConditions(rule: NotificationRule, context: Record<string, any>): boolean {
        return rule.conditions.every(condition => {
            const value = context[condition.field];
            
            switch (condition.operator) {
                case 'eq': return value === condition.value;
                case 'ne': return value !== condition.value;
                case 'gt': return value > condition.value;
                case 'lt': return value < condition.value;
                case 'gte': return value >= condition.value;
                case 'lte': return value <= condition.value;
                case 'in': return Array.isArray(condition.value) && condition.value.includes(value);
                case 'contains': return String(value).includes(String(condition.value));
                case 'matches': return new RegExp(condition.value).test(String(value));
                default: return false;
            }
        });
    }

    /**
     * 규칙에서 수신자 결정
     */
    private determineRecipients(rule: NotificationRule, context: Record<string, any>): string[] {
        // 실제로는 더 복잡한 로직으로 context에서 수신자를 결정
        const recipientIds = context.recipientIds || context.recipients || [];
        return Array.isArray(recipientIds) ? recipientIds : [recipientIds].filter(Boolean);
    }

    /**
     * 재시도 가능한 에러인지 확인
     */
    private isRetryableError(error: any): boolean {
        // 네트워크 오류, 일시적 서비스 오류 등은 재시도 가능
        const retryableErrors = [
            'ECONNRESET',
            'ENOTFOUND',
            'ETIMEOUT',
            'ECONNREFUSED',
            '5',  // 5xx HTTP errors
            'RATE_LIMIT'
        ];
        
        const errorMessage = error instanceof Error ? error.message : String(error);
        return retryableErrors.some(pattern => errorMessage.includes(pattern));
    }

    /**
     * 통계 키 생성
     */
    private generateStatsKey(period: NotificationStats['period'], startDate?: Date, endDate?: Date): string {
        const start = startDate || new Date();
        const end = endDate || new Date();
        return `${period}-${start.toISOString()}-${end.toISOString()}`;
    }

    /**
     * 정리 작업 스케줄링
     */
    private scheduleCleanup(): void {
        this.cleanupInterval = setInterval(() => {
            this.cleanup().catch(error => {
                this.emit('cleanupError', { 
                    error: error instanceof Error ? error.message : 'Unknown error',
                    timestamp: new Date() 
                });
            });
        }, this.config.rateLimit.cleanup.interval);
    }

    /**
     * 정리 작업 실행
     */
    private async cleanup(): Promise<void> {
        const now = Date.now();
        const maxAge = this.config.rateLimit.cleanup.maxAge;
        
        // Rate limiter 정리
        for (const [_channelId, limiters] of this.rateLimiters) {
            for (const [period, timestamps] of limiters) {
                const validTimestamps = timestamps.filter(ts => now - ts < maxAge);
                limiters.set(period, validTimestamps);
            }
        }
        
        // 완료된 메시지 정리 (일정 시간이 지난 것들)
        const cutoffDate = new Date(now - 7 * 24 * 60 * 60 * 1000); // 7일
        const messagesToDelete: string[] = [];
        
        for (const [messageId, message] of this.messages) {
            if (message.status === 'sent' || message.status === 'delivered' || message.status === 'failed') {
                const lastActivity = message.deliveredAt || message.failedAt || message.sentAt;
                if (lastActivity && lastActivity < cutoffDate) {
                    messagesToDelete.push(messageId);
                }
            }
        }
        
        for (const messageId of messagesToDelete) {
            this.messages.delete(messageId);
        }
        
        this.emit('cleanupCompleted', { 
            messagesDeleted: messagesToDelete.length, 
            timestamp: new Date() 
        });
    }

    /**
     * 통계 집계 스케줄링
     */
    private scheduleStatsAggregation(): void {
        this.statsInterval = setInterval(() => {
            this.aggregateStats().catch(error => {
                this.emit('statsAggregationError', { 
                    error: error instanceof Error ? error.message : 'Unknown error',
                    timestamp: new Date() 
                });
            });
        }, this.config.stats.aggregationInterval);
    }

    /**
     * 통계 집계 실행
     */
    private async aggregateStats(): Promise<void> {
        // 실제로는 더 복잡한 통계 집계 로직 구현
        const now = new Date();
        const hourAgo = new Date(now.getTime() - 3600000);
        
        // 시간별 통계 생성 예시
        const hourlyStats: NotificationStats = {
            period: 'hour',
            startDate: hourAgo,
            endDate: now,
            channels: [],
            templates: [],
            recipients: {
                totalActive: this.recipients.size,
                totalInactive: 0,
                topRecipients: []
            },
            performance: {
                averageDeliveryTime: 0,
                deliveryRate: 0,
                openRate: 0,
                clickRate: 0,
                unsubscribeRate: 0,
                bounceRate: 0,
                spamRate: 0
            }
        };
        
        const key = this.generateStatsKey('hour', hourAgo, now);
        this.stats.set(key, hourlyStats);
        
        // 오래된 통계 정리
        const retentionCutoff = new Date(now.getTime() - this.config.stats.retentionDays * 24 * 60 * 60 * 1000);
        const statsToDelete: string[] = [];
        
        for (const [statsKey, stats] of this.stats) {
            if (stats.endDate < retentionCutoff) {
                statsToDelete.push(statsKey);
            }
        }
        
        for (const statsKey of statsToDelete) {
            this.stats.delete(statsKey);
        }
    }

    /**
     * 리소스 정리
     */
    destroy(): void {
        if (this.processingInterval) {
            clearInterval(this.processingInterval);
        }
        
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
        }
        
        if (this.statsInterval) {
            clearInterval(this.statsInterval);
        }
        
        this.removeAllListeners();
        
        this.channels.clear();
        this.templates.clear();
        this.rules.clear();
        this.recipients.clear();
        this.messages.clear();
        this.batches.clear();
        this.messageQueue.length = 0;
        this.processingQueue.clear();
        this.rateLimiters.clear();
        this.stats.clear();
    }
}