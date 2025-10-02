/**
 * Logger.ts
 * 로깅 기본 컴포넌트
 * 구조화된 로깅 및 다양한 출력 대상 지원
 */

import { BaseComponent } from '../core/BaseComponent';
import { ComponentContext, ComponentResult } from '../types/component';

export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

export interface LogEntry {
    timestamp: Date;
    level: LogLevel;
    message: string;
    data?: any;
    context?: string;
    correlationId?: string;
    userId?: string;
    sessionId?: string;
    tags?: string[];
    source?: string;
    stack?: string;
}

export interface LoggerConfig {
    /** 로그 레벨 */
    level: LogLevel;
    
    /** 출력 대상 */
    outputs: LogOutput[];
    
    /** 로그 형식 */
    format: 'json' | 'text' | 'structured';
    
    /** 버퍼링 사용 여부 */
    buffered?: boolean;
    
    /** 버퍼 크기 */
    bufferSize?: number;
    
    /** 플러시 간격 (ms) */
    flushInterval?: number;
    
    /** 컨텍스트 정보 포함 여부 */
    includeContext?: boolean;
    
    /** 스택 트레이스 포함 여부 */
    includeStack?: boolean;
    
    /** 민감 정보 마스킹 */
    maskSensitive?: boolean;
    
    /** 민감 키워드 목록 */
    sensitiveFields?: string[];
    
    /** 로그 로테이션 설정 */
    rotation?: {
        maxSize: number;
        maxFiles: number;
        datePattern?: string;
    };
}

export interface LogOutput {
    type: 'console' | 'file' | 'http' | 'database' | 'custom';
    config: {
        // 콘솔
        colors?: boolean;
        
        // 파일
        filename?: string;
        append?: boolean;
        
        // HTTP
        url?: string;
        headers?: { [key: string]: string };
        method?: string;
        
        // 데이터베이스
        connectionString?: string;
        tableName?: string;
        
        // 커스텀
        handler?: Function;
    };
    level?: LogLevel;
    format?: 'json' | 'text' | 'structured';
}

export interface LogStats {
    totalLogs: number;
    logsByLevel: { [K in LogLevel]: number };
    errors: number;
    startTime: Date;
    lastLogTime?: Date;
    avgLogsPerSecond: number;
}

export interface LoggerResult extends ComponentResult {
    logged: boolean;
    stats: LogStats;
    buffered?: boolean;
}

/**
 * 로깅 컴포넌트
 * 구조화된 로깅과 다양한 출력 대상을 지원하는 로거
 */
export class Logger extends BaseComponent<LoggerConfig> {
    protected readonly componentType = 'Logger';
    protected readonly version = '1.0.0';
    
    private logBuffer: LogEntry[] = [];
    private flushTimer?: NodeJS.Timeout;
    private stats: LogStats;
    private readonly levelPriority: { [K in LogLevel]: number } = {
        trace: 0,
        debug: 1,
        info: 2,
        warn: 3,
        error: 4,
        fatal: 5
    };

    constructor(config: LoggerConfig) {
        super();
        this.config = this.validateConfig(config);
        
        this.stats = {
            totalLogs: 0,
            logsByLevel: {
                trace: 0,
                debug: 0,
                info: 0,
                warn: 0,
                error: 0,
                fatal: 0
            },
            errors: 0,
            startTime: new Date(),
            avgLogsPerSecond: 0
        };

        // 버퍼링 사용 시 주기적 플러시 설정
        if (this.config.buffered && this.config.flushInterval) {
            this.flushTimer = setInterval(() => {
                this.flush().catch(error => {
                    console.error('로그 플러시 실패:', error);
                });
            }, this.config.flushInterval);
        }
    }

