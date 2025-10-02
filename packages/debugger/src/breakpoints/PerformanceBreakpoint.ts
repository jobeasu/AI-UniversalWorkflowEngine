/**
 * PerformanceBreakpoint.ts
 * 성능 임계값 기반 브레이크포인트 시스템
 * 실행 성능이 특정 임계값을 초과할 때 자동으로 실행을 중단
 */

import { EventEmitter } from 'events';
import { Logger } from '../utils/SimpleLogger';

export interface PerformanceBreakpointConfig {
    nodeId: string;
    thresholdType: 'execution_time' | 'memory_usage' | 'cpu_usage' | 'throughput' | 'error_rate';
    thresholdValue: number;
    thresholdUnit: 'ms' | 'mb' | 'percent' | 'ops_per_sec' | 'errors_per_min';
    comparisonOperator: '>' | '>=' | '<' | '<=';
    measurementWindow: number; // 측정 윈도우 (ms)
    isActive: boolean;
    description?: string;
    alertThreshold?: number; // 경고 임계값
}

export interface PerformanceMetrics {
    nodeId: string;
    timestamp: Date;
    executionTime: number; // ms
    memoryUsage: number; // MB
    cpuUsage: number; // %
    throughput: number; // operations per second
    errorRate: number; // errors per minute
    customMetrics?: Record<string, number>;
}

export interface PerformanceMeasurement {
    metrics: PerformanceMetrics;
    threshold: number;
    actualValue: number;
    isThresholdExceeded: boolean;
    measurementWindow: Array<PerformanceMetrics>;
}

export class PerformanceBreakpoint extends EventEmitter {
    private config: PerformanceBreakpointConfig;
    private logger: Logger;
    private metricsHistory: PerformanceMetrics[] = [];
    private hitCount = 0;
    private lastHitTime?: Date;
    private measurementInterval?: NodeJS.Timeout;
    private currentMeasurement?: PerformanceMeasurement;

    constructor(config: PerformanceBreakpointConfig) {
        super();
        this.config = { ...config };
        this.logger = new Logger(`PerformanceBreakpoint:${config.nodeId}`);
        this.logger.info(`성능 브레이크포인트 생성: ${config.description || `${config.thresholdType} ${config.comparisonOperator} ${config.thresholdValue}${config.thresholdUnit}`}`);
        
        this.startMeasurement();
    }

    /**
     * 성능 측정 시작
     */
    private startMeasurement(): void {
        if (this.measurementInterval) {
            clearInterval(this.measurementInterval);
        }

        this.measurementInterval = setInterval(() => {
            if (this.config.isActive) {
                this.collectMetrics();
            }
        }, Math.min(this.config.measurementWindow / 10, 1000)); // 측정 윈도우의 1/10 또는 최대 1초
    }

    /**
     * 성능 메트릭 수집
     */
    private async collectMetrics(): Promise<void> {
        try {
            const metrics = await this.gatherPerformanceMetrics();
            this.metricsHistory.push(metrics);

            // 히스토리 크기 제한
            const maxHistorySize = Math.max(100, this.config.measurementWindow / 1000 * 2);
            if (this.metricsHistory.length > maxHistorySize) {
                this.metricsHistory = this.metricsHistory.slice(-Math.floor(maxHistorySize / 2));
            }

            // 성능 임계값 확인
            await this.checkPerformanceThreshold(metrics);

        } catch (error) {
            this.logger.error('성능 메트릭 수집 중 오류:', error);
        }
    }

    /**
     * 시스템 성능 메트릭 수집
     */
    private async gatherPerformanceMetrics(): Promise<PerformanceMetrics> {
        const timestamp = new Date();
        
        // 기본 메트릭 수집
        const executionTime = await this.measureExecutionTime();
        const memoryUsage = await this.measureMemoryUsage();
        const cpuUsage = await this.measureCpuUsage();
        const throughput = await this.measureThroughput();
        const errorRate = await this.measureErrorRate();

        return {
            nodeId: this.config.nodeId,
            timestamp,
            executionTime,
            memoryUsage,
            cpuUsage,
            throughput,
            errorRate
        };
    }

    /**
     * 실행 시간 측정
     */
    private async measureExecutionTime(): Promise<number> {
        // 최근 실행들의 평균 실행 시간 계산
        const recentMetrics = this.getRecentMetrics(this.config.measurementWindow);
        if (recentMetrics.length === 0) {
            return 0;
        }

        const totalTime = recentMetrics.reduce((sum, m) => sum + m.executionTime, 0);
        return totalTime / recentMetrics.length;
    }

    /**
     * 메모리 사용량 측정
     */
    private async measureMemoryUsage(): Promise<number> {
        try {
            if (typeof process !== 'undefined' && process.memoryUsage) {
                const memory = process.memoryUsage();
                return memory.heapUsed / 1024 / 1024; // MB로 변환
            } else if (typeof performance !== 'undefined' && (performance as any).memory) {
                const memory = (performance as any).memory;
                return memory.usedJSHeapSize / 1024 / 1024; // MB로 변환
            }
            return 0;
        } catch (error) {
            this.logger.warn('메모리 사용량 측정 실패:', error);
            return 0;
        }
    }

