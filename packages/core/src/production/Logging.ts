/**
 * Logging.ts
 * 통합 로깅 시스템
 * 구조화된 로깅, 다중 출력, 레벨 관리, 성능 추적, 로그 분석
 */

export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';
export type LogFormat = 'text' | 'json' | 'structured' | 'custom';
export type LogTransport = 'console' | 'file' | 'database' | 'http' | 'syslog' | 'elasticsearch' | 'custom';

export interface LogEntry {
    /** 기본 정보 */
    timestamp: number;
    level: LogLevel;
    message: string;
    
    /** 컨텍스트 정보 */
    context: {
        /** 로거 정보 */
        logger: string;
        category: string;
        module?: string;
        component?: string;
        
        /** 실행 컨텍스트 */
        correlationId?: string;
        traceId?: string;
        spanId?: string;
        userId?: string;
        sessionId?: string;
        requestId?: string;
        
        /** 환경 정보 */
        environment: string;
        hostname: string;
        pid: number;
        version?: string;
    };
    
    /** 추가 데이터 */
    metadata: {
        /** 구조화된 데이터 */
        data?: any;
        tags?: string[];
        
        /** 성능 정보 */
        performance?: {
            duration?: number; // milliseconds
            memoryUsage?: number; // bytes
            cpuUsage?: number; // percentage
        };
        
        /** 에러 정보 */
        error?: {
            name: string;
            message: string;
            stack?: string;
            code?: string;
            details?: any;
        };
        
        /** HTTP 정보 */
        http?: {
            method: string;
            url: string;
            statusCode?: number;
            userAgent?: string;
            ip?: string;
            headers?: { [key: string]: string };
        };
        
        /** 커스텀 필드 */
        custom?: { [key: string]: any };
    };
    
    /** 포맷팅된 메시지 */
    formatted?: string;
}

export interface LoggerConfig {
    /** 기본 설정 */
    name: string;
    level: LogLevel;
    enabled: boolean;
    
    /** 출력 설정 */
    transports: Array<{
        type: LogTransport;
        level?: LogLevel;
        format?: LogFormat;
        options: any;
        enabled: boolean;
        
        /** 필터링 */
        filter?: {
            levels?: LogLevel[];
            categories?: string[];
            modules?: string[];
            tags?: string[];
            custom?: (entry: LogEntry) => boolean;
        };
        
        /** 버퍼링 */
        buffering?: {
            enabled: boolean;
            size: number;
            flushInterval: number; // milliseconds
            flushOnLevel?: LogLevel;
        };
        
        /** 재시도 */
        retry?: {
            enabled: boolean;
            maxAttempts: number;
            backoff: 'linear' | 'exponential';
            delay: number;
        };
    }>;
    
    /** 포맷 설정 */
    formatting: {
        /** 기본 포맷 */
        default: LogFormat;
        
        /** 타임스탬프 포맷 */
        timestamp: 'iso' | 'unix' | 'epoch' | 'custom';
        timestampFormat?: string;
        
        /** 메시지 템플릿 */
        template?: string;
        
        /** 색상 설정 */
        colors: {
            enabled: boolean;
            scheme: { [level in LogLevel]: string };
        };
        
        /** JSON 설정 */
        json: {
            pretty: boolean;
            space: number;
        };
    };
    
    /** 샘플링 */
    sampling?: {
        enabled: boolean;
        rate: number; // 0-1
        burst: number; // allow burst of logs
        key?: string; // sampling key field
    };
    
    /** 필터링 */
    filtering: {
        /** 민감한 정보 필터링 */
        sensitive: {
            enabled: boolean;
            fields: string[];
            replacement: string;
            patterns: RegExp[];
        };
        
        /** 스팸 방지 */
        spam: {
            enabled: boolean;
            maxSimilar: number;
            timeWindow: number; // milliseconds
        };
        
        /** 레이트 리미팅 */
        rateLimit: {
            enabled: boolean;
            maxLogs: number;
            timeWindow: number; // milliseconds
            strategy: 'drop' | 'sample' | 'delay';
        };
    };
    
    /** 성능 설정 */
    performance: {
        /** 비동기 로깅 */
        async: boolean;
        
        /** 큐 설정 */
        queue: {
            maxSize: number;
            flushInterval: number;
            flushOnExit: boolean;
        };
        
        /** 압축 */
        compression: {
            enabled: boolean;
            algorithm: 'gzip' | 'brotli';
            level: number;
        };
    };
}

export interface LogAnalytics {
    /** 통계 정보 */
    stats: {
        total: number;
        byLevel: { [level in LogLevel]: number };
        byCategory: { [category: string]: number };
        byModule: { [module: string]: number };
        
        /** 시간별 통계 */
        timeline: Array<{
            timestamp: number;
            count: number;
            levels: { [level in LogLevel]: number };
        }>;
        
        /** 성능 통계 */
        performance: {
            avgDuration: number;
            maxDuration: number;
            avgMemoryUsage: number;
            maxMemoryUsage: number;
        };
    };
    
    /** 패턴 분석 */
    patterns: Array<{
        pattern: string;
        count: number;
        examples: LogEntry[];
        severity: 'low' | 'medium' | 'high';
    }>;
    
