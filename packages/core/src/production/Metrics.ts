/**
 * Metrics.ts
 * 메트릭 수집, 저장, 분석 시스템
 * 비즈니스 메트릭, 시계열 데이터, 집계 및 분석
 */

export type MetricType = 
    | 'counter'
    | 'gauge'
    | 'histogram'
    | 'summary'
    | 'timer'
    | 'set'
    | 'rate'
    | 'percentage';

export type AggregationType = 
    | 'sum'
    | 'avg'
    | 'min'
    | 'max'
    | 'count'
    | 'percentile'
    | 'stddev'
    | 'median'
    | 'first'
    | 'last';

export interface MetricDefinition {
    /** 메트릭 정보 */
    name: string;
    type: MetricType;
    description: string;
    unit?: string;
    
    /** 태그 및 라벨 */
    labels: string[];
    defaultTags: { [key: string]: string };
    
    /** 수집 설정 */
    collection: {
        enabled: boolean;
        interval: number; // 밀리초
        retention: number; // 일
        sampling: number; // 0-1, 샘플링 비율
    };
    
    /** 집계 설정 */
    aggregations: Array<{
        type: AggregationType;
        window: number; // 윈도우 크기 (밀리초)
        interval: number; // 집계 간격 (밀리초)
    }>;
    
    /** 알림 임계값 */
    thresholds?: {
        warning?: number;
        critical?: number;
        operator?: 'gt' | 'lt' | 'eq' | 'gte' | 'lte' | 'ne';
    };
    
    /** 메타데이터 */
    category: string;
    source: string;
    createdAt: number;
    updatedAt: number;
}

export interface MetricValue {
    /** 기본 정보 */
    metricName: string;
    value: number;
    timestamp: number;
    
    /** 태그 */
    tags: { [key: string]: string };
    
    /** 히스토그램/요약 데이터 */
    buckets?: Array<{ bound: number; count: number }>;
    quantiles?: Array<{ quantile: number; value: number }>;
    
    /** 메타데이터 */
    source?: string;
    correlationId?: string;
}

export interface AggregatedMetric {
    /** 집계 정보 */
    metricName: string;
    aggregationType: AggregationType;
    value: number;
    
    /** 시간 정보 */
    timestamp: number;
    windowStart: number;
    windowEnd: number;
    
    /** 집계 세부 정보 */
    details: {
        count: number;
        sum?: number;
        min?: number;
        max?: number;
        stddev?: number;
        percentiles?: { [percentile: string]: number };
    };
    
    /** 태그 */
    tags: { [key: string]: string };
}

export interface MetricQuery {
    /** 쿼리 정보 */
    id: string;
    name?: string;
    
    /** 메트릭 선택 */
    metric: string;
    labels?: { [key: string]: string | string[] };
    
    /** 시간 범위 */
    timeRange: {
        start: number;
        end: number;
        step?: number; // 데이터 포인트 간격
    };
    
    /** 집계 및 변환 */
    aggregations?: Array<{
        type: AggregationType;
        groupBy?: string[];
        window?: number;
    }>;
    
    /** 필터링 */
    filters?: Array<{
        field: string;
        operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'regex';
        value: any;
    }>;
    
    /** 정렬 및 제한 */
    orderBy?: Array<{ field: string; direction: 'asc' | 'desc' }>;
    limit?: number;
    offset?: number;
}

export interface MetricQueryResult {
    /** 쿼리 정보 */
    queryId: string;
    executionTime: number;
    
    /** 결과 데이터 */
    series: Array<{
        name: string;
        tags: { [key: string]: string };
        values: Array<[number, number]>; // [timestamp, value]
        aggregation?: AggregationType;
    }>;
    
    /** 메타데이터 */
    totalPoints: number;
    timeRange: {
        start: number;
        end: number;
        step: number;
    };
    
    /** 통계 */
    stats: {
        seriesCount: number;
        avgValue: number;
        minValue: number;
        maxValue: number;
        nullCount: number;
    };
}

export interface MetricAlert {
    /** 알림 정보 */
    id: string;
    name: string;
    description: string;
    
    /** 조건 */
    condition: {
        metric: string;
        aggregation: AggregationType;
        operator: 'gt' | 'lt' | 'eq' | 'gte' | 'lte' | 'ne';
        threshold: number;
        window: number; // 평가 윈도우 (밀리초)
        evaluationInterval: number; // 평가 간격 (밀리초)
    };
    
