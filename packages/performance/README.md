# @chatto/performance

Universal Workflow Engine의 성능 및 확장성 최적화 패키지입니다.

## 📋 개요

이 패키지는 시스템 성능 프로파일링, AI 기반 성능 최적화, 자동 확장성 관리 기능을 제공합니다.

## 🏗️ 아키텍처

### 핵심 컴포넌트

#### 1. PerformanceProfiler
- **목적**: 환경별 성능 특성 분석 및 프로파일링
- **기능**: 
  - 실시간 시스템 메트릭 수집
  - 성능 병목 지점 탐지
  - 환경 최적화 추천
  - 성능 프로필 생성

#### 2. PerformanceOptimizer  
- **목적**: AI 기반 성능 최적화
- **기능**:
  - 머신러닝 기반 최적화 규칙 학습
  - 자동 성능 튜닝 추천
  - 최적화 결과 학습 및 피드백
  - 실시간 성능 조정

#### 3. ScalabilityManager
- **목적**: 시스템 확장성 관리 및 자동 스케일링
- **기능**:
  - 자동 스케일링 (Scale Up/Down/Out/In)
  - 로드 밸런싱 최적화
  - 리소스 할당 관리
  - 워크로드 분산

## 🚀 사용법

### 기본 사용법

```typescript
import { 
    PerformanceProfiler, 
    PerformanceOptimizer, 
    ScalabilityManager 
} from '@chatto/performance';

// 1. 성능 프로파일러 생성 및 시작
const profiler = new PerformanceProfiler({
    samplingInterval: 1000, // 1초마다 메트릭 수집
    maxSamples: 1000,
    enableCpuProfiling: true,
    enableMemoryProfiling: true
});

await profiler.startProfiling();

// 2. 성능 최적화기 생성
const optimizer = new PerformanceOptimizer(profiler);

// 자동 최적화 활성화
optimizer.setAutoOptimization(true);

// 3. 확장성 관리자 생성
const scalabilityManager = new ScalabilityManager(profiler);

// 자동 스케일링 활성화
scalabilityManager.setAutoScaling(true);
```

### 이벤트 기반 모니터링

```typescript
// 성능 임계값 초과 시 알림
profiler.on('threshold-exceeded', (event) => {
    console.log(`임계값 초과: ${event.type} - ${event.current}%`);
});

// 최적화 추천 생성 시 알림
optimizer.on('recommendations-generated', (event) => {
    console.log('최적화 추천:', event.recommendations);
});

// 스케일링 완료 시 알림
scalabilityManager.on('scaling-completed', (event) => {
    console.log(`스케일링 완료: ${event.type}`);
});
```

### 수동 최적화

```typescript
// 성능 추천 생성
const recommendations = await optimizer.generateRecommendations();

// 첫 번째 추천 적용
if (recommendations.length > 0) {
    const result = await optimizer.applyRecommendation(recommendations[0]);
    console.log('최적화 결과:', result.success);
}

// 수동 스케일링
await scalabilityManager.executeManualScaling('scale-up', {
    resourceMultiplier: 1.5
});
```

## 📊 성능 메트릭

### 수집되는 메트릭

- **CPU**: 사용률, 코어 수, 주파수, 온도
- **메모리**: 총량, 사용량, 여유량, 사용률
- **디스크**: 용량, 사용량, IOPS
- **네트워크**: 송수신량, 지연시간
- **프로세스**: CPU 사용률, 메모리 사용량, 업타임

### 성능 프로필 구성

```typescript
interface PerformanceProfile {
    environment: string;
    capabilities: {
        maxConcurrentTasks: number;
        maxMemoryUsage: number;
        maxCpuUsage: number;
        networkBandwidth: number;
        diskThroughput: number;
    };
    recommendations: {
        batchSize: number;
        parallelismLevel: number;
        cacheSize: number;
        gcSettings: {
            heapSize: number;
            gcAlgorithm: string;
        };
    };
    bottlenecks: {
        cpu: boolean;
        memory: boolean;
        disk: boolean;
        network: boolean;
    };
    score: number; // 0-100 성능 점수
}
```

## 🤖 AI 최적화

### 최적화 규칙

시스템은 다음과 같은 최적화 규칙을 자동으로 학습하고 적용합니다:

