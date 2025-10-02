/**
 * Scaling.ts
 * 자동 스케일링 시스템
 * 부하에 따른 워크플로우 인스턴스 및 리소스 자동 조정
 */

export type ScalingMetric = 
    | 'cpu_usage' 
    | 'memory_usage' 
    | 'queue_length' 
    | 'response_time' 
    | 'throughput' 
    | 'error_rate' 
    | 'active_connections' 
    | 'pending_tasks'
    | 'disk_usage'
    | 'network_io';

export type ScalingDirection = 'up' | 'down';
export type ScalingStrategy = 'reactive' | 'predictive' | 'scheduled' | 'hybrid';
export type ScalingPolicy = 'aggressive' | 'moderate' | 'conservative' | 'custom';

export interface ScalingRule {
    /** 규칙 정보 */
    id: string;
    name: string;
    description?: string;
    enabled: boolean;
    priority: number; // 높을수록 우선
    
    /** 메트릭 조건 */
    metric: ScalingMetric;
    threshold: number;
    comparison: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq';
    duration: number; // 조건 지속 시간 (밀리초)
    
    /** 스케일링 액션 */
    direction: ScalingDirection;
    scalingAmount: number; // 스케일링 단위 (개수 또는 퍼센트)
    scalingType: 'absolute' | 'relative'; // 절대값 또는 상대값
    
    /** 제한 사항 */
    minInstances: number;
    maxInstances: number;
    cooldownPeriod: number; // 쿨다운 시간 (밀리초)
    
    /** 시간 제한 */
    timeConstraints?: {
        startTime?: string; // HH:mm
        endTime?: string; // HH:mm
        daysOfWeek?: number[]; // 0-6 (일-토)
        timezone?: string;
    };
    
    /** 메타데이터 */
    createdAt: number;
    updatedAt: number;
    tags: string[];
}

export interface ScalingTarget {
    /** 대상 정보 */
    id: string;
    name: string;
    type: 'workflow' | 'service' | 'queue_consumer' | 'worker_pool';
    
    /** 현재 상태 */
    currentInstances: number;
    desiredInstances: number;
    minInstances: number;
    maxInstances: number;
    
    /** 인스턴스 관리 */
    instances: Array<{
        id: string;
        status: 'starting' | 'running' | 'stopping' | 'stopped' | 'failed';
        startTime: number;
        lastHealthCheck: number;
        metrics: { [metric: string]: number };
    }>;
    
    /** 스케일링 정책 */
    scalingPolicy: ScalingPolicy;
    scalingRules: string[]; // 적용되는 스케일링 규칙 ID들
    
    /** 설정 */
    startupTime: number; // 인스턴스 시작 시간 (밀리초)
    shutdownTime: number; // 인스턴스 종료 시간 (밀리초)
    healthCheckInterval: number;
    
    /** 통계 */
    scalingHistory: ScalingEvent[];
    totalScalingEvents: number;
    
    /** 메타데이터 */
    createdAt: number;
    updatedAt: number;
    metadata: { [key: string]: any };
}

export interface ScalingEvent {
    /** 이벤트 정보 */
    id: string;
    targetId: string;
    
    /** 스케일링 정보 */
    direction: ScalingDirection;
    fromInstances: number;
    toInstances: number;
    reason: string;
    triggeredBy: string; // 규칙 ID 또는 사용자 ID
    
    /** 실행 정보 */
    status: 'pending' | 'in_progress' | 'completed' | 'failed' | 'cancelled';
    startTime: number;
    endTime?: number;
    duration?: number;
    
    /** 메트릭 상황 */
    triggerMetrics: { [metric: string]: number };
    
    /** 오류 정보 */
    errorMessage?: string;
    
    /** 메타데이터 */
    metadata: { [key: string]: any };
}

export interface ScalingMetrics {
    /** 메트릭 정보 */
    targetId: string;
    timestamp: number;
    
    /** 시스템 메트릭 */
    cpu_usage: number; // 0-100
    memory_usage: number; // 0-100
    disk_usage: number; // 0-100
    
    /** 네트워크 메트릭 */
    network_io: number; // 바이트/초
    active_connections: number;
    
    /** 워크플로우 메트릭 */
    queue_length: number;
    pending_tasks: number;
    throughput: number; // 요청/초
    response_time: number; // 밀리초
    error_rate: number; // 0-100
    
