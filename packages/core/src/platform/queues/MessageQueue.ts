/**
 * @fileoverview Message Queue Infrastructure Implementation
 * @module @universal-workflow-engine/core/platform/queues
 */

import { ConsoleLogger } from '../../utils/Logger';
import { AsyncResult, LogLevel } from '@universal-workflow-engine/types';
import { EventEmitter } from 'events';

export interface QueueMessage {
  id: string;
  topic: string;
  data: any;
  priority: number;
  timestamp: number;
  ttl?: number;
  retries?: number;
  headers?: Record<string, string>;
}

export interface QueueConfig {
  maxSize?: number;
  maxRetries?: number;
  defaultTTL?: number;
  ackTimeout?: number;
  persistentMode?: boolean;
  durability?: boolean;
  clustering?: boolean;
}

export interface QueueStats {
  totalMessages: number;
  pendingMessages: number;
  processedMessages: number;
  failedMessages: number;
  averageProcessingTime: number;
}

export interface MessageHandler {
  (message: QueueMessage): Promise<void>;
}

export abstract class BaseMessageQueue extends EventEmitter {
  protected readonly logger: ConsoleLogger;
  protected readonly config: Required<QueueConfig>;
  protected handlers: Map<string, MessageHandler[]> = new Map();
  protected stats: QueueStats;
  protected isInitialized = false;
  protected isShuttingDown = false;

  constructor(config: QueueConfig = {}) {
    super();
    
    this.config = {
      maxSize: config.maxSize || 10000,
      maxRetries: config.maxRetries || 3,
      defaultTTL: config.defaultTTL || 3600000, // 1 hour
      ackTimeout: config.ackTimeout || 30000,
      persistentMode: config.persistentMode ?? false,
      durability: config.durability ?? false,
      clustering: config.clustering ?? false,
      ...config
    };

    this.logger = new ConsoleLogger('MessageQueue', LogLevel.INFO);
    this.stats = this.initializeStats();
  }

  public abstract initialize(): Promise<void>;
  public abstract shutdown(): Promise<void>;
  public abstract publish(topic: string, data: any, options?: Partial<QueueMessage>): Promise<AsyncResult<string>>;
  public abstract subscribe(topic: string, handler: MessageHandler): Promise<AsyncResult<void>>;
  public abstract unsubscribe(topic: string, handler?: MessageHandler): Promise<AsyncResult<void>>;

  public getStats(): QueueStats {
    return { ...this.stats };
  }

  public getHandlerCount(topic: string): number {
    return this.handlers.get(topic)?.length || 0;
  }

  public getTopics(): string[] {
    return Array.from(this.handlers.keys());
  }

  protected addHandler(topic: string, handler: MessageHandler): void {
    if (!this.handlers.has(topic)) {
      this.handlers.set(topic, []);
    }
    this.handlers.get(topic)!.push(handler);
  }

  protected removeHandler(topic: string, handler?: MessageHandler): void {
    const topicHandlers = this.handlers.get(topic);
    if (!topicHandlers) return;

    if (handler) {
      const index = topicHandlers.indexOf(handler);
      if (index >= 0) {
        topicHandlers.splice(index, 1);
      }
    } else {
      topicHandlers.length = 0;
    }

    if (topicHandlers.length === 0) {
      this.handlers.delete(topic);
    }
  }

  protected async processMessage(message: QueueMessage): Promise<void> {
    const handlers = this.handlers.get(message.topic);
    if (!handlers || handlers.length === 0) {
      this.logger.warn(`No handlers for topic: ${message.topic}`);
      return;
    }

    const startTime = Date.now();

    try {
      await Promise.all(handlers.map(handler => handler(message)));
      
      this.stats.processedMessages++;
      const processingTime = Date.now() - startTime;
      this.updateAverageProcessingTime(processingTime);
      
      this.logger.debug(`Message ${message.id} processed successfully`);
      this.emit('messageProcessed', message, processingTime);
    } catch (error) {
      this.stats.failedMessages++;
      this.logger.error(`Failed to process message ${message.id}:`, error as Error);
      this.emit('messageError', message, error);
      
      // Handle retry logic
      if (message.retries && message.retries > 0) {
        message.retries--;
        await this.requeueMessage(message);
      }
    }
  }

