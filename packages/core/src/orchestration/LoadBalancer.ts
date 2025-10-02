/**
 * LoadBalancer.ts
 * 워크플로우 로드 밸런싱 및 분산 처리
 * 다양한 로드 밸런싱 알고리즘과 헬스체크 지원
 */

export type LoadBalancingAlgorithm = 
    | 'round_robin' 
    | 'weighted_round_robin' 
    | 'least_connections' 
    | 'weighted_least_connections'
    | 'random' 
    | 'weighted_random'
    | 'ip_hash'
    | 'least_response_time'
    | 'resource_based'
    | 'consistent_hashing';

export type NodeStatus = 'healthy' | 'unhealthy' | 'draining' | 'maintenance' | 'unknown';

export interface WorkerNode {
    /** 노드 식별 */
    id: string;
    name: string;
    address: string;
    port: number;
    
    /** 노드 상태 */
    status: NodeStatus;
    lastHealthCheck: number;
    uptime: number;
    
    /** 성능 정보 */
    weight: number; // 가중치 (1-100)
    capacity: number; // 최대 처리 능력
    currentConnections: number; // 현재 연결 수
    currentLoad: number; // 현재 부하율 (0-100%)
    
    /** 응답 시간 통계 */
    averageResponseTime: number;
    lastResponseTime: number;
    responseTimeHistory: number[]; // 최근 응답 시간들
    
    /** 처리 통계 */
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    errorRate: number; // 오류율 (0-100%)
    
    /** 리소스 정보 */
    resources: {
        cpu: number; // CPU 사용률 (0-100%)
        memory: number; // 메모리 사용률 (0-100%)
        disk: number; // 디스크 사용률 (0-100%)
        network: number; // 네트워크 사용률 (0-100%)
    };
    
    /** 기능 */
    capabilities: string[]; // 지원하는 워크플로우 타입들
    tags: { [key: string]: string }; // 메타데이터 태그
    
    /** 설정 */
    config: {
        healthCheckInterval: number;
        maxConnections: number;
        timeout: number;
        retryCount: number;
    };
    
    /** 메타데이터 */
    metadata: { [key: string]: any };
    createdAt: number;
    updatedAt: number;
}

export interface LoadBalancingRule {
    /** 규칙 정보 */
    id: string;
    name: string;
    priority: number; // 우선순위 (높을수록 먼저 적용)
    enabled: boolean;
    
    /** 매칭 조건 */
    conditions: {
        workflowTypes?: string[];
        nodeCapabilities?: string[];
        nodeTags?: { [key: string]: string };
        requestHeaders?: { [key: string]: string };
        sourceIp?: string;
        customPredicate?: (request: LoadBalancingRequest, node: WorkerNode) => boolean;
    };
    
    /** 액션 */
    action: {
        algorithm: LoadBalancingAlgorithm;
        targetNodes?: string[]; // 특정 노드들로 제한
        excludeNodes?: string[]; // 제외할 노드들
        weights?: { [nodeId: string]: number }; // 노드별 가중치 오버라이드
        stickiness?: { // 세션 고정성
            enabled: boolean;
            duration: number; // 밀리초
            key: string; // 세션 키 추출 방법
        };
    };
    
    /** 메타데이터 */
    description?: string;
    createdAt: number;
    updatedAt: number;
}

export interface LoadBalancingRequest {
    /** 요청 정보 */
    id: string;
    workflowType: string;
    workflowId: string;
    priority: number;
    
    /** 클라이언트 정보 */
    clientId?: string;
    sourceIp: string;
    userAgent?: string;
    headers: { [key: string]: string };
    
    /** 세션 정보 */
    sessionId?: string;
    affinityKey?: string; // 특정 노드와의 친화성
    
    /** 요구사항 */
    requirements: {
        minCapacity?: number;
        maxResponseTime?: number;
        capabilities?: string[];
        resources?: {
            minCpu?: number;
            minMemory?: number;
            minDisk?: number;
        };
    };
    
    /** 메타데이터 */
    metadata: { [key: string]: any };
    timestamp: number;
}

export interface LoadBalancingResult {
    /** 선택된 노드 */
    selectedNode: WorkerNode | null;
    
    /** 선택 과정 정보 */
    algorithm: LoadBalancingAlgorithm;
    appliedRule?: LoadBalancingRule;
    selectionTime: number; // 선택에 걸린 시간 (밀리초)
    
