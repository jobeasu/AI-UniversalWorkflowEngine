# Universal Workflow Engine - 시스템 설계 문서

## 1. 프로젝트 개요

### 1.1 비전
"Write Once, Run Anywhere" - 단일 워크플로우 정의로 모든 플랫폼에서 실행 가능한 진정한 유니버설 워크플로우 엔진

### 1.2 미션
개발자가 플랫폼 차이를 신경 쓰지 않고 비즈니스 로직에만 집중할 수 있는 워크플로우 실행 환경 제공

### 1.3 핵심 가치
- **Universality**: 모든 JavaScript 실행 환경 지원
- **Simplicity**: 직관적인 워크플로우 정의와 실행
- **Extensibility**: 무한한 컴포넌트 확장성
- **Intelligence**: AI 기반 자동 최적화
- **Reliability**: 엔터프라이즈급 안정성

## 2. 시스템 컨텍스트 (C4 Level 1)

```mermaid
graph TB
    subgraph External Users
        DEV[Workflow Developers]
        INT[System Integrators]
        CDEV[Component Developers]
        EU[End Users]
    end
    
    subgraph Universal Workflow Engine
        UWE[Universal Workflow Engine System]
    end
    
    subgraph External Systems
        NPM[NPM Registry]
        CDN[CDN Services]
        AI[AI Services]
        LOG[Logging Systems]
        MON[Monitoring Systems]
    end
    
    DEV -->|Define Workflows| UWE
    INT -->|Configure & Deploy| UWE
    CDEV -->|Publish Components| UWE
    EU -->|Execute Workflows| UWE
    
    UWE -->|Fetch Components| NPM
    UWE -->|Serve Browser Bundle| CDN
    UWE -->|Optimize| AI
    UWE -->|Send Logs| LOG
    UWE -->|Send Metrics| MON
```

### 2.1 주요 Actor
- **Workflow Developers**: BPMN/YAML로 워크플로우 정의
- **System Integrators**: 엔터프라이즈 시스템 통합
- **Component Developers**: 재사용 가능 컴포넌트 개발
- **End Users**: 워크플로우 실행 및 모니터링

### 2.2 외부 시스템 인터페이스
- **NPM Registry**: 컴포넌트 배포 및 다운로드
- **CDN Services**: 브라우저 번들 배포
- **AI Services**: 워크플로우 최적화 분석
- **Logging Systems**: 중앙 로그 수집
- **Monitoring Systems**: 메트릭 및 알림

## 3. 컨테이너 아키텍처 (C4 Level 2)

```mermaid
graph TB
    subgraph Client Applications
        WEB[Web Browser App]
        MOB[Mobile App]
        DES[Desktop App]
    end
    
    subgraph Core Engine
        CE[Core Engine Container]
        PA[Platform Adapter]
        CM[Component Manager]
        WE[Workflow Executor]
        DS[Debug Subsystem]
    end
    
    subgraph Services
        API[API Gateway]
        REG[Component Registry]
        OPT[AI Optimizer Service]
        MET[Metrics Collector]
    end
    
    subgraph Storage
        WDB[(Workflow DB)]
        CDB[(Component DB)]
        LDB[(Log DB)]
    end
    
    WEB --> API
    MOB --> API
    DES --> API
    
    API --> CE
    CE --> PA
    CE --> CM
    CE --> WE
    CE --> DS
    
    CM --> REG
    WE --> OPT
    CE --> MET
    
    REG --> CDB
    WE --> WDB
    MET --> LDB
```

### 3.1 주요 컨테이너

#### Core Engine
- **책임**: 워크플로우 실행 및 관리
- **기술**: TypeScript, Event-driven architecture
- **인터페이스**: REST API, GraphQL, WebSocket

#### Platform Adapter
- **책임**: 플랫폼별 차이 추상화
- **구현**: 
  - Node.js Adapter
  - Browser Adapter
  - React Native Adapter
  - Electron Adapter

#### Component Manager
- **책임**: 컴포넌트 생명주기 관리
- **기능**:
  - 동적 로딩/언로딩
  - 의존성 해결
  - 버전 관리
  - 캐싱

#### Workflow Executor
- **책임**: BPMN 워크플로우 실행
- **기능**:
  - 프로세스 인스턴스 관리
  - 상태 머신 실행
  - 이벤트 처리
  - 트랜잭션 관리

