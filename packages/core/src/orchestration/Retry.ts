/**
 * Retry.ts
 * 재시도 패턴 구현
 * 실패한 작업의 자동 재시도 및 복구
 */

export type BackoffStrategy = 'fixed' | 'linear' | 'exponential' | 'random' | 'custom';

export interface RetryConfig {
    /** 기본 설정 */
    name: string;
    enabled: boolean;
    
    /** 재시도 설정 */
    maxAttempts: number; // 최대 시도 횟수
    initialDelay: number; // 초기 지연 시간 (ms)
    maxDelay: number; // 최대 지연 시간 (ms)
    backoffStrategy: BackoffStrategy; // 백오프 전략
    jitter: boolean; // 지터 사용 여부
    
    /** 백오프 전략별 설정 */
    backoffMultiplier: number; // 지수 백오프 승수
    randomFactor: number; // 랜덤 요소 (0-1)
    customBackoffFunction?: (attempt: number) => number;
    
    /** 조건부 재시도 */
    retryCondition?: (error: any, attempt: number) => boolean;
    retryableErrors: string[]; // 재시도 가능한 오류 타입들
    nonRetryableErrors: string[]; // 재시도 불가능한 오류 타입들
    
    /** 시간 제한 */
    overallTimeout: number; // 전체 제한 시간 (ms)
    attemptTimeout: number; // 개별 시도 제한 시간 (ms)
    
    /** 회복 전략 */
    circuitBreakerIntegration: boolean; // 서킷 브레이커 통합
    fallbackFunction?: () => Promise<any>; // 폴백 함수
    
    /** 모니터링 */
    enableMetrics: boolean;
    enableLogging: boolean;
    logLevel: 'error' | 'warn' | 'info' | 'debug';
    
    /** 고급 설정 */
    bulkRetry: boolean; // 벌크 재시도 지원
    contextualRetry: boolean; // 컨텍스트 기반 재시도
}

export interface RetryAttempt {
    attemptNumber: number;
    startTime: number;
    endTime?: number;
    duration?: number;
    error?: Error;
    success: boolean;
    delay: number;
    context?: { [key: string]: any };
}

export interface RetryMetrics {
    /** 기본 통계 */
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    maxAttemptsReached: number;
    timeoutReached: number;
    
    /** 시도 통계 */
    totalAttempts: number;
    averageAttempts: number;
    maxAttempts: number;
    
    /** 시간 통계 */
    averageExecutionTime: number;
    maxExecutionTime: number;
    minExecutionTime: number;
    averageRetryDelay: number;
    
    /** 성공률 */
    successRate: number;
    firstAttemptSuccessRate: number;
    retrySuccessRate: number;
    
    /** 오류 분석 */
    errorDistribution: { [errorType: string]: number };
    retryReasons: { [reason: string]: number };
    
    /** 시간 정보 */
    lastExecution?: number;
    lastSuccess?: number;
    lastFailure?: number;
    
    /** 이력 */
    recentExecutions: RetryExecution[];
}

export interface RetryExecution {
    id: string;
    startTime: number;
    endTime: number;
    totalDuration: number;
    attempts: RetryAttempt[];
    success: boolean;
    finalError?: Error;
    fallbackUsed: boolean;
}

export interface RetryEvent {
    type: 'RETRY_STARTED' | 'ATTEMPT_FAILED' | 'ATTEMPT_SUCCESS' | 
          'MAX_ATTEMPTS_REACHED' | 'TIMEOUT_REACHED' | 'FALLBACK_USED' | 'EXECUTION_COMPLETE';
    retryPolicy: string;
    executionId: string;
    timestamp: number;
    data: any;
}

export interface RetryContext {
    executionId: string;
    operationName?: string;
    metadata: { [key: string]: any };
    correlationId?: string;
    startTime: number;
}

export class RetryPolicy {
    private config: RetryConfig;
    private metrics: RetryMetrics;
    private eventListeners: ((event: RetryEvent) => void)[] = [];
    private activeExecutions = new Map<string, RetryExecution>();

    constructor(config: RetryConfig) {
        this.config = { ...this.getDefaultConfig(), ...config };
        this.metrics = this.initializeMetrics();
    }