    /**
     * CPU 사용률 측정
     */
    private async measureCpuUsage(): Promise<number> {
        try {
            if (typeof process !== 'undefined' && process.cpuUsage) {
                const usage = process.cpuUsage();
                const totalUsage = usage.user + usage.system;
                // 마이크로초를 밀리초로 변환하고 백분율로 계산
                return (totalUsage / 1000) / this.config.measurementWindow * 100;
            }
            return 0;
        } catch (error) {
            this.logger.warn('CPU 사용량 측정 실패:', error);
            return 0;
        }
    }

    /**
     * 처리량 측정
     */
    private async measureThroughput(): Promise<number> {
        const recentMetrics = this.getRecentMetrics(this.config.measurementWindow);
        if (recentMetrics.length < 2) {
            return 0;
        }

        const lastMetric = recentMetrics[recentMetrics.length - 1];
        const firstMetric = recentMetrics[0];
        
        if (!lastMetric || !firstMetric) {
            return 0;
        }
        
        const timeSpan = lastMetric.timestamp.getTime() - firstMetric.timestamp.getTime();
        
        if (timeSpan === 0) {
            return 0;
        }

        // 초당 작업 수 계산
        return (recentMetrics.length * 1000) / timeSpan;
    }

    /**
     * 에러율 측정
     */
    private async measureErrorRate(): Promise<number> {
        // 실제 구현에서는 에러 카운터나 로그를 통해 측정
        // 여기서는 시뮬레이션을 위한 기본값
        return 0;
    }

    /**
     * 성능 임계값 확인
     */
    private async checkPerformanceThreshold(metrics: PerformanceMetrics): Promise<void> {
        const actualValue = this.getMetricValue(metrics, this.config.thresholdType);
        const threshold = this.config.thresholdValue;
        
        let isThresholdExceeded = false;

        switch (this.config.comparisonOperator) {
            case '>':
                isThresholdExceeded = actualValue > threshold;
                break;
            case '>=':
                isThresholdExceeded = actualValue >= threshold;
                break;
            case '<':
                isThresholdExceeded = actualValue < threshold;
                break;
            case '<=':
                isThresholdExceeded = actualValue <= threshold;
                break;
        }

        // 측정 데이터 저장
        this.currentMeasurement = {
            metrics,
            threshold,
            actualValue,
            isThresholdExceeded,
            measurementWindow: this.getRecentMetrics(this.config.measurementWindow)
        };

        // 경고 임계값 확인
        if (this.config.alertThreshold) {
            const alertValue = this.config.alertThreshold;
            let shouldAlert = false;

            switch (this.config.comparisonOperator) {
                case '>':
                case '>=':
                    shouldAlert = actualValue >= alertValue && actualValue < threshold;
                    break;
                case '<':
                case '<=':
                    shouldAlert = actualValue <= alertValue && actualValue > threshold;
                    break;
            }

            if (shouldAlert) {
                this.emit('performanceAlert', {
                    breakpointId: this.getId(),
                    measurement: this.currentMeasurement,
                    alertLevel: 'warning'
                });
            }
        }

        // 브레이크포인트 트리거 확인
        if (isThresholdExceeded) {
            this.hitCount++;
            this.lastHitTime = new Date();

            this.logger.warn(`성능 임계값 초과: ${this.config.thresholdType} = ${actualValue}${this.config.thresholdUnit} ${this.config.comparisonOperator} ${threshold}${this.config.thresholdUnit}`);

            this.emit('performanceBreakpointHit', {
                breakpointId: this.getId(),
                measurement: this.currentMeasurement,
                hitCount: this.hitCount,
                timestamp: new Date()
            });
        }
    }

    /**
     * 메트릭에서 특정 값 추출
     */
    private getMetricValue(metrics: PerformanceMetrics, type: PerformanceBreakpointConfig['thresholdType']): number {
        switch (type) {
            case 'execution_time':
                return metrics.executionTime;
            case 'memory_usage':
                return metrics.memoryUsage;
            case 'cpu_usage':
                return metrics.cpuUsage;
            case 'throughput':
                return metrics.throughput;
            case 'error_rate':
                return metrics.errorRate;
            default:
                return 0;
        }
    }

    /**
     * 최근 메트릭 반환
     */
    private getRecentMetrics(windowMs: number): PerformanceMetrics[] {
        const cutoffTime = new Date(Date.now() - windowMs);
        return this.metricsHistory.filter(m => m.timestamp >= cutoffTime);
    }

    /**
     * 외부에서 성능 메트릭 추가
     */
    addPerformanceMetric(metrics: Partial<PerformanceMetrics>): void {
        const fullMetrics: PerformanceMetrics = {
            nodeId: this.config.nodeId,
            timestamp: new Date(),
            executionTime: 0,
            memoryUsage: 0,
            cpuUsage: 0,
            throughput: 0,
            errorRate: 0,
            ...metrics
        };

        this.metricsHistory.push(fullMetrics);
        this.checkPerformanceThreshold(fullMetrics);
    }

