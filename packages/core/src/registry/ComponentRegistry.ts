/**
 * @fileoverview Component Registry for workflow component management
 * @module @universal-workflow-engine/core/registry
 */

import { Logger, ID } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';

/**
 * Component interface
 */
export interface Component {
  id: ID;
  name: string;
  version: string;
  description?: string;
  type: string;
  category?: string;
  tags?: string[];
  dependencies?: string[];
  metadata?: Record<string, any>;
}

/**
 * Component definition with implementation
 */
export interface ComponentDefinition extends Component {
  implementation: any;
  schema?: any;
  examples?: any[];
}

/**
 * Component registration options
 */
export interface ComponentRegistrationOptions {
  override?: boolean;
  validate?: boolean;
}

/**
 * Component query options
 */
export interface ComponentQuery {
  type?: string;
  category?: string;
  tags?: string[];
  name?: string;
  version?: string;
}

/**
 * Component registry configuration
 */
export interface ComponentRegistryConfig {
  enableValidation?: boolean;
  allowOverrides?: boolean;
}

/**
 * Component registry for managing workflow components
 */
export class ComponentRegistry {
  private readonly config: ComponentRegistryConfig;
  private readonly logger: Logger;
  private readonly components: Map<string, ComponentDefinition>;
  private readonly typeIndex: Map<string, Set<string>>;
  private readonly categoryIndex: Map<string, Set<string>>;
  private readonly tagIndex: Map<string, Set<string>>;

  constructor(config: ComponentRegistryConfig = {}) {
    this.config = {
      enableValidation: true,
      allowOverrides: false,
      ...config
    };
    
    this.logger = createLogger('ComponentRegistry');
    this.components = new Map();
    this.typeIndex = new Map();
    this.categoryIndex = new Map();
    this.tagIndex = new Map();
  }

  /**
   * Register a component
   */
  public register(component: ComponentDefinition, options: ComponentRegistrationOptions = {}): boolean {
    try {
      const componentKey = this.getComponentKey(component.id, component.version);
      
      // Check if component already exists
      if (this.components.has(componentKey)) {
        if (!this.config.allowOverrides && !options.override) {
          this.logger.warn(`Component already registered: ${componentKey}`);
          return false;
        }
        
        this.logger.info(`Overriding component: ${componentKey}`);
      }

      // Validate component if enabled
      if (this.config.enableValidation && options.validate !== false) {
        const validationResult = this.validateComponent(component);
        if (!validationResult.valid) {
          this.logger.error(`Component validation failed: ${validationResult.error}`);
          return false;
        }
      }

      // Register component
      this.components.set(componentKey, component);
      
      // Update indexes
      this.updateIndexes(component, componentKey);
      
      this.logger.info(`Registered component: ${component.name} v${component.version}`);
      return true;

    } catch (error) {
      this.logger.error(`Failed to register component:`, error as Error);
      return false;
    }
  }

  /**
   * Unregister a component
   */
  public unregister(id: ID, version?: string): boolean {
    try {
      if (version) {
        const componentKey = this.getComponentKey(id, version);
        const component = this.components.get(componentKey);
        
        if (component) {
          this.components.delete(componentKey);
          this.removeFromIndexes(component, componentKey);
          this.logger.info(`Unregistered component: ${id} v${version}`);
          return true;
        }
      } else {
        // Remove all versions
        const keysToRemove = Array.from(this.components.keys()).filter(key => 
          key.startsWith(`${id}@`)
        );
        
        for (const key of keysToRemove) {
          const component = this.components.get(key);
          if (component) {
            this.components.delete(key);
            this.removeFromIndexes(component, key);
          }
        }
        
        if (keysToRemove.length > 0) {
          this.logger.info(`Unregistered ${keysToRemove.length} versions of component: ${id}`);
          return true;
        }
      }
      
      this.logger.warn(`Component not found: ${id}${version ? ` v${version}` : ''}`);
      return false;

    } catch (error) {
      this.logger.error(`Failed to unregister component:`, error as Error);
      return false;
    }
  }

  /**
   * Get a component by ID and version
   */
  public get(id: ID, version?: string): ComponentDefinition | undefined {
    if (version) {
      const componentKey = this.getComponentKey(id, version);
      return this.components.get(componentKey);
    }
    
    // Get latest version
    const versions = this.getVersions(id);
    if (versions.length === 0) {
      return undefined;
    }
    
    // Simple version sorting - could be improved with semantic versioning
    const latestVersion = versions.sort().pop()!;
    const componentKey = this.getComponentKey(id, latestVersion);
    return this.components.get(componentKey);
  }

  /**
   * Get all versions of a component
   */
  public getVersions(id: ID): string[] {
    const versions: string[] = [];
    
    for (const key of this.components.keys()) {
      if (key.startsWith(`${id}@`)) {
        const version = key.split('@')[1];
        if (version) {
          versions.push(version);
        }
      }
    }
    
    return versions.sort();
  }

