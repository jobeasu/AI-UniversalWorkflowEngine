import { EventEmitter } from 'events';
import { Logger } from '../utils/SimpleLogger';

/**
 * 대시보드 위젯 인터페이스
 */
export interface DashboardWidget {
    id: string;
    type: 'chart' | 'metric' | 'log' | 'status' | 'alert' | 'table' | 'gauge';
    title: string;
    position: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    config: any;
    dataSource: string;
    refreshRate: number; // milliseconds
    visible: boolean;
    interactive: boolean;
}

/**
 * 대시보드 레이아웃 인터페이스
 */
export interface DashboardLayout {
    id: string;
    name: string;
    description?: string;
    widgets: DashboardWidget[];
    globalConfig: {
        theme: 'light' | 'dark' | 'auto';
        autoRefresh: boolean;
        refreshInterval: number;
        fullscreen: boolean;
    };
    createdAt: number;
    updatedAt: number;
}

/**
 * 실시간 데이터 포인트 인터페이스
 */
export interface DataPoint {
    timestamp: number;
    value: any;
    source: string;
    metadata?: any;
}

/**
 * 알림 규칙 인터페이스
 */
export interface AlertRule {
    id: string;
    name: string;
    condition: {
        metric: string;
        operator: 'gt' | 'lt' | 'gte' | 'lte' | 'eq' | 'ne';
        threshold: number;
        duration: number; // milliseconds
    };
    severity: 'low' | 'medium' | 'high' | 'critical';
    actions: Array<{
        type: 'notification' | 'webhook' | 'email' | 'log';
        config: any;
    }>;
    enabled: boolean;
}

/**
 * 알림 인터페이스
 */
export interface Alert {
    id: string;
    ruleId: string;
    timestamp: number;
    severity: 'low' | 'medium' | 'high' | 'critical';
    title: string;
    message: string;
    source: string;
    acknowledged: boolean;
    acknowledgedBy?: string;
    acknowledgedAt?: number;
    resolved: boolean;
    resolvedAt?: number;
    metadata?: any;
}

/**
 * 실시간 대시보드 클래스
 * 실시간 모니터링 및 시각화 대시보드를 제공합니다.
 */
export class RealTimeDashboard extends EventEmitter {
    private readonly logger: Logger;
    private readonly layouts: Map<string, DashboardLayout>;
    private readonly widgets: Map<string, DashboardWidget>;
    private readonly dataSources: Map<string, EventEmitter>;
    private readonly dataStreams: Map<string, DataPoint[]>; // 실시간 데이터 스트림
    private readonly alertRules: Map<string, AlertRule>;
    private readonly activeAlerts: Map<string, Alert>;
    private readonly subscribers: Map<string, Set<string>>; // widget -> data sources
    private readonly refreshIntervals: Map<string, NodeJS.Timeout>;
    private currentLayout: string | null;
    private isRunning: boolean;
    private readonly maxDataPoints: number;
    private readonly cleanupInterval: NodeJS.Timeout;

    constructor(maxDataPoints: number = 1000) {
        super();
        this.logger = new Logger('RealTimeDashboard');
        this.layouts = new Map();
        this.widgets = new Map();
        this.dataSources = new Map();
        this.dataStreams = new Map();
        this.alertRules = new Map();
        this.activeAlerts = new Map();
        this.subscribers = new Map();
        this.refreshIntervals = new Map();
        this.currentLayout = null;
        this.isRunning = false;
        this.maxDataPoints = maxDataPoints;

        // 주기적 정리 작업
        this.cleanupInterval = setInterval(() => {
            this.cleanupOldData();
        }, 60000); // 1분마다

        this.logger.info('RealTimeDashboard 초기화 완료');
    }

