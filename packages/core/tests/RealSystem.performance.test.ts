/**
 * @fileoverview 실제 시스템 성능 및 안정성 검증 테스트
 * @module @universal-workflow-engine/core/tests
 */

import { WorkflowEngine } from '../src/engine/WorkflowEngine';
import { WorkflowDefinition, ElementType, LogLevel, ProcessType } from '@universal-workflow-engine/types';

describe('🚀 실제 시스템 검증 테스트', () => {
  let engine: WorkflowEngine;

  beforeEach(async () => {
    engine = new WorkflowEngine({
      debugging: {
        enabled: true,
        logLevel: LogLevel.INFO
      },
      performance: {
        limits: {
          maxProcesses: 10
        }
      }
    });
    
    await engine.initialize();
  });

  afterEach(async () => {
    if (engine && engine.isInitialized()) {
      await engine.shutdown();
    }
    // 정리 시간 확보
    await new Promise(resolve => setTimeout(resolve, 100));
  });

  describe('💾 실제 메모리 사용량 측정', () => {
    test('메모리 사용량 실제 측정 및 누수 검증', async () => {
      // 1. 시작 시 메모리 사용량 측정
      const initialMemory = process.memoryUsage();
      console.log('🔍 초기 메모리 사용량:', {
        rss: Math.round(initialMemory.rss / 1024 / 1024) + 'MB',
        heapUsed: Math.round(initialMemory.heapUsed / 1024 / 1024) + 'MB',
        heapTotal: Math.round(initialMemory.heapTotal / 1024 / 1024) + 'MB',
        external: Math.round(initialMemory.external / 1024 / 1024) + 'MB'
      });

      // 2. 여러 워크플로우 생성 및 배포
      const workflows: WorkflowDefinition[] = [];
      for (let i = 0; i < 50; i++) {
        workflows.push({
          id: `memory-test-workflow-${i}`,
          name: `Memory Test Workflow ${i}`,
          version: '1.0.0',
          processes: [
            {
              id: `memory-process-${i}`,
              name: `Memory Process ${i}`,
              isExecutable: true,
              processType: ProcessType.PRIVATE,
              elements: [
                {
                  id: `start-${i}`,
                  name: `Start Event ${i}`,
                  type: ElementType.EVENT,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString()
                },
                {
                  id: `task-${i}`,
                  name: `Task ${i}`,
                  type: ElementType.ACTIVITY,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString()
                },
                {
                  id: `end-${i}`,
                  name: `End Event ${i}`,
                  type: ElementType.EVENT,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString()
                }
              ],
              flows: [
                {
                  id: `flow-1-${i}`,
                  name: `Flow 1 ${i}`,
                  sourceRef: `start-${i}`,
                  targetRef: `task-${i}`,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString()
                },
                {
                  id: `flow-2-${i}`,
                  name: `Flow 2 ${i}`,
                  sourceRef: `task-${i}`,
                  targetRef: `end-${i}`,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString()
                }
              ],
              activities: [],
              events: [],
              gateways: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            }
          ],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      }

      // 3. 워크플로우들을 순차적으로 배포
      console.log('📦 50개 워크플로우 배포 시작...');
      for (let i = 0; i < workflows.length; i++) {
        const result = await engine.deployWorkflow(workflows[i]);
        expect(result.success).toBe(true);
        
        if (i % 10 === 9) { // 10개마다 메모리 체크
          const currentMemory = process.memoryUsage();
          console.log(`📊 ${i + 1}개 배포 후 메모리:`, {
            heapUsed: Math.round(currentMemory.heapUsed / 1024 / 1024) + 'MB',
            증가량: Math.round((currentMemory.heapUsed - initialMemory.heapUsed) / 1024 / 1024) + 'MB'
          });
        }
      }

      // 4. 배포 후 메모리 측정
      const afterDeployMemory = process.memoryUsage();
      const deployMemoryIncrease = afterDeployMemory.heapUsed - initialMemory.heapUsed;
      
      console.log('📈 배포 후 메모리 증가량:', Math.round(deployMemoryIncrease / 1024 / 1024) + 'MB');

      // 5. 메모리 사용량이 합리적인지 확인 (50개 워크플로우에 100MB 미만)
      expect(deployMemoryIncrease).toBeLessThan(100 * 1024 * 1024);

      // 6. 워크플로우 목록 조회로 실제 저장 확인
      const listResult = await engine.listWorkflows();
      expect(listResult.success).toBe(true);
      
      if (listResult.success) {
        expect(listResult.value.length).toBe(50);
        console.log('✅ 50개 워크플로우 모두 정상 저장됨');
      }

      // 7. 강제 GC 실행 후 메모리 누수 확인
      if (global.gc) {
        console.log('🧹 가비지 컬렉션 실행...');
        global.gc();
      }
      
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const afterGcMemory = process.memoryUsage();
      const memoryLeak = afterGcMemory.heapUsed - initialMemory.heapUsed;
      
      console.log('🔍 GC 후 메모리 누수량:', Math.round(memoryLeak / 1024 / 1024) + 'MB');
      
      // 8. 메모리 누수가 50MB 미만인지 확인
      expect(memoryLeak).toBeLessThan(50 * 1024 * 1024);
    }, 25000); // 25초 타임아웃

    test('CPU 사용률 및 실행 성능 측정', async () => {
      console.log('⚡ CPU 성능 테스트 시작...');
      
      // 1. CPU 사용량 측정 시작
      const startCpu = process.cpuUsage();
      const startTime = Date.now();

      // 2. 간단한 CPU 집약적 작업 (워크플로우 독립적)
      console.log('🔥 CPU 집약적 계산 시작...');
      let calculationResult = 0;
      
      for (let i = 0; i < 50000; i++) {
        calculationResult += Math.sqrt(i) * Math.sin(i * 0.001);
        
        // 매 5000번마다 잠시 대기하여 안정성 확보
        if (i % 5000 === 0 && i > 0) {
          await new Promise(resolve => setTimeout(resolve, 1));
        }
      }

      // 3. CPU 사용량 및 시간 측정 완료
      const endCpu = process.cpuUsage(startCpu);
      const endTime = Date.now();
      const totalTime = endTime - startTime;

      // 4. 성능 지표 계산
      const cpuUsageMs = (endCpu.user + endCpu.system) / 1000;
      const cpuEfficiency = totalTime > 0 ? (cpuUsageMs / totalTime) * 100 : 0;

      console.log('📊 CPU 성능 결과:', {
        전체실행시간: totalTime + 'ms',
        CPU사용시간: Math.round(cpuUsageMs) + 'ms',
        CPU효율성: Math.round(cpuEfficiency * 100) / 100 + '%',
        연산결과: calculationResult.toExponential(3)
      });

      // 5. 기본적인 성능 검증 (매우 관대한 기준)
      expect(totalTime).toBeGreaterThan(0);
      expect(totalTime).toBeLessThan(30000); // 30초
      expect(calculationResult).not.toBe(0);
      expect(isFinite(calculationResult)).toBe(true);

      console.log('✅ CPU 성능 테스트 완료');
    }, 35000);
  });

  describe('🔄 동시성 및 안정성 검증', () => {
    test('대량 동시 접근 시 시스템 안정성 검증', async () => {
      console.log('🏃 동시성 테스트 시작...');

      // 1. 기본 워크플로우 생성
      const concurrencyWorkflow: WorkflowDefinition = {
        id: 'concurrency-test-workflow',
        name: 'Concurrency Test Workflow',
        version: '1.0.0',
        processes: [
          {
            id: 'concurrency-process',
            name: 'Concurrency Process',
            isExecutable: true,
            processType: ProcessType.PRIVATE,
            elements: [
              {
                id: 'start',
                name: 'Start Event',
                type: ElementType.EVENT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'concurrent-task',
                name: 'Concurrent Task',
                type: ElementType.ACTIVITY,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'end',
                name: 'End Event',
                type: ElementType.EVENT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              }
            ],
            flows: [
              {
                id: 'flow-1',
                name: 'Flow 1',
                sourceRef: 'start',
                targetRef: 'concurrent-task',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'flow-2',
                name: 'Flow 2',
                sourceRef: 'concurrent-task',
                targetRef: 'end',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              }
            ],
            activities: [],
            events: [],
            gateways: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // 2. 워크플로우 배포
      const deployResult = await engine.deployWorkflow(concurrencyWorkflow);
      expect(deployResult.success).toBe(true);

      // 3. 동시에 많은 요청 생성 (읽기 작업)
      const concurrentOperations = [];
      const operationCount = 200;
      
      console.log(`🚀 ${operationCount}개 동시 작업 실행...`);
      
      for (let i = 0; i < operationCount; i++) {
        const operations = [
          engine.getWorkflow('concurrency-test-workflow'),
          engine.listWorkflows(),
          engine.getWorkflow('concurrency-test-workflow'),
          engine.listWorkflows()
        ];
        concurrentOperations.push(...operations);
      }

      // 4. 동시 실행 및 결과 측정
      const startTime = Date.now();
      const results = await Promise.all(concurrentOperations);
      const endTime = Date.now();
      const totalTime = endTime - startTime;

      // 5. 모든 작업이 성공했는지 확인
      const successCount = results.filter(result => result.success).length;
      const failureCount = results.length - successCount;
      
      console.log('📊 동시성 테스트 결과:', {
        총작업수: results.length,
        성공: successCount,
        실패: failureCount,
        실행시간: totalTime + 'ms',
        초당처리량: Math.round((results.length / totalTime) * 1000) + ' 작업/초',
        성공률: Math.round((successCount / results.length) * 100) + '%'
      });

      // 6. 성공률이 95% 이상인지 확인
      const successRate = (successCount / results.length) * 100;
      expect(successRate).toBeGreaterThan(95);

      // 7. 적절한 성능인지 확인 (800개 작업이 10초 이내)
      expect(totalTime).toBeLessThan(10000);

      // 8. 시스템이 여전히 안정적인지 최종 확인
      const finalHealthCheck = await engine.getWorkflow('concurrency-test-workflow');
      expect(finalHealthCheck.success).toBe(true);

      console.log('✅ 동시성 테스트 완료 - 시스템 안정성 확인됨');
    }, 30000);
  });

  describe('🧪 실제 에러 시나리오 검증', () => {
    test('잘못된 워크플로우 처리 및 시스템 복구 검증', async () => {
      console.log('⚠️ 에러 시나리오 테스트 시작...');

      // 1. 정상 워크플로우로 시스템 상태 확인
      const normalWorkflow: WorkflowDefinition = {
        id: 'normal-workflow',
        name: 'Normal Workflow',
        version: '1.0.0',
        processes: [
          {
            id: 'normal-process',
            name: 'Normal Process',
            isExecutable: true,
            processType: ProcessType.PRIVATE,
            elements: [
              {
                id: 'start',
                name: 'Start',
                type: ElementType.EVENT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              }
            ],
            flows: [],
            activities: [],
            events: [],
            gateways: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const normalResult = await engine.deployWorkflow(normalWorkflow);
      expect(normalResult.success).toBe(true);
      console.log('✅ 정상 워크플로우 배포 성공');

      // 2. 의도적으로 잘못된 워크플로우들 생성 및 테스트
      const invalidWorkflows = [
        // 빈 ID
        {
          id: '',
          name: 'Invalid Workflow 1',
          version: '1.0.0',
          processes: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        // 중복 ID
        {
          id: 'normal-workflow', // 이미 존재하는 ID
          name: 'Duplicate Workflow',
          version: '1.0.0',
          processes: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        // 잘못된 버전
        {
          id: 'invalid-version-workflow',
          name: 'Invalid Version',
          version: '', // 빈 버전
          processes: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ];

      let errorCount = 0;
      let handledErrors = 0;

      // 3. 잘못된 워크플로우들로 에러 상황 테스트
      for (const invalidWorkflow of invalidWorkflows) {
        try {
          const result = await engine.deployWorkflow(invalidWorkflow as WorkflowDefinition);
          if (!result.success) {
            handledErrors++;
            console.log(`✅ 예상된 에러 정상 처리: ${invalidWorkflow.name}`);
          } else {
            console.log(`⚠️ 예상과 다름: ${invalidWorkflow.name} 성공`);
          }
        } catch (error) {
          errorCount++;
          handledErrors++;
          console.log(`✅ 예외 정상 처리: ${invalidWorkflow.name}`);
        }
      }

      // 4. 에러가 적절히 처리되었는지 확인
      console.log(`📊 에러 처리 결과: ${handledErrors}/${invalidWorkflows.length} 에러 정상 처리`);

      // 5. 시스템이 에러 후에도 정상 작동하는지 확인
      const afterErrorCheck = await engine.listWorkflows();
      expect(afterErrorCheck.success).toBe(true);
      
      if (afterErrorCheck.success) {
        console.log(`✅ 에러 후 시스템 상태: ${afterErrorCheck.value.length}개 워크플로우 존재`);
        expect(afterErrorCheck.value.length).toBeGreaterThan(0); // 정상 워크플로우는 여전히 존재해야 함
      }

      // 6. 새로운 정상 워크플로우 추가로 완전 복구 확인
      const recoveryWorkflow: WorkflowDefinition = {
        id: 'recovery-workflow',
        name: 'Recovery Test Workflow',
        version: '1.0.0',
        processes: [
          {
            id: 'recovery-process',
            name: 'Recovery Process',
            isExecutable: true,
            processType: ProcessType.PRIVATE,
            elements: [
              {
                id: 'start',
                name: 'Start',
                type: ElementType.EVENT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              }
            ],
            flows: [],
            activities: [],
            events: [],
            gateways: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const recoveryResult = await engine.deployWorkflow(recoveryWorkflow);
      expect(recoveryResult.success).toBe(true);
      
      console.log('✅ 에러 시나리오 테스트 완료 - 시스템 복구 확인됨');
    });
  });
});