#### Debug Subsystem
- **책임**: 실시간 디버깅 지원
- **기능**:
  - 브레이크포인트 관리
  - 상태 검사
  - 핫 스와핑
  - 실행 추적

## 4. 핵심 컴포넌트 설계 (C4 Level 3)

### 4.1 Core Engine 상세 구조

```mermaid
classDiagram
    class WorkflowEngine {
        -registry: ComponentRegistry
        -executor: ProcessExecutor
        -debugger: DebugController
        +defineWorkflow(definition: WorkflowDef)
        +executeWorkflow(id: string, context: Context)
        +pauseWorkflow(instanceId: string)
        +resumeWorkflow(instanceId: string)
    }
    
    class ProcessExecutor {
        -instances: Map~string, ProcessInstance~
        -eventBus: EventEmitter
        +createInstance(workflow: Workflow)
        +executeActivity(activity: Activity)
        +handleEvent(event: Event)
    }
    
    class ComponentRegistry {
        -components: Map~string, Component~
        -loader: DynamicLoader
        +register(component: Component)
        +resolve(id: string, version: string)
        +loadComponent(id: string)
    }
    
    class DebugController {
        -breakpoints: Set~Breakpoint~
        -inspector: StateInspector
        +setBreakpoint(location: Location)
        +inspect(instanceId: string)
        +hotSwap(componentId: string, newImpl: Component)
    }
    
    class PlatformAdapter {
        <<interface>>
        +getEnvironment(): Environment
        +loadResource(uri: string): Promise~any~
        +createWorker(script: string): Worker
        +getStorage(): Storage
    }
    
    WorkflowEngine --> ProcessExecutor
    WorkflowEngine --> ComponentRegistry
    WorkflowEngine --> DebugController
    WorkflowEngine --> PlatformAdapter
```

### 4.2 컴포넌트 모델

```typescript
interface Component {
    id: string;
    version: string;
    metadata: ComponentMetadata;
    inputs: InputDefinition[];
    outputs: OutputDefinition[];
    execute(context: ExecutionContext): Promise<ComponentResult>;
}

interface ComponentMetadata {
    name: string;
    description: string;
    category: string;
    tags: string[];
    author: string;
    license: string;
    runtime: RuntimeRequirements;
}

interface RuntimeRequirements {
    minMemory?: number;
    permissions?: Permission[];
    dependencies?: Dependency[];
    platforms?: Platform[];
}
```

### 4.3 워크플로우 정의 모델

```typescript
interface WorkflowDefinition {
    id: string;
    name: string;
    version: string;
    process: ProcessDefinition;
    components: ComponentReference[];
    variables: VariableDefinition[];
    events: EventDefinition[];
}

interface ProcessDefinition {
    startEvent: StartEvent;
    activities: Activity[];
    gateways: Gateway[];
    endEvents: EndEvent[];
    flows: SequenceFlow[];
}

interface Activity {
    id: string;
    type: ActivityType;
    component: ComponentReference;
    inputs: InputMapping[];
    outputs: OutputMapping[];
    errorHandling?: ErrorHandler;
}
```

## 5. 플랫폼 추상화 레이어

### 5.1 환경 감지 및 적응

```typescript
class EnvironmentDetector {
    static detect(): ExecutionEnvironment {
        if (typeof window !== 'undefined') {
            return new BrowserEnvironment();
        } else if (typeof global !== 'undefined') {
            if (process.versions?.electron) {
                return new ElectronEnvironment();
            }
            return new NodeEnvironment();
        } else if (typeof self !== 'undefined') {
            return new WebWorkerEnvironment();
        }
        // React Native detection
        if (typeof global !== 'undefined' && global.__fbGenNativeModule) {
            return new ReactNativeEnvironment();
        }
        throw new Error('Unknown environment');
    }
}

abstract class ExecutionEnvironment {
    abstract createStorage(): Storage;
    abstract createHttpClient(): HttpClient;
    abstract createCrypto(): CryptoProvider;
    abstract createFileSystem(): FileSystem;
    abstract createWorkerPool(): WorkerPool;
    abstract getResourceLimits(): ResourceLimits;
}
```

### 5.2 플랫폼별 구현 전략