    /** 상태 */
    enabled: boolean;
    status: 'ok' | 'alerting' | 'error';
    lastEvaluation: number;
    lastTriggered?: number;
    
    /** 알림 설정 */
    notifications: {
        channels: string[];
        suppressDuration: number; // 억제 기간 (밀리초)
        escalation?: Array<{
            duration: number;
            channels: string[];
        }>;
    };
    
    /** 메타데이터 */
    tags: string[];
    createdAt: number;
    createdBy: string;
}

export interface MetricDashboard {
    /** 대시보드 정보 */
    id: string;
    name: string;
    description?: string;
    
    /** 차트 설정 */
    charts: Array<{
        id: string;
        title: string;
        type: 'line' | 'bar' | 'area' | 'pie' | 'gauge' | 'stat' | 'heatmap' | 'table';
        
        /** 쿼리 */
        queries: MetricQuery[];
        
        /** 시각화 설정 */
        visualization: {
            colors?: string[];
            yAxis?: {
                min?: number;
                max?: number;
                unit?: string;
                scale?: 'linear' | 'log';
            };
            xAxis?: {
                format?: string;
            };
            thresholds?: Array<{
                value: number;
                color: string;
                displayMode: 'line' | 'area' | 'both';
            }>;
            legend?: {
                show: boolean;
                position: 'top' | 'bottom' | 'left' | 'right';
                values?: string[];
            };
        };
        
        /** 레이아웃 */
        position: {
            x: number;
            y: number;
            width: number;
            height: number;
        };
        
        /** 설정 */
        refreshInterval: number;
        timeRange?: {
            from: string; // relative time like '1h', '1d' 또는 절대 시간
            to: string;
        };
    }>;
    
    /** 대시보드 설정 */
    settings: {
        refreshInterval: number;
        timezone: string;
        theme: 'light' | 'dark';
        sharedCrosshair: boolean;
    };
    
    /** 권한 */
    permissions: {
        viewers: string[];
        editors: string[];
        admins: string[];
    };
    
    /** 메타데이터 */
    createdAt: number;
    updatedAt: number;
    createdBy: string;
    tags: string[];
}

export class MetricsSystem {
    private definitions = new Map<string, MetricDefinition>();
    private rawMetrics: MetricValue[] = [];
    private aggregatedMetrics = new Map<string, AggregatedMetric[]>();
    private alerts = new Map<string, MetricAlert>();
    private dashboards = new Map<string, MetricDashboard>();
    
    private collectionTimers = new Map<string, NodeJS.Timeout>();
    private aggregationTimer?: NodeJS.Timeout;
    private alertEvaluationTimer?: NodeJS.Timeout;
    
    private collectors = new Map<string, () => Promise<MetricValue[]>>();
    private storage: MetricsStorage;

    constructor(
        private config: {
            maxRawMetricsInMemory: number;
            defaultRetentionDays: number;
            aggregationInterval: number;
            alertEvaluationInterval: number;
            enableAutoAggregation: boolean;
            storage: {
                type: 'memory' | 'file' | 'database';
                connection?: any;
                batchSize: number;
                flushInterval: number;
            };
            logLevel: 'debug' | 'info' | 'warn' | 'error';
        }
    ) {
        this.storage = this.createStorage();
        this.startBackgroundTasks();
    }

