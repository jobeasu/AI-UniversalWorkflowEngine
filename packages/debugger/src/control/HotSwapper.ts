import { EventEmitter } from 'events';
import { Logger } from '../utils/SimpleLogger';

/**
 * 핫 스왑 가능한 컴포넌트 인터페이스
 */
export interface HotSwappableComponent {
    id: string;
    version: string;
    type: string;
    dependencies: string[];
    exports: any;
    initialize?: () => Promise<void>;
    destroy?: () => Promise<void>;
    getMetadata?: () => any;
}

/**
 * 핫 스왑 결과 인터페이스
 */
export interface HotSwapResult {
    success: boolean;
    componentId: string;
    oldVersion?: string;
    newVersion?: string;
    duration: number;
    error?: string;
    warnings?: string[];
    rollbackAvailable: boolean;
}

/**
 * 핫 스왑 검증 결과 인터페이스
 */
export interface ValidationResult {
    valid: boolean;
    errors: string[];
    warnings: string[];
    dependencyIssues: string[];
}

/**
 * 핫 스왑 히스토리 항목 인터페이스
 */
export interface HotSwapHistory {
    id: string;
    timestamp: number;
    componentId: string;
    operation: 'swap' | 'rollback' | 'load' | 'unload';
    oldVersion?: string;
    newVersion?: string;
    success: boolean;
    duration: number;
    error?: string;
}

/**
 * 핫 스왑 관리자 클래스
 * 런타임에 컴포넌트를 동적으로 교체하고 관리합니다.
 */
export class HotSwapper extends EventEmitter {
    private readonly logger: Logger;
    private readonly components: Map<string, HotSwappableComponent>;
    private readonly dependencies: Map<string, Set<string>>; // component -> dependents
    private readonly reverseDependencies: Map<string, Set<string>>; // component -> dependencies
    private readonly history: HotSwapHistory[];
    private readonly componentCache: Map<string, HotSwappableComponent[]>; // version history
    private readonly isolatedSandbox: Map<string, any>; // 격리된 실행 환경
    private isEnabled: boolean;
    private readonly maxHistorySize: number;
    private readonly maxCacheSize: number;

    constructor(maxHistorySize: number = 500, maxCacheSize: number = 10) {
        super();
        this.logger = new Logger('HotSwapper');
        this.components = new Map();
        this.dependencies = new Map();
        this.reverseDependencies = new Map();
        this.history = [];
        this.componentCache = new Map();
        this.isolatedSandbox = new Map();
        this.isEnabled = true;
        this.maxHistorySize = maxHistorySize;
        this.maxCacheSize = maxCacheSize;

        this.logger.info('HotSwapper 초기화 완료');
    }

    /**
     * 컴포넌트 로드
     */
    public async loadComponent(component: HotSwappableComponent): Promise<HotSwapResult> {
        const startTime = Date.now();
        const historyId = this.generateHistoryId();

        try {
            if (!this.isEnabled) {
                throw new Error('핫 스왑이 비활성화되어 있습니다');
            }

            // 유효성 검사
            const validation = await this.validateComponent(component);
            if (!validation.valid) {
                throw new Error(`컴포넌트 검증 실패: ${validation.errors.join(', ')}`);
            }

            // 의존성 등록
            this.registerDependencies(component);

            // 격리된 환경에서 초기화
            await this.initializeInSandbox(component);

            // 컴포넌트 등록
            this.components.set(component.id, component);

            // 캐시에 저장
            this.addToCache(component);

            const duration = Date.now() - startTime;

            // 히스토리 기록
            const historyEntry: HotSwapHistory = {
                id: historyId,
                timestamp: startTime,
                componentId: component.id,
                operation: 'load',
                newVersion: component.version,
                success: true,
                duration
            };

            this.addToHistory(historyEntry);

            this.logger.info(`컴포넌트 로드 완료: ${component.id}@${component.version}`);
            this.emit('component_loaded', { component, historyEntry });

            return {
                success: true,
                componentId: component.id,
                newVersion: component.version,
                duration,
                warnings: validation.warnings,
                rollbackAvailable: false
            };

        } catch (error) {
            const duration = Date.now() - startTime;
            const errorMessage = error instanceof Error ? error.message : String(error);

            // 실패 히스토리 기록
            const historyEntry: HotSwapHistory = {
                id: historyId,
                timestamp: startTime,
                componentId: component.id,
                operation: 'load',
                newVersion: component.version,
                success: false,
                duration,
                error: errorMessage
            };

            this.addToHistory(historyEntry);

            this.logger.error(`컴포넌트 로드 실패: ${component.id} - ${errorMessage}`);
            this.emit('component_load_error', { component, error: errorMessage, historyEntry });

            return {
                success: false,
                componentId: component.id,
                duration,
                error: errorMessage,
                rollbackAvailable: false
            };
        }
    }

