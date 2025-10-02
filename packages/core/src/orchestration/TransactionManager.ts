/**
 * TransactionManager.ts
 * 워크플로우 트랜잭션 관리
 * 분산 트랜잭션 및 SAGA 패턴 구현
 */

export interface Transaction {
    id: string;
    workflowId: string;
    executionId: string;
    type: 'acid' | 'saga' | 'try_cancel_confirm' | 'two_phase_commit';
    status: 'active' | 'committed' | 'aborted' | 'compensating' | 'compensated';
    
    /** 트랜잭션 설정 */
    config: {
        isolation: 'read_uncommitted' | 'read_committed' | 'repeatable_read' | 'serializable';
        timeout: number;
        retryPolicy: TransactionRetryPolicy;
        compensationTimeout: number;
        autoRollback: boolean;
    };
    
    /** 참여자 */
    participants: TransactionParticipant[];
    
    /** 단계별 실행 */
    steps: TransactionStep[];
    
    /** 보상 액션 */
    compensations: CompensationAction[];
    
    /** 실행 기록 */
    execution: {
        startTime: Date;
        endTime?: Date;
        duration?: number;
        coordinator: string;
        lastCheckpoint?: Date;
        rollbackReason?: string;
    };
    
    /** 메타데이터 */
    metadata: {
        tags: string[];
        priority: number;
        correlationId: string;
        parentTransactionId?: string;
        childTransactionIds: string[];
    };
}

export interface TransactionParticipant {
    id: string;
    name: string;
    endpoint: string;
    type: 'database' | 'service' | 'queue' | 'file' | 'custom';
    status: 'prepared' | 'committed' | 'aborted' | 'uncertain';
    
    /** 참여자 설정 */
    config: {
        timeout: number;
        retries: number;
        supportsSagas: boolean;
        supports2PC: boolean;
        requiresCompensation: boolean;
    };
    
    /** 실행 정보 */
    execution: {
        prepareTime?: Date;
        commitTime?: Date;
        abortTime?: Date;
        lastResponse?: any;
        error?: string;
    };
}

export interface TransactionStep {
    id: string;
    name: string;
    participantId: string;
    operation: 'prepare' | 'commit' | 'abort' | 'compensate';
    status: 'pending' | 'executed' | 'failed' | 'compensated';
    
    /** 단계 데이터 */
    data: {
        input: any;
        output?: any;
        command: string;
        parameters: any;
    };
    
    /** 실행 정보 */
    execution: {
        startTime?: Date;
        endTime?: Date;
        duration?: number;
        retryCount: number;
        error?: string;
    };
    
    /** 보상 정보 */
    compensation?: {
        action: string;
        parameters: any;
        timeout: number;
    };
}

export interface CompensationAction {
    id: string;
    stepId: string;
    participantId: string;
    action: string;
    parameters: any;
    status: 'pending' | 'executed' | 'failed';
    
    /** 실행 정보 */
    execution: {
        startTime?: Date;
        endTime?: Date;
        duration?: number;
        retryCount: number;
        error?: string;
    };
}

export interface TransactionRetryPolicy {
    maxAttempts: number;
    backoffStrategy: 'fixed' | 'exponential' | 'linear';
    initialDelay: number;
    maxDelay: number;
    multiplier: number;
    retryableErrors: string[];
}

export interface TransactionManagerConfig {
    /** 코디네이터 설정 */
    coordinator: {
        nodeId: string;
        timeout: number;
        heartbeatInterval: number;
        electionTimeout: number;
        maxConcurrentTransactions: number;
    };
    
    /** 트랜잭션 설정 */
    transactions: {
        defaultTimeout: number;
        defaultIsolation: 'read_committed';
        maxParticipants: number;
        enableSagas: boolean;
        enable2PC: boolean;
        enableTCC: boolean;
    };
    
    /** 보상 설정 */
    compensation: {
        defaultTimeout: number;
        maxRetries: number;
        parallelCompensation: boolean;
        compensationOrder: 'forward' | 'reverse' | 'parallel';
    };
    
