/**
 * Tracing.ts
 * 분산 추적 및 요청 흐름 추적 시스템
 * OpenTelemetry 호환, 분산 트레이싱, 성능 분석
 */

export type SpanKind = 'server' | 'client' | 'producer' | 'consumer' | 'internal';
export type SpanStatus = 'unset' | 'ok' | 'error';
export type TraceFlags = number; // 8-bit flags
export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

export interface TraceContext {
    /** W3C 표준 */
    traceId: string; // 32 hex chars
    spanId: string; // 16 hex chars
    traceFlags: TraceFlags;
    
    /** 추가 컨텍스트 */
    baggage?: { [key: string]: string };
    traceState?: string; // vendor-specific data
}

export interface Span {
    /** 기본 정보 */
    traceId: string;
    spanId: string;
    parentSpanId?: string;
    
    /** 스팬 속성 */
    operationName: string;
    serviceName: string;
    kind: SpanKind;
    status: SpanStatus;
    
    /** 타이밍 */
    startTime: number; // microseconds
    endTime?: number; // microseconds
    duration?: number; // microseconds
    
    /** 속성 */
    tags: { [key: string]: string | number | boolean };
    logs: Array<{
        timestamp: number;
        level: LogLevel;
        message: string;
        fields?: { [key: string]: any };
    }>;
    
    /** 리소스 정보 */
    resource: {
        serviceName: string;
        serviceVersion: string;
        serviceInstance: string;
        hostname: string;
        processId: number;
        
        /** 환경 정보 */
        environment: string;
        deployment: string;
        region: string;
        zone?: string;
    };
    
    /** 이벤트 */
    events: Array<{
        name: string;
        timestamp: number;
        attributes?: { [key: string]: any };
    }>;
    
    /** 상태 */
    finished: boolean;
    exported: boolean;
    
    /** 메타데이터 */
    createdAt: number;
    updatedAt: number;
}

export interface Trace {
    /** 트레이스 정보 */
    traceId: string;
    rootSpan?: Span;
    spans: Span[];
    
    /** 통계 */
    totalSpans: number;
    finishedSpans: number;
    errorSpans: number;
    
    /** 성능 정보 */
    totalDuration: number; // microseconds
    criticalPath: string[]; // spanIds
    
    /** 서비스 맵 */
    services: Array<{
        name: string;
        spans: number;
        errors: number;
        avgDuration: number;
    }>;
    
    /** 상태 */
    status: 'active' | 'completed' | 'error' | 'timeout';
    startTime: number;
    endTime?: number;
    
    /** 메타데이터 */
    tags: { [key: string]: string };
    createdAt: number;
    updatedAt: number;
}

export interface TraceQuery {
    /** 필터 조건 */
    traceIds?: string[];
    serviceNames?: string[];
    operationNames?: string[];
    
    /** 시간 범위 */
    startTimeMin?: number;
    startTimeMax?: number;
    duration?: {
        min?: number;
        max?: number;
    };
    
    /** 상태 필터 */
    hasErrors?: boolean;
    status?: SpanStatus[];
    
    /** 태그 필터 */
    tags?: { [key: string]: string | number | boolean };
    
    /** 페이지네이션 */
    limit?: number;
    offset?: number;
    
    /** 정렬 */
    orderBy?: 'startTime' | 'duration' | 'spanCount';
    orderDirection?: 'asc' | 'desc';
}

export interface TracingMetrics {
    /** 전체 통계 */
    totalTraces: number;
    activeTraces: number;
    completedTraces: number;
    errorTraces: number;
    
    /** 성능 통계 */
    avgTraceDuration: number;
    p50TraceDuration: number;
    p90TraceDuration: number;
    p99TraceDuration: number;
    
    /** 서비스별 통계 */
    serviceMetrics: { [serviceName: string]: {
        totalSpans: number;
        errorSpans: number;
        avgDuration: number;
        throughput: number; // spans per second
    }};
    
    /** 오류 통계 */
    errorRate: number;
    topErrors: Array<{
        message: string;
        count: number;
        services: string[];
    }>;
    
    /** 성능 이슈 */
    slowOperations: Array<{
        operationName: string;
        serviceName: string;
        avgDuration: number;
        count: number;
    }>;
}

export interface TraceExporter {
    /** 익스포터 정보 */
    name: string;
    type: 'jaeger' | 'zipkin' | 'otlp' | 'console' | 'file' | 'custom';
    enabled: boolean;
    
