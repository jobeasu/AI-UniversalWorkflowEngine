/**
 * DependencyResolver.ts
 * 컴포넌트 의존성 해결 엔진
 * 자동 의존성 관리 및 순환 의존성 탐지
 */

import { EventEmitter } from 'events';
import { Logger } from '../utils/Logger';

export interface DependencyNode {
    id: string;
    type: string;
    version?: string;
    dependencies: string[];
    dependents: string[];
    status: 'pending' | 'resolving' | 'resolved' | 'failed';
    instance?: any;
    metadata?: any;
    resolveTime?: number;
    error?: Error;
}

export interface DependencyGraph {
    nodes: Map<string, DependencyNode>;
    edges: Map<string, Set<string>>;
}

export interface ResolutionPlan {
    order: string[];
    groups: string[][];
    cycles: string[][];
    conflicts: DependencyConflict[];
}

export interface DependencyConflict {
    type: 'version' | 'circular' | 'missing' | 'incompatible';
    dependencies: string[];
    description: string;
    severity: 'error' | 'warning' | 'info';
    resolution?: string;
}

export interface ResolverOptions {
    allowCircular?: boolean;
    strictVersions?: boolean;
    maxDepth?: number;
    timeout?: number;
    parallelResolve?: boolean;
}

export class DependencyResolver extends EventEmitter {
    private logger: Logger;
    private graph: DependencyGraph;
    private resolverMap: Map<string, () => Promise<any>> = new Map();
    private options: Required<ResolverOptions>;

    constructor(options: ResolverOptions = {}) {
        super();
        this.logger = new Logger('DependencyResolver');
        this.options = {
            allowCircular: false,
            strictVersions: true,
            maxDepth: 50,
            timeout: 30000,
            parallelResolve: true,
            ...options
        };
        
        this.initializeGraph();
    }

    /**
     * 의존성 그래프 초기화
     */
    private initializeGraph(): void {
        this.graph = {
            nodes: new Map(),
            edges: new Map()
        };
    }

    /**
     * 의존성 노드 등록
     */
    registerDependency(
        id: string,
        dependencies: string[],
        resolver: () => Promise<any>,
        metadata?: any
    ): void {
        const node: DependencyNode = {
            id,
            type: this.extractType(id),
            version: this.extractVersion(id),
            dependencies,
            dependents: [],
            status: 'pending',
            metadata
        };

        this.graph.nodes.set(id, node);
        this.resolverMap.set(id, resolver);

        // 의존성 엣지 추가
        this.graph.edges.set(id, new Set(dependencies));

        // 역방향 의존성 업데이트
        for (const dep of dependencies) {
            const depNode = this.graph.nodes.get(dep);
            if (depNode) {
                depNode.dependents.push(id);
            }
        }

        this.logger.debug(`의존성 등록: ${id} -> [${dependencies.join(', ')}]`);
    }

    /**
     * 의존성 해결 실행
     */
    async resolveDependencies(targets: string[]): Promise<Map<string, any>> {
        const startTime = Date.now();
        
        try {
            this.logger.info(`의존성 해결 시작: [${targets.join(', ')}]`);
            this.emit('resolveStart', { targets });

            // 해결 계획 수립
            const plan = this.createResolutionPlan(targets);
            
            // 충돌 검사
            this.validatePlan(plan);

            // 의존성 해결 실행
            const results = await this.executePlan(plan);

            const totalTime = Date.now() - startTime;
            this.logger.info(`의존성 해결 완료 (${totalTime}ms): ${results.size}개 컴포넌트`);
            this.emit('resolveComplete', { results, totalTime });

            return results;

        } catch (error) {
            this.logger.error('의존성 해결 실패', error);
            this.emit('resolveError', { targets, error });
            throw error;
        }
    }

