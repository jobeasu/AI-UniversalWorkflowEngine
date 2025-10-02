/**
 * Timeout.ts
 * 시간 초과 관리 및 제어
 * 작업 시간 제한 및 리소스 보호
 */

export interface TimeoutConfig {
    /** 기본 설정 */
    name: string;
    enabled: boolean;
    
    /** 시간 제한 설정 */
    defaultTimeout: number; // 기본 타임아웃 (ms)
    maxTimeout: number; // 최대 타임아웃 (ms)
    minTimeout: number; // 최소 타임아웃 (ms)
    
    /** 동적 조정 */
    dynamicTimeout: boolean; // 동적 타임아웃 활성화
    adaptiveScaling: boolean; // 적응적 스케일링
    
    /** 성능 기반 조정 */
    performanceBasedTimeout: boolean;
    performanceWindow: number; // 성능 측정 윈도우 (ms)
    performanceThreshold: number; // 성능 임계값 (0-1)
    
    /** 계층별 타임아웃 */
    hierarchicalTimeout: boolean;
    parentTimeout?: number; // 상위 타임아웃
    cascadeTimeout: boolean; // 계단식 타임아웃
    
    /** 재시도 통합 */
    retryIntegration: boolean;
    retryTimeoutMultiplier: number; // 재시도 시 타임아웃 승수
    
    /** 알림 및 로깅 */
    enableWarnings: boolean;
    warningThreshold: number; // 경고 임계값 (0-1, 타임아웃 대비)
    enableMetrics: boolean;
    
    /** 취소 처리 */
    supportsCancellation: boolean;
    gracefulShutdown: boolean;
    gracefulShutdownTimeout: number; // 우아한 종료 타임아웃 (ms)
    
    /** 컨텍스트 기반 */
    contextualTimeout: boolean;
    contextTimeouts: { [context: string]: number };
}

export interface TimeoutMetrics {
    /** 기본 통계 */
    totalOperations: number;
    completedOperations: number;
    timedOutOperations: number;
    cancelledOperations: number;
    
    /** 시간 통계 */
    averageExecutionTime: number;
    maxExecutionTime: number;
    minExecutionTime: number;
    medianExecutionTime: number;
    
    /** 타임아웃 통계 */
    averageTimeout: number;
    timeoutSuccessRate: number; // 타임아웃 내 완료 비율
    timeoutAdjustments: number;
    
    /** 성능 통계 */
    throughput: number; // operations per second
    efficiency: number; // completed / total
    resourceUtilization: number;
    
    /** 시간 분포 */
    executionTimeDistribution: { [range: string]: number };
    timeoutDistribution: { [range: string]: number };
    
    /** 컨텍스트 통계 */
    contextMetrics: { [context: string]: ContextMetrics };
    
    /** 히스토리 */
    recentOperations: TimeoutOperation[];
    
    /** 시간 정보 */
    lastOperation?: number;
    lastTimeout?: number;
    lastAdjustment?: number;
}

export interface ContextMetrics {
    operationCount: number;
    averageTime: number;
    timeoutRate: number;
    adaptedTimeout: number;
}

export interface TimeoutOperation {
    id: string;
    startTime: number;
    endTime?: number;
    duration?: number;
    timeout: number;
    context?: string;
    status: 'completed' | 'timeout' | 'cancelled' | 'error';
    error?: Error;
    warningIssued: boolean;
}

export interface TimeoutEvent {
    type: 'OPERATION_STARTED' | 'OPERATION_COMPLETED' | 'TIMEOUT_WARNING' | 
          'TIMEOUT_OCCURRED' | 'TIMEOUT_ADJUSTED' | 'OPERATION_CANCELLED';
    timeoutManager: string;
    operationId: string;
    timestamp: number;
    data: any;
}

export interface TimeoutContext {
    operationId: string;
    operationName?: string;
    context?: string;
    priority: number;
    metadata: { [key: string]: any };
    parentOperationId?: string;
    startTime: number;
}

export class TimeoutManager {
    private config: TimeoutConfig;
    private activeOperations = new Map<string, TimeoutOperation>();
    private timeouts = new Map<string, NodeJS.Timeout>();
    private warnings = new Map<string, NodeJS.Timeout>();
    private metrics: TimeoutMetrics;
    private eventListeners: ((event: TimeoutEvent) => void)[] = [];
    private performanceHistory: PerformanceEntry[] = [];
    private contextAdaptations = new Map<string, number>();

