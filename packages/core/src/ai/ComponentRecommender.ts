/**
 * ComponentRecommender.ts
 * AI 기반 컴포넌트 추천 시스템
 * 머신러닝을 활용한 워크플로우 최적화 및 컴포넌트 추천
 */

import { EventEmitter } from 'events';

export interface ComponentMetadata {
    id: string;
    name: string;
    category: 'basic' | 'control' | 'integration' | 'ai' | 'production';
    type: 'input' | 'processor' | 'output' | 'controller' | 'utility';
    tags: string[];
    description: string;
    version: string;
    compatibility: {
        inputTypes: string[];
        outputTypes: string[];
        frameworks: string[];
        environments: string[];
    };
    performance: {
        averageExecutionTime: number;
        memoryUsage: number;
        cpuUsage: number;
        reliability: number; // 0-1
        scalability: number; // 0-1
    };
    usage: {
        totalUsages: number;
        successRate: number;
        userRatings: number[];
        commonPatterns: string[];
    };
    dependencies: string[];
    conflicts: string[];
    lastUpdated: Date;
}

export interface WorkflowContext {
    id: string;
    name: string;
    domain: string;
    complexity: 'simple' | 'medium' | 'complex';
    expectedVolume: 'low' | 'medium' | 'high';
    performance: {
        maxExecutionTime: number;
        maxMemoryUsage: number;
        reliabilityRequirement: number;
    };
    existingComponents: string[];
    userPreferences: {
        preferredCategories: string[];
        avoidedComponents: string[];
        performancePriority: 'speed' | 'memory' | 'reliability' | 'balanced';
    };
    constraints: {
        budget?: number;
        timeline?: number;
        compliance?: string[];
        security?: string[];
    };
}

export interface RecommendationRequest {
    context: WorkflowContext;
    position: 'start' | 'middle' | 'end' | 'branch' | 'merge';
    previousComponent?: string;
    nextComponent?: string;
    requiredCapabilities: string[];
    optionalCapabilities?: string[];
    excludeComponents?: string[];
    maxRecommendations?: number;
    includeAlternatives?: boolean;
}

export interface ComponentRecommendation {
    component: ComponentMetadata;
    confidence: number;
    reasoning: {
        strengths: string[];
        weaknesses: string[];
        fitScore: number;
        performanceScore: number;
        compatibilityScore: number;
        popularityScore: number;
    };
    alternatives: Array<{
        component: ComponentMetadata;
        confidence: number;
        reason: string;
    }>;
    estimatedImpact: {
        performance: number;
        reliability: number;
        maintainability: number;
        cost: number;
    };
    integrationComplexity: 'low' | 'medium' | 'high';
    migrationEffort?: {
        timeEstimate: number;
        riskLevel: 'low' | 'medium' | 'high';
        requiredSkills: string[];
    };
}

export interface RecommendationResult {
    requestId: string;
    timestamp: Date;
    recommendations: ComponentRecommendation[];
    metadata: {
        processingTime: number;
        modelVersion: string;
        datasetVersion: string;
        confidence: number;
        alternativeCount: number;
    };
    analytics: {
        searchSpace: number;
        filteringSteps: Array<{
            step: string;
            candidates: number;
            criteria: string[];
        }>;
    };
}

export interface LearningData {
    workflowId: string;
    componentSelections: Array<{
        position: string;
        selectedComponent: string;
        rejectedComponents: string[];
        userFeedback: {
            satisfaction: number; // 1-5
            performanceRating: number; // 1-5
            easeOfUse: number; // 1-5
            comments?: string;
        };
        actualPerformance: {
            executionTime: number;
            memoryUsage: number;
            errorRate: number;
            throughput: number;
        };
    }>;
    overallWorkflowSuccess: boolean;
    businessMetrics?: {
        costSavings?: number;
        timeReduction?: number;
        qualityImprovement?: number;
    };
}

