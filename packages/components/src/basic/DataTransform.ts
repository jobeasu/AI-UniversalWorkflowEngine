/**
 * DataTransform.ts
 * 데이터 변환 기본 컴포넌트
 * 다양한 데이터 형식 변환 및 처리 기능 제공
 */

import { BaseComponent } from '../core/BaseComponent';
import { ComponentContext, ComponentResult } from '../types/component';
import { Logger } from '../utils/Logger';

export interface DataTransformConfig {
    /** 변환 타입 */
    transformType: 'map' | 'filter' | 'reduce' | 'sort' | 'group' | 'join' | 'pivot' | 'custom';
    
    /** 변환 함수 (JavaScript 코드 문자열) */
    transformFunction?: string;
    
    /** 변환 매개변수 */
    transformParams?: {
        [key: string]: any;
    };
    
    /** 배치 크기 */
    batchSize?: number;
    
    /** 병렬 처리 여부 */
    parallel?: boolean;
    
    /** 최대 처리 시간 (ms) */
    timeout?: number;
    
    /** 에러 처리 전략 */
    errorHandling?: 'strict' | 'ignore' | 'fallback';
    
    /** 폴백 값 */
    fallbackValue?: any;
    
    /** 스키마 검증 */
    inputSchema?: any;
    outputSchema?: any;
}

export interface TransformStats {
    totalProcessed: number;
    successCount: number;
    errorCount: number;
    avgProcessingTime: number;
    memoryUsage: number;
}

export interface TransformResult extends ComponentResult {
    data?: any[];
    stats: TransformStats;
    errors?: string[];
}

/**
 * 데이터 변환 컴포넌트
 * 다양한 데이터 변환 작업을 수행하는 범용 컴포넌트
 */
export class DataTransform extends BaseComponent<DataTransformConfig> {
    protected readonly componentType = 'DataTransform';
    protected readonly version = '1.0.0';
    private readonly logger: Logger;

    constructor(config: DataTransformConfig) {
        super();
        this.config = this.validateConfig(config);
        this.logger = new Logger(`DataTransform:${this.id}`);
    }

    protected validateConfig(config: DataTransformConfig): DataTransformConfig {
        const errors: string[] = [];

        if (!config.transformType) {
            errors.push('transformType은 필수입니다');
        }

        const validTypes = ['map', 'filter', 'reduce', 'sort', 'group', 'join', 'pivot', 'custom'];
        if (config.transformType && !validTypes.includes(config.transformType)) {
            errors.push(`transformType은 다음 중 하나여야 합니다: ${validTypes.join(', ')}`);
        }

        if (config.transformType === 'custom' && !config.transformFunction) {
            errors.push('custom transformType의 경우 transformFunction이 필요합니다');
        }

        if (config.batchSize && config.batchSize <= 0) {
            errors.push('batchSize는 양수여야 합니다');
        }

        if (config.timeout && config.timeout <= 0) {
            errors.push('timeout은 양수여야 합니다');
        }

        if (errors.length > 0) {
            throw new Error(`DataTransform 설정 오류: ${errors.join(', ')}`);
        }

        return {
            batchSize: 1000,
            parallel: false,
            timeout: 30000,
            errorHandling: 'strict',
            transformParams: {},
            ...config
        };
    }

