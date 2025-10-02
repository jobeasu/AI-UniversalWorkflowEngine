import { EventEmitter } from 'events';

/**
 * 컴포넌트 정의 인터페이스
 */
export interface ComponentDefinition {
  id: string;
  name: string;
  version: string;
  type: string;
  description?: string;
  dependencies?: string[];
  interfaces?: ComponentInterface[];
  metadata?: Record<string, any>;
  config?: Record<string, any>;
}

/**
 * 컴포넌트 인터페이스
 */
export interface ComponentInterface {
  name: string;
  methods: ComponentMethod[];
  events?: ComponentEvent[];
}

/**
 * 컴포넌트 메서드
 */
export interface ComponentMethod {
  name: string;
  parameters: MethodParameter[];
  returnType: string;
  description?: string;
}

/**
 * 메서드 파라미터
 */
export interface MethodParameter {
  name: string;
  type: string;
  required: boolean;
  description?: string;
}

/**
 * 컴포넌트 이벤트
 */
export interface ComponentEvent {
  name: string;
  payload?: string;
  description?: string;
}

/**
 * 검증 결과
 */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  score: number; // 0-100
}

/**
 * 검증 에러
 */
export interface ValidationError {
  type: 'structure' | 'dependency' | 'interface' | 'compatibility';
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

/**
 * 검증 경고
 */
export interface ValidationWarning {
  type: 'performance' | 'security' | 'maintainability';
  field: string;
  message: string;
  suggestion?: string;
}

/**
 * 검증 규칙
 */
export interface ValidationRule {
  name: string;
  type: 'required' | 'pattern' | 'range' | 'custom';
  field: string;
  condition: any;
  message: string;
  severity: 'error' | 'warning';
}

/**
 * 컴포넌트 검증기 - 컴포넌트 정의 및 구현의 유효성 검사
 */
export class ComponentValidator extends EventEmitter {
  private readonly logger = new SimpleLogger('ComponentValidator');
  private readonly rules: Map<string, ValidationRule[]> = new Map();
  private readonly validatedComponents: Map<string, ValidationResult> = new Map();
  
  constructor() {
    super();
    this.initializeDefaultRules();
  }

  /**
   * 컴포넌트 검증
   */
  public async validateComponent(component: ComponentDefinition): Promise<ValidationResult> {
    this.logger.info(`Validating component: ${component.id} (${component.name})`);

    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    try {
      // 기본 구조 검증
      this.validateBasicStructure(component, errors);
      
      // 의존성 검증
      this.validateDependencies(component, errors);
      
      // 인터페이스 검증
      this.validateInterfaces(component, errors);
      
      // 호환성 검증
      await this.validateCompatibility(component, errors, warnings);
      
      // 보안 검증
      this.validateSecurity(component, warnings);
      
      // 성능 검증
      this.validatePerformance(component, warnings);

      // 점수 계산
      const score = this.calculateScore(errors, warnings);

      const result: ValidationResult = {
        valid: errors.filter(e => e.severity === 'error').length === 0,
        errors,
        warnings,
        score
      };

      // 결과 캐시
      this.validatedComponents.set(component.id, result);
      
      this.logger.info(`Component validation completed: ${component.id} (score: ${score})`);
      this.emit('componentValidated', { component, result });

      return result;
    } catch (error) {
      this.logger.error(`Error validating component ${component.id}`, error as Error);
      
      const result: ValidationResult = {
        valid: false,
        errors: [{
          type: 'structure',
          field: 'general',
          message: `Validation error: ${(error as Error).message}`,
          severity: 'error'
        }],
        warnings: [],
        score: 0
      };

      return result;
    }
  }

  /**
   * 일괄 검증
   */
  public async validateComponents(components: ComponentDefinition[]): Promise<Map<string, ValidationResult>> {
    this.logger.info(`Validating ${components.length} components...`);
    
    const results = new Map<string, ValidationResult>();
    
    for (const component of components) {
      const result = await this.validateComponent(component);
      results.set(component.id, result);
    }
    
    this.emit('batchValidationCompleted', { 
      total: components.length,
      valid: Array.from(results.values()).filter(r => r.valid).length,
      results 
    });
    
    return results;
  }

  /**
   * 검증 규칙 추가
   */
  public addValidationRule(componentType: string, rule: ValidationRule): void {
    if (!this.rules.has(componentType)) {
      this.rules.set(componentType, []);
    }
    
    this.rules.get(componentType)!.push(rule);
    this.logger.info(`Validation rule added for ${componentType}: ${rule.name}`);
  }

  /**
   * 캐시된 검증 결과 조회
   */
  public getValidationResult(componentId: string): ValidationResult | null {
    return this.validatedComponents.get(componentId) || null;
  }