    /** 저장 설정 */
    storage: {
        type: 'memory' | 'file' | 'database' | 'distributed';
        connectionString?: string;
        persistLogs: boolean;
        logRetention: number; // days
    };
    
    /** 모니터링 설정 */
    monitoring: {
        enableMetrics: boolean;
        enableTracing: boolean;
        alertOnFailure: boolean;
        performanceThreshold: number; // ms
    };
}

export interface TransactionMetrics {
    transactions: {
        total: number;
        active: number;
        committed: number;
        aborted: number;
        compensated: number;
        avgDuration: number;
    };
    participants: {
        total: number;
        healthy: number;
        unhealthy: number;
        avgResponseTime: number;
    };
    performance: {
        throughput: number;
        successRate: number;
        errorRate: number;
        compensationRate: number;
    };
}

export class TransactionManager {
    private config: TransactionManagerConfig;
    private transactions = new Map<string, Transaction>();
    private participants = new Map<string, TransactionParticipant>();
    private activeTransactions = new Set<string>();
    private isCoordinator = false;
    private storage?: TransactionStorage;
    private heartbeatTimer?: NodeJS.Timeout;
    private metrics: TransactionMetrics = {
        transactions: {
            total: 0,
            active: 0,
            committed: 0,
            aborted: 0,
            compensated: 0,
            avgDuration: 0
        },
        participants: {
            total: 0,
            healthy: 0,
            unhealthy: 0,
            avgResponseTime: 0
        },
        performance: {
            throughput: 0,
            successRate: 0,
            errorRate: 0,
            compensationRate: 0
        }
    };

    constructor(config: TransactionManagerConfig) {
        this.config = config;
        
        if (config.storage.type !== 'memory') {
            this.storage = new TransactionStorage(config.storage);
        }
        
        this.initializeCoordinator();
        this.startHeartbeat();
    }

    /**
     * 트랜잭션 시작
     */
    async beginTransaction(
        workflowId: string,
        executionId: string,
        type: Transaction['type'] = 'saga',
        options: Partial<Transaction['config']> = {}
    ): Promise<string> {
        const transactionId = `txn_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        const transaction: Transaction = {
            id: transactionId,
            workflowId,
            executionId,
            type,
            status: 'active',
            config: {
                isolation: 'read_committed',
                timeout: this.config.transactions.defaultTimeout,
                retryPolicy: {
                    maxAttempts: 3,
                    backoffStrategy: 'exponential',
                    initialDelay: 1000,
                    maxDelay: 30000,
                    multiplier: 2,
                    retryableErrors: ['timeout', 'network_error', 'temporary_failure']
                },
                compensationTimeout: this.config.compensation.defaultTimeout,
                autoRollback: true,
                ...options
            },
            participants: [],
            steps: [],
            compensations: [],
            execution: {
                startTime: new Date(),
                coordinator: this.config.coordinator.nodeId
            },
            metadata: {
                tags: [],
                priority: 0,
                correlationId: `${workflowId}_${executionId}`,
                childTransactionIds: []
            }
        };

        this.transactions.set(transactionId, transaction);
        this.activeTransactions.add(transactionId);
        
        // 타임아웃 설정
        setTimeout(() => {
            this.handleTransactionTimeout(transactionId);
        }, transaction.config.timeout);
        
        if (this.storage) {
            await this.storage.saveTransaction(transaction);
        }
        
        this.updateMetrics();
        return transactionId;
    }

    /**
     * 참여자 등록
     */
    async addParticipant(
        transactionId: string,
        participant: Omit<TransactionParticipant, 'status' | 'execution'>
    ): Promise<boolean> {
        const transaction = this.transactions.get(transactionId);
        if (!transaction || transaction.status !== 'active') {
            return false;
        }

        const fullParticipant: TransactionParticipant = {
            ...participant,
            status: 'prepared',
            execution: {}
        };

        transaction.participants.push(fullParticipant);
        this.participants.set(participant.id, fullParticipant);
        
        if (this.storage) {
            await this.storage.saveTransaction(transaction);
        }
        
        return true;
    }

    /**
     * 트랜잭션 단계 실행
     */
    async executeStep(
        transactionId: string,
        stepDefinition: Omit<TransactionStep, 'id' | 'status' | 'execution'>
    ): Promise<string> {
        const transaction = this.transactions.get(transactionId);
        if (!transaction || transaction.status !== 'active') {
            throw new Error(`활성 트랜잭션을 찾을 수 없음: ${transactionId}`);
        }

        const stepId = `step_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        const step: TransactionStep = {
            id: stepId,
            ...stepDefinition,
            status: 'pending',
            execution: {
                retryCount: 0
            }
        };

        transaction.steps.push(step);
        
        try {
            await this.performStep(step, transaction);
            
            if (this.storage) {
                await this.storage.saveTransaction(transaction);
            }
            
        } catch (error) {
            await this.handleStepError(step, transaction, error);
        }
        
        return stepId;
    }

