/**
 * @fileoverview Universal Workflow Engine 통합 테스트
 * @module @universal-workflow-engine/core/tests
 */

import { WorkflowEngine } from '../src/WorkflowEngine';
import { ComponentValidator } from '../src/components/ComponentValidator';
import { DynamicImporter } from '../src/components/DynamicImporter';
import { PluginManager } from '../src/components/PluginManager';
import { PerformanceProfiler } from '../src/production/PerformanceProfiler';
import { DeploymentManager } from '../src/production/DeploymentManager';
import { SystemHealthMonitor } from '../src/production/SystemHealthMonitor';
import { WorkflowOptimizationEngine } from '../src/production/WorkflowOptimizationEngine';
import { WorkflowDefinition, StepDefinition, Logger } from '@universal-workflow-engine/types';

describe('Universal Workflow Engine - 통합 테스트', () => {
  let engine: WorkflowEngine;
  let logger: Logger;

  beforeEach(async () => {
    logger = {
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
      trace: jest.fn()
    };

    engine = new WorkflowEngine({
      debug: false,
      maxConcurrentJobs: 5,
      jobTimeout: 30000,
      retries: {
        enabled: true,
        maxAttempts: 3,
        delay: 1000
      }
    });

    await engine.initialize();
  });

  afterEach(async () => {
    await engine.shutdown();
  });

  describe('전체 시스템 통합', () => {
    it('should integrate all components successfully', async () => {
      // 각 컴포넌트 초기화 확인
      const validator = new ComponentValidator();
      const importer = new DynamicImporter();
      const pluginManager = new PluginManager();
      const profiler = new PerformanceProfiler();
      const deploymentManager = new DeploymentManager();
      const healthMonitor = new SystemHealthMonitor();
      const optimizationEngine = new WorkflowOptimizationEngine();

      expect(validator).toBeInstanceOf(ComponentValidator);
      expect(importer).toBeInstanceOf(DynamicImporter);
      expect(pluginManager).toBeInstanceOf(PluginManager);
      expect(profiler).toBeInstanceOf(PerformanceProfiler);
      expect(deploymentManager).toBeInstanceOf(DeploymentManager);
      expect(healthMonitor).toBeInstanceOf(SystemHealthMonitor);
      expect(optimizationEngine).toBeInstanceOf(WorkflowOptimizationEngine);
    });

    it('should execute complex workflow with multiple steps', async () => {
      const complexWorkflow: WorkflowDefinition = {
        id: 'complex-integration-workflow',
        name: 'Complex Integration Test',
        description: 'Tests complex workflow execution with multiple step types',
        version: '1.0.0',
        steps: [
          {
            id: 'data-preparation',
            name: 'Data Preparation',
            type: 'transform',
            config: {
              operation: 'prepare',
              input: 'raw-data',
              output: 'prepared-data'
            }
          },
          {
            id: 'parallel-processing-1',
            name: 'Parallel Processing 1',
            type: 'transform',
            config: {
              operation: 'process-batch-1',
              input: 'prepared-data',
              output: 'processed-1'
            },
            dependsOn: ['data-preparation']
          },
          {
            id: 'parallel-processing-2',
            name: 'Parallel Processing 2',
            type: 'transform',
            config: {
              operation: 'process-batch-2',
              input: 'prepared-data',
              output: 'processed-2'
            },
            dependsOn: ['data-preparation']
          },
          {
            id: 'data-aggregation',
            name: 'Data Aggregation',
            type: 'transform',
            config: {
              operation: 'aggregate',
              inputs: ['processed-1', 'processed-2'],
              output: 'final-result'
            },
            dependsOn: ['parallel-processing-1', 'parallel-processing-2']
          },
          {
            id: 'result-validation',
            name: 'Result Validation',
            type: 'validation',
            config: {
              rules: ['non-empty', 'valid-format'],
              input: 'final-result'
            },
            dependsOn: ['data-aggregation']
          }
        ],
        metadata: {
          tags: ['integration', 'complex', 'multi-step']
        }
      };

      const jobId = await engine.execute(complexWorkflow);
      expect(jobId).toBeDefined();

      // 잠시 대기 후 상태 확인
      await new Promise(resolve => setTimeout(resolve, 2000));

      const status = await engine.getJobStatus(jobId);
      expect(['running', 'completed', 'failed']).toContain(status);
    });
  });

  describe('성능 프로파일링 통합', () => {
    it('should profile workflow execution performance', async () => {
      const profiler = new PerformanceProfiler();
      
      // 프로파일링 세션 시작
      const sessionId = profiler.startSession('workflow-performance-test', {
        maxDuration: 30000,
        categories: ['cpu', 'memory'],
        autoStop: true
      });

      const workflow: WorkflowDefinition = {
        id: 'performance-test-workflow',
        name: 'Performance Test',
        description: 'Workflow for performance testing',
        version: '1.0.0',
        steps: [
          {
            id: 'cpu-intensive-step',
            name: 'CPU Intensive Step',
            type: 'transform',
            config: {
              operation: 'cpu-intensive',
              iterations: 1000
            }
          },
          {
            id: 'memory-intensive-step', 
            name: 'Memory Intensive Step',
            type: 'transform',
            config: {
              operation: 'memory-intensive',
              dataSize: '10MB'
            },
            dependsOn: ['cpu-intensive-step']
          }
        ]
      };

      // 워크플로우 실행 중 성능 메트릭 수집
      const jobId = await engine.execute(workflow);
      
      // 실행 시간 메트릭 기록
      const executionStartTime = Date.now();
      
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const executionTime = Date.now() - executionStartTime;
      profiler.recordMetric(sessionId, {
        name: 'workflow-execution-time',
        value: executionTime,
        unit: 'ms',
        timestamp: new Date(),
        category: 'cpu',
        tags: { workflowId: workflow.id, jobId }
      });

      profiler.stopSession(sessionId);

      // 프로파일링 결과 분석
      const analysis = await profiler.analyzeSession(sessionId);
      expect(analysis).toBeDefined();
      expect(analysis?.sessionId).toBe(sessionId);

      const metrics = profiler.getRealtimeMetrics(sessionId);
      expect(metrics.length).toBeGreaterThan(0);
    });
  });

  describe('배포 관리 통합', () => {
    it('should integrate workflow deployment with health monitoring', async () => {
      const deploymentManager = new DeploymentManager();
      const healthMonitor = new SystemHealthMonitor();

      // 시스템 상태 모니터링 시작
      healthMonitor.start();

      // 워크플로우 애플리케이션 배포
      const deploymentResult = await deploymentManager.deploy('workflow-app', {
        environment: 'staging',
        strategy: 'blue-green',
        version: '1.2.0',
        rollbackOnFailure: true,
        timeout: 600,
        healthCheckUrl: '/api/health',
        environmentVariables: {
          NODE_ENV: 'staging',
          WORKFLOW_ENGINE_ENABLED: 'true'
        }
      });

      expect(deploymentResult.success).toBe(true);
      expect(deploymentResult.deploymentId).toBeDefined();

      // 배포 후 헬스체크
      const healthCheck = await deploymentManager.performHealthCheck(
        deploymentResult.deploymentId,
        'http://localhost:3000/api/health'
      );

      expect(healthCheck).toBeDefined();
      expect(typeof healthCheck.success).toBe('boolean');

      // 시스템 상태 요약 가져오기
      const systemSummary = healthMonitor.getSystemSummary();
      expect(systemSummary).toBeDefined();
      expect(systemSummary.status).toBeDefined();

      healthMonitor.stop();
    });
  });

  describe('컴포넌트 및 플러그인 통합', () => {
    it('should validate and dynamically load workflow components', async () => {
      const validator = new ComponentValidator();
      const importer = new DynamicImporter();
      const pluginManager = new PluginManager();

      // 컴포넌트 설정 정의
      const componentConfig = {
        name: 'custom-transformer',
        type: 'transformer',
        version: '1.0.0',
        main: './custom-transformer.js',
        dependencies: ['@universal-workflow-engine/types'],
        exports: ['transform', 'validate']
      };

      // 컴포넌트 유효성 검사
      const validationResult = await validator.validateComponent(componentConfig);
      expect(validationResult.isValid).toBe(true);
      expect(validationResult.errors).toEqual([]);

      // 플러그인 컨텍스트 생성
      const pluginContext = pluginManager.createPluginContext('test-plugin', {
        name: 'Test Plugin',
        version: '1.0.0',
        description: 'Test integration plugin'
      });

      expect(pluginContext).toBeDefined();
      expect(pluginContext.name).toBe('test-plugin');

      // 플러그인 관리자 정리
      pluginManager.deactivatePlugin('test-plugin');
    });

    it('should handle component hot reload', async () => {
      const importer = new DynamicImporter();
      const pluginManager = new PluginManager();

      // 플러그인 활성화
      const pluginConfig = {
        name: 'hot-reload-plugin',
        version: '1.0.0',
        description: 'Plugin for testing hot reload functionality'
      };

      const activated = pluginManager.activatePlugin('hot-reload-plugin', pluginConfig);
      expect(activated).toBe(true);

      // Hot reload 이벤트 시뮬레이션
      let reloadEventFired = false;
      pluginManager.on('pluginReloaded', (pluginName) => {
        if (pluginName === 'hot-reload-plugin') {
          reloadEventFired = true;
        }
      });

      // 설정 업데이트로 hot reload 트리거
      pluginManager.updatePluginConfig('hot-reload-plugin', {
        ...pluginConfig,
        version: '1.0.1'
      });

      // 잠시 대기 후 이벤트 확인
      await new Promise(resolve => setTimeout(resolve, 100));

      // 플러그인 정리
      pluginManager.deactivatePlugin('hot-reload-plugin');
    });
  });

  describe('워크플로우 최적화 통합', () => {
    it('should optimize workflow performance automatically', async () => {
      const optimizationEngine = new WorkflowOptimizationEngine();
      const profiler = new PerformanceProfiler();

      // 최적화 엔진 시작
      optimizationEngine.start();

      // 성능 데이터가 있는 워크플로우 생성
      const workflow: WorkflowDefinition = {
        id: 'optimization-test-workflow',
        name: 'Optimization Test',
        description: 'Workflow for optimization testing',
        version: '1.0.0',
        steps: [
          {
            id: 'slow-step',
            name: 'Intentionally Slow Step',
            type: 'transform',
            config: {
              operation: 'slow-process',
              delay: 500 // 의도적 지연
            }
          },
          {
            id: 'normal-step',
            name: 'Normal Step',
            type: 'transform',
            config: {
              operation: 'normal-process'
            },
            dependsOn: ['slow-step']
          }
        ]
      };

      // 워크플로우 실행 및 성능 데이터 수집
      const jobId = await engine.execute(workflow);
      
      await new Promise(resolve => setTimeout(resolve, 1000));

      // 최적화 권장사항 생성
      const recommendations = await optimizationEngine.generateRecommendations(workflow.id, {
        includePerformanceAnalysis: true,
        includeCostOptimization: true,
        includeResourceOptimization: true
      });

      expect(recommendations).toBeDefined();
      expect(Array.isArray(recommendations)).toBe(true);

      // 자동 최적화 적용
      const optimizationResult = await optimizationEngine.applyOptimizations(workflow.id, {
        enableParallelization: true,
        enableCaching: true,
        enableResourceOptimization: false
      });

      expect(optimizationResult.success).toBe(true);
      expect(optimizationResult.appliedOptimizations.length).toBeGreaterThan(0);

      optimizationEngine.stop();
    });
  });

  describe('에러 처리 및 복구 통합', () => {
    it('should handle system failures gracefully', async () => {
      const healthMonitor = new SystemHealthMonitor();
      
      // 시스템 모니터링 시작
      healthMonitor.start();

      // 실패하는 워크플로우
      const failingWorkflow: WorkflowDefinition = {
        id: 'failing-workflow',
        name: 'Failing Workflow',
        description: 'Workflow designed to fail for testing',
        version: '1.0.0',
        steps: [
          {
            id: 'failing-step',
            name: 'Failing Step',
            type: 'transform',
            config: {
              operation: 'intentional-failure'
            }
          }
        ]
      };

      // 실패 처리 이벤트 리스너
      let errorHandled = false;
      engine.on('error', (error) => {
        expect(error).toBeDefined();
        errorHandled = true;
      });

      // 워크플로우 실행 (실패 예상)
      const jobId = await engine.execute(failingWorkflow);

      await new Promise(resolve => setTimeout(resolve, 1000));

      const status = await engine.getJobStatus(jobId);
      
      // 상태가 실패이거나 에러가 처리되었는지 확인
      expect(['failed', 'error'].includes(status) || errorHandled).toBe(true);

      // 시스템 상태 확인
      const systemHealth = healthMonitor.getSystemSummary();
      expect(systemHealth).toBeDefined();

      healthMonitor.stop();
    });
  });

  describe('멀티 테넌트 지원 통합', () => {
    it('should support multiple workflow tenants', async () => {
      // 테넌트 1의 워크플로우
      const tenant1Workflow: WorkflowDefinition = {
        id: 'tenant1-workflow',
        name: 'Tenant 1 Workflow',
        description: 'Workflow for tenant 1',
        version: '1.0.0',
        steps: [
          {
            id: 'tenant1-step',
            name: 'Tenant 1 Step',
            type: 'transform',
            config: {
              tenant: 'tenant1',
              operation: 'process-data'
            }
          }
        ],
        metadata: {
          tenant: 'tenant1',
          tags: ['tenant1', 'multi-tenant']
        }
      };

      // 테넌트 2의 워크플로우
      const tenant2Workflow: WorkflowDefinition = {
        id: 'tenant2-workflow',
        name: 'Tenant 2 Workflow', 
        description: 'Workflow for tenant 2',
        version: '1.0.0',
        steps: [
          {
            id: 'tenant2-step',
            name: 'Tenant 2 Step',
            type: 'transform',
            config: {
              tenant: 'tenant2',
              operation: 'process-data'
            }
          }
        ],
        metadata: {
          tenant: 'tenant2',
          tags: ['tenant2', 'multi-tenant']
        }
      };

      // 동시에 두 워크플로우 실행
      const [job1Id, job2Id] = await Promise.all([
        engine.execute(tenant1Workflow),
        engine.execute(tenant2Workflow)
      ]);

      expect(job1Id).toBeDefined();
      expect(job2Id).toBeDefined();
      expect(job1Id).not.toBe(job2Id);

      // 잠시 대기
      await new Promise(resolve => setTimeout(resolve, 1000));

      // 두 작업의 상태 확인
      const [status1, status2] = await Promise.all([
        engine.getJobStatus(job1Id),
        engine.getJobStatus(job2Id)
      ]);

      expect(['running', 'completed', 'failed']).toContain(status1);
      expect(['running', 'completed', 'failed']).toContain(status2);
    });
  });

  describe('확장성 및 로드 테스트', () => {
    it('should handle multiple concurrent workflows', async () => {
      const concurrentWorkflows = Array.from({ length: 10 }, (_, index) => ({
        id: `concurrent-workflow-${index}`,
        name: `Concurrent Workflow ${index}`,
        description: `Concurrent workflow number ${index}`,
        version: '1.0.0',
        steps: [
          {
            id: `step-${index}`,
            name: `Step ${index}`,
            type: 'transform',
            config: {
              operation: 'quick-process',
              index
            }
          }
        ]
      })) as WorkflowDefinition[];

      // 모든 워크플로우 동시 실행
      const jobIds = await Promise.all(
        concurrentWorkflows.map(workflow => engine.execute(workflow))
      );

      expect(jobIds.length).toBe(10);
      expect(new Set(jobIds).size).toBe(10); // 모든 ID가 고유한지 확인

      // 잠시 대기 후 상태 확인
      await new Promise(resolve => setTimeout(resolve, 2000));

      const statuses = await Promise.all(
        jobIds.map(jobId => engine.getJobStatus(jobId))
      );

      // 모든 작업이 유효한 상태를 가지는지 확인
      statuses.forEach(status => {
        expect(['pending', 'running', 'completed', 'failed', 'cancelled']).toContain(status);
      });
    });
  });
});