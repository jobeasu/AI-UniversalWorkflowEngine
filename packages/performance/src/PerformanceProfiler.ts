import { EventEmitter } from 'events';
import { Logger } from './utils/SimpleLogger';

/**
 * 시스템 메트릭 인터페이스
 */
export interface SystemMetrics {
    timestamp: Date;
    cpu: {
        usage: number;
        cores: number;
        frequency: number;
        temperature?: number;
    };
    memory: {
        total: number;
        used: number;
        free: number;
        usage: number;
    };
    disk: {
        total: number;
        used: number;
        free: number;
        usage: number;
        iops?: {
            read: number;
            write: number;
        };
    };
    network: {
        rx: number;
        tx: number;
    };
    process: {
        pid: number;
        cpu: number;
        memory: number;
        uptime: number;
    };
}

/**
 * 성능 프로파일 인터페이스
 */
export interface PerformanceProfile {
    id: string;
    name: string;
    startTime: Date;
    endTime?: Date;
    duration?: number;
    metrics: SystemMetrics[];
    bottlenecks: Bottleneck[];
    recommendations: string[];
}

/**
 * 병목현상 정보 인터페이스
 */
export interface Bottleneck {
    type: 'cpu' | 'memory' | 'disk' | 'network';
    severity: 'low' | 'medium' | 'high' | 'critical';
    description: string;
    value: number;
    threshold: number;
    timestamp: Date;
}

/**
 * PerformanceProfiler 설정 인터페이스
 */
export interface PerformanceProfilerConfig {
    monitoringInterval: number;
    enableCpuProfiling: boolean;
    enableMemoryProfiling: boolean;
    enableDiskProfiling: boolean;
    enableNetworkProfiling: boolean;
    enableProcessProfiling: boolean;
    maxHistorySize: number;
    thresholds: {
        cpu: number;
        memory: number;
        disk: number;
        networkLatency: number;
    };
}

/**
 * PerformanceProfiler 클래스
 * 시스템 성능을 모니터링하고 프로파일링합니다.
 */
export class PerformanceProfiler extends EventEmitter {
    private config: PerformanceProfilerConfig;
    private logger: Logger;
    private isRunning: boolean = false;
    private monitoringInterval?: NodeJS.Timeout;
    private metricsHistory: SystemMetrics[] = [];
    private activeProfiles: Map<string, PerformanceProfile> = new Map();
    private startTime: number = Date.now();

    constructor(config: Partial<PerformanceProfilerConfig> = {}) {
        super();
        
        this.config = {
            monitoringInterval: 5000,
            enableCpuProfiling: true,
            enableMemoryProfiling: true,
            enableDiskProfiling: true,
            enableNetworkProfiling: true,
            enableProcessProfiling: true,
            maxHistorySize: 1000,
            thresholds: {
                cpu: 80,
                memory: 85,
                disk: 90,
                networkLatency: 1000
            },
            ...config
        };

        this.logger = new Logger('PerformanceProfiler');
        this.logger.info('PerformanceProfiler 초기화 완료');
    }

    /**
     * 성능 모니터링을 시작합니다.
     */
    public start(): void {
        if (this.isRunning) {
            this.logger.warn('성능 모니터링이 이미 실행 중입니다');
            return;
        }

        this.isRunning = true;
        this.startTime = Date.now();

        this.monitoringInterval = setInterval(async () => {
            try {
                const metrics = await this.collectMetrics();
                this.addMetrics(metrics);
                this.checkThresholds(metrics);
                this.emit('metrics', metrics);
            } catch (error) {
                this.logger.error('메트릭 수집 중 오류 발생:', error);
                this.emit('error', error);
            }
        }, this.config.monitoringInterval);

        this.logger.info('성능 모니터링을 시작했습니다');
        this.emit('started');
    }

    /**
     * 성능 모니터링을 중지합니다.
     */
    public stop(): void {
        if (!this.isRunning) {
            this.logger.warn('성능 모니터링이 실행 중이 아닙니다');
            return;
        }

        this.isRunning = false;

        if (this.monitoringInterval) {
            clearInterval(this.monitoringInterval);
            this.monitoringInterval = undefined;
        }

        this.logger.info('성능 모니터링을 중지했습니다');
        this.emit('stopped');
    }

