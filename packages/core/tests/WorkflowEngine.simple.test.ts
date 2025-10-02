/**
 * @fileoverview Comprehensive WorkflowEngine unit tests
 * @module @universal-workflow-engine/core/tests
 */

import { WorkflowEngine } from '../src/engine/WorkflowEngine';
import { WorkflowDefinition, ElementType, LogLevel, ProcessType } from '@universal-workflow-engine/types';

describe('WorkflowEngine Unit Tests', () => {
  let engine: WorkflowEngine;

  beforeEach(() => {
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
  });

  afterEach(async () => {
    if (engine) {
      try {
        await engine.shutdown();
      } catch (error) {
        // 이미 종료된 경우 무시
      }
    }
    // 약간의 대기 시간으로 완전한 정리 보장
    await new Promise(resolve => setTimeout(resolve, 100));
  });

  const createMockWorkflowDefinition = (): WorkflowDefinition => ({
    id: 'test-workflow',
    name: 'Test Workflow',
    version: '1.0.0',
    processes: [
      {
        id: 'main-process',
        name: 'Main Process',
        isExecutable: true,
        processType: ProcessType.PRIVATE,
        elements: [
          {
            id: 'start',
            name: 'Start Event',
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
  });

  describe('Initialization', () => {
    test('should create WorkflowEngine instance', () => {
      expect(engine).toBeInstanceOf(WorkflowEngine);
    });

    test('should initialize successfully', async () => {
      const result = await engine.initialize();
      expect(result.success).toBe(true);
    });
  });

  describe('Workflow Management', () => {
    test('should deploy workflow successfully', async () => {
      await engine.initialize();
      const mockWorkflow = createMockWorkflowDefinition();
      const result = await engine.deployWorkflow(mockWorkflow);
      expect(result.success).toBe(true);
      
      if (result.success) {
        expect(result.value).toBeDefined();
        expect(result.value.id).toBe('test-workflow');
      }
    });

    test('should get deployed workflow', async () => {
      await engine.initialize();
      const mockWorkflow = createMockWorkflowDefinition();
      
      const deployResult = await engine.deployWorkflow(mockWorkflow);
      expect(deployResult.success).toBe(true);
      
      const getResult = await engine.getWorkflow('test-workflow');
      expect(getResult.success).toBe(true);
      
      if (getResult.success) {
        expect(getResult.value.id).toBe('test-workflow');
      }
    });

    test('should list workflows', async () => {
      await engine.initialize();
      const mockWorkflow = createMockWorkflowDefinition();
      
      await engine.deployWorkflow(mockWorkflow);
      
      const result = await engine.listWorkflows();
      expect(result.success).toBe(true);
      
      if (result.success) {
        expect(result.value).toHaveLength(1);
        expect(result.value[0].id).toBe('test-workflow');
      }
    });
  });

  describe('Error Handling', () => {
    test('should handle workflow not found', async () => {
      await engine.initialize();
      
      const result = await engine.getWorkflow('non-existent');
      expect(result.success).toBe(false);
      
      if (!result.success) {
        expect(result.error.message).toContain('not found');
      }
    });
  });
});