    /** 후보 노드들 */
    candidateNodes: WorkerNode[];
    excludedNodes: {
        node: WorkerNode;
        reason: string;
    }[];
    
    /** 통계 */
    totalNodes: number;
    healthyNodes: number;
    availableNodes: number;
    
    /** 메타데이터 */
    timestamp: number;
    metadata?: { [key: string]: any };
}

export interface HealthCheckConfig {
    /** 기본 설정 */
    enabled: boolean;
    interval: number; // 체크 간격 (밀리초)
    timeout: number; // 체크 타임아웃
    retries: number; // 재시도 횟수
    
    /** 체크 방식 */
    method: 'tcp' | 'http' | 'https' | 'ping' | 'custom';
    path?: string; // HTTP 체크 경로
    expectedStatus?: number[]; // 기대하는 HTTP 상태 코드
    expectedContent?: string; // 기대하는 응답 내용
    
    /** 임계값 */
    thresholds: {
        unhealthyThreshold: number; // 비정상 판단 임계값
        healthyThreshold: number; // 정상 복구 임계값
        responseTimeThreshold: number; // 응답시간 임계값
        errorRateThreshold: number; // 오류율 임계값
    };
    
    /** 사용자 정의 체크 */
    customCheck?: (node: WorkerNode) => Promise<boolean>;
}

export interface LoadBalancingMetrics {
    /** 전체 통계 */
    totalRequests: number;
    successfulDistributions: number;
    failedDistributions: number;
    averageSelectionTime: number;
    
    /** 노드별 통계 */
    nodeStats: {
        [nodeId: string]: {
            requestCount: number;
            successRate: number;
            averageResponseTime: number;
            currentLoad: number;
            lastUsed: number;
        };
    };
    
    /** 알고리즘별 통계 */
    algorithmStats: {
        [algorithm: string]: {
            usage: number;
            averageSelectionTime: number;
            successRate: number;
        };
    };
    
    /** 시간대별 통계 */
    timeSeriesData: {
        timestamp: number;
        requestRate: number;
        averageResponseTime: number;
        errorRate: number;
        nodeCount: number;
        healthyNodeCount: number;
    }[];
}

export class WorkflowLoadBalancer {
    private nodes = new Map<string, WorkerNode>();
    private rules: LoadBalancingRule[] = [];
    private healthChecker: HealthChecker;
    private metrics: LoadBalancingMetrics;
    private sessionAffinityMap = new Map<string, string>(); // sessionId -> nodeId
    private consistentHashRing: ConsistentHashRing;
    private roundRobinIndex = 0;

    constructor(
        private config: {
            healthCheck: HealthCheckConfig;
            defaultAlgorithm: LoadBalancingAlgorithm;
            sessionAffinityTimeout: number;
            metricsRetentionPeriod: number;
        }
    ) {
        this.healthChecker = new HealthChecker(config.healthCheck, this.onHealthStatusChange.bind(this));
        this.consistentHashRing = new ConsistentHashRing();
        this.initializeMetrics();
        
        // 주기적인 메트릭 업데이트
        setInterval(() => this.updateMetrics(), 60000); // 1분마다
        
        // 세션 친화성 정리
        setInterval(() => this.cleanupExpiredSessions(), 300000); // 5분마다
    }

    /**
     * 노드 관리
     */
    addNode(node: WorkerNode): void {
        this.nodes.set(node.id, { ...node });
        this.consistentHashRing.addNode(node.id, node.weight);
        
        // 헬스체크 시작
        if (this.config.healthCheck.enabled) {
            this.healthChecker.addNode(node);
        }
        
        console.log(`노드 추가됨: ${node.id} (${node.address}:${node.port})`);
    }

    removeNode(nodeId: string): boolean {
        const node = this.nodes.get(nodeId);
        if (!node) {
            return false;
        }

        this.nodes.delete(nodeId);
        this.consistentHashRing.removeNode(nodeId);
        
        // 헬스체크 중지
        if (this.config.healthCheck.enabled) {
            this.healthChecker.removeNode(nodeId);
        }
        
        // 세션 친화성 정리
        this.cleanupSessionsForNode(nodeId);
        
        console.log(`노드 제거됨: ${nodeId}`);
        return true;
    }

