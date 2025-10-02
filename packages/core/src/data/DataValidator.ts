/**
 * DataValidator.ts - 진짜 구현체
 * @fileoverview 데이터 검증 시스템
 * @module @universal-workflow-engine/core/data
 */

import { EventEmitter } from 'events';

// 검증 규칙 타입 열거형
export type ValidationRuleType = 
    | 'required' | 'optional' | 'type' | 'format' | 'range' | 'length' 
    | 'pattern' | 'enum' | 'custom' | 'dependency' | 'conditional' 
    | 'array' | 'object' | 'date' | 'number' | 'string' | 'boolean'
    | 'email' | 'url' | 'uuid' | 'ip' | 'phone' | 'credit_card'
    | 'password' | 'alpha' | 'alphanumeric' | 'numeric' | 'json';

// 검증 결과 심각도
export type ValidationSeverity = 'error' | 'warning' | 'info';

// 검증 컨텍스트
export type ValidationContext = 'create' | 'update' | 'delete' | 'read' | 'import' | 'export' | 'migration' | 'api' | 'form' | 'batch';

// 데이터 타입 열거형
export type DataType = 'string' | 'number' | 'boolean' | 'object' | 'array' | 'null' | 'undefined' | 'date' | 'function' | 'symbol' | 'bigint';

// 검증 규칙 인터페이스
export interface ValidationRule {
    id: string;
    type: ValidationRuleType;
    field: string;
    message: string;
    severity: ValidationSeverity;
    enabled: boolean;
    priority: number;
    conditions?: ValidationCondition[];
    parameters: {
        required?: boolean;
        dataType?: DataType;
        minLength?: number;
        maxLength?: number;
        minValue?: number;
        maxValue?: number;
        pattern?: string | RegExp;
        format?: string;
        enumValues?: any[];
        customValidator?: (value: any, context: ValidationExecutionContext) => boolean | Promise<boolean>;
        dependencies?: string[];
        allowedValues?: any[];
        forbiddenValues?: any[];
        transform?: (value: any) => any;
        normalize?: boolean;
        trim?: boolean;
        caseSensitive?: boolean;
        nullable?: boolean;
        defaultValue?: any;
    };
    metadata: {
        description?: string;
        category?: string;
        tags?: string[];
        source?: string;
        version?: string;
        author?: string;
        created?: Date;
        modified?: Date;
        deprecated?: boolean;
        replacedBy?: string;
    };
}

// 검증 조건 인터페이스
export interface ValidationCondition {
    field: string;
    operator: 'equals' | 'not_equals' | 'greater_than' | 'less_than' | 'contains' | 'not_contains' | 'in' | 'not_in' | 'exists' | 'not_exists' | 'matches' | 'not_matches';
    value: any;
    logicalOperator?: 'and' | 'or';
}

// 검증 실행 컨텍스트
export interface ValidationExecutionContext {
    data: any;
    field: string;
    rule: ValidationRule;
    context: ValidationContext;
    parentData?: any;
    path?: string;
    index?: number;
    metadata: Record<string, any>;
    options: ValidationOptions;
}

// 검증 결과 인터페이스
export interface ValidationResult {
    valid: boolean;
    field: string;
    rule: ValidationRule;
    message: string;
    severity: ValidationSeverity;
    value: any;
    path: string;
    context: ValidationContext;
    timestamp: Date;
    duration: number;
    metadata: Record<string, any>;
    suggestions?: string[];
    correctedValue?: any;
}

// 검증 요약 인터페이스
export interface ValidationSummary {
    totalRules: number;
    passedRules: number;
    failedRules: number;
    warningCount: number;
    errorCount: number;
    infoCount: number;
    duration: number;
    timestamp: Date;
    context: ValidationContext;
    valid: boolean;
    results: ValidationResult[];
    statistics: {
        ruleTypeStats: Map<ValidationRuleType, { total: number; passed: number; failed: number }>;
        fieldStats: Map<string, { total: number; passed: number; failed: number }>;
        severityStats: Map<ValidationSeverity, number>;
    };
}

