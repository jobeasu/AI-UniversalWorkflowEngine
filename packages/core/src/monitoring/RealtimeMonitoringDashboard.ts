// Universal Workflow Engine - Realtime Monitoring Dashboard
// 실시간 성능 모니터링 대시보드

import { EventEmitter } from 'events';
import { WebSocketServer, WebSocket } from 'ws';
import { WorkflowEngine } from '../engine/WorkflowEngine';
import { PerformanceProfiler } from '../production/PerformanceProfiler';

// 간단한 로거 클래스
class SimpleLogger {
  constructor(private name: string) {}
  
  info(message: string, ...args: any[]): void {
    console.log(`[${this.name}] INFO: ${message}`, ...args);
  }
  
  error(message: string, ...args: any[]): void {
    console.error(`[${this.name}] ERROR: ${message}`, ...args);
  }
  
  warn(message: string, ...args: any[]): void {
    console.warn(`[${this.name}] WARN: ${message}`, ...args);
  }
}

export interface MonitoringMetrics {
  timestamp: number;
  workflowInstances: {
    total: number;
    running: number;
    paused: number;
    completed: number;
    failed: number;
  };
  performance: {
    cpu: number;
    memory: {
      used: number;
      total: number;
      percentage: number;
    };
    throughput: number; // 초당 처리된 작업 수
  };
  components: {
    [componentId: string]: {
      status: 'active' | 'idle' | 'error';
      load: number;
      lastActivity: number;
    };
  };
}

export interface DashboardConfig {
  port: number;
  host: string;
  updateInterval: number; // ms
  maxClients: number;
  authentication?: {
    verify: (token: string) => Promise<boolean>;
  };
}

export interface DashboardClient {
  id: string;
  socket: WebSocket;
  filters: string[];
  lastActivity: number;
}

/**
 * 실시간 모니터링 대시보드
 * WebSocket을 통해 클라이언트에게 실시간 메트릭을 전송
 */
export class RealtimeMonitoringDashboard extends EventEmitter {
  private readonly logger = new SimpleLogger('MonitoringDashboard');
  private readonly config: DashboardConfig;
  private readonly workflowEngine: WorkflowEngine;
  private readonly profiler: PerformanceProfiler;
  
  private server?: WebSocketServer;
  private clients: Map<string, DashboardClient> = new Map();
  private updateTimer?: NodeJS.Timeout;
  private isRunning = false;
  
  // 메트릭 히스토리 (최대 1000개 유지)
  private metricsHistory: MonitoringMetrics[] = [];
  private readonly maxHistorySize = 1000;
  
  constructor(
    workflowEngine: WorkflowEngine,
    profiler: PerformanceProfiler,
    config: Partial<DashboardConfig> = {}
  ) {
    super();
    
    this.workflowEngine = workflowEngine;
    this.profiler = profiler;
    this.config = {
      port: 18081,
      host: '127.0.0.1',
      updateInterval: 1000,
      maxClients: 50,
      ...config
    };
  }

