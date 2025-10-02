/**
 * @fileoverview Workflow definition type definitions
 * @module @universal-workflow-engine/types/workflow
 */

import { BaseEntity, ID, Metadata } from './common';
import { ProcessDefinition } from './process';
import { ComponentReference } from './component';

/**
 * Workflow definition representing a complete business process
 */
export interface WorkflowDefinition extends BaseEntity {
  version: string;
  processes: ProcessDefinition[];
  globalVariables?: VariableDefinition[];
  errorHandlers?: ErrorHandlerDefinition[];
  components?: ComponentReference[];
  settings?: WorkflowSettings;
}

/**
 * Variable definition for workflow scope
 */
export interface VariableDefinition {
  name: string;
  type: VariableType;
  defaultValue?: unknown;
  required?: boolean;
  description?: string;
  validation?: ValidationRule[];
}

/**
 * Supported variable types
 */
export enum VariableType {
  STRING = 'string',
  NUMBER = 'number',
  BOOLEAN = 'boolean',
  DATE = 'date',
  OBJECT = 'object',
  ARRAY = 'array',
  ANY = 'any'
}

/**
 * Validation rule for variables
 */
export interface ValidationRule {
  type: ValidationType;
  value?: unknown;
  message?: string;
}

/**
 * Validation types
 */
export enum ValidationType {
  REQUIRED = 'required',
  MIN = 'min',
  MAX = 'max',
  MIN_LENGTH = 'minLength',
  MAX_LENGTH = 'maxLength',
  PATTERN = 'pattern',
  ENUM = 'enum',
  CUSTOM = 'custom'
}

/**
 * Error handler definition
 */
export interface ErrorHandlerDefinition {
  id: ID;
  errorCode?: string;
  errorType?: string;
  handler: ComponentReference;
  retryPolicy?: RetryPolicy;
}

/**
 * Retry policy configuration
 */
export interface RetryPolicy {
  maxAttempts: number;
  delay: number;
  backoffMultiplier?: number;
  maxDelay?: number;
  retryableErrors?: string[];
}

/**
 * Workflow-level settings
 */
export interface WorkflowSettings {
  executionTimeout?: number;
  maxConcurrentInstances?: number;
  persistenceMode?: PersistenceMode;
  debugMode?: boolean;
  traceLevel?: TraceLevel;
  customSettings?: Metadata;
}

/**
 * Persistence modes
 */
export enum PersistenceMode {
  NONE = 'none',
  MEMORY = 'memory',
  DATABASE = 'database',
  HYBRID = 'hybrid'
}

/**
 * Trace levels for debugging
 */
export enum TraceLevel {
  NONE = 0,
  ERROR = 1,
  WARNING = 2,
  INFO = 3,
  DEBUG = 4,
  TRACE = 5
}

/**
 * Workflow state
 */
export enum WorkflowState {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived'
}

/**
 * Workflow metadata extensions
 */
export interface WorkflowMetadata extends Metadata {
  author?: string;
  tags?: string[];
  category?: string;
  documentation?: string;
  icon?: string;
  color?: string;
}