    updateNode(nodeId: string, updates: Partial<WorkerNode>): boolean {
        const node = this.nodes.get(nodeId);
        if (!node) {
            return false;
        }

        Object.assign(node, updates);
        node.updatedAt = Date.now();
        
        // 일관성 해시링에서 가중치 업데이트
        if (updates.weight !== undefined) {
            this.consistentHashRing.updateNodeWeight(nodeId, updates.weight);
        }
        
        return true;
    }

    getNode(nodeId: string): WorkerNode | undefined {
        return this.nodes.get(nodeId);
    }

    getNodes(filter?: {
        status?: NodeStatus;
        capabilities?: string[];
        tags?: { [key: string]: string };
    }): WorkerNode[] {
        let nodes = Array.from(this.nodes.values());
        
        if (filter) {
            if (filter.status) {
                nodes = nodes.filter(node => node.status === filter.status);
            }
            
            if (filter.capabilities) {
                nodes = nodes.filter(node => 
                    filter.capabilities!.every(cap => node.capabilities.includes(cap))
                );
            }
            
            if (filter.tags) {
                nodes = nodes.filter(node => {
                    return Object.entries(filter.tags!).every(([key, value]) => 
                        node.tags[key] === value
                    );
                });
            }
        }
        
        return nodes;
    }

    /**
     * 규칙 관리
     */
    addRule(rule: LoadBalancingRule): void {
        this.rules.push(rule);
        this.rules.sort((a, b) => b.priority - a.priority); // 우선순위별 정렬
    }

    removeRule(ruleId: string): boolean {
        const index = this.rules.findIndex(rule => rule.id === ruleId);
        if (index === -1) {
            return false;
        }

        this.rules.splice(index, 1);
        return true;
    }

    updateRule(ruleId: string, updates: Partial<LoadBalancingRule>): boolean {
        const rule = this.rules.find(rule => rule.id === ruleId);
        if (!rule) {
            return false;
        }

        Object.assign(rule, updates);
        rule.updatedAt = Date.now();
        
        // 우선순위가 변경된 경우 재정렬
        if (updates.priority !== undefined) {
            this.rules.sort((a, b) => b.priority - a.priority);
        }
        
        return true;
    }

    getRules(): LoadBalancingRule[] {
        return [...this.rules];
    }

    /**
     * 로드 밸런싱
     */
    async selectNode(request: LoadBalancingRequest): Promise<LoadBalancingResult> {
        const startTime = Date.now();
        
        // 후보 노드 필터링
        let candidateNodes = this.getHealthyNodes();
        const excludedNodes: LoadBalancingResult['excludedNodes'] = [];
        
        // 요구사항 필터링
        candidateNodes = candidateNodes.filter(node => {
            // 용량 체크
            if (request.requirements.minCapacity && node.capacity < request.requirements.minCapacity) {
                excludedNodes.push({ node, reason: 'insufficient_capacity' });
                return false;
            }
            
            // 응답시간 체크
            if (request.requirements.maxResponseTime && node.averageResponseTime > request.requirements.maxResponseTime) {
                excludedNodes.push({ node, reason: 'high_response_time' });
                return false;
            }
            
            // 기능 체크
            if (request.requirements.capabilities && 
                !request.requirements.capabilities.every(cap => node.capabilities.includes(cap))) {
                excludedNodes.push({ node, reason: 'missing_capabilities' });
                return false;
            }
            
            // 리소스 체크
            if (request.requirements.resources) {
                const { minCpu, minMemory, minDisk } = request.requirements.resources;
                if ((minCpu && node.resources.cpu < minCpu) ||
                    (minMemory && node.resources.memory < minMemory) ||
                    (minDisk && node.resources.disk < minDisk)) {
                    excludedNodes.push({ node, reason: 'insufficient_resources' });
                    return false;
                }
            }
            
            // 최대 연결 수 체크
            if (node.currentConnections >= node.config.maxConnections) {
                excludedNodes.push({ node, reason: 'max_connections_reached' });
                return false;
            }
            
            return true;
        });

        if (candidateNodes.length === 0) {
            return {
                selectedNode: null,
                algorithm: this.config.defaultAlgorithm,
                selectionTime: Date.now() - startTime,
                candidateNodes: [],
                excludedNodes,
                totalNodes: this.nodes.size,
                healthyNodes: this.getHealthyNodes().length,
                availableNodes: 0,
                timestamp: Date.now()
            };
        }

        // 규칙 적용
        let appliedRule: LoadBalancingRule | undefined;
        let algorithm = this.config.defaultAlgorithm;
        
        for (const rule of this.rules) {
            if (!rule.enabled) continue;
            
            if (this.matchesRule(request, rule)) {
                appliedRule = rule;
                algorithm = rule.action.algorithm;
                
                // 대상 노드 제한
                if (rule.action.targetNodes) {
                    candidateNodes = candidateNodes.filter(node => 
                        rule.action.targetNodes!.includes(node.id)
                    );
                }
                
                // 제외할 노드 필터링
                if (rule.action.excludeNodes) {
                    candidateNodes = candidateNodes.filter(node => 
                        !rule.action.excludeNodes!.includes(node.id)
                    );
                }
                
                break;
            }
        }

        // 세션 친화성 체크
        if (request.sessionId) {
            const affinityNodeId = this.sessionAffinityMap.get(request.sessionId);
            if (affinityNodeId) {
                const affinityNode = candidateNodes.find(node => node.id === affinityNodeId);
                if (affinityNode) {
                    return {
                        selectedNode: affinityNode,
                        algorithm: 'session_affinity',
                        appliedRule,
                        selectionTime: Date.now() - startTime,
                        candidateNodes,
                        excludedNodes,
                        totalNodes: this.nodes.size,
                        healthyNodes: this.getHealthyNodes().length,
                        availableNodes: candidateNodes.length,
                        timestamp: Date.now()
                    };
                }
            }
        }

        // 알고리즘별 노드 선택
        const selectedNode = await this.selectNodeByAlgorithm(
            algorithm, 
            candidateNodes, 
            request, 
            appliedRule
        );

        // 세션 친화성 설정
        if (selectedNode && request.sessionId && appliedRule?.action.stickiness?.enabled) {
            this.sessionAffinityMap.set(request.sessionId, selectedNode.id);
            
            // 만료 시간 설정
            setTimeout(() => {
                this.sessionAffinityMap.delete(request.sessionId!);
            }, appliedRule.action.stickiness.duration);
        }

        const result: LoadBalancingResult = {
            selectedNode,
            algorithm,
            appliedRule,
            selectionTime: Date.now() - startTime,
            candidateNodes,
            excludedNodes,
            totalNodes: this.nodes.size,
            healthyNodes: this.getHealthyNodes().length,
            availableNodes: candidateNodes.length,
            timestamp: Date.now()
        };

        // 메트릭 업데이트
        this.updateRequestMetrics(result);
        
        return result;
    }

