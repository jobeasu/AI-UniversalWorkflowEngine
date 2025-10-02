/**
 * ScalabilityManager.ts
 * 시스템 확장성 관리 및 자동 스케일링
 * 로드 밸런싱 및 리소스 할당 최적화
 */

import { EventEmitter } from 'events';
import { Logger } from './utils/SimpleLogger';
import { PerformanceProfiler, SystemMetrics } from './PerformanceProfiler';

export interface ScalingRule {
    id: string;
    name: string;
    type: 'scale-up' | 'scale-down' | 'scale-out' | 'scale-in';
    conditions: {
        cpuThreshold?: number;
        memoryThreshold?: number;
        throughputThreshold?: number;
        responseTimeThreshold?: number;
        queueLengthThreshold?: number;
    };
    actions: {
        resourceMultiplier?: number;
        instanceCount?: number;
        redistributeLoad?: boolean;
    };
    cooldownPeriod: number; // 밀리초
    enabled: boolean;
}

export interface ScalingEvent {
    id: string;
    timestamp: Date;
    type: 'scale-up' | 'scale-down' | 'scale-out' | 'scale-in';
    trigger: string;
    beforeState: ResourceState;
    afterState: ResourceState;
    success: boolean;
    duration: number;
}

export interface ResourceState {
    cpuAllocation: number;
    memoryAllocation: number;
    instanceCount: number;
    throughput: number;
    responseTime: number;
    utilization: {
        cpu: number;
        memory: number;
        network: number;
    };
}

export interface LoadBalancingStrategy {
    type: 'round-robin' | 'least-connections' | 'weighted' | 'ip-hash' | 'adaptive';
    parameters: Record<string, any>;
    weights?: Record<string, number>;
}

export interface WorkloadDistribution {
    nodeId: string;
    load: number;
    capacity: number;
    utilization: number;
    health: 'healthy' | 'warning' | 'critical';
    responseTime: number;
}

export class ScalabilityManager extends EventEmitter {
    private logger: Logger;
    private profiler: PerformanceProfiler;
    private scalingRules: Map<string, ScalingRule> = new Map();
    private scalingHistory: ScalingEvent[] = [];
    private currentResourceState: ResourceState;
    private loadBalancingStrategy: LoadBalancingStrategy;
    private workloadNodes: Map<string, WorkloadDistribution> = new Map();
    private isAutoScalingEnabled = false;
    private cooldownTimers: Map<string, NodeJS.Timeout> = new Map();

    constructor(profiler: PerformanceProfiler) {
        super();
        this.logger = new Logger('ScalabilityManager');
        this.profiler = profiler;
        
        this.currentResourceState = this.initializeResourceState();
        this.loadBalancingStrategy = this.getDefaultLoadBalancingStrategy();
        
        this.initializeDefaultScalingRules();
        this.setupEventHandlers();
    }

    /**
     * 기본 리소스 상태 초기화
     */
    private initializeResourceState(): ResourceState {
        return {
            cpuAllocation: 100,
            memoryAllocation: 100,
            instanceCount: 1,
            throughput: 0,
            responseTime: 0,
            utilization: {
                cpu: 0,
                memory: 0,
                network: 0
            }
        };
    }

    /**
     * 기본 로드 밸런싱 전략
     */
    private getDefaultLoadBalancingStrategy(): LoadBalancingStrategy {
        return {
            type: 'adaptive',
            parameters: {
                responseTimeWeight: 0.4,
                cpuWeight: 0.3,
                memoryWeight: 0.2,
                networkWeight: 0.1
            }
        };
    }