    /**
     * 해결 계획 수립
     */
    private createResolutionPlan(targets: string[]): ResolutionPlan {
        const visited = new Set<string>();
        const order: string[] = [];
        const cycles: string[][] = [];
        const conflicts: DependencyConflict[] = [];

        // 모든 대상에 대해 위상 정렬 실행
        for (const target of targets) {
            this.topologicalSort(target, visited, order, cycles, new Set());
        }

        // 병렬 처리를 위한 그룹 생성
        const groups = this.createExecutionGroups(order);

        // 버전 충돌 검사
        const versionConflicts = this.detectVersionConflicts(order);
        conflicts.push(...versionConflicts);

        return {
            order,
            groups,
            cycles,
            conflicts
        };
    }

    /**
     * 위상 정렬 (순환 의존성 탐지 포함)
     */
    private topologicalSort(
        nodeId: string,
        visited: Set<string>,
        order: string[],
        cycles: string[][],
        recursionStack: Set<string>
    ): void {
        
        if (recursionStack.has(nodeId)) {
            // 순환 의존성 발견
            const cycle = Array.from(recursionStack);
            const cycleStart = cycle.indexOf(nodeId);
            const detectedCycle = cycle.slice(cycleStart).concat(nodeId);
            cycles.push(detectedCycle);
            
            this.logger.warn(`순환 의존성 탐지: ${detectedCycle.join(' -> ')}`);
            return;
        }

        if (visited.has(nodeId)) {
            return;
        }

        const node = this.graph.nodes.get(nodeId);
        if (!node) {
            throw new Error(`의존성 노드를 찾을 수 없음: ${nodeId}`);
        }

        recursionStack.add(nodeId);

        // 의존성 먼저 방문
        for (const dep of node.dependencies) {
            this.topologicalSort(dep, visited, order, cycles, recursionStack);
        }

        recursionStack.delete(nodeId);
        visited.add(nodeId);
        order.push(nodeId);
    }

    /**
     * 병렬 실행 그룹 생성
     */
    private createExecutionGroups(order: string[]): string[][] {
        const groups: string[][] = [];
        const processed = new Set<string>();
        
        while (processed.size < order.length) {
            const currentGroup: string[] = [];
            
            for (const nodeId of order) {
                if (processed.has(nodeId)) continue;
                
                const node = this.graph.nodes.get(nodeId)!;
                const canExecute = node.dependencies.every(dep => processed.has(dep));
                
                if (canExecute) {
                    currentGroup.push(nodeId);
                }
            }
            
            if (currentGroup.length === 0) {
                throw new Error('의존성 해결 불가: 순환 의존성 또는 누락된 의존성');
            }
            
            currentGroup.forEach(id => processed.add(id));
            groups.push(currentGroup);
        }
        
        return groups;
    }

    /**
     * 버전 충돌 탐지
     */
    private detectVersionConflicts(order: string[]): DependencyConflict[] {
        const conflicts: DependencyConflict[] = [];
        const typeVersionMap = new Map<string, Set<string>>();

        // 타입별 버전 수집
        for (const nodeId of order) {
            const node = this.graph.nodes.get(nodeId)!;
            if (node.version) {
                if (!typeVersionMap.has(node.type)) {
                    typeVersionMap.set(node.type, new Set());
                }
                typeVersionMap.get(node.type)!.add(node.version);
            }
        }

        // 버전 충돌 검사
        for (const [type, versions] of typeVersionMap) {
            if (versions.size > 1) {
                conflicts.push({
                    type: 'version',
                    dependencies: Array.from(versions).map(v => `${type}@${v}`),
                    description: `타입 ${type}에 대해 여러 버전이 요청됨: ${Array.from(versions).join(', ')}`,
                    severity: this.options.strictVersions ? 'error' : 'warning',
                    resolution: '최신 버전을 사용하거나 버전을 통일하세요'
                });
            }
        }

        return conflicts;
    }

