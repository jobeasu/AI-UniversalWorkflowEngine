/**
 * ConditionalBreakpoint.ts
 * 조건부 브레이크포인트 시스템
 * 특정 조건이 만족될 때만 실행을 중단하는 고급 브레이크포인트
 */

import { EventEmitter } from 'events';
import { Logger } from '../utils/SimpleLogger';

export interface ConditionalBreakpointConfig {
    nodeId: string;
    condition: string;
    conditionType: 'javascript' | 'comparison' | 'regex' | 'custom';
    isActive: boolean;
    hitCountThreshold?: number;
    timeoutMs?: number;
    description?: string;
}

export interface BreakpointContext {
    nodeId: string;
    currentData: any;
    previousData?: any;
    executionCount: number;
    executionTime: number;
    workflowId: string;
    sessionId: string;
    variables: Record<string, any>;
}

export interface ConditionEvaluationResult {
    shouldBreak: boolean;
    evaluationTime: number;
    evaluationError?: string;
    evaluatedValue?: any;
    matchedPattern?: string;
}

export class ConditionalBreakpoint extends EventEmitter {
    private config: ConditionalBreakpointConfig;
    private logger: Logger;
    private hitCount = 0;
    private lastHitTime?: Date;
    private evaluationHistory: Array<{
        timestamp: Date;
        result: ConditionEvaluationResult;
        context: Partial<BreakpointContext>;
    }> = [];

    constructor(config: ConditionalBreakpointConfig) {
        super();
        this.config = { ...config };
        this.logger = new Logger(`ConditionalBreakpoint:${config.nodeId}`);
        this.logger.info(`조건부 브레이크포인트 생성: ${config.description || config.condition}`);
    }

    /**
     * 브레이크포인트 조건 평가
     */
    async evaluateCondition(context: BreakpointContext): Promise<ConditionEvaluationResult> {
        const startTime = performance.now();
        
        try {
            if (!this.config.isActive) {
                return {
                    shouldBreak: false,
                    evaluationTime: performance.now() - startTime
                };
            }

            // 히트 카운트 임계값 확인
            if (this.config.hitCountThreshold && this.hitCount >= this.config.hitCountThreshold) {
                return {
                    shouldBreak: false,
                    evaluationTime: performance.now() - startTime
                };
            }

            let result: ConditionEvaluationResult;

            switch (this.config.conditionType) {
                case 'javascript':
                    result = await this.evaluateJavaScriptCondition(context);
                    break;
                case 'comparison':
                    result = await this.evaluateComparisonCondition(context);
                    break;
                case 'regex':
                    result = await this.evaluateRegexCondition(context);
                    break;
                case 'custom':
                    result = await this.evaluateCustomCondition(context);
                    break;
                default:
                    throw new Error(`지원하지 않는 조건 타입: ${this.config.conditionType}`);
            }

            result.evaluationTime = performance.now() - startTime;

            // 브레이크포인트가 트리거되는 경우
            if (result.shouldBreak) {
                this.hitCount++;
                this.lastHitTime = new Date();
                this.emit('breakpointHit', {
                    breakpointId: this.getId(),
                    context,
                    result,
                    hitCount: this.hitCount
                });
                this.logger.info(`조건부 브레이크포인트 트리거됨 (히트 #${this.hitCount})`);
            }

            // 평가 히스토리 저장
            this.evaluationHistory.push({
                timestamp: new Date(),
                result,
                context: {
                    nodeId: context.nodeId,
                    executionCount: context.executionCount,
                    executionTime: context.executionTime
                }
            });

            // 히스토리 크기 제한
            if (this.evaluationHistory.length > 100) {
                this.evaluationHistory = this.evaluationHistory.slice(-50);
            }

            return result;

        } catch (error) {
            const evaluationTime = performance.now() - startTime;
            this.logger.error('조건 평가 중 오류 발생:', error);
            
            const errorResult: ConditionEvaluationResult = {
                shouldBreak: false,
                evaluationTime,
                evaluationError: error instanceof Error ? error.message : String(error)
            };

            this.emit('evaluationError', {
                breakpointId: this.getId(),
                context,
                error: errorResult.evaluationError
            });

            return errorResult;
        }
    }

