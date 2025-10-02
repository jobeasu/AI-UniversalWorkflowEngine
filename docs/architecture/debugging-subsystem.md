# Universal Workflow Engine - 디버깅 서브시스템 설계

## 1. 개요

### 1.1 목적
디버깅 서브시스템은 워크플로우 실행 중 실시간으로 상태를 검사하고, 문제를 진단하며, 실행 흐름을 제어할 수 있는 강력한 도구를 제공합니다.

### 1.2 핵심 기능
- **다층 브레이크포인트**: 조건부, 성능 기반, 예외 브레이크포인트
- **실시간 상태 검사**: 변수, 메모리, 성능 메트릭 조회
- **핫 스와핑**: 실행 중 컴포넌트 교체
- **시간 여행 디버깅**: 실행 이력 기록 및 재생
- **원격 디버깅**: 다양한 환경에서 실행 중인 워크플로우 디버깅

## 2. 디버깅 아키텍처

### 2.1 전체 구조

```mermaid
graph TB
    subgraph Debug Client
        IDE[IDE/DevTools]
        CLI[CLI Debugger]
        WEB[Web Debug UI]
    end
    
    subgraph Debug Server
        DAP[Debug Adapter Protocol]
        DSM[Debug Session Manager]
        BC[Breakpoint Controller]
        SI[State Inspector]
        TC[Time Travel Controller]
    end
    
    subgraph Workflow Engine
        EXE[Workflow Executor]
        DBG[Debug Hook Manager]
        EVT[Event Emitter]
        ST[State Tracker]
    end
    
    IDE --> DAP
    CLI --> DAP
    WEB --> DAP
    
    DAP --> DSM
    DSM --> BC
    DSM --> SI
    DSM --> TC
    
    BC --> DBG
    SI --> ST
    TC --> ST
    DBG --> EXE
    EXE --> EVT
```

### 2.2 Debug Adapter Protocol (DAP) 구현

```typescript
/**
 * DAP 서버 구현
 */
export class DebugAdapterServer {
    private sessions: Map<string, DebugSession>;
    private protocol: DAPProtocol;
    
    constructor() {
        this.sessions = new Map();
        this.protocol = new DAPProtocol();
        this.setupHandlers();
    }
    
    private setupHandlers(): void {
        // 초기화
        this.protocol.on('initialize', this.handleInitialize.bind(this));
        
        // 브레이크포인트
        this.protocol.on('setBreakpoints', this.handleSetBreakpoints.bind(this));
        this.protocol.on('setExceptionBreakpoints', this.handleSetExceptionBreakpoints.bind(this));
        this.protocol.on('setFunctionBreakpoints', this.handleSetFunctionBreakpoints.bind(this));
        
        // 실행 제어
        this.protocol.on('continue', this.handleContinue.bind(this));
        this.protocol.on('next', this.handleNext.bind(this));
        this.protocol.on('stepIn', this.handleStepIn.bind(this));
        this.protocol.on('stepOut', this.handleStepOut.bind(this));
        this.protocol.on('pause', this.handlePause.bind(this));
        
        // 상태 검사
        this.protocol.on('stackTrace', this.handleStackTrace.bind(this));
        this.protocol.on('scopes', this.handleScopes.bind(this));
        this.protocol.on('variables', this.handleVariables.bind(this));
        this.protocol.on('evaluate', this.handleEvaluate.bind(this));
    }
    
    private async handleInitialize(
        request: DebugProtocol.InitializeRequest
    ): Promise<DebugProtocol.InitializeResponse> {
        return {
            supportsConfigurationDoneRequest: true,
            supportsFunctionBreakpoints: true,
            supportsConditionalBreakpoints: true,
            supportsHitConditionalBreakpoints: true,
            supportsLogPoints: true,
            supportsSetVariable: true,
            supportsRestartFrame: true,
            supportsStepBack: true,
            supportsDataBreakpoints: true,
            supportsLoadedSourcesRequest: true,
            supportsBreakpointLocationsRequest: true,
            supportsValueFormattingOptions: true,
            supportsExceptionOptions: true,
            supportsDelayedStackTraceLoading: true
        };
    }
}
```

## 3. 브레이크포인트 시스템

### 3.1 브레이크포인트 타입