    /** 사용자 정의 메트릭 */
    customMetrics: { [name: string]: number };
}

export interface PredictiveModel {
    /** 모델 정보 */
    id: string;
    name: string;
    targetId: string;
    metric: ScalingMetric;
    
    /** 모델 설정 */
    modelType: 'linear_regression' | 'time_series' | 'neural_network' | 'ensemble';
    trainingPeriod: number; // 훈련 기간 (밀리초)
    predictionHorizon: number; // 예측 범위 (밀리초)
    
    /** 모델 상태 */
    trained: boolean;
    accuracy: number; // 0-100
    lastTraining: number;
    
    /** 예측 결과 */
    lastPrediction?: {
        timestamp: number;
        predictedValue: number;
        confidence: number; // 0-100
        timeHorizon: number;
    };
    
    /** 훈련 데이터 */
    trainingData: Array<{
        timestamp: number;
        value: number;
        features?: { [key: string]: number };
    }>;
    
    /** 메타데이터 */
    createdAt: number;
    updatedAt: number;
}

export class AutoScaler {
    private scalingRules = new Map<string, ScalingRule>();
    private scalingTargets = new Map<string, ScalingTarget>();
    private scalingEvents = new Map<string, ScalingEvent>();
    private predictiveModels = new Map<string, PredictiveModel>();
    
    private metricsHistory = new Map<string, ScalingMetrics[]>();
    private activeScalingOperations = new Map<string, Promise<void>>();
    
    private metricsCollectionTimer?: NodeJS.Timer;
    private evaluationTimer?: NodeJS.Timer;
    private modelTrainingTimer?: NodeJS.Timer;

    constructor(
        private config: {
            metricsCollectionInterval: number;
            evaluationInterval: number;
            maxMetricsHistorySize: number;
            modelTrainingInterval: number;
            defaultCooldownPeriod: number;
            logLevel: 'debug' | 'info' | 'warn' | 'error';
        }
    ) {
        this.startBackgroundTasks();
    }

    /**
     * 스케일링 규칙 관리
     */
    async addScalingRule(rule: Omit<ScalingRule, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
        const ruleId = this.generateRuleId();
        
        const scalingRule: ScalingRule = {
            id: ruleId,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ...rule
        };
        
        // 규칙 검증
        if (!this.validateRule(scalingRule)) {
            throw new ScalingError('Invalid scaling rule');
        }
        
        this.scalingRules.set(ruleId, scalingRule);
        
        this.log('info', `스케일링 규칙 추가됨: ${scalingRule.name} (${ruleId})`);
        
        return ruleId;
    }

    async updateScalingRule(ruleId: string, updates: Partial<ScalingRule>): Promise<boolean> {
        const rule = this.scalingRules.get(ruleId);
        if (!rule) {
            return false;
        }
        
        const updatedRule = { ...rule, ...updates, updatedAt: Date.now() };
        
        if (!this.validateRule(updatedRule)) {
            throw new ScalingError('Invalid scaling rule update');
        }
        
        this.scalingRules.set(ruleId, updatedRule);
        
        this.log('info', `스케일링 규칙 업데이트됨: ${updatedRule.name}`);
        
        return true;
    }

    async deleteScalingRule(ruleId: string): Promise<boolean> {
        const rule = this.scalingRules.get(ruleId);
        if (!rule) {
            return false;
        }
        
        // 타겟들에서 이 규칙 제거
        for (const target of this.scalingTargets.values()) {
            target.scalingRules = target.scalingRules.filter(id => id !== ruleId);
        }
        
        this.scalingRules.delete(ruleId);
        
        this.log('info', `스케일링 규칙 삭제됨: ${rule.name}`);
        
        return true;
    }

    getScalingRule(ruleId: string): ScalingRule | null {
        return this.scalingRules.get(ruleId) || null;
    }

