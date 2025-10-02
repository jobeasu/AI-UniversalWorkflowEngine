/**
 * Validator.ts
 * 데이터 검증 기본 컴포넌트
 * 다양한 검증 규칙과 스키마 기반 데이터 검증 제공
 */

import { BaseComponent } from '../core/BaseComponent';
import { ComponentContext, ComponentResult } from '../types/component';
import { Logger } from '../utils/Logger';

export interface ValidationRule {
    /** 규칙 이름 */
    name: string;
    
    /** 검증 함수 */
    validator: string | Function;
    
    /** 오류 메시지 */
    message?: string;
    
    /** 규칙 매개변수 */
    params?: any;
    
    /** 규칙 활성화 여부 */
    enabled?: boolean;
}

export interface ValidatorConfig {
    /** 검증 규칙들 */
    rules: ValidationRule[];
    
    /** 검증 모드 */
    mode: 'strict' | 'lenient' | 'warn';
    
    /** 전체 스키마 */
    schema?: {
        type?: string;
        properties?: { [key: string]: any };
        required?: string[];
        additionalProperties?: boolean;
    };
    
    /** 커스텀 검증 함수 */
    customValidator?: string;
    
    /** 배치 검증 여부 */
    batchValidation?: boolean;
    
    /** 최대 오류 수 */
    maxErrors?: number;
    
    /** 빠른 실패 여부 */
    failFast?: boolean;
    
    /** 변환 허용 여부 */
    allowTransform?: boolean;
    
    /** 기본값 적용 여부 */
    applyDefaults?: boolean;
}

export interface ValidationError {
    field?: string;
    rule: string;
    message: string;
    value?: any;
    path?: string;
}

export interface ValidationStats {
    totalValidated: number;
    passedCount: number;
    failedCount: number;
    warnCount: number;
    errorCount: number;
    avgValidationTime: number;
}

export interface ValidationResult extends ComponentResult {
    valid: boolean;
    data?: any;
    errors: ValidationError[];
    warnings: ValidationError[];
    stats: ValidationStats;
    transformed?: boolean;
}

/**
 * 데이터 검증 컴포넌트
 * 다양한 규칙과 스키마를 사용한 데이터 검증 기능 제공
 */
export class Validator extends BaseComponent<ValidatorConfig> {
    protected readonly componentType = 'Validator';
    protected readonly version = '1.0.0';
    private readonly logger: Logger;
    private readonly builtInRules: Map<string, Function>;

    constructor(config: ValidatorConfig) {
        super();
        this.config = this.validateConfig(config);
        this.logger = new Logger(`Validator:${this.id}`);
        this.builtInRules = this.initializeBuiltInRules();
    }

    protected validateConfig(config: ValidatorConfig): ValidatorConfig {
        const errors: string[] = [];

        if (!config.rules || config.rules.length === 0) {
            errors.push('최소 하나의 검증 규칙이 필요합니다');
        }

        if (config.rules) {
            for (const rule of config.rules) {
                if (!rule.name) {
                    errors.push('모든 규칙은 name이 필요합니다');
                }
                if (!rule.validator) {
                    errors.push(`규칙 ${rule.name}에 validator가 필요합니다`);
                }
            }
        }

        const validModes = ['strict', 'lenient', 'warn'];
        if (config.mode && !validModes.includes(config.mode)) {
            errors.push(`mode는 다음 중 하나여야 합니다: ${validModes.join(', ')}`);
        }

        if (config.maxErrors && config.maxErrors <= 0) {
            errors.push('maxErrors는 양수여야 합니다');
        }

        if (errors.length > 0) {
            throw new Error(`Validator 설정 오류: ${errors.join(', ')}`);
        }

        return {
            mode: 'strict',
            batchValidation: true,
            maxErrors: 100,
            failFast: false,
            allowTransform: false,
            applyDefaults: false,
            ...config
        };
    }

