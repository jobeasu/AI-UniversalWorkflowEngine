/**
 * AdvancedBreakpoint.ts
 * 고급 브레이크포인트 구현
 * 조건부, 성능 기반, 데이터 변경 기반 브레이크포인트
 */

import { EventEmitter } from 'events';
import { Logger } from '../utils/SimpleLogger';

export interface BreakpointCondition {
    type: 'expression' | 'performance' | 'dataChange' | 'hitCount';
    expression?: string;
    performanceThreshold?: {
        cpuUsage?: number;
        memoryUsage?: number;
        executionTime?: number;
    };
    dataPath?: string;
    hitCountTarget?: number;
}

export interface BreakpointContext {
    workflowId: string;
    processId: string;
    componentId: string;
    currentData: any;
    performance: {
        cpuUsage: number;
        memoryUsage: number;
        executionTime: number;
    };
    metadata: any;
}

export interface BreakpointHitInfo {
    breakpointId: string;
    timestamp: Date;
    context: BreakpointContext;
    condition: BreakpointCondition;
    reason: string;
}

export class AdvancedBreakpoint extends EventEmitter {
    private logger: Logger;
    public readonly id: string;
    public readonly sessionId: string;
    public readonly condition: BreakpointCondition;
    public readonly location: {
        workflowId: string;
        componentId: string;
        line?: number;
    };
    
    private enabled = true;
    private hitCount = 0;
    private lastHitTime?: Date;
    private createdAt: Date;

    constructor(
        id: string,
        sessionId: string,
        location: { workflowId: string; componentId: string; line?: number },
        condition: BreakpointCondition
    ) {
        super();
        this.logger = new Logger(`AdvancedBreakpoint:${id}`);
        this.id = id;
        this.sessionId = sessionId;
        this.location = location;
        this.condition = condition;
        this.createdAt = new Date();
    }

    /**
     * 브레이크포인트 조건 검사
     */
    shouldBreak(context: BreakpointContext): boolean {
        if (!this.enabled) {
            return false;
        }

        try {
            const shouldBreak = this.evaluateCondition(context);
            
            if (shouldBreak) {
                this.hitCount++;
                this.lastHitTime = new Date();
                
                const hitInfo: BreakpointHitInfo = {
                    breakpointId: this.id,
                    timestamp: this.lastHitTime,
                    context,
                    condition: this.condition,
                    reason: this.getBreakReason(context)
                };

                this.logger.info(`브레이크포인트 적중: ${this.id}`);
                this.emit('hit', hitInfo);
            }

            return shouldBreak;

        } catch (error) {
            this.logger.error(`브레이크포인트 조건 평가 실패: ${this.id}`, error);
            return false;
        }
    }

    /**
     * 조건 평가
     */
    private evaluateCondition(context: BreakpointContext): boolean {
        switch (this.condition.type) {
            case 'expression':
                return this.evaluateExpression(context);
                
            case 'performance':
                return this.evaluatePerformance(context);
                
            case 'dataChange':
                return this.evaluateDataChange(context);
                
            case 'hitCount':
                return this.evaluateHitCount();
                
            default:
                this.logger.warn(`알 수 없는 조건 타입: ${this.condition.type}`);
                return false;
        }
    }

    /**
     * 표현식 조건 평가
     */
    private evaluateExpression(context: BreakpointContext): boolean {
        if (!this.condition.expression) {
            return false;
        }

        try {
            // 간단한 표현식 평가 (실제 구현에서는 안전한 평가 엔진 사용)
            const evaluationContext = {
                data: context.currentData,
                performance: context.performance,
                metadata: context.metadata,
                hitCount: this.hitCount
            };

            // 여기서는 간단한 조건만 처리 (실제로는 더 복잡한 표현식 엔진 필요)
            return this.evaluateSimpleExpression(this.condition.expression, evaluationContext);

        } catch (error) {
            this.logger.error('표현식 평가 실패', error);
            return false;
        }
    }

    /**
     * 성능 조건 평가
     */
    private evaluatePerformance(context: BreakpointContext): boolean {
        const threshold = this.condition.performanceThreshold;
        if (!threshold) {
            return false;
        }

        const performance = context.performance;

        if (threshold.cpuUsage && performance.cpuUsage > threshold.cpuUsage) {
            return true;
        }

        if (threshold.memoryUsage && performance.memoryUsage > threshold.memoryUsage) {
            return true;
        }

        if (threshold.executionTime && performance.executionTime > threshold.executionTime) {
            return true;
        }

        return false;
    }

