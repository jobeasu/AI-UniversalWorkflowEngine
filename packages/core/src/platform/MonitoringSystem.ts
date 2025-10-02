import { EventEmitter } from 'events';

/**
 * 간단한 로거 인터페이스
 */
interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string, error?: Error): void;
  debug(message: string): void;
}

/**
 * 기본 로거 구현
 */
class SimpleLogger implements Logger {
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

/**
 * 시스템 상태 인터페이스
 */
export interface SystemStatus {
  uptime: number;
  cpuUsage: number;
  memoryUsage: number;
  activeConnections: number;
  requestRate: number;
  errorRate: number;
  lastCheck: Date;
}

/**
 * 메트릭 데이터
 */
export interface MetricData {
  name: string;
  value: number;
  timestamp: Date;
  tags?: Record<string, string>;
}

/**
 * 알림 설정
 */
export interface AlertConfig {
  metric: string;
  threshold: number;
  condition: 'above' | 'below' | 'equals';
  action: 'email' | 'webhook' | 'log';
  target?: string;
}

/**
 * 모니터링 시스템 - 시스템 성능 및 상태 모니터링
 */
export class MonitoringSystem extends EventEmitter {
  private readonly logger: Logger;
  private readonly metrics: Map<string, MetricData[]> = new Map();
  private readonly alerts: Map<string, AlertConfig> = new Map();
  private isRunning = false;
  private monitoringTimer?: NodeJS.Timeout;
  private readonly config: {
    interval: number;
    retentionPeriod: number;
    maxMetricsCount: number;
  };

  constructor(options: {
    interval?: number;
    retentionPeriod?: number;
    maxMetricsCount?: number;
  } = {}) {
    super();
    this.logger = new SimpleLogger('MonitoringSystem');
    this.config = {
      interval: options.interval || 30000, // 30초
      retentionPeriod: options.retentionPeriod || 3600000, // 1시간
      maxMetricsCount: options.maxMetricsCount || 1000
    };
  }

  /**
   * 모니터링 시작
   */
  public async start(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('MonitoringSystem is already running');
      return;
    }

    this.logger.info('Starting monitoring system...');
    this.isRunning = true;

    // 주기적 모니터링 시작
    this.monitoringTimer = setInterval(() => {
      this.collectMetrics();
    }, this.config.interval);

    // 메트릭 정리 타이머
    setInterval(() => {
      this.cleanupOldMetrics();
    }, this.config.retentionPeriod);

    this.logger.info('Monitoring system started successfully');
    this.emit('started');
  }

  /**
   * 모니터링 중지
   */
  public async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.logger.info('Stopping monitoring system...');
    this.isRunning = false;

    if (this.monitoringTimer) {
      clearInterval(this.monitoringTimer);
      this.monitoringTimer = undefined;
    }

