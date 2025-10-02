/**
 * TaskScheduler.ts
 * 작업 스케줄링 및 실행 관리 시스템
 * 시간 기반 스케줄링, 우선순위 관리, 병렬 실행 제어
 */

import { EventEmitter } from 'events';

// 간단한 Logger 인터페이스 정의 (utils/Logger.ts에서 임포트 실패시)
interface LoggerInterface {
    info(message: string, ...args: any[]): void;
    warn(message: string, ...args: any[]): void;
    error(message: string, error?: Error, ...args: any[]): void;
    debug(message: string, ...args: any[]): void;
}

class SimpleLogger implements LoggerInterface {
    constructor(private name: string) {}
    
    info(message: string, ...args: any[]): void {
        console.log(`[${this.name}] INFO: ${message}`, ...args);
    }
    
    warn(message: string, ...args: any[]): void {
        console.warn(`[${this.name}] WARN: ${message}`, ...args);
    }
    
    error(message: string, error?: Error, ...args: any[]): void {
        if (error) {
            console.error(`[${this.name}] ERROR: ${message}`, error, ...args);
        } else {
            console.error(`[${this.name}] ERROR: ${message}`, ...args);
        }
    }
    
    debug(message: string, ...args: any[]): void {
        console.debug(`[${this.name}] DEBUG: ${message}`, ...args);
    }
}

export type ScheduleType = 'once' | 'interval' | 'cron' | 'delayed' | 'immediate';
export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled' | 'paused';
export type TaskPriority = 'low' | 'normal' | 'high' | 'critical';

export interface ScheduledTask {
    /** 작업 식별자 */
    id: string;
    
    /** 작업 이름 */
    name: string;
    
    /** 작업 설명 */
    description?: string;
    
    /** 실행할 함수 */
    handler: TaskHandler;
    
    /** 스케줄 설정 */
    schedule: {
        type: ScheduleType;
        /** cron 표현식 (type이 'cron'인 경우) */
        cronExpression?: string;
        /** 간격 (밀리초, type이 'interval'인 경우) */
        interval?: number;
        /** 지연 시간 (밀리초, type이 'delayed'인 경우) */
        delay?: number;
        /** 실행 시각 (type이 'once'인 경우) */
        executeAt?: Date;
    };
    
    /** 작업 우선순위 */
    priority: TaskPriority;
    
    /** 최대 재시도 횟수 */
    maxRetries: number;
    
    /** 타임아웃 (밀리초) */
    timeout?: number;
    
    /** 작업 메타데이터 */
    metadata?: Record<string, any>;
    
    /** 실행 상태 */
    status: TaskStatus;
    
    /** 생성 시간 */
    createdAt: Date;
    
    /** 마지막 실행 시간 */
    lastExecutedAt?: Date;
    
    /** 다음 실행 시간 */
    nextExecuteAt?: Date;
    
    /** 실행 횟수 */
    executionCount: number;
    
    /** 실패 횟수 */
    failureCount: number;
    
    /** 마지막 에러 */
    lastError?: Error;
}

export interface TaskExecutionContext {
    /** 작업 정보 */
    task: ScheduledTask;
    
    /** 실행 시작 시간 */
    startTime: Date;
    
    /** 실행 ID */
    executionId: string;
    
    /** 취소 신호 */
    signal: AbortSignal;
    
    /** 로거 */
    logger: LoggerInterface;
    
    /** 진행률 업데이트 함수 */
    updateProgress: (progress: number, message?: string) => void;
}

export interface TaskResult {
    /** 성공 여부 */
    success: boolean;
    
    /** 결과 데이터 */
    result?: any;
    
    /** 에러 정보 */
    error?: Error;
    
    /** 실행 시간 (밀리초) */
    executionTime: number;
    
    /** 메모리 사용량 */
    memoryUsage?: NodeJS.MemoryUsage;
    
    /** 메타데이터 */
    metadata?: Record<string, any>;
}

export type TaskHandler = (context: TaskExecutionContext) => Promise<any>;

export interface TaskSchedulerConfig {
    /** 최대 동시 실행 작업 수 */
    maxConcurrentTasks: number;
    
    /** 작업 큐 크기 제한 */
    maxQueueSize: number;
    
    /** 기본 타임아웃 (밀리초) */
    defaultTimeout: number;
    
    /** 기본 재시도 횟수 */
    defaultMaxRetries: number;
    
    /** 정리 작업 간격 (밀리초) */
    cleanupInterval: number;
    
    /** 완료된 작업 보관 기간 (밀리초) */
    completedTaskRetentionTime: number;
    
