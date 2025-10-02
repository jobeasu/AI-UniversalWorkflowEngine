/**
 * WorkerPool.ts
 * 워커 풀 관리 시스템
 * 멀티 스레드 작업 처리, 워커 생명주기 관리, 부하 분산, 리소스 모니터링
 */

import { EventEmitter } from 'events';
import { Worker } from 'worker_threads';
import * as path from 'path';
import * as os from 'os';

export type WorkerStatus = 'idle' | 'busy' | 'error' | 'terminated';
export type TaskPriority = 'low' | 'normal' | 'high' | 'critical';
export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
export type LoadBalancingStrategy = 'round-robin' | 'least-loaded' | 'least-connections' | 'weighted';

export interface Task<TData = any, TResult = any> {
    /** 작업 ID */
    id: string;
    
    /** 작업 타입 */
    type: string;
    
    /** 작업 데이터 */
    data: TData;
    
    /** 우선순위 */
    priority: TaskPriority;
    
    /** 타임아웃 (밀리초) */
    timeout?: number;
    
    /** 재시도 횟수 */
    retries: number;
    
    /** 최대 재시도 횟수 */
    maxRetries: number;
    
    /** 생성 시간 */
    createdAt: Date;
    
    /** 시작 시간 */
    startedAt?: Date;
    
    /** 완료 시간 */
    completedAt?: Date;
    
    /** 작업 상태 */
    status: TaskStatus;
    
    /** 할당된 워커 ID */
    workerId?: string;
    
    /** 결과 */
    result?: TResult;
    
    /** 에러 */
    error?: Error;
    
    /** 진행률 (0-100) */
    progress?: number;
    
    /** 메타데이터 */
    metadata?: Record<string, any>;
}

export interface WorkerInfo {
    /** 워커 ID */
    id: string;
    
    /** 워커 인스턴스 */
    worker: Worker;
    
    /** 워커 상태 */
    status: WorkerStatus;
    
    /** 현재 작업 */
    currentTask?: Task;
    
    /** 처리된 작업 수 */
    completedTasks: number;
    
    /** 실패한 작업 수 */
    failedTasks: number;
    
    /** 총 처리 시간 */
    totalProcessingTime: number;
    
    /** 평균 처리 시간 */
    averageProcessingTime: number;
    
    /** CPU 사용률 */
    cpuUsage: number;
    
    /** 메모리 사용량 */
    memoryUsage: number;
    
    /** 생성 시간 */
    createdAt: Date;
    
    /** 마지막 활동 시간 */
    lastActivityAt: Date;
    
    /** 워커 설정 */
    config: WorkerConfig;
    
    /** 태그 (워커 그룹화용) */
    tags: string[];
}

export interface WorkerConfig {
    /** 워커 스크립트 경로 */
    scriptPath: string;
    
    /** 워커 데이터 */
    workerData?: any;
    
    /** 환경 변수 */
    env?: Record<string, string>;
    
    /** 실행 인수 */
    execArgv?: string[];
    
    /** STDIN 활성화 */
    stdin?: boolean;
    
    /** STDOUT 활성화 */
    stdout?: boolean;
    
    /** STDERR 활성화 */
    stderr?: boolean;
    
    /** 리소스 제한 */
    resourceLimits?: {
        /** 최대 힙 크기 (바이트) */
        maxOldGenerationSizeMb?: number;
        /** 최대 젊은 세대 크기 (바이트) */
        maxYoungGenerationSizeMb?: number;
        /** 코드 캐시 크기 (바이트) */
        codeRangeSizeMb?: number;
        /** 스택 크기 (바이트) */
        stackSizeMb?: number;
    };
}

export interface WorkerPoolConfig {
    /** 최소 워커 수 */
    minWorkers: number;
    
    /** 최대 워커 수 */
    maxWorkers: number;
    
    /** 초기 워커 수 */
    initialWorkers: number;
    
    /** 유휴 타임아웃 (밀리초) */
    idleTimeout: number;
    
    /** 작업 타임아웃 (밀리초) */
    taskTimeout: number;
    
    /** 최대 큐 크기 */
    maxQueueSize: number;
    
    /** 부하 분산 전략 */
    loadBalancingStrategy: LoadBalancingStrategy;
    
    /** 워커 재시작 임계값 */
    workerRestartThreshold: number;
    
