import { EventEmitter } from 'events';

/**
 * 간단한 컴포넌트 인터페이스
 */
export interface Component {
    readonly id: string;
    readonly type: string;
    readonly name: string;
    description: string;
    readonly metadata: Record<string, any>;
    execute(context: Record<string, any>): Promise<any>;
}

/**
 * 루프 컴포넌트 구성 인터페이스
 */
export interface LoopConfig {
    type: 'for' | 'while' | 'foreach' | 'dowhile' | 'infinite';
    condition?: string | Function; // while, dowhile용 조건
    iterable?: string | any[]; // foreach용 반복 가능 객체
    start?: number; // for용 시작값
    end?: number; // for용 종료값
    step?: number; // for용 증감값
    maxIterations?: number; // 최대 반복 횟수 (무한루프 방지)
    breakCondition?: string | Function; // 루프 중단 조건
    continueCondition?: string | Function; // 루프 계속 조건
    parallel?: boolean; // 병렬 실행 여부
    batchSize?: number; // 병렬 실행시 배치 크기
    delayBetweenIterations?: number; // 반복 간 지연 시간 (ms)
}

/**
 * 루프 실행 상태 인터페이스
 */
export interface LoopState {
    isRunning: boolean;
    isPaused: boolean;
    currentIteration: number;
    totalIterations?: number;
    startTime: number;
    lastIterationTime: number;
    errors: Array<{
        iteration: number;
        error: Error;
        timestamp: number;
    }>;
    results: any[];
}

/**
 * 루프 실행 결과 인터페이스
 */
export interface LoopResult {
    success: boolean;
    totalIterations: number;
    completedIterations: number;
    skippedIterations: number;
    errorCount: number;
    executionTime: number;
    results: any[];
    errors: Array<{
        iteration: number;
        error: Error;
        timestamp: number;
    }>;
    cancelled: boolean;
}

/**
 * 루프 컴포넌트 클래스
 * 다양한 유형의 루프 실행을 지원하는 워크플로우 컴포넌트입니다.
 */
export class Loop extends EventEmitter implements Component {
    public readonly id: string;
    public readonly type: string = 'Loop';
    public readonly name: string;
    public description: string;
    public readonly metadata: Record<string, any>;

    private readonly config: LoopConfig;
    private state: LoopState = {
        isRunning: false,
        isPaused: false,
        currentIteration: 0,
        startTime: 0,
        lastIterationTime: 0,
        errors: [],
        results: []
    };
    private childComponent?: Component;
    private cancelled: boolean;
    private paused: boolean;

    constructor(
        id: string,
        name: string,
        config: LoopConfig,
        description?: string,
        metadata?: Record<string, any>
    ) {
        super();
        this.id = id;
        this.name = name;
        this.config = { ...config };
        this.description = description || `${config.type} 루프 컴포넌트`;
        this.metadata = metadata || {};
        this.cancelled = false;
        this.paused = false;

        // 기본값 설정
        if (!this.config.maxIterations) {
            this.config.maxIterations = 10000; // 기본 최대 반복 횟수
        }
        if (!this.config.step) {
            this.config.step = 1;
        }
        if (!this.config.batchSize) {
            this.config.batchSize = 10;
        }

        this.initializeState();
    }

    /**
     * 상태 초기화
     */
    private initializeState(): void {
        this.state = {
            isRunning: false,
            isPaused: false,
            currentIteration: 0,
            startTime: 0,
            lastIterationTime: 0,
            errors: [],
            results: []
        };

        // 루프 타입에 따른 총 반복 횟수 계산
        if (this.config.type === 'for' && 
            this.config.start !== undefined && 
            this.config.end !== undefined) {
            this.state.totalIterations = Math.abs(
                Math.ceil((this.config.end - this.config.start) / this.config.step!)
            );
        } else if (this.config.type === 'foreach' && this.config.iterable) {
            const iterable = Array.isArray(this.config.iterable) 
                ? this.config.iterable 
                : Object.values(this.config.iterable);
            this.state.totalIterations = iterable.length;
        }
    }

    /**
     * 자식 컴포넌트 설정
     */
    public setChildComponent(component: Component): void {
        this.childComponent = component;
        this.emit('child_component_set', { component });
    }