  /**
   * 대시보드 서버 시작
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      throw new Error('Dashboard is already running');
    }

    try {
      // WebSocket 서버 생성
      this.server = new WebSocketServer({
        port: this.config.port,
        host: this.config.host
      });

      // 클라이언트 연결 처리
      this.server.on('connection', this.handleClientConnection.bind(this));

      // 주기적 메트릭 수집 및 전송 시작
      this.startMetricsCollection();

      this.isRunning = true;
      this.logger.info(`Monitoring dashboard started on ${this.config.host}:${this.config.port}`);
      this.emit('started');

    } catch (error) {
      this.logger.error('Failed to start monitoring dashboard:', error);
      throw error;
    }
  }

  /**
   * 대시보드 서버 중지
   */
  async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    try {
      // 타이머 정리
      if (this.updateTimer) {
        clearInterval(this.updateTimer);
        this.updateTimer = undefined;
      }

      // 모든 클라이언트 연결 종료
      for (const client of this.clients.values()) {
        client.socket.close();
      }
      this.clients.clear();

      // 서버 종료
      if (this.server) {
        await new Promise<void>((resolve) => {
          this.server!.close(() => resolve());
        });
        this.server = undefined;
      }

      this.isRunning = false;
      this.logger.info('Monitoring dashboard stopped');
      this.emit('stopped');

    } catch (error) {
      this.logger.error('Error stopping monitoring dashboard:', error);
      throw error;
    }
  }

  /**
   * 클라이언트 연결 처리
   */
  private async handleClientConnection(socket: WebSocket, request: any): Promise<void> {
    try {
      // 최대 클라이언트 수 확인
      if (this.clients.size >= this.config.maxClients) {
        socket.close(1013, 'Too many clients');
        return;
      }

      // 인증 확인 (설정된 경우)
      if (this.config.authentication) {
        const token = this.extractToken(request);
        if (!token || !(await this.config.authentication.verify(token))) {
          socket.close(1008, 'Authentication failed');
          return;
        }
      }

      // 클라이언트 등록
      const clientId = this.generateClientId();
      const client: DashboardClient = {
        id: clientId,
        socket,
        filters: [],
        lastActivity: Date.now()
      };

      this.clients.set(clientId, client);
      this.logger.info(`Client connected: ${clientId}`);

      // 초기 메트릭 전송
      await this.sendCurrentMetrics(client);

      // 메시지 핸들러 설정
      socket.on('message', (data) => this.handleClientMessage(client, data));
      socket.on('close', () => this.handleClientDisconnection(clientId));
      socket.on('error', (error) => {
        this.logger.error(`Client ${clientId} error:`, error);
        this.handleClientDisconnection(clientId);
      });

    } catch (error) {
      this.logger.error('Error handling client connection:', error);
      socket.close(1011, 'Server error');
    }
  }

  /**
   * 클라이언트 메시지 처리
   */
  private handleClientMessage(client: DashboardClient, data: any): void {
    try {
      const message = JSON.parse(data.toString());
      client.lastActivity = Date.now();

      switch (message.type) {
        case 'setFilters':
          client.filters = message.filters || [];
          this.logger.info(`Client ${client.id} updated filters:`, client.filters);
          break;

        case 'requestHistory':
          this.sendMetricsHistory(client, message.count || 100);
          break;

        case 'ping':
          this.sendToClient(client, { type: 'pong', timestamp: Date.now() });
          break;

        default:
          this.logger.warn(`Unknown message type from client ${client.id}:`, message.type);
      }

    } catch (error) {
      this.logger.error(`Error processing message from client ${client.id}:`, error);
    }
  }

  /**
   * 클라이언트 연결 해제 처리
   */
  private handleClientDisconnection(clientId: string): void {
    this.clients.delete(clientId);
    this.logger.info(`Client disconnected: ${clientId}`);
  }

  /**
   * 메트릭 수집 시작
   */
  private startMetricsCollection(): void {
    this.updateTimer = setInterval(async () => {
      try {
        const metrics = await this.collectMetrics();
        
        // 히스토리에 추가
        this.metricsHistory.push(metrics);
        if (this.metricsHistory.length > this.maxHistorySize) {
          this.metricsHistory.shift();
        }

        // 모든 클라이언트에게 전송
        await this.broadcastMetrics(metrics);

      } catch (error) {
        this.logger.error('Error collecting metrics:', error);
      }
    }, this.config.updateInterval);
  }

  /**
   * 현재 메트릭 수집
   */
  private async collectMetrics(): Promise<MonitoringMetrics> {
    // 워크플로우 인스턴스 상태 수집
    const processListResult = await this.workflowEngine.listProcessInstances();
    const processes = processListResult.success ? processListResult.value : [];
    
    const workflowInstances = {
      total: processes.length,
      running: processes.filter(p => p.state === 'running').length,
      paused: processes.filter(p => p.state === 'paused').length,
      completed: processes.filter(p => p.state === 'completed').length,
      failed: processes.filter(p => p.state === 'failed').length
    };

    // 성능 메트릭 수집
    const memoryUsage = process.memoryUsage();
    const performance = {
      cpu: await this.getCpuUsage(),
      memory: {
        used: memoryUsage.heapUsed,
        total: memoryUsage.heapTotal,
        percentage: (memoryUsage.heapUsed / memoryUsage.heapTotal) * 100
      },
      throughput: this.calculateThroughput()
    };

    // 컴포넌트 상태 수집
    const components = await this.collectComponentMetrics();

    return {
      timestamp: Date.now(),
      workflowInstances,
      performance,
      components
    };
  }

  /**
   * CPU 사용률 계산
   */
  private async getCpuUsage(): Promise<number> {
    const startUsage = process.cpuUsage();
    await new Promise(resolve => setTimeout(resolve, 100));
    const endUsage = process.cpuUsage(startUsage);
    
    const totalUsage = endUsage.user + endUsage.system;
    const percentage = (totalUsage / 100000) * 100; // 100ms 동안의 사용률
    
    return Math.min(percentage, 100);
  }

  /**
   * 처리량 계산
   */
  private calculateThroughput(): number {
    // 최근 5분간의 완료된 작업 수를 기반으로 초당 처리량 계산
    const fiveMinutesAgo = Date.now() - (5 * 60 * 1000);
    const recentMetrics = this.metricsHistory.filter(m => m.timestamp > fiveMinutesAgo);
    
    if (recentMetrics.length < 2) {
      return 0;
    }

    const first = recentMetrics[0]!;
    const last = recentMetrics[recentMetrics.length - 1]!;
    const completedDiff = last.workflowInstances.completed - first.workflowInstances.completed;
    const timeDiff = (last.timestamp - first.timestamp) / 1000; // 초 단위
    
    return timeDiff > 0 ? completedDiff / timeDiff : 0;
  }

  /**
   * 컴포넌트 메트릭 수집
   */
  private async collectComponentMetrics(): Promise<MonitoringMetrics['components']> {
    const components: MonitoringMetrics['components'] = {};
    
    // WorkflowEngine의 컴포넌트 매니저에서 정보 수집
    // 실제 구현은 ComponentManager의 상태를 조회하는 방식으로 구현
    components['TaskScheduler'] = {
      status: 'active',
      load: Math.random() * 100, // 실제로는 태스크 큐 길이 등을 기반으로 계산
      lastActivity: Date.now()
    };

    components['MessageQueue'] = {
      status: 'active',
      load: Math.random() * 100,
      lastActivity: Date.now()
    };

    components['WorkerPool'] = {
      status: 'active',
      load: Math.random() * 100,
      lastActivity: Date.now()
    };

    return components;
  }

  /**
   * 메트릭을 모든 클라이언트에게 브로드캐스트
   */
  private async broadcastMetrics(metrics: MonitoringMetrics): Promise<void> {
    const message = {
      type: 'metrics',
      data: metrics
    };

    const promises = Array.from(this.clients.values()).map(client => 
      this.sendToClient(client, message)
    );

    await Promise.allSettled(promises);
  }

  /**
   * 현재 메트릭을 특정 클라이언트에게 전송
   */
  private async sendCurrentMetrics(client: DashboardClient): Promise<void> {
    if (this.metricsHistory.length > 0) {
      const latestMetrics = this.metricsHistory[this.metricsHistory.length - 1];
      await this.sendToClient(client, {
        type: 'metrics',
        data: latestMetrics
      });
    }
  }

  /**
   * 메트릭 히스토리를 클라이언트에게 전송
   */
  private sendMetricsHistory(client: DashboardClient, count: number): void {
    const history = this.metricsHistory.slice(-count);
    this.sendToClient(client, {
      type: 'history',
      data: history
    });
  }

  /**
   * 클라이언트에게 메시지 전송
   */
  private sendToClient(client: DashboardClient, message: any): Promise<void> {
    return new Promise((resolve) => {
      try {
        if (client.socket.readyState === WebSocket.OPEN) {
          client.socket.send(JSON.stringify(message));
        }
        resolve();
      } catch (error) {
        this.logger.error(`Error sending message to client ${client.id}:`, error);
        resolve();
      }
    });
  }

  /**
   * 토큰 추출 (Authorization 헤더에서)
   */
  private extractToken(request: any): string | null {
    const auth = request.headers.authorization;
    if (auth && auth.startsWith('Bearer ')) {
      return auth.substring(7);
    }
    return null;
  }

  /**
   * 클라이언트 ID 생성
   */
  private generateClientId(): string {
    return `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 현재 연결된 클라이언트 수 반환
   */
  getConnectedClients(): number {
    return this.clients.size;
  }

  /**
   * 메트릭 히스토리 반환
   */
  getMetricsHistory(count?: number): MonitoringMetrics[] {
    return count ? this.metricsHistory.slice(-count) : [...this.metricsHistory];
  }

  /**
   * 실행 상태 반환
   */
  isActive(): boolean {
    return this.isRunning;
  }
}