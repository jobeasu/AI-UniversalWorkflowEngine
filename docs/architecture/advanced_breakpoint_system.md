# 고급 브레이크포인트 시스템 (Advanced Breakpoint System)

Universal Workflow Engine의 고급 디버깅 기능을 제공하는 포괄적인 브레이크포인트 시스템입니다.

## 개요

고급 브레이크포인트 시스템은 전통적인 라인 브레이크포인트를 넘어서, 조건부 중단, 로깅, 데이터 모니터링, 예외 처리 등의 고급 디버깅 기능을 제공합니다.

## 주요 기능

### 1. 조건부 브레이크포인트 (Conditional Breakpoints)
특정 조건이 만족될 때만 실행을 중단합니다.

```typescript
const condition: BreakpointCondition = {
  expression: 'order.totalAmount > 1000',
  language: 'javascript',
  hitCount: 3,
  hitCondition: 'greater'
};

const breakpoint = await manager.addBreakpoint('conditional', location, {
  condition,
  name: '고액 주문 브레이크포인트'
});
```

**특징:**
- JavaScript 표현식 지원
- 히트 카운트 조건 (equal, greater, multiple)
- 타임아웃 보호 (무한 루프 방지)
- 변수 스코프 액세스

### 2. 로그포인트 (Logpoints)
코드 실행을 중단하지 않고 로그를 출력합니다.

```typescript
const logpoint: LogpointConfiguration = {
  message: '사용자 {userId}에게 이메일 발송 - 상태: {status}',
  interpolations: ['userId', 'status'],
  level: 'info',
  includeCallStack: true,
  includeVariables: true
};

const breakpoint = await manager.addBreakpoint('logpoint', location, {
  logpoint,
  name: '이메일 발송 로그'
});
```

**특징:**
- 변수 보간 지원
- 다양한 로그 레벨 (info, warn, error, debug)
- 호출 스택 및 변수 정보 포함 옵션
- 논블로킹 실행

### 3. 데이터 브레이크포인트 (Data Breakpoints)
특정 변수의 값이 변경될 때 실행을 중단합니다.

```typescript
const dataBreakpoint: DataBreakpointConfiguration = {
  variablePath: 'inventory.products.stockQuantity',
  accessType: 'write',
  oldValue: null,
  newValue: null
};

const breakpoint = await manager.addBreakpoint('data', location, {
  dataBreakpoint,
  name: '재고 수량 모니터링'
});
```

**특징:**
- 읽기/쓰기/읽기+쓰기 액세스 타입
- 깊은 객체 경로 지원
- 이전/새 값 비교
- 조건부 데이터 브레이크포인트

### 4. 예외 브레이크포인트 (Exception Breakpoints)
특정 예외가 발생할 때 실행을 중단합니다.

```typescript
const exceptionBreakpoint: ExceptionBreakpointConfiguration = {
  exceptionTypes: ['PaymentError', 'NetworkTimeoutError'],
  caught: true,
  uncaught: true
};

const breakpoint = await manager.addBreakpoint('exception', location, {
  exceptionBreakpoint,
  name: '결제 예외 처리'
});
```

**특징:**
- 다중 예외 타입 지원
- 캐치된/캐치되지 않은 예외 구분
- 예외 조건 필터링
- 스택 트레이스 포함

## 시스템 아키텍처

### 핵심 컴포넌트

#### AdvancedBreakpointManager
- 모든 브레이크포인트의 생명주기 관리
- EventEmitter 기반 이벤트 시스템
- 성능 최적화된 브레이크포인트 검색

#### ConditionEvaluator
- JavaScript 표현식 평가
- 안전한 샌드박스 실행
- 타임아웃 보호

#### LogpointProcessor
- 로그 메시지 보간 및 포맷팅
- 다양한 출력 대상 지원
- 비동기 로깅 처리

### 타입 시스템

```typescript
// 브레이크포인트 위치
interface BreakpointLocation {
  workflowId: string;
  processId?: string;
  stepId?: string;
  lineNumber?: number;
  functionName?: string;
}

// 고급 브레이크포인트
interface AdvancedBreakpoint {
  id: string;
  type: BreakpointType;
  location: BreakpointLocation;
  state: BreakpointState;
  enabled: boolean;
  
  // 선택적 구성
  condition?: BreakpointCondition;
  logpoint?: LogpointConfiguration;
  dataBreakpoint?: DataBreakpointConfiguration;
  exceptionBreakpoint?: ExceptionBreakpointConfiguration;
  
  // 메타데이터
  createdAt: Date;
  updatedAt: Date;
  hitCount: number;
  lastHit?: Date;
  name?: string;
  description?: string;
  tags?: string[];
}
```

## 사용 방법

### 기본 설정

```typescript
import { AdvancedBreakpointManager } from './AdvancedBreakpointManager';

const config: BreakpointManagerConfig = {
  maxBreakpoints: 100,
  enableConditionalBreakpoints: true,
  enableLogpoints: true,
  enableDataBreakpoints: true,
  enableExceptionBreakpoints: true,
  conditionTimeout: 5000,
  logpointTimeout: 3000
};

const manager = new AdvancedBreakpointManager(config);
```

### 이벤트 리스너 설정

