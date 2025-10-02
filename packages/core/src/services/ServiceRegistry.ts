/**
 * @fileoverview Service Registry for dependency injection and service management
 * @module @universal-workflow-engine/core/services
 */

import { Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';

/**
 * Service lifecycle states
 */
export enum ServiceLifecycle {
  SINGLETON = 'singleton',
  TRANSIENT = 'transient',
  SCOPED = 'scoped'
}

/**
 * Service definition
 */
export interface ServiceDefinition<T = any> {
  name: string;
  factory: ServiceFactory<T>;
  lifecycle: ServiceLifecycle;
  dependencies?: string[];
  metadata?: Record<string, any>;
  initialized?: boolean;
}

/**
 * Service factory function
 */
export type ServiceFactory<T> = (...dependencies: any[]) => T | Promise<T>;

/**
 * Service container interface
 */
export interface ServiceContainer {
  register<T>(definition: ServiceDefinition<T>): void;
  resolve<T>(name: string): T | Promise<T>;
  has(name: string): boolean;
  remove(name: string): boolean;
  clear(): void;
}

/**
 * Service registry options
 */
export interface ServiceRegistryOptions {
  enableCircularDetection?: boolean;
  enableLazyLoading?: boolean;
  maxResolutionDepth?: number;
}

/**
 * Dependency resolution context
 */
interface ResolutionContext {
  stack: string[];
  resolved: Set<string>;
  resolving: Set<string>;
  scope: Map<string, any>;
}

/**
 * Service registry for dependency injection and service management
 */
export class ServiceRegistry implements ServiceContainer {
  private readonly options: Required<ServiceRegistryOptions>;
  private readonly logger: Logger;
  private readonly services: Map<string, ServiceDefinition>;
  private readonly singletons: Map<string, any>;
  private readonly scopes: Map<string, Map<string, any>>;
  private currentScope?: string;

  constructor(options: ServiceRegistryOptions = {}) {
    this.options = {
      enableCircularDetection: true,
      enableLazyLoading: true,
      maxResolutionDepth: 10,
      ...options
    };

    this.logger = createLogger('ServiceRegistry');
    this.services = new Map();
    this.singletons = new Map();
    this.scopes = new Map();
  }

  /**
   * Register a service
   */
  public register<T>(definition: ServiceDefinition<T>): void {
    try {
      this.validateDefinition(definition);
      
      this.services.set(definition.name, definition);
      
      this.logger.debug(`Registered service: ${definition.name} (${definition.lifecycle})`);
      
      // Pre-resolve singleton if not lazy loading
      if (!this.options.enableLazyLoading && 
          definition.lifecycle === ServiceLifecycle.SINGLETON) {
        this.resolve(definition.name);
      }

    } catch (error) {
      this.logger.error(`Failed to register service ${definition.name}:`, error as Error);
      throw error;
    }
  }

  /**
   * Register service with fluent interface
   */
  public singleton<T>(name: string, factory: ServiceFactory<T>, dependencies?: string[]): ServiceRegistry {
    this.register({
      name,
      factory,
      lifecycle: ServiceLifecycle.SINGLETON,
      dependencies
    });
    return this;
  }

  public transient<T>(name: string, factory: ServiceFactory<T>, dependencies?: string[]): ServiceRegistry {
    this.register({
      name,
      factory,
      lifecycle: ServiceLifecycle.TRANSIENT,
      dependencies
    });
    return this;
  }

  public scoped<T>(name: string, factory: ServiceFactory<T>, dependencies?: string[]): ServiceRegistry {
    this.register({
      name,
      factory,
      lifecycle: ServiceLifecycle.SCOPED,
      dependencies
    });
    return this;
  }

  /**
   * Resolve a service
   */
  public resolve<T>(name: string): T {
    const context: ResolutionContext = {
      stack: [],
      resolved: new Set(),
      resolving: new Set(),
      scope: this.getCurrentScopeMap()
    };

    return this.resolveWithContext<T>(name, context);
  }

  /**
   * Resolve service asynchronously
   */
  public async resolveAsync<T>(name: string): Promise<T> {
    const result = this.resolve<T>(name);
    return Promise.resolve(result);
  }

  /**
   * Check if service is registered
   */
  public has(name: string): boolean {
    return this.services.has(name);
  }

  /**
   * Remove a service
   */
  public remove(name: string): boolean {
    const definition = this.services.get(name);
    if (!definition) {
      return false;
    }

    // Clean up singleton instance
    this.singletons.delete(name);
    
    // Clean up from all scopes
    for (const scope of this.scopes.values()) {
      scope.delete(name);
    }

    // Remove definition
    this.services.delete(name);
    
    this.logger.debug(`Removed service: ${name}`);
    return true;
  }

  /**
   * Clear all services
   */
  public clear(): void {
    this.services.clear();
    this.singletons.clear();
    this.scopes.clear();
    this.logger.info('Service registry cleared');
  }

  /**
   * Get all registered service names
   */
  public getServiceNames(): string[] {
    return Array.from(this.services.keys());
  }

  /**
   * Get service definition
   */
  public getDefinition(name: string): ServiceDefinition | undefined {
    return this.services.get(name);
  }

  /**
   * Create new scope
   */
  public createScope(scopeId: string): void {
    if (this.scopes.has(scopeId)) {
      throw new Error(`Scope already exists: ${scopeId}`);
    }
    
    this.scopes.set(scopeId, new Map());
    this.logger.debug(`Created scope: ${scopeId}`);
  }

  /**
   * Enter scope
   */
  public enterScope(scopeId: string): void {
    if (!this.scopes.has(scopeId)) {
      this.createScope(scopeId);
    }
    
    this.currentScope = scopeId;
    this.logger.debug(`Entered scope: ${scopeId}`);
  }

  /**
   * Exit scope
   */
  public exitScope(): void {
    if (this.currentScope) {
      this.logger.debug(`Exited scope: ${this.currentScope}`);
      this.currentScope = undefined;
    }
  }

  /**
   * Dispose scope
   */
  public disposeScope(scopeId: string): void {
    const scope = this.scopes.get(scopeId);
    if (scope) {
      // Dispose services with dispose method
      for (const [serviceName, instance] of scope.entries()) {
        if (instance && typeof instance.dispose === 'function') {
          try {
            instance.dispose();
          } catch (error) {
            this.logger.warn(`Error disposing service ${serviceName}:`, error as Error);
          }
        }
      }
      
      this.scopes.delete(scopeId);
      
      if (this.currentScope === scopeId) {
        this.currentScope = undefined;
      }
      
      this.logger.debug(`Disposed scope: ${scopeId}`);
    }
  }

  /**
   * Execute function within scope
   */
  public withScope<T>(scopeId: string, fn: () => T): T {
    const previousScope = this.currentScope;
    
    try {
      this.enterScope(scopeId);
      return fn();
    } finally {
      this.currentScope = previousScope;
    }
  }

  /**
   * Get service statistics
   */
  public getStats(): {
    totalServices: number;
    singletons: number;
    transients: number;
    scoped: number;
    activeScopes: number;
    resolvedSingletons: number;
  } {
    const stats = {
      totalServices: this.services.size,
      singletons: 0,
      transients: 0,
      scoped: 0,
      activeScopes: this.scopes.size,
      resolvedSingletons: this.singletons.size
    };

    for (const definition of this.services.values()) {
      switch (definition.lifecycle) {
        case ServiceLifecycle.SINGLETON:
          stats.singletons++;
          break;
        case ServiceLifecycle.TRANSIENT:
          stats.transients++;
          break;
        case ServiceLifecycle.SCOPED:
          stats.scoped++;
          break;
      }
    }

    return stats;
  }

  /**
   * Resolve service with context
   */
  private resolveWithContext<T>(name: string, context: ResolutionContext): T {
    // Check resolution depth
    if (context.stack.length > this.options.maxResolutionDepth) {
      throw new Error(`Maximum resolution depth exceeded for service: ${name}`);
    }

    // Check circular dependencies
    if (this.options.enableCircularDetection && context.resolving.has(name)) {
      const cycle = [...context.stack, name].join(' -> ');
      throw new Error(`Circular dependency detected: ${cycle}`);
    }

    // Check if already resolved in this context
    if (context.resolved.has(name)) {
      return this.getResolvedInstance<T>(name, context);
    }

    const definition = this.services.get(name);
    if (!definition) {
      throw new Error(`Service not found: ${name}`);
    }

    context.stack.push(name);
    context.resolving.add(name);

    try {
      let instance: T;

      switch (definition.lifecycle) {
        case ServiceLifecycle.SINGLETON:
          instance = this.resolveSingleton<T>(definition, context);
          break;
        case ServiceLifecycle.TRANSIENT:
          instance = this.resolveTransient<T>(definition, context);
          break;
        case ServiceLifecycle.SCOPED:
          instance = this.resolveScoped<T>(definition, context);
          break;
        default:
          throw new Error(`Unknown service lifecycle: ${definition.lifecycle}`);
      }

      context.resolved.add(name);
      return instance;

    } finally {
      context.stack.pop();
      context.resolving.delete(name);
    }
  }

  /**
   * Resolve singleton service
   */
  private resolveSingleton<T>(definition: ServiceDefinition<T>, context: ResolutionContext): T {
    if (this.singletons.has(definition.name)) {
      return this.singletons.get(definition.name);
    }

    const instance = this.createInstance<T>(definition, context);
    this.singletons.set(definition.name, instance);
    
    return instance;
  }

  /**
   * Resolve transient service
   */
  private resolveTransient<T>(definition: ServiceDefinition<T>, context: ResolutionContext): T {
    return this.createInstance<T>(definition, context);
  }

  /**
   * Resolve scoped service
   */
  private resolveScoped<T>(definition: ServiceDefinition<T>, context: ResolutionContext): T {
    const scope = context.scope;
    
    if (scope.has(definition.name)) {
      return scope.get(definition.name);
    }

    const instance = this.createInstance<T>(definition, context);
    scope.set(definition.name, instance);
    
    return instance;
  }

  /**
   * Create service instance
   */
  private createInstance<T>(definition: ServiceDefinition<T>, context: ResolutionContext): T {
    try {
      // Resolve dependencies
      const dependencies: any[] = [];
      
      if (definition.dependencies) {
        for (const depName of definition.dependencies) {
          const dependency = this.resolveWithContext(depName, context);
          dependencies.push(dependency);
        }
      }

      // Create instance
      const instance = definition.factory(...dependencies);
      
      // Handle async factory
      if (instance instanceof Promise) {
        throw new Error(`Async service factories not supported in synchronous resolve for: ${definition.name}`);
      }

      return instance as T;

    } catch (error) {
      this.logger.error(`Failed to create instance of ${definition.name}:`, error as Error);
      throw error;
    }
  }

  /**
   * Get resolved instance based on lifecycle
   */
  private getResolvedInstance<T>(name: string, context: ResolutionContext): T {
    const definition = this.services.get(name)!;

    switch (definition.lifecycle) {
      case ServiceLifecycle.SINGLETON:
        return this.singletons.get(name);
      case ServiceLifecycle.SCOPED:
        return context.scope.get(name);
      case ServiceLifecycle.TRANSIENT:
        // Transient services are never cached, so this shouldn't happen
        throw new Error(`Unexpected transient service resolution: ${name}`);
      default:
        throw new Error(`Unknown service lifecycle: ${definition.lifecycle}`);
    }
  }

  /**
   * Get current scope map
   */
  private getCurrentScopeMap(): Map<string, any> {
    if (this.currentScope && this.scopes.has(this.currentScope)) {
      return this.scopes.get(this.currentScope)!;
    }
    return new Map();
  }

  /**
   * Validate service definition
   */
  private validateDefinition(definition: ServiceDefinition): void {
    if (!definition.name) {
      throw new Error('Service name is required');
    }

    if (!definition.factory) {
      throw new Error('Service factory is required');
    }

    if (typeof definition.factory !== 'function') {
      throw new Error('Service factory must be a function');
    }

    if (!Object.values(ServiceLifecycle).includes(definition.lifecycle)) {
      throw new Error(`Invalid service lifecycle: ${definition.lifecycle}`);
    }

    // Check for circular dependencies in definition
    if (definition.dependencies && definition.dependencies.includes(definition.name)) {
      throw new Error(`Service cannot depend on itself: ${definition.name}`);
    }
  }
}

/**
 * Default service registry instance
 */
export const defaultServiceRegistry = new ServiceRegistry();