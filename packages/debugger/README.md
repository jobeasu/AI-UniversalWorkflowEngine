# @chatto/debugger

Universal Workflow Engine의 고급 디버깅 시스템입니다.

## 🎯 주요 기능

### 🔧 디버깅 제어 센터
- **DebugOrchestrator**: 통합 디버깅 관리 및 다중 세션 조율
- **DebugSessionManager**: 디버깅 세션 생명주기 관리
- **BreakpointController**: 동적 브레이크포인트 관리
- **WatchManager**: 실시간 변수 추적 및 감시

### 🎯 고급 브레이크포인트 시스템
- **AdvancedBreakpoint**: 조건부, 성능 기반, 데이터 변경 기반 브레이크포인트
- **ConditionalBreakpoint**: 조건 기반 중단점
- **PerformanceBreakpoint**: 성능 임계값 브레이크포인트
- **DataChangeBreakpoint**: 데이터 변경 감지 브레이크포인트

### ⚡ 실시간 제어 시스템
- **RealTimeController**: 실행 중 워크플로우 제어
- **ParameterInjector**: 런타임 매개변수 변경 및 주입
- **DynamicReconfigurer**: 실행 중 설정 변경
- **HotSwapper**: 실행 중 컴포넌트 교체

### 📊 시각화 시스템
- **VisualDebugger**: GUI 기반 디버깅 인터페이스
- **InteractiveCanvas**: 상호작용 워크플로우 시각화
- **RealTimeDashboard**: 실시간 상태 모니터링
- **ControlPanel**: 디버깅 명령 UI

## 📦 설치

```bash
npm install @chatto/debugger
```

## 🚀 빠른 시작

### 기본 디버거 설정

```typescript
import { DebugOrchestrator, DebugConfiguration } from '@chatto/debugger';
import { WorkflowEngine } from '@chatto/core';

// 워크플로우 엔진 인스턴스
const workflowEngine = new WorkflowEngine();

// 디버거 설정
const debugConfig: Partial<DebugConfiguration> = {
    level: 'debug',
    maxSessions: 5,
    breakpoints: {
        maxCount: 50,
        autoCleanup: true,
        persistEnabled: true
    },
    realtime: {
        enabled: true,
        maxControllers: 3,
        hotSwapEnabled: true
    },
    visualization: {
        enabled: true,
        webUIPort: 8080,
        updateInterval: 1000
    }
};

// 디버거 초기화
const debugger = new DebugOrchestrator(workflowEngine, debugConfig);
await debugger.initialize();
```

### 디버깅 세션 시작

```typescript
// 디버깅 세션 시작
const sessionId = await debugger.startDebugSession(
    'workflow-123',     // 워크플로우 ID
    'process-456',      // 프로세스 ID
    'user-789'          // 사용자 ID (선택사항)
);

console.log(`디버깅 세션 시작: ${sessionId}`);
```

### 브레이크포인트 설정

```typescript
// 조건부 브레이크포인트 추가
const breakpointId = await debugger.breakpointController.addBreakpoint({
    sessionId: sessionId,
    type: 'conditional',
    location: {
        workflowId: 'workflow-123',
        componentId: 'data-processor',
        line: 45
    },
    condition: 'data.value > 100',
    enabled: true
});

// 성능 기반 브레이크포인트 추가
await debugger.breakpointController.addBreakpoint({
    sessionId: sessionId,
    type: 'performance',
    location: {
        workflowId: 'workflow-123',
        componentId: 'heavy-processor'
    },
    condition: JSON.stringify({
        cpuUsage: 80,
        memoryUsage: 512,
        executionTime: 5000
    }),
    enabled: true
});
```

### 변수 감시

```typescript
// 변수 감시 추가
const watchId = await debugger.watchManager.addWatch(
    sessionId,
    'userData',
    'process.data.user'
);

// 변수 변경 이벤트 리스너
debugger.watchManager.on('variableChanged', (event) => {
    console.log('변수 변경 감지:', {
        watchId: event.watch.id,
        name: event.watch.name,
        oldValue: event.oldValue,
        newValue: event.newValue
    });
});
```

### 실시간 매개변수 주입

