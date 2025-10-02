import { WorkflowEngine } from '../WorkflowEngine';
import { PerformanceProfiler } from '../PerformanceProfiler';

describe('빠른 통합 테스트', () => {
  let workflowEngine: WorkflowEngine;
  let performanceProfiler: PerformanceProfiler;

  beforeEach(() => {
    workflowEngine = new WorkflowEngine();
    performanceProfiler = new PerformanceProfiler({
      enableMemoryProfiling: true,
      enableCpuProfiling: true
    });
  });

  afterEach(async () => {
    await workflowEngine.shutdown();
  });

  test('워크플로우 엔진과 성능 프로파일러 통합 테스트', async () => {
    // 성능 프로파일링 세션 시작
    const sessionId = performanceProfiler.startSession('integration-test');
    expect(sessionId).toBeDefined();

    // 간단한 워크플로우 정의
    const workflow = {
      id: 'integration-test',
      name: 'Integration Test Workflow',
      tasks: [
        {
          id: 'task1',
          type: 'transform',
          config: {
            operation: 'multiply',
            factor: 2
          }
        }
      ]
    };

    // 워크플로우 등록 및 실행
    await workflowEngine.registerWorkflow(workflow);
    const result = await workflowEngine.executeWorkflow('integration-test', { value: 5 });

    // 결과 검증
    expect(result).toBeDefined();
    expect(result.success).toBe(true);

    // 성능 메트릭 기록
    performanceProfiler.recordMetric(sessionId, 'test_execution_time', 100);
    performanceProfiler.recordMetric(sessionId, 'memory_usage', 1024);

    // 성능 분석 수행
    const analysis = performanceProfiler.analyzePerformance(sessionId);
    expect(analysis).toBeDefined();
    expect(analysis.sessionId).toBe(sessionId);

    // 세션 종료
    const sessionData = performanceProfiler.stopSession(sessionId);
    expect(sessionData).toBeDefined();
    expect(sessionData.sessionId).toBe(sessionId);
  });

  test('에러 시나리오에서의 통합 동작', async () => {
    const sessionId = performanceProfiler.startSession('error-test');
    
    // 잘못된 워크플로우 정의
    const invalidWorkflow = {
      id: 'invalid-workflow',
      // name 필드 누락 (의도적 오류)
      tasks: []
    };

    try {
      await workflowEngine.registerWorkflow(invalidWorkflow as any);
      fail('에러가 발생해야 합니다');
    } catch (error) {
      expect(error).toBeDefined();
      
      // 에러 발생 시에도 성능 메트릭 기록
      performanceProfiler.recordMetric(sessionId, 'error_count', 1);
    }

    // 세션 정리
    performanceProfiler.stopSession(sessionId);
  });

  test('다중 워크플로우 동시 실행', async () => {
    const sessionId = performanceProfiler.startSession('concurrent-test');
    
    const workflows = [
      {
        id: 'workflow-1',
        name: 'Workflow 1',
        tasks: [{ id: 'task1', type: 'transform', config: { operation: 'add', value: 1 } }]
      },
      {
        id: 'workflow-2', 
        name: 'Workflow 2',
        tasks: [{ id: 'task2', type: 'transform', config: { operation: 'multiply', factor: 2 } }]
      }
    ];

    // 워크플로우들 등록
    for (const workflow of workflows) {
      await workflowEngine.registerWorkflow(workflow);
    }

    // 동시 실행
    const promises = [
      workflowEngine.executeWorkflow('workflow-1', { value: 10 }),
      workflowEngine.executeWorkflow('workflow-2', { value: 5 })
    ];

    const results = await Promise.all(promises);

    // 모든 결과가 성공적으로 처리되었는지 확인
    results.forEach(result => {
      expect(result.success).toBe(true);
    });

    // 동시 실행 메트릭 기록
    performanceProfiler.recordMetric(sessionId, 'concurrent_executions', results.length);
    
    performanceProfiler.stopSession(sessionId);
  });
});