    async execute(context: ComponentContext): Promise<TransformResult> {
        const startTime = Date.now();
        const stats: TransformStats = {
            totalProcessed: 0,
            successCount: 0,
            errorCount: 0,
            avgProcessingTime: 0,
            memoryUsage: 0
        };

        try {
            this.logger.info(`데이터 변환 시작: ${this.config.transformType}`);
            
            // 입력 데이터 검증
            const inputData = await this.validateInput(context.data);
            
            // 변환 실행
            const transformedData = await this.performTransform(inputData, stats);
            
            // 출력 검증
            const validatedOutput = await this.validateOutput(transformedData);
            
            const executionTime = Date.now() - startTime;
            stats.avgProcessingTime = executionTime / Math.max(stats.totalProcessed, 1);
            
            this.logger.info(`데이터 변환 완료: ${stats.successCount}/${stats.totalProcessed} 성공`);
            
            return {
                success: true,
                data: validatedOutput,
                stats,
                metadata: {
                    executionTime,
                    memoryUsage: stats.memoryUsage,
                    processedCount: stats.totalProcessed
                }
            };

        } catch (error) {
            const executionTime = Date.now() - startTime;
            const errorMessage = error instanceof Error ? error.message : '알 수 없는 오류';
            
            this.logger.error(`데이터 변환 실패: ${errorMessage}`);
            
            return {
                success: false,
                error: errorMessage,
                stats,
                metadata: {
                    executionTime,
                    errorDetails: error
                }
            };
        }
    }

    private async validateInput(data: any): Promise<any[]> {
        if (!Array.isArray(data)) {
            if (data === null || data === undefined) {
                return [];
            }
            // 단일 값을 배열로 변환
            data = [data];
        }

        // 스키마 검증
        if (this.config.inputSchema) {
            await this.validateSchema(data, this.config.inputSchema, 'input');
        }

        return data;
    }

    private async performTransform(data: any[], stats: TransformStats): Promise<any[]> {
        stats.totalProcessed = data.length;
        
        if (data.length === 0) {
            return [];
        }

        // 배치 처리 또는 전체 처리
        if (this.config.batchSize && data.length > this.config.batchSize) {
            return await this.processBatches(data, stats);
        } else {
            return await this.processData(data, stats);
        }
    }

    private async processBatches(data: any[], stats: TransformStats): Promise<any[]> {
        const results: any[] = [];
        const batchSize = this.config.batchSize!;
        
        for (let i = 0; i < data.length; i += batchSize) {
            const batch = data.slice(i, i + batchSize);
            const batchResult = await this.processData(batch, stats);
            results.push(...batchResult);
            
            // 메모리 사용량 모니터링
            this.updateMemoryUsage(stats);
            
            // 타임아웃 체크
            if (this.config.timeout && Date.now() - stats.totalProcessed > this.config.timeout) {
                throw new Error('처리 시간 초과');
            }
        }
        
        return results;
    }

    private async processData(data: any[], stats: TransformStats): Promise<any[]> {
        const startMemory = this.getMemoryUsage();
        
        try {
            let result: any[];
            
            switch (this.config.transformType) {
                case 'map':
                    result = await this.mapTransform(data);
                    break;
                case 'filter':
                    result = await this.filterTransform(data);
                    break;
                case 'reduce':
                    result = await this.reduceTransform(data);
                    break;
                case 'sort':
                    result = await this.sortTransform(data);
                    break;
                case 'group':
                    result = await this.groupTransform(data);
                    break;
                case 'join':
                    result = await this.joinTransform(data);
                    break;
                case 'pivot':
                    result = await this.pivotTransform(data);
                    break;
                case 'custom':
                    result = await this.customTransform(data);
                    break;
                default:
                    throw new Error(`지원하지 않는 변환 타입: ${this.config.transformType}`);
            }
            
            stats.successCount += data.length;
            stats.memoryUsage = Math.max(stats.memoryUsage, this.getMemoryUsage() - startMemory);
            
            return result;
            
        } catch (error) {
            stats.errorCount += data.length;
            
            if (this.config.errorHandling === 'strict') {
                throw error;
            } else if (this.config.errorHandling === 'fallback') {
                return Array(data.length).fill(this.config.fallbackValue);
            } else {
                // ignore - 빈 배열 반환
                return [];
            }
        }
    }

    private async mapTransform(data: any[]): Promise<any[]> {
        const mapFunc = this.createTransformFunction();
        return data.map((item, index) => {
            try {
                return mapFunc(item, index, data);
            } catch (error) {
                this.logger.warn(`Map 변환 오류 (인덱스 ${index}):`, error);
                if (this.config.errorHandling === 'strict') throw error;
                return this.config.errorHandling === 'fallback' ? this.config.fallbackValue : undefined;
            }
        });
    }

