/**
 * BPMN 프로세스 인스턴스 관리, 상태 머신 실행, 이벤트 처리, 트랜잭션 관리 테스트
 */
import { ProcessEngine } from '../src/engine/ProcessEngine';
import { ProcessDefinition, ProcessInstanceState, ProcessType } from '@universal-workflow-engine/types';

describe('ProcessEngine Feature', () => {
  let engine: ProcessEngine;

  beforeEach(() => {
    engine = new ProcessEngine({ maxConcurrentProcesses: 10 });
  });

  test('프로세스 인스턴스 생성 및 상태 관리', async () => {
    const processDef: ProcessDefinition = {
      id: 'proc1',
      name: '테스트 프로세스',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isExecutable: true,
      processType: ProcessType.PRIVATE,
      elements: [],
      flows: [],
      activities: [],
      events: [],
      gateways: [],
    };
    const result = await engine.startProcess(processDef, { foo: 'bar' });
    expect(result.success).toBe(true);
    if (result.success) {
      const instance = (result as any).value;
      expect(instance.state).toBe(ProcessInstanceState.Running);
      await engine.stopProcess(instance.id);
      expect(engine.getProcess(instance.id)).toBeNull();
    }
  });

  test('이벤트 처리 및 상태 변경', async () => {
    const processDef: ProcessDefinition = {
      id: 'proc2',
      name: '이벤트 프로세스',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isExecutable: true,
      processType: ProcessType.PRIVATE,
      elements: [],
      flows: [],
      activities: [],
      events: [],
      gateways: [],
    };
    const result = await engine.startProcess(processDef);
    expect(result.success).toBe(true);
    if (result.success) {
      const instance = (result as any).value;
      let stateChanged = false;
      engine.on('process:state:changed', (proc, oldState, newState) => {
        stateChanged = true;
        expect(newState).toBe(ProcessInstanceState.Cancelled);
      });
      await engine.stopProcess(instance.id);
      expect(stateChanged).toBe(true);
    }
  });
});
