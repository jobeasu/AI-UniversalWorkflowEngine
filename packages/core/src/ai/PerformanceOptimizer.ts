/**
 * PerformanceOptimizer.ts
 * AI 성능 최적화 시스템
 * 자동 성능 튜닝 및 최적화 제안
 */

import { EventEmitter } from 'events';

export interface PerformanceMetrics {
    componentId: string;
    timestamp: Date;
    executionTime: number; // ms
    memoryUsage: number; // MB
    cpuUsage: number; // percentage
    throughput: number; // operations per second
    errorRate: number; // percentage
    latency: {
        p50: number;
        p95: number;
        p99: number;
    };
    resourceUtilization: {
        network?: number;
        disk?: number;
        cache?: number;
    };
    customMetrics?: Record<string, number>;
}

export interface OptimizationContext {
    componentType: string;
    workflowId?: string;
    environment: 'development' | 'staging' | 'production';
    constraints: {
        maxMemory?: number; // MB
        maxCpuUsage?: number; // percentage
        maxExecutionTime?: number; // ms
        targetThroughput?: number; // ops/sec
    };
    currentConfig: any;
    historicalMetrics: PerformanceMetrics[];
    businessPriority: 'cost' | 'performance' | 'reliability' | 'balanced';
}

export interface OptimizationSuggestion {
    id: string;
    type: 'config' | 'architecture' | 'resource' | 'algorithm';
    category: 'critical' | 'high' | 'medium' | 'low';
    title: string;
    description: string;
    expectedImpact: {
        performance: number; // percentage improvement
        cost: number; // percentage change (negative = savings)
        complexity: number; // 1-10 scale
        risk: 'low' | 'medium' | 'high';
    };
    implementation: {
        steps: string[];
        estimatedEffort: number; // hours
        requiredSkills: string[];
        dependencies: string[];
    };
    configChanges?: Record<string, any>;
    reason: string;
    evidence: any[];
    rollbackPlan?: string;
}

export interface PerformanceBaseline {
    componentType: string;
    environment: string;
    metrics: {
        executionTime: { avg: number; std: number };
        memoryUsage: { avg: number; std: number };
        throughput: { avg: number; std: number };
        errorRate: { avg: number; std: number };
    };
    sampleSize: number;
    confidence: number; // 0-100
    lastUpdated: Date;
}

export interface OptimizationStrategy {
    name: string;
    description: string;
    applicableTypes: string[];
    rules: OptimizationRule[];
    priority: number;
    enabled: boolean;
}

export interface OptimizationRule {
    condition: (metrics: PerformanceMetrics, context: OptimizationContext) => boolean;
    action: (metrics: PerformanceMetrics, context: OptimizationContext) => OptimizationSuggestion[];
    weight: number;
}

export interface PerformanceModel {
    baselines: Map<string, PerformanceBaseline>;
    strategies: OptimizationStrategy[];
    historicalOptimizations: Map<string, OptimizationResult[]>;
    patterns: PerformancePattern[];
    thresholds: PerformanceThresholds;
}

export interface OptimizationResult {
    suggestionId: string;
    implemented: boolean;
    implementedAt?: Date;
    measuredImpact?: {
        performance: number;
        cost: number;
        reliability: number;
    };
    feedback?: 'positive' | 'negative' | 'neutral';
    notes?: string;
}

export interface PerformancePattern {
    id: string;
    name: string;
    description: string;
    indicators: Array<{
        metric: string;
        operator: '>' | '<' | '=' | '>=' | '<=';
        value: number;
        weight: number;
    }>;
    diagnosis: string;
    recommendations: string[];
}

export interface PerformanceThresholds {
    executionTime: { warning: number; critical: number };
    memoryUsage: { warning: number; critical: number };
    cpuUsage: { warning: number; critical: number };
    errorRate: { warning: number; critical: number };
    throughputDrop: { warning: number; critical: number };
}

export class PerformanceOptimizer extends EventEmitter {
    private model: PerformanceModel;
    private optimizationCache = new Map<string, OptimizationSuggestion[]>();
    private monitoringEnabled = true;
    private learningEnabled = true;

