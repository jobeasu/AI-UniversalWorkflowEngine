/**
 * Circuit.ts
 * 서킷 브레이커 패턴 구현
 * 워크플로우 안정성 및 회복력 보장
 */

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerConfig {
    /** 기본 설정 */
    name: string;
    enabled: boolean;
    
    /** 장애 임계값 */
    failureThreshold: number; // 실패 횟수 임계값
    failureRateThreshold: number; // 실패율 임계값 (0-1)
    slowCallThreshold: number; // 느린 호출 임계값 (ms)
    slowCallRateThreshold: number; // 느린 호출 비율 임계값 (0-1)
    
    /** 시간 창 설정 */
    slidingWindowSize: number; // 슬라이딩 윈도우 크기
    minimumNumberOfCalls: number; // 최소 호출 수
    waitDurationInOpenState: number; // OPEN 상태 대기 시간 (ms)
    permittedNumberOfCallsInHalfOpenState: number; // HALF_OPEN 상태 허용 호출 수
    
    /** 예외 처리 */
    recordExceptions: string[]; // 기록할 예외 타입들
    ignoreExceptions: string[]; // 무시할 예외 타입들
    
    /** 복구 설정 */
    automaticTransitionFromOpenToHalfOpenEnabled: boolean;
    exponentialBackoff: boolean;
    maxWaitDuration: number; // 최대 대기 시간 (ms)
    
    /** 호출 제한 */
    maxConcurrentCalls: number; // 최대 동시 호출 수
    
    /** 메트릭 설정 */
    enableMetrics: boolean;
    metricsExportInterval: number; // 메트릭 내보내기 간격 (ms)
}

export interface CircuitBreakerMetrics {
    /** 상태 정보 */
    state: CircuitState;
    stateTransitionTime: number;
    
    /** 호출 통계 */
    numberOfCalls: number;
    numberOfSuccessfulCalls: number;
    numberOfFailedCalls: number;
    numberOfSlowCalls: number;
    numberOfNotPermittedCalls: number;
    
    /** 비율 통계 */
    failureRate: number;
    slowCallRate: number;
    
    /** 성능 통계 */
    averageResponseTime: number;
    minResponseTime: number;
    maxResponseTime: number;
    
    /** 시간 정보 */
    lastFailureTime?: number;
    lastSuccessTime?: number;
    
    /** 상태 전환 카운터 */
    stateTransitions: {
        closedToOpen: number;
        openToHalfOpen: number;
        halfOpenToClosed: number;
        halfOpenToOpen: number;
    };
}

export interface CallResult {
    success: boolean;
    duration: number;
    error?: Error;
    timestamp: number;
}

export interface CircuitBreakerEvent {
    type: 'STATE_TRANSITION' | 'CALL_NOT_PERMITTED' | 'ERROR' | 'SUCCESS' | 'SLOW_CALL';
    circuitBreaker: string;
    timestamp: number;
    data: any;
}

export class CircuitBreaker {
    private config: CircuitBreakerConfig;
    private state: CircuitState = 'CLOSED';
    private stateTransitionTime: number = Date.now();
    private slidingWindow: CallResult[] = [];
    private concurrentCalls: number = 0;
    private metrics: CircuitBreakerMetrics;
    private eventListeners: ((event: CircuitBreakerEvent) => void)[] = [];
    private stateTransitionTimer?: NodeJS.Timeout;

    constructor(config: CircuitBreakerConfig) {
        this.config = { ...this.getDefaultConfig(), ...config };
        this.metrics = this.initializeMetrics();
        
        if (this.config.automaticTransitionFromOpenToHalfOpenEnabled) {
            this.setupAutomaticTransition();
        }
    }

    /**
     * 보호된 호출 실행
     */
    async executeCall<T>(operation: () => Promise<T>): Promise<T> {
        if (!this.config.enabled) {
            return await operation();
        }

        // 호출 허용 여부 확인
        if (!this.isCallPermitted()) {
            this.recordCallNotPermitted();
            throw new CircuitBreakerOpenException(`서킷 브레이커가 열림: ${this.config.name}`);
        }

        return await this.executeProtectedCall(operation);
    }