    listScalingRules(filter?: {
        enabled?: boolean;
        metric?: ScalingMetric;
        direction?: ScalingDirection;
        tags?: string[];
    }): ScalingRule[] {
        let rules = Array.from(this.scalingRules.values());
        
        if (filter) {
            if (filter.enabled !== undefined) {
                rules = rules.filter(r => r.enabled === filter.enabled);
            }
            
            if (filter.metric) {
                rules = rules.filter(r => r.metric === filter.metric);
            }
            
            if (filter.direction) {
                rules = rules.filter(r => r.direction === filter.direction);
            }
            
            if (filter.tags) {
                rules = rules.filter(r => 
                    filter.tags!.some(tag => r.tags.includes(tag))
                );
            }
        }
        
        return rules.sort((a, b) => b.priority - a.priority);
    }

    /**
     * 스케일링 대상 관리
     */
    async registerScalingTarget(target: Omit<ScalingTarget, 'id' | 'createdAt' | 'updatedAt' | 'instances' | 'scalingHistory' | 'totalScalingEvents'>): Promise<string> {
        const targetId = this.generateTargetId();
        
        const scalingTarget: ScalingTarget = {
            id: targetId,
            instances: [],
            scalingHistory: [],
            totalScalingEvents: 0,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ...target
        };
        
        this.scalingTargets.set(targetId, scalingTarget);
        this.metricsHistory.set(targetId, []);
        
        this.log('info', `스케일링 대상 등록됨: ${scalingTarget.name} (${targetId})`);
        
        return targetId;
    }

    async unregisterScalingTarget(targetId: string): Promise<boolean> {
        const target = this.scalingTargets.get(targetId);
        if (!target) {
            return false;
        }
        
        // 실행 중인 스케일링 작업 취소
        const activeOperation = this.activeScalingOperations.get(targetId);
        if (activeOperation) {
            this.log('warn', `스케일링 대상 등록 해제 중 활성 작업 취소: ${targetId}`);
        }
        
        this.scalingTargets.delete(targetId);
        this.metricsHistory.delete(targetId);
        this.activeScalingOperations.delete(targetId);
        
        this.log('info', `스케일링 대상 등록 해제됨: ${target.name}`);
        
        return true;
    }

    getScalingTarget(targetId: string): ScalingTarget | null {
        return this.scalingTargets.get(targetId) || null;
    }

    listScalingTargets(filter?: {
        type?: ScalingTarget['type'];
        policy?: ScalingPolicy;
    }): ScalingTarget[] {
        let targets = Array.from(this.scalingTargets.values());
        
        if (filter) {
            if (filter.type) {
                targets = targets.filter(t => t.type === filter.type);
            }
            
            if (filter.policy) {
                targets = targets.filter(t => t.scalingPolicy === filter.policy);
            }
        }
        
        return targets.sort((a, b) => a.name.localeCompare(b.name));
    }

    /**
     * 메트릭 수집 및 관리
     */
    async recordMetrics(targetId: string, metrics: Omit<ScalingMetrics, 'targetId' | 'timestamp'>): Promise<void> {
        const target = this.scalingTargets.get(targetId);
        if (!target) {
            throw new ScalingError(`Scaling target not found: ${targetId}`);
        }
        
        const scalingMetrics: ScalingMetrics = {
            targetId,
            timestamp: Date.now(),
            ...metrics
        };
        
        const history = this.metricsHistory.get(targetId)!;
        history.push(scalingMetrics);
        
        // 히스토리 크기 제한
        if (history.length > this.config.maxMetricsHistorySize) {
            history.splice(0, history.length - this.config.maxMetricsHistorySize);
        }
        
        // 예측 모델 훈련 데이터 업데이트
        this.updatePredictiveModels(targetId, scalingMetrics);
    }

    getMetrics(targetId: string, timeRange?: { from: number; to: number }): ScalingMetrics[] {
        const history = this.metricsHistory.get(targetId) || [];
        
        if (!timeRange) {
            return [...history];
        }
        
        return history.filter(m => 
            m.timestamp >= timeRange.from && 
            m.timestamp <= timeRange.to
        );
    }

    /**
     * 수동 스케일링
     */
    async scaleTarget(targetId: string, desiredInstances: number, reason: string = 'Manual scaling'): Promise<string> {
        const target = this.scalingTargets.get(targetId);
        if (!target) {
            throw new ScalingError(`Scaling target not found: ${targetId}`);
        }
        
        // 제한 확인
        if (desiredInstances < target.minInstances || desiredInstances > target.maxInstances) {
            throw new ScalingError(`Desired instances (${desiredInstances}) out of range [${target.minInstances}, ${target.maxInstances}]`);
        }
        
        if (desiredInstances === target.currentInstances) {
            this.log('info', `스케일링 불필요: ${target.name} (이미 ${desiredInstances}개)`);
            return '';
        }
        
        const direction: ScalingDirection = desiredInstances > target.currentInstances ? 'up' : 'down';
        
        return await this.executeScaling(target, desiredInstances, direction, reason, 'manual');
    }