    /** 자동 스케일링 */
    autoScaling: {
        /** 활성화 여부 */
        enabled: boolean;
        /** 스케일 업 임계값 */
        scaleUpThreshold: number;
        /** 스케일 다운 임계값 */
        scaleDownThreshold: number;
        /** 체크 간격 (밀리초) */
        checkInterval: number;
    };
    
    /** 모니터링 */
    monitoring: {
        /** 메트릭 수집 간격 (밀리초) */
        metricsInterval: number;
        /** 성능 추적 활성화 */
        enablePerformanceTracking: boolean;
        /** 리소스 모니터링 활성화 */
        enableResourceMonitoring: boolean;
    };
    
    /** 기본 워커 설정 */
    defaultWorkerConfig: WorkerConfig;
}

export interface PoolMetrics {
    /** 총 워커 수 */
    totalWorkers: number;
    
    /** 활성 워커 수 */
    activeWorkers: number;
    
    /** 유휴 워커 수 */
    idleWorkers: number;
    
    /** 에러 워커 수 */
    errorWorkers: number;
    
    /** 큐 크기 */
    queueSize: number;
    
    /** 총 처리된 작업 수 */
    totalCompletedTasks: number;
    
    /** 총 실패한 작업 수 */
    totalFailedTasks: number;
    
    /** 평균 작업 처리 시간 */
    averageTaskTime: number;
    
    /** 처리율 (작업/초) */
    throughput: number;
    
    /** CPU 사용률 */
    averageCpuUsage: number;
    
    /** 메모리 사용량 */
    averageMemoryUsage: number;
    
    /** 마지막 업데이트 시간 */
    lastUpdated: Date;
}

/**
 * 워커 풀 클래스
 * 멀티 스레드 작업 처리를 위한 워커 풀 관리
 */
export class WorkerPool extends EventEmitter {
    private config: WorkerPoolConfig;
    private workers: Map<string, WorkerInfo> = new Map();
    private taskQueue: Task[] = [];
    private pendingTasks: Map<string, Task> = new Map();
    private runningTasks: Map<string, Task> = new Map();
    private completedTasks: Map<string, Task> = new Map();
    private isRunning = false;
    private nextWorkerId = 0;
    private roundRobinIndex = 0;
    private metricsTimer?: NodeJS.Timeout;
    private autoScalingTimer?: NodeJS.Timeout;
    private cleanupTimer?: NodeJS.Timeout;

    constructor(config: Partial<WorkerPoolConfig> = {}) {
        super();
        
        const cpuCount = os.cpus().length;
        
        this.config = {
            minWorkers: Math.max(1, cpuCount / 4),
            maxWorkers: cpuCount * 2,
            initialWorkers: cpuCount,
            idleTimeout: 300000, // 5분
            taskTimeout: 60000, // 1분
            maxQueueSize: 1000,
            loadBalancingStrategy: 'least-loaded',
            workerRestartThreshold: 10, // 10회 실패시 재시작
            autoScaling: {
                enabled: true,
                scaleUpThreshold: 0.8, // 80% 사용률
                scaleDownThreshold: 0.3, // 30% 사용률
                checkInterval: 30000 // 30초
            },
            monitoring: {
                metricsInterval: 5000, // 5초
                enablePerformanceTracking: true,
                enableResourceMonitoring: true
            },
            defaultWorkerConfig: {
                scriptPath: path.join(__dirname, 'worker.js'),
                resourceLimits: {
                    maxOldGenerationSizeMb: 100,
                    maxYoungGenerationSizeMb: 50,
                    stackSizeMb: 4
                }
            },
            ...config
        };

        // 설정 검증
        if (this.config.minWorkers > this.config.maxWorkers) {
            throw new Error('minWorkers cannot be greater than maxWorkers');
        }
        
        if (this.config.initialWorkers < this.config.minWorkers || this.config.initialWorkers > this.config.maxWorkers) {
            throw new Error('initialWorkers must be between minWorkers and maxWorkers');
        }
    }

