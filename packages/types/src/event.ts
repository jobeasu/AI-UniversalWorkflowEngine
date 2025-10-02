/**
 * @fileoverview Event type definitions for workflow elements
 * @module @universal-workflow-engine/types/event
 */

import { ProcessElement, ElementType } from './process';
import { ID } from './common';

/**
 * Base event definition
 */
export interface EventDefinition extends ProcessElement {
  type: ElementType.EVENT;
  eventType: EventType;
  eventDefinitions?: EventDefinitionType[];
  isInterrupting?: boolean;
  parallelMultiple?: boolean;
  attachedToRef?: ID;
}

/**
 * Event types following BPMN 2.0
 */
export enum EventType {
  START = 'start',
  END = 'end',
  INTERMEDIATE_CATCH = 'intermediateCatch',
  INTERMEDIATE_THROW = 'intermediateThrow',
  BOUNDARY = 'boundary'
}

/**
 * Start event definition
 */
export interface StartEventDefinition extends EventDefinition {
  eventType: EventType.START;
  isInterrupting: boolean;
}

/**
 * End event definition
 */
export interface EndEventDefinition extends EventDefinition {
  eventType: EventType.END;
}

/**
 * Intermediate catch event
 */
export interface IntermediateCatchEventDefinition extends EventDefinition {
  eventType: EventType.INTERMEDIATE_CATCH;
}

/**
 * Intermediate throw event
 */
export interface IntermediateThrowEventDefinition extends EventDefinition {
  eventType: EventType.INTERMEDIATE_THROW;
}

/**
 * Boundary event definition
 */
export interface BoundaryEventDefinition extends EventDefinition {
  eventType: EventType.BOUNDARY;
  attachedToRef: ID;
  cancelActivity: boolean;
}

/**
 * Event definition types
 */
export interface EventDefinitionType {
  type: EventDefinitionKind;
  id: ID;
}

/**
 * Event definition kinds
 */
export enum EventDefinitionKind {
  TIMER = 'timer',
  MESSAGE = 'message',
  ERROR = 'error',
  ESCALATION = 'escalation',
  CANCEL = 'cancel',
  COMPENSATION = 'compensation',
  CONDITIONAL = 'conditional',
  LINK = 'link',
  SIGNAL = 'signal',
  TERMINATE = 'terminate'
}

/**
 * Timer event definition
 */
export interface TimerEventDefinition extends EventDefinitionType {
  type: EventDefinitionKind.TIMER;
  timeDate?: string;
  timeDuration?: string;
  timeCycle?: string;
}

/**
 * Message event definition
 */
export interface MessageEventDefinition extends EventDefinitionType {
  type: EventDefinitionKind.MESSAGE;
  messageRef: ID;
}

/**
 * Error event definition
 */
export interface ErrorEventDefinition extends EventDefinitionType {
  type: EventDefinitionKind.ERROR;
  errorRef?: ID;
}

/**
 * Signal event definition
 */
export interface SignalEventDefinition extends EventDefinitionType {
  type: EventDefinitionKind.SIGNAL;
  signalRef: ID;
}

/**
 * Conditional event definition
 */
export interface ConditionalEventDefinition extends EventDefinitionType {
  type: EventDefinitionKind.CONDITIONAL;
  condition: string;
  variableNames?: string[];
}

/**
 * Link event definition
 */
export interface LinkEventDefinition extends EventDefinitionType {
  type: EventDefinitionKind.LINK;
  name: string;
  sources?: ID[];
  target?: ID;
}

/**
 * Escalation event definition
 */
export interface EscalationEventDefinition extends EventDefinitionType {
  type: EventDefinitionKind.ESCALATION;
  escalationRef?: ID;
}

/**
 * Cancel event definition
 */
export interface CancelEventDefinition extends EventDefinitionType {
  type: EventDefinitionKind.CANCEL;
}

/**
 * Compensation event definition
 */
export interface CompensationEventDefinition extends EventDefinitionType {
  type: EventDefinitionKind.COMPENSATION;
  activityRef?: ID;
  waitForCompletion?: boolean;
}

/**
 * Terminate event definition
 */
export interface TerminateEventDefinition extends EventDefinitionType {
  type: EventDefinitionKind.TERMINATE;
}

/**
 * Message definition
 */
export interface Message {
  id: ID;
  name: string;
  itemRef?: string;
}

/**
 * Signal definition
 */
export interface Signal {
  id: ID;
  name: string;
  structureRef?: string;
}

/**
 * Error definition
 */
export interface Error {
  id: ID;
  name?: string;
  errorCode?: string;
  structureRef?: string;
}

/**
 * Escalation definition
 */
export interface Escalation {
  id: ID;
  name?: string;
  escalationCode?: string;
  structureRef?: string;
}