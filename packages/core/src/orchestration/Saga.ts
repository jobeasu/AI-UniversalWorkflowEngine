/**
 * Saga.ts
 * SAGA 패턴 구현
 * 분산 트랜잭션의 장기 실행 프로세스 관리
 */

export type SagaStepStatus = 'pending' | 'completed' | 'compensating' | 'compensated' | 'failed';
export type SagaStatus = 'running' | 'completed' | 'compensating' | 'compensated' | 'failed' | 'aborted';
export type CompensationMode = 'backward' | 'forward' | 'mixed';

export interface SagaStep {
    /** 스텝 식별 */
    id: string;
    name: string;
    order: number;
    
    /** 실행 함수 */
    action: (context: SagaContext) => Promise<any>;
    compensation: (context: SagaContext, actionResult?: any) => Promise<any>;
    
    /** 조건부 실행 */
    condition?: (context: SagaContext) => boolean | Promise<boolean>;
    skipCompensation?: (context: SagaContext, actionResult?: any) => boolean | Promise<boolean>;
    
    /** 재시도 설정 */
    retryPolicy?: {
        maxAttempts: number;
        delay: number;
        backoffMultiplier: number;
    };
    
    /** 시간 제한 */
    timeout?: number;
    compensationTimeout?: number;
    
    /** 병렬 실행 */
    parallel?: boolean;
    parallelGroup?: string;
    
    /** 의존성 */
    dependencies?: string[]; // 선행 조건 스텝들
    
    /** 메타데이터 */
    metadata?: { [key: string]: any };
    critical?: boolean; // 필수 스텝 여부
}

export interface SagaDefinition {
    id: string;
    name: string;
    description?: string;
    version: string;
    
    /** 스텝 정의 */
    steps: SagaStep[];
    
    /** 실행 설정 */
    compensationMode: CompensationMode;
    executionMode: 'sequential' | 'parallel' | 'mixed';
    
    /** 시간 제한 */
    overallTimeout?: number;
    stepTimeout?: number;
    compensationTimeout?: number;
    
    /** 오류 처리 */
    errorHandling: {
        continueOnNonCriticalFailure: boolean;
        maxFailures: number;
        compensateOnPartialFailure: boolean;
        failFast: boolean;
    };
    
    /** 상태 관리 */
    persistence: {
        enabled: boolean;
        checkpointInterval?: number;
        snapshotOnFailure: boolean;
    };
    
    /** 이벤트 */
    events?: {
        onStart?: (context: SagaContext) => void;
        onStepStart?: (step: SagaStep, context: SagaContext) => void;
        onStepComplete?: (step: SagaStep, result: any, context: SagaContext) => void;
        onStepFail?: (step: SagaStep, error: Error, context: SagaContext) => void;
        onCompensationStart?: (step: SagaStep, context: SagaContext) => void;
        onCompensationComplete?: (step: SagaStep, context: SagaContext) => void;
        onComplete?: (context: SagaContext) => void;
        onFail?: (error: Error, context: SagaContext) => void;
        onAbort?: (reason: string, context: SagaContext) => void;
    };
    
    /** 메타데이터 */
    metadata?: { [key: string]: any };
}

export interface SagaContext {
    /** 기본 정보 */
    sagaId: string;
    executionId: string;
    correlationId?: string;
    
    /** 실행 상태 */
    status: SagaStatus;
    currentStep?: string;
    completedSteps: string[];
    compensatedSteps: string[];
    failedSteps: string[];
    
    /** 데이터 */
    data: { [key: string]: any }; // 사가 전역 데이터
    stepResults: { [stepId: string]: any }; // 각 스텝 결과
    stepErrors: { [stepId: string]: Error }; // 스텝 오류들
    
    /** 시간 정보 */
    startTime: number;
    endTime?: number;
    stepStartTimes: { [stepId: string]: number };
    stepEndTimes: { [stepId: string]: number };
    
    /** 설정 */
    settings: {
        compensateOnFailure: boolean;
        continueOnError: boolean;
        maxRetries: number;
    };
    
    /** 메타데이터 */
    metadata: { [key: string]: any };
}

export interface SagaExecution {
    id: string;
    sagaId: string;
    definition: SagaDefinition;
    context: SagaContext;
    
