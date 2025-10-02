// Universal Workflow Engine - Realtime Monitoring Dashboard Integration Test

import { WorkflowEngine } from '../src/engine/WorkflowEngine';
import { PerformanceProfiler } from '../src/production/PerformanceProfiler';
import { RealtimeMonitoringDashboard } from '../src/monitoring/RealtimeMonitoringDashboard';
import { MonitoringDashboardClient, MetricsAnalyzer } from '../src/monitoring/MonitoringDashboardClient';

describe('Realtime Monitoring Dashboard Integration', () => {
    let workflowEngine: WorkflowEngine;
    let profiler: PerformanceProfiler;
    let dashboard: RealtimeMonitoringDashboard;
    let client: MonitoringDashboardClient;
    
    const dashboardPort = 18082;

    beforeAll(async () => {
        // 워크플로우 엔진 초기화
        workflowEngine = new WorkflowEngine();
        await workflowEngine.initialize();

        // 성능 프로파일러 초기화
        profiler = new PerformanceProfiler();

        // 대시보드 생성 및 시작
        dashboard = new RealtimeMonitoringDashboard(workflowEngine, profiler, {
            port: dashboardPort,
            host: '127.0.0.1',
            updateInterval: 500, // 테스트를 위해 짧게 설정
            maxClients: 10
        });

        await dashboard.start();
    });

    afterAll(async () => {
        try {
            if (client && client.isConnectionActive()) {
                client.disconnect();
            }
            
            if (dashboard && dashboard.isActive()) {
                await dashboard.stop();
            }
            
            if (workflowEngine) {
                await workflowEngine.shutdown();
            }
            
            // 정리 대기
            await new Promise(resolve => setTimeout(resolve, 100));
        } catch (error) {
            console.error('Cleanup error:', error);
        }
    });

    it('should start dashboard server successfully', () => {
        expect(dashboard.isActive()).toBe(true);
        expect(dashboard.getConnectedClients()).toBe(0);
    });

    it('should connect client and receive metrics', (done) => {
        client = new MonitoringDashboardClient({
            url: `ws://127.0.0.1:${dashboardPort}`,
            reconnectInterval: 1000,
            maxReconnectAttempts: 3
        });

        let metricsReceived = false;

        client.on('connected', () => {
            console.log('[Test] Client connected to dashboard');
            expect(dashboard.getConnectedClients()).toBe(1);
        });

        client.on('metrics', (metrics) => {
            if (!metricsReceived) {
                metricsReceived = true;
                console.log('[Test] Received metrics:', {
                    timestamp: metrics.timestamp,
                    workflowInstances: metrics.workflowInstances,
                    cpu: metrics.performance.cpu,
                    memoryUsage: `${metrics.performance.memory.percentage.toFixed(1)}%`
                });

                // 메트릭 구조 검증
                expect(metrics.timestamp).toBeGreaterThan(0);
                expect(metrics.workflowInstances).toBeDefined();
                expect(metrics.performance).toBeDefined();
                expect(metrics.components).toBeDefined();

                // 성능 메트릭 검증
                expect(typeof metrics.performance.cpu).toBe('number');
                expect(metrics.performance.memory.percentage).toBeGreaterThanOrEqual(0);
                expect(metrics.performance.memory.percentage).toBeLessThanOrEqual(100);

                client.disconnect();
                done();
            }
        });

        client.on('error', (error) => {
            console.error('[Test] Client error:', error);
            done(error);
        });

        client.connect().catch(done);
    }, 10000);

    it('should handle multiple clients', async () => {
        const clients: MonitoringDashboardClient[] = [];
        const connectPromises: Promise<void>[] = [];

        // 3개의 클라이언트 생성
        for (let i = 0; i < 3; i++) {
            const testClient = new MonitoringDashboardClient({
                url: `ws://127.0.0.1:${dashboardPort}`
            });
            
            clients.push(testClient);
            connectPromises.push(testClient.connect());
        }

        // 모든 클라이언트 연결 대기
        await Promise.all(connectPromises);

        // 연결된 클라이언트 수 확인
        expect(dashboard.getConnectedClients()).toBe(3);

        // 모든 클라이언트에서 메트릭 수신 확인
        const metricsPromises = clients.map(client => 
            new Promise<void>((resolve) => {
                client.on('metrics', () => resolve());
            })
        );

        await Promise.race([
            Promise.all(metricsPromises),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 5000))
        ]);

        // 클라이언트 연결 해제
        clients.forEach(client => client.disconnect());

        // 연결 해제 대기
        await new Promise(resolve => setTimeout(resolve, 100));
        expect(dashboard.getConnectedClients()).toBe(0);
    }, 15000);

    it('should handle client filters', (done) => {
        client = new MonitoringDashboardClient({
            url: `ws://127.0.0.1:${dashboardPort}`
        });

        client.on('connected', () => {
            console.log('[Test] Setting filters');
            
            // 필터 설정
            client.setFilters({
                workflowTypes: ['test-workflow'],
                componentTypes: ['TaskScheduler'],
                severityLevel: 'high'
            });

            // 필터가 제대로 설정되었는지 확인
            const filters = client.getCurrentFilters();
            expect(filters.workflowTypes).toEqual(['test-workflow']);
            expect(filters.componentTypes).toEqual(['TaskScheduler']);
            expect(filters.severityLevel).toBe('high');

            client.disconnect();
            done();
        });

        client.on('error', done);
        client.connect().catch(done);
    }, 10000);

    it('should provide metrics history', (done) => {
        client = new MonitoringDashboardClient({
            url: `ws://127.0.0.1:${dashboardPort}`
        });

        client.on('connected', () => {
            console.log('[Test] Requesting metrics history');
            client.requestHistory(50);
        });

        client.on('history', (history) => {
            console.log(`[Test] Received history with ${history.length} entries`);
            
            expect(Array.isArray(history)).toBe(true);
            expect(history.length).toBeGreaterThan(0);
            
            // 각 히스토리 항목 검증
            if (history.length > 0) {
                const firstEntry = history[0];
                expect(firstEntry.timestamp).toBeGreaterThan(0);
                expect(firstEntry.workflowInstances).toBeDefined();
                expect(firstEntry.performance).toBeDefined();
            }

            client.disconnect();
            done();
        });

        client.on('error', done);
        client.connect().catch(done);
    }, 10000);

    it('should analyze metrics correctly', async () => {
        // 테스트용 메트릭 데이터 생성
        const testMetrics = [
            {
                timestamp: Date.now() - 3000,
                workflowInstances: { total: 10, running: 5, paused: 2, completed: 2, failed: 1 },
                performance: { cpu: 50, memory: { used: 1000000, total: 2000000, percentage: 50 }, throughput: 1.5 },
                components: {}
            },
            {
                timestamp: Date.now() - 2000,
                workflowInstances: { total: 12, running: 6, paused: 2, completed: 3, failed: 1 },
                performance: { cpu: 60, memory: { used: 1200000, total: 2000000, percentage: 60 }, throughput: 2.0 },
                components: {}
            },
            {
                timestamp: Date.now() - 1000,
                workflowInstances: { total: 15, running: 8, paused: 2, completed: 4, failed: 1 },
                performance: { cpu: 70, memory: { used: 1400000, total: 2000000, percentage: 70 }, throughput: 2.5 },
                components: {}
            }
        ];

        // 평균값 계산 테스트
        const avgCpu = MetricsAnalyzer.calculateAverage(testMetrics, 'performance.cpu');
        expect(avgCpu).toBe(60);

        // 최대값 계산 테스트
        const maxCpu = MetricsAnalyzer.calculateMax(testMetrics, 'performance.cpu');
        expect(maxCpu).toBe(70);

        // 최소값 계산 테스트
        const minCpu = MetricsAnalyzer.calculateMin(testMetrics, 'performance.cpu');
        expect(minCpu).toBe(50);

        // 트렌드 분석 테스트
        const cpuTrend = MetricsAnalyzer.analyzeTrend(testMetrics, 'performance.cpu');
        expect(cpuTrend).toBe('increasing');

        // 성능 임계값 체크 테스트
        const highCpuMetrics = {
            ...testMetrics[0],
            performance: { 
                ...testMetrics[0].performance, 
                cpu: 95,
                memory: { ...testMetrics[0].performance.memory, percentage: 95 }
            }
        };

        const { alerts } = MetricsAnalyzer.checkPerformanceThresholds(highCpuMetrics);
        expect(alerts.length).toBeGreaterThan(0);
        expect(alerts.some(alert => alert.type === 'cpu')).toBe(true);
        expect(alerts.some(alert => alert.type === 'memory')).toBe(true);
    });

    it('should handle workflow execution and monitoring', async () => {
        // 테스트 워크플로우 배포
        const testWorkflow = {
            id: 'monitoring-test-wf',
            name: '모니터링 테스트 워크플로우',
            processes: [{
                id: 'process1',
                name: 'Test Process',
                isExecutable: true,
                elements: [
                    { id: 'start', type: 'startEvent' },
                    { id: 'task1', type: 'task', name: '테스트 태스크' },
                    { id: 'end', type: 'endEvent' }
                ]
            }]
        };

        await workflowEngine.deployWorkflow(testWorkflow as any);

        // 워크플로우 인스턴스 시작
        const processResult = await workflowEngine.startProcess('monitoring-test-wf');
        expect(processResult.success).toBe(true);

        // 잠시 대기 (메트릭 수집을 위해)
        await new Promise(resolve => setTimeout(resolve, 1000));

        // 대시보드에서 메트릭 히스토리 확인
        const history = dashboard.getMetricsHistory(10);
        expect(history.length).toBeGreaterThan(0);

        // 워크플로우 인스턴스가 메트릭에 반영되었는지 확인
        const latestMetrics = history[history.length - 1];
        expect(latestMetrics.workflowInstances.total).toBeGreaterThan(0);

        console.log('[Test] Latest metrics:', {
            total: latestMetrics.workflowInstances.total,
            running: latestMetrics.workflowInstances.running,
            completed: latestMetrics.workflowInstances.completed
        });
    });

    it('should handle client reconnection', (done) => {
        client = new MonitoringDashboardClient({
            url: `ws://127.0.0.1:${dashboardPort}`,
            reconnectInterval: 1000,
            maxReconnectAttempts: 2
        });

        let connectionCount = 0;
        let disconnectionCount = 0;

        client.on('connected', () => {
            connectionCount++;
            console.log(`[Test] Connection ${connectionCount}`);

            if (connectionCount === 1) {
                // 첫 번째 연결 후 의도적으로 연결 해제
                setTimeout(() => {
                    (client as any).socket?.close();
                }, 500);
            } else if (connectionCount === 2) {
                // 재연결 성공
                console.log('[Test] Reconnection successful');
                client.disconnect();
                done();
            }
        });

        client.on('disconnected', () => {
            disconnectionCount++;
            console.log(`[Test] Disconnection ${disconnectionCount}`);
        });

        client.on('error', (error) => {
            console.error('[Test] Client error:', error);
            // 에러는 예상될 수 있으므로 테스트를 실패시키지 않음
        });

        client.connect().catch(done);
    }, 15000);
});