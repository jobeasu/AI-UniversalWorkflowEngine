/**
 * Performance.ts
 * 성능 모니터링 및 최적화 시스템
 * 성능 메트릭 수집, 병목점 분석, 자동 최적화
 */

export type PerformanceMetricType = 'latency' | 'throughput' | 'error_rate' | 'cpu_usage' | 'memory_usage' | 'disk_io' | 'network_io' | 'custom';
export type OptimizationStrategy = 'scale_horizontal' | 'scale_vertical' | 'cache_optimization' | 'query_optimization' | 'load_balancing' | 'circuit_breaker' | 'rate_limiting' | 'custom';
export type PerformanceStatus = 'optimal' | 'good' | 'warning' | 'critical' | 'degraded';

export interface PerformanceMetric {
    /** 메트릭 정보 */
    id: string;
    name: string;
    type: PerformanceMetricType;
    description?: string;
    
    /** 수집 설정 */
    collection: {
        interval: number; // 수집 간격 (ms)
        retention: number; // 보관 기간 (ms)
        aggregation: 'avg' | 'sum' | 'min' | 'max' | 'p50' | 'p90' | 'p95' | 'p99';
        windowSize: number; // 집계 윈도우 크기 (ms)
    };
    
    /** 임계값 */
    thresholds: {
        optimal: { min?: number; max?: number };
        good: { min?: number; max?: number };
        warning: { min?: number; max?: number };
        critical: { min?: number; max?: number };
    };
    
    /** 대상 */
    targets: Array<{
        id: string;
        type: 'service' | 'endpoint' | 'database' | 'queue' | 'cache' | 'custom';
        config: any;
    }>;
    
    /** 상태 */
    enabled: boolean;
    status: PerformanceStatus;
    lastValue?: number;
    lastUpdate?: number;
    
    /** 메타데이터 */
    tags: string[];
    environment: 'dev' | 'test' | 'staging' | 'prod';
    criticality: 'low' | 'medium' | 'high' | 'critical';
    owner: string;
    createdAt: number;
    updatedAt: number;
}

export interface PerformanceReading {
    /** 읽기 정보 */
    id: string;
    metricId: string;
    targetId: string;
    timestamp: number;
    
    /** 값 */
    value: number;
    unit?: string;
    
    /** 컨텍스트 */
    context: {
        requestId?: string;
        userId?: string;
        sessionId?: string;
        userAgent?: string;
        geolocation?: string;
        
        /** 요청 정보 */
        endpoint?: string;
        method?: string;
        statusCode?: number;
        responseSize?: number;
        
        /** 시스템 정보 */
        hostname?: string;
        processId?: number;
        threadId?: string;
        
        /** 비즈니스 컨텍스트 */
        businessOperation?: string;
        customerTier?: string;
        featureFlag?: string;
    };
    
    /** 세부 메트릭 */
    details?: {
        /** 지연시간 분석 */
        latency?: {
            total: number;
            network: number;
            processing: number;
            database: number;
            external: number;
            queue: number;
        };
        
        /** 처리량 분석 */
        throughput?: {
            requests: number;
            bytes: number;
            transactions: number;
            operations: number;
        };
        
        /** 오류 분석 */
        errors?: {
            count: number;
            rate: number;
            types: { [type: string]: number };
        };
        
        /** 리소스 사용량 */
        resources?: {
            cpu: number;
            memory: number;
            disk: number;
            network: number;
        };
    };
    
    /** 트레이스 정보 */
    traceId?: string;
    spanId?: string;
    parentSpanId?: string;
}

export interface PerformanceAlert {
    /** 알림 정보 */
    id: string;
    metricId: string;
    targetId: string;
    timestamp: number;
    
    /** 상태 */
    status: PerformanceStatus;
    severity: 'low' | 'medium' | 'high' | 'critical';
    
    /** 세부 정보 */
    threshold: {
        type: 'above' | 'below' | 'range';
        value: number;
        duration: number;
    };
    
    currentValue: number;
    previousValue?: number;
    trend: 'increasing' | 'decreasing' | 'stable' | 'volatile';
    
    /** 영향 분석 */
    impact: {
        affectedUsers?: number;
        affectedRequests?: number;
        businessImpact: 'low' | 'medium' | 'high' | 'critical';
        revenueImpact?: number;
    };
    
    /** 권장사항 */
    recommendations: Array<{
        type: OptimizationStrategy;
        description: string;
        priority: number;
        estimatedImpact: number;
        estimatedCost: number;
        implementationTime: number; // 시간 (분)
    }>;
    
    /** 상태 */
    acknowledged: boolean;
    resolvedAt?: number;
    resolvedBy?: string;
}

export interface PerformanceBottleneck {
    /** 병목점 정보 */
    id: string;
    name: string;
    type: 'cpu' | 'memory' | 'disk' | 'network' | 'database' | 'cache' | 'queue' | 'external_service' | 'algorithm' | 'lock_contention';
    severity: 'low' | 'medium' | 'high' | 'critical';
    
    /** 위치 */
    location: {
        service?: string;
        endpoint?: string;
        function?: string;
        line?: number;
        query?: string;
    };
    
    /** 성능 영향 */
    impact: {
        latencyIncrease: number; // 퍼센트
        throughputDecrease: number; // 퍼센트
        errorRateIncrease: number; // 퍼센트
        resourceUtilization: number; // 퍼센트
    };
    
    /** 분석 결과 */
    analysis: {
        rootCause: string;
        contributingFactors: string[];
        frequency: number; // 발생 빈도 (시간당)
        duration: number; // 평균 지속 시간 (ms)
        
        /** 패턴 */
        patterns: Array<{
            type: 'time_of_day' | 'day_of_week' | 'load_based' | 'data_size' | 'user_behavior';
            description: string;
            correlation: number; // -1 to 1
        }>;
    };
    
