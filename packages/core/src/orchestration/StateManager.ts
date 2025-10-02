/**
 * StateManager.ts
 * 워크플로우 상태 관리
 * 상태 저장, 복원, 추적 기능
 */

export interface WorkflowState {
    id: string;
    workflowId: string;
    executionId: string;
    version: string;
    timestamp: Date;
    
    /** 실행 상태 */
    status: 'active' | 'suspended' | 'completed' | 'failed' | 'cancelled';
    
    /** 현재 단계 */
    currentStep?: string;
    currentStepIndex?: number;
    
    /** 컨텍스트 데이터 */
    context: {
        input: any;
        output?: any;
        variables: { [key: string]: any };
        correlationId: string;
        userId?: string;
        sessionId?: string;
        priority: number;
    };
    
    /** 단계별 상태 */
    stepStates: { [stepId: string]: StepState };
    
    /** 실행 통계 */
    statistics: {
        startTime: Date;
        endTime?: Date;
        duration?: number;
        stepsExecuted: number;
        stepsSkipped: number;
        stepsFailed: number;
        retriesPerformed: number;
        checkpoints: number;
    };
    
    /** 체크포인트 */
    checkpoint?: {
        stepId: string;
        timestamp: Date;
        data: any;
    };
    
    /** 오류 정보 */
    error?: {
        message: string;
        stepId: string;
        code: string;
        stack?: string;
        retryable: boolean;
        timestamp: Date;
    };
    
    /** 메타데이터 */
    metadata: {
        tags: string[];
        environment: string;
        version: string;
        parentExecutionId?: string;
        childExecutionIds: string[];
    };
}

export interface StepState {
    stepId: string;
    name: string;
    type: string;
    status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped' | 'cancelled' | 'suspended';
    
    /** 실행 정보 */
    startTime?: Date;
    endTime?: Date;
    duration?: number;
    attempt: number;
    retryCount: number;
    
    /** 데이터 */
    input?: any;
    output?: any;
    
    /** 오류 정보 */
    error?: {
        message: string;
        code: string;
        stack?: string;
        timestamp: Date;
        retryable: boolean;
    };
    
    /** 진행률 */
    progress?: {
        current: number;
        total: number;
        percentage: number;
        message?: string;
    };
    
    /** 메타데이터 */
    metadata: {
        componentType?: string;
        componentVersion?: string;
        resourceUsage?: {
            memory: number;
            cpu: number;
            duration: number;
        };
    };
}

export interface StateSnapshot {
    id: string;
    workflowId: string;
    executionId: string;
    timestamp: Date;
    state: WorkflowState;
    reason: 'checkpoint' | 'error' | 'manual' | 'suspend';
    
    /** 스냅샷 메타데이터 */
    metadata: {
        size: number;
        compression: 'none' | 'gzip' | 'brotli';
        encrypted: boolean;
        version: string;
    };
}

export interface StatePersistenceConfig {
    /** 저장 방식 */
    storage: {
        type: 'memory' | 'file' | 'database' | 'redis' | 's3';
        connectionString?: string;
        options?: any;
    };
    
    /** 압축 설정 */
    compression: {
        enabled: boolean;
        algorithm: 'gzip' | 'brotli';
        level: number;
    };
    
    /** 암호화 설정 */
    encryption: {
        enabled: boolean;
        algorithm: 'aes-256-gcm';
        keyRotation: boolean;
        keyRotationInterval: number;
    };
    
    /** 정리 정책 */
    cleanup: {
        maxAge: number; // 일
        maxCount: number;
        autoCleanup: boolean;
        cleanupInterval: number; // 시간
    };
    
    /** 성능 설정 */
    performance: {
        batchSize: number;
        maxMemoryUsage: number; // MB
        asyncOperations: boolean;
        cacheSize: number;
    };
}

export class StateManager {
    private states = new Map<string, WorkflowState>();
    private snapshots = new Map<string, StateSnapshot[]>();
    private storageAdapter: StorageAdapter;
    private cache = new Map<string, WorkflowState>();
    private config: StatePersistenceConfig;

    constructor(config: StatePersistenceConfig) {
        this.config = config;
        this.storageAdapter = this.createStorageAdapter(config.storage);
        this.setupCleanupScheduler();
    }