// 검증 옵션 인터페이스
export interface ValidationOptions {
    context: ValidationContext;
    stopOnFirstError: boolean;
    includeWarnings: boolean;
    includeInfo: boolean;
    enableTransformations: boolean;
    enableNormalization: boolean;
    enableSuggestions: boolean;
    enableAutoCorrection: boolean;
    customValidators: Map<string, (value: any, context: ValidationExecutionContext) => boolean | Promise<boolean>>;
    validateDependencies: boolean;
    recursiveValidation: boolean;
    maxDepth: number;
    timeout: number;
    parallel: boolean;
    caching: boolean;
    profiling: boolean;
    locale: string;
    timezone: string;
}

// 검증 스키마 인터페이스
export interface ValidationSchema {
    id: string;
    name: string;
    version: string;
    description?: string;
    rules: ValidationRule[];
    extends?: string[];
    metadata: {
        created: Date;
        modified: Date;
        author?: string;
        tags?: string[];
        deprecated?: boolean;
    };
    options: Partial<ValidationOptions>;
}

// 검증 프로파일 인터페이스
export interface ValidationProfile {
    id: string;
    name: string;
    description?: string;
    schemas: string[];
    options: ValidationOptions;
    enabled: boolean;
    priority: number;
    contexts: ValidationContext[];
    conditions?: ValidationCondition[];
}

// 검증 이벤트 인터페이스
export interface ValidationEvent {
    type: 'validation_started' | 'validation_completed' | 'validation_failed' | 'rule_executed' | 'schema_loaded' | 'profile_activated';
    timestamp: Date;
    data: any;
    context: ValidationContext;
    duration?: number;
    error?: Error;
    metadata: Record<string, any>;
}

/**
 * 데이터 검증기
 * 다양한 데이터 검증 규칙을 적용하고 결과를 제공합니다.
 */
export class DataValidator extends EventEmitter {
    private schemas: Map<string, ValidationSchema>;
    private profiles: Map<string, ValidationProfile>;
    private customValidators: Map<string, (value: any, context: ValidationExecutionContext) => boolean | Promise<boolean>>;
    private cache: Map<string, ValidationSummary>;
    private statistics: {
        totalValidations: number;
        successfulValidations: number;
        failedValidations: number;
        averageValidationTime: number;
        ruleExecutionCount: Map<ValidationRuleType, number>;
        fieldValidationCount: Map<string, number>;
        errorFrequency: Map<string, number>;
    };

    private defaultOptions: ValidationOptions;

    constructor() {
        super();
        this.schemas = new Map();
        this.profiles = new Map();
        this.customValidators = new Map();
        this.cache = new Map();
        
        this.statistics = {
            totalValidations: 0,
            successfulValidations: 0,
            failedValidations: 0,
            averageValidationTime: 0,
            ruleExecutionCount: new Map(),
            fieldValidationCount: new Map(),
            errorFrequency: new Map()
        };

        this.defaultOptions = {
            context: 'api',
            stopOnFirstError: false,
            includeWarnings: true,
            includeInfo: false,
            enableTransformations: false,
            enableNormalization: true,
            enableSuggestions: true,
            enableAutoCorrection: false,
            customValidators: new Map(),
            validateDependencies: true,
            recursiveValidation: true,
            maxDepth: 10,
            timeout: 5000,
            parallel: false,
            caching: true,
            profiling: false,
            locale: 'ko-KR',
            timezone: 'Asia/Seoul'
        };

        this.initializeBuiltInValidators();
    }

    /**
     * 스키마 등록
     */
    registerSchema(schema: ValidationSchema): void {
        try {
            // 스키마 유효성 검사
            this.validateSchema(schema);

            // 확장 스키마 처리
            if (schema.extends && schema.extends.length > 0) {
                schema = this.mergeSchemas(schema);
            }

            this.schemas.set(schema.id, schema);
            this.emit('schemaRegistered', { schemaId: schema.id, schema });

        } catch (error) {
            this.emit('schemaRegistrationError', { schema, error });
            throw error;
        }
    }

    /**
     * 프로파일 등록
     */
    registerProfile(profile: ValidationProfile): void {
        try {
            // 프로파일에서 참조하는 스키마들이 존재하는지 확인
            for (const schemaId of profile.schemas) {
                if (!this.schemas.has(schemaId)) {
                    throw new Error(`Referenced schema not found: ${schemaId}`);
                }
            }

            this.profiles.set(profile.id, profile);
            this.emit('profileRegistered', { profileId: profile.id, profile });

        } catch (error) {
            this.emit('profileRegistrationError', { profile, error });
            throw error;
        }
    }