    /**
     * 컴포넌트 핫 스왑
     */
    public async swapComponent(componentId: string, newComponent: HotSwappableComponent): Promise<HotSwapResult> {
        const startTime = Date.now();
        const historyId = this.generateHistoryId();

        try {
            if (!this.isEnabled) {
                throw new Error('핫 스왑이 비활성화되어 있습니다');
            }

            const oldComponent = this.components.get(componentId);
            if (!oldComponent) {
                throw new Error(`컴포넌트를 찾을 수 없습니다: ${componentId}`);
            }

            // 의존성 체크
            const dependents = this.dependencies.get(componentId);
            if (dependents && dependents.size > 0) {
                this.logger.warn(`컴포넌트에 의존하는 다른 컴포넌트들이 있습니다: ${Array.from(dependents).join(', ')}`);
            }

            // 새 컴포넌트 유효성 검사
            const validation = await this.validateComponent(newComponent);
            if (!validation.valid) {
                throw new Error(`새 컴포넌트 검증 실패: ${validation.errors.join(', ')}`);
            }

            // 호환성 검사
            const compatibility = await this.checkCompatibility(oldComponent, newComponent);
            if (!compatibility.valid) {
                throw new Error(`호환성 검사 실패: ${compatibility.errors.join(', ')}`);
            }

            // 단계별 스왑 실행
            await this.performHotSwap(oldComponent, newComponent);

            const duration = Date.now() - startTime;

            // 히스토리 기록
            const historyEntry: HotSwapHistory = {
                id: historyId,
                timestamp: startTime,
                componentId,
                operation: 'swap',
                oldVersion: oldComponent.version,
                newVersion: newComponent.version,
                success: true,
                duration
            };

            this.addToHistory(historyEntry);

            this.logger.info(`핫 스왑 완료: ${componentId} ${oldComponent.version} → ${newComponent.version}`);
            this.emit('component_swapped', { oldComponent, newComponent, historyEntry });

            return {
                success: true,
                componentId,
                oldVersion: oldComponent.version,
                newVersion: newComponent.version,
                duration,
                warnings: validation.warnings.concat(compatibility.warnings || []),
                rollbackAvailable: true
            };

        } catch (error) {
            const duration = Date.now() - startTime;
            const errorMessage = error instanceof Error ? error.message : String(error);

            // 실패 히스토리 기록
            const historyEntry: HotSwapHistory = {
                id: historyId,
                timestamp: startTime,
                componentId,
                operation: 'swap',
                success: false,
                duration,
                error: errorMessage
            };

            this.addToHistory(historyEntry);

            this.logger.error(`핫 스왑 실패: ${componentId} - ${errorMessage}`);
            this.emit('component_swap_error', { componentId, error: errorMessage, historyEntry });

            return {
                success: false,
                componentId,
                duration,
                error: errorMessage,
                rollbackAvailable: false
            };
        }
    }

