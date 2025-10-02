/**
 * Scheduler.ts
 * 워크플로우 스케줄러
 * 크론 기반 스케줄링 및 시간 기반 트리거
 */

export interface ScheduleDefinition {
    id: string;
    name: string;
    description?: string;
    
    /** 스케줄 설정 */
    schedule: {
        type: 'cron' | 'interval' | 'once' | 'after';
        expression?: string; // cron 표현식
        interval?: number; // 밀리초
        startTime?: Date;
        endTime?: Date;
        timezone?: string;
        maxRuns?: number;
        skipIfRunning?: boolean;
    };
    
    /** 대상 워크플로우 */
    target: {
        workflowId: string;
        version?: string;
        input?: any;
        priority?: number;
        tags?: string[];
    };
    
    /** 조건 */
    conditions?: ScheduleCondition[];
    
    /** 상태 */
    status: 'active' | 'paused' | 'expired' | 'disabled';
    enabled: boolean;
    
    /** 실행 기록 */
    execution: {
        lastRun?: Date;
        nextRun?: Date;
        runCount: number;
        successCount: number;
        failureCount: number;
        averageDuration: number;
        lastResult?: 'success' | 'failure' | 'timeout';
        lastError?: string;
    };
    
    /** 메타데이터 */
    metadata: {
        createdAt: Date;
        updatedAt: Date;
        createdBy: string;
        tags: string[];
        environment: string;
    };
}

export interface ScheduleCondition {
    type: 'file_exists' | 'api_available' | 'resource_available' | 'custom';
    config: any;
    required: boolean;
    timeout?: number;
}

export interface ScheduleExecution {
    id: string;
    scheduleId: string;
    workflowExecutionId?: string;
    startTime: Date;
    endTime?: Date;
    duration?: number;
    status: 'running' | 'completed' | 'failed' | 'timeout' | 'cancelled';
    result?: any;
    error?: string;
    retryCount: number;
}

export interface SchedulerConfig {
    /** 스케줄링 설정 */
    scheduling: {
        tickInterval: number; // 밀리초
        maxConcurrentJobs: number;
        defaultTimeout: number;
        timezone: string;
        preciseTiming: boolean;
        catchupMissedRuns: boolean;
    };
    
    /** 조건 체크 설정 */
    conditions: {
        checkInterval: number;
        timeout: number;
        retryCount: number;
        retryDelay: number;
    };
    
    /** 실행 설정 */
    execution: {
        queueSize: number;
        retryPolicy: {
            enabled: boolean;
            maxRetries: number;
            backoffMultiplier: number;
            maxBackoff: number;
        };
        isolation: 'none' | 'process' | 'container';
    };
    
    /** 저장 설정 */
    storage: {
        type: 'memory' | 'file' | 'database';
        connectionString?: string;
        retentionDays: number;
    };
    
    /** 모니터링 설정 */
    monitoring: {
        enableMetrics: boolean;
        enableHealthCheck: boolean;
        alertOnFailure: boolean;
        alertThreshold: number;
    };
}

export interface SchedulerMetrics {
    totalSchedules: number;
    activeSchedules: number;
    runningJobs: number;
    queuedJobs: number;
    completedJobsToday: number;
    failedJobsToday: number;
    averageExecutionTime: number;
    successRate: number;
    systemLoad: number;
}

export class Scheduler {
    private config: SchedulerConfig;
    private schedules = new Map<string, ScheduleDefinition>();
    private executions = new Map<string, ScheduleExecution>();
    private runningJobs = new Set<string>();
    private jobQueue: ScheduleExecution[] = [];
    private tickTimer?: NodeJS.Timeout;
    private workflowEngine: any; // WorkflowEngine 참조
    private storage?: ScheduleStorage;
    private metrics: SchedulerMetrics = {
        totalSchedules: 0,
        activeSchedules: 0,
        runningJobs: 0,
        queuedJobs: 0,
        completedJobsToday: 0,
        failedJobsToday: 0,
        averageExecutionTime: 0,
        successRate: 0,
        systemLoad: 0
    };

    constructor(config: SchedulerConfig, workflowEngine?: any) {
        this.config = config;
        this.workflowEngine = workflowEngine;
        
        if (config.storage.type !== 'memory') {
            this.storage = new ScheduleStorage(config.storage);
        }
        
        this.startScheduler();
        this.startMetricsCollection();
    }