```typescript
/**
 * 브레이크포인트 기본 인터페이스
 */
export interface IBreakpoint {
    id: string;
    enabled: boolean;
    verified: boolean;
    location: BreakpointLocation;
    
    /**
     * 브레이크포인트 조건 평가
     */
    evaluate(context: DebugContext): boolean;
    
    /**
     * 브레이크포인트 히트 시 동작
     */
    onHit(context: DebugContext): void;
}

/**
 * 조건부 브레이크포인트
 */
export class ConditionalBreakpoint implements IBreakpoint {
    constructor(
        public id: string,
        public location: BreakpointLocation,
        private condition: string,
        private hitCondition?: string
    ) {}
    
    evaluate(context: DebugContext): boolean {
        if (!this.enabled) return false;
        
        // 조건식 평가
        if (this.condition) {
            const result = context.evaluateExpression(this.condition);
            if (!result) return false;
        }
        
        // 히트 조건 평가
        if (this.hitCondition) {
            return this.evaluateHitCondition(context);
        }
        
        return true;
    }
    
    private evaluateHitCondition(context: DebugContext): boolean {
        const hitCount = context.getHitCount(this.id);
        const condition = this.hitCondition;
        
        // 히트 조건 파싱 (예: ">10", "=5", "%2")
        if (condition.startsWith('>')) {
            return hitCount > parseInt(condition.slice(1));
        } else if (condition.startsWith('=')) {
            return hitCount === parseInt(condition.slice(1));
        } else if (condition.startsWith('%')) {
            return hitCount % parseInt(condition.slice(1)) === 0;
        }
        
        return false;
    }
}

/**
 * 성능 브레이크포인트
 */
export class PerformanceBreakpoint implements IBreakpoint {
    constructor(
        public id: string,
        public location: BreakpointLocation,
        private threshold: PerformanceThreshold
    ) {}
    
    evaluate(context: DebugContext): boolean {
        if (!this.enabled) return false;
        
        const metrics = context.getPerformanceMetrics();
        
        // 실행 시간 체크
        if (this.threshold.executionTime && 
            metrics.executionTime > this.threshold.executionTime) {
            return true;
        }
        
        // 메모리 사용량 체크
        if (this.threshold.memoryUsage && 
            metrics.memoryDelta > this.threshold.memoryUsage) {
            return true;
        }
        
        // CPU 사용률 체크
        if (this.threshold.cpuUsage && 
            metrics.cpuUsage > this.threshold.cpuUsage) {
            return true;
        }
        
        return false;
    }
}

/**
 * 데이터 브레이크포인트 (변수 변경 감지)
 */
export class DataBreakpoint implements IBreakpoint {
    constructor(
        public id: string,
        private variablePath: string,
        private accessType: 'read' | 'write' | 'readWrite'
    ) {}
    
    evaluate(context: DebugContext): boolean {
        if (!this.enabled) return false;
        
        const watchResult = context.getWatchResult(this.variablePath);
        
        switch (this.accessType) {
            case 'read':
                return watchResult.wasRead;
            case 'write':
                return watchResult.wasWritten;
            case 'readWrite':
                return watchResult.wasRead || watchResult.wasWritten;
        }
    }
}

/**
 * 로그포인트
 */
export class LogPoint implements IBreakpoint {
    constructor(
        public id: string,
        public location: BreakpointLocation,
        private logMessage: string,
        private logLevel: LogLevel = LogLevel.INFO
    ) {}
    
    evaluate(context: DebugContext): boolean {
        return this.enabled;
    }
    
    onHit(context: DebugContext): void {
        // 로그 메시지에서 표현식 치환
        const message = this.interpolateExpressions(this.logMessage, context);
        
        context.logger.log(this.logLevel, message, {
            location: this.location,
            timestamp: Date.now(),
            workflowInstance: context.workflowInstanceId
        });
    }
    
    private interpolateExpressions(message: string, context: DebugContext): string {
        return message.replace(/\{([^}]+)\}/g, (match, expression) => {
            try {
                const result = context.evaluateExpression(expression);
                return JSON.stringify(result);
            } catch (error) {
                return `<Error: ${error.message}>`;
            }
        });
    }
}
```

### 3.2 브레이크포인트 관리자