    /**
     * 루프 실행
     */
    public async execute(context: Record<string, any> = {}): Promise<LoopResult> {
        if (this.state.isRunning) {
            throw new Error('루프가 이미 실행 중입니다');
        }

        this.initializeState();
        this.state.isRunning = true;
        this.state.startTime = Date.now();
        this.cancelled = false;
        this.paused = false;

        this.emit('loop_started', { config: this.config, state: this.state });

        try {
            let result: LoopResult;

            switch (this.config.type) {
                case 'for':
                    result = await this.executeForLoop(context);
                    break;
                case 'while':
                    result = await this.executeWhileLoop(context);
                    break;
                case 'foreach':
                    result = await this.executeForeachLoop(context);
                    break;
                case 'dowhile':
                    result = await this.executeDoWhileLoop(context);
                    break;
                case 'infinite':
                    result = await this.executeInfiniteLoop(context);
                    break;
                default:
                    throw new Error(`지원되지 않는 루프 타입: ${this.config.type}`);
            }

            this.state.isRunning = false;
            this.emit('loop_completed', { result });
            return result;

        } catch (error) {
            this.state.isRunning = false;
            this.emit('loop_error', { error });
            throw error;
        }
    }

    /**
     * for 루프 실행
     */
    private async executeForLoop(context: Record<string, any>): Promise<LoopResult> {
        const start = this.config.start!;
        const end = this.config.end!;
        const step = this.config.step!;
        const results: any[] = [];
        const errors: Array<{ iteration: number; error: Error; timestamp: number }> = [];
        let completedIterations = 0;
        let skippedIterations = 0;

        const isIncreasing = step > 0;
        const shouldContinue = (i: number) => isIncreasing ? i < end : i > end;

        for (let i = start; shouldContinue(i) && !this.cancelled; i += step) {
            if (this.state.currentIteration >= this.config.maxIterations!) {
                break;
            }

            this.state.currentIteration++;
            this.state.lastIterationTime = Date.now();

            // 일시정지 처리
            while (this.paused && !this.cancelled) {
                await this.sleep(100);
            }

            if (this.cancelled) break;

            try {
                // continue 조건 확인
                if (this.config.continueCondition && 
                    !await this.evaluateCondition(this.config.continueCondition, { ...context, $index: i, $iteration: this.state.currentIteration })) {
                    skippedIterations++;
                    continue;
                }

                // break 조건 확인
                if (this.config.breakCondition && 
                    await this.evaluateCondition(this.config.breakCondition, { ...context, $index: i, $iteration: this.state.currentIteration })) {
                    break;
                }

                // 자식 컴포넌트 실행
                if (this.childComponent) {
                    const iterationContext = {
                        ...context,
                        $index: i,
                        $iteration: this.state.currentIteration,
                        $isFirst: i === start,
                        $isLast: shouldContinue(i + step) === false
                    };

                    const result = await this.childComponent.execute(iterationContext);
                    results.push(result);
                }

                completedIterations++;
                this.emit('iteration_completed', { 
                    iteration: this.state.currentIteration, 
                    index: i,
                    result: results[results.length - 1]
                });

            } catch (error) {
                const errorInfo = {
                    iteration: this.state.currentIteration,
                    error: error as Error,
                    timestamp: Date.now()
                };
                errors.push(errorInfo);
                this.emit('iteration_error', { 
                    iteration: this.state.currentIteration, 
                    index: i,
                    error 
                });
            }

            // 반복 간 지연
            if (this.config.delayBetweenIterations) {
                await this.sleep(this.config.delayBetweenIterations);
            }
        }

        return {
            success: errors.length === 0 && !this.cancelled,
            totalIterations: this.state.totalIterations || this.state.currentIteration,
            completedIterations,
            skippedIterations,
            errorCount: errors.length,
            executionTime: Date.now() - this.state.startTime,
            results,
            errors,
            cancelled: this.cancelled
        };
    }

