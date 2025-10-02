# Universal Workflow Engine - 추가 개발 계획서

## 📋 계획서 개요

**작성일**: 2025년 9월 25일  
**기준**: DEVELOPMENT_GAP_ANALYSIS_REPORT.md 분석 결과  
**목표**: 설계 문서와 현재 구현 간의 격차를 해결하기 위한 상세 구현 계획  

---

## 🎯 개발 우선순위별 파일 리스트

### 🔴 Phase 1: Critical Foundation (1-2주)
**목표**: 테스트 환경 수정 및 핵심 엔진 완성

#### 1.1 테스트 환경 수정
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `jest.config.js` | TypeScript 파싱 설정 수정 | Jest + TS 호환성 확보 | - |
| `babel.config.js` | Babel 설정 최적화 | TypeScript 트랜스파일 정상화 | jest.config.js |
| `tsconfig.json` | 컴파일 옵션 조정 | 테스트 환경 최적화 | - |

#### 1.2 핵심 엔진 완성
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/core/src/engine/ProcessEngine.ts` | BPMN 프로세스 실행 엔진 구현 | 워크플로우 실행 기반 제공 | WorkflowEngine.ts |
| `packages/core/src/error/ErrorHandler.ts` | 에러 처리 및 복구 시스템 | 안정적인 실행 환경 | Logger.ts |
| `packages/core/src/execution/ExecutionPlan.ts` | 실행 계획 수립 로직 | 효율적인 워크플로우 실행 | ProcessEngine.ts |
| `packages/core/src/execution/ExecutionContext.ts` | 실행 컨텍스트 관리 | 상태 추적 및 관리 | - |

#### 1.3 WorkflowEngine 메소드 완성
| 메소드명 | 구현 내용 | 목표 | 의존성 |
|----------|-----------|------|--------|
| `initialize()` | 엔진 초기화 로직 완성 | 시스템 부트스트랩 | PlatformAdapter |
| `deployWorkflow()` | 워크플로우 배포 구현 | 워크플로우 등록 및 검증 | ProcessEngine |
| `startProcess()` | 프로세스 실행 구현 | 워크플로우 인스턴스 생성 | ExecutionPlan |
| `cancelProcess()` | 프로세스 취소 구현 | 실행 중 프로세스 중단 | ExecutionContext |

---

### 🟡 Phase 2: Platform Infrastructure (2-4주)
**목표**: 멀티플랫폼 환경 지원 구현

#### 2.1 환경별 Infrastructure 구현
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/core/src/platform/ServerInfrastructure.ts` | Redis+Kafka+PostgreSQL 스택 | 서버 환경 최적화 | PlatformAdapter |
| `packages/core/src/platform/PCInfrastructure.ts` | ThreadPool+SQLite 스택 | PC 환경 최적화 | PlatformAdapter |
| `packages/core/src/platform/BrowserInfrastructure.ts` | WebWorkers+IndexedDB 스택 | 브라우저 환경 최적화 | PlatformAdapter |
| `packages/core/src/platform/MobileInfrastructure.ts` | 제한된 리소스 최적화 | 모바일 환경 지원 | PlatformAdapter |

