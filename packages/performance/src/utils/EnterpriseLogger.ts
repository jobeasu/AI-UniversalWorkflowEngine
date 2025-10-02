/**
 * EnterpriseLogger.ts
 * 엔터프라이즈급 로깅 시스템 (Performance 패키지용)
 * 성능 최적화된 구조화된 로깅, 메트릭 수집, 분석 기능
 */

import { EventEmitter } from 'events';
import { promises as fs } from 'fs';
import { dirname } from 'path';

export type LogLevel = 'TRACE' | 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'FATAL';
export type LogFormat = 'json' | 'text' | 'structured' | 'compact' | 'performance';

export interface PerformanceLogEntry {
    timestamp: Date;
    level: LogLevel;
    context: string;
    message: string;
    args?: any[];
    metadata?: Record<string, any>;
    correlationId?: string;
    performance?: {
        duration?: number;
        memory?: {
            used: number;
            peak: number;
            delta: number;
        };
        cpu?: {
            user: number;
            system: number;
        };
        throughput?: number;
        latency?: number;
        operations?: number;
    };
    metrics?: {
        counter?: Record<string, number>;
        gauge?: Record<string, number>;
        histogram?: Record<string, number[]>;
        timer?: Record<string, number>;
    };
    tags?: string[];
    traceId?: string;
    spanId?: string;
}

export interface PerformanceLoggerConfig {
    level: LogLevel;
    format: LogFormat;
    outputs: LogOutput[];
    context?: string;
    includeMetadata: boolean;
    includeStackTrace: boolean;
    performance: {
        enabled: boolean;
        includeMemory: boolean;
        includeCpu: boolean;
        includeGC: boolean;
        threshold: number; // ms
        trackThroughput: boolean;
        trackLatency: boolean;
    };
    metrics: {
        enabled: boolean;
        flushInterval: number;
        maxMetrics: number;
        aggregation: boolean;
    };
    sampling: {
        enabled: boolean;
        rate: number; // 0.0 to 1.0
        preserveErrors: boolean;
        preservePerformance: boolean;
    };
    buffer: {
        enabled: boolean;
        size: number;
        flushInterval: number; // ms
        flushOnLevel?: LogLevel;
        compression: boolean;
    };
    analysis: {
        enabled: boolean;
        patternDetection: boolean;
        anomalyDetection: boolean;
        trending: boolean;
        alerting: boolean;
    };
}

export interface LogOutput {
    type: 'console' | 'file' | 'memory' | 'metrics' | 'custom';
    config: any;
    filter?: LogFilter;
    formatter?: LogFormatter;
}

export interface LogFilter {
    levels?: LogLevel[];
    contexts?: string[];
    tags?: string[];
    minLevel?: LogLevel;
    maxLevel?: LogLevel;
    performanceThreshold?: number;
    customFilter?: (entry: PerformanceLogEntry) => boolean;
}

export interface LogFormatter {
    format(entry: PerformanceLogEntry): string;
}

export interface PerformanceMetrics {
    totalLogs: number;
    logsByLevel: Record<LogLevel, number>;
    logsByContext: Record<string, number>;
    averageLogsPerSecond: number;
    errorRate: number;
    performance: {
        averageProcessingTime: number;
        p95ProcessingTime: number;
        p99ProcessingTime: number;
        bufferUtilization: number;
        outputLatency: Record<string, number>;
        throughputTrend: number[];
        latencyTrend: number[];
    };
    memory: {
        current: number;
        peak: number;
        average: number;
        gcCount: number;
        gcTime: number;
    };
    sampling: {
        sampledLogs: number;
        droppedLogs: number;
        samplingRate: number;
    };
    analysis: {
        patterns: Array<{
            pattern: string;
            frequency: number;
            severity: LogLevel;
        }>;
        anomalies: Array<{
            timestamp: Date;
            metric: string;
            value: number;
            threshold: number;
        }>;
    };
}

/**
 * 로그 레벨 매핑 (숫자가 높을수록 중요)
 */
const LOG_LEVELS: Record<LogLevel, number> = {
    TRACE: 0,
    DEBUG: 1,
    INFO: 2,
    WARN: 3,
    ERROR: 4,
    FATAL: 5
};

