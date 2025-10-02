/**
 * RateLimiter.ts
 * 속도 제한 패턴 구현
 * 요청 속도 제어 및 시스템 보호
 */

export type RateLimiterAlgorithm = 'token_bucket' | 'leaky_bucket' | 'sliding_window' | 'fixed_window';

export interface RateLimiterConfig {
    /** 기본 설정 */
    name: string;
    algorithm: RateLimiterAlgorithm;
    enabled: boolean;
    
    /** 속도 제한 설정 */
    maxRequests: number; // 최대 요청 수
    windowSize: number; // 시간 창 크기 (ms)
    refillRate: number; // 토큰 보충 속도 (tokens per second)
    burstSize?: number; // 버스트 허용 크기
    
    /** 토큰 버킷 전용 */
    bucketCapacity?: number; // 버킷 용량
    tokensPerRefill?: number; // 리필당 토큰 수
    
    /** 슬라이딩 윈도우 전용 */
    subWindows?: number; // 서브 윈도우 수
    precision?: number; // 정밀도 (ms)
    
    /** 동작 설정 */
    rejectExcess: boolean; // 초과 요청 거부 여부
    queueExcess: boolean; // 초과 요청 큐잉 여부
    maxQueueSize: number; // 최대 큐 크기
    
    /** 복구 설정 */
    warmupPeriod: number; // 워밍업 시간 (ms)
    cooldownPeriod: number; // 쿨다운 시간 (ms)
    
    /** 메트릭 설정 */
    enableMetrics: boolean;
    metricsWindow: number; // 메트릭 수집 윈도우 (ms)
    
    /** 동적 조정 */
    dynamicAdjustment: boolean;
    minRate: number; // 최소 속도
    maxRate: number; // 최대 속도
    adjustmentFactor: number; // 조정 비율
}

export interface RateLimiterMetrics {
    /** 현재 상태 */
    currentRate: number;
    availableTokens: number;
    queueSize: number;
    
    /** 요청 통계 */
    totalRequests: number;
    allowedRequests: number;
    rejectedRequests: number;
    queuedRequests: number;
    
    /** 비율 통계 */
    allowanceRate: number; // 허용율
    rejectionRate: number; // 거부율
    queueUtilization: number; // 큐 사용률
    
    /** 시간 정보 */
    lastRequest?: number;
    lastRefill?: number;
    lastReset?: number;
    
    /** 성능 메트릭 */
    averageWaitTime: number;
    maxWaitTime: number;
    throughput: number; // requests per second
    
    /** 히스토리 */
    requestHistory: RequestHistoryEntry[];
    ratePadjustmentHistory: RateAdjustmentEntry[];
}

export interface RequestHistoryEntry {
    timestamp: number;
    allowed: boolean;
    tokens: number;
    waitTime?: number;
}

export interface RateAdjustmentEntry {
    timestamp: number;
    previousRate: number;
    newRate: number;
    reason: string;
}

export interface RateLimiterResult {
    allowed: boolean;
    tokensRemaining: number;
    resetTime?: number;
    retryAfter?: number;
    waitTime?: number;
}

export interface RateLimiterEvent {
    type: 'REQUEST_ALLOWED' | 'REQUEST_REJECTED' | 'REQUEST_QUEUED' | 
          'RATE_ADJUSTED' | 'BUCKET_EMPTY' | 'BUCKET_FULL' | 'WARMUP_COMPLETE';
    rateLimiter: string;
    timestamp: number;
    data: any;
}

export class RateLimiter {
    private config: RateLimiterConfig;
    private tokens: number = 0;
    private lastRefill: number = Date.now();
    private requestQueue: QueuedRequest[] = [];
    private requestHistory: RequestHistoryEntry[] = [];
    private slidingWindow: Map<number, number> = new Map();
    private metrics: RateLimiterMetrics;
    private eventListeners: ((event: RateLimiterEvent) => void)[] = [];
    private refillTimer?: NodeJS.Timeout;
    private metricsTimer?: NodeJS.Timeout;

    constructor(config: RateLimiterConfig) {
        this.config = { ...this.getDefaultConfig(), ...config };
        this.tokens = this.config.bucketCapacity || this.config.maxRequests;
        this.metrics = this.initializeMetrics();
        
        this.startRefillTimer();
        
        if (this.config.enableMetrics) {
            this.startMetricsCollection();
        }
    }

