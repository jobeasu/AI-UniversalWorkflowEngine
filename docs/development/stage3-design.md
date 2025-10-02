## 📋 사용법 안내
각 프롬프트의 `[INPUT_REQUIRED]` 섹션에 사용자 입력을 채워넣어 사용하세요.
`[PREVIOUS_RESULT]` 섹션에는 이전 단계의 결과물을 참조하세요.



## 3단계: 테스트 코드 작성

### 3-1. 테스트 전략 및 계획 수립 프롬프트
```
[PREVIOUS_RESULT - 2단계 결과]
다음 구현된 코드를 기반으로 포괄적인 테스트 전략을 수립해주세요:

구현된 코드 구조: {2단계에서 구현된 전체 파일 구조와 주요 기능}

[INPUT_REQUIRED - 테스트 요구사항]
- 테스트 우선순위: {핵심 기능/보안/성능/전체}
- 커버리지 목표: {라인 커버리지 %/브랜치 커버리지 %}
- 테스트 환경: {로컬/CI/CD/운영과 유사한 환경}
- 자동화 수준: {완전 자동화/부분 자동화}

다음 구조로 테스트 계획을 수립하세요:

**1. 테스트 피라미드 전략**
```
       E2E Tests (5-10%)
       - 사용자 시나리오 기반
       - 전체 시스템 통합
       
    Integration Tests (15-25%)
    - API 레벨 테스트
    - 데이터베이스 연동
    - 외부 서비스 연동
    
   Unit Tests (65-80%)
   - 개별 메서드/함수
   - 비즈니스 로직
   - 도메인 모델
```

**2. 테스트 대상 분석**
| 컴포넌트/모듈 | 테스트 유형 | 우선순위 | 복잡도 | 테스트 케이스 수 | 도구/프레임워크 |
|---------------|-------------|----------|--------|------------------|-----------------|
| 도메인 모델 | Unit | High | Medium | 10-15 | JUnit5/Jest |
| 비즈니스 서비스 | Unit + Integration | High | High | 20-30 | |
| API 컨트롤러 | Integration | High | Medium | 15-20 | |
| 데이터 계층 | Integration | Medium | Low | 8-12 | |
| 유틸리티 | Unit | Low | Low | 5-8 | |

**3. 테스트 케이스 설계 전략**
- **등가 분할**: 입력값을 유효/무효 그룹으로 분할
- **경계값 분석**: 최소/최대/경계값 테스트
- **결정 테이블**: 복잡한 비즈니스 규칙 테스트
- **상태 전이**: 객체 상태 변화 테스트
- **예외 시나리오**: 오류 상황 처리 테스트

**4. 테스트 데이터 전략**
```
테스트 데이터 관리:
- Fixtures: 재사용 가능한 테스트 데이터
- Builders: 테스트 객체 생성 패턴
- Factories: 다양한 테스트 시나리오용 데이터
- Mock Data: 외부 의존성 시뮬레이션
```

**5. 테스트 파일 구조**
```
src/test/
├── unit/                 # 단위 테스트
│   ├── domain/
│   ├── service/
│   ├── repository/
│   └── util/
├── integration/          # 통합 테스트
│   ├── api/
│   ├── database/
│   └── external/
├── e2e/                  # E2E 테스트
├── performance/          # 성능 테스트
├── fixtures/             # 테스트 데이터
├── mocks/               # Mock 객체
└── utils/               # 테스트 유틸리티
```

**6. 테스트 도구 및 프레임워크**
- 단위 테스트: {JUnit5/Jest/PyTest/기타}
- Mock 프레임워크: {Mockito/Sinon/기타}
- 통합 테스트: {TestContainers/Supertest/기타}
- E2E 테스트: {Selenium/Cypress/Playwright/기타}
- 성능 테스트: {JMeter/Artillery/기타}

**7. 지속적 테스트 전략**
- CI/CD 파이프라인 통합
- 테스트 실행 최적화 (병렬 실행)
- 테스트 결과 리포팅
- 커버리지 추적 및 품질 게이트

이 계획을 바탕으로 체계적인 테스트 구현이 가능하도록 상세히 작성해주세요.
```

