import { EventEmitter } from 'events';
import { DynamicImporter, ImportOptions, ImportResult } from './DynamicImporter';
import { ComponentValidator } from './ComponentValidator';

/**
 * 플러그인 인터페이스
 */
export interface Plugin {
  id: string;
  name: string;
  version: string;
  description?: string;
  author?: string;
  dependencies?: string[];
  activate?(context: PluginContext): Promise<void> | void;
  deactivate?(context: PluginContext): Promise<void> | void;
  onConfigChanged?(config: Record<string, any>): Promise<void> | void;
}

/**
 * 플러그인 컨텍스트
 */
export interface PluginContext {
  pluginId: string;
  config: Record<string, any>;
  logger: PluginLogger;
  emitter: EventEmitter;
  storage: PluginStorage;
  services: ServiceRegistry;
}

/**
 * 플러그인 로거
 */
export interface PluginLogger {
  info(message: string, ...args: any[]): void;
  warn(message: string, ...args: any[]): void;
  error(message: string, error?: Error, ...args: any[]): void;
  debug(message: string, ...args: any[]): void;
}

/**
 * 플러그인 스토리지
 */
export interface PluginStorage {
  get<T = any>(key: string): T | null;
  set<T = any>(key: string, value: T): void;
  delete(key: string): boolean;
  clear(): void;
  keys(): string[];
}

/**
 * 서비스 레지스트리
 */
export interface ServiceRegistry {
  register<T = any>(name: string, service: T): void;
  unregister(name: string): boolean;
  get<T = any>(name: string): T | null;
  has(name: string): boolean;
  list(): string[];
}

/**
 * 플러그인 메타데이터
 */
export interface PluginMetadata {
  id: string;
  name: string;
  version: string;
  path: string;
  description?: string;
  author?: string;
  dependencies: string[];
  status: 'inactive' | 'active' | 'loading' | 'error';
  loadedAt?: Date;
  activatedAt?: Date;
  error?: string;
  config: Record<string, any>;
}

/**
 * 플러그인 설정 스키마
 */
export interface PluginConfigSchema {
  [key: string]: {
    type: 'string' | 'number' | 'boolean' | 'object' | 'array';
    default?: any;
    required?: boolean;
    description?: string;
    enum?: any[];
    min?: number;
    max?: number;
  };
}

/**
 * 플러그인 관리자
 */
export class PluginManager extends EventEmitter {
  private readonly logger = new SimpleLogger('PluginManager');
  private readonly importer: DynamicImporter;
  private readonly _validator: ComponentValidator;
  
  // 플러그인 저장소
  private readonly plugins: Map<string, PluginMetadata> = new Map();
  private readonly pluginInstances: Map<string, Plugin> = new Map();
  private readonly pluginContexts: Map<string, PluginContext> = new Map();
  
  // 서비스 관리
  private readonly serviceRegistry: ServiceRegistry;
  private readonly globalStorage: Map<string, Map<string, any>> = new Map();
  
  // 설정
  private readonly config = {
    pluginDirectory: './plugins',
    autoActivate: true,
    maxLoadTime: 30000,
    enableHotReload: true,
    sandboxMode: false
  };

  constructor(
    config?: Partial<typeof PluginManager.prototype.config>,
    importer?: DynamicImporter,
    validator?: ComponentValidator
  ) {
    super();
    
    if (config) {
      Object.assign(this.config, config);
    }

    this.importer = importer || new DynamicImporter({
      cacheEnabled: true,
      enableWatching: this.config.enableHotReload,
      sandboxEnabled: this.config.sandboxMode
    });

    this._validator = validator || new ComponentValidator();
    this.serviceRegistry = this.createServiceRegistry();

    // 이벤트 설정
    this.setupEventHandlers();
    
    this.logger.info('PluginManager initialized');
  }