    /**
     * 스케줄 등록
     */
    async addSchedule(schedule: Omit<ScheduleDefinition, 'id' | 'metadata' | 'execution'>): Promise<string> {
        const scheduleId = `schedule_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        const fullSchedule: ScheduleDefinition = {
            id: scheduleId,
            ...schedule,
            execution: {
                runCount: 0,
                successCount: 0,
                failureCount: 0,
                averageDuration: 0
            },
            metadata: {
                createdAt: new Date(),
                updatedAt: new Date(),
                createdBy: 'system',
                tags: schedule.target.tags || [],
                environment: process.env['NODE_ENV'] || 'development'
            }
        };

        // 다음 실행 시간 계산
        fullSchedule.execution.nextRun = this.calculateNextRun(fullSchedule);
        
        this.schedules.set(scheduleId, fullSchedule);
        
        if (this.storage) {
            await this.storage.saveSchedule(fullSchedule);
        }
        
        this.updateMetrics();
        return scheduleId;
    }

    /**
     * 스케줄 수정
     */
    async updateSchedule(scheduleId: string, updates: Partial<ScheduleDefinition>): Promise<boolean> {
        const schedule = this.schedules.get(scheduleId);
        if (!schedule) {
            return false;
        }

        Object.assign(schedule, updates);
        schedule.metadata.updatedAt = new Date();
        
        // 다음 실행 시간 재계산
        if (updates.schedule) {
            schedule.execution.nextRun = this.calculateNextRun(schedule);
        }

        if (this.storage) {
            await this.storage.saveSchedule(schedule);
        }
        
        this.updateMetrics();
        return true;
    }

    /**
     * 스케줄 제거
     */
    async removeSchedule(scheduleId: string): Promise<boolean> {
        const schedule = this.schedules.get(scheduleId);
        if (!schedule) {
            return false;
        }

        this.schedules.delete(scheduleId);
        
        // 실행 중인 작업 취소
        this.cancelRunningJobs(scheduleId);
        
        if (this.storage) {
            await this.storage.deleteSchedule(scheduleId);
        }
        
        this.updateMetrics();
        return true;
    }

    /**
     * 스케줄 활성화/비활성화
     */
    async toggleSchedule(scheduleId: string, enabled: boolean): Promise<boolean> {
        const schedule = this.schedules.get(scheduleId);
        if (!schedule) {
            return false;
        }

        schedule.enabled = enabled;
        schedule.status = enabled ? 'active' : 'paused';
        schedule.metadata.updatedAt = new Date();

        if (this.storage) {
            await this.storage.saveSchedule(schedule);
        }
        
        this.updateMetrics();
        return true;
    }

    /**
     * 즉시 실행
     */
    async executeNow(scheduleId: string, skipConditions = false): Promise<string> {
        const schedule = this.schedules.get(scheduleId);
        if (!schedule) {
            throw new Error(`스케줄을 찾을 수 없음: ${scheduleId}`);
        }

        return await this.executeSchedule(schedule, skipConditions);
    }

    /**
     * 스케줄 조회
     */
    getSchedule(scheduleId: string): ScheduleDefinition | undefined {
        return this.schedules.get(scheduleId);
    }

    /**
     * 모든 스케줄 조회
     */
    getAllSchedules(): ScheduleDefinition[] {
        return Array.from(this.schedules.values());
    }

    /**
     * 실행 기록 조회
     */
    getExecutions(scheduleId?: string, limit = 100): ScheduleExecution[] {
        let executions = Array.from(this.executions.values());
        
        if (scheduleId) {
            executions = executions.filter(e => e.scheduleId === scheduleId);
        }
        
        return executions
            .sort((a, b) => b.startTime.getTime() - a.startTime.getTime())
            .slice(0, limit);
    }

    /**
     * 메트릭스 조회
     */
    getMetrics(): SchedulerMetrics {
        return { ...this.metrics };
    }

    /**
     * 헬스 체크
     */
    getHealthStatus(): {
        status: 'healthy' | 'degraded' | 'unhealthy';
        details: {
            activeSchedules: number;
            runningJobs: number;
            queueDepth: number;
            errorRate: number;
            systemLoad: number;
        };
    } {
        const errorRate = this.metrics.failedJobsToday / 
            Math.max(this.metrics.completedJobsToday + this.metrics.failedJobsToday, 1);
        
        let status: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';
        
        if (this.metrics.runningJobs > this.config.scheduling.maxConcurrentJobs * 0.8 || 
            errorRate > 0.1) {
            status = 'degraded';
        }
        
        if (this.metrics.runningJobs >= this.config.scheduling.maxConcurrentJobs || 
            errorRate > 0.5) {
            status = 'unhealthy';
        }

        return {
            status,
            details: {
                activeSchedules: this.metrics.activeSchedules,
                runningJobs: this.metrics.runningJobs,
                queueDepth: this.jobQueue.length,
                errorRate,
                systemLoad: this.metrics.systemLoad
            }
        };
    }

    /**
     * 스케줄러 중지
     */
    stop(): void {
        if (this.tickTimer) {
            clearInterval(this.tickTimer);
            this.tickTimer = undefined;
        }
        
        // 실행 중인 작업 취소
        for (const scheduleId of this.runningJobs) {
            this.cancelRunningJobs(scheduleId);
        }
    }

    /**
     * 프라이빗 메소드들
     */

    private startScheduler(): void {
        this.tickTimer = setInterval(() => {
            this.tick();
        }, this.config.scheduling.tickInterval);
    }

    private async tick(): Promise<void> {
        const now = new Date();
        
        try {
            // 실행할 스케줄 찾기
            const schedulesToRun = this.findSchedulesToRun(now);
            
            for (const schedule of schedulesToRun) {
                if (this.canExecuteSchedule(schedule)) {
                    await this.executeSchedule(schedule);
                }
            }
            
            // 완료된 작업 정리
            this.cleanupCompletedJobs();
            
        } catch (error) {
            console.error('스케줄러 틱 오류:', error);
        }
    }

    private findSchedulesToRun(now: Date): ScheduleDefinition[] {
        const schedules: ScheduleDefinition[] = [];
        
        for (const schedule of this.schedules.values()) {
            if (!schedule.enabled || schedule.status !== 'active') {
                continue;
            }
            
            if (!schedule.execution.nextRun || schedule.execution.nextRun > now) {
                continue;
            }
            
            // 최대 실행 횟수 체크
            if (schedule.schedule.maxRuns && 
                schedule.execution.runCount >= schedule.schedule.maxRuns) {
                schedule.status = 'expired';
                continue;
            }
            
            // 종료 시간 체크
            if (schedule.schedule.endTime && now > schedule.schedule.endTime) {
                schedule.status = 'expired';
                continue;
            }
            
            schedules.push(schedule);
        }
        
        return schedules;
    }

    private canExecuteSchedule(schedule: ScheduleDefinition): boolean {
        // 동시 실행 제한
        if (this.runningJobs.size >= this.config.scheduling.maxConcurrentJobs) {
            return false;
        }
        
        // 이미 실행 중인지 확인
        if (schedule.schedule.skipIfRunning && this.runningJobs.has(schedule.id)) {
            return false;
        }
        
        return true;
    }

    private async executeSchedule(schedule: ScheduleDefinition, skipConditions = false): Promise<string> {
        const executionId = `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        const execution: ScheduleExecution = {
            id: executionId,
            scheduleId: schedule.id,
            startTime: new Date(),
            status: 'running',
            retryCount: 0
        };
        
        this.executions.set(executionId, execution);
        this.runningJobs.add(schedule.id);
        
        try {
            // 조건 체크
            if (!skipConditions && schedule.conditions && schedule.conditions.length > 0) {
                const conditionsMet = await this.checkConditions(schedule.conditions);
                if (!conditionsMet) {
                    execution.status = 'failed';
                    execution.error = '실행 조건 미충족';
                    execution.endTime = new Date();
                    execution.duration = execution.endTime.getTime() - execution.startTime.getTime();
                    return executionId;
                }
            }
            
            // 워크플로우 실행
            if (this.workflowEngine) {
                const workflowExecution = await this.workflowEngine.executeWorkflow(
                    schedule.target.workflowId,
                    schedule.target.input || {},
                    {
                        version: schedule.target.version,
                        priority: schedule.target.priority,
                        correlationId: `schedule_${schedule.id}_${executionId}`
                    }
                );
                
                execution.workflowExecutionId = workflowExecution.id;
                execution.result = workflowExecution.context.output;
            }
            
            // 성공 처리
            execution.status = 'completed';
            schedule.execution.successCount++;
            
        } catch (error) {
            // 실패 처리
            execution.status = 'failed';
            execution.error = error instanceof Error ? error.message : String(error);
            schedule.execution.failureCount++;
            
            // 재시도 로직
            if (this.config.execution.retryPolicy.enabled && 
                execution.retryCount < this.config.execution.retryPolicy.maxRetries) {
                
                execution.retryCount++;
                const delay = Math.min(
                    1000 * Math.pow(this.config.execution.retryPolicy.backoffMultiplier, execution.retryCount),
                    this.config.execution.retryPolicy.maxBackoff
                );
                
                setTimeout(() => {
                    this.executeSchedule(schedule, skipConditions);
                }, delay);
                
                return executionId;
            }
            
        } finally {
            // 정리
            execution.endTime = new Date();
            execution.duration = execution.endTime.getTime() - execution.startTime.getTime();
            
            this.runningJobs.delete(schedule.id);
            
            // 스케줄 통계 업데이트
            schedule.execution.runCount++;
            schedule.execution.lastRun = execution.startTime;
            schedule.execution.lastResult = execution.status === 'completed' ? 'success' : 'failure';
            
            if (execution.error) {
                schedule.execution.lastError = execution.error;
            }
            
            // 평균 실행 시간 업데이트
            if (execution.duration) {
                const prevAvg = schedule.execution.averageDuration;
                const count = schedule.execution.runCount;
                schedule.execution.averageDuration = 
                    (prevAvg * (count - 1) + execution.duration) / count;
            }
            
            // 다음 실행 시간 계산
            schedule.execution.nextRun = this.calculateNextRun(schedule);
            
            // 저장
            if (this.storage) {
                await this.storage.saveSchedule(schedule);
                await this.storage.saveExecution(execution);
            }
            
            this.updateMetrics();
        }
        
        return executionId;
    }

