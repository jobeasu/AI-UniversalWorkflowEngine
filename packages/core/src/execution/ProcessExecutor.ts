/**
 * @fileoverview Process executor implementation
 * @module @universal-workflow-engine/core/execution
 */

import {
  ID,
  Logger,
  ProcessDefinition,
  ActivityDefinition,
  SequenceFlow,
  ProcessInstanceState,
  EventType
} from '@universal-workflow-engine/types';
import { ProcessInstance } from '../process/ProcessInstance';
import { ExecutionContext } from '../engine/ExecutionContext';
// Note: Import statements will be resolved when modules are properly built
import { EventManager } from '../event/EventManager';
import { EventEmitter } from 'eventemitter3';

/**
 * Process executor events
 */
export interface ProcessExecutorEvents {
  'process:started': (processInstance: ProcessInstance) => void;
  'process:completed': (processInstance: ProcessInstance) => void;
  'process:failed': (processInstance: ProcessInstance, error: Error) => void;
  'process:cancelled': (processInstance: ProcessInstance) => void;
  'activity:started': (activityId: ID, processInstance: ProcessInstance) => void;
  'activity:completed': (activityId: ID, processInstance: ProcessInstance) => void;
  'activity:failed': (activityId: ID, processInstance: ProcessInstance, error: Error) => void;
}

/**
 * Execution token representing flow state
 */
export interface ExecutionToken {
  id: ID;
  processInstanceId: ID;
  currentElementId: ID;
  data?: Record<string, any>;
  parentTokenId?: ID;
  isActive: boolean;
  createdAt: number;
}

/**
 * Process executor implementation
 */
export class ProcessExecutor extends EventEmitter<ProcessExecutorEvents> {
  private readonly logger: Logger;
  private readonly activityExecutor: any;
  private readonly gatewayHandler: any;
  private readonly eventManager: EventManager;
  private readonly activeTokens: Map<ID, ExecutionToken>;
  private readonly waitingTokens: Map<ID, ExecutionToken>;
  private tokenCounter: number;

  constructor(
    logger: Logger,
    activityExecutor: any,
    gatewayHandler: any,
    eventManager: EventManager
  ) {
    super();
    this.logger = logger;
    this.activityExecutor = activityExecutor;
    this.gatewayHandler = gatewayHandler;
    this.eventManager = eventManager;
    this.activeTokens = new Map();
    this.waitingTokens = new Map();
    this.tokenCounter = 0;
  }