    /**
     * 대시보드 시작
     */
    public async start(): Promise<void> {
        if (this.isRunning) {
            this.logger.warn('대시보드가 이미 실행 중입니다');
            return;
        }

        this.isRunning = true;

        // 모든 위젯의 리프레시 시작
        for (const widget of this.widgets.values()) {
            if (widget.visible) {
                this.startWidgetRefresh(widget);
            }
        }

        // 알림 규칙 활성화
        for (const rule of this.alertRules.values()) {
            if (rule.enabled) {
                this.activateAlertRule(rule);
            }
        }

        this.logger.info('실시간 대시보드 시작');
        this.emit('dashboard_started');
    }

    /**
     * 대시보드 중지
     */
    public async stop(): Promise<void> {
        if (!this.isRunning) {
            this.logger.warn('대시보드가 실행 중이 아닙니다');
            return;
        }

        this.isRunning = false;

        // 모든 리프레시 중지
        for (const interval of this.refreshIntervals.values()) {
            clearInterval(interval);
        }
        this.refreshIntervals.clear();

        this.logger.info('실시간 대시보드 중지');
        this.emit('dashboard_stopped');
    }

    /**
     * 레이아웃 생성
     */
    public createLayout(layout: Omit<DashboardLayout, 'createdAt' | 'updatedAt'>): string {
        const now = Date.now();
        const fullLayout: DashboardLayout = {
            ...layout,
            createdAt: now,
            updatedAt: now
        };

        this.layouts.set(layout.id, fullLayout);

        // 레이아웃의 위젯들 등록
        for (const widget of layout.widgets) {
            this.widgets.set(widget.id, widget);
        }

        this.logger.info(`레이아웃 생성: ${layout.name} (${layout.id})`);
        this.emit('layout_created', { layout: fullLayout });

        return layout.id;
    }

    /**
     * 레이아웃 로드
     */
    public async loadLayout(layoutId: string): Promise<void> {
        const layout = this.layouts.get(layoutId);
        if (!layout) {
            throw new Error(`레이아웃을 찾을 수 없습니다: ${layoutId}`);
        }

        // 현재 레이아웃의 위젯들 중지
        if (this.currentLayout && this.isRunning) {
            const currentLayoutData = this.layouts.get(this.currentLayout);
            if (currentLayoutData) {
                for (const widget of currentLayoutData.widgets) {
                    this.stopWidgetRefresh(widget.id);
                }
            }
        }

        this.currentLayout = layoutId;

        // 새 레이아웃의 위젯들 시작
        if (this.isRunning) {
            for (const widget of layout.widgets) {
                if (widget.visible) {
                    this.startWidgetRefresh(widget);
                }
            }
        }

        this.logger.info(`레이아웃 로드: ${layout.name} (${layoutId})`);
        this.emit('layout_loaded', { layout });
    }

    /**
     * 위젯 추가
     */
    public addWidget(layoutId: string, widget: DashboardWidget): void {
        const layout = this.layouts.get(layoutId);
        if (!layout) {
            throw new Error(`레이아웃을 찾을 수 없습니다: ${layoutId}`);
        }

        layout.widgets.push(widget);
        layout.updatedAt = Date.now();
        this.widgets.set(widget.id, widget);

        // 현재 로드된 레이아웃이고 실행 중이면 위젯 시작
        if (this.currentLayout === layoutId && this.isRunning && widget.visible) {
            this.startWidgetRefresh(widget);
        }

        this.logger.info(`위젯 추가: ${widget.title} (${widget.id})`);
        this.emit('widget_added', { layoutId, widget });
    }

    /**
     * 위젯 제거
     */
    public removeWidget(layoutId: string, widgetId: string): void {
        const layout = this.layouts.get(layoutId);
        if (!layout) {
            throw new Error(`레이아웃을 찾을 수 없습니다: ${layoutId}`);
        }

        const widgetIndex = layout.widgets.findIndex(w => w.id === widgetId);
        if (widgetIndex === -1) {
            throw new Error(`위젯을 찾을 수 없습니다: ${widgetId}`);
        }

        layout.widgets.splice(widgetIndex, 1);
        layout.updatedAt = Date.now();
        this.widgets.delete(widgetId);

        // 위젯 리프레시 중지
        this.stopWidgetRefresh(widgetId);

        this.logger.info(`위젯 제거: ${widgetId}`);
        this.emit('widget_removed', { layoutId, widgetId });
    }