    constructor(config: TimeoutConfig) {
        this.config = { ...this.getDefaultConfig(), ...config };
        this.metrics = this.initializeMetrics();
    }

    /**
     * 시간 제한을 가진 작업 실행
     */
    async executeWithTimeout<T>(
        operation: (signal?: AbortSignal) => Promise<T>,
        timeout?: number,
        context?: Partial<TimeoutContext>
    ): Promise<T> {
        if (!this.config.enabled) {
            return await operation();
        }

        const fullContext: TimeoutContext = {
            operationId: this.generateOperationId(),
            operationName: 'anonymous',
            priority: 0,
            metadata: {},
            startTime: Date.now(),
            ...context
        };

        const effectiveTimeout = this.calculateEffectiveTimeout(timeout, fullContext);
        const operation_record: TimeoutOperation = {
            id: fullContext.operationId,
            startTime: fullContext.startTime,
            timeout: effectiveTimeout,
            context: fullContext.context,
            status: 'completed',
            warningIssued: false
        };

        this.activeOperations.set(fullContext.operationId, operation_record);

        try {
            this.emitEvent({
                type: 'OPERATION_STARTED',
                timeoutManager: this.config.name,
                operationId: fullContext.operationId,
                timestamp: Date.now(),
                data: { timeout: effectiveTimeout, context: fullContext }
            });

            // 취소 지원을 위한 AbortController
            const abortController = this.config.supportsCancellation ? new AbortController() : undefined;
            
            // 타임아웃 설정
            this.setupTimeout(fullContext.operationId, effectiveTimeout, abortController);
            
            // 경고 타이머 설정
            if (this.config.enableWarnings) {
                this.setupWarningTimer(fullContext.operationId, effectiveTimeout);
            }

            // 작업 실행
            const result = await operation(abortController?.signal);
            
            operation_record.endTime = Date.now();
            operation_record.duration = operation_record.endTime - operation_record.startTime;
            operation_record.status = 'completed';
            
            this.recordCompletedOperation(operation_record, fullContext);
            
            return result;

        } catch (error) {
            operation_record.endTime = Date.now();
            operation_record.duration = operation_record.endTime - operation_record.startTime;
            operation_record.error = error as Error;
            
            if (error instanceof TimeoutError) {
                operation_record.status = 'timeout';
                this.recordTimeoutOperation(operation_record, fullContext);
            } else if (error instanceof AbortError) {
                operation_record.status = 'cancelled';
                this.recordCancelledOperation(operation_record, fullContext);
            } else {
                operation_record.status = 'error';
                this.recordErrorOperation(operation_record, fullContext);
            }
            
            throw error;

        } finally {
            this.cleanupOperation(fullContext.operationId);
        }
    }

    /**
     * 작업 취소
     */
    async cancelOperation(operationId: string, graceful: boolean = true): Promise<boolean> {
        const operation = this.activeOperations.get(operationId);
        if (!operation) {
            return false;
        }

        if (graceful && this.config.gracefulShutdown) {
            return await this.gracefulCancel(operationId);
        } else {
            return this.forceCancel(operationId);
        }
    }

    /**
     * 모든 활성 작업 취소
     */
    async cancelAllOperations(graceful: boolean = true): Promise<number> {
        const operationIds = Array.from(this.activeOperations.keys());
        let cancelledCount = 0;

        for (const operationId of operationIds) {
            if (await this.cancelOperation(operationId, graceful)) {
                cancelledCount++;
            }
        }

        return cancelledCount;
    }

    /**
     * 타임아웃 동적 조정
     */
    adjustTimeout(newTimeout: number, operationId?: string): boolean {
        if (newTimeout < this.config.minTimeout || newTimeout > this.config.maxTimeout) {
            return false;
        }

        if (operationId) {
            // 특정 작업의 타임아웃 조정
            const operation = this.activeOperations.get(operationId);
            if (!operation) {
                return false;
            }

            operation.timeout = newTimeout;
            this.resetTimeout(operationId, newTimeout);
            
        } else {
            // 기본 타임아웃 조정
            this.config.defaultTimeout = newTimeout;
        }

        this.emitEvent({
            type: 'TIMEOUT_ADJUSTED',
            timeoutManager: this.config.name,
            operationId: operationId || 'global',
            timestamp: Date.now(),
            data: { newTimeout, operationId }
        });

        return true;
    }