    /**
     * 재시도 정책을 적용하여 작업 실행
     */
    async execute<T>(
        operation: () => Promise<T>,
        context?: Partial<RetryContext>
    ): Promise<T> {
        if (!this.config.enabled) {
            return await operation();
        }

        const fullContext: RetryContext = {
            executionId: this.generateExecutionId(),
            operationName: 'anonymous',
            metadata: {},
            startTime: Date.now(),
            ...context
        };

        const execution: RetryExecution = {
            id: fullContext.executionId,
            startTime: fullContext.startTime,
            endTime: 0,
            totalDuration: 0,
            attempts: [],
            success: false,
            fallbackUsed: false
        };

        this.activeExecutions.set(fullContext.executionId, execution);

        try {
            this.emitEvent({
                type: 'RETRY_STARTED',
                retryPolicy: this.config.name,
                executionId: fullContext.executionId,
                timestamp: Date.now(),
                data: { maxAttempts: this.config.maxAttempts, context: fullContext }
            });

            const result = await this.executeWithRetry(operation, execution, fullContext);
            
            execution.success = true;
            this.recordSuccessfulExecution(execution);
            
            return result;

        } catch (error) {
            execution.finalError = error as Error;
            
            // 폴백 함수 시도
            if (this.config.fallbackFunction) {
                try {
                    const fallbackResult = await this.config.fallbackFunction();
                    execution.fallbackUsed = true;
                    execution.success = true;
                    
                    this.emitEvent({
                        type: 'FALLBACK_USED',
                        retryPolicy: this.config.name,
                        executionId: fullContext.executionId,
                        timestamp: Date.now(),
                        data: { originalError: (error as Error).message }
                    });
                    
                    this.recordSuccessfulExecution(execution);
                    return fallbackResult;
                    
                } catch (fallbackError) {
                    execution.finalError = fallbackError as Error;
                }
            }
            
            this.recordFailedExecution(execution);
            throw error;

        } finally {
            execution.endTime = Date.now();
            execution.totalDuration = execution.endTime - execution.startTime;
            
            this.emitEvent({
                type: 'EXECUTION_COMPLETE',
                retryPolicy: this.config.name,
                executionId: fullContext.executionId,
                timestamp: Date.now(),
                data: { 
                    success: execution.success, 
                    attempts: execution.attempts.length,
                    duration: execution.totalDuration,
                    fallbackUsed: execution.fallbackUsed
                }
            });
            
            this.activeExecutions.delete(fullContext.executionId);
        }
    }

    /**
     * 벌크 재시도 실행
     */
    async executeBatch<T>(
        operations: (() => Promise<T>)[],
        context?: Partial<RetryContext>
    ): Promise<(T | Error)[]> {
        if (!this.config.bulkRetry) {
            throw new Error('벌크 재시도가 비활성화됨');
        }

        const results: (T | Error)[] = [];
        const promises = operations.map(async (operation, index) => {
            try {
                const result = await this.execute(operation, {
                    ...context,
                    operationName: `batch_${index}`,
                    metadata: { ...context?.metadata, batchIndex: index }
                });
                return result;
            } catch (error) {
                return error as Error;
            }
        });

        const batchResults = await Promise.all(promises);
        return batchResults;
    }

    /**
     * 현재 메트릭 조회
     */
    getMetrics(): RetryMetrics {
        this.updateMetrics();
        return { ...this.metrics };
    }

    /**
     * 설정 업데이트
     */
    updateConfig(newConfig: Partial<RetryConfig>): void {
        this.config = { ...this.config, ...newConfig };
    }

    /**
     * 이벤트 리스너 관리
     */
    addEventListener(listener: (event: RetryEvent) => void): void {
        this.eventListeners.push(listener);
    }

    removeEventListener(listener: (event: RetryEvent) => void): void {
        const index = this.eventListeners.indexOf(listener);
        if (index > -1) {
            this.eventListeners.splice(index, 1);
        }
    }

    /**
     * 재시도 정책 리셋
     */
    reset(): void {
        this.metrics = this.initializeMetrics();
        this.activeExecutions.clear();
    }

    /**
     * 정리
     */
    dispose(): void {
        this.activeExecutions.clear();
        this.eventListeners = [];
    }

    /**
     * 프라이빗 메소드들
     */

    private getDefaultConfig(): RetryConfig {
        return {
            name: 'default',
            enabled: true,
            maxAttempts: 3,
            initialDelay: 1000, // 1초
            maxDelay: 30000, // 30초
            backoffStrategy: 'exponential',
            jitter: true,
            backoffMultiplier: 2,
            randomFactor: 0.1,
            retryableErrors: [],
            nonRetryableErrors: [],
            overallTimeout: 300000, // 5분
            attemptTimeout: 30000, // 30초
            circuitBreakerIntegration: false,
            enableMetrics: true,
            enableLogging: true,
            logLevel: 'info',
            bulkRetry: false,
            contextualRetry: false
        };
    }

