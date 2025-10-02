/**
 * Monitor.ts
 * 워크플로우 모니터링 및 관찰성 시스템
 * 메트릭 수집, 추적, 경보 및 대시보드 기능
 */

export type MetricType = 'counter' | 'gauge' | 'histogram' | 'summary' | 'timer';
export type AlertSeverity = 'info' | 'warning' | 'error' | 'critical';
export type AlertStatus = 'active' | 'resolved' | 'acknowledged' | 'suppressed';

export interface Metric {
    /** 메트릭 기본 정보 */
    name: string;
    type: MetricType;
    description?: string;
    
    /** 값 */
    value: number;
    timestamp: number;
    
    /** 레이블 */
    labels: { [key: string]: string };
    
    /** 히스토그램/서머리용 추가 정보 */
    buckets?: { [threshold: string]: number }; // 히스토그램 버킷
    quantiles?: { [quantile: string]: number }; // 서머리 분위수
    
    /** 메타데이터 */
    unit?: string; // 단위 (ms, bytes, percent 등)
    metadata?: { [key: string]: any };
}

export interface Trace {
    /** 추적 정보 */
    traceId: string;
    spanId: string;
    parentSpanId?: string;
    operationName: string;
    
    /** 시간 정보 */
    startTime: number;
    endTime?: number;
    duration?: number;
    
    /** 상태 */
    status: 'success' | 'error' | 'timeout' | 'cancelled';
    statusMessage?: string;
    
    /** 태그 */
    tags: { [key: string]: any };
    
    /** 로그 */
    logs: {
        timestamp: number;
        level: 'debug' | 'info' | 'warn' | 'error';
        message: string;
        fields?: { [key: string]: any };
    }[];
    
    /** 관련 정보 */
    workflowId?: string;
    stepId?: string;
    nodeId?: string;
    
    /** 메타데이터 */
    metadata?: { [key: string]: any };
}

export interface Alert {
    /** 경보 기본 정보 */
    id: string;
    name: string;
    description?: string;
    severity: AlertSeverity;
    status: AlertStatus;
    
    /** 조건 */
    condition: {
        metric: string;
        operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'ne';
        threshold: number;
        duration: number; // 조건 지속 시간 (밀리초)
    };
    
    /** 상태 정보 */
    triggeredAt?: number;
    resolvedAt?: number;
    acknowledgedAt?: number;
    acknowledgedBy?: string;
    
    /** 알림 */
    notifications: {
        channels: ('email' | 'slack' | 'webhook' | 'sms')[];
        recipients: string[];
        suppressDuration?: number; // 알림 억제 시간
    };
    
    /** 액션 */
    actions?: {
        autoRemediation?: {
            enabled: boolean;
            script?: string;
            maxAttempts?: number;
        };
        escalation?: {
            delay: number;
            recipients: string[];
        };
    };
    
    /** 메타데이터 */
    labels: { [key: string]: string };
    annotations: { [key: string]: string };
    createdAt: number;
    updatedAt: number;
}

export interface Dashboard {
    /** 대시보드 정보 */
    id: string;
    name: string;
    description?: string;
    
    /** 패널들 */
    panels: DashboardPanel[];
    
    /** 레이아웃 */
    layout: {
        rows: number;
        columns: number;
    };
    
    /** 필터 */
    filters: {
        timeRange: {
            from: string; // 상대시간 (예: '1h', '24h') 또는 절대시간
            to: string;
        };
        variables: { [name: string]: string };
    };
    
    /** 설정 */
    settings: {
        refreshInterval: number; // 자동 새로고침 간격 (밀리초)
        theme: 'light' | 'dark';
        timezone: string;
    };
    
    /** 메타데이터 */
    tags: string[];
    createdBy: string;
    createdAt: number;
    updatedAt: number;
}

export interface DashboardPanel {
    /** 패널 정보 */
    id: string;
    title: string;
    type: 'graph' | 'stat' | 'table' | 'heatmap' | 'pie' | 'gauge' | 'log';
    