/**
 * 성능 최적화된 엔터프라이즈 로거
 */
export class PerformanceEnterpriseLogger extends EventEmitter {
    private readonly config: PerformanceLoggerConfig;
    private readonly context: string;
    private readonly buffer: PerformanceLogEntry[] = [];
    private readonly metricsBuffer = new Map<string, any>();
    private flushTimer?: NodeJS.Timeout;
    private metricsTimer?: NodeJS.Timeout;
    private metrics: PerformanceMetrics;
    private correlationIdCounter = 0;
    private currentCorrelationId?: string;
    // private gcWatcher?: any; // 미사용으로 주석 처리
    private processingTimes: number[] = [];

    constructor(context: string, config: Partial<PerformanceLoggerConfig> = {}) {
        super();
        
        this.context = context;
        this.config = {
            level: 'INFO',
            format: 'performance',
            outputs: [{ type: 'console', config: {} }],
            includeMetadata: true,
            includeStackTrace: true,
            performance: {
                enabled: true,
                includeMemory: true,
                includeCpu: true,
                includeGC: true,
                threshold: 10,
                trackThroughput: true,
                trackLatency: true
            },
            metrics: {
                enabled: true,
                flushInterval: 10000,
                maxMetrics: 10000,
                aggregation: true
            },
            sampling: {
                enabled: false,
                rate: 1.0,
                preserveErrors: true,
                preservePerformance: true
            },
            buffer: {
                enabled: true,
                size: 1000,
                flushInterval: 1000,
                flushOnLevel: 'ERROR',
                compression: false
            },
            analysis: {
                enabled: true,
                patternDetection: true,
                anomalyDetection: true,
                trending: true,
                alerting: false
            },
            ...config
        };

        this.metrics = this.initializeMetrics();
        this.initializeBuffer();
        this.initializePerformanceMonitoring();
    }

    /**
     * 로그 메서드들
     */
    trace(message: string, ...args: any[]): void {
        this.log('TRACE', message, args);
    }

    debug(message: string, ...args: any[]): void {
        this.log('DEBUG', message, args);
    }

    info(message: string, ...args: any[]): void {
        this.log('INFO', message, args);
    }

    warn(message: string, ...args: any[]): void {
        this.log('WARN', message, args);
    }

    error(message: string, error?: Error, ...args: any[]): void {
        const allArgs = error ? [error, ...args] : args;
        this.log('ERROR', message, allArgs, error ? this.extractErrorInfo(error) : undefined);
    }

    fatal(message: string, error?: Error, ...args: any[]): void {
        const allArgs = error ? [error, ...args] : args;
        this.log('FATAL', message, allArgs, error ? this.extractErrorInfo(error) : undefined);
    }

    /**
     * 성능 로깅 특화 메서드들
     */
    logPerformance(operation: string, duration: number, metadata?: Record<string, any>): void {
        this.logStructured('INFO', `Performance: ${operation}`, {
            ...metadata,
            performance: {
                duration,
                operation,
                throughput: metadata?.['operations'] ? metadata['operations'] / (duration / 1000) : undefined
            }
        });
    }

    logMetrics(metrics: Record<string, number>, tags?: string[]): void {
        if (!this.config.metrics.enabled) return;

        for (const [key, value] of Object.entries(metrics)) {
            this.metricsBuffer.set(key, {
                value,
                timestamp: Date.now(),
                tags
            });
        }

        if (this.metricsBuffer.size >= this.config.metrics.maxMetrics) {
            this.flushMetrics();
        }
    }

    logThroughput(operation: string, count: number, duration: number): void {
        const throughput = count / (duration / 1000); // ops/sec
        this.logStructured('INFO', `Throughput: ${operation}`, {
            performance: {
                throughput,
                count,
                duration,
                operation
            }
        });
    }

    logLatency(operation: string, latency: number, percentiles?: Record<string, number>): void {
        this.logStructured('INFO', `Latency: ${operation}`, {
            performance: {
                latency,
                operation,
                percentiles
            }
        });
    }

    /**
     * 구조화된 로깅
     */
    logStructured(level: LogLevel, message: string, metadata: Record<string, any>, tags?: string[]): void {
        this.log(level, message, [], undefined, metadata, tags);
    }