    /**
     * 커스텀 검증기 등록
     */
    registerCustomValidator(
        name: string, 
        validator: (value: any, context: ValidationExecutionContext) => boolean | Promise<boolean>
    ): void {
        this.customValidators.set(name, validator);
        this.emit('customValidatorRegistered', { name });
    }

    /**
     * 데이터 검증 수행
     */
    async validate(
        data: any, 
        schemaId: string, 
        options: Partial<ValidationOptions> = {}
    ): Promise<ValidationSummary> {
        const startTime = Date.now();
        const finalOptions = { ...this.defaultOptions, ...options };
        
        try {
            this.statistics.totalValidations++;

            // 캐시 확인
            const cacheKey = this.generateCacheKey(data, schemaId, finalOptions);
            if (finalOptions.caching && this.cache.has(cacheKey)) {
                const cachedResult = this.cache.get(cacheKey)!;
                this.emit('validationFromCache', { schemaId, cacheKey });
                return cachedResult;
            }

            const schema = this.schemas.get(schemaId);
            if (!schema) {
                throw new Error(`Schema not found: ${schemaId}`);
            }

            this.emit('validationStarted', {
                type: 'validation_started',
                timestamp: new Date(),
                data: finalOptions.profiling ? data : '[data omitted]',
                context: finalOptions.context,
                metadata: { schemaId, options: finalOptions }
            } as ValidationEvent);

            // 검증 실행
            const results = await this.executeValidation(data, schema, finalOptions);
            
            // 결과 요약 생성
            const summary = this.createValidationSummary(results, finalOptions.context, startTime);

            // 캐시 저장
            if (finalOptions.caching) {
                this.cache.set(cacheKey, summary);
            }

            // 통계 업데이트
            if (summary.valid) {
                this.statistics.successfulValidations++;
            } else {
                this.statistics.failedValidations++;
            }

            const duration = Date.now() - startTime;
            this.statistics.averageValidationTime = 
                (this.statistics.averageValidationTime * (this.statistics.totalValidations - 1) + duration) / this.statistics.totalValidations;

            this.emit('validationCompleted', {
                type: 'validation_completed',
                timestamp: new Date(),
                data: summary,
                context: finalOptions.context,
                duration,
                metadata: { schemaId, valid: summary.valid }
            } as ValidationEvent);

            return summary;

        } catch (error) {
            this.statistics.failedValidations++;
            
            this.emit('validationFailed', {
                type: 'validation_failed',
                timestamp: new Date(),
                data: null,
                context: finalOptions.context,
                duration: Date.now() - startTime,
                error: error as Error,
                metadata: { schemaId }
            } as ValidationEvent);

            throw error;
        }
    }

    /**
     * 프로파일을 사용한 검증
     */
    async validateWithProfile(
        data: any, 
        profileId: string, 
        options: Partial<ValidationOptions> = {}
    ): Promise<ValidationSummary[]> {
        const profile = this.profiles.get(profileId);
        if (!profile) {
            throw new Error(`Profile not found: ${profileId}`);
        }

        if (!profile.enabled) {
            throw new Error(`Profile is disabled: ${profileId}`);
        }

        // 프로파일 조건 확인
        if (profile.conditions && !this.evaluateConditions(profile.conditions, data)) {
            throw new Error(`Profile conditions not met: ${profileId}`);
        }

        const mergedOptions = { ...profile.options, ...options };
        const results: ValidationSummary[] = [];

        // 각 스키마에 대해 검증 수행
        for (const schemaId of profile.schemas) {
            const result = await this.validate(data, schemaId, mergedOptions);
            results.push(result);

            // 첫 번째 오류에서 중단 옵션
            if (mergedOptions.stopOnFirstError && !result.valid) {
                break;
            }
        }

        this.emit('profileValidationCompleted', { profileId, results });
        return results;
    }

