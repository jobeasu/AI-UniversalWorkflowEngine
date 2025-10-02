/**
 * InteractiveCanvas.ts
 * 상호작용 캔버스
 * 워크플로우 시각화 및 실시간 상호작용
 */

import { EventEmitter } from 'events';
import { Logger } from '../utils/SimpleLogger';

export interface CanvasNode {
    id: string;
    type: 'component' | 'decision' | 'start' | 'end' | 'connector';
    position: { x: number; y: number };
    size: { width: number; height: number };
    label: string;
    status: 'idle' | 'running' | 'completed' | 'error' | 'paused';
    metadata: any;
}

export interface CanvasEdge {
    id: string;
    sourceNodeId: string;
    targetNodeId: string;
    label?: string;
    status: 'idle' | 'active' | 'completed';
    flowData?: any;
}

export interface CanvasViewport {
    x: number;
    y: number;
    zoom: number;
    width: number;
    height: number;
}

export interface InteractionEvent {
    type: 'nodeClick' | 'nodeDoubleClick' | 'edgeClick' | 'canvasClick' | 'nodeDrag';
    nodeId?: string;
    edgeId?: string;
    position: { x: number; y: number };
    metadata?: any;
}

export class InteractiveCanvas extends EventEmitter {
    private logger: Logger;
    private nodes = new Map<string, CanvasNode>();
    private edges = new Map<string, CanvasEdge>();
    private viewport: CanvasViewport;
    private selectedNodes = new Set<string>();
    private selectedEdges = new Set<string>();
    private animationFrame?: number;
    private isAnimating = false;

    constructor() {
        super();
        this.logger = new Logger('InteractiveCanvas');
        this.viewport = {
            x: 0,
            y: 0,
            zoom: 1,
            width: 800,
            height: 600
        };
    }

    /**
     * 노드 추가
     */
    addNode(node: CanvasNode): void {
        this.nodes.set(node.id, node);
        this.logger.debug(`노드 추가: ${node.id}`);
        this.emit('nodeAdded', node);
        this.requestRedraw();
    }

    /**
     * 엣지 추가
     */
    addEdge(edge: CanvasEdge): void {
        this.edges.set(edge.id, edge);
        this.logger.debug(`엣지 추가: ${edge.id}`);
        this.emit('edgeAdded', edge);
        this.requestRedraw();
    }

    /**
     * 노드 업데이트
     */
    updateNode(nodeId: string, updates: Partial<CanvasNode>): void {
        const node = this.nodes.get(nodeId);
        if (node) {
            Object.assign(node, updates);
            this.emit('nodeUpdated', node);
            this.requestRedraw();
        }
    }

    /**
     * 엣지 업데이트
     */
    updateEdge(edgeId: string, updates: Partial<CanvasEdge>): void {
        const edge = this.edges.get(edgeId);
        if (edge) {
            Object.assign(edge, updates);
            this.emit('edgeUpdated', edge);
            this.requestRedraw();
        }
    }

    /**
     * 노드 제거
     */
    removeNode(nodeId: string): void {
        const node = this.nodes.get(nodeId);
        if (node) {
            this.nodes.delete(nodeId);
            this.selectedNodes.delete(nodeId);
            
            // 연결된 엣지들도 제거
            const connectedEdges = Array.from(this.edges.values())
                .filter(edge => edge.sourceNodeId === nodeId || edge.targetNodeId === nodeId);
            
            connectedEdges.forEach(edge => this.removeEdge(edge.id));
            
            this.emit('nodeRemoved', node);
            this.requestRedraw();
        }
    }

    /**
     * 엣지 제거
     */
    removeEdge(edgeId: string): void {
        const edge = this.edges.get(edgeId);
        if (edge) {
            this.edges.delete(edgeId);
            this.selectedEdges.delete(edgeId);
            this.emit('edgeRemoved', edge);
            this.requestRedraw();
        }
    }

    /**
     * 캔버스 지우기
     */
    clear(): void {
        this.nodes.clear();
        this.edges.clear();
        this.selectedNodes.clear();
        this.selectedEdges.clear();
        this.emit('canvasCleared');
        this.requestRedraw();
    }

    /**
     * 워크플로우 로드
     */
    loadWorkflow(workflowData: any): void {
        this.clear();
        
        // 노드들 추가
        if (workflowData.nodes) {
            workflowData.nodes.forEach((nodeData: any) => {
                const node: CanvasNode = {
                    id: nodeData.id,
                    type: nodeData.type || 'component',
                    position: nodeData.position || { x: 0, y: 0 },
                    size: nodeData.size || { width: 100, height: 60 },
                    label: nodeData.label || nodeData.id,
                    status: 'idle',
                    metadata: nodeData.metadata || {}
                };
                this.addNode(node);
            });
        }

        // 엣지들 추가
        if (workflowData.edges) {
            workflowData.edges.forEach((edgeData: any) => {
                const edge: CanvasEdge = {
                    id: edgeData.id,
                    sourceNodeId: edgeData.source,
                    targetNodeId: edgeData.target,
                    label: edgeData.label,
                    status: 'idle',
                    flowData: edgeData.flowData
                };
                this.addEdge(edge);
            });
        }

        this.autoLayout();
        this.fitToCanvas();
        this.emit('workflowLoaded', workflowData);
    }