    /** 에러 분석 */
    errors: Array<{
        type: string;
        count: number;
        firstOccurrence: number;
        lastOccurrence: number;
        examples: LogEntry[];
        trend: 'increasing' | 'decreasing' | 'stable';
    }>;
    
    /** 알림 조건 */
    alerts: Array<{
        id: string;
        condition: string;
        threshold: number;
        triggered: boolean;
        triggeredAt?: number;
        count: number;
    }>;
}

export interface LogQuery {
    /** 시간 범위 */
    timeRange: {
        from: number;
        to: number;
    };
    
    /** 필터 조건 */
    filters: {
        levels?: LogLevel[];
        categories?: string[];
        modules?: string[];
        components?: string[];
        loggers?: string[];
        
        /** 텍스트 검색 */
        message?: string;
        messageRegex?: string;
        
        /** 컨텍스트 필터 */
        correlationId?: string;
        traceId?: string;
        userId?: string;
        
        /** 메타데이터 필터 */
        tags?: string[];
        customFields?: { [key: string]: any };
        
        /** 에러 필터 */
        hasError?: boolean;
        errorType?: string;
        
        /** 성능 필터 */
        minDuration?: number;
        maxDuration?: number;
    };
    
    /** 정렬 */
    sort: {
        field: string;
        order: 'asc' | 'desc';
    };
    
    /** 페이징 */
    pagination: {
        offset: number;
        limit: number;
    };
    
    /** 집계 */
    aggregation?: {
        field: string;
        type: 'count' | 'sum' | 'avg' | 'min' | 'max';
        groupBy?: string;
        interval?: string; // for time-based grouping
    };
}

export interface LogSearch {
    /** 검색 실행 */
    search(query: LogQuery): Promise<{
        entries: LogEntry[];
        total: number;
        aggregations?: any;
    }>;
    
    /** 실시간 검색 */
    stream(query: Omit<LogQuery, 'pagination'>, callback: (entry: LogEntry) => void): () => void;
    
    /** 분석 실행 */
    analyze(query: LogQuery): Promise<LogAnalytics>;
}

export interface Logger {
    /** 기본 로깅 메소드 */
    trace(message: string, data?: any): void;
    debug(message: string, data?: any): void;
    info(message: string, data?: any): void;
    warn(message: string, data?: any): void;
    error(message: string, error?: Error, data?: any): void;
    fatal(message: string, error?: Error, data?: any): void;
    
    /** 조건부 로깅 */
    logIf(condition: boolean, level: LogLevel, message: string, data?: any): void;
    
    /** 구조화된 로깅 */
    structured(level: LogLevel, data: any): void;
    
    /** 성능 로깅 */
    time(label: string): void;
    timeEnd(label: string): void;
    
    /** 컨텍스트 관리 */
    child(context: Partial<LogEntry['context']>): Logger;
    withContext(context: Partial<LogEntry['context']>): Logger;
    
    /** 설정 관리 */
    setLevel(level: LogLevel): void;
    getLevel(): LogLevel;
    isEnabled(level: LogLevel): boolean;
}

export class LoggingSystem implements Logger, LogSearch {
    private loggers = new Map<string, LoggerInstance>();
    private transports = new Map<string, LogTransport>();
    private formatters = new Map<string, LogFormatter>();
    private filters = new Map<string, LogFilter>();
    
    private entries: LogEntry[] = [];
    private analytics: LogAnalyticsEngine;
    private searcher: LogSearchEngine;
    
    private timers = new Map<string, number>();
    private context: Partial<LogEntry['context']> = {};
    
    private queue: LogEntry[] = [];
    private queueTimer?: NodeJS.Timeout;
    private flushPromise?: Promise<void>;
    
    private eventListeners: { [event: string]: Function[] } = {};
    
    constructor(
        private config: LoggerConfig,
        private globalConfig: {
            maxEntries: number;
            retentionDays: number;
            analyticsEnabled: boolean;
            searchEnabled: boolean;
            compressionEnabled: boolean;
            encryptionEnabled: boolean;
            auditEnabled: boolean;
            performanceTracking: boolean;
        }
    ) {
        this.analytics = new LogAnalyticsEngine(this);
        this.searcher = new LogSearchEngine(this);
        
        this.initializeTransports();
        this.initializeFormatters();
        this.initializeFilters();
        this.startBackgroundTasks();
        
        // 기본 컨텍스트 설정
        this.context = {
            logger: config.name,
            category: 'default',
            environment: process.env['NODE_ENV'] || 'development',
            hostname: process.env['HOSTNAME'] || 'localhost',
            pid: process.pid
        };
    }

    /**
     * 기본 로깅 메소드들
     */
    trace(message: string, data?: any): void {
        this.log('trace', message, data);
    }

    debug(message: string, data?: any): void {
        this.log('debug', message, data);
    }

    info(message: string, data?: any): void {
        this.log('info', message, data);
    }

    warn(message: string, data?: any): void {
        this.log('warn', message, data);
    }