    /**
     * 배치 검증
     */
    async validateBatch(
        dataItems: any[], 
        schemaId: string, 
        options: Partial<ValidationOptions> = {}
    ): Promise<ValidationSummary[]> {
        const finalOptions = { ...this.defaultOptions, context: 'batch' as ValidationContext, ...options };
        const results: ValidationSummary[] = [];

        if (finalOptions.parallel) {
            // 병렬 처리
            const promises = dataItems.map(item => 
                this.validate(item, schemaId, finalOptions).catch(error => {
                    // 개별 오류를 결과에 포함
                    return this.createErrorSummary(error, finalOptions.context);
                })
            );

            const batchResults = await Promise.allSettled(promises);
            for (const result of batchResults) {
                if (result.status === 'fulfilled') {
                    results.push(result.value);
                } else {
                    results.push(this.createErrorSummary(result.reason, finalOptions.context));
                }
            }
        } else {
            // 순차 처리
            for (let i = 0; i < dataItems.length; i++) {
                try {
                    const result = await this.validate(dataItems[i], schemaId, finalOptions);
                    results.push(result);
                } catch (error) {
                    results.push(this.createErrorSummary(error as Error, finalOptions.context));
                }

                // 첫 번째 오류에서 중단
                const lastResult = results[results.length - 1];
                if (finalOptions.stopOnFirstError && lastResult && !lastResult.valid) {
                    break;
                }
            }
        }

        this.emit('batchValidationCompleted', { schemaId, totalItems: dataItems.length, results });
        return results;
    }

    // Private 메서드들

    private initializeBuiltInValidators(): void {
        // 이메일 검증기
        this.registerCustomValidator('email', (value: any) => {
            if (typeof value !== 'string') return false;
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            return emailRegex.test(value);
        });

        // URL 검증기
        this.registerCustomValidator('url', (value: any) => {
            if (typeof value !== 'string') return false;
            try {
                new URL(value);
                return true;
            } catch {
                return false;
            }
        });

        // UUID 검증기
        this.registerCustomValidator('uuid', (value: any) => {
            if (typeof value !== 'string') return false;
            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
            return uuidRegex.test(value);
        });

        // IP 주소 검증기
        this.registerCustomValidator('ip', (value: any) => {
            if (typeof value !== 'string') return false;
            const ipRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
            return ipRegex.test(value);
        });

        // 전화번호 검증기 (한국)
        this.registerCustomValidator('phone', (value: any) => {
            if (typeof value !== 'string') return false;
            const phoneRegex = /^01[016789]-?\d{3,4}-?\d{4}$/;
            return phoneRegex.test(value.replace(/\s/g, ''));
        });

        // 신용카드 검증기 (Luhn 알고리즘)
        this.registerCustomValidator('credit_card', (value: any) => {
            if (typeof value !== 'string') return false;
            const cleaned = value.replace(/\s/g, '');
            if (!/^\d+$/.test(cleaned)) return false;
            
            let sum = 0;
            let shouldDouble = false;
            
            for (let i = cleaned.length - 1; i >= 0; i--) {
                let digit = parseInt(cleaned.charAt(i));
                
                if (shouldDouble) {
                    digit *= 2;
                    if (digit > 9) digit -= 9;
                }
                
                sum += digit;
                shouldDouble = !shouldDouble;
            }
            
            return sum % 10 === 0;
        });

        // 비밀번호 강도 검증기
        this.registerCustomValidator('password', (value: any, context: ValidationExecutionContext) => {
            if (typeof value !== 'string') return false;
            
            const minLength = context.rule.parameters.minLength || 8;
            if (value.length < minLength) return false;
            
            // 대문자, 소문자, 숫자, 특수문자 포함 여부
            const hasUpper = /[A-Z]/.test(value);
            const hasLower = /[a-z]/.test(value);
            const hasNumber = /\d/.test(value);
            const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(value);
            
            return hasUpper && hasLower && hasNumber && hasSpecial;
        });

        // JSON 검증기
        this.registerCustomValidator('json', (value: any) => {
            if (typeof value !== 'string') return false;
            try {
                JSON.parse(value);
                return true;
            } catch {
                return false;
            }
        });
    }

