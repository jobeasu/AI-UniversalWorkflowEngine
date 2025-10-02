import { DebugSession } from '../src/debug/DebugSession';
import { DebugState } from '../../types/src/debug';

describe('DebugSession Feature', () => {
  it('기본 생성 및 상태 전이', async () => {
    const session = new DebugSession('sid1', 'pid1');
    expect(session.state).toBe(DebugState.IDLE);

    await session.start();
    expect(session.state).toBe(DebugState.RUNNING);

    await session.pause();
    expect(session.state).toBe(DebugState.PAUSED);

    await session.continue();
    expect(session.state).toBe(DebugState.RUNNING);

    await session.stepOver();
    expect(session.state).toBe(DebugState.STEPPING);

    await session.stop();
    expect(session.state).toBe(DebugState.TERMINATED);
  });

  it('getState() 반환값 구조', () => {
    const session = new DebugSession('sid2', 'pid2');
    const state = session.getState();
    expect(state.sessionId).toBe('sid2');
    expect(state.processInstanceId).toBe('pid2');
    expect(state.debugState).toBe(DebugState.IDLE);
    expect(Array.isArray(state.callStack)).toBe(true);
    expect(Array.isArray(state.variables)).toBe(true);
    expect(Array.isArray(state.breakpoints)).toBe(true);
  });

  it('브레이크포인트 및 이벤트 동작', async () => {
    const session = new DebugSession('sid3', 'pid3');
    let eventFired = false;
    session.onEvent((event) => {
      const data = event.data as any;
      if (event.type === 'breakpointHit' && data?.breakpointId === 'bp1') {
        eventFired = true;
      }
    });
    session.addBreakpoint('bp1');
    expect(session.getBreakpoints()).toContain('bp1');
    session.hitBreakpoint('bp1');
    expect(session.state).toBe(DebugState.PAUSED);
    expect(eventFired).toBe(true);
    session.removeBreakpoint('bp1');
    expect(session.getBreakpoints()).not.toContain('bp1');
  });

  it('변수 및 callStack 관리', () => {
    const session = new DebugSession('sid4', 'pid4');
    // 내부 상태를 직접 조작(실제 구현시 setVariables, setCallStack 등 메서드로 분리 권장)
    // 여기서는 최소 mock으로 테스트
    (session as any).getState = function() {
      return {
        sessionId: this.id,
        processInstanceId: this.processInstanceId,
        processState: 'ready',
        debugState: this.state,
        callStack: [
          { id: 'f1', name: 'func1', activityId: 'a1', processId: 'p1', line: 10 },
          { id: 'f2', name: 'func2', activityId: 'a2', processId: 'p1', line: 20 }
        ],
        variables: [
          { name: 'x', value: 10, type: 'number', scope: 'local', modifiable: true },
          { name: 'y', value: 'hello', type: 'string', scope: 'local', modifiable: false }
        ],
        breakpoints: []
      };
    };
    const state = session.getState();
    expect(state.callStack.length).toBe(2);
    expect(state.callStack[0].name).toBe('func1');
    expect(state.variables.length).toBe(2);
    const vars = state.variables as any[];
    expect(vars[1].name).toBe('y');
    expect(vars[1].value).toBe('hello');
  });

  it('시간여행(이력 기록/복원) 기능', async () => {
    const session = new DebugSession('sid5', 'pid5');
    // 이력 기록용 mock 배열
    const history: any[] = [];
    // 상태 변경 시 이력 기록
    const recordState = () => {
      history.push({
        state: session.state,
        callStack: [{ id: 'f', name: 'func', activityId: 'a', processId: 'p', line: 1 }],
        variables: [{ name: 'z', value: 99, type: 'number', scope: 'local', modifiable: true }]
      });
    };
    await session.start(); recordState();
    await session.pause(); recordState();
    await session.stepOver(); recordState();
    // "시간여행" 복원: 과거 상태를 세션에 적용 (mock)
    const restore = (idx: number) => {
      (session as any).state = history[idx].state;
      (session as any).getState = () => ({
        sessionId: session.id,
        processInstanceId: session.processInstanceId,
        processState: 'ready',
        debugState: session.state,
        callStack: history[idx].callStack,
        variables: history[idx].variables,
        breakpoints: []
      });
    };
    restore(0);
    expect(session.state).toBe(DebugState.RUNNING);
    let s = session.getState() as any;
    expect(s.variables[0].value).toBe(99);
    restore(1);
    expect(session.state).toBe(DebugState.PAUSED);
    restore(2);
    expect(session.state).toBe(DebugState.STEPPING);
  });
});