    /** 에러 처리 전략 */
    errorHandling: {
        /** 재시도 지연 시간 계산 함수 */
        retryDelayCalculator: (attempt: number) => number;
        
        /** 최대 재시도 지연 시간 */
        maxRetryDelay: number;
        
        /** 백오프 전략 */
        backoffStrategy: 'linear' | 'exponential' | 'fixed';
    };
    
    /** 성능 모니터링 설정 */
    monitoring: {
        /** 메트릭 수집 여부 */
        collectMetrics: boolean;
        
        /** 실행 히스토리 보관 수 */
        historySize: number;
        
        /** 성능 경고 임계값 */
        performanceThresholds: {
            /** 실행 시간 경고 (밀리초) */
            executionTime: number;
            
            /** 메모리 사용량 경고 (바이트) */
            memoryUsage: number;
            
            /** 큐 대기 시간 경고 (밀리초) */
            queueWaitTime: number;
        };
    };
}

export interface TaskMetrics {
    /** 총 작업 수 */
    totalTasks: number;
    
    /** 실행 중인 작업 수 */
    runningTasks: number;
    
    /** 대기 중인 작업 수 */
    pendingTasks: number;
    
    /** 완료된 작업 수 */
    completedTasks: number;
    
    /** 실패한 작업 수 */
    failedTasks: number;
    
    /** 취소된 작업 수 */
    cancelledTasks: number;
    
    /** 평균 실행 시간 */
    averageExecutionTime: number;
    
    /** 성공률 */
    successRate: number;
    
    /** 마지막 업데이트 시간 */
    lastUpdated: Date;
}

/**
 * 작업 스케줄러 클래스
 * 다양한 스케줄링 방식을 지원하며 우선순위와 동시 실행을 관리합니다.
 */
export class TaskScheduler extends EventEmitter {
    private config: TaskSchedulerConfig;
    private logger: LoggerInterface;
    private tasks: Map<string, ScheduledTask> = new Map();
    private runningTasks: Map<string, AbortController> = new Map();
    private taskQueue: ScheduledTask[] = [];
    private timers: Map<string, NodeJS.Timeout> = new Map();
    private metrics: TaskMetrics;
    private isRunning = false;
    private cleanupTimer?: NodeJS.Timeout;

    constructor(config: Partial<TaskSchedulerConfig> = {}) {
        super();
        this.logger = new SimpleLogger('TaskScheduler');
        
        this.config = {
            maxConcurrentTasks: 10,
            maxQueueSize: 1000,
            defaultTimeout: 30000, // 30초
            defaultMaxRetries: 3,
            cleanupInterval: 60000, // 1분
            completedTaskRetentionTime: 86400000, // 24시간
            errorHandling: {
                retryDelayCalculator: (attempt: number) => Math.min(1000 * Math.pow(2, attempt), 30000),
                maxRetryDelay: 30000,
                backoffStrategy: 'exponential'
            },
            monitoring: {
                collectMetrics: true,
                historySize: 100,
                performanceThresholds: {
                    executionTime: 60000, // 1분
                    memoryUsage: 100 * 1024 * 1024, // 100MB
                    queueWaitTime: 30000 // 30초
                }
            },
            ...config
        };

        this.metrics = {
            totalTasks: 0,
            runningTasks: 0,
            pendingTasks: 0,
            completedTasks: 0,
            failedTasks: 0,
            cancelledTasks: 0,
            averageExecutionTime: 0,
            successRate: 0,
            lastUpdated: new Date()
        };
    }

    /**
     * 스케줄러 시작
     */
    public async start(): Promise<void> {
        if (this.isRunning) {
            this.logger.warn('TaskScheduler is already running, skipping start');
            return;
        }

        this.logger.info('Starting task scheduler...');
        this.isRunning = true;

        // 정리 작업 타이머 설정
        this.setupCleanupTimer();

        // 기존 작업들의 스케줄 복원
        await this.restoreSchedules();

        this.logger.info('Task scheduler started successfully');
        this.emit('started');
    }

    /**
     * 스케줄러 중지
     */
    public async stop(): Promise<void> {
        if (!this.isRunning) {
            return;
        }

        this.logger.info('Stopping task scheduler...');
        this.isRunning = false;

        // 모든 타이머 정리
        this.clearAllTimers();

        // 실행 중인 작업 취소
        await this.cancelAllRunningTasks();

        // 정리 타이머 해제
        if (this.cleanupTimer) {
            clearInterval(this.cleanupTimer);
            this.cleanupTimer = undefined;
        }

        this.logger.info('Task scheduler stopped successfully');
        this.emit('stopped');
    }