    /**
     * 성능 타이머
     */
    startTimer(operation: string): PerformanceTimer {
        return new PerformanceTimer(this, operation);
    }

    /**
     * 상관 관계 ID 관리
     */
    setCorrelationId(id: string): void {
        this.currentCorrelationId = id;
    }

    generateCorrelationId(): string {
        const id = `perf-${this.context}-${++this.correlationIdCounter}-${Date.now()}`;
        this.currentCorrelationId = id;
        return id;
    }

    /**
     * 내부 로그 처리
     */
    private log(
        level: LogLevel,
        message: string,
        args: any[] = [],
        _errorInfo?: any,
        metadata?: Record<string, any>,
        tags?: string[]
    ): void {
        const startTime = process.hrtime.bigint();

        // 레벨 체크
        if (LOG_LEVELS[level] < LOG_LEVELS[this.config.level]) {
            return;
        }

        // 샘플링 체크
        if (this.config.sampling.enabled && !this.shouldSample(level, metadata)) {
            this.metrics.sampling.droppedLogs++;
            return;
        }

        // 성능 정보 수집
        const performanceInfo = this.config.performance.enabled ? 
            this.collectPerformanceInfo() : undefined;

        // 로그 엔트리 생성
        const entry: PerformanceLogEntry = {
            timestamp: new Date(),
            level,
            context: this.context,
            message,
            args,
            metadata,
            correlationId: this.currentCorrelationId,
            performance: performanceInfo,
            tags,
            traceId: this.generateTraceId(),
            spanId: this.generateSpanId()
        };

        // 메트릭 추출 및 저장
        if (this.config.metrics.enabled) {
            this.extractMetrics(entry);
        }

        // 통계 업데이트
        this.updateMetrics(entry, startTime);

        // 패턴 분석
        if (this.config.analysis.enabled) {
            this.analyzeEntry(entry);
        }

        // 버퍼링 또는 즉시 출력
        if (this.config.buffer.enabled) {
            this.addToBuffer(entry);
            
            // 즉시 플러시 조건 체크
            if (this.config.buffer.flushOnLevel && 
                LOG_LEVELS[level] >= LOG_LEVELS[this.config.buffer.flushOnLevel]) {
                this.flush();
            }
        } else {
            this.output(entry);
        }

        // 이벤트 발생
        this.emit('log', entry);
        this.emit(level.toLowerCase(), entry);
    }

    /**
     * 로그 출력
     */
    private async output(entry: PerformanceLogEntry): Promise<void> {
        for (const output of this.config.outputs) {
            try {
                // 필터 적용
                if (output.filter && !this.applyFilter(entry, output.filter)) {
                    continue;
                }

                // 포매팅
                const formattedEntry = output.formatter ? 
                    output.formatter.format(entry) : 
                    this.formatEntry(entry);

                // 출력 타입별 처리
                await this.executeOutput(output, formattedEntry, entry);

            } catch (error) {
                this.emit('outputError', { output: output.type, error, entry });
            }
        }
    }

    /**
     * 출력 실행
     */
    private async executeOutput(output: LogOutput, formattedEntry: string, entry: PerformanceLogEntry): Promise<void> {
        switch (output.type) {
            case 'console':
                this.outputToConsole(formattedEntry, entry.level);
                break;
            
            case 'file':
                await this.outputToFile(formattedEntry, output.config);
                break;

            case 'memory':
                this.outputToMemory(entry, output.config);
                break;
            
            case 'metrics':
                this.outputToMetrics(entry, output.config);
                break;
            
            case 'custom':
                if (output.config.handler) {
                    await output.config.handler(entry, formattedEntry);
                }
                break;
        }
    }

    /**
     * 출력 구현
     */
    private outputToConsole(message: string, level: LogLevel): void {
        switch (level) {
            case 'ERROR':
            case 'FATAL':
                console.error(message);
                break;
            case 'WARN':
                console.warn(message);
                break;
            default:
                console.log(message);
                break;
        }
    }