    /**
     * 기본 스케일링 규칙 초기화
     */
    private initializeDefaultScalingRules(): void {
        // CPU 기반 스케일 업
        this.addScalingRule({
            id: 'cpu-scale-up',
            name: 'CPU 기반 스케일 업',
            type: 'scale-up',
            conditions: { cpuThreshold: 80 },
            actions: { resourceMultiplier: 1.5 },
            cooldownPeriod: 300000, // 5분
            enabled: true
        });

        // CPU 기반 스케일 다운
        this.addScalingRule({
            id: 'cpu-scale-down',
            name: 'CPU 기반 스케일 다운',
            type: 'scale-down',
            conditions: { cpuThreshold: 20 },
            actions: { resourceMultiplier: 0.8 },
            cooldownPeriod: 600000, // 10분
            enabled: true
        });

        // 메모리 기반 스케일 업
        this.addScalingRule({
            id: 'memory-scale-up',
            name: '메모리 기반 스케일 업',
            type: 'scale-up',
            conditions: { memoryThreshold: 85 },
            actions: { resourceMultiplier: 1.3 },
            cooldownPeriod: 300000,
            enabled: true
        });

        // 응답 시간 기반 스케일 아웃
        this.addScalingRule({
            id: 'response-time-scale-out',
            name: '응답 시간 기반 스케일 아웃',
            type: 'scale-out',
            conditions: { responseTimeThreshold: 5000 },
            actions: { instanceCount: 1 },
            cooldownPeriod: 180000, // 3분
            enabled: true
        });

        // 처리량 기반 스케일 인
        this.addScalingRule({
            id: 'throughput-scale-in',
            name: '처리량 기반 스케일 인',
            type: 'scale-in',
            conditions: { throughputThreshold: 10 },
            actions: { instanceCount: -1 },
            cooldownPeriod: 900000, // 15분
            enabled: true
        });
    }

    /**
     * 이벤트 핸들러 설정
     */
    private setupEventHandlers(): void {
        this.profiler.on('metricsCollected', this.handleMetricsUpdate.bind(this));
        this.profiler.on('threshold-exceeded', this.handleThresholdExceeded.bind(this));
    }

    /**
     * 메트릭 업데이트 처리
     */
    private async handleMetricsUpdate(event: any): Promise<void> {
        const metrics = event.metrics as SystemMetrics;
        
        // 리소스 상태 업데이트
        this.updateResourceState(metrics);
        
        // 자동 스케일링 평가
        if (this.isAutoScalingEnabled) {
            await this.evaluateScalingRules(metrics);
        }
        
        // 로드 밸런싱 최적화
        await this.optimizeLoadBalancing(metrics);
    }

    private async handleThresholdExceeded(event: any): Promise<void> {
        this.logger.warn(`임계값 초과로 인한 긴급 스케일링 평가: ${event.type}`);
        
        if (this.isAutoScalingEnabled) {
            const status = await this.profiler.getSystemStatus();
            const currentMetrics = status.current;
            if (currentMetrics) {
                await this.evaluateScalingRules(currentMetrics, true);
            }
        }
    }

    /**
     * 리소스 상태 업데이트
     */
    private updateResourceState(metrics: SystemMetrics): void {
        this.currentResourceState.utilization = {
            cpu: metrics.cpu.usage,
            memory: metrics.memory.usage,
            network: (metrics.network.rx + metrics.network.tx) / 1024 / 1024 // MB/s
        };
        
        this.currentResourceState.responseTime = this.calculateAverageResponseTime();
        this.currentResourceState.throughput = this.calculateThroughput();
    }

    private calculateAverageResponseTime(): number {
        // 실제 구현에서는 실제 응답 시간 측정
        return Math.random() * 1000 + 500; // 임시 구현
    }

    private calculateThroughput(): number {
        // 실제 구현에서는 실제 처리량 측정
        return Math.random() * 1000 + 100; // 임시 구현
    }

    /**
     * 스케일링 규칙 추가
     */
    addScalingRule(rule: ScalingRule): void {
        this.scalingRules.set(rule.id, rule);
        this.logger.info(`스케일링 규칙 추가: ${rule.name}`);
    }