    /**
     * 워커 풀 시작
     */
    public async start(): Promise<void> {
        if (this.isRunning) {
            throw new Error('WorkerPool is already running');
        }

        console.log('[WorkerPool] Starting worker pool...');
        this.isRunning = true;

        // 초기 워커 생성
        for (let i = 0; i < this.config.initialWorkers; i++) {
            await this.createWorker();
        }

        // 모니터링 시작
        this.startMonitoring();

        // 자동 스케일링 시작
        if (this.config.autoScaling.enabled) {
            this.startAutoScaling();
        }

        // 정리 작업 시작
        this.startCleanupTimer();

        console.log(`[WorkerPool] Worker pool started with ${this.workers.size} workers`);
        this.emit('started', { workerCount: this.workers.size });
    }

    /**
     * 워커 풀 중지
     */
    public async stop(force: boolean = false): Promise<void> {
        if (!this.isRunning) {
            return;
        }

        console.log('[WorkerPool] Stopping worker pool...');
        this.isRunning = false;

        // 타이머 정리
        if (this.metricsTimer) {
            clearInterval(this.metricsTimer);
            this.metricsTimer = undefined;
        }

        if (this.autoScalingTimer) {
            clearInterval(this.autoScalingTimer);
            this.autoScalingTimer = undefined;
        }

        if (this.cleanupTimer) {
            clearInterval(this.cleanupTimer);
            this.cleanupTimer = undefined;
        }

        // 대기 중인 작업 취소
        for (const task of this.taskQueue) {
            task.status = 'cancelled';
            this.emit('taskCancelled', task);
        }
        this.taskQueue = [];

        // 실행 중인 작업 처리
        if (force) {
            // 강제 종료: 모든 워커 즉시 종료
            for (const workerInfo of this.workers.values()) {
                await workerInfo.worker.terminate();
            }
        } else {
            // 우아한 종료: 실행 중인 작업 완료 대기
            const runningTaskPromises = Array.from(this.runningTasks.values()).map(task => 
                new Promise<void>((resolve) => {
                    if (task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled') {
                        resolve();
                    } else {
                        const cleanup = () => {
                            this.off('taskCompleted', onComplete);
                            this.off('taskFailed', onComplete);
                            this.off('taskCancelled', onComplete);
                            resolve();
                        };
                        const onComplete = (completedTask: Task) => {
                            if (completedTask.id === task.id) {
                                cleanup();
                            }
                        };
                        this.on('taskCompleted', onComplete);
                        this.on('taskFailed', onComplete);
                        this.on('taskCancelled', onComplete);
                    }
                })
            );

            // 실행 중인 작업 완료 대기 (최대 30초)
            await Promise.race([
                Promise.all(runningTaskPromises),
                new Promise(resolve => setTimeout(resolve, 30000))
            ]);

            // 모든 워커 종료
            for (const workerInfo of this.workers.values()) {
                await workerInfo.worker.terminate();
            }
        }

        this.workers.clear();
        this.pendingTasks.clear();
        this.runningTasks.clear();

        console.log('[WorkerPool] Worker pool stopped');
        this.emit('stopped');
    }

    /**
     * 워커 생성
     */
    private async createWorker(workerConfig?: Partial<WorkerConfig>, tags: string[] = []): Promise<WorkerInfo> {
        const workerId = `worker_${this.nextWorkerId++}`;
        const config = { ...this.config.defaultWorkerConfig, ...workerConfig };

        try {
            const worker = new Worker(config.scriptPath, {
                workerData: config.workerData,
                env: config.env,
                execArgv: config.execArgv,
                stdin: config.stdin,
                stdout: config.stdout,
                stderr: config.stderr,
                resourceLimits: config.resourceLimits
            });

            const workerInfo: WorkerInfo = {
                id: workerId,
                worker,
                status: 'idle',
                completedTasks: 0,
                failedTasks: 0,
                totalProcessingTime: 0,
                averageProcessingTime: 0,
                cpuUsage: 0,
                memoryUsage: 0,
                createdAt: new Date(),
                lastActivityAt: new Date(),
                config,
                tags
            };

            // 워커 이벤트 리스너 설정
            this.setupWorkerEventListeners(workerInfo);

            this.workers.set(workerId, workerInfo);

            console.log(`[WorkerPool] Worker created: ${workerId}`);
            this.emit('workerCreated', workerInfo);

            return workerInfo;

        } catch (error) {
            console.error(`[WorkerPool] Failed to create worker ${workerId}:`, error);
            throw error;
        }
    }

