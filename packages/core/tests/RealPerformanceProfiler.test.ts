/**
 * @fileoverview 실제 PerformanceProfiler API를 사용한 신뢰도 100% 테스트
 * @module @universal-workflow-engine/core/tests
 */

import { PerformanceProfiler, PerformanceMetric } from '../src/production/PerformanceProfiler';

describe('🚀 실제 Performance Profiler 100% 신뢰도 테스트', () => {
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

  describe('💾 실제 메모리 모니터링 검증', () => {
    test('실제 메모리 사용량 측정 및 추적', async () => {
      console.log('🔍 실제 메모리 모니터링 시작...');

      // 1. 메모리 모니터링 세션 시작
      const sessionId = profiler.startSession('memory-monitoring-test', {
        sampleInterval: 100,
        maxDuration: 15000,
        categories: ['memory']
      });
      expect(sessionId).toBeDefined();

      // 2. 시작 시 메모리 상태 기록
      const initialMemory = process.memoryUsage();
      const initialMetric: PerformanceMetric = {
        name: 'initial_memory',
        value: initialMemory.heapUsed,
        unit: 'bytes',
        timestamp: new Date(),
        category: 'memory',
        tags: { phase: 'initial' }
      };
      profiler.recordMetric(sessionId, initialMetric);

      console.log('📊 초기 메모리 상태:', {
        rss: Math.round(initialMemory.rss / 1024 / 1024) + 'MB',
        heapUsed: Math.round(initialMemory.heapUsed / 1024 / 1024) + 'MB',
        heapTotal: Math.round(initialMemory.heapTotal / 1024 / 1024) + 'MB'
      });

      // 3. 실제 메모리를 사용하는 작업 수행
      const largeData: any[] = [];
      for (let i = 0; i < 50; i++) {
        // 각각 약 1MB의 데이터 생성
        const chunk = new Array(250000).fill(0).map((_, idx) => ({
          id: i * 250000 + idx,
          value: Math.random(),
          timestamp: Date.now(),
          data: `chunk_${i}_item_${idx}`
        }));
        largeData.push(chunk);

        // 10개마다 메모리 상태 기록
        if (i % 10 === 0) {
          const currentMemory = process.memoryUsage();
          const memoryMetric: PerformanceMetric = {
            name: `memory_checkpoint_${i/10}`,
            value: currentMemory.heapUsed,
            unit: 'bytes',
            timestamp: new Date(),
            category: 'memory',
            tags: { 
              phase: 'loading',
              iteration: i.toString(),
              increase: (currentMemory.heapUsed - initialMemory.heapUsed).toString()
            }
          };
          profiler.recordMetric(sessionId, memoryMetric);

          console.log(`📈 체크포인트 ${i/10 + 1}:`, {
            current: Math.round(currentMemory.heapUsed / 1024 / 1024) + 'MB',
            increase: Math.round((currentMemory.heapUsed - initialMemory.heapUsed) / 1024 / 1024) + 'MB'
          });
        }
      }

      // 4. 최종 메모리 상태 기록
      const finalMemory = process.memoryUsage();
      const finalMetric: PerformanceMetric = {
        name: 'final_memory',
        value: finalMemory.heapUsed,
        unit: 'bytes',
        timestamp: new Date(),
        category: 'memory',
        tags: { phase: 'final' }
      };
      profiler.recordMetric(sessionId, finalMetric);

      const memoryIncrease = finalMemory.heapUsed - initialMemory.heapUsed;
      console.log('📊 최종 메모리 증가량:', Math.round(memoryIncrease / 1024 / 1024) + 'MB');

      // 5. 수집된 메트릭 검증
      const sessionMetrics = profiler.getMetrics(sessionId);
      expect(sessionMetrics).toBeDefined();
      expect(sessionMetrics.length).toBeGreaterThan(5); // 최소 6개 메트릭 (initial + 5 checkpoints + final)

      console.log(`📊 수집된 메트릭 수: ${sessionMetrics.length}`);

      // 6. 메트릭 데이터 검증
      const memoryMetrics = sessionMetrics.filter(m => m.category === 'memory');
      expect(memoryMetrics.length).toBeGreaterThan(0);
      
      memoryMetrics.forEach(metric => {
        expect(metric.name).toBeDefined();
        expect(metric.value).toBeGreaterThan(0);
        expect(metric.unit).toBe('bytes');
        expect(metric.category).toBe('memory');
        expect(metric.timestamp).toBeInstanceOf(Date);
      });

      // 7. 메모리 해제
      largeData.length = 0;
      if (global.gc) {
        global.gc();
        await new Promise(resolve => setTimeout(resolve, 200));
      }

      const afterGcMemory = process.memoryUsage();
      const gcMetric: PerformanceMetric = {
        name: 'after_gc_memory',
        value: afterGcMemory.heapUsed,
        unit: 'bytes',
        timestamp: new Date(),
        category: 'memory',
        tags: { phase: 'cleanup' }
      };
      profiler.recordMetric(sessionId, gcMetric);

      const memoryLeak = afterGcMemory.heapUsed - initialMemory.heapUsed;
      console.log('🧹 GC 후 메모리 누수:', Math.round(memoryLeak / 1024 / 1024) + 'MB');

      // 8. 세션 종료 및 검증
      const stopped = profiler.stopSession(sessionId);
      expect(stopped).toBe(true);

      const sessions = profiler.getSessions();
      const session = sessions.find(s => s.id === sessionId);
      expect(session).toBeDefined();
      expect(session?.status).toBe('completed');

      // 9. 메모리 누수가 30MB 미만인지 확인
      expect(memoryLeak).toBeLessThan(30 * 1024 * 1024);

      console.log('✅ 실제 메모리 모니터링 검증 완료');
    }, 20000);
  });

  describe('⚡ 실제 CPU 성능 측정', () => {
    test('CPU 집약적 작업의 실제 성능 측정 및 분석', async () => {
      console.log('⚡ CPU 성능 측정 시작...');

      // 1. CPU 성능 모니터링 세션 시작
      const sessionId = profiler.startSession('cpu-performance-test', {
        sampleInterval: 50,
        maxDuration: 30000,
        categories: ['cpu']
      });

      // 2. 시작 시점 기록
      const startTime = Date.now();
      const startCpu = process.cpuUsage();

      const startMetric: PerformanceMetric = {
        name: 'cpu_test_start',
        value: startTime,
        unit: 'ms',
        timestamp: new Date(),
        category: 'cpu',
        tags: { phase: 'start' }
      };
      profiler.recordMetric(sessionId, startMetric);

      // 3. 실제 CPU 집약적 계산 수행
      let calculationResult = 0;
      const totalIterations = 1000000;
      
      console.log(`🔥 ${totalIterations.toLocaleString()}회 수학 계산 시작...`);

      for (let i = 0; i < totalIterations; i++) {
        calculationResult += Math.sqrt(i) * Math.sin(i * 0.01) * Math.cos(i * 0.01);

        // 매 100,000회마다 중간 성능 기록
        if (i % 100000 === 0 && i > 0) {
          const checkpointTime = Date.now();
          const checkpointCpu = process.cpuUsage(startCpu);

          const cpuMetric: PerformanceMetric = {
            name: `cpu_checkpoint_${i/100000}`,
            value: (checkpointCpu.user + checkpointCpu.system) / 1000, // 마이크로초를 밀리초로
            unit: 'ms',
            timestamp: new Date(),
            category: 'cpu',
            tags: {
              iteration: i.toString(),
              progress: `${Math.round((i / totalIterations) * 100)}%`,
              elapsed: (checkpointTime - startTime).toString()
            }
          };
          profiler.recordMetric(sessionId, cpuMetric);

          const progress = Math.round((i / totalIterations) * 100);
          console.log(`⏱️ 진행률 ${progress}% - 경과시간: ${checkpointTime - startTime}ms`);
        }
      }

      // 4. 종료 시점 기록
      const endTime = Date.now();
      const endCpu = process.cpuUsage(startCpu);
      const totalTime = endTime - startTime;
      const totalCpuTime = (endCpu.user + endCpu.system) / 1000;

      const endMetric: PerformanceMetric = {
        name: 'cpu_test_end',
        value: totalCpuTime,
        unit: 'ms',
        timestamp: new Date(),
        category: 'cpu',
        tags: {
          phase: 'end',
          total_time: totalTime.toString(),
          cpu_time: totalCpuTime.toString(),
          efficiency: ((totalCpuTime / totalTime) * 100).toString(),
          ops_per_sec: (totalIterations / (totalTime / 1000)).toString(),
          result: calculationResult.toExponential(3)
        }
      };
      profiler.recordMetric(sessionId, endMetric);

      // 5. 성능 지표 계산 및 출력
      const cpuEfficiency = (totalCpuTime / totalTime) * 100;
      const operationsPerSecond = totalIterations / (totalTime / 1000);

      console.log('📊 CPU 성능 결과:', {
        총실행시간: totalTime + 'ms',
        CPU사용시간: Math.round(totalCpuTime) + 'ms',
        CPU효율성: Math.round(cpuEfficiency * 100) / 100 + '%',
        초당연산수: Math.round(operationsPerSecond).toLocaleString() + ' ops/sec',
        계산결과: calculationResult.toExponential(3)
      });

      // 6. 수집된 메트릭 검증
      const sessionMetrics = profiler.getMetrics(sessionId);
      expect(sessionMetrics).toBeDefined();
      expect(sessionMetrics.length).toBeGreaterThan(10); // start + 10 checkpoints + end

      const cpuMetrics = sessionMetrics.filter(m => m.category === 'cpu');
      expect(cpuMetrics.length).toBeGreaterThan(0);

      console.log(`📊 수집된 CPU 메트릭 수: ${cpuMetrics.length}`);

      // 7. 성능 기준 검증
      expect(totalTime).toBeLessThan(30000); // 30초 이내 완료
      expect(totalCpuTime).toBeGreaterThan(0); // 실제 CPU 사용
      expect(operationsPerSecond).toBeGreaterThan(10000); // 최소 초당 1만 연산

      // 8. 세션 종료
      const stopped = profiler.stopSession(sessionId);
      expect(stopped).toBe(true);

      console.log('✅ CPU 성능 측정 완료');
    }, 45000);
  });

  describe('🔄 동시 세션 관리 검증', () => {
    test('다중 세션 동시 실행 및 관리', async () => {
      console.log('🔄 다중 세션 테스트 시작...');

      // 1. 여러 세션 동시 시작
      const sessionIds: string[] = [];
      const sessionCount = 5;

      for (let i = 0; i < sessionCount; i++) {
        const sessionId = profiler.startSession(`multi-session-${i}`, {
          sampleInterval: 200,
          maxDuration: 10000,
          categories: ['memory', 'cpu']
        });
        sessionIds.push(sessionId);
      }

      expect(sessionIds.length).toBe(sessionCount);
      console.log(`🚀 ${sessionCount}개 세션 동시 실행`);

      // 2. 활성 세션 확인
      const activeSessions = profiler.getActiveSessions();
      expect(activeSessions.length).toBe(sessionCount);

      // 3. 각 세션에서 동시에 다른 작업 수행
      const promises = sessionIds.map(async (sessionId, index) => {
        // 각 세션마다 다른 유형의 작업
        for (let i = 0; i < 20; i++) {
          if (index % 2 === 0) {
            // 메모리 집약적 작업
            const data = new Array(50000).fill(index).map(val => ({ id: val + i, data: Math.random() }));
            
            const memoryMetric: PerformanceMetric = {
              name: `memory_work_${i}`,
              value: process.memoryUsage().heapUsed,
              unit: 'bytes',
              timestamp: new Date(),
              category: 'memory',
              tags: { session: sessionId, iteration: i.toString() }
            };
            profiler.recordMetric(sessionId, memoryMetric);
            
            data.length = 0; // 메모리 해제
          } else {
            // CPU 집약적 작업
            let result = 0;
            for (let j = 0; j < 10000; j++) {
              result += Math.sqrt(j * index) * Math.sin(j);
            }
            
            const cpuMetric: PerformanceMetric = {
              name: `cpu_work_${i}`,
              value: result,
              unit: 'count',
              timestamp: new Date(),
              category: 'cpu',
              tags: { session: sessionId, iteration: i.toString() }
            };
            profiler.recordMetric(sessionId, cpuMetric);
          }

          await new Promise(resolve => setTimeout(resolve, 50));
        }
        return sessionId;
      });

      // 4. 모든 작업 완료 대기
      const completedSessions = await Promise.all(promises);
      expect(completedSessions.length).toBe(sessionCount);

      console.log(`✅ ${completedSessions.length}개 세션 작업 완료`);

      // 5. 각 세션의 메트릭 검증
      for (const sessionId of sessionIds) {
        const metrics = profiler.getMetrics(sessionId);
        expect(metrics).toBeDefined();
        expect(metrics.length).toBeGreaterThan(0);

        console.log(`📊 ${sessionId}: ${metrics.length}개 메트릭`);
      }

      // 6. 일부 세션은 정상 종료, 일부는 취소 테스트
      const stopResult1 = profiler.stopSession(sessionIds[0]);
      const cancelResult1 = profiler.cancelSession(sessionIds[1]);
      const stopResult2 = profiler.stopSession(sessionIds[2]);

      expect(stopResult1).toBe(true);
      expect(cancelResult1).toBe(true);
      expect(stopResult2).toBe(true);

      // 7. 최종 세션 상태 확인
      const allSessions = profiler.getSessions();
      const testSessions = allSessions.filter(s => s.name.startsWith('multi-session'));
      
      expect(testSessions.length).toBe(sessionCount);
      
      const completedCount = testSessions.filter(s => s.status === 'completed').length;
      const cancelledCount = testSessions.filter(s => s.status === 'cancelled').length;
      const activeCount = testSessions.filter(s => s.status === 'active').length;

      console.log('📊 최종 세션 상태:', {
        완료: completedCount,
        취소: cancelledCount,
        활성: activeCount,
        총계: testSessions.length
      });

      expect(completedCount + cancelledCount + activeCount).toBe(sessionCount);

      // 8. 남은 활성 세션들 정리
      const remainingActiveSessions = profiler.getActiveSessions();
      remainingActiveSessions.forEach(session => {
        profiler.stopSession(session.id);
      });

      console.log('✅ 다중 세션 관리 검증 완료');
    }, 30000);
  });

  describe('📊 실제 성능 지표 수집', () => {
    test('실시간 성능 지표 수집 및 분석', async () => {
      console.log('📊 실시간 성능 지표 수집 시작...');

      // 1. 실시간 모니터링 세션 시작
      const sessionId = profiler.startSession('realtime-metrics', {
        sampleInterval: 100,
        maxDuration: 8000,
        categories: ['memory', 'cpu', 'custom']
      });

      // 2. 다양한 메트릭 수집
      const metricsCount = 30;
      console.log(`📈 ${metricsCount}개 실시간 메트릭 수집...`);

      for (let i = 0; i < metricsCount; i++) {
        const timestamp = new Date();
        const memory = process.memoryUsage();

        // 메모리 메트릭
        const memoryMetric: PerformanceMetric = {
          name: `realtime_memory_${i}`,
          value: memory.heapUsed,
          unit: 'bytes',
          timestamp,
          category: 'memory',
          tags: { iteration: i.toString(), type: 'heap' }
        };
        profiler.recordMetric(sessionId, memoryMetric);

        // 사용자 정의 메트릭 (처리량 시뮬레이션)
        const throughputValue = Math.floor(Math.random() * 1000) + 500;
        const customMetric: PerformanceMetric = {
          name: `throughput_${i}`,
          value: throughputValue,
          unit: 'count',
          timestamp,
          category: 'custom',
          tags: { iteration: i.toString(), type: 'throughput' }
        };
        profiler.recordMetric(sessionId, customMetric);

        // CPU 부하 생성 및 측정
        const cpuStart = process.cpuUsage();
        let result = 0;
        for (let j = 0; j < 5000; j++) {
          result += Math.sqrt(j * i) * Math.sin(j);
        }
        const cpuEnd = process.cpuUsage(cpuStart);

        const cpuMetric: PerformanceMetric = {
          name: `cpu_usage_${i}`,
          value: (cpuEnd.user + cpuEnd.system) / 1000,
          unit: 'ms',
          timestamp: new Date(),
          category: 'cpu',
          tags: { iteration: i.toString(), result: result.toFixed(2) }
        };
        profiler.recordMetric(sessionId, cpuMetric);

        await new Promise(resolve => setTimeout(resolve, 200));

        if (i % 10 === 0) {
          console.log(`⏳ 진행률: ${Math.round((i / metricsCount) * 100)}%`);
        }
      }

      // 3. 수집된 메트릭 분석
      const sessionMetrics = profiler.getMetrics(sessionId);
      expect(sessionMetrics).toBeDefined();
      expect(sessionMetrics.length).toBe(metricsCount * 3); // memory + custom + cpu

      // 4. 카테고리별 메트릭 분석
      const memoryMetrics = sessionMetrics.filter(m => m.category === 'memory');
      const cpuMetrics = sessionMetrics.filter(m => m.category === 'cpu');
      const customMetrics = sessionMetrics.filter(m => m.category === 'custom');

      expect(memoryMetrics.length).toBe(metricsCount);
      expect(cpuMetrics.length).toBe(metricsCount);
      expect(customMetrics.length).toBe(metricsCount);

      console.log('📊 수집된 메트릭 분석:', {
        메모리: memoryMetrics.length,
        CPU: cpuMetrics.length,
        커스텀: customMetrics.length,
        총계: sessionMetrics.length
      });

      // 5. 메트릭 품질 검증
      sessionMetrics.forEach(metric => {
        expect(metric.name).toBeDefined();
        expect(typeof metric.value).toBe('number');
        expect(metric.unit).toBeDefined();
        expect(metric.timestamp).toBeInstanceOf(Date);
        expect(['memory', 'cpu', 'custom']).toContain(metric.category);
      });

      // 6. 시간순 정렬 검증
      const sortedMetrics = [...sessionMetrics].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
      expect(sortedMetrics[0].timestamp.getTime()).toBeLessThanOrEqual(sortedMetrics[sortedMetrics.length - 1].timestamp.getTime());

      // 7. 세션 종료
      const stopped = profiler.stopSession(sessionId);
      expect(stopped).toBe(true);

      console.log('✅ 실시간 성능 지표 수집 완료');
    }, 15000);
  });
});