```typescript
// 실시간 매개변수 변경
const changeId = await debugger.realtimeController?.parameterInjector.injectParameter({
    workflowId: 'workflow-123',
    processId: 'process-456',
    componentId: 'data-processor',
    parameterPath: 'config.threshold'
}, 200, 'admin', '임계값 조정');

console.log(`매개변수 변경 완료: ${changeId}`);
```

## 🎛️ 고급 사용법

### 시각화 캔버스 사용

```typescript
import { InteractiveCanvas } from '@chatto/debugger';

const canvas = new InteractiveCanvas();

// 워크플로우 로드
canvas.loadWorkflow({
    nodes: [
        {
            id: 'start',
            type: 'start',
            position: { x: 0, y: 0 },
            label: '시작'
        },
        {
            id: 'processor',
            type: 'component',
            position: { x: 150, y: 0 },
            label: '데이터 처리'
        }
    ],
    edges: [
        {
            id: 'flow1',
            source: 'start',
            target: 'processor'
        }
    ]
});

// 실행 상태 업데이트
canvas.updateExecutionState({
    activeComponents: ['processor'],
    completedComponents: ['start'],
    activeFlows: ['flow1']
});

// 상호작용 이벤트 처리
canvas.on('nodeDoubleClick', (event) => {
    console.log('노드 더블클릭:', event.nodeId);
    // 컴포넌트 세부 정보 표시
});
```

### 주입 규칙 설정

```typescript
// 자동 매개변수 주입 규칙 추가
const ruleId = debugger.realtimeController?.parameterInjector.addInjectionRule({
    target: {
        workflowId: 'workflow-123',
        processId: '*',  // 모든 프로세스
        componentId: 'data-processor',
        parameterPath: 'config.batchSize'
    },
    condition: 'context.performance.cpuUsage > 70',
    transformation: 'Math.min(context.data.batchSize / 2, 10)',
    enabled: true,
    priority: 10
});
```

## 📊 모니터링 및 통계

```typescript
// 시스템 상태 조회
const status = debugger.getStatus();
console.log('디버거 상태:', {
    활성세션: status.activeSessionCount,
    총브레이크포인트: status.totalBreakpoints,
    감시변수: status.watchedVariables,
    시스템상태: status.systemHealth,
    CPU사용률: status.performance.cpuUsage + '%',
    메모리사용률: status.performance.memoryUsage + '%'
});

// 브레이크포인트 통계
const bpStats = debugger.breakpointController.getStatistics();
console.log('브레이크포인트 통계:', bpStats);

// 매개변수 변경 이력
const changeHistory = debugger.realtimeController?.parameterInjector
    .getChangeHistory('workflow-123', undefined, 50);
console.log('최근 매개변수 변경:', changeHistory);
```

## 🎪 이벤트 시스템

```typescript
// 디버거 이벤트 리스너 등록
debugger.on('debugSessionStarted', (event) => {
    console.log('세션 시작:', event.sessionId);
});

debugger.on('breakpointHit', (event) => {
    console.log('브레이크포인트 적중:', {
        breakpointId: event.breakpointId,
        reason: event.reason,
        componentId: event.context.componentId
    });
});

debugger.on('parameterChanged', (event) => {
    console.log('매개변수 변경:', {
        targetPath: event.targetPath,
        oldValue: event.oldValue,
        newValue: event.newValue
    });
});

debugger.on('systemHealth', (status) => {
    if (status.systemHealth === 'error') {
        console.error('시스템 상태 이상:', status);
    }
});
```

## 🛠️ 개발 및 테스트

```bash
# 패키지 빌드
npm run build

# 테스트 실행
npm test

# 테스트 감시 모드
npm run test:watch

# 개발 모드 (감시 빌드)
npm run dev
```

## 📝 라이선스

MIT License

## 🤝 기여하기

기여 가이드라인은 [CONTRIBUTING.md](../../CONTRIBUTING.md)를 참조하세요.

## 📞 지원

- 이슈 리포트: [GitHub Issues](https://github.com/chatto-team/universal-workflow-engine/issues)
- 문서: [공식 문서](https://docs.chatto.dev)
- 커뮤니티: [Discord](https://discord.gg/chatto)