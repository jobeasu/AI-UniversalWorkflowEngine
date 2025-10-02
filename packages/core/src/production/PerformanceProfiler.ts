import { EventEmitter } from 'events';

/**
 * 성능 메트릭 인터페이스
 */
export interface PerformanceMetric {
  name: string;
  value: number;
  unit: 'ms' | 'bytes' | 'count' | 'percent' | 'ratio';
  timestamp: Date;
  category: 'cpu' | 'memory' | 'network' | 'disk' | 'custom';
  tags?: Record<string, string>;
}

/**
 * 프로파일링 세션
 */
export interface ProfilingSession {
  id: string;
  name: string;
  startTime: Date;
  endTime?: Date;
  status: 'active' | 'completed' | 'cancelled';
  metrics: PerformanceMetric[];
  configuration: ProfilingConfiguration;
}

/**
 * 프로파일링 설정
 */
export interface ProfilingConfiguration {
  sampleInterval: number; // ms
  maxDuration: number; // ms
  categories: string[];
  threshold: {
    cpu: number; // percent
    memory: number; // bytes
    duration: number; // ms
  };
  autoStop: boolean;
  collectStack: boolean;
}

/**
 * 성능 분석 결과
 */
export interface PerformanceAnalysis {
  sessionId: string;
  summary: {
    totalDuration: number;
    averageCpu: number;
    peakMemory: number;
    totalAllocations: number;
    gcCount: number;
  };
  hotspots: PerformanceHotspot[];
  bottlenecks: PerformanceBottleneck[];
  recommendations: string[];
}

/**
 * 성능 핫스팟
 */
export interface PerformanceHotspot {
  function: string;
  file: string;
  line: number;
  cpuTime: number;
  calls: number;
  averageTime: number;
}

/**
 * 성능 병목점
 */
export interface PerformanceBottleneck {
  type: 'cpu' | 'memory' | 'io' | 'network';
  location: string;
  impact: number; // 0-100
  description: string;
  suggestion: string;
}

/**
 * 성능 프로파일러 - 런타임 성능 분석 및 최적화 제안
 */
export class PerformanceProfiler extends EventEmitter {
  private readonly logger = new SimpleLogger('PerformanceProfiler');
  private readonly sessions: Map<string, ProfilingSession> = new Map();
  private readonly metrics: Map<string, PerformanceMetric[]> = new Map();
  
  // 실시간 모니터링
  private monitoringInterval?: NodeJS.Timeout;
  private isMonitoring = false;
  
  // 기본 설정
  private readonly defaultConfig: ProfilingConfiguration = {
    sampleInterval: 100, // 100ms
    maxDuration: 300000, // 5분
    categories: ['cpu', 'memory', 'network', 'disk'],
    threshold: {
      cpu: 80, // 80%
      memory: 1024 * 1024 * 1024, // 1GB
      duration: 5000 // 5초
    },
    autoStop: true,
    collectStack: true
  };

  constructor() {
    super();
    this.setupProcessMonitoring();
    this.logger.info('PerformanceProfiler initialized');
  }

  /**
   * 프로파일링 세션 시작
   */
  public startSession(
    name: string,
    config: Partial<ProfilingConfiguration> = {}
  ): string {
    const sessionId = this.generateSessionId();
    const fullConfig = { ...this.defaultConfig, ...config };

    const session: ProfilingSession = {
      id: sessionId,
      name,
      startTime: new Date(),
      status: 'active',
      metrics: [],
      configuration: fullConfig
    };

    this.sessions.set(sessionId, session);
    this.metrics.set(sessionId, []);

    this.logger.info(`Profiling session started: ${sessionId} (${name})`);
    this.emit('sessionStarted', session);

    // 자동 중지 설정
    if (fullConfig.autoStop) {
      setTimeout(() => {
        this.stopSession(sessionId);
      }, fullConfig.maxDuration);
    }

    // 실시간 모니터링 시작
    this.startMonitoring(sessionId);

    return sessionId;
  }