    /** 최적화 제안 */
    optimizations: Array<{
        strategy: OptimizationStrategy;
        description: string;
        expectedImprovement: number; // 퍼센트
        implementationComplexity: 'low' | 'medium' | 'high';
        cost: 'low' | 'medium' | 'high';
        prerequisites?: string[];
    }>;
    
    /** 상태 */
    status: 'identified' | 'analyzing' | 'optimizing' | 'resolved' | 'ignored';
    detectedAt: number;
    lastSeen: number;
    resolvedAt?: number;
}

export interface OptimizationPlan {
    /** 계획 정보 */
    id: string;
    name: string;
    description: string;
    
    /** 최적화 단계 */
    steps: Array<{
        id: string;
        name: string;
        strategy: OptimizationStrategy;
        description: string;
        
        /** 실행 설정 */
        config: any;
        timeout: number;
        retryPolicy: {
            maxAttempts: number;
            backoff: 'fixed' | 'exponential';
            delay: number;
        };
        
        /** 조건 */
        conditions: {
            prerequisites?: string[]; // 다른 단계 ID들
            triggers?: Array<{
                metric: string;
                condition: string;
                value: number;
            }>;
        };
        
        /** 롤백 */
        rollback: {
            enabled: boolean;
            conditions?: Array<{
                metric: string;
                threshold: number;
                duration: number;
            }>;
            steps: any[];
        };
    }>;
    
    /** 예상 결과 */
    expectedOutcome: {
        performanceImprovement: number; // 퍼센트
        costReduction: number; // 퍼센트
        resourceSaving: number; // 퍼센트
        riskLevel: 'low' | 'medium' | 'high';
    };
    
    /** 실행 설정 */
    execution: {
        mode: 'manual' | 'automatic' | 'scheduled';
        schedule?: string; // cron expression
        approvalRequired: boolean;
        notificationChannels: string[];
    };
    
    /** 상태 */
    status: 'draft' | 'pending_approval' | 'approved' | 'executing' | 'completed' | 'failed' | 'rolled_back';
    createdAt: number;
    createdBy: string;
    lastExecuted?: number;
    executionCount: number;
    successRate: number;
}

export interface PerformanceReport {
    /** 보고서 정보 */
    id: string;
    title: string;
    period: {
        start: number;
        end: number;
    };
    generatedAt: number;
    generatedBy: string;
    
    /** 전체 요약 */
    summary: {
        overallStatus: PerformanceStatus;
        totalMetrics: number;
        alertsGenerated: number;
        bottlenecksIdentified: number;
        optimizationsApplied: number;
        
        /** 주요 지표 */
        keyMetrics: {
            avgLatency: number;
            avgThroughput: number;
            errorRate: number;
            availability: number;
            
            /** 변화율 */
            latencyChange: number; // 퍼센트
            throughputChange: number; // 퍼센트
            errorRateChange: number; // 퍼센트
        };
    };
    
    /** 상세 분석 */
    analysis: {
        /** 성능 추세 */
        trends: Array<{
            metric: string;
            trend: 'improving' | 'degrading' | 'stable';
            changeRate: number;
            significance: 'low' | 'medium' | 'high';
        }>;
        
        /** 주요 이벤트 */
        events: Array<{
            timestamp: number;
            type: 'performance_spike' | 'degradation' | 'outage' | 'optimization' | 'deployment';
            description: string;
            impact: string;
            duration?: number;
        }>;
        
        /** 비교 분석 */
        comparison: {
            previousPeriod: {
                latencyComparison: number;
                throughputComparison: number;
                errorRateComparison: number;
            };
            
            benchmarks: {
                industryAverage?: number;
                internalTargets?: number;
                competitorData?: number;
            };
        };
    };
    
    /** 권장사항 */
    recommendations: Array<{
        priority: 'high' | 'medium' | 'low';
        category: 'performance' | 'reliability' | 'cost' | 'scalability';
        title: string;
        description: string;
        expectedBenefit: string;
        implementationEffort: 'low' | 'medium' | 'high';
        timeline: string;
    }>;
    
    /** 첨부 데이터 */
    attachments: Array<{
        type: 'chart' | 'table' | 'raw_data' | 'screenshot';
        name: string;
        url?: string;
        data?: any;
    }>;
}

export class PerformanceSystem {
    private metrics = new Map<string, PerformanceMetric>();
    private readings = new Map<string, PerformanceReading[]>();
    private alerts = new Map<string, PerformanceAlert>();
    private bottlenecks = new Map<string, PerformanceBottleneck>();
    private optimizationPlans = new Map<string, OptimizationPlan>();
    
    private collectionTimers = new Map<string, NodeJS.Timeout>();
    private analysisTimer?: NodeJS.Timeout;
    private optimizationTimer?: NodeJS.Timeout;
    
    private eventListeners: { [event: string]: Function[] } = {};

    constructor(
        private config: {
            maxReadingsHistory: number;
            analysisInterval: number;
            optimizationInterval: number;
            autoOptimization: boolean;
            alertThrottling: number;
            reportingEnabled: boolean;
            logLevel: 'debug' | 'info' | 'warn' | 'error';
        }
    ) {
        this.startBackgroundTasks();
    }

