/**
 * Condition.ts
 * 조건부 실행 제어 컴포넌트
 * 다양한 조건 평가 및 분기 처리
 */

import { BaseComponent } from '../core/BaseComponent';
import { ComponentContext, ComponentResult } from '../types/component';

export interface ConditionRule {
    field?: string;
    operator: '==' | '!=' | '>' | '<' | '>=' | '<=' | 'contains' | 'startsWith' | 'endsWith' | 'regex' | 'in' | 'notIn';
    value: any;
    caseSensitive?: boolean;
}

export interface ConditionConfig {
    /** 조건 규칙들 */
    conditions: ConditionRule[];
    
    /** 조건 조합 방식 */
    logic: 'AND' | 'OR' | 'NOT';
    
    /** 중첩 조건 그룹 */
    groups?: {
        conditions: ConditionRule[];
        logic: 'AND' | 'OR' | 'NOT';
    }[];
    
    /** 커스텀 조건 함수 */
    customCondition?: string;
    
    /** 기본 결과 (조건 미충족 시) */
    defaultResult?: boolean;
    
    /** 조건 충족 시 반환할 데이터 */
    trueResult?: any;
    
    /** 조건 미충족 시 반환할 데이터 */
    falseResult?: any;
    
    /** 에러 처리 방식 */
    errorHandling?: 'strict' | 'lenient';
}

export interface ConditionResult extends ComponentResult {
    condition: boolean;
    evaluatedRules: {
        rule: ConditionRule;
        result: boolean;
        error?: string;
    }[];
    data?: any;
}

export class Condition extends BaseComponent<ConditionConfig> {
    protected readonly componentType = 'Condition';
    protected readonly version = '1.0.0';

    protected validateConfig(config: ConditionConfig): ConditionConfig {
        if (!config.conditions || config.conditions.length === 0) {
            throw new Error('최소 하나의 조건이 필요합니다');
        }

        return {
            logic: 'AND',
            defaultResult: false,
            errorHandling: 'strict',
            ...config
        };
    }

    async execute(context: ComponentContext): Promise<ConditionResult> {
        try {
            const evaluatedRules: ConditionResult['evaluatedRules'] = [];
            let finalResult = false;

            // 기본 조건들 평가
            const mainResults = await this.evaluateConditions(
                this.config.conditions,
                context.data,
                evaluatedRules
            );

            // 로직에 따른 결합
            finalResult = this.combineResults(mainResults, this.config.logic);

            // 그룹 조건들 평가 및 결합
            if (this.config.groups) {
                const groupResults: boolean[] = [];
                
                for (const group of this.config.groups) {
                    const groupEvaluated: ConditionResult['evaluatedRules'] = [];
                    const groupConditionResults = await this.evaluateConditions(
                        group.conditions,
                        context.data,
                        groupEvaluated
                    );
                    
                    const groupResult = this.combineResults(groupConditionResults, group.logic);
                    groupResults.push(groupResult);
                    evaluatedRules.push(...groupEvaluated);
                }

                // 메인 결과와 그룹 결과들을 결합
                if (groupResults.length > 0) {
                    const allResults = [finalResult, ...groupResults];
                    finalResult = this.combineResults(allResults, this.config.logic);
                }
            }

            // 커스텀 조건 평가
            if (this.config.customCondition) {
                try {
                    const customResult = await this.evaluateCustomCondition(context.data);
                    finalResult = this.combineResults([finalResult, customResult], this.config.logic);
                } catch (error) {
                    evaluatedRules.push({
                        rule: { operator: '==', value: 'custom', field: 'custom' },
                        result: false,
                        error: error instanceof Error ? error.message : '커스텀 조건 오류'
                    });

                    if (this.config.errorHandling === 'strict') {
                        throw error;
                    }
                }
            }

            // 결과에 따른 데이터 선택
            const resultData = finalResult ? this.config.trueResult : this.config.falseResult;

            return {
                condition: finalResult,
                evaluatedRules,
                data: resultData !== undefined ? resultData : context.data
            };

        } catch (error) {
            return {
                condition: this.config.defaultResult || false,
                evaluatedRules: [],
                error: error instanceof Error ? error.message : '조건 평가 실패'
            };
        }
    }