    error(message: string, error?: Error, data?: any): void {
        const logData = { ...data };
        
        if (error) {
            logData.error = {
                name: error.name,
                message: error.message,
                stack: error.stack,
                ...((error as any).code && { code: (error as any).code })
            };
        }
        
        this.log('error', message, logData);
    }

    fatal(message: string, error?: Error, data?: any): void {
        const logData = { ...data };
        
        if (error) {
            logData.error = {
                name: error.name,
                message: error.message,
                stack: error.stack,
                ...((error as any).code && { code: (error as any).code })
            };
        }
        
        this.log('fatal', message, logData);
        
        // Fatal 로그는 즉시 플러시
        this.flush();
    }

    /**
     * 조건부 및 구조화된 로깅
     */
    logIf(condition: boolean, level: LogLevel, message: string, data?: any): void {
        if (condition) {
            this.log(level, message, data);
        }
    }

    structured(level: LogLevel, data: any): void {
        const message = data.message || 'Structured log entry';
        delete data.message;
        
        this.log(level, message, data);
    }

    /**
     * 성능 로깅
     */
    time(label: string): void {
        this.timers.set(label, Date.now());
        
        if (this.globalConfig.performanceTracking) {
            this.debug(`Timer started: ${label}`);
        }
    }

    timeEnd(label: string): void {
        const startTime = this.timers.get(label);
        if (!startTime) {
            this.warn(`Timer not found: ${label}`);
            return;
        }
        
        const duration = Date.now() - startTime;
        this.timers.delete(label);
        
        this.info(`Timer finished: ${label}`, {
            performance: { duration },
            timer: { label, duration, startTime }
        });
    }

    /**
     * 컨텍스트 관리
     */
    child(context: Partial<LogEntry['context']>): Logger {
        const childConfig = {
            ...this.config,
            name: `${this.config.name}:${context.component || context.module || 'child'}`
        };
        
        const childLogger = new LoggingSystem(childConfig, this.globalConfig);
        childLogger.context = { ...this.context, ...context };
        
        return childLogger;
    }

    withContext(context: Partial<LogEntry['context']>): Logger {
        this.context = { ...this.context, ...context };
        return this;
    }

    /**
     * 설정 관리
     */
    setLevel(level: LogLevel): void {
        this.config.level = level;
    }

    getLevel(): LogLevel {
        return this.config.level;
    }

    isEnabled(level: LogLevel): boolean {
        if (!this.config.enabled) {
            return false;
        }
        
        const levels: LogLevel[] = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'];
        const currentIndex = levels.indexOf(this.config.level);
        const logIndex = levels.indexOf(level);
        
        return logIndex >= currentIndex;
    }

    /**
     * 검색 및 분석
     */
    async search(query: LogQuery): Promise<{ entries: LogEntry[]; total: number; aggregations?: any }> {
        return this.searcher.search(query);
    }

    stream(query: Omit<LogQuery, 'pagination'>, callback: (entry: LogEntry) => void): () => void {
        return this.searcher.stream(query, callback);
    }

    async analyze(query: LogQuery): Promise<LogAnalytics> {
        return this.analytics.analyze(query);
    }

    /**
     * 핵심 로깅 로직
     */
    private log(level: LogLevel, message: string, data?: any): void {
        if (!this.isEnabled(level)) {
            return;
        }
        
        // 샘플링 체크
        if (this.config.sampling?.enabled && !this.shouldSample(level, message)) {
            return;
        }
        
        // 레이트 리미팅 체크
        if (this.config.filtering.rateLimit.enabled && !this.checkRateLimit()) {
            return;
        }
        
        // 로그 엔트리 생성
        const entry = this.createLogEntry(level, message, data);
        
        // 필터링 적용
        if (!this.applyFilters(entry)) {
            return;
        }
        
        // 스팸 방지 체크
        if (this.config.filtering.spam.enabled && this.isSpam(entry)) {
            return;
        }
        
        // 민감한 정보 필터링
        if (this.config.filtering.sensitive.enabled) {
            this.sanitizeEntry(entry);
        }
        
        // 저장
        this.storeEntry(entry);
        
        // 전송 (비동기 또는 동기)
        if (this.config.performance.async) {
            this.queueEntry(entry);
        } else {
            this.sendEntry(entry);
        }
        
        // 이벤트 발생
        this.emit('log_created', { entry, level, message });
        
        // Fatal 레벨이면 프로세스 종료 고려
        if (level === 'fatal') {
            this.handleFatalLog(entry);
        }
    }

    private createLogEntry(level: LogLevel, message: string, data?: any): LogEntry {
        const now = Date.now();
        
        const entry: LogEntry = {
            timestamp: now,
            level,
            message,
            context: {
                ...this.context,
                correlationId: data?.correlationId || this.generateCorrelationId()
            },
            metadata: {
                data: data || {},
                tags: data?.tags || [],
                
                // 성능 정보 추출
                performance: data?.performance ? {
                    duration: data.performance.duration,
                    memoryUsage: data.performance.memoryUsage || this.getCurrentMemoryUsage(),
                    cpuUsage: data.performance.cpuUsage
                } : undefined,
                
                // 에러 정보 추출
                error: data?.error || undefined,
                
                // HTTP 정보 추출
                http: data?.http || undefined,
                
                // 커스텀 필드
                custom: data?.custom || {}
            }
        };
        
        return entry;
    }

