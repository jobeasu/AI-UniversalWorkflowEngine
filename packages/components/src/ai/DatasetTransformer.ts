/**
 * DatasetTransformer.ts
 * 실시간 데이터 변환 및 전처리 컴포넌트
 * 다양한 데이터 소스의 실시간 변환, 정규화, 검증을 담당
 */

import { EventEmitter } from 'events';

export type DataType = 'string' | 'number' | 'boolean' | 'date' | 'object' | 'array' | 'binary';

export interface FieldDefinition {
    name: string;
    type: DataType;
    required: boolean;
    defaultValue?: any;
    validation?: {
        min?: number;
        max?: number;
        pattern?: RegExp;
        enum?: any[];
        custom?: (value: any) => boolean | string;
    };
    transformation?: {
        type: 'normalize' | 'format' | 'calculate' | 'lookup' | 'custom';
        config: any;
    };
}

export interface TransformationRule {
    id: string;
    name: string;
    description: string;
    sourceField: string;
    targetField: string;
    operation: 'copy' | 'convert' | 'calculate' | 'aggregate' | 'filter' | 'custom';
    config: {
        fromType?: DataType;
        toType?: DataType;
        formula?: string;
        conditions?: Array<{
            field: string;
            operator: '==' | '!=' | '>' | '<' | '>=' | '<=' | 'contains' | 'regex';
            value: any;
        }>;
        customFunction?: string;
        aggregation?: {
            method: 'sum' | 'avg' | 'min' | 'max' | 'count' | 'first' | 'last';
            groupBy?: string[];
            timeWindow?: number;
        };
    };
    enabled: boolean;
    priority: number;
}

export interface DatasetSchema {
    name: string;
    version: string;
    fields: FieldDefinition[];
    transformations: TransformationRule[];
    metadata: {
        source: string;
        createdAt: Date;
        updatedAt: Date;
        author: string;
        description: string;
    };
}

export interface ValidationResult {
    isValid: boolean;
    errors: Array<{
        field: string;
        message: string;
        value: any;
        rule: string;
    }>;
    warnings: Array<{
        field: string;
        message: string;
        value: any;
    }>;
}

export interface TransformationContext {
    source: string;
    timestamp: Date;
    batchId?: string;
    metadata?: Record<string, any>;
    previousValues?: Record<string, any>;
}

export interface DatasetStatistics {
    totalRecords: number;
    processedRecords: number;
    successfulTransformations: number;
    validationErrors: number;
    averageProcessingTime: number;
    fieldStatistics: Map<string, {
        nullCount: number;
        uniqueCount: number;
        averageValue?: number;
        minValue?: any;
        maxValue?: any;
        commonValues: Array<{ value: any; count: number }>;
    }>;
}

export class DatasetTransformer extends EventEmitter {
    private schemas: Map<string, DatasetSchema> = new Map();
    private cache: Map<string, any> = new Map();
    private lookupTables: Map<string, Map<any, any>> = new Map();
    private statistics: Map<string, DatasetStatistics> = new Map();
    private customFunctions: Map<string, Function> = new Map();
    private processingQueues: Map<string, any[]> = new Map();
    private batchSize = 1000;
    private maxCacheSize = 10000;

    constructor() {
        super();
        this.initializeBuiltInFunctions();
    }

    /**
     * 스키마 등록
     */
    registerSchema(schema: DatasetSchema): void {
        this.validateSchema(schema);
        this.schemas.set(schema.name, schema);
        
        // 통계 초기화
        this.statistics.set(schema.name, {
            totalRecords: 0,
            processedRecords: 0,
            successfulTransformations: 0,
            validationErrors: 0,
            averageProcessingTime: 0,
            fieldStatistics: new Map()
        });

        this.emit('schemaRegistered', { 
            schemaName: schema.name, 
            schema,
            timestamp: new Date()
        });
    }