#### Browser Environment
```typescript
class BrowserEnvironment extends ExecutionEnvironment {
    createStorage(): Storage {
        return new IndexedDBStorage();
    }
    
    createWorkerPool(): WorkerPool {
        return new WebWorkerPool({
            maxWorkers: navigator.hardwareConcurrency || 4
        });
    }
    
    getResourceLimits(): ResourceLimits {
        return {
            maxMemory: performance.memory?.jsHeapSizeLimit || 512 * 1024 * 1024,
            maxCPU: navigator.hardwareConcurrency || 4,
            networkAccess: true,
            fileSystemAccess: false
        };
    }
}
```

#### Node.js Environment
```typescript
class NodeEnvironment extends ExecutionEnvironment {
    createStorage(): Storage {
        return new FileSystemStorage('./workflow-data');
    }
    
    createWorkerPool(): WorkerPool {
        return new WorkerThreadPool({
            maxWorkers: os.cpus().length
        });
    }
    
    getResourceLimits(): ResourceLimits {
        return {
            maxMemory: os.totalmem(),
            maxCPU: os.cpus().length,
            networkAccess: true,
            fileSystemAccess: true
        };
    }
}
```

## 6. 실시간 디버깅 시스템

### 6.1 디버깅 아키텍처

```mermaid
sequenceDiagram
    participant IDE as IDE/DevTools
    participant DBG as Debug Controller
    participant EXE as Workflow Executor
    participant CMP as Component
    
    IDE->>DBG: Set Breakpoint
    DBG->>EXE: Register Breakpoint
    
    EXE->>CMP: Execute Component
    CMP->>EXE: Hit Breakpoint
    EXE->>DBG: Pause Execution
    DBG->>IDE: Notify Breakpoint Hit
    
    IDE->>DBG: Inspect Variables
    DBG->>EXE: Get State
    EXE->>DBG: Return State
    DBG->>IDE: Show State
    
    IDE->>DBG: Modify Variable
    DBG->>EXE: Update State
    
    IDE->>DBG: Continue
    DBG->>EXE: Resume Execution
```

### 6.2 브레이크포인트 시스템

```typescript
interface Breakpoint {
    id: string;
    type: BreakpointType;
    location: BreakpointLocation;
    condition?: BreakpointCondition;
    hitCount?: number;
    enabled: boolean;
}

enum BreakpointType {
    LINE = 'line',
    CONDITIONAL = 'conditional',
    EXCEPTION = 'exception',
    DATA = 'data',
    PERFORMANCE = 'performance'
}

interface BreakpointCondition {
    expression: string;
    evaluator: (context: ExecutionContext) => boolean;
}

interface PerformanceBreakpoint extends Breakpoint {
    threshold: {
        executionTime?: number;
        memoryUsage?: number;
        cpuUsage?: number;
    };
}
```

## 7. AI 기반 최적화 시스템

### 7.1 최적화 엔진 구조

```typescript
class AIOptimizer {
    private analyzer: WorkflowAnalyzer;
    private predictor: PerformancePredictor;
    private optimizer: PathOptimizer;
    
    async optimizeWorkflow(workflow: Workflow): Promise<OptimizedWorkflow> {
        // 1. 분석
        const analysis = await this.analyzer.analyze(workflow);
        
        // 2. 예측
        const predictions = await this.predictor.predict(analysis);
        
        // 3. 최적화
        const optimizations = await this.optimizer.optimize(
            workflow, 
            analysis, 
            predictions
        );
        
        return this.applyOptimizations(workflow, optimizations);
    }
}

interface WorkflowAnalysis {
    bottlenecks: Bottleneck[];
    parallelizableActivities: Activity[][];
    cachingOpportunities: CachePoint[];
    resourceUsagePattern: ResourcePattern;
}

interface Optimization {
    type: OptimizationType;
    target: string; // Activity or Flow ID
    suggestion: OptimizationSuggestion;
    expectedImprovement: PerformanceGain;
}
```

### 7.2 최적화 전략

#### 병렬화
```typescript
class ParallelizationOptimizer {
    optimize(activities: Activity[]): ParallelFlow[] {
        const dependencyGraph = this.buildDependencyGraph(activities);
        const parallelGroups = this.findParallelGroups(dependencyGraph);
        
        return parallelGroups.map(group => ({
            activities: group,
            type: 'parallel',
            expectedSpeedup: this.calculateSpeedup(group)
        }));
    }
}
```