    constructor() {
        super();
        this.initializeModel();
        this.loadDefaultStrategies();
        this.loadPerformancePatterns();
    }

    /**
     * 성능 모델 초기화
     */
    private initializeModel(): void {
        this.model = {
            baselines: new Map(),
            strategies: [],
            historicalOptimizations: new Map(),
            patterns: [],
            thresholds: {
                executionTime: { warning: 1000, critical: 5000 },
                memoryUsage: { warning: 100, critical: 500 },
                cpuUsage: { warning: 70, critical: 90 },
                errorRate: { warning: 1, critical: 5 },
                throughputDrop: { warning: 20, critical: 50 }
            }
        };
    }

    /**
     * 기본 최적화 전략 로드
     */
    private loadDefaultStrategies(): void {
        const defaultStrategies: OptimizationStrategy[] = [
            {
                name: 'Memory Optimization',
                description: '메모리 사용량 최적화',
                applicableTypes: ['*'],
                priority: 8,
                enabled: true,
                rules: [
                    {
                        condition: (metrics) => metrics.memoryUsage > 100,
                        weight: 0.8,
                        action: (metrics, context) => [{
                            id: `mem-opt-${Date.now()}`,
                            type: 'config',
                            category: 'high',
                            title: '메모리 사용량 최적화',
                            description: '높은 메모리 사용량 감지됨. 메모리 풀링 및 캐싱 전략을 개선하세요.',
                            expectedImpact: {
                                performance: 15,
                                cost: -10,
                                complexity: 5,
                                risk: 'medium'
                            },
                            implementation: {
                                steps: [
                                    '메모리 프로파일링 실행',
                                    '불필요한 객체 생성 최소화',
                                    '메모리 풀링 구현',
                                    '가비지 컬렉션 튜닝'
                                ],
                                estimatedEffort: 8,
                                requiredSkills: ['performance-tuning', 'memory-management'],
                                dependencies: []
                            },
                            configChanges: {
                                'memory.pooling': true,
                                'memory.cacheSize': Math.max(50, context.currentConfig?.memory?.cacheSize * 0.8)
                            },
                            reason: `현재 메모리 사용량 ${metrics.memoryUsage}MB는 권장값을 초과합니다.`,
                            evidence: [metrics]
                        }]
                    }
                ]
            },
            {
                name: 'Execution Time Optimization',
                description: '실행 시간 최적화',
                applicableTypes: ['*'],
                priority: 9,
                enabled: true,
                rules: [
                    {
                        condition: (metrics) => metrics.executionTime > 1000,
                        weight: 0.9,
                        action: (metrics, context) => [{
                            id: `exec-opt-${Date.now()}`,
                            type: 'algorithm',
                            category: 'critical',
                            title: '실행 시간 최적화',
                            description: '실행 시간이 임계값을 초과했습니다. 알고리즘 및 데이터 구조를 최적화하세요.',
                            expectedImpact: {
                                performance: 30,
                                cost: 0,
                                complexity: 7,
                                risk: 'medium'
                            },
                            implementation: {
                                steps: [
                                    '병목지점 분석',
                                    '알고리즘 복잡도 개선',
                                    '병렬 처리 도입',
                                    '캐싱 전략 적용'
                                ],
                                estimatedEffort: 12,
                                requiredSkills: ['algorithm-optimization', 'concurrency'],
                                dependencies: ['profiling-tools']
                            },
                            reason: `실행 시간 ${metrics.executionTime}ms는 허용 가능한 범위를 벗어났습니다.`,
                            evidence: [metrics]
                        }]
                    }
                ]
            },
            {
                name: 'Throughput Optimization',
                description: '처리량 최적화',
                applicableTypes: ['*'],
                priority: 7,
                enabled: true,
                rules: [
                    {
                        condition: (metrics, context) => {
                            const target = context.constraints.targetThroughput || 100;
                            return metrics.throughput < target * 0.8;
                        },
                        weight: 0.7,
                        action: (metrics, context) => {
                            const target = context.constraints.targetThroughput || 100;
                            return [{
                                id: `throughput-opt-${Date.now()}`,
                                type: 'architecture',
                                category: 'high',
                                title: '처리량 최적화',
                                description: '목표 처리량에 도달하지 못했습니다. 아키텍처 개선이 필요합니다.',
                                expectedImpact: {
                                    performance: 25,
                                    cost: 5,
                                    complexity: 6,
                                    risk: 'medium'
                                },
                                implementation: {
                                    steps: [
                                        '병렬 처리 워커 수 증가',
                                        '배치 처리 크기 최적화',
                                        '커넥션 풀링 개선',
                                        '비동기 처리 패턴 적용'
                                    ],
                                    estimatedEffort: 16,
                                    requiredSkills: ['system-architecture', 'concurrency'],
                                    dependencies: ['load-testing-tools']
                                },
                                configChanges: {
                                    'workers.count': Math.min(10, (context.currentConfig?.workers?.count || 4) + 2),
                                    'batch.size': Math.min(1000, (context.currentConfig?.batch?.size || 100) * 2)
                                },
                                reason: `현재 처리량 ${metrics.throughput} ops/sec는 목표 ${target} ops/sec보다 낮습니다.`,
                                evidence: [metrics]
                            }];
                        }
                    }
                ]
            }
        ];

        this.model.strategies = defaultStrategies;
    }