    /**
     * 스키마 검증
     */
    private validateSchema(schema: DatasetSchema): void {
        if (!schema.name || typeof schema.name !== 'string') {
            throw new Error('Schema name is required and must be a string');
        }

        if (!schema.version || typeof schema.version !== 'string') {
            throw new Error('Schema version is required and must be a string');
        }

        if (!Array.isArray(schema.fields) || schema.fields.length === 0) {
            throw new Error('Schema must have at least one field');
        }

        for (const field of schema.fields) {
            if (!field.name || typeof field.name !== 'string') {
                throw new Error(`Field name is required: ${JSON.stringify(field)}`);
            }

            if (!field.type || !['string', 'number', 'boolean', 'date', 'object', 'array', 'binary'].includes(field.type)) {
                throw new Error(`Invalid field type for ${field.name}: ${field.type}`);
            }
        }

        // 변환 규칙 검증
        for (const rule of schema.transformations) {
            if (!rule.sourceField || !rule.targetField) {
                throw new Error(`Transformation rule ${rule.id} must have source and target fields`);
            }

            if (!schema.fields.some(f => f.name === rule.sourceField)) {
                throw new Error(`Source field ${rule.sourceField} not found in schema`);
            }
        }
    }

    /**
     * 단일 레코드 변환
     */
    async transformRecord(
        schemaName: string, 
        data: Record<string, any>, 
        context?: Partial<TransformationContext>
    ): Promise<{
        transformed: Record<string, any>;
        validation: ValidationResult;
        statistics: { processingTime: number };
    }> {
        const startTime = Date.now();
        const schema = this.schemas.get(schemaName);
        
        if (!schema) {
            throw new Error(`Schema not found: ${schemaName}`);
        }

        const fullContext: TransformationContext = {
            source: context?.source || 'unknown',
            timestamp: context?.timestamp || new Date(),
            batchId: context?.batchId,
            metadata: context?.metadata || {},
            previousValues: context?.previousValues || {}
        };

        // 1. 데이터 검증
        const validation = this.validateData(schema, data);
        
        // 2. 기본값 적용
        const dataWithDefaults = this.applyDefaults(schema, data);
        
        // 3. 변환 규칙 적용
        const transformed = await this.applyTransformations(schema, dataWithDefaults, fullContext);
        
        // 4. 통계 업데이트
        const processingTime = Date.now() - startTime;
        this.updateStatistics(schemaName, data, transformed, validation, processingTime);

        this.emit('recordTransformed', {
            schemaName,
            originalData: data,
            transformedData: transformed,
            validation,
            processingTime,
            context: fullContext
        });

        return {
            transformed,
            validation,
            statistics: { processingTime }
        };
    }

