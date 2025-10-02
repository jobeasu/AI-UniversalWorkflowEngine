# Universal Workflow Engine - 프로젝트 구조 정리 계획

## 📋 현재 문제점 분석

### 1. 중복된 폴더 구조
- `doc/` 와 `docs/` 폴더가 공존
- `src/` 와 `packages/core/src/` 폴더가 중복
- `tests/` 와 `packages/core/tests/` 폴더가 중복

### 2. 잘못된 위치의 파일들
- 루트에 테스트 파일들 (`test-integration.js`, `functional-test.js` 등)
- 루트에 분석 도구들 (`analyze-implementation.js` 등)
- 임시 파일들이 정리되지 않음 (`temp_phase5_plan.md` 등)

### 3. 문서 파일 분산
- 개발 계획 문서들이 여러 위치에 분산
- 설계 문서와 개발 로그가 혼재

## 🎯 정리 목표

1. **명확한 폴더 구조 확립**
2. **문서 체계화**
3. **테스트 파일 정리**
4. **개발 도구 정리**
5. **임시 파일 정리**

## 📁 새로운 프로젝트 구조

```
base프레임워크/
├── packages/                    # 모노레포 패키지들
│   ├── core/                   # 핵심 워크플로우 엔진
│   ├── types/                  # 공통 타입 정의
│   └── components/             # 추가 컴포넌트들
├── docs/                       # 모든 문서 통합
│   ├── architecture/           # 시스템 설계 문서
│   ├── development/            # 개발 계획 및 로그
│   ├── api/                   # API 문서
│   └── guides/                # 사용 가이드
├── tools/                      # 개발 도구 및 스크립트
│   ├── analysis/              # 분석 도구
│   ├── testing/               # 테스트 스크립트
│   └── build/                 # 빌드 스크립트
├── tests/                      # 통합 테스트
│   ├── integration/           # 통합 테스트
│   └── e2e/                   # E2E 테스트
├── config/                     # 설정 파일들
└── temp/                      # 임시 파일 (gitignore)
```

## 📝 이동 계획

### Phase 1: 문서 정리
1. `doc/` → `docs/architecture/` 통합
2. 개발 계획 문서들을 `docs/development/`로 이동
3. README 및 가이드 문서 정리

### Phase 2: 테스트 파일 정리
1. 루트의 테스트 파일들을 `tools/testing/`로 이동
2. 통합 테스트를 `tests/integration/`으로 정리

### Phase 3: 개발 도구 정리
1. 분석 스크립트들을 `tools/analysis/`로 이동
2. 설정 파일들을 `config/`로 이동

### Phase 4: 임시 파일 정리
1. `.history/` 폴더 정리
2. 임시 파일들을 `temp/` 폴더로 이동
3. `.gitignore` 업데이트

## 🔄 실행 순서

1. 새 폴더 구조 생성
2. 파일 이동 및 경로 수정
3. 설정 파일 업데이트
4. 문서 링크 수정
5. 테스트 및 검증