#### 2.2 Infrastructure Factory 패턴
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/core/src/platform/InfrastructureFactory.ts` | 환경별 인프라 생성 팩토리 | 자동 환경 최적화 | 모든 Infrastructure 클래스 |
| `packages/core/src/platform/EnvironmentDetector.ts` | 실행 환경 감지 고도화 | 정확한 환경 식별 | - |
| `packages/core/src/platform/PerformanceProfiler.ts` | 환경별 성능 특성 분석 | 최적 설정 자동 선택 | EnvironmentDetector |

#### 2.3 Infrastructure 추상화 구현체
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/core/src/platform/workers/CeleryWorkerPool.ts` | Celery 기반 워커 풀 | 서버 환경 분산 처리 | ServerInfrastructure |
| `packages/core/src/platform/workers/ThreadPoolWorker.ts` | 멀티스레드 워커 풀 | PC 환경 병렬 처리 | PCInfrastructure |
| `packages/core/src/platform/workers/WebWorkerPool.ts` | 웹워커 기반 처리 | 브라우저 환경 처리 | BrowserInfrastructure |
| `packages/core/src/platform/queues/KafkaMessageQueue.ts` | Kafka 메시지 큐 | 대용량 메시지 처리 | ServerInfrastructure |
| `packages/core/src/platform/queues/MemoryQueue.ts` | 메모리 기반 큐 | 경량 메시지 처리 | PCInfrastructure |
| `packages/core/src/platform/queues/EventQueue.ts` | 브라우저 이벤트 큐 | DOM 이벤트 기반 처리 | BrowserInfrastructure |
| `packages/core/src/platform/storage/PostgreSQLDataStore.ts` | PostgreSQL 데이터 저장소 | 관계형 데이터 관리 | ServerInfrastructure |
| `packages/core/src/platform/storage/SQLiteDataStore.ts` | SQLite 데이터 저장소 | 로컬 데이터 관리 | PCInfrastructure |
| `packages/core/src/platform/storage/IndexedDBStore.ts` | IndexedDB 저장소 | 브라우저 데이터 관리 | BrowserInfrastructure |
| `packages/core/src/platform/cache/RedisClusterCache.ts` | Redis 클러스터 캐시 | 분산 캐시 시스템 | ServerInfrastructure |
| `packages/core/src/platform/cache/MemoryDictCache.ts` | 메모리 딕셔너리 캐시 | 로컬 캐시 시스템 | PCInfrastructure |
| `packages/core/src/platform/cache/LocalStorageCache.ts` | 브라우저 로컬 스토리지 | 브라우저 캐시 시스템 | BrowserInfrastructure |

---

### 🟡 Phase 3: Component System Enhancement (3-5주)
**목표**: 컴포넌트 생명주기 관리 완성

#### 3.1 ComponentRegistry 완성
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/core/src/component/ComponentLoader.ts` | 컴포넌트 동적 로딩 | 런타임 컴포넌트 로드 | ComponentRegistry |
| `packages/core/src/component/DependencyResolver.ts` | 의존성 해결 엔진 | 자동 의존성 관리 | ComponentRegistry |
| `packages/core/src/component/VersionManager.ts` | 컴포넌트 버전 관리 | 호환성 보장 | ComponentRegistry |
| `packages/core/src/component/SecurityScanner.ts` | 컴포넌트 보안 검사 | 안전한 컴포넌트 실행 | ComponentRegistry |

#### 3.2 AI 기반 컴포넌트 시스템
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/core/src/ai/ComponentRecommender.ts` | AI 기반 컴포넌트 추천 | 지능형 컴포넌트 선택 | ComponentRegistry |
| `packages/core/src/ai/PerformanceOptimizer.ts` | AI 성능 최적화 | 자동 성능 튜닝 | ExecutionContext |
| `packages/core/src/ai/WorkflowAnalyzer.ts` | 워크플로우 패턴 분석 | 최적화 제안 생성 | WorkflowEngine |