    /**
     * 데이터 변경 조건 평가
     */
    private evaluateDataChange(context: BreakpointContext): boolean {
        if (!this.condition.dataPath) {
            return false;
        }

        // 데이터 경로에서 값 추출
        const currentValue = this.getValueByPath(context.currentData, this.condition.dataPath);
        
        // 이전 값과 비교 (실제 구현에서는 이전 상태 저장 필요)
        // 여기서는 간단히 undefined가 아닌 값이 있으면 변경된 것으로 간주
        return currentValue !== undefined;
    }

    /**
     * 히트 카운트 조건 평가
     */
    private evaluateHitCount(): boolean {
        if (!this.condition.hitCountTarget) {
            return false;
        }

        return this.hitCount >= this.condition.hitCountTarget;
    }

    /**
     * 간단한 표현식 평가 (보안상 제한적)
     */
    private evaluateSimpleExpression(expression: string, context: any): boolean {
        // 실제 구현에서는 안전한 표현식 평가 엔진 사용
        // 여기서는 간단한 비교 연산만 처리
        
        try {
            // data.value > 100 같은 간단한 표현식 처리
            if (expression.includes('data.')) {
                const parts = expression.split(' ');
                if (parts.length === 3) {
                    const leftPath = parts[0];
                    const operator = parts[1];
                    const rightPart = parts[2];
                    
                    if (!leftPath || !operator || !rightPart) {
                        return false;
                    }
                    
                    const rightValue = parseFloat(rightPart) || rightPart;
                    const leftValue = this.getValueByPath(context, leftPath);
                    
                    switch (operator) {
                        case '>':
                            return leftValue > rightValue;
                        case '<':
                            return leftValue < rightValue;
                        case '==':
                        case '===':
                            return leftValue === rightValue;
                        case '!=':
                        case '!==':
                            return leftValue !== rightValue;
                        case '>=':
                            return leftValue >= rightValue;
                        case '<=':
                            return leftValue <= rightValue;
                    }
                }
            }
            
            return false;
        } catch (error) {
            this.logger.error('표현식 평가 실패', error);
            return false;
        }
    }

    /**
     * 경로로 값 가져오기
     */
    private getValueByPath(obj: any, path: string): any {
        try {
            return path.split('.').reduce((current, key) => {
                return current && current[key] !== undefined ? current[key] : undefined;
            }, obj);
        } catch (error) {
            return undefined;
        }
    }

    /**
     * 브레이크 이유 생성
     */
    private getBreakReason(context: BreakpointContext): string {
        switch (this.condition.type) {
            case 'expression':
                return `조건 만족: ${this.condition.expression}`;
                
            case 'performance':
                const threshold = this.condition.performanceThreshold!;
                const performance = context.performance;
                
                if (threshold.cpuUsage && performance.cpuUsage > threshold.cpuUsage) {
                    return `CPU 사용량 임계값 초과: ${performance.cpuUsage}% > ${threshold.cpuUsage}%`;
                }
                if (threshold.memoryUsage && performance.memoryUsage > threshold.memoryUsage) {
                    return `메모리 사용량 임계값 초과: ${performance.memoryUsage}% > ${threshold.memoryUsage}%`;
                }
                if (threshold.executionTime && performance.executionTime > threshold.executionTime) {
                    return `실행 시간 임계값 초과: ${performance.executionTime}ms > ${threshold.executionTime}ms`;
                }
                return '성능 임계값 초과';
                
            case 'dataChange':
                return `데이터 변경 감지: ${this.condition.dataPath}`;
                
            case 'hitCount':
                return `히트 카운트 도달: ${this.hitCount}`;
                
            default:
                return '알 수 없는 조건';
        }
    }

    /**
     * 브레이크포인트 활성화/비활성화
     */
    setEnabled(enabled: boolean): void {
        this.enabled = enabled;
        this.logger.info(`브레이크포인트 ${enabled ? '활성화' : '비활성화'}: ${this.id}`);
    }

    /**
     * 브레이크포인트 정보 가져오기
     */
    getInfo() {
        return {
            id: this.id,
            sessionId: this.sessionId,
            location: this.location,
            condition: this.condition,
            enabled: this.enabled,
            hitCount: this.hitCount,
            lastHitTime: this.lastHitTime,
            createdAt: this.createdAt
        };
    }

    /**
     * 통계 정보 가져오기
     */
    getStatistics() {
        const now = new Date();
        const ageMs = now.getTime() - this.createdAt.getTime();
        const hitRate = ageMs > 0 ? (this.hitCount / (ageMs / 60000)) : 0; // 분당 히트 수

        return {
            hitCount: this.hitCount,
            hitRate: hitRate,
            lastHitTime: this.lastHitTime,
            ageMs: ageMs,
            enabled: this.enabled
        };
    }
}