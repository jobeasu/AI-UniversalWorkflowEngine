/**
 * RealTimeDashboard.ts
 * 실시간 디버깅 대시보드 시각화 컴포넌트
 * 워크플로우 실행 상태, 성능 메트릭, 로그를 실시간으로 표시
 */

import { EventEmitter } from 'events';

export interface DashboardConfig {
    updateInterval: number;
    maxDataPoints: number;
    enableAutoRefresh: boolean;
    theme: 'light' | 'dark' | 'auto';
    layout: 'grid' | 'tabs' | 'split';
    panels: {
        performance: boolean;
        logs: boolean;
        network: boolean;
        memory: boolean;
        errors: boolean;
        breakpoints: boolean;
    };
}

export interface MetricData {
    timestamp: number;
    value: number;
    label?: string;
    category: 'performance' | 'memory' | 'network' | 'error';
}

export interface LogEntry {
    id: string;
    timestamp: Date;
    level: 'debug' | 'info' | 'warn' | 'error' | 'fatal';
    message: string;
    source: string;
    context?: Record<string, any>;
    workflowId?: string;
    nodeId?: string;
}

export interface PerformanceMetrics {
    cpu: {
        usage: number;
        processes: number;
        threads: number;
    };
    memory: {
        used: number;
        total: number;
        percentage: number;
        heap: {
            used: number;
            total: number;
        };
    };
    network: {
        bytesIn: number;
        bytesOut: number;
        connectionsActive: number;
        requestsPerSecond: number;
    };
    execution: {
        avgExecutionTime: number;
        totalExecutions: number;
        successRate: number;
        queueSize: number;
    };
}

export interface WorkflowState {
    id: string;
    name: string;
    status: 'running' | 'paused' | 'completed' | 'error' | 'waiting';
    currentNode?: string;
    progress: number;
    startTime: Date;
    estimatedCompletion?: Date;
    executedNodes: string[];
    totalNodes: number;
}

export interface BreakpointInfo {
    id: string;
    workflowId: string;
    nodeId: string;
    condition?: string;
    hitCount: number;
    isActive: boolean;
    lastHit?: Date;
}

export interface DashboardPanel {
    id: string;
    title: string;
    type: 'chart' | 'table' | 'log' | 'gauge' | 'timeline';
    position: { x: number; y: number; width: number; height: number };
    config: any;
    visible: boolean;
}

export class RealTimeDashboard extends EventEmitter {
    private config: DashboardConfig;
    private isRunning = false;
    private updateTimer?: NodeJS.Timeout;
    private metricsHistory: Map<string, MetricData[]> = new Map();
    private logs: LogEntry[] = [];
    private workflowStates: Map<string, WorkflowState> = new Map();
    private breakpoints: Map<string, BreakpointInfo> = new Map();
    private panels: Map<string, DashboardPanel> = new Map();
    private alertThresholds = {
        cpuUsage: 80,
        memoryUsage: 85,
        errorRate: 5,
        responseTime: 1000
    };

    constructor(config: Partial<DashboardConfig> = {}) {
        super();
        this.config = {
            updateInterval: config.updateInterval || 1000,
            maxDataPoints: config.maxDataPoints || 100,
            enableAutoRefresh: config.enableAutoRefresh ?? true,
            theme: config.theme || 'auto',
            layout: config.layout || 'grid',
            panels: {
                performance: true,
                logs: true,
                network: true,
                memory: true,
                errors: true,
                breakpoints: true,
                ...config.panels
            }
        };

        this.initializePanels();
        this.setupEventHandlers();
    }

    /**
     * 대시보드 시작
     */
    start(): void {
        if (this.isRunning) return;

        this.isRunning = true;
        
        if (this.config.enableAutoRefresh) {
            this.updateTimer = setInterval(() => {
                this.updateMetrics();
            }, this.config.updateInterval);
        }

        this.emit('dashboardStarted', {
            timestamp: new Date(),
            config: this.config
        });
    }