    private initializeBuiltInRules(): Map<string, Function> {
        const rules = new Map<string, Function>();

        // 기본 타입 검증
        rules.set('type', (value: any, params: string) => {
            return typeof value === params;
        });

        // 필수 값 검증
        rules.set('required', (value: any) => {
            return value !== null && value !== undefined && value !== '';
        });

        // 길이 검증
        rules.set('minLength', (value: any, min: number) => {
            return value?.length >= min;
        });

        rules.set('maxLength', (value: any, max: number) => {
            return value?.length <= max;
        });

        // 숫자 범위 검증
        rules.set('min', (value: number, min: number) => {
            return typeof value === 'number' && value >= min;
        });

        rules.set('max', (value: number, max: number) => {
            return typeof value === 'number' && value <= max;
        });

        // 패턴 검증
        rules.set('pattern', (value: string, pattern: string) => {
            return new RegExp(pattern).test(value);
        });

        // 이메일 검증
        rules.set('email', (value: string) => {
            const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            return emailPattern.test(value);
        });

        // URL 검증
        rules.set('url', (value: string) => {
            try {
                new URL(value);
                return true;
            } catch {
                return false;
            }
        });

        // 날짜 검증
        rules.set('date', (value: any) => {
            return value instanceof Date || !isNaN(Date.parse(value));
        });

        // 배열 검증
        rules.set('array', (value: any) => {
            return Array.isArray(value);
        });

        // 객체 검증
        rules.set('object', (value: any) => {
            return value !== null && typeof value === 'object' && !Array.isArray(value);
        });

        // 열거형 검증
        rules.set('enum', (value: any, values: any[]) => {
            return Array.isArray(values) && values.includes(value);
        });

        return rules;
    }

    async execute(context: ComponentContext): Promise<ValidationResult> {
        const startTime = Date.now();
        const stats: ValidationStats = {
            totalValidated: 0,
            passedCount: 0,
            failedCount: 0,
            warnCount: 0,
            errorCount: 0,
            avgValidationTime: 0
        };

        try {
            this.logger.info('데이터 검증 시작');

            const inputData = context.data;
            const errors: ValidationError[] = [];
            const warnings: ValidationError[] = [];

            // 배치 검증 또는 단일 검증
            let validationData: any;
            if (this.config.batchValidation && Array.isArray(inputData)) {
                validationData = await this.validateBatch(inputData, errors, warnings, stats);
            } else {
                validationData = await this.validateSingle(inputData, errors, warnings, stats);
            }

            const executionTime = Date.now() - startTime;
            stats.avgValidationTime = executionTime / Math.max(stats.totalValidated, 1);

            const isValid = errors.length === 0 && (this.config.mode !== 'strict' || warnings.length === 0);

            this.logger.info(`검증 완료: ${stats.passedCount}/${stats.totalValidated} 통과, 오류: ${errors.length}, 경고: ${warnings.length}`);

            return {
                valid: isValid,
                data: validationData,
                errors,
                warnings,
                stats,
                transformed: this.config.allowTransform,
                metadata: {
                    executionTime,
                    validationMode: this.config.mode
                }
            };

        } catch (error) {
            const executionTime = Date.now() - startTime;
            const errorMessage = error instanceof Error ? error.message : '알 수 없는 오류';

            this.logger.error(`검증 실패: ${errorMessage}`);

            return {
                valid: false,
                errors: [{
                    rule: 'system',
                    message: errorMessage
                }],
                warnings: [],
                stats,
                metadata: {
                    executionTime,
                    errorDetails: error
                }
            };
        }
    }

    private async validateBatch(
        data: any[],
        errors: ValidationError[],
        warnings: ValidationError[],
        stats: ValidationStats
    ): Promise<any[]> {
        const results: any[] = [];
        stats.totalValidated = data.length;

        for (let i = 0; i < data.length; i++) {
            const item = data[i];
            const itemErrors: ValidationError[] = [];
            const itemWarnings: ValidationError[] = [];

            try {
                const validatedItem = await this.validateItem(item, itemErrors, itemWarnings, `[${i}]`);
                
                if (itemErrors.length === 0) {
                    stats.passedCount++;
                    results.push(validatedItem);
                } else {
                    stats.failedCount++;
                    if (this.config.mode === 'strict') {
                        // strict 모드에서는 하나라도 실패하면 전체 실패
                        errors.push(...itemErrors);
                        if (this.config.failFast) {
                            break;
                        }
                    } else {
                        warnings.push(...itemErrors);
                        results.push(validatedItem);
                    }
                }

                errors.push(...itemErrors);
                warnings.push(...itemWarnings);
                stats.errorCount += itemErrors.length;
                stats.warnCount += itemWarnings.length;

                // 최대 오류 수 체크
                if (this.config.maxErrors && errors.length >= this.config.maxErrors) {
                    this.logger.warn(`최대 오류 수(${this.config.maxErrors}) 도달`);
                    break;
                }

            } catch (error) {
                stats.failedCount++;
                errors.push({
                    path: `[${i}]`,
                    rule: 'validation',
                    message: error instanceof Error ? error.message : '검증 오류',
                    value: item
                });
            }
        }

        return results;
    }