    private async checkConditions(conditions: ScheduleCondition[]): Promise<boolean> {
        for (const condition of conditions) {
            try {
                const result = await this.checkCondition(condition);
                if (condition.required && !result) {
                    return false;
                }
            } catch (error) {
                if (condition.required) {
                    return false;
                }
            }
        }
        
        return true;
    }

    private async checkCondition(condition: ScheduleCondition): Promise<boolean> {
        const timeout = condition.timeout || this.config.conditions.timeout;
        
        const promise = this.executeConditionCheck(condition);
        const timeoutPromise = new Promise<boolean>((_, reject) => {
            setTimeout(() => reject(new Error('조건 체크 타임아웃')), timeout);
        });
        
        return await Promise.race([promise, timeoutPromise]);
    }

    private async executeConditionCheck(condition: ScheduleCondition): Promise<boolean> {
        switch (condition.type) {
            case 'file_exists':
                // 파일 존재 확인
                return this.checkFileExists(condition.config.path);
            
            case 'api_available':
                // API 가용성 확인
                return this.checkApiAvailable(condition.config.url);
            
            case 'resource_available':
                // 리소스 가용성 확인
                return this.checkResourceAvailable(condition.config);
            
            case 'custom':
                // 커스텀 조건
                return this.executeCustomCondition(condition.config);
            
            default:
                return true;
        }
    }