    /**
     * 대시보드 중지
     */
    stop(): void {
        if (!this.isRunning) return;

        this.isRunning = false;
        
        if (this.updateTimer) {
            clearInterval(this.updateTimer);
            this.updateTimer = undefined;
        }

        this.emit('dashboardStopped', {
            timestamp: new Date()
        });
    }

    /**
     * 메트릭 업데이트
     */
    private async updateMetrics(): Promise<void> {
        const metrics = await this.collectMetrics();
        this.processMetrics(metrics);
        
        this.emit('metricsUpdated', {
            metrics,
            timestamp: new Date()
        });
    }

    /**
     * 시스템 메트릭 수집
     */
    private async collectMetrics(): Promise<PerformanceMetrics> {
        // 실제 환경에서는 시스템 API를 통해 메트릭 수집
        // 여기서는 시뮬레이션된 데이터 제공
        
        const variance = () => 0.8 + Math.random() * 0.4; // 0.8 ~ 1.2 범위

        return {
            cpu: {
                usage: Math.min(100, 20 + Math.random() * 60) * variance(),
                processes: Math.floor(50 + Math.random() * 100),
                threads: Math.floor(200 + Math.random() * 300)
            },
            memory: {
                used: Math.floor(1024 + Math.random() * 2048) * variance(), // MB
                total: 4096,
                percentage: Math.min(100, 25 + Math.random() * 50) * variance(),
                heap: {
                    used: Math.floor(256 + Math.random() * 512),
                    total: 1024
                }
            },
            network: {
                bytesIn: Math.floor(1024 * 1024 * (1 + Math.random() * 10)), // 1-10 MB/s
                bytesOut: Math.floor(1024 * 512 * (1 + Math.random() * 5)), // 512KB-2.5MB/s
                connectionsActive: Math.floor(10 + Math.random() * 100),
                requestsPerSecond: Math.floor(50 + Math.random() * 200) * variance()
            },
            execution: {
                avgExecutionTime: Math.floor(100 + Math.random() * 400) * variance(),
                totalExecutions: Math.floor(1000 + Math.random() * 5000),
                successRate: Math.min(100, 85 + Math.random() * 15) * variance(),
                queueSize: Math.floor(Math.random() * 50)
            }
        };
    }

    /**
     * 메트릭 데이터 처리 및 저장
     */
    private processMetrics(metrics: PerformanceMetrics): void {
        const timestamp = Date.now();

        // CPU 메트릭
        this.addMetricData('cpu_usage', {
            timestamp,
            value: metrics.cpu.usage,
            category: 'performance'
        });

        // 메모리 메트릭
        this.addMetricData('memory_usage', {
            timestamp,
            value: metrics.memory.percentage,
            category: 'memory'
        });

        this.addMetricData('heap_usage', {
            timestamp,
            value: (metrics.memory.heap.used / metrics.memory.heap.total) * 100,
            category: 'memory'
        });

        // 네트워크 메트릭
        this.addMetricData('network_in', {
            timestamp,
            value: metrics.network.bytesIn,
            category: 'network'
        });

        this.addMetricData('network_out', {
            timestamp,
            value: metrics.network.bytesOut,
            category: 'network'
        });

        this.addMetricData('requests_per_second', {
            timestamp,
            value: metrics.network.requestsPerSecond,
            category: 'network'
        });

        // 실행 메트릭
        this.addMetricData('avg_execution_time', {
            timestamp,
            value: metrics.execution.avgExecutionTime,
            category: 'performance'
        });

        this.addMetricData('success_rate', {
            timestamp,
            value: metrics.execution.successRate,
            category: 'performance'
        });

        // 알림 체크
        this.checkAlerts(metrics);
    }