    /**
     * 워커 이벤트 리스너 설정
     */
    private setupWorkerEventListeners(workerInfo: WorkerInfo): void {
        const { worker, id } = workerInfo;

        // 메시지 수신
        worker.on('message', (message) => {
            this.handleWorkerMessage(workerInfo, message);
        });

        // 에러 처리
        worker.on('error', (error) => {
            console.error(`[WorkerPool] Worker ${id} error:`, error);
            workerInfo.status = 'error';
            this.emit('workerError', workerInfo, error);
            
            // 현재 작업이 있으면 실패 처리
            if (workerInfo.currentTask) {
                this.handleTaskFailure(workerInfo.currentTask, error);
            }
        });

        // 종료 처리
        worker.on('exit', (code) => {
            console.log(`[WorkerPool] Worker ${id} exited with code ${code}`);
            workerInfo.status = 'terminated';
            this.emit('workerExit', workerInfo, code);
            
            // 워커 제거
            this.workers.delete(id);
            
            // 현재 작업이 있으면 실패 처리
            if (workerInfo.currentTask) {
                this.handleTaskFailure(workerInfo.currentTask, new Error(`Worker terminated with code ${code}`));
            }

            // 실행 중이고 최소 워커 수보다 적으면 새 워커 생성
            if (this.isRunning && this.workers.size < this.config.minWorkers) {
                setImmediate(() => this.createWorker());
            }
        });

        // 온라인 상태 처리
        worker.on('online', () => {
            console.log(`[WorkerPool] Worker ${id} is online`);
            this.emit('workerOnline', workerInfo);
        });
    }

    /**
     * 워커 메시지 처리
     */
    private handleWorkerMessage(workerInfo: WorkerInfo, message: any): void {
        workerInfo.lastActivityAt = new Date();

        switch (message.type) {
            case 'taskCompleted':
                this.handleTaskCompletion(workerInfo, message.taskId, message.result);
                break;
                
            case 'taskFailed':
                this.handleTaskFailure(this.runningTasks.get(message.taskId)!, new Error(message.error));
                break;
                
            case 'taskProgress':
                this.handleTaskProgress(message.taskId, message.progress);
                break;
                
            case 'resourceUsage':
                workerInfo.cpuUsage = message.cpuUsage;
                workerInfo.memoryUsage = message.memoryUsage;
                break;
                
            default:
                console.warn(`[WorkerPool] Unknown message type from worker ${workerInfo.id}:`, message.type);
        }
    }

    /**
     * 작업 완료 처리
     */
    private handleTaskCompletion(workerInfo: WorkerInfo, taskId: string, result: any): void {
        const task = this.runningTasks.get(taskId);
        if (!task) {
            return;
        }

        const processingTime = Date.now() - (task.startedAt?.getTime() || Date.now());
        
        task.status = 'completed';
        task.result = result;
        task.completedAt = new Date();
        
        // 워커 상태 업데이트
        workerInfo.status = 'idle';
        workerInfo.currentTask = undefined;
        workerInfo.completedTasks++;
        workerInfo.totalProcessingTime += processingTime;
        workerInfo.averageProcessingTime = workerInfo.totalProcessingTime / workerInfo.completedTasks;
        
        // 작업 이동
        this.runningTasks.delete(taskId);
        this.completedTasks.set(taskId, task);

        console.log(`[WorkerPool] Task completed: ${taskId} (${processingTime}ms)`);
        this.emit('taskCompleted', task);

        // 다음 작업 할당
        this.assignNextTask();
    }

    /**
     * 작업 실패 처리
     */
    private handleTaskFailure(task: Task, error: Error): void {
        if (!task) {
            return;
        }

        const workerInfo = task.workerId ? this.workers.get(task.workerId) : undefined;
        
        task.error = error;
        task.retries++;

        // 재시도 가능한 경우
        if (task.retries <= task.maxRetries) {
            task.status = 'pending';
            task.workerId = undefined;
            task.startedAt = undefined;
            
            // 우선순위 큐에 다시 추가
            this.addToQueue(task);
            
            console.log(`[WorkerPool] Task retry ${task.retries}/${task.maxRetries}: ${task.id}`);
            this.emit('taskRetry', task);
        } else {
            // 최종 실패
            task.status = 'failed';
            task.completedAt = new Date();
            
            this.runningTasks.delete(task.id);
            
            console.error(`[WorkerPool] Task failed: ${task.id} - ${error.message}`);
            this.emit('taskFailed', task);
        }

        // 워커 상태 업데이트
        if (workerInfo) {
            workerInfo.status = 'idle';
            workerInfo.currentTask = undefined;
            workerInfo.failedTasks++;
        }

        // 다음 작업 할당
        this.assignNextTask();
    }