```typescript
/**
 * 브레이크포인트 관리자
 */
export class BreakpointManager {
    private breakpoints: Map<string, IBreakpoint>;
    private locationIndex: Map<string, Set<string>>;
    private hitCounts: Map<string, number>;
    
    constructor() {
        this.breakpoints = new Map();
        this.locationIndex = new Map();
        this.hitCounts = new Map();
    }
    
    /**
     * 브레이크포인트 설정
     */
    setBreakpoint(breakpoint: IBreakpoint): void {
        this.breakpoints.set(breakpoint.id, breakpoint);
        
        // 위치 인덱스 업데이트
        const locationKey = this.getLocationKey(breakpoint.location);
        if (!this.locationIndex.has(locationKey)) {
            this.locationIndex.set(locationKey, new Set());
        }
        this.locationIndex.get(locationKey)!.add(breakpoint.id);
    }
    
    /**
     * 브레이크포인트 제거
     */
    removeBreakpoint(id: string): void {
        const breakpoint = this.breakpoints.get(id);
        if (!breakpoint) return;
        
        this.breakpoints.delete(id);
        
        // 위치 인덱스에서 제거
        const locationKey = this.getLocationKey(breakpoint.location);
        this.locationIndex.get(locationKey)?.delete(id);
    }
    
    /**
     * 특정 위치의 브레이크포인트 확인
     */
    checkBreakpoints(location: BreakpointLocation, context: DebugContext): IBreakpoint[] {
        const locationKey = this.getLocationKey(location);
        const breakpointIds = this.locationIndex.get(locationKey);
        
        if (!breakpointIds) return [];
        
        const hitBreakpoints: IBreakpoint[] = [];
        
        for (const id of breakpointIds) {
            const breakpoint = this.breakpoints.get(id);
            if (!breakpoint) continue;
            
            // 히트 카운트 증가
            this.incrementHitCount(id);
            context.setHitCount(id, this.hitCounts.get(id) || 0);
            
            // 조건 평가
            if (breakpoint.evaluate(context)) {
                hitBreakpoints.push(breakpoint);
            }
        }
        
        return hitBreakpoints;
    }
    
    private getLocationKey(location: BreakpointLocation): string {
        if (location.type === 'activity') {
            return `activity:${location.activityId}`;
        } else if (location.type === 'component') {
            return `component:${location.componentId}:${location.line || 0}`;
        } else if (location.type === 'flow') {
            return `flow:${location.flowId}`;
        }
        return `unknown:${location}`;
    }
    
    private incrementHitCount(breakpointId: string): void {
        this.hitCounts.set(breakpointId, (this.hitCounts.get(breakpointId) || 0) + 1);
    }
}
```

## 4. 상태 검사 시스템

### 4.1 상태 검사기

```typescript
/**
 * 상태 검사 인터페이스
 */
export interface IStateInspector {
    /**
     * 스택 추적
     */
    getStackTrace(): StackFrame[];
    
    /**
     * 변수 스코프
     */
    getScopes(frameId: string): Scope[];
    
    /**
     * 변수 값 조회
     */
    getVariable(reference: string): Variable;
    
    /**
     * 표현식 평가
     */
    evaluateExpression(expression: string, frameId?: string): any;
    
    /**
     * 변수 값 설정
     */
    setVariable(reference: string, value: any): void;
}

/**
 * 상태 검사기 구현
 */
export class StateInspector implements IStateInspector {
    private executionContext: ExecutionContext;
    private variableStore: VariableStore;
    private evaluator: ExpressionEvaluator;
    
    constructor(context: ExecutionContext) {
        this.executionContext = context;
        this.variableStore = new VariableStore();
        this.evaluator = new ExpressionEvaluator(context);
    }
    
    getStackTrace(): StackFrame[] {
        const frames: StackFrame[] = [];
        const callStack = this.executionContext.getCallStack();
        
        callStack.forEach((frame, index) => {
            frames.push({
                id: index,
                name: frame.name,
                source: {
                    path: frame.source,
                    presentationHint: 'normal'
                },
                line: frame.line,
                column: frame.column,
                moduleId: frame.moduleId,
                presentationHint: this.getPresentationHint(frame)
            });
        });
        
        return frames;
    }
    
    getScopes(frameId: string): Scope[] {
        const frame = this.executionContext.getFrame(frameId);
        if (!frame) return [];
        
        const scopes: Scope[] = [];
        
        // 로컬 스코프
        if (frame.locals) {
            scopes.push({
                name: 'Local',
                presentationHint: 'locals',
                variablesReference: this.variableStore.createReference(frame.locals),
                expensive: false
            });
        }
        
        // 클로저 스코프
        if (frame.closure) {
            scopes.push({
                name: 'Closure',
                presentationHint: 'closure',
                variablesReference: this.variableStore.createReference(frame.closure),
                expensive: false
            });
        }
        
        // 글로벌 스코프
        scopes.push({
            name: 'Global',
            presentationHint: 'globals',
            variablesReference: this.variableStore.createReference(
                this.executionContext.getGlobals()
            ),
            expensive: true
        });
        
        return scopes;
    }
    
    getVariable(reference: string): Variable {
        const data = this.variableStore.get(reference);
        if (!data) {
            throw new Error(`Invalid variable reference: ${reference}`);
        }
        
        return this.createVariable(data.name, data.value);
    }
    
    private createVariable(name: string, value: any): Variable {
        const type = this.getValueType(value);
        const formatted = this.formatValue(value, type);
        
        const variable: Variable = {
            name,
            value: formatted,
            type,
            presentationHint: this.getValuePresentationHint(value),
            evaluateName: name
        };
        
        // 복합 타입인 경우 참조 생성
        if (type === 'object' || type === 'array') {
            variable.variablesReference = this.variableStore.createReference(value);
            variable.namedVariables = type === 'object' ? 
                Object.keys(value).length : undefined;
            variable.indexedVariables = type === 'array' ? 
                value.length : undefined;
        }
        
        return variable;
    }
    
    evaluateExpression(expression: string, frameId?: string): any {
        const frame = frameId ? 
            this.executionContext.getFrame(frameId) : 
            this.executionContext.getCurrentFrame();
            
        return this.evaluator.evaluate(expression, {
            locals: frame?.locals || {},
            globals: this.executionContext.getGlobals(),
            context: this.executionContext
        });
    }
    
    setVariable(reference: string, value: any): void {
        const data = this.variableStore.get(reference);
        if (!data) {
            throw new Error(`Invalid variable reference: ${reference}`);
        }
        
        // 원본 객체에 값 설정
        if (data.parent && data.key !== undefined) {
            data.parent[data.key] = value;
        }
        
        // 변경 이벤트 발생
        this.executionContext.emit('variableChanged', {
            name: data.name,
            oldValue: data.value,
            newValue: value
        });
    }
}

/**
 * 변수 저장소
 */
export class VariableStore {
    private references: Map<number, VariableData>;
    private nextReference = 1000;
    
    createReference(value: any, name?: string, parent?: any, key?: string | number): number {
        const reference = this.nextReference++;
        
        this.references.set(reference, {
            value,
            name: name || '<anonymous>',
            parent,
            key
        });
        
        return reference;
    }
    
    get(reference: string | number): VariableData | undefined {
        const ref = typeof reference === 'string' ? parseInt(reference) : reference;
        return this.references.get(ref);
    }
    
    clear(): void {
        this.references.clear();
    }
}
```