    /**
     * 롤백 실행
     */
    public async rollback(historyId: string): Promise<HotSwapResult> {
        const startTime = Date.now();
        const rollbackHistoryId = this.generateHistoryId();

        try {
            const originalHistory = this.history.find(h => h.id === historyId);
            if (!originalHistory) {
                throw new Error(`롤백할 히스토리를 찾을 수 없습니다: ${historyId}`);
            }

            if (!originalHistory.success || originalHistory.operation !== 'swap') {
                throw new Error('롤백할 수 없는 히스토리입니다');
            }

            const componentId = originalHistory.componentId;
            const currentComponent = this.components.get(componentId);
            if (!currentComponent) {
                throw new Error(`현재 컴포넌트를 찾을 수 없습니다: ${componentId}`);
            }

            // 이전 버전 찾기
            const previousVersion = await this.findPreviousVersion(componentId, originalHistory.oldVersion);
            if (!previousVersion) {
                throw new Error(`이전 버전을 찾을 수 없습니다: ${componentId}@${originalHistory.oldVersion}`);
            }

            // 롤백 실행
            await this.performHotSwap(currentComponent, previousVersion);

            const duration = Date.now() - startTime;

            // 롤백 히스토리 기록
            const rollbackHistory: HotSwapHistory = {
                id: rollbackHistoryId,
                timestamp: startTime,
                componentId,
                operation: 'rollback',
                oldVersion: currentComponent.version,
                newVersion: previousVersion.version,
                success: true,
                duration
            };

            this.addToHistory(rollbackHistory);

            this.logger.info(`롤백 완료: ${componentId} ${currentComponent.version} → ${previousVersion.version}`);
            this.emit('component_rollback', { componentId, rollbackHistory });

            return {
                success: true,
                componentId,
                oldVersion: currentComponent.version,
                newVersion: previousVersion.version,
                duration,
                rollbackAvailable: false
            };

        } catch (error) {
            const duration = Date.now() - startTime;
            const errorMessage = error instanceof Error ? error.message : String(error);

            this.logger.error(`롤백 실패: ${historyId} - ${errorMessage}`);
            this.emit('rollback_error', { historyId, error: errorMessage });

            return {
                success: false,
                componentId: 'unknown',
                duration,
                error: errorMessage,
                rollbackAvailable: false
            };
        }
    }

    /**
     * 컴포넌트 언로드
     */
    public async unloadComponent(componentId: string): Promise<HotSwapResult> {
        const startTime = Date.now();
        const historyId = this.generateHistoryId();

        try {
            const component = this.components.get(componentId);
            if (!component) {
                throw new Error(`컴포넌트를 찾을 수 없습니다: ${componentId}`);
            }

            // 의존성 체크
            const dependents = this.dependencies.get(componentId);
            if (dependents && dependents.size > 0) {
                throw new Error(`다른 컴포넌트가 이 컴포넌트에 의존하고 있습니다: ${Array.from(dependents).join(', ')}`);
            }

            // 컴포넌트 정리
            if (component.destroy) {
                await component.destroy();
            }

            // 등록 해제
            this.components.delete(componentId);
            this.unregisterDependencies(componentId);
            this.isolatedSandbox.delete(componentId);

            const duration = Date.now() - startTime;

            // 히스토리 기록
            const historyEntry: HotSwapHistory = {
                id: historyId,
                timestamp: startTime,
                componentId,
                operation: 'unload',
                oldVersion: component.version,
                success: true,
                duration
            };

            this.addToHistory(historyEntry);

            this.logger.info(`컴포넌트 언로드 완료: ${componentId}@${component.version}`);
            this.emit('component_unloaded', { component, historyEntry });

            return {
                success: true,
                componentId,
                oldVersion: component.version,
                duration,
                rollbackAvailable: true
            };

        } catch (error) {
            const duration = Date.now() - startTime;
            const errorMessage = error instanceof Error ? error.message : String(error);

            this.logger.error(`컴포넌트 언로드 실패: ${componentId} - ${errorMessage}`);
            this.emit('component_unload_error', { componentId, error: errorMessage });

            return {
                success: false,
                componentId,
                duration,
                error: errorMessage,
                rollbackAvailable: false
            };
        }
    }

