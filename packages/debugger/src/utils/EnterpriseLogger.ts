/**
 * EnterpriseLogger.ts
 * 엔터프라이즈급 로깅 시스템
 * 구조화된 로깅, 다중 출력, 레벨 관리, 성능 모니터링, 로그 분석
 */

import { EventEmitter } from 'events';
import { promises as fs } from 'fs';
import { dirname } from 'path';

export type LogLevel = 'TRACE' | 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'FATAL';
export type LogFormat = 'json' | 'text' | 'structured' | 'compact';

export interface LogEntry {
    timestamp: Date;
    level: LogLevel;
    context: string;
    message: string;
    args?: any[];
    metadata?: Record<string, any>;
    correlationId?: string;
    userId?: string;
    sessionId?: string;
    requestId?: string;
    performance?: {
        duration?: number;
        memory?: number;
        cpu?: number;
    };
    error?: {
        name: string;
        message: string;
        stack?: string;
        code?: string;
    };
    tags?: string[];
}

export interface LoggerConfig {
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
        threshold: number; // ms
    };
    sampling: {
        enabled: boolean;
        rate: number; // 0.0 to 1.0
        preserveErrors: boolean;
    };
    buffer: {
        enabled: boolean;
        size: number;
        flushInterval: number; // ms
        flushOnLevel?: LogLevel;
    };
    correlation: {
        enabled: boolean;
        generateIds: boolean;
        propagateHeaders: boolean;
    };
    security: {
        sanitizeEnabled: boolean;
        sanitizeFields: string[];
        encryptEnabled: boolean;
        encryptFields: string[];
    };
}

export interface LogOutput {
    type: 'console' | 'file' | 'http' | 'database' | 'elasticsearch' | 'custom';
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
    customFilter?: (entry: LogEntry) => boolean;
}

export interface LogFormatter {
    format(entry: LogEntry): string;
}