    /** 위치/크기 */
    position: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    
    /** 데이터 소스 */
    queries: {
        metric: string;
        labels?: { [key: string]: string };
        aggregation?: 'sum' | 'avg' | 'min' | 'max' | 'count';
        groupBy?: string[];
        timeRange?: string;
    }[];
    
    /** 시각화 설정 */
    visualization: {
        unit?: string;
        decimals?: number;
        thresholds?: {
            value: number;
            color: string;
        }[];
        colors?: string[];
        legend?: {
            show: boolean;
            position: 'bottom' | 'right' | 'top';
        };
    };
    
    /** 경보 */
    alerts?: string[]; // 관련 경보 ID들
}

export interface MonitoringConfig {
    /** 메트릭 설정 */
    metrics: {
        retention: number; // 데이터 보관 기간 (밀리초)
        aggregationInterval: number; // 집계 간격 (밀리초)
        highResolutionRetention: number; // 고해상도 데이터 보관 기간
    };
    
    /** 추적 설정 */
    tracing: {
        enabled: boolean;
        sampleRate: number; // 0.0 ~ 1.0
        maxSpansPerTrace: number;
        retention: number;
    };
    
    /** 경보 설정 */
    alerting: {
        evaluationInterval: number; // 경보 평가 간격
        defaultNotificationChannels: string[];
        groupWaitTime: number; // 그룹 대기 시간
        groupInterval: number; // 그룹 간격
        repeatInterval: number; // 반복 간격
    };
    
    /** 저장소 설정 */
    storage: {
        backend: 'memory' | 'file' | 'prometheus' | 'influxdb' | 'elasticsearch';
        config: { [key: string]: any };
    };
}

export class WorkflowMonitor {
    private metrics = new Map<string, Metric[]>();
    private traces = new Map<string, Trace>();
    private alerts = new Map<string, Alert>();
    private dashboards = new Map<string, Dashboard>();
    private alertEvaluationTimer?: NodeJS.Timeout;
    private metricAggregationTimer?: NodeJS.Timeout;

    constructor(private config: MonitoringConfig) {
        this.startAlertEvaluation();
        this.startMetricAggregation();
    }

    /**
     * 메트릭 관리
     */
    recordMetric(metric: Omit<Metric, 'timestamp'>): void {
        const fullMetric: Metric = {
            ...metric,
            timestamp: Date.now()
        };

        const key = this.getMetricKey(metric.name, metric.labels);
        
        if (!this.metrics.has(key)) {
            this.metrics.set(key, []);
        }
        
        const metricSeries = this.metrics.get(key)!;
        metricSeries.push(fullMetric);
        
        // 데이터 보관 기간 관리
        const cutoff = Date.now() - this.config.metrics.retention;
        const filteredSeries = metricSeries.filter(m => m.timestamp > cutoff);
        this.metrics.set(key, filteredSeries);
    }

    recordCounter(name: string, value: number = 1, labels: { [key: string]: string } = {}): void {
        // 기존 카운터 값에 추가
        const existing = this.getLatestMetric(name, labels);
        const newValue = existing ? existing.value + value : value;
        
        this.recordMetric({
            name,
            type: 'counter',
            value: newValue,
            labels
        });
    }

    recordGauge(name: string, value: number, labels: { [key: string]: string } = {}): void {
        this.recordMetric({
            name,
            type: 'gauge',
            value,
            labels
        });
    }

    recordHistogram(
        name: string, 
        value: number, 
        buckets: number[] = [0.1, 0.5, 1, 2.5, 5, 10],
        labels: { [key: string]: string } = {}
    ): void {
        const bucketCounts: { [threshold: string]: number } = {};
        
        buckets.forEach(bucket => {
            const bucketKey = bucket.toString();
            bucketCounts[bucketKey] = value <= bucket ? 1 : 0;
        });
        
        this.recordMetric({
            name,
            type: 'histogram',
            value,
            labels,
            buckets: bucketCounts
        });
    }

