/**
 * DataChangeBreakpoint.ts
 * 데이터 변경 감지 브레이크포인트 시스템
 * 특정 데이터가 변경될 때 자동으로 실행을 중단
 */

import { EventEmitter } from 'events';
import { Logger } from '../utils/SimpleLogger';

export interface DataChangeBreakpointConfig {
    nodeId: string;
    watchPath: string; // 감시할 데이터 경로 (예: "data.user.name", "variables.counter")
    changeType: 'any' | 'value' | 'type' | 'structure' | 'size';
    changeCondition?: string; // 변경 조건 (예: "old !== new", "new > old")
    isActive: boolean;
    description?: string;
    includeChildren?: boolean; // 하위 속성 변경도 감지할지 여부
    deepWatch?: boolean; // 깊은 감시 여부
    debounceMs?: number; // 디바운스 시간 (ms)
}

export interface DataSnapshot {
    path: string;
    value: any;
    type: string;
    size: number;
    timestamp: Date;
    checksum: string;
    structure?: Record<string, string>; // 객체 구조 (키: 타입)
}

export interface DataChangeEvent {
    path: string;
    changeType: 'added' | 'modified' | 'deleted' | 'type_changed' | 'structure_changed';
    oldValue: any;
    newValue: any;
    oldSnapshot: DataSnapshot;
    newSnapshot: DataSnapshot;
    timestamp: Date;
}

export class DataChangeBreakpoint extends EventEmitter {
    private config: DataChangeBreakpointConfig;
    private logger: Logger;
    private lastSnapshot?: DataSnapshot;
    private changeHistory: DataChangeEvent[] = [];
    private hitCount = 0;
    private lastHitTime?: Date;
    private debounceTimer?: NodeJS.Timeout;

    constructor(config: DataChangeBreakpointConfig) {
        super();
        this.config = { ...config };
        this.logger = new Logger(`DataChangeBreakpoint:${config.nodeId}`);
        this.logger.info(`데이터 변경 브레이크포인트 생성: ${config.description || config.watchPath}`);
    }

    /**
     * 데이터 변경 감지 및 브레이크포인트 확인
     */
    async checkDataChange(context: Record<string, any>): Promise<boolean> {
        if (!this.config.isActive) {
            return false;
        }

        try {
            const currentSnapshot = this.createSnapshot(context);
            
            if (!this.lastSnapshot) {
                this.lastSnapshot = currentSnapshot;
                return false;
            }

            const changes = this.detectChanges(this.lastSnapshot, currentSnapshot);
            
            if (changes.length > 0) {
                // 디바운스 처리
                if (this.config.debounceMs && this.config.debounceMs > 0) {
                    return this.handleDebouncedChange(changes, currentSnapshot);
                } else {
                    return this.handleImmediateChange(changes, currentSnapshot);
                }
            }

            return false;

        } catch (error) {
            this.logger.error('데이터 변경 감지 중 오류:', error);
            return false;
        }
    }

    /**
     * 데이터 스냅샷 생성
     */
    private createSnapshot(context: Record<string, any>): DataSnapshot {
        const value = this.extractValueByPath(context, this.config.watchPath);
        const type = this.getValueType(value);
        const size = this.calculateSize(value);
        const checksum = this.calculateChecksum(value);
        const structure = this.config.deepWatch ? this.extractStructure(value) : undefined;

        return {
            path: this.config.watchPath,
            value: this.cloneValue(value),
            type,
            size,
            timestamp: new Date(),
            checksum,
            structure
        };
    }

    /**
     * 경로로 값 추출
     */
    private extractValueByPath(context: Record<string, any>, path: string): any {
        const parts = path.split('.');
        let current = context;

        for (const part of parts) {
            if (current && typeof current === 'object' && part in current) {
                current = current[part];
            } else {
                return undefined;
            }
        }

        return current;
    }

    /**
     * 값의 타입 확인
     */
    private getValueType(value: any): string {
        if (value === null) return 'null';
        if (value === undefined) return 'undefined';
        if (Array.isArray(value)) return 'array';
        if (value instanceof Date) return 'date';
        if (value instanceof RegExp) return 'regexp';
        return typeof value;
    }

    /**
     * 값의 크기 계산
     */
    private calculateSize(value: any): number {
        if (value === null || value === undefined) return 0;
        if (typeof value === 'string') return value.length;
        if (Array.isArray(value)) return value.length;
        if (typeof value === 'object') return Object.keys(value).length;
        return 1;
    }