    /**
     * 자동 스케일링 평가
     */
    private async evaluateScalingRules(): Promise<void> {
        for (const target of this.scalingTargets.values()) {
            try {
                await this.evaluateTargetScaling(target);
            } catch (error) {
                this.log('error', `스케일링 평가 오류: ${target.name} - ${error.message}`);
            }
        }
    }

    private async evaluateTargetScaling(target: ScalingTarget): Promise<void> {
        // 활성 스케일링 작업 확인
        if (this.activeScalingOperations.has(target.id)) {
            return;
        }
        
        // 최근 메트릭 가져오기
        const recentMetrics = this.getRecentMetrics(target.id);
        if (!recentMetrics) {
            return;
        }
        
        // 적용 가능한 규칙들 평가
        const applicableRules = this.getApplicableRules(target);
        
        for (const rule of applicableRules) {
            if (!rule.enabled) {
                continue;
            }
            
            // 쿨다운 기간 확인
            if (!this.isCooldownExpired(target, rule)) {
                continue;
            }
            
            // 시간 제약 확인
            if (!this.isWithinTimeConstraints(rule)) {
                continue;
            }
            
            // 메트릭 조건 평가
            const shouldScale = await this.evaluateMetricCondition(rule, target, recentMetrics);
            
            if (shouldScale) {
                const newInstanceCount = this.calculateNewInstanceCount(target, rule);
                
                if (newInstanceCount !== target.currentInstances) {
                    await this.executeScaling(
                        target,
                        newInstanceCount,
                        rule.direction,
                        `Rule triggered: ${rule.name}`,
                        rule.id
                    );
                    break; // 하나의 규칙만 적용
                }
            }
        }
    }

    private async executeScaling(
        target: ScalingTarget,
        newInstanceCount: number,
        direction: ScalingDirection,
        reason: string,
        triggeredBy: string
    ): Promise<string> {
        const eventId = this.generateEventId();
        const currentMetrics = this.getCurrentMetrics(target.id);
        
        const scalingEvent: ScalingEvent = {
            id: eventId,
            targetId: target.id,
            direction,
            fromInstances: target.currentInstances,
            toInstances: newInstanceCount,
            reason,
            triggeredBy,
            status: 'pending',
            startTime: Date.now(),
            triggerMetrics: currentMetrics || {},
            metadata: {}
        };
        
        this.scalingEvents.set(eventId, scalingEvent);
        target.scalingHistory.push(scalingEvent);
        target.totalScalingEvents++;
        
        this.log('info', `스케일링 시작: ${target.name} ${target.currentInstances} -> ${newInstanceCount} (${reason})`);
        
        // 비동기 스케일링 실행
        const scalingPromise = this.performScaling(target, newInstanceCount, scalingEvent);
        this.activeScalingOperations.set(target.id, scalingPromise);
        
        // 완료 후 정리
        scalingPromise.finally(() => {
            this.activeScalingOperations.delete(target.id);
        });
        
        return eventId;
    }

    private async performScaling(target: ScalingTarget, newInstanceCount: number, event: ScalingEvent): Promise<void> {
        try {
            event.status = 'in_progress';
            
            if (newInstanceCount > target.currentInstances) {
                // Scale Up
                await this.scaleUp(target, newInstanceCount - target.currentInstances);
            } else {
                // Scale Down
                await this.scaleDown(target, target.currentInstances - newInstanceCount);
            }
            
            target.currentInstances = newInstanceCount;
            target.desiredInstances = newInstanceCount;
            target.updatedAt = Date.now();
            
            event.status = 'completed';
            event.endTime = Date.now();
            event.duration = event.endTime - event.startTime;
            
            this.log('info', `스케일링 완료: ${target.name} (${event.duration}ms)`);
            
        } catch (error) {
            event.status = 'failed';
            event.endTime = Date.now();
            event.errorMessage = error.message;
            
            this.log('error', `스케일링 실패: ${target.name} - ${error.message}`);
            
            throw error;
        }
    }

