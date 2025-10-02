import { EventEmitter } from 'events';

/**
 * 리소스 사용량 정보
 */
export interface ResourceUsage {
  cpu: number;
  memory: number;
  disk: number;
  network: number;
  timestamp: Date;
}

/**
 * 리소스 제한 설정
 */
export interface ResourceLimits {
  maxCpu: number;        // CPU 사용률 % (0-100)
  maxMemory: number;     // 메모리 사용량 바이트
  maxDisk: number;       // 디스크 사용량 바이트
  maxNetwork: number;    // 네트워크 처리량 바이트/초
  maxConcurrentTasks: number; // 최대 동시 작업 수
  maxRequestsPerSecond: number; // 최대 초당 요청 수
}

/**
 * 작업 정보
 */
export interface TaskInfo {
  id: string;
  type: string;
  priority: number;
  startTime: Date;
  estimatedCost: ResourceUsage;
}

/**
 * 요청 정보
 */
interface RequestInfo {
  timestamp: Date;
  source: string;
}

/**
 * 리소스 제한기 - 시스템 리소스 사용량을 모니터링하고 제한
 */
export class ResourceLimiter extends EventEmitter {
  private readonly logger = new SimpleLogger('ResourceLimiter');
  private readonly limits: ResourceLimits;
  private currentUsage: ResourceUsage = {
    cpu: 0,
    memory: 0,
    disk: 0,
    network: 0,
    timestamp: new Date()
  };
  
  private activeTasks: Map<string, TaskInfo> = new Map();
  private requestHistory: RequestInfo[] = [];
  private isMonitoring = false;
  private monitoringTimer?: NodeJS.Timeout;
  
  private readonly config: {
    monitoringInterval: number;
    requestWindowSize: number;
    alertThreshold: number;
  };

  constructor(limits: ResourceLimits, options: {
    monitoringInterval?: number;
    requestWindowSize?: number;
    alertThreshold?: number;
  } = {}) {
    super();
    this.limits = limits;
    this.config = {
      monitoringInterval: options.monitoringInterval || 5000, // 5초
      requestWindowSize: options.requestWindowSize || 60000, // 1분
      alertThreshold: options.alertThreshold || 0.8 // 80%
    };
  }

  /**
   * 모니터링 시작
   */
  public async start(): Promise<void> {
    if (this.isMonitoring) {
      this.logger.warn('ResourceLimiter is already monitoring');
      return;
    }

    this.logger.info('Starting resource monitoring...');
    this.isMonitoring = true;

    // 주기적 리소스 사용량 체크
    this.monitoringTimer = setInterval(() => {
      this.updateResourceUsage();
      this.checkLimits();
    }, this.config.monitoringInterval);

    this.logger.info('Resource monitoring started');
    this.emit('started');
  }

  /**
   * 모니터링 중지
   */
  public async stop(): Promise<void> {
    if (!this.isMonitoring) {
      return;
    }

    this.logger.info('Stopping resource monitoring...');
    this.isMonitoring = false;

    if (this.monitoringTimer) {
      clearInterval(this.monitoringTimer);
      this.monitoringTimer = undefined;
    }

    this.logger.info('Resource monitoring stopped');
    this.emit('stopped');
  }

  /**
   * 작업 실행 허가 요청
   */
  public async requestTaskExecution(task: TaskInfo): Promise<boolean> {
    // 동시 작업 수 체크
    if (this.activeTasks.size >= this.limits.maxConcurrentTasks) {
      this.logger.warn(`Task execution denied: max concurrent tasks limit reached (${this.limits.maxConcurrentTasks})`);
      this.emit('taskDenied', { task, reason: 'max_concurrent_tasks' });
      return false;
    }

    // 예상 리소스 사용량 체크
    if (!this.canAccommodateTask(task.estimatedCost)) {
      this.logger.warn(`Task execution denied: insufficient resources for task ${task.id}`);
      this.emit('taskDenied', { task, reason: 'insufficient_resources' });
      return false;
    }

    // 작업 승인
    this.activeTasks.set(task.id, task);
    this.logger.info(`Task execution approved: ${task.id} (${task.type})`);
    this.emit('taskApproved', task);
    
    return true;
  }