    /**
     * 트랜잭션 커밋
     */
    async commitTransaction(transactionId: string): Promise<boolean> {
        const transaction = this.transactions.get(transactionId);
        if (!transaction || transaction.status !== 'active') {
            return false;
        }

        try {
            switch (transaction.type) {
                case 'saga':
                    return await this.commitSaga(transaction);
                
                case 'two_phase_commit':
                    return await this.commitTwoPhase(transaction);
                
                case 'try_cancel_confirm':
                    return await this.commitTCC(transaction);
                
                case 'acid':
                    return await this.commitACID(transaction);
                
                default:
                    throw new Error(`지원하지 않는 트랜잭션 타입: ${transaction.type}`);
            }
        } catch (error) {
            await this.rollbackTransaction(transactionId, `커밋 실패: ${error}`);
            return false;
        }
    }

    /**
     * 트랜잭션 롤백
     */
    async rollbackTransaction(transactionId: string, reason?: string): Promise<boolean> {
        const transaction = this.transactions.get(transactionId);
        if (!transaction) {
            return false;
        }

        transaction.status = 'compensating';
        transaction.execution.rollbackReason = reason;
        
        try {
            await this.executeCompensations(transaction);
            
            transaction.status = 'compensated';
            this.activeTransactions.delete(transactionId);
            
            if (this.storage) {
                await this.storage.saveTransaction(transaction);
            }
            
            this.updateMetrics();
            return true;
            
        } catch (error) {
            transaction.status = 'aborted';
            console.error(`보상 실패: ${transactionId}`, error);
            return false;
        }
    }

    /**
     * 트랜잭션 상태 조회
     */
    getTransaction(transactionId: string): Transaction | undefined {
        return this.transactions.get(transactionId);
    }

    /**
     * 활성 트랜잭션 목록
     */
    getActiveTransactions(): Transaction[] {
        return Array.from(this.activeTransactions)
            .map(id => this.transactions.get(id))
            .filter(Boolean) as Transaction[];
    }

    /**
     * 메트릭스 조회
     */
    getMetrics(): TransactionMetrics {
        return { ...this.metrics };
    }

    /**
     * 프라이빗 메소드들
     */

    private initializeCoordinator(): void {
        this.isCoordinator = true; // 실제로는 선출 프로세스 필요
    }

    private startHeartbeat(): void {
        this.heartbeatTimer = setInterval(() => {
            this.sendHeartbeat();
            this.checkParticipantHealth();
        }, this.config.coordinator.heartbeatInterval);
    }

    private sendHeartbeat(): void {
        // 참여자들에게 하트비트 전송 (실제 구현 필요)
    }

    private checkParticipantHealth(): void {
        for (const participant of this.participants.values()) {
            // 참여자 헬스 체크 (실제 구현 필요)
        }
    }

    private async performStep(step: TransactionStep, transaction: Transaction): Promise<void> {
        step.status = 'executed';
        step.execution.startTime = new Date();
        
        const participant = this.participants.get(step.participantId);
        if (!participant) {
            throw new Error(`참여자를 찾을 수 없음: ${step.participantId}`);
        }

        try {
            // 참여자에게 명령 전송
            const result = await this.sendCommand(participant, step);
            
            step.data.output = result;
            step.execution.endTime = new Date();
            step.execution.duration = step.execution.endTime.getTime() - step.execution.startTime!.getTime();
            
        } catch (error) {
            step.status = 'failed';
            step.execution.error = error instanceof Error ? error.message : String(error);
            throw error;
        }
    }