#### 캐싱
```typescript
class CachingOptimizer {
    identifyCachePoints(workflow: Workflow): CachePoint[] {
        const cachePoints: CachePoint[] = [];
        
        for (const activity of workflow.activities) {
            if (this.isPureFunction(activity) && 
                this.hasStableInputs(activity) &&
                this.isExpensive(activity)) {
                cachePoints.push({
                    activityId: activity.id,
                    cacheKey: this.generateCacheKey(activity),
                    ttl: this.estimateTTL(activity)
                });
            }
        }
        
        return cachePoints;
    }
}
```

## 8. 보안 아키텍처

### 8.1 제로 트러스트 보안 모델

```typescript
class SecurityManager {
    private authenticator: Authenticator;
    private authorizer: Authorizer;
    private sandboxManager: SandboxManager;
    private auditLogger: AuditLogger;
    
    async executeSecure(
        component: Component, 
        context: ExecutionContext
    ): Promise<ComponentResult> {
        // 1. 인증
        const identity = await this.authenticator.authenticate(context);
        
        // 2. 인가
        const permissions = await this.authorizer.authorize(
            identity, 
            component
        );
        
        // 3. 샌드박스 실행
        const sandbox = this.sandboxManager.createSandbox(permissions);
        
        try {
            // 4. 감사 로깅
            this.auditLogger.logExecution(identity, component);
            
            // 5. 격리된 실행
            return await sandbox.execute(component, context);
        } finally {
            sandbox.destroy();
        }
    }
}
```

### 8.2 컴포넌트 격리

```typescript
interface Sandbox {
    id: string;
    permissions: Permission[];
    resourceLimits: ResourceLimits;
    execute(component: Component, context: Context): Promise<any>;
    destroy(): void;
}

class WebWorkerSandbox implements Sandbox {
    private worker: Worker;
    
    constructor(permissions: Permission[], limits: ResourceLimits) {
        this.worker = new Worker('sandbox-worker.js');
        this.configureWorker(permissions, limits);
    }
    
    async execute(component: Component, context: Context): Promise<any> {
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                reject(new Error('Execution timeout'));
                this.destroy();
            }, this.limits.timeout);
            
            this.worker.onmessage = (event) => {
                clearTimeout(timeout);
                resolve(event.data);
            };
            
            this.worker.postMessage({
                component: component.serialize(),
                context: context
            });
        });
    }
}
```

## 9. 성능 및 확장성 설계

### 9.1 성능 최적화 전략

#### 메모리 관리
```typescript
class MemoryManager {
    private heap: LRUCache<string, any>;
    private gcScheduler: GCScheduler;
    
    constructor(private limits: MemoryLimits) {
        this.heap = new LRUCache({
            maxSize: limits.maxHeapSize,
            onEvict: this.handleEviction.bind(this)
        });
        
        this.gcScheduler = new GCScheduler({
            interval: limits.gcInterval,
            threshold: limits.gcThreshold
        });
    }
    
    allocate(size: number): MemoryBlock {
        if (this.getUsedMemory() + size > this.limits.maxHeapSize) {
            this.gcScheduler.triggerGC();
        }
        
        return new MemoryBlock(size);
    }
}
```

#### 비동기 처리 최적화
```typescript
class AsyncOptimizer {
    private batchProcessor: BatchProcessor;
    private priorityQueue: PriorityQueue<Task>;
    
    async executeBatch(tasks: Task[]): Promise<Result[]> {
        // 우선순위 정렬
        const prioritized = this.priorityQueue.enqueue(tasks);
        
        // 배치 처리
        const batches = this.batchProcessor.createBatches(
            prioritized,
            this.getBatchSize()
        );
        
        // 병렬 실행
        return Promise.all(
            batches.map(batch => this.processBatch(batch))
        ).then(results => results.flat());
    }
}
```

### 9.2 확장성 아키텍처