  /**
   * 플러그인 로드
   */
  public async loadPlugin(pluginPath: string, config: Record<string, any> = {}): Promise<PluginMetadata> {
    this.logger.info(`Loading plugin: ${pluginPath}`);

    try {
      // 플러그인 모듈 가져오기
      const importOptions: ImportOptions = {
        cache: true,
        timeout: this.config.maxLoadTime,
        sandbox: this.config.sandboxMode,
        validate: true
      };

      const importResult: ImportResult<Plugin> = await this.importer.importModule(
        pluginPath,
        importOptions
      );

      const plugin = importResult.module;

      // 플러그인 기본 검증
      this.validatePluginStructure(plugin);

      // 플러그인 ID 중복 확인
      if (this.plugins.has(plugin.id)) {
        throw new Error(`Plugin with ID '${plugin.id}' already exists`);
      }

      // 의존성 확인
      await this.checkDependencies(plugin);

      // 메타데이터 생성
      const metadata: PluginMetadata = {
        id: plugin.id,
        name: plugin.name,
        version: plugin.version,
        path: pluginPath,
        description: plugin.description,
        author: plugin.author,
        dependencies: plugin.dependencies || [],
        status: 'inactive',
        loadedAt: new Date(),
        config: { ...config }
      };

      // 플러그인 등록
      this.plugins.set(plugin.id, metadata);
      this.pluginInstances.set(plugin.id, plugin);

      // 컨텍스트 생성
      const context = this.createPluginContext(plugin.id, config);
      this.pluginContexts.set(plugin.id, context);

      this.logger.info(`Plugin loaded: ${plugin.id} (${plugin.name})`);
      this.emit('pluginLoaded', metadata);

      // 자동 활성화
      if (this.config.autoActivate) {
        await this.activatePlugin(plugin.id);
      }

      return metadata;

    } catch (error) {
      this.logger.error(`Failed to load plugin: ${pluginPath}`, error as Error);
      throw error;
    }
  }

  /**
   * 플러그인 언로드
   */
  public async unloadPlugin(pluginId: string): Promise<boolean> {
    const metadata = this.plugins.get(pluginId);
    if (!metadata) {
      return false;
    }

    this.logger.info(`Unloading plugin: ${pluginId}`);

    try {
      // 먼저 비활성화
      if (metadata.status === 'active') {
        await this.deactivatePlugin(pluginId);
      }

      // 정리
      this.pluginInstances.delete(pluginId);
      this.pluginContexts.delete(pluginId);
      this.globalStorage.delete(pluginId);
      this.plugins.delete(pluginId);

      // 모듈 언로드
      this.importer.unloadModule(metadata.path);

      this.logger.info(`Plugin unloaded: ${pluginId}`);
      this.emit('pluginUnloaded', { pluginId });

      return true;

    } catch (error) {
      this.logger.error(`Failed to unload plugin: ${pluginId}`, error as Error);
      return false;
    }
  }

  /**
   * 플러그인 활성화
   */
  public async activatePlugin(pluginId: string): Promise<boolean> {
    const metadata = this.plugins.get(pluginId);
    const plugin = this.pluginInstances.get(pluginId);
    const context = this.pluginContexts.get(pluginId);

    if (!metadata || !plugin || !context) {
      throw new Error(`Plugin not found: ${pluginId}`);
    }

    if (metadata.status === 'active') {
      return true;
    }

    this.logger.info(`Activating plugin: ${pluginId}`);

    try {
      metadata.status = 'loading';
      this.emit('pluginActivating', metadata);

      // 플러그인 활성화 호출
      if (plugin.activate) {
        await plugin.activate(context);
      }

      metadata.status = 'active';
      metadata.activatedAt = new Date();

      this.logger.info(`Plugin activated: ${pluginId}`);
      this.emit('pluginActivated', metadata);

      return true;

    } catch (error) {
      metadata.status = 'error';
      metadata.error = (error as Error).message;

      this.logger.error(`Failed to activate plugin: ${pluginId}`, error as Error);
      this.emit('pluginActivationError', { metadata, error });

      return false;
    }
  }

  /**
   * 플러그인 비활성화
   */
  public async deactivatePlugin(pluginId: string): Promise<boolean> {
    const metadata = this.plugins.get(pluginId);
    const plugin = this.pluginInstances.get(pluginId);
    const context = this.pluginContexts.get(pluginId);

    if (!metadata || !plugin || !context) {
      return false;
    }

    if (metadata.status !== 'active') {
      return true;
    }

    this.logger.info(`Deactivating plugin: ${pluginId}`);

    try {
      // 플러그인 비활성화 호출
      if (plugin.deactivate) {
        await plugin.deactivate(context);
      }

      metadata.status = 'inactive';
      delete metadata.activatedAt;

      this.logger.info(`Plugin deactivated: ${pluginId}`);
      this.emit('pluginDeactivated', metadata);

      return true;

    } catch (error) {
      this.logger.error(`Failed to deactivate plugin: ${pluginId}`, error as Error);
      return false;
    }
  }

  /**
   * 플러그인 재시작
   */
  public async restartPlugin(pluginId: string): Promise<boolean> {
    const success1 = await this.deactivatePlugin(pluginId);
    if (!success1) {
      return false;
    }

    const success2 = await this.activatePlugin(pluginId);
    return success2;
  }

