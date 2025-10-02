# 통합 디버깅 제어 센터 (Unified Debug Control Center)

Universal Workflow Engine의 모든 디버깅 기능을 통합적으로 관리하는 중앙 제어 시스템입니다.

## 개요

통합 디버깅 제어 센터는 복잡한 워크플로우 시스템에서 발생하는 다양한 디버깅 요구사항을 하나의 중앙화된 인터페이스로 관리할 수 있게 해주는 고급 디버깅 솔루션입니다.

## 핵심 기능

### 🎯 다중 세션 관리
- 동시에 여러 워크플로우 디버깅 세션 관리
- 세션별 독립적인 브레이크포인트 및 설정
- 자동 세션 생명주기 관리
- 비활성 세션 자동 정리

### 🔧 통합 브레이크포인트 제어
- 모든 고급 브레이크포인트 타입 지원
- 세션별 브레이크포인트 격리
- 실시간 브레이크포인트 상태 모니터링
- 태그 기반 브레이크포인트 분류

### 🌐 원격 디버깅 지원
- 세션별 독립적인 원격 디버깅 포트
- 보안 인증 및 접근 제어
- 네트워크를 통한 실시간 디버깅

### 📊 실시간 모니터링
- 통합 모니터링 대시보드
- 다중 클라이언트 지원
- 실시간 메트릭 수집
- 성능 분석 및 리포팅

### 🔔 이벤트 기반 알림
- 실시간 디버깅 이벤트 알림
- 커스터마이징 가능한 이벤트 필터
- 다양한 알림 채널 지원

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────┐
│                통합 디버깅 제어 센터                              │
├─────────────────────────────────────────────────────────────┤
│  세션 관리자     │  브레이크포인트 매니저  │  이벤트 시스템     │
│  - 세션 생성/삭제  │  - 고급 브레이크포인트   │  - 실시간 알림      │
│  - 생명주기 관리   │  - 조건부/로그/데이터   │  - 이벤트 필터링    │
│  - 자동 정리      │  - 예외 브레이크포인트   │  - 커스텀 핸들러    │
├─────────────────────────────────────────────────────────────┤
│  원격 디버깅      │  모니터링 대시보드     │  통계 수집기       │
│  - 다중 포트       │  - WebSocket 서버     │  - 성능 메트릭      │
│  - 보안 인증       │  - 실시간 데이터      │  - 사용량 분석      │
│  - 네트워크 지원   │  - 다중 클라이언트     │  - 리소스 모니터링   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
            ┌─────────────────────────────────────┐
            │        워크플로우 엔진                 │
            │  - 프로세스 인스턴스                  │
            │  - 단계별 실행                       │
            │  - 변수 및 상태 관리                  │
            └─────────────────────────────────────┘
```

## 주요 컴포넌트

### UnifiedDebugControlCenter
메인 제어 클래스로 모든 디버깅 기능을 통합 관리합니다.

```typescript
class UnifiedDebugControlCenter extends EventEmitter {
  // 디버깅 세션 관리
  async createDebugSession(name: string, workflowId: string, processId?: string): Promise<DebugSession>
  async terminateDebugSession(sessionId: string): Promise<boolean>
  
  // 브레이크포인트 관리
  async addSessionBreakpoint(sessionId: string, type: BreakpointType, location: BreakpointLocation): Promise<AdvancedBreakpoint>
  
  // 디버깅 명령 실행
  async executeDebugCommand(command: DebugCommand): Promise<boolean>
  
  // 통계 및 모니터링
  getDebugStatistics(): DebugStatistics
  getActiveSessions(): DebugSession[]
}
```

### 세션 관리
각 워크플로우나 프로세스에 대해 독립적인 디버깅 세션을 생성하고 관리합니다.

```typescript
interface DebugSession {
  id: string;
  name: string;
  workflowId: string;
  processId?: string;
  startTime: Date;
  status: 'active' | 'paused' | 'terminated';
  breakpointCount: number;
  lastActivity: Date;
  remotePort?: number;
  monitoringEnabled: boolean;
}
```

### 명령 시스템
다양한 디버깅 명령을 통일된 인터페이스로 실행할 수 있습니다.

```typescript
interface DebugCommand {
  type: 'pause' | 'resume' | 'step' | 'stepOver' | 'stepInto' | 'stepOut' | 'terminate';
  sessionId: string;
  payload?: any;
}
```

## 사용 방법

### 기본 설정

```typescript
import { UnifiedDebugControlCenter } from './UnifiedDebugControlCenter';

const config: UnifiedDebugControlConfig = {
  maxSessions: 20,
  defaultRemotePort: 9000,
  enableRealtimeMonitoring: true,
  enableAdvancedBreakpoints: true,
  enableRemoteDebug: true,
  sessionTimeout: 60, // 분
  autoCleanup: true,
  logLevel: 'info',
  breakpointConfig: {
    maxBreakpoints: 100,
    enableConditionalBreakpoints: true,
    enableLogpoints: true,
    enableDataBreakpoints: true,
    enableExceptionBreakpoints: true,
    conditionTimeout: 5000,
    logpointTimeout: 3000
  }
};