    /**
     * 배치 데이터 변환
     */
    async transformBatch(
        schemaName: string,
        records: Record<string, any>[],
        context?: Partial<TransformationContext>
    ): Promise<{
        results: Array<{
            transformed: Record<string, any>;
            validation: ValidationResult;
            originalIndex: number;
        }>;
        batchStatistics: {
            totalRecords: number;
            successfulTransformations: number;
            validationErrors: number;
            averageProcessingTime: number;
        };
    }> {
        const startTime = Date.now();
        const batchId = context?.batchId || `batch-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        
        const results: Array<{
            transformed: Record<string, any>;
            validation: ValidationResult;
            originalIndex: number;
        }> = [];

        let successfulTransformations = 0;
        let validationErrors = 0;

        // 배치 단위로 처리
        for (let i = 0; i < records.length; i += this.batchSize) {
            const batch = records.slice(i, i + this.batchSize);
            const batchPromises = batch.map(async (record, batchIndex) => {
                try {
                    const result = await this.transformRecord(schemaName, record, {
                        ...context,
                        batchId,
                        metadata: {
                            ...context?.metadata,
                            batchIndex: i + batchIndex,
                            totalRecords: records.length
                        }
                    });

                    if (result.validation.isValid) {
                        successfulTransformations++;
                    } else {
                        validationErrors++;
                    }

                    return {
                        transformed: result.transformed,
                        validation: result.validation,
                        originalIndex: i + batchIndex
                    };
                } catch (error) {
                    validationErrors++;
                    return {
                        transformed: {},
                        validation: {
                            isValid: false,
                            errors: [{
                                field: '__record__',
                                message: error instanceof Error ? error.message : 'Unknown error',
                                value: record,
                                rule: 'transformation'
                            }],
                            warnings: []
                        },
                        originalIndex: i + batchIndex
                    };
                }
            });

            const batchResults = await Promise.all(batchPromises);
            results.push(...batchResults);

            // 진행 상황 보고
            this.emit('batchProgress', {
                schemaName,
                batchId,
                processed: results.length,
                total: records.length,
                progress: (results.length / records.length) * 100
            });
        }

        const totalProcessingTime = Date.now() - startTime;
        const batchStatistics = {
            totalRecords: records.length,
            successfulTransformations,
            validationErrors,
            averageProcessingTime: totalProcessingTime / records.length
        };

        this.emit('batchTransformed', {
            schemaName,
            batchId,
            batchStatistics,
            totalProcessingTime
        });

        return { results, batchStatistics };
    }

    /**
     * 데이터 검증
     */
    private validateData(schema: DatasetSchema, data: Record<string, any>): ValidationResult {
        const errors: ValidationResult['errors'] = [];
        const warnings: ValidationResult['warnings'] = [];

        for (const field of schema.fields) {
            const value = data[field.name];

            // 필수 필드 검증
            if (field.required && (value === undefined || value === null)) {
                errors.push({
                    field: field.name,
                    message: `Required field is missing`,
                    value,
                    rule: 'required'
                });
                continue;
            }

            // 값이 없으면 건너뛰기
            if (value === undefined || value === null) {
                continue;
            }

            // 타입 검증
            if (!this.validateType(value, field.type)) {
                errors.push({
                    field: field.name,
                    message: `Invalid type. Expected ${field.type}, got ${typeof value}`,
                    value,
                    rule: 'type'
                });
                continue;
            }

            // 추가 검증 규칙
            if (field.validation) {
                const validationResult = this.validateField(value, field.validation);
                if (validationResult !== true) {
                    errors.push({
                        field: field.name,
                        message: validationResult,
                        value,
                        rule: 'validation'
                    });
                }
            }
        }

        return {
            isValid: errors.length === 0,
            errors,
            warnings
        };
    }

    /**
     * 타입 검증
     */
    private validateType(value: any, expectedType: DataType): boolean {
        switch (expectedType) {
            case 'string':
                return typeof value === 'string';
            case 'number':
                return typeof value === 'number' && !isNaN(value);
            case 'boolean':
                return typeof value === 'boolean';
            case 'date':
                return value instanceof Date || !isNaN(Date.parse(value));
            case 'object':
                return typeof value === 'object' && value !== null && !Array.isArray(value);
            case 'array':
                return Array.isArray(value);
            case 'binary':
                return value instanceof Buffer || value instanceof ArrayBuffer;
            default:
                return false;
        }
    }

    /**
     * 필드 검증
     */
    private validateField(value: any, validation: FieldDefinition['validation']): true | string {
        if (!validation) return true;

        if (validation.min !== undefined && value < validation.min) {
            return `Value ${value} is less than minimum ${validation.min}`;
        }

        if (validation.max !== undefined && value > validation.max) {
            return `Value ${value} is greater than maximum ${validation.max}`;
        }

        if (validation.pattern && typeof value === 'string' && !validation.pattern.test(value)) {
            return `Value does not match pattern ${validation.pattern}`;
        }

        if (validation.enum && !validation.enum.includes(value)) {
            return `Value ${value} is not in allowed values: ${validation.enum.join(', ')}`;
        }

        if (validation.custom) {
            const result = validation.custom(value);
            if (result !== true) {
                return typeof result === 'string' ? result : 'Custom validation failed';
            }
        }

        return true;
    }

    /**
     * 기본값 적용
     */
    private applyDefaults(schema: DatasetSchema, data: Record<string, any>): Record<string, any> {
        const result = { ...data };

        for (const field of schema.fields) {
            if (result[field.name] === undefined && field.defaultValue !== undefined) {
                result[field.name] = typeof field.defaultValue === 'function' 
                    ? field.defaultValue() 
                    : field.defaultValue;
            }
        }

        return result;
    }

    /**
     * 변환 규칙 적용
     */
    private async applyTransformations(
        schema: DatasetSchema,
        data: Record<string, any>,
        context: TransformationContext
    ): Promise<Record<string, any>> {
        let result = { ...data };

        // 우선순위에 따라 정렬
        const sortedRules = schema.transformations
            .filter(rule => rule.enabled)
            .sort((a, b) => (a.priority || 0) - (b.priority || 0));

        for (const rule of sortedRules) {
            try {
                result = await this.applyTransformationRule(rule, result, context);
            } catch (error) {
                this.emit('transformationError', {
                    ruleId: rule.id,
                    ruleName: rule.name,
                    error: error instanceof Error ? error.message : 'Unknown error',
                    data: result,
                    context
                });
            }
        }

        return result;
    }

    /**
     * 개별 변환 규칙 적용
     */
    private async applyTransformationRule(
        rule: TransformationRule,
        data: Record<string, any>,
        context: TransformationContext
    ): Promise<Record<string, any>> {
        const result = { ...data };
        const sourceValue = data[rule.sourceField];

        switch (rule.operation) {
            case 'copy':
                result[rule.targetField] = sourceValue;
                break;

            case 'convert':
                result[rule.targetField] = this.convertValue(
                    sourceValue,
                    rule.config.fromType!,
                    rule.config.toType!
                );
                break;

            case 'calculate':
                result[rule.targetField] = this.calculateValue(
                    rule.config.formula!,
                    data,
                    context
                );
                break;

            case 'aggregate':
                result[rule.targetField] = await this.aggregateValue(
                    rule.config.aggregation!,
                    data,
                    context
                );
                break;

            case 'filter':
                if (this.evaluateConditions(rule.config.conditions!, data)) {
                    result[rule.targetField] = sourceValue;
                }
                break;

            case 'custom':
                const customFunction = this.customFunctions.get(rule.config.customFunction!);
                if (customFunction) {
                    result[rule.targetField] = await customFunction(sourceValue, data, context);
                }
                break;
        }

        return result;
    }

    /**
     * 값 변환
     */
    private convertValue(value: any, fromType: DataType, toType: DataType): any {
        if (value === null || value === undefined) return value;

        switch (toType) {
            case 'string':
                return String(value);
            case 'number':
                const num = Number(value);
                return isNaN(num) ? 0 : num;
            case 'boolean':
                return Boolean(value);
            case 'date':
                return new Date(value);
            case 'object':
                return typeof value === 'string' ? JSON.parse(value) : value;
            case 'array':
                return Array.isArray(value) ? value : [value];
            default:
                return value;
        }
    }

    /**
     * 계산된 값 생성
     */
    private calculateValue(formula: string, data: Record<string, any>, context: TransformationContext): any {
        try {
            // 간단한 수식 계산기 (실제 환경에서는 더 안전한 방법 사용)
            const variables = { ...data, context };
            
            // 기본 수학 함수들
            const mathFunctions = {
                abs: Math.abs,
                ceil: Math.ceil,
                floor: Math.floor,
                round: Math.round,
                max: Math.max,
                min: Math.min,
                pow: Math.pow,
                sqrt: Math.sqrt,
                now: () => Date.now(),
                today: () => new Date().toISOString().split('T')[0]
            };

            // 변수와 함수를 결합
            const scope = { ...variables, ...mathFunctions };
            
            // 간단한 표현식 평가 (실제로는 더 안전한 파서 사용 권장)
            return this.evaluateExpression(formula, scope);
        } catch (error) {
            return null;
        }
    }

    /**
     * 표현식 평가 (간단한 구현)
     */
    private evaluateExpression(expression: string, scope: Record<string, any>): any {
        // 간단한 표현식 평가기
        // 실제 환경에서는 더 안전하고 강력한 파서 사용
        const cleanExpression = expression.replace(/[^a-zA-Z0-9+\-*/()._ ]/g, '');
        
        try {
            // Function 생성자를 사용한 간단한 평가
            const func = new Function(...Object.keys(scope), `return ${cleanExpression}`);
            return func(...Object.values(scope));
        } catch (error) {
            return null;
        }
    }

    /**
     * 집계 값 계산
     */
    private async aggregateValue(
        aggregation: NonNullable<TransformationRule['config']['aggregation']>,
        data: Record<string, any>,
        context: TransformationContext
    ): Promise<any> {
        // 실제 환경에서는 시계열 데이터베이스나 캐시를 사용
        // 여기서는 간단한 구현
        const cacheKey = `agg_${context.source}_${aggregation.method}_${JSON.stringify(aggregation.groupBy)}`;
        
        // 시간 윈도우 내의 데이터 가져오기
        const windowData = this.getWindowData(cacheKey, aggregation.timeWindow || 3600000); // 1시간 기본
        windowData.push(data);

        // 그룹화
        const groupedData = aggregation.groupBy 
            ? this.groupData(windowData, aggregation.groupBy)
            : { all: windowData };

        const results: Record<string, any> = {};

        for (const [groupKey, groupData] of Object.entries(groupedData)) {
            switch (aggregation.method) {
                case 'sum':
                    results[groupKey] = groupData.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
                    break;
                case 'avg':
                    const values = groupData.map(item => Number(item.value) || 0);
                    results[groupKey] = values.reduce((sum, val) => sum + val, 0) / values.length;
                    break;
                case 'min':
                    results[groupKey] = Math.min(...groupData.map(item => Number(item.value) || 0));
                    break;
                case 'max':
                    results[groupKey] = Math.max(...groupData.map(item => Number(item.value) || 0));
                    break;
                case 'count':
                    results[groupKey] = groupData.length;
                    break;
                case 'first':
                    results[groupKey] = groupData[0]?.value;
                    break;
                case 'last':
                    results[groupKey] = groupData[groupData.length - 1]?.value;
                    break;
            }
        }

        return aggregation.groupBy ? results : results.all;
    }

    /**
     * 조건 평가
     */
    private evaluateConditions(conditions: TransformationRule['config']['conditions'], data: Record<string, any>): boolean {
        if (!conditions || conditions.length === 0) return true;

        return conditions.every(condition => {
            const fieldValue = data[condition.field];
            const conditionValue = condition.value;

            switch (condition.operator) {
                case '==':
                    return fieldValue == conditionValue;
                case '!=':
                    return fieldValue != conditionValue;
                case '>':
                    return Number(fieldValue) > Number(conditionValue);
                case '<':
                    return Number(fieldValue) < Number(conditionValue);
                case '>=':
                    return Number(fieldValue) >= Number(conditionValue);
                case '<=':
                    return Number(fieldValue) <= Number(conditionValue);
                case 'contains':
                    return String(fieldValue).includes(String(conditionValue));
                case 'regex':
                    return new RegExp(conditionValue).test(String(fieldValue));
                default:
                    return false;
            }
        });
    }

    /**
     * 윈도우 데이터 조회
     */
    private getWindowData(cacheKey: string, timeWindow: number): any[] {
        const cached = this.cache.get(cacheKey) || [];
        const cutoff = Date.now() - timeWindow;
        
        return cached.filter((item: any) => item.timestamp > cutoff);
    }

    /**
     * 데이터 그룹화
     */
    private groupData(data: any[], groupBy: string[]): Record<string, any[]> {
        const groups: Record<string, any[]> = {};

        for (const item of data) {
            const groupKey = groupBy.map(field => item[field]).join('|');
            if (!groups[groupKey]) {
                groups[groupKey] = [];
            }
            groups[groupKey].push(item);
        }

        return groups;
    }

    /**
     * 통계 업데이트
     */
    private updateStatistics(
        schemaName: string,
        originalData: Record<string, any>,
        transformedData: Record<string, any>,
        validation: ValidationResult,
        processingTime: number
    ): void {
        const stats = this.statistics.get(schemaName);
        if (!stats) return;

        stats.totalRecords++;
        stats.processedRecords++;
        
        if (validation.isValid) {
            stats.successfulTransformations++;
        } else {
            stats.validationErrors++;
        }

        // 평균 처리 시간 업데이트
        stats.averageProcessingTime = (
            (stats.averageProcessingTime * (stats.processedRecords - 1) + processingTime) /
            stats.processedRecords
        );

        // 필드별 통계 업데이트
        for (const [fieldName, value] of Object.entries(transformedData)) {
            if (!stats.fieldStatistics.has(fieldName)) {
                stats.fieldStatistics.set(fieldName, {
                    nullCount: 0,
                    uniqueCount: 0,
                    commonValues: []
                });
            }

            const fieldStats = stats.fieldStatistics.get(fieldName)!;
            
            if (value === null || value === undefined) {
                fieldStats.nullCount++;
            } else {
                // 고유값 카운트 (간단한 구현)
                if (typeof value === 'number') {
                    if (fieldStats.minValue === undefined || value < fieldStats.minValue) {
                        fieldStats.minValue = value;
                    }
                    if (fieldStats.maxValue === undefined || value > fieldStats.maxValue) {
                        fieldStats.maxValue = value;
                    }
                    
                    fieldStats.averageValue = fieldStats.averageValue
                        ? (fieldStats.averageValue + value) / 2
                        : value;
                }
            }
        }
    }

    /**
     * 사용자 정의 함수 등록
     */
    registerCustomFunction(name: string, func: Function): void {
        this.customFunctions.set(name, func);
        this.emit('customFunctionRegistered', { name, timestamp: new Date() });
    }

    /**
     * 룩업 테이블 등록
     */
    registerLookupTable(name: string, data: Map<any, any>): void {
        this.lookupTables.set(name, data);
        this.emit('lookupTableRegistered', { 
            name, 
            size: data.size,
            timestamp: new Date()
        });
    }

    /**
     * 스키마 조회
     */
    getSchema(name: string): DatasetSchema | undefined {
        return this.schemas.get(name);
    }

    /**
     * 통계 조회
     */
    getStatistics(schemaName: string): DatasetStatistics | undefined {
        return this.statistics.get(schemaName);
    }

    /**
     * 모든 스키마 목록
     */
    getSchemaNames(): string[] {
        return Array.from(this.schemas.keys());
    }

    /**
     * 캐시 정리
     */
    clearCache(): void {
        this.cache.clear();
        this.emit('cacheCleared', { timestamp: new Date() });
    }

    /**
     * 빌트인 함수 초기화
     */
    private initializeBuiltInFunctions(): void {
        // 문자열 함수
        this.registerCustomFunction('uppercase', (value: string) => value?.toUpperCase());
        this.registerCustomFunction('lowercase', (value: string) => value?.toLowerCase());
        this.registerCustomFunction('trim', (value: string) => value?.trim());
        this.registerCustomFunction('substring', (value: string, start: number, length?: number) => 
            value?.substring(start, length ? start + length : undefined));

        // 날짜 함수
        this.registerCustomFunction('formatDate', (value: Date, format: string) => {
            if (!value) return value;
            const date = new Date(value);
            // 간단한 날짜 포맷터 (실제로는 더 강력한 라이브러리 사용)
            return date.toISOString().split('T')[0];
        });

        this.registerCustomFunction('addDays', (value: Date, days: number) => {
            if (!value) return value;
            const date = new Date(value);
            date.setDate(date.getDate() + days);
            return date;
        });

        // 수학 함수
        this.registerCustomFunction('multiply', (value: number, factor: number) => 
            (value || 0) * (factor || 1));
        this.registerCustomFunction('divide', (value: number, divisor: number) => 
            divisor !== 0 ? (value || 0) / divisor : 0);
        this.registerCustomFunction('percentage', (value: number, total: number) => 
            total !== 0 ? ((value || 0) / total) * 100 : 0);
    }

    /**
     * 리소스 정리
     */
    destroy(): void {
        this.removeAllListeners();
        this.schemas.clear();
        this.cache.clear();
        this.lookupTables.clear();
        this.statistics.clear();
        this.customFunctions.clear();
        this.processingQueues.clear();
    }
}