/**
 * PerformanceOptimizer.ts
 * AI 기반 성능 최적화 시스템
 * 머신러닝을 활용한 자동 성능 튜닝
 */

import { EventEmitter } from 'events';
import { Logger } from './utils/SimpleLogger';
import { PerformanceProfiler, SystemMetrics, PerformanceProfile } from './PerformanceProfiler';

export interface OptimizationRule {
    id: string;
    name: string;
    description: string;
    conditions: {
        cpuThreshold?: number;
        memoryThreshold?: number;
        diskThreshold?: number;
        responseTimeThreshold?: number;
    };
    actions: OptimizationAction[];
    priority: number;
    enabled: boolean;
    learningWeight: number; // AI 학습 가중치
}

export interface OptimizationAction {
    type: 'cpu' | 'memory' | 'disk' | 'network' | 'config';
    action: string;
    parameters: Record<string, any>;
    impact: {
        cpu?: number;
        memory?: number;
        disk?: number;
        responseTime?: number;
    };
}

export interface OptimizationRecommendation {
    id: string;
    priority: 'low' | 'medium' | 'high' | 'critical';
    title: string;
    description: string;
    actions: OptimizationAction[];
    expectedImpact: {
        performanceGain: number;
        resourceSaving: number;
        riskLevel: 'low' | 'medium' | 'high';
    };
    confidence: number; // AI 신뢰도 0-1
    implementationComplexity: 'simple' | 'moderate' | 'complex';
}

export interface OptimizationResult {
    recommendationId: string;
    appliedAt: Date;
    beforeMetrics: SystemMetrics;
    afterMetrics?: SystemMetrics;
    success: boolean;
    actualImpact?: {
        cpuImprovement: number;
        memoryImprovement: number;
        responseTimeImprovement: number;
    };
    rollbackAvailable: boolean;
}

export interface AILearningData {
    systemProfile: PerformanceProfile;
    appliedOptimizations: OptimizationResult[];
    outcomes: {
        successful: number;
        failed: number;
        averageImprovement: number;
    };
    patterns: {
        bestPractices: string[];
        antiPatterns: string[];
        environmentSpecific: Record<string, any>;
    };
}

export class PerformanceOptimizer extends EventEmitter {
    private logger: Logger;
    private profiler: PerformanceProfiler;
    private optimizationRules: Map<string, OptimizationRule> = new Map();
    private appliedOptimizations: OptimizationResult[] = [];
    private learningData: AILearningData;
    private isEnabled = true;
    private autoOptimizationEnabled = false;

    constructor(profiler: PerformanceProfiler) {
        super();
        this.logger = new Logger('PerformanceOptimizer');
        this.profiler = profiler;
        this.learningData = this.initializeLearningData();
        
        this.initializeDefaultRules();
        this.setupEventHandlers();
    }

    /**
     * 기본 최적화 규칙 초기화
     */
    private initializeDefaultRules(): void {
        // CPU 최적화 규칙
        this.addOptimizationRule({
            id: 'cpu-high-usage',
            name: 'CPU 고사용률 최적화',
            description: 'CPU 사용률이 높을 때 병렬 처리 및 캐싱 최적화',
            conditions: { cpuThreshold: 80 },
            actions: [
                {
                    type: 'cpu',
                    action: 'reduce-parallelism',
                    parameters: { factor: 0.8 },
                    impact: { cpu: -20 }
                },
                {
                    type: 'config',
                    action: 'enable-cpu-cache',
                    parameters: { cacheSize: 64 },
                    impact: { cpu: -15, responseTime: -30 }
                }
            ],
            priority: 8,
            enabled: true,
            learningWeight: 1.0
        });

        // 메모리 최적화 규칙
        this.addOptimizationRule({
            id: 'memory-high-usage',
            name: '메모리 고사용률 최적화',
            description: '메모리 사용률이 높을 때 GC 튜닝 및 메모리 풀 최적화',
            conditions: { memoryThreshold: 85 },
            actions: [
                {
                    type: 'memory',
                    action: 'tune-gc',
                    parameters: { algorithm: 'G1GC', heapSize: 'auto' },
                    impact: { memory: -25, responseTime: -20 }
                },
                {
                    type: 'memory',
                    action: 'enable-memory-pool',
                    parameters: { poolSize: 1024 },
                    impact: { memory: -15 }
                }
            ],
            priority: 9,
            enabled: true,
            learningWeight: 1.0
        });

        // 응답 시간 최적화 규칙
        this.addOptimizationRule({
            id: 'response-time-high',
            name: '응답 시간 최적화',
            description: '응답 시간이 느릴 때 캐싱 및 비동기 처리 최적화',
            conditions: { responseTimeThreshold: 5000 },
            actions: [
                {
                    type: 'config',
                    action: 'enable-response-cache',
                    parameters: { ttl: 300, maxSize: 1000 },
                    impact: { responseTime: -40 }
                },
                {
                    type: 'config',
                    action: 'increase-async-workers',
                    parameters: { workers: 'auto' },
                    impact: { responseTime: -25, cpu: 10 }
                }
            ],
            priority: 7,
            enabled: true,
            learningWeight: 1.0
        });
    }

