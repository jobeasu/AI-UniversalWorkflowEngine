/**
 * ProductionOptimizer.ts
 * 프로덕션 환경 최적화 관리자
 * 성능 최적화, 리소스 관리, 배포 최적화를 담당
 */

import { EventEmitter } from 'events';

export interface OptimizationConfig {
    performance: {
        enableCaching: boolean;
        cacheSize: number;
        cacheTTL: number;
        enableCompression: boolean;
        compressionLevel: number;
        enableMinification: boolean;
        enableTreeShaking: boolean;
        enableCodeSplitting: boolean;
        bundleAnalysis: boolean;
    };
    resources: {
        maxMemoryUsage: number; // MB
        maxCpuUsage: number; // percentage
        maxConcurrentTasks: number;
        enableResourceMonitoring: boolean;
        enableAutoScaling: boolean;
        scaleThresholds: {
            scaleUpMemory: number;
            scaleUpCpu: number;
            scaleDownMemory: number;
            scaleDownCpu: number;
        };
    };
    deployment: {
        enableRollback: boolean;
        maxRollbackVersions: number;
        healthCheckInterval: number;
        deploymentStrategy: 'blue-green' | 'canary' | 'rolling';
        canaryPercentage?: number;
        rollingUpdateBatchSize?: number;
        enablePrewarm: boolean;
    };
    monitoring: {
        enableMetrics: boolean;
        metricsInterval: number;
        enableAlerting: boolean;
        alertThresholds: {
            errorRate: number;
            responseTime: number;
            memoryUsage: number;
            cpuUsage: number;
        };
    };
}

export interface PerformanceMetrics {
    timestamp: Date;
    memory: {
        used: number;
        total: number;
        percentage: number;
        heapUsed: number;
        heapTotal: number;
    };
    cpu: {
        usage: number;
        loadAverage: number[];
    };
    network: {
        bytesIn: number;
        bytesOut: number;
        connections: number;
        latency: number;
    };
    application: {
        requestsPerSecond: number;
        averageResponseTime: number;
        errorRate: number;
        activeUsers: number;
        queueSize: number;
    };
    cache: {
        hitRate: number;
        missRate: number;
        size: number;
        evictions: number;
    };
}

export interface OptimizationTask {
    id: string;
    type: 'performance' | 'resource' | 'deployment' | 'monitoring';
    priority: 'low' | 'medium' | 'high' | 'critical';
    description: string;
    config: any;
    status: 'pending' | 'running' | 'completed' | 'failed';
    progress: number;
    startTime?: Date;
    endTime?: Date;
    result?: any;
    error?: string;
}

export interface DeploymentPlan {
    id: string;
    version: string;
    strategy: OptimizationConfig['deployment']['deploymentStrategy'];
    stages: Array<{
        name: string;
        description: string;
        duration: number;
        tasks: string[];
        healthChecks: string[];
        rollbackTriggers: string[];
    }>;
    estimatedDuration: number;
    rollbackPlan?: {
        previousVersion: string;
        rollbackSteps: string[];
        estimatedRollbackTime: number;
    };
}

export interface ResourceAllocation {
    workflowId: string;
    memory: number;
    cpu: number;
    priority: number;
    estimatedDuration: number;
    actualDuration?: number;
    resourceUsage: {
        peakMemory: number;
        avgCpu: number;
        networkIO: number;
    };
}

export interface OptimizationReport {
    period: {
        start: Date;
        end: Date;
    };
    summary: {
        totalOptimizations: number;
        successfulOptimizations: number;
        failedOptimizations: number;
        averageImprovementPercentage: number;
        resourceSavings: {
            memory: number;
            cpu: number;
            network: number;
            cost: number;
        };
    };
    performanceImprovements: {
        responseTimeImprovement: number;
        throughputImprovement: number;
        errorRateReduction: number;
        cacheHitRateImprovement: number;
    };
    recommendations: Array<{
        category: string;
        priority: 'low' | 'medium' | 'high';
        description: string;
        expectedImpact: string;
        implementationComplexity: 'low' | 'medium' | 'high';
    }>;
}