    /**
     * 작업 진행률 처리
     */
    private handleTaskProgress(taskId: string, progress: number): void {
        const task = this.runningTasks.get(taskId);
        if (task) {
            task.progress = Math.max(0, Math.min(100, progress));
            this.emit('taskProgress', task);
        }
    }

    /**
     * 작업 제출
     */
    public async submitTask<TData = any, TResult = any>(
        type: string,
        data: TData,
        options: Partial<Omit<Task<TData, TResult>, 'id' | 'type' | 'data' | 'createdAt' | 'status' | 'retries'>> = {}
    ): Promise<string> {
        if (!this.isRunning) {
            throw new Error('WorkerPool is not running');
        }

        if (this.taskQueue.length >= this.config.maxQueueSize) {
            throw new Error('Task queue is full');
        }

        const taskId = this.generateTaskId();
        const task: Task<TData, TResult> = {
            id: taskId,
            type,
            data,
            priority: options.priority || 'normal',
            timeout: options.timeout || this.config.taskTimeout,
            retries: 0,
            maxRetries: options.maxRetries || 3,
            createdAt: new Date(),
            status: 'pending',
            metadata: options.metadata
        };

        this.pendingTasks.set(taskId, task);
        this.addToQueue(task);

        console.log(`[WorkerPool] Task submitted: ${taskId} (type: ${type})`);
        this.emit('taskSubmitted', task);

        // 즉시 할당 시도
        this.assignNextTask();

        return taskId;
    }

    /**
     * 우선순위 큐에 작업 추가
     */
    private addToQueue(task: Task): void {
        const priorityOrder: Record<TaskPriority, number> = { 'critical': 0, 'high': 1, 'normal': 2, 'low': 3 };
        
        let insertIndex = this.taskQueue.length;
        for (let i = 0; i < this.taskQueue.length; i++) {
            const queueTask = this.taskQueue[i];
            if (!queueTask) continue;
            
            const currentTaskPriority = priorityOrder[queueTask.priority];
            const newTaskPriority = priorityOrder[task.priority];
            
            if (newTaskPriority < currentTaskPriority) {
                insertIndex = i;
                break;
            }
        }
        
        this.taskQueue.splice(insertIndex, 0, task);
    }

    /**
     * 다음 작업 할당
     */
    private assignNextTask(): void {
        if (this.taskQueue.length === 0) {
            return;
        }

        const availableWorker = this.findAvailableWorker();
        if (!availableWorker) {
            return;
        }

        const task = this.taskQueue.shift()!;
        this.assignTaskToWorker(task, availableWorker);
    }

    /**
     * 사용 가능한 워커 찾기
     */
    private findAvailableWorker(): WorkerInfo | undefined {
        const idleWorkers = Array.from(this.workers.values()).filter(w => w.status === 'idle');
        
        if (idleWorkers.length === 0) {
            return undefined;
        }

        switch (this.config.loadBalancingStrategy) {
            case 'round-robin':
                const worker = idleWorkers[this.roundRobinIndex % idleWorkers.length];
                this.roundRobinIndex++;
                return worker;
                
            case 'least-loaded':
                return idleWorkers.reduce((prev, curr) => 
                    prev.completedTasks < curr.completedTasks ? prev : curr
                );
                
            case 'least-connections':
                return idleWorkers.reduce((prev, curr) => 
                    prev.completedTasks + prev.failedTasks < curr.completedTasks + curr.failedTasks ? prev : curr
                );
                
            case 'weighted':
                // 가중치 기반 (성능 기반)
                return idleWorkers.reduce((prev, curr) => 
                    prev.averageProcessingTime < curr.averageProcessingTime ? prev : curr
                );
                
            default:
                return idleWorkers[0];
        }
    }