## 5. 핫 스와핑 시스템

### 5.1 핫 스왑 관리자

```typescript
/**
 * 핫 스왑 관리자
 */
export class HotSwapManager {
    private componentLoader: IComponentLoader;
    private stateManager: IStateManager;
    private validator: HotSwapValidator;
    
    /**
     * 컴포넌트 핫 스왑
     */
    async swapComponent(
        componentId: string,
        newImplementation: IComponent,
        options?: HotSwapOptions
    ): Promise<HotSwapResult> {
        try {
            // 1. 현재 실행 중인 인스턴스 찾기
            const activeInstances = await this.findActiveInstances(componentId);
            
            // 2. 호환성 검증
            const validation = await this.validator.validate(
                componentId,
                newImplementation,
                activeInstances
            );
            
            if (!validation.compatible) {
                return {
                    success: false,
                    error: validation.error,
                    incompatibilities: validation.incompatibilities
                };
            }
            
            // 3. 상태 스냅샷 생성
            const snapshots = await this.createStateSnapshots(activeInstances);
            
            // 4. 새 구현으로 교체
            await this.performSwap(componentId, newImplementation);
            
            // 5. 상태 복원
            await this.restoreStates(newImplementation, snapshots);
            
            // 6. 검증
            if (options?.verify) {
                await this.verifySwap(componentId, activeInstances);
            }
            
            return {
                success: true,
                swappedInstances: activeInstances.length,
                timestamp: Date.now()
            };
            
        } catch (error) {
            // 롤백
            await this.rollback(componentId);
            
            return {
                success: false,
                error: error.message,
                rollbackPerformed: true
            };
        }
    }
    
    private async createStateSnapshots(
        instances: ComponentInstance[]
    ): Promise<StateSnapshot[]> {
        return Promise.all(
            instances.map(async instance => ({
                instanceId: instance.id,
                state: await this.stateManager.captureState(instance),
                context: instance.getExecutionContext(),
                timestamp: Date.now()
            }))
        );
    }
    
    private async performSwap(
        componentId: string,
        newImplementation: IComponent
    ): Promise<void> {
        // 컴포넌트 레지스트리 업데이트
        await this.componentLoader.replace(componentId, newImplementation);
        
        // 실행 중인 인스턴스의 구현 교체
        const instances = await this.findActiveInstances(componentId);
        
        for (const instance of instances) {
            // 실행 일시 정지
            await instance.pause();
            
            // 구현 교체
            instance.setImplementation(newImplementation);
            
            // 필요시 재초기화
            if (newImplementation.initialize) {
                await newImplementation.initialize(instance.getInitContext());
            }
        }
    }
}

/**
 * 핫 스왑 검증기
 */
export class HotSwapValidator {
    async validate(
        componentId: string,
        newImplementation: IComponent,
        activeInstances: ComponentInstance[]
    ): Promise<ValidationResult> {
        const incompatibilities: string[] = [];
        
        // 1. 인터페이스 호환성 검사
        const oldComponent = await this.getOldComponent(componentId);
        
        // 입력 포트 검사
        for (const oldInput of oldComponent.inputs) {
            const newInput = newImplementation.inputs.find(
                i => i.name === oldInput.name
            );
            
            if (!newInput) {
                incompatibilities.push(
                    `Missing input port: ${oldInput.name}`
                );
            } else if (!this.isCompatibleSchema(oldInput.schema, newInput.schema)) {
                incompatibilities.push(
                    `Incompatible input schema: ${oldInput.name}`
                );
            }
        }
        
        // 출력 포트 검사
        for (const oldOutput of oldComponent.outputs) {
            const newOutput = newImplementation.outputs.find(
                o => o.name === oldOutput.name
            );
            
            if (!newOutput) {
                incompatibilities.push(
                    `Missing output port: ${oldOutput.name}`
                );
            }
        }
        
        // 2. 상태 호환성 검사
        if (activeInstances.length > 0) {
            const sampleState = await this.getSampleState(activeInstances[0]);
            const stateCompatible = await this.checkStateCompatibility(
                sampleState,
                newImplementation
            );
            
            if (!stateCompatible) {
                incompatibilities.push('State structure incompatible');
            }
        }
        
        return {
            compatible: incompatibilities.length === 0,
            incompatibilities,
            error: incompatibilities.length > 0 ? 
                `Found ${incompatibilities.length} incompatibilities` : 
                undefined
        };
    }
}
```