    /** 설정 */
    config: {
        endpoint?: string;
        headers?: { [key: string]: string };
        timeout?: number;
        compression?: 'gzip' | 'none';
        
        /** Jaeger 설정 */
        jaeger?: {
            agentEndpoint?: string;
            collectorEndpoint?: string;
            username?: string;
            password?: string;
        };
        
        /** Zipkin 설정 */
        zipkin?: {
            endpoint: string;
            serviceName: string;
        };
        
        /** OTLP 설정 */
        otlp?: {
            endpoint: string;
            headers?: { [key: string]: string };
            protocol: 'grpc' | 'http';
        };
        
        /** 파일 설정 */
        file?: {
            path: string;
            maxSize: number;
            rotation: boolean;
        };
    };
    
    /** 배치 설정 */
    batchConfig: {
        maxExportBatchSize: number;
        exportTimeoutMillis: number;
        maxQueueSize: number;
        scheduledDelayMillis: number;
    };
    
    /** 상태 */
    lastExport?: number;
    exportedSpans: number;
    failedExports: number;
}

export interface TracingSampler {
    /** 샘플러 정보 */
    name: string;
    type: 'always_on' | 'always_off' | 'trace_id_ratio' | 'parent_based' | 'custom';
    
    /** 설정 */
    config: {
        /** 비율 샘플러 */
        ratio?: number; // 0.0 - 1.0
        
        /** 부모 기반 샘플러 */
        parentBased?: {
            root: TracingSampler;
            remoteParentSampled: TracingSampler;
            remoteParentNotSampled: TracingSampler;
            localParentSampled: TracingSampler;
            localParentNotSampled: TracingSampler;
        };
        
        /** 커스텀 로직 */
        customLogic?: (context: TraceContext, operationName: string, attributes: any) => boolean;
    };
    
    /** 통계 */
    totalDecisions: number;
    sampledDecisions: number;
    droppedDecisions: number;
}

export class TracingSystem {
    private traces = new Map<string, Trace>();
    private spans = new Map<string, Span>();
    private exporters: TraceExporter[] = [];
    private sampler?: TracingSampler;
    
    private exportTimer?: NodeJS.Timeout;
    private metricsTimer?: NodeJS.Timeout;
    private cleanupTimer?: NodeJS.Timeout;
    
    private currentMetrics?: TracingMetrics;
    private eventListeners: { [event: string]: Function[] } = {};

    constructor(
        private config: {
            serviceName: string;
            serviceVersion: string;
            serviceInstance: string;
            environment: string;
            
            /** 제한 설정 */
            maxTracesInMemory: number;
            maxSpansPerTrace: number;
            traceTimeout: number; // ms
            
            /** 내보내기 설정 */
            exportInterval: number; // ms
            batchSize: number;
            
            /** 메트릭 설정 */
            metricsInterval: number; // ms
            
            /** 정리 설정 */
            cleanupInterval: number; // ms
            retentionPeriod: number; // ms
            
            logLevel: 'debug' | 'info' | 'warn' | 'error';
        }
    ) {
        this.startBackgroundTasks();
    }