    private initializeMetrics(): RetryMetrics {
        return {
            totalExecutions: 0,
            successfulExecutions: 0,
            failedExecutions: 0,
            maxAttemptsReached: 0,
            timeoutReached: 0,
            totalAttempts: 0,
            averageAttempts: 0,
            maxAttempts: 0,
            averageExecutionTime: 0,
            maxExecutionTime: 0,
            minExecutionTime: 0,
            averageRetryDelay: 0,
            successRate: 0,
            firstAttemptSuccessRate: 0,
            retrySuccessRate: 0,
            errorDistribution: {},
            retryReasons: {},
            recentExecutions: []
        };
    }

    private async executeWithRetry<T>(
        operation: () => Promise<T>,
        execution: RetryExecution,
        context: RetryContext
    ): Promise<T> {
        let lastError: Error | undefined;
        
        for (let attempt = 1; attempt <= this.config.maxAttempts; attempt++) {
            // 전체 시간 초과 확인
            if (Date.now() - context.startTime >= this.config.overallTimeout) {
                this.emitEvent({
                    type: 'TIMEOUT_REACHED',
                    retryPolicy: this.config.name,
                    executionId: context.executionId,
                    timestamp: Date.now(),
                    data: { attempt, overallTimeout: this.config.overallTimeout }
                });
                
                throw new RetryTimeoutException(`전체 시간 초과: ${this.config.overallTimeout}ms`);
            }

            const attemptInfo: RetryAttempt = {
                attemptNumber: attempt,
                startTime: Date.now(),
                success: false,
                delay: attempt > 1 ? this.calculateDelay(attempt - 1) : 0,
                context: { ...context.metadata }
            };

            // 재시도 지연
            if (attemptInfo.delay > 0) {
                await this.delay(attemptInfo.delay);
            }

            try {
                // 개별 시도 타임아웃 적용
                const result = await Promise.race([
                    operation(),
                    this.createAttemptTimeout()
                ]);

                attemptInfo.endTime = Date.now();
                attemptInfo.duration = attemptInfo.endTime - attemptInfo.startTime;
                attemptInfo.success = true;
                execution.attempts.push(attemptInfo);

                this.emitEvent({
                    type: 'ATTEMPT_SUCCESS',
                    retryPolicy: this.config.name,
                    executionId: context.executionId,
                    timestamp: Date.now(),
                    data: { attempt, duration: attemptInfo.duration }
                });

                return result;

            } catch (error) {
                lastError = error as Error;
                attemptInfo.endTime = Date.now();
                attemptInfo.duration = attemptInfo.endTime - attemptInfo.startTime;
                attemptInfo.error = lastError;
                execution.attempts.push(attemptInfo);

                this.emitEvent({
                    type: 'ATTEMPT_FAILED',
                    retryPolicy: this.config.name,
                    executionId: context.executionId,
                    timestamp: Date.now(),
                    data: { 
                        attempt, 
                        error: lastError.message, 
                        duration: attemptInfo.duration,
                        willRetry: attempt < this.config.maxAttempts && this.shouldRetry(lastError, attempt)
                    }
                });

                // 재시도 가능 여부 확인
                if (attempt >= this.config.maxAttempts || !this.shouldRetry(lastError, attempt)) {
                    break;
                }
            }
        }

        // 최대 시도 횟수 도달
        this.emitEvent({
            type: 'MAX_ATTEMPTS_REACHED',
            retryPolicy: this.config.name,
            executionId: context.executionId,
            timestamp: Date.now(),
            data: { maxAttempts: this.config.maxAttempts, finalError: lastError?.message }
        });

        throw lastError || new Error('알 수 없는 오류');
    }

    private shouldRetry(error: Error, attempt: number): boolean {
        // 커스텀 재시도 조건
        if (this.config.retryCondition) {
            return this.config.retryCondition(error, attempt);
        }

        const errorType = error.constructor.name;

        // 재시도 불가능한 오류
        if (this.config.nonRetryableErrors.includes(errorType)) {
            return false;
        }

        // 재시도 가능한 오류가 명시된 경우
        if (this.config.retryableErrors.length > 0) {
            return this.config.retryableErrors.includes(errorType);
        }

        // 기본 재시도 가능 오류들
        const defaultRetryableErrors = [
            'NetworkError',
            'TimeoutError',
            'ConnectionError',
            'ServiceUnavailableError',
            'InternalServerError'
        ];

        return defaultRetryableErrors.includes(errorType) ||
               error.message.includes('timeout') ||
               error.message.includes('connection') ||
               error.message.includes('network');
    }