  /**
   * Execute process instance
   */
  async executeProcess(
    processInstance: ProcessInstance,
    context: ExecutionContext
  ): Promise<void> {
    try {
      this.logger.info(`Starting process execution: ${processInstance.getId()}`);
      
      processInstance.setState(ProcessInstanceState.Running);
      this.emit('process:started', processInstance);

      // Create initial token at start event
      const startEvents = this.findStartEvents(processInstance.getProcessDefinition());
      
      if (startEvents.length === 0) {
        throw new Error('No start events found in process definition');
      }

      // Create tokens for each start event
      for (const startEvent of startEvents) {
        const token = this.createToken(processInstance.getId(), startEvent.id);
        this.activeTokens.set(token.id, token);
      }

      // Execute process flow
      await this.executeTokens(processInstance, context);

      // Check final state
      if (this.activeTokens.size === 0 && this.waitingTokens.size === 0) {
        processInstance.setState(ProcessInstanceState.Completed);
        this.emit('process:completed', processInstance);
        this.logger.info(`Process completed: ${processInstance.getId()}`);
      }

    } catch (error) {
      processInstance.setState(ProcessInstanceState.Failed);
      processInstance.setError(error as Error);
      this.emit('process:failed', processInstance, error as Error);
      this.logger.error(`Process failed: ${processInstance.getId()}`, error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  /**
   * Execute all active tokens
   */
  private async executeTokens(
    processInstance: ProcessInstance,
    context: ExecutionContext
  ): Promise<void> {
    while (this.activeTokens.size > 0) {
      if (context.isCancelled()) {
        await this.cancelProcess(processInstance);
        break;
      }

      const tokensToExecute = Array.from(this.activeTokens.values());
      this.activeTokens.clear();

      for (const token of tokensToExecute) {
        try {
          await this.executeToken(token, processInstance, context);
        } catch (error) {
          this.logger.error(`Token execution failed: ${token.id}`, error instanceof Error ? error : new Error(String(error)));
          // Continue with other tokens for resilient execution
        }
      }
    }
  }

  /**
   * Execute single token
   */
  private async executeToken(
    token: ExecutionToken,
    processInstance: ProcessInstance,
    context: ExecutionContext
  ): Promise<void> {
    const processDefinition = processInstance.getProcessDefinition();
    const element = this.findElement(processDefinition, token.currentElementId);

    if (!element) {
      this.logger.warn(`Element not found: ${token.currentElementId}`);
      return;
    }

    this.logger.debug(`Executing token ${token.id} at element ${element.id} (${element.type})`);

    switch (element.type) {
      case 'startEvent':
      case 'endEvent':
      case 'intermediateCatchEvent':
      case 'intermediateThrowEvent':
        await this.executeEvent(token, element as any, processInstance, context);
        break;

      case 'task':
      case 'userTask':
      case 'serviceTask':
      case 'scriptTask':
      case 'manualTask':
      case 'receiveTask':
      case 'sendTask':
        await this.executeActivity(token, element as ActivityDefinition, processInstance, context);
        break;

      case 'exclusiveGateway':
      case 'inclusiveGateway':
      case 'parallelGateway':
      case 'eventBasedGateway':
        await this.executeGateway(token, element as any, processInstance, context);
        break;

      case 'subProcess':
        await this.executeSubProcess(token, element as any, processInstance, context);
        break;

      default:
        this.logger.warn(`Unsupported element type: ${element.type}`);
        await this.continueFlow(token, processInstance);
    }
  }

  /**
   * Execute event element
   */
  private async executeEvent(
    token: ExecutionToken,
    event: any,
    processInstance: ProcessInstance,
    context: ExecutionContext
  ): Promise<void> {
    this.logger.debug(`Executing event: ${event.id} (${event.eventType || 'none'})`);

    switch (event.eventType) {
      case EventType.START:
        // Start event - continue to next elements
        await this.continueFlow(token, processInstance);
        break;

      case EventType.END:
        // End event - complete token
        await this.completeToken(token, processInstance);
        break;

      case EventType.INTERMEDIATE_CATCH:
        // Intermediate catch event - wait for event
        await this.handleTimerEvent(token, event, processInstance, context);
        break;

      case EventType.INTERMEDIATE_THROW:
        // Intermediate throw event - trigger event
        await this.handleMessageEvent(token, event, processInstance, context);
        break;

      case EventType.BOUNDARY:
        // Boundary event - attach to activity
        await this.handleSignalEvent(token, event, processInstance, context);
        break;

      default:
        // Default behavior - continue flow
        await this.continueFlow(token, processInstance);
    }
  }

  /**
   * Execute activity element
   */
  private async executeActivity(
    token: ExecutionToken,
    activity: ActivityDefinition,
    processInstance: ProcessInstance,
    context: ExecutionContext
  ): Promise<void> {
    try {
      this.logger.debug(`Executing activity: ${activity.id} (${activity.type})`);
      
      processInstance.addCurrentActivity(activity.id);
      this.emit('activity:started', activity.id, processInstance);

      // Create activity scope
      const activityScope = context.createActivityScope(activity.id);

      // Execute activity
      await this.activityExecutor.executeActivity(activity, context, activityScope);

      processInstance.markActivityCompleted(activity.id);
      this.emit('activity:completed', activity.id, processInstance);

      // Continue flow
      await this.continueFlow(token, processInstance);

    } catch (error) {
      processInstance.removeCurrentActivity(activity.id);
      this.emit('activity:failed', activity.id, processInstance, error as Error);
      throw error;
    }
  }

  /**
   * Execute gateway element
   */
  private async executeGateway(
    token: ExecutionToken,
    gateway: any,
    processInstance: ProcessInstance,
    context: ExecutionContext
  ): Promise<void> {
    this.logger.debug(`Executing gateway: ${gateway.id} (${gateway.gatewayType})`);

    const outgoingFlows = this.getOutgoingFlows(processInstance.getProcessDefinition(), gateway.id);
    const result = await this.gatewayHandler.handleGateway(
      gateway,
      outgoingFlows,
      context,
      token.data
    );

    // Create tokens for selected flows
    for (const flow of result.selectedFlows) {
      const newToken = this.createToken(
        processInstance.getId(),
        flow.targetRef,
        token.id,
        { ...token.data, ...result.data }
      );
      this.activeTokens.set(newToken.id, newToken);
    }

    // Handle waiting tokens for join gateways
    if (result.shouldWait) {
      this.waitingTokens.set(token.id, token);
    }
  }

  /**
   * Execute sub-process
   */
  private async executeSubProcess(
    token: ExecutionToken,
    subProcess: any,
    processInstance: ProcessInstance,
    context: ExecutionContext
  ): Promise<void> {
    this.logger.debug(`Executing sub-process: ${subProcess.id}`);

    // Create child context for sub-process
    const childProcessInstance = new ProcessInstance({
      id: `${processInstance.getId()}-sub-${subProcess.id}`,
      processDefinition: subProcess, // Sub-process definition
      parentProcessInstanceId: processInstance.getId(),
      variables: new Map()
    });

    const childContext = context.createChildContext(childProcessInstance);

    // Execute sub-process
    await this.executeProcess(childProcessInstance, childContext);

    // Continue flow after sub-process completion
    await this.continueFlow(token, processInstance);
  }

  /**
   * Continue flow to next elements
   */
  private async continueFlow(token: ExecutionToken, processInstance: ProcessInstance): Promise<void> {
    const processDefinition = processInstance.getProcessDefinition();
    const outgoingFlows = this.getOutgoingFlows(processDefinition, token.currentElementId);

    for (const flow of outgoingFlows) {
      const newToken = this.createToken(
        processInstance.getId(),
        flow.targetRef,
        token.id,
        token.data
      );
      this.activeTokens.set(newToken.id, newToken);
    }
  }

  /**
   * Complete token execution
   */
  private async completeToken(token: ExecutionToken, _processInstance: ProcessInstance): Promise<void> {
    this.logger.debug(`Completing token: ${token.id}`);
    token.isActive = false;
    // Token is removed from active tokens
  }

  /**
   * Cancel process execution
   */
  private async cancelProcess(processInstance: ProcessInstance): Promise<void> {
    this.logger.info(`Cancelling process: ${processInstance.getId()}`);
    
    processInstance.setState(ProcessInstanceState.Cancelled);
    this.activeTokens.clear();
    this.waitingTokens.clear();
    
    this.emit('process:cancelled', processInstance);
  }

  /**
   * Handle timer event
   */
  private async handleTimerEvent(
    token: ExecutionToken,
    event: any,
    processInstance: ProcessInstance,
    _context: ExecutionContext
  ): Promise<void> {
    // Implementation depends on timer configuration
    const duration = event.timerEventDefinition?.duration || 1000;
    
    setTimeout(() => {
      this.continueFlow(token, processInstance);
    }, duration);
  }

  /**
   * Handle message event
   */
  private async handleMessageEvent(
    token: ExecutionToken,
    event: any,
    processInstance: ProcessInstance,
    _context: ExecutionContext
  ): Promise<void> {
    // Wait for message through event manager
    this.eventManager.waitForMessage(event.messageEventDefinition?.messageRef, (message) => {
      token.data = { ...token.data, message };
      this.continueFlow(token, processInstance);
    });
  }

  /**
   * Handle signal event
   */
  private async handleSignalEvent(
    token: ExecutionToken,
    event: any,
    processInstance: ProcessInstance,
    _context: ExecutionContext
  ): Promise<void> {
    // Wait for signal through event manager
    this.eventManager.waitForSignal(event.signalEventDefinition?.signalRef, (signal) => {
      token.data = { ...token.data, signal };
      this.continueFlow(token, processInstance);
    });
  }

  /**
   * Create execution token
   */
  private createToken(
    processInstanceId: ID,
    elementId: ID,
    parentTokenId?: ID,
    data?: Record<string, any>
  ): ExecutionToken {
    return {
      id: `token-${this.tokenCounter++}`,
      processInstanceId,
      currentElementId: elementId,
      data,
      parentTokenId,
      isActive: true,
      createdAt: Date.now()
    };
  }

  /**
   * Find start events in process definition
   */
  private findStartEvents(processDefinition: ProcessDefinition): any[] {
    return processDefinition.elements.filter(
      element => element.type.toString() === 'event' && (element as any).eventType?.toString() === 'start'
    );
  }

  /**
   * Find element by ID in process definition
   */
  private findElement(processDefinition: ProcessDefinition, elementId: ID): any {
    return processDefinition.elements.find(element => element.id === elementId);
  }

  /**
   * Get outgoing flows for element
   */
  private getOutgoingFlows(processDefinition: ProcessDefinition, elementId: ID): SequenceFlow[] {
    return processDefinition.flows.filter(flow => flow.sourceRef === elementId);
  }

  /**
   * Get active tokens for process
   */
  getActiveTokens(processInstanceId: ID): ExecutionToken[] {
    return Array.from(this.activeTokens.values()).filter(
      token => token.processInstanceId === processInstanceId
    );
  }

  /**
   * Get waiting tokens for process
   */
  getWaitingTokens(processInstanceId: ID): ExecutionToken[] {
    return Array.from(this.waitingTokens.values()).filter(
      token => token.processInstanceId === processInstanceId
    );
  }

  /**
   * Clear tokens for process instance
   */
  clearTokens(processInstanceId: ID): void {
    // Remove active tokens
    const activeToRemove: ID[] = [];
    this.activeTokens.forEach((token, tokenId) => {
      if (token.processInstanceId === processInstanceId) {
        activeToRemove.push(tokenId);
      }
    });
    activeToRemove.forEach(tokenId => this.activeTokens.delete(tokenId));

    // Remove waiting tokens
    const waitingToRemove: ID[] = [];
    this.waitingTokens.forEach((token, tokenId) => {
      if (token.processInstanceId === processInstanceId) {
        waitingToRemove.push(tokenId);
      }
    });
    waitingToRemove.forEach(tokenId => this.waitingTokens.delete(tokenId));
  }
}