    /**
     * 스팬 생성 및 관리
     */
    startSpan(
        operationName: string,
        options: {
            parent?: TraceContext;
            kind?: SpanKind;
            startTime?: number;
            tags?: { [key: string]: string | number | boolean };
            links?: Array<{ context: TraceContext; attributes?: any }>;
        } = {}
    ): Span {
        const now = this.getCurrentTimeMicros();
        const traceId = options.parent?.traceId || this.generateTraceId();
        const spanId = this.generateSpanId();
        
        // 샘플링 결정
        if (this.sampler && !this.shouldSample(traceId, operationName, options.tags || {})) {
            // 샘플링되지 않은 스팬은 noop 스팬 반환
            return this.createNoopSpan(traceId, spanId);
        }
        
        const span: Span = {
            traceId,
            spanId,
            parentSpanId: options.parent?.spanId,
            operationName,
            serviceName: this.config.serviceName,
            kind: options.kind || 'internal',
            status: 'unset',
            startTime: options.startTime || now,
            tags: { ...options.tags } || {},
            logs: [],
            resource: {
                serviceName: this.config.serviceName,
                serviceVersion: this.config.serviceVersion,
                serviceInstance: this.config.serviceInstance,
                hostname: process.env.HOSTNAME || 'unknown',
                processId: process.pid,
                environment: this.config.environment,
                deployment: process.env.DEPLOYMENT || 'unknown',
                region: process.env.REGION || 'unknown',
                zone: process.env.ZONE
            },
            events: [],
            finished: false,
            exported: false,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        
        this.spans.set(spanId, span);
        
        // 트레이스 업데이트
        this.updateTrace(span);
        
        this.emit('span_started', { span });
        
        this.log('debug', `스팬 시작: ${operationName} (${spanId})`);
        
        return span;
    }

    finishSpan(spanId: string, options: {
        endTime?: number;
        status?: SpanStatus;
        statusMessage?: string;
    } = {}): boolean {
        const span = this.spans.get(spanId);
        if (!span || span.finished) {
            return false;
        }
        
        const endTime = options.endTime || this.getCurrentTimeMicros();
        
        span.endTime = endTime;
        span.duration = endTime - span.startTime;
        span.status = options.status || 'ok';
        span.finished = true;
        span.updatedAt = Date.now();
        
        if (options.statusMessage) {
            span.tags['status.message'] = options.statusMessage;
        }
        
        // 트레이스 업데이트
        this.updateTrace(span);
        
        this.emit('span_finished', { span });
        
        this.log('debug', `스팬 완료: ${span.operationName} (${spanId}, ${span.duration}μs)`);
        
        return true;
    }

    addSpanTag(spanId: string, key: string, value: string | number | boolean): boolean {
        const span = this.spans.get(spanId);
        if (!span) {
            return false;
        }
        
        span.tags[key] = value;
        span.updatedAt = Date.now();
        
        this.emit('span_tag_added', { spanId, key, value });
        
        return true;
    }

    addSpanLog(spanId: string, level: LogLevel, message: string, fields?: any): boolean {
        const span = this.spans.get(spanId);
        if (!span) {
            return false;
        }
        
        span.logs.push({
            timestamp: this.getCurrentTimeMicros(),
            level,
            message,
            fields
        });
        
        span.updatedAt = Date.now();
        
        this.emit('span_log_added', { spanId, level, message, fields });
        
        return true;
    }

    addSpanEvent(spanId: string, name: string, attributes?: any): boolean {
        const span = this.spans.get(spanId);
        if (!span) {
            return false;
        }
        
        span.events.push({
            name,
            timestamp: this.getCurrentTimeMicros(),
            attributes
        });
        
        span.updatedAt = Date.now();
        
        this.emit('span_event_added', { spanId, name, attributes });
        
        return true;
    }

    setSpanStatus(spanId: string, status: SpanStatus, message?: string): boolean {
        const span = this.spans.get(spanId);
        if (!span) {
            return false;
        }
        
        span.status = status;
        
        if (message) {
            span.tags['status.message'] = message;
        }
        
        span.updatedAt = Date.now();
        
        this.emit('span_status_changed', { spanId, status, message });
        
        return true;
    }

    /**
     * 트레이스 관리
     */
    private updateTrace(span: Span): void {
        let trace = this.traces.get(span.traceId);
        
        if (!trace) {
            trace = {
                traceId: span.traceId,
                spans: [],
                totalSpans: 0,
                finishedSpans: 0,
                errorSpans: 0,
                totalDuration: 0,
                criticalPath: [],
                services: [],
                status: 'active',
                startTime: span.startTime,
                tags: {},
                createdAt: Date.now(),
                updatedAt: Date.now()
            };
            
            this.traces.set(span.traceId, trace);
        }
        
        // 스팬 추가 또는 업데이트
        const existingIndex = trace.spans.findIndex(s => s.spanId === span.spanId);
        if (existingIndex >= 0) {
            trace.spans[existingIndex] = span;
        } else {
            trace.spans.push(span);
            trace.totalSpans++;
        }
        
        // 루트 스팬 설정
        if (!span.parentSpanId) {
            trace.rootSpan = span;
        }
        
        // 통계 업데이트
        trace.finishedSpans = trace.spans.filter(s => s.finished).length;
        trace.errorSpans = trace.spans.filter(s => s.status === 'error').length;
        
        // 서비스 맵 업데이트
        this.updateServiceMap(trace);
        
        // 크리티컬 패스 계산
        if (trace.finishedSpans === trace.totalSpans) {
            trace.criticalPath = this.calculateCriticalPath(trace);
            trace.totalDuration = this.calculateTotalDuration(trace);
            trace.status = trace.errorSpans > 0 ? 'error' : 'completed';
            trace.endTime = Math.max(...trace.spans.map(s => s.endTime || s.startTime));
        }
        
        trace.updatedAt = Date.now();
        
        this.emit('trace_updated', { trace });
    }

    private updateServiceMap(trace: Trace): void {
        const serviceMap = new Map<string, { spans: number; errors: number; totalDuration: number }>();
        
        for (const span of trace.spans) {
            const service = serviceMap.get(span.serviceName) || { spans: 0, errors: 0, totalDuration: 0 };
            service.spans++;
            
            if (span.status === 'error') {
                service.errors++;
            }
            
            if (span.duration) {
                service.totalDuration += span.duration;
            }
            
            serviceMap.set(span.serviceName, service);
        }
        
        trace.services = Array.from(serviceMap.entries()).map(([name, stats]) => ({
            name,
            spans: stats.spans,
            errors: stats.errors,
            avgDuration: stats.spans > 0 ? stats.totalDuration / stats.spans : 0
        }));
    }

    private calculateCriticalPath(trace: Trace): string[] {
        if (!trace.rootSpan) {
            return [];
        }
        
        const path: string[] = [];
        
        // DFS를 통한 가장 긴 경로 찾기
        const findLongestPath = (spanId: string, currentPath: string[], currentDuration: number): { path: string[], duration: number } => {
            const span = trace.spans.find(s => s.spanId === spanId);
            if (!span) {
                return { path: currentPath, duration: currentDuration };
            }
            
            const newPath = [...currentPath, spanId];
            const newDuration = currentDuration + (span.duration || 0);
            
            const children = trace.spans.filter(s => s.parentSpanId === spanId);
            if (children.length === 0) {
                return { path: newPath, duration: newDuration };
            }
            
            let longestChild = { path: newPath, duration: newDuration };
            for (const child of children) {
                const childPath = findLongestPath(child.spanId, newPath, newDuration);
                if (childPath.duration > longestChild.duration) {
                    longestChild = childPath;
                }
            }
            
            return longestChild;
        };
        
        const result = findLongestPath(trace.rootSpan.spanId, [], 0);
        return result.path;
    }

    private calculateTotalDuration(trace: Trace): number {
        if (!trace.rootSpan) {
            return 0;
        }
        
        return trace.rootSpan.duration || 0;
    }

    /**
     * 샘플링
     */
    setSampler(sampler: TracingSampler): void {
        this.sampler = sampler;
        this.log('info', `트레이싱 샘플러 설정: ${sampler.name} (${sampler.type})`);
    }

    private shouldSample(traceId: string, operationName: string, attributes: any): boolean {
        if (!this.sampler) {
            return true; // 기본적으로 모든 스팬 수집
        }
        
        this.sampler.totalDecisions++;
        
        let shouldSample = false;
        
        switch (this.sampler.type) {
            case 'always_on':
                shouldSample = true;
                break;
                
            case 'always_off':
                shouldSample = false;
                break;
                
            case 'trace_id_ratio':
                const ratio = this.sampler.config.ratio || 0.1;
                const traceIdValue = parseInt(traceId.slice(-8), 16);
                shouldSample = (traceIdValue / 0xFFFFFFFF) < ratio;
                break;
                
            case 'custom':
                if (this.sampler.config.customLogic) {
                    shouldSample = this.sampler.config.customLogic(
                        { traceId, spanId: '', traceFlags: 0 },
                        operationName,
                        attributes
                    );
                }
                break;
                
            default:
                shouldSample = true;
        }
        
        if (shouldSample) {
            this.sampler.sampledDecisions++;
        } else {
            this.sampler.droppedDecisions++;
        }
        
        return shouldSample;
    }

    private createNoopSpan(traceId: string, spanId: string): Span {
        return {
            traceId,
            spanId,
            operationName: 'noop',
            serviceName: 'noop',
            kind: 'internal',
            status: 'unset',
            startTime: 0,
            tags: {},
            logs: [],
            resource: {
                serviceName: 'noop',
                serviceVersion: '0.0.0',
                serviceInstance: 'noop',
                hostname: 'noop',
                processId: 0,
                environment: 'noop',
                deployment: 'noop',
                region: 'noop'
            },
            events: [],
            finished: true,
            exported: true,
            createdAt: 0,
            updatedAt: 0
        };
    }

    /**
     * 내보내기 관리
     */
    addExporter(exporter: TraceExporter): void {
        this.exporters.push(exporter);
        this.log('info', `트레이스 익스포터 추가: ${exporter.name} (${exporter.type})`);
    }

    removeExporter(exporterName: string): boolean {
        const index = this.exporters.findIndex(e => e.name === exporterName);
        if (index >= 0) {
            this.exporters.splice(index, 1);
            this.log('info', `트레이스 익스포터 제거: ${exporterName}`);
            return true;
        }
        return false;
    }

    private async exportSpans(): Promise<void> {
        const spansToExport = Array.from(this.spans.values())
            .filter(span => span.finished && !span.exported);
        
        if (spansToExport.length === 0) {
            return;
        }
        
        for (const exporter of this.exporters) {
            if (!exporter.enabled) {
                continue;
            }
            
            try {
                const batchSize = Math.min(spansToExport.length, exporter.batchConfig.maxExportBatchSize);
                const batch = spansToExport.slice(0, batchSize);
                
                await this.exportSpanBatch(exporter, batch);
                
                // 성공한 스팬들을 exported로 표시
                for (const span of batch) {
                    span.exported = true;
                }
                
                exporter.exportedSpans += batch.length;
                exporter.lastExport = Date.now();
                
                this.log('debug', `스팬 내보내기 완료: ${batch.length}개 스팬 -> ${exporter.name}`);
                
            } catch (error) {
                exporter.failedExports++;
                this.log('error', `스팬 내보내기 실패: ${exporter.name} - ${(error as Error).message}`);
            }
        }
    }

    private async exportSpanBatch(exporter: TraceExporter, spans: Span[]): Promise<void> {
        switch (exporter.type) {
            case 'console':
                await this.exportToConsole(spans);
                break;
                
            case 'file':
                await this.exportToFile(exporter, spans);
                break;
                
            case 'jaeger':
                await this.exportToJaeger(exporter, spans);
                break;
                
            case 'zipkin':
                await this.exportToZipkin(exporter, spans);
                break;
                
            case 'otlp':
                await this.exportToOTLP(exporter, spans);
                break;
                
            case 'custom':
                // 커스텀 익스포터는 외부에서 구현
                break;
                
            default:
                throw new Error(`지원되지 않는 익스포터 타입: ${exporter.type}`);
        }
    }

    private async exportToConsole(spans: Span[]): Promise<void> {
        for (const span of spans) {
            console.log('TRACE:', JSON.stringify({
                traceId: span.traceId,
                spanId: span.spanId,
                parentSpanId: span.parentSpanId,
                operationName: span.operationName,
                serviceName: span.serviceName,
                duration: span.duration,
                status: span.status,
                tags: span.tags
            }, null, 2));
        }
    }

    private async exportToFile(exporter: TraceExporter, spans: Span[]): Promise<void> {
        const filePath = exporter.config.file?.path || './traces.jsonl';
        
        // 실제 구현에서는 파일 시스템에 쓰기
        this.log('debug', `파일 내보내기: ${spans.length}개 스팬 -> ${filePath}`);
    }

    private async exportToJaeger(exporter: TraceExporter, spans: Span[]): Promise<void> {
        const endpoint = exporter.config.jaeger?.collectorEndpoint;
        if (!endpoint) {
            throw new Error('Jaeger 컬렉터 엔드포인트가 설정되지 않았습니다');
        }
        
        // 실제 구현에서는 Jaeger API 호출
        this.log('debug', `Jaeger 내보내기: ${spans.length}개 스팬 -> ${endpoint}`);
    }

    private async exportToZipkin(exporter: TraceExporter, spans: Span[]): Promise<void> {
        const endpoint = exporter.config.zipkin?.endpoint;
        if (!endpoint) {
            throw new Error('Zipkin 엔드포인트가 설정되지 않았습니다');
        }
        
        // 실제 구현에서는 Zipkin API 호출
        this.log('debug', `Zipkin 내보내기: ${spans.length}개 스팬 -> ${endpoint}`);
    }

    private async exportToOTLP(exporter: TraceExporter, spans: Span[]): Promise<void> {
        const endpoint = exporter.config.otlp?.endpoint;
        if (!endpoint) {
            throw new Error('OTLP 엔드포인트가 설정되지 않았습니다');
        }
        
        // 실제 구현에서는 OTLP API 호출
        this.log('debug', `OTLP 내보내기: ${spans.length}개 스팬 -> ${endpoint}`);
    }

    /**
     * 조회 및 검색
     */
    queryTraces(query: TraceQuery): Trace[] {
        let traces = Array.from(this.traces.values());
        
        // 필터 적용
        if (query.traceIds && query.traceIds.length > 0) {
            traces = traces.filter(t => query.traceIds!.includes(t.traceId));
        }
        
        if (query.serviceNames && query.serviceNames.length > 0) {
            traces = traces.filter(t => 
                t.spans.some(s => query.serviceNames!.includes(s.serviceName))
            );
        }
        
        if (query.operationNames && query.operationNames.length > 0) {
            traces = traces.filter(t => 
                t.spans.some(s => query.operationNames!.includes(s.operationName))
            );
        }
        
        if (query.startTimeMin || query.startTimeMax) {
            traces = traces.filter(t => {
                if (query.startTimeMin && t.startTime < query.startTimeMin) return false;
                if (query.startTimeMax && t.startTime > query.startTimeMax) return false;
                return true;
            });
        }
        
        if (query.duration) {
            traces = traces.filter(t => {
                if (query.duration!.min && t.totalDuration < query.duration!.min) return false;
                if (query.duration!.max && t.totalDuration > query.duration!.max) return false;
                return true;
            });
        }
        
        if (query.hasErrors !== undefined) {
            traces = traces.filter(t => (t.errorSpans > 0) === query.hasErrors);
        }
        
        if (query.status && query.status.length > 0) {
            traces = traces.filter(t => 
                t.spans.some(s => query.status!.includes(s.status))
            );
        }
        
        if (query.tags) {
            traces = traces.filter(t =>
                t.spans.some(s => 
                    Object.entries(query.tags!).every(([key, value]) => s.tags[key] === value)
                )
            );
        }
        
        // 정렬
        if (query.orderBy) {
            traces.sort((a, b) => {
                let aValue: number, bValue: number;
                
                switch (query.orderBy) {
                    case 'startTime':
                        aValue = a.startTime;
                        bValue = b.startTime;
                        break;
                    case 'duration':
                        aValue = a.totalDuration;
                        bValue = b.totalDuration;
                        break;
                    case 'spanCount':
                        aValue = a.totalSpans;
                        bValue = b.totalSpans;
                        break;
                    default:
                        return 0;
                }
                
                const result = aValue - bValue;
                return query.orderDirection === 'desc' ? -result : result;
            });
        }
        
        // 페이지네이션
        if (query.offset || query.limit) {
            const offset = query.offset || 0;
            const limit = query.limit || 100;
            traces = traces.slice(offset, offset + limit);
        }
        
        return traces;
    }

    getTrace(traceId: string): Trace | null {
        return this.traces.get(traceId) || null;
    }

    getSpan(spanId: string): Span | null {
        return this.spans.get(spanId) || null;
    }

    getSpansByTrace(traceId: string): Span[] {
        return Array.from(this.spans.values()).filter(s => s.traceId === traceId);
    }

    /**
     * 메트릭 생성
     */
    private async updateMetrics(): Promise<void> {
        const traces = Array.from(this.traces.values());
        const spans = Array.from(this.spans.values());
        
        // 전체 통계
        const totalTraces = traces.length;
        const activeTraces = traces.filter(t => t.status === 'active').length;
        const completedTraces = traces.filter(t => t.status === 'completed').length;
        const errorTraces = traces.filter(t => t.status === 'error').length;
        
        // 성능 통계
        const completedTraceDurations = traces
            .filter(t => t.status === 'completed' && t.totalDuration > 0)
            .map(t => t.totalDuration)
            .sort((a, b) => a - b);
        
        const avgTraceDuration = completedTraceDurations.length > 0 
            ? completedTraceDurations.reduce((a, b) => a + b) / completedTraceDurations.length 
            : 0;
        
        const p50Index = Math.floor(completedTraceDurations.length * 0.5);
        const p90Index = Math.floor(completedTraceDurations.length * 0.9);
        const p99Index = Math.floor(completedTraceDurations.length * 0.99);
        
        // 서비스별 통계
        const serviceMap = new Map<string, { spans: number; errors: number; totalDuration: number }>();
        
        for (const span of spans) {
            const service = serviceMap.get(span.serviceName) || { spans: 0, errors: 0, totalDuration: 0 };
            service.spans++;
            
            if (span.status === 'error') {
                service.errors++;
            }
            
            if (span.duration) {
                service.totalDuration += span.duration;
            }
            
            serviceMap.set(span.serviceName, service);
        }
        
        const serviceMetrics: TracingMetrics['serviceMetrics'] = {};
        for (const [serviceName, stats] of serviceMap.entries()) {
            serviceMetrics[serviceName] = {
                totalSpans: stats.spans,
                errorSpans: stats.errors,
                avgDuration: stats.spans > 0 ? stats.totalDuration / stats.spans : 0,
                throughput: stats.spans / (this.config.metricsInterval / 1000) // spans per second
            };
        }
        
        // 오류 통계
        const errorSpans = spans.filter(s => s.status === 'error');
        const errorRate = spans.length > 0 ? (errorSpans.length / spans.length) * 100 : 0;
        
        const errorMap = new Map<string, { count: number; services: Set<string> }>();
        for (const span of errorSpans) {
            const message = span.tags['error.message'] as string || 'Unknown error';
            const error = errorMap.get(message) || { count: 0, services: new Set() };
            error.count++;
            error.services.add(span.serviceName);
            errorMap.set(message, error);
        }
        
        const topErrors = Array.from(errorMap.entries())
            .map(([message, stats]) => ({
                message,
                count: stats.count,
                services: Array.from(stats.services)
            }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 10);
        
        // 느린 오퍼레이션
        const operationMap = new Map<string, { service: string; durations: number[] }>();
        for (const span of spans.filter(s => s.duration && s.duration > 0)) {
            const key = `${span.serviceName}::${span.operationName}`;
            const operation = operationMap.get(key) || { service: span.serviceName, durations: [] };
            operation.durations.push(span.duration!);
            operationMap.set(key, operation);
        }
        
        const slowOperations = Array.from(operationMap.entries())
            .map(([key, stats]) => {
                const [serviceName, operationName] = key.split('::');
                const avgDuration = stats.durations.reduce((a, b) => a + b) / stats.durations.length;
                return {
                    operationName,
                    serviceName,
                    avgDuration,
                    count: stats.durations.length
                };
            })
            .filter(op => op.avgDuration > 10000) // 10ms 이상
            .sort((a, b) => b.avgDuration - a.avgDuration)
            .slice(0, 10);
        
        this.currentMetrics = {
            totalTraces,
            activeTraces,
            completedTraces,
            errorTraces,
            avgTraceDuration,
            p50TraceDuration: completedTraceDurations[p50Index] || 0,
            p90TraceDuration: completedTraceDurations[p90Index] || 0,
            p99TraceDuration: completedTraceDurations[p99Index] || 0,
            serviceMetrics,
            errorRate,
            topErrors,
            slowOperations
        };
        
        this.emit('metrics_updated', { metrics: this.currentMetrics });
    }

    getMetrics(): TracingMetrics | null {
        return this.currentMetrics || null;
    }

    /**
     * 정리 작업
     */
    private async cleanup(): Promise<void> {
        const now = Date.now();
        const cutoffTime = now - this.config.retentionPeriod;
        
        // 오래된 트레이스 제거
        let removedTraces = 0;
        for (const [traceId, trace] of this.traces.entries()) {
            if (trace.createdAt < cutoffTime) {
                // 관련 스팬들도 제거
                for (const span of trace.spans) {
                    this.spans.delete(span.spanId);
                }
                
                this.traces.delete(traceId);
                removedTraces++;
            }
        }
        
        // 메모리 제한 확인
        if (this.traces.size > this.config.maxTracesInMemory) {
            const sortedTraces = Array.from(this.traces.entries())
                .sort(([, a], [, b]) => a.createdAt - b.createdAt);
            
            const toRemove = sortedTraces.slice(0, this.traces.size - this.config.maxTracesInMemory);
            
            for (const [traceId, trace] of toRemove) {
                for (const span of trace.spans) {
                    this.spans.delete(span.spanId);
                }
                this.traces.delete(traceId);
                removedTraces++;
            }
        }
        
        // 타임아웃된 활성 트레이스 처리
        let timedOutTraces = 0;
        for (const trace of this.traces.values()) {
            if (trace.status === 'active' && now - trace.createdAt > this.config.traceTimeout) {
                trace.status = 'timeout';
                timedOutTraces++;
            }
        }
        
        if (removedTraces > 0 || timedOutTraces > 0) {
            this.log('info', `정리 완료: ${removedTraces}개 트레이스 제거, ${timedOutTraces}개 트레이스 타임아웃`);
        }
        
        this.emit('cleanup_completed', { removedTraces, timedOutTraces });
    }

    /**
     * 백그라운드 작업
     */
    private startBackgroundTasks(): void {
        // 스팬 내보내기
        this.exportTimer = setInterval(() => {
            this.exportSpans();
        }, this.config.exportInterval);
        
        // 메트릭 업데이트
        this.metricsTimer = setInterval(() => {
            this.updateMetrics();
        }, this.config.metricsInterval);
        
        // 정리 작업
        this.cleanupTimer = setInterval(() => {
            this.cleanup();
        }, this.config.cleanupInterval);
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
                this.log('error', `이벤트 리스너 오류: ${event} - ${(error as Error).message}`);
            }
        }
    }