    private calculateNextRun(schedule: ScheduleDefinition): Date | undefined {
        const now = new Date();
        const scheduleConfig = schedule.schedule;
        
        switch (scheduleConfig.type) {
            case 'once':
                return scheduleConfig.startTime && scheduleConfig.startTime > now 
                    ? scheduleConfig.startTime 
                    : undefined;
            
            case 'after':
                const afterTime = new Date(now.getTime() + (scheduleConfig.interval || 0));
                return scheduleConfig.endTime && afterTime > scheduleConfig.endTime 
                    ? undefined 
                    : afterTime;
            
            case 'interval':
                const intervalNext = new Date(
                    (schedule.execution.lastRun || now).getTime() + (scheduleConfig.interval || 60000)
                );
                return scheduleConfig.endTime && intervalNext > scheduleConfig.endTime 
                    ? undefined 
                    : intervalNext;
            
            case 'cron':
                return this.calculateCronNext(scheduleConfig.expression!, now, scheduleConfig.timezone);
            
            default:
                return undefined;
        }
    }

    private calculateCronNext(expression: string, from: Date, timezone?: string): Date | undefined {
        try {
            // 간단한 크론 파싱 (실제로는 node-cron 등 라이브러리 사용)
            const cronParts = expression.split(' ');
            if (cronParts.length !== 5) {
                throw new Error('잘못된 크론 표현식');
            }
            
            // 다음 실행 시간 계산 (실제 구현 필요)
            return new Date(from.getTime() + 60000); // 임시: 1분 후
        } catch (error) {
            console.error('크론 계산 오류:', error);
            return undefined;
        }
    }