    /**
     * 계획 검증
     */
    private validatePlan(plan: ResolutionPlan): void {
        // 순환 의존성 검사
        if (plan.cycles.length > 0 && !this.options.allowCircular) {
            const cycleStr = plan.cycles.map(cycle => cycle.join(' -> ')).join('; ');
            throw new Error(`순환 의존성이 감지됨: ${cycleStr}`);
        }

        // 에러 수준 충돌 검사
        const errorConflicts = plan.conflicts.filter(c => c.severity === 'error');
        if (errorConflicts.length > 0) {
            const errorMsg = errorConflicts.map(c => c.description).join('; ');
            throw new Error(`의존성 충돌: ${errorMsg}`);
        }

        // 경고 충돌 로그
        const warningConflicts = plan.conflicts.filter(c => c.severity === 'warning');
        for (const conflict of warningConflicts) {
            this.logger.warn(`의존성 경고: ${conflict.description}`);
        }

        // 최대 깊이 검사
        if (plan.order.length > this.options.maxDepth) {
            throw new Error(`의존성 깊이 초과: ${plan.order.length} > ${this.options.maxDepth}`);
        }
    }

    /**
     * 해결 계획 실행
     */
    private async executePlan(plan: ResolutionPlan): Promise<Map<string, any>> {
        const results = new Map<string, any>();
        const startTime = Date.now();

        try {
            if (this.options.parallelResolve) {
                await this.executeParallel(plan, results);
            } else {
                await this.executeSequential(plan, results);
            }

            return results;

        } catch (error) {
            // 부분 해결 결과 정리
            await this.cleanupPartialResults(results);
            throw error;
        }
    }

    /**
     * 병렬 실행
     */
    private async executeParallel(plan: ResolutionPlan, results: Map<string, any>): Promise<void> {
        for (const group of plan.groups) {
            const groupPromises = group.map(nodeId => this.resolveNode(nodeId, results));
            await Promise.all(groupPromises);
            
            this.emit('groupComplete', { group, resolvedCount: results.size });
        }
    }

    /**
     * 순차 실행
     */
    private async executeSequential(plan: ResolutionPlan, results: Map<string, any>): Promise<void> {
        for (const nodeId of plan.order) {
            await this.resolveNode(nodeId, results);
            this.emit('nodeResolved', { nodeId, resolvedCount: results.size });
        }
    }

    /**
     * 노드 해결
     */
    private async resolveNode(nodeId: string, results: Map<string, any>): Promise<void> {
        const node = this.graph.nodes.get(nodeId);
        if (!node) {
            throw new Error(`의존성 노드를 찾을 수 없음: ${nodeId}`);
        }

        if (results.has(nodeId)) {
            return; // 이미 해결됨
        }

        const startTime = Date.now();
        node.status = 'resolving';

        try {
            this.logger.debug(`의존성 해결 중: ${nodeId}`);
            this.emit('nodeResolveStart', { nodeId });

            // 타임아웃 설정
            const resolver = this.resolverMap.get(nodeId);
            if (!resolver) {
                throw new Error(`의존성 해결자를 찾을 수 없음: ${nodeId}`);
            }

            const timeoutPromise = new Promise((_, reject) => {
                setTimeout(() => reject(new Error(`의존성 해결 타임아웃: ${nodeId}`)), 
                          this.options.timeout);
            });

            const result = await Promise.race([resolver(), timeoutPromise]);

            // 결과 저장
            results.set(nodeId, result);
            node.instance = result;
            node.status = 'resolved';
            node.resolveTime = Date.now() - startTime;

            this.logger.debug(`의존성 해결 완료: ${nodeId} (${node.resolveTime}ms)`);
            this.emit('nodeResolveComplete', { nodeId, resolveTime: node.resolveTime });

        } catch (error) {
            node.status = 'failed';
            node.error = error as Error;
            node.resolveTime = Date.now() - startTime;

            this.logger.error(`의존성 해결 실패: ${nodeId}`, error);
            this.emit('nodeResolveError', { nodeId, error });
            
            throw new Error(`의존성 해결 실패: ${nodeId} - ${(error as Error).message}`);
        }
    }