    /**
     * 데이터 소스 등록
     */
    public registerDataSource(name: string, source: EventEmitter): void {
        this.dataSources.set(name, source);
        this.dataStreams.set(name, []);

        // 데이터 이벤트 리스너 등록
        source.on('data', (data: DataPoint) => {
            this.handleDataUpdate(name, data);
        });

        this.logger.info(`데이터 소스 등록: ${name}`);
        this.emit('data_source_registered', { name });
    }

    /**
     * 데이터 업데이트 처리
     */
    private handleDataUpdate(sourceName: string, data: DataPoint): void {
        const stream = this.dataStreams.get(sourceName);
        if (!stream) return;

        // 데이터 포인트 추가
        stream.push(data);

        // 최대 데이터 포인트 제한
        if (stream.length > this.maxDataPoints) {
            stream.shift();
        }

        // 해당 데이터 소스를 구독하는 위젯들에게 알림
        this.notifySubscribers(sourceName, data);

        // 알림 규칙 체크
        this.checkAlertRules(sourceName, data);

        this.emit('data_updated', { sourceName, data });
    }

    /**
     * 구독자들에게 알림
     */
    private notifySubscribers(sourceName: string, data: DataPoint): void {
        // 해당 데이터 소스를 사용하는 위젯들 찾기
        for (const [widgetId, widget] of this.widgets.entries()) {
            if (widget.dataSource === sourceName) {
                this.emit('widget_data_updated', { widgetId, widget, data });
            }
        }
    }

    /**
     * 위젯 리프레시 시작
     */
    private startWidgetRefresh(widget: DashboardWidget): void {
        if (this.refreshIntervals.has(widget.id)) {
            this.stopWidgetRefresh(widget.id);
        }

        const interval = setInterval(() => {
            this.refreshWidget(widget);
        }, widget.refreshRate);

        this.refreshIntervals.set(widget.id, interval);

        // 즉시 첫 번째 리프레시 실행
        this.refreshWidget(widget);
    }

    /**
     * 위젯 리프레시 중지
     */
    private stopWidgetRefresh(widgetId: string): void {
        const interval = this.refreshIntervals.get(widgetId);
        if (interval) {
            clearInterval(interval);
            this.refreshIntervals.delete(widgetId);
        }
    }

    /**
     * 위젯 리프레시 실행
     */
    private refreshWidget(widget: DashboardWidget): void {
        const dataStream = this.dataStreams.get(widget.dataSource);
        if (!dataStream) {
            this.logger.warn(`데이터 소스를 찾을 수 없습니다: ${widget.dataSource}`);
            return;
        }

        // 위젯 타입에 따른 데이터 처리
        const processedData = this.processWidgetData(widget, dataStream);
        
        this.emit('widget_refreshed', {
            widgetId: widget.id,
            widget,
            data: processedData,
            timestamp: Date.now()
        });
    }

    /**
     * 위젯 데이터 처리
     */
    private processWidgetData(widget: DashboardWidget, dataStream: DataPoint[]): any {
        switch (widget.type) {
            case 'chart':
                return this.processChartData(widget, dataStream);
            case 'metric':
                return this.processMetricData(widget, dataStream);
            case 'status':
                return this.processStatusData(widget, dataStream);
            case 'gauge':
                return this.processGaugeData(widget, dataStream);
            case 'table':
                return this.processTableData(widget, dataStream);
            default:
                return dataStream;
        }
    }

    /**
     * 차트 데이터 처리
     */
    private processChartData(widget: DashboardWidget, dataStream: DataPoint[]): any {
        const config = widget.config || {};
        const limit = config.limit || 100;
        
        return {
            type: 'chart',
            data: dataStream.slice(-limit).map(point => ({
                x: point.timestamp,
                y: point.value
            })),
            config
        };
    }

