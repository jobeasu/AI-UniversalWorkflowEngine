/**
 * Mock Implementation for Universal Workflow Engine
 * 테스트를 위한 모의 구현체
 */

export interface WorkflowDefinition {
    id: string;
    name: string;
    version: string;
    steps: Array<{
        id: string;
        type: 'task' | 'parallel' | 'decision';
        component?: string;
        condition?: string;
        branches?: Array<Array<any>>;
        expression?: string;
        node?: string;
    }>;
}

export interface WorkflowResult {
    status: 'completed' | 'failed' | 'timeout' | 'resource_limited';
    output?: any;
    executionTime?: number;
    steps?: Array<{ id: string; executed: boolean }>;
    parallelExecution?: boolean;
    branches?: Array<any>;
    sequentialEstimate?: number;
    executedBranch?: string;
    variables?: { [key: string]: any };
    componentVersions?: { [key: string]: string };
    executionNodes?: string[];
    failoverEvents?: Array<any>;
    recordsProcessed?: number;
    memoryUsage?: { used: number; peak?: number; average?: number };
    restoredFromBackup?: boolean;
    retries?: number;
    error?: { code: string; message?: string };
    interrupted?: boolean;
    securityIssues?: Array<{ type: string }>;
}

export interface ComponentInstance {
    id: string;
    name: string;
    version: string;
    interface: {
        inputs: Array<{ name: string; type: string }>;
        outputs: Array<{ name: string; type: string }>;
    };
    implementation: (input: any) => Promise<any>;
}

export interface ExecutionContext {
    debug?: boolean;
    context?: any;
    timeout?: number;
    slowMode?: boolean;
    pauseAt?: string;
    retryPolicy?: {
        maxRetries: number;
        backoffStrategy: string;
    };
    metadata?: {
        user?: string;
        session?: string;
    };
    forceEnvironment?: string;
}

export class UniversalWorkflowEngine {
    private initialized = false;
    private environment = 'pc'; // default environment
    
    constructor(config?: { forceEnvironment?: string }) {
        if (config?.forceEnvironment) {
            this.environment = config.forceEnvironment;
        }
    }

    async initialize(): Promise<void> {
        this.initialized = true;
    }

    async dispose(): Promise<void> {
        this.initialized = false;
    }

    async detectEnvironment(): Promise<string> {
        return this.environment;
    }

    async setupInfrastructure(): Promise<{ type: string }> {
        return { type: this.environment };
    }

    async validateWorkflow(workflow: WorkflowDefinition): Promise<{
        isValid: boolean;
        errors: string[];
        warnings: string[];
    }> {
        return {
            isValid: true,
            errors: [],
            warnings: []
        };
    }

    async resolveDependencies(workflow: WorkflowDefinition): Promise<{
        resolved: boolean;
        components: Array<{ id: string; version: string }>;
    }> {
        return {
            resolved: true,
            components: workflow.steps
                .filter(step => step.component)
                .map(step => ({ id: step.component!, version: '1.0.0' }))
        };
    }