    /**
     * while 루프 실행
     */
    private async executeWhileLoop(context: Record<string, any>): Promise<LoopResult> {
        if (!this.config.condition) {
            throw new Error('while 루프에는 조건이 필요합니다');
        }

        const results: any[] = [];
        const errors: Array<{ iteration: number; error: Error; timestamp: number }> = [];
        let completedIterations = 0;
        let skippedIterations = 0;

        while (!this.cancelled && 
               this.state.currentIteration < this.config.maxIterations! &&
               await this.evaluateCondition(this.config.condition, context)) {
            
            this.state.currentIteration++;
            this.state.lastIterationTime = Date.now();

            // 일시정지 처리
            while (this.paused && !this.cancelled) {
                await this.sleep(100);
            }

            if (this.cancelled) break;

            try {
                // continue 조건 확인
                if (this.config.continueCondition && 
                    !await this.evaluateCondition(this.config.continueCondition, { ...context, $iteration: this.state.currentIteration })) {
                    skippedIterations++;
                    continue;
                }

                // break 조건 확인
                if (this.config.breakCondition && 
                    await this.evaluateCondition(this.config.breakCondition, { ...context, $iteration: this.state.currentIteration })) {
                    break;
                }

                // 자식 컴포넌트 실행
                if (this.childComponent) {
                    const iterationContext = {
                        ...context,
                        $iteration: this.state.currentIteration
                    };

                    const result = await this.childComponent.execute(iterationContext);
                    results.push(result);
                }

                completedIterations++;
                this.emit('iteration_completed', { 
                    iteration: this.state.currentIteration,
                    result: results[results.length - 1]
                });

            } catch (error) {
                const errorInfo = {
                    iteration: this.state.currentIteration,
                    error: error as Error,
                    timestamp: Date.now()
                };
                errors.push(errorInfo);
                this.emit('iteration_error', { 
                    iteration: this.state.currentIteration, 
                    error 
                });
            }

            // 반복 간 지연
            if (this.config.delayBetweenIterations) {
                await this.sleep(this.config.delayBetweenIterations);
            }
        }

        return {
            success: errors.length === 0 && !this.cancelled,
            totalIterations: this.state.currentIteration,
            completedIterations,
            skippedIterations,
            errorCount: errors.length,
            executionTime: Date.now() - this.state.startTime,
            results,
            errors,
            cancelled: this.cancelled
        };
    }

    /**
     * foreach 루프 실행
     */
    private async executeForeachLoop(context: Record<string, any>): Promise<LoopResult> {
        if (!this.config.iterable) {
            throw new Error('foreach 루프에는 반복 가능한 객체가 필요합니다');
        }

        const iterable = Array.isArray(this.config.iterable) 
            ? this.config.iterable 
            : Object.entries(this.config.iterable);

        const results: any[] = [];
        const errors: Array<{ iteration: number; error: Error; timestamp: number }> = [];
        let completedIterations = 0;
        let skippedIterations = 0;

        if (this.config.parallel) {
            return await this.executeForeachParallel(iterable, context);
        }

        for (let index = 0; index < iterable.length && !this.cancelled; index++) {
            if (this.state.currentIteration >= this.config.maxIterations!) {
                break;
            }

            this.state.currentIteration++;
            this.state.lastIterationTime = Date.now();

            // 일시정지 처리
            while (this.paused && !this.cancelled) {
                await this.sleep(100);
            }

            if (this.cancelled) break;

            const item = iterable[index];
            const itemValue = Array.isArray(item) ? item[1] : item;
            const itemKey = Array.isArray(item) ? item[0] : index;

            try {
                // continue 조건 확인
                if (this.config.continueCondition && 
                    !await this.evaluateCondition(this.config.continueCondition, { 
                        ...context, 
                        $item: itemValue, 
                        $key: itemKey, 
                        $index: index,
                        $iteration: this.state.currentIteration 
                    })) {
                    skippedIterations++;
                    continue;
                }

                // break 조건 확인
                if (this.config.breakCondition && 
                    await this.evaluateCondition(this.config.breakCondition, { 
                        ...context, 
                        $item: itemValue, 
                        $key: itemKey, 
                        $index: index,
                        $iteration: this.state.currentIteration 
                    })) {
                    break;
                }

                // 자식 컴포넌트 실행
                if (this.childComponent) {
                    const iterationContext = {
                        ...context,
                        $item: itemValue,
                        $key: itemKey,
                        $index: index,
                        $iteration: this.state.currentIteration,
                        $isFirst: index === 0,
                        $isLast: index === iterable.length - 1
                    };

                    const result = await this.childComponent.execute(iterationContext);
                    results.push(result);
                }

                completedIterations++;
                this.emit('iteration_completed', { 
                    iteration: this.state.currentIteration, 
                    index,
                    item: itemValue,
                    key: itemKey,
                    result: results[results.length - 1]
                });

            } catch (error) {
                const errorInfo = {
                    iteration: this.state.currentIteration,
                    error: error as Error,
                    timestamp: Date.now()
                };
                errors.push(errorInfo);
                this.emit('iteration_error', { 
                    iteration: this.state.currentIteration, 
                    index,
                    item: itemValue,
                    key: itemKey,
                    error 
                });
            }

            // 반복 간 지연
            if (this.config.delayBetweenIterations) {
                await this.sleep(this.config.delayBetweenIterations);
            }
        }

        return {
            success: errors.length === 0 && !this.cancelled,
            totalIterations: iterable.length,
            completedIterations,
            skippedIterations,
            errorCount: errors.length,
            executionTime: Date.now() - this.state.startTime,
            results,
            errors,
            cancelled: this.cancelled
        };
    }

