/**
 * Bulkhead.ts
 * 벌크헤드 격리 패턴 구현
 * 리소스 격리 및 장애 전파 방지
 */

export interface BulkheadConfig {
    /** 기본 설정 */
    name: string;
    maxConcurrentCalls: number; // 최대 동시 호출 수
    maxWaitDuration: number; // 최대 대기 시간 (ms)
    
    /** 큐 설정 */
    queueCapacity: number; // 대기 큐 용량
    fairQueue: boolean; // 공정 큐잉 사용
    priorityQueue: boolean; // 우선순위 큐 사용
    
    /** 시간 제한 */
    callTimeout: number; // 개별 호출 타임아웃 (ms)
    keepAliveTime: number; // 유휴 스레드 유지 시간 (ms)
    
    /** 동적 크기 조정 */
    dynamicSizing: boolean;
    minSize: number; // 최소 크기
    maxSize: number; // 최대 크기
    resizeInterval: number; // 크기 조정 간격 (ms)
    
    /** 감시 및 알림 */
    enableMetrics: boolean;
    alertThreshold: number; // 사용률 알림 임계값 (0-1)
    
    /** 복구 전략 */
    fallbackEnabled: boolean;
    fallbackFunction?: () => Promise<any>;
    
    /** 자동 스케일링 */
    autoScaling: boolean;
    scaleUpThreshold: number; // 확장 임계값 (0-1)
    scaleDownThreshold: number; // 축소 임계값 (0-1)
}

export interface BulkheadMetrics {
    /** 크기 정보 */
    currentSize: number;
    maxSize: number;
    availablePermits: number;
    
    /** 호출 통계 */
    totalCalls: number;
    successfulCalls: number;
    failedCalls: number;
    rejectedCalls: number;
    timeoutCalls: number;
    
    /** 대기 통계 */
    currentlyWaiting: number;
    maxWaitingTime: number;
    averageWaitingTime: number;
    queueSize: number;
    queueCapacity: number;
    
    /** 성능 통계 */
    averageExecutionTime: number;
    maxExecutionTime: number;
    minExecutionTime: number;
    throughput: number; // calls per second
    
    /** 리소스 사용률 */
    utilizationRate: number; // 0-1
    rejectionRate: number; // 0-1
    
    /** 시간 정보 */
    lastCallTime?: number;
    lastSuccessTime?: number;
    lastFailureTime?: number;
    lastRejectionTime?: number;
    
    /** 크기 조정 히스토리 */
    resizeHistory: ResizeEvent[];
}

export interface ResizeEvent {
    timestamp: number;
    previousSize: number;
    newSize: number;
    reason: 'manual' | 'auto_scale_up' | 'auto_scale_down' | 'load_based' | 'time_based';
    trigger: string;
}

export interface CallContext {
    id: string;
    priority: number;
    timeout: number;
    timestamp: number;
    retries: number;
    metadata: { [key: string]: any };
}

export interface QueuedCall {
    context: CallContext;
    operation: () => Promise<any>;
    resolve: (value: any) => void;
    reject: (error: Error) => void;
    enqueuedAt: number;
}

export interface BulkheadEvent {
    type: 'CALL_ACQUIRED' | 'CALL_RELEASED' | 'CALL_REJECTED' | 'CALL_TIMEOUT' | 
          'QUEUE_FULL' | 'RESIZE' | 'THRESHOLD_EXCEEDED';
    bulkhead: string;
    timestamp: number;
    data: any;
}

export class Bulkhead {
    private config: BulkheadConfig;
    private currentCalls = 0;
    private waitingCalls: QueuedCall[] = [];
    private metrics: BulkheadMetrics;
    private eventListeners: ((event: BulkheadEvent) => void)[] = [];
    private resizeTimer?: NodeJS.Timeout;
    private metricsTimer?: NodeJS.Timeout;
    private callHistory: { timestamp: number; duration: number; success: boolean }[] = [];

    constructor(config: BulkheadConfig) {
        this.config = { ...this.getDefaultConfig(), ...config };
        this.metrics = this.initializeMetrics();
        
        if (this.config.dynamicSizing) {
            this.startResizeMonitoring();
        }
        
        if (this.config.enableMetrics) {
            this.startMetricsCollection();
        }
    }