```typescript
manager.on('breakpointAdded', (event) => {
  console.log(`브레이크포인트 추가: ${event.breakpoint.id}`);
});

manager.on('breakpointHit', (event) => {
  console.log(`브레이크포인트 히트: ${event.breakpoint.id}`);
  console.log('히트 정보:', event.hitInfo);
});

manager.on('breakpointError', (event) => {
  console.error(`브레이크포인트 에러: ${event.error}`);
});
```

### 브레이크포인트 관리

```typescript
// 브레이크포인트 추가
const breakpoint = await manager.addBreakpoint('conditional', location, options);

// 브레이크포인트 조회
const bp = manager.getBreakpoint(breakpointId);
const allBps = manager.getAllBreakpoints();
const typeBps = manager.getBreakpointsByType('logpoint');

// 브레이크포인트 제거
await manager.removeBreakpoint(breakpointId);
const removedCount = manager.clearAllBreakpoints();
```

## 성능 최적화

### 인덱싱 시스템
- 위치 기반 빠른 검색
- 타입별 필터링
- 메모리 효율적인 저장

### 타임아웃 보호
```typescript
// 조건 평가 타임아웃
conditionTimeout: 5000, // 5초

// 로그포인트 처리 타임아웃  
logpointTimeout: 3000   // 3초
```

### 제한사항 관리
```typescript
// 최대 브레이크포인트 수 제한
maxBreakpoints: 100,

// 메모리 사용량 모니터링
// 자동 정리 기능
```

## 통합 테스트

시스템의 모든 주요 기능에 대한 포괄적인 테스트 스위트가 포함되어 있습니다:

```bash
# 통합 테스트 실행
npm test -- AdvancedBreakpointManager.integration.test.ts
```

**테스트 커버리지:**
- ✅ 조건부 브레이크포인트 생성 및 관리
- ✅ 로그포인트 메시지 처리
- ✅ 데이터 브레이크포인트 모니터링
- ✅ 예외 브레이크포인트 트리거
- ✅ 이벤트 시스템 동작
- ✅ 성능 제한사항
- ✅ 에러 처리

## 데모 실행

전체 시스템 기능을 시연하는 데모를 실행할 수 있습니다:

```typescript
import { runAdvancedBreakpointDemo } from './AdvancedBreakpointSystemDemo';

// 데모 실행
await runAdvancedBreakpointDemo();
```

## 실제 사용 시나리오

### 1. 워크플로우 디버깅
```typescript
// 특정 단계에서 데이터 검증
const validationBreakpoint = await manager.addBreakpoint('conditional', {
  workflowId: 'data-processing',
  stepId: 'validation'
}, {
  condition: {
    expression: 'data.errors && data.errors.length > 0',
    language: 'javascript'
  },
  name: '데이터 검증 에러 확인'
});
```

### 2. 성능 모니터링
```typescript
// 실행 시간 로깅
const performanceLogpoint = await manager.addBreakpoint('logpoint', {
  workflowId: 'heavy-computation',
  stepId: 'processing'
}, {
  logpoint: {
    message: '처리 시간: {executionTime}ms, 메모리: {memoryUsage}MB',
    interpolations: ['executionTime', 'memoryUsage'],
    level: 'info'
  },
  name: '성능 모니터링'
});
```

### 3. 오류 추적
```typescript
// 특정 오류 추적
const errorTrackingBreakpoint = await manager.addBreakpoint('exception', {
  workflowId: 'api-calls',
  stepId: 'external-service'
}, {
  exceptionBreakpoint: {
    exceptionTypes: ['TimeoutError', 'ConnectionError'],
    caught: false,
    uncaught: true
  },
  name: '외부 서비스 연결 오류'
});
```

## 확장성 및 커스터마이징

### 커스텀 조건 평가기
```typescript
class CustomConditionEvaluator extends ConditionEvaluator {
  // 도메인 특화 조건 평가 로직
  evaluateCustomCondition(expression: string, context: any): boolean {
    // 커스텀 구현
  }
}
```

### 커스텀 로그 프로세서
```typescript
class CustomLogpointProcessor extends LogpointProcessor {
  // 특화된 로그 출력 형식
  async processLogpoint(logpoint: LogpointConfiguration, context: any): Promise<string> {
    // 커스텀 구현
  }
}
```

## 보안 고려사항

### 표현식 실행 보안
- 안전한 표현식 평가 (eval 사용 금지)
- 타임아웃 기반 무한 루프 방지
- 제한된 컨텍스트 액세스

### 데이터 보호
- 민감한 데이터 마스킹
- 로그 출력 필터링
- 브레이크포인트 권한 관리

## 결론

고급 브레이크포인트 시스템은 Universal Workflow Engine의 디버깅 능력을 크게 향상시키는 강력한 도구입니다. 조건부 실행, 논블로킹 로깅, 데이터 모니터링, 예외 처리 등의 고급 기능을 통해 복잡한 워크플로우를 효과적으로 디버깅하고 모니터링할 수 있습니다.

주요 장점:
- 🎯 **정밀한 디버깅**: 조건부 브레이크포인트로 특정 상황만 포착
- 📊 **실시간 모니터링**: 로그포인트로 실행 중 상태 추적
- 🔍 **데이터 변경 추적**: 데이터 브레이크포인트로 상태 변화 모니터링  
- ⚡ **예외 처리**: 자동화된 오류 감지 및 분석
- 🔧 **유연한 관리**: 태그 기반 그룹화 및 이벤트 기반 알림