    recordTimer(name: string, startTime: number, labels: { [key: string]: string } = {}): void {
        const duration = Date.now() - startTime;
        this.recordHistogram(name, duration, [1, 10, 50, 100, 500, 1000, 5000], labels);
    }

    getMetrics(
        name?: string, 
        labels?: { [key: string]: string },
        timeRange?: { from: number; to: number }
    ): Metric[] {
        let allMetrics: Metric[] = [];
        
        for (const [key, metricSeries] of this.metrics.entries()) {
            if (name && !key.startsWith(name + '|')) {
                continue;
            }
            
            let filteredSeries = metricSeries;
            
            // 시간 범위 필터링
            if (timeRange) {
                filteredSeries = filteredSeries.filter(m => 
                    m.timestamp >= timeRange.from && m.timestamp <= timeRange.to
                );
            }
            
            // 레이블 필터링
            if (labels) {
                filteredSeries = filteredSeries.filter(m => {
                    return Object.entries(labels).every(([k, v]) => m.labels[k] === v);
                });
            }
            
            allMetrics = allMetrics.concat(filteredSeries);
        }
        
        return allMetrics.sort((a, b) => a.timestamp - b.timestamp);
    }

    aggregateMetrics(
        name: string,
        aggregation: 'sum' | 'avg' | 'min' | 'max' | 'count',
        groupBy?: string[],
        timeRange?: { from: number; to: number }
    ): { [group: string]: number } {
        const metrics = this.getMetrics(name, undefined, timeRange);
        const groups: { [group: string]: number[] } = {};
        
        metrics.forEach(metric => {
            let groupKey = 'all';
            
            if (groupBy) {
                groupKey = groupBy.map(key => `${key}=${metric.labels[key] || 'unknown'}`).join(',');
            }
            
            if (!groups[groupKey]) {
                groups[groupKey] = [];
            }
            
            groups[groupKey].push(metric.value);
        });
        
        const result: { [group: string]: number } = {};
        
        Object.entries(groups).forEach(([group, values]) => {
            switch (aggregation) {
                case 'sum':
                    result[group] = values.reduce((sum, val) => sum + val, 0);
                    break;
                case 'avg':
                    result[group] = values.reduce((sum, val) => sum + val, 0) / values.length;
                    break;
                case 'min':
                    result[group] = Math.min(...values);
                    break;
                case 'max':
                    result[group] = Math.max(...values);
                    break;
                case 'count':
                    result[group] = values.length;
                    break;
            }
        });
        
        return result;
    }

    /**
     * 추적 관리
     */
    startTrace(operationName: string, tags: { [key: string]: any } = {}): Trace {
        const trace: Trace = {
            traceId: this.generateTraceId(),
            spanId: this.generateSpanId(),
            operationName,
            startTime: Date.now(),
            status: 'success',
            tags,
            logs: []
        };
        
        this.traces.set(trace.traceId, trace);
        
        // 트레이스 샘플링
        if (Math.random() <= this.config.tracing.sampleRate) {
            console.log(`Trace started: ${trace.traceId} - ${operationName}`);
        }
        
        return trace;
    }

    startChildTrace(parentTrace: Trace, operationName: string, tags: { [key: string]: any } = {}): Trace {
        const childTrace: Trace = {
            traceId: parentTrace.traceId,
            spanId: this.generateSpanId(),
            parentSpanId: parentTrace.spanId,
            operationName,
            startTime: Date.now(),
            status: 'success',
            tags,
            logs: []
        };
        
        this.traces.set(`${childTrace.traceId}-${childTrace.spanId}`, childTrace);
        return childTrace;
    }

