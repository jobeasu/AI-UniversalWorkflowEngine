/**
 * Universal Workflow Engine - Component System
 * 
 * 이 모듈은 워크플로우 엔진의 동적 컴포넌트 시스템을 제공합니다.
 * 컴포넌트 검증, 동적 모듈 가져오기, 플러그인 관리를 통해
 * 확장 가능하고 유연한 워크플로우 실행 환경을 구성합니다.
 */

// 컴포넌트 검증 시스템
export { ComponentValidator } from './ComponentValidator';
export type {
  ComponentDefinition,
  ComponentInterface,
  ComponentMethod,
  MethodParameter,
  ComponentEvent,
  ValidationResult,
  ValidationError,
  ValidationWarning,
  ValidationRule
} from './ComponentValidator';

// 동적 모듈 가져오기 시스템
export { DynamicImporter } from './DynamicImporter';
export type {
  ModuleMetadata,
  ImportOptions,
  ImportResult
} from './DynamicImporter';

// 플러그인 관리 시스템
export { PluginManager } from './PluginManager';
export type {
  Plugin,
  PluginContext,
  PluginLogger,
  PluginStorage,
  ServiceRegistry,
  PluginMetadata,
  PluginConfigSchema
} from './PluginManager';

import { ComponentValidator } from './ComponentValidator';
import { DynamicImporter } from './DynamicImporter';
import { PluginManager } from './PluginManager';

/**
 * 컴포넌트 시스템 팩토리
 * 
 * 컴포넌트 시스템의 모든 요소를 통합하여 관리하는 팩토리 클래스입니다.
 * 검증, 가져오기, 플러그인 관리를 통합하여 제공합니다.
 */
export class ComponentSystem {
  public readonly validator: ComponentValidator;
  public readonly importer: DynamicImporter;
  public readonly pluginManager: PluginManager;

  constructor(options: {
    validatorOptions?: any;
    importerOptions?: any;
    pluginManagerOptions?: any;
  } = {}) {
    this.validator = new ComponentValidator();
    this.importer = new DynamicImporter(options.importerOptions);
    this.pluginManager = new PluginManager(
      options.pluginManagerOptions,
      this.importer,
      this.validator
    );
  }

  /**
   * 시스템 초기화
   */
  public async initialize(): Promise<void> {
    // 기본 컴포넌트 시스템 초기화
    console.log('ComponentSystem: Initializing...');
    
    // 플러그인 자동 로드 등의 초기화 작업 수행
    console.log('ComponentSystem: Initialized');
  }

  /**
   * 시스템 종료
   */
  public async shutdown(): Promise<void> {
    console.log('ComponentSystem: Shutting down...');
    
    // 모든 플러그인 비활성화
    await this.pluginManager.deactivateAllPlugins();
    
    // 캐시 정리
    this.importer.clearCache();
    
    console.log('ComponentSystem: Shutdown complete');
  }

  /**
   * 통합 통계
   */
  public getSystemStats(): {
    plugins: ReturnType<PluginManager['getStats']>;
    cache: ReturnType<DynamicImporter['getCacheStats']>;
    validation: ReturnType<ComponentValidator['getValidationStats']>;
  } {
    return {
      plugins: this.pluginManager.getStats(),
      cache: this.importer.getCacheStats(),
      validation: this.validator.getValidationStats()
    };
  }
}