/**
 * @fileoverview 실제 PerformanceProfiler 성능 측정 검증 테스트
 * @module @universal-workflow-engine/core/tests
 */

import { PerformanceProfiler, PerformanceMetric } from '../src/production/PerformanceProfiler';

describe('🚀 실제 성능 프로파일러 검증 테스트', () => {
  let profiler: PerformanceProfiler;

  beforeEach(() => {
    profiler = new PerformanceProfiler({
      enableMemoryProfiling: true,
      enableCpuProfiling: true
    });
  });

  afterEach(() => {
    profiler.stopGlobalMonitoring();
    profiler.removeAllListeners();
    // 모든 활성 세션 중지
    const activeSessions = profiler.getActiveSessions();
    activeSessions.forEach(session => {
      profiler.stopSession(session.id);
    });
  });

  describe('💾 실제 메모리 프로파일링', () => {
    test('실제 메모리 사용량을 측정하고 분석한다', async () => {
      console.log('🔍 실제 메모리 프로파일링 시작...');

      // 1. 프로파일링 세션 시작
      const sessionId = profiler.startSession('memory-profiling-test');
      expect(sessionId).toBeDefined();

      // 2. 시작 시 메모리 상태 기록
      const initialMemory = process.memoryUsage();
      profiler.recordMetric(sessionId, 'initial_memory_rss', initialMemory.rss);
      profiler.recordMetric(sessionId, 'initial_memory_heap_used', initialMemory.heapUsed);
      profiler.recordMetric(sessionId, 'initial_memory_heap_total', initialMemory.heapTotal);

      console.log('📊 초기 메모리 상태:', {
        rss: Math.round(initialMemory.rss / 1024 / 1024) + 'MB',
        heapUsed: Math.round(initialMemory.heapUsed / 1024 / 1024) + 'MB',
        heapTotal: Math.round(initialMemory.heapTotal / 1024 / 1024) + 'MB'
      });

      // 3. 메모리를 실제로 사용하는 작업 수행
      const largeArrays: number[][] = [];
      for (let i = 0; i < 100; i++) {
        // 각각 1MB 정도의 배열 생성
        const largeArray = new Array(250000).fill(i).map((val, idx) => val + idx);
        largeArrays.push(largeArray);
        
        // 메모리 스냅샷 캡처
        if (i % 20 === 0) {
          const snapshot = profiler.captureMemorySnapshot(sessionId);
          expect(snapshot).toBeDefined();
          expect(snapshot.timestamp).toBeDefined();
          expect(snapshot.memoryUsage).toBeDefined();
          
          console.log(`📸 메모리 스냅샷 ${i/20 + 1}:`, {
            heapUsed: Math.round(snapshot.memoryUsage.heapUsed / 1024 / 1024) + 'MB',
            증가량: Math.round((snapshot.memoryUsage.heapUsed - initialMemory.heapUsed) / 1024 / 1024) + 'MB'
          });
        }
      }

      // 4. 최종 메모리 상태 기록
      const finalMemory = process.memoryUsage();
      profiler.recordMetric(sessionId, 'final_memory_rss', finalMemory.rss);
      profiler.recordMetric(sessionId, 'final_memory_heap_used', finalMemory.heapUsed);
      profiler.recordMetric(sessionId, 'memory_increase', finalMemory.heapUsed - initialMemory.heapUsed);

      console.log('📈 최종 메모리 증가량:', Math.round((finalMemory.heapUsed - initialMemory.heapUsed) / 1024 / 1024) + 'MB');

      // 5. 성능 분석 수행
      const analysis = profiler.analyzePerformance(sessionId);
      expect(analysis).toBeDefined();
      expect(analysis.sessionId).toBe(sessionId);
      expect(analysis.metrics).toBeDefined();
      expect(analysis.summary).toBeDefined();

      console.log('📊 성능 분석 결과:', {
        메트릭수: Object.keys(analysis.metrics).length,
        분석요약: analysis.summary
      });

      // 6. 메모리 해제
      largeArrays.length = 0;

      // 7. GC 후 메모리 상태 확인
      if (global.gc) {
        global.gc();
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      const afterGcMemory = process.memoryUsage();
      profiler.recordMetric(sessionId, 'after_gc_memory', afterGcMemory.heapUsed);
      const memoryLeak = afterGcMemory.heapUsed - initialMemory.heapUsed;
      
      console.log('🧹 GC 후 메모리 누수:', Math.round(memoryLeak / 1024 / 1024) + 'MB');

      // 8. 세션 종료 및 결과 검증
      const sessionData = profiler.stopSession(sessionId);
      expect(sessionData).toBeDefined();
      expect(sessionData.sessionId).toBe(sessionId);
      expect(sessionData.status).toBe('completed');

      // 9. 메모리 누수가 50MB 미만인지 확인
      expect(memoryLeak).toBeLessThan(50 * 1024 * 1024);

      console.log('✅ 실제 메모리 프로파일링 검증 완료');
    }, 15000);

    test('동시 다중 세션에서 메모리 모니터링', async () => {
      console.log('🔄 다중 세션 메모리 모니터링 시작...');

      // 1. 여러 세션 동시 시작
      const sessions = [];
      for (let i = 0; i < 5; i++) {
        const sessionId = profiler.startSession(`multi-session-${i}`);
        sessions.push(sessionId);
      }

      expect(sessions.length).toBe(5);
      console.log(`🚀 ${sessions.length}개 세션 동시 실행`);

      // 2. 각 세션에서 동시에 메모리 사용
      const promises = sessions.map(async (sessionId, index) => {
        const data = [];
        for (let i = 0; i < 50; i++) {
          data.push(new Array(10000).fill(index + i));
          
          // 메모리 메트릭 기록
          const currentMemory = process.memoryUsage();
          profiler.recordMetric(sessionId, `iteration_${i}_memory`, currentMemory.heapUsed);
        }
        return data.length;
      });

      // 3. 모든 세션 작업 완료 대기
      const results = await Promise.all(promises);
      expect(results.every(result => result === 50)).toBe(true);

      // 4. 각 세션의 성능 분석
      for (const sessionId of sessions) {
        const analysis = profiler.analyzePerformance(sessionId);
        expect(analysis).toBeDefined();
        expect(analysis.sessionId).toBe(sessionId);
        
        console.log(`📊 ${sessionId} 분석:`, {
          메트릭수: Object.keys(analysis.metrics).length
        });
      }

      // 5. 모든 세션 종료
      const sessionResults = sessions.map(sessionId => profiler.stopSession(sessionId));
      expect(sessionResults.every(result => result && result.status === 'completed')).toBe(true);

      console.log('✅ 다중 세션 메모리 모니터링 완료');
    }, 20000);
  });

  describe('⚡ 실제 CPU 사용률 측정', () => {
    test('CPU 집약적 작업의 실제 성능 측정', async () => {
      console.log('⚡ CPU 성능 측정 시작...');

      // 1. CPU 프로파일링 세션 시작
      const sessionId = profiler.startSession('cpu-profiling-test');
      
      // 2. 시작 시간 및 CPU 사용량 기록
      const startTime = Date.now();
      const startCpu = process.cpuUsage();
      
      profiler.recordMetric(sessionId, 'start_time', startTime);
      profiler.recordMetric(sessionId, 'start_cpu_user', startCpu.user);
      profiler.recordMetric(sessionId, 'start_cpu_system', startCpu.system);

      // 3. 실제 CPU 집약적 작업 수행
      let result = 0;
      const iterations = 1000000;
      
      console.log(`🔥 ${iterations.toLocaleString()}회 계산 작업 시작...`);
      
      for (let i = 0; i < iterations; i++) {
        result += Math.sqrt(i) * Math.sin(i) * Math.cos(i);
        
        // 중간 성능 체크포인트
        if (i % 100000 === 0 && i > 0) {
          const intermediateTime = Date.now();
          const intermediateCpu = process.cpuUsage(startCpu);
          
          profiler.recordMetric(sessionId, `checkpoint_${i/100000}_time`, intermediateTime - startTime);
          profiler.recordMetric(sessionId, `checkpoint_${i/100000}_cpu`, intermediateCpu.user + intermediateCpu.system);
          
          const progress = Math.round((i / iterations) * 100);
          console.log(`⏱️ 진행률 ${progress}% - 경과시간: ${intermediateTime - startTime}ms`);
        }
      }

      // 4. 종료 시간 및 CPU 사용량 기록
      const endTime = Date.now();
      const endCpu = process.cpuUsage(startCpu);
      const totalTime = endTime - startTime;
      const totalCpuTime = (endCpu.user + endCpu.system) / 1000; // 마이크로초를 밀리초로

      profiler.recordMetric(sessionId, 'end_time', endTime);
      profiler.recordMetric(sessionId, 'total_time', totalTime);
      profiler.recordMetric(sessionId, 'total_cpu_time', totalCpuTime);
      profiler.recordMetric(sessionId, 'cpu_efficiency', (totalCpuTime / totalTime) * 100);
      profiler.recordMetric(sessionId, 'operations_per_second', iterations / (totalTime / 1000));

      console.log('📊 CPU 성능 결과:', {
        총실행시간: totalTime + 'ms',
        CPU사용시간: Math.round(totalCpuTime) + 'ms',
        CPU효율성: Math.round((totalCpuTime / totalTime) * 100) + '%',
        초당연산: Math.round(iterations / (totalTime / 1000)).toLocaleString() + ' ops/sec',
        계산결과: result.toExponential(2)
      });

      // 5. 성능 분석 수행
      const analysis = profiler.analyzePerformance(sessionId);
      expect(analysis).toBeDefined();
      expect(analysis.sessionId).toBe(sessionId);

      // 6. 성능 검증
      expect(totalTime).toBeLessThan(30000); // 30초 이내 완료
      expect(totalCpuTime).toBeGreaterThan(0); // CPU 실제 사용
      expect(analysis.metrics.operations_per_second).toBeGreaterThan(10000); // 최소 초당 1만 연산

      // 7. 세션 종료
      const sessionData = profiler.stopSession(sessionId);
      expect(sessionData.status).toBe('completed');

      console.log('✅ CPU 성능 측정 완료');
    }, 60000);
  });

  describe('📈 실제 성능 지표 수집 및 분석', () => {
    test('실시간 성능 지표 수집 및 분석', async () => {
      console.log('📈 실시간 성능 지표 수집 시작...');

      // 1. 모니터링 세션 시작
      const sessionId = profiler.startSession('realtime-metrics-test');
      
      // 2. 글로벌 모니터링 활성화
      profiler.startGlobalMonitoring();
      
      // 3. 실시간 메트릭 수집
      const metricsCount = 100;
      const interval = 50; // 50ms 간격
      
      console.log(`📊 ${metricsCount}개 실시간 메트릭 수집 (${interval}ms 간격)...`);
      
      for (let i = 0; i < metricsCount; i++) {
        const memory = process.memoryUsage();
        const timestamp = Date.now();
        
        // 다양한 메트릭 기록
        profiler.recordMetric(sessionId, `timestamp_${i}`, timestamp);
        profiler.recordMetric(sessionId, `memory_rss_${i}`, memory.rss);
        profiler.recordMetric(sessionId, `memory_heap_used_${i}`, memory.heapUsed);
        profiler.recordMetric(sessionId, `memory_heap_total_${i}`, memory.heapTotal);
        profiler.recordMetric(sessionId, `memory_external_${i}`, memory.external);
        
        // CPU 집약적 작업으로 부하 생성
        let tempResult = 0;
        for (let j = 0; j < 1000; j++) {
          tempResult += Math.random() * j;
        }
        profiler.recordMetric(sessionId, `workload_result_${i}`, tempResult);
        
        await new Promise(resolve => setTimeout(resolve, interval));
        
        if (i % 20 === 0) {
          console.log(`⏳ 진행률: ${Math.round((i / metricsCount) * 100)}%`);
        }
      }

      // 4. 수집된 메트릭 분석
      const sessionMetrics = profiler.getMetrics(sessionId);
      expect(sessionMetrics).toBeDefined();
      expect(sessionMetrics.length).toBeGreaterThan(metricsCount * 5); // 각 반복마다 6개 메트릭

      console.log(`📊 수집된 메트릭 수: ${sessionMetrics.length}`);

      // 5. 메트릭 패턴 분석
      const memoryMetrics = sessionMetrics.filter(m => m.name.includes('memory_heap_used'));
      expect(memoryMetrics.length).toBe(metricsCount);

      const memoryValues = memoryMetrics.map(m => m.value).sort((a, b) => a - b);
      const memoryMin = memoryValues[0];
      const memoryMax = memoryValues[memoryValues.length - 1];
      const memoryAvg = memoryValues.reduce((sum, val) => sum + val, 0) / memoryValues.length;

      console.log('📊 메모리 사용 패턴:', {
        최소: Math.round(memoryMin / 1024 / 1024) + 'MB',
        최대: Math.round(memoryMax / 1024 / 1024) + 'MB',
        평균: Math.round(memoryAvg / 1024 / 1024) + 'MB',
        변동폭: Math.round((memoryMax - memoryMin) / 1024 / 1024) + 'MB'
      });

      // 6. 성능 분석 수행
      const analysis = profiler.analyzePerformance(sessionId);
      expect(analysis).toBeDefined();
      expect(analysis.sessionId).toBe(sessionId);
      expect(analysis.metrics).toBeDefined();

      console.log('📈 성능 분석 완료:', {
        총메트릭수: Object.keys(analysis.metrics).length,
        분석요약: analysis.summary?.substring(0, 100) + '...'
      });

      // 7. 글로벌 모니터링 중지
      profiler.stopGlobalMonitoring();

      // 8. 세션 종료
      const sessionData = profiler.stopSession(sessionId);
      expect(sessionData.status).toBe('completed');

      console.log('✅ 실시간 성능 지표 수집 완료');
    }, 30000);

    test('성능 임계값 모니터링 및 알림', async () => {
      console.log('⚠️ 성능 임계값 모니터링 시작...');

      // 1. 임계값 이벤트 수신을 위한 핸들러 설정
      let thresholdAlerts: any[] = [];
      profiler.on('threshold_exceeded', (alert) => {
        thresholdAlerts.push(alert);
        console.log('🚨 임계값 초과 알림:', alert);
      });

      // 2. 모니터링 세션 시작
      const sessionId = profiler.startSession('threshold-monitoring-test');
      
      // 3. 의도적으로 임계값을 초과하는 상황 생성
      console.log('🔥 메모리 집약적 작업으로 임계값 테스트...');
      
      const heavyData: any[] = [];
      for (let i = 0; i < 200; i++) {
        // 대용량 객체 생성으로 메모리 사용량 증가
        const heavyObject = {
          id: i,
          data: new Array(100000).fill(i).map(val => ({
            value: val,
            timestamp: Date.now(),
            random: Math.random()
          }))
        };
        heavyData.push(heavyObject);

        // 메모리 사용량 기록
        const memory = process.memoryUsage();
        profiler.recordMetric(sessionId, `heavy_memory_usage_${i}`, memory.heapUsed);
        
        // 메모리 임계값 체크 (예: 200MB 이상)
        if (memory.heapUsed > 200 * 1024 * 1024) {
          profiler.recordMetric(sessionId, 'memory_threshold_exceeded', memory.heapUsed);
          console.log(`⚠️ 메모리 임계값 초과: ${Math.round(memory.heapUsed / 1024 / 1024)}MB`);
          break; // 임계값 초과 시 중단
        }

        if (i % 50 === 0) {
          console.log(`📊 진행률: ${Math.round((i / 200) * 100)}% - 메모리: ${Math.round(memory.heapUsed / 1024 / 1024)}MB`);
        }
      }

      // 4. CPU 집약적 작업으로 성능 임계값 테스트
      console.log('⚡ CPU 집약적 작업으로 성능 임계값 테스트...');
      
      const cpuStartTime = Date.now();
      let cpuResult = 0;
      const cpuIterations = 2000000;
      
      for (let i = 0; i < cpuIterations; i++) {
        cpuResult += Math.sqrt(i * Math.PI) * Math.sin(i) * Math.cos(i);
        
        // 성능 임계값 체크 (예: 10초 이상 실행)
        if (i % 200000 === 0) {
          const currentTime = Date.now();
          const elapsedTime = currentTime - cpuStartTime;
          profiler.recordMetric(sessionId, `cpu_elapsed_time_${i/200000}`, elapsedTime);
          
          if (elapsedTime > 10000) {
            profiler.recordMetric(sessionId, 'cpu_threshold_exceeded', elapsedTime);
            console.log(`⚠️ CPU 실행시간 임계값 초과: ${elapsedTime}ms`);
            break;
          }
        }
      }

      // 5. 메모리 정리
      heavyData.length = 0;
      if (global.gc) {
        global.gc();
      }

      // 6. 성능 분석 및 임계값 검증
      const analysis = profiler.analyzePerformance(sessionId);
      expect(analysis).toBeDefined();

      // 7. 수집된 메트릭에서 임계값 관련 데이터 확인
      const metrics = profiler.getMetrics(sessionId);
      const thresholdMetrics = metrics.filter(m => 
        m.name.includes('threshold_exceeded')
      );

      console.log(`📊 임계값 관련 메트릭: ${thresholdMetrics.length}개`);

      // 8. 세션 종료
      const sessionData = profiler.stopSession(sessionId);
      expect(sessionData.status).toBe('completed');

      console.log('✅ 성능 임계값 모니터링 완료');
    }, 45000);
  });
});