    /**
     * 현재 상태 조회
     */
    getState(): CircuitState {
        return this.state;
    }

    /**
     * 메트릭 조회
     */
    getMetrics(): CircuitBreakerMetrics {
        this.updateMetrics();
        return { ...this.metrics };
    }

    /**
     * 서킷 브레이커 강제 전환
     */
    transitionToClosedState(): void {
        this.changeState('CLOSED');
    }

    transitionToOpenState(): void {
        this.changeState('OPEN');
    }

    transitionToHalfOpenState(): void {
        this.changeState('HALF_OPEN');
    }

    /**
     * 설정 업데이트
     */
    updateConfig(newConfig: Partial<CircuitBreakerConfig>): void {
        this.config = { ...this.config, ...newConfig };
        
        if (this.config.automaticTransitionFromOpenToHalfOpenEnabled) {
            this.setupAutomaticTransition();
        }
    }

    /**
     * 이벤트 리스너 등록
     */
    addEventListener(listener: (event: CircuitBreakerEvent) => void): void {
        this.eventListeners.push(listener);
    }

    /**
     * 이벤트 리스너 제거
     */
    removeEventListener(listener: (event: CircuitBreakerEvent) => void): void {
        const index = this.eventListeners.indexOf(listener);
        if (index > -1) {
            this.eventListeners.splice(index, 1);
        }
    }

    /**
     * 서킷 브레이커 리셋
     */
    reset(): void {
        this.state = 'CLOSED';
        this.stateTransitionTime = Date.now();
        this.slidingWindow = [];
        this.concurrentCalls = 0;
        this.metrics = this.initializeMetrics();
        
        if (this.stateTransitionTimer) {
            clearTimeout(this.stateTransitionTimer);
        }
    }

    /**
     * 프라이빗 메소드들
     */

    private getDefaultConfig(): CircuitBreakerConfig {
        return {
            name: 'default',
            enabled: true,
            failureThreshold: 5,
            failureRateThreshold: 0.5,
            slowCallThreshold: 60000, // 1분
            slowCallRateThreshold: 0.5,
            slidingWindowSize: 100,
            minimumNumberOfCalls: 10,
            waitDurationInOpenState: 60000, // 1분
            permittedNumberOfCallsInHalfOpenState: 10,
            recordExceptions: [],
            ignoreExceptions: [],
            automaticTransitionFromOpenToHalfOpenEnabled: true,
            exponentialBackoff: false,
            maxWaitDuration: 300000, // 5분
            maxConcurrentCalls: 100,
            enableMetrics: true,
            metricsExportInterval: 30000 // 30초
        };
    }

    private initializeMetrics(): CircuitBreakerMetrics {
        return {
            state: this.state,
            stateTransitionTime: this.stateTransitionTime,
            numberOfCalls: 0,
            numberOfSuccessfulCalls: 0,
            numberOfFailedCalls: 0,
            numberOfSlowCalls: 0,
            numberOfNotPermittedCalls: 0,
            failureRate: 0,
            slowCallRate: 0,
            averageResponseTime: 0,
            minResponseTime: 0,
            maxResponseTime: 0,
            stateTransitions: {
                closedToOpen: 0,
                openToHalfOpen: 0,
                halfOpenToClosed: 0,
                halfOpenToOpen: 0
            }
        };
    }

    private isCallPermitted(): boolean {
        // 동시 호출 수 확인
        if (this.concurrentCalls >= this.config.maxConcurrentCalls) {
            return false;
        }

        switch (this.state) {
            case 'CLOSED':
                return true;
                
            case 'OPEN':
                // OPEN 상태에서는 대기 시간이 지나면 HALF_OPEN으로 전환
                const waitDuration = this.config.exponentialBackoff
                    ? this.calculateExponentialBackoffDelay()
                    : this.config.waitDurationInOpenState;
                    
                return Date.now() - this.stateTransitionTime >= waitDuration;
                
            case 'HALF_OPEN':
                // HALF_OPEN 상태에서는 제한된 수의 호출만 허용
                const halfOpenCalls = this.slidingWindow.filter(
                    call => call.timestamp >= this.stateTransitionTime
                ).length;
                
                return halfOpenCalls < this.config.permittedNumberOfCallsInHalfOpenState;
                
            default:
                return false;
        }
    }