    /**
     * 성능 패턴 로드
     */
    private loadPerformancePatterns(): void {
        const patterns: PerformancePattern[] = [
            {
                id: 'memory-leak',
                name: 'Memory Leak Pattern',
                description: '메모리 누수 패턴 감지',
                indicators: [
                    { metric: 'memoryUsage', operator: '>', value: 200, weight: 0.8 },
                    { metric: 'executionTime', operator: '>', value: 2000, weight: 0.6 }
                ],
                diagnosis: '메모리 누수가 의심됩니다.',
                recommendations: [
                    '메모리 프로파일링을 실행하여 누수 지점을 찾으세요',
                    '이벤트 리스너와 타이머를 적절히 정리하세요',
                    '순환 참조를 확인하고 제거하세요'
                ]
            },
            {
                id: 'cpu-spike',
                name: 'CPU Spike Pattern',
                description: 'CPU 사용률 급증 패턴',
                indicators: [
                    { metric: 'cpuUsage', operator: '>', value: 80, weight: 0.9 },
                    { metric: 'executionTime', operator: '>', value: 1500, weight: 0.7 }
                ],
                diagnosis: 'CPU 집약적인 작업이 감지되었습니다.',
                recommendations: [
                    '무거운 연산을 워커 쓰레드로 이동하세요',
                    '알고리즘 복잡도를 개선하세요',
                    '캐싱을 활용하여 중복 계산을 방지하세요'
                ]
            },
            {
                id: 'io-bottleneck',
                name: 'I/O Bottleneck Pattern',
                description: 'I/O 병목 현상 패턴',
                indicators: [
                    { metric: 'executionTime', operator: '>', value: 1000, weight: 0.8 },
                    { metric: 'cpuUsage', operator: '<', value: 30, weight: 0.6 },
                    { metric: 'throughput', operator: '<', value: 50, weight: 0.7 }
                ],
                diagnosis: 'I/O 작업에서 병목이 발생하고 있습니다.',
                recommendations: [
                    '비동기 I/O 패턴을 사용하세요',
                    '커넥션 풀링을 구현하세요',
                    '배치 처리를 활용하세요',
                    'I/O 캐싱을 적용하세요'
                ]
            }
        ];

        this.model.patterns = patterns;
    }