    private async validateSingle(
        data: any,
        errors: ValidationError[],
        warnings: ValidationError[],
        stats: ValidationStats
    ): Promise<any> {
        stats.totalValidated = 1;

        try {
            const result = await this.validateItem(data, errors, warnings);
            
            if (errors.length === 0) {
                stats.passedCount = 1;
            } else {
                stats.failedCount = 1;
            }

            stats.errorCount = errors.length;
            stats.warnCount = warnings.length;

            return result;

        } catch (error) {
            stats.failedCount = 1;
            errors.push({
                rule: 'validation',
                message: error instanceof Error ? error.message : '검증 오류',
                value: data
            });
            return data;
        }
    }

    private async validateItem(
        data: any,
        errors: ValidationError[],
        warnings: ValidationError[],
        path?: string
    ): Promise<any> {
        let validatedData = data;

        // 기본값 적용
        if (this.config.applyDefaults && this.config.schema) {
            validatedData = this.applyDefaults(validatedData, this.config.schema);
        }

        // 스키마 검증
        if (this.config.schema) {
            await this.validateSchema(validatedData, this.config.schema, errors, warnings, path);
        }

        // 규칙 검증
        for (const rule of this.config.rules) {
            if (rule.enabled === false) continue;

            try {
                await this.validateRule(validatedData, rule, errors, warnings, path);
            } catch (error) {
                errors.push({
                    field: path,
                    rule: rule.name,
                    message: `규칙 실행 오류: ${error.message}`,
                    value: validatedData
                });
            }
        }

        // 커스텀 검증
        if (this.config.customValidator) {
            try {
                await this.validateCustom(validatedData, errors, warnings, path);
            } catch (error) {
                errors.push({
                    field: path,
                    rule: 'custom',
                    message: `커스텀 검증 오류: ${error.message}`,
                    value: validatedData
                });
            }
        }

        return validatedData;
    }

    private async validateSchema(
        data: any,
        schema: any,
        errors: ValidationError[],
        warnings: ValidationError[],
        path?: string
    ): Promise<void> {
        // 타입 검증
        if (schema.type && typeof data !== schema.type) {
            errors.push({
                field: path,
                rule: 'type',
                message: `타입이 일치하지 않음: 예상 ${schema.type}, 실제 ${typeof data}`,
                value: data
            });
        }

        // 객체 속성 검증
        if (schema.type === 'object' && schema.properties) {
            await this.validateObjectProperties(data, schema, errors, warnings, path);
        }

        // 필수 속성 검증
        if (schema.required) {
            await this.validateRequiredProperties(data, schema.required, errors, path);
        }
    }

    private async validateObjectProperties(
        data: any,
        schema: any,
        errors: ValidationError[],
        warnings: ValidationError[],
        basePath?: string
    ): Promise<void> {
        if (!data || typeof data !== 'object') return;

        for (const [propName, propSchema] of Object.entries(schema.properties)) {
            const propPath = basePath ? `${basePath}.${propName}` : propName;
            const propValue = data[propName];

            if (propValue !== undefined) {
                await this.validateSchema(propValue, propSchema, errors, warnings, propPath);
            }
        }

        // 추가 속성 검증
        if (schema.additionalProperties === false) {
            const allowedProps = Object.keys(schema.properties);
            const actualProps = Object.keys(data);
            const extraProps = actualProps.filter(prop => !allowedProps.includes(prop));

            for (const extraProp of extraProps) {
                warnings.push({
                    field: basePath ? `${basePath}.${extraProp}` : extraProp,
                    rule: 'additionalProperties',
                    message: `추가 속성이 허용되지 않음: ${extraProp}`,
                    value: data[extraProp]
                });
            }
        }
    }

    private async validateRequiredProperties(
        data: any,
        required: string[],
        errors: ValidationError[],
        basePath?: string
    ): Promise<void> {
        for (const requiredProp of required) {
            const propPath = basePath ? `${basePath}.${requiredProp}` : requiredProp;
            
            if (!data || data[requiredProp] === undefined || data[requiredProp] === null) {
                errors.push({
                    field: propPath,
                    rule: 'required',
                    message: `필수 속성이 누락됨: ${requiredProp}`,
                    value: data?.[requiredProp]
                });
            }
        }
    }