    /**
     * 메트릭 데이터 추가
     */
    private addMetricData(key: string, data: MetricData): void {
        if (!this.metricsHistory.has(key)) {
            this.metricsHistory.set(key, []);
        }

        const history = this.metricsHistory.get(key)!;
        history.push(data);

        // 최대 데이터 포인트 수 제한
        if (history.length > this.config.maxDataPoints) {
            history.splice(0, history.length - this.config.maxDataPoints);
        }
    }

    /**
     * 알림 확인
     */
    private checkAlerts(metrics: PerformanceMetrics): void {
        const alerts: Array<{type: string; message: string; level: 'warn' | 'error'}> = [];

        if (metrics.cpu.usage > this.alertThresholds.cpuUsage) {
            alerts.push({
                type: 'high_cpu',
                message: `CPU 사용률이 높습니다: ${metrics.cpu.usage.toFixed(1)}%`,
                level: 'warn'
            });
        }

        if (metrics.memory.percentage > this.alertThresholds.memoryUsage) {
            alerts.push({
                type: 'high_memory',
                message: `메모리 사용률이 높습니다: ${metrics.memory.percentage.toFixed(1)}%`,
                level: 'error'
            });
        }

        if (metrics.execution.successRate < (100 - this.alertThresholds.errorRate)) {
            alerts.push({
                type: 'high_error_rate',
                message: `성공률이 낮습니다: ${metrics.execution.successRate.toFixed(1)}%`,
                level: 'error'
            });
        }

        if (metrics.execution.avgExecutionTime > this.alertThresholds.responseTime) {
            alerts.push({
                type: 'slow_response',
                message: `평균 실행 시간이 깁니다: ${metrics.execution.avgExecutionTime}ms`,
                level: 'warn'
            });
        }

        if (alerts.length > 0) {
            this.emit('alertsTriggered', { alerts, timestamp: new Date() });
        }
    }

    /**
     * 로그 엔트리 추가
     */
    addLog(entry: Omit<LogEntry, 'id' | 'timestamp'>): void {
        const logEntry: LogEntry = {
            id: this.generateId(),
            timestamp: new Date(),
            ...entry
        };

        this.logs.unshift(logEntry);

        // 최대 로그 수 제한
        if (this.logs.length > this.config.maxDataPoints * 2) {
            this.logs.splice(this.config.maxDataPoints * 2);
        }

        // 에러 로그에 대한 특별 처리
        if (entry.level === 'error' || entry.level === 'fatal') {
            this.addMetricData('error_count', {
                timestamp: Date.now(),
                value: 1,
                category: 'error'
            });
        }

        this.emit('logAdded', { entry: logEntry });
    }

    /**
     * 워크플로우 상태 업데이트
     */
    updateWorkflowState(state: WorkflowState): void {
        this.workflowStates.set(state.id, state);
        
        this.emit('workflowStateUpdated', { 
            workflowId: state.id, 
            state,
            timestamp: new Date()
        });
    }

    /**
     * 브레이크포인트 정보 업데이트
     */
    updateBreakpoint(breakpoint: BreakpointInfo): void {
        this.breakpoints.set(breakpoint.id, breakpoint);
        
        this.emit('breakpointUpdated', { 
            breakpointId: breakpoint.id, 
            breakpoint,
            timestamp: new Date()
        });
    }

    /**
     * 패널 추가
     */
    addPanel(panel: DashboardPanel): void {
        this.panels.set(panel.id, panel);
        this.emit('panelAdded', { panel });
    }

    /**
     * 패널 제거
     */
    removePanel(panelId: string): void {
        const panel = this.panels.get(panelId);
        if (panel) {
            this.panels.delete(panelId);
            this.emit('panelRemoved', { panelId, panel });
        }
    }

    /**
     * 패널 업데이트
     */
    updatePanel(panelId: string, updates: Partial<DashboardPanel>): void {
        const panel = this.panels.get(panelId);
        if (panel) {
            const updatedPanel = { ...panel, ...updates };
            this.panels.set(panelId, updatedPanel);
            this.emit('panelUpdated', { panelId, panel: updatedPanel });
        }
    }