    /**
     * 작업 스케줄 등록
     */
    public scheduleTask(
        id: string,
        name: string,
        handler: TaskHandler,
        schedule: ScheduledTask['schedule'],
        options: Partial<Omit<ScheduledTask, 'id' | 'name' | 'handler' | 'schedule' | 'status' | 'createdAt' | 'executionCount' | 'failureCount'>> = {}
    ): ScheduledTask {
        if (this.tasks.has(id)) {
            throw new Error(`Task with id '${id}' already exists`);
        }

        if (this.tasks.size >= this.config.maxQueueSize) {
            throw new Error('Task queue is full');
        }

        const task: ScheduledTask = {
            id,
            name,
            handler,
            schedule,
            priority: options.priority || 'normal',
            maxRetries: options.maxRetries ?? this.config.defaultMaxRetries,
            timeout: options.timeout,
            metadata: options.metadata,
            description: options.description,
            status: 'pending',
            createdAt: new Date(),
            executionCount: 0,
            failureCount: 0,
            ...options
        };

        // 다음 실행 시간 계산
        this.calculateNextExecution(task);

        this.tasks.set(id, task);
        this.scheduleExecution(task);

        this.logger.info(`Task scheduled: ${name} (${id})`);
        this.emit('taskScheduled', task);

        this.updateMetrics();
        return task;
    }

    /**
     * 작업 취소
     */
    public async cancelTask(taskId: string): Promise<boolean> {
        const task = this.tasks.get(taskId);
        if (!task) {
            return false;
        }

        // 타이머 해제
        const timer = this.timers.get(taskId);
        if (timer) {
            clearTimeout(timer);
            this.timers.delete(taskId);
        }

        // 실행 중인 경우 중단
        const controller = this.runningTasks.get(taskId);
        if (controller) {
            controller.abort();
        }

        task.status = 'cancelled';
        this.logger.info(`Task cancelled: ${task.name} (${taskId})`);
        this.emit('taskCancelled', task);

        this.updateMetrics();
        return true;
    }

    /**
     * 작업 일시 정지
     */
    public pauseTask(taskId: string): boolean {
        const task = this.tasks.get(taskId);
        if (!task || task.status !== 'pending') {
            return false;
        }

        // 타이머 해제
        const timer = this.timers.get(taskId);
        if (timer) {
            clearTimeout(timer);
            this.timers.delete(taskId);
        }

        task.status = 'paused';
        this.logger.info(`Task paused: ${task.name} (${taskId})`);
        this.emit('taskPaused', task);

        return true;
    }

    /**
     * 작업 재개
     */
    public resumeTask(taskId: string): boolean {
        const task = this.tasks.get(taskId);
        if (!task || task.status !== 'paused') {
            return false;
        }

        task.status = 'pending';
        this.calculateNextExecution(task);
        this.scheduleExecution(task);

        this.logger.info(`Task resumed: ${task.name} (${taskId})`);
        this.emit('taskResumed', task);

        return true;
    }

    /**
     * 작업 정보 조회
     */
    public getTask(taskId: string): ScheduledTask | undefined {
        return this.tasks.get(taskId);
    }

    /**
     * 모든 작업 목록 조회
     */
    public getAllTasks(): ScheduledTask[] {
        return Array.from(this.tasks.values());
    }

    /**
     * 상태별 작업 목록 조회
     */
    public getTasksByStatus(status: TaskStatus): ScheduledTask[] {
        return Array.from(this.tasks.values()).filter(task => task.status === status);
    }

    /**
     * 메트릭 조회
     */
    public getMetrics(): TaskMetrics {
        return { ...this.metrics };
    }

    /**
     * 다음 실행 시간 계산
     */
    private calculateNextExecution(task: ScheduledTask): void {
        const now = new Date();
        
        switch (task.schedule.type) {
            case 'immediate':
                task.nextExecuteAt = now;
                break;
                
            case 'once':
                task.nextExecuteAt = task.schedule.executeAt || now;
                break;
                
            case 'delayed':
                const delay = task.schedule.delay || 0;
                task.nextExecuteAt = new Date(now.getTime() + delay);
                break;
                
            case 'interval':
                if (task.lastExecutedAt && task.schedule.interval) {
                    task.nextExecuteAt = new Date(task.lastExecutedAt.getTime() + task.schedule.interval);
                } else {
                    task.nextExecuteAt = now;
                }
                break;
                
            case 'cron':
                // 간단한 cron 파싱 (실제로는 cron-parser 라이브러리 사용 권장)
                task.nextExecuteAt = this.parseCronExpression(task.schedule.cronExpression || '0 * * * *');
                break;
                
            default:
                task.nextExecuteAt = now;
        }
    }