#### 수평 확장
```typescript
class ClusterManager {
    private nodes: WorkerNode[];
    private loadBalancer: LoadBalancer;
    
    async distributeWorkflow(workflow: Workflow): Promise<void> {
        const partitions = this.partitionWorkflow(workflow);
        
        for (const partition of partitions) {
            const node = this.loadBalancer.selectNode(this.nodes);
            await node.execute(partition);
        }
    }
    
    private partitionWorkflow(workflow: Workflow): WorkflowPartition[] {
        // 데이터 지역성을 고려한 파티셔닝
        return new WorkflowPartitioner()
            .analyzeDataFlow(workflow)
            .createPartitions(this.nodes.length);
    }
}
```

## 10. 배포 아키텍처

### 10.1 멀티플랫폼 배포 전략

```yaml
deployment:
  targets:
    npm:
      packages:
        - name: "@universal-workflow/core"
          files: ["dist/core/**"]
        - name: "@universal-workflow/browser"
          files: ["dist/browser/**"]
        - name: "@universal-workflow/node"
          files: ["dist/node/**"]
    
    docker:
      images:
        - name: "universal-workflow-engine"
          dockerfile: "docker/engine.Dockerfile"
          tags: ["latest", "{version}"]
    
    cdn:
      bundles:
        - name: "uwe.min.js"
          file: "dist/browser/uwe.min.js"
          sri: true
    
    mobile:
      packages:
        - platform: "react-native"
          file: "dist/mobile/index.js"
```

### 10.2 CI/CD 파이프라인

```mermaid
graph LR
    A[Source Code] --> B[Build]
    B --> C[Unit Tests]
    C --> D[Integration Tests]
    D --> E[Platform Tests]
    E --> F{All Tests Pass?}
    F -->|Yes| G[Package]
    F -->|No| H[Fix Issues]
    H --> A
    G --> I[Publish NPM]
    G --> J[Build Docker]
    G --> K[Deploy CDN]
    I --> L[Release]
    J --> L
    K --> L
```

## 11. 모니터링 및 관찰가능성

### 11.1 메트릭 수집

```typescript
interface WorkflowMetrics {
    // 실행 메트릭
    executionCount: Counter;
    executionDuration: Histogram;
    executionErrors: Counter;
    
    // 성능 메트릭
    cpuUsage: Gauge;
    memoryUsage: Gauge;
    eventLoopLag: Histogram;
    
    // 비즈니스 메트릭
    workflowCompletionRate: Gauge;
    averageActivityDuration: Histogram;
    componentUsageFrequency: Counter;
}

class MetricsCollector {
    private metrics: WorkflowMetrics;
    private exporters: MetricExporter[];
    
    collectMetrics(interval: number = 60000) {
        setInterval(() => {
            const snapshot = this.captureSnapshot();
            this.exporters.forEach(exporter => 
                exporter.export(snapshot)
            );
        }, interval);
    }
}
```

### 11.2 분산 추적

```typescript
class DistributedTracer {
    createSpan(workflow: Workflow): Span {
        return new Span({
            traceId: generateTraceId(),
            spanId: generateSpanId(),
            operationName: `workflow.${workflow.name}`,
            startTime: Date.now(),
            tags: {
                workflowId: workflow.id,
                workflowVersion: workflow.version,
                platform: this.platform.name
            }
        });
    }
    
    traceActivity(activity: Activity, parentSpan: Span): Span {
        return parentSpan.createChild({
            operationName: `activity.${activity.type}`,
            tags: {
                activityId: activity.id,
                componentId: activity.component.id
            }
        });
    }
}
```

---

이 시스템 설계는 Universal Workflow Engine의 핵심 아키텍처와 주요 컴포넌트를 정의합니다. 각 섹션은 독립적으로 구현 가능하며, 점진적으로 확장할 수 있도록 설계되었습니다.

---

# [부록] 시스템 설계 기반 테스트 시나리오

## 1. 시스템 초기화 및 구성 테스트

- 시스템 각 컴포넌트(엔진, API 서버, 모니터, 디자이너 등) 초기화 성공 여부 검증
- 환경별(서버/브라우저/모바일) 설정 적용 및 정상 동작 확인

```ts
import { SystemEngine } from '../src/core/SystemEngine';
describe('시스템 초기화/구성 테스트', () => {
  test('엔진 및 주요 컴포넌트 초기화', () => {
    const engine = new SystemEngine();
    expect(engine.isInitialized()).toBe(true);
  });
});
```