    private initializeLearningData(): AILearningData {
        return {
            systemProfile: {} as PerformanceProfile,
            appliedOptimizations: [],
            outcomes: {
                successful: 0,
                failed: 0,
                averageImprovement: 0
            },
            patterns: {
                bestPractices: [],
                antiPatterns: [],
                environmentSpecific: {}
            }
        };
    }

    /**
     * 이벤트 핸들러 설정
     */
    private setupEventHandlers(): void {
        this.profiler.on('threshold-exceeded', this.handleThresholdExceeded.bind(this));
        this.profiler.on('metricsCollected', this.handleMetricsCollected.bind(this));
        this.profiler.on('profilingStopped', this.handleProfilingStopped.bind(this));
    }

    /**
     * 임계값 초과 이벤트 처리
     */
    private async handleThresholdExceeded(event: any): Promise<void> {
        if (!this.isEnabled) return;

        this.logger.warn(`성능 임계값 초과: ${event.type} - ${event.current}%`);
        
        const recommendations = await this.generateRecommendations(event.type);
        this.emit('recommendations-generated', { trigger: event, recommendations });

        if (this.autoOptimizationEnabled && recommendations.length > 0) {
            await this.applyRecommendation(recommendations[0]);
        }
    }

    private async handleMetricsCollected(event: any): Promise<void> {
        // 실시간 학습 데이터 업데이트
        this.updateLearningData(event.metrics);
    }

    private async handleProfilingStopped(event: any): Promise<void> {
        this.learningData.systemProfile = event.profile;
        await this.performComprehensiveAnalysis();
    }

    /**
     * 최적화 규칙 추가
     */
    addOptimizationRule(rule: OptimizationRule): void {
        this.optimizationRules.set(rule.id, rule);
        this.logger.info(`최적화 규칙 추가: ${rule.name}`);
    }

    /**
     * 최적화 추천 생성
     */
    async generateRecommendations(triggerType?: string): Promise<OptimizationRecommendation[]> {
        const status = await this.profiler.getSystemStatus();
        const currentMetrics = status.current;
        if (!currentMetrics) {
            return [];
        }

        const recommendations: OptimizationRecommendation[] = [];
        
        for (const [ruleId, rule] of this.optimizationRules) {
            if (!rule.enabled) continue;

            const matches = this.evaluateRuleConditions(rule, currentMetrics);
            if (matches) {
                const recommendation = await this.createRecommendation(rule, currentMetrics);
                if (recommendation) {
                    recommendations.push(recommendation);
                }
            }
        }

        // AI 기반 우선순위 조정
        return this.prioritizeRecommendations(recommendations);
    }

    /**
     * 규칙 조건 평가
     */
    private evaluateRuleConditions(rule: OptimizationRule, metrics: SystemMetrics): boolean {
        const { conditions } = rule;
        
        if (conditions.cpuThreshold && metrics.cpu.usage < conditions.cpuThreshold) {
            return false;
        }
        
        if (conditions.memoryThreshold && metrics.memory.usage < conditions.memoryThreshold) {
            return false;
        }
        
        if (conditions.diskThreshold && metrics.disk.usage < conditions.diskThreshold) {
            return false;
        }
        
        // 추가 조건들...
        
        return true;
    }

