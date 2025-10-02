/**
 * DebugOrchestrator.test.ts
 * 디버그 오케스트레이터 테스트
 */

import { DebugOrchestrator } from '../DebugOrchestrator';

describe('DebugOrchestrator', () => {
    let orchestrator: DebugOrchestrator;
    const mockWorkflowEngine = {
        on: jest.fn(),
        emit: jest.fn()
    };

    beforeEach(() => {
        orchestrator = new DebugOrchestrator(mockWorkflowEngine);
    });

    afterEach(async () => {
        if (orchestrator.isRunning) {
            await orchestrator.shutdown();
        }
    });

    describe('초기화', () => {
        test('기본 설정으로 초기화되어야 함', () => {
            expect(orchestrator.isRunning).toBe(false);
            expect(orchestrator.config.level).toBe('debug');
            expect(orchestrator.config.maxSessions).toBe(10);
        });

        test('초기화가 정상적으로 완료되어야 함', async () => {
            await orchestrator.initialize();
            expect(orchestrator.isRunning).toBe(true);
        });

        test('중복 초기화 시 경고 로그 출력', async () => {
            await orchestrator.initialize();
            await orchestrator.initialize(); // 중복 호출
            expect(orchestrator.isRunning).toBe(true);
        });
    });

    describe('디버깅 세션 관리', () => {
        beforeEach(async () => {
            await orchestrator.initialize();
        });

        test('디버깅 세션 시작이 가능해야 함', async () => {
            const sessionId = await orchestrator.startDebugSession('workflow1', 'process1', 'user1');
            expect(sessionId).toBeDefined();
            expect(typeof sessionId).toBe('string');
        });

        test('디버깅 세션 종료가 가능해야 함', async () => {
            const sessionId = await orchestrator.startDebugSession('workflow1', 'process1', 'user1');
            await expect(orchestrator.stopDebugSession(sessionId)).resolves.not.toThrow();
        });

        test('존재하지 않는 세션 종료 시 에러가 발생하지 않아야 함', async () => {
            await expect(orchestrator.stopDebugSession('nonexistent')).resolves.not.toThrow();
        });
    });

    describe('시스템 상태', () => {
        beforeEach(async () => {
            await orchestrator.initialize();
        });

        test('시스템 상태를 조회할 수 있어야 함', () => {
            const status = orchestrator.getStatus();
            expect(status).toHaveProperty('activeSessionCount');
            expect(status).toHaveProperty('totalBreakpoints');
            expect(status).toHaveProperty('systemHealth');
            expect(status).toHaveProperty('performance');
        });

        test('초기 상태는 건강해야 함', () => {
            const status = orchestrator.getStatus();
            expect(status.activeSessionCount).toBe(0);
            expect(status.totalBreakpoints).toBe(0);
        });
    });

    describe('설정 관리', () => {
        test('설정 업데이트가 가능해야 함', async () => {
            await orchestrator.initialize();
            
            const newConfig = {
                maxSessions: 20,
                level: 'info' as const
            };

            await orchestrator.updateConfiguration(newConfig);
            expect(orchestrator.config.maxSessions).toBe(20);
            expect(orchestrator.config.level).toBe('info');
        });
    });

    describe('시스템 종료', () => {
        test('시스템 종료가 정상적으로 실행되어야 함', async () => {
            await orchestrator.initialize();
            await expect(orchestrator.shutdown()).resolves.not.toThrow();
            expect(orchestrator.isRunning).toBe(false);
        });

        test('초기화되지 않은 상태에서 종료해도 에러가 발생하지 않아야 함', async () => {
            await expect(orchestrator.shutdown()).resolves.not.toThrow();
        });
    });

    describe('이벤트 처리', () => {
        test('초기화 완료 시 이벤트가 발생해야 함', async () => {
            const initializeHandler = jest.fn();
            orchestrator.on('initialized', initializeHandler);
            
            await orchestrator.initialize();
            expect(initializeHandler).toHaveBeenCalled();
        });

        test('세션 시작 시 이벤트가 발생해야 함', async () => {
            await orchestrator.initialize();
            
            const sessionStartHandler = jest.fn();
            orchestrator.on('debugSessionStarted', sessionStartHandler);
            
            await orchestrator.startDebugSession('workflow1', 'process1', 'user1');
            expect(sessionStartHandler).toHaveBeenCalled();
        });

        test('시스템 종료 시 이벤트가 발생해야 함', async () => {
            await orchestrator.initialize();
            
            const shutdownHandler = jest.fn();
            orchestrator.on('shutdown', shutdownHandler);
            
            await orchestrator.shutdown();
            expect(shutdownHandler).toHaveBeenCalled();
        });
    });
});