    private async outputToFile(message: string, config: any): Promise<void> {
        const filePath = config.path || './logs/performance.log';
        
        // 디렉토리 생성
        await fs.mkdir(dirname(filePath), { recursive: true });
        
        // 파일에 추가
        await fs.appendFile(filePath, message + '\n', 'utf8');
    }

    private outputToMemory(entry: PerformanceLogEntry, config: any): void {
        if (!config.store) {
            config.store = [];
        }
        
        config.store.push(entry);
        
        // 크기 제한
        if (config.maxSize && config.store.length > config.maxSize) {
            config.store.shift();
        }
    }

    private outputToMetrics(entry: PerformanceLogEntry, _config: any): void {
        if (entry.metrics) {
            for (const [type, values] of Object.entries(entry.metrics)) {
                this.emit('metrics', { type, values, timestamp: entry.timestamp });
            }
        }
    }

    /**
     * 엔트리 포매팅
     */
    private formatEntry(entry: PerformanceLogEntry): string {
        switch (this.config.format) {
            case 'json':
                return JSON.stringify(entry);
            
            case 'structured':
                return this.formatStructured(entry);
            
            case 'compact':
                return this.formatCompact(entry);
            
            case 'performance':
                return this.formatPerformance(entry);
            
            case 'text':
            default:
                return this.formatText(entry);
        }
    }

    private formatText(entry: PerformanceLogEntry): string {
        const timestamp = entry.timestamp.toISOString();
        const level = entry.level.padEnd(5);
        const context = entry.context.padEnd(15).substring(0, 15);
        
        let message = `${timestamp} [${level}] [${context}] ${entry.message}`;
        
        if (entry.performance?.duration) {
            message += ` (${entry.performance.duration}ms)`;
        }
        
        if (entry.correlationId) {
            message += ` [${entry.correlationId}]`;
        }
        
        return message;
    }

    private formatStructured(entry: PerformanceLogEntry): string {
        const data = {
            '@timestamp': entry.timestamp.toISOString(),
            '@level': entry.level,
            '@context': entry.context,
            '@message': entry.message,
            ...entry.metadata,
            ...(entry.correlationId && { '@correlation_id': entry.correlationId }),
            ...(entry.performance && { '@performance': entry.performance }),
            ...(entry.metrics && { '@metrics': entry.metrics }),
            ...(entry.tags && { '@tags': entry.tags }),
            ...(entry.traceId && { '@trace_id': entry.traceId }),
            ...(entry.spanId && { '@span_id': entry.spanId })
        };
        
        return JSON.stringify(data);
    }

    private formatCompact(entry: PerformanceLogEntry): string {
        const time = entry.timestamp.toISOString().substring(11, 23);
        const perf = entry.performance?.duration ? `${entry.performance.duration}ms` : '';
        return `${time} ${entry.level[0]} ${entry.context} ${entry.message} ${perf}`.trim();
    }

    private formatPerformance(entry: PerformanceLogEntry): string {
        const perf = entry.performance;
        if (!perf) {
            return this.formatText(entry);
        }

        const parts = [
            entry.timestamp.toISOString().substring(11, 23),
            entry.level[0],
            entry.context.substring(0, 10),
            entry.message.substring(0, 30)
        ];

        if (perf.duration) parts.push(`${perf.duration}ms`);
        if (perf.memory?.used) parts.push(`${Math.round(perf.memory.used / 1024 / 1024)}MB`);
        if (perf.throughput) parts.push(`${Math.round(perf.throughput)}/s`);
        if (perf.latency) parts.push(`L:${perf.latency}ms`);

        return parts.join(' ');
    }

    /**
     * 유틸리티 메서드들
     */
    private shouldSample(level: LogLevel, metadata?: Record<string, any>): boolean {
        // 오류는 항상 보존
        if (this.config.sampling.preserveErrors && LOG_LEVELS[level] >= LOG_LEVELS.ERROR) {
            return true;
        }

        // 성능 로그는 별도 보존 설정
        if (this.config.sampling.preservePerformance && 
            metadata?.['performance']) {
            return true;
        }

        return Math.random() < this.config.sampling.rate;
    }