    private async scaleUp(target: ScalingTarget, count: number): Promise<void> {
        const promises: Promise<void>[] = [];
        
        for (let i = 0; i < count; i++) {
            promises.push(this.startNewInstance(target));
        }
        
        await Promise.all(promises);
    }

    private async scaleDown(target: ScalingTarget, count: number): Promise<void> {
        // 가장 최근에 시작된 인스턴스들부터 종료
        const instancesToStop = target.instances
            .filter(i => i.status === 'running')
            .sort((a, b) => b.startTime - a.startTime)
            .slice(0, count);
        
        const promises = instancesToStop.map(instance => 
            this.stopInstance(target, instance.id)
        );
        
        await Promise.all(promises);
    }

    private async startNewInstance(target: ScalingTarget): Promise<void> {
        const instanceId = this.generateInstanceId();
        
        const instance = {
            id: instanceId,
            status: 'starting' as const,
            startTime: Date.now(),
            lastHealthCheck: Date.now(),
            metrics: {}
        };
        
        target.instances.push(instance);
        
        try {
            // 실제 구현에서는 인스턴스 시작 로직
            await this.actuallyStartInstance(target, instanceId);
            
            instance.status = 'running';
            
            this.log('debug', `인스턴스 시작됨: ${instanceId} (${target.name})`);
            
        } catch (error) {
            instance.status = 'failed';
            this.log('error', `인스턴스 시작 실패: ${instanceId} - ${error.message}`);
            throw error;
        }
    }

    private async stopInstance(target: ScalingTarget, instanceId: string): Promise<void> {
        const instance = target.instances.find(i => i.id === instanceId);
        if (!instance) {
            return;
        }
        
        instance.status = 'stopping';
        
        try {
            // 실제 구현에서는 인스턴스 중지 로직
            await this.actuallyStopInstance(target, instanceId);
            
            instance.status = 'stopped';
            
            // 인스턴스 목록에서 제거
            target.instances = target.instances.filter(i => i.id !== instanceId);
            
            this.log('debug', `인스턴스 중지됨: ${instanceId} (${target.name})`);
            
        } catch (error) {
            instance.status = 'failed';
            this.log('error', `인스턴스 중지 실패: ${instanceId} - ${error.message}`);
            throw error;
        }
    }

    /**
     * 예측 모델 관리
     */
    async createPredictiveModel(model: Omit<PredictiveModel, 'id' | 'createdAt' | 'updatedAt' | 'trained' | 'accuracy' | 'lastTraining' | 'trainingData'>): Promise<string> {
        const modelId = this.generateModelId();
        
        const predictiveModel: PredictiveModel = {
            id: modelId,
            trained: false,
            accuracy: 0,
            lastTraining: 0,
            trainingData: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ...model
        };
        
        this.predictiveModels.set(modelId, predictiveModel);
        
        this.log('info', `예측 모델 생성됨: ${predictiveModel.name} (${modelId})`);
        
        return modelId;
    }

    private async trainPredictiveModels(): Promise<void> {
        for (const model of this.predictiveModels.values()) {
            try {
                await this.trainModel(model);
            } catch (error) {
                this.log('error', `모델 훈련 오류: ${model.name} - ${error.message}`);
            }
        }
    }

    private async trainModel(model: PredictiveModel): Promise<void> {
        const now = Date.now();
        
        // 훈련 주기 확인
        if (now - model.lastTraining < this.config.modelTrainingInterval) {
            return;
        }
        
        // 훈련 데이터 수집
        const metrics = this.getMetrics(model.targetId, {
            from: now - model.trainingPeriod,
            to: now
        });
        
        if (metrics.length < 10) { // 최소 훈련 데이터 요구량
            return;
        }
        
        // 훈련 데이터 준비
        model.trainingData = metrics.map(m => ({
            timestamp: m.timestamp,
            value: this.getMetricValue(m, model.metric),
            features: this.extractFeatures(m)
        }));
        
        // 실제 구현에서는 머신러닝 모델 훈련
        model.trained = true;
        model.accuracy = this.calculateModelAccuracy(model);
        model.lastTraining = now;
        model.updatedAt = now;
        
        this.log('debug', `모델 훈련 완료: ${model.name} (정확도: ${model.accuracy.toFixed(2)}%)`);
    }

