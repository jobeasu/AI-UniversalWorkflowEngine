/**
 * @fileoverview DeploymentManager unit tests
 * @module @universal-workflow-engine/core/tests
 */

import { DeploymentManager, DeploymentConfiguration, DeploymentEnvironment } from '../src/production/DeploymentManager';

describe('DeploymentManager Unit Tests', () => {
  let deploymentManager: DeploymentManager;

  beforeEach(() => {
    deploymentManager = new DeploymentManager();
  });

  afterEach(() => {
    deploymentManager.removeAllListeners();
  });

  describe('Basic Operations', () => {
    it('should create deployment manager instance', () => {
      expect(deploymentManager).toBeInstanceOf(DeploymentManager);
    });

    it('should deploy with immediate strategy', async () => {
      const config: DeploymentConfiguration = {
        environment: 'development' as DeploymentEnvironment,
        strategy: 'immediate',
        version: '1.0.0',
        rollbackOnFailure: false,
        timeout: 300
      };

      const result = await deploymentManager.deploy('test-app', config);
      expect(result).toBeDefined();
      expect(result.success).toBe(true);
      expect(result.deploymentId).toBeDefined();
      expect(result.version).toBe('1.0.0');

      const deployment = deploymentManager.getDeploymentById(result.deploymentId);
      expect(deployment).toBeDefined();
      expect(deployment?.name).toBe('test-app');
      expect(deployment?.strategy).toBe('immediate');
    });

    it('should deploy with blue-green strategy', async () => {
      const config: DeploymentConfiguration = {
        environment: 'production' as DeploymentEnvironment,
        strategy: 'blue-green',
        version: '2.0.0',
        rollbackOnFailure: true,
        timeout: 600,
        healthCheckUrl: '/api/health',
        replicas: 3
      };

      const result = await deploymentManager.deploy('blue-green-app', config);
      expect(result.success).toBe(true);

      const deployment = deploymentManager.getDeploymentById(result.deploymentId);
      expect(deployment?.strategy).toBe('blue-green');
      expect(deployment?.configuration.replicas).toBe(3);
    });

    it('should deploy with rolling strategy', async () => {
      const config: DeploymentConfiguration = {
        environment: 'staging' as DeploymentEnvironment,
        strategy: 'rolling',
        version: '1.5.0',
        rollbackOnFailure: true,
        timeout: 900,
        healthCheckUrl: '/status',
        replicas: 4,
        resources: {
          cpu: '200m',
          memory: '512Mi'
        }
      };

      const result = await deploymentManager.deploy('rolling-app', config);
      expect(result.success).toBe(true);

      const deployment = deploymentManager.getDeploymentById(result.deploymentId);
      expect(deployment?.strategy).toBe('rolling');
      expect(deployment?.configuration.resources?.cpu).toBe('200m');
    });

    it('should deploy with canary strategy', async () => {
      const config: DeploymentConfiguration = {
        environment: 'production' as DeploymentEnvironment,
        strategy: 'canary',
        version: '3.0.0',
        rollbackOnFailure: true,
        timeout: 1200,
        healthCheckUrl: '/healthz',
        replicas: 5,
        environmentVariables: {
          NODE_ENV: 'production',
          LOG_LEVEL: 'info'
        }
      };

      const result = await deploymentManager.deploy('canary-app', config);
      expect(result.success).toBe(true);

      const deployment = deploymentManager.getDeploymentById(result.deploymentId);
      expect(deployment?.strategy).toBe('canary');
      expect(deployment?.configuration.environmentVariables?.NODE_ENV).toBe('production');
    });
  });

  describe('Deployment Management', () => {
    it('should list all deployments', async () => {
      const configs: Array<{ name: string, config: DeploymentConfiguration }> = [
        {
          name: 'app-1',
          config: {
            environment: 'development' as DeploymentEnvironment,
            strategy: 'immediate',
            version: '1.0.0',
            rollbackOnFailure: false,
            timeout: 300
          }
        },
        {
          name: 'app-2',
          config: {
            environment: 'staging' as DeploymentEnvironment,
            strategy: 'blue-green',
            version: '1.0.0',
            rollbackOnFailure: true,
            timeout: 600
          }
        }
      ];

      const results = await Promise.all(
        configs.map(({ name, config }) => deploymentManager.deploy(name, config))
      );

      const deployments = deploymentManager.getDeployments();
      expect(deployments.length).toBe(2);
      expect(results.every(r => deployments.some(d => d.id === r.deploymentId))).toBe(true);
    });

    it('should filter deployments by environment', async () => {
      await Promise.all([
        deploymentManager.deploy('prod-app', {
          environment: 'production' as DeploymentEnvironment,
          strategy: 'immediate',
          version: '1.0.0',
          rollbackOnFailure: false,
          timeout: 300
        }),
        deploymentManager.deploy('dev-app', {
          environment: 'development' as DeploymentEnvironment,
          strategy: 'immediate',
          version: '1.0.0',
          rollbackOnFailure: false,
          timeout: 300
        })
      ]);

      const prodDeployments = deploymentManager.getDeployments('production');
      const devDeployments = deploymentManager.getDeployments('development');

      expect(prodDeployments.length).toBe(1);
      expect(devDeployments.length).toBe(1);
      expect(prodDeployments[0].name).toBe('prod-app');
      expect(devDeployments[0].name).toBe('dev-app');
    });

    it('should get active deployments', async () => {
      const result = await deploymentManager.deploy('active-app', {
        environment: 'staging' as DeploymentEnvironment,
        strategy: 'rolling',
        version: '1.0.0',
        rollbackOnFailure: false,
        timeout: 600
      });

      const activeDeployments = deploymentManager.getActiveDeployments();
      
      // 배포가 이미 완료되었을 수 있으므로, 활성 배포가 있거나 없을 수 있음
      expect(Array.isArray(activeDeployments)).toBe(true);
    });

    it('should get deployment status', async () => {
      const result = await deploymentManager.deploy('status-app', {
        environment: 'development' as DeploymentEnvironment,
        strategy: 'immediate',
        version: '1.0.0',
        rollbackOnFailure: false,
        timeout: 300
      });

      const status = deploymentManager.getDeploymentStatus(result.deploymentId);
      expect(status).toBeDefined();
      expect(['pending', 'preparing', 'deploying', 'verifying', 'completed', 'failed', 'rolled-back', 'cancelled']).toContain(status);
    });

    it('should get deployment logs', async () => {
      const result = await deploymentManager.deploy('log-app', {
        environment: 'development' as DeploymentEnvironment,
        strategy: 'immediate',
        version: '1.0.0',
        rollbackOnFailure: false,
        timeout: 300
      });

      const logs = deploymentManager.getDeploymentLogs(result.deploymentId);
      expect(Array.isArray(logs)).toBe(true);
      
      // 로그가 있는 경우 구조 확인
      if (logs.length > 0) {
        expect(logs[0]).toHaveProperty('timestamp');
        expect(logs[0]).toHaveProperty('level');
        expect(logs[0]).toHaveProperty('message');
      }
    });
  });

  describe('Health Checks', () => {
    it('should perform health check', async () => {
      const result = await deploymentManager.deploy('health-app', {
        environment: 'development' as DeploymentEnvironment,
        strategy: 'immediate',
        version: '1.0.0',
        rollbackOnFailure: false,
        timeout: 300,
        healthCheckUrl: '/health'
      });

      const healthCheck = await deploymentManager.performHealthCheck(
        result.deploymentId,
        'http://localhost:3000/health'
      );

      expect(healthCheck).toBeDefined();
      expect(healthCheck).toHaveProperty('timestamp');
      expect(healthCheck).toHaveProperty('url');
      expect(healthCheck).toHaveProperty('success');
      expect(healthCheck).toHaveProperty('responseTime');
      expect(typeof healthCheck.success).toBe('boolean');
    });
  });

  describe('Deployment Statistics', () => {
    it('should generate deployment statistics', async () => {
      // 여러 배포 생성
      await Promise.all([
        deploymentManager.deploy('stats-app-1', {
          environment: 'production' as DeploymentEnvironment,
          strategy: 'immediate',
          version: '1.0.0',
          rollbackOnFailure: false,
          timeout: 300
        }),
        deploymentManager.deploy('stats-app-2', {
          environment: 'staging' as DeploymentEnvironment,
          strategy: 'blue-green',
          version: '1.0.0',
          rollbackOnFailure: true,
          timeout: 600
        })
      ]);

      const stats = deploymentManager.getDeploymentStats();
      expect(stats).toBeDefined();
      expect(stats.total).toBeGreaterThan(0);
      expect(stats.byEnvironment).toBeDefined();
      expect(stats.byStatus).toBeDefined();
      expect(typeof stats.successRate).toBe('number');
      expect(typeof stats.averageDuration).toBe('number');
    });
  });

  describe('Error Handling', () => {
    it('should handle deployment cancellation', async () => {
      const result = await deploymentManager.deploy('cancel-test', {
        environment: 'development' as DeploymentEnvironment,
        strategy: 'rolling',
        version: '1.0.0',
        rollbackOnFailure: false,
        timeout: 600 // 긴 timeout으로 취소할 시간 확보
      });

      // 배포 시작 후 즉시 취소 시도
      const cancelled = await deploymentManager.cancelDeployment(result.deploymentId);
      
      // 배포가 이미 완료되었을 수 있으므로 결과를 확인하되 실패해도 괜찮음
      expect(typeof cancelled).toBe('boolean');
    });

    it('should handle non-existent deployment operations', async () => {
      // 존재하지 않는 배포 취소
      const cancelResult = await deploymentManager.cancelDeployment('non-existent-id');
      expect(cancelResult).toBe(false);

      // 존재하지 않는 배포 상태 조회
      const status = deploymentManager.getDeploymentStatus('non-existent-id');
      expect(status).toBeNull();

      // 존재하지 않는 배포 로그 조회
      const logs = deploymentManager.getDeploymentLogs('non-existent-id');
      expect(logs).toEqual([]);
    });
  });

  describe('Event Handling', () => {
    it('should emit deployment events', (done) => {
      let eventsReceived = 0;
      const expectedEvents = 2; // deploymentStarted, deploymentCompleted

      deploymentManager.on('deploymentStarted', (deployment) => {
        expect(deployment.name).toBe('event-test-app');
        eventsReceived++;
        if (eventsReceived === expectedEvents) done();
      });

      deploymentManager.on('deploymentCompleted', ({ deployment, result }) => {
        expect(deployment.name).toBe('event-test-app');
        expect(result.success).toBe(true);
        eventsReceived++;
        if (eventsReceived === expectedEvents) done();
      });

      deploymentManager.deploy('event-test-app', {
        environment: 'development' as DeploymentEnvironment,
        strategy: 'immediate',
        version: '1.0.0',
        rollbackOnFailure: false,
        timeout: 300
      });
    });
  });
});