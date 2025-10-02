/**
 * Monitoring.ts
 * 종합 시스템 모니터링 시스템
 * 실시간 모니터링, 알림, 대시보드, SLA/SLO 추적
 */

export type MonitorType = 
    | 'system'
    | 'application'
    | 'database'
    | 'network'
    | 'security'
    | 'business'
    | 'custom';

export type AlertSeverity = 'info' | 'warning' | 'error' | 'critical';
export type AlertStatus = 'open' | 'acknowledged' | 'resolved' | 'suppressed';
export type MonitorStatus = 'healthy' | 'degraded' | 'unhealthy' | 'unknown';

export interface MonitoringTarget {
    /** 타겟 정보 */
    id: string;
    name: string;
    type: MonitorType;
    description?: string;
    
    /** 모니터링 설정 */
    endpoint?: string;
    checkInterval: number; // 밀리초
    timeout: number;
    retryCount: number;
    
    /** 임계값 설정 */
    thresholds: {
        warning: { [metric: string]: number };
        critical: { [metric: string]: number };
    };
    
    /** 태그 및 메타데이터 */
    tags: string[];
    labels: { [key: string]: string };
    environment: 'dev' | 'test' | 'staging' | 'prod';
    
    /** 상태 */
    enabled: boolean;
    lastCheck?: number;
    status: MonitorStatus;
}

export interface MonitoringCheck {
    /** 체크 정보 */
    id: string;
    targetId: string;
    timestamp: number;
    duration: number;
    
    /** 체크 결과 */
    status: MonitorStatus;
    metrics: { [key: string]: number };
    
    /** 상세 정보 */
    details: {
        message?: string;
        data?: any;
        error?: string;
        stackTrace?: string;
    };
    
    /** 컨텍스트 */
    context: {
        checkType: string;
        version: string;
        environment: string;
        region?: string;
    };
}

export interface Alert {
    /** 알림 정보 */
    id: string;
    targetId: string;
    type: string;
    severity: AlertSeverity;
    
    /** 알림 상태 */
    status: AlertStatus;
    createdAt: number;
    updatedAt: number;
    resolvedAt?: number;
    
    /** 알림 내용 */
    title: string;
    description: string;
    
    /** 조건 */
    conditions: Array<{
        metric: string;
        operator: 'gt' | 'lt' | 'eq' | 'gte' | 'lte' | 'ne';
        threshold: number;
        actualValue: number;
    }>;
    
    /** 알림 설정 */
    configuration: {
        suppressDuration?: number;
        escalationRules?: Array<{
            duration: number;
            severity: AlertSeverity;
            notificationChannels: string[];
        }>;
        autoResolve: boolean;
        notificationChannels: string[];
    };
    
    /** 처리 정보 */
    acknowledgedBy?: string;
    acknowledgedAt?: number;
    resolvedBy?: string;
    notes: Array<{
        timestamp: number;
        author: string;
        content: string;
        type: 'comment' | 'resolution' | 'escalation';
    }>;
    
    /** 메타데이터 */
    tags: string[];
    correlationId?: string;
    runbookUrl?: string;
}

export interface SLO {
    /** SLO 정보 */
    id: string;
    name: string;
    description: string;
    
    /** 목표 설정 */
    target: number; // 0-100 퍼센트
    timeWindow: number; // 밀리초
    
    /** 메트릭 정의 */
    errorBudget: {
        total: number;
        consumed: number;
        remaining: number;
        burnRate: number;
    };
    
    /** SLI (Service Level Indicator) */
    sli: {
        type: 'availability' | 'latency' | 'throughput' | 'error_rate';
        query: string;
        goodEvents: number;
        totalEvents: number;
        currentValue: number;
    };
    
    /** 알림 규칙 */
    alertRules: Array<{
        name: string;
        condition: string;
        severity: AlertSeverity;
        burnRateThreshold: number;
        lookbackWindow: number;
    }>;
    
    /** 상태 */
    status: 'healthy' | 'at_risk' | 'breached';
    lastEvaluation: number;
    
    /** 메타데이터 */
    owner: string;
    tags: string[];
    environment: string;
}

export interface Dashboard {
    /** 대시보드 정보 */
    id: string;
    name: string;
    description?: string;
    
    /** 레이아웃 설정 */
    layout: {
        columns: number;
        rows: number;
    };
    
    /** 위젯 */
    widgets: Array<{
        id: string;
        type: 'metric' | 'chart' | 'table' | 'alert_list' | 'status_map' | 'slo_summary';
        title: string;
        position: { x: number; y: number; width: number; height: number };
        
        /** 위젯 설정 */
        config: {
            metrics?: string[];
            timeRange?: number;
            refreshInterval?: number;
            chartType?: 'line' | 'bar' | 'pie' | 'gauge' | 'heatmap';
            thresholds?: Array<{ value: number; color: string; }>;
            displayOptions?: { [key: string]: any };
        };
        
        /** 데이터 소스 */
        dataSource: {
            type: 'metrics' | 'logs' | 'traces' | 'alerts';
            query: string;
            filters?: { [key: string]: any };
        };
    }>;
    