    /**
     * 보호된 호출 실행
     */
    async executeCall<T>(
        operation: () => Promise<T>,
        context?: Partial<CallContext>
    ): Promise<T> {
        const callContext: CallContext = {
            id: this.generateCallId(),
            priority: 0,
            timeout: this.config.callTimeout,
            timestamp: Date.now(),
            retries: 0,
            metadata: {},
            ...context
        };

        // 즉시 실행 가능한지 확인
        if (this.tryAcquirePermit()) {
            return await this.executeImmediately(operation, callContext);
        }

        // 대기 큐에 추가
        if (this.config.maxWaitDuration > 0 && this.waitingCalls.length < this.config.queueCapacity) {
            return await this.enqueueCall(operation, callContext);
        }

        // 거부
        this.recordRejection(callContext);
        throw new BulkheadRejectedException(`벌크헤드 용량 초과: ${this.config.name}`);
    }

    /**
     * 강제 호출 (용량 무시)
     */
    async forceExecuteCall<T>(
        operation: () => Promise<T>,
        context?: Partial<CallContext>
    ): Promise<T> {
        const callContext: CallContext = {
            id: this.generateCallId(),
            priority: Number.MAX_SAFE_INTEGER,
            timeout: this.config.callTimeout,
            timestamp: Date.now(),
            retries: 0,
            metadata: { forced: true },
            ...context
        };

        return await this.executeWithoutPermit(operation, callContext);
    }

    /**
     * 현재 상태 조회
     */
    getMetrics(): BulkheadMetrics {
        this.updateMetrics();
        return { ...this.metrics };
    }

    /**
     * 벌크헤드 크기 조정
     */
    resize(newSize: number, reason: ResizeEvent['reason'] = 'manual'): boolean {
        if (newSize < this.config.minSize || newSize > this.config.maxSize) {
            return false;
        }

        const previousSize = this.config.maxConcurrentCalls;
        this.config.maxConcurrentCalls = newSize;
        
        this.recordResize(previousSize, newSize, reason);
        
        // 크기 증가 시 대기 중인 호출 처리
        if (newSize > previousSize) {
            this.processWaitingCalls();
        }

        return true;
    }

    /**
     * 설정 업데이트
     */
    updateConfig(newConfig: Partial<BulkheadConfig>): void {
        this.config = { ...this.config, ...newConfig };
        
        // 동적 크기 조정 설정 변경 시 타이머 재설정
        if (this.config.dynamicSizing && !this.resizeTimer) {
            this.startResizeMonitoring();
        } else if (!this.config.dynamicSizing && this.resizeTimer) {
            clearInterval(this.resizeTimer);
            this.resizeTimer = undefined;
        }
    }

    /**
     * 이벤트 리스너 관리
     */
    addEventListener(listener: (event: BulkheadEvent) => void): void {
        this.eventListeners.push(listener);
    }

    removeEventListener(listener: (event: BulkheadEvent) => void): void {
        const index = this.eventListeners.indexOf(listener);
        if (index > -1) {
            this.eventListeners.splice(index, 1);
        }
    }

    /**
     * 벌크헤드 리셋
     */
    reset(): void {
        // 대기 중인 호출들 모두 거부
        this.waitingCalls.forEach(queuedCall => {
            queuedCall.reject(new BulkheadRejectedException('벌크헤드 리셋'));
        });
        
        this.waitingCalls = [];
        this.currentCalls = 0;
        this.metrics = this.initializeMetrics();
        this.callHistory = [];
    }

    /**
     * 정리
     */
    dispose(): void {
        this.reset();
        
        if (this.resizeTimer) {
            clearInterval(this.resizeTimer);
        }
        
        if (this.metricsTimer) {
            clearInterval(this.metricsTimer);
        }
        
        this.eventListeners = [];
    }

    /**
     * 프라이빗 메소드들
     */

