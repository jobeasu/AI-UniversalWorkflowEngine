import { EventEmitter } from 'eventemitter3';
import { ProcessDefinition, ProcessInstanceState, ID, AsyncResult, Logger, LogLevel } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';

export interface ProcessInstance {
  id: ID;
  definitionId: ID;
  state: ProcessInstanceState;
  inputs: Record<string, any>;
  outputs: Record<string, any>;
  currentStepId: ID | null;
  startTime: Date;
  endTime?: Date;
  variables: Record<string, any>;
}

export interface WorkflowStep {
  id: ID;
  name: string;
  type: string;
  config?: Record<string, any>;
}

export interface ProcessEngineConfig {
  maxConcurrentProcesses?: number;
  stepTimeout?: number;
  enableParallelExecution?: boolean;
  logLevel?: LogLevel;
}

export interface TaskExecutionResult {
  success: boolean;
  outputs?: Record<string, any>;
  error?: Error;
  executionTime?: number;
}

export interface ProcessExecutionResult {
  success: boolean;
  processId: ID;
  outputs?: Record<string, any>;
  error?: Error;
  executionTime?: number;
  completedSteps?: number;
  totalSteps?: number;
}

export interface ProcessEngineEvents {
  'process:started': (processInstance: ProcessInstance) => void;
  'process:completed': (processInstance: ProcessInstance, result: ProcessExecutionResult) => void;
  'process:failed': (processInstance: ProcessInstance, error: Error) => void;
  'process:step:started': (processInstance: ProcessInstance, step: WorkflowStep) => void;
  'process:step:completed': (processInstance: ProcessInstance, step: WorkflowStep, result: TaskExecutionResult) => void;
  'process:step:failed': (processInstance: ProcessInstance, step: WorkflowStep, error: Error) => void;
  'process:state:changed': (processInstance: ProcessInstance, oldState: ProcessInstanceState, newState: ProcessInstanceState) => void;
}

export class ProcessEngine extends EventEmitter<ProcessEngineEvents> {
  private readonly config: ProcessEngineConfig;
  private readonly logger: Logger;
  private readonly runningProcesses: Map<ID, ProcessInstance>;

  constructor(config: ProcessEngineConfig = {}) {
    super();
    this.config = {
      maxConcurrentProcesses: 100,
      stepTimeout: 30000,
      enableParallelExecution: true,
      logLevel: LogLevel.INFO,
      ...config
    };
    this.logger = createLogger('ProcessEngine', this.config.logLevel);
    this.runningProcesses = new Map();
  }

  public async startProcess(
    processDefinition: ProcessDefinition,
    inputs: Record<string, any> = {}
  ): Promise<AsyncResult<ProcessInstance>> {
    try {
      // 동시 실행 프로세스 수 확인
      if (this.runningProcesses.size >= this.config.maxConcurrentProcesses!) {
        return { 
          success: false, 
          error: new Error(`Maximum concurrent processes (${this.config.maxConcurrentProcesses}) exceeded`) 
        };
      }

      const processInstance: ProcessInstance = {
        id: this.generateId(),
        definitionId: processDefinition.id,
        state: ProcessInstanceState.Running,
        inputs,
        outputs: {},
        currentStepId: null,
        startTime: new Date(),
        variables: { ...inputs }
      };

      this.runningProcesses.set(processInstance.id, processInstance);
      this.emit('process:started', processInstance);

      // 비동기로 프로세스 실행 시작
      this.executeProcess(processDefinition, processInstance).catch(error => {
        this.logger.error(`Process execution failed for ${processInstance.id}:`, error);
        this.updateProcessState(processInstance, ProcessInstanceState.Failed);
        this.emit('process:failed', processInstance, error);
      });

      return { success: true, value: processInstance };
    } catch (error) {
      this.logger.error('Failed to start process:', error as Error);
      return { success: false, error: error as Error };
    }
  }

  public async stopProcess(processId: ID): Promise<AsyncResult<void>> {
    try {
      const processInstance = this.runningProcesses.get(processId);
      if (!processInstance) {
        return { success: false, error: new Error(`Process ${processId} not found`) };
      }

      this.updateProcessState(processInstance, ProcessInstanceState.Cancelled);
      this.runningProcesses.delete(processId);

      return { success: true, value: undefined };
    } catch (error) {
      this.logger.error(`Failed to stop process ${processId}:`, error as Error);
      return { success: false, error: error as Error };
    }
  }

  public getProcess(processId: ID): ProcessInstance | null {
    return this.runningProcesses.get(processId) || null;
  }

  public getRunningProcesses(): ProcessInstance[] {
    return Array.from(this.runningProcesses.values());
  }

  private updateProcessState(processInstance: ProcessInstance, newState: ProcessInstanceState): void {
    const oldState = processInstance.state;
    processInstance.state = newState;
    
    if (newState === ProcessInstanceState.Completed || 
        newState === ProcessInstanceState.Failed || 
        newState === ProcessInstanceState.Cancelled) {
      processInstance.endTime = new Date();
    }

    this.emit('process:state:changed', processInstance, oldState, newState);
  }