    /**
     * 요청 처리 시도
     */
    async tryAcquire(tokens: number = 1): Promise<RateLimiterResult> {
        if (!this.config.enabled) {
            return {
                allowed: true,
                tokensRemaining: this.tokens,
                waitTime: 0
            };
        }

        // 워밍업 중인지 확인
        if (this.isWarmingUp()) {
            return await this.handleWarmupRequest(tokens);
        }

        // 알고리즘별 처리
        switch (this.config.algorithm) {
            case 'token_bucket':
                return await this.tokenBucketAcquire(tokens);
            case 'leaky_bucket':
                return await this.leakyBucketAcquire(tokens);
            case 'sliding_window':
                return await this.slidingWindowAcquire(tokens);
            case 'fixed_window':
                return await this.fixedWindowAcquire(tokens);
            default:
                throw new Error(`지원하지 않는 알고리즘: ${this.config.algorithm}`);
        }
    }

    /**
     * 대기 시간과 함께 요청 처리
     */
    async acquire(tokens: number = 1): Promise<RateLimiterResult> {
        const result = await this.tryAcquire(tokens);
        
        if (!result.allowed && this.config.queueExcess) {
            return await this.queueRequest(tokens);
        }
        
        return result;
    }

    /**
     * 현재 상태 조회
     */
    getMetrics(): RateLimiterMetrics {
        this.updateMetrics();
        return { ...this.metrics };
    }

    /**
     * 토큰 강제 추가
     */
    addTokens(tokens: number): void {
        const maxCapacity = this.config.bucketCapacity || this.config.maxRequests;
        this.tokens = Math.min(this.tokens + tokens, maxCapacity);
        this.metrics.availableTokens = this.tokens;
    }

    /**
     * 속도 제한 리셋
     */
    reset(): void {
        this.tokens = this.config.bucketCapacity || this.config.maxRequests;
        this.lastRefill = Date.now();
        this.requestQueue = [];
        this.requestHistory = [];
        this.slidingWindow.clear();
        this.metrics = this.initializeMetrics();
        this.metrics.lastReset = Date.now();
        
        this.emitEvent({
            type: 'BUCKET_FULL',
            rateLimiter: this.config.name,
            timestamp: Date.now(),
            data: { tokens: this.tokens }
        });
    }

    /**
     * 설정 업데이트
     */
    updateConfig(newConfig: Partial<RateLimiterConfig>): void {
        this.config = { ...this.config, ...newConfig };
        
        // 토큰 수 조정
        if (newConfig.bucketCapacity || newConfig.maxRequests) {
            const newCapacity = newConfig.bucketCapacity || newConfig.maxRequests;
            this.tokens = Math.min(this.tokens, newCapacity || this.tokens);
        }
    }

    /**
     * 동적 속도 조정
     */
    adjustRate(newRate: number, reason: string = 'manual'): boolean {
        if (newRate < this.config.minRate || newRate > this.config.maxRate) {
            return false;
        }

        const previousRate = this.config.refillRate;
        this.config.refillRate = newRate;
        
        // 조정 히스토리 기록
        this.metrics.ratePadjustmentHistory.push({
            timestamp: Date.now(),
            previousRate,
            newRate,
            reason
        });
        
        // 히스토리 크기 제한
        if (this.metrics.ratePadjustmentHistory.length > 100) {
            this.metrics.ratePadjustmentHistory = this.metrics.ratePadjustmentHistory.slice(-100);
        }

        this.emitEvent({
            type: 'RATE_ADJUSTED',
            rateLimiter: this.config.name,
            timestamp: Date.now(),
            data: { previousRate, newRate, reason }
        });

        return true;
    }

    /**
     * 이벤트 리스너 관리
     */
    addEventListener(listener: (event: RateLimiterEvent) => void): void {
        this.eventListeners.push(listener);
    }

    removeEventListener(listener: (event: RateLimiterEvent) => void): void {
        const index = this.eventListeners.indexOf(listener);
        if (index > -1) {
            this.eventListeners.splice(index, 1);
        }
    }