    protected validateConfig(config: LoggerConfig): LoggerConfig {
        const errors: string[] = [];

        if (!config.level) {
            errors.push('level은 필수입니다');
        }

        const validLevels: LogLevel[] = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'];
        if (config.level && !validLevels.includes(config.level)) {
            errors.push(`level은 다음 중 하나여야 합니다: ${validLevels.join(', ')}`);
        }

        if (!config.outputs || config.outputs.length === 0) {
            errors.push('최소 하나의 출력 대상이 필요합니다');
        }

        if (config.outputs) {
            for (const output of config.outputs) {
                if (!output.type) {
                    errors.push('출력 대상의 type은 필수입니다');
                }
                
                const validTypes = ['console', 'file', 'http', 'database', 'custom'];
                if (!validTypes.includes(output.type)) {
                    errors.push(`출력 타입은 다음 중 하나여야 합니다: ${validTypes.join(', ')}`);
                }
            }
        }

        if (config.bufferSize && config.bufferSize <= 0) {
            errors.push('bufferSize는 양수여야 합니다');
        }

        if (config.flushInterval && config.flushInterval <= 0) {
            errors.push('flushInterval은 양수여야 합니다');
        }

        if (errors.length > 0) {
            throw new Error(`Logger 설정 오류: ${errors.join(', ')}`);
        }

        return {
            format: 'json',
            buffered: false,
            bufferSize: 1000,
            flushInterval: 5000,
            includeContext: true,
            includeStack: false,
            maskSensitive: true,
            sensitiveFields: ['password', 'token', 'key', 'secret'],
            ...config
        };
    }

    async execute(context: ComponentContext): Promise<LoggerResult> {
        try {
            const logEntry = this.createLogEntry(context);
            
            if (this.shouldLog(logEntry.level)) {
                await this.log(logEntry);
                
                return {
                    logged: true,
                    stats: { ...this.stats },
                    buffered: this.config.buffered
                };
            }
            
            return {
                logged: false,
                stats: { ...this.stats },
                buffered: this.config.buffered
            };

        } catch (error) {
            this.stats.errors++;
            
            return {
                logged: false,
                stats: { ...this.stats },
                error: error instanceof Error ? error.message : '로깅 실패'
            };
        }
    }

    /**
     * 로그 레벨별 편의 메소드
     */
    async trace(message: string, data?: any, context?: any): Promise<void> {
        await this.logMessage('trace', message, data, context);
    }

    async debug(message: string, data?: any, context?: any): Promise<void> {
        await this.logMessage('debug', message, data, context);
    }

    async info(message: string, data?: any, context?: any): Promise<void> {
        await this.logMessage('info', message, data, context);
    }

    async warn(message: string, data?: any, context?: any): Promise<void> {
        await this.logMessage('warn', message, data, context);
    }

    async error(message: string, data?: any, context?: any): Promise<void> {
        await this.logMessage('error', message, data, context);
    }

    async fatal(message: string, data?: any, context?: any): Promise<void> {
        await this.logMessage('fatal', message, data, context);
    }

    private async logMessage(level: LogLevel, message: string, data?: any, context?: any): Promise<void> {
        const entry: LogEntry = {
            timestamp: new Date(),
            level,
            message,
            data,
            context: typeof context === 'string' ? context : JSON.stringify(context),
            correlationId: this.generateCorrelationId(),
            source: `${this.componentType}:${this.id}`
        };

        if (this.config.includeStack && (level === 'error' || level === 'fatal')) {
            entry.stack = new Error().stack;
        }

        await this.log(entry);
    }

    private createLogEntry(context: ComponentContext): LogEntry {
        const { level = 'info', message, data, ...rest } = context.data || {};
        
        return {
            timestamp: new Date(),
            level,
            message: message || 'Log entry',
            data: this.config.maskSensitive ? this.maskSensitiveData(data) : data,
            context: this.config.includeContext ? JSON.stringify(rest) : undefined,
            correlationId: context.correlationId || this.generateCorrelationId(),
            userId: context.userId,
            sessionId: context.sessionId,
            source: `${this.componentType}:${this.id}`
        };
    }

    private shouldLog(level: LogLevel): boolean {
        return this.levelPriority[level] >= this.levelPriority[this.config.level];
    }