    /**
     * 컨텍스트별 타임아웃 설정
     */
    setContextTimeout(context: string, timeout: number): void {
        if (timeout >= this.config.minTimeout && timeout <= this.config.maxTimeout) {
            this.config.contextTimeouts[context] = timeout;
            this.contextAdaptations.set(context, timeout);
        }
    }

    /**
     * 현재 메트릭 조회
     */
    getMetrics(): TimeoutMetrics {
        this.updateMetrics();
        return { ...this.metrics };
    }

    /**
     * 활성 작업 조회
     */
    getActiveOperations(): TimeoutOperation[] {
        return Array.from(this.activeOperations.values());
    }

    /**
     * 설정 업데이트
     */
    updateConfig(newConfig: Partial<TimeoutConfig>): void {
        this.config = { ...this.config, ...newConfig };
    }

    /**
     * 이벤트 리스너 관리
     */
    addEventListener(listener: (event: TimeoutEvent) => void): void {
        this.eventListeners.push(listener);
    }

    removeEventListener(listener: (event: TimeoutEvent) => void): void {
        const index = this.eventListeners.indexOf(listener);
        if (index > -1) {
            this.eventListeners.splice(index, 1);
        }
    }

    /**
     * 타임아웃 매니저 리셋
     */
    reset(): void {
        // 모든 활성 작업 취소
        this.cancelAllOperations(false);
        
        // 모든 타이머 정리
        this.timeouts.forEach(timeout => clearTimeout(timeout));
        this.warnings.forEach(warning => clearTimeout(warning));
        
        this.activeOperations.clear();
        this.timeouts.clear();
        this.warnings.clear();
        this.metrics = this.initializeMetrics();
        this.performanceHistory = [];
        this.contextAdaptations.clear();
    }

    /**
     * 정리
     */
    dispose(): void {
        this.reset();
        this.eventListeners = [];
    }

    /**
     * 프라이빗 메소드들
     */

    private getDefaultConfig(): TimeoutConfig {
        return {
            name: 'default',
            enabled: true,
            defaultTimeout: 30000, // 30초
            maxTimeout: 300000, // 5분
            minTimeout: 1000, // 1초
            dynamicTimeout: true,
            adaptiveScaling: true,
            performanceBasedTimeout: true,
            performanceWindow: 60000, // 1분
            performanceThreshold: 0.8,
            hierarchicalTimeout: false,
            cascadeTimeout: false,
            retryIntegration: false,
            retryTimeoutMultiplier: 1.5,
            enableWarnings: true,
            warningThreshold: 0.8,
            enableMetrics: true,
            supportsCancellation: true,
            gracefulShutdown: true,
            gracefulShutdownTimeout: 5000, // 5초
            contextualTimeout: true,
            contextTimeouts: {}
        };
    }

    private initializeMetrics(): TimeoutMetrics {
        return {
            totalOperations: 0,
            completedOperations: 0,
            timedOutOperations: 0,
            cancelledOperations: 0,
            averageExecutionTime: 0,
            maxExecutionTime: 0,
            minExecutionTime: 0,
            medianExecutionTime: 0,
            averageTimeout: this.config.defaultTimeout,
            timeoutSuccessRate: 0,
            timeoutAdjustments: 0,
            throughput: 0,
            efficiency: 0,
            resourceUtilization: 0,
            executionTimeDistribution: {},
            timeoutDistribution: {},
            contextMetrics: {},
            recentOperations: []
        };
    }