    async execute(
        workflow: WorkflowDefinition,
        input?: any,
        options?: ExecutionContext
    ): Promise<WorkflowResult> {
        if (!this.initialized) {
            throw new Error('Engine not initialized');
        }

        // 시뮬레이션된 실행 시간
        const executionTime = Math.random() * 1000 + 100;
        
        // 기본 결과
        const result: WorkflowResult = {
            status: 'completed',
            executionTime,
            steps: workflow.steps.map(step => ({ id: step.id, executed: true })),
            output: { processed: true, input }
        };

        // 워크플로우 타입별 특수 처리
        if (workflow.id.includes('parallel')) {
            result.parallelExecution = true;
            result.branches = workflow.steps
                .filter(step => step.type === 'parallel')
                .flatMap(step => step.branches || []);
            result.sequentialEstimate = executionTime * 2;
        }

        if (workflow.id.includes('conditional')) {
            const inputValue = input?.input?.value || 0;
            result.executedBranch = inputValue > 100 ? 'branch-high' : 'branch-low';
        }

        // 디버그 모드 처리
        if (options?.debug) {
            result.variables = { ...input };
            result.componentVersions = {};
            workflow.steps.forEach(step => {
                if (step.component) {
                    result.componentVersions![step.id] = step.component + '@1.0.0';
                }
            });
        }

        // 특수 시나리오 처리
        if (workflow.id.includes('memory-test')) {
            result.memoryUsage = { used: 50000000 }; // 50MB
        }

        if (workflow.id.includes('distributed')) {
            result.executionNodes = ['node1', 'node2'];
            result.failoverEvents = [];
        }

        if (workflow.id.includes('large-data')) {
            result.recordsProcessed = input?.input?.recordCount || 1000000;
            result.memoryUsage = { used: 500000000, peak: 800000000 }; // 500MB used, 800MB peak
        }

        if (workflow.id.includes('backup')) {
            result.restoredFromBackup = true;
        }

        if (workflow.id.includes('flaky')) {
            result.retries = Math.floor(Math.random() * 3) + 1;
        }

        if (workflow.id.includes('timeout') && options?.timeout && options.timeout < 10000) {
            result.status = 'timeout';
            result.error = { code: 'EXECUTION_TIMEOUT' };
        }

        return result;
    }

    // Mock methods for various managers
    getEventManager() {
        return {
            subscribe: (event: string, handler: Function, options?: any) => {
                // Mock implementation
            },
            publish: async (event: string, data: any) => {
                // Mock implementation
            }
        };
    }

    getStateManager() {
        const states = new Map();
        return {
            saveState: async (sessionId: string, state: any) => {
                states.set(sessionId, JSON.parse(JSON.stringify(state)));
            },
            loadState: async (sessionId: string) => {
                return states.get(sessionId);
            },
            updateState: async (sessionId: string, update: any) => {
                const current = states.get(sessionId) || {};
                states.set(sessionId, { ...current, ...update });
            },
            onStateChange: (handler: Function) => {
                // Mock implementation
            }
        };
    }

    getPlatformAdapter(environment: string) {
        return {
            getCapabilities: async () => ({
                workerPool: true,
                dataStore: true,
                messageQueue: true
            }),
            benchmark: async () => ({
                throughput: environment === 'server' ? 1000 : 100,
                maxConcurrency: environment === 'server' ? 100 : 10
            })
        };
    }

    getResourceManager() {
        return {
            getMemoryUsage: async () => ({
                used: 100000000 + Math.random() * 50000000 // 100-150MB
            }),
            cleanup: async () => {},
            setCpuLimit: async (limit: number) => {},
            getCpuUsage: async () => ({
                average: Math.random() * 80
            }),
            setMemoryLimit: async (limit: string) => {}
        };
    }

    getSecurityManager() {
        return {
            executeIsolated: async (component: string, input: any, restrictions: any) => ({
                executed: true,
                securityViolations: []
            }),
            createContext: async (permissions: any) => ({
                permissions: permissions.permissions
            })
        };
    }

    getComponentRegistry() {
        return {
            register: async (component: ComponentInstance) => {},
            find: async (query: any) => [
                {
                    id: 'test-component',
                    name: query.name || 'Test Component',
                    version: '1.0.0'
                }
            ]
        };
    }

    getAIRecommender() {
        return {
            recommend: async (query: string, options: any) => [
                {
                    confidence: 0.9,
                    component: {
                        id: 'json-processor',
                        name: 'JSON Processor',
                        tags: ['json', 'conversion']
                    }
                },
                {
                    confidence: 0.8,
                    component: {
                        id: 'data-transformer',
                        name: 'Data Transformer',
                        tags: ['data', 'transform']
                    }
                }
            ].slice(0, options.maxResults)
        };
    }

    getVersionManager() {
        return {
            checkCompatibility: async (comp1: string, comp2: string) => ({
                compatible: true,
                warnings: []
            })
        };
    }

    getComponentLoader() {
        return {
            loadFromUrl: async (url: string) => ({
                metadata: { name: 'XML Parser' },
                execute: async () => {}
            }),
            load: async (componentId: string) => ({
                id: componentId,
                execute: async () => {}
            })
        };
    }