    private async filterTransform(data: any[]): Promise<any[]> {
        const filterFunc = this.createTransformFunction();
        return data.filter((item, index) => {
            try {
                return filterFunc(item, index, data);
            } catch (error) {
                this.logger.warn(`Filter 변환 오류 (인덱스 ${index}):`, error);
                if (this.config.errorHandling === 'strict') throw error;
                return false;
            }
        });
    }

    private async reduceTransform(data: any[]): Promise<any[]> {
        const reduceFunc = this.createTransformFunction();
        const initialValue = this.config.transformParams?.initialValue;
        
        try {
            const result = data.reduce(reduceFunc, initialValue);
            return Array.isArray(result) ? result : [result];
        } catch (error) {
            this.logger.error('Reduce 변환 오류:', error);
            if (this.config.errorHandling === 'strict') throw error;
            return this.config.errorHandling === 'fallback' ? [this.config.fallbackValue] : [];
        }
    }

    private async sortTransform(data: any[]): Promise<any[]> {
        const sortFunc = this.createTransformFunction();
        const sortBy = this.config.transformParams?.sortBy;
        const order = this.config.transformParams?.order || 'asc';
        
        try {
            const dataCopy = [...data];
            
            if (sortFunc) {
                return dataCopy.sort(sortFunc);
            } else if (sortBy) {
                return dataCopy.sort((a, b) => {
                    const aVal = this.getNestedValue(a, sortBy);
                    const bVal = this.getNestedValue(b, sortBy);
                    
                    if (order === 'desc') {
                        return bVal > aVal ? 1 : bVal < aVal ? -1 : 0;
                    } else {
                        return aVal > bVal ? 1 : aVal < bVal ? -1 : 0;
                    }
                });
            } else {
                return dataCopy.sort();
            }
        } catch (error) {
            this.logger.error('Sort 변환 오류:', error);
            if (this.config.errorHandling === 'strict') throw error;
            return data;
        }
    }

    private async groupTransform(data: any[]): Promise<any[]> {
        const groupBy = this.config.transformParams?.groupBy;
        
        if (!groupBy) {
            throw new Error('groupBy 파라미터가 필요합니다');
        }
        
        try {
            const grouped = data.reduce((acc, item) => {
                const key = this.getNestedValue(item, groupBy);
                if (!acc[key]) {
                    acc[key] = [];
                }
                acc[key].push(item);
                return acc;
            }, {} as { [key: string]: any[] });
            
            return Object.entries(grouped).map(([key, items]) => ({
                key,
                items,
                count: items.length
            }));
        } catch (error) {
            this.logger.error('Group 변환 오류:', error);
            if (this.config.errorHandling === 'strict') throw error;
            return [];
        }
    }

    private async joinTransform(data: any[]): Promise<any[]> {
        const joinData = this.config.transformParams?.joinData;
        const joinKey = this.config.transformParams?.joinKey;
        const joinType = this.config.transformParams?.joinType || 'inner';
        
        if (!joinData || !joinKey) {
            throw new Error('joinData와 joinKey 파라미터가 필요합니다');
        }
        
        try {
            const joinMap = new Map(
                joinData.map((item: any) => [this.getNestedValue(item, joinKey), item])
            );
            
            const results: any[] = [];
            
            for (const item of data) {
                const key = this.getNestedValue(item, joinKey);
                const joinedItem = joinMap.get(key);
                
                if (joinedItem) {
                    results.push({ ...item, ...joinedItem });
                } else if (joinType === 'left') {
                    results.push(item);
                }
            }
            
            return results;
        } catch (error) {
            this.logger.error('Join 변환 오류:', error);
            if (this.config.errorHandling === 'strict') throw error;
            return data;
        }
    }