    /**
     * 노드 상태 업데이트
     */
    updateNodeLoad(nodeId: string, load: number): void {
        const node = this.nodes.get(nodeId);
        if (node) {
            node.currentLoad = load;
            node.updatedAt = Date.now();
        }
    }

    updateNodeConnections(nodeId: string, connections: number): void {
        const node = this.nodes.get(nodeId);
        if (node) {
            node.currentConnections = connections;
            node.updatedAt = Date.now();
        }
    }

    updateNodeResponseTime(nodeId: string, responseTime: number): void {
        const node = this.nodes.get(nodeId);
        if (node) {
            node.lastResponseTime = responseTime;
            node.responseTimeHistory.push(responseTime);
            
            // 히스토리 크기 제한
            if (node.responseTimeHistory.length > 100) {
                node.responseTimeHistory = node.responseTimeHistory.slice(-100);
            }
            
            // 평균 응답시간 계산
            node.averageResponseTime = node.responseTimeHistory.reduce((sum, time) => sum + time, 0) / 
                                     node.responseTimeHistory.length;
            
            node.updatedAt = Date.now();
        }
    }

    updateNodeStats(nodeId: string, stats: {
        totalRequests?: number;
        successfulRequests?: number;
        failedRequests?: number;
        resources?: Partial<WorkerNode['resources']>;
    }): void {
        const node = this.nodes.get(nodeId);
        if (node) {
            if (stats.totalRequests !== undefined) {
                node.totalRequests = stats.totalRequests;
            }
            if (stats.successfulRequests !== undefined) {
                node.successfulRequests = stats.successfulRequests;
            }
            if (stats.failedRequests !== undefined) {
                node.failedRequests = stats.failedRequests;
            }
            if (stats.resources) {
                Object.assign(node.resources, stats.resources);
            }
            
            // 오류율 계산
            if (node.totalRequests > 0) {
                node.errorRate = (node.failedRequests / node.totalRequests) * 100;
            }
            
            node.updatedAt = Date.now();
        }
    }

    /**
     * 메트릭 조회
     */
    getMetrics(): LoadBalancingMetrics {
        return { ...this.metrics };
    }

