/**
 * @fileoverview Component system type definitions
 * @module @universal-workflow-engine/types/component
 */

import { ID, Metadata, Disposable, AsyncResult, ValidationResult, CancellationToken } from './common';

/**
 * Component reference
 */
export interface ComponentReference {
  componentId: string;
  version?: string;
  config?: Record<string, unknown>;
}

/**
 * Base component interface
 */
export interface IComponent extends Disposable {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly type: ComponentType;
  readonly capabilities: ComponentCapability[];
  readonly metadata: ComponentMetadata;

  initialize(context: ComponentContext): AsyncResult<void>;
  execute(input: ComponentInput): AsyncResult<ComponentOutput>;
  validate(): AsyncResult<ValidationResult>;
  getSchema(): ComponentSchema;
}

/**
 * Component types
 */
export enum ComponentType {
  ACTIVITY = 'activity',
  GATEWAY = 'gateway',
  EVENT = 'event',
  DATA_PROCESSOR = 'dataProcessor',
  CONNECTOR = 'connector',
  EXTENSION = 'extension'
}

/**
 * Component capabilities
 */
export enum ComponentCapability {
  ASYNC = 'async',
  SYNC = 'sync',
  STREAMING = 'streaming',
  STATEFUL = 'stateful',
  STATELESS = 'stateless',
  TRANSACTIONAL = 'transactional',
  COMPENSABLE = 'compensable',
  RETRYABLE = 'retryable',
  CACHEABLE = 'cacheable'
}

/**
 * Component metadata
 */
export interface ComponentMetadata extends Metadata {
  author?: string;
  description?: string;
  license?: string;
  homepage?: string;
  repository?: string;
  tags?: string[];
  icon?: string;
  category?: string;
}

/**
 * Component context for execution
 */
export interface ComponentContext {
  processInstanceId: ID;
  activityInstanceId: ID;
  variables: Map<string, unknown>;
  logger: ComponentLogger;
  services: ServiceRegistry;
  cancellationToken?: CancellationToken;
}

/**
 * Component input
 */
export interface ComponentInput {
  data: Record<string, unknown>;
  headers?: Record<string, string>;
  correlationId?: string;
}

/**
 * Component output
 */
export interface ComponentOutput {
  data: Record<string, unknown>;
  headers?: Record<string, string>;
  status?: ComponentStatus;
  error?: Error;
}

/**
 * Component status
 */
export enum ComponentStatus {
  SUCCESS = 'success',
  FAILURE = 'failure',
  PARTIAL = 'partial',
  SKIPPED = 'skipped'
}

/**
 * Component schema for validation
 */
export interface ComponentSchema {
  input?: JsonSchema;
  output?: JsonSchema;
  config?: JsonSchema;
}

/**
 * JSON Schema definition
 */
export interface JsonSchema {
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean | JsonSchema;
  items?: JsonSchema;
  enum?: unknown[];
  const?: unknown;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: string;
  description?: string;
  default?: unknown;
}


/**
 * Component logger
 */
export interface ComponentLogger {
  trace(message: string, context?: Record<string, unknown>): void;
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, error?: Error, context?: Record<string, unknown>): void;
}

/**
 * Service registry for dependency injection
 */
export interface ServiceRegistry {
  get<T>(serviceId: string): T | undefined;
  has(serviceId: string): boolean;
  register<T>(serviceId: string, service: T): void;
  unregister(serviceId: string): void;
}


/**
 * Component manifest for registration
 */
export interface ComponentManifest {
  id: string;
  name: string;
  version: string;
  type: ComponentType;
  entry: string;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  engines?: Record<string, string>;
  config?: ComponentConfig;
}

/**
 * Component configuration
 */
export interface ComponentConfig {
  schema?: JsonSchema;
  defaults?: Record<string, unknown>;
  required?: string[];
  sensitive?: string[];
}