    /**
     * 통계 및 모니터링
     */
    getScalingStatistics(targetId?: string): any {
        if (targetId) {
            const target = this.scalingTargets.get(targetId);
            if (!target) {
                return null;
            }
            
            const events = target.scalingHistory;
            const recentEvents = events.filter(e => 
                Date.now() - e.startTime < 24 * 60 * 60 * 1000
            );
            
            return {
                targetName: target.name,
                currentInstances: target.currentInstances,
                totalScalingEvents: target.totalScalingEvents,
                recentScalingEvents: recentEvents.length,
                averageScalingDuration: this.calculateAverageScalingDuration(events),
                scalingSuccessRate: this.calculateScalingSuccessRate(events)
            };
        } else {
            // 전체 통계
            const allTargets = Array.from(this.scalingTargets.values());
            const totalEvents = Array.from(this.scalingEvents.values());
            
            return {
                totalTargets: allTargets.length,
                totalScalingEvents: totalEvents.length,
                activeScalingOperations: this.activeScalingOperations.size,
                totalInstances: allTargets.reduce((sum, t) => sum + t.currentInstances, 0),
                averageScalingDuration: this.calculateAverageScalingDuration(totalEvents),
                scalingSuccessRate: this.calculateScalingSuccessRate(totalEvents)
            };
        }
    }

    /**
     * 정리
     */
    dispose(): void {
        if (this.metricsCollectionTimer) {
            clearInterval(this.metricsCollectionTimer);
        }
        
        if (this.evaluationTimer) {
            clearInterval(this.evaluationTimer);
        }
        
        if (this.modelTrainingTimer) {
            clearInterval(this.modelTrainingTimer);
        }
        
        // 활성 스케일링 작업 취소
        for (const operation of this.activeScalingOperations.values()) {
            // Promise를 취소할 수는 없지만 로깅
            this.log('warn', '활성 스케일링 작업이 dispose 시점에 실행 중입니다');
        }
        
        this.scalingRules.clear();
        this.scalingTargets.clear();
        this.scalingEvents.clear();
        this.predictiveModels.clear();
        this.metricsHistory.clear();
        this.activeScalingOperations.clear();
    }

    /**
     * 프라이빗 메소드들
     */

    private startBackgroundTasks(): void {
        // 메트릭 수집 (실제 구현에서는 외부 시스템에서 수집)
        this.metricsCollectionTimer = setInterval(() => {
            this.collectMetrics();
        }, this.config.metricsCollectionInterval);
        
        // 스케일링 규칙 평가
        this.evaluationTimer = setInterval(() => {
            this.evaluateScalingRules();
        }, this.config.evaluationInterval);
        
        // 예측 모델 훈련
        this.modelTrainingTimer = setInterval(() => {
            this.trainPredictiveModels();
        }, this.config.modelTrainingInterval);
    }

    private validateRule(rule: ScalingRule): boolean {
        // 기본 검증
        if (rule.threshold < 0 || rule.duration <= 0) {
            return false;
        }
        
        if (rule.minInstances < 0 || rule.maxInstances < rule.minInstances) {
            return false;
        }
        
        if (rule.cooldownPeriod < 0) {
            return false;
        }
        
        return true;
    }

    private getApplicableRules(target: ScalingTarget): ScalingRule[] {
        return target.scalingRules
            .map(ruleId => this.scalingRules.get(ruleId))
            .filter((rule): rule is ScalingRule => rule !== undefined)
            .sort((a, b) => b.priority - a.priority);
    }

    private isCooldownExpired(target: ScalingTarget, rule: ScalingRule): boolean {
        if (target.scalingHistory.length === 0) {
            return true;
        }
        
        const lastEvent = target.scalingHistory[target.scalingHistory.length - 1];
        const timeSinceLastScaling = Date.now() - lastEvent.startTime;
        
        return timeSinceLastScaling >= (rule.cooldownPeriod || this.config.defaultCooldownPeriod);
    }