    /**
     * 병렬 foreach 실행
     */
    private async executeForeachParallel(iterable: any[], context: Record<string, any>): Promise<LoopResult> {
        const results: any[] = [];
        const errors: Array<{ iteration: number; error: Error; timestamp: number }> = [];
        let completedIterations = 0;
        let skippedIterations = 0;

        const batchSize = this.config.batchSize!;
        
        for (let batchStart = 0; batchStart < iterable.length && !this.cancelled; batchStart += batchSize) {
            const batchEnd = Math.min(batchStart + batchSize, iterable.length);
            const batch = iterable.slice(batchStart, batchEnd);

            const batchPromises = batch.map(async (item, batchIndex) => {
                const index = batchStart + batchIndex;
                if (this.cancelled || this.state.currentIteration >= this.config.maxIterations!) {
                    return null;
                }

                this.state.currentIteration++;
                const itemValue = Array.isArray(item) ? item[1] : item;
                const itemKey = Array.isArray(item) ? item[0] : index;

                try {
                    // continue 조건 확인
                    if (this.config.continueCondition && 
                        !await this.evaluateCondition(this.config.continueCondition, { 
                            ...context, 
                            $item: itemValue, 
                            $key: itemKey, 
                            $index: index,
                            $iteration: this.state.currentIteration 
                        })) {
                        return { skipped: true };
                    }

                    // 자식 컴포넌트 실행
                    if (this.childComponent) {
                        const iterationContext = {
                            ...context,
                            $item: itemValue,
                            $key: itemKey,
                            $index: index,
                            $iteration: this.state.currentIteration,
                            $isFirst: index === 0,
                            $isLast: index === iterable.length - 1
                        };

                        const result = await this.childComponent.execute(iterationContext);
                        return { result, index, item: itemValue, key: itemKey };
                    }

                    return { result: null, index, item: itemValue, key: itemKey };

                } catch (error) {
                    return { 
                        error: error as Error, 
                        index, 
                        item: itemValue, 
                        key: itemKey, 
                        iteration: this.state.currentIteration 
                    };
                }
            });

            const batchResults = await Promise.all(batchPromises);

            for (const batchResult of batchResults) {
                if (!batchResult) continue;

                if ('error' in batchResult && batchResult.error && batchResult.iteration !== undefined) {
                    errors.push({
                        iteration: batchResult.iteration,
                        error: batchResult.error,
                        timestamp: Date.now()
                    });
                    this.emit('iteration_error', batchResult);
                } else if ('skipped' in batchResult) {
                    skippedIterations++;
                } else {
                    results.push(batchResult.result);
                    completedIterations++;
                    this.emit('iteration_completed', batchResult);
                }
            }

            // 배치 간 지연
            if (this.config.delayBetweenIterations) {
                await this.sleep(this.config.delayBetweenIterations);
            }
        }

        return {
            success: errors.length === 0 && !this.cancelled,
            totalIterations: iterable.length,
            completedIterations,
            skippedIterations,
            errorCount: errors.length,
            executionTime: Date.now() - this.state.startTime,
            results,
            errors,
            cancelled: this.cancelled
        };
    }