  /**
   * 프로세스 실행 로직
   */
  private async executeProcess(
    processDefinition: ProcessDefinition,
    processInstance: ProcessInstance
  ): Promise<void> {
    try {
      this.logger.info(`Starting process execution: ${processInstance.id}`);
      
      // 프로세스 정의에서 실행할 단계들 추출
      const steps = this.extractStepsFromDefinition(processDefinition);
      
      for (const step of steps) {
        // 프로세스가 취소되거나 중단된 경우 종료
        if (processInstance.state === ProcessInstanceState.Cancelled) {
          this.logger.info(`Process ${processInstance.id} was cancelled during step ${step.id}`);
          return;
        }

        processInstance.currentStepId = step.id;
        this.emit('process:step:started', processInstance, step);

        try {
          const result = await this.executeStep(step, processInstance);
          
          if (result.success) {
            // 단계 실행 성공
            if (result.outputs) {
              Object.assign(processInstance.variables, result.outputs);
              Object.assign(processInstance.outputs, result.outputs);
            }
            this.emit('process:step:completed', processInstance, step, result);
          } else {
            // 단계 실행 실패
            this.emit('process:step:failed', processInstance, step, result.error!);
            throw result.error;
          }
        } catch (stepError) {
          this.logger.error(`Step ${step.id} failed in process ${processInstance.id}:`, stepError as Error);
          this.updateProcessState(processInstance, ProcessInstanceState.Failed);
          throw stepError;
        }
      }

      // 모든 단계 완료
      this.updateProcessState(processInstance, ProcessInstanceState.Completed);
      
      const result: ProcessExecutionResult = {
        success: true,
        processId: processInstance.id,
        outputs: processInstance.outputs,
        executionTime: processInstance.endTime!.getTime() - processInstance.startTime.getTime(),
        completedSteps: steps.length,
        totalSteps: steps.length
      };
      
      this.emit('process:completed', processInstance, result);
      this.runningProcesses.delete(processInstance.id);

    } catch (error) {
      this.logger.error(`Process execution failed for ${processInstance.id}:`, error as Error);
      this.updateProcessState(processInstance, ProcessInstanceState.Failed);
      this.runningProcesses.delete(processInstance.id);
      throw error;
    }
  }

  /**
   * 프로세스 정의에서 실행 단계들을 추출
   */
  private extractStepsFromDefinition(processDefinition: ProcessDefinition): WorkflowStep[] {
    // 간단한 구현: elements를 단계로 변환
    if (!processDefinition.elements || processDefinition.elements.length === 0) {
      return [];
    }

    // 실행 가능한 요소 타입들을 문자열로 비교
    const executableTypes = ['Task', 'ServiceTask', 'UserTask', 'ScriptTask'];
    
    return processDefinition.elements
      .filter(element => executableTypes.includes(element.type.toString()))
      .map(element => ({
        id: element.id,
        name: element.name || element.id,
        type: element.type.toString().toLowerCase(),
        config: {}
      }));
  }

  /**
   * 개별 단계 실행
   */
  private async executeStep(
    step: WorkflowStep,
    processInstance: ProcessInstance
  ): Promise<TaskExecutionResult> {
    const startTime = Date.now();
    
    try {
      this.logger.debug(`Executing step ${step.id} in process ${processInstance.id}`);

      // 타임아웃 처리
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error(`Step ${step.id} timed out`)), this.config.stepTimeout);
      });

      const executionPromise = this.performStepExecution(step, processInstance);
      
      const result = await Promise.race([executionPromise, timeoutPromise]);
      const executionTime = Date.now() - startTime;

      return {
        success: true,
        outputs: result,
        executionTime
      };
    } catch (error) {
      const executionTime = Date.now() - startTime;
      return {
        success: false,
        error: error as Error,
        executionTime
      };
    }
  }

  /**
   * 실제 단계 실행 로직 (구체적인 구현은 확장 가능)
   */
  private async performStepExecution(
    step: WorkflowStep,
    processInstance: ProcessInstance
  ): Promise<Record<string, any>> {
    // 기본 구현: 단계 타입에 따른 처리
    switch (step.type) {
      case 'task':
      case 'serviceTask':
        return this.executeServiceTask(step, processInstance);
      
      case 'userTask':
        return this.executeUserTask(step, processInstance);
      
      default:
        this.logger.warn(`Unknown step type: ${step.type}, skipping...`);
        return {};
    }
  }

  /**
   * 서비스 태스크 실행
   */
  private async executeServiceTask(
    step: WorkflowStep,
    _processInstance: ProcessInstance
  ): Promise<Record<string, any>> {
    // 기본 구현: 설정된 서비스 호출 시뮬레이션
    const delay = (step.config && step.config['delay']) ? Number(step.config['delay']) : 100;
    await new Promise(resolve => setTimeout(resolve, delay));
    
    return {
      [`${step.id}_result`]: `Completed service task: ${step.name}`,
      [`${step.id}_timestamp`]: new Date().toISOString()
    };
  }

  /**
   * 사용자 태스크 실행 (기본적으로는 자동 완료)
   */
  private async executeUserTask(
    step: WorkflowStep,
    _processInstance: ProcessInstance
  ): Promise<Record<string, any>> {
    // 기본 구현: 자동 완료 (실제로는 사용자 입력 대기)
    const delay = (step.config && step.config['delay']) ? Number(step.config['delay']) : 50;
    await new Promise(resolve => setTimeout(resolve, delay));
    
    return {
      [`${step.id}_result`]: `Completed user task: ${step.name}`,
      [`${step.id}_user`]: 'system_auto',
      [`${step.id}_timestamp`]: new Date().toISOString()
    };
  }

  private generateId(): string {
    return `proc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Shutdown the process engine
   */
  public async shutdown(): Promise<void> {
    // Stop all running processes
    for (const processInstance of this.runningProcesses.values()) {
      await this.stopProcess(processInstance.id);
    }
    
    this.runningProcesses.clear();
    this.logger.info('ProcessEngine shutdown completed');
  }
}