    private calculateDelay(attempt: number): number {
        let delay: number;

        switch (this.config.backoffStrategy) {
            case 'fixed':
                delay = this.config.initialDelay;
                break;

            case 'linear':
                delay = this.config.initialDelay * attempt;
                break;

            case 'exponential':
                delay = this.config.initialDelay * Math.pow(this.config.backoffMultiplier, attempt - 1);
                break;

            case 'random':
                delay = Math.random() * this.config.initialDelay * attempt;
                break;

            case 'custom':
                delay = this.config.customBackoffFunction
                    ? this.config.customBackoffFunction(attempt)
                    : this.config.initialDelay;
                break;

            default:
                delay = this.config.initialDelay;
        }

        // 최대 지연 시간 적용
        delay = Math.min(delay, this.config.maxDelay);

        // 지터 적용
        if (this.config.jitter) {
            const jitterAmount = delay * this.config.randomFactor;
            delay += (Math.random() - 0.5) * 2 * jitterAmount;
        }

        return Math.max(0, Math.floor(delay));
    }

    private async delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    private async createAttemptTimeout<T>(): Promise<T> {
        return new Promise((_, reject) => {
            setTimeout(() => {
                reject(new RetryTimeoutException(`시도 시간 초과: ${this.config.attemptTimeout}ms`));
            }, this.config.attemptTimeout);
        });
    }