    /**
     * 성능 최적화 분석 실행
     */
    async analyzePerformance(
        metrics: PerformanceMetrics,
        context: OptimizationContext
    ): Promise<OptimizationSuggestion[]> {
        
        const cacheKey = this.generateCacheKey(metrics, context);
        
        // 캐시 확인
        if (this.optimizationCache.has(cacheKey)) {
            this.emit('optimizationCacheHit', { metrics, context });
            return this.optimizationCache.get(cacheKey)!;
        }

        this.emit('optimizationStart', { metrics, context });

        try {
            const suggestions: OptimizationSuggestion[] = [];

            // 베이스라인 업데이트
            await this.updateBaseline(metrics, context);

            // 임계값 체크
            const thresholdSuggestions = this.checkThresholds(metrics, context);
            suggestions.push(...thresholdSuggestions);

            // 전략 기반 분석
            const strategySuggestions = this.applyStrategies(metrics, context);
            suggestions.push(...strategySuggestions);

            // 패턴 매칭
            const patternSuggestions = this.matchPatterns(metrics, context);
            suggestions.push(...patternSuggestions);

            // 베이스라인 대비 분석
            const baselineSuggestions = this.analyzeAgainstBaseline(metrics, context);
            suggestions.push(...baselineSuggestions);

            // 중복 제거 및 우선순위 정렬
            const finalSuggestions = this.deduplicateAndPrioritize(suggestions);

            // 캐시 저장
            this.optimizationCache.set(cacheKey, finalSuggestions);

            this.emit('optimizationComplete', { 
                metrics, 
                context, 
                suggestions: finalSuggestions 
            });

            // 학습 데이터 수집
            if (this.learningEnabled) {
                this.collectLearningData(metrics, context, finalSuggestions);
            }

            return finalSuggestions;

        } catch (error) {
            this.emit('optimizationError', { metrics, context, error });
            throw error;
        }
    }

    /**
     * 베이스라인 업데이트
     */
    private async updateBaseline(
        metrics: PerformanceMetrics,
        context: OptimizationContext
    ): Promise<void> {
        
        const key = `${context.componentType}-${context.environment}`;
        let baseline = this.model.baselines.get(key);

        if (!baseline) {
            baseline = {
                componentType: context.componentType,
                environment: context.environment,
                metrics: {
                    executionTime: { avg: metrics.executionTime, std: 0 },
                    memoryUsage: { avg: metrics.memoryUsage, std: 0 },
                    throughput: { avg: metrics.throughput, std: 0 },
                    errorRate: { avg: metrics.errorRate, std: 0 }
                },
                sampleSize: 1,
                confidence: 10,
                lastUpdated: new Date()
            };
        } else {
            // 이동 평균 업데이트
            const alpha = 0.1; // 학습률
            baseline.metrics.executionTime.avg = 
                baseline.metrics.executionTime.avg * (1 - alpha) + metrics.executionTime * alpha;
            baseline.metrics.memoryUsage.avg = 
                baseline.metrics.memoryUsage.avg * (1 - alpha) + metrics.memoryUsage * alpha;
            baseline.metrics.throughput.avg = 
                baseline.metrics.throughput.avg * (1 - alpha) + metrics.throughput * alpha;
            baseline.metrics.errorRate.avg = 
                baseline.metrics.errorRate.avg * (1 - alpha) + metrics.errorRate * alpha;
            
            baseline.sampleSize += 1;
            baseline.confidence = Math.min(95, baseline.confidence + 1);
            baseline.lastUpdated = new Date();
        }

        this.model.baselines.set(key, baseline);
    }