    private async executeProtectedCall<T>(operation: () => Promise<T>): Promise<T> {
        const startTime = Date.now();
        this.concurrentCalls++;

        try {
            const result = await operation();
            const duration = Date.now() - startTime;
            
            this.recordSuccessfulCall(duration);
            return result;
            
        } catch (error) {
            const duration = Date.now() - startTime;
            
            if (this.shouldRecordException(error)) {
                this.recordFailedCall(duration, error as Error);
            } else {
                this.recordSuccessfulCall(duration);
            }
            
            throw error;
            
        } finally {
            this.concurrentCalls--;
        }
    }

    private recordSuccessfulCall(duration: number): void {
        const isSlowCall = duration >= this.config.slowCallThreshold;
        
        const callResult: CallResult = {
            success: true,
            duration,
            timestamp: Date.now()
        };

        this.addToSlidingWindow(callResult);
        
        if (isSlowCall) {
            this.recordSlowCall();
        }

        // 상태 전환 확인
        if (this.state === 'HALF_OPEN') {
            this.checkTransitionFromHalfOpenToClosed();
        }

        this.emitEvent({
            type: isSlowCall ? 'SLOW_CALL' : 'SUCCESS',
            circuitBreaker: this.config.name,
            timestamp: Date.now(),
            data: { duration, isSlowCall }
        });
    }

    private recordFailedCall(duration: number, error: Error): void {
        const callResult: CallResult = {
            success: false,
            duration,
            error,
            timestamp: Date.now()
        };

        this.addToSlidingWindow(callResult);
        
        // 상태 전환 확인
        if (this.state === 'CLOSED' || this.state === 'HALF_OPEN') {
            this.checkTransitionToOpen();
        }

        this.emitEvent({
            type: 'ERROR',
            circuitBreaker: this.config.name,
            timestamp: Date.now(),
            data: { duration, error: error.message }
        });
    }

    private recordCallNotPermitted(): void {
        this.metrics.numberOfNotPermittedCalls++;
        
        this.emitEvent({
            type: 'CALL_NOT_PERMITTED',
            circuitBreaker: this.config.name,
            timestamp: Date.now(),
            data: { state: this.state }
        });
    }

    private recordSlowCall(): void {
        // 슬로우 콜은 별도로 카운트되지만 성공으로 처리됨
    }

    private addToSlidingWindow(callResult: CallResult): void {
        this.slidingWindow.push(callResult);
        
        // 슬라이딩 윈도우 크기 관리
        if (this.slidingWindow.length > this.config.slidingWindowSize) {
            this.slidingWindow.shift();
        }
    }

    private checkTransitionToOpen(): void {
        if (this.shouldTransitionToOpen()) {
            this.changeState('OPEN');
        }
    }

    private checkTransitionFromHalfOpenToClosed(): void {
        const halfOpenCalls = this.slidingWindow.filter(
            call => call.timestamp >= this.stateTransitionTime
        );

        if (halfOpenCalls.length >= this.config.permittedNumberOfCallsInHalfOpenState) {
            const successfulCalls = halfOpenCalls.filter(call => call.success);
            
            if (successfulCalls.length === halfOpenCalls.length) {
                this.changeState('CLOSED');
            } else {
                this.changeState('OPEN');
            }
        }
    }

    private shouldTransitionToOpen(): boolean {
        if (this.slidingWindow.length < this.config.minimumNumberOfCalls) {
            return false;
        }

        const recentCalls = this.getRecentCalls();
        const failedCalls = recentCalls.filter(call => !call.success);
        const slowCalls = recentCalls.filter(call => 
            call.duration >= this.config.slowCallThreshold
        );

        // 실패 횟수 확인
        if (failedCalls.length >= this.config.failureThreshold) {
            return true;
        }

        // 실패율 확인
        const failureRate = failedCalls.length / recentCalls.length;
        if (failureRate >= this.config.failureRateThreshold) {
            return true;
        }

        // 느린 호출 비율 확인
        const slowCallRate = slowCalls.length / recentCalls.length;
        if (slowCallRate >= this.config.slowCallRateThreshold) {
            return true;
        }

        return false;
    }

