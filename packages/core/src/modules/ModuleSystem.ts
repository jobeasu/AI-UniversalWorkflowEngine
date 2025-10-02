/**
 * @fileoverview Module System for dynamic module loading and management
 * @module @universal-workflow-engine/core/modules
 */

import { Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';
import { EventBus } from '../events/EventBus';

/**
 * Module interface
 */
export interface Module {
  readonly name: string;
  readonly version: string;
  readonly description?: string;
  readonly dependencies?: string[];
  readonly exports?: Record<string, any>;
  readonly metadata?: Record<string, any>;
  
  /**
   * Module initialization
   */
  initialize?(context: ModuleContext): Promise<void> | void;
  
  /**
   * Module cleanup
   */
  dispose?(): Promise<void> | void;
  
  /**
   * Module configuration
   */
  configure?(config: any): Promise<void> | void;
}

/**
 * Module context interface
 */
export interface ModuleContext {
  readonly moduleName: string;
  readonly logger: Logger;
  readonly eventBus: EventBus;
  readonly config: any;
  
  /**
   * Import another module
   */
  import(moduleName: string): Promise<Module | undefined>;
  
  /**
   * Register module export
   */
  export(name: string, value: any): void;
  
  /**
   * Get module export
   */
  require(moduleName: string, exportName?: string): any;
}

/**
 * Module registration info
 */
export interface ModuleRegistration {
  module: Module;
  context: ModuleContext;
  state: ModuleState;
  loadTime?: number;
  error?: Error;
  dependents: Set<string>;
}

/**
 * Module states
 */
export enum ModuleState {
  UNLOADED = 'unloaded',
  LOADING = 'loading',
  LOADED = 'loaded',
  INITIALIZING = 'initializing',
  INITIALIZED = 'initialized',
  ERROR = 'error',
  DISPOSING = 'disposing'
}

/**
 * Module loader interface
 */
export interface ModuleLoader {
  /**
   * Check if loader can handle the module path
   */
  canHandle(modulePath: string): boolean;
  
  /**
   * Load module from path
   */
  load(modulePath: string): Promise<Module>;
  
  /**
   * Get loader priority (higher = first)
   */
  getPriority(): number;
}

/**
 * Module system configuration
 */
export interface ModuleSystemConfig {
  enableDependencyResolution?: boolean;
  enableHotReload?: boolean;
  enableCaching?: boolean;
  moduleTimeout?: number;
  maxConcurrentLoads?: number;
}

/**
 * Built-in ES module loader
 */
export class ESModuleLoader implements ModuleLoader {
  canHandle(modulePath: string): boolean {
    return modulePath.endsWith('.js') || modulePath.endsWith('.mjs') || 
           modulePath.endsWith('.ts') || !modulePath.includes('.');
  }

  async load(modulePath: string): Promise<Module> {
    try {
      const moduleExports = await import(modulePath);
      
      // Handle default exports
      const module = moduleExports.default || moduleExports;
      
      if (!module.name) {
        throw new Error(`Module at ${modulePath} must export a name property`);
      }
      
      return module;
    } catch (error) {
      throw new Error(`Failed to load ES module ${modulePath}: ${error}`);
    }
  }

  getPriority(): number {
    return 100;
  }
}

/**
 * Built-in CommonJS module loader
 */
export class CommonJSModuleLoader implements ModuleLoader {
  canHandle(modulePath: string): boolean {
    return modulePath.endsWith('.cjs') || 
           (typeof require !== 'undefined' && !modulePath.includes('.'));
  }

  async load(modulePath: string): Promise<Module> {
    try {
      if (typeof require === 'undefined') {
        throw new Error('CommonJS require is not available');
      }
      
      const moduleExports = require(modulePath);
      const module = moduleExports.default || moduleExports;
      
      if (!module.name) {
        throw new Error(`Module at ${modulePath} must export a name property`);
      }
      
      return module;
    } catch (error) {
      throw new Error(`Failed to load CommonJS module ${modulePath}: ${error}`);
    }
  }

  getPriority(): number {
    return 50;
  }
}

/**
 * Module system for dynamic module loading and management
 */
export class ModuleSystem {
  private readonly config: Required<ModuleSystemConfig>;
  private readonly logger: Logger;
  private readonly eventBus: EventBus;
  private readonly modules: Map<string, ModuleRegistration>;
  private readonly loaders: ModuleLoader[];
  private readonly moduleCache: Map<string, Module>;
  private readonly loadingPromises: Map<string, Promise<void>>;

  constructor(config: ModuleSystemConfig = {}) {
    this.config = {
      enableDependencyResolution: true,
      enableHotReload: false,
      enableCaching: true,
      moduleTimeout: 30000,
      maxConcurrentLoads: 10,
      ...config
    };

    this.logger = createLogger('ModuleSystem');
    this.eventBus = new EventBus();
    this.modules = new Map();
    this.loaders = [];
    this.moduleCache = new Map();
    this.loadingPromises = new Map();

    // Register default loaders
    this.registerLoader(new ESModuleLoader());
    this.registerLoader(new CommonJSModuleLoader());
  }

  /**
   * Register a module loader
   */
  public registerLoader(loader: ModuleLoader): void {
    // Insert loader based on priority
    let insertIndex = this.loaders.length;
    for (let i = 0; i < this.loaders.length; i++) {
      const existingLoader = this.loaders[i];
      if (existingLoader && loader.getPriority() > existingLoader.getPriority()) {
        insertIndex = i;
        break;
      }
    }
    
    this.loaders.splice(insertIndex, 0, loader);
    this.logger.debug(`Registered module loader with priority ${loader.getPriority()}`);
  }

  /**
   * Load module from path or name
   */
  public async load(modulePathOrName: string, config?: any): Promise<Module> {
    // Check if already loading
    const loadingPromise = this.loadingPromises.get(modulePathOrName);
    if (loadingPromise) {
      await loadingPromise;
      const registration = this.modules.get(modulePathOrName);
      if (registration?.module) {
        return registration.module;
      }
    }

    // Check cache first
    if (this.config.enableCaching && this.moduleCache.has(modulePathOrName)) {
      const cachedModule = this.moduleCache.get(modulePathOrName)!;
      await this.registerModule(cachedModule, config);
      return cachedModule;
    }

    // Start loading
    const loadPromise = this.loadModuleInternal(modulePathOrName, config);
    this.loadingPromises.set(modulePathOrName, loadPromise);

    try {
      await loadPromise;
      const registration = this.modules.get(modulePathOrName);
      if (!registration?.module) {
        throw new Error(`Failed to load module: ${modulePathOrName}`);
      }
      return registration.module;
    } finally {
      this.loadingPromises.delete(modulePathOrName);
    }
  }

  /**
   * Register a module instance
   */
  public async register(module: Module, config?: any): Promise<void> {
    await this.registerModule(module, config);
  }

  /**
   * Unload a module
   */
  public async unload(moduleName: string): Promise<void> {
    const registration = this.modules.get(moduleName);
    if (!registration) {
      this.logger.warn(`Module not found for unloading: ${moduleName}`);
      return;
    }

    try {
      // Update state
      registration.state = ModuleState.DISPOSING;

      // Unload dependents first
      await this.unloadDependents(moduleName);

      // Dispose module
      if (registration.module.dispose) {
        await registration.module.dispose();
      }

      // Remove registration
      this.modules.delete(moduleName);

      // Remove from cache
      this.moduleCache.delete(moduleName);

      // Emit event
      await this.eventBus.emit('module.unloaded', {
        name: moduleName,
        version: registration.module.version
      });

      this.logger.info(`Module unloaded: ${moduleName}`);

    } catch (error) {
      registration.state = ModuleState.ERROR;
      registration.error = error as Error;
      this.logger.error(`Failed to unload module ${moduleName}:`, error as Error);
      throw error;
    }
  }

  /**
   * Get module by name
   */
  public get(moduleName: string): Module | undefined {
    return this.modules.get(moduleName)?.module;
  }

  /**
   * Check if module is loaded
   */
  public has(moduleName: string): boolean {
    const registration = this.modules.get(moduleName);
    return registration !== undefined && registration.state >= ModuleState.LOADED;
  }

  /**
   * Get all loaded modules
   */
  public getAll(): Module[] {
    return Array.from(this.modules.values())
      .filter(reg => reg.state >= ModuleState.LOADED)
      .map(reg => reg.module);
  }

  /**
   * Get module state
   */
  public getState(moduleName: string): ModuleState | undefined {
    return this.modules.get(moduleName)?.state;
  }

  /**
   * Get module dependencies
   */
  public getDependencies(moduleName: string): string[] {
    const registration = this.modules.get(moduleName);
    return registration?.module.dependencies || [];
  }

  /**
   * Get module dependents
   */
  public getDependents(moduleName: string): string[] {
    const registration = this.modules.get(moduleName);
    return registration ? Array.from(registration.dependents) : [];
  }

  /**
   * Clear all modules
   */
  public async clear(): Promise<void> {
    const moduleNames = Array.from(this.modules.keys());
    
    for (const name of moduleNames) {
      try {
        await this.unload(name);
      } catch (error) {
        this.logger.error(`Error unloading module ${name} during clear:`, error as Error);
      }
    }

    this.moduleCache.clear();
    this.logger.info('All modules cleared');
  }

  /**
   * Get module system statistics
   */
  public getStats(): {
    totalModules: number;
    byState: Record<ModuleState, number>;
    cacheSize: number;
    activeLoaders: number;
  } {
    const stats = {
      totalModules: this.modules.size,
      byState: {} as Record<ModuleState, number>,
      cacheSize: this.moduleCache.size,
      activeLoaders: this.loaders.length
    };

    // Initialize state counts
    for (const state of Object.values(ModuleState)) {
      stats.byState[state] = 0;
    }

    // Count modules by state
    for (const registration of this.modules.values()) {
      stats.byState[registration.state]++;
    }

    return stats;
  }

  /**
   * Get event bus
   */
  public getEventBus(): EventBus {
    return this.eventBus;
  }

  // Private methods

  private async loadModuleInternal(modulePathOrName: string, config?: any): Promise<void> {
    try {
      this.logger.debug(`Loading module: ${modulePathOrName}`);

      // Find appropriate loader
      const loader = this.findLoader(modulePathOrName);
      if (!loader) {
        throw new Error(`No loader found for module: ${modulePathOrName}`);
      }

      // Load module
      const startTime = Date.now();
      const module = await this.withTimeout(
        loader.load(modulePathOrName),
        this.config.moduleTimeout,
        `Module load timeout: ${modulePathOrName}`
      );

      const loadTime = Date.now() - startTime;

      // Cache module
      if (this.config.enableCaching) {
        this.moduleCache.set(modulePathOrName, module);
      }

      // Register module
      await this.registerModule(module, config, loadTime);

      this.logger.info(`Module loaded: ${module.name} v${module.version} (${loadTime}ms)`);

    } catch (error) {
      this.logger.error(`Failed to load module ${modulePathOrName}:`, error as Error);
      throw error;
    }
  }

  private async registerModule(module: Module, config?: any, loadTime?: number): Promise<void> {
    const registration: ModuleRegistration = {
      module,
      context: this.createModuleContext(module.name, config),
      state: ModuleState.LOADED,
      loadTime,
      dependents: new Set()
    };

    this.modules.set(module.name, registration);

    try {
      // Resolve dependencies
      if (this.config.enableDependencyResolution) {
        await this.resolveDependencies(module);
      }

      // Update dependents
      this.updateDependents(module);

      // Initialize module
      if (module.initialize) {
        registration.state = ModuleState.INITIALIZING;
        await module.initialize(registration.context);
        registration.state = ModuleState.INITIALIZED;
      }

      // Configure module
      if (module.configure && config) {
        await module.configure(config);
      }

      // Emit event
      await this.eventBus.emit('module.loaded', {
        name: module.name,
        version: module.version,
        loadTime
      });

    } catch (error) {
      registration.state = ModuleState.ERROR;
      registration.error = error as Error;
      throw error;
    }
  }

  private createModuleContext(moduleName: string, config?: any): ModuleContext {
    return {
      moduleName,
      logger: createLogger(`Module:${moduleName}`),
      eventBus: this.eventBus,
      config: config || {},

      import: async (moduleNameToImport: string): Promise<Module | undefined> => {
        try {
          return await this.load(moduleNameToImport);
        } catch (error) {
          this.logger.error(`Failed to import module ${moduleNameToImport} from ${moduleName}:`, error as Error);
          return undefined;
        }
      },

      export: (name: string, value: any): void => {
        const module = this.modules.get(moduleName)?.module;
        if (module && module.exports) {
          module.exports[name] = value;
        }
      },

      require: (moduleNameToRequire: string, exportName?: string): any => {
        const targetModule = this.modules.get(moduleNameToRequire)?.module;
        if (!targetModule || !targetModule.exports) {
          throw new Error(`Module ${moduleNameToRequire} not found or has no exports`);
        }

        if (exportName) {
          return targetModule.exports[exportName];
        }

        return targetModule.exports;
      }
    };
  }

  private findLoader(modulePath: string): ModuleLoader | undefined {
    return this.loaders.find(loader => loader.canHandle(modulePath));
  }

  private async resolveDependencies(module: Module): Promise<void> {
    if (!module.dependencies) {
      return;
    }

    for (const dependency of module.dependencies) {
      if (!this.has(dependency)) {
        await this.load(dependency);
      }
    }
  }

  private updateDependents(module: Module): void {
    if (!module.dependencies) {
      return;
    }

    for (const dependency of module.dependencies) {
      const dependencyRegistration = this.modules.get(dependency);
      if (dependencyRegistration) {
        dependencyRegistration.dependents.add(module.name);
      }
    }
  }

  private async unloadDependents(moduleName: string): Promise<void> {
    const registration = this.modules.get(moduleName);
    if (!registration) {
      return;
    }

    const dependents = Array.from(registration.dependents);
    for (const dependent of dependents) {
      await this.unload(dependent);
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

/**
 * Default module system instance
 */
export const defaultModuleSystem = new ModuleSystem();