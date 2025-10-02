// Universal Workflow Engine - Monitoring Dashboard Client
// 실시간 모니터링 대시보드 클라이언트

import { EventEmitter } from 'events';
import { WebSocket } from 'ws';
import { MonitoringMetrics } from './RealtimeMonitoringDashboard';

export interface DashboardClientConfig {
  url: string;
  token?: string;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
  pingInterval?: number;
}

export interface MetricsFilter {
  workflowTypes?: string[];
  componentTypes?: string[];
  severityLevel?: 'low' | 'medium' | 'high';
}

/**
 * 모니터링 대시보드 클라이언트
 */
export class MonitoringDashboardClient extends EventEmitter {
  private readonly config: DashboardClientConfig & {
    reconnectInterval: number;
    maxReconnectAttempts: number;
    pingInterval: number;
  };
  private socket?: WebSocket;
  private reconnectAttempts = 0;
  private reconnectTimer?: NodeJS.Timeout;
  private pingTimer?: NodeJS.Timeout;
  private isConnected = false;
  private filters: MetricsFilter = {};

  constructor(config: DashboardClientConfig) {
    super();
    
    this.config = {
      reconnectInterval: 5000,
      maxReconnectAttempts: 10,
      pingInterval: 30000,
      ...config
    };
  }

  /**
   * 대시보드에 연결
   */
  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const headers: any = {};
        if (this.config.token) {
          headers.Authorization = `Bearer ${this.config.token}`;
        }

        this.socket = new WebSocket(this.config.url, { headers });

        this.socket.on('open', () => {
          this.isConnected = true;
          this.reconnectAttempts = 0;
          this.startPing();
          
          console.log('[MonitoringDashboardClient] Connected to dashboard');
          this.emit('connected');
          resolve();
        });

        this.socket.on('message', (data) => {
          this.handleMessage(data);
        });

        this.socket.on('close', (code, reason) => {
          this.isConnected = false;
          this.stopPing();
          
          console.log(`[MonitoringDashboardClient] Connection closed: ${code} ${reason}`);
          this.emit('disconnected', { code, reason: reason.toString() });
          
          if (code !== 1000) { // 정상 종료가 아닌 경우 재연결 시도
            this.scheduleReconnect();
          }
        });

        this.socket.on('error', (error) => {
          console.error('[MonitoringDashboardClient] Connection error:', error);
          this.emit('error', error);
          
          if (!this.isConnected) {
            reject(error);
          }
        });

      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * 연결 해제
   */
  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    
    this.stopPing();
    
    if (this.socket) {
      this.socket.close(1000, 'Client disconnect');
      this.socket = undefined;
    }
    
    this.isConnected = false;
  }

  /**
   * 필터 설정
   */
  setFilters(filters: MetricsFilter): void {
    this.filters = { ...filters };
    
    if (this.isConnected && this.socket) {
      const message = {
        type: 'setFilters',
        filters: Object.keys(filters).length > 0 ? filters : []
      };
      
      this.socket.send(JSON.stringify(message));
    }
  }

  /**
   * 히스토리 데이터 요청
   */
  requestHistory(count: number = 100): void {
    if (this.isConnected && this.socket) {
      const message = {
        type: 'requestHistory',
        count
      };
      
      this.socket.send(JSON.stringify(message));
    }
  }

  /**
   * 메시지 처리
   */
  private handleMessage(data: any): void {
    try {
      const message = JSON.parse(data.toString());
      
      switch (message.type) {
        case 'metrics':
          this.emit('metrics', message.data as MonitoringMetrics);
          break;
          
        case 'history':
          this.emit('history', message.data as MonitoringMetrics[]);
          break;
          
        case 'pong':
          // 서버 응답 확인
          break;
          
        default:
          console.warn('[MonitoringDashboardClient] Unknown message type:', message.type);
      }
      
    } catch (error) {
      console.error('[MonitoringDashboardClient] Error parsing message:', error);
    }
  }

  /**
   * 재연결 스케줄링
   */
  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.config.maxReconnectAttempts) {
      console.error('[MonitoringDashboardClient] Max reconnect attempts reached');
      this.emit('maxReconnectAttemptsReached');
      return;
    }

    this.reconnectAttempts++;
    
    this.reconnectTimer = setTimeout(async () => {
      console.log(`[MonitoringDashboardClient] Attempting to reconnect (${this.reconnectAttempts}/${this.config.maxReconnectAttempts})`);
      
      try {
        await this.connect();
      } catch (error) {
        console.error('[MonitoringDashboardClient] Reconnect failed:', error);
      }
    }, this.config.reconnectInterval);
  }

  /**
   * Ping 시작
   */
  private startPing(): void {
    this.pingTimer = setInterval(() => {
      if (this.isConnected && this.socket) {
        const message = {
          type: 'ping',
          timestamp: Date.now()
        };
        
        this.socket.send(JSON.stringify(message));
      }
    }, this.config.pingInterval);
  }

  /**
   * Ping 중지
   */
  private stopPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = undefined;
    }
  }

  /**
   * 연결 상태 반환
   */
  isConnectionActive(): boolean {
    return this.isConnected;
  }

  /**
   * 현재 필터 반환
   */
  getCurrentFilters(): MetricsFilter {
    return { ...this.filters };
  }
}