    /** 권한 설정 */
    permissions: {
        viewers: string[];
        editors: string[];
        owners: string[];
        public: boolean;
    };
    
    /** 메타데이터 */
    createdAt: number;
    updatedAt: number;
    createdBy: string;
    tags: string[];
    folder?: string;
}

export interface NotificationChannel {
    /** 채널 정보 */
    id: string;
    name: string;
    type: 'email' | 'slack' | 'webhook' | 'sms' | 'pagerduty' | 'teams' | 'discord';
    enabled: boolean;
    
    /** 채널 설정 */
    config: {
        // 이메일
        recipients?: string[];
        subject?: string;
        template?: string;
        
        // Slack/Teams/Discord
        webhookUrl?: string;
        channel?: string;
        username?: string;
        iconUrl?: string;
        
        // SMS
        phoneNumbers?: string[];
        
        // Webhook
        url?: string;
        method?: 'GET' | 'POST' | 'PUT';
        headers?: { [key: string]: string };
        payload?: any;
        
        // PagerDuty
        integrationKey?: string;
        severity?: string;
    };
    
    /** 알림 규칙 */
    rules: Array<{
        severity: AlertSeverity[];
        tags: string[];
        environments: string[];
        quietHours?: {
            enabled: boolean;
            start: string; // HH:MM
            end: string; // HH:MM
            timezone: string;
        };
    }>;
    
    /** 통계 */
    stats: {
        totalSent: number;
        successRate: number;
        lastSuccess: number;
        lastFailure?: number;
        failureReason?: string;
    };
    
    /** 메타데이터 */
    createdAt: number;
    updatedAt: number;
    createdBy: string;
}

export class MonitoringSystem {
    private targets = new Map<string, MonitoringTarget>();
    private checks = new Map<string, MonitoringCheck[]>();
    private alerts = new Map<string, Alert>();
    private slos = new Map<string, SLO>();
    private dashboards = new Map<string, Dashboard>();
    private notificationChannels = new Map<string, NotificationChannel>();
    
    private checkTimers = new Map<string, NodeJS.Timeout>();
    private alertEvaluationTimer?: NodeJS.Timeout;
    private sloEvaluationTimer?: NodeJS.Timeout;
    
    private eventListeners: { [event: string]: Function[] } = {};
    
    constructor(
        private config: {
            defaultCheckInterval: number;
            defaultTimeout: number;
            maxChecksHistory: number;
            alertEvaluationInterval: number;
            sloEvaluationInterval: number;
            enableAutoRemediation: boolean;
            notificationRateLimit: number;
            logLevel: 'debug' | 'info' | 'warn' | 'error';
        }
    ) {
        this.startBackgroundTasks();
    }

    /**
     * 모니터링 타겟 관리
     */
    async addTarget(target: Omit<MonitoringTarget, 'id' | 'lastCheck' | 'status'>): Promise<string> {
        const targetId = this.generateTargetId();
        
        const monitoringTarget: MonitoringTarget = {
            id: targetId,
            lastCheck: undefined,
            status: 'unknown',
            ...target
        };
        
        this.targets.set(targetId, monitoringTarget);
        this.checks.set(targetId, []);
        
        if (target.enabled) {
            await this.startMonitoring(targetId);
        }
        
        this.emit('target_added', { targetId, target: monitoringTarget });
        
        this.log('info', `모니터링 타겟 추가됨: ${target.name} (${targetId})`);
        
        return targetId;
    }

    async updateTarget(targetId: string, updates: Partial<MonitoringTarget>): Promise<boolean> {
        const target = this.targets.get(targetId);
        if (!target) {
            return false;
        }
        
        const wasEnabled = target.enabled;
        const updatedTarget = { ...target, ...updates };
        
        this.targets.set(targetId, updatedTarget);
        
        // 모니터링 활성화/비활성화 처리
        if (wasEnabled && !updatedTarget.enabled) {
            await this.stopMonitoring(targetId);
        } else if (!wasEnabled && updatedTarget.enabled) {
            await this.startMonitoring(targetId);
        } else if (updatedTarget.enabled) {
            // 설정 변경으로 모니터링 재시작
            await this.stopMonitoring(targetId);
            await this.startMonitoring(targetId);
        }
        
        this.emit('target_updated', { targetId, target: updatedTarget });
        
        this.log('info', `모니터링 타겟 업데이트됨: ${target.name}`);
        
        return true;
    }