    private getDefaultConfig(): BulkheadConfig {
        return {
            name: 'default',
            maxConcurrentCalls: 10,
            maxWaitDuration: 30000, // 30초
            queueCapacity: 50,
            fairQueue: true,
            priorityQueue: false,
            callTimeout: 60000, // 1분
            keepAliveTime: 60000, // 1분
            dynamicSizing: false,
            minSize: 1,
            maxSize: 100,
            resizeInterval: 30000, // 30초
            enableMetrics: true,
            alertThreshold: 0.8,
            fallbackEnabled: false,
            autoScaling: false,
            scaleUpThreshold: 0.8,
            scaleDownThreshold: 0.2
        };
    }

    private initializeMetrics(): BulkheadMetrics {
        return {
            currentSize: this.config.maxConcurrentCalls,
            maxSize: this.config.maxSize,
            availablePermits: this.config.maxConcurrentCalls,
            totalCalls: 0,
            successfulCalls: 0,
            failedCalls: 0,
            rejectedCalls: 0,
            timeoutCalls: 0,
            currentlyWaiting: 0,
            maxWaitingTime: 0,
            averageWaitingTime: 0,
            queueSize: 0,
            queueCapacity: this.config.queueCapacity,
            averageExecutionTime: 0,
            maxExecutionTime: 0,
            minExecutionTime: 0,
            throughput: 0,
            utilizationRate: 0,
            rejectionRate: 0,
            resizeHistory: []
        };
    }

    private tryAcquirePermit(): boolean {
        if (this.currentCalls < this.config.maxConcurrentCalls) {
            this.currentCalls++;
            return true;
        }
        return false;
    }

    private releasePermit(): void {
        this.currentCalls = Math.max(0, this.currentCalls - 1);
        this.processWaitingCalls();
    }

    private async executeImmediately<T>(
        operation: () => Promise<T>,
        context: CallContext
    ): Promise<T> {
        this.recordCallAcquired(context);
        
        try {
            const startTime = Date.now();
            const result = await Promise.race([
                operation(),
                this.createTimeoutPromise(context.timeout)
            ]);
            
            const duration = Date.now() - startTime;
            this.recordCallSuccess(context, duration);
            
            return result;
            
        } catch (error) {
            const duration = Date.now() - context.timestamp;
            
            if (error instanceof BulkheadTimeoutException) {
                this.recordCallTimeout(context, duration);
            } else {
                this.recordCallFailure(context, duration, error as Error);
            }
            
            throw error;
            
        } finally {
            this.releasePermit();
        }
    }

    private async executeWithoutPermit<T>(
        operation: () => Promise<T>,
        context: CallContext
    ): Promise<T> {
        this.recordCallAcquired(context);
        
        try {
            const startTime = Date.now();
            const result = await Promise.race([
                operation(),
                this.createTimeoutPromise(context.timeout)
            ]);
            
            const duration = Date.now() - startTime;
            this.recordCallSuccess(context, duration);
            
            return result;
            
        } catch (error) {
            const duration = Date.now() - context.timestamp;
            
            if (error instanceof BulkheadTimeoutException) {
                this.recordCallTimeout(context, duration);
            } else {
                this.recordCallFailure(context, duration, error as Error);
            }
            
            throw error;
        }
    }

    private async enqueueCall<T>(
        operation: () => Promise<T>,
        context: CallContext
    ): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            const queuedCall: QueuedCall = {
                context,
                operation,
                resolve,
                reject,
                enqueuedAt: Date.now()
            };

            // 우선순위 큐 또는 일반 큐에 추가
            if (this.config.priorityQueue) {
                this.insertByPriority(queuedCall);
            } else {
                this.waitingCalls.push(queuedCall);
            }