    /**
     * 스케일링 규칙 평가
     */
    private async evaluateScalingRules(metrics: SystemMetrics, emergency = false): Promise<void> {
        for (const [ruleId, rule] of this.scalingRules) {
            if (!rule.enabled) continue;
            
            // 쿨다운 체크 (긴급 상황에서는 무시)
            if (!emergency && this.cooldownTimers.has(ruleId)) {
                continue;
            }
            
            // 규칙 조건 확인
            if (this.evaluateScalingConditions(rule, metrics)) {
                await this.executeScalingAction(rule);
                
                // 쿨다운 타이머 설정
                this.setCooldownTimer(ruleId, rule.cooldownPeriod);
            }
        }
    }

    /**
     * 스케일링 조건 평가
     */
    private evaluateScalingConditions(rule: ScalingRule, metrics: SystemMetrics): boolean {
        const { conditions } = rule;
        
        if (conditions.cpuThreshold) {
            if (rule.type.includes('up') && metrics.cpu.usage < conditions.cpuThreshold) return false;
            if (rule.type.includes('down') && metrics.cpu.usage > conditions.cpuThreshold) return false;
        }
        
        if (conditions.memoryThreshold) {
            if (rule.type.includes('up') && metrics.memory.usage < conditions.memoryThreshold) return false;
            if (rule.type.includes('down') && metrics.memory.usage > conditions.memoryThreshold) return false;
        }
        
        if (conditions.responseTimeThreshold) {
            if (rule.type.includes('out') && this.currentResourceState.responseTime < conditions.responseTimeThreshold) return false;
            if (rule.type.includes('in') && this.currentResourceState.responseTime > conditions.responseTimeThreshold) return false;
        }
        
        if (conditions.throughputThreshold) {
            if (rule.type.includes('out') && this.currentResourceState.throughput > conditions.throughputThreshold) return false;
            if (rule.type.includes('in') && this.currentResourceState.throughput < conditions.throughputThreshold) return false;
        }
        
        return true;
    }

    /**
     * 스케일링 액션 실행
     */
    private async executeScalingAction(rule: ScalingRule): Promise<void> {
        const beforeState = { ...this.currentResourceState };
        const startTime = Date.now();
        
        this.logger.info(`스케일링 액션 실행: ${rule.name}`);
        
        try {
            switch (rule.type) {
                case 'scale-up':
                    await this.scaleUp(rule.actions.resourceMultiplier || 1.5);
                    break;
                case 'scale-down':
                    await this.scaleDown(rule.actions.resourceMultiplier || 0.8);
                    break;
                case 'scale-out':
                    await this.scaleOut(rule.actions.instanceCount || 1);
                    break;
                case 'scale-in':
                    await this.scaleIn(Math.abs(rule.actions.instanceCount || 1));
                    break;
            }
            
            const scalingEvent: ScalingEvent = {
                id: `scaling_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                timestamp: new Date(),
                type: rule.type,
                trigger: rule.name,
                beforeState,
                afterState: { ...this.currentResourceState },
                success: true,
                duration: Date.now() - startTime
            };
            
            this.scalingHistory.push(scalingEvent);
            this.emit('scaling-completed', scalingEvent);
            
        } catch (error) {
            this.logger.error(`스케일링 액션 실패: ${rule.name}`, error);
            
            const scalingEvent: ScalingEvent = {
                id: `scaling_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                timestamp: new Date(),
                type: rule.type,
                trigger: rule.name,
                beforeState,
                afterState: beforeState,
                success: false,
                duration: Date.now() - startTime
            };
            
            this.scalingHistory.push(scalingEvent);
            this.emit('scaling-failed', scalingEvent);
        }
    }