    finishTrace(trace: Trace, status: Trace['status'] = 'success', message?: string): void {
        trace.endTime = Date.now();
        trace.duration = trace.endTime - trace.startTime;
        trace.status = status;
        
        if (message) {
            trace.statusMessage = message;
        }
        
        // 성능 메트릭 기록
        this.recordTimer(
            `trace.duration`,
            trace.startTime,
            {
                operation: trace.operationName,
                status: trace.status,
                ...Object.fromEntries(
                    Object.entries(trace.tags).map(([k, v]) => [k, String(v)])
                )
            }
        );
        
        // 트레이스 정리 (보관 기간 초과시)
        setTimeout(() => {
            this.traces.delete(trace.traceId);
        }, this.config.tracing.retention);
    }

    addTraceLog(trace: Trace, level: Trace['logs'][0]['level'], message: string, fields?: { [key: string]: any }): void {
        trace.logs.push({
            timestamp: Date.now(),
            level,
            message,
            fields
        });
    }

    getTrace(traceId: string): Trace | undefined {
        return this.traces.get(traceId);
    }

    getTraces(filter?: {
        operationName?: string;
        status?: Trace['status'];
        workflowId?: string;
        timeRange?: { from: number; to: number };
    }): Trace[] {
        let traces = Array.from(this.traces.values());
        
        if (filter) {
            if (filter.operationName) {
                traces = traces.filter(t => t.operationName === filter.operationName);
            }
            
            if (filter.status) {
                traces = traces.filter(t => t.status === filter.status);
            }
            
            if (filter.workflowId) {
                traces = traces.filter(t => t.workflowId === filter.workflowId);
            }
            
            if (filter.timeRange) {
                traces = traces.filter(t => 
                    t.startTime >= filter.timeRange!.from && 
                    t.startTime <= filter.timeRange!.to
                );
            }
        }
        
        return traces.sort((a, b) => a.startTime - b.startTime);
    }

    /**
     * 경보 관리
     */
    createAlert(alert: Omit<Alert, 'id' | 'status' | 'createdAt' | 'updatedAt'>): string {
        const alertId = this.generateAlertId();
        
        const fullAlert: Alert = {
            id: alertId,
            status: 'active',
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ...alert
        };
        
        this.alerts.set(alertId, fullAlert);
        
        console.log(`경보 생성됨: ${alert.name} (${alertId})`);
        return alertId;
    }

    updateAlert(alertId: string, updates: Partial<Alert>): boolean {
        const alert = this.alerts.get(alertId);
        if (!alert) {
            return false;
        }
        
        Object.assign(alert, updates);
        alert.updatedAt = Date.now();
        
        return true;
    }

    acknowledgeAlert(alertId: string, acknowledgedBy: string): boolean {
        const alert = this.alerts.get(alertId);
        if (!alert) {
            return false;
        }
        
        alert.status = 'acknowledged';
        alert.acknowledgedAt = Date.now();
        alert.acknowledgedBy = acknowledgedBy;
        alert.updatedAt = Date.now();
        
        console.log(`경보 승인됨: ${alert.name} by ${acknowledgedBy}`);
        return true;
    }

    resolveAlert(alertId: string): boolean {
        const alert = this.alerts.get(alertId);
        if (!alert) {
            return false;
        }
        
        alert.status = 'resolved';
        alert.resolvedAt = Date.now();
        alert.updatedAt = Date.now();
        
        console.log(`경보 해결됨: ${alert.name}`);
        return true;
    }

    getAlerts(filter?: {
        severity?: AlertSeverity;
        status?: AlertStatus;
        labels?: { [key: string]: string };
    }): Alert[] {
        let alerts = Array.from(this.alerts.values());
        
        if (filter) {
            if (filter.severity) {
                alerts = alerts.filter(a => a.severity === filter.severity);
            }
            
            if (filter.status) {
                alerts = alerts.filter(a => a.status === filter.status);
            }
            
            if (filter.labels) {
                alerts = alerts.filter(a => {
                    return Object.entries(filter.labels!).every(([k, v]) => a.labels[k] === v);
                });
            }
        }
        
        return alerts.sort((a, b) => b.createdAt - a.createdAt);
    }

