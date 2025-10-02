/**
 * @fileoverview Component registry type definitions
 * @module @universal-workflow-engine/types/registry
 */

import { IComponent, ComponentManifest, ComponentType } from './component';
import { AsyncResult } from './common';

/**
 * Component registry interface
 */
export interface IComponentRegistry {
  /**
   * Register a component
   */
  register(manifest: ComponentManifest, factory: ComponentFactory): AsyncResult<void>;

  /**
   * Unregister a component
   */
  unregister(componentId: string, version?: string): AsyncResult<void>;

  /**
   * Get a component by ID and optional version
   */
  get(componentId: string, version?: string): AsyncResult<IComponent>;

  /**
   * Check if a component exists
   */
  has(componentId: string, version?: string): boolean;

  /**
   * List all registered components
   */
  list(filter?: ComponentFilter): ComponentManifest[];

  /**
   * Get component manifest
   */
  getManifest(componentId: string, version?: string): ComponentManifest | undefined;

  /**
   * Load component from external source
   */
  load(source: ComponentSource): AsyncResult<void>;

  /**
   * Validate component compatibility
   */
  validateCompatibility(componentId: string, version?: string): AsyncResult<CompatibilityResult>;
}

/**
 * Component factory function
 */
export type ComponentFactory = () => IComponent | Promise<IComponent>;

/**
 * Component filter for listing
 */
export interface ComponentFilter {
  type?: ComponentType | ComponentType[];
  tag?: string | string[];
  author?: string;
  name?: string;
  version?: string;
}

/**
 * Component source for dynamic loading
 */
export interface ComponentSource {
  type: SourceType;
  location: string;
  credentials?: SourceCredentials;
  options?: Record<string, unknown>;
}

/**
 * Source types
 */
export enum SourceType {
  FILE = 'file',
  URL = 'url',
  NPM = 'npm',
  REGISTRY = 'registry',
  GIT = 'git'
}

/**
 * Source credentials
 */
export interface SourceCredentials {
  type: 'basic' | 'bearer' | 'oauth' | 'key';
  value: string;
}

/**
 * Compatibility result
 */
export interface CompatibilityResult {
  compatible: boolean;
  issues?: CompatibilityIssue[];
  suggestions?: string[];
}

/**
 * Compatibility issue
 */
export interface CompatibilityIssue {
  type: CompatibilityIssueType;
  severity: 'error' | 'warning';
  message: string;
  component?: string;
  dependency?: string;
}

/**
 * Compatibility issue types
 */
export enum CompatibilityIssueType {
  VERSION_MISMATCH = 'versionMismatch',
  MISSING_DEPENDENCY = 'missingDependency',
  INCOMPATIBLE_API = 'incompatibleApi',
  PLATFORM_UNSUPPORTED = 'platformUnsupported',
  DEPRECATED = 'deprecated'
}

/**
 * Registry configuration
 */
export interface RegistryConfig {
  allowDynamicLoading?: boolean;
  validateOnRegister?: boolean;
  autoResolveVersions?: boolean;
  maxVersionsPerComponent?: number;
  scanPaths?: string[];
  trustSources?: string[];
  cachePath?: string;
  cacheEnabled?: boolean;
}

/**
 * Registry events
 */
export interface RegistryEvents {
  componentRegistered(manifest: ComponentManifest): void;
  componentUnregistered(componentId: string, version?: string): void;
  componentLoaded(manifest: ComponentManifest): void;
  componentLoadFailed(error: Error, source: ComponentSource): void;
  compatibilityCheckFailed(componentId: string, issues: CompatibilityIssue[]): void;
}

/**
 * Component resolution strategy
 */
export interface ResolutionStrategy {
  /**
   * Resolve version conflicts
   */
  resolveVersion(componentId: string, requestedVersion?: string): string;

  /**
   * Resolve dependency conflicts
   */
  resolveDependency(componentId: string, dependencyId: string, version: string): string;
}

/**
 * Default resolution strategies
 */
export enum ResolutionStrategyType {
  LATEST = 'latest',
  EXACT = 'exact',
  COMPATIBLE = 'compatible',
  CUSTOM = 'custom'
}