    /**
     * 스케일 업 (리소스 증가)
     */
    private async scaleUp(multiplier: number): Promise<void> {
        this.currentResourceState.cpuAllocation *= multiplier;
        this.currentResourceState.memoryAllocation *= multiplier;
        
        this.logger.info(`리소스 스케일 업: CPU ${this.currentResourceState.cpuAllocation}%, Memory ${this.currentResourceState.memoryAllocation}%`);
        
        // 실제 구현에서는 시스템 리소스 조정
        await this.delay(1000);
    }

    /**
     * 스케일 다운 (리소스 감소)
     */
    private async scaleDown(multiplier: number): Promise<void> {
        this.currentResourceState.cpuAllocation *= multiplier;
        this.currentResourceState.memoryAllocation *= multiplier;
        
        // 최소값 보장
        this.currentResourceState.cpuAllocation = Math.max(25, this.currentResourceState.cpuAllocation);
        this.currentResourceState.memoryAllocation = Math.max(25, this.currentResourceState.memoryAllocation);
        
        this.logger.info(`리소스 스케일 다운: CPU ${this.currentResourceState.cpuAllocation}%, Memory ${this.currentResourceState.memoryAllocation}%`);
        
        await this.delay(1000);
    }

    /**
     * 스케일 아웃 (인스턴스 증가)
     */
    private async scaleOut(instances: number): Promise<void> {
        this.currentResourceState.instanceCount += instances;
        
        this.logger.info(`인스턴스 스케일 아웃: ${this.currentResourceState.instanceCount}개`);
        
        // 새 인스턴스 추가
        for (let i = 0; i < instances; i++) {
            const nodeId = `node_${Date.now()}_${i}`;
            this.workloadNodes.set(nodeId, {
                nodeId,
                load: 0,
                capacity: 100,
                utilization: 0,
                health: 'healthy',
                responseTime: 0
            });
        }
        
        await this.delay(2000);
    }

    /**
     * 스케일 인 (인스턴스 감소)
     */
    private async scaleIn(instances: number): Promise<void> {
        const currentInstances = this.currentResourceState.instanceCount;
        const targetInstances = Math.max(1, currentInstances - instances);
        const instancesToRemove = currentInstances - targetInstances;
        
        if (instancesToRemove <= 0) return;
        
        this.logger.info(`인스턴스 스케일 인: ${instancesToRemove}개 제거`);
        
        // 가장 부하가 적은 인스턴스들 제거
        const nodesByLoad = Array.from(this.workloadNodes.values())
            .sort((a, b) => a.load - b.load)
            .slice(0, instancesToRemove);
        
        for (const node of nodesByLoad) {
            this.workloadNodes.delete(node.nodeId);
        }
        
        this.currentResourceState.instanceCount = targetInstances;
        
        await this.delay(1000);
    }

    /**
     * 로드 밸런싱 최적화
     */
    private async optimizeLoadBalancing(metrics: SystemMetrics): Promise<void> {
        if (this.workloadNodes.size <= 1) return;
        
        // 각 노드의 상태 업데이트
        this.updateWorkloadNodeStates(metrics);
        
        // 로드 밸런싱 전략에 따라 부하 재분배
        switch (this.loadBalancingStrategy.type) {
            case 'adaptive':
                await this.adaptiveLoadBalancing();
                break;
            case 'weighted':
                await this.weightedLoadBalancing();
                break;
            // 추가 전략들...
        }
    }

    private updateWorkloadNodeStates(metrics: SystemMetrics): void {
        // 실제 구현에서는 각 노드의 실제 메트릭을 수집
        for (const [nodeId, node] of this.workloadNodes) {
            // 임시 구현: 랜덤한 값으로 시뮬레이션
            node.utilization = Math.random() * 100;
            node.responseTime = Math.random() * 1000 + 200;
            node.load = node.utilization * node.capacity / 100;
            
            // 헬스 상태 결정
            if (node.utilization > 90) {
                node.health = 'critical';
            } else if (node.utilization > 70) {
                node.health = 'warning';
            } else {
                node.health = 'healthy';
            }
        }
    }