    private async pivotTransform(data: any[]): Promise<any[]> {
        const rowKey = this.config.transformParams?.rowKey;
        const columnKey = this.config.transformParams?.columnKey;
        const valueKey = this.config.transformParams?.valueKey;
        
        if (!rowKey || !columnKey || !valueKey) {
            throw new Error('rowKey, columnKey, valueKey 파라미터가 모두 필요합니다');
        }
        
        try {
            const pivot: { [row: string]: { [col: string]: any } } = {};
            
            for (const item of data) {
                const row = this.getNestedValue(item, rowKey);
                const col = this.getNestedValue(item, columnKey);
                const val = this.getNestedValue(item, valueKey);
                
                if (!pivot[row]) {
                    pivot[row] = {};
                }
                pivot[row][col] = val;
            }
            
            return Object.entries(pivot).map(([row, columns]) => ({
                [rowKey]: row,
                ...columns
            }));
        } catch (error) {
            this.logger.error('Pivot 변환 오류:', error);
            if (this.config.errorHandling === 'strict') throw error;
            return [];
        }
    }

    private async customTransform(data: any[]): Promise<any[]> {
        const customFunc = this.createTransformFunction();
        
        try {
            const result = customFunc(data, this.config.transformParams);
            return Array.isArray(result) ? result : [result];
        } catch (error) {
            this.logger.error('Custom 변환 오류:', error);
            if (this.config.errorHandling === 'strict') throw error;
            return this.config.errorHandling === 'fallback' ? [this.config.fallbackValue] : [];
        }
    }

    private createTransformFunction(): Function {
        const funcString = this.config.transformFunction;
        
        if (!funcString) {
            throw new Error('transformFunction이 정의되지 않았습니다');
        }
        
        try {
            // 안전한 함수 생성 (eval 대신 Function 생성자 사용)
            return new Function('item', 'index', 'array', 'params', `
                "use strict";
                ${funcString}
            `);
        } catch (error) {
            throw new Error(`변환 함수 생성 실패: ${error.message}`);
        }
    }

    private async validateOutput(data: any[]): Promise<any[]> {
        if (this.config.outputSchema) {
            await this.validateSchema(data, this.config.outputSchema, 'output');
        }
        
        return data;
    }

    private async validateSchema(data: any[], schema: any, type: string): Promise<void> {
        // 간단한 스키마 검증 (실제로는 JSON Schema 등 사용)
        // 여기서는 기본적인 타입 체크만 수행
        if (schema.type && typeof data[0] !== schema.type) {
            throw new Error(`${type} 스키마 검증 실패: 예상 타입 ${schema.type}`);
        }
    }

    private getNestedValue(obj: any, path: string): any {
        return path.split('.').reduce((current, key) => current?.[key], obj);
    }

    private updateMemoryUsage(stats: TransformStats): void {
        const currentUsage = this.getMemoryUsage();
        stats.memoryUsage = Math.max(stats.memoryUsage, currentUsage);
    }

    private getMemoryUsage(): number {
        // Node.js 환경에서만 사용 가능
        if (typeof process !== 'undefined' && process.memoryUsage) {
            return process.memoryUsage().heapUsed;
        }
        return 0;
    }

    protected cleanup(): Promise<void> {
        this.logger.info('DataTransform 컴포넌트 정리 중...');
        return Promise.resolve();
    }

    protected getComponentInfo() {
        return {
            type: this.componentType,
            version: this.version,
            description: '데이터 변환 처리 컴포넌트',
            capabilities: [
                'Map 변환',
                'Filter 변환', 
                'Reduce 변환',
                'Sort 변환',
                'Group 변환',
                'Join 변환',
                'Pivot 변환',
                'Custom 변환'
            ],
            configSchema: {
                transformType: { type: 'string', required: true },
                transformFunction: { type: 'string', required: false },
                transformParams: { type: 'object', required: false },
                batchSize: { type: 'number', required: false },
                parallel: { type: 'boolean', required: false },
                timeout: { type: 'number', required: false },
                errorHandling: { type: 'string', required: false }
            }
        };
    }
}