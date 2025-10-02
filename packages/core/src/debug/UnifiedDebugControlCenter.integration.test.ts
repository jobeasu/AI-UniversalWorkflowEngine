import { UnifiedDebugControlCenter } from './UnifiedDebugControlCenter';
import {
  UnifiedDebugControlConfig,
  DebugSession,
  DebugCommand,
  DebugStatistics
} from './UnifiedDebugControlCenter';
import { BreakpointLocation } from '../../../types/src/advanced-breakpoint';

describe('UnifiedDebugControlCenter Integration Tests', () => {
  let controlCenter: UnifiedDebugControlCenter;
  let config: UnifiedDebugControlConfig;

  beforeEach(() => {
    config = {
      maxSessions: 10,
      defaultRemotePort: 9000,
      enableRealtimeMonitoring: false, // 테스트에서는 비활성화
      enableAdvancedBreakpoints: true,
      enableRemoteDebug: false, // 테스트에서는 비활성화
      sessionTimeout: 30, // 30분
      autoCleanup: false, // 테스트에서는 비활성화
      logLevel: 'error', // 테스트 출력 최소화
      breakpointConfig: {
        maxBreakpoints: 50,
        enableConditionalBreakpoints: true,
        enableLogpoints: true,
        enableDataBreakpoints: true,
        enableExceptionBreakpoints: true,
        conditionTimeout: 3000,
        logpointTimeout: 2000
      }
    };

    controlCenter = new UnifiedDebugControlCenter(config);
  });

  afterEach(async () => {
    await controlCenter.shutdown();
  });

  describe('디버깅 세션 관리', () => {
    test('디버깅 세션을 생성할 수 있어야 함', async () => {
      const session = await controlCenter.createDebugSession(
        'Test Session',
        'test-workflow-1',
        'test-process-1'
      );

      expect(session.id).toBeDefined();
      expect(session.name).toBe('Test Session');
      expect(session.workflowId).toBe('test-workflow-1');
      expect(session.processId).toBe('test-process-1');
      expect(session.status).toBe('active');
      expect(session.breakpointCount).toBe(0);
    });

    test('최대 세션 수 제한이 작동해야 함', async () => {
      const maxSessions = config.maxSessions;
      
      // 최대 개수만큼 세션 생성
      const sessions = [];
      for (let i = 0; i < maxSessions; i++) {
        const session = await controlCenter.createDebugSession(
          `Session ${i}`,
          `workflow-${i}`
        );
        sessions.push(session);
      }

      expect(sessions).toHaveLength(maxSessions);

      // 추가 세션 생성 시도 - 에러가 발생해야 함
      await expect(
        controlCenter.createDebugSession('Overflow Session', 'overflow-workflow')
      ).rejects.toThrow('최대 세션 수 초과');
    });

    test('디버깅 세션을 종료할 수 있어야 함', async () => {
      const session = await controlCenter.createDebugSession(
        'Test Session',
        'test-workflow'
      );

      const activeSessions = controlCenter.getActiveSessions();
      expect(activeSessions).toHaveLength(1);

      const terminated = await controlCenter.terminateDebugSession(session.id);
      expect(terminated).toBe(true);

      const activeSessionsAfter = controlCenter.getActiveSessions();
      expect(activeSessionsAfter).toHaveLength(0);
    });

    test('활성 세션 목록을 조회할 수 있어야 함', async () => {
      await controlCenter.createDebugSession('Session 1', 'workflow-1');
      await controlCenter.createDebugSession('Session 2', 'workflow-2');
      await controlCenter.createDebugSession('Session 3', 'workflow-3');

      const sessions = controlCenter.getActiveSessions();
      expect(sessions).toHaveLength(3);
      
      const sessionNames = sessions.map(s => s.name);
      expect(sessionNames).toContain('Session 1');
      expect(sessionNames).toContain('Session 2');
      expect(sessionNames).toContain('Session 3');
    });

    test('특정 세션을 조회할 수 있어야 함', async () => {
      const session = await controlCenter.createDebugSession(
        'Specific Session',
        'specific-workflow'
      );

      const retrievedSession = controlCenter.getSession(session.id);
      expect(retrievedSession).toBeDefined();
      expect(retrievedSession?.name).toBe('Specific Session');
      expect(retrievedSession?.workflowId).toBe('specific-workflow');

      // 존재하지 않는 세션 조회
      const nonExistentSession = controlCenter.getSession('non-existent-id');
      expect(nonExistentSession).toBeUndefined();
    });
  });

  describe('브레이크포인트 관리', () => {
    test('세션별 브레이크포인트를 추가할 수 있어야 함', async () => {
      const session = await controlCenter.createDebugSession(
        'Breakpoint Session',
        'breakpoint-workflow'
      );

      const location: BreakpointLocation = {
        workflowId: 'breakpoint-workflow',
        stepId: 'test-step',
        lineNumber: 42
      };

      const breakpoint = await controlCenter.addSessionBreakpoint(
        session.id,
        'conditional',
        location,
        {
          condition: {
            expression: 'x > 10',
            language: 'javascript'
          },
          name: 'Test conditional breakpoint'
        }
      );

      expect(breakpoint).not.toBeNull();
      expect(breakpoint?.type).toBe('conditional');
      expect(breakpoint?.location.workflowId).toBe('breakpoint-workflow');

      // 세션의 브레이크포인트 카운트 확인
      const updatedSession = controlCenter.getSession(session.id);
      expect(updatedSession?.breakpointCount).toBe(1);
    });

    test('워크플로우가 일치하지 않는 브레이크포인트 추가를 거부해야 함', async () => {
      const session = await controlCenter.createDebugSession(
        'Mismatch Session',
        'workflow-a'
      );

      const location: BreakpointLocation = {
        workflowId: 'workflow-b', // 다른 워크플로우
        stepId: 'test-step'
      };

      await expect(
        controlCenter.addSessionBreakpoint(session.id, 'line', location)
      ).rejects.toThrow('브레이크포인트 위치가 세션의 워크플로우와 일치하지 않음');
    });

    test('모든 세션의 브레이크포인트를 조회할 수 있어야 함', async () => {
      const session1 = await controlCenter.createDebugSession('Session 1', 'workflow-1');
      const session2 = await controlCenter.createDebugSession('Session 2', 'workflow-2');

      await controlCenter.addSessionBreakpoint(session1.id, 'line', {
        workflowId: 'workflow-1',
        stepId: 'step-1'
      });

      await controlCenter.addSessionBreakpoint(session2.id, 'logpoint', {
        workflowId: 'workflow-2',
        stepId: 'step-1'
      }, {
        logpoint: {
          message: 'Log message',
          interpolations: [],
          level: 'info'
        }
      });

      const allBreakpoints = controlCenter.getAllSessionBreakpoints();
      expect(allBreakpoints).toHaveLength(2);
      
      const types = allBreakpoints.map(bp => bp.type);
      expect(types).toContain('line');
      expect(types).toContain('logpoint');
    });
  });

  describe('디버깅 명령 실행', () => {
    test('세션 일시정지 명령을 실행할 수 있어야 함', async () => {
      const session = await controlCenter.createDebugSession('Pause Session', 'pause-workflow');

      const command: DebugCommand = {
        type: 'pause',
        sessionId: session.id
      };

      const result = await controlCenter.executeDebugCommand(command);
      expect(result).toBe(true);

      const updatedSession = controlCenter.getSession(session.id);
      expect(updatedSession?.status).toBe('paused');
    });

    test('세션 재개 명령을 실행할 수 있어야 함', async () => {
      const session = await controlCenter.createDebugSession('Resume Session', 'resume-workflow');

      // 먼저 일시정지
      await controlCenter.executeDebugCommand({
        type: 'pause',
        sessionId: session.id
      });

      // 재개
      const resumeResult = await controlCenter.executeDebugCommand({
        type: 'resume',
        sessionId: session.id
      });

      expect(resumeResult).toBe(true);

      const updatedSession = controlCenter.getSession(session.id);
      expect(updatedSession?.status).toBe('active');
    });

    test('세션 종료 명령을 실행할 수 있어야 함', async () => {
      const session = await controlCenter.createDebugSession('Terminate Session', 'terminate-workflow');

      const command: DebugCommand = {
        type: 'terminate',
        sessionId: session.id
      };

      const result = await controlCenter.executeDebugCommand(command);
      expect(result).toBe(true);

      const terminatedSession = controlCenter.getSession(session.id);
      expect(terminatedSession).toBeUndefined();
    });

    test('존재하지 않는 세션에 대한 명령을 거부해야 함', async () => {
      const command: DebugCommand = {
        type: 'pause',
        sessionId: 'non-existent-session'
      };

      const result = await controlCenter.executeDebugCommand(command);
      expect(result).toBe(false);
    });
  });

  describe('디버깅 통계', () => {
    test('디버깅 통계를 조회할 수 있어야 함', async () => {
      // 여러 세션과 브레이크포인트 생성
      const session1 = await controlCenter.createDebugSession('Stats Session 1', 'stats-workflow-1');
      const session2 = await controlCenter.createDebugSession('Stats Session 2', 'stats-workflow-2');

      await controlCenter.addSessionBreakpoint(session1.id, 'line', {
        workflowId: 'stats-workflow-1',
        stepId: 'step-1'
      });

      await controlCenter.addSessionBreakpoint(session2.id, 'conditional', {
        workflowId: 'stats-workflow-2',
        stepId: 'step-1'
      }, {
        condition: {
          expression: 'true',
          language: 'javascript'
        }
      });

      const stats = controlCenter.getDebugStatistics();

      expect(stats.totalSessions).toBe(2);
      expect(stats.activeSessions).toBe(2);
      expect(stats.totalBreakpoints).toBe(2);
      expect(stats.uptime).toBeGreaterThanOrEqual(0);
      expect(stats.memoryUsage).toBeGreaterThan(0);
    });
  });

  describe('이벤트 시스템', () => {
    test('세션 생성 시 이벤트가 발생해야 함', async () => {
      const eventPromise = new Promise((resolve) => {
        controlCenter.on('debugEvent', (event) => {
          if (event.type === 'sessionCreated') {
            expect(event.sessionId).toBeDefined();
            expect(event.data).toBeDefined();
            resolve(event);
          }
        });
      });

      await controlCenter.createDebugSession('Event Session', 'event-workflow');
      await eventPromise;
    });

    test('세션 종료 시 이벤트가 발생해야 함', async () => {
      const session = await controlCenter.createDebugSession('Terminate Session', 'terminate-workflow');

      const eventPromise = new Promise((resolve) => {
        controlCenter.on('debugEvent', (event) => {
          if (event.type === 'sessionTerminated') {
            expect(event.sessionId).toBe(session.id);
            resolve(event);
          }
        });
      });

      await controlCenter.terminateDebugSession(session.id);
      await eventPromise;
    });

    test('실행 일시정지/재개 시 이벤트가 발생해야 함', async () => {
      const session = await controlCenter.createDebugSession('Event Session', 'event-workflow');
      
      let pauseEventReceived = false;
      let resumeEventReceived = false;

      controlCenter.on('debugEvent', (event) => {
        if (event.type === 'executionPaused' && event.sessionId === session.id) {
          pauseEventReceived = true;
        }
        if (event.type === 'executionResumed' && event.sessionId === session.id) {
          resumeEventReceived = true;
        }
      });

      await controlCenter.executeDebugCommand({
        type: 'pause',
        sessionId: session.id
      });

      await controlCenter.executeDebugCommand({
        type: 'resume',
        sessionId: session.id
      });

      // 이벤트 처리를 위한 짧은 대기
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(pauseEventReceived).toBe(true);
      expect(resumeEventReceived).toBe(true);
    });
  });

  describe('시스템 종료', () => {
    test('모든 세션을 정리하고 시스템을 종료할 수 있어야 함', async () => {
      // 여러 세션 생성
      await controlCenter.createDebugSession('Session 1', 'workflow-1');
      await controlCenter.createDebugSession('Session 2', 'workflow-2');
      await controlCenter.createDebugSession('Session 3', 'workflow-3');

      expect(controlCenter.getActiveSessions()).toHaveLength(3);

      await controlCenter.shutdown();

      expect(controlCenter.getActiveSessions()).toHaveLength(0);
    });
  });
});