    async removeTarget(targetId: string): Promise<boolean> {
        const target = this.targets.get(targetId);
        if (!target) {
            return false;
        }
        
        await this.stopMonitoring(targetId);
        
        this.targets.delete(targetId);
        this.checks.delete(targetId);
        
        // 관련 알림 해결 처리
        const relatedAlerts = Array.from(this.alerts.values()).filter(alert => alert.targetId === targetId);
        for (const alert of relatedAlerts) {
            await this.resolveAlert(alert.id, 'system', 'Target removed');
        }
        
        this.emit('target_removed', { targetId, target });
        
        this.log('info', `모니터링 타겟 제거됨: ${target.name}`);
        
        return true;
    }

    /**
     * 모니터링 실행
     */
    private async startMonitoring(targetId: string): Promise<void> {
        const target = this.targets.get(targetId);
        if (!target || !target.enabled) {
            return;
        }
        
        // 기존 타이머 정리
        const existingTimer = this.checkTimers.get(targetId);
        if (existingTimer) {
            clearInterval(existingTimer);
        }
        
        // 즉시 체크 실행
        await this.performCheck(targetId);
        
        // 주기적 체크 시작
        const timer = setInterval(async () => {
            await this.performCheck(targetId);
        }, target.checkInterval);
        
        this.checkTimers.set(targetId, timer);
        
        this.log('debug', `모니터링 시작: ${target.name} (간격: ${target.checkInterval}ms)`);
    }

    private async stopMonitoring(targetId: string): Promise<void> {
        const timer = this.checkTimers.get(targetId);
        if (timer) {
            clearInterval(timer);
            this.checkTimers.delete(targetId);
        }
        
        const target = this.targets.get(targetId);
        if (target) {
            this.log('debug', `모니터링 중지: ${target.name}`);
        }
    }

    private async performCheck(targetId: string): Promise<void> {
        const target = this.targets.get(targetId);
        if (!target) {
            return;
        }
        
        const startTime = Date.now();
        let check: MonitoringCheck;
        
        try {
            // 실제 체크 수행
            const checkResult = await this.executeCheck(target);
            
            check = {
                id: this.generateCheckId(),
                targetId,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status: checkResult.status,
                metrics: checkResult.metrics,
                details: checkResult.details,
                context: {
                    checkType: target.type,
                    version: '1.0.0',
                    environment: target.environment
                }
            };
            
        } catch (error) {
            check = {
                id: this.generateCheckId(),
                targetId,
                timestamp: startTime,
                duration: Date.now() - startTime,
                status: 'unhealthy',
                metrics: {},
                details: {
                    error: (error as Error).message,
                    stackTrace: (error as Error).stack
                },
                context: {
                    checkType: target.type,
                    version: '1.0.0',
                    environment: target.environment
                }
            };
        }
        
        // 체크 결과 저장
        await this.storeCheckResult(check);
        
        // 타겟 상태 업데이트
        target.lastCheck = check.timestamp;
        target.status = check.status;
        
        // 알림 평가
        await this.evaluateAlerts(targetId, check);
        
        this.emit('check_completed', { targetId, check });
    }

    private async executeCheck(target: MonitoringTarget): Promise<{
        status: MonitorStatus;
        metrics: { [key: string]: number };
        details: any;
    }> {
        const startTime = Date.now();
        
        switch (target.type) {
            case 'system':
                return await this.executeSystemCheck(target);
            case 'application':
                return await this.executeApplicationCheck(target);
            case 'database':
                return await this.executeDatabaseCheck(target);
            case 'network':
                return await this.executeNetworkCheck(target);
            case 'custom':
                return await this.executeCustomCheck(target);
            default:
                return {
                    status: 'unknown',
                    metrics: { response_time: Date.now() - startTime },
                    details: { message: `Unsupported check type: ${target.type}` }
                };
        }
    }

    private async executeSystemCheck(target: MonitoringTarget): Promise<{
        status: MonitorStatus;
        metrics: { [key: string]: number };
        details: any;
    }> {
        // 시스템 리소스 체크 (CPU, 메모리, 디스크)
        const metrics = {
            cpu_usage: Math.random() * 100,
            memory_usage: Math.random() * 100,
            disk_usage: Math.random() * 100,
            load_average: Math.random() * 4
        };
        
        let status: MonitorStatus = 'healthy';
        
        // 임계값 체크
        for (const [metric, value] of Object.entries(metrics)) {
            if (target.thresholds.critical[metric] && value > target.thresholds.critical[metric]) {
                status = 'unhealthy';
                break;
            } else if (target.thresholds.warning[metric] && value > target.thresholds.warning[metric]) {
                status = 'degraded';
            }
        }
        
        return {
            status,
            metrics,
            details: {
                message: `System check completed`,
                hostname: 'localhost',
                uptime: Math.random() * 86400
            }
        };
    }