    /**
     * 대시보드 관리
     */
    createDashboard(dashboard: Omit<Dashboard, 'id' | 'createdAt' | 'updatedAt'>): string {
        const dashboardId = this.generateDashboardId();
        
        const fullDashboard: Dashboard = {
            id: dashboardId,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ...dashboard
        };
        
        this.dashboards.set(dashboardId, fullDashboard);
        
        console.log(`대시보드 생성됨: ${dashboard.name} (${dashboardId})`);
        return dashboardId;
    }

    updateDashboard(dashboardId: string, updates: Partial<Dashboard>): boolean {
        const dashboard = this.dashboards.get(dashboardId);
        if (!dashboard) {
            return false;
        }
        
        Object.assign(dashboard, updates);
        dashboard.updatedAt = Date.now();
        
        return true;
    }

    getDashboard(dashboardId: string): Dashboard | undefined {
        return this.dashboards.get(dashboardId);
    }

    getDashboards(): Dashboard[] {
        return Array.from(this.dashboards.values())
            .sort((a, b) => b.updatedAt - a.updatedAt);
    }

    getDashboardData(dashboardId: string): {
        panels: Array<{
            panelId: string;
            data: any;
        }>;
    } {
        const dashboard = this.dashboards.get(dashboardId);
        if (!dashboard) {
            throw new Error(`대시보드를 찾을 수 없음: ${dashboardId}`);
        }
        
        const panelData = dashboard.panels.map(panel => {
            const data = panel.queries.map(query => {
                const timeRange = this.parseTimeRange(query.timeRange || dashboard.filters.timeRange.from);
                
                return this.aggregateMetrics(
                    query.metric,
                    query.aggregation || 'avg',
                    query.groupBy,
                    timeRange
                );
            });
            
            return {
                panelId: panel.id,
                data
            };
        });
        
        return { panels: panelData };
    }

    /**
     * 통계 및 헬스체크
     */
    getSystemHealth(): {
        status: 'healthy' | 'degraded' | 'unhealthy';
        metrics: {
            totalMetrics: number;
            activeTraces: number;
            activeAlerts: number;
            memoryUsage: number;
        };
        alerts: Alert[];
    } {
        const activeAlerts = this.getAlerts({ status: 'active' });
        const criticalAlerts = activeAlerts.filter(a => a.severity === 'critical');
        const errorAlerts = activeAlerts.filter(a => a.severity === 'error');
        
        let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';
        
        if (criticalAlerts.length > 0) {
            status = 'unhealthy';
        } else if (errorAlerts.length > 0 || activeAlerts.length > 10) {
            status = 'degraded';
        }
        
        const totalMetrics = Array.from(this.metrics.values())
            .reduce((sum, series) => sum + series.length, 0);
        
        return {
            status,
            metrics: {
                totalMetrics,
                activeTraces: this.traces.size,
                activeAlerts: activeAlerts.length,
                memoryUsage: process.memoryUsage().heapUsed
            },
            alerts: activeAlerts.slice(0, 10) // 최근 10개만
        };
    }

    /**
     * 정리
     */
    dispose(): void {
        if (this.alertEvaluationTimer) {
            clearInterval(this.alertEvaluationTimer);
        }
        
        if (this.metricAggregationTimer) {
            clearInterval(this.metricAggregationTimer);
        }
        
        this.metrics.clear();
        this.traces.clear();
        this.alerts.clear();
        this.dashboards.clear();
    }

    /**
     * 프라이빗 메소드들
     */

    private getMetricKey(name: string, labels: { [key: string]: string }): string {
        const labelStr = Object.entries(labels)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => `${k}=${v}`)
            .join(',');
        