    /**
     * 값의 체크섬 계산
     */
    private calculateChecksum(value: any): string {
        try {
            const str = JSON.stringify(value, this.sortObjectKeys);
            let hash = 0;
            for (let i = 0; i < str.length; i++) {
                const char = str.charCodeAt(i);
                hash = ((hash << 5) - hash) + char;
                hash = hash & hash; // 32비트 정수로 변환
            }
            return hash.toString(36);
        } catch (error) {
            return 'error';
        }
    }

    /**
     * 객체 키 정렬 (체크섬 일관성을 위해)
     */
    private sortObjectKeys(_key: string, value: any): any {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
            const sorted: Record<string, any> = {};
            Object.keys(value).sort().forEach(k => {
                sorted[k] = value[k];
            });
            return sorted;
        }
        return value;
    }

    /**
     * 객체 구조 추출
     */
    private extractStructure(value: any): Record<string, string> | undefined {
        if (!value || typeof value !== 'object') {
            return undefined;
        }

        const structure: Record<string, string> = {};
        
        if (Array.isArray(value)) {
            structure['[]'] = 'array';
            if (value.length > 0) {
                structure['[0]'] = this.getValueType(value[0]);
            }
        } else {
            for (const [key, val] of Object.entries(value)) {
                structure[key] = this.getValueType(val);
            }
        }

        return structure;
    }

    /**
     * 값 복제
     */
    private cloneValue(value: any): any {
        try {
            return JSON.parse(JSON.stringify(value));
        } catch (error) {
            return value; // 복제할 수 없는 값은 원본 반환
        }
    }

    /**
     * 변경사항 감지
     */
    private detectChanges(oldSnapshot: DataSnapshot, newSnapshot: DataSnapshot): DataChangeEvent[] {
        const changes: DataChangeEvent[] = [];

        // 값 변경 확인
        if (oldSnapshot.checksum !== newSnapshot.checksum) {
            let changeType: DataChangeEvent['changeType'] = 'modified';

            // 변경 타입 세분화
            if (oldSnapshot.value === undefined && newSnapshot.value !== undefined) {
                changeType = 'added';
            } else if (oldSnapshot.value !== undefined && newSnapshot.value === undefined) {
                changeType = 'deleted';
            } else if (oldSnapshot.type !== newSnapshot.type) {
                changeType = 'type_changed';
            } else if (this.config.deepWatch && this.hasStructureChanged(oldSnapshot, newSnapshot)) {
                changeType = 'structure_changed';
            }

            const changeEvent: DataChangeEvent = {
                path: this.config.watchPath,
                changeType,
                oldValue: oldSnapshot.value,
                newValue: newSnapshot.value,
                oldSnapshot,
                newSnapshot,
                timestamp: new Date()
            };

            // 변경 조건 확인
            if (this.shouldTriggerForChange(changeEvent)) {
                changes.push(changeEvent);
            }
        }

        // 하위 속성 변경 확인 (includeChildren가 true인 경우)
        if (this.config.includeChildren && this.config.deepWatch) {
            const childChanges = this.detectChildChanges(oldSnapshot, newSnapshot);
            changes.push(...childChanges);
        }

        return changes;
    }

    /**
     * 구조 변경 확인
     */
    private hasStructureChanged(oldSnapshot: DataSnapshot, newSnapshot: DataSnapshot): boolean {
        if (!oldSnapshot.structure || !newSnapshot.structure) {
            return false;
        }

        const oldKeys = Object.keys(oldSnapshot.structure).sort();
        const newKeys = Object.keys(newSnapshot.structure).sort();

        if (oldKeys.length !== newKeys.length) {
            return true;
        }

        for (let i = 0; i < oldKeys.length; i++) {
            const oldKey = oldKeys[i];
            const newKey = newKeys[i];
            if (oldKey !== newKey || 
                (oldKey && newKey && oldSnapshot.structure![oldKey] !== newSnapshot.structure![newKey])) {
                return true;
            }
        }

        return false;
    }

    /**
     * 하위 속성 변경 감지
     */
    private detectChildChanges(_oldSnapshot: DataSnapshot, _newSnapshot: DataSnapshot): DataChangeEvent[] {
        const changes: DataChangeEvent[] = [];
        
        // 이 구현은 단순화되었으며, 실제로는 더 복잡한 재귀적 비교가 필요
        // 여기서는 기본적인 구조만 제공
        
        return changes;
    }

    /**
     * 변경에 대해 브레이크포인트를 트리거할지 확인
     */
    private shouldTriggerForChange(change: DataChangeEvent): boolean {
        // changeType 필터링
        switch (this.config.changeType) {
            case 'value':
                return change.changeType === 'modified';
            case 'type':
                return change.changeType === 'type_changed';
            case 'structure':
                return change.changeType === 'structure_changed';
            case 'size':
                return change.oldSnapshot.size !== change.newSnapshot.size;
            case 'any':
            default:
                return true;
        }
    }

    /**
     * 즉시 변경 처리
     */
    private handleImmediateChange(changes: DataChangeEvent[], currentSnapshot: DataSnapshot): boolean {
        this.processChanges(changes, currentSnapshot);
        return changes.length > 0;
    }

    /**
     * 디바운스된 변경 처리
     */
    private handleDebouncedChange(changes: DataChangeEvent[], currentSnapshot: DataSnapshot): Promise<boolean> {
        return new Promise((resolve) => {
            if (this.debounceTimer) {
                clearTimeout(this.debounceTimer);
            }

            this.debounceTimer = setTimeout(() => {
                this.processChanges(changes, currentSnapshot);
                resolve(changes.length > 0);
            }, this.config.debounceMs);
        });
    }

    /**
     * 변경사항 처리
     */
    private processChanges(changes: DataChangeEvent[], currentSnapshot: DataSnapshot): void {
        this.changeHistory.push(...changes);
        this.lastSnapshot = currentSnapshot;

        // 히스토리 크기 제한
        if (this.changeHistory.length > 1000) {
            this.changeHistory = this.changeHistory.slice(-500);
        }

        if (changes.length > 0) {
            this.hitCount++;
            this.lastHitTime = new Date();

            this.logger.info(`데이터 변경 감지: ${changes.length}개 변경사항`);

            this.emit('dataChangeDetected', {
                breakpointId: this.getId(),
                changes,
                hitCount: this.hitCount,
                timestamp: new Date()
            });
        }
    }

    /**
     * 브레이크포인트 ID 반환
     */
    getId(): string {
        return `datachange_${this.config.nodeId}_${this.config.watchPath.replace(/\./g, '_')}`;
    }

    /**
     * 브레이크포인트 설정 업데이트
     */
    updateConfig(newConfig: Partial<DataChangeBreakpointConfig>): void {
        this.config = { ...this.config, ...newConfig };
        this.logger.info('데이터 변경 브레이크포인트 설정 업데이트됨');
        this.emit('configUpdated', this.config);
    }

    /**
     * 브레이크포인트 활성화/비활성화
     */
    setActive(active: boolean): void {
        this.config.isActive = active;
        this.logger.info(`데이터 변경 브레이크포인트 ${active ? '활성화' : '비활성화'}됨`);
        this.emit('activeStateChanged', active);
    }

    /**
     * 히트 카운트 초기화
     */
    resetHitCount(): void {
        this.hitCount = 0;
        this.lastHitTime = undefined;
        this.logger.info('히트 카운트 초기화됨');
        this.emit('hitCountReset');
    }

    /**
     * 변경 히스토리 초기화
     */
    clearChangeHistory(): void {
        this.changeHistory = [];
        this.lastSnapshot = undefined;
        this.logger.info('변경 히스토리 초기화됨');
        this.emit('changeHistoryCleared');
    }

    /**
     * 현재 데이터 상태 반환
     */
    getCurrentDataState(): {
        lastSnapshot?: DataSnapshot;
        recentChanges: DataChangeEvent[];
        isWatching: boolean;
    } {
        const recentChanges = this.changeHistory.slice(-10); // 최근 10개 변경사항

        return {
            lastSnapshot: this.lastSnapshot,
            recentChanges,
            isWatching: this.config.isActive
        };
    }

    /**
     * 브레이크포인트 통계 반환
     */
    getStatistics(): {
        hitCount: number;
        lastHitTime?: Date;
        totalChanges: number;
        watchPath: string;
        changeType: string;
        isActive: boolean;
    } {
        return {
            hitCount: this.hitCount,
            lastHitTime: this.lastHitTime,
            totalChanges: this.changeHistory.length,
            watchPath: this.config.watchPath,
            changeType: this.config.changeType,
            isActive: this.config.isActive
        };
    }

    /**
     * 변경 히스토리 반환
     */
    getChangeHistory(limit?: number): DataChangeEvent[] {
        if (limit) {
            return this.changeHistory.slice(-limit);
        }
        return [...this.changeHistory];
    }

    /**
     * 현재 설정 반환
     */
    getConfig(): DataChangeBreakpointConfig {
        return { ...this.config };
    }

    /**
     * 브레이크포인트 제거
     */
    dispose(): void {
        if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = undefined;
        }

        this.setActive(false);
        this.removeAllListeners();
        this.changeHistory = [];
        this.lastSnapshot = undefined;
        this.logger.info('데이터 변경 브레이크포인트 제거됨');
    }
}