    private async log(entry: LogEntry): Promise<void> {
        if (!this.shouldLog(entry.level)) {
            return;
        }

        // 통계 업데이트
        this.updateStats(entry);

        if (this.config.buffered) {
            await this.bufferLog(entry);
        } else {
            await this.writeLog(entry);
        }
    }

    private async bufferLog(entry: LogEntry): Promise<void> {
        this.logBuffer.push(entry);

        // 버퍼 크기 초과 시 플러시
        if (this.logBuffer.length >= this.config.bufferSize!) {
            await this.flush();
        }
    }

    private async writeLog(entry: LogEntry): Promise<void> {
        const promises = this.config.outputs.map(output => 
            this.writeToOutput(entry, output)
        );

        await Promise.allSettled(promises);
    }

    private async writeToOutput(entry: LogEntry, output: LogOutput): Promise<void> {
        try {
            // 출력별 레벨 필터링
            if (output.level && !this.shouldLogToOutput(entry.level, output.level)) {
                return;
            }

            const formattedEntry = this.formatLogEntry(entry, output.format || this.config.format);

            switch (output.type) {
                case 'console':
                    await this.writeToConsole(formattedEntry, entry.level, output.config);
                    break;
                case 'file':
                    await this.writeToFile(formattedEntry, output.config);
                    break;
                case 'http':
                    await this.writeToHttp(entry, output.config);
                    break;
                case 'database':
                    await this.writeToDatabase(entry, output.config);
                    break;
                case 'custom':
                    if (output.config.handler) {
                        await output.config.handler(entry);
                    }
                    break;
            }
        } catch (error) {
            this.stats.errors++;
            console.error(`로그 출력 실패 (${output.type}):`, error);
        }
    }

    private shouldLogToOutput(entryLevel: LogLevel, outputLevel: LogLevel): boolean {
        return this.levelPriority[entryLevel] >= this.levelPriority[outputLevel];
    }

    private formatLogEntry(entry: LogEntry, format: string): string {
        switch (format) {
            case 'json':
                return JSON.stringify(entry);
            case 'text':
                return this.formatAsText(entry);
            case 'structured':
                return this.formatAsStructured(entry);
            default:
                return JSON.stringify(entry);
        }
    }

    private formatAsText(entry: LogEntry): string {
        const timestamp = entry.timestamp.toISOString();
        const level = entry.level.toUpperCase().padEnd(5);
        const context = entry.context ? ` [${entry.context}]` : '';
        const data = entry.data ? ` ${JSON.stringify(entry.data)}` : '';
        
        return `${timestamp} ${level}${context} ${entry.message}${data}`;
    }

    private formatAsStructured(entry: LogEntry): string {
        const parts = [
            `timestamp=${entry.timestamp.toISOString()}`,
            `level=${entry.level}`,
            `message="${entry.message}"`
        ];

        if (entry.context) parts.push(`context="${entry.context}"`);
        if (entry.correlationId) parts.push(`correlation_id=${entry.correlationId}`);
        if (entry.userId) parts.push(`user_id=${entry.userId}`);
        if (entry.data) parts.push(`data=${JSON.stringify(entry.data)}`);

        return parts.join(' ');
    }

    private async writeToConsole(formattedEntry: string, level: LogLevel, config: any): Promise<void> {
        if (config.colors && typeof window === 'undefined') {
            // Node.js 환경에서 색상 지원
            const colors = {
                trace: '\x1b[90m', // 회색
                debug: '\x1b[36m', // 청록색
                info: '\x1b[32m',  // 녹색
                warn: '\x1b[33m',  // 노란색
                error: '\x1b[31m', // 빨간색
                fatal: '\x1b[35m'  // 자홍색
            };
            const reset = '\x1b[0m';
            console.log(`${colors[level]}${formattedEntry}${reset}`);
        } else {
            console.log(formattedEntry);
        }
    }