export class ProductionOptimizer extends EventEmitter {
    private config: OptimizationConfig;
    private tasks: Map<string, OptimizationTask> = new Map();
    private metrics: PerformanceMetrics[] = [];
    private resourceAllocations: Map<string, ResourceAllocation> = new Map();
    private deploymentHistory: DeploymentPlan[] = [];
    private isRunning = false;
    private optimizationTimer?: NodeJS.Timeout;
    private monitoringTimer?: NodeJS.Timeout;
    private cache: Map<string, any> = new Map();
    private alerts: Array<{
        id: string;
        type: string;
        message: string;
        severity: 'info' | 'warning' | 'error' | 'critical';
        timestamp: Date;
        resolved: boolean;
    }> = [];

    constructor(config: Partial<OptimizationConfig> = {}) {
        super();
        this.config = this.mergeWithDefaults(config);
        this.setupEventHandlers();
    }

    /**
     * 기본 설정과 병합
     */
    private mergeWithDefaults(config: Partial<OptimizationConfig>): OptimizationConfig {
        return {
            performance: {
                enableCaching: true,
                cacheSize: 100 * 1024 * 1024, // 100MB
                cacheTTL: 3600000, // 1시간
                enableCompression: true,
                compressionLevel: 6,
                enableMinification: true,
                enableTreeShaking: true,
                enableCodeSplitting: true,
                bundleAnalysis: true,
                ...config.performance
            },
            resources: {
                maxMemoryUsage: 1024, // 1GB
                maxCpuUsage: 80, // 80%
                maxConcurrentTasks: 10,
                enableResourceMonitoring: true,
                enableAutoScaling: true,
                scaleThresholds: {
                    scaleUpMemory: 80,
                    scaleUpCpu: 75,
                    scaleDownMemory: 40,
                    scaleDownCpu: 30
                },
                ...config.resources
            },
            deployment: {
                enableRollback: true,
                maxRollbackVersions: 5,
                healthCheckInterval: 30000, // 30초
                deploymentStrategy: 'rolling',
                canaryPercentage: 10,
                rollingUpdateBatchSize: 2,
                enablePrewarm: true,
                ...config.deployment
            },
            monitoring: {
                enableMetrics: true,
                metricsInterval: 60000, // 1분
                enableAlerting: true,
                alertThresholds: {
                    errorRate: 5, // 5%
                    responseTime: 1000, // 1초
                    memoryUsage: 85, // 85%
                    cpuUsage: 80 // 80%
                },
                ...config.monitoring
            }
        };
    }

    /**
     * 최적화 시작
     */
    start(): void {
        if (this.isRunning) return;

        this.isRunning = true;

        // 모니터링 시작
        if (this.config.monitoring.enableMetrics) {
            this.startMonitoring();
        }

        // 최적화 작업 시작
        this.startOptimization();

        this.emit('optimizerStarted', {
            timestamp: new Date(),
            config: this.config
        });
    }

    /**
     * 최적화 중지
     */
    stop(): void {
        if (!this.isRunning) return;

        this.isRunning = false;

        if (this.optimizationTimer) {
            clearInterval(this.optimizationTimer);
            this.optimizationTimer = undefined;
        }

        if (this.monitoringTimer) {
            clearInterval(this.monitoringTimer);
            this.monitoringTimer = undefined;
        }

        this.emit('optimizerStopped', {
            timestamp: new Date()
        });
    }

    /**
     * 모니터링 시작
     */
    private startMonitoring(): void {
        this.monitoringTimer = setInterval(async () => {
            const metrics = await this.collectMetrics();
            this.metrics.push(metrics);

            // 메트릭 히스토리 제한
            if (this.metrics.length > 1000) {
                this.metrics.splice(0, this.metrics.length - 1000);
            }

            // 알림 확인
            this.checkAlerts(metrics);

            this.emit('metricsCollected', { metrics });
        }, this.config.monitoring.metricsInterval);
    }

    /**
     * 최적화 작업 시작
     */
    private startOptimization(): void {
        this.optimizationTimer = setInterval(() => {
            this.runOptimizationCycle();
        }, 300000); // 5분마다

        // 즉시 첫 번째 최적화 실행
        this.runOptimizationCycle();
    }

    /**
     * 최적화 사이클 실행
     */
    private async runOptimizationCycle(): Promise<void> {
        try {
            // 1. 성능 분석
            const performanceAnalysis = await this.analyzePerformance();
            
            // 2. 리소스 분석
            const resourceAnalysis = await this.analyzeResources();
            
            // 3. 최적화 작업 생성
            const optimizationTasks = this.generateOptimizationTasks(
                performanceAnalysis,
                resourceAnalysis
            );

            // 4. 최적화 작업 실행
            for (const task of optimizationTasks) {
                await this.executeOptimizationTask(task);
            }

            this.emit('optimizationCycleCompleted', {
                timestamp: new Date(),
                tasksExecuted: optimizationTasks.length,
                performanceAnalysis,
                resourceAnalysis
            });
        } catch (error) {
            this.emit('optimizationError', {
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date()
            });
        }
    }

