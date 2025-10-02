/**
 * @fileoverview Event manager implementation
 * @module @universal-workflow-engine/core/event
 */

import {
  ID,
  Logger,
  EventDefinition,
  EventDefinitionKind
} from '@universal-workflow-engine/types';
import { EventEmitter } from 'eventemitter3';

/**
 * Event listener callback
 */
export type EventListener = (data?: any) => void;

/**
 * Message listener callback
 */
export type MessageListener = (message: any) => void;

/**
 * Signal listener callback
 */
export type SignalListener = (signal: any) => void;

/**
 * Timer callback
 */
export type TimerCallback = () => void;

/**
 * Event subscription
 */
export interface EventSubscription {
  id: ID;
  eventType: string;
  eventRef?: string;
  listener: EventListener;
  processInstanceId?: ID;
  activityId?: ID;
  createdAt: number;
}

/**
 * Timer registration
 */
export interface TimerRegistration {
  id: ID;
  processInstanceId: ID;
  activityId?: ID;
  duration: number;
  callback: TimerCallback;
  createdAt: number;
  timeoutId: number;
}

/**
 * Event manager events
 */
export interface EventManagerEvents {
  'event:published': (eventType: string, data: any) => void;
  'event:subscribed': (subscription: EventSubscription) => void;
  'event:unsubscribed': (subscriptionId: ID) => void;
  'timer:registered': (timer: TimerRegistration) => void;
  'timer:triggered': (timerId: ID) => void;
  'timer:cancelled': (timerId: ID) => void;
  'message:sent': (messageRef: string, message: any) => void;
  'signal:broadcast': (signalRef: string, signal: any) => void;
}

/**
 * Event manager implementation
 */
export class EventManager extends EventEmitter<EventManagerEvents> {
  private readonly logger: Logger;
  private readonly subscriptions: Map<ID, EventSubscription>;
  private readonly messageSubscriptions: Map<string, Set<MessageListener>>;
  private readonly signalSubscriptions: Map<string, Set<SignalListener>>;
  private readonly timers: Map<ID, TimerRegistration>;
  private subscriptionCounter: number;
  private timerCounter: number;

  constructor(logger: Logger) {
    super();
    this.logger = logger;
    this.subscriptions = new Map();
    this.messageSubscriptions = new Map();
    this.signalSubscriptions = new Map();
    this.timers = new Map();
    this.subscriptionCounter = 0;
    this.timerCounter = 0;
  }

  /**
   * Subscribe to event
   */
  subscribeToEvent(
    eventType: string,
    listener: EventListener,
    eventRef?: string,
    processInstanceId?: ID,
    activityId?: ID
  ): ID {
    const subscription: EventSubscription = {
      id: `sub-${this.subscriptionCounter++}`,
      eventType,
      eventRef,
      listener,
      processInstanceId,
      activityId,
      createdAt: Date.now()
    };

    this.subscriptions.set(subscription.id, subscription);
    
    this.logger.debug(`Event subscription created: ${subscription.id} for ${eventType}${eventRef ? ` (${eventRef})` : ''}`);
    this.emit('event:subscribed', subscription);
    
    return subscription.id;
  }

  /**
   * Unsubscribe from event
   */
  unsubscribeFromEvent(subscriptionId: ID): boolean {
    const subscription = this.subscriptions.get(subscriptionId);
    if (!subscription) {
      return false;
    }

    this.subscriptions.delete(subscriptionId);
    
    this.logger.debug(`Event subscription removed: ${subscriptionId}`);
    this.emit('event:unsubscribed', subscriptionId);
    
    return true;
  }

  /**
   * Publish event
   */
  publishEvent(eventType: string, data?: any, eventRef?: string): void {
    this.logger.debug(`Publishing event: ${eventType}${eventRef ? ` (${eventRef})` : ''}`);
    
    // Find matching subscriptions
    const matchingSubscriptions = Array.from(this.subscriptions.values()).filter(sub => {
      const typeMatches = sub.eventType === eventType;
      const refMatches = !eventRef || !sub.eventRef || sub.eventRef === eventRef;
      return typeMatches && refMatches;
    });

    // Notify subscribers
    for (const subscription of matchingSubscriptions) {
      try {
        subscription.listener(data);
      } catch (error) {
        this.logger.error(`Event listener error for subscription ${subscription.id}:`, error instanceof Error ? error : new Error(String(error)));
      }
    }

    this.emit('event:published', eventType, data);
  }

  /**
   * Wait for message
   */
  waitForMessage(messageRef: string, listener: MessageListener): void {
    if (!this.messageSubscriptions.has(messageRef)) {
      this.messageSubscriptions.set(messageRef, new Set());
    }
    
    this.messageSubscriptions.get(messageRef)!.add(listener);
    this.logger.debug(`Message listener registered for: ${messageRef}`);
  }

