/**
 * Parallel.ts
 * 병렬 실행 제어 컴포넌트
 * 여러 하위 컴포넌트를 동시에 실행하여 성능 최적화
 */

import { BaseComponent } from '../core/BaseComponent';
import { ComponentContext, ComponentResult } from '../types/component';

export interface ParallelConfig {
    /** 최대 동시 실행 수 */
    maxConcurrency?: number;
    
    /** 실행 시간 제한 (ms) */
    timeout?: number;
    
    /** 오류 처리 방식 */
    errorHandling: 'fail-fast' | 'continue' | 'partial';
    
    /** 결과 수집 방식 */
    resultCollection: 'all' | 'first' | 'successful' | 'fastest';
    
    /** 취소 지원 여부 */
    cancellable?: boolean;
    
    /** 진행률 보고 여부 */
    progressReporting?: boolean;
    
    /** 리소스 제한 */
    resourceLimits?: {
        maxMemory?: number;
        maxCpu?: number;
    };
}

export interface ParallelTask {
    id: string;
    component: any;
    input: any;
    priority?: number;
    timeout?: number;
    retryCount?: number;
}

export interface TaskResult {
    taskId: string;
    success: boolean;
    result?: any;
    error?: string;
    executionTime: number;
    startTime: Date;
    endTime?: Date;
}

export interface ParallelResult extends ComponentResult {
    results: TaskResult[];
    summary: {
        totalTasks: number;
        completedTasks: number;
        successfulTasks: number;
        failedTasks: number;
        totalExecutionTime: number;
        avgExecutionTime: number;
    };
    cancelled?: boolean;
    progress?: number;
}

export class Parallel extends BaseComponent<ParallelConfig> {
    protected readonly componentType = 'Parallel';
    protected readonly version = '1.0.0';
    
    private activeTasks = new Map<string, Promise<TaskResult>>();
    private cancelledTasks = new Set<string>();

    protected validateConfig(config: ParallelConfig): ParallelConfig {
        if (config.maxConcurrency && config.maxConcurrency <= 0) {
            throw new Error('maxConcurrency는 양수여야 합니다');
        }

        if (config.timeout && config.timeout <= 0) {
            throw new Error('timeout은 양수여야 합니다');
        }

        return {
            maxConcurrency: 4,
            timeout: 30000,
            cancellable: false,
            progressReporting: false,
            ...config
        };
    }

    async execute(context: ComponentContext): Promise<ParallelResult> {
        const startTime = Date.now();
        const tasks: ParallelTask[] = this.prepareTasks(context.data);
        
        if (tasks.length === 0) {
            return {
                results: [],
                summary: {
                    totalTasks: 0,
                    completedTasks: 0,
                    successfulTasks: 0,
                    failedTasks: 0,
                    totalExecutionTime: 0,
                    avgExecutionTime: 0
                }
            };
        }

        try {
            const results = await this.executeTasks(tasks, context);
            const endTime = Date.now();
            
            return {
                results,
                summary: this.createSummary(results, endTime - startTime),
                cancelled: this.cancelledTasks.size > 0,
                progress: this.config.progressReporting ? 100 : undefined
            };

        } catch (error) {
            return {
                results: [],
                summary: {
                    totalTasks: tasks.length,
                    completedTasks: 0,
                    successfulTasks: 0,
                    failedTasks: tasks.length,
                    totalExecutionTime: Date.now() - startTime,
                    avgExecutionTime: 0
                },
                error: error instanceof Error ? error.message : '병렬 실행 실패'
            };
        }
    }

    private prepareTasks(data: any): ParallelTask[] {
        if (!Array.isArray(data)) {
            throw new Error('병렬 실행을 위해서는 작업 배열이 필요합니다');
        }

        return data.map((item, index) => ({
            id: item.id || `task-${index}`,
            component: item.component,
            input: item.input || item,
            priority: item.priority || 0,
            timeout: item.timeout || this.config.timeout,
            retryCount: item.retryCount || 0
        })).sort((a, b) => (b.priority || 0) - (a.priority || 0)); // 우선순위 정렬
    }