    /**
     * 정리
     */
    dispose(): void {
        if (this.refillTimer) {
            clearInterval(this.refillTimer);
        }
        
        if (this.metricsTimer) {
            clearInterval(this.metricsTimer);
        }
        
        // 큐된 요청들 거부
        this.requestQueue.forEach(queuedRequest => {
            queuedRequest.reject(new RateLimiterException('속도 제한기가 폐기됨'));
        });
        
        this.requestQueue = [];
        this.eventListeners = [];
    }

    /**
     * 프라이빗 메소드들
     */

    private getDefaultConfig(): RateLimiterConfig {
        return {
            name: 'default',
            algorithm: 'token_bucket',
            enabled: true,
            maxRequests: 100,
            windowSize: 60000, // 1분
            refillRate: 10, // 10 tokens per second
            bucketCapacity: 100,
            tokensPerRefill: 1,
            subWindows: 10,
            precision: 1000,
            rejectExcess: true,
            queueExcess: false,
            maxQueueSize: 50,
            warmupPeriod: 30000, // 30초
            cooldownPeriod: 60000, // 1분
            enableMetrics: true,
            metricsWindow: 300000, // 5분
            dynamicAdjustment: false,
            minRate: 1,
            maxRate: 1000,
            adjustmentFactor: 0.1
        };
    }

    private initializeMetrics(): RateLimiterMetrics {
        return {
            currentRate: this.config.refillRate,
            availableTokens: this.tokens,
            queueSize: 0,
            totalRequests: 0,
            allowedRequests: 0,
            rejectedRequests: 0,
            queuedRequests: 0,
            allowanceRate: 1,
            rejectionRate: 0,
            queueUtilization: 0,
            averageWaitTime: 0,
            maxWaitTime: 0,
            throughput: 0,
            requestHistory: [],
            ratePadjustmentHistory: []
        };
    }

    private isWarmingUp(): boolean {
        const warmupEnd = (this.metrics.lastReset || 0) + this.config.warmupPeriod;
        return Date.now() < warmupEnd;
    }

    private async handleWarmupRequest(tokens: number): Promise<RateLimiterResult> {
        // 워밍업 중에는 제한된 속도로 요청 허용
        const warmupRate = this.config.refillRate * 0.5; // 50% 속도
        const result = await this.tokenBucketAcquire(tokens, warmupRate);
        
        if (Date.now() >= (this.metrics.lastReset || 0) + this.config.warmupPeriod) {
            this.emitEvent({
                type: 'WARMUP_COMPLETE',
                rateLimiter: this.config.name,
                timestamp: Date.now(),
                data: { normalRate: this.config.refillRate }
            });
        }
        
        return result;
    }

    private async tokenBucketAcquire(tokens: number, customRate?: number): Promise<RateLimiterResult> {
        this.refillTokens(customRate);
        
        if (this.tokens >= tokens) {
            this.tokens -= tokens;
            this.recordRequest(tokens, true);
            
            this.emitEvent({
                type: 'REQUEST_ALLOWED',
                rateLimiter: this.config.name,
                timestamp: Date.now(),
                data: { tokens, remaining: this.tokens }
            });

            return {
                allowed: true,
                tokensRemaining: this.tokens,
                waitTime: 0
            };
        }

        this.recordRequest(tokens, false);
        
        if (this.tokens === 0) {
            this.emitEvent({
                type: 'BUCKET_EMPTY',
                rateLimiter: this.config.name,
                timestamp: Date.now(),
                data: { requestedTokens: tokens }
            });
        }

        const waitTime = this.calculateWaitTime(tokens);
        
        this.emitEvent({
            type: 'REQUEST_REJECTED',
            rateLimiter: this.config.name,
            timestamp: Date.now(),
            data: { tokens, waitTime, reason: 'insufficient_tokens' }
        });

        return {
            allowed: false,
            tokensRemaining: this.tokens,
            retryAfter: waitTime,
            waitTime
        };
    }

    private async leakyBucketAcquire(tokens: number): Promise<RateLimiterResult> {
        // 리키 버킷은 일정한 속도로 토큰을 누출
        const now = Date.now();
        const timeSinceLastLeak = now - this.lastRefill;
        const tokensToLeak = Math.floor(timeSinceLastLeak / 1000 * this.config.refillRate);
        
        if (tokensToLeak > 0) {
            this.tokens = Math.max(0, this.tokens - tokensToLeak);
            this.lastRefill = now;
        }

        const maxCapacity = this.config.bucketCapacity || this.config.maxRequests;
        
        if (this.tokens + tokens <= maxCapacity) {
            this.tokens += tokens;
            this.recordRequest(tokens, true);
            
            return {
                allowed: true,
                tokensRemaining: maxCapacity - this.tokens,
                waitTime: 0
            };
        }

        this.recordRequest(tokens, false);
        
        const waitTime = this.calculateWaitTime(tokens);
        
        return {
            allowed: false,
            tokensRemaining: maxCapacity - this.tokens,
            retryAfter: waitTime,
            waitTime
        };
    }