    private async sendCommand(participant: TransactionParticipant, step: TransactionStep): Promise<any> {
        // 실제 참여자 통신 구현 필요
        await new Promise(resolve => setTimeout(resolve, 100)); // 임시 지연
        return { success: true, result: `Executed ${step.operation}` };
    }

    private async handleStepError(step: TransactionStep, transaction: Transaction, error: any): Promise<void> {
        step.execution.retryCount++;
        
        const retryPolicy = transaction.config.retryPolicy;
        
        if (step.execution.retryCount < retryPolicy.maxAttempts) {
            // 재시도
            const delay = this.calculateRetryDelay(retryPolicy, step.execution.retryCount);
            
            setTimeout(async () => {
                try {
                    await this.performStep(step, transaction);
                } catch (retryError) {
                    await this.handleStepError(step, transaction, retryError);
                }
            }, delay);
            
        } else {
            // 재시도 횟수 초과
            step.status = 'failed';
            
            if (transaction.config.autoRollback) {
                await this.rollbackTransaction(transaction.id, `단계 실패: ${step.name}`);
            }
        }
    }

    private calculateRetryDelay(policy: TransactionRetryPolicy, attempt: number): number {
        switch (policy.backoffStrategy) {
            case 'fixed':
                return policy.initialDelay;
            
            case 'linear':
                return policy.initialDelay * attempt;
            
            case 'exponential':
                return Math.min(
                    policy.initialDelay * Math.pow(policy.multiplier, attempt - 1),
                    policy.maxDelay
                );
            
            default:
                return policy.initialDelay;
        }
    }

    private async commitSaga(transaction: Transaction): Promise<boolean> {
        // 모든 단계가 성공했는지 확인
        const failedSteps = transaction.steps.filter(s => s.status === 'failed');
        
        if (failedSteps.length > 0) {
            await this.rollbackTransaction(transaction.id, 'SAGA 단계 실패');
            return false;
        }
        
        // SAGA 성공
        transaction.status = 'committed';
        transaction.execution.endTime = new Date();
        transaction.execution.duration = 
            transaction.execution.endTime.getTime() - transaction.execution.startTime.getTime();
        
        this.activeTransactions.delete(transaction.id);
        
        if (this.storage) {
            await this.storage.saveTransaction(transaction);
        }
        
        this.updateMetrics();
        return true;
    }

    private async commitTwoPhase(transaction: Transaction): Promise<boolean> {
        // Phase 1: Prepare
        const prepareResults = await this.prepareAllParticipants(transaction);
        
        if (!prepareResults.every(r => r.success)) {
            await this.abortAllParticipants(transaction);
            transaction.status = 'aborted';
            return false;
        }
        
        // Phase 2: Commit
        const commitResults = await this.commitAllParticipants(transaction);
        
        if (commitResults.every(r => r.success)) {
            transaction.status = 'committed';
            transaction.execution.endTime = new Date();
            transaction.execution.duration = 
                transaction.execution.endTime.getTime() - transaction.execution.startTime.getTime();
            
            this.activeTransactions.delete(transaction.id);
            
            if (this.storage) {
                await this.storage.saveTransaction(transaction);
            }
            
            this.updateMetrics();
            return true;
        } else {
            transaction.status = 'aborted';
            return false;
        }
    }

    private async commitTCC(transaction: Transaction): Promise<boolean> {
        // Try-Cancel-Confirm 패턴
        // 1. Try 단계는 이미 실행됨
        // 2. 모든 Try가 성공하면 Confirm, 실패하면 Cancel
        
        const tryResults = transaction.steps.filter(s => s.operation === 'prepare');
        const allTrySucceeded = tryResults.every(s => s.status === 'executed');
        
        if (allTrySucceeded) {
            // Confirm 단계
            await this.confirmAllParticipants(transaction);
            transaction.status = 'committed';
        } else {
            // Cancel 단계
            await this.cancelAllParticipants(transaction);
            transaction.status = 'aborted';
        }
        
        return allTrySucceeded;
    }