    /**
     * 임계값 체크
     */
    private checkThresholds(
        metrics: PerformanceMetrics,
        context: OptimizationContext
    ): OptimizationSuggestion[] {
        const suggestions: OptimizationSuggestion[] = [];

        // 실행 시간 임계값
        if (metrics.executionTime > this.model.thresholds.executionTime.critical) {
            suggestions.push({
                id: `threshold-exec-critical-${Date.now()}`,
                type: 'algorithm',
                category: 'critical',
                title: '실행 시간 임계값 초과',
                description: '실행 시간이 임계값을 초과했습니다. 즉시 최적화가 필요합니다.',
                expectedImpact: { performance: 40, cost: 0, complexity: 8, risk: 'medium' },
                implementation: {
                    steps: ['병목 지점 분석', '알고리즘 최적화', '병렬 처리 적용'],
                    estimatedEffort: 16,
                    requiredSkills: ['performance-tuning'],
                    dependencies: []
                },
                reason: `실행 시간 ${metrics.executionTime}ms가 임계값 ${this.model.thresholds.executionTime.critical}ms를 초과`,
                evidence: [metrics],
                rollbackPlan: '이전 알고리즘으로 롤백'
            });
        }

        // 메모리 사용량 임계값
        if (metrics.memoryUsage > this.model.thresholds.memoryUsage.critical) {
            suggestions.push({
                id: `threshold-mem-critical-${Date.now()}`,
                type: 'resource',
                category: 'critical',
                title: '메모리 사용량 임계값 초과',
                description: '메모리 사용량이 위험 수준에 도달했습니다.',
                expectedImpact: { performance: 25, cost: -15, complexity: 6, risk: 'high' },
                implementation: {
                    steps: ['메모리 누수 확인', '가비지 컬렉션 튜닝', '메모리 풀링 적용'],
                    estimatedEffort: 12,
                    requiredSkills: ['memory-management'],
                    dependencies: ['memory-profiler']
                },
                configChanges: {
                    'memory.maxSize': Math.max(context.currentConfig?.memory?.maxSize * 0.8, 256)
                },
                reason: `메모리 사용량 ${metrics.memoryUsage}MB가 임계값을 초과`,
                evidence: [metrics]
            });
        }

        return suggestions;
    }

    /**
     * 전략 적용
     */
    private applyStrategies(
        metrics: PerformanceMetrics,
        context: OptimizationContext
    ): OptimizationSuggestion[] {
        const suggestions: OptimizationSuggestion[] = [];

        for (const strategy of this.model.strategies) {
            if (!strategy.enabled) continue;

            // 적용 가능한 타입 체크
            if (!strategy.applicableTypes.includes('*') && 
                !strategy.applicableTypes.includes(context.componentType)) {
                continue;
            }

            for (const rule of strategy.rules) {
                if (rule.condition(metrics, context)) {
                    const ruleSuggestions = rule.action(metrics, context);
                    suggestions.push(...ruleSuggestions);
                }
            }
        }

        return suggestions;
    }

    /**
     * 패턴 매칭
     */
    private matchPatterns(
        metrics: PerformanceMetrics,
        context: OptimizationContext
    ): OptimizationSuggestion[] {
        const suggestions: OptimizationSuggestion[] = [];

        for (const pattern of this.model.patterns) {
            let score = 0;
            let totalWeight = 0;

            for (const indicator of pattern.indicators) {
                const metricValue = (metrics as any)[indicator.metric];
                if (typeof metricValue === 'number') {
                    const matches = this.evaluateCondition(
                        metricValue, 
                        indicator.operator, 
                        indicator.value
                    );
                    
                    if (matches) {
                        score += indicator.weight;
                    }
                    totalWeight += indicator.weight;
                }
            }

            const confidence = totalWeight > 0 ? (score / totalWeight) * 100 : 0;

            if (confidence > 70) { // 70% 이상 매칭
                suggestions.push({
                    id: `pattern-${pattern.id}-${Date.now()}`,
                    type: 'architecture',
                    category: confidence > 90 ? 'critical' : 'high',
                    title: `패턴 감지: ${pattern.name}`,
                    description: pattern.diagnosis,
                    expectedImpact: { performance: 20, cost: 0, complexity: 5, risk: 'medium' },
                    implementation: {
                        steps: pattern.recommendations,
                        estimatedEffort: 8,
                        requiredSkills: ['performance-analysis'],
                        dependencies: []
                    },
                    reason: `${pattern.name} 패턴이 ${confidence.toFixed(1)}% 확률로 감지됨`,
                    evidence: [metrics, { pattern: pattern.id, confidence }]
                });
            }
        }

        return suggestions;
    }