## 6. 시간 여행 디버깅

### 6.1 실행 기록 시스템

```typescript
/**
 * 실행 기록 관리자
 */
export class ExecutionRecorder {
    private recordings: Map<string, ExecutionRecording>;
    private storage: IRecordingStorage;
    private config: RecorderConfig;
    
    /**
     * 기록 시작
     */
    startRecording(
        workflowInstanceId: string,
        options?: RecordingOptions
    ): void {
        const recording = new ExecutionRecording(workflowInstanceId, {
            maxEvents: options?.maxEvents || 10000,
            maxDuration: options?.maxDuration || 3600000, // 1시간
            includeState: options?.includeState ?? true,
            includePerformance: options?.includePerformance ?? true
        });
        
        this.recordings.set(workflowInstanceId, recording);
        
        // 이벤트 리스너 등록
        this.attachListeners(workflowInstanceId, recording);
    }
    
    /**
     * 이벤트 기록
     */
    recordEvent(
        workflowInstanceId: string,
        event: ExecutionEvent
    ): void {
        const recording = this.recordings.get(workflowInstanceId);
        if (!recording) return;
        
        recording.addEvent({
            ...event,
            timestamp: Date.now(),
            sequence: recording.getNextSequence()
        });
        
        // 스토리지에 주기적 저장
        if (recording.shouldFlush()) {
            this.flushToStorage(recording);
        }
    }
    
    /**
     * 재생 (시간 여행)
     */
    async replay(
        recordingId: string,
        targetTime?: number,
        options?: ReplayOptions
    ): Promise<ReplaySession> {
        const recording = await this.loadRecording(recordingId);
        const session = new ReplaySession(recording, options);
        
        if (targetTime) {
            await session.seekTo(targetTime);
        }
        
        return session;
    }
}

/**
 * 실행 기록
 */
export class ExecutionRecording {
    private events: ExecutionEvent[] = [];
    private stateSnapshots: Map<number, StateSnapshot> = new Map();
    private performanceMetrics: PerformanceTimeline;
    
    constructor(
        public readonly workflowInstanceId: string,
        private options: RecordingOptions
    ) {
        this.performanceMetrics = new PerformanceTimeline();
    }
    
    addEvent(event: ExecutionEvent): void {
        this.events.push(event);
        
        // 상태 스냅샷 저장
        if (this.options.includeState && this.shouldTakeSnapshot(event)) {
            this.takeStateSnapshot(event);
        }
        
        // 성능 메트릭 기록
        if (this.options.includePerformance) {
            this.recordPerformance(event);
        }
        
        // 크기 제한 확인
        this.enforceLimit();
    }
    
    private shouldTakeSnapshot(event: ExecutionEvent): boolean {
        // 중요한 이벤트에서만 스냅샷 생성
        return event.type === 'activity-completed' ||
               event.type === 'gateway-decision' ||
               event.type === 'error-occurred' ||
               event.type === 'breakpoint-hit';
    }
    
    private enforceLimit(): void {
        // 이벤트 수 제한
        if (this.events.length > this.options.maxEvents) {
            const toRemove = this.events.length - this.options.maxEvents;
            this.events.splice(0, toRemove);
        }
        
        // 시간 제한
        const now = Date.now();
        const cutoff = now - this.options.maxDuration;
        
        this.events = this.events.filter(e => e.timestamp > cutoff);
    }
}

/**
 * 재생 세션
 */
export class ReplaySession {
    private currentIndex = 0;
    private playbackSpeed = 1.0;
    private isPlaying = false;
    private emitter: EventEmitter;
    
    constructor(
        private recording: ExecutionRecording,
        private options?: ReplayOptions
    ) {
        this.emitter = new EventEmitter();
    }
    
    /**
     * 특정 시점으로 이동
     */
    async seekTo(timestamp: number): Promise<void> {
        // 가장 가까운 스냅샷 찾기
        const snapshot = this.findNearestSnapshot(timestamp);
        
        if (snapshot) {
            // 스냅샷에서 상태 복원
            await this.restoreFromSnapshot(snapshot);
            
            // 스냅샷 이후 이벤트 재생
            await this.replayEventsFrom(snapshot.timestamp, timestamp);
        } else {
            // 처음부터 재생
            await this.replayEventsFrom(0, timestamp);
        }
        
        this.emitter.emit('seeked', { timestamp });
    }
    
    /**
     * 재생 시작
     */
    async play(): Promise<void> {
        this.isPlaying = true;
        
        while (this.isPlaying && this.currentIndex < this.recording.events.length) {
            const event = this.recording.events[this.currentIndex];
            
            // 이벤트 재생
            await this.replayEvent(event);
            
            // 다음 이벤트까지 대기
            if (this.currentIndex + 1 < this.recording.events.length) {
                const nextEvent = this.recording.events[this.currentIndex + 1];
                const delay = (nextEvent.timestamp - event.timestamp) / this.playbackSpeed;
                
                await this.sleep(delay);
            }
            
            this.currentIndex++;
        }
        
        this.isPlaying = false;
        this.emitter.emit('playbackComplete');
    }
    
    /**
     * 한 단계 앞으로
     */
    async stepForward(): Promise<void> {
        if (this.currentIndex < this.recording.events.length) {
            const event = this.recording.events[this.currentIndex++];
            await this.replayEvent(event);
        }
    }
    
    /**
     * 한 단계 뒤로
     */
    async stepBackward(): Promise<void> {
        if (this.currentIndex > 0) {
            // 이전 스냅샷으로 되돌아가고 다시 재생
            const targetTime = this.recording.events[this.currentIndex - 1].timestamp;
            await this.seekTo(targetTime);
        }
    }
    
    private async replayEvent(event: ExecutionEvent): Promise<void> {
        // 이벤트 타입에 따라 적절한 액션 수행
        switch (event.type) {
            case 'activity-started':
                await this.replayActivityStart(event);
                break;
            case 'activity-completed':
                await this.replayActivityComplete(event);
                break;
            case 'variable-changed':
                await this.replayVariableChange(event);
                break;
            // ... 기타 이벤트 타입
        }
        
        this.emitter.emit('eventReplayed', event);
    }
}
```