    /**
     * 추천 항목 생성
     */
    private async createRecommendation(
        rule: OptimizationRule, 
        metrics: SystemMetrics
    ): Promise<OptimizationRecommendation | null> {
        
        // AI 신뢰도 계산
        const confidence = this.calculateConfidence(rule, metrics);
        if (confidence < 0.3) return null; // 너무 낮은 신뢰도는 제외

        // 예상 임팩트 계산
        const expectedImpact = this.calculateExpectedImpact(rule, metrics);
        
        // 우선순위 결정
        const priority = this.determinePriority(rule, metrics, expectedImpact);
        
        return {
            id: `rec_${rule.id}_${Date.now()}`,
            priority,
            title: rule.name,
            description: rule.description,
            actions: rule.actions,
            expectedImpact,
            confidence,
            implementationComplexity: this.assessComplexity(rule.actions)
        };
    }

    private calculateConfidence(rule: OptimizationRule, metrics: SystemMetrics): number {
        // 기본 신뢰도에서 시작
        let confidence = rule.learningWeight;
        
        // 과거 성공률 기반 조정
        const pastResults = this.appliedOptimizations.filter(opt => opt.recommendationId.includes(rule.id));
        if (pastResults.length > 0) {
            const successRate = pastResults.filter(r => r.success).length / pastResults.length;
            confidence *= successRate;
        }
        
        // 현재 시스템 상태와의 매칭도
        const systemMatch = this.calculateSystemMatch(rule, metrics);
        confidence *= systemMatch;
        
        return Math.min(1.0, Math.max(0.0, confidence));
    }

    private calculateSystemMatch(rule: OptimizationRule, metrics: SystemMetrics): number {
        // 시스템 리소스 상태와 규칙의 적합성 계산
        let match = 1.0;
        
        // CPU 매칭
        if (rule.conditions.cpuThreshold) {
            const cpuOverage = metrics.cpu.usage - rule.conditions.cpuThreshold;
            match *= Math.min(1.0, cpuOverage / 20 + 0.5); // 임계값 초과 정도에 따라 매칭도 조정
        }
        
        // 메모리 매칭
        if (rule.conditions.memoryThreshold) {
            const memoryOverage = metrics.memory.usage - rule.conditions.memoryThreshold;
            match *= Math.min(1.0, memoryOverage / 15 + 0.5);
        }
        
        return match;
    }

    private calculateExpectedImpact(rule: OptimizationRule, metrics: SystemMetrics): any {
        let performanceGain = 0;
        let resourceSaving = 0;
        let riskLevel: 'low' | 'medium' | 'high' = 'low';
        
        for (const action of rule.actions) {
            if (action.impact.cpu) performanceGain += Math.abs(action.impact.cpu);
            if (action.impact.memory) resourceSaving += Math.abs(action.impact.memory);
            if (action.impact.responseTime) performanceGain += Math.abs(action.impact.responseTime) * 0.5;
            
            // 리스크 레벨 평가
            if (action.type === 'memory' || action.parameters.factor < 0.5) {
                riskLevel = 'high';
            } else if (action.type === 'cpu' || action.parameters.cacheSize > 1024) {
                riskLevel = riskLevel === 'high' ? 'high' : 'medium';
            }
        }
        
        return { performanceGain, resourceSaving, riskLevel };
    }

    private determinePriority(rule: OptimizationRule, metrics: SystemMetrics, impact: any): 'low' | 'medium' | 'high' | 'critical' {
        const urgency = Math.max(
            metrics.cpu.usage > 90 ? 4 : metrics.cpu.usage > 80 ? 3 : 2,
            metrics.memory.usage > 95 ? 4 : metrics.memory.usage > 85 ? 3 : 2
        );
        
        const impactScore = impact.performanceGain + impact.resourceSaving;
        
        if (urgency >= 4 || impactScore > 50) return 'critical';
        if (urgency >= 3 || impactScore > 30) return 'high';
        if (urgency >= 2 || impactScore > 15) return 'medium';
        return 'low';
    }