  /**
   * 작업 완료 보고
   */
  public completeTask(taskId: string): void {
    const task = this.activeTasks.get(taskId);
    if (task) {
      this.activeTasks.delete(taskId);
      this.logger.info(`Task completed: ${taskId}`);
      this.emit('taskCompleted', task);
    }
  }

  /**
   * 요청률 체크
   */
  public async requestRateCheck(source: string): Promise<boolean> {
    const now = new Date();
    
    // 요청 기록
    this.requestHistory.push({ timestamp: now, source });
    
    // 오래된 요청 정리
    const cutoff = new Date(now.getTime() - this.config.requestWindowSize);
    this.requestHistory = this.requestHistory.filter(r => r.timestamp >= cutoff);
    
    // 요청률 계산
    const requestsInWindow = this.requestHistory.length;
    const requestsPerSecond = requestsInWindow / (this.config.requestWindowSize / 1000);
    
    if (requestsPerSecond > this.limits.maxRequestsPerSecond) {
      this.logger.warn(`Request rate limit exceeded: ${requestsPerSecond.toFixed(2)}/s > ${this.limits.maxRequestsPerSecond}/s`);
      this.emit('rateLimitExceeded', { 
        source, 
        currentRate: requestsPerSecond, 
        limit: this.limits.maxRequestsPerSecond 
      });
      return false;
    }
    
    return true;
  }

  /**
   * 현재 리소스 사용량 조회
   */
  public getCurrentUsage(): ResourceUsage {
    return { ...this.currentUsage };
  }

  /**
   * 리소스 제한 조회
   */
  public getLimits(): ResourceLimits {
    return { ...this.limits };
  }

  /**
   * 활성 작업 조회
   */
  public getActiveTasks(): TaskInfo[] {
    return Array.from(this.activeTasks.values());
  }

  /**
   * 리소스 사용률 조회 (0-1)
   */
  public getResourceUtilization(): {
    cpu: number;
    memory: number;
    disk: number;
    network: number;
    tasks: number;
  } {
    return {
      cpu: Math.min(this.currentUsage.cpu / 100, 1),
      memory: this.currentUsage.memory / this.limits.maxMemory,
      disk: this.currentUsage.disk / this.limits.maxDisk,
      network: this.currentUsage.network / this.limits.maxNetwork,
      tasks: this.activeTasks.size / this.limits.maxConcurrentTasks
    };
  }

  /**
   * 시스템 상태 확인
   */
  public isSystemHealthy(): boolean {
    const utilization = this.getResourceUtilization();
    const threshold = this.config.alertThreshold;
    
    return utilization.cpu < threshold &&
           utilization.memory < threshold &&
           utilization.disk < threshold &&
           utilization.network < threshold &&
           utilization.tasks < threshold;
  }

  /**
   * 리소스 사용량 업데이트
   */
  private updateResourceUsage(): void {
    try {
      const memUsage = process.memoryUsage();
      const cpuUsage = process.cpuUsage();
      
      // 간단한 CPU 사용률 계산 (실제로는 더 정교한 계산이 필요)
      const cpuPercent = Math.min((cpuUsage.user + cpuUsage.system) / 1000000 * 100, 100);
      
      this.currentUsage = {
        cpu: cpuPercent,
        memory: memUsage.heapUsed,
        disk: 0, // 실제 구현에서는 fs.statSync 등을 사용
        network: 0, // 실제 구현에서는 네트워크 모니터링 라이브러리 사용
        timestamp: new Date()
      };
      
      this.emit('usageUpdated', this.currentUsage);
    } catch (error) {
      this.logger.error('Error updating resource usage', error as Error);
    }
  }