    private async adaptiveLoadBalancing(): Promise<void> {
        const nodes = Array.from(this.workloadNodes.values());
        const { parameters } = this.loadBalancingStrategy;
        
        // 각 노드의 가중치 계산
        for (const node of nodes) {
            const responseTimeScore = Math.max(0, 100 - node.responseTime / 10);
            const utilizationScore = Math.max(0, 100 - node.utilization);
            
            const weight = 
                (responseTimeScore * (parameters.responseTimeWeight || 0.4)) +
                (utilizationScore * (parameters.cpuWeight || 0.3));
            
            // 가중치 기반 로드 재분배 (실제 구현 필요)
        }
        
        this.emit('load-balanced', { strategy: 'adaptive', nodes: nodes.length });
    }

    private async weightedLoadBalancing(): Promise<void> {
        // 가중치 기반 로드 밸런싱 구현
        this.emit('load-balanced', { strategy: 'weighted', nodes: this.workloadNodes.size });
    }

    /**
     * 쿨다운 타이머 설정
     */
    private setCooldownTimer(ruleId: string, cooldownPeriod: number): void {
        if (this.cooldownTimers.has(ruleId)) {
            clearTimeout(this.cooldownTimers.get(ruleId));
        }
        
        const timer = setTimeout(() => {
            this.cooldownTimers.delete(ruleId);
            this.logger.debug(`스케일링 규칙 쿨다운 완료: ${ruleId}`);
        }, cooldownPeriod);
        
        this.cooldownTimers.set(ruleId, timer);
    }

    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // === Public API ===

    /**
     * 자동 스케일링 활성화/비활성화
     */
    setAutoScaling(enabled: boolean): void {
        this.isAutoScalingEnabled = enabled;
        this.logger.info(`자동 스케일링 ${enabled ? '활성화' : '비활성화'}`);
        this.emit('auto-scaling-changed', { enabled });
    }

    /**
     * 로드 밸런싱 전략 설정
     */
    setLoadBalancingStrategy(strategy: LoadBalancingStrategy): void {
        this.loadBalancingStrategy = strategy;
        this.logger.info(`로드 밸런싱 전략 변경: ${strategy.type}`);
        this.emit('load-balancing-strategy-changed', strategy);
    }

    /**
     * 현재 리소스 상태 조회
     */
    getResourceState(): ResourceState {
        return { ...this.currentResourceState };
    }

    /**
     * 워크로드 노드 상태 조회
     */
    getWorkloadNodes(): WorkloadDistribution[] {
        return Array.from(this.workloadNodes.values());
    }

    /**
     * 스케일링 이력 조회
     */
    getScalingHistory(limit?: number): ScalingEvent[] {
        const history = [...this.scalingHistory].reverse();
        return limit ? history.slice(0, limit) : history;
    }

    /**
     * 스케일링 규칙 조회
     */
    getScalingRules(): ScalingRule[] {
        return Array.from(this.scalingRules.values());
    }

    /**
     * 수동 스케일링 실행
     */
    async executeManualScaling(type: 'scale-up' | 'scale-down' | 'scale-out' | 'scale-in', parameters: any): Promise<void> {
        this.logger.info(`수동 스케일링 실행: ${type}`);
        
        const rule: ScalingRule = {
            id: `manual-${type}-${Date.now()}`,
            name: `Manual ${type}`,
            type,
            conditions: {},
            actions: parameters,
            cooldownPeriod: 0,
            enabled: true
        };
        
        await this.executeScalingAction(rule);
    }

    /**
     * 시스템 종료
     */
    async shutdown(): Promise<void> {
        this.logger.info('확장성 관리자 종료');
        
        // 모든 쿨다운 타이머 정리
        for (const timer of this.cooldownTimers.values()) {
            clearTimeout(timer);
        }
        this.cooldownTimers.clear();
        
        this.emit('shutdown');
    }
}