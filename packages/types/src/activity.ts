/**
 * @fileoverview Activity type definitions for workflow elements
 * @module @universal-workflow-engine/types/activity
 */

import { ProcessElement, ElementType } from './process';
import { ID } from './common';
import { ResourceType } from './resource';

/**
 * Base activity definition
 */
export interface ActivityDefinition extends ProcessElement {
  type: ElementType.ACTIVITY;
  activityType: ActivityType;
  isForCompensation?: boolean;
  loopCharacteristics?: LoopCharacteristics;
  ioSpecification?: IOSpecification;
  boundaryEvents?: ID[];
  resources?: ResourceRequirement[];
  implementation?: ActivityImplementation;
}

/**
 * Activity types following BPMN 2.0
 */
export enum ActivityType {
  TASK = 'task',
  SUB_PROCESS = 'subProcess',
  CALL_ACTIVITY = 'callActivity',
  TRANSACTION = 'transaction',
  AD_HOC_SUB_PROCESS = 'adHocSubProcess'
}

/**
 * Task definition
 */
export interface TaskDefinition extends ActivityDefinition {
  activityType: ActivityType.TASK;
  taskType: TaskType;
}

/**
 * Task types
 */
export enum TaskType {
  NONE = 'none',
  MANUAL = 'manual',
  USER = 'user',
  SERVICE = 'service',
  SCRIPT = 'script',
  BUSINESS_RULE = 'businessRule',
  SEND = 'send',
  RECEIVE = 'receive'
}

/**
 * Service task definition
 */
export interface ServiceTaskDefinition extends TaskDefinition {
  taskType: TaskType.SERVICE;
  serviceImplementation: ServiceImplementation;
}

/**
 * Service implementation details
 */
export interface ServiceImplementation {
  type: ImplementationType;
  operation?: string;
  interface?: string;
  endpoint?: string;
  method?: string;
  headers?: Record<string, string>;
  timeout?: number;
  retryPolicy?: RetryConfiguration;
}

/**
 * Implementation types
 */
export enum ImplementationType {
  COMPONENT = 'component',
  WEB_SERVICE = 'webService',
  REST_API = 'restApi',
  SCRIPT = 'script',
  EXPRESSION = 'expression'
}

/**
 * User task definition
 */
export interface UserTaskDefinition extends TaskDefinition {
  taskType: TaskType.USER;
  assignee?: string;
  candidateUsers?: string[];
  candidateGroups?: string[];
  formKey?: string;
  priority?: number;
  dueDate?: string;
}

/**
 * Script task definition
 */
export interface ScriptTaskDefinition extends TaskDefinition {
  taskType: TaskType.SCRIPT;
  scriptFormat: string;
  script: string;
  resultVariable?: string;
}

/**
 * Loop characteristics for activities
 */
export interface LoopCharacteristics {
  type: LoopType;
  testBefore?: boolean;
  loopMaximum?: number;
  loopCondition?: string;
  loopDataInput?: string;
  loopDataOutput?: string;
  behavior?: MultiInstanceBehavior;
}

/**
 * Loop types
 */
export enum LoopType {
  NONE = 'none',
  STANDARD = 'standard',
  MULTI_INSTANCE_SEQUENTIAL = 'multiInstanceSequential',
  MULTI_INSTANCE_PARALLEL = 'multiInstanceParallel'
}

/**
 * Multi-instance behavior
 */
export enum MultiInstanceBehavior {
  ALL = 'all',
  ONE = 'one',
  COMPLEX = 'complex'
}

/**
 * IO specification for data handling
 */
export interface IOSpecification {
  dataInputs?: DataInput[];
  dataOutputs?: DataOutput[];
  inputSets?: InputSet[];
  outputSets?: OutputSet[];
}

/**
 * Data input definition
 */
export interface DataInput {
  id: ID;
  name: string;
  itemSubjectRef?: string;
  isCollection?: boolean;
}

/**
 * Data output definition
 */
export interface DataOutput {
  id: ID;
  name: string;
  itemSubjectRef?: string;
  isCollection?: boolean;
}

/**
 * Input set definition
 */
export interface InputSet {
  id: ID;
  name?: string;
  dataInputRefs: ID[];
}

/**
 * Output set definition
 */
export interface OutputSet {
  id: ID;
  name?: string;
  dataOutputRefs: ID[];
}

/**
 * Resource requirement for activities
 */
export interface ResourceRequirement {
  type: ResourceType;
  quantity?: number;
  role?: string;
}


/**
 * Activity implementation reference
 */
export interface ActivityImplementation {
  type: 'component' | 'expression' | 'delegate';
  ref: string;
  config?: Record<string, unknown>;
}

/**
 * Retry configuration
 */
export interface RetryConfiguration {
  maxAttempts: number;
  delay: number;
  backoffMultiplier?: number;
  retryableErrors?: string[];
}