    private async executeApplicationCheck(target: MonitoringTarget): Promise<{
        status: MonitorStatus;
        metrics: { [key: string]: number };
        details: any;
    }> {
        const startTime = Date.now();
        
        try {
            // HTTP 엔드포인트 체크 (실제 구현에서는 실제 요청)
            const responseTime = Math.random() * 1000;
            const statusCode = 200; // 스텁
            
            const metrics = {
                response_time: responseTime,
                status_code: statusCode,
                throughput: Math.random() * 1000,
                error_rate: Math.random() * 5
            };
            
            let status: MonitorStatus = 'healthy';
            
            if (statusCode >= 500) {
                status = 'unhealthy';
            } else if (statusCode >= 400 || responseTime > target.timeout) {
                status = 'degraded';
            }
            
            return {
                status,
                metrics,
                details: {
                    message: `Application check completed`,
                    endpoint: target.endpoint,
                    method: 'GET'
                }
            };
            
        } catch (error) {
            return {
                status: 'unhealthy',
                metrics: { response_time: Date.now() - startTime },
                details: {
                    error: (error as Error).message,
                    endpoint: target.endpoint
                }
            };
        }
    }

    private async executeDatabaseCheck(target: MonitoringTarget): Promise<{
        status: MonitorStatus;
        metrics: { [key: string]: number };
        details: any;
    }> {
        // 데이터베이스 연결 및 쿼리 체크
        const metrics = {
            connection_time: Math.random() * 100,
            query_time: Math.random() * 500,
            active_connections: Math.floor(Math.random() * 100),
            slow_queries: Math.floor(Math.random() * 10)
        };
        
        let status: MonitorStatus = 'healthy';
        
        // 연결 시간이 너무 긴 경우
        if (metrics.connection_time > 5000) {
            status = 'unhealthy';
        } else if (metrics.connection_time > 1000 || metrics.slow_queries > 5) {
            status = 'degraded';
        }
        
        return {
            status,
            metrics,
            details: {
                message: `Database check completed`,
                database_type: 'postgresql',
                version: '13.0'
            }
        };
    }

    private async executeNetworkCheck(target: MonitoringTarget): Promise<{
        status: MonitorStatus;
        metrics: { [key: string]: number };
        details: any;
    }> {
        // 네트워크 연결 체크 (핑, 포트 체크)
        const metrics = {
            ping_time: Math.random() * 100,
            packet_loss: Math.random() * 5,
            bandwidth: Math.random() * 1000,
            jitter: Math.random() * 10
        };
        
        let status: MonitorStatus = 'healthy';
        
        if (metrics.packet_loss > 5 || metrics.ping_time > 1000) {
            status = 'unhealthy';
        } else if (metrics.packet_loss > 1 || metrics.ping_time > 100) {
            status = 'degraded';
        }
        
        return {
            status,
            metrics,
            details: {
                message: `Network check completed`,
                target_host: target.endpoint || 'localhost',
                protocol: 'tcp'
            }
        };
    }

    private async executeCustomCheck(target: MonitoringTarget): Promise<{
        status: MonitorStatus;
        metrics: { [key: string]: number };
        details: any;
    }> {
        // 커스텀 체크 로직 (실제 구현에서는 플러그인 시스템)
        return {
            status: 'healthy',
            metrics: { custom_metric: Math.random() * 100 },
            details: { message: 'Custom check completed' }
        };
    }

    private async storeCheckResult(check: MonitoringCheck): Promise<void> {
        const targetChecks = this.checks.get(check.targetId) || [];
        targetChecks.push(check);
        
        // 히스토리 제한
        if (targetChecks.length > this.config.maxChecksHistory) {
            targetChecks.splice(0, targetChecks.length - this.config.maxChecksHistory);
        }
        
        this.checks.set(check.targetId, targetChecks);
    }

    /**
     * 알림 시스템
     */
    private async evaluateAlerts(targetId: string, check: MonitoringCheck): Promise<void> {
        const target = this.targets.get(targetId);
        if (!target) {
            return;
        }
        
        // 기존 알림 확인
        const existingAlerts = Array.from(this.alerts.values()).filter(
            alert => alert.targetId === targetId && alert.status === 'open'
        );
        
        // 새로운 알림 평가
        for (const [metric, value] of Object.entries(check.metrics)) {
            await this.evaluateMetricAlert(target, metric, value, check);
        }
        
        // 상태 기반 알림
        if (check.status !== 'healthy') {
            await this.evaluateStatusAlert(target, check);
        } else {
            // 건강한 상태로 복구된 경우 기존 알림 자동 해결
            for (const alert of existingAlerts) {
                if (alert.configuration.autoResolve) {
                    await this.resolveAlert(alert.id, 'system', 'Auto-resolved: target healthy');
                }
            }
        }
    }