## 7. 원격 디버깅

### 7.1 원격 디버깅 서버

```typescript
/**
 * 원격 디버깅 서버
 */
export class RemoteDebugServer {
    private server: WebSocketServer;
    private sessions: Map<string, RemoteDebugSession>;
    private authentication: IAuthenticationProvider;
    
    constructor(config: RemoteDebugConfig) {
        this.server = new WebSocketServer({
            port: config.port,
            host: config.host
        });
        
        this.sessions = new Map();
        this.authentication = config.authentication;
        
        this.setupServer();
    }
    
    private setupServer(): void {
        this.server.on('connection', async (socket, request) => {
            try {
                // 인증
                const token = this.extractToken(request);
                const user = await this.authentication.verify(token);
                
                if (!user) {
                    socket.close(1008, 'Unauthorized');
                    return;
                }
                
                // 세션 생성
                const session = new RemoteDebugSession(socket, user);
                this.sessions.set(session.id, session);
                
                // 메시지 핸들러 설정
                this.setupSessionHandlers(session);
                
            } catch (error) {
                socket.close(1011, 'Server error');
            }
        });
    }
    
    private setupSessionHandlers(session: RemoteDebugSession): void {
        session.on('attach', async (params) => {
            const debugTarget = await this.findDebugTarget(params.targetId);
            if (!debugTarget) {
                session.sendError('Target not found');
                return;
            }
            
            await session.attach(debugTarget);
        });
        
        session.on('setBreakpoint', async (params) => {
            await session.debugAdapter.setBreakpoint(params);
        });
        
        session.on('continue', async () => {
            await session.debugAdapter.continue();
        });
        
        // ... 기타 디버그 명령
    }
}

/**
 * 원격 디버깅 클라이언트
 */
export class RemoteDebugClient {
    private socket: WebSocket;
    private pendingRequests: Map<string, PendingRequest>;
    private eventHandlers: Map<string, Function[]>;
    
    async connect(url: string, token: string): Promise<void> {
        return new Promise((resolve, reject) => {
            this.socket = new WebSocket(url, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            
            this.socket.on('open', () => {
                this.setupMessageHandler();
                resolve();
            });
            
            this.socket.on('error', reject);
        });
    }
    
    async attachToWorkflow(workflowInstanceId: string): Promise<void> {
        return this.sendRequest('attach', {
            targetId: workflowInstanceId
        });
    }
    
    async setBreakpoint(location: BreakpointLocation): Promise<Breakpoint> {
        return this.sendRequest('setBreakpoint', {
            location
        });
    }
    
    private sendRequest(method: string, params?: any): Promise<any> {
        const id = this.generateRequestId();
        
        return new Promise((resolve, reject) => {
            this.pendingRequests.set(id, { resolve, reject });
            
            this.socket.send(JSON.stringify({
                id,
                method,
                params
            }));
            
            // 타임아웃 설정
            setTimeout(() => {
                if (this.pendingRequests.has(id)) {
                    this.pendingRequests.delete(id);
                    reject(new Error('Request timeout'));
                }
            }, 30000);
        });
    }
}
```