### 3-2. 테스트 코드 구현 프롬프트
```
[PREVIOUS_RESULT - 3-1단계 결과]
다음 테스트 계획에 따라 테스트 코드를 구현해주세요:

테스트 계획: {3-1단계에서 수립된 전체 테스트 계획}

[INPUT_REQUIRED - 구현 조건]
- 현재 구현 대상: {전체/특정 모듈/특정 테스트 유형}
- 구현 우선순위: {핵심 기능부터/의존성 순서/사용자 지정}
- 특별 요구사항: {특정 시나리오 집중/성능 테스트 포함/보안 테스트 강화}

다음 원칙에 따라 테스트 코드를 구현하세요:

**테스트 코드 작성 원칙:**
- **AAA 패턴**: Arrange(준비) - Act(실행) - Assert(검증)
- **Given-When-Then**: 시나리오 기반 명확한 구조
- **단일 책임**: 하나의 테스트는 하나의 동작만 검증
- **독립성**: 테스트 간 의존성 없음
- **반복성**: 언제 실행해도 동일한 결과
- **의미있는 이름**: 테스트 목적이 명확한 메서드명

**기술별 테스트 구현 가이드:**

[Java/Spring Boot 테스트]
```java
@DisplayName("사용자 서비스 테스트")
class UserServiceTest {
    
    @Mock
    private UserRepository userRepository;
    
    @InjectMocks
    private UserService userService;
    
    @Test
    @DisplayName("유효한 사용자 정보로 회원가입 시 성공한다")
    void createUser_WithValidUserInfo_ShouldSuccess() {
        // Given (준비)
        UserCreateRequest request = UserCreateRequest.builder()
            .email("test@example.com")
            .password("validPassword123!")
            .build();
        User savedUser = User.builder()
            .id(1L)
            .email("test@example.com")
            .build();
        when(userRepository.save(any(User.class))).thenReturn(savedUser);
        
        // When (실행)
        UserResponse result = userService.createUser(request);
        
        // Then (검증)
        assertThat(result.getEmail()).isEqualTo("test@example.com");
        assertThat(result.getId()).isNotNull();
        verify(userRepository).save(any(User.class));
    }
}
```

[Node.js/Express 테스트]
```javascript
describe('User Service', () => {
    describe('createUser', () => {
        it('should create user with valid information', async () => {
            // Given
            const userData = {
                email: 'test@example.com',
                password: 'validPassword123!'
            };
            const mockUser = { id: 1, ...userData };
            userRepository.save = jest.fn().mockResolvedValue(mockUser);
            
            // When
            const result = await userService.createUser(userData);
            
            // Then
            expect(result.email).toBe('test@example.com');
            expect(result.id).toBeDefined();
            expect(userRepository.save).toHaveBeenCalledWith(expect.objectContaining(userData));
        });
    });
});
```

**테스트 케이스 유형별 구현:**

**1. 단위 테스트**
- 정상 케이스: 유효한 입력으로 기대 결과 반환
- 경계값 테스트: 최소/최대/null/empty 값 처리
- 예외 케이스: 잘못된 입력에 대한 적절한 예외 발생
- 비즈니스 규칙: 도메인 로직의 올바른 동작

**2. 통합 테스트**
- API 엔드포인트 테스트
- 데이터베이스 연동 테스트
- 외부 서비스 연동 테스트 (Mock 사용)
- 트랜잭션 동작 테스트

**3. E2E 테스트**
- 사용자 워크플로우 테스트
- 주요 비즈니스 시나리오 테스트
- 브라우저 호환성 테스트 (웹 앱의 경우)

**4. 성능 테스트**
- 부하 테스트: 정상 부하에서의 성능
- 스트레스 테스트: 임계점 확인
- 스파이크 테스트: 급격한 부하 증가 대응

**테스트 헬퍼 및 유틸리티:**
- 테스트 데이터 빌더 패턴
- Mock 객체 팩토리
- 테스트 환경 설정 유틸리티
- 어설션 헬퍼 메서드

각 테스트 파일을 다음 형식으로 제공해주세요:
```
파일경로: src/test/unit/service/UserServiceTest.java
테스트 대상: UserService
테스트 시나리오: [회원가입, 로그인, 정보수정, 탈퇴]

[실제 테스트 코드]
```

모든 테스트가 독립적으로 실행 가능하고 의미있는 검증을 수행하도록 구현해주세요.
```

