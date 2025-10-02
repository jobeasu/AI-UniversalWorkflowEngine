/**
 * ParameterInjector.ts
 * 매개변수 주입기
 * 런타임 파라미터 변경 및 주입 시스템
 */

import { EventEmitter } from 'events';
import { Logger } from '../utils/SimpleLogger';

export interface ParameterChange {
    id: string;
    targetPath: string;
    oldValue: any;
    newValue: any;
    timestamp: Date;
    userId?: string;
    reason?: string;
}

export interface InjectionTarget {
    workflowId: string;
    processId: string;
    componentId: string;
    parameterPath: string;
}

export interface InjectionRule {
    id: string;
    target: InjectionTarget;
    condition?: string;
    transformation?: string;
    enabled: boolean;
    priority: number;
}

export class ParameterInjector extends EventEmitter {
    private logger: Logger;
    private activeChanges = new Map<string, ParameterChange>();
    private injectionRules = new Map<string, InjectionRule>();
    private changeHistory: ParameterChange[] = [];
    private maxHistorySize = 1000;

    constructor() {
        super();
        this.logger = new Logger('ParameterInjector');
    }

    /**
     * 매개변수 주입
     */
    async injectParameter(
        target: InjectionTarget,
        newValue: any,
        userId?: string,
        reason?: string
    ): Promise<string> {
        try {
            const changeId = this.generateChangeId();
            const targetPath = this.buildTargetPath(target);

            // 현재 값 가져오기 (실제 구현에서는 워크플로우 엔진에서 가져옴)
            const oldValue = await this.getCurrentValue(target);

            const change: ParameterChange = {
                id: changeId,
                targetPath,
                oldValue,
                newValue,
                timestamp: new Date(),
                userId,
                reason
            };

            // 실제 값 변경 수행
            await this.performParameterChange(target, newValue);

            // 변경 내역 저장
            this.activeChanges.set(changeId, change);
            this.addToHistory(change);

            this.logger.info(`매개변수 주입 완료: ${targetPath} = ${newValue}`);
            this.emit('parameterInjected', change);

            return changeId;

        } catch (error) {
            this.logger.error('매개변수 주입 실패', error);
            throw error;
        }
    }

    /**
     * 주입 규칙 추가
     */
    addInjectionRule(rule: Omit<InjectionRule, 'id'>): string {
        const ruleId = this.generateRuleId();
        const fullRule: InjectionRule = {
            ...rule,
            id: ruleId
        };

        this.injectionRules.set(ruleId, fullRule);
        this.logger.info(`주입 규칙 추가: ${ruleId}`);
        this.emit('ruleAdded', fullRule);

        return ruleId;
    }

    /**
     * 주입 규칙 제거
     */
    removeInjectionRule(ruleId: string): boolean {
        const rule = this.injectionRules.get(ruleId);
        if (rule) {
            this.injectionRules.delete(ruleId);
            this.logger.info(`주입 규칙 제거: ${ruleId}`);
            this.emit('ruleRemoved', rule);
            return true;
        }
        return false;
    }

    /**
     * 자동 주입 처리
     */
    async processAutoInjection(
        target: InjectionTarget,
        currentContext: any
    ): Promise<void> {
        const applicableRules = this.getApplicableRules(target);

        for (const rule of applicableRules) {
            if (await this.shouldApplyRule(rule, currentContext)) {
                const newValue = await this.calculateInjectionValue(rule, currentContext);
                await this.injectParameter(target, newValue, 'system', `자동 규칙: ${rule.id}`);
            }
        }
    }

    /**
     * 변경 내역 되돌리기
     */
    async rollbackChange(changeId: string): Promise<void> {
        const change = this.activeChanges.get(changeId);
        if (!change) {
            throw new Error(`변경 내역을 찾을 수 없음: ${changeId}`);
        }

        try {
            const target = this.parseTargetPath(change.targetPath);
            await this.performParameterChange(target, change.oldValue);

            this.activeChanges.delete(changeId);
            this.logger.info(`매개변수 변경 되돌리기 완료: ${change.targetPath}`);
            this.emit('changeRolledBack', change);

        } catch (error) {
            this.logger.error('변경 되돌리기 실패', error);
            throw error;
        }
    }

    /**
     * 모든 변경 되돌리기
     */
    async rollbackAllChanges(): Promise<void> {
        const changeIds = Array.from(this.activeChanges.keys());
        await Promise.all(changeIds.map(id => this.rollbackChange(id)));
    }

    /**
     * 변경 내역 조회
     */
    getChangeHistory(
        workflowId?: string,
        processId?: string,
        limit: number = 100
    ): ParameterChange[] {
        let history = this.changeHistory;

        if (workflowId || processId) {
            history = history.filter(change => {
                const target = this.parseTargetPath(change.targetPath);
                return (!workflowId || target.workflowId === workflowId) &&
                       (!processId || target.processId === processId);
            });
        }

        return history.slice(-limit);
    }