  protected abstract requeueMessage(message: QueueMessage): Promise<void>;

  protected createMessage(topic: string, data: any, options: Partial<QueueMessage> = {}): QueueMessage {
    return {
      id: options.id || this.generateMessageId(),
      topic,
      data,
      priority: options.priority || 0,
      timestamp: options.timestamp || Date.now(),
      ttl: options.ttl || this.config.defaultTTL,
      retries: options.retries ?? this.config.maxRetries,
      headers: options.headers || {}
    };
  }

  protected generateMessageId(): string {
    return `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  protected isMessageExpired(message: QueueMessage): boolean {
    if (!message.ttl) return false;
    return Date.now() > message.timestamp + message.ttl;
  }

  private updateAverageProcessingTime(processingTime: number): void {
    const totalProcessed = this.stats.processedMessages;
    this.stats.averageProcessingTime = 
      (this.stats.averageProcessingTime * (totalProcessed - 1) + processingTime) / totalProcessed;
  }

  private initializeStats(): QueueStats {
    return {
      totalMessages: 0,
      pendingMessages: 0,
      processedMessages: 0,
      failedMessages: 0,
      averageProcessingTime: 0
    };
  }
}

/**
 * Memory-based Message Queue
 */
export class MemoryMessageQueue extends BaseMessageQueue {
  private messageQueue: Map<string, QueueMessage[]> = new Map();
  private processing = false;
  private processingInterval: NodeJS.Timeout | null = null;

  public async initialize(): Promise<void> {
    if (this.isInitialized) {
      this.logger.warn('Memory message queue already initialized');
      return;
    }

    this.logger.info('Initializing memory message queue...');

    this.startProcessing();
    this.isInitialized = true;
    
    this.logger.info('Memory message queue initialized');
    this.emit('initialized');
  }

  public async shutdown(): Promise<void> {
    if (!this.isInitialized || this.isShuttingDown) {
      return;
    }

    this.logger.info('Shutting down memory message queue...');
    this.isShuttingDown = true;

    this.stopProcessing();
    this.messageQueue.clear();
    
    this.isInitialized = false;
    this.logger.info('Memory message queue shut down');
    this.emit('shutdown');
  }

  public async publish(topic: string, data: any, options: Partial<QueueMessage> = {}): Promise<AsyncResult<string>> {
    if (!this.isInitialized) {
      return { success: false, error: new Error('Queue not initialized') };
    }

    if (this.isShuttingDown) {
      return { success: false, error: new Error('Queue is shutting down') };
    }

    try {
      const message = this.createMessage(topic, data, options);

      if (!this.messageQueue.has(topic)) {
        this.messageQueue.set(topic, []);
      }

      const topicQueue = this.messageQueue.get(topic)!;
      
      // Check queue size limit
      if (topicQueue.length >= this.config.maxSize) {
        return { success: false, error: new Error('Queue size limit exceeded') };
      }

      topicQueue.push(message);
      topicQueue.sort((a, b) => b.priority - a.priority);

      this.stats.totalMessages++;
      this.stats.pendingMessages++;

      this.logger.debug(`Message published to topic ${topic}: ${message.id}`);
      this.emit('messagePublished', message);

      return { success: true, value: message.id };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  public async subscribe(topic: string, handler: MessageHandler): Promise<AsyncResult<void>> {
    if (!this.isInitialized) {
      return { success: false, error: new Error('Queue not initialized') };
    }

    try {
      this.addHandler(topic, handler);
      this.logger.info(`Subscribed to topic: ${topic}`);
      this.emit('subscribed', topic);
      return { success: true, value: undefined };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  public async unsubscribe(topic: string, handler?: MessageHandler): Promise<AsyncResult<void>> {
    try {
      this.removeHandler(topic, handler);
      this.logger.info(`Unsubscribed from topic: ${topic}`);
      this.emit('unsubscribed', topic);
      return { success: true, value: undefined };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  protected async requeueMessage(message: QueueMessage): Promise<void> {
    const topicQueue = this.messageQueue.get(message.topic);
    if (topicQueue) {
      topicQueue.unshift(message); // Add to front for retry
      this.logger.debug(`Message ${message.id} requeued for retry`);
    }
  }

  private startProcessing(): void {
    this.processing = true;
    this.processingInterval = setInterval(() => {
      this.processMessages();
    }, 100);
  }

  private stopProcessing(): void {
    this.processing = false;
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = null;
    }
  }

  private async processMessages(): Promise<void> {
    if (!this.processing || this.isShuttingDown) {
      return;
    }

    for (const [, messages] of this.messageQueue.entries()) {
      while (messages.length > 0) {
        const message = messages.shift()!;
        
        // Check if message is expired
        if (this.isMessageExpired(message)) {
          this.logger.debug(`Message ${message.id} expired, discarding`);
          this.stats.pendingMessages--;
          continue;
        }

        this.stats.pendingMessages--;
        await this.processMessage(message);
      }
    }
  }
}

/**
 * Event-based Message Queue (Browser/Node.js EventEmitter)
 */
export class EventMessageQueue extends BaseMessageQueue {
  private eventEmitter: EventEmitter;

  constructor(config: QueueConfig = {}) {
    super(config);
    this.eventEmitter = new EventEmitter();
    this.eventEmitter.setMaxListeners(1000); // Increase limit for many subscriptions
  }

  public async initialize(): Promise<void> {
    if (this.isInitialized) {
      this.logger.warn('Event message queue already initialized');
      return;
    }

    this.logger.info('Initializing event message queue...');
    this.isInitialized = true;
    
    this.logger.info('Event message queue initialized');
    this.emit('initialized');
  }

  public async shutdown(): Promise<void> {
    if (!this.isInitialized || this.isShuttingDown) {
      return;
    }

    this.logger.info('Shutting down event message queue...');
    this.isShuttingDown = true;

    this.eventEmitter.removeAllListeners();
    this.handlers.clear();
    
    this.isInitialized = false;
    this.logger.info('Event message queue shut down');
    this.emit('shutdown');
  }

  public async publish(topic: string, data: any, options: Partial<QueueMessage> = {}): Promise<AsyncResult<string>> {
    if (!this.isInitialized) {
      return { success: false, error: new Error('Queue not initialized') };
    }

    if (this.isShuttingDown) {
      return { success: false, error: new Error('Queue is shutting down') };
    }

    try {
      const message = this.createMessage(topic, data, options);

      this.stats.totalMessages++;
      this.stats.pendingMessages++;

      // Emit the message immediately
      setImmediate(() => {
        this.eventEmitter.emit(topic, message);
      });

      this.logger.debug(`Message published to topic ${topic}: ${message.id}`);
      this.emit('messagePublished', message);

      return { success: true, value: message.id };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  public async subscribe(topic: string, handler: MessageHandler): Promise<AsyncResult<void>> {
    if (!this.isInitialized) {
      return { success: false, error: new Error('Queue not initialized') };
    }

    try {
      const wrappedHandler = async (message: QueueMessage) => {
        this.stats.pendingMessages--;
        await this.processMessage(message);
      };

      this.addHandler(topic, handler);
      this.eventEmitter.on(topic, wrappedHandler);

      this.logger.info(`Subscribed to topic: ${topic}`);
      this.emit('subscribed', topic);
      return { success: true, value: undefined };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  public async unsubscribe(topic: string, handler?: MessageHandler): Promise<AsyncResult<void>> {
    try {
      this.removeHandler(topic, handler);
      
      if (!handler) {
        this.eventEmitter.removeAllListeners(topic);
      }

      this.logger.info(`Unsubscribed from topic: ${topic}`);
      this.emit('unsubscribed', topic);
      return { success: true, value: undefined };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  protected async requeueMessage(message: QueueMessage): Promise<void> {
    // For event-based queue, we re-emit the message
    setTimeout(() => {
      if (!this.isShuttingDown) {
        this.eventEmitter.emit(message.topic, message);
        this.logger.debug(`Message ${message.id} requeued for retry`);
      }
    }, 1000); // 1 second delay for retry
  }
}

/**
 * Kafka Message Queue (Server environments)
 */
export class KafkaMessageQueue extends BaseMessageQueue {
  private kafkaClient: any = null;
  private producer: any = null;
  private consumer: any = null;
  private isConnected = false;

  constructor(config: QueueConfig & { brokers?: string[]; clientId?: string } = {}) {
    super(config);
    // Kafka configuration would go here
  }

  public async initialize(): Promise<void> {
    if (this.isInitialized) {
      this.logger.warn('Kafka message queue already initialized');
      return;
    }

    this.logger.info('Initializing Kafka message queue...');

    try {
      // Initialize Kafka client (mock implementation)
      this.kafkaClient = { connected: true }; // Mock
      this.producer = { connected: true }; // Mock
      this.consumer = { connected: true }; // Mock
      this.isConnected = true;

      this.isInitialized = true;
      this.logger.info('Kafka message queue initialized');
      this.emit('initialized');
    } catch (error) {
      this.logger.error('Failed to initialize Kafka:', error as Error);
      throw error;
    }
  }

  public async shutdown(): Promise<void> {
    if (!this.isInitialized || this.isShuttingDown) {
      return;
    }

    this.logger.info('Shutting down Kafka message queue...');
    this.isShuttingDown = true;

    try {
      if (this.producer) {
        // await this.producer.disconnect();
      }
      if (this.consumer) {
        // await this.consumer.disconnect();
      }
      if (this.kafkaClient) {
        // await this.kafkaClient.disconnect();
      }

      this.isConnected = false;
      this.isInitialized = false;
      this.logger.info('Kafka message queue shut down');
      this.emit('shutdown');
    } catch (error) {
      this.logger.error('Error shutting down Kafka:', error as Error);
      throw error;
    }
  }

  public async publish(topic: string, data: any, options: Partial<QueueMessage> = {}): Promise<AsyncResult<string>> {
    if (!this.isInitialized || !this.isConnected) {
      return { success: false, error: new Error('Kafka not connected') };
    }

    try {
      const message = this.createMessage(topic, data, options);

      // Mock Kafka producer send
      // await this.producer.send({
      //   topic,
      //   messages: [{ value: JSON.stringify(message) }]
      // });

      this.stats.totalMessages++;
      this.logger.debug(`Message published to Kafka topic ${topic}: ${message.id}`);
      this.emit('messagePublished', message);

      return { success: true, value: message.id };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  public async subscribe(topic: string, handler: MessageHandler): Promise<AsyncResult<void>> {
    if (!this.isInitialized || !this.isConnected) {
      return { success: false, error: new Error('Kafka not connected') };
    }

    try {
      this.addHandler(topic, handler);

      // Mock Kafka consumer subscription
      // await this.consumer.subscribe({ topic });
      // this.consumer.run({
      //   eachMessage: async ({ message }) => {
      //     const parsedMessage = JSON.parse(message.value.toString());
      //     await this.processMessage(parsedMessage);
      //   }
      // });

      this.logger.info(`Subscribed to Kafka topic: ${topic}`);
      this.emit('subscribed', topic);
      return { success: true, value: undefined };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  public async unsubscribe(topic: string, handler?: MessageHandler): Promise<AsyncResult<void>> {
    try {
      this.removeHandler(topic, handler);
      
      // Mock Kafka unsubscribe
      // if (!this.handlers.has(topic)) {
      //   await this.consumer.unsubscribe(topic);
      // }

      this.logger.info(`Unsubscribed from Kafka topic: ${topic}`);
      this.emit('unsubscribed', topic);
      return { success: true, value: undefined };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  protected async requeueMessage(message: QueueMessage): Promise<void> {
    // For Kafka, we would typically publish to a retry topic
    // await this.publish(`${message.topic}-retry`, message.data, message);
    this.logger.debug(`Message ${message.id} sent to retry topic`);
  }
}