    private applyFilter(entry: PerformanceLogEntry, filter: LogFilter): boolean {
        if (filter.levels && !filter.levels.includes(entry.level)) {
            return false;
        }
        
        if (filter.contexts && !filter.contexts.includes(entry.context)) {
            return false;
        }
        
        if (filter.tags && entry.tags && 
            !filter.tags.some(tag => entry.tags!.includes(tag))) {
            return false;
        }
        
        if (filter.minLevel && LOG_LEVELS[entry.level] < LOG_LEVELS[filter.minLevel]) {
            return false;
        }
        
        if (filter.maxLevel && LOG_LEVELS[entry.level] > LOG_LEVELS[filter.maxLevel]) {
            return false;
        }
        
        if (filter.performanceThreshold && 
            entry.performance?.duration && 
            entry.performance.duration < filter.performanceThreshold) {
            return false;
        }
        
        if (filter.customFilter && !filter.customFilter(entry)) {
            return false;
        }
        
        return true;
    }

    private collectPerformanceInfo(): any {
        const info: any = {};
        
        if (this.config.performance.includeMemory) {
            const memUsage = process.memoryUsage();
            info.memory = {
                used: Math.round(memUsage.heapUsed / 1024 / 1024), // MB
                total: Math.round(memUsage.heapTotal / 1024 / 1024), // MB
                external: Math.round(memUsage.external / 1024), // KB
                rss: Math.round(memUsage.rss / 1024 / 1024) // MB
            };
        }
        
        if (this.config.performance.includeCpu) {
            info.cpu = process.cpuUsage();
        }
        
        return info;
    }

    private extractMetrics(entry: PerformanceLogEntry): void {
        if (!entry.performance && !entry.metadata) return;

        const metrics: any = {};

        if (entry.performance?.duration) {
            if (!metrics.timer) metrics.timer = {};
            metrics.timer.duration = entry.performance.duration;
        }

        if (entry.performance?.throughput) {
            if (!metrics.gauge) metrics.gauge = {};
            metrics.gauge.throughput = entry.performance.throughput;
        }

        if (entry.performance?.memory?.used) {
            if (!metrics.gauge) metrics.gauge = {};
            metrics.gauge.memory_used = entry.performance.memory.used;
        }

        if (Object.keys(metrics).length > 0) {
            entry.metrics = metrics;
        }
    }

    private analyzeEntry(entry: PerformanceLogEntry): void {
        // 패턴 감지
        if (this.config.analysis.patternDetection) {
            this.detectPatterns(entry);
        }

        // 이상 감지
        if (this.config.analysis.anomalyDetection) {
            this.detectAnomalies(entry);
        }

        // 트렌드 분석
        if (this.config.analysis.trending) {
            this.updateTrends(entry);
        }
    }

    private detectPatterns(entry: PerformanceLogEntry): void {
        // 패턴 감지 로직 (간소화된 버전)
        const pattern = `${entry.level}:${entry.context}:${entry.message.substring(0, 20)}`;
        
        const existingPattern = this.metrics.analysis.patterns.find(p => p.pattern === pattern);
        if (existingPattern) {
            existingPattern.frequency++;
        } else {
            this.metrics.analysis.patterns.push({
                pattern,
                frequency: 1,
                severity: entry.level
            });
        }
    }

    private detectAnomalies(entry: PerformanceLogEntry): void {
        // 성능 이상 감지
        if (entry.performance?.duration && 
            entry.performance.duration > this.config.performance.threshold * 10) {
            this.metrics.analysis.anomalies.push({
                timestamp: entry.timestamp,
                metric: 'duration',
                value: entry.performance.duration,
                threshold: this.config.performance.threshold * 10
            });
        }
    }

    private updateTrends(entry: PerformanceLogEntry): void {
        // 처리량 트렌드
        if (entry.performance?.throughput) {
            this.metrics.performance.throughputTrend.push(entry.performance.throughput);
            if (this.metrics.performance.throughputTrend.length > 100) {
                this.metrics.performance.throughputTrend.shift();
            }
        }

        // 지연 시간 트렌드
        if (entry.performance?.latency) {
            this.metrics.performance.latencyTrend.push(entry.performance.latency);
            if (this.metrics.performance.latencyTrend.length > 100) {
                this.metrics.performance.latencyTrend.shift();
            }
        }
    }

