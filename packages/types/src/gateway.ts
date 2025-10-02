/**
 * @fileoverview Gateway type definitions for workflow control flow
 * @module @universal-workflow-engine/types/gateway
 */

import { ProcessElement, ElementType } from './process';
import { ID } from './common';

/**
 * Base gateway definition
 */
export interface GatewayDefinition extends ProcessElement {
  type: ElementType.GATEWAY;
  gatewayType: GatewayType;
  gatewayDirection?: GatewayDirection;
  instantiate?: boolean;
  eventGatewayType?: EventGatewayType;
}

/**
 * Gateway types following BPMN 2.0
 */
export enum GatewayType {
  EXCLUSIVE = 'exclusive',
  INCLUSIVE = 'inclusive',
  PARALLEL = 'parallel',
  COMPLEX = 'complex',
  EVENT_BASED = 'eventBased'
}

/**
 * Gateway direction
 */
export enum GatewayDirection {
  UNSPECIFIED = 'unspecified',
  CONVERGING = 'converging',
  DIVERGING = 'diverging',
  MIXED = 'mixed'
}

/**
 * Event gateway types
 */
export enum EventGatewayType {
  EXCLUSIVE = 'exclusive',
  PARALLEL = 'parallel'
}

/**
 * Exclusive gateway definition
 */
export interface ExclusiveGatewayDefinition extends GatewayDefinition {
  gatewayType: GatewayType.EXCLUSIVE;
  defaultFlow?: ID;
}

/**
 * Inclusive gateway definition
 */
export interface InclusiveGatewayDefinition extends GatewayDefinition {
  gatewayType: GatewayType.INCLUSIVE;
  defaultFlow?: ID;
}

/**
 * Parallel gateway definition
 */
export interface ParallelGatewayDefinition extends GatewayDefinition {
  gatewayType: GatewayType.PARALLEL;
}

/**
 * Complex gateway definition
 */
export interface ComplexGatewayDefinition extends GatewayDefinition {
  gatewayType: GatewayType.COMPLEX;
  activationCondition?: string;
  defaultFlow?: ID;
}

/**
 * Event-based gateway definition
 */
export interface EventBasedGatewayDefinition extends GatewayDefinition {
  gatewayType: GatewayType.EVENT_BASED;
  eventGatewayType: EventGatewayType;
}

/**
 * Gateway execution state
 */
export interface GatewayState {
  gatewayId: ID;
  waitingTokens: number;
  completedFlows: ID[];
  activeFlows: ID[];
}