    /**
     * 메트릭 관리
     */
    async addPerformanceMetric(metric: Omit<PerformanceMetric, 'id' | 'status' | 'lastValue' | 'lastUpdate' | 'createdAt' | 'updatedAt'>): Promise<string> {
        const metricId = this.generateMetricId();
        
        const performanceMetric: PerformanceMetric = {
            id: metricId,
            status: 'optimal',
            lastValue: undefined,
            lastUpdate: undefined,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ...metric
        };
        
        this.metrics.set(metricId, performanceMetric);
        this.readings.set(metricId, []);
        
        if (metric.enabled) {
            await this.startMetricCollection(metricId);
        }
        
        this.emit('metric_added', { metricId, metric: performanceMetric });
        
        this.log('info', `성능 메트릭 추가됨: ${metric.name} (${metricId})`);
        
        return metricId;
    }

    async updatePerformanceMetric(metricId: string, updates: Partial<PerformanceMetric>): Promise<boolean> {
        const metric = this.metrics.get(metricId);
        if (!metric) {
            return false;
        }
        
        const wasEnabled = metric.enabled;
        const updatedMetric = {
            ...metric,
            ...updates,
            updatedAt: Date.now()
        };
        
        this.metrics.set(metricId, updatedMetric);
        
        // 수집 활성화/비활성화 처리
        if (wasEnabled && !updatedMetric.enabled) {
            await this.stopMetricCollection(metricId);
        } else if (!wasEnabled && updatedMetric.enabled) {
            await this.startMetricCollection(metricId);
        } else if (updatedMetric.enabled) {
            // 설정 변경으로 재시작
            await this.stopMetricCollection(metricId);
            await this.startMetricCollection(metricId);
        }
        
        this.emit('metric_updated', { metricId, metric: updatedMetric });
        
        this.log('info', `성능 메트릭 업데이트됨: ${metric.name}`);
        
        return true;
    }

    async removePerformanceMetric(metricId: string): Promise<boolean> {
        const metric = this.metrics.get(metricId);
        if (!metric) {
            return false;
        }
        
        await this.stopMetricCollection(metricId);
        
        this.metrics.delete(metricId);
        this.readings.delete(metricId);
        
        this.emit('metric_removed', { metricId, metric });
        
        this.log('info', `성능 메트릭 제거됨: ${metric.name}`);
        
        return true;
    }

    /**
     * 메트릭 수집
     */
    private async startMetricCollection(metricId: string): Promise<void> {
        const metric = this.metrics.get(metricId);
        if (!metric || !metric.enabled) {
            return;
        }
        
        // 기존 타이머 정리
        const existingTimer = this.collectionTimers.get(metricId);
        if (existingTimer) {
            clearInterval(existingTimer);
        }
        
        // 즉시 수집 실행
        await this.collectMetric(metricId);
        
        // 주기적 수집 시작
        const timer = setInterval(async () => {
            await this.collectMetric(metricId);
        }, metric.collection.interval);
        
        this.collectionTimers.set(metricId, timer);
        
        this.log('debug', `메트릭 수집 시작: ${metric.name} (간격: ${metric.collection.interval}ms)`);
    }

    private async stopMetricCollection(metricId: string): Promise<void> {
        const timer = this.collectionTimers.get(metricId);
        if (timer) {
            clearInterval(timer);
            this.collectionTimers.delete(metricId);
        }
        
        const metric = this.metrics.get(metricId);
        if (metric) {
            this.log('debug', `메트릭 수집 중지: ${metric.name}`);
        }
    }

    private async collectMetric(metricId: string): Promise<void> {
        const metric = this.metrics.get(metricId);
        if (!metric) {
            return;
        }
        
        try {
            // 각 타겟에서 메트릭 수집
            for (const target of metric.targets) {
                const reading = await this.collectFromTarget(metric, target);
                if (reading) {
                    await this.storeReading(reading);
                    await this.evaluateThresholds(metric, reading);
                }
            }
            
        } catch (error) {
            this.log('error', `메트릭 수집 오류: ${metric.name} - ${(error as Error).message}`);
        }
    }

    private async collectFromTarget(metric: PerformanceMetric, target: PerformanceMetric['targets'][0]): Promise<PerformanceReading | null> {
        const timestamp = Date.now();
        
        try {
            let value: number;
            let details: PerformanceReading['details'] = {};
            
            switch (metric.type) {
                case 'latency':
                    value = await this.collectLatencyMetric(target);
                    details.latency = await this.collectLatencyDetails(target);
                    break;
                    
                case 'throughput':
                    value = await this.collectThroughputMetric(target);
                    details.throughput = await this.collectThroughputDetails(target);
                    break;
                    
                case 'error_rate':
                    value = await this.collectErrorRateMetric(target);
                    details.errors = await this.collectErrorDetails(target);
                    break;
                    
                case 'cpu_usage':
                case 'memory_usage':
                case 'disk_io':
                case 'network_io':
                    value = await this.collectResourceMetric(metric.type, target);
                    details.resources = await this.collectResourceDetails(target);
                    break;
                    
                case 'custom':
                    value = await this.collectCustomMetric(target);
                    break;
                    
                default:
                    this.log('warn', `지원되지 않는 메트릭 타입: ${metric.type}`);
                    return null;
            }
            
            const reading: PerformanceReading = {
                id: this.generateReadingId(),
                metricId: metric.id,
                targetId: target.id,
                timestamp,
                value,
                unit: this.getMetricUnit(metric.type),
                context: await this.collectContext(target),
                details
            };
            
            return reading;
            
        } catch (error) {
            this.log('error', `타겟에서 메트릭 수집 실패: ${target.id} - ${(error as Error).message}`);
            return null;
        }
    }

    private async collectLatencyMetric(target: PerformanceMetric['targets'][0]): Promise<number> {
        // 실제 구현에서는 대상 시스템의 응답시간 측정
        const baseLatency = Math.random() * 1000; // 0-1000ms
        
        // 타겟 타입에 따른 조정
        switch (target.type) {
            case 'database':
                return baseLatency * 0.5; // DB는 일반적으로 빠름
            case 'cache':
                return baseLatency * 0.1; // 캐시는 매우 빠름
            case 'queue':
                return baseLatency * 2; // 큐는 상대적으로 느림
            default:
                return baseLatency;
        }
    }