    private validateSchema(schema: ValidationSchema): void {
        if (!schema.id || !schema.name || !schema.version) {
            throw new Error('Schema must have id, name, and version');
        }

        if (!Array.isArray(schema.rules) || schema.rules.length === 0) {
            throw new Error('Schema must have at least one validation rule');
        }

        // 규칙 유효성 검사
        for (const rule of schema.rules) {
            this.validateRule(rule);
        }
    }

    private validateRule(rule: ValidationRule): void {
        if (!rule.id || !rule.type || !rule.field) {
            throw new Error('Rule must have id, type, and field');
        }

        if (!rule.message) {
            throw new Error('Rule must have a message');
        }

        // 타입별 매개변수 검증
        switch (rule.type) {
            case 'length':
                if (rule.parameters.minLength === undefined && rule.parameters.maxLength === undefined) {
                    throw new Error('Length rule must have minLength or maxLength');
                }
                break;
            case 'range':
                if (rule.parameters.minValue === undefined && rule.parameters.maxValue === undefined) {
                    throw new Error('Range rule must have minValue or maxValue');
                }
                break;
            case 'pattern':
                if (!rule.parameters.pattern) {
                    throw new Error('Pattern rule must have pattern');
                }
                break;
            case 'enum':
                if (!rule.parameters.enumValues || !Array.isArray(rule.parameters.enumValues)) {
                    throw new Error('Enum rule must have enumValues array');
                }
                break;
        }
    }

    private mergeSchemas(schema: ValidationSchema): ValidationSchema {
        const merged = { ...schema };
        const allRules: ValidationRule[] = [...schema.rules];

        for (const parentSchemaId of schema.extends!) {
            const parentSchema = this.schemas.get(parentSchemaId);
            if (!parentSchema) {
                throw new Error(`Parent schema not found: ${parentSchemaId}`);
            }

            // 부모 스키마의 규칙들을 추가 (중복 제거)
            for (const parentRule of parentSchema.rules) {
                const existingRule = allRules.find(r => r.id === parentRule.id);
                if (!existingRule) {
                    allRules.push(parentRule);
                }
            }
        }

        merged.rules = allRules;
        return merged;
    }

    private async executeValidation(
        data: any, 
        schema: ValidationSchema, 
        options: ValidationOptions
    ): Promise<ValidationResult[]> {
        const results: ValidationResult[] = [];
        const sortedRules = schema.rules.sort((a, b) => b.priority - a.priority);

        for (const rule of sortedRules) {
            if (!rule.enabled) continue;

            // 조건부 규칙 확인
            if (rule.conditions && !this.evaluateConditions(rule.conditions, data)) {
                continue;
            }

            const startTime = Date.now();
            
            try {
                const result = await this.executeRule(data, rule, options);
                result.duration = Date.now() - startTime;
                
                results.push(result);

                // 통계 업데이트
                this.updateRuleStatistics(rule.type, result.valid);

                this.emit('ruleExecuted', {
                    type: 'rule_executed',
                    timestamp: new Date(),
                    data: { rule: rule.id, valid: result.valid },
                    context: options.context,
                    duration: result.duration,
                    metadata: { field: rule.field, severity: result.severity }
                } as ValidationEvent);

                // 첫 번째 오류에서 중단
                if (options.stopOnFirstError && !result.valid && result.severity === 'error') {
                    break;
                }

            } catch (error) {
                const errorResult: ValidationResult = {
                    valid: false,
                    field: rule.field,
                    rule,
                    message: `Validation error: ${(error as Error).message}`,
                    severity: 'error',
                    value: this.getFieldValue(data, rule.field),
                    path: rule.field,
                    context: options.context,
                    timestamp: new Date(),
                    duration: Date.now() - startTime,
                    metadata: { error: (error as Error).message }
                };

                results.push(errorResult);
                this.updateRuleStatistics(rule.type, false);
            }
        }

        return results;
    }