    /**
     * 메트릭 수집
     */
    private async collectMetrics(): Promise<PerformanceMetrics> {
        // 실제 환경에서는 시스템 API를 통해 메트릭 수집
        // 여기서는 시뮬레이션된 데이터 제공
        
        const variance = () => 0.9 + Math.random() * 0.2; // ±10% 변동

        return {
            timestamp: new Date(),
            memory: {
                used: Math.floor(200 + Math.random() * 300) * variance(), // 200-500MB
                total: 1024,
                percentage: Math.floor((200 + Math.random() * 300) / 1024 * 100) * variance(),
                heapUsed: Math.floor(100 + Math.random() * 150) * variance(),
                heapTotal: 512
            },
            cpu: {
                usage: Math.floor(20 + Math.random() * 40) * variance(), // 20-60%
                loadAverage: [
                    Math.random() * 2,
                    Math.random() * 2,
                    Math.random() * 2
                ]
            },
            network: {
                bytesIn: Math.floor(1024 * 1024 * (0.5 + Math.random() * 2)) * variance(), // 0.5-2.5MB/s
                bytesOut: Math.floor(1024 * 512 * (0.5 + Math.random() * 1.5)) * variance(), // 0.25-1MB/s
                connections: Math.floor(10 + Math.random() * 90),
                latency: Math.floor(10 + Math.random() * 40) * variance() // 10-50ms
            },
            application: {
                requestsPerSecond: Math.floor(50 + Math.random() * 150) * variance(),
                averageResponseTime: Math.floor(100 + Math.random() * 300) * variance(),
                errorRate: Math.random() * 5 * variance(), // 0-5%
                activeUsers: Math.floor(100 + Math.random() * 400),
                queueSize: Math.floor(Math.random() * 20)
            },
            cache: {
                hitRate: Math.floor(80 + Math.random() * 15) * variance(), // 80-95%
                missRate: Math.floor(5 + Math.random() * 15) * variance(), // 5-20%
                size: Math.floor(this.config.performance.cacheSize * (0.3 + Math.random() * 0.4)), // 30-70% full
                evictions: Math.floor(Math.random() * 10)
            }
        };
    }

    /**
     * 성능 분석
     */
    private async analyzePerformance(): Promise<{
        averageResponseTime: number;
        errorRate: number;
        throughput: number;
        cacheEfficiency: number;
        bottlenecks: string[];
        recommendations: string[];
    }> {
        const recentMetrics = this.metrics.slice(-10); // 최근 10개 메트릭
        
        if (recentMetrics.length === 0) {
            return {
                averageResponseTime: 0,
                errorRate: 0,
                throughput: 0,
                cacheEfficiency: 0,
                bottlenecks: [],
                recommendations: []
            };
        }

        const avgResponseTime = recentMetrics.reduce((sum, m) => sum + m.application.averageResponseTime, 0) / recentMetrics.length;
        const avgErrorRate = recentMetrics.reduce((sum, m) => sum + m.application.errorRate, 0) / recentMetrics.length;
        const avgThroughput = recentMetrics.reduce((sum, m) => sum + m.application.requestsPerSecond, 0) / recentMetrics.length;
        const avgCacheHitRate = recentMetrics.reduce((sum, m) => sum + m.cache.hitRate, 0) / recentMetrics.length;

        const bottlenecks: string[] = [];
        const recommendations: string[] = [];

        // 병목 현상 분석
        if (avgResponseTime > this.config.monitoring.alertThresholds.responseTime) {
            bottlenecks.push('High response time');
            recommendations.push('Consider optimizing slow queries or enabling caching');
        }

        if (avgErrorRate > this.config.monitoring.alertThresholds.errorRate) {
            bottlenecks.push('High error rate');
            recommendations.push('Review error logs and improve error handling');
        }

        if (avgCacheHitRate < 80) {
            bottlenecks.push('Low cache efficiency');
            recommendations.push('Review cache strategy and increase cache size or TTL');
        }

        const avgMemoryUsage = recentMetrics.reduce((sum, m) => sum + m.memory.percentage, 0) / recentMetrics.length;
        if (avgMemoryUsage > this.config.monitoring.alertThresholds.memoryUsage) {
            bottlenecks.push('High memory usage');
            recommendations.push('Consider memory optimization or scaling up');
        }

        return {
            averageResponseTime: avgResponseTime,
            errorRate: avgErrorRate,
            throughput: avgThroughput,
            cacheEfficiency: avgCacheHitRate,
            bottlenecks,
            recommendations
        };
    }