    private async slidingWindowAcquire(tokens: number): Promise<RateLimiterResult> {
        const now = Date.now();
        const windowStart = now - this.config.windowSize;
        
        // 오래된 윈도우 정리
        for (const [timestamp] of this.slidingWindow) {
            if (timestamp < windowStart) {
                this.slidingWindow.delete(timestamp);
            }
        }
        
        // 현재 윈도우의 요청 수 계산
        let currentRequests = 0;
        for (const count of this.slidingWindow.values()) {
            currentRequests += count;
        }
        
        if (currentRequests + tokens <= this.config.maxRequests) {
            // 현재 시간 슬롯에 요청 추가
            const timeSlot = Math.floor(now / (this.config.precision || 1000)) * (this.config.precision || 1000);
            const existingCount = this.slidingWindow.get(timeSlot) || 0;
            this.slidingWindow.set(timeSlot, existingCount + tokens);
            
            this.recordRequest(tokens, true);
            
            return {
                allowed: true,
                tokensRemaining: this.config.maxRequests - currentRequests - tokens,
                waitTime: 0
            };
        }

        this.recordRequest(tokens, false);
        
        const waitTime = this.calculateSlidingWindowWaitTime();
        
        return {
            allowed: false,
            tokensRemaining: Math.max(0, this.config.maxRequests - currentRequests),
            retryAfter: waitTime,
            waitTime
        };
    }

    private async fixedWindowAcquire(tokens: number): Promise<RateLimiterResult> {
        const now = Date.now();
        const currentWindow = Math.floor(now / this.config.windowSize) * this.config.windowSize;
        
        // 새 윈도우인지 확인
        if (!this.slidingWindow.has(currentWindow)) {
            this.slidingWindow.clear();
            this.slidingWindow.set(currentWindow, 0);
        }
        
        const currentRequests = this.slidingWindow.get(currentWindow) || 0;
        
        if (currentRequests + tokens <= this.config.maxRequests) {
            this.slidingWindow.set(currentWindow, currentRequests + tokens);
            this.recordRequest(tokens, true);
            
            return {
                allowed: true,
                tokensRemaining: this.config.maxRequests - currentRequests - tokens,
                resetTime: currentWindow + this.config.windowSize,
                waitTime: 0
            };
        }

        this.recordRequest(tokens, false);
        
        const resetTime = currentWindow + this.config.windowSize;
        const waitTime = resetTime - now;
        
        return {
            allowed: false,
            tokensRemaining: Math.max(0, this.config.maxRequests - currentRequests),
            resetTime,
            retryAfter: waitTime,
            waitTime
        };
    }

    private async queueRequest(tokens: number): Promise<RateLimiterResult> {
        if (this.requestQueue.length >= this.config.maxQueueSize) {
            this.recordRequest(tokens, false);
            
            this.emitEvent({
                type: 'REQUEST_REJECTED',
                rateLimiter: this.config.name,
                timestamp: Date.now(),
                data: { tokens, reason: 'queue_full' }
            });
            
            return {
                allowed: false,
                tokensRemaining: this.tokens,
                retryAfter: this.calculateWaitTime(tokens),
                waitTime: this.calculateWaitTime(tokens)
            };
        }

        return new Promise<RateLimiterResult>((resolve, reject) => {
            const queuedRequest: QueuedRequest = {
                tokens,
                resolve,
                reject,
                timestamp: Date.now()
            };

            this.requestQueue.push(queuedRequest);
            this.metrics.queuedRequests++;
            
            this.emitEvent({
                type: 'REQUEST_QUEUED',
                rateLimiter: this.config.name,
                timestamp: Date.now(),
                data: { tokens, queuePosition: this.requestQueue.length }
            });
        });
    }

