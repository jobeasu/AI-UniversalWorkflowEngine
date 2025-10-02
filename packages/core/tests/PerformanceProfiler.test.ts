/**
 * @fileoverview PerformanceProfiler unit tests
 * @module @universal-workflow-engine/core/tests
 */

import { PerformanceProfiler, PerformanceMetric, ProfilingConfiguration } from '../src/production/PerformanceProfiler';

describe('PerformanceProfiler Unit Tests', () => {
  let profiler: PerformanceProfiler;

  beforeEach(() => {
    profiler = new PerformanceProfiler();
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

  describe('Basic Operations', () => {
    it('should create profiler instance', () => {
      expect(profiler).toBeInstanceOf(PerformanceProfiler);
    });

    it('should start and stop profiling sessions', () => {
      const sessionId = profiler.startSession('test-session');
      expect(sessionId).toBeDefined();
      expect(typeof sessionId).toBe('string');
      
      const sessions = profiler.getSessions();
      expect(sessions.length).toBe(1);
      expect(sessions[0].id).toBe(sessionId);
      expect(sessions[0].name).toBe('test-session');
      expect(sessions[0].status).toBe('active');

      const stopped = profiler.stopSession(sessionId);
      expect(stopped).toBe(true);
      
      const updatedSessions = profiler.getSessions();
      const stoppedSession = updatedSessions.find(s => s.id === sessionId);
      expect(stoppedSession).toBeDefined();
      expect(stoppedSession?.status).toBe('completed');
    });

    it('should record metrics for sessions', () => {
      const sessionId = profiler.startSession('metric-test');
      
      const metric: PerformanceMetric = {
        name: 'test-operation',
        value: 150,
        unit: 'ms',
        timestamp: new Date(),
        category: 'cpu',
        tags: {
          workflowId: 'test-workflow',
          stepId: 'test-step'
        }
      };

      profiler.recordMetric(sessionId, metric);

      const metrics = profiler.getRealtimeMetrics(sessionId);
      expect(metrics.length).toBe(1);
      expect(metrics[0]).toEqual(metric);
    });

    it('should create sessions with custom configuration', () => {
      const config: Partial<ProfilingConfiguration> = {
        sampleInterval: 50,
        maxDuration: 30000,
        categories: ['cpu', 'memory'],
        threshold: {
          cpu: 70,
          memory: 512 * 1024 * 1024,
          duration: 3000
        }
      };

      const sessionId = profiler.startSession('configured-session', config);
      const sessions = profiler.getSessions();
      const session = sessions.find(s => s.id === sessionId);
      
      expect(session).toBeDefined();
      expect(session?.configuration.sampleInterval).toBe(50);
      expect(session?.configuration.maxDuration).toBe(30000);
      expect(session?.configuration.categories).toEqual(['cpu', 'memory']);
    });
  });

  describe('Performance Analysis', () => {
    it('should analyze session performance', async () => {
      const sessionId = profiler.startSession('analysis-test');
      
      // 여러 메트릭 기록
      const metrics: PerformanceMetric[] = [
        {
          name: 'slow-operation',
          value: 250,
          unit: 'ms',
          timestamp: new Date(),
          category: 'cpu',
          tags: { type: 'execution' }
        },
        {
          name: 'memory-usage',
          value: 1024 * 1024 * 100, // 100MB
          unit: 'bytes',
          timestamp: new Date(),
          category: 'memory'
        },
        {
          name: 'network-request',
          value: 500,
          unit: 'ms',
          timestamp: new Date(),
          category: 'network'
        }
      ];

      metrics.forEach(metric => {
        profiler.recordMetric(sessionId, metric);
      });

      profiler.stopSession(sessionId);
      
      const analysis = await profiler.analyzeSession(sessionId);
      expect(analysis).toBeDefined();
      expect(analysis?.sessionId).toBe(sessionId);
      expect(analysis?.summary).toBeDefined();
      expect(analysis?.hotspots).toBeDefined();
      expect(analysis?.bottlenecks).toBeDefined();
      expect(analysis?.recommendations).toBeDefined();
    });

    it('should capture memory snapshots', () => {
      const sessionId = profiler.startSession('memory-test');
      
      const snapshot = profiler.captureMemorySnapshot(sessionId);
      expect(snapshot).toBeDefined();
      expect(Array.isArray(snapshot)).toBe(true);
      expect(snapshot.length).toBeGreaterThan(0);
      
      // 메모리 메트릭이 포함되어야 함
      const memoryMetrics = snapshot.filter(m => m.category === 'memory');
      expect(memoryMetrics.length).toBeGreaterThan(0);
    });
  });

  describe('Session Management', () => {
    it('should manage multiple sessions', () => {
      const session1Id = profiler.startSession('session-1');
      const session2Id = profiler.startSession('session-2');
      const session3Id = profiler.startSession('session-3');

      const activeSessions = profiler.getActiveSessions();
      expect(activeSessions.length).toBe(3);

      profiler.stopSession(session1Id);
      profiler.cancelSession(session2Id);

      const updatedActiveSessions = profiler.getActiveSessions();
      expect(updatedActiveSessions.length).toBe(1);
      expect(updatedActiveSessions[0].id).toBe(session3Id);

      const allSessions = profiler.getSessions();
      expect(allSessions.length).toBe(3);
      
      const completedSession = allSessions.find(s => s.id === session1Id);
      const cancelledSession = allSessions.find(s => s.id === session2Id);
      
      expect(completedSession?.status).toBe('completed');
      expect(cancelledSession?.status).toBe('cancelled');
    });

    it('should handle session cancellation', () => {
      const sessionId = profiler.startSession('cancel-test');
      
      expect(profiler.getActiveSessions().length).toBe(1);
      
      const cancelled = profiler.cancelSession(sessionId);
      expect(cancelled).toBe(true);
      
      expect(profiler.getActiveSessions().length).toBe(0);
      
      const sessions = profiler.getSessions();
      const session = sessions.find(s => s.id === sessionId);
      expect(session?.status).toBe('cancelled');
    });
  });
});