  /**
   * 검증 통계 조회
   */
  public getValidationStats(): {
    totalValidated: number;
    validComponents: number;
    averageScore: number;
    commonErrors: Array<{ type: string; count: number }>;
  } {
    const results = Array.from(this.validatedComponents.values());
    const totalValidated = results.length;
    const validComponents = results.filter(r => r.valid).length;
    const averageScore = results.reduce((sum, r) => sum + r.score, 0) / totalValidated || 0;
    
    // 공통 에러 집계
    const errorCounts = new Map<string, number>();
    for (const result of results) {
      for (const error of result.errors) {
        const key = `${error.type}:${error.field}`;
        errorCounts.set(key, (errorCounts.get(key) || 0) + 1);
      }
    }
    
    const commonErrors = Array.from(errorCounts.entries())
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      totalValidated,
      validComponents,
      averageScore,
      commonErrors
    };
  }

  /**
   * 기본 구조 검증
   */
  private validateBasicStructure(component: ComponentDefinition, errors: ValidationError[]): void {
    // 필수 필드 체크
    if (!component.id) {
      errors.push({
        type: 'structure',
        field: 'id',
        message: 'Component ID is required',
        severity: 'error'
      });
    }

    if (!component.name) {
      errors.push({
        type: 'structure',
        field: 'name',
        message: 'Component name is required',
        severity: 'error'
      });
    }

    if (!component.version) {
      errors.push({
        type: 'structure',
        field: 'version',
        message: 'Component version is required',
        severity: 'error'
      });
    }

    if (!component.type) {
      errors.push({
        type: 'structure',
        field: 'type',
        message: 'Component type is required',
        severity: 'error'
      });
    }

    // 버전 형식 검증
    if (component.version && !/^\d+\.\d+\.\d+/.test(component.version)) {
      errors.push({
        type: 'structure',
        field: 'version',
        message: 'Version must follow semantic versioning (x.y.z)',
        severity: 'warning'
      });
    }

    // ID 형식 검증
    if (component.id && !/^[a-zA-Z][a-zA-Z0-9._-]*$/.test(component.id)) {
      errors.push({
        type: 'structure',
        field: 'id',
        message: 'Component ID must start with letter and contain only alphanumeric, dot, underscore, or hyphen',
        severity: 'error'
      });
    }
  }

  /**
   * 의존성 검증
   */
  private validateDependencies(component: ComponentDefinition, errors: ValidationError[]): void {
    if (!component.dependencies) {
      return;
    }

    // 순환 의존성 체크
    const visited = new Set<string>();
    const visiting = new Set<string>();
    
    if (this.hasCircularDependency(component.id, component.dependencies, visited, visiting)) {
      errors.push({
        type: 'dependency',
        field: 'dependencies',
        message: 'Circular dependency detected',
        severity: 'error'
      });
    }

    // 의존성 형식 체크
    for (const dep of component.dependencies) {
      if (typeof dep !== 'string' || !dep.trim()) {
        errors.push({
          type: 'dependency',
          field: 'dependencies',
          message: `Invalid dependency format: ${dep}`,
          severity: 'error'
        });
      }
    }
  }

  /**
   * 인터페이스 검증
   */
  private validateInterfaces(component: ComponentDefinition, errors: ValidationError[]): void {
    if (!component.interfaces) {
      return;
    }

    for (const iface of component.interfaces) {
      // 인터페이스 이름 체크
      if (!iface.name) {
        errors.push({
          type: 'interface',
          field: 'interfaces',
          message: 'Interface name is required',
          severity: 'error'
        });
        continue;
      }

      // 메서드 검증
      if (!iface.methods || iface.methods.length === 0) {
        errors.push({
          type: 'interface',
          field: `interfaces.${iface.name}`,
          message: 'Interface must have at least one method',
          severity: 'warning'
        });
      }

      for (const method of iface.methods || []) {
        if (!method.name) {
          errors.push({
            type: 'interface',
            field: `interfaces.${iface.name}.methods`,
            message: 'Method name is required',
            severity: 'error'
          });
        }

        if (!method.returnType) {
          errors.push({
            type: 'interface',
            field: `interfaces.${iface.name}.methods.${method.name}`,
            message: 'Method return type is required',
            severity: 'error'
          });
        }

        // 파라미터 검증
        for (const param of method.parameters || []) {
          if (!param.name || !param.type) {
            errors.push({
              type: 'interface',
              field: `interfaces.${iface.name}.methods.${method.name}.parameters`,
              message: 'Parameter name and type are required',
              severity: 'error'
            });
          }
        }
      }
    }
  }

  /**
   * 호환성 검증
   */
  private async validateCompatibility(
    component: ComponentDefinition, 
    _errors: ValidationError[], 
    warnings: ValidationWarning[]
  ): Promise<void> {
    // 버전 호환성 체크 (기존 컴포넌트와 비교)
    const existing = this.validatedComponents.get(component.id);
    if (existing) {
      // 메이저 버전 변경 체크
      const [newMajor] = component.version.split('.');
      const [existingMajor] = existing.toString().split('.'); // 실제로는 기존 버전 정보 필요
      
      if (newMajor !== existingMajor) {
        warnings.push({
          type: 'maintainability',
          field: 'version',
          message: 'Major version change detected - may break compatibility',
          suggestion: 'Ensure backward compatibility or provide migration guide'
        });
      }
    }

    // 플랫폼 호환성 체크
    const supportedPlatforms = component.metadata?.['platforms'] || ['node'];
    if (!supportedPlatforms.includes('node')) {
      warnings.push({
        type: 'performance',
        field: 'metadata.platforms',
        message: 'Component may not be compatible with Node.js runtime',
        suggestion: 'Add Node.js platform support'
      });
    }
  }