    private assessComplexity(actions: OptimizationAction[]): 'simple' | 'moderate' | 'complex' {
        const complexTypes = ['memory', 'disk'];
        const hasComplexType = actions.some(action => complexTypes.includes(action.type));
        const actionCount = actions.length;
        
        if (hasComplexType && actionCount > 2) return 'complex';
        if (hasComplexType || actionCount > 3) return 'moderate';
        return 'simple';
    }

    /**
     * 추천 항목 우선순위 정렬
     */
    private prioritizeRecommendations(recommendations: OptimizationRecommendation[]): OptimizationRecommendation[] {
        return recommendations.sort((a, b) => {
            // 우선순위별 점수
            const priorityScores = { critical: 4, high: 3, medium: 2, low: 1 };
            const priorityDiff = priorityScores[b.priority] - priorityScores[a.priority];
            
            if (priorityDiff !== 0) return priorityDiff;
            
            // 신뢰도 기준
            const confidenceDiff = b.confidence - a.confidence;
            if (Math.abs(confidenceDiff) > 0.1) return confidenceDiff;
            
            // 예상 성능 향상 기준
            return b.expectedImpact.performanceGain - a.expectedImpact.performanceGain;
        });
    }

    /**
     * 추천 항목 적용
     */
    async applyRecommendation(recommendation: OptimizationRecommendation): Promise<OptimizationResult> {
        const beforeStatus = await this.profiler.getSystemStatus();
        const beforeMetrics = beforeStatus.current;
        if (!beforeMetrics) {
            throw new Error('현재 메트릭을 가져올 수 없습니다');
        }

        this.logger.info(`최적화 적용 시작: ${recommendation.title}`);
        
        const result: OptimizationResult = {
            recommendationId: recommendation.id,
            appliedAt: new Date(),
            beforeMetrics,
            success: false,
            rollbackAvailable: true
        };

        try {
            // 최적화 액션 실행
            for (const action of recommendation.actions) {
                await this.executeOptimizationAction(action);
            }

            // 잠시 대기 후 결과 측정
            await this.delay(5000);
            
            const afterStatus = await this.profiler.getSystemStatus();
            const afterMetrics = afterStatus.current;
            if (afterMetrics) {
                result.afterMetrics = afterMetrics;
                result.actualImpact = this.calculateActualImpact(beforeMetrics, afterMetrics);
                result.success = this.isOptimizationSuccessful(result.actualImpact);
            }

            this.appliedOptimizations.push(result);
            this.updateLearningFromResult(result);
            
            this.logger.info(`최적화 적용 완료: ${result.success ? '성공' : '실패'}`);
            this.emit('optimization-applied', result);

            return result;

        } catch (error) {
            this.logger.error('최적화 적용 실패', error);
            result.success = false;
            this.appliedOptimizations.push(result);
            return result;
        }
    }

    private async executeOptimizationAction(action: OptimizationAction): Promise<void> {
        this.logger.debug(`액션 실행: ${action.type} - ${action.action}`);
        
        switch (action.type) {
            case 'cpu':
                await this.executeCpuOptimization(action);
                break;
            case 'memory':
                await this.executeMemoryOptimization(action);
                break;
            case 'config':
                await this.executeConfigOptimization(action);
                break;
            // 추가 타입들...
        }
    }

    private async executeCpuOptimization(action: OptimizationAction): Promise<void> {
        switch (action.action) {
            case 'reduce-parallelism':
                // 병렬 처리 수준 조정 (실제 구현 필요)
                this.logger.info(`병렬 처리 수준 조정: ${action.parameters.factor}`);
                break;
            // 추가 CPU 최적화 액션들...
        }
    }

    private async executeMemoryOptimization(action: OptimizationAction): Promise<void> {
        switch (action.action) {
            case 'tune-gc':
                // GC 튜닝 (실제 구현 필요)
                this.logger.info(`GC 튜닝: ${action.parameters.algorithm}`);
                break;
            case 'enable-memory-pool':
                // 메모리 풀 활성화 (실제 구현 필요)
                this.logger.info(`메모리 풀 활성화: ${action.parameters.poolSize}MB`);
                break;
            // 추가 메모리 최적화 액션들...
        }
    }