    /**
     * do-while 루프 실행
     */
    private async executeDoWhileLoop(context: Record<string, any>): Promise<LoopResult> {
        if (!this.config.condition) {
            throw new Error('do-while 루프에는 조건이 필요합니다');
        }

        const results: any[] = [];
        const errors: Array<{ iteration: number; error: Error; timestamp: number }> = [];
        let completedIterations = 0;
        let skippedIterations = 0;

        do {
            if (this.cancelled || this.state.currentIteration >= this.config.maxIterations!) {
                break;
            }

            this.state.currentIteration++;
            this.state.lastIterationTime = Date.now();

            // 일시정지 처리
            while (this.paused && !this.cancelled) {
                await this.sleep(100);
            }

            if (this.cancelled) break;

            try {
                // continue 조건 확인
                if (this.config.continueCondition && 
                    !await this.evaluateCondition(this.config.continueCondition, { ...context, $iteration: this.state.currentIteration })) {
                    skippedIterations++;
                    continue;
                }

                // break 조건 확인
                if (this.config.breakCondition && 
                    await this.evaluateCondition(this.config.breakCondition, { ...context, $iteration: this.state.currentIteration })) {
                    break;
                }

                // 자식 컴포넌트 실행
                if (this.childComponent) {
                    const iterationContext = {
                        ...context,
                        $iteration: this.state.currentIteration
                    };

                    const result = await this.childComponent.execute(iterationContext);
                    results.push(result);
                }

                completedIterations++;
                this.emit('iteration_completed', { 
                    iteration: this.state.currentIteration,
                    result: results[results.length - 1]
                });

            } catch (error) {
                const errorInfo = {
                    iteration: this.state.currentIteration,
                    error: error as Error,
                    timestamp: Date.now()
                };
                errors.push(errorInfo);
                this.emit('iteration_error', { 
                    iteration: this.state.currentIteration, 
                    error 
                });
            }

            // 반복 간 지연
            if (this.config.delayBetweenIterations) {
                await this.sleep(this.config.delayBetweenIterations);
            }

        } while (!this.cancelled && 
                 this.state.currentIteration < this.config.maxIterations! &&
                 await this.evaluateCondition(this.config.condition, context));

        return {
            success: errors.length === 0 && !this.cancelled,
            totalIterations: this.state.currentIteration,
            completedIterations,
            skippedIterations,
            errorCount: errors.length,
            executionTime: Date.now() - this.state.startTime,
            results,
            errors,
            cancelled: this.cancelled
        };
    }

    /**
     * 무한 루프 실행
     */
    private async executeInfiniteLoop(context: Record<string, any>): Promise<LoopResult> {
        const results: any[] = [];
        const errors: Array<{ iteration: number; error: Error; timestamp: number }> = [];
        let completedIterations = 0;
        let skippedIterations = 0;

        while (!this.cancelled && this.state.currentIteration < this.config.maxIterations!) {
            this.state.currentIteration++;
            this.state.lastIterationTime = Date.now();

            // 일시정지 처리
            while (this.paused && !this.cancelled) {
                await this.sleep(100);
            }

            if (this.cancelled) break;

            try {
                // continue 조건 확인
                if (this.config.continueCondition && 
                    !await this.evaluateCondition(this.config.continueCondition, { ...context, $iteration: this.state.currentIteration })) {
                    skippedIterations++;
                    continue;
                }

                // break 조건 확인
                if (this.config.breakCondition && 
                    await this.evaluateCondition(this.config.breakCondition, { ...context, $iteration: this.state.currentIteration })) {
                    break;
                }

                // 자식 컴포넌트 실행
                if (this.childComponent) {
                    const iterationContext = {
                        ...context,
                        $iteration: this.state.currentIteration
                    };

                    const result = await this.childComponent.execute(iterationContext);
                    results.push(result);
                }

                completedIterations++;
                this.emit('iteration_completed', { 
                    iteration: this.state.currentIteration,
                    result: results[results.length - 1]
                });

            } catch (error) {
                const errorInfo = {
                    iteration: this.state.currentIteration,
                    error: error as Error,
                    timestamp: Date.now()
                };
                errors.push(errorInfo);
                this.emit('iteration_error', { 
                    iteration: this.state.currentIteration, 
                    error 
                });
            }

            // 반복 간 지연
            if (this.config.delayBetweenIterations) {
                await this.sleep(this.config.delayBetweenIterations);
            }
        }

        return {
            success: errors.length === 0 && !this.cancelled,
            totalIterations: this.state.currentIteration,
            completedIterations,
            skippedIterations,
            errorCount: errors.length,
            executionTime: Date.now() - this.state.startTime,
            results,
            errors,
            cancelled: this.cancelled
        };
    }

