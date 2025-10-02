/**
 * @fileoverview Gateway handler implementation
 * @module @universal-workflow-engine/core/execution
 */

import {
  ID,
  Logger,
  GatewayDefinition,
  SequenceFlow
} from '@universal-workflow-engine/types';
import { ExecutionContext } from '../engine/ExecutionContext';
import { EventEmitter } from 'eventemitter3';

/**
 * Gateway execution result
 */
export interface GatewayExecutionResult {
  selectedFlows: SequenceFlow[];
  shouldWait: boolean;
  data?: Record<string, any>;
}

/**
 * Gateway handler events
 */
export interface GatewayHandlerEvents {
  'gateway:started': (gatewayId: ID) => void;
  'gateway:completed': (gatewayId: ID, result: GatewayExecutionResult) => void;
  'gateway:failed': (gatewayId: ID, error: Error) => void;
  'condition:evaluated': (flowId: ID, result: boolean) => void;
}

/**
 * Gateway handler interface
 */
export interface IGatewayHandler {
  canHandle(gateway: GatewayDefinition): boolean;
  execute(
    gateway: GatewayDefinition,
    outgoingFlows: SequenceFlow[],
    context: ExecutionContext,
    tokenData?: Record<string, any>
  ): Promise<GatewayExecutionResult>;
}

/**
 * Gateway handler registry
 */
export class GatewayHandler extends EventEmitter<GatewayHandlerEvents> {
  private readonly logger: Logger;
  private readonly handlers: Map<string, IGatewayHandler>;

  constructor(logger: Logger) {
    super();
    this.logger = logger;
    this.handlers = new Map();
    this.initializeDefaultHandlers();
  }

  /**
   * Execute gateway logic
   */
  async executeGateway(
    gateway: GatewayDefinition,
    outgoingFlows: SequenceFlow[],
    context: ExecutionContext,
    tokenData?: Record<string, any>
  ): Promise<GatewayExecutionResult> {
    this.logger.debug(`Executing gateway: ${gateway.id} (${gateway.gatewayType || 'unknown'})`);
    this.emit('gateway:started', gateway.id);

    try {
      // Find appropriate handler
      const handler = this.getHandlerForGateway(gateway);
      if (!handler) {
        throw new Error(`No handler found for gateway type: ${gateway.gatewayType || 'unknown'}`);
      }

      // Execute gateway
      const result = await handler.execute(gateway, outgoingFlows, context, tokenData);

      this.logger.debug(`Gateway completed: ${gateway.id}, selected ${result.selectedFlows.length} flows`);
      this.emit('gateway:completed', gateway.id, result);

      return result;
    } catch (error) {
      const gatewayError = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`Gateway failed: ${gateway.id}`, gatewayError);
      this.emit('gateway:failed', gateway.id, gatewayError);
      throw gatewayError;
    }
  }

  /**
   * Register a gateway handler
   */
  registerHandler(gatewayType: string, handler: IGatewayHandler): void {
    this.handlers.set(gatewayType, handler);
    this.logger.debug(`Gateway handler registered: ${gatewayType}`);
  }

  /**
   * Get handler for gateway
   */
  private getHandlerForGateway(gateway: GatewayDefinition): IGatewayHandler | undefined {
    const type = gateway.gatewayType?.toString() || 'unknown';
    const handler = this.handlers.get(type);
    
    if (handler && handler.canHandle(gateway)) {
      return handler;
    }

    // Try to find any handler that can handle this gateway
    for (const [, h] of this.handlers) {
      if (h.canHandle(gateway)) {
        return h;
      }
    }

    return undefined;
  }

  /**
   * Initialize default handlers
   */
  private initializeDefaultHandlers(): void {
    this.registerHandler('exclusive', new ExclusiveGatewayHandler(this.logger));
    this.registerHandler('inclusive', new InclusiveGatewayHandler(this.logger));
    this.registerHandler('parallel', new ParallelGatewayHandler(this.logger));
    this.registerHandler('eventBased', new EventBasedGatewayHandler(this.logger));
  }

  /**
   * Evaluate flow condition
   */
  async evaluateFlowCondition(
    flow: SequenceFlow,
    context: ExecutionContext,
    tokenData?: Record<string, any>
  ): Promise<boolean> {
    if (!flow.condition) {
      return true; // No condition means always true
    }

    try {
      const expression = flow.condition.expression;
      if (!expression) {
        return true;
      }

      // Get all variables
      const variables = context.getAllVariables();
      const evalContext = {
        ...Object.fromEntries(variables),
        ...tokenData
      };

      this.logger.debug(`Evaluating condition: ${expression}`);

      // Simple expression evaluation - in real implementation would use proper expression engine
      const fn = new Function('context', `
        with (context) {
          return ${expression};
        }
      `);
      
      const result = Boolean(fn(evalContext));
      this.emit('condition:evaluated', flow.id, result);
      return result;
    } catch (error) {
      this.logger.error('Expression evaluation error:', error instanceof Error ? error : new Error(String(error)));
      return false;
    }
  }

  /**
   * Get registered handlers
   */
  getRegisteredHandlers(): string[] {
    return Array.from(this.handlers.keys());
  }
}