### 3-3. 테스트 검증 및 품질 확인 프롬프트
```
[PREVIOUS_RESULT - 3-2단계 결과]
다음 구현된 테스트 코드를 검증해주세요:

구현된 테스트 코드: {3-2단계에서 구현된 모든 테스트 파일들}

[INPUT_REQUIRED - 검증 기준]
- 커버리지 목표: {라인 커버리지 %/브랜치 커버리지 %/메서드 커버리지 %}
- 테스트 실행 시간 제한: {전체 테스트 수행 시간 상한}
- 품질 기준: {테스트 코드 품질 요구사항}

다음 검증을 수행하세요:

**1. 테스트 완전성 검증**
| 기능/모듈 | 단위테스트 | 통합테스트 | E2E테스트 | 커버리지(%) | 누락 시나리오 |
|-----------|------------|------------|-----------|-------------|---------------|
| 사용자 관리 | ✅ (15개) | ✅ (8개) | ✅ (3개) | 92% | |
| 인증/인가 | ✅ (12개) | ✅ (6개) | ✅ (2개) | 88% | |
| 주문 처리 | 🔄 (18/25개) | ❌ (0개) | ❌ (0개) | 65% | 결제 실패 시나리오 |
| ... | | | | | |

**2. 테스트 품질 분석**
```
커버리지 분석:
- 라인 커버리지: {실제값}% (목표: {목표값}%)
- 브랜치 커버리지: {실제값}% (목표: {목표값}%)
- 메서드 커버리지: {실제값}% (목표: {목표값}%)

미커버 영역:
- 파일: {파일명}, 라인: {라인번호}, 이유: {미커버 이유}
```

**3. 테스트 케이스 품질 평가**
| 테스트 클래스 | 케이스 수 | 어설션 품질 | 독립성 | 가독성 | 유지보수성 | 개선점 |
|---------------|-----------|-------------|--------|--------|------------|--------|
| UserServiceTest | 15 | A | A | B | A | 테스트명 개선 |
| OrderServiceTest | 20 | B | A | A | B | 중복 코드 제거 |
| ... | | | | | | |

**4. 테스트 실행 분석**
```
실행 시간 분석:
- 전체 실행 시간: {시간}
- 단위 테스트: {시간}
- 통합 테스트: {시간}
- E2E 테스트: {시간}

느린 테스트 식별:
- {테스트명}: {실행시간}초 (개선 필요)
```

**5. 테스트 안정성 검증**
```
플레이키 테스트 분석:
- 간헐적 실패 테스트: [목록]
- 환경 의존성 테스트: [목록]
- 타이밍 이슈 테스트: [목록]
```

**6. 결함 검출 능력 평가**
```
뮤테이션 테스트 결과:
- 뮤테이션 스코어: {점수}%
- 살아남은 뮤턴트: [상세 분석]
- 테스트 강화 필요 영역: [목록]
```

**7. 누락 테스트 분석**
| 카테고리 | 누락 시나리오 | 우선순위 | 추가 필요 테스트 수 | 예상 공수 |
|----------|---------------|----------|---------------------|-----------|
| 경계값 테스트 | null 입력 처리 | High | 5개 | 2시간 |
| 예외 처리 | 네트워크 오류 | Medium | 3개 | 1시간 |
| 보안 테스트 | SQL 인젝션 | High | 4개 | 3시간 |
| 성능 테스트 | 대용량 데이터 | Low | 2개 | 4시간 |

**8. 테스트 환경 검증**
- CI/CD 파이프라인 통합 상태
- 테스트 데이터 관리 적절성
- Mock 및 Stub 사용 적절성
- 테스트 격리 수준

**9. 개선 권고사항**
**즉시 수정 필요 (Critical):**
- [구체적인 개선사항과 수정 방법]

**우선 개선 권장 (High):**
- [구체적인 개선사항과 수정 방법]

**점진적 개선 (Medium/Low):**
- [구체적인 개선사항과 수정 방법]

**10. 종합 평가**
- 전체 테스트 완성도: {%}
- 테스트 품질 점수: {1-10점}
- 다음 단계(문서화) 진행 가능 여부
- 테스트 기반 배포 신뢰도

누락된 테스트가 있다면 해당 테스트 코드와 함께 제안해주세요.
```

---