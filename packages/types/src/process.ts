/**
 * @fileoverview Process definition type definitions
 * @module @universal-workflow-engine/types/process
 */

import { BaseEntity, ID } from './common';
import { ActivityDefinition } from './activity';
import { EventDefinition } from './event';
import { GatewayDefinition } from './gateway';
import { DataDefinition } from './data';

/**
 * Process definition following BPMN 2.0 specification
 */
export interface ProcessDefinition extends BaseEntity {
  isExecutable: boolean;
  processType: ProcessType;
  elements: ProcessElement[];
  flows: SequenceFlow[];
  activities: ActivityDefinition[];
  events: EventDefinition[];
  gateways: GatewayDefinition[];
  dataDefinitions?: DataDefinition[];
  lanes?: Lane[];
  artifacts?: Artifact[];
}

/**
 * Process types
 */
export enum ProcessType {
  NONE = 'none',
  PRIVATE = 'private',
  PUBLIC = 'public'
}

/**
 * Base interface for all process elements
 */
export interface ProcessElement extends BaseEntity {
  type: ElementType;
  incoming?: ID[];
  outgoing?: ID[];
  documentation?: string;
}

/**
 * Element types in a process
 */
export enum ElementType {
  ACTIVITY = 'activity',
  EVENT = 'event',
  GATEWAY = 'gateway',
  DATA = 'data',
  ARTIFACT = 'artifact'
}

/**
 * Sequence flow connecting process elements
 */
export interface SequenceFlow extends BaseEntity {
  sourceRef: ID;
  targetRef: ID;
  condition?: FlowCondition;
  isDefault?: boolean;
}

/**
 * Flow condition for conditional sequence flows
 */
export interface FlowCondition {
  type: ConditionType;
  expression: string;
  language?: string;
}

/**
 * Condition types
 */
export enum ConditionType {
  EXPRESSION = 'expression',
  DEFAULT = 'default',
  NONE = 'none'
}

/**
 * Lane for organizing activities
 */
export interface Lane extends BaseEntity {
  childLanes?: Lane[];
  flowNodeRefs: ID[];
  partitionElement?: PartitionElement;
}

/**
 * Partition element for lane assignment
 */
export interface PartitionElement {
  type: PartitionType;
  value: string;
}

/**
 * Partition types
 */
export enum PartitionType {
  ROLE = 'role',
  DEPARTMENT = 'department',
  SYSTEM = 'system',
  CUSTOM = 'custom'
}

/**
 * Artifact for documentation purposes
 */
export interface Artifact extends BaseEntity {
  artifactType: ArtifactType;
  associations?: Association[];
}

/**
 * Artifact types
 */
export enum ArtifactType {
  GROUP = 'group',
  ANNOTATION = 'annotation',
  DATA_OBJECT = 'dataObject'
}

/**
 * Association between artifacts and elements
 */
export interface Association {
  id: ID;
  sourceRef: ID;
  targetRef: ID;
  associationDirection?: AssociationDirection;
}

/**
 * Association directions
 */
export enum AssociationDirection {
  NONE = 'none',
  ONE = 'one',
  BOTH = 'both'
}

/**
 * Process instance state
 */
export enum ProcessState {
  READY = 'ready',
  ACTIVE = 'active',
  COMPLETED = 'completed',
  ABORTED = 'aborted',
  SUSPENDED = 'suspended',
  FAILED = 'failed'
}