    private async executeTasks(tasks: ParallelTask[], context: ComponentContext): Promise<TaskResult[]> {
        const results: TaskResult[] = [];
        const concurrency = Math.min(this.config.maxConcurrency!, tasks.length);
        
        switch (this.config.resultCollection) {
            case 'all':
                return await this.executeAll(tasks, context, concurrency);
            case 'first':
                return await this.executeFirst(tasks, context, concurrency);
            case 'successful':
                return await this.executeSuccessful(tasks, context, concurrency);
            case 'fastest':
                return await this.executeFastest(tasks, context, concurrency);
            default:
                return await this.executeAll(tasks, context, concurrency);
        }
    }

    private async executeAll(tasks: ParallelTask[], context: ComponentContext, concurrency: number): Promise<TaskResult[]> {
        const results: TaskResult[] = [];
        const executing: Promise<TaskResult>[] = [];
        let taskIndex = 0;

        while (taskIndex < tasks.length || executing.length > 0) {
            // 새 작업 시작
            while (executing.length < concurrency && taskIndex < tasks.length) {
                const task = tasks[taskIndex++];
                const taskPromise = this.executeTask(task, context);
                executing.push(taskPromise);
                this.activeTasks.set(task.id, taskPromise);
            }

            // 완료된 작업 대기
            if (executing.length > 0) {
                const result = await Promise.race(executing);
                results.push(result);
                
                // 완료된 작업 제거
                const completedIndex = executing.findIndex(p => 
                    this.activeTasks.get(result.taskId) === p
                );
                if (completedIndex >= 0) {
                    executing.splice(completedIndex, 1);
                }
                this.activeTasks.delete(result.taskId);

                // 진행률 업데이트
                if (this.config.progressReporting) {
                    const progress = (results.length / tasks.length) * 100;
                    // 진행률 이벤트 발생 (실제 구현에서는 EventEmitter 사용)
                }

                // 오류 처리
                if (!result.success && this.config.errorHandling === 'fail-fast') {
                    // 남은 작업들 취소
                    await this.cancelRemainingTasks(executing);
                    throw new Error(`작업 ${result.taskId} 실패: ${result.error}`);
                }
            }
        }

        return results;
    }

    private async executeFirst(tasks: ParallelTask[], context: ComponentContext, concurrency: number): Promise<TaskResult[]> {
        const promises: Promise<TaskResult>[] = [];
        
        for (let i = 0; i < Math.min(concurrency, tasks.length); i++) {
            const task = tasks[i];
            const taskPromise = this.executeTask(task, context);
            promises.push(taskPromise);
            this.activeTasks.set(task.id, taskPromise);
        }

        const result = await Promise.race(promises);
        
        // 나머지 작업들 취소
        await this.cancelRemainingTasks(promises);
        
        return [result];
    }

    private async executeSuccessful(tasks: ParallelTask[], context: ComponentContext, concurrency: number): Promise<TaskResult[]> {
        const allResults = await this.executeAll(tasks, context, concurrency);
        return allResults.filter(result => result.success);
    }

    private async executeFastest(tasks: ParallelTask[], context: ComponentContext, concurrency: number): Promise<TaskResult[]> {
        const allResults = await this.executeAll(tasks, context, concurrency);
        const successfulResults = allResults.filter(result => result.success);
        
        if (successfulResults.length === 0) {
            return allResults; // 성공한 작업이 없으면 모든 결과 반환
        }

        // 가장 빠른 성공 작업 반환
        const fastest = successfulResults.reduce((prev, curr) => 
            prev.executionTime < curr.executionTime ? prev : curr
        );

        return [fastest];
    }