    /**
     * 메트릭 데이터 처리
     */
    private processMetricData(widget: DashboardWidget, dataStream: DataPoint[]): any {
        if (dataStream.length === 0) {
            return { type: 'metric', value: null, change: 0 };
        }

        const latest = dataStream[dataStream.length - 1];
        if (!latest) {
            return { type: 'metric', value: null, change: 0 };
        }
        
        const previous = dataStream.length > 1 ? dataStream[dataStream.length - 2] : null;
        
        const change = previous ? 
            ((Number(latest.value) - Number(previous.value)) / Number(previous.value)) * 100 : 0;

        return {
            type: 'metric',
            value: latest.value,
            change,
            timestamp: latest.timestamp
        };
    }

    /**
     * 상태 데이터 처리
     */
    private processStatusData(_widget: DashboardWidget, dataStream: DataPoint[]): any {
        if (dataStream.length === 0) {
            return { type: 'status', status: 'unknown' };
        }

        const latest = dataStream[dataStream.length - 1];
        if (!latest) {
            return { type: 'status', status: 'unknown' };
        }
        
        return {
            type: 'status',
            status: latest.value,
            timestamp: latest.timestamp
        };
    }

    /**
     * 게이지 데이터 처리
     */
    private processGaugeData(widget: DashboardWidget, dataStream: DataPoint[]): any {
        if (dataStream.length === 0) {
            return { type: 'gauge', value: 0, min: 0, max: 100 };
        }

        const latest = dataStream[dataStream.length - 1];
        if (!latest) {
            return { type: 'gauge', value: 0, min: 0, max: 100 };
        }
        
        const config = widget.config || {};
        
        return {
            type: 'gauge',
            value: Number(latest.value),
            min: config.min || 0,
            max: config.max || 100,
            threshold: config.threshold,
            timestamp: latest.timestamp
        };
    }

    /**
     * 테이블 데이터 처리
     */
    private processTableData(_widget: DashboardWidget, dataStream: DataPoint[]): any {
        const config = _widget.config || {};
        const limit = config.limit || 50;
        
        return {
            type: 'table',
            rows: dataStream.slice(-limit).map(point => ({
                timestamp: new Date(point.timestamp).toISOString(),
                value: point.value,
                source: point.source,
                ...point.metadata
            }))
        };
    }

    /**
     * 알림 규칙 추가
     */
    public addAlertRule(rule: AlertRule): void {
        this.alertRules.set(rule.id, rule);
        
        if (rule.enabled && this.isRunning) {
            this.activateAlertRule(rule);
        }

        this.logger.info(`알림 규칙 추가: ${rule.name} (${rule.id})`);
        this.emit('alert_rule_added', { rule });
    }

    /**
     * 알림 규칙 활성화
     */
    private activateAlertRule(_rule: AlertRule): void {
        // 실제 구현에서는 메트릭 모니터링 및 조건 검사 로직 구현
        // 여기서는 간단한 구현만 제공
    }

    /**
     * 알림 규칙 체크
     */
    private checkAlertRules(sourceName: string, data: DataPoint): void {
        for (const rule of this.alertRules.values()) {
            if (!rule.enabled) continue;
            
            if (rule.condition.metric === sourceName) {
                const shouldAlert = this.evaluateAlertCondition(rule.condition, data);
                if (shouldAlert) {
                    this.triggerAlert(rule, data);
                }
            }
        }
    }

    /**
     * 알림 조건 평가
     */
    private evaluateAlertCondition(condition: AlertRule['condition'], data: DataPoint): boolean {
        const value = Number(data.value);
        const threshold = condition.threshold;

        switch (condition.operator) {
            case 'gt': return value > threshold;
            case 'gte': return value >= threshold;
            case 'lt': return value < threshold;
            case 'lte': return value <= threshold;
            case 'eq': return value === threshold;
            case 'ne': return value !== threshold;
            default: return false;
        }
    }