    getNodeMetrics(nodeId: string): LoadBalancingMetrics['nodeStats'][string] | undefined {
        return this.metrics.nodeStats[nodeId];
    }

    /**
     * 상태 조회
     */
    getStatus(): {
        totalNodes: number;
        healthyNodes: number;
        unhealthyNodes: number;
        averageLoad: number;
        totalConnections: number;
        averageResponseTime: number;
    } {
        const allNodes = Array.from(this.nodes.values());
        const healthyNodes = allNodes.filter(node => node.status === 'healthy');
        
        const totalLoad = healthyNodes.reduce((sum, node) => sum + node.currentLoad, 0);
        const totalConnections = allNodes.reduce((sum, node) => sum + node.currentConnections, 0);
        const totalResponseTime = healthyNodes.reduce((sum, node) => sum + node.averageResponseTime, 0);

        return {
            totalNodes: allNodes.length,
            healthyNodes: healthyNodes.length,
            unhealthyNodes: allNodes.length - healthyNodes.length,
            averageLoad: healthyNodes.length > 0 ? totalLoad / healthyNodes.length : 0,
            totalConnections,
            averageResponseTime: healthyNodes.length > 0 ? totalResponseTime / healthyNodes.length : 0
        };
    }

    /**
     * 정리
     */
    dispose(): void {
        this.healthChecker.dispose();
        this.nodes.clear();
        this.rules = [];
        this.sessionAffinityMap.clear();
    }

    /**
     * 프라이빗 메소드들
     */

    private async selectNodeByAlgorithm(
        algorithm: LoadBalancingAlgorithm,
        nodes: WorkerNode[],
        request: LoadBalancingRequest,
        rule?: LoadBalancingRule
    ): Promise<WorkerNode | null> {
        if (nodes.length === 0) {
            return null;
        }

        switch (algorithm) {
            case 'round_robin':
                return this.selectRoundRobin(nodes);
                
            case 'weighted_round_robin':
                return this.selectWeightedRoundRobin(nodes, rule);
                
            case 'least_connections':
                return this.selectLeastConnections(nodes);
                
            case 'weighted_least_connections':
                return this.selectWeightedLeastConnections(nodes, rule);
                
            case 'random':
                return this.selectRandom(nodes);
                
            case 'weighted_random':
                return this.selectWeightedRandom(nodes, rule);
                
            case 'ip_hash':
                return this.selectByIpHash(nodes, request.sourceIp);
                
            case 'least_response_time':
                return this.selectLeastResponseTime(nodes);
                
            case 'resource_based':
                return this.selectResourceBased(nodes);
                
            case 'consistent_hashing':
                return this.selectConsistentHashing(nodes, request);
                
            default:
                return this.selectRoundRobin(nodes);
        }
    }

    private selectRoundRobin(nodes: WorkerNode[]): WorkerNode {
        const node = nodes[this.roundRobinIndex % nodes.length];
        this.roundRobinIndex = (this.roundRobinIndex + 1) % nodes.length;
        return node;
    }

    private selectWeightedRoundRobin(nodes: WorkerNode[], rule?: LoadBalancingRule): WorkerNode {
        const weights = rule?.action.weights || {};
        let totalWeight = 0;
        
        nodes.forEach(node => {
            totalWeight += weights[node.id] || node.weight;
        });
        
        let random = Math.random() * totalWeight;
        
        for (const node of nodes) {
            const weight = weights[node.id] || node.weight;
            random -= weight;
            if (random <= 0) {
                return node;
            }
        }
        
        return nodes[0]; // fallback
    }

    private selectLeastConnections(nodes: WorkerNode[]): WorkerNode {
        return nodes.reduce((min, node) => 
            node.currentConnections < min.currentConnections ? node : min
        );
    }

    private selectWeightedLeastConnections(nodes: WorkerNode[], rule?: LoadBalancingRule): WorkerNode {
        const weights = rule?.action.weights || {};
        
        return nodes.reduce((best, node) => {
            const nodeWeight = weights[node.id] || node.weight;
            const bestWeight = weights[best.id] || best.weight;
            
            const nodeRatio = node.currentConnections / nodeWeight;
            const bestRatio = best.currentConnections / bestWeight;
            
            return nodeRatio < bestRatio ? node : best;
        });
    }

    private selectRandom(nodes: WorkerNode[]): WorkerNode {
        const index = Math.floor(Math.random() * nodes.length);
        return nodes[index];
    }