  /**
   * 프로파일링 세션 중지
   */
  public stopSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session || session.status !== 'active') {
      return false;
    }

    session.endTime = new Date();
    session.status = 'completed';

    this.logger.info(`Profiling session stopped: ${sessionId}`);
    this.emit('sessionStopped', session);

    return true;
  }

  /**
   * 세션 취소
   */
  public cancelSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session || session.status !== 'active') {
      return false;
    }

    session.status = 'cancelled';
    session.endTime = new Date();

    this.logger.info(`Profiling session cancelled: ${sessionId}`);
    this.emit('sessionCancelled', session);

    return true;
  }

  /**
   * 메트릭 기록
   */
  public recordMetric(sessionId: string, metric: PerformanceMetric): void {
    const metrics = this.metrics.get(sessionId);
    if (!metrics) {
      return;
    }

    metrics.push(metric);

    // 임계값 확인
    this.checkThreshold(sessionId, metric);

    this.emit('metricRecorded', { sessionId, metric });
  }

  /**
   * 성능 분석 실행
   */
  public async analyzeSession(sessionId: string): Promise<PerformanceAnalysis | null> {
    const session = this.sessions.get(sessionId);
    const metrics = this.metrics.get(sessionId);

    if (!session || !metrics || session.status === 'active') {
      return null;
    }

    this.logger.info(`Analyzing session: ${sessionId}`);

    const analysis: PerformanceAnalysis = {
      sessionId,
      summary: this.calculateSummary(metrics),
      hotspots: await this.identifyHotspots(metrics),
      bottlenecks: await this.identifyBottlenecks(metrics),
      recommendations: this.generateRecommendations(metrics)
    };

    this.emit('analysisCompleted', analysis);
    return analysis;
  }

  /**
   * 실시간 메트릭 조회
   */
  public getRealtimeMetrics(sessionId: string): PerformanceMetric[] {
    return this.metrics.get(sessionId) || [];
  }

  /**
   * 세션 목록 조회
   */
  public getSessions(): ProfilingSession[] {
    return Array.from(this.sessions.values());
  }

  /**
   * 활성 세션 조회
   */
  public getActiveSessions(): ProfilingSession[] {
    return Array.from(this.sessions.values()).filter(s => s.status === 'active');
  }

  /**
   * 글로벌 모니터링 시작
   */
  public startGlobalMonitoring(interval: number = 1000): void {
    if (this.isMonitoring) {
      return;
    }

    this.isMonitoring = true;
    this.monitoringInterval = setInterval(() => {
      this.collectSystemMetrics();
    }, interval);

    this.logger.info('Global monitoring started');
    this.emit('globalMonitoringStarted');
  }

  /**
   * 글로벌 모니터링 중지
   */
  public stopGlobalMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = undefined;
    }

    this.isMonitoring = false;
    this.logger.info('Global monitoring stopped');
    this.emit('globalMonitoringStopped');
  }

  /**
   * 메모리 사용량 스냅샷
   */
  public captureMemorySnapshot(sessionId?: string): PerformanceMetric[] {
    const memoryUsage = process.memoryUsage();
    const timestamp = new Date();

    const metrics: PerformanceMetric[] = [
      {
        name: 'heap_used',
        value: memoryUsage.heapUsed,
        unit: 'bytes',
        timestamp,
        category: 'memory',
        tags: { type: 'heap_used' }
      },
      {
        name: 'heap_total',
        value: memoryUsage.heapTotal,
        unit: 'bytes',
        timestamp,
        category: 'memory',
        tags: { type: 'heap_total' }
      },
      {
        name: 'external',
        value: memoryUsage.external,
        unit: 'bytes',
        timestamp,
        category: 'memory',
        tags: { type: 'external' }
      }
    ];

    if (sessionId) {
      metrics.forEach(metric => this.recordMetric(sessionId, metric));
    }

    return metrics;
  }

  /**
   * CPU 사용률 측정
   */
  public measureCpuUsage(sessionId?: string): Promise<PerformanceMetric> {
    return new Promise((resolve) => {
      const startUsage = process.cpuUsage();
      const startTime = process.hrtime.bigint();

      setTimeout(() => {
        const endUsage = process.cpuUsage(startUsage);
        const endTime = process.hrtime.bigint();
        
        const totalTime = Number(endTime - startTime) / 1000000; // Convert to ms
        const cpuTime = (endUsage.user + endUsage.system) / 1000; // Convert to ms
        const cpuPercent = (cpuTime / totalTime) * 100;

        const metric: PerformanceMetric = {
          name: 'cpu_usage',
          value: cpuPercent,
          unit: 'percent',
          timestamp: new Date(),
          category: 'cpu',
          tags: { type: 'usage' }
        };

        if (sessionId) {
          this.recordMetric(sessionId, metric);
        }

        resolve(metric);
      }, 100);
    });
  }

  /**
   * 함수 실행 시간 측정
   */
  public async measureFunction<T>(
    sessionId: string,
    functionName: string,
    fn: () => Promise<T> | T
  ): Promise<T> {
    const startTime = process.hrtime.bigint();
    const startMemory = process.memoryUsage().heapUsed;

    try {
      const result = await fn();
      
      const endTime = process.hrtime.bigint();
      const endMemory = process.memoryUsage().heapUsed;
      const duration = Number(endTime - startTime) / 1000000; // Convert to ms

      // 실행 시간 메트릭
      this.recordMetric(sessionId, {
        name: `function_duration_${functionName}`,
        value: duration,
        unit: 'ms',
        timestamp: new Date(),
        category: 'custom',
        tags: { function: functionName, status: 'success' }
      });

      // 메모리 변화 메트릭
      const memoryDelta = endMemory - startMemory;
      this.recordMetric(sessionId, {
        name: `function_memory_${functionName}`,
        value: memoryDelta,
        unit: 'bytes',
        timestamp: new Date(),
        category: 'memory',
        tags: { function: functionName }
      });

      return result;

    } catch (error) {
      const endTime = process.hrtime.bigint();
      const duration = Number(endTime - startTime) / 1000000;

      this.recordMetric(sessionId, {
        name: `function_duration_${functionName}`,
        value: duration,
        unit: 'ms',
        timestamp: new Date(),
        category: 'custom',
        tags: { function: functionName, status: 'error' }
      });

      throw error;
    }
  }

  /**
   * 세션 ID 생성
   */
  private generateSessionId(): string {
    return `prof_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 실시간 모니터링 시작
   */
  private startMonitoring(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return;
    }

    const interval = setInterval(async () => {
      if (session.status !== 'active') {
        clearInterval(interval);
        return;
      }

      // CPU 메트릭 수집
      await this.measureCpuUsage(sessionId);
      
      // 메모리 메트릭 수집
      this.captureMemorySnapshot(sessionId);

    }, session.configuration.sampleInterval);
  }

  /**
   * 시스템 메트릭 수집
   */
  private collectSystemMetrics(): void {
    // 전역 메트릭 수집 로직
    this.emit('systemMetricsCollected', {
      timestamp: new Date(),
      memory: process.memoryUsage(),
      uptime: process.uptime()
    });
  }

  /**
   * 임계값 확인
   */
  private checkThreshold(sessionId: string, metric: PerformanceMetric): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return;
    }

    const { threshold } = session.configuration;
    let exceeded = false;

    switch (metric.category) {
      case 'cpu':
        if (metric.value > threshold.cpu) {
          exceeded = true;
        }
        break;
      case 'memory':
        if (metric.value > threshold.memory) {
          exceeded = true;
        }
        break;
      default:
        if (metric.unit === 'ms' && metric.value > threshold.duration) {
          exceeded = true;
        }
    }

    if (exceeded) {
      this.emit('thresholdExceeded', { sessionId, metric, threshold });
    }
  }

  /**
   * 요약 통계 계산
   */
  private calculateSummary(metrics: PerformanceMetric[]): PerformanceAnalysis['summary'] {
    const cpuMetrics = metrics.filter(m => m.category === 'cpu');
    const memoryMetrics = metrics.filter(m => m.category === 'memory');

    return {
      totalDuration: this.calculateTotalDuration(metrics),
      averageCpu: this.calculateAverage(cpuMetrics),
      peakMemory: this.calculatePeak(memoryMetrics),
      totalAllocations: this.calculateTotalAllocations(memoryMetrics),
      gcCount: this.calculateGcCount(metrics)
    };
  }

  /**
   * 핫스팟 식별
   */
  private async identifyHotspots(metrics: PerformanceMetric[]): Promise<PerformanceHotspot[]> {
    // 함수별 실행 시간 분석
    const functionMetrics = metrics.filter(m => 
      m.name.startsWith('function_duration_') && m.tags?.['status'] === 'success'
    );

    const functionStats = new Map<string, { total: number; count: number; max: number }>();

    for (const metric of functionMetrics) {
      const funcName = metric.tags?.['function'] || 'unknown';
      const stats = functionStats.get(funcName) || { total: 0, count: 0, max: 0 };
      
      stats.total += metric.value;
      stats.count += 1;
      stats.max = Math.max(stats.max, metric.value);
      
      functionStats.set(funcName, stats);
    }

    return Array.from(functionStats.entries())
      .map(([funcName, stats]) => ({
        function: funcName,
        file: 'unknown', // 실제로는 스택 추적에서 가져와야 함
        line: 0,
        cpuTime: stats.total,
        calls: stats.count,
        averageTime: stats.total / stats.count
      }))
      .sort((a, b) => b.cpuTime - a.cpuTime)
      .slice(0, 10); // 상위 10개
  }

  /**
   * 병목점 식별
   */
  private async identifyBottlenecks(metrics: PerformanceMetric[]): Promise<PerformanceBottleneck[]> {
    const bottlenecks: PerformanceBottleneck[] = [];

    // CPU 병목점 확인
    const highCpuMetrics = metrics.filter(m => 
      m.category === 'cpu' && m.value > 80
    );

    if (highCpuMetrics.length > metrics.length * 0.3) {
      bottlenecks.push({
        type: 'cpu',
        location: 'system',
        impact: 90,
        description: 'High CPU usage detected consistently',
        suggestion: 'Consider optimizing CPU-intensive operations or scaling horizontally'
      });
    }

    // 메모리 병목점 확인
    const highMemoryMetrics = metrics.filter(m => 
      m.category === 'memory' && m.value > 1024 * 1024 * 1024 // 1GB
    );

    if (highMemoryMetrics.length > 0) {
      bottlenecks.push({
        type: 'memory',
        location: 'heap',
        impact: 85,
        description: 'High memory usage detected',
        suggestion: 'Review memory allocation patterns and implement garbage collection optimizations'
      });
    }

    return bottlenecks;
  }

  /**
   * 최적화 권장사항 생성
   */
  private generateRecommendations(metrics: PerformanceMetric[]): string[] {
    const recommendations: string[] = [];

    // 메모리 사용량 분석
    const memoryMetrics = metrics.filter(m => m.category === 'memory');
    if (memoryMetrics.length > 0) {
      const avgMemory = this.calculateAverage(memoryMetrics);
      if (avgMemory > 512 * 1024 * 1024) { // 512MB
        recommendations.push('Consider implementing memory pooling for frequently allocated objects');
      }
    }

    // CPU 사용량 분석
    const cpuMetrics = metrics.filter(m => m.category === 'cpu');
    if (cpuMetrics.length > 0) {
      const avgCpu = this.calculateAverage(cpuMetrics);
      if (avgCpu > 70) {
        recommendations.push('High CPU usage detected - consider implementing caching or async processing');
      }
    }

    // 함수 실행 시간 분석
    const slowFunctions = metrics.filter(m => 
      m.name.startsWith('function_duration_') && m.value > 1000 // 1초 이상
    );

    if (slowFunctions.length > 0) {
      recommendations.push('Optimize slow functions or implement async execution patterns');
    }

    return recommendations;
  }

  /**
   * 프로세스 모니터링 설정
   */
  private setupProcessMonitoring(): void {
    // Uncaught exception 모니터링
    process.on('uncaughtException', (error) => {
      this.emit('uncaughtException', error);
    });

    // Unhandled rejection 모니터링
    process.on('unhandledRejection', (reason) => {
      this.emit('unhandledRejection', reason);
    });

    // 종료 시 정리
    process.on('exit', () => {
      this.stopGlobalMonitoring();
    });
  }

  /**
   * 유틸리티 메서드들
   */
  private calculateTotalDuration(metrics: PerformanceMetric[]): number {
    if (metrics.length === 0) return 0;
    const firstMetric = metrics[0];
    const lastMetric = metrics[metrics.length - 1];
    if (!firstMetric || !lastMetric) return 0;
    const first = firstMetric.timestamp.getTime();
    const last = lastMetric.timestamp.getTime();
    return last - first;
  }

  private calculateAverage(metrics: PerformanceMetric[]): number {
    if (metrics.length === 0) return 0;
    return metrics.reduce((sum, m) => sum + m.value, 0) / metrics.length;
  }

  private calculatePeak(metrics: PerformanceMetric[]): number {
    if (metrics.length === 0) return 0;
    return Math.max(...metrics.map(m => m.value));
  }

  private calculateTotalAllocations(metrics: PerformanceMetric[]): number {
    return metrics.filter(m => m.name.includes('allocation')).length;
  }

  private calculateGcCount(metrics: PerformanceMetric[]): number {
    return metrics.filter(m => m.name.includes('gc')).length;
  }
}

/**
 * 간단한 로거 구현
 */
class SimpleLogger {
  constructor(private context: string) {}
  
  info(message: string): void {
    console.log(`[${this.context}] INFO: ${message}`);
  }
  
  warn(message: string): void {
    console.log(`[${this.context}] WARN: ${message}`);
  }
  
  error(message: string, error?: Error): void {
    console.log(`[${this.context}] ERROR: ${message}`, error ? error.message : '');
  }
  
  debug(message: string): void {
    console.log(`[${this.context}] DEBUG: ${message}`);
  }
}