    this.logger.info('Monitoring system stopped');
    this.emit('stopped');
  }

  /**
   * 메트릭 수집
   */
  private collectMetrics(): void {
    try {
      const memUsage = process.memoryUsage();
      const cpuUsage = process.cpuUsage();
      
      // 시스템 메트릭 수집
      this.recordMetric('memory.heap.used', memUsage.heapUsed);
      this.recordMetric('memory.heap.total', memUsage.heapTotal);
      this.recordMetric('memory.external', memUsage.external);
      this.recordMetric('cpu.user', cpuUsage.user);
      this.recordMetric('cpu.system', cpuUsage.system);
      this.recordMetric('uptime', process.uptime());

      // 이벤트 발생
      this.emit('metricsCollected', this.getRecentMetrics());

      // 알림 체크
      this.checkAlerts();
    } catch (error) {
      this.logger.error('Error collecting metrics', error as Error);
    }
  }

  /**
   * 메트릭 기록
   */
  public recordMetric(name: string, value: number, tags?: Record<string, string>): void {
    const metric: MetricData = {
      name,
      value,
      timestamp: new Date(),
      tags
    };

    if (!this.metrics.has(name)) {
      this.metrics.set(name, []);
    }

    const metricsArray = this.metrics.get(name)!;
    metricsArray.push(metric);

    // 최대 개수 제한
    if (metricsArray.length > this.config.maxMetricsCount) {
      metricsArray.shift();
    }

    this.emit('metricRecorded', metric);
  }

  /**
   * 메트릭 조회
   */
  public getMetrics(name?: string, duration?: number): MetricData[] {
    if (name) {
      const metrics = this.metrics.get(name) || [];
      if (duration) {
        const cutoff = new Date(Date.now() - duration);
        return metrics.filter(m => m.timestamp >= cutoff);
      }
      return [...metrics];
    }

    // 모든 메트릭 반환
    const allMetrics: MetricData[] = [];
    for (const metricsArray of this.metrics.values()) {
      allMetrics.push(...metricsArray);
    }

    if (duration) {
      const cutoff = new Date(Date.now() - duration);
      return allMetrics.filter(m => m.timestamp >= cutoff);
    }

    return allMetrics;
  }

  /**
   * 최근 메트릭 조회
   */
  public getRecentMetrics(): Record<string, MetricData> {
    const recent: Record<string, MetricData> = {};
    
    for (const [name, metricsArray] of this.metrics) {
      if (metricsArray.length > 0) {
        const lastMetric = metricsArray[metricsArray.length - 1];
        if (lastMetric) {
          recent[name] = lastMetric;
        }
      }
    }
    
    return recent;
  }

  /**
   * 시스템 상태 조회
   */
  public getSystemStatus(): SystemStatus {
    const recentMetrics = this.getRecentMetrics();
    
    return {
      uptime: recentMetrics['uptime']?.value || 0,
      cpuUsage: (recentMetrics['cpu.user']?.value || 0) + (recentMetrics['cpu.system']?.value || 0),
      memoryUsage: recentMetrics['memory.heap.used']?.value || 0,
      activeConnections: recentMetrics['connections.active']?.value || 0,
      requestRate: recentMetrics['requests.rate']?.value || 0,
      errorRate: recentMetrics['errors.rate']?.value || 0,
      lastCheck: new Date()
    };
  }

  /**
   * 알림 설정 추가
   */
  public addAlert(id: string, config: AlertConfig): void {
    this.alerts.set(id, config);
    this.logger.info(`Alert added: ${id} for metric ${config.metric}`);
  }

  /**
   * 알림 제거
   */
  public removeAlert(id: string): void {
    this.alerts.delete(id);
    this.logger.info(`Alert removed: ${id}`);
  }

  /**
   * 알림 체크
   */
  private checkAlerts(): void {
    const recentMetrics = this.getRecentMetrics();
    
    for (const [alertId, config] of this.alerts) {
      const metric = recentMetrics[config.metric];
      if (!metric) continue;

      let triggered = false;
      
      switch (config.condition) {
        case 'above':
          triggered = metric.value > config.threshold;
          break;
        case 'below':
          triggered = metric.value < config.threshold;
          break;
        case 'equals':
          triggered = metric.value === config.threshold;
          break;
      }

      if (triggered) {
        this.triggerAlert(alertId, config, metric);
      }
    }
  }

  /**
   * 알림 발생
   */
  private triggerAlert(alertId: string, config: AlertConfig, metric: MetricData): void {
    this.logger.warn(`Alert triggered: ${alertId} - ${config.metric} is ${config.condition} ${config.threshold} (actual: ${metric.value})`);
    
    this.emit('alert', {
      id: alertId,
      config,
      metric,
      timestamp: new Date()
    });

    // 액션 수행
    switch (config.action) {
      case 'log':
        this.logger.error(`ALERT: ${alertId} - ${config.metric} threshold exceeded`);
        break;
      case 'email':
        // 이메일 전송 로직 (실제 구현 시 email 서비스 연동)
        this.logger.info(`Email alert would be sent to: ${config.target}`);
        break;
      case 'webhook':
        // 웹훅 호출 로직 (실제 구현 시 HTTP 클라이언트 사용)
        this.logger.info(`Webhook would be called: ${config.target}`);
        break;
    }
  }

  /**
   * 오래된 메트릭 정리
   */
  private cleanupOldMetrics(): void {
    const cutoff = new Date(Date.now() - this.config.retentionPeriod);
    
    for (const [name, metricsArray] of this.metrics) {
      const filteredMetrics = metricsArray.filter(m => m.timestamp >= cutoff);
      this.metrics.set(name, filteredMetrics);
    }
    
    this.logger.debug('Old metrics cleaned up');
  }

  /**
   * 메트릭 통계 계산
   */
  public getMetricStats(name: string, duration?: number): {
    count: number;
    min: number;
    max: number;
    avg: number;
    sum: number;
  } | null {
    const metrics = this.getMetrics(name, duration);
    if (metrics.length === 0) return null;

    const values = metrics.map(m => m.value);
    
    return {
      count: values.length,
      min: Math.min(...values),
      max: Math.max(...values),
      avg: values.reduce((a, b) => a + b, 0) / values.length,
      sum: values.reduce((a, b) => a + b, 0)
    };
  }

  /**
   * 실행 중인지 확인
   */
  public get running(): boolean {
    return this.isRunning;
  }

  /**
   * 메트릭 개수 조회
   */
  public get metricCount(): number {
    let total = 0;
    for (const metrics of this.metrics.values()) {
      total += metrics.length;
    }
    return total;
  }
}