  /**
   * 모든 플러그인 활성화
   */
  public async activateAllPlugins(): Promise<void> {
    const pluginIds = Array.from(this.plugins.keys());
    
    for (const pluginId of pluginIds) {
      try {
        await this.activatePlugin(pluginId);
      } catch (error) {
        this.logger.error(`Failed to activate plugin during batch activation: ${pluginId}`, error as Error);
      }
    }
  }

  /**
   * 모든 플러그인 비활성화
   */
  public async deactivateAllPlugins(): Promise<void> {
    const activePlugins = Array.from(this.plugins.values())
      .filter(p => p.status === 'active')
      .map(p => p.id);

    for (const pluginId of activePlugins) {
      try {
        await this.deactivatePlugin(pluginId);
      } catch (error) {
        this.logger.error(`Failed to deactivate plugin during batch deactivation: ${pluginId}`, error as Error);
      }
    }
  }

  /**
   * 플러그인 설정 업데이트
   */
  public async updatePluginConfig(
    pluginId: string,
    newConfig: Record<string, any>
  ): Promise<boolean> {
    const metadata = this.plugins.get(pluginId);
    const plugin = this.pluginInstances.get(pluginId);
    const context = this.pluginContexts.get(pluginId);

    if (!metadata || !plugin || !context) {
      return false;
    }

    this.logger.info(`Updating config for plugin: ${pluginId}`);

    try {
      // 설정 검증 (스키마가 있다면)
      // await this.validatePluginConfig(plugin, newConfig);

      // 설정 업데이트
      metadata.config = { ...metadata.config, ...newConfig };
      context.config = metadata.config;

      // 플러그인에 설정 변경 알림
      if (plugin.onConfigChanged) {
        await plugin.onConfigChanged(newConfig);
      }

      this.emit('pluginConfigUpdated', { pluginId, config: metadata.config });

      return true;

    } catch (error) {
      this.logger.error(`Failed to update config for plugin: ${pluginId}`, error as Error);
      return false;
    }
  }

  /**
   * 플러그인 목록 조회
   */
  public getPlugins(): PluginMetadata[] {
    return Array.from(this.plugins.values());
  }

  /**
   * 플러그인 조회
   */
  public getPlugin(pluginId: string): PluginMetadata | null {
    return this.plugins.get(pluginId) || null;
  }

  /**
   * 활성 플러그인 목록
   */
  public getActivePlugins(): PluginMetadata[] {
    return Array.from(this.plugins.values()).filter(p => p.status === 'active');
  }

  /**
   * 플러그인 통계
   */
  public getStats(): {
    total: number;
    active: number;
    inactive: number;
    error: number;
    loading: number;
  } {
    const plugins = Array.from(this.plugins.values());
    
    return {
      total: plugins.length,
      active: plugins.filter(p => p.status === 'active').length,
      inactive: plugins.filter(p => p.status === 'inactive').length,
      error: plugins.filter(p => p.status === 'error').length,
      loading: plugins.filter(p => p.status === 'loading').length
    };
  }

  /**
   * 서비스 레지스트리 접근
   */
  public getServiceRegistry(): ServiceRegistry {
    return this.serviceRegistry;
  }

  /**
   * 플러그인 구조 검증
   */
  private validatePluginStructure(plugin: any): void {
    if (!plugin || typeof plugin !== 'object') {
      throw new Error('Plugin must be an object');
    }

    const required = ['id', 'name', 'version'];
    for (const field of required) {
      if (!plugin[field]) {
        throw new Error(`Plugin missing required field: ${field}`);
      }
    }

    if (typeof plugin.id !== 'string' || !plugin.id.trim()) {
      throw new Error('Plugin ID must be a non-empty string');
    }

    if (typeof plugin.name !== 'string' || !plugin.name.trim()) {
      throw new Error('Plugin name must be a non-empty string');
    }

    if (typeof plugin.version !== 'string' || !plugin.version.trim()) {
      throw new Error('Plugin version must be a non-empty string');
    }

    // 선택적 메서드 검증
    const optionalMethods = ['activate', 'deactivate', 'onConfigChanged'];
    for (const method of optionalMethods) {
      if (plugin[method] && typeof plugin[method] !== 'function') {
        throw new Error(`Plugin ${method} must be a function`);
      }
    }
  }