    /**
     * 워커에 작업 할당
     */
    private assignTaskToWorker(task: Task, workerInfo: WorkerInfo): void {
        task.status = 'running';
        task.startedAt = new Date();
        task.workerId = workerInfo.id;
        
        workerInfo.status = 'busy';
        workerInfo.currentTask = task;
        
        this.pendingTasks.delete(task.id);
        this.runningTasks.set(task.id, task);

        // 워커에 작업 전송
        workerInfo.worker.postMessage({
            type: 'executeTask',
            task: {
                id: task.id,
                type: task.type,
                data: task.data,
                timeout: task.timeout
            }
        });

        // 타임아웃 설정
        if (task.timeout) {
            setTimeout(() => {
                if (this.runningTasks.has(task.id) && task.status === 'running') {
                    this.handleTaskFailure(task, new Error('Task timeout'));
                }
            }, task.timeout);
        }

        console.log(`[WorkerPool] Task assigned: ${task.id} -> Worker ${workerInfo.id}`);
        this.emit('taskAssigned', task, workerInfo);
    }

    /**
     * 작업 취소
     */
    public async cancelTask(taskId: string): Promise<boolean> {
        const task = this.pendingTasks.get(taskId) || this.runningTasks.get(taskId);
        if (!task) {
            return false;
        }

        task.status = 'cancelled';
        task.completedAt = new Date();

        if (this.pendingTasks.has(taskId)) {
            // 대기 중인 작업: 큐에서 제거
            this.pendingTasks.delete(taskId);
            const queueIndex = this.taskQueue.findIndex(t => t.id === taskId);
            if (queueIndex >= 0) {
                this.taskQueue.splice(queueIndex, 1);
            }
        } else if (this.runningTasks.has(taskId)) {
            // 실행 중인 작업: 워커에 취소 신호
            this.runningTasks.delete(taskId);
            const workerInfo = task.workerId ? this.workers.get(task.workerId) : undefined;
            if (workerInfo) {
                workerInfo.worker.postMessage({
                    type: 'cancelTask',
                    taskId
                });
                workerInfo.status = 'idle';
                workerInfo.currentTask = undefined;
            }
        }

        console.log(`[WorkerPool] Task cancelled: ${taskId}`);
        this.emit('taskCancelled', task);

        return true;
    }

    /**
     * 모니터링 시작
     */
    private startMonitoring(): void {
        this.metricsTimer = setInterval(() => {
            if (this.config.monitoring.enableResourceMonitoring) {
                this.collectResourceMetrics();
            }
            this.emit('metricsUpdated', this.getMetrics());
        }, this.config.monitoring.metricsInterval);
    }

    /**
     * 자동 스케일링 시작
     */
    private startAutoScaling(): void {
        this.autoScalingTimer = setInterval(() => {
            this.performAutoScaling();
        }, this.config.autoScaling.checkInterval);
    }

    /**
     * 정리 타이머 시작
     */
    private startCleanupTimer(): void {
        this.cleanupTimer = setInterval(() => {
            this.performCleanup();
        }, 60000); // 1분마다
    }

    /**
     * 자동 스케일링 수행
     */
    private performAutoScaling(): void {
        if (!this.config.autoScaling.enabled) {
            return;
        }

        const metrics = this.getMetrics();
        const utilizationRate = metrics.totalWorkers > 0 ? (metrics.totalWorkers - metrics.idleWorkers) / metrics.totalWorkers : 0;

        if (utilizationRate >= this.config.autoScaling.scaleUpThreshold && this.workers.size < this.config.maxWorkers) {
            // 스케일 업
            this.createWorker().catch(error => {
                console.error('[WorkerPool] Failed to scale up:', error);
            });
            console.log(`[WorkerPool] Scaling up: utilization ${(utilizationRate * 100).toFixed(1)}%`);
        } else if (utilizationRate <= this.config.autoScaling.scaleDownThreshold && this.workers.size > this.config.minWorkers) {
            // 스케일 다운: 가장 오래 유휴 상태인 워커 종료
            const idleWorkers = Array.from(this.workers.values())
                .filter(w => w.status === 'idle')
                .sort((a, b) => a.lastActivityAt.getTime() - b.lastActivityAt.getTime());
            
            if (idleWorkers.length > 0) {
                const workerToTerminate = idleWorkers[0];
                if (workerToTerminate) {
                    this.terminateWorker(workerToTerminate.id);
                    console.log(`[WorkerPool] Scaling down: utilization ${(utilizationRate * 100).toFixed(1)}%`);
                }
            }
        }
    }