    private shouldSample(level: LogLevel, message: string): boolean {
        const sampling = this.config.sampling!;
        
        // 높은 레벨은 항상 로깅
        if (level === 'error' || level === 'fatal') {
            return true;
        }
        
        // 버스트 허용
        if (this.getBurstCount() < sampling.burst) {
            this.incrementBurstCount();
            return true;
        }
        
        // 샘플링 비율 적용
        return Math.random() < sampling.rate;
    }

    private checkRateLimit(): boolean {
        const rateLimit = this.config.filtering.rateLimit;
        const now = Date.now();
        const windowStart = now - rateLimit.timeWindow;
        
        // 현재 윈도우의 로그 수 계산
        const recentLogs = this.entries.filter(entry => entry.timestamp >= windowStart);
        
        if (recentLogs.length >= rateLimit.maxLogs) {
            switch (rateLimit.strategy) {
                case 'drop':
                    return false;
                case 'sample':
                    return Math.random() < 0.1; // 10% 샘플링
                case 'delay':
                    // 실제로는 지연 로직 구현
                    return true;
                default:
                    return false;
            }
        }
        
        return true;
    }

    private applyFilters(entry: LogEntry): boolean {
        for (const [_name, filter] of this.filters.entries()) {
            if (!filter.apply(entry)) {
                return false;
            }
        }
        
        return true;
    }

    private isSpam(entry: LogEntry): boolean {
        const spam = this.config.filtering.spam;
        const now = Date.now();
        const windowStart = now - spam.timeWindow;
        
        // 유사한 메시지 찾기
        const similarMessages = this.entries.filter(e => 
            e.timestamp >= windowStart &&
            this.calculateSimilarity(e.message, entry.message) > 0.8
        );
        
        return similarMessages.length >= spam.maxSimilar;
    }

    private calculateSimilarity(a: string, b: string): number {
        // 간단한 유사도 계산 (실제로는 더 정교한 알고리즘 사용)
        if (a === b) return 1;
        if (Math.abs(a.length - b.length) > Math.max(a.length, b.length) * 0.5) return 0;
        
        const longer = a.length > b.length ? a : b;
        const shorter = a.length > b.length ? b : a;
        
        if (longer.length === 0) return 1;
        
        const distance = this.levenshteinDistance(longer, shorter);
        return (longer.length - distance) / longer.length;
    }

    private levenshteinDistance(a: string, b: string): number {
        const matrix = Array(b.length + 1).fill(null).map(() => Array(a.length + 1).fill(null));
        
        for (let i = 0; i <= a.length; i += 1) {
            matrix[0][i] = i;
        }
        
        for (let j = 0; j <= b.length; j += 1) {
            matrix[j][0] = j;
        }
        
        for (let j = 1; j <= b.length; j += 1) {
            for (let i = 1; i <= a.length; i += 1) {
                const indicator = a[i - 1] === b[j - 1] ? 0 : 1;
                matrix[j][i] = Math.min(
                    matrix[j][i - 1] + 1,
                    matrix[j - 1][i] + 1,
                    matrix[j - 1][i - 1] + indicator
                );
            }
        }
        
        return matrix[b.length][a.length];
    }

    private sanitizeEntry(entry: LogEntry): void {
        const sensitive = this.config.filtering.sensitive;
        
        // 필드별 필터링
        for (const field of sensitive.fields) {
            if (this.hasNestedProperty(entry, field)) {
                this.setNestedProperty(entry, field, sensitive.replacement);
            }
        }
        
        // 패턴 기반 필터링
        const jsonStr = JSON.stringify(entry);
        let sanitized = jsonStr;
        
        for (const pattern of sensitive.patterns) {
            sanitized = sanitized.replace(pattern, sensitive.replacement);
        }
        
        if (sanitized !== jsonStr) {
            try {
                const sanitizedEntry = JSON.parse(sanitized);
                Object.assign(entry, sanitizedEntry);
            } catch {
                // 파싱 실패시 원본 유지
            }
        }
    }

    private storeEntry(entry: LogEntry): void {
        this.entries.push(entry);
        
        // 메모리 관리
        if (this.entries.length > this.globalConfig.maxEntries) {
            const removeCount = Math.floor(this.globalConfig.maxEntries * 0.1);
            this.entries.splice(0, removeCount);
        }
        
        // 보존 기간 관리
        const retentionTime = Date.now() - (this.globalConfig.retentionDays * 24 * 60 * 60 * 1000);
        this.entries = this.entries.filter(e => e.timestamp >= retentionTime);
    }

    private queueEntry(entry: LogEntry): void {
        this.queue.push(entry);
        
        const queue = this.config.performance.queue;
        
        // 큐 크기 체크
        if (this.queue.length >= queue.maxSize) {
            this.flush();
        }
        
        // 타이머 설정
        if (!this.queueTimer) {
            this.queueTimer = setTimeout(() => {
                this.flush();
            }, queue.flushInterval);
        }
    }