    private selectWeightedRandom(nodes: WorkerNode[], rule?: LoadBalancingRule): WorkerNode {
        const weights = rule?.action.weights || {};
        let totalWeight = 0;
        
        nodes.forEach(node => {
            totalWeight += weights[node.id] || node.weight;
        });
        
        let random = Math.random() * totalWeight;
        
        for (const node of nodes) {
            const weight = weights[node.id] || node.weight;
            random -= weight;
            if (random <= 0) {
                return node;
            }
        }
        
        return nodes[0]; // fallback
    }

    private selectByIpHash(nodes: WorkerNode[], ip: string): WorkerNode {
        let hash = 0;
        for (let i = 0; i < ip.length; i++) {
            const char = ip.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // 32bit integer
        }
        
        const index = Math.abs(hash) % nodes.length;
        return nodes[index];
    }

    private selectLeastResponseTime(nodes: WorkerNode[]): WorkerNode {
        return nodes.reduce((fastest, node) => 
            node.averageResponseTime < fastest.averageResponseTime ? node : fastest
        );
    }

    private selectResourceBased(nodes: WorkerNode[]): WorkerNode {
        return nodes.reduce((best, node) => {
            // 종합 리소스 점수 계산 (낮을수록 좋음)
            const nodeScore = (node.currentLoad + node.resources.cpu + 
                             node.resources.memory + node.resources.disk) / 4;
            const bestScore = (best.currentLoad + best.resources.cpu + 
                             best.resources.memory + best.resources.disk) / 4;
            
            return nodeScore < bestScore ? node : best;
        });
    }

    private selectConsistentHashing(nodes: WorkerNode[], request: LoadBalancingRequest): WorkerNode {
        const key = request.affinityKey || request.clientId || request.sourceIp || request.id;
        const selectedNodeId = this.consistentHashRing.getNode(key);
        
        const selectedNode = nodes.find(node => node.id === selectedNodeId);
        return selectedNode || nodes[0]; // fallback
    }

    private getHealthyNodes(): WorkerNode[] {
        return Array.from(this.nodes.values()).filter(node => node.status === 'healthy');
    }

    private matchesRule(request: LoadBalancingRequest, rule: LoadBalancingRule): boolean {
        const { conditions } = rule;
        
        // 워크플로우 타입 체크
        if (conditions.workflowTypes && !conditions.workflowTypes.includes(request.workflowType)) {
            return false;
        }
        
        // 헤더 체크
        if (conditions.requestHeaders) {
            for (const [key, value] of Object.entries(conditions.requestHeaders)) {
                if (request.headers[key] !== value) {
                    return false;
                }
            }
        }
        
        // IP 체크
        if (conditions.sourceIp && request.sourceIp !== conditions.sourceIp) {
            return false;
        }
        
        // 사용자 정의 조건
        if (conditions.customPredicate) {
            // customPredicate는 실제 구현에서 평가됨
            return true;
        }
        
        return true;
    }

    private onHealthStatusChange(nodeId: string, isHealthy: boolean): void {
        const node = this.nodes.get(nodeId);
        if (node) {
            node.status = isHealthy ? 'healthy' : 'unhealthy';
            node.lastHealthCheck = Date.now();
            node.updatedAt = Date.now();
            
            console.log(`노드 ${nodeId} 상태 변경: ${node.status}`);
        }
    }

    private cleanupExpiredSessions(): void {
        // 세션 친화성 맵에서 만료된 세션들을 정리하는 로직
        // 실제 구현에서는 만료 시간을 추적해야 함
    }

    private cleanupSessionsForNode(nodeId: string): void {
        const sessionsToRemove: string[] = [];
        
        for (const [sessionId, associatedNodeId] of this.sessionAffinityMap.entries()) {
            if (associatedNodeId === nodeId) {
                sessionsToRemove.push(sessionId);
            }
        }
        
        sessionsToRemove.forEach(sessionId => {
            this.sessionAffinityMap.delete(sessionId);
        });
    }

    private initializeMetrics(): void {
        this.metrics = {
            totalRequests: 0,
            successfulDistributions: 0,
            failedDistributions: 0,
            averageSelectionTime: 0,
            nodeStats: {},
            algorithmStats: {},
            timeSeriesData: []
        };
    }