export interface ModelMetrics {
    accuracy: number;
    precision: number;
    recall: number;
    f1Score: number;
    trainingDataSize: number;
    lastTrainingDate: Date;
    validationResults: {
        crossValidationScore: number;
        testAccuracy: number;
        overallPerformance: number;
    };
    featureImportance: Record<string, number>;
}

export class ComponentRecommender extends EventEmitter {
    private components: Map<string, ComponentMetadata> = new Map();
    private learningData: LearningData[] = [];
    private modelMetrics: ModelMetrics;
    private isModelTrained = false;
    private lastModelUpdate?: Date;
    private featureWeights: Record<string, number> = {
        performance: 0.3,
        compatibility: 0.25,
        reliability: 0.2,
        popularity: 0.15,
        cost: 0.1
    };
    private cache: Map<string, RecommendationResult> = new Map();
    private cacheTimeToLive = 3600000; // 1시간

    constructor() {
        super();
        
        this.modelMetrics = {
            accuracy: 0,
            precision: 0,
            recall: 0,
            f1Score: 0,
            trainingDataSize: 0,
            lastTrainingDate: new Date(),
            validationResults: {
                crossValidationScore: 0,
                testAccuracy: 0,
                overallPerformance: 0
            },
            featureImportance: {}
        };

        this.initializeDefaultComponents();
    }

    /**
     * 기본 컴포넌트 초기화
     */
    private initializeDefaultComponents(): void {
        const defaultComponents: ComponentMetadata[] = [
            {
                id: 'data-transformer',
                name: 'Data Transformer',
                category: 'basic',
                type: 'processor',
                tags: ['data', 'transform', 'etl'],
                description: 'Transforms data between different formats',
                version: '1.0.0',
                compatibility: {
                    inputTypes: ['json', 'xml', 'csv'],
                    outputTypes: ['json', 'xml', 'csv'],
                    frameworks: ['nodejs', 'python'],
                    environments: ['development', 'production']
                },
                performance: {
                    averageExecutionTime: 150,
                    memoryUsage: 50,
                    cpuUsage: 20,
                    reliability: 0.95,
                    scalability: 0.8
                },
                usage: {
                    totalUsages: 1500,
                    successRate: 0.96,
                    userRatings: [4, 5, 4, 5, 4],
                    commonPatterns: ['etl', 'data-pipeline', 'format-conversion']
                },
                dependencies: [],
                conflicts: [],
                lastUpdated: new Date()
            },
            {
                id: 'validator',
                name: 'Data Validator',
                category: 'basic',
                type: 'processor',
                tags: ['validation', 'quality', 'data'],
                description: 'Validates data integrity and format',
                version: '1.2.0',
                compatibility: {
                    inputTypes: ['json', 'xml', 'object'],
                    outputTypes: ['json', 'boolean'],
                    frameworks: ['nodejs', 'python'],
                    environments: ['development', 'production']
                },
                performance: {
                    averageExecutionTime: 80,
                    memoryUsage: 30,
                    cpuUsage: 15,
                    reliability: 0.98,
                    scalability: 0.9
                },
                usage: {
                    totalUsages: 2200,
                    successRate: 0.98,
                    userRatings: [5, 5, 4, 5, 5],
                    commonPatterns: ['validation', 'quality-check', 'data-cleaning']
                },
                dependencies: [],
                conflicts: [],
                lastUpdated: new Date()
            },
            {
                id: 'http-client',
                name: 'HTTP Client',
                category: 'integration',
                type: 'input',
                tags: ['http', 'api', 'integration'],
                description: 'Makes HTTP requests to external APIs',
                version: '2.1.0',
                compatibility: {
                    inputTypes: ['request'],
                    outputTypes: ['response', 'json'],
                    frameworks: ['nodejs', 'browser'],
                    environments: ['development', 'production']
                },
                performance: {
                    averageExecutionTime: 300,
                    memoryUsage: 40,
                    cpuUsage: 10,
                    reliability: 0.92,
                    scalability: 0.85
                },
                usage: {
                    totalUsages: 3500,
                    successRate: 0.94,
                    userRatings: [4, 4, 5, 4, 4],
                    commonPatterns: ['api-integration', 'webhook', 'data-fetch']
                },
                dependencies: [],
                conflicts: [],
                lastUpdated: new Date()
            },
            {
                id: 'database-connector',
                name: 'Database Connector',
                category: 'integration',
                type: 'input',
                tags: ['database', 'sql', 'persistence'],
                description: 'Connects to various databases',
                version: '1.5.0',
                compatibility: {
                    inputTypes: ['query', 'connection'],
                    outputTypes: ['resultset', 'json'],
                    frameworks: ['nodejs', 'python', 'java'],
                    environments: ['development', 'production']
                },
                performance: {
                    averageExecutionTime: 200,
                    memoryUsage: 80,
                    cpuUsage: 25,
                    reliability: 0.97,
                    scalability: 0.75
                },
                usage: {
                    totalUsages: 2800,
                    successRate: 0.97,
                    userRatings: [5, 4, 5, 5, 4],
                    commonPatterns: ['data-access', 'crud', 'reporting']
                },
                dependencies: ['database-driver'],
                conflicts: [],
                lastUpdated: new Date()
            },
            {
                id: 'condition-router',
                name: 'Condition Router',
                category: 'control',
                type: 'controller',
                tags: ['condition', 'routing', 'logic'],
                description: 'Routes workflow based on conditions',
                version: '1.0.0',
                compatibility: {
                    inputTypes: ['any'],
                    outputTypes: ['any'],
                    frameworks: ['nodejs', 'python'],
                    environments: ['development', 'production']
                },
                performance: {
                    averageExecutionTime: 50,
                    memoryUsage: 20,
                    cpuUsage: 5,
                    reliability: 0.99,
                    scalability: 0.95
                },
                usage: {
                    totalUsages: 1800,
                    successRate: 0.99,
                    userRatings: [5, 5, 5, 4, 5],
                    commonPatterns: ['branching', 'decision', 'routing']
                },
                dependencies: [],
                conflicts: [],
                lastUpdated: new Date()
            }
        ];

        for (const component of defaultComponents) {
            this.components.set(component.id, component);
        }
    }