    /**
     * 컴포넌트 유효성 검사
     */
    private async validateComponent(component: HotSwappableComponent): Promise<ValidationResult> {
        const errors: string[] = [];
        const warnings: string[] = [];
        const dependencyIssues: string[] = [];

        // 필수 필드 검사
        if (!component.id) {
            errors.push('컴포넌트 ID가 없습니다');
        }
        if (!component.version) {
            errors.push('컴포넌트 버전이 없습니다');
        }
        if (!component.type) {
            errors.push('컴포넌트 타입이 없습니다');
        }

        // 의존성 검사
        if (component.dependencies) {
            for (const dep of component.dependencies) {
                if (!this.components.has(dep)) {
                    dependencyIssues.push(`의존성을 찾을 수 없습니다: ${dep}`);
                }
            }
        }

        // exports 검사
        if (!component.exports) {
            warnings.push('컴포넌트가 아무것도 export하지 않습니다');
        }

        return {
            valid: errors.length === 0 && dependencyIssues.length === 0,
            errors,
            warnings,
            dependencyIssues
        };
    }

    /**
     * 호환성 검사
     */
    private async checkCompatibility(oldComponent: HotSwappableComponent, newComponent: HotSwappableComponent): Promise<ValidationResult> {
        const errors: string[] = [];
        const warnings: string[] = [];

        // 타입 호환성
        if (oldComponent.type !== newComponent.type) {
            errors.push(`컴포넌트 타입이 다릅니다: ${oldComponent.type} vs ${newComponent.type}`);
        }

        // API 호환성 (exports 비교)
        if (oldComponent.exports && newComponent.exports) {
            const oldKeys = Object.keys(oldComponent.exports);
            const newKeys = Object.keys(newComponent.exports);
            
            for (const key of oldKeys) {
                if (!newKeys.includes(key)) {
                    warnings.push(`export된 함수/객체가 제거되었습니다: ${key}`);
                }
            }
        }

        return {
            valid: errors.length === 0,
            errors,
            warnings,
            dependencyIssues: []
        };
    }

    /**
     * 실제 핫 스왑 수행
     */
    private async performHotSwap(oldComponent: HotSwappableComponent, newComponent: HotSwappableComponent): Promise<void> {
        // 1. 새 컴포넌트 격리 환경에서 초기화
        await this.initializeInSandbox(newComponent);

        // 2. 의존성 업데이트
        this.unregisterDependencies(oldComponent.id);
        this.registerDependencies(newComponent);

        // 3. 이전 컴포넌트 정리
        if (oldComponent.destroy) {
            await oldComponent.destroy();
        }

        // 4. 컴포넌트 교체
        this.components.set(newComponent.id, newComponent);

        // 5. 캐시 업데이트
        this.addToCache(newComponent);

        // 6. 의존하는 컴포넌트들에게 알림
        const dependents = this.dependencies.get(newComponent.id);
        if (dependents) {
            for (const dependentId of dependents) {
                this.emit('dependency_updated', { dependentId, updatedComponent: newComponent });
            }
        }
    }

    /**
     * 격리된 환경에서 컴포넌트 초기화
     */
    private async initializeInSandbox(component: HotSwappableComponent): Promise<void> {
        // 격리된 실행 환경 생성
        const sandbox = this.createSandbox(component);
        this.isolatedSandbox.set(component.id, sandbox);

        // 컴포넌트 초기화
        if (component.initialize) {
            await component.initialize();
        }
    }

    /**
     * 샌드박스 생성
     */
    private createSandbox(_component: HotSwappableComponent): any {
        // 실제 구현에서는 VM이나 Worker를 사용하여 격리된 환경 생성
        return {
            // 격리된 실행 환경
        };
    }

    /**
     * 의존성 등록
     */
    private registerDependencies(component: HotSwappableComponent): void {
        if (!component.dependencies) return;

        for (const dep of component.dependencies) {
            // 역방향 의존성 등록 (dep -> component)
            if (!this.dependencies.has(dep)) {
                this.dependencies.set(dep, new Set());
            }
            this.dependencies.get(dep)!.add(component.id);

            // 정방향 의존성 등록 (component -> dep)
            if (!this.reverseDependencies.has(component.id)) {
                this.reverseDependencies.set(component.id, new Set());
            }
            this.reverseDependencies.get(component.id)!.add(dep);
        }
    }