    /** 실행 정보 */
    startTime: number;
    endTime?: number;
    duration?: number;
    
    /** 스텝 실행 로그 */
    stepExecutions: StepExecution[];
    
    /** 오류 정보 */
    error?: Error;
    failureReason?: string;
    
    /** 통계 */
    stats: {
        totalSteps: number;
        completedSteps: number;
        failedSteps: number;
        compensatedSteps: number;
        skippedSteps: number;
    };
}

export interface StepExecution {
    stepId: string;
    stepName: string;
    order: number;
    
    /** 실행 정보 */
    status: SagaStepStatus;
    startTime: number;
    endTime?: number;
    duration?: number;
    
    /** 결과 */
    result?: any;
    error?: Error;
    
    /** 재시도 정보 */
    attemptCount: number;
    maxAttempts: number;
    
    /** 보상 정보 */
    compensationStartTime?: number;
    compensationEndTime?: number;
    compensationDuration?: number;
    compensationResult?: any;
    compensationError?: Error;
    
    /** 메타데이터 */
    metadata?: { [key: string]: any };
}

export interface SagaEvent {
    type: 'SAGA_STARTED' | 'SAGA_COMPLETED' | 'SAGA_FAILED' | 'SAGA_ABORTED' | 
          'STEP_STARTED' | 'STEP_COMPLETED' | 'STEP_FAILED' | 'STEP_SKIPPED' |
          'COMPENSATION_STARTED' | 'COMPENSATION_COMPLETED' | 'COMPENSATION_FAILED';
    sagaId: string;
    executionId: string;
    stepId?: string;
    timestamp: number;
    data: any;
}

export class SagaOrchestrator {
    private activeExecutions = new Map<string, SagaExecution>();
    private completedExecutions: SagaExecution[] = [];
    private eventListeners: ((event: SagaEvent) => void)[] = [];
    private persistenceManager?: SagaPersistenceManager;

    constructor(persistenceManager?: SagaPersistenceManager) {
        this.persistenceManager = persistenceManager;
    }

    /**
     * SAGA 실행
     */
    async executeSaga(
        definition: SagaDefinition,
        initialData: { [key: string]: any } = {},
        correlationId?: string
    ): Promise<SagaExecution> {
        const executionId = this.generateExecutionId();
        
        const context: SagaContext = {
            sagaId: definition.id,
            executionId,
            correlationId,
            status: 'running',
            completedSteps: [],
            compensatedSteps: [],
            failedSteps: [],
            data: { ...initialData },
            stepResults: {},
            stepErrors: {},
            startTime: Date.now(),
            stepStartTimes: {},
            stepEndTimes: {},
            settings: {
                compensateOnFailure: definition.errorHandling.compensateOnPartialFailure,
                continueOnError: definition.errorHandling.continueOnNonCriticalFailure,
                maxRetries: 3
            },
            metadata: {}
        };

        const execution: SagaExecution = {
            id: executionId,
            sagaId: definition.id,
            definition,
            context,
            startTime: Date.now(),
            stepExecutions: [],
            stats: {
                totalSteps: definition.steps.length,
                completedSteps: 0,
                failedSteps: 0,
                compensatedSteps: 0,
                skippedSteps: 0
            }
        };

        this.activeExecutions.set(executionId, execution);

        try {
            // SAGA 시작 이벤트
            this.emitEvent({
                type: 'SAGA_STARTED',
                sagaId: definition.id,
                executionId,
                timestamp: Date.now(),
                data: { definition, initialData }
            });

            // 이벤트 핸들러 호출
            if (definition.events?.onStart) {
                definition.events.onStart(context);
            }

            // 스텝 실행
            await this.executeSteps(execution);
            
            // 성공 완료
            context.status = 'completed';
            execution.endTime = Date.now();
            execution.duration = execution.endTime - execution.startTime;
            
            this.emitEvent({
                type: 'SAGA_COMPLETED',
                sagaId: definition.id,
                executionId,
                timestamp: Date.now(),
                data: { duration: execution.duration, stepResults: context.stepResults }
            });

            if (definition.events?.onComplete) {
                definition.events.onComplete(context);
            }

        } catch (error) {
            execution.error = error as Error;
            execution.failureReason = (error as Error).message;
            
            // 보상 처리
            if (context.settings.compensateOnFailure && context.completedSteps.length > 0) {
                context.status = 'compensating';
                await this.executeCompensation(execution);
                context.status = 'compensated';
                
                this.emitEvent({
                    type: 'SAGA_COMPLETED',
                    sagaId: definition.id,
                    executionId,
                    timestamp: Date.now(),
                    data: { compensated: true, error: (error as Error).message }
                });
                
            } else {
                context.status = 'failed';
                
                this.emitEvent({
                    type: 'SAGA_FAILED',
                    sagaId: definition.id,
                    executionId,
                    timestamp: Date.now(),
                    data: { error: (error as Error).message, completedSteps: context.completedSteps.length }
                });
            }

            if (definition.events?.onFail) {
                definition.events.onFail(error as Error, context);
            }

        } finally {
            if (!execution.endTime) {
                execution.endTime = Date.now();
                execution.duration = execution.endTime - execution.startTime;
            }
            
            // 활성 실행에서 제거하고 완료 목록에 추가
            this.activeExecutions.delete(executionId);
            this.completedExecutions.push(execution);
            
            // 완료 목록 크기 제한
            if (this.completedExecutions.length > 1000) {
                this.completedExecutions = this.completedExecutions.slice(-1000);
            }
            
            // 영속성 저장
            if (this.persistenceManager && definition.persistence.enabled) {
                await this.persistenceManager.saveExecution(execution);
            }
        }

        return execution;
    }