  /**
   * 제한 체크
   */
  private checkLimits(): void {
    const utilization = this.getResourceUtilization();
    const threshold = this.config.alertThreshold;
    
    // CPU 체크
    if (utilization.cpu > threshold) {
      this.emit('limitWarning', { 
        resource: 'cpu', 
        current: utilization.cpu, 
        threshold 
      });
    }
    
    // 메모리 체크
    if (utilization.memory > threshold) {
      this.emit('limitWarning', { 
        resource: 'memory', 
        current: utilization.memory, 
        threshold 
      });
    }
    
    // 디스크 체크
    if (utilization.disk > threshold) {
      this.emit('limitWarning', { 
        resource: 'disk', 
        current: utilization.disk, 
        threshold 
      });
    }
    
    // 작업 수 체크
    if (utilization.tasks > threshold) {
      this.emit('limitWarning', { 
        resource: 'tasks', 
        current: utilization.tasks, 
        threshold 
      });
    }

    // 전체 시스템 상태
    if (!this.isSystemHealthy()) {
      this.emit('systemOverloaded', utilization);
    }
  }

  /**
   * 작업 수용 가능 여부 체크
   */
  private canAccommodateTask(estimatedCost: ResourceUsage): boolean {
    const futureUsage = {
      cpu: this.currentUsage.cpu + estimatedCost.cpu,
      memory: this.currentUsage.memory + estimatedCost.memory,
      disk: this.currentUsage.disk + estimatedCost.disk,
      network: this.currentUsage.network + estimatedCost.network
    };
    
    return futureUsage.cpu <= this.limits.maxCpu * 100 &&
           futureUsage.memory <= this.limits.maxMemory &&
           futureUsage.disk <= this.limits.maxDisk &&
           futureUsage.network <= this.limits.maxNetwork;
  }

  /**
   * 우선순위 기반 작업 정리
   */
  public killLowPriorityTasks(minPriority: number): TaskInfo[] {
    const killedTasks: TaskInfo[] = [];
    
    for (const [taskId, task] of this.activeTasks) {
      if (task.priority <= minPriority) {
        this.activeTasks.delete(taskId);
        killedTasks.push(task);
        this.logger.info(`Low priority task killed: ${taskId} (priority: ${task.priority})`);
      }
    }
    
    if (killedTasks.length > 0) {
      this.emit('tasksKilled', killedTasks);
    }
    
    return killedTasks;
  }

  /**
   * 긴급 모드 진입 - 리소스 절약을 위한 조치
   */
  public enterEmergencyMode(): void {
    this.logger.warn('Entering emergency mode - killing low priority tasks');
    
    // 낮은 우선순위 작업들 정리
    const killedTasks = this.killLowPriorityTasks(5);
    
    // 제한 강화
    const originalLimits = { ...this.limits };
    this.limits.maxConcurrentTasks = Math.floor(this.limits.maxConcurrentTasks * 0.5);
    this.limits.maxRequestsPerSecond = Math.floor(this.limits.maxRequestsPerSecond * 0.3);
    
    this.emit('emergencyMode', {
      killedTasks: killedTasks.length,
      originalLimits,
      newLimits: this.limits
    });
  }

  /**
   * 현재 요청률 조회
   */
  public getCurrentRequestRate(): number {
    const now = new Date();
    const cutoff = new Date(now.getTime() - this.config.requestWindowSize);
    const recentRequests = this.requestHistory.filter(r => r.timestamp >= cutoff);
    return recentRequests.length / (this.config.requestWindowSize / 1000);
  }

  /**
   * 모니터링 상태 확인
   */
  public get isRunning(): boolean {
    return this.isMonitoring;
  }

  /**
   * 활성 작업 수 조회
   */
  public get activeTaskCount(): number {
    return this.activeTasks.size;
  }
}

/**
 * 기본 로거 구현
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