    private getRecentCalls(): CallResult[] {
        const cutoffTime = Date.now() - (this.config.slidingWindowSize * 1000);
        return this.slidingWindow.filter(call => call.timestamp >= cutoffTime);
    }

    private shouldRecordException(error: any): boolean {
        if (!error || typeof error !== 'object') {
            return true;
        }

        const errorType = error.constructor.name;

        // 무시할 예외인지 확인
        if (this.config.ignoreExceptions.includes(errorType)) {
            return false;
        }

        // 기록할 예외가 지정된 경우 해당 예외인지 확인
        if (this.config.recordExceptions.length > 0) {
            return this.config.recordExceptions.includes(errorType);
        }

        // 기본적으로 모든 예외를 기록
        return true;
    }

    private changeState(newState: CircuitState): void {
        if (this.state === newState) {
            return;
        }

        const previousState = this.state;
        this.state = newState;
        this.stateTransitionTime = Date.now();

        // 상태 전환 카운터 업데이트
        this.updateStateTransitionCounters(previousState, newState);

        // HALF_OPEN으로 전환 시 슬라이딩 윈도우 초기화
        if (newState === 'HALF_OPEN') {
            this.slidingWindow = [];
        }

        // 자동 전환 타이머 설정
        if (newState === 'OPEN' && this.config.automaticTransitionFromOpenToHalfOpenEnabled) {
            this.setupAutomaticTransition();
        }

        this.emitEvent({
            type: 'STATE_TRANSITION',
            circuitBreaker: this.config.name,
            timestamp: Date.now(),
            data: { previousState, newState }
        });
    }

    private updateStateTransitionCounters(previousState: CircuitState, newState: CircuitState): void {
        const key = `${previousState.toLowerCase()}To${newState.charAt(0) + newState.slice(1).toLowerCase()}` as keyof typeof this.metrics.stateTransitions;
        
        if (key in this.metrics.stateTransitions) {
            (this.metrics.stateTransitions as any)[key]++;
        }
    }

    private setupAutomaticTransition(): void {
        if (this.stateTransitionTimer) {
            clearTimeout(this.stateTransitionTimer);
        }

        if (this.state === 'OPEN') {
            const waitDuration = this.config.exponentialBackoff
                ? this.calculateExponentialBackoffDelay()
                : this.config.waitDurationInOpenState;

            this.stateTransitionTimer = setTimeout(() => {
                if (this.state === 'OPEN') {
                    this.changeState('HALF_OPEN');
                }
            }, waitDuration);
        }
    }

    private calculateExponentialBackoffDelay(): number {
        const openTransitions = this.metrics.stateTransitions.closedToOpen + 
                              this.metrics.stateTransitions.halfOpenToOpen;
        
        const baseDelay = this.config.waitDurationInOpenState;
        const exponentialDelay = baseDelay * Math.pow(2, Math.min(openTransitions, 10));
        
        return Math.min(exponentialDelay, this.config.maxWaitDuration);
    }

    private updateMetrics(): void {
        const recentCalls = this.getRecentCalls();
        
        this.metrics.state = this.state;
        this.metrics.stateTransitionTime = this.stateTransitionTime;
        this.metrics.numberOfCalls = this.slidingWindow.length;
        this.metrics.numberOfSuccessfulCalls = this.slidingWindow.filter(call => call.success).length;
        this.metrics.numberOfFailedCalls = this.slidingWindow.filter(call => !call.success).length;
        this.metrics.numberOfSlowCalls = this.slidingWindow.filter(call => 
            call.duration >= this.config.slowCallThreshold
        ).length;

        if (recentCalls.length > 0) {
            this.metrics.failureRate = this.metrics.numberOfFailedCalls / this.metrics.numberOfCalls;
            this.metrics.slowCallRate = this.metrics.numberOfSlowCalls / this.metrics.numberOfCalls;
            
            const durations = recentCalls.map(call => call.duration);
            this.metrics.averageResponseTime = durations.reduce((a, b) => a + b, 0) / durations.length;
            this.metrics.minResponseTime = Math.min(...durations);
            this.metrics.maxResponseTime = Math.max(...durations);
            
            const lastFailure = recentCalls.filter(call => !call.success).pop();
            if (lastFailure) {
                this.metrics.lastFailureTime = lastFailure.timestamp;
            }
            
            const lastSuccess = recentCalls.filter(call => call.success).pop();
            if (lastSuccess) {
                this.metrics.lastSuccessTime = lastSuccess.timestamp;
            }
        }
    }