    /**
     * 의존성 등록 해제
     */
    private unregisterDependencies(componentId: string): void {
        // 역방향 의존성 정리
        const deps = this.reverseDependencies.get(componentId);
        if (deps) {
            for (const dep of deps) {
                const dependents = this.dependencies.get(dep);
                if (dependents) {
                    dependents.delete(componentId);
                    if (dependents.size === 0) {
                        this.dependencies.delete(dep);
                    }
                }
            }
        }
        this.reverseDependencies.delete(componentId);

        // 정방향 의존성 정리
        this.dependencies.delete(componentId);
    }

    /**
     * 캐시에 컴포넌트 추가
     */
    private addToCache(component: HotSwappableComponent): void {
        if (!this.componentCache.has(component.id)) {
            this.componentCache.set(component.id, []);
        }

        const versions = this.componentCache.get(component.id)!;
        versions.push(component);

        // 캐시 크기 제한
        if (versions.length > this.maxCacheSize) {
            versions.shift();
        }
    }

    /**
     * 이전 버전 찾기
     */
    private async findPreviousVersion(componentId: string, version?: string): Promise<HotSwappableComponent | null> {
        const versions = this.componentCache.get(componentId);
        if (!versions || versions.length === 0) {
            return null;
        }

        if (version) {
            return versions.find(v => v.version === version) || null;
        }

        // 가장 최근 버전 반환 (현재 버전 제외)
        return versions[versions.length - 2] || null;
    }

    /**
     * 히스토리에 항목 추가
     */
    private addToHistory(entry: HotSwapHistory): void {
        this.history.push(entry);
        
        // 히스토리 크기 제한
        if (this.history.length > this.maxHistorySize) {
            this.history.shift();
        }
    }

    /**
     * 히스토리 ID 생성
     */
    private generateHistoryId(): string {
        return `hotswap_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 활성화/비활성화
     */
    public setEnabled(enabled: boolean): void {
        this.isEnabled = enabled;
        this.logger.info(`HotSwapper ${enabled ? '활성화' : '비활성화'}`);
        this.emit('enabled_changed', { enabled });
    }

    /**
     * 현재 상태 반환
     */
    public getStatus(): any {
        return {
            enabled: this.isEnabled,
            componentsCount: this.components.size,
            dependenciesCount: this.dependencies.size,
            historyCount: this.history.length,
            cacheSize: Array.from(this.componentCache.values()).reduce((sum, versions) => sum + versions.length, 0)
        };
    }

    /**
     * 컴포넌트 목록 조회
     */
    public getComponents(): HotSwappableComponent[] {
        return Array.from(this.components.values());
    }

    /**
     * 히스토리 조회
     */
    public getHistory(filter?: {
        componentId?: string;
        operation?: string;
        success?: boolean;
        limit?: number;
    }): HotSwapHistory[] {
        let filtered = this.history;

        if (filter) {
            if (filter.componentId) {
                filtered = filtered.filter(h => h.componentId === filter.componentId);
            }
            if (filter.operation) {
                filtered = filtered.filter(h => h.operation === filter.operation);
            }
            if (filter.success !== undefined) {
                filtered = filtered.filter(h => h.success === filter.success);
            }
            if (filter.limit) {
                filtered = filtered.slice(-filter.limit);
            }
        }

        return filtered.sort((a, b) => b.timestamp - a.timestamp);
    }

    /**
     * 정리 작업
     */
    public async cleanup(): Promise<void> {
        // 모든 컴포넌트 정리
        for (const component of this.components.values()) {
            if (component.destroy) {
                try {
                    await component.destroy();
                } catch (error) {
                    this.logger.error(`컴포넌트 정리 실패: ${component.id} - ${error}`);
                }
            }
        }

        this.components.clear();
        this.dependencies.clear();
        this.reverseDependencies.clear();
        this.history.length = 0;
        this.componentCache.clear();
        this.isolatedSandbox.clear();

        this.logger.info('HotSwapper 정리 완료');
        this.emit('cleanup');
    }
}