    private refillTokens(customRate?: number): void {
        const now = Date.now();
        const timeSinceRefill = now - this.lastRefill;
        const rate = customRate || this.config.refillRate;
        const tokensToAdd = Math.floor(timeSinceRefill / 1000 * rate);
        
        if (tokensToAdd > 0) {
            const maxCapacity = this.config.bucketCapacity || this.config.maxRequests;
            const previousTokens = this.tokens;
            
            this.tokens = Math.min(this.tokens + tokensToAdd, maxCapacity);
            this.lastRefill = now;
            this.metrics.lastRefill = now;
            
            // 토큰 추가 시 큐된 요청 처리
            if (this.tokens > previousTokens) {
                this.processQueue();
            }
        }
    }

    private processQueue(): void {
        while (this.requestQueue.length > 0 && this.tokens > 0) {
            const queuedRequest = this.requestQueue[0];
            
            if (this.tokens >= queuedRequest.tokens) {
                this.tokens -= queuedRequest.tokens;
                this.requestQueue.shift();
                
                const waitTime = Date.now() - queuedRequest.timestamp;
                this.recordRequest(queuedRequest.tokens, true, waitTime);
                
                queuedRequest.resolve({
                    allowed: true,
                    tokensRemaining: this.tokens,
                    waitTime
                });
            } else {
                break;
            }
        }
    }

    private calculateWaitTime(tokens: number): number {
        const tokensNeeded = tokens - this.tokens;
        const waitTime = (tokensNeeded / this.config.refillRate) * 1000;
        return Math.max(0, waitTime);
    }

    private calculateSlidingWindowWaitTime(): number {
        // 가장 오래된 요청이 윈도우에서 나갈 때까지의 시간
        const oldestTimestamp = Math.min(...Array.from(this.slidingWindow.keys()));
        const windowEnd = oldestTimestamp + this.config.windowSize;
        return Math.max(0, windowEnd - Date.now());
    }

    private recordRequest(tokens: number, allowed: boolean, waitTime?: number): void {
        this.metrics.totalRequests++;
        
        if (allowed) {
            this.metrics.allowedRequests++;
        } else {
            this.metrics.rejectedRequests++;
        }
        
        const historyEntry: RequestHistoryEntry = {
            timestamp: Date.now(),
            allowed,
            tokens: this.tokens,
            waitTime
        };
        
        this.requestHistory.push(historyEntry);
        
        // 히스토리 크기 제한
        if (this.requestHistory.length > 1000) {
            this.requestHistory = this.requestHistory.slice(-1000);
        }
        
        this.metrics.lastRequest = Date.now();
    }

    private startRefillTimer(): void {
        const refillInterval = 100; // 100ms마다 리필 확인
        
        this.refillTimer = setInterval(() => {
            this.refillTokens();
        }, refillInterval);
    }

    private startMetricsCollection(): void {
        this.metricsTimer = setInterval(() => {
            this.updateMetrics();
            this.performDynamicAdjustment();
        }, 5000); // 5초마다 메트릭 업데이트
    }

    private updateMetrics(): void {
        this.metrics.availableTokens = this.tokens;
        this.metrics.queueSize = this.requestQueue.length;
        this.metrics.currentRate = this.config.refillRate;
        
        const totalRequests = this.metrics.totalRequests;
        if (totalRequests > 0) {
            this.metrics.allowanceRate = this.metrics.allowedRequests / totalRequests;
            this.metrics.rejectionRate = this.metrics.rejectedRequests / totalRequests;
        }
        
        this.metrics.queueUtilization = this.requestQueue.length / this.config.maxQueueSize;
        
        // 처리량 계산 (최근 1분간)
        const oneMinuteAgo = Date.now() - 60000;
        const recentRequests = this.requestHistory.filter(entry => 
            entry.timestamp >= oneMinuteAgo && entry.allowed
        );
        this.metrics.throughput = recentRequests.length / 60;
        
        // 평균 대기 시간 계산
        const waitTimes = this.requestHistory
            .filter(entry => entry.waitTime !== undefined)
            .map(entry => entry.waitTime!);
            
        if (waitTimes.length > 0) {
            this.metrics.averageWaitTime = waitTimes.reduce((a, b) => a + b, 0) / waitTimes.length;
            this.metrics.maxWaitTime = Math.max(...waitTimes);
        }
        
        // 메트릭 히스토리 업데이트
        this.metrics.requestHistory = this.requestHistory.slice(-100);
    }