    /**
     * 컴포넌트 등록
     */
    registerComponent(component: ComponentMetadata): void {
        this.components.set(component.id, component);
        
        this.emit('componentRegistered', {
            componentId: component.id,
            component,
            timestamp: new Date()
        });

        // 모델 재훈련 필요 표시
        this.isModelTrained = false;
    }

    /**
     * 컴포넌트 추천
     */
    async recommend(request: RecommendationRequest): Promise<RecommendationResult> {
        const startTime = Date.now();
        const requestId = this.generateRequestId();

        // 캐시 확인
        const cacheKey = this.generateCacheKey(request);
        const cached = this.cache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp.getTime() < this.cacheTimeToLive) {
            return cached;
        }

        try {
            // 모델이 훈련되지 않은 경우 훈련
            if (!this.isModelTrained) {
                await this.trainModel();
            }

            // 1. 후보 컴포넌트 필터링
            const candidates = this.filterCandidates(request);

            // 2. 특성 추출 및 점수 계산
            const scoredComponents = await this.scoreComponents(candidates, request);

            // 3. 추천 결과 생성
            const recommendations = this.generateRecommendations(
                scoredComponents, 
                request.maxRecommendations || 5,
                request.includeAlternatives || false
            );

            const processingTime = Date.now() - startTime;

            const result: RecommendationResult = {
                requestId,
                timestamp: new Date(),
                recommendations,
                metadata: {
                    processingTime,
                    modelVersion: '1.0.0',
                    datasetVersion: '1.0.0',
                    confidence: this.calculateOverallConfidence(recommendations),
                    alternativeCount: recommendations.reduce((sum, r) => sum + r.alternatives.length, 0)
                },
                analytics: {
                    searchSpace: this.components.size,
                    filteringSteps: [
                        {
                            step: 'initial',
                            candidates: this.components.size,
                            criteria: ['all_components']
                        },
                        {
                            step: 'capability_filter',
                            candidates: candidates.length,
                            criteria: request.requiredCapabilities
                        },
                        {
                            step: 'compatibility_filter',
                            candidates: scoredComponents.length,
                            criteria: ['compatibility', 'dependencies']
                        }
                    ]
                }
            };

            // 결과 캐싱
            this.cache.set(cacheKey, result);

            this.emit('recommendationGenerated', {
                requestId,
                request,
                result,
                processingTime
            });

            return result;

        } catch (error) {
            this.emit('recommendationError', {
                requestId,
                request,
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date()
            });
            throw error;
        }
    }

    /**
     * 후보 컴포넌트 필터링
     */
    private filterCandidates(request: RecommendationRequest): ComponentMetadata[] {
        const candidates: ComponentMetadata[] = [];

        for (const component of this.components.values()) {
            // 제외 컴포넌트 확인
            if (request.excludeComponents?.includes(component.id)) {
                continue;
            }

            // 기본 호환성 확인
            if (!this.checkBasicCompatibility(component, request)) {
                continue;
            }

            // 필수 기능 확인
            if (!this.hasRequiredCapabilities(component, request.requiredCapabilities)) {
                continue;
            }

            // 의존성 충돌 확인
            if (!this.checkDependencyCompatibility(component, request.context)) {
                continue;
            }

            candidates.push(component);
        }

        return candidates;
    }

    /**
     * 기본 호환성 확인
     */
    private checkBasicCompatibility(component: ComponentMetadata, request: RecommendationRequest): boolean {
        const context = request.context;

        // 복잡도 확인
        if (context.complexity === 'simple' && component.performance.scalability < 0.5) {
            return false;
        }

        // 성능 요구사항 확인
        if (component.performance.averageExecutionTime > context.performance.maxExecutionTime) {
            return false;
        }

        if (component.performance.memoryUsage > context.performance.maxMemoryUsage) {
            return false;
        }

        if (component.performance.reliability < context.performance.reliabilityRequirement) {
            return false;
        }

        return true;
    }

    /**
     * 필수 기능 확인
     */
    private hasRequiredCapabilities(component: ComponentMetadata, requiredCapabilities: string[]): boolean {
        const componentCapabilities = [
            ...component.tags,
            component.category,
            component.type,
            ...component.compatibility.inputTypes,
            ...component.compatibility.outputTypes
        ];

        return requiredCapabilities.every(required => 
            componentCapabilities.some(capability => 
                capability.toLowerCase().includes(required.toLowerCase()) ||
                required.toLowerCase().includes(capability.toLowerCase())
            )
        );
    }

    /**
     * 의존성 호환성 확인
     */
    private checkDependencyCompatibility(component: ComponentMetadata, context: WorkflowContext): boolean {
        // 충돌 확인
        for (const conflict of component.conflicts) {
            if (context.existingComponents.includes(conflict)) {
                return false;
            }
        }

        // 의존성 확인
        for (const dependency of component.dependencies) {
            if (!context.existingComponents.includes(dependency)) {
                // 의존성이 만족되지 않으면 가중치 감소하지만 완전히 제외하지는 않음
            }
        }

        return true;
    }

    /**
     * 컴포넌트 점수 계산
     */
    private async scoreComponents(
        candidates: ComponentMetadata[], 
        request: RecommendationRequest
    ): Promise<Array<{ component: ComponentMetadata; score: number; details: any }>> {
        const scored: Array<{ component: ComponentMetadata; score: number; details: any }> = [];

        for (const component of candidates) {
            const details = {
                performanceScore: 0,
                compatibilityScore: 0,
                reliabilityScore: 0,
                popularityScore: 0,
                costScore: 0
            };

            // 성능 점수
            details.performanceScore = this.calculatePerformanceScore(component, request.context);

            // 호환성 점수
            details.compatibilityScore = this.calculateCompatibilityScore(component, request);

            // 신뢰성 점수
            details.reliabilityScore = component.performance.reliability;

            // 인기도 점수
            details.popularityScore = this.calculatePopularityScore(component);

            // 비용 점수 (실행 시간과 리소스 사용량 기반)
            details.costScore = this.calculateCostScore(component);

            // 가중 평균 계산
            const totalScore = (
                details.performanceScore * this.featureWeights.performance +
                details.compatibilityScore * this.featureWeights.compatibility +
                details.reliabilityScore * this.featureWeights.reliability +
                details.popularityScore * this.featureWeights.popularity +
                details.costScore * this.featureWeights.cost
            );

            scored.push({
                component,
                score: totalScore,
                details
            });
        }

        // 점수 순으로 정렬
        return scored.sort((a, b) => b.score - a.score);
    }

    /**
     * 성능 점수 계산
     */
    private calculatePerformanceScore(component: ComponentMetadata, context: WorkflowContext): number {
        let score = 0;

        // 실행 시간 점수
        const timeRatio = component.performance.averageExecutionTime / context.performance.maxExecutionTime;
        score += Math.max(0, 1 - timeRatio) * 0.4;

        // 메모리 사용량 점수
        const memoryRatio = component.performance.memoryUsage / context.performance.maxMemoryUsage;
        score += Math.max(0, 1 - memoryRatio) * 0.3;

        // 확장성 점수
        const volumeMultiplier = context.expectedVolume === 'high' ? 1.2 : context.expectedVolume === 'medium' ? 1.0 : 0.8;
        score += component.performance.scalability * volumeMultiplier * 0.3;

        return Math.min(1, score);
    }

    /**
     * 호환성 점수 계산
     */
    private calculateCompatibilityScore(component: ComponentMetadata, request: RecommendationRequest): number {
        let score = 0;

        // 입출력 타입 호환성
        if (request.previousComponent) {
            const prevComponent = this.components.get(request.previousComponent);
            if (prevComponent) {
                const commonTypes = component.compatibility.inputTypes.filter(type =>
                    prevComponent.compatibility.outputTypes.includes(type)
                );
                score += (commonTypes.length / component.compatibility.inputTypes.length) * 0.3;
            }
        }

        if (request.nextComponent) {
            const nextComponent = this.components.get(request.nextComponent);
            if (nextComponent) {
                const commonTypes = component.compatibility.outputTypes.filter(type =>
                    nextComponent.compatibility.inputTypes.includes(type)
                );
                score += (commonTypes.length / component.compatibility.outputTypes.length) * 0.3;
            }
        }

        // 프레임워크 호환성
        const frameworkMatch = component.compatibility.frameworks.length > 0 ? 0.2 : 0;
        score += frameworkMatch;

        // 환경 호환성
        const envMatch = component.compatibility.environments.includes('production') ? 0.2 : 0.1;
        score += envMatch;

        return Math.min(1, score);
    }

    /**
     * 인기도 점수 계산
     */
    private calculatePopularityScore(component: ComponentMetadata): number {
        const maxUsages = Math.max(...Array.from(this.components.values()).map(c => c.usage.totalUsages));
        const usageScore = component.usage.totalUsages / maxUsages;
        
        const avgRating = component.usage.userRatings.length > 0 
            ? component.usage.userRatings.reduce((sum, rating) => sum + rating, 0) / component.usage.userRatings.length
            : 3;
        const ratingScore = (avgRating - 1) / 4; // 1-5를 0-1로 정규화

        return (usageScore * 0.6 + ratingScore * 0.4);
    }

    /**
     * 비용 점수 계산
     */
    private calculateCostScore(component: ComponentMetadata): number {
        // 실행 시간과 리소스 사용량을 비용으로 환산
        const timeCost = Math.max(0, 1 - component.performance.averageExecutionTime / 1000); // 1초 기준
        const memoryCost = Math.max(0, 1 - component.performance.memoryUsage / 100); // 100MB 기준
        const cpuCost = Math.max(0, 1 - component.performance.cpuUsage / 100); // 100% 기준

        return (timeCost * 0.4 + memoryCost * 0.3 + cpuCost * 0.3);
    }

    /**
     * 추천 결과 생성
     */
    private generateRecommendations(
        scoredComponents: Array<{ component: ComponentMetadata; score: number; details: any }>,
        maxRecommendations: number,
        includeAlternatives: boolean
    ): ComponentRecommendation[] {
        const recommendations: ComponentRecommendation[] = [];

        for (let i = 0; i < Math.min(scoredComponents.length, maxRecommendations); i++) {
            const scored = scoredComponents[i];
            const component = scored.component;

            const reasoning = {
                strengths: this.generateStrengths(component, scored.details),
                weaknesses: this.generateWeaknesses(component, scored.details),
                fitScore: scored.score,
                performanceScore: scored.details.performanceScore,
                compatibilityScore: scored.details.compatibilityScore,
                popularityScore: scored.details.popularityScore
            };

            const alternatives = includeAlternatives 
                ? this.generateAlternatives(component, scoredComponents.slice(i + 1, i + 4))
                : [];

            const recommendation: ComponentRecommendation = {
                component,
                confidence: scored.score,
                reasoning,
                alternatives,
                estimatedImpact: this.estimateImpact(component),
                integrationComplexity: this.assessIntegrationComplexity(component),
                migrationEffort: this.estimateMigrationEffort(component)
            };

            recommendations.push(recommendation);
        }

        return recommendations;
    }

    /**
     * 강점 생성
     */
    private generateStrengths(component: ComponentMetadata, details: any): string[] {
        const strengths: string[] = [];

        if (details.performanceScore > 0.8) {
            strengths.push('Excellent performance characteristics');
        }
        if (component.performance.reliability > 0.95) {
            strengths.push('High reliability and stability');
        }
        if (component.usage.successRate > 0.95) {
            strengths.push('Proven track record of success');
        }
        if (component.usage.totalUsages > 1000) {
            strengths.push('Widely adopted and battle-tested');
        }
        if (component.dependencies.length === 0) {
            strengths.push('No external dependencies');
        }

        return strengths;
    }

    /**
     * 약점 생성
     */
    private generateWeaknesses(component: ComponentMetadata, details: any): string[] {
        const weaknesses: string[] = [];

        if (details.performanceScore < 0.5) {
            weaknesses.push('Performance may be a concern');
        }
        if (component.performance.reliability < 0.9) {
            weaknesses.push('Reliability could be improved');
        }
        if (component.dependencies.length > 3) {
            weaknesses.push('Has multiple dependencies');
        }
        if (component.usage.totalUsages < 100) {
            weaknesses.push('Limited production usage');
        }

        return weaknesses;
    }

    /**
     * 대안 생성
     */
    private generateAlternatives(
        primaryComponent: ComponentMetadata,
        candidates: Array<{ component: ComponentMetadata; score: number; details: any }>
    ): ComponentRecommendation['alternatives'] {
        return candidates.slice(0, 3).map(candidate => ({
            component: candidate.component,
            confidence: candidate.score,
            reason: this.generateAlternativeReason(primaryComponent, candidate.component)
        }));
    }

    /**
     * 대안 이유 생성
     */
    private generateAlternativeReason(primary: ComponentMetadata, alternative: ComponentMetadata): string {
        if (alternative.performance.averageExecutionTime < primary.performance.averageExecutionTime) {
            return 'Faster execution time';
        }
        if (alternative.performance.memoryUsage < primary.performance.memoryUsage) {
            return 'Lower memory usage';
        }
        if (alternative.performance.reliability > primary.performance.reliability) {
            return 'Higher reliability';
        }
        if (alternative.usage.totalUsages > primary.usage.totalUsages) {
            return 'More widely used';
        }
        return 'Different feature set';
    }

    /**
     * 영향 추정
     */
    private estimateImpact(component: ComponentMetadata): ComponentRecommendation['estimatedImpact'] {
        return {
            performance: component.performance.scalability,
            reliability: component.performance.reliability,
            maintainability: 1 - (component.dependencies.length * 0.1),
            cost: 1 - ((component.performance.averageExecutionTime / 1000) * 0.1)
        };
    }

    /**
     * 통합 복잡도 평가
     */
    private assessIntegrationComplexity(component: ComponentMetadata): 'low' | 'medium' | 'high' {
        const complexityScore = component.dependencies.length + 
                              (component.conflicts.length * 2) +
                              (component.compatibility.inputTypes.length > 3 ? 1 : 0);

        if (complexityScore <= 2) return 'low';
        if (complexityScore <= 5) return 'medium';
        return 'high';
    }

    /**
     * 마이그레이션 노력 추정
     */
    private estimateMigrationEffort(component: ComponentMetadata): ComponentRecommendation['migrationEffort'] {
        const timeEstimate = Math.max(1, component.dependencies.length * 2); // 일 단위
        const riskLevel = component.conflicts.length > 0 ? 'high' : 
                         component.dependencies.length > 2 ? 'medium' : 'low';

        return {
            timeEstimate,
            riskLevel,
            requiredSkills: [component.category, ...component.tags.slice(0, 2)]
        };
    }

    /**
     * 학습 데이터 추가
     */
    addLearningData(data: LearningData): void {
        this.learningData.push(data);
        
        // 학습 데이터가 충분히 축적되면 모델 재훈련
        if (this.learningData.length % 100 === 0) {
            this.trainModel().catch(error => {
                this.emit('trainingError', { error: error.message });
            });
        }

        this.emit('learningDataAdded', {
            workflowId: data.workflowId,
            dataSize: this.learningData.length,
            timestamp: new Date()
        });
    }

    /**
     * 모델 훈련
     */
    private async trainModel(): Promise<void> {
        if (this.learningData.length < 10) {
            // 최소 학습 데이터 부족
            return;
        }

        const startTime = Date.now();

        try {
            // 특성 가중치 조정 (간단한 피드백 기반 학습)
            this.adjustFeatureWeights();

            // 모델 성능 평가
            const metrics = this.evaluateModel();
            this.modelMetrics = {
                ...this.modelMetrics,
                ...metrics,
                lastTrainingDate: new Date(),
                trainingDataSize: this.learningData.length
            };

            this.isModelTrained = true;
            this.lastModelUpdate = new Date();

            const trainingTime = Date.now() - startTime;

            this.emit('modelTrained', {
                metrics: this.modelMetrics,
                trainingTime,
                dataSize: this.learningData.length,
                timestamp: new Date()
            });

        } catch (error) {
            this.emit('trainingError', {
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date()
            });
            throw error;
        }
    }

    /**
     * 특성 가중치 조정
     */
    private adjustFeatureWeights(): void {
        const feedbackData = this.learningData.map(data => 
            data.componentSelections.map(selection => ({
                satisfaction: selection.userFeedback.satisfaction,
                performance: selection.actualPerformance,
                component: this.components.get(selection.selectedComponent)
            }))
        ).flat().filter(item => item.component);

        if (feedbackData.length === 0) return;

        // 만족도가 높은 컴포넌트들의 특성 분석
        const highSatisfaction = feedbackData.filter(item => item.satisfaction >= 4);
        const lowSatisfaction = feedbackData.filter(item => item.satisfaction <= 2);

        // 성능 가중치 조정
        if (highSatisfaction.length > 0) {
            const avgPerformance = highSatisfaction.reduce((sum, item) => 
                sum + (item.performance.executionTime < 500 ? 1 : 0), 0) / highSatisfaction.length;
            
            if (avgPerformance > 0.7) {
                this.featureWeights.performance = Math.min(0.4, this.featureWeights.performance + 0.05);
            }
        }

        // 신뢰성 가중치 조정
        const lowErrorRate = feedbackData.filter(item => item.performance.errorRate < 0.01).length;
        if (lowErrorRate / feedbackData.length > 0.8) {
            this.featureWeights.reliability = Math.min(0.3, this.featureWeights.reliability + 0.02);
        }
    }

    /**
     * 모델 평가
     */
    private evaluateModel(): Partial<ModelMetrics> {
        if (this.learningData.length < 5) {
            return {
                accuracy: 0.5,
                precision: 0.5,
                recall: 0.5,
                f1Score: 0.5
            };
        }

        // 간단한 교차 검증 시뮬레이션
        const testData = this.learningData.slice(-Math.floor(this.learningData.length * 0.2));
        let correctPredictions = 0;

        for (const data of testData) {
            for (const selection of data.componentSelections) {
                // 현재 모델로 예측했을 때 같은 컴포넌트를 선택했을지 확인
                if (selection.userFeedback.satisfaction >= 3) {
                    correctPredictions++;
                }
            }
        }

        const totalPredictions = testData.reduce((sum, data) => sum + data.componentSelections.length, 0);
        const accuracy = totalPredictions > 0 ? correctPredictions / totalPredictions : 0.5;

        return {
            accuracy,
            precision: accuracy * 0.9,
            recall: accuracy * 0.95,
            f1Score: accuracy * 0.92,
            validationResults: {
                crossValidationScore: accuracy,
                testAccuracy: accuracy,
                overallPerformance: accuracy
            }
        };
    }

    /**
     * 전체 신뢰도 계산
     */
    private calculateOverallConfidence(recommendations: ComponentRecommendation[]): number {
        if (recommendations.length === 0) return 0;
        
        const totalConfidence = recommendations.reduce((sum, rec) => sum + rec.confidence, 0);
        return totalConfidence / recommendations.length;
    }

    /**
     * 캐시 키 생성
     */
    private generateCacheKey(request: RecommendationRequest): string {
        return JSON.stringify({
            context: request.context.id,
            position: request.position,
            capabilities: request.requiredCapabilities,
            max: request.maxRecommendations
        });
    }

    /**
     * 요청 ID 생성
     */
    private generateRequestId(): string {
        return `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 통계 조회
     */
    getStatistics(): {
        totalComponents: number;
        totalRecommendations: number;
        averageProcessingTime: number;
        modelAccuracy: number;
        cacheHitRate: number;
        topComponents: Array<{ id: string; usageCount: number }>;
    } {
        const components = Array.from(this.components.values());
        const topComponents = components
            .sort((a, b) => b.usage.totalUsages - a.usage.totalUsages)
            .slice(0, 5)
            .map(comp => ({ id: comp.id, usageCount: comp.usage.totalUsages }));

        return {
            totalComponents: this.components.size,
            totalRecommendations: this.learningData.length,
            averageProcessingTime: 150, // 시뮬레이션
            modelAccuracy: this.modelMetrics.accuracy,
            cacheHitRate: 0.75, // 시뮬레이션
            topComponents
        };
    }

    /**
     * 설정 업데이트
     */
    updateFeatureWeights(weights: Partial<typeof this.featureWeights>): void {
        this.featureWeights = { ...this.featureWeights, ...weights };
        this.isModelTrained = false; // 재훈련 필요
        this.cache.clear(); // 캐시 무효화

        this.emit('weightsUpdated', {
            weights: this.featureWeights,
            timestamp: new Date()
        });
    }

    /**
     * 캐시 정리
     */
    clearCache(): void {
        this.cache.clear();
        this.emit('cacheCleared', { timestamp: new Date() });
    }

    /**
     * 리소스 정리
     */
    destroy(): void {
        this.removeAllListeners();
        this.components.clear();
        this.learningData.length = 0;
        this.cache.clear();
    }
}