    private async writeToFile(formattedEntry: string, config: any): Promise<void> {
        if (typeof window === 'undefined' && config.filename) {
            // Node.js 환경에서만 파일 쓰기 지원
            const fs = require('fs').promises;
            const path = require('path');
            
            // 디렉토리 확인 및 생성
            const dir = path.dirname(config.filename);
            try {
                await fs.mkdir(dir, { recursive: true });
            } catch (error) {
                // 디렉토리가 이미 존재하는 경우 무시
            }
            
            // 파일에 쓰기
            const writeOptions = config.append ? { flag: 'a' } : {};
            await fs.writeFile(config.filename, formattedEntry + '\n', writeOptions);
        }
    }

    private async writeToHttp(entry: LogEntry, config: any): Promise<void> {
        if (config.url) {
            const requestOptions = {
                method: config.method || 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(config.headers || {})
                },
                body: JSON.stringify(entry)
            };

            const response = await fetch(config.url, requestOptions);
            if (!response.ok) {
                throw new Error(`HTTP 로그 전송 실패: ${response.status}`);
            }
        }
    }

    private async writeToDatabase(entry: LogEntry, config: any): Promise<void> {
        // 데이터베이스별 구현 필요
        // 예시: MongoDB, PostgreSQL, MySQL 등
        console.log('데이터베이스 로깅 미구현', { entry, config });
    }

    private maskSensitiveData(data: any): any {
        if (!data || !this.config.sensitiveFields) {
            return data;
        }

        if (typeof data === 'string') {
            return data; // 문자열은 마스킹하지 않음
        }

        if (Array.isArray(data)) {
            return data.map(item => this.maskSensitiveData(item));
        }

        if (typeof data === 'object') {
            const masked = { ...data };
            
            for (const field of this.config.sensitiveFields) {
                if (field in masked) {
                    masked[field] = this.maskValue(masked[field]);
                }
            }

            // 중첩 객체 처리
            for (const [key, value] of Object.entries(masked)) {
                if (typeof value === 'object' && value !== null) {
                    masked[key] = this.maskSensitiveData(value);
                }
            }

            return masked;
        }

        return data;
    }

    private maskValue(value: any): string {
        if (typeof value === 'string') {
            if (value.length <= 4) {
                return '*'.repeat(value.length);
            } else {
                return value.substring(0, 2) + '*'.repeat(value.length - 4) + value.substring(value.length - 2);
            }
        }
        return '***';
    }

    private updateStats(entry: LogEntry): void {
        this.stats.totalLogs++;
        this.stats.logsByLevel[entry.level]++;
        this.stats.lastLogTime = entry.timestamp;
        
        const elapsed = entry.timestamp.getTime() - this.stats.startTime.getTime();
        this.stats.avgLogsPerSecond = this.stats.totalLogs / (elapsed / 1000);
    }

    private generateCorrelationId(): string {
        return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 버퍼된 로그 플러시
     */
    async flush(): Promise<void> {
        if (this.logBuffer.length === 0) {
            return;
        }

        const logsToFlush = [...this.logBuffer];
        this.logBuffer = [];

        const promises = logsToFlush.map(entry => this.writeLog(entry));
        await Promise.allSettled(promises);
    }

    /**
     * 로그 통계 반환
     */
    getStats(): LogStats {
        return { ...this.stats };
    }

    protected async cleanup(): Promise<void> {
        // 타이머 정리
        if (this.flushTimer) {
            clearInterval(this.flushTimer);
        }

        // 버퍼된 로그 플러시
        if (this.logBuffer.length > 0) {
            await this.flush();
        }
    }

    protected getComponentInfo() {
        return {
            type: this.componentType,
            version: this.version,
            description: '구조화된 로깅 컴포넌트',
            capabilities: [
                '다중 출력 대상',
                '로그 레벨 필터링',
                '버퍼링',
                '민감 정보 마스킹',
                '구조화된 로깅',
                '통계 수집'
            ],
            supportedOutputs: ['console', 'file', 'http', 'database', 'custom'],
            supportedFormats: ['json', 'text', 'structured'],
            configSchema: {
                level: { type: 'string', required: true },
                outputs: { type: 'array', required: true },
                format: { type: 'string', required: false },
                buffered: { type: 'boolean', required: false }
            }
        };
    }
}