        return `${name}|${labelStr}`;
    }

    private getLatestMetric(name: string, labels: { [key: string]: string }): Metric | null {
        const key = this.getMetricKey(name, labels);
        const series = this.metrics.get(key);
        
        if (!series || series.length === 0) {
            return null;
        }
        
        return series[series.length - 1];
    }

    private startAlertEvaluation(): void {
        this.alertEvaluationTimer = setInterval(() => {
            this.evaluateAlerts();
        }, this.config.alerting.evaluationInterval);
    }

    private startMetricAggregation(): void {
        this.metricAggregationTimer = setInterval(() => {
            this.aggregateMetricsForStorage();
        }, this.config.metrics.aggregationInterval);
    }

    private evaluateAlerts(): void {
        for (const alert of this.alerts.values()) {
            if (alert.status !== 'active') {
                continue;
            }
            
            const { condition } = alert;
            const currentValue = this.getCurrentMetricValue(condition.metric);
            
            if (currentValue === null) {
                continue;
            }
            
            const conditionMet = this.evaluateCondition(currentValue, condition);
            
            if (conditionMet) {
                if (!alert.triggeredAt) {
                    // 새로 트리거됨
                    alert.triggeredAt = Date.now();
                    this.sendAlertNotification(alert, 'triggered');
                    
                    // 자동 복구 실행
                    if (alert.actions?.autoRemediation?.enabled) {
                        this.executeAutoRemediation(alert);
                    }
                }
            } else {
                if (alert.triggeredAt) {
                    // 조건이 해결됨
                    alert.status = 'resolved';
                    alert.resolvedAt = Date.now();
                    alert.updatedAt = Date.now();
                    this.sendAlertNotification(alert, 'resolved');
                }
            }
        }
    }

    private evaluateCondition(value: number, condition: Alert['condition']): boolean {
        switch (condition.operator) {
            case 'gt': return value > condition.threshold;
            case 'gte': return value >= condition.threshold;
            case 'lt': return value < condition.threshold;
            case 'lte': return value <= condition.threshold;
            case 'eq': return value === condition.threshold;
            case 'ne': return value !== condition.threshold;
            default: return false;
        }
    }

    private getCurrentMetricValue(metricName: string): number | null {
        // 최근 메트릭 값 조회
        const allMetrics = Array.from(this.metrics.values()).flat();
        const relevantMetrics = allMetrics
            .filter(m => m.name === metricName)
            .sort((a, b) => b.timestamp - a.timestamp);
            
        return relevantMetrics.length > 0 ? relevantMetrics[0].value : null;
    }

    private sendAlertNotification(alert: Alert, type: 'triggered' | 'resolved'): void {
        const message = `경보 ${type}: ${alert.name} - ${alert.description || 'No description'}`;
        
        alert.notifications.channels.forEach(channel => {
            switch (channel) {
                case 'email':
                    console.log(`이메일 알림: ${message}`);
                    break;
                case 'slack':
                    console.log(`슬랙 알림: ${message}`);
                    break;
                case 'webhook':
                    console.log(`웹훅 알림: ${message}`);
                    break;
                case 'sms':
                    console.log(`SMS 알림: ${message}`);
                    break;
            }
        });
    }

    private executeAutoRemediation(alert: Alert): void {
        if (!alert.actions?.autoRemediation?.script) {
            return;
        }
        
        console.log(`자동 복구 실행: ${alert.name}`);
        // 실제 구현에서는 스크립트 실행
    }

    private aggregateMetricsForStorage(): void {
        // 고해상도 데이터를 낮은 해상도로 집계하여 저장공간 최적화
        const now = Date.now();
        const aggregationWindow = this.config.metrics.aggregationInterval;
        
        for (const [key, series] of this.metrics.entries()) {
            if (series.length < 2) continue;
            
            // 집계 윈도우별로 그룹핑
            const windows = new Map<number, Metric[]>();
            
            series.forEach(metric => {
                const windowStart = Math.floor(metric.timestamp / aggregationWindow) * aggregationWindow;
                if (!windows.has(windowStart)) {
                    windows.set(windowStart, []);
                }
                windows.get(windowStart)!.push(metric);
            });
            
            // 각 윈도우를 집계
            const aggregatedSeries: Metric[] = [];
            
            for (const [windowStart, windowMetrics] of windows.entries()) {
                if (windowStart > now - this.config.metrics.highResolutionRetention) {
                    // 고해상도 데이터는 그대로 유지
                    aggregatedSeries.push(...windowMetrics);
                } else {
                    // 집계된 데이터로 변환
                    const aggregated = this.aggregateWindow(windowMetrics);
                    aggregatedSeries.push(aggregated);
                }
            }
            
            this.metrics.set(key, aggregatedSeries);
        }
    }

    private aggregateWindow(metrics: Metric[]): Metric {
        const first = metrics[0];
        const values = metrics.map(m => m.value);
        
        return {
            name: first.name,
            type: first.type,
            value: values.reduce((sum, val) => sum + val, 0) / values.length, // 평균값
            timestamp: Math.min(...metrics.map(m => m.timestamp)),
            labels: first.labels,
            unit: first.unit,
            metadata: {
                ...first.metadata,
                aggregated: true,
                sampleCount: metrics.length,
                min: Math.min(...values),
                max: Math.max(...values)
            }
        };
    }

    private parseTimeRange(timeRange: string): { from: number; to: number } {
        const now = Date.now();
        
        if (timeRange.endsWith('h')) {
            const hours = parseInt(timeRange);
            return {
                from: now - hours * 60 * 60 * 1000,
                to: now
            };
        } else if (timeRange.endsWith('d')) {
            const days = parseInt(timeRange);
            return {
                from: now - days * 24 * 60 * 60 * 1000,
                to: now
            };
        } else if (timeRange.endsWith('m')) {
            const minutes = parseInt(timeRange);
            return {
                from: now - minutes * 60 * 1000,
                to: now
            };
        } else {
            // 절대 시간으로 파싱 (ISO 8601 등)
            return {
                from: now - 60 * 60 * 1000, // 기본 1시간
                to: now
            };
        }
    }

    private generateTraceId(): string {
        return `trace_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateSpanId(): string {
        return `span_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateAlertId(): string {
        return `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateDashboardId(): string {
        return `dashboard_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
}

/**
 * 모니터링 래퍼 함수들
 */
export function withMonitoring<T extends any[], R>(
    monitor: WorkflowMonitor,
    operationName: string,
    fn: (...args: T) => Promise<R>,
    tags: { [key: string]: any } = {}
): (...args: T) => Promise<R> {
    return async (...args: T): Promise<R> => {
        const trace = monitor.startTrace(operationName, tags);
        
        try {
            const result = await fn(...args);
            monitor.finishTrace(trace, 'success');
            
            // 성공 메트릭 기록
            monitor.recordCounter('operation.success', 1, { operation: operationName });
            
            return result;
        } catch (error) {
            monitor.finishTrace(trace, 'error', (error as Error).message);
            monitor.addTraceLog(trace, 'error', (error as Error).message, { error: error });
            
            // 실패 메트릭 기록
            monitor.recordCounter('operation.failure', 1, { 
                operation: operationName, 
                error: (error as Error).constructor.name 
            });
            
            throw error;
        }
    };
}

export function measureTime<T extends any[], R>(
    monitor: WorkflowMonitor,
    metricName: string,
    fn: (...args: T) => Promise<R>,
    labels: { [key: string]: string } = {}
): (...args: T) => Promise<R> {
    return async (...args: T): Promise<R> => {
        const startTime = Date.now();
        
        try {
            const result = await fn(...args);
            monitor.recordTimer(metricName, startTime, { ...labels, status: 'success' });
            return result;
        } catch (error) {
            monitor.recordTimer(metricName, startTime, { ...labels, status: 'error' });
            throw error;
        }
    };
}