    private async evaluateMetricAlert(target: MonitoringTarget, metric: string, value: number, check: MonitoringCheck): Promise<void> {
        const criticalThreshold = target.thresholds.critical[metric];
        const warningThreshold = target.thresholds.warning[metric];
        
        let severity: AlertSeverity | null = null;
        let threshold = 0;
        
        if (criticalThreshold && value > criticalThreshold) {
            severity = 'critical';
            threshold = criticalThreshold;
        } else if (warningThreshold && value > warningThreshold) {
            severity = 'warning';
            threshold = warningThreshold;
        }
        
        if (severity) {
            await this.createAlert({
                targetId: target.id,
                type: `metric_threshold`,
                severity,
                title: `${metric} 임계값 초과`,
                description: `${target.name}의 ${metric}이 임계값(${threshold})을 초과했습니다. 현재 값: ${value.toFixed(2)}`,
                conditions: [{
                    metric,
                    operator: 'gt',
                    threshold,
                    actualValue: value
                }],
                configuration: {
                    autoResolve: true,
                    notificationChannels: this.getNotificationChannels(severity, target.tags)
                },
                tags: [...target.tags, `metric:${metric}`, `severity:${severity}`]
            });
        }
    }

    private async evaluateStatusAlert(target: MonitoringTarget, check: MonitoringCheck): Promise<void> {
        if (check.status === 'unhealthy') {
            await this.createAlert({
                targetId: target.id,
                type: 'status_unhealthy',
                severity: 'error',
                title: `${target.name} 상태 불량`,
                description: `타겟이 비정상 상태입니다: ${check.details.message || check.details.error || 'Unknown error'}`,
                conditions: [],
                configuration: {
                    autoResolve: true,
                    notificationChannels: this.getNotificationChannels('error', target.tags)
                },
                tags: [...target.tags, 'status:unhealthy']
            });
        } else if (check.status === 'degraded') {
            await this.createAlert({
                targetId: target.id,
                type: 'status_degraded',
                severity: 'warning',
                title: `${target.name} 성능 저하`,
                description: `타겟 성능이 저하되었습니다: ${check.details.message || 'Performance degraded'}`,
                conditions: [],
                configuration: {
                    autoResolve: true,
                    notificationChannels: this.getNotificationChannels('warning', target.tags)
                },
                tags: [...target.tags, 'status:degraded']
            });
        }
    }

    async createAlert(alertData: Omit<Alert, 'id' | 'status' | 'createdAt' | 'updatedAt' | 'notes'>): Promise<string> {
        // 중복 알림 확인
        const existingAlert = Array.from(this.alerts.values()).find(alert =>
            alert.targetId === alertData.targetId &&
            alert.type === alertData.type &&
            alert.status === 'open'
        );
        
        if (existingAlert) {
            // 기존 알림 업데이트
            existingAlert.updatedAt = Date.now();
            existingAlert.conditions = alertData.conditions;
            
            this.log('debug', `기존 알림 업데이트: ${existingAlert.title}`);
            return existingAlert.id;
        }
        
        const alertId = this.generateAlertId();
        const alert: Alert = {
            id: alertId,
            status: 'open',
            createdAt: Date.now(),
            updatedAt: Date.now(),
            notes: [],
            ...alertData
        };
        
        this.alerts.set(alertId, alert);
        
        // 알림 전송
        await this.sendNotification(alert);
        
        this.emit('alert_created', { alertId, alert });
        
        this.log('info', `알림 생성: ${alert.title} (${alertId})`);
        
        return alertId;
    }

    async acknowledgeAlert(alertId: string, acknowledgedBy: string, note?: string): Promise<boolean> {
        const alert = this.alerts.get(alertId);
        if (!alert || alert.status !== 'open') {
            return false;
        }
        
        alert.status = 'acknowledged';
        alert.acknowledgedBy = acknowledgedBy;
        alert.acknowledgedAt = Date.now();
        alert.updatedAt = Date.now();
        
        if (note) {
            alert.notes.push({
                timestamp: Date.now(),
                author: acknowledgedBy,
                content: note,
                type: 'comment'
            });
        }
        
        this.emit('alert_acknowledged', { alertId, alert });
        
        this.log('info', `알림 확인됨: ${alert.title} by ${acknowledgedBy}`);
        
        return true;
    }

    async resolveAlert(alertId: string, resolvedBy: string, resolution: string): Promise<boolean> {
        const alert = this.alerts.get(alertId);
        if (!alert) {
            return false;
        }
        
        alert.status = 'resolved';
        alert.resolvedBy = resolvedBy;
        alert.resolvedAt = Date.now();
        alert.updatedAt = Date.now();
        
        alert.notes.push({
            timestamp: Date.now(),
            author: resolvedBy,
            content: resolution,
            type: 'resolution'
        });
        
        this.emit('alert_resolved', { alertId, alert });
        
        this.log('info', `알림 해결됨: ${alert.title} by ${resolvedBy}`);
        
        return true;
    }

    /**
     * SLO 관리
     */
    async createSLO(slo: Omit<SLO, 'id' | 'status' | 'lastEvaluation'>): Promise<string> {
        const sloId = this.generateSLOId();
        
        const sloObject: SLO = {
            id: sloId,
            status: 'healthy',
            lastEvaluation: Date.now(),
            ...slo
        };
        
        this.slos.set(sloId, sloObject);
        
        this.emit('slo_created', { sloId, slo: sloObject });
        
        this.log('info', `SLO 생성됨: ${slo.name} (${sloId})`);
        
        return sloId;
    }