    /**
     * 작업 실행 스케줄링
     */
    private scheduleExecution(task: ScheduledTask): void {
        if (!this.isRunning || !task.nextExecuteAt) {
            return;
        }

        const delay = Math.max(0, task.nextExecuteAt.getTime() - Date.now());
        
        const timer = setTimeout(async () => {
            this.timers.delete(task.id);
            await this.executeTask(task);
        }, delay);

        this.timers.set(task.id, timer);
    }

    /**
     * 작업 실행
     */
    private async executeTask(task: ScheduledTask): Promise<void> {
        if (!this.isRunning || task.status !== 'pending') {
            return;
        }

        // 동시 실행 제한 확인
        if (this.runningTasks.size >= this.config.maxConcurrentTasks) {
            // 우선순위에 따라 큐에 추가
            this.addToQueue(task);
            return;
        }

        const executionId = `${task.id}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const controller = new AbortController();
        const startTime = new Date();

        task.status = 'running';
        task.lastExecutedAt = startTime;
        task.executionCount++;
        
        this.runningTasks.set(task.id, controller);

        const context: TaskExecutionContext = {
            task,
            startTime,
            executionId,
            signal: controller.signal,
            logger: new SimpleLogger(`Task:${task.name}`),
            updateProgress: (progress: number, message?: string) => {
                this.emit('taskProgress', task, progress, message);
            }
        };

        this.logger.info(`Executing task: ${task.name} (${task.id})`);
        this.emit('taskStarted', task, context);

        try {
            // 타임아웃 설정
            const timeout = task.timeout || this.config.defaultTimeout;
            const timeoutPromise = new Promise((_, reject) => {
                const timer = setTimeout(() => {
                    reject(new Error(`Task execution timeout after ${timeout}ms`));
                }, timeout);
                
                controller.signal.addEventListener('abort', () => {
                    clearTimeout(timer);
                });
            });

            // 작업 실행
            const resultPromise = task.handler(context);
            const result = await Promise.race([resultPromise, timeoutPromise]);

            // 성공 처리
            const executionTime = Date.now() - startTime.getTime();
            const taskResult: TaskResult = {
                success: true,
                result,
                executionTime,
                memoryUsage: process.memoryUsage(),
                metadata: { executionId }
            };

            task.status = 'completed';
            task.failureCount = 0; // 성공시 실패 카운트 리셋

            this.logger.info(`Task completed: ${task.name} (${task.id}) in ${executionTime}ms`);
            this.emit('taskCompleted', task, taskResult);

            // 다음 실행 스케줄링 (반복 작업인 경우)
            this.scheduleNextExecution(task);

        } catch (error) {
            // 실패 처리
            await this.handleTaskFailure(task, error as Error, startTime);
        } finally {
            this.runningTasks.delete(task.id);
            this.updateMetrics();
            
            // 큐에서 다음 작업 실행
            this.processQueue();
        }
    }

    /**
     * 작업 실패 처리
     */
    private async handleTaskFailure(task: ScheduledTask, error: Error, startTime: Date): Promise<void> {
        const executionTime = Date.now() - startTime.getTime();
        task.failureCount++;
        task.lastError = error;

        const taskResult: TaskResult = {
            success: false,
            error,
            executionTime,
            memoryUsage: process.memoryUsage()
        };

        this.logger.error(`Task failed: ${task.name} (${task.id})`, error);
        this.emit('taskFailed', task, taskResult);

        // 재시도 로직
        if (task.failureCount <= task.maxRetries) {
            const delay = this.config.errorHandling.retryDelayCalculator(task.failureCount);
            
            this.logger.info(`Scheduling retry for task: ${task.name} (${task.id}) in ${delay}ms`);
            
            task.status = 'pending';
            task.nextExecuteAt = new Date(Date.now() + delay);
            
            setTimeout(() => {
                this.scheduleExecution(task);
            }, delay);
            
            this.emit('taskRetry', task, task.failureCount);
        } else {
            task.status = 'failed';
            this.emit('taskMaxRetriesExceeded', task);
        }
    }

    /**
     * 우선순위 큐에 작업 추가
     */
    private addToQueue(task: ScheduledTask): void {
        const priorityOrder = { critical: 0, high: 1, normal: 2, low: 3 };
        
        // 우선순위에 따라 정렬된 위치에 삽입
        const insertIndex = this.taskQueue.findIndex(
            queuedTask => priorityOrder[task.priority] < priorityOrder[queuedTask.priority]
        );
        
        if (insertIndex === -1) {
            this.taskQueue.push(task);
        } else {
            this.taskQueue.splice(insertIndex, 0, task);
        }

        this.emit('taskQueued', task);
    }

    /**
     * 큐에서 다음 작업 처리
     */
    private processQueue(): void {
        while (this.taskQueue.length > 0 && this.runningTasks.size < this.config.maxConcurrentTasks) {
            const nextTask = this.taskQueue.shift()!;
            this.executeTask(nextTask);
        }
    }

    /**
     * 다음 실행 스케줄링 (반복 작업)
     */
    private scheduleNextExecution(task: ScheduledTask): void {
        if (task.schedule.type === 'interval') {
            task.status = 'pending';
            this.calculateNextExecution(task);
            this.scheduleExecution(task);
        } else if (task.schedule.type === 'cron') {
            task.status = 'pending';
            this.calculateNextExecution(task);
            this.scheduleExecution(task);
        }
        // 'once', 'delayed', 'immediate' 타입은 한 번만 실행되므로 재스케줄링하지 않음
    }

    /**
     * 간단한 cron 표현식 파싱 (실제로는 외부 라이브러리 사용 권장)
     */
    private parseCronExpression(_cronExpression: string): Date {
        // 실제 구현에서는 cron-parser, node-cron 등의 라이브러리 사용
        // 여기서는 간단한 예시로 매시간 정시 실행
        const now = new Date();
        const nextHour = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1, 0, 0, 0);
        return nextHour;
    }

    /**
     * 스케줄 복원 (재시작시)
     */
    private async restoreSchedules(): Promise<void> {
        const pendingTasks = this.getTasksByStatus('pending');
        for (const task of pendingTasks) {
            this.calculateNextExecution(task);
            this.scheduleExecution(task);
        }
    }

    /**
     * 모든 타이머 정리
     */
    private clearAllTimers(): void {
        for (const timer of this.timers.values()) {
            clearTimeout(timer);
        }
        this.timers.clear();
    }

    /**
     * 실행 중인 모든 작업 취소
     */
    private async cancelAllRunningTasks(): Promise<void> {
        const cancelPromises = Array.from(this.runningTasks.entries()).map(async ([taskId, controller]) => {
            controller.abort();
            const task = this.tasks.get(taskId);
            if (task) {
                task.status = 'cancelled';
            }
        });

        await Promise.all(cancelPromises);
        this.runningTasks.clear();
    }

    /**
     * 정리 작업 타이머 설정
     */
    private setupCleanupTimer(): void {
        this.cleanupTimer = setInterval(() => {
            this.performCleanup();
        }, this.config.cleanupInterval);
    }

    /**
     * 정리 작업 수행
     */
    private performCleanup(): void {
        const now = Date.now();
        const retentionTime = this.config.completedTaskRetentionTime;
        
        for (const [taskId, task] of this.tasks.entries()) {
            if (
                (task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled') &&
                task.lastExecutedAt &&
                now - task.lastExecutedAt.getTime() > retentionTime
            ) {
                this.tasks.delete(taskId);
                this.logger.debug(`Cleaned up old task: ${task.name} (${taskId})`);
            }
        }

        this.updateMetrics();
        this.emit('cleanup', this.tasks.size);
    }

    /**
     * 메트릭 업데이트
     */
    private updateMetrics(): void {
        const allTasks = Array.from(this.tasks.values());
        
        this.metrics.totalTasks = allTasks.length;
        this.metrics.runningTasks = allTasks.filter(t => t.status === 'running').length;
        this.metrics.pendingTasks = allTasks.filter(t => t.status === 'pending').length;
        this.metrics.completedTasks = allTasks.filter(t => t.status === 'completed').length;
        this.metrics.failedTasks = allTasks.filter(t => t.status === 'failed').length;
        this.metrics.cancelledTasks = allTasks.filter(t => t.status === 'cancelled').length;
        
        const completedTasks = allTasks.filter(t => t.status === 'completed' && t.lastExecutedAt);
        if (completedTasks.length > 0) {
            const totalExecutionTime = completedTasks.reduce((sum, task) => {
                const execTime = task.lastExecutedAt?.getTime() || 0;
                const createTime = task.createdAt.getTime();
                return sum + (execTime - createTime);
            }, 0);
            
            this.metrics.averageExecutionTime = totalExecutionTime / completedTasks.length;
            this.metrics.successRate = (this.metrics.completedTasks / (this.metrics.completedTasks + this.metrics.failedTasks)) * 100;
        }
        
        this.metrics.lastUpdated = new Date();
        this.emit('metricsUpdated', this.metrics);
    }
}

export default TaskScheduler;