    private updateRequestMetrics(result: LoadBalancingResult): void {
        this.metrics.totalRequests++;
        
        if (result.selectedNode) {
            this.metrics.successfulDistributions++;
            
            // 노드별 통계 업데이트
            const nodeId = result.selectedNode.id;
            if (!this.metrics.nodeStats[nodeId]) {
                this.metrics.nodeStats[nodeId] = {
                    requestCount: 0,
                    successRate: 100,
                    averageResponseTime: 0,
                    currentLoad: 0,
                    lastUsed: 0
                };
            }
            
            const nodeStats = this.metrics.nodeStats[nodeId];
            nodeStats.requestCount++;
            nodeStats.lastUsed = result.timestamp;
            nodeStats.currentLoad = result.selectedNode.currentLoad;
            nodeStats.averageResponseTime = result.selectedNode.averageResponseTime;
            nodeStats.successRate = (nodeStats.requestCount - 
                (this.metrics.totalRequests - this.metrics.successfulDistributions)) / 
                nodeStats.requestCount * 100;
        } else {
            this.metrics.failedDistributions++;
        }
        
        // 알고리즘별 통계 업데이트
        const algorithm = result.algorithm;
        if (!this.metrics.algorithmStats[algorithm]) {
            this.metrics.algorithmStats[algorithm] = {
                usage: 0,
                averageSelectionTime: 0,
                successRate: 100
            };
        }
        
        const algorithmStats = this.metrics.algorithmStats[algorithm];
        algorithmStats.usage++;
        algorithmStats.averageSelectionTime = 
            (algorithmStats.averageSelectionTime * (algorithmStats.usage - 1) + result.selectionTime) /
            algorithmStats.usage;
        algorithmStats.successRate = result.selectedNode ? 100 : 0; // 간단화된 계산
        
        // 전체 평균 선택 시간 업데이트
        this.metrics.averageSelectionTime = 
            (this.metrics.averageSelectionTime * (this.metrics.totalRequests - 1) + result.selectionTime) /
            this.metrics.totalRequests;
    }

    private updateMetrics(): void {
        // 시계열 데이터 추가
        const now = Date.now();
        const healthyNodes = this.getHealthyNodes();
        
        this.metrics.timeSeriesData.push({
            timestamp: now,
            requestRate: this.metrics.totalRequests, // 실제로는 분당 요청 수 계산
            averageResponseTime: healthyNodes.reduce((sum, node) => sum + node.averageResponseTime, 0) / 
                               Math.max(healthyNodes.length, 1),
            errorRate: ((this.metrics.totalRequests - this.metrics.successfulDistributions) / 
                       Math.max(this.metrics.totalRequests, 1)) * 100,
            nodeCount: this.nodes.size,
            healthyNodeCount: healthyNodes.length
        });
        
        // 데이터 크기 제한 (최근 24시간만 보관)
        const oneDayAgo = now - 24 * 60 * 60 * 1000;
        this.metrics.timeSeriesData = this.metrics.timeSeriesData
            .filter(data => data.timestamp > oneDayAgo);
    }
}

/**
 * 헬스체커
 */
class HealthChecker {
    private healthCheckIntervals = new Map<string, NodeJS.Timeout>();
    private nodeHealthHistory = new Map<string, boolean[]>(); // 최근 헬스체크 결과들

    constructor(
        private config: HealthCheckConfig,
        private onStatusChange: (nodeId: string, isHealthy: boolean) => void
    ) {}

    addNode(node: WorkerNode): void {
        if (!this.config.enabled) return;

        this.nodeHealthHistory.set(node.id, []);
        
        const interval = setInterval(async () => {
            await this.checkNodeHealth(node);
        }, this.config.interval);
        
        this.healthCheckIntervals.set(node.id, interval);
    }

    removeNode(nodeId: string): void {
        const interval = this.healthCheckIntervals.get(nodeId);
        if (interval) {
            clearInterval(interval);
            this.healthCheckIntervals.delete(nodeId);
        }
        
        this.nodeHealthHistory.delete(nodeId);
    }

    dispose(): void {
        for (const interval of this.healthCheckIntervals.values()) {
            clearInterval(interval);
        }
        this.healthCheckIntervals.clear();
        this.nodeHealthHistory.clear();
    }