    private async executeTask(task: ParallelTask, context: ComponentContext): Promise<TaskResult> {
        const startTime = new Date();
        const taskId = task.id;

        try {
            // 취소 확인
            if (this.cancelledTasks.has(taskId)) {
                return {
                    taskId,
                    success: false,
                    error: '작업이 취소됨',
                    executionTime: 0,
                    startTime,
                    endTime: new Date()
                };
            }

            // 타임아웃 설정
            const timeoutPromise = new Promise<never>((_, reject) => {
                setTimeout(() => {
                    reject(new Error(`작업 ${taskId} 타임아웃`));
                }, task.timeout);
            });

            // 작업 실행
            const taskPromise = this.runTaskWithRetry(task, context);
            const result = await Promise.race([taskPromise, timeoutPromise]);

            const endTime = new Date();
            return {
                taskId,
                success: true,
                result,
                executionTime: endTime.getTime() - startTime.getTime(),
                startTime,
                endTime
            };

        } catch (error) {
            const endTime = new Date();
            return {
                taskId,
                success: false,
                error: error instanceof Error ? error.message : '알 수 없는 오류',
                executionTime: endTime.getTime() - startTime.getTime(),
                startTime,
                endTime
            };
        }
    }

    private async runTaskWithRetry(task: ParallelTask, context: ComponentContext): Promise<any> {
        let lastError: Error | null = null;
        const maxRetries = Math.max(0, task.retryCount || 0);

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                // 컴포넌트 실행 (실제 구현에서는 ComponentRegistry를 통해)
                const taskContext: ComponentContext = {
                    ...context,
                    data: task.input,
                    correlationId: `${context.correlationId}-${task.id}`
                };

                // 여기서는 단순화된 버전으로 task.component가 함수라고 가정
                if (typeof task.component === 'function') {
                    return await task.component(taskContext);
                } else if (typeof task.component === 'object' && task.component.execute) {
                    return await task.component.execute(taskContext);
                } else {
                    throw new Error('유효하지 않은 컴포넌트 타입');
                }

            } catch (error) {
                lastError = error instanceof Error ? error : new Error('알 수 없는 오류');
                
                if (attempt < maxRetries) {
                    // 재시도 간격 (exponential backoff)
                    const delay = Math.pow(2, attempt) * 1000;
                    await new Promise(resolve => setTimeout(resolve, delay));
                } else {
                    throw lastError;
                }
            }
        }

        throw lastError || new Error('재시도 실패');
    }

    private async cancelRemainingTasks(activeTasks: Promise<TaskResult>[]): Promise<void> {
        if (!this.config.cancellable) {
            return;
        }

        // 활성 작업들을 취소 목록에 추가
        for (const [taskId, promise] of this.activeTasks.entries()) {
            if (activeTasks.includes(promise)) {
                this.cancelledTasks.add(taskId);
            }
        }

        // 실제 취소 처리는 각 작업에서 확인하도록 함
    }

    private createSummary(results: TaskResult[], totalTime: number) {
        const completedTasks = results.length;
        const successfulTasks = results.filter(r => r.success).length;
        const failedTasks = results.filter(r => !r.success).length;
        const avgExecutionTime = results.length > 0 
            ? results.reduce((sum, r) => sum + r.executionTime, 0) / results.length 
            : 0;

        return {
            totalTasks: results.length,
            completedTasks,
            successfulTasks,
            failedTasks,
            totalExecutionTime: totalTime,
            avgExecutionTime
        };
    }

    /**
     * 실행 중인 작업 취소
     */
    async cancel(): Promise<void> {
        if (!this.config.cancellable) {
            throw new Error('이 병렬 실행자는 취소를 지원하지 않습니다');
        }

        for (const taskId of this.activeTasks.keys()) {
            this.cancelledTasks.add(taskId);
        }
    }

    /**
     * 활성 작업 상태 조회
     */
    getActiveTaskStatus(): { taskId: string; running: boolean }[] {
        return Array.from(this.activeTasks.keys()).map(taskId => ({
            taskId,
            running: !this.cancelledTasks.has(taskId)
        }));
    }

    protected cleanup(): Promise<void> {
        // 모든 활성 작업 취소
        if (this.config.cancellable) {
            this.cancel();
        }
        
        this.activeTasks.clear();
        this.cancelledTasks.clear();
        
        return Promise.resolve();
    }

    protected getComponentInfo() {
        return {
            type: this.componentType,
            version: this.version,
            description: '병렬 실행 제어 컴포넌트',
            capabilities: [
                '동시 실행 제한',
                '다양한 결과 수집 방식',
                '오류 처리 전략',
                '작업 취소',
                '재시도 로직',
                '진행률 보고'
            ]
        };
    }
}