    private async collectLatencyDetails(target: PerformanceMetric['targets'][0]): Promise<PerformanceReading['details']['latency']> {
        const total = await this.collectLatencyMetric(target);
        
        return {
            total,
            network: Math.random() * total * 0.2,
            processing: Math.random() * total * 0.4,
            database: Math.random() * total * 0.3,
            external: Math.random() * total * 0.1,
            queue: Math.random() * total * 0.05
        };
    }

    private async collectThroughputMetric(target: PerformanceMetric['targets'][0]): Promise<number> {
        // 실제 구현에서는 대상 시스템의 처리량 측정
        const baseThroughput = Math.random() * 10000; // 0-10000 requests/sec
        
        switch (target.type) {
            case 'cache':
                return baseThroughput * 10; // 캐시는 높은 처리량
            case 'database':
                return baseThroughput * 0.1; // DB는 상대적으로 낮음
            case 'queue':
                return baseThroughput * 5; // 큐는 높은 처리량
            default:
                return baseThroughput;
        }
    }

    private async collectThroughputDetails(target: PerformanceMetric['targets'][0]): Promise<PerformanceReading['details']['throughput']> {
        const baseValue = await this.collectThroughputMetric(target);
        
        return {
            requests: baseValue,
            bytes: baseValue * Math.random() * 1024,
            transactions: baseValue * Math.random() * 0.8,
            operations: baseValue * Math.random() * 1.2
        };
    }

    private async collectErrorRateMetric(target: PerformanceMetric['targets'][0]): Promise<number> {
        // 실제 구현에서는 대상 시스템의 에러율 측정
        const baseErrorRate = Math.random() * 5; // 0-5%
        
        switch (target.type) {
            case 'cache':
                return baseErrorRate * 0.1; // 캐시는 낮은 에러율
            case 'database':
                return baseErrorRate * 0.5; // DB는 중간 에러율
            case 'service':
                return baseErrorRate * 2; // 서비스는 상대적으로 높음
            default:
                return baseErrorRate;
        }
    }

    private async collectErrorDetails(target: PerformanceMetric['targets'][0]): Promise<PerformanceReading['details']['errors']> {
        const rate = await this.collectErrorRateMetric(target);
        const count = Math.floor(Math.random() * 100);
        
        return {
            count,
            rate,
            types: {
                'timeout': Math.floor(count * 0.3),
                'connection_error': Math.floor(count * 0.2),
                'server_error': Math.floor(count * 0.25),
                'client_error': Math.floor(count * 0.15),
                'other': Math.floor(count * 0.1)
            }
        };
    }

    private async collectResourceMetric(type: PerformanceMetricType, target: PerformanceMetric['targets'][0]): Promise<number> {
        // 실제 구현에서는 시스템 리소스 측정
        const usage = Math.random() * 100; // 0-100%
        
        switch (type) {
            case 'cpu_usage':
                return usage;
            case 'memory_usage':
                return usage;
            case 'disk_io':
                return usage * Math.random() * 1000; // IOPS
            case 'network_io':
                return usage * Math.random() * 1024; // MB/s
            default:
                return usage;
        }
    }

    private async collectResourceDetails(target: PerformanceMetric['targets'][0]): Promise<PerformanceReading['details']['resources']> {
        return {
            cpu: Math.random() * 100,
            memory: Math.random() * 100,
            disk: Math.random() * 100,
            network: Math.random() * 100
        };
    }

    private async collectCustomMetric(target: PerformanceMetric['targets'][0]): Promise<number> {
        // 실제 구현에서는 커스텀 메트릭 수집 로직 실행
        return Math.random() * 1000;
    }

    private getMetricUnit(type: PerformanceMetricType): string {
        switch (type) {
            case 'latency': return 'ms';
            case 'throughput': return 'rps';
            case 'error_rate': return '%';
            case 'cpu_usage': return '%';
            case 'memory_usage': return '%';
            case 'disk_io': return 'iops';
            case 'network_io': return 'MB/s';
            case 'custom': return 'units';
            default: return 'unknown';
        }
    }

    private async collectContext(target: PerformanceMetric['targets'][0]): Promise<PerformanceReading['context']> {
        // 실제 구현에서는 실제 컨텍스트 정보 수집
        return {
            requestId: this.generateId(),
            hostname: 'server-' + Math.floor(Math.random() * 10),
            processId: Math.floor(Math.random() * 10000),
            businessOperation: target.type + '_operation'
        };
    }

    /**
     * 임계값 평가
     */
    private async evaluateThresholds(metric: PerformanceMetric, reading: PerformanceReading): Promise<void> {
        const value = reading.value;
        let newStatus: PerformanceStatus = 'optimal';
        
        // 임계값 확인
        if (this.isInRange(value, metric.thresholds.critical)) {
            newStatus = 'critical';
        } else if (this.isInRange(value, metric.thresholds.warning)) {
            newStatus = 'warning';
        } else if (this.isInRange(value, metric.thresholds.good)) {
            newStatus = 'good';
        } else if (this.isInRange(value, metric.thresholds.optimal)) {
            newStatus = 'optimal';
        } else {
            newStatus = 'degraded';
        }
        
        const previousStatus = metric.status;
        metric.status = newStatus;
        metric.lastValue = value;
        metric.lastUpdate = reading.timestamp;
        
        // 상태 변경 또는 임계값 위반 시 알림 생성
        if (previousStatus !== newStatus || newStatus === 'critical' || newStatus === 'warning') {
            await this.generateAlert(metric, reading, newStatus);
        }
        
        this.emit('threshold_evaluated', {
            metricId: metric.id,
            previousStatus,
            currentStatus: newStatus,
            value,
            reading
        });
    }