    /**
     * 리소스 분석
     */
    private async analyzeResources(): Promise<{
        memoryUtilization: number;
        cpuUtilization: number;
        networkUtilization: number;
        resourceBottlenecks: string[];
        scalingRecommendations: string[];
    }> {
        const recentMetrics = this.metrics.slice(-10);
        
        if (recentMetrics.length === 0) {
            return {
                memoryUtilization: 0,
                cpuUtilization: 0,
                networkUtilization: 0,
                resourceBottlenecks: [],
                scalingRecommendations: []
            };
        }

        const avgMemoryUtil = recentMetrics.reduce((sum, m) => sum + m.memory.percentage, 0) / recentMetrics.length;
        const avgCpuUtil = recentMetrics.reduce((sum, m) => sum + m.cpu.usage, 0) / recentMetrics.length;
        const avgNetworkUtil = recentMetrics.reduce((sum, m) => sum + (m.network.bytesIn + m.network.bytesOut), 0) / recentMetrics.length;

        const resourceBottlenecks: string[] = [];
        const scalingRecommendations: string[] = [];

        // 리소스 병목 분석
        if (avgMemoryUtil > this.config.resources.scaleThresholds.scaleUpMemory) {
            resourceBottlenecks.push('Memory pressure');
            scalingRecommendations.push('Scale up memory or optimize memory usage');
        }

        if (avgCpuUtil > this.config.resources.scaleThresholds.scaleUpCpu) {
            resourceBottlenecks.push('CPU pressure');
            scalingRecommendations.push('Scale up CPU or optimize CPU-intensive operations');
        }

        if (avgNetworkUtil > 10 * 1024 * 1024) { // 10MB/s
            resourceBottlenecks.push('Network pressure');
            scalingRecommendations.push('Consider CDN or network optimization');
        }

        // 스케일 다운 기회 분석
        if (avgMemoryUtil < this.config.resources.scaleThresholds.scaleDownMemory &&
            avgCpuUtil < this.config.resources.scaleThresholds.scaleDownCpu) {
            scalingRecommendations.push('Consider scaling down to reduce costs');
        }

        return {
            memoryUtilization: avgMemoryUtil,
            cpuUtilization: avgCpuUtil,
            networkUtilization: avgNetworkUtil,
            resourceBottlenecks,
            scalingRecommendations
        };
    }

    /**
     * 최적화 작업 생성
     */
    private generateOptimizationTasks(
        performanceAnalysis: any,
        resourceAnalysis: any
    ): OptimizationTask[] {
        const tasks: OptimizationTask[] = [];

        // 캐시 최적화
        if (performanceAnalysis.cacheEfficiency < 80) {
            tasks.push({
                id: `cache-optimization-${Date.now()}`,
                type: 'performance',
                priority: 'high',
                description: 'Optimize cache configuration',
                config: {
                    action: 'adjustCacheSize',
                    newSize: this.config.performance.cacheSize * 1.2,
                    newTTL: this.config.performance.cacheTTL * 1.1
                },
                status: 'pending',
                progress: 0
            });
        }

        // 메모리 최적화
        if (resourceAnalysis.memoryUtilization > 80) {
            tasks.push({
                id: `memory-optimization-${Date.now()}`,
                type: 'resource',
                priority: 'high',
                description: 'Optimize memory usage',
                config: {
                    action: 'memoryCleanup',
                    enableGarbageCollection: true,
                    clearUnusedCache: true
                },
                status: 'pending',
                progress: 0
            });
        }

        // 성능 최적화
        if (performanceAnalysis.averageResponseTime > this.config.monitoring.alertThresholds.responseTime) {
            tasks.push({
                id: `performance-optimization-${Date.now()}`,
                type: 'performance',
                priority: 'medium',
                description: 'Optimize response time',
                config: {
                    action: 'optimizeQueries',
                    enableQueryCaching: true,
                    optimizeIndexes: true
                },
                status: 'pending',
                progress: 0
            });
        }

        return tasks;
    }