    /**
     * 정리
     */
    dispose(): void {
        // 타이머 정리
        if (this.exportTimer) {
            clearInterval(this.exportTimer);
        }
        
        if (this.metricsTimer) {
            clearInterval(this.metricsTimer);
        }
        
        if (this.cleanupTimer) {
            clearInterval(this.cleanupTimer);
        }
        
        // 데이터 정리
        this.traces.clear();
        this.spans.clear();
        this.exporters = [];
        this.eventListeners = {};
        this.currentMetrics = undefined;
        this.sampler = undefined;
    }

    /**
     * 유틸리티 메소드들
     */
    private generateTraceId(): string {
        // 32 hex characters
        return Array.from({ length: 32 }, () => 
            Math.floor(Math.random() * 16).toString(16)
        ).join('');
    }

    private generateSpanId(): string {
        // 16 hex characters
        return Array.from({ length: 16 }, () => 
            Math.floor(Math.random() * 16).toString(16)
        ).join('');
    }

    private getCurrentTimeMicros(): number {
        return process.hrtime.bigint() ? Number(process.hrtime.bigint() / 1000n) : Date.now() * 1000;
    }

    private log(level: 'debug' | 'info' | 'warn' | 'error', message: string): void {
        if (this.shouldLog(level)) {
            console.log(`[${level.toUpperCase()}] ${new Date().toISOString()} - ${message}`);
        }
    }