    /**
     * 조건 평가
     */
    private async evaluateCondition(condition: string | Function, context: Record<string, any>): Promise<boolean> {
        try {
            if (typeof condition === 'function') {
                return await condition(context);
            }

            if (typeof condition === 'string') {
                // 간단한 표현식 평가 (실제 구현에서는 더 안전한 평가기 사용)
                const func = new Function(...Object.keys(context), `return ${condition}`);
                return await func(...Object.values(context));
            }

            return false;
        } catch (error) {
            this.emit('condition_evaluation_error', { condition, error });
            return false;
        }
    }

    /**
     * 루프 일시정지
     */
    public pause(): void {
        this.paused = true;
        this.state.isPaused = true;
        this.emit('loop_paused');
    }

    /**
     * 루프 재개
     */
    public resume(): void {
        this.paused = false;
        this.state.isPaused = false;
        this.emit('loop_resumed');
    }

    /**
     * 루프 취소
     */
    public cancel(): void {
        this.cancelled = true;
        this.emit('loop_cancelled');
    }

    /**
     * 현재 상태 조회
     */
    public getState(): LoopState {
        return { ...this.state };
    }

    /**
     * 설정 조회
     */
    public getConfig(): LoopConfig {
        return { ...this.config };
    }

    /**
     * 진행률 조회 (퍼센트)
     */
    public getProgress(): number {
        if (!this.state.totalIterations) {
            return 0;
        }
        return Math.min((this.state.currentIteration / this.state.totalIterations) * 100, 100);
    }

    /**
     * 슬립 유틸리티
     */
    private sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * 컴포넌트 검증
     */
    public validate(): { isValid: boolean; errors: string[] } {
        const errors: string[] = [];

        // 기본 검증
        if (!this.id) {
            errors.push('컴포넌트 ID가 필요합니다');
        }

        if (!this.name) {
            errors.push('컴포넌트 이름이 필요합니다');
        }

        // 루프 타입별 검증
        switch (this.config.type) {
            case 'for':
                if (this.config.start === undefined) {
                    errors.push('for 루프에는 시작값이 필요합니다');
                }
                if (this.config.end === undefined) {
                    errors.push('for 루프에는 종료값이 필요합니다');
                }
                if (this.config.step === 0) {
                    errors.push('for 루프의 증감값은 0이 될 수 없습니다');
                }
                break;

            case 'while':
            case 'dowhile':
                if (!this.config.condition) {
                    errors.push(`${this.config.type} 루프에는 조건이 필요합니다`);
                }
                break;

            case 'foreach':
                if (!this.config.iterable) {
                    errors.push('foreach 루프에는 반복 가능한 객체가 필요합니다');
                }
                break;
        }

        // 최대 반복 횟수 검증
        if (this.config.maxIterations && this.config.maxIterations <= 0) {
            errors.push('최대 반복 횟수는 양수여야 합니다');
        }

        return {
            isValid: errors.length === 0,
            errors
        };
    }

    /**
     * 컴포넌트 복제
     */
    public clone(newId?: string): Loop {
        return new Loop(
            newId || `${this.id}_clone`,
            this.name,
            { ...this.config },
            this.description,
            { ...this.metadata }
        );
    }

    /**
     * 정리 작업
     */
    public cleanup(): void {
        this.cancel();
        this.removeAllListeners();
        this.childComponent = undefined;
    }
}