    private async evaluateSLOs(): Promise<void> {
        const now = Date.now();
        
        for (const slo of this.slos.values()) {
            try {
                await this.evaluateSLO(slo);
                slo.lastEvaluation = now;
                
            } catch (error) {
                this.log('error', `SLO 평가 오류: ${slo.name} - ${(error as Error).message}`);
            }
        }
    }

    private async evaluateSLO(slo: SLO): Promise<void> {
        // SLI 값 계산 (실제 구현에서는 메트릭 쿼리)
        const currentSLI = this.calculateSLI(slo);
        slo.sli.currentValue = currentSLI;
        
        // 에러 버짓 계산
        const errorBudget = this.calculateErrorBudget(slo, currentSLI);
        slo.errorBudget = errorBudget;
        
        // 상태 결정
        if (currentSLI < slo.target) {
            if (errorBudget.remaining <= 0) {
                slo.status = 'breached';
            } else if (errorBudget.burnRate > 10) {
                slo.status = 'at_risk';
            } else {
                slo.status = 'healthy';
            }
        } else {
            slo.status = 'healthy';
        }
        
        // 알림 규칙 평가
        for (const rule of slo.alertRules) {
            await this.evaluateSLOAlertRule(slo, rule);
        }
    }

    private calculateSLI(slo: SLO): number {
        // 실제 구현에서는 메트릭 데이터를 쿼리하여 SLI 계산
        switch (slo.sli.type) {
            case 'availability':
                return Math.random() * 100; // 99.9%
            case 'latency':
                return Math.random() * 100; // P99 < 100ms
            case 'throughput':
                return Math.random() * 100; // > 1000 RPS
            case 'error_rate':
                return Math.random() * 5; // < 1%
            default:
                return 0;
        }
    }

    private calculateErrorBudget(slo: SLO, currentSLI: number): SLO['errorBudget'] {
        const total = 1000; // 예시 값
        const target = slo.target / 100;
        const actual = currentSLI / 100;
        
        const consumed = Math.max(0, (target - actual) * total);
        const remaining = total - consumed;
        const burnRate = consumed / (total * 0.1); // 10% 기준
        
        return {
            total,
            consumed,
            remaining,
            burnRate
        };
    }

    private async evaluateSLOAlertRule(slo: SLO, rule: SLO['alertRules'][0]): Promise<void> {
        if (slo.errorBudget.burnRate > rule.burnRateThreshold) {
            await this.createAlert({
                targetId: slo.id,
                type: 'slo_burn_rate',
                severity: rule.severity,
                title: `SLO 에러 버짓 소모율 초과: ${slo.name}`,
                description: `${slo.name}의 에러 버짓 소모율이 임계값(${rule.burnRateThreshold})을 초과했습니다. 현재: ${slo.errorBudget.burnRate.toFixed(2)}`,
                conditions: [],
                configuration: {
                    autoResolve: false,
                    notificationChannels: this.getNotificationChannels(rule.severity, slo.tags)
                },
                tags: [...slo.tags, 'slo', `burn_rate:${rule.burnRateThreshold}`],
                runbookUrl: `https://runbooks.example.com/slo/${slo.id}`
            });
        }
    }

    /**
     * 대시보드 관리
     */
    async createDashboard(dashboard: Omit<Dashboard, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
        const dashboardId = this.generateDashboardId();
        
        const dashboardObject: Dashboard = {
            id: dashboardId,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ...dashboard
        };
        
        this.dashboards.set(dashboardId, dashboardObject);
        
        this.emit('dashboard_created', { dashboardId, dashboard: dashboardObject });
        
        this.log('info', `대시보드 생성됨: ${dashboard.name} (${dashboardId})`);
        
        return dashboardId;
    }

    async updateDashboard(dashboardId: string, updates: Partial<Dashboard>): Promise<boolean> {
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
        
        this.emit('dashboard_updated', { dashboardId, dashboard: updatedDashboard });
        
        this.log('info', `대시보드 업데이트됨: ${dashboard.name}`);
        
        return true;
    }

    /**
     * 알림 채널 관리
     */
    async addNotificationChannel(channel: Omit<NotificationChannel, 'id' | 'createdAt' | 'updatedAt' | 'stats'>): Promise<string> {
        const channelId = this.generateChannelId();
        
        const notificationChannel: NotificationChannel = {
            id: channelId,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            stats: {
                totalSent: 0,
                successRate: 0,
                lastSuccess: 0
            },
            ...channel
        };
        
        this.notificationChannels.set(channelId, notificationChannel);
        
        this.log('info', `알림 채널 추가됨: ${channel.name} (${channelId})`);
        
        return channelId;
    }