## 8. 디버깅 UI 통합

### 8.1 디버깅 UI 컴포넌트

```typescript
/**
 * 디버깅 UI 인터페이스
 */
export interface IDebugUI {
    /**
     * 브레이크포인트 표시
     */
    showBreakpoints(breakpoints: Breakpoint[]): void;
    
    /**
     * 현재 실행 위치 표시
     */
    highlightCurrentPosition(location: ExecutionLocation): void;
    
    /**
     * 변수 뷰 업데이트
     */
    updateVariables(variables: Variable[]): void;
    
    /**
     * 콜스택 표시
     */
    showCallStack(frames: StackFrame[]): void;
    
    /**
     * 디버그 콘솔
     */
    console: IDebugConsole;
}

/**
 * 웹 기반 디버깅 UI
 */
export class WebDebugUI implements IDebugUI {
    private container: HTMLElement;
    private components: {
        breakpointView: BreakpointView;
        variableView: VariableView;
        callStackView: CallStackView;
        consoleView: ConsoleView;
        workflowView: WorkflowView;
    };
    
    constructor(container: HTMLElement) {
        this.container = container;
        this.initializeComponents();
        this.setupLayout();
    }
    
    private initializeComponents(): void {
        this.components = {
            breakpointView: new BreakpointView(),
            variableView: new VariableView(),
            callStackView: new CallStackView(),
            consoleView: new ConsoleView(),
            workflowView: new WorkflowView()
        };
    }
    
    showBreakpoints(breakpoints: Breakpoint[]): void {
        this.components.breakpointView.render(breakpoints);
        
        // 워크플로우 뷰에도 표시
        breakpoints.forEach(bp => {
            if (bp.location.type === 'activity') {
                this.components.workflowView.markBreakpoint(
                    bp.location.activityId,
                    bp.enabled
                );
            }
        });
    }
    
    highlightCurrentPosition(location: ExecutionLocation): void {
        // 현재 실행 중인 액티비티 하이라이트
        this.components.workflowView.highlightActivity(
            location.activityId,
            'executing'
        );
        
        // 이전 하이라이트 제거
        this.components.workflowView.clearPreviousHighlights();
    }
    
    updateVariables(variables: Variable[]): void {
        this.components.variableView.update(variables);
    }
    
    showCallStack(frames: StackFrame[]): void {
        this.components.callStackView.render(frames);
    }
}

/**
 * VS Code 확장 디버깅 UI
 */
export class VSCodeDebugUI implements IDebugUI {
    private context: vscode.ExtensionContext;
    private debugView: vscode.WebviewPanel;
    
    constructor(context: vscode.ExtensionContext) {
        this.context = context;
        this.createDebugView();
    }
    
    private createDebugView(): void {
        this.debugView = vscode.window.createWebviewPanel(
            'workflowDebug',
            'Workflow Debug',
            vscode.ViewColumn.Two,
            {
                enableScripts: true,
                retainContextWhenHidden: true
            }
        );
        
        this.debugView.webview.html = this.getWebviewContent();
    }
    
    // ... VS Code 특화 구현
}
```