---

## 2. 워크플로우 생성/배포/실행 테스트

- 워크플로우 정의 생성 및 배포
- 실행 및 결과/상태 검증

```ts
import { WorkflowEngine } from '../src/engine/WorkflowEngine';
import { WorkflowDefinition } from '@universal-workflow-engine/types';

describe('워크플로우 생성/배포/실행 테스트', () => {
  const workflow: WorkflowDefinition = {
    id: 'system-test',
    name: 'System Test Workflow',
    version: '1.0.0',
    activities: [
      { id: 'start', name: 'Start', type: 'startEvent', outgoing: ['end'] },
      { id: 'end', name: 'End', type: 'endEvent', incoming: ['start'] }
    ],
    flows: [
      { id: 'flow1', name: 'Start to End', source: 'start', target: 'end' }
    ]
  };

  let engine: WorkflowEngine;
  beforeEach(() => { engine = new WorkflowEngine(); });

  test('워크플로우 배포', async () => {
    const result = await engine.deployWorkflow(workflow);
    expect(result.success).toBe(true);
  });

  test('워크플로우 실행 및 결과', async () => {
    await engine.deployWorkflow(workflow);
    const exec = await engine.startProcess('system-test', { input: '테스트' });
    expect(exec.success).toBe(true);
    const res = await engine.getProcessResult(exec.instance!.id);
    expect(res.success).toBe(true);
    expect(res.result).toBeDefined();
  });
});
```

---

## 3. 환경별 특화 테스트 (서버/브라우저/모바일)

- 서버: Redis/Kafka/PostgreSQL 연동, 배포/롤백/버전관리
- 브라우저: IndexedDB/WebWorker 활용, UI 반영
- 모바일: 네트워크 불안정, 푸시 알림, 빠른 실행/상태 뷰어

---

## 4. 에러/예외/보안 테스트

- 잘못된 입력/정의/권한 없는 요청 → 에러 반환 및 로그 검증

```ts
// 에러 처리 예시

test('잘못된 워크플로우 정의', async () => {
  const engine = new WorkflowEngine();
  const invalid = { id: '', name: '', version: '1.0.0', activities: [], flows: [] };
  const result = await engine.deployWorkflow(invalid);
  expect(result.success).toBe(false);
  expect(result.error).toBeDefined();
});
```

---

## 5. 통합/확장/외부 연동 테스트

- 외부 API/DB/메시지큐 연동 후 결과 검증
- 워크플로우 내 외부 호출/응답 처리

---

## [실제 테스트 코드 예시] 시스템 설계 기반 유닛/통합 테스트

### 1. 유닛 테스트 (엔진/컴포넌트 단위)

```ts
// engine.unit.test.ts
import { WorkflowEngine } from '../src/engine/WorkflowEngine';
describe('WorkflowEngine 유닛 테스트', () => {
  let engine: WorkflowEngine;
  beforeEach(() => { engine = new WorkflowEngine(); });

  test('엔진 초기화', () => {
    expect(engine.isInitialized()).toBe(true);
  });

  test('워크플로우 배포', async () => {
    const wf = { id: 'unit', name: 'Unit', version: '1.0.0', activities: [], flows: [] };
    const result = await engine.deployWorkflow(wf);
    expect(result.success).toBe(true);
  });

  test('잘못된 워크플로우 정의', async () => {
    const invalid = { id: '', name: '', version: '1.0.0', activities: [], flows: [] };
    const result = await engine.deployWorkflow(invalid);
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });
});
```

---

### 2. 통합 테스트 (시스템 전체 흐름)