    private isWithinTimeConstraints(rule: ScalingRule): boolean {
        if (!rule.timeConstraints) {
            return true;
        }
        
        const now = new Date();
        const currentHour = now.getHours();
        const currentMinute = now.getMinutes();
        const currentDay = now.getDay();
        
        // 요일 확인
        if (rule.timeConstraints.daysOfWeek && 
            !rule.timeConstraints.daysOfWeek.includes(currentDay)) {
            return false;
        }
        
        // 시간 범위 확인
        if (rule.timeConstraints.startTime && rule.timeConstraints.endTime) {
            const [startHour, startMinute] = rule.timeConstraints.startTime.split(':').map(Number);
            const [endHour, endMinute] = rule.timeConstraints.endTime.split(':').map(Number);
            
            const currentTime = currentHour * 60 + currentMinute;
            const startTime = startHour * 60 + startMinute;
            const endTime = endHour * 60 + endMinute;
            
            if (startTime <= endTime) {
                return currentTime >= startTime && currentTime <= endTime;
            } else {
                // 자정을 넘나드는 경우
                return currentTime >= startTime || currentTime <= endTime;
            }
        }
        
        return true;
    }

    private async evaluateMetricCondition(rule: ScalingRule, target: ScalingTarget, metrics: ScalingMetrics[]): Promise<boolean> {
        if (metrics.length === 0) {
            return false;
        }
        
        // 지속 시간 동안의 메트릭 평가
        const now = Date.now();
        const relevantMetrics = metrics.filter(m => 
            now - m.timestamp <= rule.duration
        );
        
        if (relevantMetrics.length === 0) {
            return false;
        }
        
        // 메트릭 값 추출 및 평균 계산
        const values = relevantMetrics.map(m => this.getMetricValue(m, rule.metric));
        const averageValue = values.reduce((sum, val) => sum + val, 0) / values.length;
        
        // 조건 평가
        return this.compareMetricValue(averageValue, rule.comparison, rule.threshold);
    }

    private calculateNewInstanceCount(target: ScalingTarget, rule: ScalingRule): number {
        let newCount: number;
        
        if (rule.scalingType === 'absolute') {
            if (rule.direction === 'up') {
                newCount = target.currentInstances + rule.scalingAmount;
            } else {
                newCount = target.currentInstances - rule.scalingAmount;
            }
        } else {
            // relative scaling
            const scalingFactor = rule.direction === 'up' ? 
                1 + (rule.scalingAmount / 100) : 
                1 - (rule.scalingAmount / 100);
            
            newCount = Math.round(target.currentInstances * scalingFactor);
        }
        
        // 제한 적용
        return Math.max(rule.minInstances, Math.min(rule.maxInstances, newCount));
    }

    private getRecentMetrics(targetId: string): ScalingMetrics[] {
        const history = this.metricsHistory.get(targetId) || [];
        const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
        
        return history.filter(m => m.timestamp > fiveMinutesAgo);
    }

    private getCurrentMetrics(targetId: string): { [metric: string]: number } | null {
        const history = this.metricsHistory.get(targetId) || [];
        if (history.length === 0) {
            return null;
        }
        
        const latest = history[history.length - 1];
        return {
            cpu_usage: latest.cpu_usage,
            memory_usage: latest.memory_usage,
            queue_length: latest.queue_length,
            response_time: latest.response_time,
            throughput: latest.throughput,
            error_rate: latest.error_rate,
            active_connections: latest.active_connections,
            pending_tasks: latest.pending_tasks,
            disk_usage: latest.disk_usage,
            network_io: latest.network_io
        };
    }

    private getMetricValue(metrics: ScalingMetrics, metric: ScalingMetric): number {
        switch (metric) {
            case 'cpu_usage': return metrics.cpu_usage;
            case 'memory_usage': return metrics.memory_usage;
            case 'queue_length': return metrics.queue_length;
            case 'response_time': return metrics.response_time;
            case 'throughput': return metrics.throughput;
            case 'error_rate': return metrics.error_rate;
            case 'active_connections': return metrics.active_connections;
            case 'pending_tasks': return metrics.pending_tasks;
            case 'disk_usage': return metrics.disk_usage;
            case 'network_io': return metrics.network_io;
            default: return 0;
        }
    }

