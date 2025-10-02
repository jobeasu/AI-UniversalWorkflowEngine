/**
 * @fileoverview 실제 워크플로우 실행을 검증하는 고신뢰도 테스트
 * @module @universal-workflow-engine/core/tests
 */

import { WorkflowEngine } from '../src/engine/WorkflowEngine';
import { WorkflowDefinition, ElementType, LogLevel, ProcessType } from '@universal-workflow-engine/types';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('🚀 실제 워크플로우 실행 검증 테스트', () => {
  let engine: WorkflowEngine;
  let testDataDir: string;

  beforeAll(async () => {
    // 테스트 데이터 디렉토리 생성
    testDataDir = path.join(process.cwd(), 'test-data');
    if (!fs.existsSync(testDataDir)) {
      fs.mkdirSync(testDataDir, { recursive: true });
    }
  });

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

  afterAll(async () => {
    // 테스트 데이터 정리
    if (fs.existsSync(testDataDir)) {
      fs.rmSync(testDataDir, { recursive: true, force: true });
    }
  });

  describe('🎯 실제 데이터 변환 워크플로우', () => {
    test('실제 CSV 데이터를 JSON으로 변환하는 워크플로우 실행', async () => {
      // 1. 실제 테스트 데이터 생성
      const csvData = `name,age,city
John,30,New York
Jane,25,Los Angeles
Bob,35,Chicago`;
      const csvPath = path.join(testDataDir, 'input.csv');
      const jsonPath = path.join(testDataDir, 'output.json');
      
      fs.writeFileSync(csvPath, csvData);

      // 2. 실제 데이터 변환 워크플로우 정의
      const dataTransformWorkflow: WorkflowDefinition = {
        id: 'csv-to-json-workflow',
        name: 'CSV to JSON Transformer',
        version: '1.0.0',
        processes: [
          {
            id: 'data-transform-process',
            name: 'Data Transform Process',
            isExecutable: true,
            processType: ProcessType.PRIVATE,
            elements: [
              {
                id: 'start-event',
                name: 'Start Data Transform',
                type: ElementType.EVENT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'read-csv-task',
                name: 'Read CSV File',
                type: ElementType.ACTIVITY,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'transform-data-task', 
                name: 'Transform Data to JSON',
                type: ElementType.ACTIVITY,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'save-json-task',
                name: 'Save JSON File',
                type: ElementType.ACTIVITY,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'end-event',
                name: 'End Data Transform',
                type: ElementType.EVENT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              }
            ],
            flows: [
              {
                id: 'flow-1',
                sourceRef: 'start-event',
                targetRef: 'read-csv-task',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'flow-2',
                sourceRef: 'read-csv-task', 
                targetRef: 'transform-data-task',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'flow-3',
                sourceRef: 'transform-data-task',
                targetRef: 'save-json-task',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'flow-4',
                sourceRef: 'save-json-task',
                targetRef: 'end-event',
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

      // 3. 워크플로우 배포
      const deployResult = await engine.deployWorkflow(dataTransformWorkflow);
      expect(deployResult.success).toBe(true);
      
      if (!deployResult.success) {
        fail(`워크플로우 배포 실패: ${deployResult.error.message}`);
      }

      // 4. 실제 워크플로우 실행
      const startResult = await engine.startProcess('data-transform-process', {
        inputFile: csvPath,
        outputFile: jsonPath,
        mode: 'sync'
      });

      expect(startResult.success).toBe(true);
      
      if (!startResult.success) {
        fail(`워크플로우 실행 실패: ${startResult.error.message}`);
      }

      // 5. 결과 파일이 실제로 생성되었는지 확인
      expect(fs.existsSync(jsonPath)).toBe(true);

      // 6. 변환된 데이터가 올바른지 검증
      const jsonContent = fs.readFileSync(jsonPath, 'utf-8');
      const parsedData = JSON.parse(jsonContent);
      
      expect(Array.isArray(parsedData)).toBe(true);
      expect(parsedData.length).toBe(3);
      expect(parsedData[0]).toEqual({
        name: 'John',
        age: 30,
        city: 'New York'
      });

      // 7. 프로세스 상태 확인
      if (startResult.success) {
        const processResult = await engine.getProcessInstance(startResult.value.id);
        expect(processResult.success).toBe(true);
        
        if (processResult.success) {
          expect(processResult.value.state).toBe('COMPLETED');
        }
      }
    }, 10000); // 10초 타임아웃

    test('실제 에러 상황에서의 복구 메커니즘 검증', async () => {
      // 1. 존재하지 않는 파일을 읽는 워크플로우
      const errorWorkflow: WorkflowDefinition = {
        id: 'error-handling-workflow',
        name: 'Error Handling Test',
        version: '1.0.0',
        processes: [
          {
            id: 'error-process',
            name: 'Error Process',
            isExecutable: true,
            processType: ProcessType.PRIVATE,
            elements: [
              {
                id: 'start',
                name: 'Start',
                type: ElementType.EVENT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'read-nonexistent-file',
                name: 'Read Non-existent File',
                type: ElementType.ACTIVITY,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'end',
                name: 'End',
                type: ElementType.EVENT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              }
            ],
            flows: [
              {
                id: 'flow-1',
                sourceRef: 'start',
                targetRef: 'read-nonexistent-file',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'flow-2',
                sourceRef: 'read-nonexistent-file',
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
      const deployResult = await engine.deployWorkflow(errorWorkflow);
      expect(deployResult.success).toBe(true);

      // 3. 에러가 발생하는 워크플로우 실행
      const startResult = await engine.startProcess('error-process', {
        inputFile: '/nonexistent/file.csv',
        mode: 'sync'
      });

      // 4. 에러 처리가 올바르게 되었는지 확인
      expect(startResult.success).toBe(false);
      expect(startResult.error).toBeDefined();

      // 5. 시스템이 여전히 안정적으로 작동하는지 확인
      const healthCheck = await engine.getWorkflow('error-handling-workflow');
      expect(healthCheck.success).toBe(true);
    });
  });

  describe('🔄 동시성 및 병렬 처리 검증', () => {
    test('10개 워크플로우 동시 실행 성능 및 안정성 검증', async () => {
      const startTime = Date.now();
      const concurrentCount = 10;
      const promises: Promise<any>[] = [];

      // 1. 실제 데이터 파일들 생성
      for (let i = 0; i < concurrentCount; i++) {
        const data = `id,value\n${i},${i * 100}`;
        const filePath = path.join(testDataDir, `concurrent_input_${i}.csv`);
        fs.writeFileSync(filePath, data);
      }

      // 2. 동시 실행용 워크플로우 정의
      const concurrentWorkflow: WorkflowDefinition = {
        id: 'concurrent-test-workflow',
        name: 'Concurrent Test Workflow',
        version: '1.0.0',
        processes: [
          {
            id: 'concurrent-process',
            name: 'Concurrent Process',
            isExecutable: true,
            processType: ProcessType.PRIVATE,
            elements: [
              {
                id: 'start',
                name: 'Start',
                type: ElementType.EVENT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'process-data',
                name: 'Process Data',
                type: ElementType.ACTIVITY,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'end',
                name: 'End',
                type: ElementType.EVENT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              }
            ],
            flows: [
              {
                id: 'flow-1',
                sourceRef: 'start',
                targetRef: 'process-data',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'flow-2',
                sourceRef: 'process-data',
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

      // 3. 워크플로우 배포
      const deployResult = await engine.deployWorkflow(concurrentWorkflow);
      expect(deployResult.success).toBe(true);

      // 4. 동시에 여러 프로세스 실행
      for (let i = 0; i < concurrentCount; i++) {
        const promise = engine.startProcess('concurrent-process', {
          inputFile: path.join(testDataDir, `concurrent_input_${i}.csv`),
          outputFile: path.join(testDataDir, `concurrent_output_${i}.json`),
          mode: 'async'
        });
        promises.push(promise);
      }

      // 5. 모든 프로세스 완료 대기
      const results = await Promise.all(promises);
      const endTime = Date.now();

      // 6. 모든 프로세스가 성공했는지 확인
      results.forEach((result, index) => {
        expect(result.success).toBe(true);
        if (!result.success) {
          console.error(`Process ${index} failed:`, result.error);
        }
      });

      // 7. 성능 검증 (동시 실행이 순차 실행보다 빨라야 함)
      const totalTime = endTime - startTime;
      console.log(`동시 실행 시간: ${totalTime}ms`);
      expect(totalTime).toBeLessThan(concurrentCount * 1000); // 각각 1초씩 걸린다면 10초, 동시 실행은 훨씬 빨라야 함

      // 8. 엔진이 여전히 안정적인지 확인
      const engineStatus = engine.isInitialized();
      expect(engineStatus).toBe(true);
    }, 30000); // 30초 타임아웃
  });

  describe('💾 메모리 사용량 실제 측정', () => {
    test('대용량 데이터 처리 시 메모리 사용량 및 누수 확인', async () => {
      // 1. 시작 시 메모리 사용량 측정
      const initialMemory = process.memoryUsage();
      console.log('초기 메모리 사용량:', initialMemory);

      // 2. 대용량 테스트 데이터 생성 (10,000 rows)
      const largeDataRows: string[] = ['id,name,email,phone,address'];
      for (let i = 0; i < 10000; i++) {
        largeDataRows.push(`${i},User${i},user${i}@test.com,555-${i.toString().padStart(4, '0')},Address ${i}`);
      }
      const largeData = largeDataRows.join('\n');
      const largeCsvPath = path.join(testDataDir, 'large_data.csv');
      fs.writeFileSync(largeCsvPath, largeData);

      // 3. 대용량 처리 워크플로우
      const largeDataWorkflow: WorkflowDefinition = {
        id: 'large-data-workflow',
        name: 'Large Data Processing',
        version: '1.0.0',
        processes: [
          {
            id: 'large-data-process',
            name: 'Large Data Process',
            isExecutable: true,
            processType: ProcessType.PRIVATE,
            elements: [
              {
                id: 'start',
                name: 'Start',
                type: ElementType.EVENT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'process-large-data',
                name: 'Process Large Data',
                type: ElementType.ACTIVITY,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'end',
                name: 'End',
                type: ElementType.EVENT,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              }
            ],
            flows: [
              {
                id: 'flow-1',
                sourceRef: 'start',
                targetRef: 'process-large-data',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
              },
              {
                id: 'flow-2',
                sourceRef: 'process-large-data',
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

      // 4. 워크플로우 배포 및 실행
      const deployResult = await engine.deployWorkflow(largeDataWorkflow);
      expect(deployResult.success).toBe(true);

      // 5. 처리 전 메모리 측정
      const beforeProcessMemory = process.memoryUsage();

      const startResult = await engine.startProcess('large-data-process', {
        inputFile: largeCsvPath,
        outputFile: path.join(testDataDir, 'large_output.json'),
        mode: 'sync'
      });

      expect(startResult.success).toBe(true);

      // 6. 처리 후 메모리 측정
      const afterProcessMemory = process.memoryUsage();

      // 7. 메모리 사용량 분석
      const memoryIncrease = {
        rss: afterProcessMemory.rss - beforeProcessMemory.rss,
        heapUsed: afterProcessMemory.heapUsed - beforeProcessMemory.heapUsed,
        heapTotal: afterProcessMemory.heapTotal - beforeProcessMemory.heapTotal,
        external: afterProcessMemory.external - beforeProcessMemory.external
      };

      console.log('메모리 증가량:', memoryIncrease);

      // 8. 메모리 사용량이 합리적인 범위인지 확인 (100MB 미만)
      expect(memoryIncrease.heapUsed).toBeLessThan(100 * 1024 * 1024);

      // 9. GC 강제 실행 후 메모리 누수 확인
      if (global.gc) {
        global.gc();
      }
      
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const afterGcMemory = process.memoryUsage();
      const memoryLeak = afterGcMemory.heapUsed - initialMemory.heapUsed;
      
      console.log('GC 후 메모리 누수량:', memoryLeak);
      
      // 10. 메모리 누수가 50MB 미만인지 확인
      expect(memoryLeak).toBeLessThan(50 * 1024 * 1024);
    }, 60000); // 60초 타임아웃
  });
});