    /**
     * SAGA 중단
     */
    async abortSaga(executionId: string, reason: string = 'user_request'): Promise<boolean> {
        const execution = this.activeExecutions.get(executionId);
        if (!execution) {
            return false;
        }

        execution.context.status = 'aborted';
        execution.failureReason = reason;
        
        // 보상 실행
        if (execution.context.completedSteps.length > 0) {
            execution.context.status = 'compensating';
            await this.executeCompensation(execution);
        }

        this.emitEvent({
            type: 'SAGA_ABORTED',
            sagaId: execution.sagaId,
            executionId,
            timestamp: Date.now(),
            data: { reason, compensated: execution.context.completedSteps.length > 0 }
        });

        if (execution.definition.events?.onAbort) {
            execution.definition.events.onAbort(reason, execution.context);
        }

        return true;
    }

    /**
     * 실행 상태 조회
     */
    getExecution(executionId: string): SagaExecution | undefined {
        return this.activeExecutions.get(executionId) || 
               this.completedExecutions.find(exec => exec.id === executionId);
    }

    /**
     * 활성 실행들 조회
     */
    getActiveExecutions(): SagaExecution[] {
        return Array.from(this.activeExecutions.values());
    }

    /**
     * 완료된 실행들 조회
     */
    getCompletedExecutions(limit: number = 100): SagaExecution[] {
        return this.completedExecutions.slice(-limit);
    }

    /**
     * SAGA 통계
     */
    getStatistics(): {
        activeExecutions: number;
        completedExecutions: number;
        totalExecutions: number;
        successRate: number;
        averageExecutionTime: number;
        averageStepsPerSaga: number;
        compensationRate: number;
    } {
        const completed = this.completedExecutions;
        const successful = completed.filter(exec => exec.context.status === 'completed');
        const compensated = completed.filter(exec => exec.context.status === 'compensated');
        
        const totalDuration = completed
            .filter(exec => exec.duration)
            .reduce((sum, exec) => sum + exec.duration!, 0);
            
        const totalSteps = completed.reduce((sum, exec) => sum + exec.stats.totalSteps, 0);

        return {
            activeExecutions: this.activeExecutions.size,
            completedExecutions: completed.length,
            totalExecutions: this.activeExecutions.size + completed.length,
            successRate: completed.length > 0 ? successful.length / completed.length : 0,
            averageExecutionTime: completed.length > 0 ? totalDuration / completed.length : 0,
            averageStepsPerSaga: completed.length > 0 ? totalSteps / completed.length : 0,
            compensationRate: completed.length > 0 ? compensated.length / completed.length : 0
        };
    }

    /**
     * 이벤트 리스너 관리
     */
    addEventListener(listener: (event: SagaEvent) => void): void {
        this.eventListeners.push(listener);
    }