    private emitEvent(event: CircuitBreakerEvent): void {
        this.eventListeners.forEach(listener => {
            try {
                listener(event);
            } catch (error) {
                console.error('서킷 브레이커 이벤트 리스너 오류:', error);
            }
        });
    }
}

/**
 * 서킷 브레이커 매니저
 */
export class CircuitBreakerManager {
    private circuitBreakers = new Map<string, CircuitBreaker>();
    private globalConfig: Partial<CircuitBreakerConfig> = {};
    private metricsCollectionTimer?: NodeJS.Timeout;
    private metricsStorage: CircuitBreakerMetrics[] = [];

    constructor(globalConfig: Partial<CircuitBreakerConfig> = {}) {
        this.globalConfig = globalConfig;
        this.startMetricsCollection();
    }

    /**
     * 서킷 브레이커 생성/조회
     */
    getCircuitBreaker(name: string, config?: Partial<CircuitBreakerConfig>): CircuitBreaker {
        if (!this.circuitBreakers.has(name)) {
            const fullConfig = {
                ...this.globalConfig,
                ...config,
                name
            } as CircuitBreakerConfig;
            
            const circuitBreaker = new CircuitBreaker(fullConfig);
            this.circuitBreakers.set(name, circuitBreaker);
        }

        return this.circuitBreakers.get(name)!;
    }

    /**
     * 모든 서킷 브레이커 조회
     */
    getAllCircuitBreakers(): Map<string, CircuitBreaker> {
        return new Map(this.circuitBreakers);
    }

    /**
     * 서킷 브레이커 제거
     */
    removeCircuitBreaker(name: string): boolean {
        return this.circuitBreakers.delete(name);
    }

    /**
     * 전체 메트릭 조회
     */
    getAllMetrics(): { [name: string]: CircuitBreakerMetrics } {
        const metrics: { [name: string]: CircuitBreakerMetrics } = {};
        
        this.circuitBreakers.forEach((circuitBreaker, name) => {
            metrics[name] = circuitBreaker.getMetrics();
        });

        return metrics;
    }

    /**
     * 서킷 브레이커 상태 요약
     */
    getHealthSummary(): {
        total: number;
        closed: number;
        open: number;
        halfOpen: number;
        unhealthyBreakers: string[];
    } {
        const summary = {
            total: this.circuitBreakers.size,
            closed: 0,
            open: 0,
            halfOpen: 0,
            unhealthyBreakers: [] as string[]
        };

        this.circuitBreakers.forEach((circuitBreaker, name) => {
            const state = circuitBreaker.getState();
            
            switch (state) {
                case 'CLOSED':
                    summary.closed++;
                    break;
                case 'OPEN':
                    summary.open++;
                    summary.unhealthyBreakers.push(name);
                    break;
                case 'HALF_OPEN':
                    summary.halfOpen++;
                    break;
            }
        });

        return summary;
    }

    /**
     * 모든 서킷 브레이커 리셋
     */
    resetAll(): void {
        this.circuitBreakers.forEach(circuitBreaker => {
            circuitBreaker.reset();
        });
    }

    /**
     * 전역 설정 업데이트
     */
    updateGlobalConfig(config: Partial<CircuitBreakerConfig>): void {
        this.globalConfig = { ...this.globalConfig, ...config };
        
        // 기존 서킷 브레이커들에 설정 적용
        this.circuitBreakers.forEach(circuitBreaker => {
            circuitBreaker.updateConfig(config);
        });
    }