    /**
     * 베이스라인 대비 분석
     */
    private analyzeAgainstBaseline(
        metrics: PerformanceMetrics,
        context: OptimizationContext
    ): OptimizationSuggestion[] {
        const suggestions: OptimizationSuggestion[] = [];
        const key = `${context.componentType}-${context.environment}`;
        const baseline = this.model.baselines.get(key);

        if (!baseline || baseline.confidence < 50) {
            return suggestions; // 베이스라인이 신뢰할 만하지 않음
        }

        // 실행 시간 회귀 체크
        if (metrics.executionTime > baseline.metrics.executionTime.avg * 1.5) {
            suggestions.push({
                id: `regression-exec-${Date.now()}`,
                type: 'algorithm',
                category: 'high',
                title: '실행 시간 성능 회귀',
                description: '베이스라인 대비 실행 시간이 크게 증가했습니다.',
                expectedImpact: { performance: 30, cost: 0, complexity: 6, risk: 'medium' },
                implementation: {
                    steps: [
                        '최근 변경사항 검토',
                        '프로파일링을 통한 회귀 지점 식별',
                        '최적화 또는 롤백 적용'
                    ],
                    estimatedEffort: 10,
                    requiredSkills: ['debugging', 'performance-analysis'],
                    dependencies: []
                },
                reason: `실행 시간이 베이스라인 ${baseline.metrics.executionTime.avg.toFixed(1)}ms 대비 ${((metrics.executionTime / baseline.metrics.executionTime.avg - 1) * 100).toFixed(1)}% 증가`,
                evidence: [metrics, baseline]
            });
        }

        // 처리량 감소 체크
        if (metrics.throughput < baseline.metrics.throughput.avg * 0.7) {
            suggestions.push({
                id: `regression-throughput-${Date.now()}`,
                type: 'architecture',
                category: 'high',
                title: '처리량 성능 회귀',
                description: '베이스라인 대비 처리량이 크게 감소했습니다.',
                expectedImpact: { performance: 25, cost: 5, complexity: 7, risk: 'medium' },
                implementation: {
                    steps: [
                        '부하 패턴 분석',
                        '리소스 사용률 점검',
                        '스케일링 또는 최적화 적용'
                    ],
                    estimatedEffort: 14,
                    requiredSkills: ['system-architecture', 'performance-tuning'],
                    dependencies: ['monitoring-tools']
                },
                reason: `처리량이 베이스라인 ${baseline.metrics.throughput.avg.toFixed(1)} ops/sec 대비 ${((1 - metrics.throughput / baseline.metrics.throughput.avg) * 100).toFixed(1)}% 감소`,
                evidence: [metrics, baseline]
            });
        }

        return suggestions;
    }

    /**
     * 중복 제거 및 우선순위 정렬
     */
    private deduplicateAndPrioritize(
        suggestions: OptimizationSuggestion[]
    ): OptimizationSuggestion[] {
        
        // 중복 제거 (같은 타입과 카테고리)
        const uniqueSuggestions = new Map<string, OptimizationSuggestion>();
        
        for (const suggestion of suggestions) {
            const key = `${suggestion.type}-${suggestion.category}`;
            const existing = uniqueSuggestions.get(key);
            
            if (!existing || suggestion.expectedImpact.performance > existing.expectedImpact.performance) {
                uniqueSuggestions.set(key, suggestion);
            }
        }

        // 우선순위 정렬
        return Array.from(uniqueSuggestions.values()).sort((a, b) => {
            // 카테고리 우선순위
            const categoryPriority = { critical: 4, high: 3, medium: 2, low: 1 };
            const aPriority = categoryPriority[a.category];
            const bPriority = categoryPriority[b.category];
            
            if (aPriority !== bPriority) {
                return bPriority - aPriority;
            }
            
            // 성능 영향도 우선순위
            return b.expectedImpact.performance - a.expectedImpact.performance;
        });
    }

    /**
     * 조건 평가
     */
    private evaluateCondition(value: number, operator: string, threshold: number): boolean {
        switch (operator) {
            case '>': return value > threshold;
            case '<': return value < threshold;
            case '>=': return value >= threshold;
            case '<=': return value <= threshold;
            case '=': return value === threshold;
            default: return false;
        }
    }

    /**
     * 학습 데이터 수집
     */
    private collectLearningData(
        metrics: PerformanceMetrics,
        context: OptimizationContext,
        suggestions: OptimizationSuggestion[]
    ): void {
        this.emit('learningDataCollected', {
            metrics,
            context,
            suggestions: suggestions.slice(0, 3) // 상위 3개
        });
    }