    private isInRange(value: number, threshold: { min?: number; max?: number }): boolean {
        if (threshold.min !== undefined && value < threshold.min) {
            return false;
        }
        if (threshold.max !== undefined && value > threshold.max) {
            return false;
        }
        return threshold.min !== undefined || threshold.max !== undefined;
    }

    /**
     * 알림 생성
     */
    private async generateAlert(metric: PerformanceMetric, reading: PerformanceReading, status: PerformanceStatus): Promise<void> {
        const alertId = this.generateAlertId();
        
        // 트렌드 분석
        const recentReadings = this.getRecentReadings(metric.id, reading.targetId, 10);
        const trend = this.analyzeTrend(recentReadings);
        
        // 영향 분석
        const impact = await this.analyzeImpact(metric, reading);
        
        // 권장사항 생성
        const recommendations = await this.generateRecommendations(metric, reading, status);
        
        const alert: PerformanceAlert = {
            id: alertId,
            metricId: metric.id,
            targetId: reading.targetId,
            timestamp: reading.timestamp,
            status,
            severity: this.mapStatusToSeverity(status),
            threshold: {
                type: 'above', // 간단화
                value: reading.value,
                duration: 0
            },
            currentValue: reading.value,
            previousValue: recentReadings.length > 1 ? recentReadings[recentReadings.length - 2].value : undefined,
            trend,
            impact,
            recommendations,
            acknowledged: false
        };
        
        this.alerts.set(alertId, alert);
        
        this.emit('alert_generated', { alertId, alert, metric, reading });
        
        this.log('warn', `성능 알림 생성: ${metric.name} - ${status} (${reading.value}${this.getMetricUnit(metric.type)})`);
    }

    private mapStatusToSeverity(status: PerformanceStatus): PerformanceAlert['severity'] {
        switch (status) {
            case 'critical': return 'critical';
            case 'warning': return 'high';
            case 'degraded': return 'medium';
            default: return 'low';
        }
    }

    private analyzeTrend(readings: PerformanceReading[]): PerformanceAlert['trend'] {
        if (readings.length < 2) {
            return 'stable';
        }
        
        const values = readings.map(r => r.value);
        const variance = this.calculateVariance(values);
        const slope = this.calculateSlope(values);
        
        if (variance > values.reduce((a, b) => a + b) / values.length * 0.5) {
            return 'volatile';
        } else if (slope > 0.1) {
            return 'increasing';
        } else if (slope < -0.1) {
            return 'decreasing';
        } else {
            return 'stable';
        }
    }

    private calculateVariance(values: number[]): number {
        const mean = values.reduce((a, b) => a + b) / values.length;
        return values.reduce((sum, value) => sum + Math.pow(value - mean, 2), 0) / values.length;
    }