    private compareMetricValue(value: number, comparison: ScalingRule['comparison'], threshold: number): boolean {
        switch (comparison) {
            case 'gt': return value > threshold;
            case 'gte': return value >= threshold;
            case 'lt': return value < threshold;
            case 'lte': return value <= threshold;
            case 'eq': return value === threshold;
            case 'neq': return value !== threshold;
            default: return false;
        }
    }

    private updatePredictiveModels(targetId: string, metrics: ScalingMetrics): void {
        for (const model of this.predictiveModels.values()) {
            if (model.targetId === targetId) {
                const value = this.getMetricValue(metrics, model.metric);
                model.trainingData.push({
                    timestamp: metrics.timestamp,
                    value,
                    features: this.extractFeatures(metrics)
                });
            }
        }
    }

    private extractFeatures(metrics: ScalingMetrics): { [key: string]: number } {
        return {
            cpu_usage: metrics.cpu_usage,
            memory_usage: metrics.memory_usage,
            queue_length: metrics.queue_length,
            hour_of_day: new Date(metrics.timestamp).getHours(),
            day_of_week: new Date(metrics.timestamp).getDay()
        };
    }

    private calculateModelAccuracy(model: PredictiveModel): number {
        // 실제 구현에서는 실제 정확도 계산
        return Math.random() * 20 + 80; // 80-100% 범위의 임의 정확도
    }

    private calculateAverageScalingDuration(events: ScalingEvent[]): number {
        const completedEvents = events.filter(e => e.status === 'completed' && e.duration);
        if (completedEvents.length === 0) {
            return 0;
        }
        
        const totalDuration = completedEvents.reduce((sum, e) => sum + (e.duration || 0), 0);
        return totalDuration / completedEvents.length;
    }

    private calculateScalingSuccessRate(events: ScalingEvent[]): number {
        if (events.length === 0) {
            return 100;
        }
        
        const successfulEvents = events.filter(e => e.status === 'completed').length;
        return (successfulEvents / events.length) * 100;
    }

    private async collectMetrics(): Promise<void> {
        // 실제 구현에서는 시스템 메트릭 수집
        for (const target of this.scalingTargets.values()) {
            const mockMetrics = {
                cpu_usage: Math.random() * 100,
                memory_usage: Math.random() * 100,
                disk_usage: Math.random() * 100,
                network_io: Math.random() * 1000000,
                active_connections: Math.floor(Math.random() * 100),
                queue_length: Math.floor(Math.random() * 50),
                pending_tasks: Math.floor(Math.random() * 20),
                throughput: Math.random() * 1000,
                response_time: Math.random() * 500,
                error_rate: Math.random() * 5,
                customMetrics: {}
            };
            
            await this.recordMetrics(target.id, mockMetrics);
        }
    }

    // 실제 인스턴스 관리 메소드들 (스텁)
    private async actuallyStartInstance(target: ScalingTarget, instanceId: string): Promise<void> {
        // 실제 구현에서는 컨테이너, VM, 프로세스 등 시작
        await new Promise(resolve => setTimeout(resolve, target.startupTime));
        this.log('debug', `실제 인스턴스 시작: ${instanceId} (${target.name})`);
    }

    private async actuallyStopInstance(target: ScalingTarget, instanceId: string): Promise<void> {
        // 실제 구현에서는 컨테이너, VM, 프로세스 등 중지
        await new Promise(resolve => setTimeout(resolve, target.shutdownTime));
        this.log('debug', `실제 인스턴스 중지: ${instanceId} (${target.name})`);
    }

    // 유틸리티 메소드들
    private generateRuleId(): string {
        return `rule_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateTargetId(): string {
        return `target_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateEventId(): string {
        return `event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateInstanceId(): string {
        return `instance_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateModelId(): string {
        return `model_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private log(level: 'debug' | 'info' | 'warn' | 'error', message: string): void {
        if (this.shouldLog(level)) {
            console.log(`[${level.toUpperCase()}] ${new Date().toISOString()} - ${message}`);
        }
    }

    private shouldLog(level: 'debug' | 'info' | 'warn' | 'error'): boolean {
        const levels = { debug: 0, info: 1, warn: 2, error: 3 };
        return levels[level] >= levels[this.config.logLevel];
    }
}

/**
 * 스케일링 예외 클래스
 */
export class ScalingError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ScalingError';
    }
}