    private generateOperationId(): string {
        return `timeout_op_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private calculateEffectiveTimeout(timeout: number | undefined, context: TimeoutContext): number {
        let effectiveTimeout = timeout || this.config.defaultTimeout;

        // 컨텍스트별 타임아웃 적용
        if (this.config.contextualTimeout && context.context) {
            const contextTimeout = this.config.contextTimeouts[context.context];
            if (contextTimeout) {
                effectiveTimeout = contextTimeout;
            }
        }

        // 적응적 조정 적용
        if (this.config.adaptiveScaling && context.context) {
            const adaptedTimeout = this.contextAdaptations.get(context.context);
            if (adaptedTimeout) {
                effectiveTimeout = adaptedTimeout;
            }
        }

        // 동적 타임아웃 조정
        if (this.config.dynamicTimeout) {
            effectiveTimeout = this.calculateDynamicTimeout(effectiveTimeout, context);
        }

        // 성능 기반 조정
        if (this.config.performanceBasedTimeout) {
            effectiveTimeout = this.calculatePerformanceBasedTimeout(effectiveTimeout, context);
        }

        // 계층적 타임아웃 적용
        if (this.config.hierarchicalTimeout && this.config.parentTimeout) {
            effectiveTimeout = Math.min(effectiveTimeout, this.config.parentTimeout);
        }

        // 범위 제한 적용
        return Math.max(this.config.minTimeout, Math.min(effectiveTimeout, this.config.maxTimeout));
    }

    private calculateDynamicTimeout(baseTimeout: number, context: TimeoutContext): number {
        // 현재 시스템 부하를 기반으로 조정
        const activeCount = this.activeOperations.size;
        const loadFactor = Math.min(activeCount / 10, 2); // 최대 2배까지
        
        return Math.floor(baseTimeout * (1 + loadFactor * 0.2));
    }

    private calculatePerformanceBasedTimeout(baseTimeout: number, context: TimeoutContext): number {
        if (this.performanceHistory.length === 0) {
            return baseTimeout;
        }

        const recentPerformance = this.getRecentPerformance();
        const averageTime = recentPerformance.averageTime;
        const successRate = recentPerformance.successRate;

        // 성공률이 낮으면 타임아웃 증가
        if (successRate < this.config.performanceThreshold) {
            return Math.floor(baseTimeout * 1.5);
        }

        // 평균 실행 시간의 2배 정도로 설정
        return Math.floor(Math.max(averageTime * 2, baseTimeout * 0.8));
    }

    private getRecentPerformance(): { averageTime: number; successRate: number } {
        const cutoff = Date.now() - this.config.performanceWindow;
        const recentEntries = this.performanceHistory.filter(entry => entry.timestamp >= cutoff);
        
        if (recentEntries.length === 0) {
            return { averageTime: this.config.defaultTimeout / 2, successRate: 1 };
        }

        const totalTime = recentEntries.reduce((sum, entry) => sum + entry.duration, 0);
        const successCount = recentEntries.filter(entry => entry.success).length;
        
        return {
            averageTime: totalTime / recentEntries.length,
            successRate: successCount / recentEntries.length
        };
    }

    private setupTimeout(operationId: string, timeout: number, abortController?: AbortController): void {
        const timeoutHandle = setTimeout(() => {
            const operation = this.activeOperations.get(operationId);
            if (operation) {
                operation.status = 'timeout';
                operation.endTime = Date.now();
                operation.duration = operation.endTime - operation.startTime;
                
                if (abortController) {
                    abortController.abort();
                }

                this.emitEvent({
                    type: 'TIMEOUT_OCCURRED',
                    timeoutManager: this.config.name,
                    operationId,
                    timestamp: Date.now(),
                    data: { timeout, duration: operation.duration }
                });
            }
        }, timeout);

        this.timeouts.set(operationId, timeoutHandle);
    }

    private setupWarningTimer(operationId: string, timeout: number): void {
        const warningTime = timeout * this.config.warningThreshold;
        
        const warningHandle = setTimeout(() => {
            const operation = this.activeOperations.get(operationId);
            if (operation) {
                operation.warningIssued = true;
                
                this.emitEvent({
                    type: 'TIMEOUT_WARNING',
                    timeoutManager: this.config.name,
                    operationId,
                    timestamp: Date.now(),
                    data: { 
                        warningTime,
                        remainingTime: timeout - warningTime,
                        threshold: this.config.warningThreshold
                    }
                });
            }
        }, warningTime);

        this.warnings.set(operationId, warningHandle);
    }

    private resetTimeout(operationId: string, newTimeout: number): void {
        // 기존 타임아웃 정리
        const existingTimeout = this.timeouts.get(operationId);
        if (existingTimeout) {
            clearTimeout(existingTimeout);
        }

        const existingWarning = this.warnings.get(operationId);
        if (existingWarning) {
            clearTimeout(existingWarning);
        }

        // 새 타임아웃 설정
        this.setupTimeout(operationId, newTimeout);
        
        if (this.config.enableWarnings) {
            this.setupWarningTimer(operationId, newTimeout);
        }
    }

    private async gracefulCancel(operationId: string): Promise<boolean> {
        const operation = this.activeOperations.get(operationId);
        if (!operation) {
            return false;
        }

        // 우아한 종료 시간 설정
        const gracefulTimeout = setTimeout(() => {
            this.forceCancel(operationId);
        }, this.config.gracefulShutdownTimeout);

        try {
            // 취소 신호 발송 (실제 구현에서는 적절한 취소 메커니즘 필요)
            this.emitEvent({
                type: 'OPERATION_CANCELLED',
                timeoutManager: this.config.name,
                operationId,
                timestamp: Date.now(),
                data: { graceful: true, timeout: this.config.gracefulShutdownTimeout }
            });

            return true;

        } finally {
            clearTimeout(gracefulTimeout);
        }
    }

    private forceCancel(operationId: string): boolean {
        const operation = this.activeOperations.get(operationId);
        if (!operation) {
            return false;
        }

        operation.status = 'cancelled';
        operation.endTime = Date.now();
        operation.duration = operation.endTime - operation.startTime;

        this.emitEvent({
            type: 'OPERATION_CANCELLED',
            timeoutManager: this.config.name,
            operationId,
            timestamp: Date.now(),
            data: { graceful: false, forced: true }
        });

        this.cleanupOperation(operationId);
        return true;
    }

    private recordCompletedOperation(operation: TimeoutOperation, context: TimeoutContext): void {
        this.metrics.totalOperations++;
        this.metrics.completedOperations++;
        
        if (operation.duration) {
            this.addPerformanceEntry(operation.duration, true);
            this.updateExecutionTimeStats(operation.duration);
            this.updateContextMetrics(context, operation.duration, false);
        }

        this.addOperationToHistory(operation);
        
        this.emitEvent({
            type: 'OPERATION_COMPLETED',
            timeoutManager: this.config.name,
            operationId: operation.id,
            timestamp: Date.now(),
            data: { 
                duration: operation.duration,
                timeout: operation.timeout,
                efficiency: operation.duration ? operation.duration / operation.timeout : 1
            }
        });
    }

    private recordTimeoutOperation(operation: TimeoutOperation, context: TimeoutContext): void {
        this.metrics.totalOperations++;
        this.metrics.timedOutOperations++;
        this.metrics.lastTimeout = Date.now();
        
        if (operation.duration) {
            this.addPerformanceEntry(operation.duration, false);
            this.updateContextMetrics(context, operation.duration, true);
            
            // 적응적 타임아웃 조정
            if (this.config.adaptiveScaling && context.context) {
                this.adaptContextTimeout(context.context, operation.timeout);
            }
        }

        this.addOperationToHistory(operation);
    }

    private recordCancelledOperation(operation: TimeoutOperation, context: TimeoutContext): void {
        this.metrics.totalOperations++;
        this.metrics.cancelledOperations++;
        
        if (operation.duration) {
            this.updateContextMetrics(context, operation.duration, false);
        }

        this.addOperationToHistory(operation);
    }

    private recordErrorOperation(operation: TimeoutOperation, context: TimeoutContext): void {
        this.metrics.totalOperations++;
        
        if (operation.duration) {
            this.updateContextMetrics(context, operation.duration, false);
        }

        this.addOperationToHistory(operation);
    }

    private adaptContextTimeout(context: string, currentTimeout: number): void {
        const newTimeout = Math.min(currentTimeout * 1.2, this.config.maxTimeout);
        this.contextAdaptations.set(context, newTimeout);
        
        this.emitEvent({
            type: 'TIMEOUT_ADJUSTED',
            timeoutManager: this.config.name,
            operationId: `context_${context}`,
            timestamp: Date.now(),
            data: { context, previousTimeout: currentTimeout, newTimeout, reason: 'adaptive' }
        });
    }

    private addPerformanceEntry(duration: number, success: boolean): void {
        this.performanceHistory.push({
            timestamp: Date.now(),
            duration,
            success
        });

        // 히스토리 크기 제한
        if (this.performanceHistory.length > 1000) {
            this.performanceHistory = this.performanceHistory.slice(-1000);
        }
    }

    private updateExecutionTimeStats(duration: number): void {
        if (this.metrics.minExecutionTime === 0 || duration < this.metrics.minExecutionTime) {
            this.metrics.minExecutionTime = duration;
        }
        
        if (duration > this.metrics.maxExecutionTime) {
            this.metrics.maxExecutionTime = duration;
        }
        
        // 평균 실행 시간 업데이트
        const totalCompleted = this.metrics.completedOperations;
        const currentAvg = this.metrics.averageExecutionTime;
        this.metrics.averageExecutionTime = 
            (currentAvg * (totalCompleted - 1) + duration) / totalCompleted;
    }

    private updateContextMetrics(context: TimeoutContext, duration: number, timeout: boolean): void {
        if (!context.context) return;

        const contextKey = context.context;
        let contextMetric = this.metrics.contextMetrics[contextKey];
        
        if (!contextMetric) {
            contextMetric = {
                operationCount: 0,
                averageTime: 0,
                timeoutRate: 0,
                adaptedTimeout: this.config.defaultTimeout
            };
            this.metrics.contextMetrics[contextKey] = contextMetric;
        }

        contextMetric.operationCount++;
        
        // 평균 시간 업데이트
        const prevAvg = contextMetric.averageTime;
        const count = contextMetric.operationCount;
        contextMetric.averageTime = (prevAvg * (count - 1) + duration) / count;
        
        // 타임아웃 비율 업데이트
        const timeoutCount = timeout ? 1 : 0;
        const prevTimeoutRate = contextMetric.timeoutRate;
        contextMetric.timeoutRate = (prevTimeoutRate * (count - 1) + timeoutCount) / count;
        
        // 적응된 타임아웃 업데이트
        const adapted = this.contextAdaptations.get(contextKey);
        if (adapted) {
            contextMetric.adaptedTimeout = adapted;
        }
    }

    private addOperationToHistory(operation: TimeoutOperation): void {
        this.metrics.recentOperations.push(operation);
        
        // 히스토리 크기 제한 (최근 100개)
        if (this.metrics.recentOperations.length > 100) {
            this.metrics.recentOperations = this.metrics.recentOperations.slice(-100);
        }
    }

    private updateMetrics(): void {
        const totalOps = this.metrics.totalOperations;
        
        if (totalOps > 0) {
            this.metrics.efficiency = this.metrics.completedOperations / totalOps;
            this.metrics.timeoutSuccessRate = 1 - (this.metrics.timedOutOperations / totalOps);
        }

        // 처리량 계산 (최근 1분간)
        const oneMinuteAgo = Date.now() - 60000;
        const recentOps = this.metrics.recentOperations.filter(op => 
            op.startTime >= oneMinuteAgo
        );
        this.metrics.throughput = recentOps.length / 60;

        // 실행 시간 분포 계산
        this.updateExecutionTimeDistribution();
        
        // 타임아웃 분포 계산
        this.updateTimeoutDistribution();
        
        // 중간값 계산
        this.updateMedianExecutionTime();
    }

    private updateExecutionTimeDistribution(): void {
        const distribution: { [range: string]: number } = {};
        const ranges = [
            { min: 0, max: 1000, label: '0-1s' },
            { min: 1000, max: 5000, label: '1-5s' },
            { min: 5000, max: 10000, label: '5-10s' },
            { min: 10000, max: 30000, label: '10-30s' },
            { min: 30000, max: 60000, label: '30s-1m' },
            { min: 60000, max: Infinity, label: '1m+' }
        ];

        this.metrics.recentOperations.forEach(op => {
            if (op.duration) {
                const range = ranges.find(r => op.duration! >= r.min && op.duration! < r.max);
                if (range) {
                    distribution[range.label] = (distribution[range.label] || 0) + 1;
                }
            }
        });

        this.metrics.executionTimeDistribution = distribution;
    }

    private updateTimeoutDistribution(): void {
        const distribution: { [range: string]: number } = {};
        const ranges = [
            { min: 0, max: 5000, label: '0-5s' },
            { min: 5000, max: 15000, label: '5-15s' },
            { min: 15000, max: 30000, label: '15-30s' },
            { min: 30000, max: 60000, label: '30s-1m' },
            { min: 60000, max: 300000, label: '1-5m' },
            { min: 300000, max: Infinity, label: '5m+' }
        ];

        this.metrics.recentOperations.forEach(op => {
            const range = ranges.find(r => op.timeout >= r.min && op.timeout < r.max);
            if (range) {
                distribution[range.label] = (distribution[range.label] || 0) + 1;
            }
        });

        this.metrics.timeoutDistribution = distribution;
    }

    private updateMedianExecutionTime(): void {
        const durations = this.metrics.recentOperations
            .map(op => op.duration)
            .filter(d => d !== undefined) as number[];

        if (durations.length > 0) {
            durations.sort((a, b) => a - b);
            const mid = Math.floor(durations.length / 2);
            
            this.metrics.medianExecutionTime = durations.length % 2 === 0
                ? (durations[mid - 1] + durations[mid]) / 2
                : durations[mid];
        }
    }

    private cleanupOperation(operationId: string): void {
        // 타이머들 정리
        const timeout = this.timeouts.get(operationId);
        if (timeout) {
            clearTimeout(timeout);
            this.timeouts.delete(operationId);
        }

        const warning = this.warnings.get(operationId);
        if (warning) {
            clearTimeout(warning);
            this.warnings.delete(operationId);
        }

        // 작업 기록 제거 (메트릭에는 이미 기록됨)
        this.activeOperations.delete(operationId);
    }

    private emitEvent(event: TimeoutEvent): void {
        this.eventListeners.forEach(listener => {
            try {
                listener(event);
            } catch (error) {
                console.error('타임아웃 이벤트 리스너 오류:', error);
            }
        });
    }
}

/**
 * 성능 엔트리 인터페이스
 */
interface PerformanceEntry {
    timestamp: number;
    duration: number;
    success: boolean;
}

/**
 * 글로벌 타임아웃 매니저
 */
export class GlobalTimeoutManager {
    private managers = new Map<string, TimeoutManager>();
    private globalConfig: Partial<TimeoutConfig> = {};

    constructor(globalConfig: Partial<TimeoutConfig> = {}) {
        this.globalConfig = globalConfig;
    }

    /**
     * 타임아웃 매니저 생성/조회
     */
    getManager(name: string, config?: Partial<TimeoutConfig>): TimeoutManager {
        if (!this.managers.has(name)) {
            const fullConfig = {
                ...this.globalConfig,
                ...config,
                name
            } as TimeoutConfig;
            
            const manager = new TimeoutManager(fullConfig);
            this.managers.set(name, manager);
        }

        return this.managers.get(name)!;
    }

    /**
     * 모든 매니저 조회
     */
    getAllManagers(): Map<string, TimeoutManager> {
        return new Map(this.managers);
    }

    /**
     * 매니저 제거
     */
    removeManager(name: string): boolean {
        const manager = this.managers.get(name);
        if (manager) {
            manager.dispose();
            return this.managers.delete(name);
        }
        return false;
    }

    /**
     * 전체 메트릭 조회
     */
    getAllMetrics(): { [name: string]: TimeoutMetrics } {
        const metrics: { [name: string]: TimeoutMetrics } = {};
        
        this.managers.forEach((manager, name) => {
            metrics[name] = manager.getMetrics();
        });

        return metrics;
    }

    /**
     * 전체 활성 작업 수
     */
    getTotalActiveOperations(): number {
        let total = 0;
        this.managers.forEach(manager => {
            total += manager.getActiveOperations().length;
        });
        return total;
    }

    /**
     * 모든 매니저 리셋
     */
    resetAll(): void {
        this.managers.forEach(manager => {
            manager.reset();
        });
    }

    /**
     * 정리
     */
    dispose(): void {
        this.managers.forEach(manager => {
            manager.dispose();
        });
        this.managers.clear();
    }
}

/**
 * 타임아웃 예외 클래스들
 */
export class TimeoutError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'TimeoutError';
    }
}

export class AbortError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'AbortError';
    }
}

/**
 * 타임아웃 데코레이터
 */
export function TimeoutDecorator(
    timeout: number,
    managerName: string = 'default'
) {
    return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
        const originalMethod = descriptor.value;
        const globalManager = new GlobalTimeoutManager();
        
        descriptor.value = async function (...args: any[]) {
            const manager = globalManager.getManager(managerName);
            
            return await manager.executeWithTimeout(() =>
                originalMethod.apply(this, args),
                timeout,
                { operationName: propertyKey }
            );
        };
        
        return descriptor;
    };
}