    private performDynamicAdjustment(): void {
        if (!this.config.dynamicAdjustment) {
            return;
        }

        const utilizationRate = this.metrics.queueUtilization;
        const rejectionRate = this.metrics.rejectionRate;
        
        let adjustment = 0;
        let reason = '';
        
        // 큐 사용률이 높으면 속도 증가
        if (utilizationRate > 0.8) {
            adjustment = this.config.adjustmentFactor;
            reason = 'high_queue_utilization';
        }
        // 거부율이 높으면 속도 증가
        else if (rejectionRate > 0.2) {
            adjustment = this.config.adjustmentFactor;
            reason = 'high_rejection_rate';
        }
        // 사용률이 낮으면 속도 감소
        else if (utilizationRate < 0.1 && rejectionRate < 0.01) {
            adjustment = -this.config.adjustmentFactor;
            reason = 'low_utilization';
        }
        
        if (adjustment !== 0) {
            const newRate = this.config.refillRate * (1 + adjustment);
            this.adjustRate(newRate, reason);
        }
    }

    private emitEvent(event: RateLimiterEvent): void {
        this.eventListeners.forEach(listener => {
            try {
                listener(event);
            } catch (error) {
                console.error('속도 제한기 이벤트 리스너 오류:', error);
            }
        });
    }
}

/**
 * 큐된 요청 인터페이스
 */
interface QueuedRequest {
    tokens: number;
    resolve: (result: RateLimiterResult) => void;
    reject: (error: Error) => void;
    timestamp: number;
}

/**
 * 속도 제한기 매니저
 */
export class RateLimiterManager {
    private rateLimiters = new Map<string, RateLimiter>();
    private globalConfig: Partial<RateLimiterConfig> = {};

    constructor(globalConfig: Partial<RateLimiterConfig> = {}) {
        this.globalConfig = globalConfig;
    }

    /**
     * 속도 제한기 생성/조회
     */
    getRateLimiter(name: string, config?: Partial<RateLimiterConfig>): RateLimiter {
        if (!this.rateLimiters.has(name)) {
            const fullConfig = {
                ...this.globalConfig,
                ...config,
                name
            } as RateLimiterConfig;
            
            const rateLimiter = new RateLimiter(fullConfig);
            this.rateLimiters.set(name, rateLimiter);
        }

        return this.rateLimiters.get(name)!;
    }

    /**
     * 모든 속도 제한기 조회
     */
    getAllRateLimiters(): Map<string, RateLimiter> {
        return new Map(this.rateLimiters);
    }

    /**
     * 속도 제한기 제거
     */
    removeRateLimiter(name: string): boolean {
        const rateLimiter = this.rateLimiters.get(name);
        if (rateLimiter) {
            rateLimiter.dispose();
            return this.rateLimiters.delete(name);
        }
        return false;
    }

    /**
     * 전체 메트릭 조회
     */
    getAllMetrics(): { [name: string]: RateLimiterMetrics } {
        const metrics: { [name: string]: RateLimiterMetrics } = {};
        
        this.rateLimiters.forEach((rateLimiter, name) => {
            metrics[name] = rateLimiter.getMetrics();
        });

        return metrics;
    }

    /**
     * 전체 리셋
     */
    resetAll(): void {
        this.rateLimiters.forEach(rateLimiter => {
            rateLimiter.reset();
        });
    }

    /**
     * 정리
     */
    dispose(): void {
        this.rateLimiters.forEach(rateLimiter => {
            rateLimiter.dispose();
        });
        this.rateLimiters.clear();
    }
}

/**
 * 속도 제한기 예외 클래스
 */
export class RateLimiterException extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'RateLimiterException';
    }
}

/**
 * 속도 제한기 데코레이터
 */
export function RateLimiterDecorator(
    name: string,
    config?: Partial<RateLimiterConfig>
) {
    return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
        const originalMethod = descriptor.value;
        const manager = new RateLimiterManager();
        
        descriptor.value = async function (...args: any[]) {
            const rateLimiter = manager.getRateLimiter(name, config);
            const result = await rateLimiter.tryAcquire();
            
            if (result.allowed) {
                return await originalMethod.apply(this, args);
            } else {
                throw new RateLimiterException(`속도 제한 초과: ${name}`);
            }
        };
        
        return descriptor;
    };
}