    private extractErrorInfo(error: Error): any {
        return {
            name: error.name,
            message: error.message,
            stack: this.config.includeStackTrace ? error.stack : undefined,
            code: (error as any).code
        };
    }

    private updateMetrics(entry: PerformanceLogEntry, startTime: bigint): void {
        const processingTime = Number(process.hrtime.bigint() - startTime) / 1000000; // ms
        
        this.processingTimes.push(processingTime);
        if (this.processingTimes.length > 1000) {
            this.processingTimes.shift();
        }

        this.metrics.totalLogs++;
        this.metrics.logsByLevel[entry.level]++;
        this.metrics.logsByContext[entry.context] = (this.metrics.logsByContext[entry.context] || 0) + 1;
        
        // 평균 처리 시간 업데이트
        const totalLogs = this.metrics.totalLogs;
        this.metrics.performance.averageProcessingTime = 
            (this.metrics.performance.averageProcessingTime * (totalLogs - 1) + processingTime) / totalLogs;

        // 백분위수 계산
        if (this.processingTimes.length >= 20) {
            const sorted = [...this.processingTimes].sort((a, b) => a - b);
            this.metrics.performance.p95ProcessingTime = sorted[Math.floor(sorted.length * 0.95)] || 0;
            this.metrics.performance.p99ProcessingTime = sorted[Math.floor(sorted.length * 0.99)] || 0;
        }
        
        // 오류율 계산
        const errorLogs = this.metrics.logsByLevel.ERROR + this.metrics.logsByLevel.FATAL;
        this.metrics.errorRate = errorLogs / totalLogs;
        
        if (this.config.sampling.enabled) {
            this.metrics.sampling.sampledLogs++;
        }
    }

    private initializeMetrics(): PerformanceMetrics {
        return {
            totalLogs: 0,
            logsByLevel: {
                TRACE: 0,
                DEBUG: 0,
                INFO: 0,
                WARN: 0,
                ERROR: 0,
                FATAL: 0
            },
            logsByContext: {},
            averageLogsPerSecond: 0,
            errorRate: 0,
            performance: {
                averageProcessingTime: 0,
                p95ProcessingTime: 0,
                p99ProcessingTime: 0,
                bufferUtilization: 0,
                outputLatency: {},
                throughputTrend: [],
                latencyTrend: []
            },
            memory: {
                current: 0,
                peak: 0,
                average: 0,
                gcCount: 0,
                gcTime: 0
            },
            sampling: {
                sampledLogs: 0,
                droppedLogs: 0,
                samplingRate: this.config.sampling.rate
            },
            analysis: {
                patterns: [],
                anomalies: []
            }
        };
    }

    private initializeBuffer(): void {
        if (this.config.buffer.enabled) {
            this.flushTimer = setInterval(() => {
                this.flush();
            }, this.config.buffer.flushInterval);
        }

        if (this.config.metrics.enabled) {
            this.metricsTimer = setInterval(() => {
                this.flushMetrics();
            }, this.config.metrics.flushInterval);
        }
    }

    private initializePerformanceMonitoring(): void {
        if (this.config.performance.enabled && this.config.performance.includeGC) {
            // GC 모니터링 (Node.js v8+ 필요)
            try {
                const v8 = require('v8');
                if (v8.getHeapStatistics) {
                    setInterval(() => {
                        const stats = v8.getHeapStatistics();
                        this.metrics.memory.current = Math.round(stats.used_heap_size / 1024 / 1024);
                        this.metrics.memory.peak = Math.max(this.metrics.memory.peak, this.metrics.memory.current);
                    }, 5000);
                }
            } catch (error) {
                // v8 모듈을 사용할 수 없는 경우 무시
            }
        }
    }

    private addToBuffer(entry: PerformanceLogEntry): void {
        this.buffer.push(entry);
        
        if (this.buffer.length >= this.config.buffer.size) {
            this.flush();
        }
    }

    private flush(): void {
        if (this.buffer.length === 0) return;
        
        const entries = this.buffer.splice(0);
        
        // 비동기로 출력 처리
        Promise.all(entries.map(entry => this.output(entry)))
            .catch(error => this.emit('flushError', error));
        
        this.emit('flush', { count: entries.length });
    }