    removeEventListener(listener: (event: SagaEvent) => void): void {
        const index = this.eventListeners.indexOf(listener);
        if (index > -1) {
            this.eventListeners.splice(index, 1);
        }
    }

    /**
     * 정리
     */
    dispose(): void {
        // 모든 활성 실행 중단
        const activeIds = Array.from(this.activeExecutions.keys());
        activeIds.forEach(id => this.abortSaga(id, 'orchestrator_disposal'));
        
        this.activeExecutions.clear();
        this.completedExecutions = [];
        this.eventListeners = [];
    }

    /**
     * 프라이빗 메소드들
     */

    private async executeSteps(execution: SagaExecution): Promise<void> {
        const { definition, context } = execution;
        const steps = [...definition.steps].sort((a, b) => a.order - b.order);
        
        if (definition.executionMode === 'sequential') {
            await this.executeSequentialSteps(steps, execution);
        } else if (definition.executionMode === 'parallel') {
            await this.executeParallelSteps(steps, execution);
        } else {
            await this.executeMixedSteps(steps, execution);
        }
    }

    private async executeSequentialSteps(steps: SagaStep[], execution: SagaExecution): Promise<void> {
        for (const step of steps) {
            if (execution.context.status !== 'running') {
                break; // 중단된 경우
            }

            await this.executeStep(step, execution);
            
            // 실패 처리
            if (execution.context.failedSteps.includes(step.id)) {
                if (step.critical || !execution.definition.errorHandling.continueOnNonCriticalFailure) {
                    throw new SagaExecutionError(`Critical step failed: ${step.id}`);
                }
            }
        }
    }

    private async executeParallelSteps(steps: SagaStep[], execution: SagaExecution): Promise<void> {
        const promises = steps.map(step => this.executeStep(step, execution));
        await Promise.allSettled(promises);
        
        // 실패한 중요 스텝 확인
        const criticalFailures = execution.context.failedSteps
            .map(stepId => steps.find(s => s.id === stepId))
            .filter(step => step?.critical);
            
        if (criticalFailures.length > 0) {
            throw new SagaExecutionError(`Critical steps failed: ${criticalFailures.map(s => s!.id).join(', ')}`);
        }
    }

    private async executeMixedSteps(steps: SagaStep[], execution: SagaExecution): Promise<void> {
        // 병렬 그룹별로 스텝 분류
        const parallelGroups = new Map<string, SagaStep[]>();
        const sequentialSteps: SagaStep[] = [];
        
        steps.forEach(step => {
            if (step.parallel && step.parallelGroup) {
                if (!parallelGroups.has(step.parallelGroup)) {
                    parallelGroups.set(step.parallelGroup, []);
                }
                parallelGroups.get(step.parallelGroup)!.push(step);
            } else {
                sequentialSteps.push(step);
            }
        });

        // 순차 실행과 병렬 그룹을 적절히 섞어서 실행
        const allGroups = [
            ...sequentialSteps.map(step => ({ type: 'sequential', steps: [step] })),
            ...Array.from(parallelGroups.entries()).map(([group, steps]) => ({ 
                type: 'parallel', 
                steps, 
                group 
            }))
        ].sort((a, b) => Math.min(...a.steps.map(s => s.order)) - Math.min(...b.steps.map(s => s.order)));

        for (const group of allGroups) {
            if (execution.context.status !== 'running') {
                break;
            }

            if (group.type === 'sequential') {
                await this.executeStep(group.steps[0], execution);
            } else {
                await this.executeParallelSteps(group.steps, execution);
            }
        }
    }