    /**
     * 메트릭 내보내기
     */
    exportMetrics(): {
        timestamp: number;
        circuitBreakers: { [name: string]: CircuitBreakerMetrics };
        summary: any;
    } {
        return {
            timestamp: Date.now(),
            circuitBreakers: this.getAllMetrics(),
            summary: this.getHealthSummary()
        };
    }

    /**
     * 히스토리컬 메트릭 조회
     */
    getMetricsHistory(limit: number = 100): CircuitBreakerMetrics[] {
        return this.metricsStorage.slice(-limit);
    }

    /**
     * 정리
     */
    dispose(): void {
        if (this.metricsCollectionTimer) {
            clearInterval(this.metricsCollectionTimer);
        }
        
        this.circuitBreakers.clear();
        this.metricsStorage = [];
    }

    /**
     * 프라이빗 메소드들
     */

    private startMetricsCollection(): void {
        const interval = this.globalConfig.metricsExportInterval || 30000;
        
        this.metricsCollectionTimer = setInterval(() => {
            this.collectMetrics();
        }, interval);
    }

    private collectMetrics(): void {
        const allMetrics = this.getAllMetrics();
        const timestamp = Date.now();
        
        Object.entries(allMetrics).forEach(([name, metrics]) => {
            this.metricsStorage.push({
                ...metrics,
                stateTransitionTime: timestamp
            });
        });

        // 메트릭 스토리지 크기 제한 (최근 1000개만 유지)
        if (this.metricsStorage.length > 1000) {
            this.metricsStorage = this.metricsStorage.slice(-1000);
        }
    }
}

/**
 * 서킷 브레이커 데코레이터
 */
export function CircuitBreakerDecorator(
    name: string, 
    config?: Partial<CircuitBreakerConfig>
) {
    return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
        const originalMethod = descriptor.value;
        const manager = CircuitBreakerManager.prototype;
        
        descriptor.value = async function (...args: any[]) {
            const circuitBreaker = manager.getCircuitBreaker.call(this, name, config);
            
            return await circuitBreaker.executeCall(() => 
                originalMethod.apply(this, args)
            );
        };
        
        return descriptor;
    };
}

/**
 * 서킷 브레이커 예외 클래스들
 */
export class CircuitBreakerOpenException extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'CircuitBreakerOpenException';
    }
}

export class CircuitBreakerCallNotPermittedException extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'CircuitBreakerCallNotPermittedException';
    }
}

/**
 * 다중 서킷 브레이커 조정자
 */
export class MultiCircuitBreakerCoordinator {
    private managers = new Map<string, CircuitBreakerManager>();
    private globalEventListeners: ((event: CircuitBreakerEvent & { manager: string }) => void)[] = [];

    /**
     * 매니저 등록
     */
    registerManager(name: string, manager: CircuitBreakerManager): void {
        this.managers.set(name, manager);
        
        // 글로벌 이벤트 전파
        manager.getAllCircuitBreakers().forEach((cb, cbName) => {
            cb.addEventListener((event) => {
                this.globalEventListeners.forEach(listener => {
                    listener({ ...event, manager: name });
                });
            });
        });
    }

    /**
     * 전체 상태 조회
     */
    getGlobalHealthSummary(): {
        [manager: string]: {
            total: number;
            closed: number;
            open: number;
            halfOpen: number;
            unhealthyBreakers: string[];
        }
    } {
        const summary: any = {};
        
        this.managers.forEach((manager, name) => {
            summary[name] = manager.getHealthSummary();
        });

        return summary;
    }

    /**
     * 전체 메트릭 조회
     */
    getAllMetrics(): { [manager: string]: { [cb: string]: CircuitBreakerMetrics } } {
        const allMetrics: any = {};
        
        this.managers.forEach((manager, name) => {
            allMetrics[name] = manager.getAllMetrics();
        });

        return allMetrics;
    }

    /**
     * 글로벌 이벤트 리스너
     */
    addEventListener(listener: (event: CircuitBreakerEvent & { manager: string }) => void): void {
        this.globalEventListeners.push(listener);
    }

    /**
     * 전체 리셋
     */
    resetAll(): void {
        this.managers.forEach(manager => {
            manager.resetAll();
        });
    }
}