    /**
     * 대시보드 레이아웃 내보내기
     */
    exportLayout(): {
        config: DashboardConfig;
        panels: DashboardPanel[];
        timestamp: Date;
    } {
        return {
            config: { ...this.config },
            panels: Array.from(this.panels.values()),
            timestamp: new Date()
        };
    }

    /**
     * 대시보드 레이아웃 가져오기
     */
    importLayout(layout: {
        config?: Partial<DashboardConfig>;
        panels: DashboardPanel[];
    }): void {
        if (layout.config) {
            this.config = { ...this.config, ...layout.config };
        }

        this.panels.clear();
        for (const panel of layout.panels) {
            this.panels.set(panel.id, panel);
        }

        this.emit('layoutImported', { 
            panelCount: layout.panels.length,
            timestamp: new Date()
        });
    }

    /**
     * 메트릭 히스토리 조회
     */
    getMetricsHistory(key: string, limit?: number): MetricData[] {
        const history = this.metricsHistory.get(key) || [];
        return limit ? history.slice(-limit) : [...history];
    }

    /**
     * 로그 조회
     */
    getLogs(filter?: {
        level?: LogEntry['level'];
        source?: string;
        workflowId?: string;
        limit?: number;
        since?: Date;
    }): LogEntry[] {
        let filteredLogs = [...this.logs];

        if (filter) {
            if (filter.level) {
                filteredLogs = filteredLogs.filter(log => log.level === filter.level);
            }
            if (filter.source) {
                filteredLogs = filteredLogs.filter(log => log.source === filter.source);
            }
            if (filter.workflowId) {
                filteredLogs = filteredLogs.filter(log => log.workflowId === filter.workflowId);
            }
            if (filter.since) {
                filteredLogs = filteredLogs.filter(log => log.timestamp >= filter.since!);
            }
            if (filter.limit) {
                filteredLogs = filteredLogs.slice(0, filter.limit);
            }
        }

        return filteredLogs;
    }

    /**
     * 워크플로우 상태 조회
     */
    getWorkflowStates(): WorkflowState[] {
        return Array.from(this.workflowStates.values());
    }

    /**
     * 활성 브레이크포인트 조회
     */
    getActiveBreakpoints(): BreakpointInfo[] {
        return Array.from(this.breakpoints.values()).filter(bp => bp.isActive);
    }

    /**
     * 대시보드 통계
     */
    getStatistics(): {
        totalLogs: number;
        activeWorkflows: number;
        activeBreakpoints: number;
        averageMetrics: Record<string, number>;
        uptime: number;
    } {
        const activeWorkflows = this.getWorkflowStates()
            .filter(wf => wf.status === 'running').length;

        const activeBreakpoints = this.getActiveBreakpoints().length;

        const averageMetrics: Record<string, number> = {};
        for (const [key, history] of this.metricsHistory.entries()) {
            if (history.length > 0) {
                const sum = history.reduce((total, metric) => total + metric.value, 0);
                averageMetrics[key] = sum / history.length;
            }
        }

        return {
            totalLogs: this.logs.length,
            activeWorkflows,
            activeBreakpoints,
            averageMetrics,
            uptime: this.isRunning ? Date.now() - (this.startTime?.getTime() || Date.now()) : 0
        };
    }

    /**
     * 설정 업데이트
     */
    updateConfig(newConfig: Partial<DashboardConfig>): void {
        const oldConfig = { ...this.config };
        this.config = { ...this.config, ...newConfig };

        // 업데이트 간격이 변경된 경우 타이머 재설정
        if (newConfig.updateInterval && this.isRunning) {
            if (this.updateTimer) {
                clearInterval(this.updateTimer);
            }
            this.updateTimer = setInterval(() => {
                this.updateMetrics();
            }, this.config.updateInterval);
        }

        this.emit('configUpdated', { 
            oldConfig, 
            newConfig: this.config,
            timestamp: new Date()
        });
    }