    /**
     * 알림 트리거
     */
    private triggerAlert(rule: AlertRule, data: DataPoint): void {
        const alertId = this.generateAlertId();
        const alert: Alert = {
            id: alertId,
            ruleId: rule.id,
            timestamp: data.timestamp,
            severity: rule.severity,
            title: rule.name,
            message: `${rule.condition.metric} 값이 임계값을 ${rule.condition.operator} ${rule.condition.threshold}`,
            source: data.source,
            acknowledged: false,
            resolved: false
        };

        this.activeAlerts.set(alertId, alert);

        // 알림 액션 실행
        for (const action of rule.actions) {
            this.executeAlertAction(action, alert);
        }

        this.logger.warn(`알림 발생: ${alert.title} (${alertId})`);
        this.emit('alert_triggered', { alert, data });
    }

    /**
     * 알림 액션 실행
     */
    private executeAlertAction(_action: AlertRule['actions'][0], _alert: Alert): void {
        // 실제 구현에서는 각 액션 타입에 따른 처리 구현
        // (notification, webhook, email, log 등)
    }

    /**
     * 알림 승인
     */
    public acknowledgeAlert(alertId: string, acknowledgedBy: string): void {
        const alert = this.activeAlerts.get(alertId);
        if (!alert) {
            throw new Error(`알림을 찾을 수 없습니다: ${alertId}`);
        }

        alert.acknowledged = true;
        alert.acknowledgedBy = acknowledgedBy;
        alert.acknowledgedAt = Date.now();

        this.logger.info(`알림 승인: ${alertId} by ${acknowledgedBy}`);
        this.emit('alert_acknowledged', { alert });
    }

    /**
     * 알림 해결
     */
    public resolveAlert(alertId: string): void {
        const alert = this.activeAlerts.get(alertId);
        if (!alert) {
            throw new Error(`알림을 찾을 수 없습니다: ${alertId}`);
        }

        alert.resolved = true;
        alert.resolvedAt = Date.now();
        this.activeAlerts.delete(alertId);

        this.logger.info(`알림 해결: ${alertId}`);
        this.emit('alert_resolved', { alert });
    }

    /**
     * 오래된 데이터 정리
     */
    private cleanupOldData(): void {
        const cutoffTime = Date.now() - (24 * 60 * 60 * 1000); // 24시간 전

        for (const [sourceName, stream] of this.dataStreams.entries()) {
            const originalLength = stream.length;
            const filtered = stream.filter(point => point.timestamp > cutoffTime);
            
            if (filtered.length !== originalLength) {
                this.dataStreams.set(sourceName, filtered);
                this.logger.debug(`데이터 정리: ${sourceName} (${originalLength} -> ${filtered.length})`);
            }
        }
    }

    /**
     * 알림 ID 생성
     */
    private generateAlertId(): string {
        return `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 현재 상태 반환
     */
    public getStatus(): any {
        return {
            running: this.isRunning,
            currentLayout: this.currentLayout,
            layoutsCount: this.layouts.size,
            widgetsCount: this.widgets.size,
            dataSourcesCount: this.dataSources.size,
            activeAlertsCount: this.activeAlerts.size,
            alertRulesCount: this.alertRules.size
        };
    }

    /**
     * 레이아웃 목록 조회
     */
    public getLayouts(): DashboardLayout[] {
        return Array.from(this.layouts.values());
    }

    /**
     * 활성 알림 조회
     */
    public getActiveAlerts(): Alert[] {
        return Array.from(this.activeAlerts.values());
    }

    /**
     * 데이터 스트림 조회
     */
    public getDataStream(sourceName: string, limit?: number): DataPoint[] {
        const stream = this.dataStreams.get(sourceName);
        if (!stream) return [];
        
        return limit ? stream.slice(-limit) : stream;
    }

    /**
     * 정리 작업
     */
    public async cleanup(): Promise<void> {
        await this.stop();
        
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
        }

        this.layouts.clear();
        this.widgets.clear();
        this.dataSources.clear();
        this.dataStreams.clear();
        this.alertRules.clear();
        this.activeAlerts.clear();
        this.subscribers.clear();

        this.logger.info('RealTimeDashboard 정리 완료');
        this.emit('cleanup');
    }
}