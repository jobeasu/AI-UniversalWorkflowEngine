/**
 * @fileoverview Plugin Manager for extensible plugin system
 * @module @universal-workflow-engine/core/plugins
 */

import { Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';
import { EventBus } from '../events/EventBus';

/**
 * Plugin lifecycle states
 */
export enum PluginState {
  UNLOADED = 'unloaded',
  LOADING = 'loading',
  LOADED = 'loaded',
  STARTING = 'starting',
  STARTED = 'started',
  STOPPING = 'stopping',
  STOPPED = 'stopped',
  ERROR = 'error'
}

/**
 * Plugin interface
 */
export interface Plugin {
  readonly name: string;
  readonly version: string;
  readonly description?: string;
  readonly author?: string;
  readonly dependencies?: string[];
  readonly optionalDependencies?: string[];
  readonly metadata?: Record<string, any>;
  
  /**
   * Plugin initialization - called when plugin is loaded
   */
  initialize?(context: PluginContext): Promise<void> | void;
  
  /**
   * Plugin startup - called when plugin is started
   */
  start?(context: PluginContext): Promise<void> | void;
  
  /**
   * Plugin shutdown - called when plugin is stopped
   */
  stop?(context: PluginContext): Promise<void> | void;
  
  /**
   * Plugin cleanup - called when plugin is unloaded
   */
  dispose?(context: PluginContext): Promise<void> | void;
}

/**
 * Plugin context interface
 */
export interface PluginContext {
  readonly pluginName: string;
  readonly logger: Logger;
  readonly eventBus: EventBus;
  readonly config: any;
  readonly services: Map<string, any>;
  
  /**
   * Register a service
   */
  registerService(name: string, service: any): void;
  
  /**
   * Get a service
   */
  getService<T = any>(name: string): T | undefined;
  
  /**
   * Subscribe to events
   */
  subscribe(type: string, handler: (event: any) => void): string;
  
  /**
   * Emit events
   */
  emit(type: string, payload?: any): Promise<void>;
}

/**
 * Plugin registration info
 */
export interface PluginRegistration {
  plugin: Plugin;
  state: PluginState;
  context: PluginContext;
  error?: Error;
  loadTime?: number;
  startTime?: number;
}

/**
 * Plugin manager configuration
 */
export interface PluginManagerConfig {
  enableLogging?: boolean;
  enableDependencyResolution?: boolean;
  startTimeout?: number;
  stopTimeout?: number;
  enableHotReload?: boolean;
}

/**
 * Plugin loading options
 */
export interface PluginLoadOptions {
  config?: any;
  autoStart?: boolean;
  force?: boolean;
}

/**
 * Plugin manager for extensible plugin system
 */
export class PluginManager {
  private readonly config: Required<PluginManagerConfig>;
  private readonly logger: Logger;
  private readonly eventBus: EventBus;
  private readonly plugins: Map<string, PluginRegistration>;
  private readonly services: Map<string, any>;
  private readonly dependencyGraph: Map<string, Set<string>>;

  constructor(config: PluginManagerConfig = {}) {
    this.config = {
      enableLogging: true,
      enableDependencyResolution: true,
      startTimeout: 30000,
      stopTimeout: 10000,
      enableHotReload: false,
      ...config
    };

    this.logger = createLogger('PluginManager');
    this.eventBus = new EventBus();
    this.plugins = new Map();
    this.services = new Map();
    this.dependencyGraph = new Map();
  }

  /**
   * Load a plugin
   */
  public async load(plugin: Plugin, options: PluginLoadOptions = {}): Promise<void> {
    const { config = {}, autoStart = true, force = false } = options;

    if (this.plugins.has(plugin.name)) {
      if (!force) {
        throw new Error(`Plugin already loaded: ${plugin.name}`);
      }
      
      // Unload existing plugin first
      await this.unload(plugin.name);
    }

    // Create plugin registration
    const registration: PluginRegistration = {
      plugin,
      state: PluginState.UNLOADED,
      context: this.createPluginContext(plugin.name, config)
    };

    this.plugins.set(plugin.name, registration);

    try {
      // Update state
      registration.state = PluginState.LOADING;
      
      // Validate dependencies
      if (this.config.enableDependencyResolution) {
        await this.validateDependencies(plugin);
      }

      // Initialize plugin
      if (plugin.initialize) {
        const startTime = Date.now();
        await plugin.initialize(registration.context);
        registration.loadTime = Date.now() - startTime;
      }

      // Update state
      registration.state = PluginState.LOADED;
      
      // Build dependency graph
      this.updateDependencyGraph(plugin);
      
      // Emit event
      await this.eventBus.emit('plugin.loaded', {
        name: plugin.name,
        version: plugin.version
      });

      if (this.config.enableLogging) {
        this.logger.info(`Plugin loaded: ${plugin.name} v${plugin.version}`);
      }

      // Auto-start if enabled
      if (autoStart) {
        await this.start(plugin.name);
      }

    } catch (error) {
      registration.state = PluginState.ERROR;
      registration.error = error as Error;
      
      this.logger.error(`Failed to load plugin ${plugin.name}:`, error as Error);
      throw error;
    }
  }

  /**
   * Unload a plugin
   */
  public async unload(name: string): Promise<void> {
    const registration = this.plugins.get(name);
    if (!registration) {
      throw new Error(`Plugin not found: ${name}`);
    }

    try {
      // Stop plugin if running
      if (registration.state === PluginState.STARTED) {
        await this.stop(name);
      }

      // Dispose plugin
      if (registration.plugin.dispose) {
        await registration.plugin.dispose(registration.context);
      }

      // Clean up services registered by this plugin
      this.cleanupPluginServices(name);

      // Remove from dependency graph
      this.removeDependencyGraph(name);

      // Remove registration
      this.plugins.delete(name);

      // Emit event
      await this.eventBus.emit('plugin.unloaded', {
        name: registration.plugin.name,
        version: registration.plugin.version
      });

      if (this.config.enableLogging) {
        this.logger.info(`Plugin unloaded: ${name}`);
      }

    } catch (error) {
      registration.state = PluginState.ERROR;
      registration.error = error as Error;
      
      this.logger.error(`Failed to unload plugin ${name}:`, error as Error);
      throw error;
    }
  }

  /**
   * Start a plugin
   */
  public async start(name: string): Promise<void> {
    const registration = this.plugins.get(name);
    if (!registration) {
      throw new Error(`Plugin not found: ${name}`);
    }

    if (registration.state !== PluginState.LOADED && registration.state !== PluginState.STOPPED) {
      throw new Error(`Plugin cannot be started in state: ${registration.state}`);
    }

    try {
      // Update state
      registration.state = PluginState.STARTING;

      // Start dependencies first
      if (this.config.enableDependencyResolution) {
        await this.startDependencies(registration.plugin);
      }

      // Start plugin
      if (registration.plugin.start) {
        const startTime = Date.now();
        
        // Apply timeout
        const startPromise = registration.plugin.start(registration.context);
        if (startPromise) {
          await this.withTimeout(startPromise, this.config.startTimeout, `Plugin start timeout: ${name}`);
        }
        
        registration.startTime = Date.now() - startTime;
      }

      // Update state
      registration.state = PluginState.STARTED;

      // Emit event
      await this.eventBus.emit('plugin.started', {
        name: registration.plugin.name,
        version: registration.plugin.version
      });

      if (this.config.enableLogging) {
        this.logger.info(`Plugin started: ${name}`);
      }

    } catch (error) {
      registration.state = PluginState.ERROR;
      registration.error = error as Error;
      
      this.logger.error(`Failed to start plugin ${name}:`, error as Error);
      throw error;
    }
  }

  /**
   * Stop a plugin
   */
  public async stop(name: string): Promise<void> {
    const registration = this.plugins.get(name);
    if (!registration) {
      throw new Error(`Plugin not found: ${name}`);
    }

    if (registration.state !== PluginState.STARTED) {
      throw new Error(`Plugin cannot be stopped in state: ${registration.state}`);
    }

    try {
      // Update state
      registration.state = PluginState.STOPPING;

      // Stop plugins that depend on this one first
      await this.stopDependents(name);

      // Stop plugin
      if (registration.plugin.stop) {
        const stopPromise = registration.plugin.stop(registration.context);
        if (stopPromise) {
          await this.withTimeout(stopPromise, this.config.stopTimeout, `Plugin stop timeout: ${name}`);
        }
      }

      // Update state
      registration.state = PluginState.STOPPED;

      // Emit event
      await this.eventBus.emit('plugin.stopped', {
        name: registration.plugin.name,
        version: registration.plugin.version
      });

      if (this.config.enableLogging) {
        this.logger.info(`Plugin stopped: ${name}`);
      }

    } catch (error) {
      registration.state = PluginState.ERROR;
      registration.error = error as Error;
      
      this.logger.error(`Failed to stop plugin ${name}:`, error as Error);
      throw error;
    }
  }

  /**
   * Get plugin state
   */
  public getState(name: string): PluginState | undefined {
    return this.plugins.get(name)?.state;
  }

  /**
   * Check if plugin is loaded
   */
  public isLoaded(name: string): boolean {
    const state = this.getState(name);
    return state !== undefined && state !== PluginState.UNLOADED;
  }

  /**
   * Check if plugin is started
   */
  public isStarted(name: string): boolean {
    return this.getState(name) === PluginState.STARTED;
  }

  /**
   * Get all loaded plugins
   */
  public getLoadedPlugins(): Plugin[] {
    return Array.from(this.plugins.values())
      .filter(reg => reg.state !== PluginState.UNLOADED)
      .map(reg => reg.plugin);
  }

  /**
   * Get plugin by name
   */
  public getPlugin(name: string): Plugin | undefined {
    return this.plugins.get(name)?.plugin;
  }

  /**
   * Get plugin registration
   */
  public getRegistration(name: string): PluginRegistration | undefined {
    return this.plugins.get(name);
  }

  /**
   * Start all loaded plugins
   */
  public async startAll(): Promise<void> {
    const loadedPlugins = Array.from(this.plugins.values())
      .filter(reg => reg.state === PluginState.LOADED)
      .map(reg => reg.plugin.name);

    for (const name of loadedPlugins) {
      await this.start(name);
    }
  }

  /**
   * Stop all started plugins
   */
  public async stopAll(): Promise<void> {
    const startedPlugins = Array.from(this.plugins.values())
      .filter(reg => reg.state === PluginState.STARTED)
      .map(reg => reg.plugin.name);

    // Stop in reverse dependency order
    for (const name of startedPlugins.reverse()) {
      await this.stop(name);
    }
  }

  /**
   * Get plugin statistics
   */
  public getStats(): {
    total: number;
    byState: Record<PluginState, number>;
    totalServices: number;
  } {
    const stats = {
      total: this.plugins.size,
      byState: {} as Record<PluginState, number>,
      totalServices: this.services.size
    };

    // Initialize state counts
    for (const state of Object.values(PluginState)) {
      stats.byState[state] = 0;
    }

    // Count plugins by state
    for (const registration of this.plugins.values()) {
      stats.byState[registration.state]++;
    }

    return stats;
  }

  /**
   * Register global service
   */
  public registerService(name: string, service: any): void {
    this.services.set(name, service);
    this.logger.debug(`Registered global service: ${name}`);
  }

  /**
   * Get global service
   */
  public getService<T = any>(name: string): T | undefined {
    return this.services.get(name) as T;
  }

  /**
   * Get event bus
   */
  public getEventBus(): EventBus {
    return this.eventBus;
  }

  // Private methods

  private createPluginContext(pluginName: string, config: any): PluginContext {
    const pluginServices = new Map<string, any>();
    
    return {
      pluginName,
      logger: createLogger(`Plugin:${pluginName}`),
      eventBus: this.eventBus,
      config,
      services: pluginServices,
      
      registerService: (name: string, service: any) => {
        pluginServices.set(name, service);
        this.services.set(`${pluginName}.${name}`, service);
      },
      
      getService: <T = any>(name: string): T | undefined => {
        // Try plugin-specific service first
        let service = pluginServices.get(name);
        if (service) return service as T;
        
        // Try global service
        service = this.services.get(name);
        if (service) return service as T;
        
        // Try namespaced service
        return this.services.get(`${pluginName}.${name}`) as T;
      },
      
      subscribe: (type: string, handler: (event: any) => void): string => {
        return this.eventBus.subscribe(type, handler);
      },
      
      emit: (type: string, payload?: any): Promise<void> => {
        return this.eventBus.emit(type, payload);
      }
    };
  }

  private async validateDependencies(plugin: Plugin): Promise<void> {
    if (!plugin.dependencies) {
      return;
    }

    const missingDependencies: string[] = [];
    
    for (const dep of plugin.dependencies) {
      if (!this.isLoaded(dep)) {
        missingDependencies.push(dep);
      }
    }

    if (missingDependencies.length > 0) {
      throw new Error(`Missing dependencies for ${plugin.name}: ${missingDependencies.join(', ')}`);
    }
  }

  private updateDependencyGraph(plugin: Plugin): void {
    if (!plugin.dependencies) {
      return;
    }

    this.dependencyGraph.set(plugin.name, new Set(plugin.dependencies));
  }

  private removeDependencyGraph(name: string): void {
    this.dependencyGraph.delete(name);
    
    // Remove from other dependencies
    for (const deps of this.dependencyGraph.values()) {
      deps.delete(name);
    }
  }

  private async startDependencies(plugin: Plugin): Promise<void> {
    if (!plugin.dependencies) {
      return;
    }

    for (const dep of plugin.dependencies) {
      const depRegistration = this.plugins.get(dep);
      if (depRegistration && depRegistration.state === PluginState.LOADED) {
        await this.start(dep);
      }
    }
  }

  private async stopDependents(name: string): Promise<void> {
    const dependents: string[] = [];
    
    for (const [pluginName, deps] of this.dependencyGraph.entries()) {
      if (deps.has(name)) {
        dependents.push(pluginName);
      }
    }

    for (const dependent of dependents) {
      const registration = this.plugins.get(dependent);
      if (registration && registration.state === PluginState.STARTED) {
        await this.stop(dependent);
      }
    }
  }

  private cleanupPluginServices(pluginName: string): void {
    const keysToRemove: string[] = [];
    
    for (const [key] of this.services.entries()) {
      if (key.startsWith(`${pluginName}.`)) {
        keysToRemove.push(key);
      }
    }

    for (const key of keysToRemove) {
      this.services.delete(key);
    }
  }

  private async withTimeout<T>(promise: Promise<T>, timeout: number, message: string): Promise<T> {
    return Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error(message)), timeout);
      })
    ]);
  }
}