    /**
     * 메트릭 정의 관리
     */
    async defineMetric(definition: Omit<MetricDefinition, 'createdAt' | 'updatedAt'>): Promise<void> {
        const metricDefinition: MetricDefinition = {
            ...definition,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        
        this.definitions.set(definition.name, metricDefinition);
        
        // 자동 수집 설정
        if (definition.collection.enabled) {
            await this.startMetricCollection(definition.name);
        }
        
        this.log('info', `메트릭 정의됨: ${definition.name} (${definition.type})`);
    }

    async updateMetricDefinition(name: string, updates: Partial<MetricDefinition>): Promise<boolean> {
        const definition = this.definitions.get(name);
        if (!definition) {
            return false;
        }
        
        const wasCollecting = definition.collection.enabled;
        const updatedDefinition = {
            ...definition,
            ...updates,
            updatedAt: Date.now()
        };
        
        this.definitions.set(name, updatedDefinition);
        
        // 수집 설정 변경 처리
        if (wasCollecting && !updatedDefinition.collection.enabled) {
            await this.stopMetricCollection(name);
        } else if (!wasCollecting && updatedDefinition.collection.enabled) {
            await this.startMetricCollection(name);
        }
        
        this.log('info', `메트릭 정의 업데이트됨: ${name}`);
        return true;
    }

    /**
     * 메트릭 수집
     */
    async recordMetric(metricName: string, value: number, tags: { [key: string]: string } = {}, timestamp?: number): Promise<void> {
        const definition = this.definitions.get(metricName);
        if (!definition) {
            this.log('warn', `정의되지 않은 메트릭: ${metricName}`);
            return;
        }
        
        // 샘플링 체크
        if (Math.random() > definition.collection.sampling) {
            return;
        }
        
        const metric: MetricValue = {
            metricName,
            value,
            timestamp: timestamp || Date.now(),
            tags: { ...definition.defaultTags, ...tags }
        };
        
        await this.storeMetric(metric);
        
        this.log('debug', `메트릭 기록됨: ${metricName} = ${value}`);
    }

    async recordCounter(name: string, increment: number = 1, tags?: { [key: string]: string }): Promise<void> {
        await this.recordMetric(name, increment, tags);
    }

    async recordGauge(name: string, value: number, tags?: { [key: string]: string }): Promise<void> {
        await this.recordMetric(name, value, tags);
    }

    async recordTimer(name: string, duration: number, tags?: { [key: string]: string }): Promise<void> {
        await this.recordMetric(name, duration, tags);
    }

    async recordHistogram(name: string, value: number, buckets: number[], tags?: { [key: string]: string }): Promise<void> {
        const histogramBuckets = buckets.map(bound => ({
            bound,
            count: value <= bound ? 1 : 0
        }));
        
        const metric: MetricValue = {
            metricName: name,
            value,
            timestamp: Date.now(),
            tags: tags || {},
            buckets: histogramBuckets
        };
        
        await this.storeMetric(metric);
    }

    /**
     * 메트릭 컬렉터 관리
     */
    registerCollector(metricName: string, collector: () => Promise<MetricValue[]>): void {
        this.collectors.set(metricName, collector);
        this.log('info', `컬렉터 등록됨: ${metricName}`);
    }

    unregisterCollector(metricName: string): boolean {
        const result = this.collectors.delete(metricName);
        if (result) {
            this.log('info', `컬렉터 제거됨: ${metricName}`);
        }
        return result;
    }

    private async startMetricCollection(metricName: string): Promise<void> {
        const definition = this.definitions.get(metricName);
        if (!definition || !definition.collection.enabled) {
            return;
        }
        
        // 기존 타이머 정리
        const existingTimer = this.collectionTimers.get(metricName);
        if (existingTimer) {
            clearInterval(existingTimer);
        }
        
        // 컬렉터가 등록된 경우에만 자동 수집
        const collector = this.collectors.get(metricName);
        if (!collector) {
            return;
        }
        
        // 주기적 수집 시작
        const timer = setInterval(async () => {
            try {
                const metrics = await collector();
                for (const metric of metrics) {
                    await this.storeMetric(metric);
                }
                
                this.log('debug', `자동 수집 완료: ${metricName} (${metrics.length} 포인트)`);
            } catch (error) {
                this.log('error', `메트릭 수집 오류: ${metricName} - ${(error as Error).message}`);
            }
        }, definition.collection.interval);
        
        this.collectionTimers.set(metricName, timer);
        
        this.log('info', `자동 수집 시작: ${metricName} (간격: ${definition.collection.interval}ms)`);
    }

    private async stopMetricCollection(metricName: string): Promise<void> {
        const timer = this.collectionTimers.get(metricName);
        if (timer) {
            clearInterval(timer);
            this.collectionTimers.delete(metricName);
            
            this.log('info', `자동 수집 중지: ${metricName}`);
        }
    }

    /**
     * 메트릭 저장
     */
    private async storeMetric(metric: MetricValue): Promise<void> {
        // 메모리에 저장
        this.rawMetrics.push(metric);
        
        // 메모리 제한 관리
        if (this.rawMetrics.length > this.config.maxRawMetricsInMemory) {
            const toRemove = this.rawMetrics.length - this.config.maxRawMetricsInMemory;
            this.rawMetrics.splice(0, toRemove);
        }
        
        // 영구 저장소에 저장
        await this.storage.store(metric);
    }

    /**
     * 메트릭 쿼리
     */
    async queryMetrics(query: MetricQuery): Promise<MetricQueryResult> {
        const startTime = Date.now();
        
        // 쿼리 실행
        const rawResults = await this.executeQuery(query);
        
        // 결과 후처리
        const series = this.processQueryResults(rawResults, query);
        
        // 통계 계산
        const stats = this.calculateQueryStats(series);
        
        const result: MetricQueryResult = {
            queryId: query.id,
            executionTime: Date.now() - startTime,
            series,
            totalPoints: series.reduce((sum, s) => sum + s.values.length, 0),
            timeRange: {
                start: query.timeRange.start,
                end: query.timeRange.end,
                step: query.timeRange.step || 60000 // 기본 1분
            },
            stats
        };
        
        this.log('debug', `쿼리 실행 완료: ${query.name || query.id} (${result.totalPoints} 포인트)`);
        
        return result;
    }

    private async executeQuery(query: MetricQuery): Promise<MetricValue[]> {
        // 메모리에서 필터링
        let results = this.rawMetrics.filter(metric => {
            // 메트릭 이름 매칭
            if (metric.metricName !== query.metric) {
                return false;
            }
            
            // 시간 범위 체크
            if (metric.timestamp < query.timeRange.start || metric.timestamp > query.timeRange.end) {
                return false;
            }
            
            // 라벨 필터링
            if (query.labels) {
                for (const [key, value] of Object.entries(query.labels)) {
                    if (Array.isArray(value)) {
                        if (!value.includes(metric.tags[key])) {
                            return false;
                        }
                    } else {
                        if (metric.tags[key] !== value) {
                            return false;
                        }
                    }
                }
            }
            
            // 추가 필터링
            if (query.filters) {
                for (const filter of query.filters) {
                    if (!this.applyFilter(metric, filter)) {
                        return false;
                    }
                }
            }
            
            return true;
        });
        
        // 영구 저장소에서 추가 데이터 로드 (필요한 경우)
        if (results.length === 0 || this.shouldQueryStorage(query)) {
            const storageResults = await this.storage.query(query);
            results = results.concat(storageResults);
        }
        
        // 정렬
        results.sort((a, b) => a.timestamp - b.timestamp);
        
        // 제한 적용
        if (query.limit) {
            results = results.slice(query.offset || 0, (query.offset || 0) + query.limit);
        }
        
        return results;
    }

    private applyFilter(metric: MetricValue, filter: MetricQuery['filters'][0]): boolean {
        let fieldValue: any;
        
        if (filter.field.startsWith('tags.')) {
            const tagKey = filter.field.substring(5);
            fieldValue = metric.tags[tagKey];
        } else {
            fieldValue = (metric as any)[filter.field];
        }
        
        switch (filter.operator) {
            case 'eq':
                return fieldValue === filter.value;
            case 'ne':
                return fieldValue !== filter.value;
            case 'gt':
                return fieldValue > filter.value;
            case 'gte':
                return fieldValue >= filter.value;
            case 'lt':
                return fieldValue < filter.value;
            case 'lte':
                return fieldValue <= filter.value;
            case 'in':
                return Array.isArray(filter.value) && filter.value.includes(fieldValue);
            case 'regex':
                return new RegExp(filter.value).test(String(fieldValue));
            default:
                return true;
        }
    }

    private shouldQueryStorage(query: MetricQuery): boolean {
        // 시간 범위가 메모리 데이터의 범위를 벗어나는 경우
        if (this.rawMetrics.length === 0) {
            return true;
        }
        
        const memoryStart = Math.min(...this.rawMetrics.map(m => m.timestamp));
        const memoryEnd = Math.max(...this.rawMetrics.map(m => m.timestamp));
        
        return query.timeRange.start < memoryStart || query.timeRange.end > memoryEnd;
    }

    private processQueryResults(rawResults: MetricValue[], query: MetricQuery): MetricQueryResult['series'] {
        const series = new Map<string, Array<[number, number]>>();
        const seriesTags = new Map<string, { [key: string]: string }>();
        
        // 데이터 그룹화 (집계 설정에 따라)
        for (const metric of rawResults) {
            let seriesKey = metric.metricName;
            
            // 집계 설정이 있는 경우 그룹화
            const aggregation = query.aggregations?.[0];
            if (aggregation?.groupBy) {
                const groupValues = aggregation.groupBy.map(key => metric.tags[key] || 'null').join('|');
                seriesKey = `${metric.metricName}|${groupValues}`;
            }
            
            if (!series.has(seriesKey)) {
                series.set(seriesKey, []);
                seriesTags.set(seriesKey, metric.tags);
            }
            
            series.get(seriesKey)!.push([metric.timestamp, metric.value]);
        }
        
        // 시계열 데이터를 최종 형태로 변환
        const result: MetricQueryResult['series'] = [];
        
        for (const [seriesKey, values] of series.entries()) {
            // 시간순 정렬
            values.sort((a, b) => a[0] - b[0]);
            
            // 집계 적용 (필요한 경우)
            const processedValues = query.aggregations?.length ? 
                this.applyAggregation(values, query.aggregations[0]) : values;
            
            result.push({
                name: seriesKey,
                tags: seriesTags.get(seriesKey) || {},
                values: processedValues,
                aggregation: query.aggregations?.[0]?.type
            });
        }
        
        return result;
    }

    private applyAggregation(values: Array<[number, number]>, aggregation: MetricQuery['aggregations'][0]): Array<[number, number]> {
        if (!aggregation.window) {
            return values;
        }
        
        const aggregated: Array<[number, number]> = [];
        const windowSize = aggregation.window;
        
        let windowStart = values[0]?.[0] || 0;
        let currentWindow: number[] = [];
        
        for (const [timestamp, value] of values) {
            if (timestamp >= windowStart + windowSize) {
                // 현재 윈도우 집계
                if (currentWindow.length > 0) {
                    const aggregatedValue = this.calculateAggregation(currentWindow, aggregation.type);
                    aggregated.push([windowStart, aggregatedValue]);
                }
                
                // 새 윈도우 시작
                windowStart = Math.floor(timestamp / windowSize) * windowSize;
                currentWindow = [value];
            } else {
                currentWindow.push(value);
            }
        }
        
        // 마지막 윈도우 처리
        if (currentWindow.length > 0) {
            const aggregatedValue = this.calculateAggregation(currentWindow, aggregation.type);
            aggregated.push([windowStart, aggregatedValue]);
        }
        
        return aggregated;
    }

    private calculateAggregation(values: number[], type: AggregationType): number {
        switch (type) {
            case 'sum':
                return values.reduce((sum, v) => sum + v, 0);
            case 'avg':
                return values.reduce((sum, v) => sum + v, 0) / values.length;
            case 'min':
                return Math.min(...values);
            case 'max':
                return Math.max(...values);
            case 'count':
                return values.length;
            case 'median':
                const sorted = [...values].sort((a, b) => a - b);
                const mid = Math.floor(sorted.length / 2);
                return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
            case 'percentile':
                // 95th percentile as default
                const p95Index = Math.floor(values.length * 0.95);
                return [...values].sort((a, b) => a - b)[p95Index];
            case 'stddev':
                const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
                const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
                return Math.sqrt(variance);
            case 'first':
                return values[0];
            case 'last':
                return values[values.length - 1];
            default:
                return 0;
        }
    }

    private calculateQueryStats(series: MetricQueryResult['series']): MetricQueryResult['stats'] {
        const allValues = series.flatMap(s => s.values.map(v => v[1]));
        
        if (allValues.length === 0) {
            return {
                seriesCount: 0,
                avgValue: 0,
                minValue: 0,
                maxValue: 0,
                nullCount: 0
            };
        }
        
        const validValues = allValues.filter(v => v !== null && !isNaN(v));
        
        return {
            seriesCount: series.length,
            avgValue: validValues.reduce((sum, v) => sum + v, 0) / validValues.length,
            minValue: Math.min(...validValues),
            maxValue: Math.max(...validValues),
            nullCount: allValues.length - validValues.length
        };
    }

    /**
     * 집계 시스템
     */
    private async performAggregation(): Promise<void> {
        if (!this.config.enableAutoAggregation) {
            return;
        }
        
        const now = Date.now();
        
        for (const definition of this.definitions.values()) {
            if (definition.aggregations.length === 0) {
                continue;
            }
            
            try {
                await this.aggregateMetric(definition, now);
            } catch (error) {
                this.log('error', `집계 오류: ${definition.name} - ${(error as Error).message}`);
            }
        }
    }

    private async aggregateMetric(definition: MetricDefinition, timestamp: number): Promise<void> {
        for (const aggConfig of definition.aggregations) {
            const windowStart = timestamp - aggConfig.window;
            const windowEnd = timestamp;
            
            // 윈도우 내 데이터 조회
            const query: MetricQuery = {
                id: `agg_${definition.name}_${aggConfig.type}`,
                metric: definition.name,
                timeRange: {
                    start: windowStart,
                    end: windowEnd
                },
                aggregations: [{
                    type: aggConfig.type,
                    window: aggConfig.window
                }]
            };
            
            const result = await this.queryMetrics(query);
            
            // 집계 결과 저장
            for (const series of result.series) {
                if (series.values.length === 0) {
                    continue;
                }
                
                const aggregatedValue = series.values[series.values.length - 1][1]; // 마지막 값
                
                const aggregatedMetric: AggregatedMetric = {
                    metricName: definition.name,
                    aggregationType: aggConfig.type,
                    value: aggregatedValue,
                    timestamp,
                    windowStart,
                    windowEnd,
                    details: {
                        count: series.values.length,
                        sum: series.values.reduce((sum, v) => sum + v[1], 0),
                        min: Math.min(...series.values.map(v => v[1])),
                        max: Math.max(...series.values.map(v => v[1]))
                    },
                    tags: series.tags
                };
                
                await this.storeAggregatedMetric(aggregatedMetric);
            }
        }
    }

    private async storeAggregatedMetric(metric: AggregatedMetric): Promise<void> {
        const key = `${metric.metricName}_${metric.aggregationType}`;
        
        if (!this.aggregatedMetrics.has(key)) {
            this.aggregatedMetrics.set(key, []);
        }
        
        const metrics = this.aggregatedMetrics.get(key)!;
        metrics.push(metric);
        
        // 보존 정책 적용 (예: 최근 1000개 항목만 유지)
        if (metrics.length > 1000) {
            metrics.splice(0, metrics.length - 1000);
        }
        
        await this.storage.storeAggregated(metric);
    }

    /**
     * 알림 시스템
     */
    async createMetricAlert(alert: Omit<MetricAlert, 'id' | 'status' | 'lastEvaluation' | 'createdAt'>): Promise<string> {
        const alertId = this.generateAlertId();
        
        const metricAlert: MetricAlert = {
            id: alertId,
            status: 'ok',
            lastEvaluation: 0,
            createdAt: Date.now(),
            ...alert
        };
        
        this.alerts.set(alertId, metricAlert);
        
        this.log('info', `메트릭 알림 생성됨: ${alert.name} (${alertId})`);
        
        return alertId;
    }

    private async evaluateAlerts(): Promise<void> {
        const now = Date.now();
        
        for (const alert of this.alerts.values()) {
            if (!alert.enabled) {
                continue;
            }
            
            // 평가 간격 체크
            if (now - alert.lastEvaluation < alert.condition.evaluationInterval) {
                continue;
            }
            
            try {
                await this.evaluateAlert(alert, now);
                alert.lastEvaluation = now;
                
            } catch (error) {
                alert.status = 'error';
                this.log('error', `알림 평가 오류: ${alert.name} - ${(error as Error).message}`);
            }
        }
    }

    private async evaluateAlert(alert: MetricAlert, timestamp: number): Promise<void> {
        const windowStart = timestamp - alert.condition.window;
        
        // 메트릭 데이터 쿼리
        const query: MetricQuery = {
            id: `alert_eval_${alert.id}`,
            metric: alert.condition.metric,
            timeRange: {
                start: windowStart,
                end: timestamp
            },
            aggregations: [{
                type: alert.condition.aggregation,
                window: alert.condition.window
            }]
        };
        
        const result = await this.queryMetrics(query);
        
        if (result.series.length === 0 || result.series[0].values.length === 0) {
            alert.status = 'ok';
            return;
        }
        
        // 최신 집계 값
        const latestValue = result.series[0].values[result.series[0].values.length - 1][1];
        
        // 조건 평가
        const isTriggered = this.evaluateAlertCondition(latestValue, alert.condition);
        
        if (isTriggered && alert.status !== 'alerting') {
            alert.status = 'alerting';
            alert.lastTriggered = timestamp;
            
            // 알림 전송 (실제 구현에서는 알림 시스템과 연동)
            await this.sendMetricAlert(alert, latestValue);
            
            this.log('warn', `메트릭 알림 트리거됨: ${alert.name} (값: ${latestValue})`);
            
        } else if (!isTriggered && alert.status === 'alerting') {
            alert.status = 'ok';
            
            // 해결 알림 전송
            await this.sendMetricAlertResolution(alert, latestValue);
            
            this.log('info', `메트릭 알림 해결됨: ${alert.name} (값: ${latestValue})`);
        }
    }

    private evaluateAlertCondition(value: number, condition: MetricAlert['condition']): boolean {
        switch (condition.operator) {
            case 'gt':
                return value > condition.threshold;
            case 'gte':
                return value >= condition.threshold;
            case 'lt':
                return value < condition.threshold;
            case 'lte':
                return value <= condition.threshold;
            case 'eq':
                return value === condition.threshold;
            case 'ne':
                return value !== condition.threshold;
            default:
                return false;
        }
    }

    private async sendMetricAlert(alert: MetricAlert, value: number): Promise<void> {
        // 실제 구현에서는 알림 채널로 전송
        this.log('info', `알림 전송: ${alert.name} - 현재값 ${value}, 임계값 ${alert.condition.threshold}`);
    }

    private async sendMetricAlertResolution(alert: MetricAlert, value: number): Promise<void> {
        // 실제 구현에서는 알림 해결 메시지 전송
        this.log('info', `알림 해결 통보: ${alert.name} - 현재값 ${value}`);
    }

    /**
     * 대시보드 관리
     */
    async createDashboard(dashboard: Omit<MetricDashboard, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
        const dashboardId = this.generateDashboardId();
        
        const metricDashboard: MetricDashboard = {
            id: dashboardId,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ...dashboard
        };
        
        this.dashboards.set(dashboardId, metricDashboard);
        
        this.log('info', `메트릭 대시보드 생성됨: ${dashboard.name} (${dashboardId})`);
        
        return dashboardId;
    }

    async updateDashboard(dashboardId: string, updates: Partial<MetricDashboard>): Promise<boolean> {
        const dashboard = this.dashboards.get(dashboardId);
        if (!dashboard) {
            return false;
        }
        
        const updatedDashboard = {
            ...dashboard,
            ...updates,
            updatedAt: Date.now()
        };
        
        this.dashboards.set(dashboardId, updatedDashboard);
        
        this.log('info', `메트릭 대시보드 업데이트됨: ${dashboard.name}`);
        
        return true;
    }

    /**
     * 조회 메소드들
     */
    getMetricDefinition(name: string): MetricDefinition | null {
        return this.definitions.get(name) || null;
    }

    getMetricDefinitions(): MetricDefinition[] {
        return Array.from(this.definitions.values());
    }

    getAlerts(): MetricAlert[] {
        return Array.from(this.alerts.values());
    }

    getDashboards(): MetricDashboard[] {
        return Array.from(this.dashboards.values());
    }

    getMetricsStatistics(): any {
        const definitions = Array.from(this.definitions.values());
        const alerts = Array.from(this.alerts.values());
        
        return {
            definitions: {
                total: definitions.length,
                enabled: definitions.filter(d => d.collection.enabled).length,
                byType: this.countByType(definitions, 'type'),
                byCategory: this.countByType(definitions, 'category')
            },
            metrics: {
                rawCount: this.rawMetrics.length,
                aggregatedCount: Array.from(this.aggregatedMetrics.values()).reduce((sum, arr) => sum + arr.length, 0),
                timeRange: this.getMetricsTimeRange()
            },
            alerts: {
                total: alerts.length,
                enabled: alerts.filter(a => a.enabled).length,
                alerting: alerts.filter(a => a.status === 'alerting').length,
                ok: alerts.filter(a => a.status === 'ok').length,
                error: alerts.filter(a => a.status === 'error').length
            },
            dashboards: {
                total: this.dashboards.size
            },
            collectors: {
                total: this.collectors.size
            }
        };
    }

    private countByType<T>(items: T[], field: keyof T): { [key: string]: number } {
        const counts: { [key: string]: number } = {};
        
        for (const item of items) {
            const value = String(item[field]);
            counts[value] = (counts[value] || 0) + 1;
        }
        
        return counts;
    }

    private getMetricsTimeRange(): { start: number; end: number } | null {
        if (this.rawMetrics.length === 0) {
            return null;
        }
        
        const timestamps = this.rawMetrics.map(m => m.timestamp);
        
        return {
            start: Math.min(...timestamps),
            end: Math.max(...timestamps)
        };
    }

    /**
     * 백그라운드 작업
     */
    private startBackgroundTasks(): void {
        // 집계 작업
        this.aggregationTimer = setInterval(() => {
            this.performAggregation();
        }, this.config.aggregationInterval);
        
        // 알림 평가
        this.alertEvaluationTimer = setInterval(() => {
            this.evaluateAlerts();
        }, this.config.alertEvaluationInterval);
    }

    /**
     * 스토리지 관리
     */
    private createStorage(): MetricsStorage {
        switch (this.config.storage.type) {
            case 'memory':
                return new MemoryMetricsStorage();
            case 'file':
                return new FileMetricsStorage(this.config.storage.connection);
            case 'database':
                return new DatabaseMetricsStorage(this.config.storage.connection);
            default:
                return new MemoryMetricsStorage();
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
        
        // 백그라운드 타이머 정리
        if (this.aggregationTimer) {
            clearInterval(this.aggregationTimer);
        }
        
        if (this.alertEvaluationTimer) {
            clearInterval(this.alertEvaluationTimer);
        }
        
        // 스토리지 정리
        this.storage.dispose();
        
        // 데이터 정리
        this.definitions.clear();
        this.rawMetrics = [];
        this.aggregatedMetrics.clear();
        this.alerts.clear();
        this.dashboards.clear();
        this.collectors.clear();
    }

    /**
     * 유틸리티 메소드들
     */
    private generateAlertId(): string {
        return `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateDashboardId(): string {
        return `dashboard_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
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
 * 메트릭 스토리지 인터페이스
 */
interface MetricsStorage {
    store(metric: MetricValue): Promise<void>;
    storeAggregated(metric: AggregatedMetric): Promise<void>;
    query(query: MetricQuery): Promise<MetricValue[]>;
    dispose(): void;
}

/**
 * 메모리 스토리지 구현
 */
class MemoryMetricsStorage implements MetricsStorage {
    private data: MetricValue[] = [];
    private aggregatedData: AggregatedMetric[] = [];

    async store(metric: MetricValue): Promise<void> {
        this.data.push(metric);
    }

    async storeAggregated(metric: AggregatedMetric): Promise<void> {
        this.aggregatedData.push(metric);
    }

    async query(query: MetricQuery): Promise<MetricValue[]> {
        return this.data.filter(metric => {
            return metric.metricName === query.metric &&
                   metric.timestamp >= query.timeRange.start &&
                   metric.timestamp <= query.timeRange.end;
        });
    }

    dispose(): void {
        this.data = [];
        this.aggregatedData = [];
    }
}

/**
 * 파일 스토리지 구현 (스텁)
 */
class FileMetricsStorage implements MetricsStorage {
    constructor(private config: any) {}

    async store(metric: MetricValue): Promise<void> {
        // 파일 시스템에 저장
    }

    async storeAggregated(metric: AggregatedMetric): Promise<void> {
        // 집계된 메트릭을 파일에 저장
    }

    async query(query: MetricQuery): Promise<MetricValue[]> {
        // 파일에서 쿼리 실행
        return [];
    }

    dispose(): void {
        // 파일 핸들 정리
    }
}

/**
 * 데이터베이스 스토리지 구현 (스텁)
 */
class DatabaseMetricsStorage implements MetricsStorage {
    constructor(private connection: any) {}

    async store(metric: MetricValue): Promise<void> {
        // 데이터베이스에 저장
    }

    async storeAggregated(metric: AggregatedMetric): Promise<void> {
        // 집계된 메트릭을 데이터베이스에 저장
    }

    async query(query: MetricQuery): Promise<MetricValue[]> {
        // 데이터베이스 쿼리 실행
        return [];
    }

    dispose(): void {
        // 데이터베이스 연결 정리
    }
}

/**
 * 메트릭 예외 클래스
 */
export class MetricsError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'MetricsError';
    }
}