/**
 * Exclusive gateway handler
 */
export class ExclusiveGatewayHandler implements IGatewayHandler {
  protected readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  canHandle(gateway: GatewayDefinition): boolean {
    return gateway.gatewayType?.toString() === 'exclusive';
  }

  async execute(
    gateway: GatewayDefinition,
    outgoingFlows: SequenceFlow[],
    context: ExecutionContext,
    tokenData?: Record<string, any>
  ): Promise<GatewayExecutionResult> {
    this.logger.debug(`Executing exclusive gateway: ${gateway.id}`);

    // Evaluate conditions and select first matching flow
    for (const flow of outgoingFlows) {
      if (flow.condition) {
        try {
          const expression = flow.condition.expression;
          if (expression) {
            const variables = context.getAllVariables();
            const evalContext = {
              ...Object.fromEntries(variables),
              ...tokenData
            };

            const fn = new Function('context', `
              with (context) {
                return ${expression};
              }
            `);

            if (Boolean(fn(evalContext))) {
              return {
                selectedFlows: [flow],
                shouldWait: false,
                data: tokenData
              };
            }
          }
        } catch (error) {
          this.logger.error(`Condition evaluation failed for flow ${flow.id}:`, error instanceof Error ? error : new Error(String(error)));
        }
      }
    }

    // If no condition matches, take the default flow or first flow
    const defaultFlow = outgoingFlows.find(flow => !flow.condition || flow.isDefault) || outgoingFlows[0];
    
    return {
      selectedFlows: defaultFlow ? [defaultFlow] : [],
      shouldWait: false,
      data: tokenData
    };
  }
}

/**
 * Inclusive gateway handler
 */
export class InclusiveGatewayHandler implements IGatewayHandler {
  protected readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  canHandle(gateway: GatewayDefinition): boolean {
    return gateway.gatewayType?.toString() === 'inclusive';
  }

  async execute(
    gateway: GatewayDefinition,
    outgoingFlows: SequenceFlow[],
    context: ExecutionContext,
    tokenData?: Record<string, any>
  ): Promise<GatewayExecutionResult> {
    this.logger.debug(`Executing inclusive gateway: ${gateway.id}`);

    const selectedFlows: SequenceFlow[] = [];

    // Evaluate all conditions and select matching flows
    for (const flow of outgoingFlows) {
      if (flow.condition) {
        try {
          const expression = flow.condition.expression;
          if (expression) {
            const variables = context.getAllVariables();
            const evalContext = {
              ...Object.fromEntries(variables),
              ...tokenData
            };

            const fn = new Function('context', `
              with (context) {
                return ${expression};
              }
            `);

            if (Boolean(fn(evalContext))) {
              selectedFlows.push(flow);
            }
          }
        } catch (error) {
          this.logger.error(`Condition evaluation failed for flow ${flow.id}:`, error instanceof Error ? error : new Error(String(error)));
        }
      } else {
        // No condition means it's always selected (unless it's marked as default)
        if (!flow.isDefault) {
          selectedFlows.push(flow);
        }
      }
    }

    // If no flows selected, take default flow
    if (selectedFlows.length === 0) {
      const defaultFlow = outgoingFlows.find(flow => !flow.condition || flow.isDefault) || outgoingFlows[0];
      if (defaultFlow) {
        selectedFlows.push(defaultFlow);
      }
    }

    return {
      selectedFlows,
      shouldWait: false,
      data: tokenData
    };
  }
}

/**
 * Parallel gateway handler
 */
export class ParallelGatewayHandler implements IGatewayHandler {
  protected readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  canHandle(gateway: GatewayDefinition): boolean {
    return gateway.gatewayType?.toString() === 'parallel';
  }

  async execute(
    gateway: GatewayDefinition,
    outgoingFlows: SequenceFlow[],
    _context: ExecutionContext,
    tokenData?: Record<string, any>
  ): Promise<GatewayExecutionResult> {
    this.logger.debug(`Executing parallel gateway: ${gateway.id}`);

    // Parallel gateway sends tokens through all outgoing flows
    return {
      selectedFlows: outgoingFlows,
      shouldWait: false,
      data: tokenData
    };
  }
}

/**
 * Event-based gateway handler
 */
export class EventBasedGatewayHandler implements IGatewayHandler {
  protected readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  canHandle(gateway: GatewayDefinition): boolean {
    return gateway.gatewayType?.toString() === 'eventBased';
  }

  async execute(
    gateway: GatewayDefinition,
    outgoingFlows: SequenceFlow[],
    _context: ExecutionContext,
    tokenData?: Record<string, any>
  ): Promise<GatewayExecutionResult> {
    this.logger.debug(`Executing event-based gateway: ${gateway.id}`);

    // Event-based gateway waits for the first event to occur
    // For now, just select the first flow as a placeholder
    const firstFlow = outgoingFlows[0];
    
    return {
      selectedFlows: firstFlow ? [firstFlow] : [],
      shouldWait: true, // Event-based gateways typically wait
      data: tokenData
    };
  }
}