    private calculateSlope(values: number[]): number {
        if (values.length < 2) return 0;
        
        const n = values.length;
        const sumX = (n * (n - 1)) / 2;
        const sumY = values.reduce((a, b) => a + b);
        const sumXY = values.reduce((sum, y, x) => sum + x * y, 0);
        const sumX2 = (n * (n - 1) * (2 * n - 1)) / 6;
        
        return (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    }

    private async analyzeImpact(metric: PerformanceMetric, reading: PerformanceReading): Promise<PerformanceAlert['impact']> {
        // 실제 구현에서는 비즈니스 메트릭과의 상관관계 분석
        return {
            affectedUsers: Math.floor(Math.random() * 10000),
            affectedRequests: Math.floor(Math.random() * 100000),
            businessImpact: metric.criticality === 'critical' ? 'high' : 'medium',
            revenueImpact: Math.random() * 10000
        };
    }

    private async generateRecommendations(metric: PerformanceMetric, reading: PerformanceReading, status: PerformanceStatus): Promise<PerformanceAlert['recommendations']> {
        const recommendations: PerformanceAlert['recommendations'] = [];
        
        // 메트릭 타입에 따른 권장사항
        switch (metric.type) {
            case 'latency':
                if (status === 'critical' || status === 'warning') {
                    recommendations.push({
                        type: 'cache_optimization',
                        description: '캐시 최적화로 응답시간 개선',
                        priority: 1,
                        estimatedImpact: 40,
                        estimatedCost: 1000,
                        implementationTime: 120
                    });
                }
                break;
                
            case 'throughput':
                if (status === 'critical' || status === 'warning') {
                    recommendations.push({
                        type: 'scale_horizontal',
                        description: '수평 확장으로 처리량 증대',
                        priority: 1,
                        estimatedImpact: 60,
                        estimatedCost: 5000,
                        implementationTime: 60
                    });
                }
                break;
                
            case 'error_rate':
                recommendations.push({
                    type: 'circuit_breaker',
                    description: '회로 차단기 패턴 적용',
                    priority: 1,
                    estimatedImpact: 80,
                    estimatedCost: 2000,
                    implementationTime: 180
                });
                break;
                
            case 'cpu_usage':
            case 'memory_usage':
                recommendations.push({
                    type: 'scale_vertical',
                    description: '수직 확장으로 리소스 증대',
                    priority: 2,
                    estimatedImpact: 50,
                    estimatedCost: 3000,
                    implementationTime: 30
                });
                break;
        }
        
        return recommendations;
    }

    /**
     * 병목점 분석
     */
    private async analyzeBottlenecks(): Promise<void> {
        const metrics = Array.from(this.metrics.values());
        
        for (const metric of metrics) {
            if (metric.status === 'critical' || metric.status === 'warning') {
                await this.identifyBottleneck(metric);
            }
        }
    }

    private async identifyBottleneck(metric: PerformanceMetric): Promise<void> {
        const bottleneckId = this.generateBottleneckId();
        
        // 기존 병목점 확인
        const existingBottleneck = Array.from(this.bottlenecks.values())
            .find(b => b.location.service === metric.name && b.status !== 'resolved');
        
        if (existingBottleneck) {
            existingBottleneck.lastSeen = Date.now();
            return;
        }
        
        // 성능 영향 분석
        const impact = await this.calculateBottleneckImpact(metric);
        
        // 근본 원인 분석
        const analysis = await this.analyzeRootCause(metric);
        
        // 최적화 제안
        const optimizations = await this.generateOptimizations(metric);
        
        const bottleneck: PerformanceBottleneck = {
            id: bottleneckId,
            name: `${metric.name} 병목점`,
            type: this.mapMetricTypeToBottleneckType(metric.type),
            severity: this.mapStatusToBottleneckSeverity(metric.status),
            location: {
                service: metric.name,
                endpoint: metric.targets[0]?.config?.endpoint
            },
            impact,
            analysis,
            optimizations,
            status: 'identified',
            detectedAt: Date.now(),
            lastSeen: Date.now()
        };
        
        this.bottlenecks.set(bottleneckId, bottleneck);
        
        this.emit('bottleneck_identified', { bottleneckId, bottleneck, metric });
        
        this.log('info', `병목점 식별: ${bottleneck.name} (${bottleneck.severity})`);
    }

    private mapMetricTypeToBottleneckType(metricType: PerformanceMetricType): PerformanceBottleneck['type'] {
        switch (metricType) {
            case 'cpu_usage': return 'cpu';
            case 'memory_usage': return 'memory';
            case 'disk_io': return 'disk';
            case 'network_io': return 'network';
            default: return 'algorithm';
        }
    }

    private mapStatusToBottleneckSeverity(status: PerformanceStatus): PerformanceBottleneck['severity'] {
        switch (status) {
            case 'critical': return 'critical';
            case 'warning': return 'high';
            case 'degraded': return 'medium';
            default: return 'low';
        }
    }

    private async calculateBottleneckImpact(metric: PerformanceMetric): Promise<PerformanceBottleneck['impact']> {
        // 실제 구현에서는 상세한 성능 영향 분석
        return {
            latencyIncrease: Math.random() * 100,
            throughputDecrease: Math.random() * 50,
            errorRateIncrease: Math.random() * 10,
            resourceUtilization: Math.random() * 80 + 20
        };
    }

    private async analyzeRootCause(metric: PerformanceMetric): Promise<PerformanceBottleneck['analysis']> {
        const recentReadings = this.getRecentReadings(metric.id, '', 100);
        
        return {
            rootCause: `${metric.type} 메트릭의 임계값 초과`,
            contributingFactors: [
                '높은 부하',
                '리소스 부족',
                '비효율적인 알고리즘'
            ],
            frequency: recentReadings.filter(r => r.value > (metric.thresholds.warning.max || 0)).length,
            duration: Math.random() * 60000,
            patterns: [
                {
                    type: 'load_based',
                    description: '부하 증가와 상관관계',
                    correlation: 0.8
                }
            ]
        };
    }

    private async generateOptimizations(metric: PerformanceMetric): Promise<PerformanceBottleneck['optimizations']> {
        const optimizations: PerformanceBottleneck['optimizations'] = [];
        
        switch (metric.type) {
            case 'latency':
                optimizations.push({
                    strategy: 'cache_optimization',
                    description: '응답 캐싱으로 지연시간 단축',
                    expectedImprovement: 50,
                    implementationComplexity: 'medium',
                    cost: 'low'
                });
                break;
                
            case 'throughput':
                optimizations.push({
                    strategy: 'load_balancing',
                    description: '로드밸런싱으로 처리량 분산',
                    expectedImprovement: 70,
                    implementationComplexity: 'medium',
                    cost: 'medium'
                });
                break;
                
            case 'cpu_usage':
                optimizations.push({
                    strategy: 'scale_vertical',
                    description: 'CPU 리소스 확장',
                    expectedImprovement: 60,
                    implementationComplexity: 'low',
                    cost: 'high'
                });
                break;
        }
        
        return optimizations;
    }

    /**
     * 자동 최적화
     */
    private async performAutoOptimization(): Promise<void> {
        if (!this.config.autoOptimization) {
            return;
        }
        
        const criticalBottlenecks = Array.from(this.bottlenecks.values())
            .filter(b => b.severity === 'critical' && b.status === 'identified');
        
        for (const bottleneck of criticalBottlenecks) {
            await this.applyOptimization(bottleneck);
        }
    }

    private async applyOptimization(bottleneck: PerformanceBottleneck): Promise<void> {
        const optimization = bottleneck.optimizations
            .sort((a, b) => b.expectedImprovement - a.expectedImprovement)[0];
        
        if (!optimization) {
            return;
        }
        
        try {
            bottleneck.status = 'optimizing';
            
            const success = await this.executeOptimization(optimization, bottleneck);
            
            if (success) {
                bottleneck.status = 'resolved';
                bottleneck.resolvedAt = Date.now();
                
                this.emit('optimization_applied', {
                    bottleneckId: bottleneck.id,
                    optimization,
                    success: true
                });
                
                this.log('info', `최적화 적용 성공: ${bottleneck.name} - ${optimization.strategy}`);
            } else {
                bottleneck.status = 'identified';
                
                this.emit('optimization_applied', {
                    bottleneckId: bottleneck.id,
                    optimization,
                    success: false
                });
                
                this.log('warn', `최적화 적용 실패: ${bottleneck.name} - ${optimization.strategy}`);
            }
            
        } catch (error) {
            bottleneck.status = 'identified';
            
            this.log('error', `최적화 적용 오류: ${bottleneck.name} - ${(error as Error).message}`);
        }
    }

    private async executeOptimization(optimization: PerformanceBottleneck['optimizations'][0], bottleneck: PerformanceBottleneck): Promise<boolean> {
        // 실제 구현에서는 최적화 전략에 따른 실제 작업 수행
        this.log('info', `최적화 실행: ${optimization.strategy} - ${optimization.description}`);
        
        // 성공률 시뮬레이션
        const successRate = optimization.implementationComplexity === 'low' ? 0.9 : 
                           optimization.implementationComplexity === 'medium' ? 0.7 : 0.5;
        
        return Math.random() < successRate;
    }

    /**
     * 데이터 저장 및 조회
     */
    private async storeReading(reading: PerformanceReading): Promise<void> {
        const metricReadings = this.readings.get(reading.metricId) || [];
        metricReadings.push(reading);
        
        // 보관 기간에 따른 데이터 정리
        const metric = this.metrics.get(reading.metricId);
        if (metric) {
            const cutoffTime = Date.now() - metric.collection.retention;
            const filteredReadings = metricReadings.filter(r => r.timestamp > cutoffTime);
            
            // 히스토리 제한
            if (filteredReadings.length > this.config.maxReadingsHistory) {
                filteredReadings.splice(0, filteredReadings.length - this.config.maxReadingsHistory);
            }
            
            this.readings.set(reading.metricId, filteredReadings);
        }
    }

    private getRecentReadings(metricId: string, targetId: string, limit: number): PerformanceReading[] {
        const readings = this.readings.get(metricId) || [];
        
        let filteredReadings = readings;
        if (targetId) {
            filteredReadings = readings.filter(r => r.targetId === targetId);
        }
        
        return filteredReadings
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, limit);
    }