    private async executeStep(step: SagaStep, execution: SagaExecution): Promise<void> {
        const { context } = execution;
        
        // 조건 확인
        if (step.condition) {
            const shouldExecute = await step.condition(context);
            if (!shouldExecute) {
                execution.stats.skippedSteps++;
                this.emitEvent({
                    type: 'STEP_SKIPPED',
                    sagaId: execution.sagaId,
                    executionId: execution.id,
                    stepId: step.id,
                    timestamp: Date.now(),
                    data: { reason: 'condition_not_met' }
                });
                return;
            }
        }

        // 의존성 확인
        if (step.dependencies) {
            const missingDeps = step.dependencies.filter(dep => !context.completedSteps.includes(dep));
            if (missingDeps.length > 0) {
                throw new SagaExecutionError(`Step dependencies not met: ${missingDeps.join(', ')}`);
            }
        }

        const stepExecution: StepExecution = {
            stepId: step.id,
            stepName: step.name,
            order: step.order,
            status: 'pending',
            startTime: Date.now(),
            attemptCount: 0,
            maxAttempts: step.retryPolicy?.maxAttempts || 1
        };

        execution.stepExecutions.push(stepExecution);
        context.currentStep = step.id;
        context.stepStartTimes[step.id] = stepExecution.startTime;

        this.emitEvent({
            type: 'STEP_STARTED',
            sagaId: execution.sagaId,
            executionId: execution.id,
            stepId: step.id,
            timestamp: Date.now(),
            data: { step, context: { ...context } }
        });

        if (execution.definition.events?.onStepStart) {
            execution.definition.events.onStepStart(step, context);
        }

        try {
            let result: any;
            let lastError: Error | undefined;

            // 재시도 로직
            for (let attempt = 1; attempt <= stepExecution.maxAttempts; attempt++) {
                stepExecution.attemptCount = attempt;
                
                try {
                    // 타임아웃 적용
                    const timeout = step.timeout || execution.definition.stepTimeout;
                    if (timeout) {
                        result = await Promise.race([
                            step.action(context),
                            this.createTimeoutPromise(timeout)
                        ]);
                    } else {
                        result = await step.action(context);
                    }
                    
                    break; // 성공 시 재시도 종료
                    
                } catch (error) {
                    lastError = error as Error;
                    
                    if (attempt < stepExecution.maxAttempts && step.retryPolicy) {
                        const delay = step.retryPolicy.delay * Math.pow(
                            step.retryPolicy.backoffMultiplier || 1, 
                            attempt - 1
                        );
                        await this.delay(delay);
                    }
                }
            }

            if (lastError) {
                throw lastError;
            }

            // 성공 처리
            stepExecution.status = 'completed';
            stepExecution.endTime = Date.now();
            stepExecution.duration = stepExecution.endTime - stepExecution.startTime;
            stepExecution.result = result;
            
            context.completedSteps.push(step.id);
            context.stepResults[step.id] = result;
            context.stepEndTimes[step.id] = stepExecution.endTime;
            execution.stats.completedSteps++;

            this.emitEvent({
                type: 'STEP_COMPLETED',
                sagaId: execution.sagaId,
                executionId: execution.id,
                stepId: step.id,
                timestamp: Date.now(),
                data: { result, duration: stepExecution.duration }
            });

            if (execution.definition.events?.onStepComplete) {
                execution.definition.events.onStepComplete(step, result, context);
            }

        } catch (error) {
            // 실패 처리
            stepExecution.status = 'failed';
            stepExecution.endTime = Date.now();
            stepExecution.duration = stepExecution.endTime - stepExecution.startTime;
            stepExecution.error = error as Error;
            
            context.failedSteps.push(step.id);
            context.stepErrors[step.id] = error as Error;
            context.stepEndTimes[step.id] = stepExecution.endTime;
            execution.stats.failedSteps++;

            this.emitEvent({
                type: 'STEP_FAILED',
                sagaId: execution.sagaId,
                executionId: execution.id,
                stepId: step.id,
                timestamp: Date.now(),
                data: { 
                    error: (error as Error).message, 
                    duration: stepExecution.duration,
                    attempts: stepExecution.attemptCount
                }
            });

            if (execution.definition.events?.onStepFail) {
                execution.definition.events.onStepFail(step, error as Error, context);
            }

            // 중요 스텝 실패 시 즉시 예외 발생
            if (step.critical || execution.definition.errorHandling.failFast) {
                throw error;
            }
        } finally {
            context.currentStep = undefined;
        }
    }