    /**
     * 실행 상태 업데이트
     */
    updateExecutionState(executionState: any): void {
        // 실행 중인 컴포넌트 상태 업데이트
        if (executionState.activeComponents) {
            executionState.activeComponents.forEach((componentId: string) => {
                this.updateNode(componentId, { status: 'running' });
            });
        }

        // 완료된 컴포넌트 상태 업데이트
        if (executionState.completedComponents) {
            executionState.completedComponents.forEach((componentId: string) => {
                this.updateNode(componentId, { status: 'completed' });
            });
        }

        // 에러 발생한 컴포넌트 상태 업데이트
        if (executionState.errorComponents) {
            executionState.errorComponents.forEach((componentId: string) => {
                this.updateNode(componentId, { status: 'error' });
            });
        }

        // 데이터 플로우 표시
        if (executionState.activeFlows) {
            executionState.activeFlows.forEach((flowId: string) => {
                this.updateEdge(flowId, { status: 'active' });
            });
        }
    }

    /**
     * 브레이크포인트 표시
     */
    showBreakpoints(breakpoints: any[]): void {
        breakpoints.forEach(bp => {
            const node = this.nodes.get(bp.componentId);
            if (node) {
                node.metadata.hasBreakpoint = true;
                node.metadata.breakpointEnabled = bp.enabled;
                this.updateNode(bp.componentId, node);
            }
        });
    }

    /**
     * 노드 선택
     */
    selectNode(nodeId: string, multiSelect = false): void {
        if (!multiSelect) {
            this.selectedNodes.clear();
            this.selectedEdges.clear();
        }
        
        this.selectedNodes.add(nodeId);
        this.emit('selectionChanged', {
            selectedNodes: Array.from(this.selectedNodes),
            selectedEdges: Array.from(this.selectedEdges)
        });
        this.requestRedraw();
    }

    /**
     * 뷰포트 설정
     */
    setViewport(viewport: Partial<CanvasViewport>): void {
        Object.assign(this.viewport, viewport);
        this.emit('viewportChanged', this.viewport);
        this.requestRedraw();
    }

    /**
     * 줌 인
     */
    zoomIn(factor = 1.2): void {
        this.viewport.zoom = Math.min(this.viewport.zoom * factor, 3);
        this.emit('viewportChanged', this.viewport);
        this.requestRedraw();
    }

    /**
     * 줌 아웃
     */
    zoomOut(factor = 1.2): void {
        this.viewport.zoom = Math.max(this.viewport.zoom / factor, 0.1);
        this.emit('viewportChanged', this.viewport);
        this.requestRedraw();
    }

    /**
     * 캔버스에 맞추기
     */
    fitToCanvas(): void {
        const bounds = this.calculateBounds();
        if (bounds) {
            const padding = 50;
            const scaleX = (this.viewport.width - padding * 2) / bounds.width;
            const scaleY = (this.viewport.height - padding * 2) / bounds.height;
            
            this.viewport.zoom = Math.min(scaleX, scaleY, 1);
            this.viewport.x = -(bounds.x - padding / this.viewport.zoom);
            this.viewport.y = -(bounds.y - padding / this.viewport.zoom);
            
            this.emit('viewportChanged', this.viewport);
            this.requestRedraw();
        }
    }

    /**
     * 자동 레이아웃
     */
    autoLayout(algorithm = 'hierarchical'): void {
        switch (algorithm) {
            case 'hierarchical':
                this.applyHierarchicalLayout();
                break;
            case 'force':
                this.applyForceLayout();
                break;
            case 'circular':
                this.applyCircularLayout();
                break;
            default:
                this.logger.warn(`알 수 없는 레이아웃 알고리즘: ${algorithm}`);
        }
    }

    /**
     * 상호작용 처리
     */
    handleInteraction(event: InteractionEvent): void {
        this.emit('interaction', event);
        
        switch (event.type) {
            case 'nodeClick':
                if (event.nodeId) {
                    this.selectNode(event.nodeId);
                }
                break;
                
            case 'nodeDoubleClick':
                if (event.nodeId) {
                    this.emit('nodeDoubleClick', { nodeId: event.nodeId });
                }
                break;
                
            case 'canvasClick':
                this.selectedNodes.clear();
                this.selectedEdges.clear();
                this.emit('selectionChanged', {
                    selectedNodes: [],
                    selectedEdges: []
                });
                this.requestRedraw();
                break;
        }
    }