    private cleanupCompletedJobs(): void {
        const cutoffTime = new Date();
        cutoffTime.setDate(cutoffTime.getDate() - this.config.storage.retentionDays);
        
        for (const [executionId, execution] of this.executions.entries()) {
            if (execution.endTime && execution.endTime < cutoffTime) {
                this.executions.delete(executionId);
            }
        }
    }

    private cancelRunningJobs(scheduleId: string): void {
        for (const [executionId, execution] of this.executions.entries()) {
            if (execution.scheduleId === scheduleId && execution.status === 'running') {
                execution.status = 'cancelled';
                execution.endTime = new Date();
                execution.duration = execution.endTime.getTime() - execution.startTime.getTime();
            }
        }
        
        this.runningJobs.delete(scheduleId);
    }

    private updateMetrics(): void {
        const schedules = Array.from(this.schedules.values());
        const executions = Array.from(this.executions.values());
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        this.metrics.totalSchedules = schedules.length;
        this.metrics.activeSchedules = schedules.filter(s => s.enabled && s.status === 'active').length;
        this.metrics.runningJobs = this.runningJobs.size;
        this.metrics.queuedJobs = this.jobQueue.length;
        
        const todayExecutions = executions.filter(e => e.startTime >= today);
        this.metrics.completedJobsToday = todayExecutions.filter(e => e.status === 'completed').length;
        this.metrics.failedJobsToday = todayExecutions.filter(e => e.status === 'failed').length;
        
        if (todayExecutions.length > 0) {
            this.metrics.averageExecutionTime = todayExecutions
                .filter(e => e.duration)
                .reduce((sum, e) => sum + (e.duration || 0), 0) / todayExecutions.length;
                
            this.metrics.successRate = this.metrics.completedJobsToday / todayExecutions.length;
        }
        
        this.metrics.systemLoad = this.runningJobs.size / this.config.scheduling.maxConcurrentJobs;
    }

    private startMetricsCollection(): void {
        if (this.config.monitoring.enableMetrics) {
            setInterval(() => {
                this.updateMetrics();
            }, 60000); // 1분마다
        }
    }

    // 조건 체크 헬퍼 메소드들
    private async checkFileExists(path: string): Promise<boolean> {
        try {
            // 파일 존재 여부 체크 (실제로는 fs 모듈 사용)
            return true; // 임시
        } catch {
            return false;
        }
    }

    private async checkApiAvailable(url: string): Promise<boolean> {
        try {
            // API 호출 (실제로는 fetch 사용)
            return true; // 임시
        } catch {
            return false;
        }
    }

    private async checkResourceAvailable(config: any): Promise<boolean> {
        try {
            // 리소스 체크 (CPU, 메모리 등)
            return true; // 임시
        } catch {
            return false;
        }
    }

    private async executeCustomCondition(config: any): Promise<boolean> {
        try {
            // 커스텀 조건 실행
            return true; // 임시
        } catch {
            return false;
        }
    }
}

/**
 * 스케줄 저장소 클래스
 */
export class ScheduleStorage {
    private config: SchedulerConfig['storage'];

    constructor(config: SchedulerConfig['storage']) {
        this.config = config;
    }

    async saveSchedule(schedule: ScheduleDefinition): Promise<void> {
        // 스케줄 저장 구현
    }

    async loadSchedule(scheduleId: string): Promise<ScheduleDefinition | null> {
        // 스케줄 로드 구현
        return null;
    }

    async deleteSchedule(scheduleId: string): Promise<boolean> {
        // 스케줄 삭제 구현
        return false;
    }

    async saveExecution(execution: ScheduleExecution): Promise<void> {
        // 실행 기록 저장 구현
    }

    async loadExecutions(scheduleId?: string, limit?: number): Promise<ScheduleExecution[]> {
        // 실행 기록 로드 구현
        return [];
    }
}