const controlCenter = new UnifiedDebugControlCenter(config);
```

### 디버깅 세션 생성

```typescript
// 주문 처리 워크플로우 디버깅 세션
const orderSession = await controlCenter.createDebugSession(
  '주문 처리 디버깅',
  'order-processing-workflow',
  'order-12345',
  {
    enableRemoteDebug: true,
    remotePort: 9001,
    enableMonitoring: true
  }
);

console.log(`세션 생성: ${orderSession.id}`);
console.log(`원격 포트: ${orderSession.remotePort}`);
```

### 세션별 브레이크포인트 관리

```typescript
// 고액 주문 조건부 브레이크포인트
const highValueBreakpoint = await controlCenter.addSessionBreakpoint(
  orderSession.id,
  'conditional',
  {
    workflowId: 'order-processing-workflow',
    stepId: 'price-validation',
    lineNumber: 42
  },
  {
    condition: {
      expression: 'order.totalAmount > 1000000',
      language: 'javascript'
    },
    name: '고액 주문 검증',
    tags: ['high-value', 'security']
  }
);

// 결제 처리 로그포인트
const paymentLogpoint = await controlCenter.addSessionBreakpoint(
  orderSession.id,
  'logpoint',
  {
    workflowId: 'order-processing-workflow',
    stepId: 'payment-processing'
  },
  {
    logpoint: {
      message: '결제 처리: 주문 {orderId}, 금액 {amount}원',
      interpolations: ['orderId', 'amount'],
      level: 'info'
    },
    name: '결제 처리 로깅'
  }
);
```

### 디버깅 명령 실행

```typescript
// 세션 일시정지
await controlCenter.executeDebugCommand({
  type: 'pause',
  sessionId: orderSession.id
});

// 단계별 실행
await controlCenter.executeDebugCommand({
  type: 'step',
  sessionId: orderSession.id
});

// 세션 재개
await controlCenter.executeDebugCommand({
  type: 'resume',
  sessionId: orderSession.id
});
```

### 이벤트 리스너 설정

```typescript
// 디버깅 이벤트 모니터링
controlCenter.on('debugEvent', (event) => {
  console.log(`[${event.type}] 세션: ${event.sessionId}`);
  
  switch (event.type) {
    case 'sessionCreated':
      console.log('새 세션이 생성되었습니다:', event.data);
      break;
      
    case 'breakpointHit':
      console.log('브레이크포인트 히트:', event.data);
      // 자동 알림 또는 추가 처리
      break;
      
    case 'executionPaused':
      console.log('실행이 일시정지되었습니다');
      break;
      
    case 'sessionTerminated':
      console.log('세션이 종료되었습니다');
      break;
  }
});
```

### 통계 및 모니터링

```typescript
// 실시간 통계 조회
const stats = controlCenter.getDebugStatistics();
console.log(`활성 세션: ${stats.activeSessions}개`);
console.log(`총 브레이크포인트: ${stats.totalBreakpoints}개`);
console.log(`메모리 사용량: ${stats.memoryUsage}MB`);

// 활성 세션 목록
const sessions = controlCenter.getActiveSessions();
sessions.forEach(session => {
  console.log(`${session.name}: ${session.status}`);
  console.log(`  브레이크포인트: ${session.breakpointCount}개`);
  console.log(`  마지막 활동: ${session.lastActivity}`);
});

// 모든 브레이크포인트 현황
const breakpoints = controlCenter.getAllSessionBreakpoints();
console.log(`총 활성 브레이크포인트: ${breakpoints.length}개`);
```

## 실제 사용 시나리오

### 1. E-commerce 주문 처리 디버깅

```typescript
// 주문 처리 파이프라인 디버깅
const orderDebugSession = await controlCenter.createDebugSession(
  '주문 처리 파이프라인',
  'ecommerce-order-workflow',
  'order-batch-20241127'
);

// 고액 주문 특별 처리 브레이크포인트
await controlCenter.addSessionBreakpoint(
  orderDebugSession.id,
  'conditional',
  { workflowId: 'ecommerce-order-workflow', stepId: 'fraud-detection' },
  {
    condition: { expression: 'order.amount > 500000 && order.isFirstTime', language: 'javascript' },
    name: '고액 신규 고객 주문 검증'
  }
);

// 재고 부족 예외 처리
await controlCenter.addSessionBreakpoint(
  orderDebugSession.id,
  'exception',
  { workflowId: 'ecommerce-order-workflow', stepId: 'inventory-check' },
  {
    exceptionBreakpoint: {
      exceptionTypes: ['InsufficientStockError', 'InventoryLockError'],
      caught: true,
      uncaught: true
    },
    name: '재고 관련 예외 모니터링'
  }
);
```

### 2. 사용자 인증 시스템 디버깅

```typescript
// 보안 취약점 모니터링
const authDebugSession = await controlCenter.createDebugSession(
  '인증 보안 모니터링',
  'user-authentication-workflow'
);