    /**
     * 상태 생성
     */
    async createState(
        workflowId: string,
        executionId: string,
        initialContext: any
    ): Promise<WorkflowState> {
        const state: WorkflowState = {
            id: `state_${executionId}`,
            workflowId,
            executionId,
            version: '1.0.0',
            timestamp: new Date(),
            status: 'active',
            context: {
                input: initialContext.input || {},
                variables: {},
                correlationId: initialContext.correlationId || executionId,
                userId: initialContext.userId,
                sessionId: initialContext.sessionId,
                priority: initialContext.priority || 0
            },
            stepStates: {},
            statistics: {
                startTime: new Date(),
                stepsExecuted: 0,
                stepsSkipped: 0,
                stepsFailed: 0,
                retriesPerformed: 0,
                checkpoints: 0
            },
            metadata: {
                tags: [],
                environment: process.env.NODE_ENV || 'development',
                version: '1.0.0',
                childExecutionIds: []
            }
        };

        this.states.set(state.id, state);
        await this.persistState(state);
        
        return state;
    }

    /**
     * 상태 업데이트
     */
    async updateState(stateId: string, updates: Partial<WorkflowState>): Promise<WorkflowState> {
        const state = this.states.get(stateId);
        if (!state) {
            throw new Error(`상태를 찾을 수 없음: ${stateId}`);
        }

        // 업데이트 적용
        Object.assign(state, updates);
        state.timestamp = new Date();

        // 캐시 업데이트
        this.cache.set(stateId, { ...state });
        
        // 비동기 저장
        if (this.config.performance.asyncOperations) {
            setImmediate(() => this.persistState(state));
        } else {
            await this.persistState(state);
        }

        return state;
    }

    /**
     * 단계 상태 업데이트
     */
    async updateStepState(
        stateId: string,
        stepId: string,
        stepUpdate: Partial<StepState>
    ): Promise<void> {
        const state = this.states.get(stateId);
        if (!state) {
            throw new Error(`상태를 찾을 수 없음: ${stateId}`);
        }

        if (!state.stepStates[stepId]) {
            state.stepStates[stepId] = {
                stepId,
                name: stepUpdate.name || stepId,
                type: stepUpdate.type || 'unknown',
                status: 'pending',
                attempt: 0,
                retryCount: 0,
                metadata: {}
            };
        }

        // 단계 상태 업데이트
        Object.assign(state.stepStates[stepId], stepUpdate);
        
        // 통계 업데이트
        if (stepUpdate.status === 'completed') {
            state.statistics.stepsExecuted++;
        } else if (stepUpdate.status === 'failed') {
            state.statistics.stepsFailed++;
        } else if (stepUpdate.status === 'skipped') {
            state.statistics.stepsSkipped++;
        }

        state.timestamp = new Date();
        await this.updateState(stateId, {});
    }

