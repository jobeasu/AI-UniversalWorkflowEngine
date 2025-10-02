/**
 * @fileoverview Event Bus for application-wide event communication
 * @module @universal-workflow-engine/core/events
 */

import { Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';

/**
 * Event interface
 */
export interface Event {
  type: string;
  payload?: any;
  timestamp?: Date;
  source?: string;
  correlationId?: string;
  metadata?: Record<string, any>;
}

/**
 * Event handler function
 */
export type EventHandler<T = any> = (event: Event & { payload: T }) => void | Promise<void>;

/**
 * Event subscription
 */
export interface EventSubscription {
  id: string;
  type: string;
  handler: EventHandler;
  options: EventSubscriptionOptions;
  active: boolean;
}

/**
 * Event subscription options
 */
export interface EventSubscriptionOptions {
  once?: boolean;
  priority?: number;
  filter?: (event: Event) => boolean;
  context?: any;
  errorHandler?: (error: Error, event: Event) => void;
}

/**
 * Event bus configuration
 */
export interface EventBusConfig {
  enableLogging?: boolean;
  enableMetrics?: boolean;
  maxListeners?: number;
  enableWildcards?: boolean;
  enableMiddleware?: boolean;
}

/**
 * Event middleware function
 */
export type EventMiddleware = (event: Event, next: () => void) => void;

/**
 * Event metrics
 */
export interface EventMetrics {
  totalEvents: number;
  eventsByType: Map<string, number>;
  totalSubscriptions: number;
  subscriptionsByType: Map<string, number>;
  errors: number;
}

/**
 * Universal event bus for application-wide event communication
 */
export class EventBus {
  private readonly config: Required<EventBusConfig>;
  private readonly logger: Logger;
  private readonly subscriptions: Map<string, Map<string, EventSubscription>>;
  private readonly wildcardSubscriptions: Map<string, EventSubscription>;
  private readonly middleware: EventMiddleware[];
  private readonly metrics: EventMetrics;
  private subscriptionCounter: number = 0;

  constructor(config: EventBusConfig = {}) {
    this.config = {
      enableLogging: true,
      enableMetrics: true,
      maxListeners: 100,
      enableWildcards: true,
      enableMiddleware: true,
      ...config
    };

    this.logger = createLogger('EventBus');
    this.subscriptions = new Map();
    this.wildcardSubscriptions = new Map();
    this.middleware = [];
    this.metrics = {
      totalEvents: 0,
      eventsByType: new Map(),
      totalSubscriptions: 0,
      subscriptionsByType: new Map(),
      errors: 0
    };
  }

  /**
   * Subscribe to events
   */
  public subscribe<T = any>(
    type: string,
    handler: EventHandler<T>,
    options: EventSubscriptionOptions = {}
  ): string {
    const subscriptionId = this.generateSubscriptionId();
    
    const subscription: EventSubscription = {
      id: subscriptionId,
      type,
      handler: handler as EventHandler,
      options: {
        priority: 0,
        ...options
      },
      active: true
    };

    // Check max listeners limit
    const existingSubscriptions = this.subscriptions.get(type);
    if (existingSubscriptions && existingSubscriptions.size >= this.config.maxListeners) {
      throw new Error(`Maximum listeners exceeded for event type: ${type}`);
    }

    // Add to appropriate subscription map
    if (this.config.enableWildcards && this.isWildcardPattern(type)) {
      this.wildcardSubscriptions.set(subscriptionId, subscription);
    } else {
      if (!this.subscriptions.has(type)) {
        this.subscriptions.set(type, new Map());
      }
      this.subscriptions.get(type)!.set(subscriptionId, subscription);
    }

    // Update metrics
    if (this.config.enableMetrics) {
      this.metrics.totalSubscriptions++;
      this.metrics.subscriptionsByType.set(
        type,
        (this.metrics.subscriptionsByType.get(type) || 0) + 1
      );
    }

    if (this.config.enableLogging) {
      this.logger.debug(`Subscribed to event: ${type} (${subscriptionId})`);
    }

    return subscriptionId;
  }

  /**
   * Subscribe to events with fluent interface
   */
  public on<T = any>(type: string, handler: EventHandler<T>, options?: EventSubscriptionOptions): string {
    return this.subscribe(type, handler, options);
  }

  /**
   * Subscribe to events once
   */
  public once<T = any>(type: string, handler: EventHandler<T>, options?: EventSubscriptionOptions): string {
    return this.subscribe(type, handler, { ...options, once: true });
  }

  /**
   * Unsubscribe from events
   */
  public unsubscribe(subscriptionId: string): boolean {
    // Check regular subscriptions
    for (const [type, typeSubscriptions] of this.subscriptions.entries()) {
      if (typeSubscriptions.has(subscriptionId)) {
        typeSubscriptions.delete(subscriptionId);
        
        // Clean up empty type maps
        if (typeSubscriptions.size === 0) {
          this.subscriptions.delete(type);
        }

        this.updateMetricsOnUnsubscribe(type);
        
        if (this.config.enableLogging) {
          this.logger.debug(`Unsubscribed from event: ${type} (${subscriptionId})`);
        }
        
        return true;
      }
    }

    // Check wildcard subscriptions
    if (this.wildcardSubscriptions.has(subscriptionId)) {
      const subscription = this.wildcardSubscriptions.get(subscriptionId)!;
      this.wildcardSubscriptions.delete(subscriptionId);
      
      this.updateMetricsOnUnsubscribe(subscription.type);
      
      if (this.config.enableLogging) {
        this.logger.debug(`Unsubscribed from wildcard event: ${subscription.type} (${subscriptionId})`);
      }
      
      return true;
    }

    return false;
  }

  /**
   * Unsubscribe all handlers for event type
   */
  public unsubscribeAll(type: string): number {
    let count = 0;
    
    // Remove regular subscriptions
    const typeSubscriptions = this.subscriptions.get(type);
    if (typeSubscriptions) {
      count += typeSubscriptions.size;
      this.subscriptions.delete(type);
    }

    // Remove wildcard subscriptions
    for (const [id, subscription] of this.wildcardSubscriptions.entries()) {
      if (subscription.type === type) {
        this.wildcardSubscriptions.delete(id);
        count++;
      }
    }

    // Update metrics
    if (this.config.enableMetrics) {
      this.metrics.totalSubscriptions -= count;
      this.metrics.subscriptionsByType.delete(type);
    }

    if (this.config.enableLogging && count > 0) {
      this.logger.debug(`Unsubscribed ${count} handlers from event: ${type}`);
    }

    return count;
  }

  /**
   * Emit event
   */
  public async emit(event: Event | string, payload?: any): Promise<void> {
    const eventObj = this.normalizeEvent(event, payload);
    
    if (this.config.enableLogging) {
      this.logger.debug(`Emitting event: ${eventObj.type}`, eventObj.payload);
    }

    // Update metrics
    if (this.config.enableMetrics) {
      this.metrics.totalEvents++;
      this.metrics.eventsByType.set(
        eventObj.type,
        (this.metrics.eventsByType.get(eventObj.type) || 0) + 1
      );
    }

    try {
      // Process middleware
      if (this.config.enableMiddleware && this.middleware.length > 0) {
        await this.processMiddleware(eventObj);
      }

      // Get all matching subscriptions
      const matchingSubscriptions = this.getMatchingSubscriptions(eventObj.type);
      
      // Sort by priority (higher priority first)
      matchingSubscriptions.sort((a, b) => (b.options.priority || 0) - (a.options.priority || 0));
      
      // Execute handlers
      const promises: Promise<void>[] = [];
      const onceSubscriptions: string[] = [];

      for (const subscription of matchingSubscriptions) {
        if (!subscription.active) {
          continue;
        }

        // Apply filter if provided
        if (subscription.options.filter && !subscription.options.filter(eventObj)) {
          continue;
        }

        // Execute handler
        const promise = this.executeHandler(subscription, eventObj);
        promises.push(promise);

        // Track once subscriptions for removal
        if (subscription.options.once) {
          onceSubscriptions.push(subscription.id);
        }
      }

      // Wait for all handlers to complete
      await Promise.allSettled(promises);

      // Remove once subscriptions
      for (const subscriptionId of onceSubscriptions) {
        this.unsubscribe(subscriptionId);
      }

    } catch (error) {
      if (this.config.enableMetrics) {
        this.metrics.errors++;
      }
      
      this.logger.error(`Error emitting event ${eventObj.type}:`, error as Error);
      throw error;
    }
  }

  /**
   * Emit event synchronously
   */
  public emitSync(event: Event | string, payload?: any): void {
    const eventObj = this.normalizeEvent(event, payload);
    
    const matchingSubscriptions = this.getMatchingSubscriptions(eventObj.type);
    matchingSubscriptions.sort((a, b) => (b.options.priority || 0) - (a.options.priority || 0));
    
    const onceSubscriptions: string[] = [];

    for (const subscription of matchingSubscriptions) {
      if (!subscription.active) {
        continue;
      }

      if (subscription.options.filter && !subscription.options.filter(eventObj)) {
        continue;
      }

      try {
        const result = subscription.handler(eventObj as Event & { payload: any });
        
        // Handle async handlers in sync emit
        if (result instanceof Promise) {
          this.logger.warn(`Async handler called in sync emit for event: ${eventObj.type}`);
          result.catch(error => {
            this.handleHandlerError(error, subscription, eventObj);
          });
        }

        if (subscription.options.once) {
          onceSubscriptions.push(subscription.id);
        }

      } catch (error) {
        this.handleHandlerError(error as Error, subscription, eventObj);
      }
    }

    // Remove once subscriptions
    for (const subscriptionId of onceSubscriptions) {
      this.unsubscribe(subscriptionId);
    }

    // Update metrics
    if (this.config.enableMetrics) {
      this.metrics.totalEvents++;
      this.metrics.eventsByType.set(
        eventObj.type,
        (this.metrics.eventsByType.get(eventObj.type) || 0) + 1
      );
    }
  }

  /**
   * Add middleware
   */
  public use(middleware: EventMiddleware): void {
    if (!this.config.enableMiddleware) {
      this.logger.warn('Middleware is disabled');
      return;
    }

    this.middleware.push(middleware);
    this.logger.debug('Added event middleware');
  }

  /**
   * Remove middleware
   */
  public removeMiddleware(middleware: EventMiddleware): boolean {
    const index = this.middleware.indexOf(middleware);
    if (index !== -1) {
      this.middleware.splice(index, 1);
      this.logger.debug('Removed event middleware');
      return true;
    }
    return false;
  }

  /**
   * Clear all middleware
   */
  public clearMiddleware(): void {
    this.middleware.length = 0;
    this.logger.debug('Cleared all event middleware');
  }

  /**
   * Get event metrics
   */
  public getMetrics(): EventMetrics {
    return {
      totalEvents: this.metrics.totalEvents,
      eventsByType: new Map(this.metrics.eventsByType),
      totalSubscriptions: this.metrics.totalSubscriptions,
      subscriptionsByType: new Map(this.metrics.subscriptionsByType),
      errors: this.metrics.errors
    };
  }

  /**
   * Clear all subscriptions
   */
  public clear(): void {
    this.subscriptions.clear();
    this.wildcardSubscriptions.clear();
    this.middleware.length = 0;
    
    // Reset metrics
    this.metrics.totalEvents = 0;
    this.metrics.eventsByType.clear();
    this.metrics.totalSubscriptions = 0;
    this.metrics.subscriptionsByType.clear();
    this.metrics.errors = 0;
    
    this.logger.info('Event bus cleared');
  }

  /**
   * Get subscription count for event type
   */
  public getSubscriptionCount(type: string): number {
    const regularCount = this.subscriptions.get(type)?.size || 0;
    const wildcardCount = Array.from(this.wildcardSubscriptions.values())
      .filter(sub => this.matchesWildcard(type, sub.type)).length;
    
    return regularCount + wildcardCount;
  }

  /**
   * Get all event types
   */
  public getEventTypes(): string[] {
    const types = new Set<string>();
    
    for (const type of this.subscriptions.keys()) {
      types.add(type);
    }
    
    for (const subscription of this.wildcardSubscriptions.values()) {
      types.add(subscription.type);
    }
    
    return Array.from(types);
  }

  // Private methods

  private generateSubscriptionId(): string {
    return `sub_${++this.subscriptionCounter}_${Date.now()}`;
  }

  private normalizeEvent(event: Event | string, payload?: any): Event {
    if (typeof event === 'string') {
      return {
        type: event,
        payload,
        timestamp: new Date(),
        correlationId: this.generateCorrelationId()
      };
    }
    
    return {
      timestamp: new Date(),
      correlationId: this.generateCorrelationId(),
      ...event
    };
  }

  private generateCorrelationId(): string {
    return `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private getMatchingSubscriptions(eventType: string): EventSubscription[] {
    const subscriptions: EventSubscription[] = [];
    
    // Add direct type subscriptions
    const directSubscriptions = this.subscriptions.get(eventType);
    if (directSubscriptions) {
      subscriptions.push(...Array.from(directSubscriptions.values()));
    }

    // Add wildcard subscriptions
    if (this.config.enableWildcards) {
      for (const subscription of this.wildcardSubscriptions.values()) {
        if (this.matchesWildcard(eventType, subscription.type)) {
          subscriptions.push(subscription);
        }
      }
    }

    return subscriptions;
  }

  private isWildcardPattern(pattern: string): boolean {
    return pattern.includes('*') || pattern.includes('?');
  }

  private matchesWildcard(eventType: string, pattern: string): boolean {
    if (!this.isWildcardPattern(pattern)) {
      return eventType === pattern;
    }

    // Simple wildcard matching - could be enhanced with more complex patterns
    const regexPattern = pattern
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    
    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(eventType);
  }

  private async processMiddleware(event: Event): Promise<void> {
    let index = 0;
    
    const next = () => {
      if (index >= this.middleware.length) {
        return;
      }
      
      const middleware = this.middleware[index++];
      if (middleware) {
        middleware(event, next);
      }
    };

    next();
  }

  private async executeHandler(subscription: EventSubscription, event: Event): Promise<void> {
    try {
      const result = subscription.handler(event as Event & { payload: any });
      
      if (result instanceof Promise) {
        await result;
      }
      
    } catch (error) {
      this.handleHandlerError(error as Error, subscription, event);
    }
  }

  private handleHandlerError(error: Error, subscription: EventSubscription, event: Event): void {
    if (this.config.enableMetrics) {
      this.metrics.errors++;
    }

    if (subscription.options.errorHandler) {
      try {
        subscription.options.errorHandler(error, event);
      } catch (errorHandlerError) {
        this.logger.error('Error in event handler error handler:', errorHandlerError as Error);
      }
    } else {
      this.logger.error(`Error in event handler for ${event.type}:`, error);
    }
  }

  private updateMetricsOnUnsubscribe(type: string): void {
    if (this.config.enableMetrics) {
      this.metrics.totalSubscriptions--;
      
      const currentCount = this.metrics.subscriptionsByType.get(type) || 0;
      if (currentCount <= 1) {
        this.metrics.subscriptionsByType.delete(type);
      } else {
        this.metrics.subscriptionsByType.set(type, currentCount - 1);
      }
    }
  }
}

/**
 * Default event bus instance
 */
export const defaultEventBus = new EventBus();