    private async evaluateConditions(
        conditions: ConditionRule[],
        data: any,
        evaluatedRules: ConditionResult['evaluatedRules']
    ): Promise<boolean[]> {
        const results: boolean[] = [];

        for (const condition of conditions) {
            try {
                const result = await this.evaluateCondition(condition, data);
                results.push(result);
                
                evaluatedRules.push({
                    rule: condition,
                    result
                });
            } catch (error) {
                const errorMessage = error instanceof Error ? error.message : '조건 평가 오류';
                
                evaluatedRules.push({
                    rule: condition,
                    result: false,
                    error: errorMessage
                });

                if (this.config.errorHandling === 'strict') {
                    throw error;
                }

                results.push(false);
            }
        }

        return results;
    }

    private async evaluateCondition(condition: ConditionRule, data: any): Promise<boolean> {
        let actualValue: any;

        // 필드 값 추출
        if (condition.field) {
            actualValue = this.getNestedValue(data, condition.field);
        } else {
            actualValue = data;
        }

        // 대소문자 구분 처리
        let compareValue = condition.value;
        if (!condition.caseSensitive && typeof actualValue === 'string' && typeof compareValue === 'string') {
            actualValue = actualValue.toLowerCase();
            compareValue = compareValue.toLowerCase();
        }

        // 연산자에 따른 비교
        switch (condition.operator) {
            case '==':
                return actualValue == compareValue;
            
            case '!=':
                return actualValue != compareValue;
            
            case '>':
                return actualValue > compareValue;
            
            case '<':
                return actualValue < compareValue;
            
            case '>=':
                return actualValue >= compareValue;
            
            case '<=':
                return actualValue <= compareValue;
            
            case 'contains':
                if (typeof actualValue === 'string') {
                    return actualValue.includes(compareValue);
                } else if (Array.isArray(actualValue)) {
                    return actualValue.includes(compareValue);
                }
                return false;
            
            case 'startsWith':
                return typeof actualValue === 'string' && actualValue.startsWith(compareValue);
            
            case 'endsWith':
                return typeof actualValue === 'string' && actualValue.endsWith(compareValue);
            
            case 'regex':
                if (typeof actualValue === 'string') {
                    const regex = new RegExp(compareValue);
                    return regex.test(actualValue);
                }
                return false;
            
            case 'in':
                return Array.isArray(compareValue) && compareValue.includes(actualValue);
            
            case 'notIn':
                return Array.isArray(compareValue) && !compareValue.includes(actualValue);
            
            default:
                throw new Error(`지원하지 않는 연산자: ${condition.operator}`);
        }
    }

    private combineResults(results: boolean[], logic: 'AND' | 'OR' | 'NOT'): boolean {
        if (results.length === 0) return false;

        switch (logic) {
            case 'AND':
                return results.every(result => result);
            
            case 'OR':
                return results.some(result => result);
            
            case 'NOT':
                return !results[0]; // 첫 번째 결과의 NOT
            
            default:
                return false;
        }
    }

    private async evaluateCustomCondition(data: any): Promise<boolean> {
        if (!this.config.customCondition) return false;

        try {
            const customFunc = new Function('data', `
                "use strict";
                ${this.config.customCondition}
            `);

            const result = await customFunc(data);
            return Boolean(result);
        } catch (error) {
            throw new Error(`커스텀 조건 실행 실패: ${error.message}`);
        }
    }

    private getNestedValue(obj: any, path: string): any {
        return path.split('.').reduce((current, key) => {
            if (current === null || current === undefined) return undefined;
            return current[key];
        }, obj);
    }

    protected cleanup(): Promise<void> {
        return Promise.resolve();
    }

    protected getComponentInfo() {
        return {
            type: this.componentType,
            version: this.version,
            description: '조건부 실행 제어 컴포넌트',
            capabilities: [
                '다양한 비교 연산자',
                '중첩 조건 그룹',
                'AND/OR/NOT 로직',
                '커스텀 조건 함수',
                '대소문자 구분 옵션'
            ]
        };
    }
}