```ts
// system.integration.test.ts
import { WorkflowEngine } from '../src/engine/WorkflowEngine';
import { WorkflowDefinition } from '@universal-workflow-engine/types';

describe('시스템 통합 테스트', () => {
  let engine: WorkflowEngine;
  const workflow: WorkflowDefinition = {
    id: 'integration',
    name: 'Integration Test',
    version: '1.0.0',
    activities: [
      { id: 'start', name: 'Start', type: 'startEvent', outgoing: ['end'] },
      { id: 'end', name: 'End', type: 'endEvent', incoming: ['start'] }
    ],
    flows: [
      { id: 'flow1', name: 'Start to End', source: 'start', target: 'end' }
    ]
  };

  beforeEach(() => { engine = new WorkflowEngine(); });

  test('워크플로우 생성/배포/실행/결과', async () => {
    // 배포
    const deploy = await engine.deployWorkflow(workflow);
    expect(deploy.success).toBe(true);
    // 실행
    const exec = await engine.startProcess('integration', { input: '테스트' });
    expect(exec.success).toBe(true);
    // 결과
    const res = await engine.getProcessResult(exec.instance!.id);
    expect(res.success).toBe(true);
    expect(res.result).toBeDefined();
  });

  test('여러 인스턴스 병렬 실행', async () => {
    await engine.deployWorkflow(workflow);
    const promises = Array.from({ length: 5 }, (_, i) =>
      engine.startProcess('integration', { input: `테스트${i}` })
    );
    const results = await Promise.all(promises);
    results.forEach(r => expect(r.success).toBe(true));
  });
});
```

---

## [실제 e2e 테스트 코드 예시] 다양한 사용 시나리오 기반

### 1. 워크플로우 생성/실행/결과 확인 (API 기반)

```ts
// e2e/workflow.e2e.test.ts
import request from 'supertest';
import app from '../src/app'; // Express 기반 API 서버

describe('E2E: 워크플로우 생성/실행/결과', () => {
  let workflowId: string;
  it('워크플로우 생성', async () => {
    const res = await request(app)
      .post('/api/workflow/deploy')
      .send({ workflow: {
        id: 'e2e-wf', name: 'E2E 워크플로우', version: '1.0.0', activities: [], flows: []
      }});
    expect(res.body.success).toBe(true);
    workflowId = res.body.workflowId;
  });

  it('워크플로우 실행', async () => {
    const res = await request(app)
      .post('/api/workflow/start')
      .send({ workflowId, input: { value: 123 } });
    expect(res.body.success).toBe(true);
    expect(res.body.instance.workflowId).toBe(workflowId);
  });

  it('실행 결과 확인', async () => {
    const exec = await request(app)
      .post('/api/workflow/start')
      .send({ workflowId, input: { value: 456 } });
    const instanceId = exec.body.instance.id;
    const res = await request(app)
      .get(`/api/workflow/result/${instanceId}`);
    expect(res.body.success).toBe(true);
    expect(res.body.result).toBeDefined();
  });
});
```

---

### 2. 브라우저 UI 시나리오 (Puppeteer)

```ts
// e2e/ui.e2e.test.ts
import puppeteer from 'puppeteer';

describe('E2E: 브라우저 UI 워크플로우 시나리오', () => {
  let browser, page;
  beforeAll(async () => {
    browser = await puppeteer.launch();
    page = await browser.newPage();
    await page.goto('http://localhost:3000');
  });
  afterAll(async () => { await browser.close(); });

  it('워크플로우 생성 및 실행', async () => {
    await page.click('#create-workflow-btn');
    await page.type('#workflow-name-input', 'E2E UI WF');
    await page.click('#save-workflow-btn');
    await page.click('#run-workflow-btn');
    await page.type('#input-value', '789');
    await page.click('#execute-btn');
    await page.waitForSelector('#result-output');
    const result = await page.$eval('#result-output', el => el.textContent);
    expect(result).toContain('성공');
  });
});
```

---

### 3. 모바일/네트워크/에러 시나리오 (API 기반)

```ts
// e2e/mobile.e2e.test.ts
import request from 'supertest';
import app from '../src/app';

describe('E2E: 모바일/에러/네트워크 시나리오', () => {
  it('네트워크 불안정 상황에서 재시도', async () => {
    // 네트워크 장애 시도 후 재시도 로직 검증 (mock/fake)
    // 실제 환경에서는 네트워크 장애를 시뮬레이션하는 별도 도구 필요
    const res = await request(app)
      .post('/api/workflow/start')
      .send({ workflowId: 'e2e-wf', input: { value: 'retry' } });
    expect(res.body.success).toBe(true);
  });

  it('잘못된 입력값 에러 처리', async () => {
    const res = await request(app)
      .post('/api/workflow/start')
      .send({ workflowId: 'e2e-wf', input: null });
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBeDefined();
  });
});
```

---

### 4. 외부 시스템 연동/통합 시나리오