    private async executeRule(
        data: any, 
        rule: ValidationRule, 
        options: ValidationOptions
    ): Promise<ValidationResult> {
        const value = this.getFieldValue(data, rule.field);
        const context: ValidationExecutionContext = {
            data,
            field: rule.field,
            rule,
            context: options.context,
            parentData: data,
            path: rule.field,
            metadata: {},
            options
        };

        let valid = true;
        let message = rule.message;
        let correctedValue: any = undefined;
        let suggestions: string[] = [];

        // 변환 및 정규화
        let processedValue = value;
        if (options.enableTransformations && rule.parameters.transform) {
            processedValue = rule.parameters.transform(value);
        }

        if (options.enableNormalization) {
            processedValue = this.normalizeValue(processedValue, rule);
        }

        // 타입별 검증 실행
        switch (rule.type) {
            case 'required':
                valid = this.validateRequired(processedValue);
                break;
            case 'type':
                valid = this.validateType(processedValue, rule.parameters.dataType!);
                break;
            case 'length':
                valid = this.validateLength(processedValue, rule.parameters);
                break;
            case 'range':
                valid = this.validateRange(processedValue, rule.parameters);
                break;
            case 'pattern':
                valid = this.validatePattern(processedValue, rule.parameters.pattern!);
                break;
            case 'enum':
                valid = this.validateEnum(processedValue, rule.parameters.enumValues!);
                break;
            case 'email':
            case 'url':
            case 'uuid':
            case 'ip':
            case 'phone':
            case 'credit_card':
            case 'password':
            case 'json':
                const validator = this.customValidators.get(rule.type);
                if (validator) {
                    valid = await validator(processedValue, context);
                }
                break;
            case 'custom':
                if (rule.parameters.customValidator) {
                    valid = await rule.parameters.customValidator(processedValue, context);
                }
                break;
        }

        // 제안사항 생성
        if (!valid && options.enableSuggestions) {
            suggestions = this.generateSuggestions(processedValue, rule);
        }

        // 자동 수정
        if (!valid && options.enableAutoCorrection) {
            correctedValue = this.attemptAutoCorrection(processedValue, rule);
        }

        return {
            valid,
            field: rule.field,
            rule,
            message,
            severity: rule.severity,
            value: processedValue,
            path: rule.field,
            context: options.context,
            timestamp: new Date(),
            duration: 0, // 호출자에서 설정
            metadata: context.metadata,
            suggestions: suggestions.length > 0 ? suggestions : undefined,
            correctedValue
        };
    }

    private validateRequired(value: any): boolean {
        return value !== null && value !== undefined && value !== '';
    }

    private validateType(value: any, expectedType: DataType): boolean {
        const actualType = this.getDataType(value);
        return actualType === expectedType;
    }

    private validateLength(value: any, params: ValidationRule['parameters']): boolean {
        if (typeof value !== 'string' && !Array.isArray(value)) {
            return false;
        }

        const length = value.length;
        
        if (params.minLength !== undefined && length < params.minLength) {
            return false;
        }
        
        if (params.maxLength !== undefined && length > params.maxLength) {
            return false;
        }

        return true;
    }

    private validateRange(value: any, params: ValidationRule['parameters']): boolean {
        if (typeof value !== 'number') {
            return false;
        }

        if (params.minValue !== undefined && value < params.minValue) {
            return false;
        }

        if (params.maxValue !== undefined && value > params.maxValue) {
            return false;
        }

        return true;
    }

    private validatePattern(value: any, pattern: string | RegExp): boolean {
        if (typeof value !== 'string') {
            return false;
        }

        const regex = pattern instanceof RegExp ? pattern : new RegExp(pattern);
        return regex.test(value);
    }

    private validateEnum(value: any, enumValues: any[]): boolean {
        return enumValues.includes(value);
    }

    private getFieldValue(data: any, fieldPath: string): any {
        const parts = fieldPath.split('.');
        let current = data;

        for (const part of parts) {
            if (current === null || current === undefined) {
                return undefined;
            }
            current = current[part];
        }

        return current;
    }

    private getDataType(value: any): DataType {
        if (value === null) return 'null';
        if (value === undefined) return 'undefined';
        if (Array.isArray(value)) return 'array';
        if (value instanceof Date) return 'date';
        
        const type = typeof value;
        return type as DataType;
    }

    private normalizeValue(value: any, rule: ValidationRule): any {
        if (typeof value === 'string') {
            if (rule.parameters.trim) {
                value = value.trim();
            }
            
            if (!rule.parameters.caseSensitive) {
                value = value.toLowerCase();
            }
        }

        return value;
    }