// 로그인 시도 추적
await controlCenter.addSessionBreakpoint(
  authDebugSession.id,
  'logpoint',
  { workflowId: 'user-authentication-workflow', stepId: 'login-attempt' },
  {
    logpoint: {
      message: '로그인 시도 - IP: {clientIP}, 사용자: {username}, 실패횟수: {failureCount}',
      interpolations: ['clientIP', 'username', 'failureCount'],
      level: 'warn'
    },
    name: '로그인 시도 감사'
  }
);

// 계정 잠금 조건
await controlCenter.addSessionBreakpoint(
  authDebugSession.id,
  'conditional',
  { workflowId: 'user-authentication-workflow', stepId: 'account-lockout' },
  {
    condition: { expression: 'user.failedAttempts >= 5', language: 'javascript' },
    name: '계정 잠금 임계점'
  }
);
```

### 3. 데이터 파이프라인 성능 디버깅

```typescript
// 대용량 데이터 처리 모니터링
const pipelineSession = await controlCenter.createDebugSession(
  '데이터 파이프라인 성능 분석',
  'etl-data-pipeline'
);

// 처리 성능 임계점
await controlCenter.addSessionBreakpoint(
  pipelineSession.id,
  'conditional',
  { workflowId: 'etl-data-pipeline', stepId: 'batch-processing' },
  {
    condition: { expression: 'performance.processingTime > 300000', language: 'javascript' }, // 5분 초과
    name: '처리 시간 임계점 모니터링'
  }
);

// 메모리 사용량 추적
await controlCenter.addSessionBreakpoint(
  pipelineSession.id,
  'data',
  { workflowId: 'etl-data-pipeline', stepId: 'memory-intensive-operation' },
  {
    dataBreakpoint: {
      variablePath: 'system.memoryUsage',
      accessType: 'write'
    },
    name: '메모리 사용량 변화 추적'
  }
);
```

## 성능 최적화

### 메모리 관리
- 자동 세션 정리 (비활성 세션 탐지)
- 브레이크포인트 인덱싱으로 빠른 검색
- 이벤트 버퍼링으로 메모리 사용량 제어

### 네트워크 최적화
- WebSocket 연결 풀링
- 이벤트 배치 처리
- 압축된 데이터 전송

### 동시성 처리
- 세션별 독립적인 스레드 풀
- 비동기 브레이크포인트 처리
- 락-프리 데이터 구조 사용

## 보안 고려사항

### 접근 제어
- 세션별 권한 관리
- 브레이크포인트 수정 권한 제어
- 원격 디버깅 인증

### 데이터 보호
- 민감한 변수 값 마스킹
- 로그 데이터 암호화
- 네트워크 통신 보안

### 감사 로깅
- 모든 디버깅 활동 로깅
- 보안 이벤트 알림
- 규정 준수 리포팅

## 확장성

### 커스텀 디버거 통합
```typescript
class CustomDebugger {
  async integrate(controlCenter: UnifiedDebugControlCenter) {
    // 커스텀 디버깅 로직 통합
  }
}
```

### 플러그인 아키텍처
```typescript
interface DebugPlugin {
  name: string;
  version: string;
  initialize(controlCenter: UnifiedDebugControlCenter): Promise<void>;
  handleEvent(event: DebugEvent): Promise<void>;
}
```

### 분산 디버깅
- 마이크로서비스 간 디버깅 세션 동기화
- 분산 브레이크포인트 관리
- 클러스터 레벨 모니터링

## 테스트 결과

**통합 테스트 결과: 17/17 통과 ✅**

- ✅ 디버깅 세션 생성 및 관리
- ✅ 최대 세션 수 제한 검증
- ✅ 세션별 브레이크포인트 관리
- ✅ 디버깅 명령 실행 (pause/resume/step/terminate)
- ✅ 이벤트 시스템 동작 검증
- ✅ 통계 수집 및 모니터링
- ✅ 자동 정리 및 리소스 관리

## 결론

통합 디버깅 제어 센터는 Universal Workflow Engine의 복잡한 디버깅 요구사항을 효과적으로 해결하는 강력한 솔루션입니다. 

### 주요 장점

🎯 **통합 관리**: 모든 디버깅 기능을 하나의 중앙화된 인터페이스로 관리  
🔧 **확장성**: 다양한 워크플로우와 사용 사례에 대응 가능한 유연한 아키텍처  
📊 **실시간 모니터링**: 즉시 문제 감지 및 대응 가능한 실시간 시스템  
🌐 **원격 지원**: 네트워크를 통한 원격 디버깅으로 운영 환경 지원  
⚡ **고성능**: 최적화된 데이터 구조와 알고리즘으로 대규모 시스템 지원  
🔒 **보안**: 엔터프라이즈급 보안 기능으로 안전한 디버깅 환경 제공

이 시스템을 통해 개발자들은 복잡한 워크플로우 시스템을 효율적으로 디버깅하고, 문제를 신속하게 해결할 수 있습니다.