    /**
     * JavaScript 조건 평가
     */
    private async evaluateJavaScriptCondition(context: BreakpointContext): Promise<ConditionEvaluationResult> {
        try {
            // 안전한 JavaScript 실행을 위한 제한된 컨텍스트 생성
            const safeContext = {
                data: context.currentData,
                previousData: context.previousData,
                variables: context.variables,
                executionCount: context.executionCount,
                executionTime: context.executionTime,
                // 안전한 유틸리티 함수들
                Math,
                Date,
                JSON,
                String,
                Number,
                Boolean,
                Array,
                Object
            };

            // Function 생성자를 사용한 안전한 실행
            const conditionFunction = new Function(
                ...Object.keys(safeContext),
                `return (${this.config.condition});`
            );

            const evaluatedValue = conditionFunction(...Object.values(safeContext));
            const shouldBreak = Boolean(evaluatedValue);

            return {
                shouldBreak,
                evaluationTime: 0, // 호출자에서 설정
                evaluatedValue
            };

        } catch (error) {
            throw new Error(`JavaScript 조건 평가 실패: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    /**
     * 비교 조건 평가
     */
    private async evaluateComparisonCondition(context: BreakpointContext): Promise<ConditionEvaluationResult> {
        try {
            // 비교 조건 파싱 (예: "data.value > 100", "variables.count === 5")
            const comparisonMatch = this.config.condition.match(/^(.+?)\s*(===|!==|==|!=|>=|<=|>|<)\s*(.+)$/);
            
            if (!comparisonMatch) {
                throw new Error('잘못된 비교 조건 형식');
            }

            const [, leftExpr, operator, rightExpr] = comparisonMatch;
            
            if (!leftExpr || !operator || !rightExpr) {
                throw new Error('비교 조건 파싱 실패');
            }
            
            const leftValue = this.evaluateExpression(leftExpr.trim(), context);
            const rightValue = this.evaluateExpression(rightExpr.trim(), context);

            let shouldBreak = false;

            switch (operator) {
                case '===':
                    shouldBreak = leftValue === rightValue;
                    break;
                case '!==':
                    shouldBreak = leftValue !== rightValue;
                    break;
                case '==':
                    shouldBreak = leftValue == rightValue;
                    break;
                case '!=':
                    shouldBreak = leftValue != rightValue;
                    break;
                case '>':
                    shouldBreak = leftValue > rightValue;
                    break;
                case '>=':
                    shouldBreak = leftValue >= rightValue;
                    break;
                case '<':
                    shouldBreak = leftValue < rightValue;
                    break;
                case '<=':
                    shouldBreak = leftValue <= rightValue;
                    break;
                default:
                    throw new Error(`지원하지 않는 비교 연산자: ${operator}`);
            }

            return {
                shouldBreak,
                evaluationTime: 0,
                evaluatedValue: { leftValue, operator, rightValue, result: shouldBreak }
            };

        } catch (error) {
            throw new Error(`비교 조건 평가 실패: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    /**
     * 정규식 조건 평가
     */
    private async evaluateRegexCondition(context: BreakpointContext): Promise<ConditionEvaluationResult> {
        try {
            // 정규식 조건 파싱 (예: "data.message::/error|warning/i")
            const regexMatch = this.config.condition.match(/^(.+?)::\/(.+?)\/([gimuy]*)$/);
            
            if (!regexMatch) {
                throw new Error('잘못된 정규식 조건 형식 (예: "data.field::/pattern/flags")');
            }

            const [, expr, pattern, flags] = regexMatch;
            
            if (!expr || !pattern) {
                throw new Error('정규식 조건 파싱 실패');
            }
            
            const value = this.evaluateExpression(expr.trim(), context);
            const stringValue = String(value);
            
            const regex = new RegExp(pattern, flags || '');
            const matches = stringValue.match(regex);
            const shouldBreak = matches !== null;

            return {
                shouldBreak,
                evaluationTime: 0,
                evaluatedValue: stringValue,
                matchedPattern: matches ? matches[0] : undefined
            };

        } catch (error) {
            throw new Error(`정규식 조건 평가 실패: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    /**
     * 커스텀 조건 평가
     */
    private async evaluateCustomCondition(context: BreakpointContext): Promise<ConditionEvaluationResult> {
        // 커스텀 조건 평가를 위한 이벤트 발생
        return new Promise((resolve) => {
            const timeout = setTimeout(() => {
                resolve({
                    shouldBreak: false,
                    evaluationTime: 0,
                    evaluationError: '커스텀 조건 평가 시간 초과'
                });
            }, this.config.timeoutMs || 5000);

            this.emit('customConditionEvaluation', {
                breakpointId: this.getId(),
                condition: this.config.condition,
                context,
                resolve: (result: boolean, evaluatedValue?: any) => {
                    clearTimeout(timeout);
                    resolve({
                        shouldBreak: result,
                        evaluationTime: 0,
                        evaluatedValue
                    });
                }
            });
        });
    }

    /**
     * 표현식 평가 유틸리티
     */
    private evaluateExpression(expr: string, context: BreakpointContext): any {
        try {
            // 리터럴 값 처리
            if (expr.match(/^".*"$/) || expr.match(/^'.*'$/)) {
                return expr.slice(1, -1); // 따옴표 제거
            }
            if (expr.match(/^\d+(\.\d+)?$/)) {
                return Number(expr);
            }
            if (expr === 'true' || expr === 'false') {
                return expr === 'true';
            }
            if (expr === 'null') {
                return null;
            }
            if (expr === 'undefined') {
                return undefined;
            }

            // 객체 경로 평가 (예: "data.field", "variables.count")
            const parts = expr.split('.');
            let value: any = context;

            for (const part of parts) {
                if (value && typeof value === 'object' && part in value) {
                    value = value[part];
                } else {
                    return undefined;
                }
            }

            return value;

        } catch (error) {
            this.logger.warn(`표현식 평가 실패: ${expr}`);
            return undefined;
        }
    }

    /**
     * 브레이크포인트 ID 반환
     */
    getId(): string {
        return `conditional_${this.config.nodeId}_${Date.now()}`;
    }

    /**
     * 브레이크포인트 설정 업데이트
     */
    updateConfig(newConfig: Partial<ConditionalBreakpointConfig>): void {
        this.config = { ...this.config, ...newConfig };
        this.logger.info('브레이크포인트 설정 업데이트됨');
        this.emit('configUpdated', this.config);
    }

    /**
     * 브레이크포인트 활성화/비활성화
     */
    setActive(active: boolean): void {
        this.config.isActive = active;
        this.logger.info(`브레이크포인트 ${active ? '활성화' : '비활성화'}됨`);
        this.emit('activeStateChanged', active);
    }

    /**
     * 히트 카운트 초기화
     */
    resetHitCount(): void {
        this.hitCount = 0;
        this.lastHitTime = undefined;
        this.logger.info('히트 카운트 초기화됨');
        this.emit('hitCountReset');
    }

    /**
     * 브레이크포인트 통계 반환
     */
    getStatistics(): {
        hitCount: number;
        lastHitTime?: Date;
        evaluationCount: number;
        averageEvaluationTime: number;
        errorCount: number;
    } {
        const errorCount = this.evaluationHistory.filter(h => h.result.evaluationError).length;
        const totalEvaluationTime = this.evaluationHistory.reduce(
            (sum, h) => sum + h.result.evaluationTime, 0
        );
        const averageEvaluationTime = this.evaluationHistory.length > 0 
            ? totalEvaluationTime / this.evaluationHistory.length 
            : 0;

        return {
            hitCount: this.hitCount,
            lastHitTime: this.lastHitTime,
            evaluationCount: this.evaluationHistory.length,
            averageEvaluationTime,
            errorCount
        };
    }

    /**
     * 평가 히스토리 반환
     */
    getEvaluationHistory(): typeof this.evaluationHistory {
        return [...this.evaluationHistory];
    }

    /**
     * 현재 설정 반환
     */
    getConfig(): ConditionalBreakpointConfig {
        return { ...this.config };
    }

    /**
     * 브레이크포인트 제거
     */
    dispose(): void {
        this.setActive(false);
        this.removeAllListeners();
        this.evaluationHistory = [];
        this.logger.info('조건부 브레이크포인트 제거됨');
    }
}