    private async executeCompensation(execution: SagaExecution): Promise<void> {
        const { definition, context } = execution;
        const completedSteps = definition.steps
            .filter(step => context.completedSteps.includes(step.id))
            .sort((a, b) => b.order - a.order); // 역순으로 보상

        this.emitEvent({
            type: 'COMPENSATION_STARTED',
            sagaId: execution.sagaId,
            executionId: execution.id,
            timestamp: Date.now(),
            data: { stepsToCompensate: completedSteps.map(s => s.id) }
        });

        for (const step of completedSteps) {
            if (context.status === 'aborted') {
                break;
            }

            // 보상 스킵 조건 확인
            if (step.skipCompensation) {
                const shouldSkip = await step.skipCompensation(context, context.stepResults[step.id]);
                if (shouldSkip) {
                    continue;
                }
            }

            await this.compensateStep(step, execution);
        }

        this.emitEvent({
            type: 'COMPENSATION_COMPLETED',
            sagaId: execution.sagaId,
            executionId: execution.id,
            timestamp: Date.now(),
            data: { compensatedSteps: context.compensatedSteps }
        });
    }

    private async compensateStep(step: SagaStep, execution: SagaExecution): Promise<void> {
        const { context } = execution;
        
        const stepExecution = execution.stepExecutions.find(se => se.stepId === step.id);
        if (!stepExecution) {
            return;
        }

        stepExecution.status = 'compensating';
        stepExecution.compensationStartTime = Date.now();

        if (execution.definition.events?.onCompensationStart) {
            execution.definition.events.onCompensationStart(step, context);
        }

        try {
            const timeout = step.compensationTimeout || execution.definition.compensationTimeout;
            let compensationResult: any;
            
            if (timeout) {
                compensationResult = await Promise.race([
                    step.compensation(context, context.stepResults[step.id]),
                    this.createTimeoutPromise(timeout)
                ]);
            } else {
                compensationResult = await step.compensation(context, context.stepResults[step.id]);
            }

            // 보상 성공
            stepExecution.status = 'compensated';
            stepExecution.compensationEndTime = Date.now();
            stepExecution.compensationDuration = 
                stepExecution.compensationEndTime - stepExecution.compensationStartTime!;
            stepExecution.compensationResult = compensationResult;
            
            context.compensatedSteps.push(step.id);
            execution.stats.compensatedSteps++;

            if (execution.definition.events?.onCompensationComplete) {
                execution.definition.events.onCompensationComplete(step, context);
            }

        } catch (error) {
            // 보상 실패
            stepExecution.compensationEndTime = Date.now();
            stepExecution.compensationDuration = 
                stepExecution.compensationEndTime - stepExecution.compensationStartTime!;
            stepExecution.compensationError = error as Error;
            
            this.emitEvent({
                type: 'COMPENSATION_FAILED',
                sagaId: execution.sagaId,
                executionId: execution.id,
                stepId: step.id,
                timestamp: Date.now(),
                data: { 
                    error: (error as Error).message,
                    duration: stepExecution.compensationDuration
                }
            });

            // 보상 실패는 로그만 남기고 계속 진행
            console.error(`Compensation failed for step ${step.id}:`, error);
        }
    }

    private async createTimeoutPromise<T>(timeout: number): Promise<T> {
        return new Promise((_, reject) => {
            setTimeout(() => {
                reject(new SagaTimeoutError(`Operation timed out after ${timeout}ms`));
            }, timeout);
        });
    }