  /**
   * 보안 검증
   */
  private validateSecurity(component: ComponentDefinition, warnings: ValidationWarning[]): void {
    // 민감한 정보가 설정에 있는지 체크
    const sensitiveKeys = ['password', 'key', 'secret', 'token'];
    const config = component.config || {};
    
    for (const [key, value] of Object.entries(config)) {
      const keyLower = key.toLowerCase();
      if (sensitiveKeys.some(sensitive => keyLower.includes(sensitive))) {
        if (typeof value === 'string' && value.length > 0) {
          warnings.push({
            type: 'security',
            field: `config.${key}`,
            message: 'Sensitive information should not be stored in component configuration',
            suggestion: 'Use environment variables or secure configuration management'
          });
        }
      }
    }

    // 외부 의존성 보안 체크
    const externalDeps = (component.dependencies || []).filter(dep => 
      dep.startsWith('http://') || dep.startsWith('https://')
    );
    
    if (externalDeps.length > 0) {
      warnings.push({
        type: 'security',
        field: 'dependencies',
        message: 'External dependencies detected - ensure they are from trusted sources',
        suggestion: 'Verify the security and integrity of external dependencies'
      });
    }
  }

  /**
   * 성능 검증
   */
  private validatePerformance(component: ComponentDefinition, warnings: ValidationWarning[]): void {
    // 의존성 수 체크
    if (component.dependencies && component.dependencies.length > 10) {
      warnings.push({
        type: 'performance',
        field: 'dependencies',
        message: 'High number of dependencies may impact performance',
        suggestion: 'Consider reducing dependencies or lazy loading'
      });
    }

    // 인터페이스 복잡도 체크
    if (component.interfaces) {
      for (const iface of component.interfaces) {
        if (iface.methods && iface.methods.length > 20) {
          warnings.push({
            type: 'performance',
            field: `interfaces.${iface.name}`,
            message: 'Interface has too many methods - consider splitting',
            suggestion: 'Break down large interfaces into smaller, focused ones'
          });
        }

        for (const method of iface.methods || []) {
          if (method.parameters && method.parameters.length > 8) {
            warnings.push({
              type: 'performance',
              field: `interfaces.${iface.name}.methods.${method.name}`,
              message: 'Method has too many parameters',
              suggestion: 'Use parameter objects for methods with many parameters'
            });
          }
        }
      }
    }
  }

  /**
   * 순환 의존성 체크
   */
  private hasCircularDependency(
    componentId: string,
    dependencies: string[],
    visited: Set<string>,
    visiting: Set<string>
  ): boolean {
    if (visiting.has(componentId)) {
      return true;
    }

    if (visited.has(componentId)) {
      return false;
    }

    visiting.add(componentId);

    for (const dep of dependencies) {
      // 실제로는 각 의존성의 의존성을 확인해야 함
      // 여기서는 간단한 체크만 수행
      if (dep === componentId) {
        return true;
      }
    }

    visiting.delete(componentId);
    visited.add(componentId);

    return false;
  }

  /**
   * 점수 계산
   */
  private calculateScore(errors: ValidationError[], warnings: ValidationWarning[]): number {
    let score = 100;
    
    // 에러에 따른 점수 차감
    for (const error of errors) {
      if (error.severity === 'error') {
        score -= 20;
      } else {
        score -= 10;
      }
    }

    // 경고에 따른 점수 차감
    warnings.forEach(() => {
      score -= 5;
    });

    return Math.max(0, score);
  }

  /**
   * 기본 검증 규칙 초기화
   */
  private initializeDefaultRules(): void {
    // Service 타입 컴포넌트 규칙
    this.addValidationRule('service', {
      name: 'Service Interface Required',
      type: 'required',
      field: 'interfaces',
      condition: (component: ComponentDefinition) => component.interfaces && component.interfaces.length > 0,
      message: 'Service components must define at least one interface',
      severity: 'error'
    });

    // Library 타입 컴포넌트 규칙
    this.addValidationRule('library', {
      name: 'Library Export Required',
      type: 'required',
      field: 'metadata.exports',
      condition: (component: ComponentDefinition) => component.metadata?.['exports'],
      message: 'Library components must define exports',
      severity: 'warning'
    });
  }
}

/**
 * 기본 로거 구현
 */
class SimpleLogger {
  constructor(private context: string) {}
  
  info(message: string): void {
    console.log(`[${this.context}] INFO: ${message}`);
  }
  
  warn(message: string): void {
    console.log(`[${this.context}] WARN: ${message}`);
  }
  
  error(message: string, error?: Error): void {
    console.log(`[${this.context}] ERROR: ${message}`, error ? error.message : '');
  }
  
  debug(message: string): void {
    console.log(`[${this.context}] DEBUG: ${message}`);
  }
}