#### 3.3 기본 컴포넌트 세트
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/components/basic/DataTransform.ts` | 데이터 변환 컴포넌트 | 기본 데이터 처리 | IComponent |
| `packages/components/basic/Validator.ts` | 데이터 검증 컴포넌트 | 입력 검증 | IComponent |
| `packages/components/basic/Logger.ts` | 로깅 컴포넌트 | 실행 로그 기록 | IComponent |
| `packages/components/control/Condition.ts` | 조건 분기 컴포넌트 | 워크플로우 제어 | IComponent |
| `packages/components/control/Loop.ts` | 반복 실행 컴포넌트 | 루프 처리 | IComponent |
| `packages/components/control/Parallel.ts` | 병렬 실행 컴포넌트 | 동시 실행 | IComponent |
| `packages/components/integration/HttpClient.ts` | HTTP 요청 컴포넌트 | 외부 API 호출 | IComponent |
| `packages/components/integration/DatabaseClient.ts` | 데이터베이스 연결 | DB 작업 | IComponent |
| `packages/components/integration/FileSystem.ts` | 파일 시스템 작업 | 파일 I/O | IComponent |

---

### 🟢 Phase 4: Advanced Debugging System (4-8주)
**목표**: 실시간 디버깅 시스템 구현

#### 4.1 디버깅 제어 센터
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/debugger/src/DebugOrchestrator.ts` | 디버깅 총괄 제어기 | 통합 디버깅 관리 | - |
| `packages/debugger/src/DebugSessionManager.ts` | 디버깅 세션 관리 | 다중 세션 지원 | DebugOrchestrator |
| `packages/debugger/src/BreakpointController.ts` | 브레이크포인트 제어 | 동적 브레이크포인트 관리 | DebugSessionManager |
| `packages/debugger/src/WatchManager.ts` | 감시 변수 관리 | 실시간 변수 추적 | DebugSessionManager |

#### 4.2 고급 브레이크포인트 시스템
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/debugger/src/breakpoints/AdvancedBreakpoint.ts` | 고급 브레이크포인트 구현 | 조건부 브레이크포인트 | BreakpointController |
| `packages/debugger/src/breakpoints/ConditionalBreakpoint.ts` | 조건부 브레이크포인트 | 조건 기반 중단 | AdvancedBreakpoint |
| `packages/debugger/src/breakpoints/PerformanceBreakpoint.ts` | 성능 임계값 브레이크포인트 | 성능 기반 중단 | AdvancedBreakpoint |
| `packages/debugger/src/breakpoints/DataChangeBreakpoint.ts` | 데이터 변경 브레이크포인트 | 데이터 변화 감지 | AdvancedBreakpoint |

#### 4.3 실시간 제어 시스템
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/debugger/src/realtime/RealTimeController.ts` | 실시간 제어기 | 실행 중 제어 | DebugOrchestrator |
| `packages/debugger/src/realtime/ParameterInjector.ts` | 매개변수 주입기 | 런타임 파라미터 변경 | RealTimeController |
| `packages/debugger/src/realtime/DynamicReconfigurer.ts` | 동적 재구성기 | 실행 중 설정 변경 | RealTimeController |
| `packages/debugger/src/realtime/HotSwapper.ts` | 핫 스와핑 시스템 | 실행 중 컴포넌트 교체 | RealTimeController |

#### 4.4 시각화 시스템
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/debugger/src/visualization/VisualDebugger.ts` | 시각적 디버거 | GUI 기반 디버깅 | DebugOrchestrator |
| `packages/debugger/src/visualization/InteractiveCanvas.ts` | 상호작용 캔버스 | 워크플로우 시각화 | VisualDebugger |
| `packages/debugger/src/visualization/RealTimeDashboard.ts` | 실시간 대시보드 | 상태 모니터링 | VisualDebugger |
| `packages/debugger/src/visualization/ControlPanel.ts` | 제어 패널 | 디버깅 명령 UI | VisualDebugger |

---

### 🟢 Phase 5: User Interfaces (6-12주)
**목표**: 다양한 플랫폼 UI 구현

#### 5.1 CLI Interface
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/cli/src/WorkflowCLI.ts` | CLI 메인 인터페이스 | 명령줄 워크플로우 관리 | WorkflowEngine |
| `packages/cli/src/commands/DeployCommand.ts` | 워크플로우 배포 명령 | CLI 배포 기능 | WorkflowCLI |
| `packages/cli/src/commands/RunCommand.ts` | 워크플로우 실행 명령 | CLI 실행 기능 | WorkflowCLI |
| `packages/cli/src/commands/DebugCommand.ts` | 디버깅 명령 | CLI 디버깅 기능 | DebugOrchestrator |