    private async delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    private generateExecutionId(): string {
        return `saga_exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private emitEvent(event: SagaEvent): void {
        this.eventListeners.forEach(listener => {
            try {
                listener(event);
            } catch (error) {
                console.error('SAGA 이벤트 리스너 오류:', error);
            }
        });
    }
}

/**
 * SAGA 빌더
 */
export class SagaBuilder {
    private definition: Partial<SagaDefinition> = {
        steps: [],
        compensationMode: 'backward',
        executionMode: 'sequential',
        errorHandling: {
            continueOnNonCriticalFailure: false,
            maxFailures: 1,
            compensateOnPartialFailure: true,
            failFast: false
        },
        persistence: {
            enabled: false,
            snapshotOnFailure: true
        }
    };

    static create(id: string, name: string): SagaBuilder {
        const builder = new SagaBuilder();
        builder.definition.id = id;
        builder.definition.name = name;
        builder.definition.version = '1.0.0';
        return builder;
    }

    step(stepBuilder: (step: StepBuilder) => StepBuilder): SagaBuilder {
        const stepBuilderInstance = new StepBuilder();
        const configuredStep = stepBuilder(stepBuilderInstance);
        this.definition.steps!.push(configuredStep.build());
        return this;
    }

    compensationMode(mode: CompensationMode): SagaBuilder {
        this.definition.compensationMode = mode;
        return this;
    }

    executionMode(mode: 'sequential' | 'parallel' | 'mixed'): SagaBuilder {
        this.definition.executionMode = mode;
        return this;
    }

    timeout(overall?: number, step?: number, compensation?: number): SagaBuilder {
        if (overall) this.definition.overallTimeout = overall;
        if (step) this.definition.stepTimeout = step;
        if (compensation) this.definition.compensationTimeout = compensation;
        return this;
    }

    errorHandling(config: Partial<SagaDefinition['errorHandling']>): SagaBuilder {
        this.definition.errorHandling = { ...this.definition.errorHandling!, ...config };
        return this;
    }

    persistence(enabled: boolean, options?: { checkpointInterval?: number; snapshotOnFailure?: boolean }): SagaBuilder {
        this.definition.persistence = {
            enabled,
            checkpointInterval: options?.checkpointInterval,
            snapshotOnFailure: options?.snapshotOnFailure ?? true
        };
        return this;
    }

    build(): SagaDefinition {
        if (!this.definition.id || !this.definition.name) {
            throw new Error('SAGA ID and name are required');
        }

        if (!this.definition.steps || this.definition.steps.length === 0) {
            throw new Error('At least one step is required');
        }

        return this.definition as SagaDefinition;
    }
}

/**
 * 스텝 빌더
 */
export class StepBuilder {
    private step: Partial<SagaStep> = {};

    id(id: string): StepBuilder {
        this.step.id = id;
        return this;
    }

    name(name: string): StepBuilder {
        this.step.name = name;
        return this;
    }

    order(order: number): StepBuilder {
        this.step.order = order;
        return this;
    }

    action(action: (context: SagaContext) => Promise<any>): StepBuilder {
        this.step.action = action;
        return this;
    }

    compensation(compensation: (context: SagaContext, actionResult?: any) => Promise<any>): StepBuilder {
        this.step.compensation = compensation;
        return this;
    }

    condition(condition: (context: SagaContext) => boolean | Promise<boolean>): StepBuilder {
        this.step.condition = condition;
        return this;
    }

    retry(maxAttempts: number, delay: number = 1000, backoffMultiplier: number = 2): StepBuilder {
        this.step.retryPolicy = { maxAttempts, delay, backoffMultiplier };
        return this;
    }

    timeout(action?: number, compensation?: number): StepBuilder {
        if (action) this.step.timeout = action;
        if (compensation) this.step.compensationTimeout = compensation;
        return this;
    }

    parallel(group?: string): StepBuilder {
        this.step.parallel = true;
        if (group) this.step.parallelGroup = group;
        return this;
    }

    depends(dependencies: string[]): StepBuilder {
        this.step.dependencies = dependencies;
        return this;
    }

    critical(): StepBuilder {
        this.step.critical = true;
        return this;
    }

    metadata(metadata: { [key: string]: any }): StepBuilder {
        this.step.metadata = metadata;
        return this;
    }

    build(): SagaStep {
        if (!this.step.id || !this.step.name || !this.step.action || !this.step.compensation) {
            throw new Error('Step ID, name, action, and compensation are required');
        }

        if (this.step.order === undefined) {
            this.step.order = 0;
        }

        return this.step as SagaStep;
    }
}

/**
 * SAGA 영속성 관리자 인터페이스
 */
export interface SagaPersistenceManager {
    saveExecution(execution: SagaExecution): Promise<void>;
    loadExecution(executionId: string): Promise<SagaExecution | null>;
    deleteExecution(executionId: string): Promise<void>;
    listExecutions(sagaId?: string, status?: SagaStatus): Promise<string[]>;
}

/**
 * SAGA 예외 클래스들
 */
export class SagaError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'SagaError';
    }
}

export class SagaExecutionError extends SagaError {
    constructor(message: string) {
        super(message);
        this.name = 'SagaExecutionError';
    }
}

export class SagaTimeoutError extends SagaError {
    constructor(message: string) {
        super(message);
        this.name = 'SagaTimeoutError';
    }
}

export class SagaCompensationError extends SagaError {
    constructor(message: string) {
        super(message);
        this.name = 'SagaCompensationError';
    }
}