    private async sendNotification(alert: Alert): Promise<void> {
        const channels = alert.configuration.notificationChannels;
        
        for (const channelId of channels) {
            const channel = this.notificationChannels.get(channelId);
            if (!channel || !channel.enabled) {
                continue;
            }
            
            // 알림 규칙 확인
            if (!this.shouldSendNotification(alert, channel)) {
                continue;
            }
            
            try {
                await this.sendChannelNotification(channel, alert);
                
                // 통계 업데이트
                channel.stats.totalSent++;
                channel.stats.lastSuccess = Date.now();
                channel.stats.successRate = ((channel.stats.successRate * (channel.stats.totalSent - 1)) + 1) / channel.stats.totalSent;
                
            } catch (error) {
                this.log('error', `알림 전송 실패: ${channel.name} - ${(error as Error).message}`);
                
                channel.stats.lastFailure = Date.now();
                channel.stats.failureReason = (error as Error).message;
                
                if (channel.stats.totalSent > 0) {
                    channel.stats.successRate = (channel.stats.successRate * channel.stats.totalSent) / (channel.stats.totalSent + 1);
                }
            }
        }
    }

    private shouldSendNotification(alert: Alert, channel: NotificationChannel): boolean {
        // 심각도 확인
        const severityMatch = channel.rules.some(rule => rule.severity.includes(alert.severity));
        if (!severityMatch) {
            return false;
        }
        
        // 태그 확인
        const tagMatch = channel.rules.some(rule =>
            rule.tags.length === 0 || rule.tags.some(tag => alert.tags.includes(tag))
        );
        if (!tagMatch) {
            return false;
        }
        
        // 조용한 시간 확인
        const quietRule = channel.rules.find(rule => rule.quietHours?.enabled);
        if (quietRule) {
            const now = new Date();
            const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
            
            if (quietRule.quietHours!.start <= currentTime && currentTime <= quietRule.quietHours!.end) {
                return false;
            }
        }
        
        return true;
    }

    private async sendChannelNotification(channel: NotificationChannel, alert: Alert): Promise<void> {
        const message = this.formatAlertMessage(alert);
        
        switch (channel.type) {
            case 'email':
                await this.sendEmailNotification(channel, alert, message);
                break;
            case 'slack':
                await this.sendSlackNotification(channel, alert, message);
                break;
            case 'webhook':
                await this.sendWebhookNotification(channel, alert, message);
                break;
            default:
                this.log('warn', `지원되지 않는 알림 채널 타입: ${channel.type}`);
        }
    }

    private formatAlertMessage(alert: Alert): string {
        return `
🚨 **${alert.title}**

**심각도**: ${alert.severity.toUpperCase()}
**상태**: ${alert.status}
**시간**: ${new Date(alert.createdAt).toISOString()}

**설명**: ${alert.description}

**조건**: ${alert.conditions.map(c => `${c.metric} ${c.operator} ${c.threshold} (실제: ${c.actualValue})`).join(', ')}

**태그**: ${alert.tags.join(', ')}

${alert.runbookUrl ? `**런북**: ${alert.runbookUrl}` : ''}
        `.trim();
    }

    private async sendEmailNotification(channel: NotificationChannel, alert: Alert, message: string): Promise<void> {
        // 실제 구현에서는 이메일 서비스 사용
        this.log('info', `이메일 알림 전송: ${alert.title} to ${channel.config.recipients?.join(', ')}`);
    }

    private async sendSlackNotification(channel: NotificationChannel, alert: Alert, message: string): Promise<void> {
        // 실제 구현에서는 Slack webhook 사용
        this.log('info', `Slack 알림 전송: ${alert.title} to ${channel.config.channel}`);
    }

    private async sendWebhookNotification(channel: NotificationChannel, alert: Alert, message: string): Promise<void> {
        // 실제 구현에서는 HTTP 요청
        this.log('info', `Webhook 알림 전송: ${alert.title} to ${channel.config.url}`);
    }

    private getNotificationChannels(severity: AlertSeverity, tags: string[]): string[] {
        const channels: string[] = [];
        
        for (const channel of this.notificationChannels.values()) {
            if (!channel.enabled) {
                continue;
            }
            
            const matchingRules = channel.rules.filter(rule =>
                rule.severity.includes(severity) &&
                (rule.tags.length === 0 || rule.tags.some(tag => tags.includes(tag)))
            );
            
            if (matchingRules.length > 0) {
                channels.push(channel.id);
            }
        }
        
        return channels;
    }

    /**
     * 조회 메소드들
     */
    getTarget(targetId: string): MonitoringTarget | null {
        return this.targets.get(targetId) || null;
    }

    getTargets(filter?: {
        type?: MonitorType;
        environment?: string;
        status?: MonitorStatus;
        tags?: string[];
    }): MonitoringTarget[] {
        let targets = Array.from(this.targets.values());
        
        if (filter) {
            if (filter.type) {
                targets = targets.filter(t => t.type === filter.type);
            }
            
            if (filter.environment) {
                targets = targets.filter(t => t.environment === filter.environment);
            }
            
            if (filter.status) {
                targets = targets.filter(t => t.status === filter.status);
            }
            
            if (filter.tags && filter.tags.length > 0) {
                targets = targets.filter(t => filter.tags!.some(tag => t.tags.includes(tag)));
            }
        }
        
        return targets;
    }