    /**
     * 애니메이션 시작
     */
    startAnimation(): void {
        if (!this.isAnimating) {
            this.isAnimating = true;
            this.animate();
        }
    }

    /**
     * 애니메이션 중지
     */
    stopAnimation(): void {
        this.isAnimating = false;
        if (this.animationFrame) {
            cancelAnimationFrame(this.animationFrame);
        }
    }

    // === Private 메소드들 ===

    private requestRedraw(): void {
        this.emit('redrawRequested');
    }

    private animate(): void {
        if (this.isAnimating) {
            this.emit('animationFrame');
            this.animationFrame = requestAnimationFrame(() => this.animate());
        }
    }

    private calculateBounds() {
        if (this.nodes.size === 0) {
            return null;
        }

        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;

        for (const node of this.nodes.values()) {
            const left = node.position.x;
            const right = node.position.x + node.size.width;
            const top = node.position.y;
            const bottom = node.position.y + node.size.height;

            minX = Math.min(minX, left);
            maxX = Math.max(maxX, right);
            minY = Math.min(minY, top);
            maxY = Math.max(maxY, bottom);
        }

        return {
            x: minX,
            y: minY,
            width: maxX - minX,
            height: maxY - minY
        };
    }

    private applyHierarchicalLayout(): void {
        // 간단한 계층적 레이아웃
        const nodes = Array.from(this.nodes.values());
        const levelHeight = 120;
        const nodeSpacing = 150;
        let currentLevel = 0;
        let levelNodeCount = 0;

        nodes.forEach((node, index) => {
            const level = Math.floor(index / 4); // 레벨당 4개 노드
            const positionInLevel = index % 4;
            
            node.position.x = positionInLevel * nodeSpacing;
            node.position.y = level * levelHeight;
        });

        this.requestRedraw();
    }

    private applyForceLayout(): void {
        // 간단한 포스 레이아웃 시뮬레이션
        const nodes = Array.from(this.nodes.values());
        const iterations = 50;
        const repulsionForce = 100;
        const attractionForce = 0.1;

        for (let i = 0; i < iterations; i++) {
            // 노드 간 반발력 적용
            for (let j = 0; j < nodes.length; j++) {
                for (let k = j + 1; k < nodes.length; k++) {
                    const node1 = nodes[j];
                    const node2 = nodes[k];
                    const dx = node2.position.x - node1.position.x;
                    const dy = node2.position.y - node1.position.y;
                    const distance = Math.sqrt(dx * dx + dy * dy) || 1;
                    
                    const force = repulsionForce / (distance * distance);
                    const fx = (dx / distance) * force;
                    const fy = (dy / distance) * force;
                    
                    node1.position.x -= fx;
                    node1.position.y -= fy;
                    node2.position.x += fx;
                    node2.position.y += fy;
                }
            }

            // 엣지 인력 적용
            for (const edge of this.edges.values()) {
                const source = this.nodes.get(edge.sourceNodeId);
                const target = this.nodes.get(edge.targetNodeId);
                
                if (source && target) {
                    const dx = target.position.x - source.position.x;
                    const dy = target.position.y - source.position.y;
                    const distance = Math.sqrt(dx * dx + dy * dy) || 1;
                    
                    const force = distance * attractionForce;
                    const fx = (dx / distance) * force;
                    const fy = (dy / distance) * force;
                    
                    source.position.x += fx;
                    source.position.y += fy;
                    target.position.x -= fx;
                    target.position.y -= fy;
                }
            }
        }

        this.requestRedraw();
    }

    private applyCircularLayout(): void {
        const nodes = Array.from(this.nodes.values());
        const centerX = this.viewport.width / 2;
        const centerY = this.viewport.height / 2;
        const radius = Math.min(centerX, centerY) * 0.6;
        
        nodes.forEach((node, index) => {
            const angle = (2 * Math.PI * index) / nodes.length;
            node.position.x = centerX + radius * Math.cos(angle) - node.size.width / 2;
            node.position.y = centerY + radius * Math.sin(angle) - node.size.height / 2;
        });

        this.requestRedraw();
    }

    // === Getter 메소드들 ===

    getNodes(): CanvasNode[] {
        return Array.from(this.nodes.values());
    }

    getEdges(): CanvasEdge[] {
        return Array.from(this.edges.values());
    }

    getSelectedNodes(): string[] {
        return Array.from(this.selectedNodes);
    }

    getSelectedEdges(): string[] {
        return Array.from(this.selectedEdges);
    }

    getViewport(): CanvasViewport {
        return { ...this.viewport };
    }

    getStatistics() {
        return {
            nodeCount: this.nodes.size,
            edgeCount: this.edges.size,
            selectedNodeCount: this.selectedNodes.size,
            selectedEdgeCount: this.selectedEdges.size,
            isAnimating: this.isAnimating
        };
    }
}