    private generateSuggestions(value: any, rule: ValidationRule): string[] {
        const suggestions: string[] = [];

        switch (rule.type) {
            case 'email':
                if (typeof value === 'string' && value.includes('@')) {
                    if (!value.includes('.')) {
                        suggestions.push('이메일 주소에 도메인 확장자가 누락되었습니다 (예: .com, .kr)');
                    }
                }
                break;
            case 'length':
                if (typeof value === 'string') {
                    if (rule.parameters.minLength && value.length < rule.parameters.minLength) {
                        suggestions.push(`최소 ${rule.parameters.minLength}자 이상 입력해주세요`);
                    }
                    if (rule.parameters.maxLength && value.length > rule.parameters.maxLength) {
                        suggestions.push(`최대 ${rule.parameters.maxLength}자까지 입력 가능합니다`);
                    }
                }
                break;
            case 'enum':
                if (rule.parameters.enumValues) {
                    suggestions.push(`허용된 값: ${rule.parameters.enumValues.join(', ')}`);
                }
                break;
        }

        return suggestions;
    }

    private attemptAutoCorrection(value: any, rule: ValidationRule): any {
        switch (rule.type) {
            case 'email':
                if (typeof value === 'string') {
                    // 간단한 이메일 수정 시도
                    if (!value.includes('@') && value.includes('.')) {
                        const parts = value.split('.');
                        if (parts.length >= 2) {
                            return `${parts[0]}@${parts.slice(1).join('.')}`;
                        }
                    }
                }
                break;
            case 'length':
                if (typeof value === 'string' && rule.parameters.maxLength) {
                    if (value.length > rule.parameters.maxLength) {
                        return value.substring(0, rule.parameters.maxLength);
                    }
                }
                break;
        }

        return undefined;
    }

    private evaluateConditions(conditions: ValidationCondition[], data: any): boolean {
        let result = true;
        let lastLogicalOperator: 'and' | 'or' = 'and';

        for (let i = 0; i < conditions.length; i++) {
            const condition = conditions[i];
            if (!condition) continue;
            
            const fieldValue = this.getFieldValue(data, condition.field);
            const conditionResult = this.evaluateCondition(fieldValue, condition);

            if (i === 0) {
                result = conditionResult;
            } else {
                if (lastLogicalOperator === 'and') {
                    result = result && conditionResult;
                } else {
                    result = result || conditionResult;
                }
            }

            lastLogicalOperator = condition.logicalOperator || 'and';
        }

        return result;
    }

    private evaluateCondition(fieldValue: any, condition: ValidationCondition): boolean {
        switch (condition.operator) {
            case 'equals':
                return fieldValue === condition.value;
            case 'not_equals':
                return fieldValue !== condition.value;
            case 'greater_than':
                return fieldValue > condition.value;
            case 'less_than':
                return fieldValue < condition.value;
            case 'contains':
                return typeof fieldValue === 'string' && fieldValue.includes(condition.value);
            case 'not_contains':
                return typeof fieldValue === 'string' && !fieldValue.includes(condition.value);
            case 'in':
                return Array.isArray(condition.value) && condition.value.includes(fieldValue);
            case 'not_in':
                return Array.isArray(condition.value) && !condition.value.includes(fieldValue);
            case 'exists':
                return fieldValue !== null && fieldValue !== undefined;
            case 'not_exists':
                return fieldValue === null || fieldValue === undefined;
            case 'matches':
                return typeof fieldValue === 'string' && new RegExp(condition.value).test(fieldValue);
            case 'not_matches':
                return typeof fieldValue === 'string' && !new RegExp(condition.value).test(fieldValue);
            default:
                return false;
        }
    }