## 9. 성능 프로파일링

### 9.1 프로파일러

```typescript
/**
 * 성능 프로파일러
 */
export class PerformanceProfiler {
    private profiles: Map<string, PerformanceProfile>;
    private activeRecordings: Map<string, ProfileRecording>;
    
    /**
     * 프로파일링 시작
     */
    startProfiling(
        workflowInstanceId: string,
        options?: ProfilingOptions
    ): void {
        const recording = new ProfileRecording(workflowInstanceId, {
            sampleInterval: options?.sampleInterval || 10,
            includeMemory: options?.includeMemory ?? true,
            includeCPU: options?.includeCPU ?? true,
            includeTimings: options?.includeTimings ?? true
        });
        
        this.activeRecordings.set(workflowInstanceId, recording);
        recording.start();
    }
    
    /**
     * 프로파일링 중지 및 결과 생성
     */
    async stopProfiling(workflowInstanceId: string): Promise<PerformanceProfile> {
        const recording = this.activeRecordings.get(workflowInstanceId);
        if (!recording) {
            throw new Error('No active profiling session');
        }
        
        recording.stop();
        this.activeRecordings.delete(workflowInstanceId);
        
        const profile = await this.generateProfile(recording);
        this.profiles.set(workflowInstanceId, profile);
        
        return profile;
    }
    
    /**
     * 프로파일 분석
     */
    analyzeProfile(profile: PerformanceProfile): ProfileAnalysis {
        return {
            bottlenecks: this.findBottlenecks(profile),
            memoryLeaks: this.detectMemoryLeaks(profile),
            cpuIntensive: this.findCPUIntensiveOperations(profile),
            recommendations: this.generateRecommendations(profile)
        };
    }
    
    private findBottlenecks(profile: PerformanceProfile): Bottleneck[] {
        const bottlenecks: Bottleneck[] = [];
        
        // 실행 시간 분석
        profile.timings.forEach(timing => {
            if (timing.duration > timing.expectedDuration * 2) {
                bottlenecks.push({
                    type: 'execution-time',
                    location: timing.location,
                    severity: this.calculateSeverity(timing),
                    impact: timing.duration - timing.expectedDuration,
                    suggestion: this.generateTimingSuggestion(timing)
                });
            }
        });
        
        return bottlenecks;
    }
}

/**
 * 프로파일 기록
 */
export class ProfileRecording {
    private samples: PerformanceSample[] = [];
    private timings: Map<string, TimingEntry> = new Map();
    private intervalId?: NodeJS.Timeout;
    
    start(): void {
        // 주기적 샘플링
        this.intervalId = setInterval(() => {
            this.takeSample();
        }, this.options.sampleInterval);
        
        // 타이밍 훅 설치
        this.installTimingHooks();
    }
    
    stop(): void {
        if (this.intervalId) {
            clearInterval(this.intervalId);
        }
        
        this.removeTimingHooks();
    }
    
    private takeSample(): void {
        const sample: PerformanceSample = {
            timestamp: Date.now(),
            memory: this.options.includeMemory ? 
                this.captureMemoryMetrics() : undefined,
            cpu: this.options.includeCPU ? 
                this.captureCPUMetrics() : undefined,
            activeComponents: this.getActiveComponents()
        };
        
        this.samples.push(sample);
    }
}
```

---

이 디버깅 서브시스템은 Universal Workflow Engine에서 강력한 디버깅 기능을 제공합니다. 실시간 브레이크포인트, 핫 스와핑, 시간 여행 디버깅 등 고급 기능을 통해 개발자는 워크플로우 실행을 정밀하게 제어하고 문제를 효과적으로 진단할 수 있습니다.