- **CPU 최적화**: 병렬 처리 수준 조정, CPU 캐시 활용
- **메모리 최적화**: GC 튜닝, 메모리 풀 관리
- **응답시간 최적화**: 캐싱 전략, 비동기 처리

### 학습 메커니즘

```typescript
interface AILearningData {
    systemProfile: PerformanceProfile;
    appliedOptimizations: OptimizationResult[];
    outcomes: {
        successful: number;
        failed: number;
        averageImprovement: number;
    };
    patterns: {
        bestPractices: string[];
        antiPatterns: string[];
        environmentSpecific: Record<string, any>;
    };
}
```

## 📈 확장성 관리

### 스케일링 전략

- **Scale Up/Down**: 단일 인스턴스의 리소스 증감
- **Scale Out/In**: 인스턴스 수 증감
- **자동 스케일링**: 임계값 기반 자동 조정
- **로드 밸런싱**: 워크로드 최적 분산

### 스케일링 규칙

```typescript
interface ScalingRule {
    id: string;
    name: string;
    type: 'scale-up' | 'scale-down' | 'scale-out' | 'scale-in';
    conditions: {
        cpuThreshold?: number;
        memoryThreshold?: number;
        responseTimeThreshold?: number;
    };
    actions: {
        resourceMultiplier?: number;
        instanceCount?: number;
    };
    cooldownPeriod: number;
    enabled: boolean;
}
```

## 🔧 설정

### PerformanceProfiler 설정

```typescript
interface ProfilingConfig {
    samplingInterval: number; // 메트릭 수집 간격 (ms)
    maxSamples: number; // 최대 보관 샘플 수
    enableCpuProfiling: boolean;
    enableMemoryProfiling: boolean;
    enableDiskProfiling: boolean;
    enableNetworkProfiling: boolean;
    alertThresholds: {
        cpuUsage: number;
        memoryUsage: number;
        diskUsage: number;
        responseTime: number;
    };
}
```

### LoadBalancing 전략

```typescript
interface LoadBalancingStrategy {
    type: 'round-robin' | 'least-connections' | 'weighted' | 'adaptive';
    parameters: Record<string, any>;
    weights?: Record<string, number>;
}
```

## 📊 모니터링 및 대시보드

### 실시간 상태 조회

```typescript
// 현재 시스템 메트릭
const currentMetrics = profiler.currentMetrics;

// 리소스 상태
const resourceState = scalabilityManager.getResourceState();

// 스케일링 이력
const scalingHistory = scalabilityManager.getScalingHistory();

// 최적화 이력
const optimizationHistory = optimizer.getOptimizationHistory();
```

## 🧪 테스트

```bash
# 테스트 실행
npm test

# 테스트 + 커버리지
npm run test:coverage

# 테스트 감시 모드
npm run test:watch
```

## 📦 빌드

```bash
# 개발 빌드
npm run dev

# 프로덕션 빌드
npm run build

# 빌드 정리
npm run clean
```

## 🎯 성능 튜닝 팁

### 1. 프로파일링 최적화
- 샘플링 간격을 적절히 조정 (너무 짧으면 오버헤드 증가)
- 불필요한 프로파일링 비활성화
- 최대 샘플 수 제한

### 2. 자동 최적화 활용
- 초기에는 수동으로 몇 가지 최적화 적용하여 학습 데이터 축적
- 신뢰도가 높은 추천만 자동 적용
- 정기적으로 최적화 결과 검토

### 3. 스케일링 전략
- 쿨다운 기간을 적절히 설정하여 thrashing 방지
- 환경에 맞는 임계값 설정
- 비용과 성능의 균형 고려

## 🔍 문제 해결

### 일반적인 문제

1. **메트릭 수집 실패**
   - 시스템 권한 확인
   - 의존성 패키지 설치 확인

2. **높은 메모리 사용량**
   - maxSamples 값 조정
   - 샘플링 간격 증가

3. **스케일링 실패**
   - 리소스 제한 확인
   - 권한 설정 확인

## 📝 라이선스

MIT License

## 🤝 기여

이슈 리포트 및 풀 리퀘스트를 환영합니다.

---

**Universal Workflow Engine - Performance & Scalability Package**  
*고성능 워크플로우 실행을 위한 지능형 최적화 솔루션*