  /**
   * Search components by query
   */
  public search(query: ComponentQuery): ComponentDefinition[] {
    let candidateKeys = new Set(this.components.keys());

    // Filter by type
    if (query.type) {
      const typeKeys = this.typeIndex.get(query.type);
      if (typeKeys) {
        candidateKeys = new Set([...candidateKeys].filter(key => typeKeys.has(key)));
      } else {
        return [];
      }
    }

    // Filter by category
    if (query.category) {
      const categoryKeys = this.categoryIndex.get(query.category);
      if (categoryKeys) {
        candidateKeys = new Set([...candidateKeys].filter(key => categoryKeys.has(key)));
      } else {
        return [];
      }
    }

    // Filter by tags
    if (query.tags && query.tags.length > 0) {
      for (const tag of query.tags) {
        const tagKeys = this.tagIndex.get(tag);
        if (tagKeys) {
          candidateKeys = new Set([...candidateKeys].filter(key => tagKeys.has(key)));
        } else {
          return [];
        }
      }
    }

    // Filter by name and version
    const results = Array.from(candidateKeys)
      .map(key => this.components.get(key)!)
      .filter(component => {
        if (query.name && !component.name.includes(query.name)) {
          return false;
        }
        if (query.version && component.version !== query.version) {
          return false;
        }
        return true;
      });

    return results;
  }

  /**
   * Get all registered components
   */
  public getAll(): ComponentDefinition[] {
    return Array.from(this.components.values());
  }

  /**
   * Get components by type
   */
  public getByType(type: string): ComponentDefinition[] {
    const typeKeys = this.typeIndex.get(type);
    if (!typeKeys) {
      return [];
    }
    
    return Array.from(typeKeys)
      .map(key => this.components.get(key)!)
      .filter(Boolean);
  }

  /**
   * Get components by category
   */
  public getByCategory(category: string): ComponentDefinition[] {
    const categoryKeys = this.categoryIndex.get(category);
    if (!categoryKeys) {
      return [];
    }
    
    return Array.from(categoryKeys)
      .map(key => this.components.get(key)!)
      .filter(Boolean);
  }

  /**
   * Check if component exists
   */
  public has(id: ID, version?: string): boolean {
    if (version) {
      const componentKey = this.getComponentKey(id, version);
      return this.components.has(componentKey);
    }
    
    // Check if any version exists
    for (const key of this.components.keys()) {
      if (key.startsWith(`${id}@`)) {
        return true;
      }
    }
    
    return false;
  }

  /**
   * Get registry statistics
   */
  public getStats(): {
    total: number;
    byType: Record<string, number>;
    byCategory: Record<string, number>;
  } {
    const stats = {
      total: this.components.size,
      byType: {} as Record<string, number>,
      byCategory: {} as Record<string, number>
    };

    for (const [type, keys] of this.typeIndex.entries()) {
      stats.byType[type] = keys.size;
    }

    for (const [category, keys] of this.categoryIndex.entries()) {
      stats.byCategory[category] = keys.size;
    }

    return stats;
  }

  /**
   * Validate component definition
   */
  private validateComponent(component: ComponentDefinition): { valid: boolean; error?: string } {
    if (!component.id || !component.name || !component.version || !component.type) {
      return { valid: false, error: 'Missing required fields: id, name, version, type' };
    }

    if (!component.implementation) {
      return { valid: false, error: 'Missing component implementation' };
    }

    if (typeof component.implementation !== 'function' && typeof component.implementation !== 'object') {
      return { valid: false, error: 'Component implementation must be a function or object' };
    }

    return { valid: true };
  }

  /**
   * Update search indexes
   */
  private updateIndexes(component: ComponentDefinition, componentKey: string): void {
    // Type index
    if (!this.typeIndex.has(component.type)) {
      this.typeIndex.set(component.type, new Set());
    }
    this.typeIndex.get(component.type)!.add(componentKey);

    // Category index
    if (component.category) {
      if (!this.categoryIndex.has(component.category)) {
        this.categoryIndex.set(component.category, new Set());
      }
      this.categoryIndex.get(component.category)!.add(componentKey);
    }

    // Tag index
    if (component.tags) {
      for (const tag of component.tags) {
        if (!this.tagIndex.has(tag)) {
          this.tagIndex.set(tag, new Set());
        }
        this.tagIndex.get(tag)!.add(componentKey);
      }
    }
  }

  /**
   * Remove from search indexes
   */
  private removeFromIndexes(component: ComponentDefinition, componentKey: string): void {
    // Type index
    this.typeIndex.get(component.type)?.delete(componentKey);

    // Category index
    if (component.category) {
      this.categoryIndex.get(component.category)?.delete(componentKey);
    }

    // Tag index
    if (component.tags) {
      for (const tag of component.tags) {
        this.tagIndex.get(tag)?.delete(componentKey);
      }
    }
  }

  /**
   * Get component key for storage
   */
  private getComponentKey(id: ID, version: string): string {
    return `${id}@${version}`;
  }

  /**
   * Clear all components
   */
  public clear(): void {
    this.components.clear();
    this.typeIndex.clear();
    this.categoryIndex.clear();
    this.tagIndex.clear();
    this.logger.info('Component registry cleared');
  }
}