    /**
     * 최적화 작업 실행
     */
    private async executeOptimizationTask(task: OptimizationTask): Promise<void> {
        this.tasks.set(task.id, task);
        
        task.status = 'running';
        task.startTime = new Date();
        task.progress = 0;

        this.emit('optimizationTaskStarted', { task });

        try {
            switch (task.config.action) {
                case 'adjustCacheSize':
                    await this.optimizeCache(task);
                    break;
                case 'memoryCleanup':
                    await this.optimizeMemory(task);
                    break;
                case 'optimizeQueries':
                    await this.optimizePerformance(task);
                    break;
                default:
                    throw new Error(`Unknown optimization action: ${task.config.action}`);
            }

            task.status = 'completed';
            task.progress = 100;
            task.endTime = new Date();

            this.emit('optimizationTaskCompleted', { task });
        } catch (error) {
            task.status = 'failed';
            task.error = error instanceof Error ? error.message : 'Unknown error';
            task.endTime = new Date();

            this.emit('optimizationTaskFailed', { task, error });
        }
    }

    /**
     * 캐시 최적화
     */
    private async optimizeCache(task: OptimizationTask): Promise<void> {
        const { newSize, newTTL } = task.config;
        
        // 시뮬레이션된 캐시 최적화
        await this.delay(2000); // 2초 지연
        task.progress = 50;

        // 캐시 크기 조정
        if (newSize) {
            this.config.performance.cacheSize = newSize;
        }

        // TTL 조정
        if (newTTL) {
            this.config.performance.cacheTTL = newTTL;
        }

        // 캐시 정리
        if (this.cache.size > newSize / 1024) { // 대략적인 계산
            const keysToDelete = Array.from(this.cache.keys()).slice(0, this.cache.size / 2);
            keysToDelete.forEach(key => this.cache.delete(key));
        }

        task.progress = 100;
        task.result = {
            newCacheSize: newSize,
            newCacheTTL: newTTL,
            clearedEntries: this.cache.size
        };
    }

    /**
     * 메모리 최적화
     */
    private async optimizeMemory(task: OptimizationTask): Promise<void> {
        const { enableGarbageCollection, clearUnusedCache } = task.config;
        
        await this.delay(3000); // 3초 지연
        task.progress = 30;

        let freedMemory = 0;

        // 가비지 컬렉션 강제 실행
        if (enableGarbageCollection && global.gc) {
            global.gc();
            freedMemory += 10; // MB (시뮬레이션)
            task.progress = 60;
        }

        // 사용하지 않는 캐시 정리
        if (clearUnusedCache) {
            const sizeBefore = this.cache.size;
            // 오래된 캐시 엔트리 제거 (실제로는 더 정교한 로직 필요)
            const keysToDelete = Array.from(this.cache.keys()).slice(0, sizeBefore / 3);
            keysToDelete.forEach(key => this.cache.delete(key));
            
            const freedEntries = sizeBefore - this.cache.size;
            freedMemory += freedEntries * 0.001; // 대략적인 계산
            task.progress = 90;
        }

        task.progress = 100;
        task.result = {
            freedMemoryMB: freedMemory,
            gcExecuted: enableGarbageCollection,
            cacheEntriesCleared: clearUnusedCache
        };
    }

    /**
     * 성능 최적화
     */
    private async optimizePerformance(task: OptimizationTask): Promise<void> {
        const { enableQueryCaching, optimizeIndexes } = task.config;
        
        await this.delay(4000); // 4초 지연
        task.progress = 25;

        const optimizations: string[] = [];

        // 쿼리 캐싱 활성화
        if (enableQueryCaching) {
            // 시뮬레이션된 쿼리 캐싱 최적화
            optimizations.push('Query caching enabled');
            task.progress = 50;
        }

        // 인덱스 최적화
        if (optimizeIndexes) {
            // 시뮬레이션된 인덱스 최적화
            optimizations.push('Database indexes optimized');
            task.progress = 75;
        }

        task.progress = 100;
        task.result = {
            optimizations,
            estimatedImprovementPercent: 15 + Math.random() * 10 // 15-25% 개선
        };
    }

