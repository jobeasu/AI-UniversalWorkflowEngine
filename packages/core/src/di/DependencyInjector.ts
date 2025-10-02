/**
 * @fileoverview Advanced Dependency Injection system with lifecycle management
 * @module @universal-workflow-engine/core/di
 */

import { Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';

/**
 * Service lifecycle types
 */
export enum ServiceLifetime {
  SINGLETON = 'singleton',
  TRANSIENT = 'transient',
  SCOPED = 'scoped'
}

/**
 * Constructor function type
 */
export type Constructor<T = {}> = new (...args: any[]) => T;

/**
 * Factory function type
 */
export type Factory<T> = (...args: any[]) => T | Promise<T>;

/**
 * Service descriptor
 */
export interface ServiceDescriptor<T = any> {
  token: ServiceToken<T>;
  implementation?: Constructor<T>;
  factory?: Factory<T>;
  instance?: T;
  lifetime: ServiceLifetime;
  dependencies?: ServiceToken[];
  metadata?: Record<string, any>;
  tags?: string[];
}

/**
 * Service token for type-safe dependency injection
 */
export class ServiceToken<T = any> {
  public readonly _type?: T; // Type marker for TypeScript

  constructor(
    public readonly name: string,
    public readonly description?: string
  ) {}

  toString(): string {
    return this.name;
  }
}

/**
 * Injection scope for scoped services
 */
export class InjectionScope {
  private readonly instances = new Map<ServiceToken, any>();
  private readonly disposables: Array<() => Promise<void> | void> = [];

  /**
   * Get scoped instance
   */
  public getInstance<T>(token: ServiceToken<T>): T | undefined {
    return this.instances.get(token);
  }

  /**
   * Set scoped instance
   */
  public setInstance<T>(token: ServiceToken<T>, instance: T): void {
    this.instances.set(token, instance);
    
    // Register disposable if instance has dispose method
    if (instance && typeof (instance as any).dispose === 'function') {
      this.disposables.push(() => (instance as any).dispose());
    }
  }

  /**
   * Check if scope has instance
   */
  public hasInstance<T>(token: ServiceToken<T>): boolean {
    return this.instances.has(token);
  }

  /**
   * Dispose all scoped instances
   */
  public async dispose(): Promise<void> {
    for (const dispose of this.disposables) {
      try {
        await dispose();
      } catch (error) {
        // Log error but continue disposing other instances
        console.error('Error disposing scoped instance:', error);
      }
    }

    this.instances.clear();
    this.disposables.length = 0;
  }

  /**
   * Get scope statistics
   */
  public getStats(): {
    instanceCount: number;
    disposableCount: number;
  } {
    return {
      instanceCount: this.instances.size,
      disposableCount: this.disposables.length
    };
  }
}

/**
 * Dependency injection container configuration
 */
export interface DIContainerConfig {
  enableCircularDependencyDetection?: boolean;
  enableAutoRegistration?: boolean;
  enableMetadata?: boolean;
  defaultLifetime?: ServiceLifetime;
  maxResolutionDepth?: number;
}

/**
 * Advanced dependency injection container
 */
export class DependencyInjector {
  private readonly config: Required<DIContainerConfig>;
  private readonly logger: Logger;
  private readonly services = new Map<ServiceToken, ServiceDescriptor>();
  private readonly singletons = new Map<ServiceToken, any>();
  private readonly decorators = new Map<ServiceToken, Array<(instance: any) => any>>();
  private readonly interceptors = new Map<ServiceToken, Array<(context: InterceptionContext) => any>>();
  private readonly currentScope: InjectionScope | null = null;
  private readonly resolutionStack: ServiceToken[] = [];

  constructor(config: DIContainerConfig = {}) {
    this.config = {
      enableCircularDependencyDetection: true,
      enableAutoRegistration: false,
      enableMetadata: true,
      defaultLifetime: ServiceLifetime.SINGLETON,
      maxResolutionDepth: 50,
      ...config
    };

    this.logger = createLogger('DependencyInjector');
  }

  /**
   * Register a service with implementation class
   */
  public register<T>(
    token: ServiceToken<T>,
    implementation: Constructor<T>,
    lifetime: ServiceLifetime = this.config.defaultLifetime
  ): ServiceRegistrationBuilder<T> {
    const descriptor: ServiceDescriptor<T> = {
      token,
      implementation,
      lifetime
    };

    this.services.set(token, descriptor);
    this.logger.debug(`Registered service: ${token.name} (${lifetime})`);

    return new ServiceRegistrationBuilder(descriptor, this);
  }

  /**
   * Register a service with factory function
   */
  public registerFactory<T>(
    token: ServiceToken<T>,
    factory: Factory<T>,
    lifetime: ServiceLifetime = this.config.defaultLifetime
  ): ServiceRegistrationBuilder<T> {
    const descriptor: ServiceDescriptor<T> = {
      token,
      factory,
      lifetime
    };

    this.services.set(token, descriptor);
    this.logger.debug(`Registered factory: ${token.name} (${lifetime})`);

    return new ServiceRegistrationBuilder(descriptor, this);
  }

  /**
   * Register a service instance
   */
  public registerInstance<T>(
    token: ServiceToken<T>,
    instance: T
  ): ServiceRegistrationBuilder<T> {
    const descriptor: ServiceDescriptor<T> = {
      token,
      instance,
      lifetime: ServiceLifetime.SINGLETON
    };

    this.services.set(token, descriptor);
    this.singletons.set(token, instance);
    this.logger.debug(`Registered instance: ${token.name}`);

    return new ServiceRegistrationBuilder(descriptor, this);
  }

  /**
   * Resolve service instance
   */
  public resolve<T>(token: ServiceToken<T>, scope?: InjectionScope): T {
    try {
      this.resolutionStack.length = 0; // Clear stack for new resolution
      return this.resolveInternal(token, scope || this.currentScope);
    } catch (error) {
      this.logger.error(`Failed to resolve service ${token.name}:`, error as Error);
      throw error;
    }
  }

  /**
   * Try to resolve service (returns undefined if not found)
   */
  public tryResolve<T>(token: ServiceToken<T>, scope?: InjectionScope): T | undefined {
    try {
      return this.resolve(token, scope);
    } catch {
      return undefined;
    }
  }

  /**
   * Resolve all services with matching tag
   */
  public resolveTagged<T>(tag: string, scope?: InjectionScope): T[] {
    const services: T[] = [];
    
    for (const descriptor of this.services.values()) {
      if (descriptor.tags?.includes(tag)) {
        try {
          const instance = this.resolveInternal(descriptor.token as ServiceToken<T>, scope || this.currentScope);
          services.push(instance);
        } catch (error) {
          this.logger.warn(`Failed to resolve tagged service ${descriptor.token.name}:`, error as Error);
        }
      }
    }

    return services;
  }

  /**
   * Check if service is registered
   */
  public isRegistered<T>(token: ServiceToken<T>): boolean {
    return this.services.has(token);
  }

  /**
   * Unregister a service
   */
  public unregister<T>(token: ServiceToken<T>): void {
    this.services.delete(token);
    this.singletons.delete(token);
    this.decorators.delete(token);
    this.interceptors.delete(token);
    this.logger.debug(`Unregistered service: ${token.name}`);
  }

  /**
   * Create a new injection scope
   */
  public createScope(): InjectionScope {
    return new InjectionScope();
  }

  /**
   * Execute function in scope
   */
  public async executeInScope<T>(scope: InjectionScope, fn: () => Promise<T> | T): Promise<T> {
    const previousScope = this.currentScope;
    (this as any).currentScope = scope;

    try {
      return await fn();
    } finally {
      (this as any).currentScope = previousScope;
    }
  }

  /**
   * Add decorator for service
   */
  public addDecorator<T>(token: ServiceToken<T>, decorator: (instance: T) => T): void {
    if (!this.decorators.has(token)) {
      this.decorators.set(token, []);
    }
    this.decorators.get(token)!.push(decorator);
  }

  /**
   * Add interceptor for service
   */
  public addInterceptor<T>(token: ServiceToken<T>, interceptor: (context: InterceptionContext) => any): void {
    if (!this.interceptors.has(token)) {
      this.interceptors.set(token, []);
    }
    this.interceptors.get(token)!.push(interceptor);
  }

  /**
   * Get all registered services
   */
  public getRegisteredServices(): ServiceDescriptor[] {
    return Array.from(this.services.values());
  }

  /**
   * Get service descriptor
   */
  public getDescriptor<T>(token: ServiceToken<T>): ServiceDescriptor<T> | undefined {
    return this.services.get(token) as ServiceDescriptor<T>;
  }

  /**
   * Clear all registrations
   */
  public clear(): void {
    this.services.clear();
    this.singletons.clear();
    this.decorators.clear();
    this.interceptors.clear();
    this.logger.debug('Cleared all service registrations');
  }

  /**
   * Get container statistics
   */
  public getStats(): {
    totalServices: number;
    byLifetime: Record<ServiceLifetime, number>;
    singletonInstances: number;
    decoratorCount: number;
    interceptorCount: number;
  } {
    const stats = {
      totalServices: this.services.size,
      byLifetime: {} as Record<ServiceLifetime, number>,
      singletonInstances: this.singletons.size,
      decoratorCount: this.decorators.size,
      interceptorCount: this.interceptors.size
    };

    // Initialize lifetime counts
    for (const lifetime of Object.values(ServiceLifetime)) {
      stats.byLifetime[lifetime] = 0;
    }

    // Count services by lifetime
    for (const descriptor of this.services.values()) {
      stats.byLifetime[descriptor.lifetime]++;
    }

    return stats;
  }

  // Private methods

  private resolveInternal<T>(token: ServiceToken<T>, scope: InjectionScope | null): T {
    // Check resolution depth
    if (this.resolutionStack.length >= this.config.maxResolutionDepth) {
      throw new Error(`Maximum resolution depth exceeded for ${token.name}`);
    }

    // Check circular dependency
    if (this.config.enableCircularDependencyDetection && this.resolutionStack.includes(token)) {
      const cycle = [...this.resolutionStack, token].map(t => t.name).join(' -> ');
      throw new Error(`Circular dependency detected: ${cycle}`);
    }

    const descriptor = this.services.get(token);
    if (!descriptor) {
      if (this.config.enableAutoRegistration) {
        throw new Error(`Service not registered and auto-registration is enabled: ${token.name}`);
      }
      throw new Error(`Service not registered: ${token.name}`);
    }

    // Add to resolution stack
    this.resolutionStack.push(token);

    try {
      let instance = this.getInstance(descriptor, scope);
      
      // Apply decorators
      instance = this.applyDecorators(token, instance);
      
      // Apply interceptors
      instance = this.applyInterceptors(token, instance);

      return instance;
    } finally {
      // Remove from resolution stack
      this.resolutionStack.pop();
    }
  }

  private getInstance<T>(descriptor: ServiceDescriptor<T>, scope: InjectionScope | null): T {
    switch (descriptor.lifetime) {
      case ServiceLifetime.SINGLETON:
        return this.getSingletonInstance(descriptor);

      case ServiceLifetime.SCOPED:
        if (!scope) {
          throw new Error(`Scoped service ${descriptor.token.name} requires a scope`);
        }
        return this.getScopedInstance(descriptor, scope);

      case ServiceLifetime.TRANSIENT:
        return this.createInstance(descriptor);

      default:
        throw new Error(`Unknown service lifetime: ${descriptor.lifetime}`);
    }
  }

  private getSingletonInstance<T>(descriptor: ServiceDescriptor<T>): T {
    if (this.singletons.has(descriptor.token)) {
      return this.singletons.get(descriptor.token);
    }

    const instance = this.createInstance(descriptor);
    this.singletons.set(descriptor.token, instance);
    return instance;
  }

  private getScopedInstance<T>(descriptor: ServiceDescriptor<T>, scope: InjectionScope): T {
    if (scope.hasInstance(descriptor.token)) {
      return scope.getInstance(descriptor.token)!;
    }

    const instance = this.createInstance(descriptor);
    scope.setInstance(descriptor.token, instance);
    return instance;
  }

  private createInstance<T>(descriptor: ServiceDescriptor<T>): T {
    if (descriptor.instance !== undefined) {
      return descriptor.instance;
    }

    if (descriptor.factory) {
      const dependencies = this.resolveDependencies(descriptor);
      const result = descriptor.factory(...dependencies);
      // Handle both sync and async factories
      return result instanceof Promise ? result as any : result;
    }

    if (descriptor.implementation) {
      const dependencies = this.resolveDependencies(descriptor);
      return new descriptor.implementation(...dependencies);
    }

    throw new Error(`No implementation or factory found for service: ${descriptor.token.name}`);
  }

  private resolveDependencies<T>(descriptor: ServiceDescriptor<T>): any[] {
    if (!descriptor.dependencies) {
      return [];
    }

    return descriptor.dependencies.map(dep => this.resolveInternal(dep, this.currentScope));
  }

  private applyDecorators<T>(token: ServiceToken<T>, instance: T): T {
    const decorators = this.decorators.get(token);
    if (!decorators) {
      return instance;
    }

    return decorators.reduce((decorated, decorator) => decorator(decorated), instance);
  }

  private applyInterceptors<T>(token: ServiceToken<T>, instance: T): T {
    const interceptors = this.interceptors.get(token);
    if (!interceptors || interceptors.length === 0) {
      return instance;
    }

    // Create proxy for interception
    return new Proxy(instance as any, {
      get: (target, prop) => {
        const originalValue = target[prop];
        
        if (typeof originalValue === 'function') {
          return (...args: any[]) => {
            const context: InterceptionContext = {
              target,
              propertyName: prop as string,
              args,
              token
            };

            // Apply interceptors
            for (const interceptor of interceptors) {
              const result = interceptor(context);
              if (result !== undefined) {
                return result;
              }
            }

            return originalValue.apply(target, args);
          };
        }

        return originalValue;
      }
    });
  }
}

/**
 * Service registration builder for fluent API
 */
export class ServiceRegistrationBuilder<T> {
  constructor(
    private readonly descriptor: ServiceDescriptor<T>,
    private readonly container: DependencyInjector
  ) {}

  /**
   * Set service dependencies
   */
  public withDependencies(...dependencies: ServiceToken[]): ServiceRegistrationBuilder<T> {
    this.descriptor.dependencies = dependencies;
    return this;
  }

  /**
   * Add service tags
   */
  public withTags(...tags: string[]): ServiceRegistrationBuilder<T> {
    this.descriptor.tags = [...(this.descriptor.tags || []), ...tags];
    return this;
  }

  /**
   * Add metadata
   */
  public withMetadata(metadata: Record<string, any>): ServiceRegistrationBuilder<T> {
    this.descriptor.metadata = { ...this.descriptor.metadata, ...metadata };
    return this;
  }

  /**
   * Add decorator
   */
  public withDecorator(decorator: (instance: T) => T): ServiceRegistrationBuilder<T> {
    this.container.addDecorator(this.descriptor.token, decorator);
    return this;
  }

  /**
   * Add interceptor
   */
  public withInterceptor(interceptor: (context: InterceptionContext) => any): ServiceRegistrationBuilder<T> {
    this.container.addInterceptor(this.descriptor.token, interceptor);
    return this;
  }
}

/**
 * Interception context
 */
export interface InterceptionContext {
  target: any;
  propertyName: string;
  args: any[];
  token: ServiceToken;
}

/**
 * Common service tokens
 */
export const ServiceTokens = {
  Logger: new ServiceToken<Logger>('Logger', 'Application logger service'),
  Config: new ServiceToken<any>('Config', 'Configuration service'),
  EventBus: new ServiceToken<any>('EventBus', 'Event bus service'),
  Cache: new ServiceToken<any>('Cache', 'Cache service')
};

/**
 * Default dependency injector instance
 */
export const defaultDI = new DependencyInjector();