    /**
     * 알림 임계값 설정
     */
    setAlertThresholds(thresholds: Partial<typeof this.alertThresholds>): void {
        this.alertThresholds = { ...this.alertThresholds, ...thresholds };
        this.emit('alertThresholdsUpdated', { 
            thresholds: this.alertThresholds,
            timestamp: new Date()
        });
    }

    /**
     * 패널 초기화
     */
    private initializePanels(): void {
        const defaultPanels: DashboardPanel[] = [
            {
                id: 'performance-chart',
                title: 'Performance Metrics',
                type: 'chart',
                position: { x: 0, y: 0, width: 50, height: 30 },
                config: { metrics: ['cpu_usage', 'memory_usage'] },
                visible: this.config.panels.performance
            },
            {
                id: 'logs-table',
                title: 'System Logs',
                type: 'log',
                position: { x: 50, y: 0, width: 50, height: 30 },
                config: { maxEntries: 100 },
                visible: this.config.panels.logs
            },
            {
                id: 'network-gauge',
                title: 'Network Activity',
                type: 'gauge',
                position: { x: 0, y: 30, width: 25, height: 35 },
                config: { metric: 'requests_per_second' },
                visible: this.config.panels.network
            },
            {
                id: 'memory-chart',
                title: 'Memory Usage',
                type: 'chart',
                position: { x: 25, y: 30, width: 25, height: 35 },
                config: { metrics: ['memory_usage', 'heap_usage'] },
                visible: this.config.panels.memory
            },
            {
                id: 'workflow-timeline',
                title: 'Workflow Execution',
                type: 'timeline',
                position: { x: 50, y: 30, width: 50, height: 35 },
                config: {},
                visible: true
            },
            {
                id: 'breakpoints-table',
                title: 'Active Breakpoints',
                type: 'table',
                position: { x: 0, y: 65, width: 100, height: 35 },
                config: {},
                visible: this.config.panels.breakpoints
            }
        ];

        for (const panel of defaultPanels) {
            this.panels.set(panel.id, panel);
        }
    }

    /**
     * 이벤트 핸들러 설정
     */
    private setupEventHandlers(): void {
        // 자동 로그 생성 (시뮬레이션)
        if (this.isRunning) {
            setInterval(() => {
                this.generateSampleLog();
            }, 5000 + Math.random() * 10000); // 5-15초마다
        }
    }

    /**
     * 샘플 로그 생성 (시뮬레이션)
     */
    private generateSampleLog(): void {
        const levels: LogEntry['level'][] = ['debug', 'info', 'warn', 'error'];
        const sources = ['WorkflowEngine', 'ComponentManager', 'DebugSession', 'NetworkClient'];
        const messages = [
            'Workflow execution started',
            'Component loaded successfully',
            'Network connection established',
            'Performance threshold exceeded',
            'Memory usage high',
            'Breakpoint hit at node',
            'Error in component execution',
            'Debug session terminated'
        ];

        const levelIndex = Math.floor(Math.random() * levels.length);
        const messageIndex = Math.floor(Math.random() * messages.length);
        const sourceIndex = Math.floor(Math.random() * sources.length);

        this.addLog({
            level: levels[levelIndex]!,
            message: messages[messageIndex]!,
            source: sources[sourceIndex]!,
            workflowId: `workflow-${Math.floor(Math.random() * 10) + 1}`,
            nodeId: `node-${Math.floor(Math.random() * 20) + 1}`,
            context: {
                executionTime: Math.floor(Math.random() * 1000) + 100,
                memoryUsage: Math.floor(Math.random() * 100) + 50
            }
        });
    }

    private startTime?: Date;

    /**
     * ID 생성 유틸리티
     */
    private generateId(): string {
        return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 대시보드 정리
     */
    destroy(): void {
        this.stop();
        this.removeAllListeners();
        this.metricsHistory.clear();
        this.logs.length = 0;
        this.workflowStates.clear();
        this.breakpoints.clear();
        this.panels.clear();
    }
}