export interface LogStatistics {
    totalLogs: number;
    logsByLevel: Record<LogLevel, number>;
    logsByContext: Record<string, number>;
    averageLogsPerSecond: number;
    errorRate: number;
    performance: {
        averageProcessingTime: number;
        bufferUtilization: number;
        outputLatency: Record<string, number>;
    };
    sampling: {
        sampledLogs: number;
        droppedLogs: number;
        samplingRate: number;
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
 * 엔터프라이즈급 로거 클래스
 */
export class EnterpriseLogger extends EventEmitter {
    private readonly config: LoggerConfig;
    private readonly context: string;
    private readonly buffer: LogEntry[] = [];
    private flushTimer?: NodeJS.Timeout;
    private statistics: LogStatistics;
    private correlationIdCounter = 0;
    private currentCorrelationId?: string;

    constructor(context: string, config: Partial<LoggerConfig> = {}) {
        super();
        
        this.context = context;
        this.config = {
            level: 'INFO',
            format: 'structured',
            outputs: [{ type: 'console', config: {} }],
            includeMetadata: true,
            includeStackTrace: true,
            performance: {
                enabled: true,
                includeMemory: true,
                includeCpu: false,
                threshold: 100
            },
            sampling: {
                enabled: false,
                rate: 1.0,
                preserveErrors: true
            },
            buffer: {
                enabled: true,
                size: 1000,
                flushInterval: 5000,
                flushOnLevel: 'ERROR'
            },
            correlation: {
                enabled: true,
                generateIds: true,
                propagateHeaders: false
            },
            security: {
                sanitizeEnabled: true,
                sanitizeFields: ['password', 'token', 'key', 'secret'],
                encryptEnabled: false,
                encryptFields: []
            },
            ...config
        };

        this.statistics = this.initializeStatistics();
        this.initializeBuffer();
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
     * 성능 로깅
     */
    startPerformanceLog(operation: string): PerformanceLogger {
        return new PerformanceLogger(this, operation);
    }

    /**
     * 구조화된 로깅
     */
    logStructured(level: LogLevel, message: string, metadata: Record<string, any>): void {
        this.log(level, message, [], undefined, metadata);
    }

    /**
     * 상관 관계 ID 설정
     */
    setCorrelationId(id: string): void {
        this.currentCorrelationId = id;
    }

    /**
     * 새로운 상관 관계 ID 생성
     */
    generateCorrelationId(): string {
        const id = `${this.context}-${++this.correlationIdCounter}-${Date.now()}`;
        this.currentCorrelationId = id;
        return id;
    }

    /**
     * 태그를 포함한 로깅
     */
    logWithTags(level: LogLevel, message: string, tags: string[], ...args: any[]): void {
        this.log(level, message, args, undefined, undefined, tags);
    }

    /**
     * 내부 로그 처리
     */
    private log(
        level: LogLevel,
        message: string,
        args: any[] = [],
        errorInfo?: any,
        metadata?: Record<string, any>,
        tags?: string[]
    ): void {
        const startTime = process.hrtime.bigint();

        // 레벨 체크
        if (LOG_LEVELS[level] < LOG_LEVELS[this.config.level]) {
            return;
        }

        // 샘플링 체크
        if (this.config.sampling.enabled && 
            !this.shouldSample(level) && 
            !(this.config.sampling.preserveErrors && LOG_LEVELS[level] >= LOG_LEVELS.ERROR)) {
            this.statistics.sampling.droppedLogs++;
            return;
        }

        // 로그 엔트리 생성
        const entry: LogEntry = {
            timestamp: new Date(),
            level,
            context: this.context,
            message: this.sanitizeMessage(message),
            args: this.sanitizeArgs(args),
            metadata: this.sanitizeMetadata(metadata),
            correlationId: this.currentCorrelationId,
            error: errorInfo,
            tags
        };

        // 성능 정보 추가
        if (this.config.performance.enabled) {
            entry.performance = this.collectPerformanceInfo();
        }

        // 통계 업데이트
        this.updateStatistics(entry, startTime);

        // 버퍼링 또는 즉시 출력
        if (this.config.buffer.enabled) {
            this.addToBuffer(entry);
            
            // 즉시 플러시 조건 체크
            if (this.config.buffer.flushOnLevel && LOG_LEVELS[level] >= LOG_LEVELS[this.config.buffer.flushOnLevel]) {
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
    private async output(entry: LogEntry): Promise<void> {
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
    private async executeOutput(output: LogOutput, formattedEntry: string, entry: LogEntry): Promise<void> {
        switch (output.type) {
            case 'console':
                this.outputToConsole(formattedEntry, entry.level);
                break;
            
            case 'file':
                await this.outputToFile(formattedEntry, output.config);
                break;
            
            case 'http':
                await this.outputToHttp(entry, output.config);
                break;
            
            case 'database':
                await this.outputToDatabase(entry, output.config);
                break;
            
            case 'elasticsearch':
                await this.outputToElasticsearch(entry, output.config);
                break;
            
            case 'custom':
                if (output.config.handler) {
                    await output.config.handler(entry, formattedEntry);
                }
                break;
        }
    }

    /**
     * 콘솔 출력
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

    /**
     * 파일 출력
     */
    private async outputToFile(message: string, config: any): Promise<void> {
        const filePath = config.path || './logs/application.log';
        
        // 디렉토리 생성
        await fs.mkdir(dirname(filePath), { recursive: true });
        
        // 파일에 추가
        await fs.appendFile(filePath, message + '\n', 'utf8');
    }

    /**
     * HTTP 출력 (웹훅, 로그 서버)
     */
    private async outputToHttp(entry: LogEntry, config: any): Promise<void> {
        // HTTP 요청 구현 (실제 프로젝트에서는 fetch나 axios 사용)
        const payload = JSON.stringify(entry);
        
        // 실제 구현에서는 HTTP 클라이언트 라이브러리 사용
        if (config.url) {
            // await fetch(config.url, {
            //     method: 'POST',
            //     headers: { 'Content-Type': 'application/json' },
            //     body: payload
            // });
            console.log(`HTTP로그 전송: ${config.url}, 크기: ${payload.length}bytes`);
        }
    }

    /**
     * 데이터베이스 출력
     */
    private async outputToDatabase(entry: LogEntry, config: any): Promise<void> {
        // 데이터베이스 삽입 로직 (실제 구현에서는 DB 클라이언트 사용)
        if (config.table) {
            console.log(`DB 로그 저장: ${config.table}, 레벨: ${entry.level}, 메시지: ${entry.message.substring(0, 50)}`);
        }
    }

    /**
     * Elasticsearch 출력
     */
    private async outputToElasticsearch(entry: LogEntry, config: any): Promise<void> {
        // Elasticsearch 클라이언트 로직
        if (config.index) {
            console.log(`Elasticsearch 로그 인덱싱: ${config.index}, 레벨: ${entry.level}, 컨텍스트: ${entry.context}`);
        }
    }

    /**
     * 엔트리 포매팅
     */
    private formatEntry(entry: LogEntry): string {
        switch (this.config.format) {
            case 'json':
                return JSON.stringify(entry);
            
            case 'structured':
                return this.formatStructured(entry);
            
            case 'compact':
                return this.formatCompact(entry);
            
            case 'text':
            default:
                return this.formatText(entry);
        }
    }

    private formatText(entry: LogEntry): string {
        const timestamp = entry.timestamp.toISOString();
        const level = entry.level.padEnd(5);
        const context = entry.context.padEnd(20).substring(0, 20);
        
        let message = `${timestamp} [${level}] [${context}] ${entry.message}`;
        
        if (entry.args && entry.args.length > 0) {
            message += ` ${entry.args.map(arg => 
                typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
            ).join(' ')}`;
        }
        
        if (entry.correlationId) {
            message += ` [${entry.correlationId}]`;
        }
        
        return message;
    }

    private formatStructured(entry: LogEntry): string {
        const data = {
            '@timestamp': entry.timestamp.toISOString(),
            '@level': entry.level,
            '@context': entry.context,
            '@message': entry.message,
            ...entry.metadata,
            ...(entry.correlationId && { '@correlation_id': entry.correlationId }),
            ...(entry.error && { '@error': entry.error }),
            ...(entry.performance && { '@performance': entry.performance }),
            ...(entry.tags && { '@tags': entry.tags })
        };
        
        return JSON.stringify(data);
    }

    private formatCompact(entry: LogEntry): string {
        return `${entry.timestamp.toISOString().substring(11, 23)} ${entry.level[0]} ${entry.context} ${entry.message}`;
    }

    /**
     * 버퍼 관리
     */
    private initializeBuffer(): void {
        if (this.config.buffer.enabled) {
            this.flushTimer = setInterval(() => {
                this.flush();
            }, this.config.buffer.flushInterval);
        }
    }

    private addToBuffer(entry: LogEntry): void {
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

    /**
     * 유틸리티 메서드들
     */
    private shouldSample(_level: LogLevel): boolean {
        return Math.random() < this.config.sampling.rate;
    }

    private applyFilter(entry: LogEntry, filter: LogFilter): boolean {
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
        
        if (filter.customFilter && !filter.customFilter(entry)) {
            return false;
        }
        
        return true;
    }

    private sanitizeMessage(message: string): string {
        if (!this.config.security.sanitizeEnabled) return message;
        
        let sanitized = message;
        for (const field of this.config.security.sanitizeFields) {
            const regex = new RegExp(`${field}[\\s]*[:=][\\s]*[\\S]+`, 'gi');
            sanitized = sanitized.replace(regex, `${field}: [REDACTED]`);
        }
        
        return sanitized;
    }

    private sanitizeArgs(args: any[]): any[] {
        if (!this.config.security.sanitizeEnabled) return args;
        
        return args.map(arg => {
            if (typeof arg === 'object' && arg !== null) {
                const sanitized = { ...arg };
                for (const field of this.config.security.sanitizeFields) {
                    if (field in sanitized) {
                        sanitized[field] = '[REDACTED]';
                    }
                }
                return sanitized;
            }
            return arg;
        });
    }

    private sanitizeMetadata(metadata?: Record<string, any>): Record<string, any> | undefined {
        if (!metadata || !this.config.security.sanitizeEnabled) return metadata;
        
        const sanitized = { ...metadata };
        for (const field of this.config.security.sanitizeFields) {
            if (field in sanitized) {
                sanitized[field] = '[REDACTED]';
            }
        }
        
        return sanitized;
    }

    private extractErrorInfo(error: Error): any {
        return {
            name: error.name,
            message: error.message,
            stack: this.config.includeStackTrace ? error.stack : undefined,
            code: (error as any).code
        };
    }

    private collectPerformanceInfo(): any {
        const info: any = {};
        
        if (this.config.performance.includeMemory) {
            const memUsage = process.memoryUsage();
            info.memory = Math.round(memUsage.heapUsed / 1024 / 1024); // MB
        }
        
        if (this.config.performance.includeCpu) {
            info.cpu = process.cpuUsage();
        }
        
        return info;
    }

    private updateStatistics(entry: LogEntry, startTime: bigint): void {
        const processingTime = Number(process.hrtime.bigint() - startTime) / 1000000; // ms
        
        this.statistics.totalLogs++;
        this.statistics.logsByLevel[entry.level]++;
        this.statistics.logsByContext[entry.context] = (this.statistics.logsByContext[entry.context] || 0) + 1;
        
        // 평균 처리 시간 업데이트
        const totalLogs = this.statistics.totalLogs;
        this.statistics.performance.averageProcessingTime = 
            (this.statistics.performance.averageProcessingTime * (totalLogs - 1) + processingTime) / totalLogs;
        
        // 오류율 계산
        const errorLogs = this.statistics.logsByLevel.ERROR + this.statistics.logsByLevel.FATAL;
        this.statistics.errorRate = errorLogs / totalLogs;
        
        if (this.config.sampling.enabled) {
            this.statistics.sampling.sampledLogs++;
        }
    }

    private initializeStatistics(): LogStatistics {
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
                bufferUtilization: 0,
                outputLatency: {}
            },
            sampling: {
                sampledLogs: 0,
                droppedLogs: 0,
                samplingRate: this.config.sampling.rate
            }
        };
    }

    /**
     * 통계 정보 조회
     */
    getStatistics(): LogStatistics {
        const stats = { ...this.statistics };
        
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
        
        // 버퍼에 남은 로그 플러시
        this.flush();
        
        this.emit('cleanup', { timestamp: new Date() });
    }
}

/**
 * 성능 로거 헬퍼 클래스
 */
export class PerformanceLogger {
    private readonly logger: EnterpriseLogger;
    private readonly operation: string;
    private readonly startTime: bigint;
    private readonly startMemory: NodeJS.MemoryUsage;

    constructor(logger: EnterpriseLogger, operation: string) {
        this.logger = logger;
        this.operation = operation;
        this.startTime = process.hrtime.bigint();
        this.startMemory = process.memoryUsage();
    }

    end(message?: string): void {
        const endTime = process.hrtime.bigint();
        const endMemory = process.memoryUsage();
        
        const duration = Number(endTime - this.startTime) / 1000000; // ms
        const memoryDelta = endMemory.heapUsed - this.startMemory.heapUsed;
        
        this.logger.logStructured('INFO', message || `Operation completed: ${this.operation}`, {
            operation: this.operation,
            performance: {
                duration,
                memoryDelta: Math.round(memoryDelta / 1024), // KB
                startMemory: Math.round(this.startMemory.heapUsed / 1024 / 1024), // MB
                endMemory: Math.round(endMemory.heapUsed / 1024 / 1024) // MB
            }
        });
    }
}

/**
 * 기본 로거 팩토리
 */
export class LoggerFactory {
    private static loggers = new Map<string, EnterpriseLogger>();
    private static defaultConfig: Partial<LoggerConfig> = {};

    static setDefaultConfig(config: Partial<LoggerConfig>): void {
        this.defaultConfig = config;
    }

    static getLogger(context: string, config?: Partial<LoggerConfig>): EnterpriseLogger {
        if (!this.loggers.has(context)) {
            const mergedConfig = { ...this.defaultConfig, ...config };
            this.loggers.set(context, new EnterpriseLogger(context, mergedConfig));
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
    private enterpriseLogger: EnterpriseLogger;

    constructor(context: string) {
        this.enterpriseLogger = LoggerFactory.getLogger(context);
    }

    info(message: string, ...args: any[]): void {
        this.enterpriseLogger.info(message, ...args);
    }

    warn(message: string, ...args: any[]): void {
        this.enterpriseLogger.warn(message, ...args);
    }

    error(message: string, ...args: any[]): void {
        this.enterpriseLogger.error(message, ...args);
    }

    debug(message: string, ...args: any[]): void {
        this.enterpriseLogger.debug(message, ...args);
    }
}

// 기본 내보내기
export default EnterpriseLogger;