    private async executeConfigOptimization(action: OptimizationAction): Promise<void> {
        switch (action.action) {
            case 'enable-cpu-cache':
                // CPU 캐시 활성화 (실제 구현 필요)
                this.logger.info(`CPU 캐시 활성화: ${action.parameters.cacheSize}MB`);
                break;
            case 'enable-response-cache':
                // 응답 캐시 활성화 (실제 구현 필요)
                this.logger.info(`응답 캐시 활성화: TTL ${action.parameters.ttl}초`);
                break;
            // 추가 설정 최적화 액션들...
        }
    }

    private calculateActualImpact(before: SystemMetrics, after: SystemMetrics): any {
        return {
            cpuImprovement: before.cpu.usage - after.cpu.usage,
            memoryImprovement: before.memory.usage - after.memory.usage,
            responseTimeImprovement: 0 // 실제 응답 시간 측정 필요
        };
    }

    private isOptimizationSuccessful(impact: any): boolean {
        // 최소 1% 이상의 성능 향상이 있으면 성공으로 간주
        return impact.cpuImprovement > 1 || impact.memoryImprovement > 1 || impact.responseTimeImprovement > 100;
    }

    private updateLearningFromResult(result: OptimizationResult): void {
        // AI 학습 데이터 업데이트
        this.learningData.appliedOptimizations.push(result);
        
        if (result.success) {
            this.learningData.outcomes.successful++;
        } else {
            this.learningData.outcomes.failed++;
        }

        // 평균 개선도 업데이트
        const totalOptimizations = this.learningData.outcomes.successful + this.learningData.outcomes.failed;
        if (totalOptimizations > 0 && result.actualImpact) {
            const improvement = result.actualImpact.cpuImprovement + result.actualImpact.memoryImprovement;
            this.learningData.outcomes.averageImprovement = 
                (this.learningData.outcomes.averageImprovement * (totalOptimizations - 1) + improvement) / totalOptimizations;
        }
    }

    private updateLearningData(metrics: SystemMetrics): void {
        // 실시간 패턴 학습 (간단한 구현)
        // 실제로는 더 복잡한 ML 알고리즘 사용
    }

    private async performComprehensiveAnalysis(): Promise<void> {
        this.logger.info('종합 성능 분석 시작');
        
        // 전체적인 AI 학습 및 패턴 업데이트
        await this.updateOptimizationRules();
        
        this.emit('comprehensive-analysis-completed', this.learningData);
    }

    private async updateOptimizationRules(): Promise<void> {
        // 학습 결과를 바탕으로 최적화 규칙의 가중치 조정
        for (const [ruleId, rule] of this.optimizationRules) {
            const relatedResults = this.appliedOptimizations.filter(
                opt => opt.recommendationId.includes(ruleId)
            );
            
            if (relatedResults.length > 0) {
                const successRate = relatedResults.filter(r => r.success).length / relatedResults.length;
                rule.learningWeight = Math.max(0.1, Math.min(2.0, rule.learningWeight * (0.5 + successRate)));
            }
        }
    }

    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // === Public API ===

    /**
     * 자동 최적화 활성화/비활성화
     */
    setAutoOptimization(enabled: boolean): void {
        this.autoOptimizationEnabled = enabled;
        this.logger.info(`자동 최적화 ${enabled ? '활성화' : '비활성화'}`);
    }

    /**
     * 최적화 활성화/비활성화
     */
    setEnabled(enabled: boolean): void {
        this.isEnabled = enabled;
        this.logger.info(`성능 최적화 ${enabled ? '활성화' : '비활성화'}`);
    }

    /**
     * 학습 데이터 조회
     */
    getLearningData(): AILearningData {
        return { ...this.learningData };
    }

    /**
     * 적용된 최적화 이력 조회
     */
    getOptimizationHistory(): OptimizationResult[] {
        return [...this.appliedOptimizations];
    }

    /**
     * 최적화 규칙 조회
     */
    getOptimizationRules(): OptimizationRule[] {
        return Array.from(this.optimizationRules.values());
    }
}