#### 5.2 Web Interface
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/web/src/App.tsx` | React 메인 애플리케이션 | 웹 기반 워크플로우 관리 | - |
| `packages/web/src/components/WorkflowDesigner.tsx` | 시각적 워크플로우 디자이너 | 드래그앤드롭 에디터 | App.tsx |
| `packages/web/src/components/ExecutionMonitor.tsx` | 실행 상태 모니터 | 실시간 실행 추적 | App.tsx |
| `packages/web/src/components/DebugPanel.tsx` | 웹 디버깅 패널 | 브라우저 기반 디버깅 | DebugOrchestrator |

#### 5.3 Desktop Application
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/desktop/src/main.py` | PySide6 메인 앱 | 네이티브 데스크톱 앱 | - |
| `packages/desktop/src/widgets/WorkflowCanvas.py` | 워크플로우 캔버스 위젯 | 고성능 시각화 | main.py |
| `packages/desktop/src/widgets/PropertiesPanel.py` | 속성 패널 위젯 | 컴포넌트 설정 UI | main.py |
| `packages/desktop/src/widgets/DebugConsole.py` | 디버깅 콘솔 위젯 | 네이티브 디버깅 인터페이스 | main.py |

#### 5.4 VSCode Extension
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/vscode/src/extension.ts` | VSCode 확장 메인 | 에디터 통합 | - |
| `packages/vscode/src/providers/WorkflowProvider.ts` | 워크플로우 제공자 | 파일 탐색기 통합 | extension.ts |
| `packages/vscode/src/debug/WorkflowDebugAdapter.ts` | 디버깅 어댑터 | VSCode 디버깅 프로토콜 | extension.ts |
| `packages/vscode/src/views/WorkflowView.ts` | 워크플로우 뷰 | 사이드바 패널 | extension.ts |

#### 5.5 Mobile App
| 파일 경로 | 구현 내용 | 목표 | 의존성 |
|-----------|-----------|------|--------|
| `packages/mobile/lib/main.dart` | Flutter 메인 앱 | 크로스플랫폼 모바일 | - |
| `packages/mobile/lib/screens/workflow_list.dart` | 워크플로우 목록 화면 | 모바일 워크플로우 관리 | main.dart |
| `packages/mobile/lib/screens/execution_monitor.dart` | 실행 모니터 화면 | 모바일 실행 추적 | main.dart |
| `packages/mobile/lib/widgets/mini_debugger.dart` | 간소화 디버거 위젯 | 터치 기반 디버깅 | main.dart |

---

## 📊 구현 복잡도 및 예상 시간

### Phase별 예상 소요 시간

| Phase | 파일 수 | 예상 시간 | 복잡도 | 우선순위 |
|-------|---------|----------|--------|----------|
| **Phase 1** | 8개 | 1-2주 | 🔴 High | Critical |
| **Phase 2** | 19개 | 2-4주 | 🔴 High | High |
| **Phase 3** | 15개 | 3-5주 | 🟡 Medium | Medium |
| **Phase 4** | 16개 | 4-8주 | 🟡 Medium | Medium |
| **Phase 5** | 18개 | 6-12주 | 🟢 Low | Low |
| **전체** | **76개** | **16-31주** | - | - |

### 파일별 복잡도 분석

#### 🔴 고복잡도 파일 (4-8시간)
- `ProcessEngine.ts` - BPMN 실행 엔진 구현
- `InfrastructureFactory.ts` - 환경별 팩토리 패턴
- `ComponentRecommender.ts` - AI 기반 추천 시스템
- `VisualDebugger.ts` - 시각적 디버깅 시스템

#### 🟡 중복잡도 파일 (2-4시간)
- `ErrorHandler.ts` - 에러 처리 시스템
- `DependencyResolver.ts` - 의존성 해결 엔진
- `RealTimeController.ts` - 실시간 제어 시스템
- 각종 Infrastructure 구현체들

#### 🟢 저복잡도 파일 (1-2시간)
- 기본 컴포넌트들
- CLI 명령어들
- UI 컴포넌트들
- 단순 어댑터 클래스들

---

## 🔗 의존성 그래프

### 핵심 의존성 체인

```
WorkflowEngine
├── ProcessEngine ← ExecutionPlan ← ExecutionContext
├── ComponentRegistry ← ComponentLoader ← DependencyResolver
├── PlatformAdapter ← InfrastructureFactory ← [Platform]Infrastructure
└── ErrorHandler ← Logger
```

### 플랫폼 의존성 체인

```
InfrastructureFactory
├── ServerInfrastructure
│   ├── CeleryWorkerPool
│   ├── KafkaMessageQueue
│   ├── PostgreSQLDataStore
│   └── RedisClusterCache
├── PCInfrastructure
│   ├── ThreadPoolWorker
│   ├── MemoryQueue
│   ├── SQLiteDataStore
│   └── MemoryDictCache
└── BrowserInfrastructure
    ├── WebWorkerPool
    ├── EventQueue
    ├── IndexedDBStore
    └── LocalStorageCache