```ts
// e2e/integration.e2e.test.ts
import request from 'supertest';
import app from '../src/app';

describe('E2E: 외부 시스템 연동', () => {
  it('외부 API 호출 및 결과 처리', async () => {
    const res = await request(app)
      .post('/api/workflow/start')
      .send({ workflowId: 'e2e-wf', input: { apiCall: true } });
    expect(res.body.success).toBe(true);
    expect(res.body.result.externalApiStatus).toBe('OK');
  });
});
```

---

위 코드는 다양한 사용 시나리오(워크플로우 생성/실행/결과, UI, 모바일/에러, 외부 연동)에 대한 실제 e2e 테스트 예시입니다.
실제 환경에 맞게 경로/컴포넌트/API를 수정하여 적용할 수 있습니다.

---

## [system-design.md 기반 테스트 코드 예시]

### 1. 시스템 초기화/구성 유닛 테스트

```ts
// tests/system-init.unit.test.ts
import { SystemEngine } from '../src/core/SystemEngine';
describe('SystemEngine 초기화/구성', () => {
  test('엔진 초기화 성공', () => {
    const engine = new SystemEngine();
    expect(engine.isInitialized()).toBe(true);
  });
});
```

---

### 2. 워크플로우 생성/배포/실행 유닛 테스트

```ts
// tests/workflow.unit.test.ts
import { WorkflowEngine } from '../src/engine/WorkflowEngine';
import { WorkflowDefinition } from '@universal-workflow-engine/types';

describe('WorkflowEngine 워크플로우 생성/배포/실행', () => {
  const workflow: WorkflowDefinition = {
    id: 'system-wf',
    name: 'System WF',
    version: '1.0.0',
    activities: [
      { id: 'start', name: 'Start', type: 'startEvent', outgoing: ['end'] },
      { id: 'end', name: 'End', type: 'endEvent', incoming: ['start'] }
    ],
    flows: [
      { id: 'flow1', name: 'Start to End', source: 'start', target: 'end' }
    ]
  };
  let engine: WorkflowEngine;
  beforeEach(() => { engine = new WorkflowEngine(); });

  test('워크플로우 배포', async () => {
    const result = await engine.deployWorkflow(workflow);
    expect(result.success).toBe(true);
  });

  test('워크플로우 실행 및 결과', async () => {
    await engine.deployWorkflow(workflow);
    const exec = await engine.startProcess('system-wf', { input: '테스트' });
    expect(exec.success).toBe(true);
    const res = await engine.getProcessResult(exec.instance!.id);
    expect(res.success).toBe(true);
    expect(res.result).toBeDefined();
  });
});
```

---

### 3. 환경별 특화/통합/에러 테스트

```ts
// tests/system-integration.e2e.test.ts
import request from 'supertest';
import app from '../src/app';

describe('SystemDesign 환경별/통합/에러 E2E', () => {
  it('서버 환경: 배포/롤백/버전관리', async () => {
    const res = await request(app)
      .post('/api/deploy')
      .send({ version: '1.0.0' });
    expect(res.body.success).toBe(true);
  });

  it('브라우저 환경: UI 워크플로우 실행', async () => {
    // 실제 브라우저 테스트는 Puppeteer 등으로 별도 작성
    // 여기서는 API 기반 예시
    const res = await request(app)
      .post('/api/workflow/start')
      .send({ workflowId: 'system-wf', input: { value: 123 } });
    expect(res.body.success).toBe(true);
  });

  it('모바일 환경: 네트워크 장애/재시도', async () => {
    // 네트워크 장애 시뮬레이션 필요 (mock/fake)
    const res = await request(app)
      .post('/api/workflow/start')
      .send({ workflowId: 'system-wf', input: { value: 'retry' } });
    expect(res.body.success).toBe(true);
  });

  it('에러 처리: 잘못된 입력', async () => {
    const res = await request(app)
      .post('/api/workflow/start')
      .send({ workflowId: 'system-wf', input: null });
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBeDefined();
  });
});
```

---

system-design.md의 주요 구조(엔진 초기화, 워크플로우 생성/실행, 환경별 특화, 통합, 에러 처리)에 맞춘 실제 테스트 코드 예시입니다.
실제 환경에 맞게 경로/컴포넌트/API를 수정하여 적용할 수 있습니다.