    /**
     * 새로운 성능 프로파일을 시작합니다.
     */
    public startProfile(name: string): string {
        const profileId = `profile_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        const profile: PerformanceProfile = {
            id: profileId,
            name,
            startTime: new Date(),
            metrics: [],
            bottlenecks: [],
            recommendations: []
        };

        this.activeProfiles.set(profileId, profile);
        this.logger.info(`성능 프로파일 시작: ${name} (${profileId})`);
        this.emit('profileStarted', profile);

        return profileId;
    }

    /**
     * 성능 프로파일을 종료합니다.
     */
    public endProfile(profileId: string): PerformanceProfile | null {
        const profile = this.activeProfiles.get(profileId);
        if (!profile) {
            this.logger.warn(`프로파일을 찾을 수 없습니다: ${profileId}`);
            return null;
        }

        profile.endTime = new Date();
        profile.duration = profile.endTime.getTime() - profile.startTime.getTime();
        profile.metrics = this.getRecentMetrics(Math.ceil(profile.duration / this.config.monitoringInterval));
        profile.bottlenecks = this.analyzeBottlenecks(profile.metrics);
        profile.recommendations = this.generateRecommendations(profile.bottlenecks);

        this.activeProfiles.delete(profileId);
        this.logger.info(`성능 프로파일 종료: ${profile.name} (${profileId})`);
        this.emit('profileEnded', profile);

        return profile;
    }

    /**
     * 시스템 메트릭을 수집합니다.
     */
    private async collectMetrics(): Promise<SystemMetrics> {
        try {
            const timestamp = new Date();
            
            // 모킹된 시스템 정보 수집 (실제 환경에서는 systeminformation 라이브러리 사용)
            const mockCpuData = this.getMockCpuData();
            const mockMemoryData = this.getMockMemoryData();
            const mockDiskData = this.getMockDiskData();
            const mockNetworkData = this.getMockNetworkData();
            const mockProcessData = this.getMockProcessData();

            // 통합 메트릭 객체 생성
            const metrics: SystemMetrics = {
                timestamp,
                cpu: {
                    usage: mockCpuData.usage,
                    cores: mockCpuData.cores,
                    frequency: mockCpuData.frequency,
                    temperature: this.config.enableCpuProfiling ? mockCpuData.temperature : undefined
                },
                memory: {
                    total: mockMemoryData.total,
                    used: mockMemoryData.used,
                    free: mockMemoryData.free,
                    usage: mockMemoryData.usage
                },
                disk: {
                    total: mockDiskData.total,
                    used: mockDiskData.used,
                    free: mockDiskData.free,
                    usage: mockDiskData.usage,
                    iops: this.config.enableDiskProfiling ? mockDiskData.iops : undefined
                },
                network: this.config.enableNetworkProfiling ? {
                    rx: mockNetworkData.rx,
                    tx: mockNetworkData.tx
                } : { rx: 0, tx: 0 },
                process: this.config.enableProcessProfiling ? {
                    pid: process.pid,
                    cpu: mockProcessData.cpu,
                    memory: mockProcessData.memory,
                    uptime: process.uptime()
                } : {
                    pid: process.pid,
                    cpu: 0,
                    memory: 0,
                    uptime: process.uptime()
                }
            };

            return metrics;
        } catch (error) {
            this.logger.error('메트릭 수집 실패:', error);
            throw error;
        }
    }

    /**
     * 모킹된 CPU 데이터를 생성합니다.
     */
    private getMockCpuData() {
        const baseUsage = 20 + Math.random() * 60; // 20-80% 범위
        return {
            usage: baseUsage,
            cores: 8,
            frequency: 3800 + Math.random() * 200, // 3.8-4.0 GHz
            temperature: 45 + Math.random() * 30 // 45-75°C
        };
    }

    /**
     * 모킹된 메모리 데이터를 생성합니다.
     */
    private getMockMemoryData() {
        const total = 16 * 1024 * 1024 * 1024; // 16GB
        const used = total * (0.3 + Math.random() * 0.5); // 30-80% 사용
        const free = total - used;
        return {
            total,
            used,
            free,
            usage: (used / total) * 100
        };
    }

    /**
     * 모킹된 디스크 데이터를 생성합니다.
     */
    private getMockDiskData() {
        const total = 500 * 1024 * 1024 * 1024; // 500GB
        const used = total * (0.4 + Math.random() * 0.4); // 40-80% 사용
        const free = total - used;
        return {
            total,
            used,
            free,
            usage: (used / total) * 100,
            iops: {
                read: Math.random() * 1000, // Random read IOPS
                write: Math.random() * 500  // Random write IOPS
            }
        };
    }

    /**
     * 모킹된 네트워크 데이터를 생성합니다.
     */
    private getMockNetworkData() {
        return {
            rx: Math.random() * 10000000, // Random received bytes
            tx: Math.random() * 5000000   // Random transmitted bytes
        };
    }

    /**
     * 모킹된 프로세스 데이터를 생성합니다.
     */
    private getMockProcessData() {
        return {
            cpu: 5 + Math.random() * 15, // 5-20% CPU usage
            memory: 100 * 1024 * 1024 + Math.random() * 200 * 1024 * 1024 // 100-300MB
        };
    }

    /**
     * 메트릭을 히스토리에 추가합니다.
     */
    private addMetrics(metrics: SystemMetrics): void {
        this.metricsHistory.push(metrics);

        // 최대 히스토리 크기 초과 시 오래된 데이터 제거
        if (this.metricsHistory.length > this.config.maxHistorySize) {
            this.metricsHistory.shift();
        }
    }

    /**
     * 임계값을 확인하고 알림을 발생시킵니다.
     */
    private checkThresholds(metrics: SystemMetrics): void {
        const alerts: string[] = [];

        if (metrics.cpu.usage > this.config.thresholds.cpu) {
            alerts.push(`CPU 사용률이 높습니다: ${metrics.cpu.usage.toFixed(1)}%`);
        }

        if (metrics.memory.usage > this.config.thresholds.memory) {
            alerts.push(`메모리 사용률이 높습니다: ${metrics.memory.usage.toFixed(1)}%`);
        }

        if (metrics.disk.usage > this.config.thresholds.disk) {
            alerts.push(`디스크 사용률이 높습니다: ${metrics.disk.usage.toFixed(1)}%`);
        }

        if (alerts.length > 0) {
            this.emit('thresholdExceeded', {
                timestamp: metrics.timestamp,
                alerts,
                metrics
            });
        }
    }

    /**
     * 최근 메트릭을 반환합니다.
     */
    public getRecentMetrics(count: number = 10): SystemMetrics[] {
        return this.metricsHistory.slice(-count);
    }

    /**
     * 병목현상을 분석합니다.
     */
    private analyzeBottlenecks(metrics: SystemMetrics[]): Bottleneck[] {
        const bottlenecks: Bottleneck[] = [];

        if (metrics.length === 0) return bottlenecks;

        // CPU 병목현상 분석
        const avgCpuUsage = metrics.reduce((sum, m) => sum + m.cpu.usage, 0) / metrics.length;
        if (avgCpuUsage > this.config.thresholds.cpu) {
            bottlenecks.push({
                type: 'cpu',
                severity: avgCpuUsage > 95 ? 'critical' : avgCpuUsage > 85 ? 'high' : 'medium',
                description: `평균 CPU 사용률이 높습니다`,
                value: avgCpuUsage,
                threshold: this.config.thresholds.cpu,
                timestamp: new Date()
            });
        }

        // 메모리 병목현상 분석
        const avgMemoryUsage = metrics.reduce((sum, m) => sum + m.memory.usage, 0) / metrics.length;
        if (avgMemoryUsage > this.config.thresholds.memory) {
            bottlenecks.push({
                type: 'memory',
                severity: avgMemoryUsage > 95 ? 'critical' : avgMemoryUsage > 90 ? 'high' : 'medium',
                description: `평균 메모리 사용률이 높습니다`,
                value: avgMemoryUsage,
                threshold: this.config.thresholds.memory,
                timestamp: new Date()
            });
        }

        // 디스크 병목현상 분석
        const avgDiskUsage = metrics.reduce((sum, m) => sum + m.disk.usage, 0) / metrics.length;
        if (avgDiskUsage > this.config.thresholds.disk) {
            bottlenecks.push({
                type: 'disk',
                severity: avgDiskUsage > 95 ? 'critical' : avgDiskUsage > 90 ? 'high' : 'medium',
                description: `평균 디스크 사용률이 높습니다`,
                value: avgDiskUsage,
                threshold: this.config.thresholds.disk,
                timestamp: new Date()
            });
        }

        return bottlenecks;
    }

    /**
     * 최적화 권장사항을 생성합니다.
     */
    private generateRecommendations(bottlenecks: Bottleneck[]): string[] {
        const recommendations: string[] = [];

        bottlenecks.forEach(bottleneck => {
            switch (bottleneck.type) {
                case 'cpu':
                    recommendations.push('CPU 집약적인 작업을 최적화하거나 워커 스레드를 사용하세요');
                    recommendations.push('불필요한 백그라운드 프로세스를 종료하세요');
                    break;
                case 'memory':
                    recommendations.push('메모리 누수를 확인하고 불필요한 객체를 정리하세요');
                    recommendations.push('가비지 컬렉션 빈도를 조정하세요');
                    break;
                case 'disk':
                    recommendations.push('디스크 I/O를 최적화하거나 캐싱을 활용하세요');
                    recommendations.push('SSD 사용을 고려하세요');
                    break;
                case 'network':
                    recommendations.push('네트워크 요청을 배치 처리하거나 압축을 사용하세요');
                    recommendations.push('CDN 사용을 고려하세요');
                    break;
            }
        });

        return [...new Set(recommendations)]; // 중복 제거
    }

    /**
     * 현재 시스템 상태를 반환합니다.
     */
    public async getSystemStatus() {
        const currentMetrics = await this.collectMetrics();
        const recentMetrics = this.getRecentMetrics(5);
        const bottlenecks = this.analyzeBottlenecks([currentMetrics]);

        return {
            current: currentMetrics,
            recent: recentMetrics,
            bottlenecks,
            isRunning: this.isRunning,
            uptime: Date.now() - this.startTime,
            activeProfiles: Array.from(this.activeProfiles.values())
        };
    }

    /**
     * 설정을 업데이트합니다.
     */
    public updateConfig(newConfig: Partial<PerformanceProfilerConfig>): void {
        this.config = { ...this.config, ...newConfig };
        this.logger.info('PerformanceProfiler 설정이 업데이트되었습니다');
        this.emit('configUpdated', this.config);
    }

    /**
     * 리소스를 정리합니다.
     */
    public dispose(): void {
        this.stop();
        this.metricsHistory = [];
        this.activeProfiles.clear();
        this.removeAllListeners();
        this.logger.info('PerformanceProfiler가 정리되었습니다');
    }
}