    /**
     * 활성 변경 조회
     */
    getActiveChanges(): ParameterChange[] {
        return Array.from(this.activeChanges.values());
    }

    /**
     * 주입 규칙 조회
     */
    getInjectionRules(): InjectionRule[] {
        return Array.from(this.injectionRules.values());
    }

    // === Private 메소드들 ===

    private generateChangeId(): string {
        return `change_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateRuleId(): string {
        return `rule_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private buildTargetPath(target: InjectionTarget): string {
        return `${target.workflowId}/${target.processId}/${target.componentId}/${target.parameterPath}`;
    }

    private parseTargetPath(targetPath: string): InjectionTarget {
        const parts = targetPath.split('/');
        if (parts.length < 4 || !parts[0] || !parts[1] || !parts[2]) {
            throw new Error(`잘못된 대상 경로 형식: ${targetPath}`);
        }

        return {
            workflowId: parts[0],
            processId: parts[1],
            componentId: parts[2],
            parameterPath: parts.slice(3).join('/')
        };
    }

    private async getCurrentValue(_target: InjectionTarget): Promise<any> {
        // 실제 구현에서는 워크플로우 엔진에서 현재 값을 가져옴
        // 여기서는 임시로 undefined 반환
        return undefined;
    }

    private async performParameterChange(target: InjectionTarget, newValue: any): Promise<void> {
        // 실제 구현에서는 워크플로우 엔진을 통해 값 변경
        this.logger.debug(`매개변수 변경 수행: ${target.parameterPath} = ${newValue}`);
    }

    private addToHistory(change: ParameterChange): void {
        this.changeHistory.push(change);
        
        // 히스토리 크기 제한
        if (this.changeHistory.length > this.maxHistorySize) {
            this.changeHistory = this.changeHistory.slice(-this.maxHistorySize);
        }
    }

    private getApplicableRules(target: InjectionTarget): InjectionRule[] {
        return Array.from(this.injectionRules.values())
            .filter(rule => 
                rule.enabled &&
                rule.target.workflowId === target.workflowId &&
                rule.target.componentId === target.componentId
            )
            .sort((a, b) => b.priority - a.priority);
    }

    private async shouldApplyRule(rule: InjectionRule, context: any): Promise<boolean> {
        if (!rule.condition) {
            return true;
        }

        try {
            // 간단한 조건 평가 (실제 구현에서는 더 복잡한 표현식 엔진 사용)
            return this.evaluateCondition(rule.condition, context);
        } catch (error) {
            this.logger.error(`규칙 조건 평가 실패: ${rule.id}`, error);
            return false;
        }
    }

    private evaluateCondition(condition: string, context: any): boolean {
        // 간단한 조건 평가 로직 (실제로는 더 안전하고 복잡한 엔진 필요)
        try {
            // 예: "context.data.value > 100"
            if (condition.includes('context.')) {
                const parts = condition.split(' ');
                if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
                    const leftPath = parts[0].replace('context.', '');
                    const operator = parts[1];
                    const rightValue = parseFloat(parts[2]) || parts[2];
                    
                    const leftValue = this.getValueByPath(context, leftPath);
                    
                    switch (operator) {
                        case '>': return leftValue > rightValue;
                        case '<': return leftValue < rightValue;
                        case '===': return leftValue === rightValue;
                        case '!==': return leftValue !== rightValue;
                        case '>=': return leftValue >= rightValue;
                        case '<=': return leftValue <= rightValue;
                    }
                }
            }
            
            return false;
        } catch (error) {
            return false;
        }
    }

    private async calculateInjectionValue(rule: InjectionRule, context: any): Promise<any> {
        if (!rule.transformation) {
            return undefined;
        }

        try {
            // 간단한 변환 로직 (실제로는 더 복잡한 변환 엔진 필요)
            if (rule.transformation.includes('context.')) {
                const path = rule.transformation.replace('context.', '');
                return this.getValueByPath(context, path);
            }
            
            // 정적 값 반환
            return rule.transformation;
        } catch (error) {
            this.logger.error(`주입 값 계산 실패: ${rule.id}`, error);
            return undefined;
        }
    }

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
     * 통계 정보
     */
    getStatistics() {
        return {
            activeChanges: this.activeChanges.size,
            totalChanges: this.changeHistory.length,
            injectionRules: this.injectionRules.size,
            enabledRules: Array.from(this.injectionRules.values()).filter(r => r.enabled).length
        };
    }

    /**
     * 시스템 정리
     */
    async cleanup(): Promise<void> {
        await this.rollbackAllChanges();
        this.injectionRules.clear();
        this.changeHistory.length = 0;
        this.logger.info('매개변수 주입기 정리 완료');
    }
}