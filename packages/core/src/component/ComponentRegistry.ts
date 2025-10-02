/**
 * @fileoverview Component registry implementation
 * @module @universal-workflow-engine/core/component
 */

import {
  IComponent,
  IComponentRegistry,
  ComponentManifest,
  ComponentFactory,
  ComponentFilter,
  ComponentSource,
  CompatibilityResult,
  CompatibilityIssue,
  CompatibilityIssueType,
  AsyncResult,
  Logger
} from '@universal-workflow-engine/types';
import { EventEmitter } from 'eventemitter3';

/**
 * Component registry events
 */
export interface ComponentRegistryEvents {
  'component:registered': (manifest: ComponentManifest) => void;
  'component:loaded': (component: IComponent) => void;
  'component:error': (error: Error) => void;
}

/**
 * Component registry implementation
 */
export class ComponentRegistry extends EventEmitter<ComponentRegistryEvents> implements IComponentRegistry {
  private readonly logger: Logger;
  private readonly components: Map<string, IComponent>;
  private readonly manifests: Map<string, ComponentManifest>;
  private readonly factories: Map<string, ComponentFactory>;
  private initialized: boolean = false;

  constructor(options: {
    logger: Logger;
  }) {
    super();
    this.logger = options.logger;
    this.components = new Map();
    this.manifests = new Map();
    this.factories = new Map();
  }

  /**
   * Initialize the component registry
   */
  async initialize(): AsyncResult<void> {
    try {
      if (this.initialized) {
        return { success: true, value: undefined };
      }

      this.logger.info('Initializing component registry...');
      
      // Load built-in components (실제 구현 필요)
      await this.loadBuiltInComponents();
      
      this.initialized = true;
      this.logger.info('Component registry initialized successfully');
      
      return { success: true, value: undefined };
    } catch (error) {
      this.logger.error('Failed to initialize component registry', error as Error);
      return { success: false, error: error as Error };
    }
  }

  /**
   * Register a component
   */
  async register(
    manifest: ComponentManifest,
    factory: ComponentFactory
  ): AsyncResult<void> {
    try {
      const key = `${manifest.id}@${manifest.version}`;
      
      // Check if already registered
      if (this.manifests.has(key)) {
        return { success: false, error: new Error(`Component already registered: ${key}`) };
      }

      // Store manifest and factory
      this.manifests.set(key, manifest);
      this.factories.set(key, factory);

      this.emit('component:registered', manifest);
      this.logger.debug(`Component registered: ${key}`);

      return { success: true, value: undefined };
    } catch (error) {
      this.emit('component:error', error as Error);
      return { success: false, error: error as Error };
    }
  }

  /**
   * Get a component
   */
  async get(componentId: string, version?: string): AsyncResult<IComponent> {
    try {
      const key = version ? `${componentId}@${version}` : this.findLatestVersion(componentId);
      
      if (!key) {
        return { success: false, error: new Error(`Component not found: ${componentId}`) };
      }

      // Check if component is already instantiated
      let component = this.components.get(key);
      if (!component) {
        // Create component from factory
        const factory = this.factories.get(key);
        if (!factory) {
          return { success: false, error: new Error(`Component factory not found: ${key}`) };
        }

        component = await factory();
        this.components.set(key, component);
        this.emit('component:loaded', component);
      }

      return { success: true, value: component };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  /**
   * List all registered components
   */
  list(filter?: ComponentFilter): ComponentManifest[] {
    let manifests = Array.from(this.manifests.values());
    
    if (filter) {
      if (filter.type) {
        const types = Array.isArray(filter.type) ? filter.type : [filter.type];
        manifests = manifests.filter(m => types.includes(m.type));
      }
      if (filter.name) {
        manifests = manifests.filter(m => m.name.includes(filter.name!));
      }
      if (filter.version) {
        manifests = manifests.filter(m => m.version === filter.version);
      }
    }
    
    return manifests;
  }

  /**
   * Check if component exists
   */
  has(componentId: string, version?: string): boolean {
    const key = version ? `${componentId}@${version}` : this.findLatestVersion(componentId);
    return key ? this.manifests.has(key) : false;
  }

  /**
   * Unregister a component
   */
  async unregister(componentId: string, version?: string): AsyncResult<void> {
    try {
      const key = version ? `${componentId}@${version}` : this.findLatestVersion(componentId);
      
      if (!key) {
        return { success: false, error: new Error(`Component not found: ${componentId}`) };
      }

      this.components.delete(key);
      this.manifests.delete(key);
      this.factories.delete(key);

      this.logger.debug(`Component unregistered: ${key}`);
      return { success: true, value: undefined };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  /**
   * Get component manifest
   */
  getManifest(componentId: string, version?: string): ComponentManifest | undefined {
    const key = version ? `${componentId}@${version}` : this.findLatestVersion(componentId);
    return key ? this.manifests.get(key) : undefined;
  }

  /**
   * Load component from external source
   */
  async load(source: ComponentSource): AsyncResult<void> {
    try {
      // TODO: Implement dynamic loading based on source type
      this.logger.warn(`Dynamic loading not yet implemented for source: ${source.type}`);
      return { success: false, error: new Error('Dynamic loading not implemented') };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  /**
   * Validate component compatibility
   */
  async validateCompatibility(componentId: string, version?: string): AsyncResult<CompatibilityResult> {
    try {
      const manifest = this.getManifest(componentId, version);
      if (!manifest) {
        return { success: false, error: new Error(`Component not found: ${componentId}`) };
      }

      const issues: CompatibilityIssue[] = [];
      
      // Check dependencies
      if (manifest.dependencies) {
        for (const [depId, depVersion] of Object.entries(manifest.dependencies)) {
          if (!this.has(depId, depVersion)) {
            issues.push({
              type: CompatibilityIssueType.MISSING_DEPENDENCY,
              severity: 'error',
              message: `Missing dependency: ${depId}@${depVersion}`,
              component: componentId,
              dependency: depId
            });
          }
        }
      }

      return {
        success: true,
        value: {
          compatible: issues.length === 0,
          issues: issues.length > 0 ? issues : undefined
        }
      };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }

  /**
   * Find latest version of a component
   */
  private findLatestVersion(componentId: string): string | undefined {
    const keys = Array.from(this.manifests.keys()).filter(key => 
      key.startsWith(`${componentId}@`)
    );
    
    if (keys.length === 0) {
      return undefined;
    }

    // Simple version sorting (실제 구현에서는 semver 사용)
    return keys.sort().pop();
  }

  /**
   * Load built-in components
   */
  private async loadBuiltInComponents(): Promise<void> {
    // TODO: Load built-in activity, gateway, and event components
    this.logger.debug('Loading built-in components...');
    
    // 예시: 기본 활동 컴포넌트 등록
    // await this.register(
    //   { id: 'builtin.start', name: 'Start Event', version: '1.0.0', type: 'event' },
    //   () => new StartEventComponent()
    // );
  }

  /**
   * Shutdown the registry
   */
  async shutdown(): AsyncResult<void> {
    try {
      this.components.clear();
      this.manifests.clear();
      this.removeAllListeners();
      this.initialized = false;
      
      this.logger.info('Component registry shut down');
      return { success: true, value: undefined };
    } catch (error) {
      return { success: false, error: error as Error };
    }
  }
}