    /**
     * 부분 결과 정리
     */
    private async cleanupPartialResults(results: Map<string, any>): Promise<void> {
        for (const [nodeId, instance] of results) {
            try {
                if (instance && typeof instance.destroy === 'function') {
                    await instance.destroy();
                }
            } catch (error) {
                this.logger.error(`정리 실패: ${nodeId}`, error);
            }
        }
    }

    /**
     * 의존성 제거
     */
    removeDependency(id: string): boolean {
        const node = this.graph.nodes.get(id);
        if (!node) {
            return false;
        }

        // 종속 컴포넌트들의 의존성에서 제거
        for (const dependent of node.dependents) {
            const depNode = this.graph.nodes.get(dependent);
            if (depNode) {
                const index = depNode.dependencies.indexOf(id);
                if (index > -1) {
                    depNode.dependencies.splice(index, 1);
                }
            }
        }

        // 그래프에서 제거
        this.graph.nodes.delete(id);
        this.graph.edges.delete(id);
        this.resolverMap.delete(id);

        this.logger.debug(`의존성 제거: ${id}`);
        return true;
    }

    /**
     * 의존성 그래프 상태 조회
     */
    getGraphState(): {
        nodeCount: number;
        edgeCount: number;
        resolvedCount: number;
        pendingCount: number;
        failedCount: number;
    } {
        const nodes = Array.from(this.graph.nodes.values());
        
        return {
            nodeCount: nodes.length,
            edgeCount: Array.from(this.graph.edges.values()).reduce((sum, edges) => sum + edges.size, 0),
            resolvedCount: nodes.filter(n => n.status === 'resolved').length,
            pendingCount: nodes.filter(n => n.status === 'pending').length,
            failedCount: nodes.filter(n => n.status === 'failed').length
        };
    }

    /**
     * 의존성 경로 조회
     */
    getDependencyPath(from: string, to: string): string[] | null {
        const visited = new Set<string>();
        const path: string[] = [];
        
        if (this.findPath(from, to, visited, path)) {
            return path;
        }
        
        return null;
    }

    /**
     * 경로 탐색
     */
    private findPath(current: string, target: string, visited: Set<string>, path: string[]): boolean {
        if (current === target) {
            path.push(current);
            return true;
        }

        if (visited.has(current)) {
            return false;
        }

        visited.add(current);
        path.push(current);

        const edges = this.graph.edges.get(current);
        if (edges) {
            for (const next of edges) {
                if (this.findPath(next, target, visited, path)) {
                    return true;
                }
            }
        }

        path.pop();
        return false;
    }

    /**
     * ID에서 타입 추출
     */
    private extractType(id: string): string {
        const atIndex = id.indexOf('@');
        return atIndex > -1 ? id.substring(0, atIndex) : id;
    }

    /**
     * ID에서 버전 추출
     */
    private extractVersion(id: string): string | undefined {
        const atIndex = id.indexOf('@');
        return atIndex > -1 ? id.substring(atIndex + 1) : undefined;
    }

    /**
     * 그래프 시각화 (개발/디버깅용)
     */
    visualizeGraph(): string {
        const lines: string[] = ['digraph Dependencies {'];
        
        for (const [nodeId, edges] of this.graph.edges) {
            const node = this.graph.nodes.get(nodeId)!;
            const color = node.status === 'resolved' ? 'green' : 
                         node.status === 'failed' ? 'red' : 
                         node.status === 'resolving' ? 'yellow' : 'gray';
            
            lines.push(`  "${nodeId}" [color=${color}];`);
            
            for (const target of edges) {
                lines.push(`  "${nodeId}" -> "${target}";`);
            }
        }
        
        lines.push('}');
        return lines.join('\n');
    }

    /**
     * 모든 의존성 초기화
     */
    clear(): void {
        this.initializeGraph();
        this.resolverMap.clear();
        this.logger.info('의존성 그래프 초기화 완료');
    }
}