  /**
   * Send message
   */
  sendMessage(messageRef: string, message: any): void {
    this.logger.debug(`Sending message: ${messageRef}`);
    
    const listeners = this.messageSubscriptions.get(messageRef);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(message);
        } catch (error) {
          this.logger.error(`Message listener error for ${messageRef}:`, error instanceof Error ? error : new Error(String(error)));
        }
      });
      
      // Clear listeners after delivery
      this.messageSubscriptions.delete(messageRef);
    }
    
    this.emit('message:sent', messageRef, message);
  }

  /**
   * Wait for signal
   */
  waitForSignal(signalRef: string, listener: SignalListener): void {
    if (!this.signalSubscriptions.has(signalRef)) {
      this.signalSubscriptions.set(signalRef, new Set());
    }
    
    this.signalSubscriptions.get(signalRef)!.add(listener);
    this.logger.debug(`Signal listener registered for: ${signalRef}`);
  }

  /**
   * Broadcast signal
   */
  broadcastSignal(signalRef: string, signal?: any): void {
    this.logger.debug(`Broadcasting signal: ${signalRef}`);
    
    const listeners = this.signalSubscriptions.get(signalRef);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(signal);
        } catch (error) {
          this.logger.error(`Signal listener error for ${signalRef}:`, error instanceof Error ? error : new Error(String(error)));
        }
      });
    }
    
    this.emit('signal:broadcast', signalRef, signal);
  }

  /**
   * Register timer
   */
  registerTimer(
    duration: number,
    callback: TimerCallback,
    processInstanceId: ID,
    activityId?: ID
  ): ID {
    const timer: TimerRegistration = {
      id: `timer-${this.timerCounter++}`,
      processInstanceId,
      activityId,
      duration,
      callback,
      createdAt: Date.now(),
      timeoutId: 0 // Will be set below
    };

    // Set up the actual timer
    timer.timeoutId = setTimeout(() => {
      this.handleTimerExpired(timer.id);
    }, duration) as any;

    this.timers.set(timer.id, timer);
    
    this.logger.debug(`Timer registered: ${timer.id} for ${duration}ms`);
    this.emit('timer:registered', timer);
    
    return timer.id;
  }

  /**
   * Cancel timer
   */
  cancelTimer(timerId: ID): boolean {
    const timer = this.timers.get(timerId);
    if (!timer) {
      return false;
    }

    clearTimeout(timer.timeoutId);
    this.timers.delete(timerId);
    
    this.logger.debug(`Timer cancelled: ${timerId}`);
    this.emit('timer:cancelled', timerId);
    
    return true;
  }

  /**
   * Handle timer expiration
   */
  private handleTimerExpired(timerId: ID): void {
    const timer = this.timers.get(timerId);
    if (!timer) {
      return;
    }

    this.logger.debug(`Timer expired: ${timerId}`);
    
    try {
      timer.callback();
    } catch (error) {
      this.logger.error(`Timer callback error for ${timerId}:`, error instanceof Error ? error : new Error(String(error)));
    } finally {
      this.timers.delete(timerId);
      this.emit('timer:triggered', timerId);
    }
  }

  /**
   * Process event definition
   */
  processEventDefinition(
    eventDef: EventDefinition,
    processInstanceId: ID,
    activityId?: ID
  ): void {
    this.logger.debug(`Processing event definition: ${eventDef.id} (${eventDef.eventType})`);

    if (eventDef.eventDefinitions && eventDef.eventDefinitions.length > 0) {
      for (const evtDef of eventDef.eventDefinitions) {
        switch (evtDef.type) {
          case EventDefinitionKind.TIMER:
            this.processTimerEventDefinition(evtDef, processInstanceId, activityId);
            break;
          case EventDefinitionKind.MESSAGE:
            this.processMessageEventDefinition(evtDef, processInstanceId, activityId);
            break;
          case EventDefinitionKind.SIGNAL:
            this.processSignalEventDefinition(evtDef, processInstanceId, activityId);
            break;
          case EventDefinitionKind.CONDITIONAL:
            this.processConditionalEventDefinition(evtDef, processInstanceId, activityId);
            break;
          default:
            this.logger.warn(`Unsupported event definition type: ${evtDef.type}`);
        }
      }
    }
  }

  /**
   * Process timer event definition
   */
  private processTimerEventDefinition(
    evtDef: any,
    processInstanceId: ID,
    activityId?: ID
  ): void {
    const duration = this.parseTimerDuration(evtDef);
    
    this.registerTimer(duration, () => {
      this.publishEvent('timer', { eventDef: evtDef }, evtDef.id);
    }, processInstanceId, activityId);
  }

  /**
   * Process message event definition
   */
  private processMessageEventDefinition(
    evtDef: any,
    _processInstanceId: ID,
    _activityId?: ID
  ): void {
    const messageRef = evtDef.messageRef || evtDef.id;
    
    this.waitForMessage(messageRef, (message) => {
      this.publishEvent('message', { message, eventDef: evtDef }, evtDef.id);
    });
  }

  /**
   * Process signal event definition
   */
  private processSignalEventDefinition(
    evtDef: any,
    _processInstanceId: ID,
    _activityId?: ID
  ): void {
    const signalRef = evtDef.signalRef || evtDef.id;
    
    this.waitForSignal(signalRef, (signal) => {
      this.publishEvent('signal', { signal, eventDef: evtDef }, evtDef.id);
    });
  }

  /**
   * Process conditional event definition
   */
  private processConditionalEventDefinition(
    evtDef: any,
    _processInstanceId: ID,
    _activityId?: ID
  ): void {
    // Conditional events would need condition monitoring
    // This is a simplified implementation
    this.logger.debug(`Conditional event processing not fully implemented: ${evtDef.id}`);
  }

  /**
   * Parse timer duration from event definition
   */
  private parseTimerDuration(evtDef: any): number {
    // This would parse ISO 8601 durations in a real implementation
    // For now, return a default duration
    return evtDef.duration || evtDef.timeDuration || 60000; // 1 minute default
  }

  /**
   * Get active subscriptions for process
   */
  getSubscriptionsForProcess(processInstanceId: ID): EventSubscription[] {
    return Array.from(this.subscriptions.values()).filter(
      sub => sub.processInstanceId === processInstanceId
    );
  }

  /**
   * Get active timers for process
   */
  getTimersForProcess(processInstanceId: ID): TimerRegistration[] {
    return Array.from(this.timers.values()).filter(
      timer => timer.processInstanceId === processInstanceId
    );
  }

  /**
   * Clean up subscriptions and timers for process
   */
  cleanupProcess(processInstanceId: ID): void {
    // Remove subscriptions
    const subscriptionsToRemove: ID[] = [];
    this.subscriptions.forEach((sub, id) => {
      if (sub.processInstanceId === processInstanceId) {
        subscriptionsToRemove.push(id);
      }
    });
    subscriptionsToRemove.forEach(id => this.unsubscribeFromEvent(id));

    // Cancel timers
    const timersToCancel: ID[] = [];
    this.timers.forEach((timer, id) => {
      if (timer.processInstanceId === processInstanceId) {
        timersToCancel.push(id);
      }
    });
    timersToCancel.forEach(id => this.cancelTimer(id));

    this.logger.debug(`Cleaned up ${subscriptionsToRemove.length} subscriptions and ${timersToCancel.length} timers for process ${processInstanceId}`);
  }

  /**
   * Get event manager statistics
   */
  getStatistics(): EventManagerStatistics {
    return {
      totalSubscriptions: this.subscriptions.size,
      messageSubscriptions: this.messageSubscriptions.size,
      signalSubscriptions: this.signalSubscriptions.size,
      activeTimers: this.timers.size,
      subscriptionsByType: this.getSubscriptionsByType(),
      timersByProcess: this.getTimersByProcess()
    };
  }

  /**
   * Get subscriptions grouped by type
   */
  private getSubscriptionsByType(): Record<string, number> {
    const byType: Record<string, number> = {};
    this.subscriptions.forEach(sub => {
      const type = sub.eventType.toString();
      byType[type] = (byType[type] || 0) + 1;
    });
    return byType;
  }

  /**
   * Get timers grouped by process
   */
  private getTimersByProcess(): Record<string, number> {
    const byProcess: Record<string, number> = {};
    this.timers.forEach(timer => {
      const processId = timer.processInstanceId;
      byProcess[processId] = (byProcess[processId] || 0) + 1;
    });
    return byProcess;
  }

  /**
   * Dispose event manager
   */
  dispose(): void {
    // Cancel all timers
    this.timers.forEach(timer => {
      clearTimeout(timer.timeoutId);
    });
    this.timers.clear();

    // Clear all subscriptions
    this.subscriptions.clear();
    this.messageSubscriptions.clear();
    this.signalSubscriptions.clear();

    this.removeAllListeners();
    
    this.logger.debug('Event manager disposed');
  }
}

/**
 * Event manager statistics
 */
export interface EventManagerStatistics {
  totalSubscriptions: number;
  messageSubscriptions: number;
  signalSubscriptions: number;
  activeTimers: number;
  subscriptionsByType: Record<string, number>;
  timersByProcess: Record<string, number>;
}