    getDebugger() {
        let paused = false;
        const breakpoints = new Map();
        
        return {
            setBreakpoint: async (stepId: string, condition?: any) => {
                breakpoints.set(stepId, condition);
            },
            onPause: (handler: Function) => {
                // Mock implementation
            },
            waitForPause: async () => {
                await new Promise(resolve => setTimeout(resolve, 100));
            },
            continue: async () => {
                paused = false;
                return { status: 'completed' };
            },
            setVariable: async (path: string, value: any) => {},
            replaceComponent: async (stepId: string, componentId: string) => {}
        };
    }

    getDistributedCoordinator() {
        return {
            getAvailableNodes: async () => [
                { id: 'node1', status: 'active' },
                { id: 'node2', status: 'active' },
                { id: 'node3', status: 'active' }
            ],
            simulateNodeFailure: async (nodeId: string) => {}
        };
    }

    getOptimizer() {
        return {
            optimizeForParallelism: async (workflow: WorkflowDefinition) => ({
                parallelGroups: [{
                    tasks: workflow.steps.filter(step => step.type === 'task')
                }]
            })
        };
    }

    getPerformanceMonitor() {
        return {
            getMetrics: async () => ({
                executionTime: Math.random() * 1000,
                memoryUsage: { used: 100000000, peak: 150000000 },
                cpuUtilization: Math.random() * 100,
                throughput: Math.random() * 100
            }),
            startMonitoring: async () => {},
            stopMonitoring: async () => {}
        };
    }

    getAlertManager() {
        return {
            onAlert: (handler: Function) => {},
            setThreshold: async (metric: string, value: number) => {}
        };
    }

    getAutoScaler() {
        let instances = 2;
        
        return {
            setMinInstances: async (min: number) => {},
            setMaxInstances: async (max: number) => {},
            getCurrentInstances: async () => {
                // 부하에 따라 인스턴스 수 조정 시뮬레이션
                instances = Math.min(10, instances + Math.floor(Math.random() * 3));
                return instances;
            }
        };
    }

    getDeployer() {
        return {
            deploy: async (config: any) => {
                await new Promise(resolve => setTimeout(resolve, 100));
            }
        };
    }

    getBackupService() {
        const backups = new Map();
        
        return {
            createBackup: async (name: string) => {
                const backupId = `backup_${Date.now()}`;
                backups.set(backupId, { name, timestamp: Date.now() });
                return backupId;
            },
            restore: async (backupId: string) => {
                return backups.has(backupId);
            }
        };
    }

    getAuditor() {
        return {
            getLogs: async () => [
                {
                    action: 'workflow_execution',
                    user: 'test-user',
                    workflowId: 'test-workflow-1',
                    timestamp: Date.now()
                }
            ]
        };
    }

    getComplianceChecker() {
        return {
            check: async (workflow: WorkflowDefinition) => ({
                compliant: true,
                violations: [],
                recommendations: ['Add error handling', 'Include logging']
            })
        };
    }

    getBenchmark() {
        return {
            run: async (config: any) => ({
                totalExecutions: Math.floor(Math.random() * 1000) + 500,
                throughput: Math.random() * 50 + 10,
                averageLatency: Math.random() * 2000 + 500,
                errorRate: Math.random() * 0.01
            }),
            memoryTest: async (config: any) => ({
                memoryLeakDetected: false,
                peakMemory: 800000000,
                averageMemory: 500000000
            })
        };
    }

    getCleanupService() {
        return {
            cleanupTestData: async () => {}
        };
    }

    async executeComponent(component: ComponentInstance, input: any): Promise<any> {
        // 보안 체크 시뮬레이션
        if (component.id === 'malicious') {
            throw new Error('Security violation: Unauthorized file access');
        }
        
        return component.implementation(input);
    }
}

// 유틸리티 함수
export async function measureTime(fn: () => Promise<any>): Promise<number> {
    const start = Date.now();
    await fn();
    return Date.now() - start;
}