    private async commitACID(transaction: Transaction): Promise<boolean> {
        // ACID 트랜잭션 (단일 데이터베이스)
        try {
            // 실제 ACID 트랜잭션 구현 필요
            transaction.status = 'committed';
            return true;
        } catch (error) {
            transaction.status = 'aborted';
            return false;
        }
    }

    private async executeCompensations(transaction: Transaction): Promise<void> {
        const executedSteps = transaction.steps.filter(s => s.status === 'executed');
        
        // 보상 액션 생성
        for (const step of executedSteps) {
            if (step.compensation) {
                const compensation: CompensationAction = {
                    id: `comp_${step.id}`,
                    stepId: step.id,
                    participantId: step.participantId,
                    action: step.compensation.action,
                    parameters: step.compensation.parameters,
                    status: 'pending',
                    execution: {
                        retryCount: 0
                    }
                };
                
                transaction.compensations.push(compensation);
            }
        }
        
        // 보상 실행 순서 결정
        const orderedCompensations = this.orderCompensations(transaction.compensations);
        
        // 보상 실행
        if (this.config.compensation.parallelCompensation) {
            await this.executeCompensationsParallel(orderedCompensations);
        } else {
            await this.executeCompensationsSequential(orderedCompensations);
        }
    }

    private orderCompensations(compensations: CompensationAction[]): CompensationAction[] {
        switch (this.config.compensation.compensationOrder) {
            case 'reverse':
                return compensations.reverse();
            case 'parallel':
                return compensations;
            case 'forward':
            default:
                return compensations;
        }
    }

    private async executeCompensationsSequential(compensations: CompensationAction[]): Promise<void> {
        for (const compensation of compensations) {
            await this.executeCompensation(compensation);
        }
    }

    private async executeCompensationsParallel(compensations: CompensationAction[]): Promise<void> {
        const promises = compensations.map(c => this.executeCompensation(c));
        await Promise.allSettled(promises);
    }

    private async executeCompensation(compensation: CompensationAction): Promise<void> {
        compensation.status = 'executed';
        compensation.execution.startTime = new Date();
        
        try {
            const participant = this.participants.get(compensation.participantId);
            if (!participant) {
                throw new Error(`참여자를 찾을 수 없음: ${compensation.participantId}`);
            }
            
            // 보상 액션 실행
            await this.sendCompensationCommand(participant, compensation);
            
            compensation.execution.endTime = new Date();
            compensation.execution.duration = 
                compensation.execution.endTime.getTime() - compensation.execution.startTime!.getTime();
                
        } catch (error) {
            compensation.status = 'failed';
            compensation.execution.error = error instanceof Error ? error.message : String(error);
            
            // 보상 재시도 로직
            if (compensation.execution.retryCount < this.config.compensation.maxRetries) {
                compensation.execution.retryCount++;
                setTimeout(() => {
                    this.executeCompensation(compensation);
                }, 1000 * compensation.execution.retryCount);
            }
        }
    }

    private async sendCompensationCommand(
        participant: TransactionParticipant, 
        compensation: CompensationAction
    ): Promise<void> {
        // 실제 보상 명령 전송 구현 필요
        await new Promise(resolve => setTimeout(resolve, 50)); // 임시 지연
    }

    private async prepareAllParticipants(transaction: Transaction): Promise<{ success: boolean }[]> {
        const promises = transaction.participants.map(p => this.prepareParticipant(p));
        const results = await Promise.allSettled(promises);
        
        return results.map(result => ({
            success: result.status === 'fulfilled' && result.value
        }));
    }

    private async prepareParticipant(participant: TransactionParticipant): Promise<boolean> {
        try {
            // 실제 prepare 명령 전송
            participant.execution.prepareTime = new Date();
            participant.status = 'prepared';
            return true;
        } catch (error) {
            participant.status = 'aborted';
            participant.execution.error = error instanceof Error ? error.message : String(error);
            return false;
        }
    }

    private async commitAllParticipants(transaction: Transaction): Promise<{ success: boolean }[]> {
        const promises = transaction.participants.map(p => this.commitParticipant(p));
        const results = await Promise.allSettled(promises);
        
        return results.map(result => ({
            success: result.status === 'fulfilled' && result.value
        }));
    }