  /**
   * 의존성 확인
   */
  private async checkDependencies(plugin: Plugin): Promise<void> {
    if (!plugin.dependencies || plugin.dependencies.length === 0) {
      return;
    }

    for (const depId of plugin.dependencies) {
      const depPlugin = this.plugins.get(depId);
      
      if (!depPlugin) {
        throw new Error(`Missing dependency: ${depId}`);
      }

      if (depPlugin.status === 'error') {
        throw new Error(`Dependency in error state: ${depId}`);
      }
    }
  }

  /**
   * 플러그인 컨텍스트 생성
   */
  private createPluginContext(pluginId: string, config: Record<string, any>): PluginContext {
    return {
      pluginId,
      config,
      logger: this.createPluginLogger(pluginId),
      emitter: new EventEmitter(),
      storage: this.createPluginStorage(pluginId),
      services: this.serviceRegistry
    };
  }

  /**
   * 플러그인 로거 생성
   */
  private createPluginLogger(pluginId: string): PluginLogger {
    const logger = new SimpleLogger(`Plugin:${pluginId}`);
    
    return {
      info: (message: string, ...args: any[]) => logger.info(message, ...args),
      warn: (message: string, ...args: any[]) => logger.warn(message, ...args),
      error: (message: string, error?: Error, ...args: any[]) => logger.error(message, error, ...args),
      debug: (message: string, ...args: any[]) => logger.debug(message, ...args)
    };
  }

  /**
   * 플러그인 스토리지 생성
   */
  private createPluginStorage(pluginId: string): PluginStorage {
    if (!this.globalStorage.has(pluginId)) {
      this.globalStorage.set(pluginId, new Map());
    }

    const storage = this.globalStorage.get(pluginId)!;

    return {
      get: <T = any>(key: string): T | null => {
        return storage.get(key) || null;
      },
      
      set: <T = any>(key: string, value: T): void => {
        storage.set(key, value);
      },
      
      delete: (key: string): boolean => {
        return storage.delete(key);
      },
      
      clear: (): void => {
        storage.clear();
      },
      
      keys: (): string[] => {
        return Array.from(storage.keys());
      }
    };
  }

  /**
   * 서비스 레지스트리 생성
   */
  private createServiceRegistry(): ServiceRegistry {
    const services = new Map<string, any>();

    return {
      register: <T = any>(name: string, service: T): void => {
        if (services.has(name)) {
          throw new Error(`Service already registered: ${name}`);
        }
        services.set(name, service);
        this.emit('serviceRegistered', { name, service });
      },

      unregister: (name: string): boolean => {
        const success = services.delete(name);
        if (success) {
          this.emit('serviceUnregistered', { name });
        }
        return success;
      },

      get: <T = any>(name: string): T | null => {
        return services.get(name) || null;
      },

      has: (name: string): boolean => {
        return services.has(name);
      },

      list: (): string[] => {
        return Array.from(services.keys());
      }
    };
  }

  /**
   * 이벤트 핸들러 설정
   */
  private setupEventHandlers(): void {
    // 핫 리로드 지원
    if (this.config.enableHotReload) {
      this.importer.on('moduleChanged', async ({ moduleId }: { moduleId: string }) => {
        // 변경된 모듈에 해당하는 플러그인 찾기
        for (const [pluginId, metadata] of this.plugins.entries()) {
          const expectedModuleId = metadata.path.replace(/[^a-zA-Z0-9]/g, '_');
          
          if (expectedModuleId === moduleId) {
            this.logger.info(`Hot reloading plugin: ${pluginId}`);
            
            try {
              await this.deactivatePlugin(pluginId);
              await this.importer.reloadModule(metadata.path);
              await this.activatePlugin(pluginId);
              
              this.emit('pluginHotReloaded', { pluginId });
            } catch (error) {
              this.logger.error(`Hot reload failed for plugin: ${pluginId}`, error as Error);
            }
            
            break;
          }
        }
      });
    }
  }
}

/**
 * 기본 로거 구현
 */
class SimpleLogger {
  constructor(private context: string) {}
  
  info(message: string, ...args: any[]): void {
    console.log(`[${this.context}] INFO: ${message}`, ...args);
  }
  
  warn(message: string, ...args: any[]): void {
    console.log(`[${this.context}] WARN: ${message}`, ...args);
  }
  
  error(message: string, error?: Error, ...args: any[]): void {
    console.log(`[${this.context}] ERROR: ${message}`, error ? error.message : '', ...args);
  }
  
  debug(message: string, ...args: any[]): void {
    console.log(`[${this.context}] DEBUG: ${message}`, ...args);
  }
}