    /**
     * 보고서 생성
     */
    async generatePerformanceReport(period: { start: number; end: number }): Promise<PerformanceReport> {
        const reportId = this.generateReportId();
        
        // 요약 데이터 수집
        const summary = await this.generateReportSummary(period);
        
        // 분석 데이터 수집
        const analysis = await this.generateReportAnalysis(period);
        
        // 권장사항 생성
        const recommendations = await this.generateReportRecommendations();
        
        const report: PerformanceReport = {
            id: reportId,
            title: `성능 보고서 (${new Date(period.start).toLocaleDateString()} - ${new Date(period.end).toLocaleDateString()})`,
            period,
            generatedAt: Date.now(),
            generatedBy: 'system',
            summary,
            analysis,
            recommendations,
            attachments: []
        };
        
        this.emit('report_generated', { reportId, report });
        
        this.log('info', `성능 보고서 생성됨: ${report.title}`);
        
        return report;
    }

    private async generateReportSummary(period: { start: number; end: number }): Promise<PerformanceReport['summary']> {
        const metrics = Array.from(this.metrics.values());
        const alerts = Array.from(this.alerts.values())
            .filter(a => a.timestamp >= period.start && a.timestamp <= period.end);
        
        // 주요 지표 계산
        const latencyReadings = this.getReadingsInPeriod('latency', period);
        const throughputReadings = this.getReadingsInPeriod('throughput', period);
        const errorRateReadings = this.getReadingsInPeriod('error_rate', period);
        
        return {
            overallStatus: this.calculateOverallPerformanceStatus(metrics),
            totalMetrics: metrics.length,
            alertsGenerated: alerts.length,
            bottlenecksIdentified: this.bottlenecks.size,
            optimizationsApplied: Array.from(this.bottlenecks.values()).filter(b => b.status === 'resolved').length,
            keyMetrics: {
                avgLatency: this.calculateAverage(latencyReadings),
                avgThroughput: this.calculateAverage(throughputReadings),
                errorRate: this.calculateAverage(errorRateReadings),
                availability: this.calculateAvailability(period),
                latencyChange: Math.random() * 20 - 10, // -10% to +10%
                throughputChange: Math.random() * 20 - 10,
                errorRateChange: Math.random() * 10 - 5
            }
        };
    }

    private getReadingsInPeriod(metricType: PerformanceMetricType, period: { start: number; end: number }): PerformanceReading[] {
        const readings: PerformanceReading[] = [];
        
        for (const [metricId, metricReadings] of this.readings.entries()) {
            const metric = this.metrics.get(metricId);
            if (metric && metric.type === metricType) {
                readings.push(...metricReadings.filter(r => 
                    r.timestamp >= period.start && r.timestamp <= period.end
                ));
            }
        }
        
        return readings;
    }

    private calculateAverage(readings: PerformanceReading[]): number {
        if (readings.length === 0) return 0;
        return readings.reduce((sum, r) => sum + r.value, 0) / readings.length;
    }

    private calculateOverallPerformanceStatus(metrics: PerformanceMetric[]): PerformanceStatus {
        if (metrics.some(m => m.status === 'critical')) return 'critical';
        if (metrics.some(m => m.status === 'warning')) return 'warning';
        if (metrics.some(m => m.status === 'degraded')) return 'degraded';
        if (metrics.some(m => m.status === 'good')) return 'good';
        return 'optimal';
    }

    private calculateAvailability(period: { start: number; end: number }): number {
        // 실제 구현에서는 업타임/다운타임 계산
        return 99.9 - Math.random(); // 99-99.9%
    }

