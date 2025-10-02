import { AdvancedBreakpointManager } from './AdvancedBreakpointManager';
import {
  AdvancedBreakpoint,
  BreakpointLocation,
  BreakpointCondition,
  LogpointConfiguration,
  DataBreakpointConfiguration,
  ExceptionBreakpointConfiguration,
  BreakpointManagerConfig
} from '../../../types/src/advanced-breakpoint';

describe('AdvancedBreakpointManager Integration Tests', () => {
  let manager: AdvancedBreakpointManager;
  let config: BreakpointManagerConfig;

  beforeEach(() => {
    config = {
      enableConditionalBreakpoints: true,
      enableLogpoints: true,
      enableDataBreakpoints: true,
      enableExceptionBreakpoints: true,
      maxBreakpoints: 100,
      conditionTimeout: 5000,
      logpointTimeout: 3000
    };
    manager = new AdvancedBreakpointManager(config);
  });

  afterEach(() => {
    manager.clearAllBreakpoints();
  });

  describe('조건부 브레이크포인트', () => {
    test('조건부 브레이크포인트를 성공적으로 추가할 수 있어야 함', async () => {
      const location: BreakpointLocation = {
        workflowId: 'test-workflow',
        processId: 'test-process',
        stepId: 'test-step',
        lineNumber: 10
      };

      const condition: BreakpointCondition = {
        expression: 'x > 5',
        language: 'javascript',
        hitCount: 1
      };

      const breakpoint = await manager.addBreakpoint('conditional', location, {
        condition,
        name: 'Test conditional breakpoint'
      });

      expect(breakpoint.id).toBeDefined();
      expect(breakpoint.type).toBe('conditional');
      expect(breakpoint.location).toEqual(location);
      expect(breakpoint.condition).toEqual(condition);
      expect(breakpoint.state).toBe('verified');
    });

    test('조건부 브레이크포인트가 올바른 타입으로 생성되어야 함', async () => {
      const location: BreakpointLocation = {
        workflowId: 'test-workflow',
        stepId: 'test-step'
      };

      const breakpoint = await manager.addBreakpoint('conditional', location, {
        condition: {
          expression: 'x > 5',
          language: 'javascript'
        }
      });

      expect(breakpoint.type).toBe('conditional');
      expect(breakpoint.condition?.expression).toBe('x > 5');
      expect(breakpoint.condition?.language).toBe('javascript');
      expect(breakpoint.enabled).toBe(true);
    });
  });

  describe('로그포인트', () => {
    test('로그포인트를 성공적으로 추가할 수 있어야 함', async () => {
      const location: BreakpointLocation = {
        workflowId: 'test-workflow',
        stepId: 'log-step'
      };

      const logpoint: LogpointConfiguration = {
        message: 'Variable x = {x}',
        interpolations: ['x'],
        level: 'info',
        includeCallStack: true
      };

      const breakpoint = await manager.addBreakpoint('logpoint', location, {
        logpoint,
        name: 'Test logpoint'
      });

      expect(breakpoint.type).toBe('logpoint');
      expect(breakpoint.logpoint).toEqual(logpoint);
    });
  });

  describe('데이터 브레이크포인트', () => {
    test('데이터 브레이크포인트를 성공적으로 추가할 수 있어야 함', async () => {
      const location: BreakpointLocation = {
        workflowId: 'test-workflow',
        stepId: 'data-step'
      };

      const dataBreakpoint: DataBreakpointConfiguration = {
        variablePath: 'counter',
        accessType: 'write'
      };

      const breakpoint = await manager.addBreakpoint('data', location, {
        dataBreakpoint,
        name: 'Test data breakpoint'
      });

      expect(breakpoint.type).toBe('data');
      expect(breakpoint.dataBreakpoint).toEqual(dataBreakpoint);
    });
  });

  describe('예외 브레이크포인트', () => {
    test('예외 브레이크포인트를 성공적으로 추가할 수 있어야 함', async () => {
      const location: BreakpointLocation = {
        workflowId: 'test-workflow',
        stepId: 'exception-step'
      };

      const exceptionBreakpoint: ExceptionBreakpointConfiguration = {
        exceptionTypes: ['Error', 'TypeError'],
        caught: true,
        uncaught: true
      };

      const breakpoint = await manager.addBreakpoint('exception', location, {
        exceptionBreakpoint,
        name: 'Test exception breakpoint'
      });

      expect(breakpoint.type).toBe('exception');
      expect(breakpoint.exceptionBreakpoint).toEqual(exceptionBreakpoint);
    });
  });

  describe('브레이크포인트 관리', () => {
    test('여러 브레이크포인트를 추가하고 조회할 수 있어야 함', async () => {
      const locations = [
        { workflowId: 'workflow1', stepId: 'step1' },
        { workflowId: 'workflow1', stepId: 'step2' },
        { workflowId: 'workflow2', stepId: 'step1' }
      ];

      const breakpoints: AdvancedBreakpoint[] = [];
      for (const location of locations) {
        const breakpoint = await manager.addBreakpoint('line', location);
        breakpoints.push(breakpoint);
      }

      // 모든 브레이크포인트 조회
      const allBreakpoints = manager.getAllBreakpoints();
      expect(allBreakpoints).toHaveLength(3);

      // 특정 위치의 브레이크포인트 조회
      const locationBreakpoints = manager.getBreakpointsByLocation(locations[0]);
      expect(locationBreakpoints).toHaveLength(1);

      // 특정 브레이크포인트 조회
      const specificBreakpoint = manager.getBreakpoint(breakpoints[0].id);
      expect(specificBreakpoint).toBeDefined();
      expect(specificBreakpoint?.location.workflowId).toBe('workflow1');
    });

    test('브레이크포인트를 제거할 수 있어야 함', async () => {
      const location: BreakpointLocation = {
        workflowId: 'test-workflow',
        stepId: 'test-step'
      };

      const breakpoint = await manager.addBreakpoint('line', location);
      expect(manager.getAllBreakpoints()).toHaveLength(1);

      const removed = await manager.removeBreakpoint(breakpoint.id);
      expect(removed).toBe(true);
      expect(manager.getAllBreakpoints()).toHaveLength(0);
    });

    test('모든 브레이크포인트를 제거할 수 있어야 함', async () => {
      // 여러 브레이크포인트 추가
      for (let i = 0; i < 5; i++) {
        await manager.addBreakpoint('line', {
          workflowId: 'test-workflow',
          stepId: `step-${i}`
        });
      }

      expect(manager.getAllBreakpoints()).toHaveLength(5);

      const removedCount = manager.clearAllBreakpoints();
      expect(removedCount).toBe(5);
      expect(manager.getAllBreakpoints()).toHaveLength(0);
    });
  });

  describe('이벤트 시스템', () => {
    test('브레이크포인트 추가 시 이벤트가 발생해야 함', async () => {
      const eventPromise = new Promise((resolve) => {
        manager.on('breakpointAdded', (event) => {
          expect(event.type).toBe('added');
          expect(event.breakpoint).toBeDefined();
          expect(event.breakpoint.type).toBe('line');
          resolve(event);
        });
      });

      await manager.addBreakpoint('line', {
        workflowId: 'test-workflow',
        stepId: 'test-step'
      });

      await eventPromise;
    });
  });
});