    private generateExecutionId(): string {
        return `retry_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private recordSuccessfulExecution(execution: RetryExecution): void {
        this.metrics.totalExecutions++;
        this.metrics.successfulExecutions++;
        this.metrics.totalAttempts += execution.attempts.length;
        this.metrics.lastExecution = Date.now();
        this.metrics.lastSuccess = Date.now();

        // 첫 시도 성공률 업데이트
        if (execution.attempts.length === 1) {
            // 첫 시도 성공 카운터는 별도 추적 필요
        }

        this.addExecutionToHistory(execution);
        this.updateExecutionTimeStats(execution.totalDuration);
    }

    private recordFailedExecution(execution: RetryExecution): void {
        this.metrics.totalExecutions++;
        this.metrics.failedExecutions++;
        this.metrics.totalAttempts += execution.attempts.length;
        this.metrics.lastExecution = Date.now();
        this.metrics.lastFailure = Date.now();

        if (execution.attempts.length >= this.config.maxAttempts) {
            this.metrics.maxAttemptsReached++;
        }

        // 오류 분포 업데이트
        if (execution.finalError) {
            const errorType = execution.finalError.constructor.name;
            this.metrics.errorDistribution[errorType] = 
                (this.metrics.errorDistribution[errorType] || 0) + 1;
        }

        this.addExecutionToHistory(execution);
        this.updateExecutionTimeStats(execution.totalDuration);
    }

    private addExecutionToHistory(execution: RetryExecution): void {
        this.metrics.recentExecutions.push(execution);
        
        // 히스토리 크기 제한 (최근 100개)
        if (this.metrics.recentExecutions.length > 100) {
            this.metrics.recentExecutions = this.metrics.recentExecutions.slice(-100);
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
        const totalExec = this.metrics.totalExecutions;
        const currentAvg = this.metrics.averageExecutionTime;
        this.metrics.averageExecutionTime = 
            (currentAvg * (totalExec - 1) + duration) / totalExec;
    }

    private updateMetrics(): void {
        const totalExec = this.metrics.totalExecutions;
        
        if (totalExec > 0) {
            this.metrics.successRate = this.metrics.successfulExecutions / totalExec;
            this.metrics.averageAttempts = this.metrics.totalAttempts / totalExec;
            
            // 최대 시도 횟수 업데이트
            this.metrics.maxAttempts = Math.max(
                ...this.metrics.recentExecutions.map(exec => exec.attempts.length),
                this.metrics.maxAttempts
            );
            
            // 평균 재시도 지연 시간 계산
            const allDelays = this.metrics.recentExecutions
                .flatMap(exec => exec.attempts)
                .map(attempt => attempt.delay)
                .filter(delay => delay > 0);
                
            if (allDelays.length > 0) {
                this.metrics.averageRetryDelay = 
                    allDelays.reduce((sum, delay) => sum + delay, 0) / allDelays.length;
            }
            
            // 첫 시도 성공률 계산
            const firstAttemptSuccesses = this.metrics.recentExecutions
                .filter(exec => exec.success && exec.attempts.length === 1).length;
            this.metrics.firstAttemptSuccessRate = firstAttemptSuccesses / totalExec;
            
            // 재시도 성공률 계산
            const retrySuccesses = this.metrics.recentExecutions
                .filter(exec => exec.success && exec.attempts.length > 1).length;
            const totalRetries = this.metrics.recentExecutions
                .filter(exec => exec.attempts.length > 1).length;
            this.metrics.retrySuccessRate = totalRetries > 0 ? retrySuccesses / totalRetries : 0;
        }
    }

    private emitEvent(event: RetryEvent): void {
        if (this.config.enableLogging) {
            this.logEvent(event);
        }

        this.eventListeners.forEach(listener => {
            try {
                listener(event);
            } catch (error) {
                console.error('재시도 이벤트 리스너 오류:', error);
            }
        });
    }

    private logEvent(event: RetryEvent): void {
        const logMessage = `[${this.config.name}] ${event.type}: ${JSON.stringify(event.data)}`;
        
        switch (this.config.logLevel) {
            case 'error':
                if (event.type.includes('FAILED') || event.type.includes('TIMEOUT')) {
                    console.error(logMessage);
                }
                break;
            case 'warn':
                if (event.type.includes('FAILED') || event.type.includes('TIMEOUT') || event.type.includes('MAX_ATTEMPTS')) {
                    console.warn(logMessage);
                }
                break;
            case 'info':
                console.info(logMessage);
                break;
            case 'debug':
                console.debug(logMessage);
                break;
        }
    }
}

/**
 * 재시도 정책 매니저
 */
export class RetryPolicyManager {
    private policies = new Map<string, RetryPolicy>();
    private globalConfig: Partial<RetryConfig> = {};

    constructor(globalConfig: Partial<RetryConfig> = {}) {
        this.globalConfig = globalConfig;
    }

    /**
     * 재시도 정책 생성/조회
     */
    getPolicy(name: string, config?: Partial<RetryConfig>): RetryPolicy {
        if (!this.policies.has(name)) {
            const fullConfig = {
                ...this.globalConfig,
                ...config,
                name
            } as RetryConfig;
            
            const policy = new RetryPolicy(fullConfig);
            this.policies.set(name, policy);
        }

        return this.policies.get(name)!;
    }

    /**
     * 모든 정책 조회
     */
    getAllPolicies(): Map<string, RetryPolicy> {
        return new Map(this.policies);
    }

    /**
     * 정책 제거
     */
    removePolicy(name: string): boolean {
        const policy = this.policies.get(name);
        if (policy) {
            policy.dispose();
            return this.policies.delete(name);
        }
        return false;
    }

    /**
     * 전체 메트릭 조회
     */
    getAllMetrics(): { [name: string]: RetryMetrics } {
        const metrics: { [name: string]: RetryMetrics } = {};
        
        this.policies.forEach((policy, name) => {
            metrics[name] = policy.getMetrics();
        });

        return metrics;
    }

    /**
     * 전체 리셋
     */
    resetAll(): void {
        this.policies.forEach(policy => {
            policy.reset();
        });
    }

    /**
     * 정리
     */
    dispose(): void {
        this.policies.forEach(policy => {
            policy.dispose();
        });
        this.policies.clear();
    }
}

/**
 * 재시도 예외 클래스들
 */
export class RetryException extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'RetryException';
    }
}

export class RetryTimeoutException extends RetryException {
    constructor(message: string) {
        super(message);
        this.name = 'RetryTimeoutException';
    }
}

export class MaxAttemptsReachedException extends RetryException {
    constructor(message: string) {
        super(message);
        this.name = 'MaxAttemptsReachedException';
    }
}

/**
 * 재시도 데코레이터
 */
export function RetryDecorator(
    name: string,
    config?: Partial<RetryConfig>
) {
    return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
        const originalMethod = descriptor.value;
        const manager = new RetryPolicyManager();
        
        descriptor.value = async function (...args: any[]) {
            const policy = manager.getPolicy(name, config);
            
            return await policy.execute(() =>
                originalMethod.apply(this, args)
            );
        };
        
        return descriptor;
    };
}