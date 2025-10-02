/**
 * @fileoverview Basic WorkflowEngine integration tests
 * @module @universal-workflow-engine/core/tests
 */

import { WorkflowEngine } from '../src/engine/WorkflowEngine';
import { Logger } from '@universal-workflow-engine/types';

// Mock logger for testing
const mockLogger: Logger = {
  trace: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
};

describe('WorkflowEngine - Basic Integration', () => {
  let engine: WorkflowEngine;

  beforeEach(() => {
    engine = new WorkflowEngine({
      runtime: {
        maxConcurrentProcesses: 10,
        defaultTimeout: 30000,
        enableMetrics: true
      }
    });
  });

  afterEach(async () => {
    if (engine.isInitialized()) {
      await engine.shutdown();
    }
  });

  describe('Engine Lifecycle', () => {
    test('should create engine instance', () => {
      expect(engine).toBeDefined();
      expect(engine.isInitialized()).toBe(false);
    });

    test('should initialize successfully', async () => {
      const result = await engine.initialize();
      expect(result.success).toBe(true);
      expect(engine.isInitialized()).toBe(true);
    });

    test('should shutdown gracefully', async () => {
      await engine.initialize();
      const result = await engine.shutdown();
      expect(result.success).toBe(true);
      expect(engine.isInitialized()).toBe(false);
    });

    test('should handle multiple initializations', async () => {
      await engine.initialize();
      const result = await engine.initialize();
      expect(result.success).toBe(true);
      expect(engine.isInitialized()).toBe(true);
    });
  });

  describe('Basic Workflow Operations', () => {
    // Simple mock workflow for testing basic operations
    const simpleWorkflow = {
      id: 'simple-test',
      name: 'Simple Test Workflow',
      version: '1.0.0',
      processes: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    beforeEach(async () => {
      await engine.initialize();
    });

    test('should deploy simple workflow', async () => {
      const result = await engine.deployWorkflow(simpleWorkflow);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.value.id).toBe('simple-test');
      }
    });

    test('should retrieve deployed workflow', async () => {
      await engine.deployWorkflow(simpleWorkflow);
      
      const result = await engine.getWorkflow('simple-test');
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.value.id).toBe('simple-test');
        expect(result.value.name).toBe('Simple Test Workflow');
      }
    });

    test('should list deployed workflows', async () => {
      await engine.deployWorkflow(simpleWorkflow);
      
      const result = await engine.listWorkflows();
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.value).toHaveLength(1);
        expect(result.value[0].id).toBe('simple-test');
      }
    });

    test('should undeploy workflow', async () => {
      await engine.deployWorkflow(simpleWorkflow);
      
      const undeployResult = await engine.undeployWorkflow('simple-test');
      expect(undeployResult.success).toBe(true);
      
      const getResult = await engine.getWorkflow('simple-test');
      expect(getResult.success).toBe(false);
    });

    test('should handle workflow not found', async () => {
      const result = await engine.getWorkflow('non-existent');
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.message).toContain('not found');
      }
    });

    test('should validate workflow before deployment', async () => {
      const invalidWorkflow = {
        ...simpleWorkflow,
        id: '', // Invalid empty ID
      };

      const result = await engine.deployWorkflow(invalidWorkflow);
      expect(result.success).toBe(false);
    });
  });

  describe('Basic Process Operations', () => {
    const testWorkflow = {
      id: 'process-test',
      name: 'Process Test Workflow',
      version: '1.0.0',
      processes: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    beforeEach(async () => {
      await engine.initialize();
      await engine.deployWorkflow(testWorkflow);
    });

    test('should start process instance', async () => {
      const result = await engine.startProcess('process-test', { mode: 'async' });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.value.workflowId).toBe('process-test');
        expect(result.value.id).toBeDefined();
      }
    });

    test('should handle start process with invalid workflow', async () => {
      const result = await engine.startProcess('non-existent', { mode: 'async' });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.message).toContain('not found');
      }
    });

    test('should get process instance', async () => {
      const startResult = await engine.startProcess('process-test', { mode: 'async' });
      expect(startResult.success).toBe(true);
      
      if (startResult.success) {
        const processId = startResult.value.id;
        const getResult = await engine.getProcessInstance(processId);
        expect(getResult.success).toBe(true);
        if (getResult.success) {
          expect(getResult.value.id).toBe(processId);
        }
      }
    });

    test('should handle process instance not found', async () => {
      const result = await engine.getProcessInstance('non-existent');
      expect(result.success).toBe(false);
    });

    test('should cancel process instance', async () => {
      const startResult = await engine.startProcess('process-test', { mode: 'async' });
      expect(startResult.success).toBe(true);
      
      if (startResult.success) {
        const processId = startResult.value.id;
        const cancelResult = await engine.cancelProcess(processId, 'Test cancellation');
        expect(cancelResult.success).toBe(true);
      }
    });
  });

  describe('Error Handling', () => {
    test('should handle operations when not initialized', async () => {
      const workflow = {
        id: 'test',
        name: 'Test',
        version: '1.0.0',
        processes: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const result = await engine.deployWorkflow(workflow);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.message).toContain('not initialized');
      }
    });

    test('should handle start process when not initialized', async () => {
      const result = await engine.startProcess('test', { mode: 'async' });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.message).toContain('not initialized');
      }
    });
  });
});