    private async commitParticipant(participant: TransactionParticipant): Promise<boolean> {
        try {
            // 실제 commit 명령 전송
            participant.execution.commitTime = new Date();
            participant.status = 'committed';
            return true;
        } catch (error) {
            participant.status = 'uncertain';
            participant.execution.error = error instanceof Error ? error.message : String(error);
            return false;
        }
    }

    private async abortAllParticipants(transaction: Transaction): Promise<void> {
        const promises = transaction.participants.map(p => this.abortParticipant(p));
        await Promise.allSettled(promises);
    }

    private async abortParticipant(participant: TransactionParticipant): Promise<void> {
        try {
            // 실제 abort 명령 전송
            participant.execution.abortTime = new Date();
            participant.status = 'aborted';
        } catch (error) {
            participant.execution.error = error instanceof Error ? error.message : String(error);
        }
    }

    private async confirmAllParticipants(transaction: Transaction): Promise<void> {
        // TCC Confirm 단계
        for (const participant of transaction.participants) {
            try {
                participant.status = 'committed';
            } catch (error) {
                participant.execution.error = error instanceof Error ? error.message : String(error);
            }
        }
    }

    private async cancelAllParticipants(transaction: Transaction): Promise<void> {
        // TCC Cancel 단계
        for (const participant of transaction.participants) {
            try {
                participant.status = 'aborted';
            } catch (error) {
                participant.execution.error = error instanceof Error ? error.message : String(error);
            }
        }
    }

    private async handleTransactionTimeout(transactionId: string): Promise<void> {
        const transaction = this.transactions.get(transactionId);
        if (!transaction || transaction.status !== 'active') {
            return;
        }
        
        await this.rollbackTransaction(transactionId, '트랜잭션 타임아웃');
    }

    private updateMetrics(): void {
        const transactions = Array.from(this.transactions.values());
        
        this.metrics.transactions.total = transactions.length;
        this.metrics.transactions.active = this.activeTransactions.size;
        this.metrics.transactions.committed = transactions.filter(t => t.status === 'committed').length;
        this.metrics.transactions.aborted = transactions.filter(t => t.status === 'aborted').length;
        this.metrics.transactions.compensated = transactions.filter(t => t.status === 'compensated').length;
        
        const completedTransactions = transactions.filter(t => t.execution.duration);
        if (completedTransactions.length > 0) {
            this.metrics.transactions.avgDuration = 
                completedTransactions.reduce((sum, t) => sum + (t.execution.duration || 0), 0) / 
                completedTransactions.length;
        }
        
        this.metrics.participants.total = this.participants.size;
        this.metrics.participants.healthy = Array.from(this.participants.values())
            .filter(p => p.status === 'committed' || p.status === 'prepared').length;
        
        const totalTransactions = this.metrics.transactions.committed + this.metrics.transactions.aborted;
        if (totalTransactions > 0) {
            this.metrics.performance.successRate = this.metrics.transactions.committed / totalTransactions;
            this.metrics.performance.compensationRate = this.metrics.transactions.compensated / totalTransactions;
        }
    }
}

/**
 * 트랜잭션 저장소 클래스
 */
export class TransactionStorage {
    private config: TransactionManagerConfig['storage'];

    constructor(config: TransactionManagerConfig['storage']) {
        this.config = config;
    }

    async saveTransaction(transaction: Transaction): Promise<void> {
        // 트랜잭션 저장 구현
        if (this.config.persistLogs) {
            console.log(`트랜잭션 저장: ${transaction.id}`);
        }
    }

    async loadTransaction(transactionId: string): Promise<Transaction | null> {
        // 트랜잭션 로드 구현
        return null;
    }

    async deleteTransaction(transactionId: string): Promise<boolean> {
        // 트랜잭션 삭제 구현
        return false;
    }

    async saveParticipant(participant: TransactionParticipant): Promise<void> {
        // 참여자 저장 구현
    }

    async loadParticipants(transactionId: string): Promise<TransactionParticipant[]> {
        // 참여자 로드 구현
        return [];
    }
}