    private async sendEntry(entry: LogEntry): Promise<void> {
        // 포맷팅
        for (const transport of this.config.transports) {
            if (!transport.enabled || !this.shouldSendToTransport(entry, transport)) {
                continue;
            }
            
            try {
                const formatter = this.formatters.get(transport.format || this.config.formatting.default);
                if (formatter) {
                    entry.formatted = formatter.format(entry);
                }
                
                const transportInstance = this.transports.get(transport.type);
                if (transportInstance) {
                    await transportInstance.send(entry, transport.options);
                }
                
            } catch (error) {
                // 전송 실패 처리
                this.handleTransportError(transport, error as Error, entry);
            }
        }
    }

    private shouldSendToTransport(entry: LogEntry, transport: LoggerConfig['transports'][0]): boolean {
        // 레벨 체크
        if (transport.level) {
            const levels: LogLevel[] = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'];
            const transportIndex = levels.indexOf(transport.level);
            const entryIndex = levels.indexOf(entry.level);
            
            if (entryIndex < transportIndex) {
                return false;
            }
        }
        
        // 필터 체크
        if (transport.filter) {
            const filter = transport.filter;
            
            if (filter.levels && !filter.levels.includes(entry.level)) {
                return false;
            }
            
            if (filter.categories && !filter.categories.includes(entry.context.category)) {
                return false;
            }
            
            if (filter.modules && entry.context.module && !filter.modules.includes(entry.context.module)) {
                return false;
            }
            
            if (filter.tags && entry.metadata.tags) {
                const hasMatchingTag = filter.tags.some(tag => entry.metadata.tags!.includes(tag));
                if (!hasMatchingTag) {
                    return false;
                }
            }
            
            if (filter.custom && !filter.custom(entry)) {
                return false;
            }
        }
        
        return true;
    }

    private handleTransportError(transport: LoggerConfig['transports'][0], error: Error, entry: LogEntry): void {
        // 재시도 로직
        if (transport.retry?.enabled) {
            this.retryTransport(transport, entry, 1);
        }
        
        // 에러 로깅 (자기 참조 방지)
        if (transport.type !== 'console') {
            console.error(`Log transport error (${transport.type}):`, error.message);
        }
    }

    private async retryTransport(transport: LoggerConfig['transports'][0], entry: LogEntry, attempt: number): Promise<void> {
        const retry = transport.retry!;
        
        if (attempt > retry.maxAttempts) {
            return;
        }
        
        // 지연 계산
        let delay = retry.delay;
        if (retry.backoff === 'exponential') {
            delay *= Math.pow(2, attempt - 1);
        } else if (retry.backoff === 'linear') {
            delay *= attempt;
        }
        
        // 지연 후 재시도
        setTimeout(async () => {
            try {
                const transportInstance = this.transports.get(transport.type);
                if (transportInstance) {
                    await transportInstance.send(entry, transport.options);
                }
            } catch (error) {
                this.retryTransport(transport, entry, attempt + 1);
            }
        }, delay);
    }

    private async flush(): Promise<void> {
        if (this.flushPromise) {
            return this.flushPromise;
        }
        
        if (this.queue.length === 0) {
            return;
        }
        
        this.flushPromise = this.performFlush();
        await this.flushPromise;
        this.flushPromise = undefined;
    }

    private async performFlush(): Promise<void> {
        const entries = [...this.queue];
        this.queue = [];
        
        if (this.queueTimer) {
            clearTimeout(this.queueTimer);
            this.queueTimer = undefined;
        }
        
        // 병렬 전송
        const promises = entries.map(entry => this.sendEntry(entry));
        await Promise.allSettled(promises);
        
        this.emit('logs_flushed', { count: entries.length });
    }

    private handleFatalLog(entry: LogEntry): void {
        // Fatal 로그 처리
        this.emit('fatal_log', { entry });
        
        // 프로세스 종료 전 정리
        setTimeout(() => {
            this.dispose();
            process.exit(1);
        }, 1000);
    }

    /**
     * 초기화 메소드들
     */
    private initializeTransports(): void {
        // 콘솔 전송
        this.transports.set('console', new ConsoleTransport());
        
        // 파일 전송
        this.transports.set('file', new FileTransport());
        
        // HTTP 전송
        this.transports.set('http', new HttpTransport());
        
        // 커스텀 전송은 외부에서 등록
    }

    private initializeFormatters(): void {
        this.formatters.set('text', new TextFormatter(this.config));
        this.formatters.set('json', new JsonFormatter(this.config));
        this.formatters.set('structured', new StructuredFormatter(this.config));
    }

    private initializeFilters(): void {
        // 기본 필터들 등록
        this.filters.set('default', new DefaultLogFilter());
    }

    private startBackgroundTasks(): void {
        // 주기적 분석
        if (this.globalConfig.analyticsEnabled) {
            setInterval(() => {
                this.analytics.performAnalysis();
            }, 60000); // 1분마다
        }
        
        // 정리 작업
        setInterval(() => {
            this.performCleanup();
        }, 300000); // 5분마다
    }