    /**
     * 브레이크포인트 ID 반환
     */
    getId(): string {
        return `performance_${this.config.nodeId}_${this.config.thresholdType}`;
    }

    /**
     * 브레이크포인트 설정 업데이트
     */
    updateConfig(newConfig: Partial<PerformanceBreakpointConfig>): void {
        this.config = { ...this.config, ...newConfig };
        this.logger.info('성능 브레이크포인트 설정 업데이트됨');
        this.emit('configUpdated', this.config);
        
        // 측정 간격 재설정
        this.startMeasurement();
    }

    /**
     * 브레이크포인트 활성화/비활성화
     */
    setActive(active: boolean): void {
        this.config.isActive = active;
        this.logger.info(`성능 브레이크포인트 ${active ? '활성화' : '비활성화'}됨`);
        this.emit('activeStateChanged', active);
        
        if (active) {
            this.startMeasurement();
        } else if (this.measurementInterval) {
            clearInterval(this.measurementInterval);
            this.measurementInterval = undefined;
        }
    }

    /**
     * 히트 카운트 초기화
     */
    resetHitCount(): void {
        this.hitCount = 0;
        this.lastHitTime = undefined;
        this.logger.info('히트 카운트 초기화됨');
        this.emit('hitCountReset');
    }

    /**
     * 메트릭 히스토리 초기화
     */
    clearMetricsHistory(): void {
        this.metricsHistory = [];
        this.logger.info('메트릭 히스토리 초기화됨');
        this.emit('metricsHistoryCleared');
    }

    /**
     * 현재 성능 상태 반환
     */
    getCurrentPerformanceState(): {
        latestMetrics?: PerformanceMetrics;
        currentMeasurement?: PerformanceMeasurement;
        isThresholdCurrentlyExceeded: boolean;
        recentAverages: Record<string, number>;
    } {
        const latestMetrics = this.metricsHistory[this.metricsHistory.length - 1];
        const recentMetrics = this.getRecentMetrics(this.config.measurementWindow);
        
        const recentAverages = recentMetrics.length > 0 ? {
            executionTime: recentMetrics.reduce((sum, m) => sum + m.executionTime, 0) / recentMetrics.length,
            memoryUsage: recentMetrics.reduce((sum, m) => sum + m.memoryUsage, 0) / recentMetrics.length,
            cpuUsage: recentMetrics.reduce((sum, m) => sum + m.cpuUsage, 0) / recentMetrics.length,
            throughput: recentMetrics.reduce((sum, m) => sum + m.throughput, 0) / recentMetrics.length,
            errorRate: recentMetrics.reduce((sum, m) => sum + m.errorRate, 0) / recentMetrics.length
        } : {
            executionTime: 0,
            memoryUsage: 0,
            cpuUsage: 0,
            throughput: 0,
            errorRate: 0
        };

        return {
            latestMetrics,
            currentMeasurement: this.currentMeasurement,
            isThresholdCurrentlyExceeded: this.currentMeasurement?.isThresholdExceeded || false,
            recentAverages
        };
    }

    /**
     * 브레이크포인트 통계 반환
     */
    getStatistics(): {
        hitCount: number;
        lastHitTime?: Date;
        metricsCount: number;
        measurementWindow: number;
        thresholdType: string;
        thresholdValue: number;
        averageMetricValue: number;
    } {
        const recentMetrics = this.getRecentMetrics(this.config.measurementWindow);
        const averageMetricValue = recentMetrics.length > 0
            ? recentMetrics.reduce((sum, m) => sum + this.getMetricValue(m, this.config.thresholdType), 0) / recentMetrics.length
            : 0;

        return {
            hitCount: this.hitCount,
            lastHitTime: this.lastHitTime,
            metricsCount: this.metricsHistory.length,
            measurementWindow: this.config.measurementWindow,
            thresholdType: this.config.thresholdType,
            thresholdValue: this.config.thresholdValue,
            averageMetricValue
        };
    }

    /**
     * 메트릭 히스토리 반환
     */
    getMetricsHistory(windowMs?: number): PerformanceMetrics[] {
        if (windowMs) {
            return this.getRecentMetrics(windowMs);
        }
        return [...this.metricsHistory];
    }

    /**
     * 현재 설정 반환
     */
    getConfig(): PerformanceBreakpointConfig {
        return { ...this.config };
    }

    /**
     * 브레이크포인트 제거
     */
    dispose(): void {
        if (this.measurementInterval) {
            clearInterval(this.measurementInterval);
            this.measurementInterval = undefined;
        }
        
        this.setActive(false);
        this.removeAllListeners();
        this.metricsHistory = [];
        this.logger.info('성능 브레이크포인트 제거됨');
    }
}