    /**
     * 체크포인트 생성
     */
    async createCheckpoint(
        stateId: string,
        stepId: string,
        reason: 'manual' | 'auto' | 'error' = 'auto'
    ): Promise<StateSnapshot> {
        const state = this.states.get(stateId);
        if (!state) {
            throw new Error(`상태를 찾을 수 없음: ${stateId}`);
        }

        const snapshot: StateSnapshot = {
            id: `snapshot_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            workflowId: state.workflowId,
            executionId: state.executionId,
            timestamp: new Date(),
            state: this.deepClone(state),
            reason: reason === 'manual' ? 'manual' : 'checkpoint',
            metadata: {
                size: JSON.stringify(state).length,
                compression: this.config.compression.enabled ? this.config.compression.algorithm : 'none',
                encrypted: this.config.encryption.enabled,
                version: '1.0.0'
            }
        };

        // 체크포인트 정보 업데이트
        state.checkpoint = {
            stepId,
            timestamp: snapshot.timestamp,
            data: snapshot.id
        };
        state.statistics.checkpoints++;

        // 스냅샷 저장
        if (!this.snapshots.has(stateId)) {
            this.snapshots.set(stateId, []);
        }
        this.snapshots.get(stateId)!.push(snapshot);

        await this.persistSnapshot(snapshot);
        await this.updateState(stateId, {});

        return snapshot;
    }

    /**
     * 상태 복원
     */
    async restoreFromCheckpoint(
        stateId: string,
        snapshotId?: string
    ): Promise<WorkflowState> {
        const snapshots = this.snapshots.get(stateId);
        if (!snapshots || snapshots.length === 0) {
            throw new Error(`체크포인트를 찾을 수 없음: ${stateId}`);
        }

        let targetSnapshot: StateSnapshot;
        
        if (snapshotId) {
            targetSnapshot = snapshots.find(s => s.id === snapshotId)!;
            if (!targetSnapshot) {
                throw new Error(`스냅샷을 찾을 수 없음: ${snapshotId}`);
            }
        } else {
            // 가장 최근 스냅샷 사용
            targetSnapshot = snapshots[snapshots.length - 1];
        }

        // 상태 복원
        const restoredState = this.deepClone(targetSnapshot.state);
        restoredState.id = stateId;
        restoredState.timestamp = new Date();
        restoredState.status = 'suspended'; // 복원 후 일시정지 상태

        this.states.set(stateId, restoredState);
        this.cache.set(stateId, restoredState);
        
        await this.persistState(restoredState);
        
        return restoredState;
    }

    /**
     * 상태 조회
     */
    async getState(stateId: string, useCache: boolean = true): Promise<WorkflowState | null> {
        // 캐시 확인
        if (useCache && this.cache.has(stateId)) {
            return this.cache.get(stateId)!;
        }

        // 메모리 확인
        if (this.states.has(stateId)) {
            const state = this.states.get(stateId)!;
            this.cache.set(stateId, state);
            return state;
        }

        // 저장소에서 로드
        const state = await this.loadState(stateId);
        if (state) {
            this.states.set(stateId, state);
            this.cache.set(stateId, state);
        }

        return state;
    }

    /**
     * 상태 목록 조회
     */
    async getStates(filter: {
        workflowId?: string;
        status?: WorkflowState['status'];
        userId?: string;
        limit?: number;
        offset?: number;
    } = {}): Promise<WorkflowState[]> {
        let states = Array.from(this.states.values());

        // 필터 적용
        if (filter.workflowId) {
            states = states.filter(s => s.workflowId === filter.workflowId);
        }
        if (filter.status) {
            states = states.filter(s => s.status === filter.status);
        }
        if (filter.userId) {
            states = states.filter(s => s.context.userId === filter.userId);
        }

        // 정렬 (최신순)
        states.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

        // 페이징
        const offset = filter.offset || 0;
        const limit = filter.limit || 100;
        
        return states.slice(offset, offset + limit);
    }

    /**
     * 스냅샷 목록 조회
     */
    async getSnapshots(stateId: string): Promise<StateSnapshot[]> {
        const snapshots = this.snapshots.get(stateId) || [];
        return snapshots.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    }

    /**
     * 상태 삭제
     */
    async deleteState(stateId: string): Promise<boolean> {
        const deleted = this.states.delete(stateId);
        this.cache.delete(stateId);
        this.snapshots.delete(stateId);
        
        if (deleted) {
            await this.storageAdapter.deleteState(stateId);
        }
        
        return deleted;
    }

    /**
     * 상태 검색
     */
    async searchStates(query: {
        workflowId?: string;
        executionId?: string;
        correlationId?: string;
        userId?: string;
        status?: WorkflowState['status'][];
        stepId?: string;
        timeRange?: {
            start: Date;
            end: Date;
        };
        tags?: string[];
    }): Promise<WorkflowState[]> {
        let results = Array.from(this.states.values());

        // 조건별 필터링
        if (query.workflowId) {
            results = results.filter(s => s.workflowId === query.workflowId);
        }
        if (query.executionId) {
            results = results.filter(s => s.executionId === query.executionId);
        }
        if (query.correlationId) {
            results = results.filter(s => s.context.correlationId === query.correlationId);
        }
        if (query.userId) {
            results = results.filter(s => s.context.userId === query.userId);
        }
        if (query.status && query.status.length > 0) {
            results = results.filter(s => query.status!.includes(s.status));
        }
        if (query.stepId) {
            results = results.filter(s => s.currentStep === query.stepId);
        }
        if (query.timeRange) {
            results = results.filter(s => 
                s.timestamp >= query.timeRange!.start && 
                s.timestamp <= query.timeRange!.end
            );
        }
        if (query.tags && query.tags.length > 0) {
            results = results.filter(s => 
                query.tags!.some(tag => s.metadata.tags.includes(tag))
            );
        }

        return results;
    }

    /**
     * 상태 통계
     */
    getStateStatistics(): {
        totalStates: number;
        statesByStatus: { [status: string]: number };
        statesByWorkflow: { [workflowId: string]: number };
        averageExecutionTime: number;
        memoryUsage: number;
        cacheHitRatio: number;
    } {
        const states = Array.from(this.states.values());
        const statesByStatus: { [status: string]: number } = {};
        const statesByWorkflow: { [workflowId: string]: number } = {};
        let totalExecutionTime = 0;
        let completedStates = 0;

        states.forEach(state => {
            // 상태별 집계
            statesByStatus[state.status] = (statesByStatus[state.status] || 0) + 1;
            
            // 워크플로우별 집계
            statesByWorkflow[state.workflowId] = (statesByWorkflow[state.workflowId] || 0) + 1;
            
            // 실행 시간 집계
            if (state.statistics.duration) {
                totalExecutionTime += state.statistics.duration;
                completedStates++;
            }
        });

        return {
            totalStates: states.length,
            statesByStatus,
            statesByWorkflow,
            averageExecutionTime: completedStates > 0 ? totalExecutionTime / completedStates : 0,
            memoryUsage: JSON.stringify(states).length / (1024 * 1024), // MB
            cacheHitRatio: this.cache.size > 0 ? this.cache.size / states.length : 0
        };
    }

    /**
     * 프라이빗 메소드들
     */

    private createStorageAdapter(config: StatePersistenceConfig['storage']): StorageAdapter {
        switch (config.type) {
            case 'memory':
                return new MemoryStorageAdapter();
            case 'file':
                return new FileStorageAdapter(config.connectionString || './states');
            case 'database':
                return new DatabaseStorageAdapter(config.connectionString!, config.options);
            case 'redis':
                return new RedisStorageAdapter(config.connectionString!, config.options);
            case 's3':
                return new S3StorageAdapter(config.options);
            default:
                throw new Error(`지원하지 않는 저장소 타입: ${config.type}`);
        }
    }

    private async persistState(state: WorkflowState): Promise<void> {
        try {
            let data = JSON.stringify(state);

            // 압축
            if (this.config.compression.enabled) {
                data = await this.compress(data);
            }

            // 암호화
            if (this.config.encryption.enabled) {
                data = await this.encrypt(data);
            }

            await this.storageAdapter.saveState(state.id, data);
        } catch (error) {
            console.error('상태 저장 실패:', error);
        }
    }

    private async loadState(stateId: string): Promise<WorkflowState | null> {
        try {
            let data = await this.storageAdapter.loadState(stateId);
            if (!data) return null;

            // 복호화
            if (this.config.encryption.enabled) {
                data = await this.decrypt(data);
            }

            // 압축 해제
            if (this.config.compression.enabled) {
                data = await this.decompress(data);
            }

            return JSON.parse(data);
        } catch (error) {
            console.error('상태 로드 실패:', error);
            return null;
        }
    }

    private async persistSnapshot(snapshot: StateSnapshot): Promise<void> {
        // 스냅샷 저장 로직 (실제 구현 필요)
    }

    private setupCleanupScheduler(): void {
        if (this.config.cleanup.autoCleanup) {
            setInterval(() => {
                this.performCleanup();
            }, this.config.cleanup.cleanupInterval * 60 * 60 * 1000);
        }
    }

    private async performCleanup(): Promise<void> {
        const now = new Date();
        const maxAge = this.config.cleanup.maxAge * 24 * 60 * 60 * 1000; // 밀리초로 변환
        const maxCount = this.config.cleanup.maxCount;

        // 오래된 상태 정리
        const statesToDelete: string[] = [];
        for (const [stateId, state] of this.states.entries()) {
            if (now.getTime() - state.timestamp.getTime() > maxAge) {
                statesToDelete.push(stateId);
            }
        }

        // 개수 초과 상태 정리
        const sortedStates = Array.from(this.states.entries())
            .sort(([,a], [,b]) => b.timestamp.getTime() - a.timestamp.getTime());
        
        if (sortedStates.length > maxCount) {
            const excessStates = sortedStates.slice(maxCount);
            for (const [stateId] of excessStates) {
                if (!statesToDelete.includes(stateId)) {
                    statesToDelete.push(stateId);
                }
            }
        }

        // 삭제 실행
        for (const stateId of statesToDelete) {
            await this.deleteState(stateId);
        }

        console.log(`정리 완료: ${statesToDelete.length}개 상태 삭제`);
    }

    private deepClone<T>(obj: T): T {
        return JSON.parse(JSON.stringify(obj));
    }

    private async compress(data: string): Promise<string> {
        // 압축 구현 (실제로는 zlib 사용)
        return data;
    }

    private async decompress(data: string): Promise<string> {
        // 압축 해제 구현
        return data;
    }

    private async encrypt(data: string): Promise<string> {
        // 암호화 구현 (실제로는 crypto 모듈 사용)
        return data;
    }

    private async decrypt(data: string): Promise<string> {
        // 복호화 구현
        return data;
    }
}

/**
 * 저장소 어댑터 인터페이스
 */
export interface StorageAdapter {
    saveState(stateId: string, data: string): Promise<void>;
    loadState(stateId: string): Promise<string | null>;
    deleteState(stateId: string): Promise<boolean>;
    listStates(): Promise<string[]>;
}

/**
 * 메모리 저장소 어댑터
 */
export class MemoryStorageAdapter implements StorageAdapter {
    private storage = new Map<string, string>();

    async saveState(stateId: string, data: string): Promise<void> {
        this.storage.set(stateId, data);
    }

    async loadState(stateId: string): Promise<string | null> {
        return this.storage.get(stateId) || null;
    }

    async deleteState(stateId: string): Promise<boolean> {
        return this.storage.delete(stateId);
    }

    async listStates(): Promise<string[]> {
        return Array.from(this.storage.keys());
    }
}

/**
 * 파일 저장소 어댑터
 */
export class FileStorageAdapter implements StorageAdapter {
    private basePath: string;

    constructor(basePath: string) {
        this.basePath = basePath;
    }

    async saveState(stateId: string, data: string): Promise<void> {
        // 파일 저장 구현 (실제로는 fs 모듈 사용)
    }

    async loadState(stateId: string): Promise<string | null> {
        // 파일 로드 구현
        return null;
    }

    async deleteState(stateId: string): Promise<boolean> {
        // 파일 삭제 구현
        return false;
    }

    async listStates(): Promise<string[]> {
        // 파일 목록 구현
        return [];
    }
}

/**
 * 데이터베이스 저장소 어댑터
 */
export class DatabaseStorageAdapter implements StorageAdapter {
    private connectionString: string;
    private options: any;

    constructor(connectionString: string, options?: any) {
        this.connectionString = connectionString;
        this.options = options;
    }

    async saveState(stateId: string, data: string): Promise<void> {
        // DB 저장 구현
    }

    async loadState(stateId: string): Promise<string | null> {
        // DB 로드 구현
        return null;
    }

    async deleteState(stateId: string): Promise<boolean> {
        // DB 삭제 구현
        return false;
    }

    async listStates(): Promise<string[]> {
        // DB 목록 구현
        return [];
    }
}

/**
 * Redis 저장소 어댑터
 */
export class RedisStorageAdapter implements StorageAdapter {
    private connectionString: string;
    private options: any;

    constructor(connectionString: string, options?: any) {
        this.connectionString = connectionString;
        this.options = options;
    }

    async saveState(stateId: string, data: string): Promise<void> {
        // Redis 저장 구현
    }

    async loadState(stateId: string): Promise<string | null> {
        // Redis 로드 구현
        return null;
    }

    async deleteState(stateId: string): Promise<boolean> {
        // Redis 삭제 구현
        return false;
    }

    async listStates(): Promise<string[]> {
        // Redis 목록 구현
        return [];
    }
}

/**
 * S3 저장소 어댑터
 */
export class S3StorageAdapter implements StorageAdapter {
    private options: any;

    constructor(options: any) {
        this.options = options;
    }

    async saveState(stateId: string, data: string): Promise<void> {
        // S3 저장 구현
    }

    async loadState(stateId: string): Promise<string | null> {
        // S3 로드 구현
        return null;
    }

    async deleteState(stateId: string): Promise<boolean> {
        // S3 삭제 구현
        return false;
    }

    async listStates(): Promise<string[]> {
        // S3 목록 구현
        return [];
    }
}