    private async checkNodeHealth(node: WorkerNode): Promise<void> {
        let isHealthy = false;
        
        try {
            switch (this.config.method) {
                case 'tcp':
                    isHealthy = await this.tcpCheck(node);
                    break;
                case 'http':
                case 'https':
                    isHealthy = await this.httpCheck(node);
                    break;
                case 'ping':
                    isHealthy = await this.pingCheck(node);
                    break;
                case 'custom':
                    if (this.config.customCheck) {
                        isHealthy = await this.config.customCheck(node);
                    }
                    break;
            }
        } catch (error) {
            console.error(`헬스체크 실패 ${node.id}:`, error);
            isHealthy = false;
        }
        
        // 헬스체크 히스토리 업데이트
        const history = this.nodeHealthHistory.get(node.id) || [];
        history.push(isHealthy);
        
        // 히스토리 크기 제한
        if (history.length > 10) {
            history.shift();
        }
        
        this.nodeHealthHistory.set(node.id, history);
        
        // 상태 변경 판단
        this.evaluateHealthStatus(node.id, history);
    }

    private evaluateHealthStatus(nodeId: string, history: boolean[]): void {
        const recentResults = history.slice(-this.config.thresholds.healthyThreshold);
        const recentFailures = recentResults.filter(result => !result).length;
        
        const currentStatus = history[history.length - 1];
        const wasHealthy = history.length > 1 ? history[history.length - 2] : true;
        
        let newStatus: boolean;
        
        if (wasHealthy && recentFailures >= this.config.thresholds.unhealthyThreshold) {
            newStatus = false; // healthy -> unhealthy
        } else if (!wasHealthy && recentFailures === 0 && 
                   recentResults.length >= this.config.thresholds.healthyThreshold) {
            newStatus = true; // unhealthy -> healthy
        } else {
            newStatus = wasHealthy; // 상태 유지
        }
        
        if (newStatus !== wasHealthy) {
            this.onStatusChange(nodeId, newStatus);
        }
    }

    private async tcpCheck(node: WorkerNode): Promise<boolean> {
        // TCP 연결 체크 구현
        return new Promise((resolve) => {
            setTimeout(() => resolve(true), 100); // 모의 구현
        });
    }

    private async httpCheck(node: WorkerNode): Promise<boolean> {
        // HTTP 헬스체크 구현
        const path = this.config.path || '/health';
        const expectedStatus = this.config.expectedStatus || [200];
        
        return new Promise((resolve) => {
            setTimeout(() => resolve(true), 100); // 모의 구현
        });
    }

    private async pingCheck(node: WorkerNode): Promise<boolean> {
        // PING 체크 구현
        return new Promise((resolve) => {
            setTimeout(() => resolve(true), 100); // 모의 구현
        });
    }
}

/**
 * 일관성 해시링
 */
class ConsistentHashRing {
    private ring: Map<number, string> = new Map();
    private nodes: Set<string> = new Set();
    private virtualNodeCount = 100; // 각 노드당 가상 노드 수

    addNode(nodeId: string, weight: number = 1): void {
        this.nodes.add(nodeId);
        
        // 가중치에 따라 가상 노드 수 조정
        const virtualNodes = Math.round(this.virtualNodeCount * weight / 100);
        
        for (let i = 0; i < virtualNodes; i++) {
            const hash = this.hash(`${nodeId}:${i}`);
            this.ring.set(hash, nodeId);
        }
    }

    removeNode(nodeId: string): void {
        this.nodes.delete(nodeId);
        
        // 해당 노드의 모든 가상 노드 제거
        const toDelete: number[] = [];
        for (const [hash, id] of this.ring.entries()) {
            if (id === nodeId) {
                toDelete.push(hash);
            }
        }
        
        toDelete.forEach(hash => this.ring.delete(hash));
    }

    updateNodeWeight(nodeId: string, weight: number): void {
        this.removeNode(nodeId);
        this.addNode(nodeId, weight);
    }

    getNode(key: string): string | null {
        if (this.ring.size === 0) {
            return null;
        }
        
        const hash = this.hash(key);
        const sortedHashes = Array.from(this.ring.keys()).sort((a, b) => a - b);
        
        // 시계방향으로 첫 번째 노드 찾기
        for (const ringHash of sortedHashes) {
            if (ringHash >= hash) {
                return this.ring.get(ringHash)!;
            }
        }
        
        // 순환하여 첫 번째 노드 반환
        return this.ring.get(sortedHashes[0])!;
    }

    private hash(key: string): number {
        let hash = 0;
        for (let i = 0; i < key.length; i++) {
            const char = key.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // 32bit integer
        }
        return Math.abs(hash);
    }
}