/**
 * 메트릭 데이터를 위한 유틸리티 클래스
 */
export class MetricsAnalyzer {
  /**
   * 메트릭 배열에서 평균값 계산
   */
  static calculateAverage(metrics: MonitoringMetrics[], field: string): number {
    if (metrics.length === 0) return 0;
    
    const values = metrics.map(m => this.getNestedValue(m, field)).filter(v => typeof v === 'number');
    return values.reduce((sum, val) => sum + val, 0) / values.length;
  }

  /**
   * 메트릭 배열에서 최대값 계산
   */
  static calculateMax(metrics: MonitoringMetrics[], field: string): number {
    if (metrics.length === 0) return 0;
    
    const values = metrics.map(m => this.getNestedValue(m, field)).filter(v => typeof v === 'number');
    return Math.max(...values);
  }

  /**
   * 메트릭 배열에서 최소값 계산
   */
  static calculateMin(metrics: MonitoringMetrics[], field: string): number {
    if (metrics.length === 0) return 0;
    
    const values = metrics.map(m => this.getNestedValue(m, field)).filter(v => typeof v === 'number');
    return Math.min(...values);
  }

  /**
   * 트렌드 분석 (증가/감소/안정)
   */
  static analyzeTrend(metrics: MonitoringMetrics[], field: string): 'increasing' | 'decreasing' | 'stable' {
    if (metrics.length < 2) return 'stable';
    
    const values = metrics.map(m => this.getNestedValue(m, field))
                          .filter(v => typeof v === 'number') as number[];
    if (values.length < 2) return 'stable';
    
    const first = values[0]!;
    const last = values[values.length - 1]!;
    const threshold = Math.abs(first) * 0.1; // 10% 변화를 기준으로 판단
    
    if (last > first + threshold) return 'increasing';
    if (last < first - threshold) return 'decreasing';
    return 'stable';
  }

  /**
   * 중첩된 객체에서 값 추출
   */
  private static getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  /**
   * 성능 임계값 체크
   */
  static checkPerformanceThresholds(metrics: MonitoringMetrics): {
    alerts: Array<{ type: string; message: string; severity: 'warning' | 'critical' }>;
  } {
    const alerts: Array<{ type: string; message: string; severity: 'warning' | 'critical' }> = [];

    // CPU 사용률 체크
    if (metrics.performance.cpu > 90) {
      alerts.push({
        type: 'cpu',
        message: `High CPU usage: ${metrics.performance.cpu.toFixed(1)}%`,
        severity: 'critical'
      });
    } else if (metrics.performance.cpu > 70) {
      alerts.push({
        type: 'cpu',
        message: `Elevated CPU usage: ${metrics.performance.cpu.toFixed(1)}%`,
        severity: 'warning'
      });
    }

    // 메모리 사용률 체크
    if (metrics.performance.memory.percentage > 90) {
      alerts.push({
        type: 'memory',
        message: `High memory usage: ${metrics.performance.memory.percentage.toFixed(1)}%`,
        severity: 'critical'
      });
    } else if (metrics.performance.memory.percentage > 70) {
      alerts.push({
        type: 'memory',
        message: `Elevated memory usage: ${metrics.performance.memory.percentage.toFixed(1)}%`,
        severity: 'warning'
      });
    }

    // 실패한 워크플로우 체크
    const failureRate = metrics.workflowInstances.total > 0 
      ? (metrics.workflowInstances.failed / metrics.workflowInstances.total) * 100 
      : 0;
      
    if (failureRate > 10) {
      alerts.push({
        type: 'workflow',
        message: `High workflow failure rate: ${failureRate.toFixed(1)}%`,
        severity: 'critical'
      });
    } else if (failureRate > 5) {
      alerts.push({
        type: 'workflow',
        message: `Elevated workflow failure rate: ${failureRate.toFixed(1)}%`,
        severity: 'warning'
      });
    }

    return { alerts };
  }
}