    private shouldLog(level: 'debug' | 'info' | 'warn' | 'error'): boolean {
        const levels = { debug: 0, info: 1, warn: 2, error: 3 };
        return levels[level] >= levels[this.config.logLevel];
    }
}

/**
 * 트레이싱 헬퍼 함수들
 */
export function createAlwaysOnSampler(): TracingSampler {
    return {
        name: 'AlwaysOnSampler',
        type: 'always_on',
        config: {},
        totalDecisions: 0,
        sampledDecisions: 0,
        droppedDecisions: 0
    };
}

export function createAlwaysOffSampler(): TracingSampler {
    return {
        name: 'AlwaysOffSampler',
        type: 'always_off',
        config: {},
        totalDecisions: 0,
        sampledDecisions: 0,
        droppedDecisions: 0
    };
}

export function createRatioSampler(ratio: number): TracingSampler {
    return {
        name: `RatioSampler(${ratio})`,
        type: 'trace_id_ratio',
        config: { ratio: Math.max(0, Math.min(1, ratio)) },
        totalDecisions: 0,
        sampledDecisions: 0,
        droppedDecisions: 0
    };
}

export function createConsoleExporter(): TraceExporter {
    return {
        name: 'ConsoleExporter',
        type: 'console',
        enabled: true,
        config: {},
        batchConfig: {
            maxExportBatchSize: 100,
            exportTimeoutMillis: 5000,
            maxQueueSize: 1000,
            scheduledDelayMillis: 500
        },
        exportedSpans: 0,
        failedExports: 0
    };
}

export function createFileExporter(filePath: string): TraceExporter {
    return {
        name: 'FileExporter',
        type: 'file',
        enabled: true,
        config: {
            file: {
                path: filePath,
                maxSize: 100 * 1024 * 1024, // 100MB
                rotation: true
            }
        },
        batchConfig: {
            maxExportBatchSize: 100,
            exportTimeoutMillis: 5000,
            maxQueueSize: 1000,
            scheduledDelayMillis: 500
        },
        exportedSpans: 0,
        failedExports: 0
    };
}

/**
 * 트레이싱 예외 클래스
 */
export class TracingError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'TracingError';
    }
}