    private async validateRule(
        data: any,
        rule: ValidationRule,
        errors: ValidationError[],
        warnings: ValidationError[],
        path?: string
    ): Promise<void> {
        let validator: Function;

        // 내장 규칙 확인
        if (typeof rule.validator === 'string' && this.builtInRules.has(rule.validator)) {
            validator = this.builtInRules.get(rule.validator)!;
        }
        // 커스텀 함수
        else if (typeof rule.validator === 'function') {
            validator = rule.validator;
        }
        // 함수 문자열
        else if (typeof rule.validator === 'string') {
            validator = this.createValidatorFunction(rule.validator);
        }
        else {
            throw new Error(`지원하지 않는 validator 타입: ${typeof rule.validator}`);
        }

        // 검증 실행
        try {
            const isValid = await validator(data, rule.params);
            
            if (!isValid) {
                const error: ValidationError = {
                    field: path,
                    rule: rule.name,
                    message: rule.message || `규칙 위반: ${rule.name}`,
                    value: data
                };

                if (this.config.mode === 'warn') {
                    warnings.push(error);
                } else {
                    errors.push(error);
                }
            }
        } catch (error) {
            errors.push({
                field: path,
                rule: rule.name,
                message: `규칙 실행 실패: ${error.message}`,
                value: data
            });
        }
    }

    private async validateCustom(
        data: any,
        errors: ValidationError[],
        warnings: ValidationError[],
        path?: string
    ): Promise<void> {
        if (!this.config.customValidator) return;

        try {
            const customFunc = this.createValidatorFunction(this.config.customValidator);
            const result = await customFunc(data, this.config);

            if (result && typeof result === 'object') {
                // 상세 결과 반환
                if (result.errors) {
                    errors.push(...result.errors.map((error: any) => ({
                        ...error,
                        field: path ? `${path}.${error.field || ''}` : error.field
                    })));
                }
                if (result.warnings) {
                    warnings.push(...result.warnings.map((warning: any) => ({
                        ...warning,
                        field: path ? `${path}.${warning.field || ''}` : warning.field
                    })));
                }
            } else if (result === false) {
                // 단순 불린 반환
                errors.push({
                    field: path,
                    rule: 'custom',
                    message: '커스텀 검증 실패',
                    value: data
                });
            }
        } catch (error) {
            throw new Error(`커스텀 검증 함수 실행 실패: ${error.message}`);
        }
    }

    private createValidatorFunction(funcString: string): Function {
        try {
            return new Function('value', 'params', 'config', `
                "use strict";
                ${funcString}
            `);
        } catch (error) {
            throw new Error(`검증 함수 생성 실패: ${error.message}`);
        }
    }

    private applyDefaults(data: any, schema: any): any {
        if (!schema || typeof schema !== 'object') return data;

        // 스키마에 default 값이 있고 데이터가 undefined인 경우
        if (schema.default !== undefined && (data === undefined || data === null)) {
            return schema.default;
        }

        // 객체 속성에 대한 기본값 적용
        if (schema.type === 'object' && schema.properties && typeof data === 'object' && data !== null) {
            const result = { ...data };
            
            for (const [propName, propSchema] of Object.entries(schema.properties)) {
                result[propName] = this.applyDefaults(result[propName], propSchema);
            }
            
            return result;
        }

        return data;
    }

    protected cleanup(): Promise<void> {
        this.logger.info('Validator 컴포넌트 정리 중...');
        return Promise.resolve();
    }

    protected getComponentInfo() {
        return {
            type: this.componentType,
            version: this.version,
            description: '데이터 검증 컴포넌트',
            capabilities: [
                '스키마 기반 검증',
                '규칙 기반 검증',
                '커스텀 검증',
                '배치 검증',
                '타입 검증',
                '패턴 매칭'
            ],
            builtInRules: Array.from(this.builtInRules.keys()),
            configSchema: {
                rules: { type: 'array', required: true },
                mode: { type: 'string', required: false },
                schema: { type: 'object', required: false },
                customValidator: { type: 'string', required: false },
                batchValidation: { type: 'boolean', required: false },
                maxErrors: { type: 'number', required: false }
            }
        };
    }
}