    private performCleanup(): void {
        // 만료된 엔트리 제거
        const retentionTime = Date.now() - (this.globalConfig.retentionDays * 24 * 60 * 60 * 1000);
        this.entries = this.entries.filter(e => e.timestamp >= retentionTime);
        
        // 메모리 사용량 체크
        if (this.entries.length > this.globalConfig.maxEntries) {
            const removeCount = Math.floor(this.globalConfig.maxEntries * 0.1);
            this.entries.splice(0, removeCount);
        }
        
        // GC 힌트
        if (global.gc) {
            global.gc();
        }
    }

    /**
     * 유틸리티 메소드들
     */
    private generateCorrelationId(): string {
        return `corr_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private getCurrentMemoryUsage(): number {
        return Math.round(process.memoryUsage().heapUsed / 1024 / 1024); // MB
    }

    private getBurstCount(): number {
        // 실제로는 슬라이딩 윈도우 구현
        return 0;
    }

    private incrementBurstCount(): void {
        // 실제로는 버스트 카운터 증가
    }

    private hasNestedProperty(obj: any, path: string): boolean {
        return path.split('.').reduce((current, key) => current && current[key] !== undefined, obj);
    }

    private setNestedProperty(obj: any, path: string, value: any): void {
        const keys = path.split('.');
        const lastKey = keys.pop()!;
        const target = keys.reduce((current, key) => current[key] = current[key] || {}, obj);
        target[lastKey] = value;
    }

    /**
     * 이벤트 시스템
     */
    on(event: string, listener: Function): void {
        if (!this.eventListeners[event]) {
            this.eventListeners[event] = [];
        }
        this.eventListeners[event].push(listener);
    }

    private emit(event: string, data: any): void {
        const listeners = this.eventListeners[event] || [];
        for (const listener of listeners) {
            try {
                listener(data);
            } catch (error) {
                console.error(`Event listener error: ${event}`, (error as Error).message);
            }
        }
    }

    /**
     * 조회 메소드들
     */
    getEntries(limit?: number): LogEntry[] {
        const entries = [...this.entries].reverse(); // 최신순
        return limit ? entries.slice(0, limit) : entries;
    }

    getEntriesByLevel(level: LogLevel, limit?: number): LogEntry[] {
        const entries = this.entries.filter(e => e.level === level).reverse();
        return limit ? entries.slice(0, limit) : entries;
    }

    getConfig(): LoggerConfig {
        return { ...this.config };
    }

    getStats(): any {
        const total = this.entries.length;
        const byLevel = this.entries.reduce((acc, entry) => {
            acc[entry.level] = (acc[entry.level] || 0) + 1;
            return acc;
        }, {} as { [level in LogLevel]: number });
        
        return { total, byLevel };
    }

    /**
     * 정리
     */
    dispose(): void {
        // 큐 플러시
        this.flush();
        
        // 타이머 정리
        if (this.queueTimer) {
            clearTimeout(this.queueTimer);
        }
        
        // 데이터 정리
        this.entries = [];
        this.queue = [];
        this.timers.clear();
        this.eventListeners = {};
    }
}

/**
 * 로거 인스턴스 클래스
 */
class LoggerInstance {
    constructor(
        private name: string,
        private system: LoggingSystem
    ) {}
    
    // LoggingSystem에 위임
    trace(message: string, data?: any): void { this.system.trace(message, data); }
    debug(message: string, data?: any): void { this.system.debug(message, data); }
    info(message: string, data?: any): void { this.system.info(message, data); }
    warn(message: string, data?: any): void { this.system.warn(message, data); }
    error(message: string, error?: Error, data?: any): void { this.system.error(message, error, data); }
    fatal(message: string, error?: Error, data?: any): void { this.system.fatal(message, error, data); }
}

/**
 * 전송 클래스들
 */
interface LogTransportInterface {
    send(entry: LogEntry, options: any): Promise<void>;
}

class ConsoleTransport implements LogTransportInterface {
    async send(entry: LogEntry, _options: any): Promise<void> {
        const message = entry.formatted || entry.message;
        
        switch (entry.level) {
            case 'trace':
            case 'debug':
                console.debug(message);
                break;
            case 'info':
                console.info(message);
                break;
            case 'warn':
                console.warn(message);
                break;
            case 'error':
            case 'fatal':
                console.error(message);
                break;
        }
    }
}

class FileTransport implements LogTransportInterface {
    async send(entry: LogEntry, options: any): Promise<void> {
        // 실제로는 파일 시스템에 쓰기
        const message = entry.formatted || JSON.stringify(entry);
        // fs.appendFileSync(options.filename, message + '\n');
        console.log(`[FILE] ${message}`);
    }
}

class HttpTransport implements LogTransportInterface {
    async send(entry: LogEntry, options: any): Promise<void> {
        // 실제로는 HTTP POST 요청
        const payload = { entry, timestamp: Date.now() };
        console.log(`[HTTP] Sending to ${options.url}:`, JSON.stringify(payload));
    }
}

/**
 * 포맷터 클래스들
 */
interface LogFormatter {
    format(entry: LogEntry): string;
}

class TextFormatter implements LogFormatter {
    constructor(private config: LoggerConfig) {}
    
    format(entry: LogEntry): string {
        const timestamp = this.formatTimestamp(entry.timestamp);
        const level = entry.level.toUpperCase().padEnd(5);
        const logger = entry.context.logger;
        const message = entry.message;
        
        let formatted = `${timestamp} [${level}] ${logger}: ${message}`;
        
        // 추가 데이터가 있으면 포함
        if (entry.metadata.data && Object.keys(entry.metadata.data).length > 0) {
            formatted += ` ${JSON.stringify(entry.metadata.data)}`;
        }
        
        // 에러 정보 포함
        if (entry.metadata.error) {
            formatted += `\n${entry.metadata.error.stack || entry.metadata.error.message}`;
        }
        
        return formatted;
    }
    
    private formatTimestamp(timestamp: number): string {
        switch (this.config.formatting.timestamp) {
            case 'iso':
                return new Date(timestamp).toISOString();
            case 'unix':
                return Math.floor(timestamp / 1000).toString();
            case 'epoch':
                return timestamp.toString();
            case 'custom':
                // 실제로는 custom format 적용
                return new Date(timestamp).toLocaleString();
            default:
                return new Date(timestamp).toISOString();
        }
    }
}

class JsonFormatter implements LogFormatter {
    constructor(private config: LoggerConfig) {}
    
    format(entry: LogEntry): string {
        const jsonConfig = this.config.formatting.json;
        
        if (jsonConfig.pretty) {
            return JSON.stringify(entry, null, jsonConfig.space);
        } else {
            return JSON.stringify(entry);
        }
    }
}

class StructuredFormatter implements LogFormatter {
    constructor(private config: LoggerConfig) {}
    
    format(entry: LogEntry): string {
        // 구조화된 형태로 포맷
        const structured = {
            '@timestamp': new Date(entry.timestamp).toISOString(),
            '@level': entry.level,
            '@message': entry.message,
            '@logger': entry.context.logger,
            '@category': entry.context.category,
            ...entry.metadata.data
        };
        
        if (entry.metadata.error) {
            structured['@error'] = entry.metadata.error;
        }
        
        return JSON.stringify(structured);
    }
}

/**
 * 필터 클래스들
 */
interface LogFilter {
    apply(entry: LogEntry): boolean;
}

class DefaultLogFilter implements LogFilter {
    apply(_entry: LogEntry): boolean {
        return true; // 기본적으로 모든 로그 통과
    }
}

/**
 * 분석 엔진 클래스
 */
class LogAnalyticsEngine {
    constructor(private system: LoggingSystem) {}
    
    async analyze(query: LogQuery): Promise<LogAnalytics> {
        const entries = this.filterEntries(query);
        
        return {
            stats: this.calculateStats(entries),
            patterns: this.analyzePatterns(entries),
            errors: this.analyzeErrors(entries),
            alerts: this.checkAlerts(entries)
        };
    }
    
    performAnalysis(): void {
        // 백그라운드 분석 수행
        const recentEntries = this.system.getEntries(1000);
        
        // 패턴 감지
        this.detectAnomalies(recentEntries);
        
        // 알림 체크
        this.checkRealTimeAlerts(recentEntries);
    }
    
    private filterEntries(query: LogQuery): LogEntry[] {
        const entries = this.system.getEntries();
        
        return entries.filter(entry => {
            // 시간 범위 필터
            if (entry.timestamp < query.timeRange.from || entry.timestamp > query.timeRange.to) {
                return false;
            }
            
            // 레벨 필터
            if (query.filters.levels && !query.filters.levels.includes(entry.level)) {
                return false;
            }
            
            // 카테고리 필터
            if (query.filters.categories && !query.filters.categories.includes(entry.context.category)) {
                return false;
            }
            
            // 메시지 필터
            if (query.filters.message && !entry.message.includes(query.filters.message)) {
                return false;
            }
            
            return true;
        });
    }
    
    private calculateStats(entries: LogEntry[]): LogAnalytics['stats'] {
        const byLevel = entries.reduce((acc, entry) => {
            acc[entry.level] = (acc[entry.level] || 0) + 1;
            return acc;
        }, {} as { [level in LogLevel]: number });
        
        const byCategory = entries.reduce((acc, entry) => {
            acc[entry.context.category] = (acc[entry.context.category] || 0) + 1;
            return acc;
        }, {} as { [category: string]: number });
        
        const byModule = entries.reduce((acc, entry) => {
            const module = entry.context.module || 'unknown';
            acc[module] = (acc[module] || 0) + 1;
            return acc;
        }, {} as { [module: string]: number });
        
        return {
            total: entries.length,
            byLevel,
            byCategory,
            byModule,
            timeline: [],
            performance: {
                avgDuration: 0,
                maxDuration: 0,
                avgMemoryUsage: 0,
                maxMemoryUsage: 0
            }
        };
    }
    
    private analyzePatterns(entries: LogEntry[]): LogAnalytics['patterns'] {
        // 패턴 분석 로직
        return [];
    }
    
    private analyzeErrors(entries: LogEntry[]): LogAnalytics['errors'] {
        const errorEntries = entries.filter(e => e.level === 'error' || e.level === 'fatal');
        
        const errorGroups = errorEntries.reduce((acc, entry) => {
            const errorType = entry.metadata.error?.name || 'UnknownError';
            
            if (!acc[errorType]) {
                acc[errorType] = {
                    type: errorType,
                    count: 0,
                    firstOccurrence: entry.timestamp,
                    lastOccurrence: entry.timestamp,
                    examples: [],
                    trend: 'stable' as const
                };
            }
            
            acc[errorType].count++;
            acc[errorType].lastOccurrence = Math.max(acc[errorType].lastOccurrence, entry.timestamp);
            
            if (acc[errorType].examples.length < 3) {
                acc[errorType].examples.push(entry);
            }
            
            return acc;
        }, {} as { [type: string]: LogAnalytics['errors'][0] });
        
        return Object.values(errorGroups);
    }
    
    private checkAlerts(_entries: LogEntry[]): LogAnalytics['alerts'] {
        // 알림 체크 로직
        return [];
    }
    
    private detectAnomalies(_entries: LogEntry[]): void {
        // 이상 탐지 로직
    }
    
    private checkRealTimeAlerts(_entries: LogEntry[]): void {
        // 실시간 알림 체크
    }
}

/**
 * 검색 엔진 클래스
 */
class LogSearchEngine {
    constructor(private system: LoggingSystem) {}
    
    async search(query: LogQuery): Promise<{ entries: LogEntry[]; total: number; aggregations?: any }> {
        const entries = this.system.getEntries();
        const filtered = this.applyFilters(entries, query);
        const sorted = this.applySorting(filtered, query.sort);
        const paginated = this.applyPagination(sorted, query.pagination);
        
        return {
            entries: paginated,
            total: filtered.length
        };
    }
    
    stream(query: Omit<LogQuery, 'pagination'>, callback: (entry: LogEntry) => void): () => void {
        const unsubscribe = () => {
            // 구독 해제 로직
        };
        
        // 실시간 스트리밍 로직
        this.system.on('log_created', ({ entry }) => {
            if (this.matchesQuery(entry, query)) {
                callback(entry);
            }
        });
        
        return unsubscribe;
    }
    
    private applyFilters(entries: LogEntry[], query: LogQuery): LogEntry[] {
        return entries.filter(entry => this.matchesQuery(entry, query));
    }
    
    private matchesQuery(entry: LogEntry, query: Omit<LogQuery, 'pagination' | 'sort'>): boolean {
        // 시간 범위
        if (entry.timestamp < query.timeRange.from || entry.timestamp > query.timeRange.to) {
            return false;
        }
        
        // 필터 적용
        if (query.filters.levels && !query.filters.levels.includes(entry.level)) {
            return false;
        }
        
        if (query.filters.message && !entry.message.includes(query.filters.message)) {
            return false;
        }
        
        return true;
    }
    
    private applySorting(entries: LogEntry[], sort: LogQuery['sort']): LogEntry[] {
        return entries.sort((a, b) => {
            const aValue = this.getFieldValue(a, sort.field);
            const bValue = this.getFieldValue(b, sort.field);
            
            if (sort.order === 'asc') {
                return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
            } else {
                return aValue > bValue ? -1 : aValue < bValue ? 1 : 0;
            }
        });
    }
    
    private applyPagination(entries: LogEntry[], pagination: LogQuery['pagination']): LogEntry[] {
        const start = pagination.offset;
        const end = start + pagination.limit;
        return entries.slice(start, end);
    }
    
    private getFieldValue(entry: LogEntry, field: string): any {
        switch (field) {
            case 'timestamp': return entry.timestamp;
            case 'level': return entry.level;
            case 'message': return entry.message;
            case 'logger': return entry.context.logger;
            default: return entry.timestamp;
        }
    }
}

/**
 * 로거 팩토리
 */
export class LoggerFactory {
    private static instance: LoggerFactory;
    private loggers = new Map<string, LoggingSystem>();
    
    static getInstance(): LoggerFactory {
        if (!LoggerFactory.instance) {
            LoggerFactory.instance = new LoggerFactory();
        }
        return LoggerFactory.instance;
    }
    
    createLogger(config: LoggerConfig, globalConfig?: any): Logger {
        const existingLogger = this.loggers.get(config.name);
        if (existingLogger) {
            return existingLogger;
        }
        
        const defaultGlobalConfig = {
            maxEntries: 10000,
            retentionDays: 7,
            analyticsEnabled: true,
            searchEnabled: true,
            compressionEnabled: false,
            encryptionEnabled: false,
            auditEnabled: true,
            performanceTracking: true
        };
        
        const logger = new LoggingSystem(config, globalConfig || defaultGlobalConfig);
        this.loggers.set(config.name, logger);
        
        return logger;
    }
    
    getLogger(name: string): Logger | null {
        return this.loggers.get(name) || null;
    }
    
    dispose(): void {
        for (const [_name, logger] of this.loggers.entries()) {
            logger.dispose();
        }
        this.loggers.clear();
    }
}