    /**
     * 캐시 키 생성
     */
    private generateCacheKey(metrics: PerformanceMetrics, context: OptimizationContext): string {
        const keyData = {
            component: context.componentType,
            env: context.environment,
            execTime: Math.round(metrics.executionTime / 100) * 100, // 100ms 단위로 반올림
            memory: Math.round(metrics.memoryUsage / 10) * 10, // 10MB 단위로 반올림
            throughput: Math.round(metrics.throughput / 50) * 50 // 50 ops/sec 단위로 반올림
        };
        
        return JSON.stringify(keyData);
    }

    /**
     * 최적화 결과 피드백 학습
     */
    async learnFromOptimization(
        suggestionId: string,
        result: OptimizationResult
    ): Promise<void> {
        
        if (!this.model.historicalOptimizations.has(suggestionId)) {
            this.model.historicalOptimizations.set(suggestionId, []);
        }
        
        this.model.historicalOptimizations.get(suggestionId)!.push(result);
        
        // 전략 가중치 조정
        if (result.feedback === 'positive' && result.measuredImpact) {
            this.adjustStrategyWeights(suggestionId, result.measuredImpact);
        }
        
        // 캐시 무효화
        this.optimizationCache.clear();
        
        this.emit('optimizationLearned', { suggestionId, result });
    }

    /**
     * 전략 가중치 조정
     */
    private adjustStrategyWeights(
        suggestionId: string,
        impact: { performance: number; cost: number; reliability: number }
    ): void {
        // 간단한 가중치 조정 로직
        // 실제로는 더 정교한 강화 학습 알고리즘 적용 가능
        for (const strategy of this.model.strategies) {
            for (const rule of strategy.rules) {
                // 성공적인 제안과 연관된 룰의 가중치 증가
                if (impact.performance > 10) {
                    rule.weight = Math.min(1.0, rule.weight * 1.1);
                }
            }
        }
    }

    /**
     * 모니터링 시작
     */
    startMonitoring(componentId: string, interval: number = 60000): void {
        if (!this.monitoringEnabled) return;

        const monitoringId = setInterval(() => {
            this.emit('metricsRequested', { componentId });
        }, interval);

        this.emit('monitoringStarted', { componentId, interval, monitoringId });
    }

    /**
     * 최적화 통계
     */
    getOptimizationStats(): {
        totalSuggestions: number;
        implementedSuggestions: number;
        avgPerformanceGain: number;
        successRate: number;
        topOptimizationTypes: string[];
    } {
        let totalSuggestions = 0;
        let implementedCount = 0;
        let totalPerformanceGain = 0;
        let successfulOptimizations = 0;
        const typeMap = new Map<string, number>();

        for (const results of this.model.historicalOptimizations.values()) {
            totalSuggestions += results.length;
            
            for (const result of results) {
                if (result.implemented) {
                    implementedCount++;
                    
                    if (result.measuredImpact) {
                        totalPerformanceGain += result.measuredImpact.performance;
                        if (result.feedback === 'positive') {
                            successfulOptimizations++;
                        }
                    }
                }
            }
        }

        // 캐시에서 제안 타입 통계
        for (const suggestions of this.optimizationCache.values()) {
            for (const suggestion of suggestions) {
                typeMap.set(suggestion.type, (typeMap.get(suggestion.type) || 0) + 1);
            }
        }

        const topTypes = Array.from(typeMap.entries())
            .sort(([,a], [,b]) => b - a)
            .slice(0, 5)
            .map(([type]) => type);

        return {
            totalSuggestions,
            implementedSuggestions: implementedCount,
            avgPerformanceGain: implementedCount > 0 ? totalPerformanceGain / implementedCount : 0,
            successRate: implementedCount > 0 ? (successfulOptimizations / implementedCount) * 100 : 0,
            topOptimizationTypes: topTypes
        };
    }

    /**
     * 캐시 클리어
     */
    clearCache(): void {
        this.optimizationCache.clear();
    }
}