    private createValidationSummary(
        results: ValidationResult[], 
        context: ValidationContext, 
        startTime: number
    ): ValidationSummary {
        const errors = results.filter(r => r.severity === 'error');
        const warnings = results.filter(r => r.severity === 'warning');
        const infos = results.filter(r => r.severity === 'info');
        const failed = results.filter(r => !r.valid);

        // 통계 생성
        const ruleTypeStats = new Map<ValidationRuleType, { total: number; passed: number; failed: number }>();
        const fieldStats = new Map<string, { total: number; passed: number; failed: number }>();
        const severityStats = new Map<ValidationSeverity, number>();

        for (const result of results) {
            // 규칙 타입 통계
            if (!ruleTypeStats.has(result.rule.type)) {
                ruleTypeStats.set(result.rule.type, { total: 0, passed: 0, failed: 0 });
            }
            const ruleTypeStat = ruleTypeStats.get(result.rule.type)!;
            ruleTypeStat.total++;
            if (result.valid) {
                ruleTypeStat.passed++;
            } else {
                ruleTypeStat.failed++;
            }

            // 필드 통계
            if (!fieldStats.has(result.field)) {
                fieldStats.set(result.field, { total: 0, passed: 0, failed: 0 });
            }
            const fieldStat = fieldStats.get(result.field)!;
            fieldStat.total++;
            if (result.valid) {
                fieldStat.passed++;
            } else {
                fieldStat.failed++;
            }

            // 심각도 통계
            const currentCount = severityStats.get(result.severity) || 0;
            severityStats.set(result.severity, currentCount + 1);
        }

        return {
            totalRules: results.length,
            passedRules: results.length - failed.length,
            failedRules: failed.length,
            warningCount: warnings.length,
            errorCount: errors.length,
            infoCount: infos.length,
            duration: Date.now() - startTime,
            timestamp: new Date(),
            context,
            valid: errors.length === 0,
            results,
            statistics: {
                ruleTypeStats,
                fieldStats,
                severityStats
            }
        };
    }

    private createErrorSummary(error: Error, context: ValidationContext): ValidationSummary {
        return {
            totalRules: 0,
            passedRules: 0,
            failedRules: 1,
            warningCount: 0,
            errorCount: 1,
            infoCount: 0,
            duration: 0,
            timestamp: new Date(),
            context,
            valid: false,
            results: [{
                valid: false,
                field: 'unknown',
                rule: {
                    id: 'error',
                    type: 'custom',
                    field: 'unknown',
                    message: error.message,
                    severity: 'error',
                    enabled: true,
                    priority: 0,
                    parameters: {},
                    metadata: {}
                },
                message: error.message,
                severity: 'error',
                value: undefined,
                path: 'unknown',
                context,
                timestamp: new Date(),
                duration: 0,
                metadata: { error: error.message }
            }],
            statistics: {
                ruleTypeStats: new Map(),
                fieldStats: new Map(),
                severityStats: new Map([['error', 1]])
            }
        };
    }

    private generateCacheKey(data: any, schemaId: string, options: ValidationOptions): string {
        const dataHash = this.hashData(data);
        const optionsHash = this.hashData(options);
        return `${schemaId}:${dataHash}:${optionsHash}`;
    }

    private hashData(data: any): string {
        return Buffer.from(JSON.stringify(data)).toString('base64').substring(0, 32);
    }

    private updateRuleStatistics(ruleType: ValidationRuleType, valid: boolean): void {
        const currentCount = this.statistics.ruleExecutionCount.get(ruleType) || 0;
        this.statistics.ruleExecutionCount.set(ruleType, currentCount + 1);

        if (!valid) {
            const errorCount = this.statistics.errorFrequency.get(ruleType) || 0;
            this.statistics.errorFrequency.set(ruleType, errorCount + 1);
        }
    }

    /**
     * 통계 조회
     */
    getStatistics() {
        return {
            ...this.statistics,
            cacheSize: this.cache.size,
            schemaCount: this.schemas.size,
            profileCount: this.profiles.size,
            customValidatorCount: this.customValidators.size
        };
    }

    /**
     * 캐시 지우기
     */
    clearCache(): void {
        this.cache.clear();
        this.emit('cacheCleared');
    }

    /**
     * 스키마 목록 조회
     */
    getSchemas(): ValidationSchema[] {
        return Array.from(this.schemas.values());
    }

    /**
     * 프로파일 목록 조회
     */
    getProfiles(): ValidationProfile[] {
        return Array.from(this.profiles.values());
    }

    /**
     * 리소스 정리
     */
    destroy(): void {
        this.schemas.clear();
        this.profiles.clear();
        this.customValidators.clear();
        this.cache.clear();
        this.removeAllListeners();
        this.emit('destroyed');
    }
}