    /**
     * 알림 확인
     */
    private checkAlerts(metrics: PerformanceMetrics): void {
        const alerts: typeof this.alerts = [];

        // 메모리 사용률 알림
        if (metrics.memory.percentage > this.config.monitoring.alertThresholds.memoryUsage) {
            alerts.push({
                id: `memory-alert-${Date.now()}`,
                type: 'memory',
                message: `High memory usage: ${metrics.memory.percentage.toFixed(1)}%`,
                severity: metrics.memory.percentage > 90 ? 'critical' : 'warning',
                timestamp: new Date(),
                resolved: false
            });
        }

        // CPU 사용률 알림
        if (metrics.cpu.usage > this.config.monitoring.alertThresholds.cpuUsage) {
            alerts.push({
                id: `cpu-alert-${Date.now()}`,
                type: 'cpu',
                message: `High CPU usage: ${metrics.cpu.usage.toFixed(1)}%`,
                severity: metrics.cpu.usage > 90 ? 'critical' : 'warning',
                timestamp: new Date(),
                resolved: false
            });
        }

        // 에러율 알림
        if (metrics.application.errorRate > this.config.monitoring.alertThresholds.errorRate) {
            alerts.push({
                id: `error-rate-alert-${Date.now()}`,
                type: 'error_rate',
                message: `High error rate: ${metrics.application.errorRate.toFixed(2)}%`,
                severity: metrics.application.errorRate > 10 ? 'critical' : 'error',
                timestamp: new Date(),
                resolved: false
            });
        }

        // 응답 시간 알림
        if (metrics.application.averageResponseTime > this.config.monitoring.alertThresholds.responseTime) {
            alerts.push({
                id: `response-time-alert-${Date.now()}`,
                type: 'response_time',
                message: `Slow response time: ${metrics.application.averageResponseTime}ms`,
                severity: metrics.application.averageResponseTime > 2000 ? 'error' : 'warning',
                timestamp: new Date(),
                resolved: false
            });
        }

        if (alerts.length > 0) {
            this.alerts.push(...alerts);
            this.emit('alertsTriggered', { alerts, metrics });
        }
    }

    /**
     * 배포 계획 생성
     */
    createDeploymentPlan(version: string, strategy?: OptimizationConfig['deployment']['deploymentStrategy']): DeploymentPlan {
        const deploymentStrategy = strategy || this.config.deployment.deploymentStrategy;
        const planId = `deploy-${version}-${Date.now()}`;

        const plan: DeploymentPlan = {
            id: planId,
            version,
            strategy: deploymentStrategy,
            stages: [],
            estimatedDuration: 0,
            rollbackPlan: this.config.deployment.enableRollback ? {
                previousVersion: this.deploymentHistory[0]?.version || '1.0.0',
                rollbackSteps: [
                    'Stop new version',
                    'Route traffic to previous version',
                    'Verify rollback success',
                    'Clean up failed deployment'
                ],
                estimatedRollbackTime: 300000 // 5분
            } : undefined
        };

        // 배포 전략에 따른 단계 설정
        switch (deploymentStrategy) {
            case 'blue-green':
                plan.stages = [
                    {
                        name: 'Prepare Green Environment',
                        description: 'Deploy new version to green environment',
                        duration: 180000, // 3분
                        tasks: ['deploy_green', 'run_tests', 'warm_up'],
                        healthChecks: ['health_check', 'smoke_test'],
                        rollbackTriggers: ['deployment_failure', 'health_check_failure']
                    },
                    {
                        name: 'Switch Traffic',
                        description: 'Route traffic from blue to green',
                        duration: 60000, // 1분
                        tasks: ['switch_traffic', 'monitor_metrics'],
                        healthChecks: ['traffic_validation', 'error_rate_check'],
                        rollbackTriggers: ['high_error_rate', 'performance_degradation']
                    },
                    {
                        name: 'Cleanup Blue Environment',
                        description: 'Decommission old version',
                        duration: 120000, // 2분
                        tasks: ['cleanup_blue', 'update_monitoring'],
                        healthChecks: ['final_validation'],
                        rollbackTriggers: []
                    }
                ];
                break;

            case 'canary':
                plan.stages = [
                    {
                        name: 'Canary Deployment',
                        description: `Deploy to ${this.config.deployment.canaryPercentage}% of traffic`,
                        duration: 300000, // 5분
                        tasks: ['deploy_canary', 'route_canary_traffic'],
                        healthChecks: ['canary_health_check', 'metrics_comparison'],
                        rollbackTriggers: ['canary_failure', 'metrics_degradation']
                    },
                    {
                        name: 'Full Deployment',
                        description: 'Deploy to all traffic',
                        duration: 240000, // 4분
                        tasks: ['scale_up_canary', 'full_traffic_switch'],
                        healthChecks: ['full_health_check', 'performance_validation'],
                        rollbackTriggers: ['deployment_failure', 'performance_issues']
                    }
                ];
                break;

            case 'rolling':
                const batchSize = this.config.deployment.rollingUpdateBatchSize || 2;
                plan.stages = [
                    {
                        name: 'Rolling Update',
                        description: `Update ${batchSize} instances at a time`,
                        duration: 420000, // 7분
                        tasks: ['rolling_update', 'health_checks', 'traffic_validation'],
                        healthChecks: ['instance_health', 'service_availability'],
                        rollbackTriggers: ['instance_failure', 'service_disruption']
                    }
                ];
                break;
        }

        plan.estimatedDuration = plan.stages.reduce((total, stage) => total + stage.duration, 0);
        
        this.deploymentHistory.unshift(plan);
        // 최대 히스토리 수 제한
        if (this.deploymentHistory.length > this.config.deployment.maxRollbackVersions) {
            this.deploymentHistory.splice(this.config.deployment.maxRollbackVersions);
        }

        return plan;
    }