    getChecks(targetId: string, limit?: number): MonitoringCheck[] {
        const checks = this.checks.get(targetId) || [];
        
        if (limit) {
            return checks.slice(-limit);
        }
        
        return [...checks];
    }

    getAlerts(filter?: {
        status?: AlertStatus;
        severity?: AlertSeverity;
        targetId?: string;
        tags?: string[];
    }): Alert[] {
        let alerts = Array.from(this.alerts.values());
        
        if (filter) {
            if (filter.status) {
                alerts = alerts.filter(a => a.status === filter.status);
            }
            
            if (filter.severity) {
                alerts = alerts.filter(a => a.severity === filter.severity);
            }
            
            if (filter.targetId) {
                alerts = alerts.filter(a => a.targetId === filter.targetId);
            }
            
            if (filter.tags && filter.tags.length > 0) {
                alerts = alerts.filter(a => filter.tags!.some(tag => a.tags.includes(tag)));
            }
        }
        
        return alerts.sort((a, b) => b.createdAt - a.createdAt);
    }

    getSLOs(): SLO[] {
        return Array.from(this.slos.values());
    }

    getDashboards(): Dashboard[] {
        return Array.from(this.dashboards.values());
    }

    getMonitoringStatistics(): any {
        const targets = Array.from(this.targets.values());
        const alerts = Array.from(this.alerts.values());
        
        return {
            targets: {
                total: targets.length,
                healthy: targets.filter(t => t.status === 'healthy').length,
                degraded: targets.filter(t => t.status === 'degraded').length,
                unhealthy: targets.filter(t => t.status === 'unhealthy').length,
                unknown: targets.filter(t => t.status === 'unknown').length
            },
            alerts: {
                total: alerts.length,
                open: alerts.filter(a => a.status === 'open').length,
                acknowledged: alerts.filter(a => a.status === 'acknowledged').length,
                resolved: alerts.filter(a => a.status === 'resolved').length,
                critical: alerts.filter(a => a.severity === 'critical').length
            },
            slos: {
                total: this.slos.size,
                healthy: Array.from(this.slos.values()).filter(s => s.status === 'healthy').length,
                at_risk: Array.from(this.slos.values()).filter(s => s.status === 'at_risk').length,
                breached: Array.from(this.slos.values()).filter(s => s.status === 'breached').length
            },
            dashboards: {
                total: this.dashboards.size
            },
            channels: {
                total: this.notificationChannels.size,
                enabled: Array.from(this.notificationChannels.values()).filter(c => c.enabled).length
            }
        };
    }

    /**
     * 백그라운드 작업
     */
    private startBackgroundTasks(): void {
        // 알림 평가
        this.alertEvaluationTimer = setInterval(() => {
            this.performPeriodicAlertEvaluation();
        }, this.config.alertEvaluationInterval);
        
        // SLO 평가
        this.sloEvaluationTimer = setInterval(() => {
            this.evaluateSLOs();
        }, this.config.sloEvaluationInterval);
    }

    private async performPeriodicAlertEvaluation(): Promise<void> {
        // 알림 자동 해결 확인
        const openAlerts = Array.from(this.alerts.values()).filter(alert => alert.status === 'open');
        
        for (const alert of openAlerts) {
            if (alert.configuration.autoResolve) {
                const target = this.targets.get(alert.targetId);
                if (target && target.status === 'healthy') {
                    await this.resolveAlert(alert.id, 'system', 'Auto-resolved: target healthy');
                }
            }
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
        // 모든 체크 타이머 정리
        for (const timer of this.checkTimers.values()) {
            clearInterval(timer);
        }
        this.checkTimers.clear();
        
        // 백그라운드 타이머 정리
        if (this.alertEvaluationTimer) {
            clearInterval(this.alertEvaluationTimer);
        }
        
        if (this.sloEvaluationTimer) {
            clearInterval(this.sloEvaluationTimer);
        }
        
        // 데이터 정리
        this.targets.clear();
        this.checks.clear();
        this.alerts.clear();
        this.slos.clear();
        this.dashboards.clear();
        this.notificationChannels.clear();
        this.eventListeners = {};
    }

    /**
     * 유틸리티 메소드들
     */
    private generateTargetId(): string {
        return `target_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateCheckId(): string {
        return `check_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateAlertId(): string {
        return `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateSLOId(): string {
        return `slo_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateDashboardId(): string {
        return `dashboard_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateChannelId(): string {
        return `channel_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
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
 * 모니터링 예외 클래스
 */
export class MonitoringError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'MonitoringError';
    }
}