    private async generateReportAnalysis(period: { start: number; end: number }): Promise<PerformanceReport['analysis']> {
        return {
            trends: [
                {
                    metric: 'latency',
                    trend: Math.random() > 0.5 ? 'improving' : 'degrading',
                    changeRate: Math.random() * 20 - 10,
                    significance: 'medium'
                }
            ],
            events: [
                {
                    timestamp: period.start + Math.random() * (period.end - period.start),
                    type: 'performance_spike',
                    description: '응답시간 급증 이벤트',
                    impact: '일시적 성능 저하'
                }
            ],
            comparison: {
                previousPeriod: {
                    latencyComparison: Math.random() * 20 - 10,
                    throughputComparison: Math.random() * 20 - 10,
                    errorRateComparison: Math.random() * 10 - 5
                },
                benchmarks: {
                    industryAverage: 95,
                    internalTargets: 98
                }
            }
        };
    }

    private async generateReportRecommendations(): Promise<PerformanceReport['recommendations']> {
        return [
            {
                priority: 'high',
                category: 'performance',
                title: '캐시 최적화',
                description: '응답 시간 개선을 위한 캐시 전략 구현',
                expectedBenefit: '응답시간 40% 개선',
                implementationEffort: 'medium',
                timeline: '2-3주'
            }
        ];
    }

    /**
     * 조회 메소드들
     */
    getPerformanceMetrics(filter?: {
        type?: PerformanceMetricType;
        status?: PerformanceStatus;
        environment?: string;
        enabled?: boolean;
    }): PerformanceMetric[] {
        let metrics = Array.from(this.metrics.values());
        
        if (filter) {
            if (filter.type) {
                metrics = metrics.filter(m => m.type === filter.type);
            }
            
            if (filter.status) {
                metrics = metrics.filter(m => m.status === filter.status);
            }
            
            if (filter.environment) {
                metrics = metrics.filter(m => m.environment === filter.environment);
            }
            
            if (filter.enabled !== undefined) {
                metrics = metrics.filter(m => m.enabled === filter.enabled);
            }
        }
        
        return metrics;
    }

    getPerformanceReadings(metricId: string, targetId?: string, limit?: number): PerformanceReading[] {
        const readings = this.readings.get(metricId) || [];
        
        let filteredReadings = readings;
        if (targetId) {
            filteredReadings = readings.filter(r => r.targetId === targetId);
        }
        
        if (limit) {
            filteredReadings = filteredReadings.slice(-limit);
        }
        
        return filteredReadings.sort((a, b) => b.timestamp - a.timestamp);
    }

    getPerformanceAlerts(filter?: {
        status?: PerformanceStatus;
        severity?: PerformanceAlert['severity'];
        acknowledged?: boolean;
    }): PerformanceAlert[] {
        let alerts = Array.from(this.alerts.values());
        
        if (filter) {
            if (filter.status) {
                alerts = alerts.filter(a => a.status === filter.status);
            }
            
            if (filter.severity) {
                alerts = alerts.filter(a => a.severity === filter.severity);
            }
            
            if (filter.acknowledged !== undefined) {
                alerts = alerts.filter(a => a.acknowledged === filter.acknowledged);
            }
        }
        
        return alerts.sort((a, b) => b.timestamp - a.timestamp);
    }

    getPerformanceBottlenecks(filter?: {
        type?: PerformanceBottleneck['type'];
        severity?: PerformanceBottleneck['severity'];
        status?: PerformanceBottleneck['status'];
    }): PerformanceBottleneck[] {
        let bottlenecks = Array.from(this.bottlenecks.values());
        
        if (filter) {
            if (filter.type) {
                bottlenecks = bottlenecks.filter(b => b.type === filter.type);
            }
            
            if (filter.severity) {
                bottlenecks = bottlenecks.filter(b => b.severity === filter.severity);
            }
            
            if (filter.status) {
                bottlenecks = bottlenecks.filter(b => b.status === filter.status);
            }
        }
        
        return bottlenecks.sort((a, b) => b.detectedAt - a.detectedAt);
    }

    /**
     * 백그라운드 작업
     */
    private startBackgroundTasks(): void {
        // 병목점 분석
        this.analysisTimer = setInterval(() => {
            this.analyzeBottlenecks();
        }, this.config.analysisInterval);
        
        // 자동 최적화
        if (this.config.autoOptimization) {
            this.optimizationTimer = setInterval(() => {
                this.performAutoOptimization();
            }, this.config.optimizationInterval);
        }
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
        // 수집 타이머 정리
        for (const timer of this.collectionTimers.values()) {
            clearInterval(timer);
        }
        this.collectionTimers.clear();
        
        // 분석 타이머 정리
        if (this.analysisTimer) {
            clearInterval(this.analysisTimer);
        }
        
        if (this.optimizationTimer) {
            clearInterval(this.optimizationTimer);
        }
        
        // 데이터 정리
        this.metrics.clear();
        this.readings.clear();
        this.alerts.clear();
        this.bottlenecks.clear();
        this.optimizationPlans.clear();
        this.eventListeners = {};
    }

    /**
     * 유틸리티 메소드들
     */
    private generateId(): string {
        return Date.now().toString() + Math.random().toString(36).substr(2, 9);
    }

    private generateMetricId(): string {
        return `metric_${this.generateId()}`;
    }

    private generateReadingId(): string {
        return `reading_${this.generateId()}`;
    }

    private generateAlertId(): string {
        return `alert_${this.generateId()}`;
    }

    private generateBottleneckId(): string {
        return `bottleneck_${this.generateId()}`;
    }

    private generateReportId(): string {
        return `report_${this.generateId()}`;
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
 * 성능 예외 클래스
 */
export class PerformanceError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'PerformanceError';
    }
}