    /**
     * 리소스 할당
     */
    allocateResources(workflowId: string, requirements: {
        memory: number;
        cpu: number;
        priority: number;
        estimatedDuration: number;
    }): boolean {
        // 현재 리소스 사용량 확인
        const currentMemoryUsage = Array.from(this.resourceAllocations.values())
            .reduce((total, allocation) => total + allocation.memory, 0);
        
        const currentCpuUsage = Array.from(this.resourceAllocations.values())
            .reduce((total, allocation) => total + allocation.cpu, 0);

        // 리소스 할당 가능 여부 확인
        if (currentMemoryUsage + requirements.memory > this.config.resources.maxMemoryUsage ||
            currentCpuUsage + requirements.cpu > this.config.resources.maxCpuUsage) {
            
            // 우선순위가 낮은 작업을 정리할 수 있는지 확인
            const lowPriorityAllocations = Array.from(this.resourceAllocations.values())
                .filter(allocation => allocation.priority < requirements.priority)
                .sort((a, b) => a.priority - b.priority);

            let freedMemory = 0;
            let freedCpu = 0;
            
            for (const allocation of lowPriorityAllocations) {
                freedMemory += allocation.memory;
                freedCpu += allocation.cpu;
                
                if (currentMemoryUsage - freedMemory + requirements.memory <= this.config.resources.maxMemoryUsage &&
                    currentCpuUsage - freedCpu + requirements.cpu <= this.config.resources.maxCpuUsage) {
                    // 낮은 우선순위 작업들을 중단하고 리소스 할당
                    for (const alloc of lowPriorityAllocations.slice(0, lowPriorityAllocations.indexOf(allocation) + 1)) {
                        this.resourceAllocations.delete(alloc.workflowId);
                    }
                    break;
                }
            }

            // 여전히 리소스가 부족한 경우
            if (currentMemoryUsage - freedMemory + requirements.memory > this.config.resources.maxMemoryUsage ||
                currentCpuUsage - freedCpu + requirements.cpu > this.config.resources.maxCpuUsage) {
                return false;
            }
        }

        // 리소스 할당
        const allocation: ResourceAllocation = {
            workflowId,
            memory: requirements.memory,
            cpu: requirements.cpu,
            priority: requirements.priority,
            estimatedDuration: requirements.estimatedDuration,
            resourceUsage: {
                peakMemory: 0,
                avgCpu: 0,
                networkIO: 0
            }
        };

        this.resourceAllocations.set(workflowId, allocation);

        this.emit('resourceAllocated', {
            workflowId,
            allocation,
            timestamp: new Date()
        });

        return true;
    }

    /**
     * 리소스 해제
     */
    deallocateResources(workflowId: string): void {
        const allocation = this.resourceAllocations.get(workflowId);
        if (allocation) {
            this.resourceAllocations.delete(workflowId);
            
            this.emit('resourceDeallocated', {
                workflowId,
                allocation,
                timestamp: new Date()
            });
        }
    }