```

### 디버깅 의존성 체인

```
DebugOrchestrator
├── DebugSessionManager
│   ├── BreakpointController ← AdvancedBreakpoint
│   └── WatchManager
├── RealTimeController
│   ├── ParameterInjector
│   ├── DynamicReconfigurer
│   └── HotSwapper
└── VisualDebugger
    ├── InteractiveCanvas
    ├── RealTimeDashboard
    └── ControlPanel
```

---

## 📋 구현 체크리스트

### ✅ Phase 1 완료 조건
- [ ] Jest TypeScript 파싱 문제 해결
- [ ] WorkflowEngine 모든 메소드 구현 완료
- [ ] ProcessEngine 기본 BPMN 실행 기능
- [ ] ErrorHandler 기본 에러 처리 기능
- [ ] 모든 핵심 테스트 통과 (33개 이상)

### ✅ Phase 2 완료 조건
- [ ] 4개 환경별 Infrastructure 구현 완료
- [ ] InfrastructureFactory 자동 환경 선택
- [ ] 12개 Infrastructure 구현체 완성
- [ ] 환경별 성능 테스트 통과

### ✅ Phase 3 완료 조건
- [ ] ComponentRegistry 동적 로딩 기능
- [ ] DependencyResolver 자동 의존성 해결
- [ ] 9개 기본 컴포넌트 구현 완료
- [ ] AI 추천 시스템 기본 기능

### ✅ Phase 4 완료 조건
- [ ] DebugOrchestrator 통합 디버깅 관리
- [ ] 4종류 고급 브레이크포인트 구현
- [ ] 실시간 제어 시스템 구현
- [ ] 시각적 디버깅 인터페이스

### ✅ Phase 5 완료 조건
- [ ] CLI 인터페이스 완전 기능
- [ ] Web 인터페이스 (React) 완성
- [ ] Desktop 앱 (PySide6) 완성
- [ ] VSCode 확장 기본 기능
- [ ] Mobile 앱 (Flutter) 기본 기능

---

## 🚀 실행 전략

### 병렬 개발 전략
1. **Phase 1**: 순차 개발 (의존성 높음)
2. **Phase 2**: Infrastructure별 병렬 개발 가능
3. **Phase 3**: 컴포넌트별 병렬 개발 가능
4. **Phase 4**: 디버깅 모듈별 병렬 개발 가능
5. **Phase 5**: UI별 완전 병렬 개발 가능

### 리스크 관리
- **Jest 파싱 문제**: 최우선 해결
- **BPMN 복잡도**: 단계적 구현 (기본→고급)
- **플랫폼 호환성**: 환경별 테스트 필수
- **AI 구현**: 단순 규칙 기반으로 시작

### 품질 관리
- **코드 리뷰**: 각 Phase 완료 시 필수
- **테스트 커버리지**: 80% 이상 유지
- **성능 테스트**: Phase 2, 3 완료 시 필수
- **통합 테스트**: 각 Phase 완료 시 실행

---

**계획서 작성**: AI Assistant  
**기준 문서**: DEVELOPMENT_GAP_ANALYSIS_REPORT.md  
**다음 업데이트**: Phase 1 완료 후 세부 일정 조정