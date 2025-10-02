/**
 * Jest 테스트 설정 파일
 */

// Global test timeout 설정
jest.setTimeout(30000);

// Mock 전역 설정
global.console = {
    ...console,
    // 테스트 중 불필요한 로그 숨기기
    log: jest.fn(),
    debug: jest.fn(),
    warn: console.warn,
    error: console.error,
    info: jest.fn(),
};

// 환경 변수 설정
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'error';

// 테스트 후 정리
afterEach(() => {
    jest.clearAllMocks();
});

// 테스트 종료 후 전역 정리
afterAll(async () => {
    // 메모리 정리
    if (global.gc) {
        global.gc();
    }
});

// 테스트 실행 전 초기화
beforeAll(() => {
    // 시간대 설정
    process.env.TZ = 'UTC';
});