    /**
     * 최적화 보고서 생성
     */
    generateOptimizationReport(startDate: Date, endDate: Date): OptimizationReport {
        const reportTasks = Array.from(this.tasks.values())
            .filter(task => task.startTime && task.startTime >= startDate && task.startTime <= endDate);

        const successfulTasks = reportTasks.filter(task => task.status === 'completed');
        const failedTasks = reportTasks.filter(task => task.status === 'failed');

        // 성능 개선 계산 (시뮬레이션)
        const performanceImprovements = {
            responseTimeImprovement: successfulTasks.length * 5, // 5% per optimization
            throughputImprovement: successfulTasks.length * 3, // 3% per optimization
            errorRateReduction: successfulTasks.length * 2, // 2% per optimization
            cacheHitRateImprovement: successfulTasks.length * 1 // 1% per optimization
        };

        const recommendations = [
            {
                category: 'Performance',
                priority: 'high' as const,
                description: 'Implement database connection pooling',
                expectedImpact: '20% reduction in response time',
                implementationComplexity: 'medium' as const
            },
            {
                category: 'Resource',
                priority: 'medium' as const,
                description: 'Enable auto-scaling for peak hours',
                expectedImpact: '30% cost reduction during off-peak',
                implementationComplexity: 'low' as const
            },
            {
                category: 'Cache',
                priority: 'high' as const,
                description: 'Implement distributed caching',
                expectedImpact: '40% improvement in cache hit rate',
                implementationComplexity: 'high' as const
            }
        ];

        return {
            period: { start: startDate, end: endDate },
            summary: {
                totalOptimizations: reportTasks.length,
                successfulOptimizations: successfulTasks.length,
                failedOptimizations: failedTasks.length,
                averageImprovementPercentage: successfulTasks.length > 0 ? 
                    successfulTasks.reduce((sum, task) => sum + (task.result?.estimatedImprovementPercent || 0), 0) / successfulTasks.length : 0,
                resourceSavings: {
                    memory: successfulTasks.length * 50, // MB
                    cpu: successfulTasks.length * 10, // %
                    network: successfulTasks.length * 100, // KB/s
                    cost: successfulTasks.length * 25 // USD
                }
            },
            performanceImprovements,
            recommendations
        };
    }

    /**
     * 설정 업데이트
     */
    updateConfig(newConfig: Partial<OptimizationConfig>): void {
        const oldConfig = { ...this.config };
        this.config = this.mergeWithDefaults(newConfig);

        this.emit('configUpdated', {
            oldConfig,
            newConfig: this.config,
            timestamp: new Date()
        });

        // 모니터링 간격이 변경된 경우 타이머 재설정
        if (newConfig.monitoring?.metricsInterval && this.monitoringTimer) {
            clearInterval(this.monitoringTimer);
            this.startMonitoring();
        }
    }

    /**
     * 현재 메트릭 조회
     */
    getCurrentMetrics(): PerformanceMetrics | undefined {
        return this.metrics[this.metrics.length - 1];
    }

    /**
     * 작업 상태 조회
     */
    getTaskStatus(taskId: string): OptimizationTask | undefined {
        return this.tasks.get(taskId);
    }

    /**
     * 활성 알림 조회
     */
    getActiveAlerts(): typeof this.alerts {
        return this.alerts.filter(alert => !alert.resolved);
    }

    /**
     * 리소스 할당 현황 조회
     */
    getResourceAllocation(): {
        totalMemory: number;
        usedMemory: number;
        totalCpu: number;
        usedCpu: number;
        activeAllocations: number;
    } {
        const allocations = Array.from(this.resourceAllocations.values());
        const usedMemory = allocations.reduce((sum, alloc) => sum + alloc.memory, 0);
        const usedCpu = allocations.reduce((sum, alloc) => sum + alloc.cpu, 0);

        return {
            totalMemory: this.config.resources.maxMemoryUsage,
            usedMemory,
            totalCpu: this.config.resources.maxCpuUsage,
            usedCpu,
            activeAllocations: allocations.length
        };
    }

    /**
     * 이벤트 핸들러 설정
     */
    private setupEventHandlers(): void {
        // 자동 최적화 트리거
        this.on('alertsTriggered', (data) => {
            const criticalAlerts = data.alerts.filter((alert: any) => alert.severity === 'critical');
            if (criticalAlerts.length > 0) {
                // 즉시 최적화 실행
                this.runOptimizationCycle();
            }
        });
    }

    /**
     * 지연 유틸리티
     */
    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * 리소스 정리
     */
    destroy(): void {
        this.stop();
        this.removeAllListeners();
        this.tasks.clear();
        this.metrics.length = 0;
        this.resourceAllocations.clear();
        this.deploymentHistory.length = 0;
        this.cache.clear();
        this.alerts.length = 0;
    }
}