    /**
     * 워커 종료
     */
    private async terminateWorker(workerId: string): Promise<boolean> {
        const workerInfo = this.workers.get(workerId);
        if (!workerInfo) {
            return false;
        }

        // 실행 중인 작업이 있으면 대기
        if (workerInfo.status === 'busy' && workerInfo.currentTask) {
            return false; // 실행 중인 작업이 완료될 때까지 대기
        }

        try {
            await workerInfo.worker.terminate();
            this.workers.delete(workerId);
            console.log(`[WorkerPool] Worker terminated: ${workerId}`);
            return true;
        } catch (error) {
            console.error(`[WorkerPool] Failed to terminate worker ${workerId}:`, error);
            return false;
        }
    }

    /**
     * 리소스 메트릭 수집
     */
    private collectResourceMetrics(): void {
        // 워커별 리소스 사용량 요청
        for (const workerInfo of this.workers.values()) {
            workerInfo.worker.postMessage({ type: 'getResourceUsage' });
        }
    }

    /**
     * 정리 작업 수행
     */
    private performCleanup(): void {
        const now = Date.now();
        let cleanedTasks = 0;

        // 완료된 작업 중 오래된 것들 정리 (1시간 후)
        for (const [taskId, task] of this.completedTasks.entries()) {
            if (task.completedAt && now - task.completedAt.getTime() > 3600000) {
                this.completedTasks.delete(taskId);
                cleanedTasks++;
            }
        }

        // 유휴 워커 정리 (설정된 유휴 타임아웃 후)
        for (const workerInfo of this.workers.values()) {
            if (workerInfo.status === 'idle' && 
                now - workerInfo.lastActivityAt.getTime() > this.config.idleTimeout &&
                this.workers.size > this.config.minWorkers) {
                this.terminateWorker(workerInfo.id);
            }
        }

        if (cleanedTasks > 0) {
            console.log(`[WorkerPool] Cleaned up ${cleanedTasks} completed tasks`);
        }
    }

    /**
     * 작업 ID 생성
     */
    private generateTaskId(): string {
        return `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 메트릭 조회
     */
    public getMetrics(): PoolMetrics {
        const workers = Array.from(this.workers.values());
        const totalCpuUsage = workers.reduce((sum, w) => sum + w.cpuUsage, 0);
        const totalMemoryUsage = workers.reduce((sum, w) => sum + w.memoryUsage, 0);
        const totalProcessingTime = workers.reduce((sum, w) => sum + w.totalProcessingTime, 0);
        const totalCompletedTasks = workers.reduce((sum, w) => sum + w.completedTasks, 0);
        const totalFailedTasks = workers.reduce((sum, w) => sum + w.failedTasks, 0);

        return {
            totalWorkers: this.workers.size,
            activeWorkers: workers.filter(w => w.status === 'busy').length,
            idleWorkers: workers.filter(w => w.status === 'idle').length,
            errorWorkers: workers.filter(w => w.status === 'error').length,
            queueSize: this.taskQueue.length,
            totalCompletedTasks,
            totalFailedTasks,
            averageTaskTime: totalCompletedTasks > 0 ? totalProcessingTime / totalCompletedTasks : 0,
            throughput: 0, // 실제 구현에서는 시간 윈도우 기반 계산
            averageCpuUsage: this.workers.size > 0 ? totalCpuUsage / this.workers.size : 0,
            averageMemoryUsage: this.workers.size > 0 ? totalMemoryUsage / this.workers.size : 0,
            lastUpdated: new Date()
        };
    }

    /**
     * 작업 상태 조회
     */
    public getTaskStatus(taskId: string): Task | undefined {
        return this.pendingTasks.get(taskId) || 
               this.runningTasks.get(taskId) || 
               this.completedTasks.get(taskId);
    }

    /**
     * 워커 정보 조회
     */
    public getWorkers(): WorkerInfo[] {
        return Array.from(this.workers.values());
    }

    /**
     * 특정 워커 조회
     */
    public getWorker(workerId: string): WorkerInfo | undefined {
        return this.workers.get(workerId);
    }

    /**
     * 큐 상태 조회
     */
    public getQueueStatus() {
        return {
            pending: this.taskQueue.length,
            running: this.runningTasks.size,
            completed: this.completedTasks.size,
            queue: this.taskQueue.map(t => ({
                id: t.id,
                type: t.type,
                priority: t.priority,
                createdAt: t.createdAt
            }))
        };
    }
}

export default WorkerPool;