            // 대기 시간 제한
            if (this.config.maxWaitDuration > 0) {
                setTimeout(() => {
                    const index = this.waitingCalls.indexOf(queuedCall);
                    if (index > -1) {
                        this.waitingCalls.splice(index, 1);
                        this.recordCallTimeout(context, Date.now() - context.timestamp);
                        reject(new BulkheadTimeoutException(`대기 시간 초과: ${this.config.name}`));
                    }
                }, this.config.maxWaitDuration);
            }
        });
    }

    private insertByPriority(queuedCall: QueuedCall): void {
        let insertIndex = this.waitingCalls.length;
        
        for (let i = 0; i < this.waitingCalls.length; i++) {
            if (queuedCall.context.priority > this.waitingCalls[i].context.priority) {
                insertIndex = i;
                break;
            }
        }
        
        this.waitingCalls.splice(insertIndex, 0, queuedCall);
    }

    private processWaitingCalls(): void {
        while (this.waitingCalls.length > 0 && this.tryAcquirePermit()) {
            const queuedCall = this.waitingCalls.shift()!;
            const waitingTime = Date.now() - queuedCall.enqueuedAt;
            
            // 대기 시간 통계 업데이트
            this.updateWaitingTimeStats(waitingTime);
            
            // 비동기 실행
            this.executeQueuedCall(queuedCall);
        }
    }

    private async executeQueuedCall(queuedCall: QueuedCall): Promise<void> {
        try {
            const result = await this.executeImmediately(
                queuedCall.operation,
                queuedCall.context
            );
            queuedCall.resolve(result);
        } catch (error) {
            queuedCall.reject(error as Error);
        }
    }

    private createTimeoutPromise<T>(timeout: number): Promise<T> {
        return new Promise((_, reject) => {
            setTimeout(() => {
                reject(new BulkheadTimeoutException(`호출 시간 초과: ${timeout}ms`));
            }, timeout);
        });
    }

    private generateCallId(): string {
        return `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private recordCallAcquired(context: CallContext): void {
        this.emitEvent({
            type: 'CALL_ACQUIRED',
            bulkhead: this.config.name,
            timestamp: Date.now(),
            data: { callId: context.id, priority: context.priority }
        });
    }

    private recordCallSuccess(context: CallContext, duration: number): void {
        this.metrics.totalCalls++;
        this.metrics.successfulCalls++;
        this.metrics.lastCallTime = Date.now();
        this.metrics.lastSuccessTime = Date.now();
        
        this.addToCallHistory(duration, true);
        this.updateExecutionTimeStats(duration);
        
        this.emitEvent({
            type: 'CALL_RELEASED',
            bulkhead: this.config.name,
            timestamp: Date.now(),
            data: { callId: context.id, duration, success: true }
        });
    }

    private recordCallFailure(context: CallContext, duration: number, error: Error): void {
        this.metrics.totalCalls++;
        this.metrics.failedCalls++;
        this.metrics.lastCallTime = Date.now();
        this.metrics.lastFailureTime = Date.now();
        
        this.addToCallHistory(duration, false);
        this.updateExecutionTimeStats(duration);
        
        this.emitEvent({
            type: 'CALL_RELEASED',
            bulkhead: this.config.name,
            timestamp: Date.now(),
            data: { callId: context.id, duration, success: false, error: error.message }
        });
    }

    private recordCallTimeout(context: CallContext, duration: number): void {
        this.metrics.totalCalls++;
        this.metrics.timeoutCalls++;
        this.metrics.lastCallTime = Date.now();
        
        this.addToCallHistory(duration, false);
        
        this.emitEvent({
            type: 'CALL_TIMEOUT',
            bulkhead: this.config.name,
            timestamp: Date.now(),
            data: { callId: context.id, duration }
        });
    }

    private recordRejection(context: CallContext): void {
        this.metrics.rejectedCalls++;
        this.metrics.lastRejectionTime = Date.now();
        
        this.emitEvent({
            type: 'CALL_REJECTED',
            bulkhead: this.config.name,
            timestamp: Date.now(),
            data: { callId: context.id, reason: 'capacity_exceeded' }
        });
    }

    private recordResize(previousSize: number, newSize: number, reason: ResizeEvent['reason']): void {
        const resizeEvent: ResizeEvent = {
            timestamp: Date.now(),
            previousSize,
            newSize,
            reason,
            trigger: 'manual'
        };

        this.metrics.resizeHistory.push(resizeEvent);
        
        // 히스토리 크기 제한
        if (this.metrics.resizeHistory.length > 100) {
            this.metrics.resizeHistory = this.metrics.resizeHistory.slice(-100);
        }

        this.emitEvent({
            type: 'RESIZE',
            bulkhead: this.config.name,
            timestamp: Date.now(),
            data: resizeEvent
        });
    }

    private addToCallHistory(duration: number, success: boolean): void {
        this.callHistory.push({
            timestamp: Date.now(),
            duration,
            success
        });

        // 히스토리 크기 제한 (최근 1000개)
        if (this.callHistory.length > 1000) {
            this.callHistory = this.callHistory.slice(-1000);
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
        const totalSuccessful = this.metrics.successfulCalls;
        const currentAvg = this.metrics.averageExecutionTime;
        this.metrics.averageExecutionTime = 
            (currentAvg * (totalSuccessful - 1) + duration) / totalSuccessful;
    }

    private updateWaitingTimeStats(waitingTime: number): void {
        if (waitingTime > this.metrics.maxWaitingTime) {
            this.metrics.maxWaitingTime = waitingTime;
        }
        
        // 평균 대기 시간 업데이트 (간단한 방식)
        const currentAvg = this.metrics.averageWaitingTime;
        this.metrics.averageWaitingTime = (currentAvg + waitingTime) / 2;
    }

    private updateMetrics(): void {
        this.metrics.currentSize = this.config.maxConcurrentCalls;
        this.metrics.availablePermits = this.config.maxConcurrentCalls - this.currentCalls;
        this.metrics.currentlyWaiting = this.waitingCalls.length;
        this.metrics.queueSize = this.waitingCalls.length;
        this.metrics.utilizationRate = this.currentCalls / this.config.maxConcurrentCalls;
        
        const totalCalls = this.metrics.totalCalls;
        this.metrics.rejectionRate = totalCalls > 0 
            ? this.metrics.rejectedCalls / totalCalls 
            : 0;
        
        // 처리량 계산 (최근 1분간)
        const oneMinuteAgo = Date.now() - 60000;
        const recentCalls = this.callHistory.filter(call => call.timestamp >= oneMinuteAgo);
        this.metrics.throughput = recentCalls.length / 60; // calls per second
        
        // 알림 임계값 확인
        if (this.metrics.utilizationRate >= this.config.alertThreshold) {
            this.emitEvent({
                type: 'THRESHOLD_EXCEEDED',
                bulkhead: this.config.name,
                timestamp: Date.now(),
                data: { 
                    utilizationRate: this.metrics.utilizationRate,
                    threshold: this.config.alertThreshold
                }
            });
        }
    }

    private startResizeMonitoring(): void {
        if (this.resizeTimer) {
            clearInterval(this.resizeTimer);
        }

        this.resizeTimer = setInterval(() => {
            this.evaluateResizing();
        }, this.config.resizeInterval);
    }

    private evaluateResizing(): void {
        if (!this.config.autoScaling) {
            return;
        }

        const utilizationRate = this.currentCalls / this.config.maxConcurrentCalls;
        const queueUtilization = this.waitingCalls.length / this.config.queueCapacity;

        // 확장 조건 확인
        if (utilizationRate >= this.config.scaleUpThreshold || queueUtilization > 0.5) {
            const newSize = Math.min(
                this.config.maxConcurrentCalls * 2,
                this.config.maxSize
            );
            
            if (newSize > this.config.maxConcurrentCalls) {
                this.resize(newSize, 'auto_scale_up');
            }
        }
        
        // 축소 조건 확인
        else if (utilizationRate <= this.config.scaleDownThreshold && this.waitingCalls.length === 0) {
            const newSize = Math.max(
                Math.floor(this.config.maxConcurrentCalls / 2),
                this.config.minSize
            );
            
            if (newSize < this.config.maxConcurrentCalls) {
                this.resize(newSize, 'auto_scale_down');
            }
        }
    }

    private startMetricsCollection(): void {
        this.metricsTimer = setInterval(() => {
            this.updateMetrics();
        }, 5000); // 5초마다 메트릭 업데이트
    }

    private emitEvent(event: BulkheadEvent): void {
        this.eventListeners.forEach(listener => {
            try {
                listener(event);
            } catch (error) {
                console.error('벌크헤드 이벤트 리스너 오류:', error);
            }
        });
    }
}

/**
 * 벌크헤드 매니저
 */
export class BulkheadManager {
    private bulkheads = new Map<string, Bulkhead>();
    private globalConfig: Partial<BulkheadConfig> = {};

    constructor(globalConfig: Partial<BulkheadConfig> = {}) {
        this.globalConfig = globalConfig;
    }

    /**
     * 벌크헤드 생성/조회
     */
    getBulkhead(name: string, config?: Partial<BulkheadConfig>): Bulkhead {
        if (!this.bulkheads.has(name)) {
            const fullConfig = {
                ...this.globalConfig,
                ...config,
                name
            } as BulkheadConfig;
            
            const bulkhead = new Bulkhead(fullConfig);
            this.bulkheads.set(name, bulkhead);
        }

        return this.bulkheads.get(name)!;
    }

    /**
     * 모든 벌크헤드 조회
     */
    getAllBulkheads(): Map<string, Bulkhead> {
        return new Map(this.bulkheads);
    }

    /**
     * 벌크헤드 제거
     */
    removeBulkhead(name: string): boolean {
        const bulkhead = this.bulkheads.get(name);
        if (bulkhead) {
            bulkhead.dispose();
            return this.bulkheads.delete(name);
        }
        return false;
    }

    /**
     * 전체 메트릭 조회
     */
    getAllMetrics(): { [name: string]: BulkheadMetrics } {
        const metrics: { [name: string]: BulkheadMetrics } = {};
        
        this.bulkheads.forEach((bulkhead, name) => {
            metrics[name] = bulkhead.getMetrics();
        });

        return metrics;
    }

    /**
     * 시스템 상태 요약
     */
    getSystemSummary(): {
        totalBulkheads: number;
        totalCapacity: number;
        totalUsage: number;
        averageUtilization: number;
        overloadedBulkheads: string[];
        underutilizedBulkheads: string[];
    } {
        const allMetrics = this.getAllMetrics();
        const bulkheadNames = Object.keys(allMetrics);
        
        let totalCapacity = 0;
        let totalUsage = 0;
        const overloadedBulkheads: string[] = [];
        const underutilizedBulkheads: string[] = [];
        
        bulkheadNames.forEach(name => {
            const metrics = allMetrics[name];
            totalCapacity += metrics.currentSize;
            totalUsage += (metrics.currentSize - metrics.availablePermits);
            
            if (metrics.utilizationRate > 0.8) {
                overloadedBulkheads.push(name);
            } else if (metrics.utilizationRate < 0.2) {
                underutilizedBulkheads.push(name);
            }
        });

        return {
            totalBulkheads: bulkheadNames.length,
            totalCapacity,
            totalUsage,
            averageUtilization: totalCapacity > 0 ? totalUsage / totalCapacity : 0,
            overloadedBulkheads,
            underutilizedBulkheads
        };
    }

    /**
     * 전체 크기 조정
     */
    resizeAll(scaleFactor: number): void {
        this.bulkheads.forEach(bulkhead => {
            const currentMetrics = bulkhead.getMetrics();
            const newSize = Math.floor(currentMetrics.currentSize * scaleFactor);
            bulkhead.resize(newSize, 'manual');
        });
    }

    /**
     * 전체 리셋
     */
    resetAll(): void {
        this.bulkheads.forEach(bulkhead => {
            bulkhead.reset();
        });
    }

    /**
     * 정리
     */
    dispose(): void {
        this.bulkheads.forEach(bulkhead => {
            bulkhead.dispose();
        });
        this.bulkheads.clear();
    }
}

/**
 * 벌크헤드 예외 클래스들
 */
export class BulkheadException extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'BulkheadException';
    }
}

export class BulkheadRejectedException extends BulkheadException {
    constructor(message: string) {
        super(message);
        this.name = 'BulkheadRejectedException';
    }
}

export class BulkheadTimeoutException extends BulkheadException {
    constructor(message: string) {
        super(message);
        this.name = 'BulkheadTimeoutException';
    }
}

/**
 * 벌크헤드 데코레이터
 */
export function BulkheadDecorator(
    name: string,
    config?: Partial<BulkheadConfig>
) {
    return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
        const originalMethod = descriptor.value;
        const manager = new BulkheadManager();
        
        descriptor.value = async function (...args: any[]) {
            const bulkhead = manager.getBulkhead(name, config);
            
            return await bulkhead.executeCall(() =>
                originalMethod.apply(this, args)
            );
        };
        
        return descriptor;
    };
}