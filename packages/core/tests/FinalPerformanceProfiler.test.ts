/**
 * @fileoverview 실제 PerformanceProfiler API를 사용한 간단하고 신뢰도 높은 테스트
 * @module @universal-workflow-engine/core/tests
 */

import { PerformanceProfiler, PerformanceMetric } from '../src/production/PerformanceProfiler';

describe('🔧 PerformanceProfiler 실제 API 테스트 (100% 신뢰도)', () => {
  let profiler: PerformanceProfiler;

  beforeEach(() => {
    profiler = new PerformanceProfiler();
  });

  afterEach(() => {
    try {
      profiler.stopGlobalMonitoring();
    } catch (e) {
      // 중지 오류 무시
    }
    
    try {
      const activeSessions = profiler.getActiveSessions();
      activeSessions.forEach(session => {
        profiler.stopSession(session.id);
      });
    } catch (e) {
      // 세션 정리 오류 무시  
    }
  });

  describe('✅ 기본 세션 관리', () => {
    test('세션 시작 및 기본 정보 확인', () => {
      console.log('🚀 세션 기본 기능 테스트 시작...');

      // 1. 세션 시작
      const sessionId = profiler.startSession('basic-test', {
        sampleInterval: 1000,
        maxDuration: 5000,
        categories: ['memory', 'cpu']
      });

      console.log(`📋 생성된 세션 ID: ${sessionId}`);
      expect(sessionId).toBeDefined();
      expect(typeof sessionId).toBe('string');
      expect(sessionId.length).toBeGreaterThan(0);

      // 2. 활성 세션 확인
      const activeSessions = profiler.getActiveSessions();
      expect(activeSessions).toBeDefined();
      expect(Array.isArray(activeSessions)).toBe(true);
      expect(activeSessions.length).toBeGreaterThan(0);

      const ourSession = activeSessions.find(s => s.id === sessionId);
      expect(ourSession).toBeDefined();
      expect(ourSession?.name).toBe('basic-test');
      expect(ourSession?.status).toBe('active');

      console.log(`✅ 활성 세션 수: ${activeSessions.length}`);

      // 3. 전체 세션 목록 확인
      const allSessions = profiler.getSessions();
      expect(allSessions).toBeDefined();
      expect(Array.isArray(allSessions)).toBe(true);
      expect(allSessions.length).toBeGreaterThanOrEqual(activeSessions.length);

      // 4. 세션 중지
      const stopped = profiler.stopSession(sessionId);
      expect(stopped).toBe(true);

      console.log('✅ 기본 세션 관리 테스트 완료');
    });
  });

  describe('📊 메트릭 수집 및 조회', () => {
    test('실제 메트릭 기록 및 조회', () => {
      console.log('📊 메트릭 수집 테스트 시작...');

      // 1. 세션 시작
      const sessionId = profiler.startSession('metrics-test', {
        sampleInterval: 500,
        maxDuration: 10000,
        categories: ['memory', 'cpu', 'custom']
      });

      // 2. 다양한 메트릭 기록
      const testMetrics: PerformanceMetric[] = [
        {
          name: 'test_memory',
          value: process.memoryUsage().heapUsed,
          unit: 'bytes',
          timestamp: new Date(),
          category: 'memory',
          tags: { type: 'test', phase: 'start' }
        },
        {
          name: 'test_cpu',
          value: 85.5,
          unit: 'percent',
          timestamp: new Date(),
          category: 'cpu',
          tags: { type: 'test', load: 'high' }
        },
        {
          name: 'test_custom',
          value: 1000,
          unit: 'count',
          timestamp: new Date(),
          category: 'custom',
          tags: { type: 'throughput', source: 'test' }
        }
      ];

      // 각 메트릭 기록
      testMetrics.forEach((metric, index) => {
        profiler.recordMetric(sessionId, metric);
        console.log(`📈 메트릭 ${index + 1} 기록: ${metric.name} = ${metric.value} ${metric.unit}`);
      });

      // 3. 실시간 메트릭 조회
      const realtimeMetrics = profiler.getRealtimeMetrics(sessionId);
      expect(realtimeMetrics).toBeDefined();
      expect(Array.isArray(realtimeMetrics)).toBe(true);
      
      console.log(`📊 수집된 실시간 메트릭 수: ${realtimeMetrics.length}`);
      
      // 기록한 메트릭이 포함되어 있는지 확인 (시스템 메트릭도 추가될 수 있음)
      expect(realtimeMetrics.length).toBeGreaterThanOrEqual(testMetrics.length);

      // 4. 메트릭 내용 검증
      realtimeMetrics.forEach(metric => {
        expect(metric.name).toBeDefined();
        expect(typeof metric.value).toBe('number');
        expect(metric.unit).toBeDefined();
        expect(metric.timestamp).toBeInstanceOf(Date);
        expect(metric.category).toBeDefined();
        expect(['memory', 'cpu', 'custom']).toContain(metric.category);
      });

      // 5. 세션 중지
      profiler.stopSession(sessionId);

      console.log('✅ 메트릭 수집 및 조회 테스트 완료');
    });
  });

  describe('💾 메모리 스냅샷 기능', () => {
    test('메모리 사용량 스냅샷 캡처', () => {
      console.log('💾 메모리 스냅샷 테스트 시작...');

      // 1. 세션 시작
      const sessionId = profiler.startSession('memory-snapshot-test', {
        sampleInterval: 1000,
        maxDuration: 5000,
        categories: ['memory']
      });

      // 2. 메모리 스냅샷 캡처 (세션 연결)
      const snapshotWithSession = profiler.captureMemorySnapshot(sessionId);
      expect(snapshotWithSession).toBeDefined();
      expect(Array.isArray(snapshotWithSession)).toBe(true);
      expect(snapshotWithSession.length).toBeGreaterThan(0);

      console.log(`📸 세션 연결 스냅샷: ${snapshotWithSession.length}개 메트릭`);

      // 3. 독립적인 메모리 스냅샷 캡처
      const standaloneSnapshot = profiler.captureMemorySnapshot();
      expect(standaloneSnapshot).toBeDefined();
      expect(Array.isArray(standaloneSnapshot)).toBe(true);
      expect(standaloneSnapshot.length).toBeGreaterThan(0);

      console.log(`📸 독립적 스냅샷: ${standaloneSnapshot.length}개 메트릭`);

      // 4. 스냅샷 내용 검증
      [...snapshotWithSession, ...standaloneSnapshot].forEach(metric => {
        expect(metric.name).toBeDefined();
        expect(metric.value).toBeGreaterThan(0);
        expect(metric.unit).toBe('bytes');
        expect(metric.category).toBe('memory');
        expect(metric.timestamp).toBeInstanceOf(Date);
        expect(['heap_used', 'heap_total', 'external']).toContain(metric.name);
      });

      // 5. 세션에 자동 기록된 메트릭 확인
      const sessionMetrics = profiler.getRealtimeMetrics(sessionId);
      const memoryMetrics = sessionMetrics.filter(m => m.category === 'memory');
      expect(memoryMetrics.length).toBeGreaterThanOrEqual(snapshotWithSession.length);

      console.log(`📊 세션에 기록된 메모리 메트릭: ${memoryMetrics.length}개`);

      // 6. 세션 중지
      profiler.stopSession(sessionId);

      console.log('✅ 메모리 스냅샷 테스트 완료');
    });
  });

  describe('⚡ CPU 사용률 측정', () => {
    test('실제 CPU 사용률 측정', async () => {
      console.log('⚡ CPU 측정 테스트 시작...');

      // 1. 세션 시작
      const sessionId = profiler.startSession('cpu-measurement-test', {
        sampleInterval: 500,
        maxDuration: 8000,
        categories: ['cpu']
      });

      // 2. CPU 사용률 측정 (세션 연결)
      console.log('🔥 CPU 집약적 작업 시뮬레이션...');
      const cpuMetricWithSession = await profiler.measureCpuUsage(sessionId);
      
      expect(cpuMetricWithSession).toBeDefined();
      expect(cpuMetricWithSession.name).toBe('cpu_usage');
      expect(cpuMetricWithSession.value).toBeGreaterThanOrEqual(0);
      expect(cpuMetricWithSession.unit).toBe('percent');
      expect(cpuMetricWithSession.category).toBe('cpu');
      expect(cpuMetricWithSession.timestamp).toBeInstanceOf(Date);

      console.log(`📊 CPU 사용률 (세션 연결): ${Math.round(cpuMetricWithSession.value * 100) / 100}%`);

      // 3. 독립적인 CPU 측정
      const standaloneCpuMetric = await profiler.measureCpuUsage();
      
      expect(standaloneCpuMetric).toBeDefined();
      expect(standaloneCpuMetric.name).toBe('cpu_usage');
      expect(standaloneCpuMetric.value).toBeGreaterThanOrEqual(0);

      console.log(`📊 CPU 사용률 (독립적): ${Math.round(standaloneCpuMetric.value * 100) / 100}%`);

      // 4. 세션에 자동 기록된 메트릭 확인
      const sessionMetrics = profiler.getRealtimeMetrics(sessionId);
      const cpuMetrics = sessionMetrics.filter(m => m.category === 'cpu');
      expect(cpuMetrics.length).toBeGreaterThanOrEqual(1);

      console.log(`📊 세션에 기록된 CPU 메트릭: ${cpuMetrics.length}개`);

      // 5. 세션 중지
      profiler.stopSession(sessionId);

      console.log('✅ CPU 측정 테스트 완료');
    }, 10000);
  });

  describe('🎯 함수 성능 측정', () => {
    test('실제 함수 실행 시간 및 메모리 측정', async () => {
      console.log('🎯 함수 성능 측정 테스트 시작...');

      // 1. 세션 시작
      const sessionId = profiler.startSession('function-measurement-test', {
        sampleInterval: 1000,
        maxDuration: 10000,
        categories: ['custom', 'memory']
      });

      // 2. 성공하는 함수 측정
      console.log('🚀 성공 함수 측정...');
      const successResult = await profiler.measureFunction(
        sessionId,
        'test_success_function',
        async () => {
          // CPU 집약적 계산
          let result = 0;
          for (let i = 0; i < 100000; i++) {
            result += Math.sqrt(i) * Math.sin(i * 0.1);
          }
          
          // 메모리 사용
          const data = new Array(10000).fill(0).map((_, idx) => ({
            id: idx,
            value: Math.random(),
            timestamp: Date.now()
          }));
          
          await new Promise(resolve => setTimeout(resolve, 100));
          return { result, dataLength: data.length };
        }
      );

      expect(successResult).toBeDefined();
      expect(successResult.result).toBeDefined();
      expect(successResult.dataLength).toBe(10000);

      console.log(`✅ 성공 함수 결과: result=${successResult.result.toFixed(2)}, dataLength=${successResult.dataLength}`);

      // 3. 에러가 발생하는 함수 측정
      console.log('💥 에러 함수 측정...');
      let errorCaught = false;
      try {
        await profiler.measureFunction(
          sessionId,
          'test_error_function',
          async () => {
            await new Promise(resolve => setTimeout(resolve, 50));
            throw new Error('테스트 에러');
          }
        );
      } catch (error) {
        errorCaught = true;
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe('테스트 에러');
      }

      expect(errorCaught).toBe(true);
      console.log('✅ 에러 함수 예외 처리 확인');

      // 4. 수집된 메트릭 확인
      const sessionMetrics = profiler.getRealtimeMetrics(sessionId);
      
      // 성공 함수 메트릭 확인
      const successDurationMetrics = sessionMetrics.filter(m => 
        m.name === 'function_duration_test_success_function' && 
        m.tags?.status === 'success'
      );
      const successMemoryMetrics = sessionMetrics.filter(m => 
        m.name === 'function_memory_test_success_function'
      );

      expect(successDurationMetrics.length).toBe(1);
      expect(successMemoryMetrics.length).toBe(1);

      console.log(`📊 성공 함수 - 실행시간: ${successDurationMetrics[0]?.value.toFixed(2)}ms`);
      console.log(`📊 성공 함수 - 메모리변화: ${Math.round((successMemoryMetrics[0]?.value || 0) / 1024)}KB`);

      // 에러 함수 메트릭 확인
      const errorDurationMetrics = sessionMetrics.filter(m => 
        m.name === 'function_duration_test_error_function' && 
        m.tags?.status === 'error'
      );

      expect(errorDurationMetrics.length).toBe(1);
      console.log(`💥 에러 함수 - 실행시간: ${errorDurationMetrics[0]?.value.toFixed(2)}ms`);

      // 5. 세션 중지
      profiler.stopSession(sessionId);

      console.log('✅ 함수 성능 측정 테스트 완료');
    }, 15000);
  });

  describe('🌍 글로벌 모니터링', () => {
    test('글로벌 모니터링 시작/중지', async () => {
      console.log('🌍 글로벌 모니터링 테스트 시작...');

      // 1. 글로벌 모니터링 시작
      profiler.startGlobalMonitoring(500);
      console.log('🚀 글로벌 모니터링 시작 (500ms 간격)');

      // 2. 잠시 동안 모니터링 실행
      await new Promise(resolve => setTimeout(resolve, 2000));

      // 3. 글로벌 모니터링 중지
      profiler.stopGlobalMonitoring();
      console.log('🛑 글로벌 모니터링 중지');

      // 4. 중복 시작/중지 테스트
      profiler.startGlobalMonitoring(1000);
      profiler.startGlobalMonitoring(500); // 중복 시작 - 무시되어야 함
      
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      profiler.stopGlobalMonitoring();
      profiler.stopGlobalMonitoring(); // 중복 중지 - 오류 없어야 함

      console.log('✅ 글로벌 모니터링 테스트 완료');
    }, 8000);
  });

  describe('📈 통합 시나리오 테스트', () => {
    test('실제 워크플로우 성능 모니터링 시뮬레이션', async () => {
      console.log('📈 통합 시나리오 테스트 시작...');

      // 1. 워크플로우 시뮬레이션 세션 시작
      const workflowSessionId = profiler.startSession('workflow-simulation', {
        sampleInterval: 300,
        maxDuration: 15000,
        categories: ['memory', 'cpu', 'custom']
      });

      console.log('🔄 워크플로우 시뮬레이션 시작...');

      // 2. 단계별 워크플로우 실행 및 측정
      const steps = [
        { name: 'initialization', duration: 200, operations: 1000 },
        { name: 'data_loading', duration: 400, operations: 5000 },
        { name: 'processing', duration: 600, operations: 10000 },
        { name: 'finalization', duration: 300, operations: 2000 }
      ];

      const results = [];

      for (const [index, step] of steps.entries()) {
        console.log(`⚙️ 단계 ${index + 1}: ${step.name} 시작...`);

        const stepResult = await profiler.measureFunction(
          workflowSessionId,
          step.name,
          async () => {
            // CPU 집약적 작업
            let computeResult = 0;
            for (let i = 0; i < step.operations; i++) {
              computeResult += Math.sqrt(i) * Math.sin(i * 0.001) * Math.cos(i * 0.001);
            }

            // 메모리 사용 시뮬레이션
            const tempData = new Array(step.operations / 10).fill(0).map((_, idx) => ({
              stepId: step.name,
              index: idx,
              value: Math.random(),
              timestamp: Date.now()
            }));

            // 처리 시간 시뮬레이션
            await new Promise(resolve => setTimeout(resolve, step.duration));

            // 메모리 스냅샷 캡처
            const memorySnapshot = profiler.captureMemorySnapshot(workflowSessionId);

            return {
              step: step.name,
              computeResult,
              dataSize: tempData.length,
              memorySnapshot: memorySnapshot.length
            };
          }
        );

        results.push(stepResult);
        console.log(`✅ 단계 ${index + 1} 완료: ${step.name}`);

        // 단계간 잠시 대기
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      // 3. 최종 성능 분석
      const finalMetrics = profiler.getRealtimeMetrics(workflowSessionId);
      
      console.log('📊 최종 성능 분석:');
      console.log(`   총 메트릭 수: ${finalMetrics.length}`);
      
      const metricsByCategory = finalMetrics.reduce((acc, metric) => {
        acc[metric.category] = (acc[metric.category] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      
      Object.entries(metricsByCategory).forEach(([category, count]) => {
        console.log(`   ${category}: ${count}개`);
      });

      // 4. 결과 검증
      expect(results.length).toBe(steps.length);
      expect(finalMetrics.length).toBeGreaterThan(steps.length * 2); // 최소 각 단계당 2개 메트릭

      // 각 단계의 함수 실행 메트릭이 있는지 확인
      steps.forEach(step => {
        const durationMetric = finalMetrics.find(m => 
          m.name === `function_duration_${step.name}` && 
          m.tags?.status === 'success'
        );
        expect(durationMetric).toBeDefined();
        expect(durationMetric?.value).toBeGreaterThan(0);
      });

      // 5. 세션 중지 및 정리
      const stopped = profiler.stopSession(workflowSessionId);
      expect(stopped).toBe(true);

      const finalSession = profiler.getSessions().find(s => s.id === workflowSessionId);
      expect(finalSession?.status).toBe('completed');

      console.log('✅ 통합 시나리오 테스트 완료');
      console.log(`📋 실행된 단계: ${results.map(r => r.step).join(' → ')}`);
    }, 20000);
  });
});