    private flushMetrics(): void {
        if (this.metricsBuffer.size === 0) return;

        const metrics = new Map(this.metricsBuffer);
        this.metricsBuffer.clear();

        this.emit('metricsFlush', { metrics: Object.fromEntries(metrics) });
    }

    private generateTraceId(): string {
        return `trace-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateSpanId(): string {
        return `span-${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 통계 정보 조회
     */
    getMetrics(): PerformanceMetrics {
        const stats = { ...this.metrics };
        
        if (this.config.buffer.enabled) {
            stats.performance.bufferUtilization = this.buffer.length / this.config.buffer.size;
        }
        
        return stats;
    }

    /**
     * 리소스 정리
     */
    async cleanup(): Promise<void> {
        if (this.flushTimer) {
            clearInterval(this.flushTimer);
        }

        if (this.metricsTimer) {
            clearInterval(this.metricsTimer);
        }
        
        // 버퍼에 남은 로그 플러시
        this.flush();
        this.flushMetrics();
        
        this.emit('cleanup', { timestamp: new Date() });
    }
}

/**
 * 성능 타이머 헬퍼 클래스
 */
export class PerformanceTimer {
    private readonly logger: PerformanceEnterpriseLogger;
    private readonly operation: string;
    private readonly startTime: bigint;
    private readonly startMemory: NodeJS.MemoryUsage;
    private operations = 0;

    constructor(logger: PerformanceEnterpriseLogger, operation: string) {
        this.logger = logger;
        this.operation = operation;
        this.startTime = process.hrtime.bigint();
        this.startMemory = process.memoryUsage();
    }

    tick(): void {
        this.operations++;
    }

    end(message?: string): void {
        const endTime = process.hrtime.bigint();
        const endMemory = process.memoryUsage();
        
        const duration = Number(endTime - this.startTime) / 1000000; // ms
        const memoryDelta = endMemory.heapUsed - this.startMemory.heapUsed;
        const throughput = this.operations > 0 ? this.operations / (duration / 1000) : 0;
        
        this.logger.logStructured('INFO', message || `Performance: ${this.operation}`, {
            operation: this.operation,
            performance: {
                duration,
                operations: this.operations,
                throughput,
                memoryDelta: Math.round(memoryDelta / 1024), // KB
                startMemory: Math.round(this.startMemory.heapUsed / 1024 / 1024), // MB
                endMemory: Math.round(endMemory.heapUsed / 1024 / 1024) // MB
            }
        });
    }
}

/**
 * 성능 로거 팩토리
 */
export class PerformanceLoggerFactory {
    private static loggers = new Map<string, PerformanceEnterpriseLogger>();
    private static defaultConfig: Partial<PerformanceLoggerConfig> = {};

    static setDefaultConfig(config: Partial<PerformanceLoggerConfig>): void {
        this.defaultConfig = config;
    }

    static getLogger(context: string, config?: Partial<PerformanceLoggerConfig>): PerformanceEnterpriseLogger {
        if (!this.loggers.has(context)) {
            const mergedConfig = { ...this.defaultConfig, ...config };
            this.loggers.set(context, new PerformanceEnterpriseLogger(context, mergedConfig));
        }
        
        return this.loggers.get(context)!;
    }

    static async cleanup(): Promise<void> {
        for (const logger of this.loggers.values()) {
            await logger.cleanup();
        }
        this.loggers.clear();
    }
}

// 하위 호환성을 위한 기본 Logger 클래스
export class Logger {
    private performanceLogger: PerformanceEnterpriseLogger;

    constructor(context: string) {
        this.performanceLogger = PerformanceLoggerFactory.getLogger(context);
    }

    info(message: string, ...args: any[]): void {
        this.performanceLogger.info(message, ...args);
    }

    warn(message: string, ...args: any[]): void {
        this.performanceLogger.warn(message, ...args);
    }

    error(message: string, ...args: any[]): void {
        this.performanceLogger.error(message, ...args);
    }

    debug(message: string, ...args: any[]): void {
        this.performanceLogger.debug(message, ...args);
    }
}

// 기본 내보내기
export default PerformanceEnterpriseLogger;