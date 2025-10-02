import { EventEmitter } from 'events';
import { Logger } from '../utils/SimpleLogger';

/**
 * 동적 재구성 설정 인터페이스
 */
export interface DynamicReconfigurationConfig {
    target: string;
    property: string;
    value: any;
    conditions?: Array<{
        field: string;
        operator: 'eq' | 'ne' | 'gt' | 'lt' | 'gte' | 'lte' | 'in' | 'regex';
        value: any;
    }>;
    schedule?: {
        type: 'interval' | 'cron' | 'event';
        value: string | number;
    };
    validation?: {
        type: string;
        required?: boolean;
        min?: number;
        max?: number;
        pattern?: string;
        enum?: any[];
    };
    rollback?: {
        enabled: boolean;
        timeout: number;
        healthCheck: string;
    };
}

/**
 * 재구성 히스토리 항목 인터페이스
 */
export interface ReconfigurationHistory {
    id: string;
    timestamp: number;
    target: string;
    property: string;
    oldValue: any;
    newValue: any;
    source: 'manual' | 'scheduled' | 'event' | 'rollback';
    success: boolean;
    error?: string;
    duration: number;
    rollbackId?: string;
}

/**
 * 재구성 결과 인터페이스
 */
export interface ReconfigurationResult {
    success: boolean;
    historyId: string;
    duration: number;
    oldValue?: any;
    newValue?: any;
    error?: string;
    warnings?: string[];
}

/**
 * 동적 재구성 관리자 클래스
 * 런타임에 시스템 설정을 동적으로 변경하고 관리합니다.
 */
export class DynamicReconfigurer extends EventEmitter {
    private readonly logger: Logger;
    private readonly configurations: Map<string, DynamicReconfigurationConfig>;
    private readonly history: ReconfigurationHistory[];
    private readonly scheduledTasks: Map<string, NodeJS.Timeout>;
    private readonly targets: Map<string, any>; // 재구성 대상 객체들
    private readonly validators: Map<string, Function>;
    private readonly rollbackQueue: ReconfigurationHistory[];
    private isEnabled: boolean;
    private readonly maxHistorySize: number;

    constructor(maxHistorySize: number = 1000) {
        super();
        this.logger = new Logger('DynamicReconfigurer');
        this.configurations = new Map();
        this.history = [];
        this.scheduledTasks = new Map();
        this.targets = new Map();
        this.validators = new Map();
        this.rollbackQueue = [];
        this.isEnabled = true;
        this.maxHistorySize = maxHistorySize;

        this.setupDefaultValidators();
        this.logger.info('DynamicReconfigurer 초기화 완료');
    }

    /**
     * 재구성 대상 등록
     */
    public registerTarget(name: string, target: any): void {
        this.targets.set(name, target);
        this.logger.debug(`재구성 대상 등록: ${name}`);
        this.emit('target_registered', { name, target });
    }

    /**
     * 재구성 대상 제거
     */
    public unregisterTarget(name: string): void {
        this.targets.delete(name);
        this.logger.debug(`재구성 대상 제거: ${name}`);
        this.emit('target_unregistered', { name });
    }

    /**
     * 동적 재구성 설정 추가
     */
    public addConfiguration(id: string, config: DynamicReconfigurationConfig): void {
        this.configurations.set(id, config);
        
        // 스케줄 설정이 있는 경우 스케줄링
        if (config.schedule) {
            this.scheduleReconfiguration(id, config);
        }

        this.logger.info(`동적 재구성 설정 추가: ${id}`);
        this.emit('configuration_added', { id, config });
    }

    /**
     * 동적 재구성 설정 제거
     */
    public removeConfiguration(id: string): void {
        this.configurations.delete(id);
        
        // 스케줄된 작업 취소
        const task = this.scheduledTasks.get(id);
        if (task) {
            clearTimeout(task);
            this.scheduledTasks.delete(id);
        }

        this.logger.info(`동적 재구성 설정 제거: ${id}`);
        this.emit('configuration_removed', { id });
    }

    /**
     * 즉시 재구성 실행
     */
    public async executeReconfiguration(id: string, force: boolean = false): Promise<ReconfigurationResult> {
        const startTime = Date.now();
        const historyId = this.generateHistoryId();

        try {
            if (!this.isEnabled && !force) {
                throw new Error('동적 재구성이 비활성화되어 있습니다');
            }

            const config = this.configurations.get(id);
            if (!config) {
                throw new Error(`재구성 설정을 찾을 수 없습니다: ${id}`);
            }

            // 조건 검사
            if (!this.checkConditions(config.conditions)) {
                throw new Error('재구성 조건이 만족되지 않습니다');
            }

            // 대상 객체 가져오기
            const target = this.targets.get(config.target);
            if (!target) {
                throw new Error(`재구성 대상을 찾을 수 없습니다: ${config.target}`);
            }

            // 현재 값 저장
            const oldValue = this.getPropertyValue(target, config.property);

            // 값 검증
            if (config.validation && !this.validateValue(config.value, config.validation)) {
                throw new Error('설정값이 유효하지 않습니다');
            }

            // 재구성 실행
            this.setPropertyValue(target, config.property, config.value);
            const duration = Date.now() - startTime;

            // 히스토리 기록
            const historyEntry: ReconfigurationHistory = {
                id: historyId,
                timestamp: startTime,
                target: config.target,
                property: config.property,
                oldValue,
                newValue: config.value,
                source: force ? 'manual' : 'scheduled',
                success: true,
                duration
            };

            this.addToHistory(historyEntry);

            // 롤백 설정이 있는 경우 롤백 준비
            if (config.rollback?.enabled) {
                this.prepareRollback(historyEntry, config.rollback);
            }

            this.logger.info(`재구성 실행 완료: ${config.target}.${config.property} = ${config.value}`);
            this.emit('reconfiguration_success', historyEntry);

            return {
                success: true,
                historyId,
                duration,
                oldValue,
                newValue: config.value
            };

        } catch (error) {
            const duration = Date.now() - startTime;
            const errorMessage = error instanceof Error ? error.message : String(error);

            // 실패 히스토리 기록
            const historyEntry: ReconfigurationHistory = {
                id: historyId,
                timestamp: startTime,
                target: this.configurations.get(id)?.target || 'unknown',
                property: this.configurations.get(id)?.property || 'unknown',
                oldValue: undefined,
                newValue: undefined,
                source: force ? 'manual' : 'scheduled',
                success: false,
                error: errorMessage,
                duration
            };

            this.addToHistory(historyEntry);

            this.logger.error(`재구성 실행 실패: ${id} - ${errorMessage}`);
            this.emit('reconfiguration_error', { id, error: errorMessage, historyEntry });

            return {
                success: false,
                historyId,
                duration,
                error: errorMessage
            };
        }
    }

    /**
     * 롤백 실행
     */
    public async rollback(historyId: string): Promise<ReconfigurationResult> {
        const startTime = Date.now();
        const rollbackHistoryId = this.generateHistoryId();

        try {
            const originalHistory = this.history.find(h => h.id === historyId);
            if (!originalHistory) {
                throw new Error(`롤백할 히스토리를 찾을 수 없습니다: ${historyId}`);
            }

            if (!originalHistory.success) {
                throw new Error('실패한 재구성은 롤백할 수 없습니다');
            }

            // 대상 객체 가져오기
            const target = this.targets.get(originalHistory.target);
            if (!target) {
                throw new Error(`롤백 대상을 찾을 수 없습니다: ${originalHistory.target}`);
            }

            // 원래 값으로 복원
            this.setPropertyValue(target, originalHistory.property, originalHistory.oldValue);
            const duration = Date.now() - startTime;

            // 롤백 히스토리 기록
            const rollbackHistory: ReconfigurationHistory = {
                id: rollbackHistoryId,
                timestamp: startTime,
                target: originalHistory.target,
                property: originalHistory.property,
                oldValue: originalHistory.newValue,
                newValue: originalHistory.oldValue,
                source: 'rollback',
                success: true,
                duration,
                rollbackId: historyId
            };

            this.addToHistory(rollbackHistory);

            this.logger.info(`롤백 실행 완료: ${originalHistory.target}.${originalHistory.property}`);
            this.emit('rollback_success', rollbackHistory);

            return {
                success: true,
                historyId: rollbackHistoryId,
                duration,
                oldValue: originalHistory.newValue,
                newValue: originalHistory.oldValue
            };

        } catch (error) {
            const duration = Date.now() - startTime;
            const errorMessage = error instanceof Error ? error.message : String(error);

            this.logger.error(`롤백 실행 실패: ${historyId} - ${errorMessage}`);
            this.emit('rollback_error', { historyId, error: errorMessage });

            return {
                success: false,
                historyId: rollbackHistoryId,
                duration,
                error: errorMessage
            };
        }
    }

    /**
     * 스케줄된 재구성 설정
     */
    private scheduleReconfiguration(id: string, config: DynamicReconfigurationConfig): void {
        if (!config.schedule) return;

        if (config.schedule.type === 'interval') {
            const interval = Number(config.schedule.value);
            const task = setInterval(async () => {
                await this.executeReconfiguration(id);
            }, interval);
            
            this.scheduledTasks.set(id, task);
        } else if (config.schedule.type === 'cron') {
            // cron 스케줄링은 실제 구현에서는 node-cron 등의 라이브러리 사용
            this.logger.warn(`Cron 스케줄링은 현재 구현되지 않았습니다: ${id}`);
        }
    }

    /**
     * 조건 검사
     */
    private checkConditions(conditions?: Array<any>): boolean {
        if (!conditions || conditions.length === 0) {
            return true;
        }

        return conditions.every(_condition => {
            // 실제 구현에서는 시스템 상태에서 필드 값을 가져와서 비교
            return true; // 간단한 구현을 위해 항상 true 반환
        });
    }

    /**
     * 값 검증
     */
    private validateValue(value: any, validation: any): boolean {
        const validator = this.validators.get(validation.type);
        if (validator) {
            return validator(value, validation);
        }

        // 기본 검증
        if (validation.required && (value === null || value === undefined)) {
            return false;
        }

        if (validation.enum && !validation.enum.includes(value)) {
            return false;
        }

        if (typeof value === 'number') {
            if (validation.min !== undefined && value < validation.min) {
                return false;
            }
            if (validation.max !== undefined && value > validation.max) {
                return false;
            }
        }

        if (typeof value === 'string' && validation.pattern) {
            const regex = new RegExp(validation.pattern);
            if (!regex.test(value)) {
                return false;
            }
        }

        return true;
    }

    /**
     * 객체 속성 값 가져오기
     */
    private getPropertyValue(target: any, property: string): any {
        const keys = property.split('.');
        let current = target;
        
        for (const key of keys) {
            if (current && typeof current === 'object' && key in current) {
                current = current[key];
            } else {
                return undefined;
            }
        }
        
        return current;
    }

    /**
     * 객체 속성 값 설정
     */
    private setPropertyValue(target: any, property: string, value: any): void {
        const keys = property.split('.');
        let current = target;
        
        for (let i = 0; i < keys.length - 1; i++) {
            const key = keys[i];
            if (key && (!current[key] || typeof current[key] !== 'object')) {
                current[key] = {};
            }
            current = current[key];
        }
        
        const lastKey = keys[keys.length - 1];
        if (lastKey) {
            current[lastKey] = value;
        }
    }

    /**
     * 롤백 준비
     */
    private prepareRollback(historyEntry: ReconfigurationHistory, rollbackConfig: any): void {
        if (rollbackConfig.timeout > 0) {
            setTimeout(async () => {
                if (rollbackConfig.healthCheck) {
                    // 헬스 체크 수행
                    const isHealthy = await this.performHealthCheck(rollbackConfig.healthCheck);
                    if (!isHealthy) {
                        await this.rollback(historyEntry.id);
                    }
                }
            }, rollbackConfig.timeout);
        }
    }

    /**
     * 헬스 체크 수행
     */
    private async performHealthCheck(_healthCheckConfig: string): Promise<boolean> {
        // 실제 구현에서는 헬스 체크 로직 수행
        return true; // 간단한 구현을 위해 항상 true 반환
    }

    /**
     * 히스토리에 항목 추가
     */
    private addToHistory(entry: ReconfigurationHistory): void {
        this.history.push(entry);
        
        // 히스토리 크기 제한
        if (this.history.length > this.maxHistorySize) {
            this.history.shift();
        }
    }

    /**
     * 기본 검증자 설정
     */
    private setupDefaultValidators(): void {
        this.validators.set('string', (value: any, validation: any) => {
            if (typeof value !== 'string') return false;
            if (validation.minLength && value.length < validation.minLength) return false;
            if (validation.maxLength && value.length > validation.maxLength) return false;
            return true;
        });

        this.validators.set('number', (value: any, validation: any) => {
            if (typeof value !== 'number') return false;
            if (validation.min !== undefined && value < validation.min) return false;
            if (validation.max !== undefined && value > validation.max) return false;
            return true;
        });

        this.validators.set('boolean', (value: any) => {
            return typeof value === 'boolean';
        });
    }

    /**
     * 히스토리 ID 생성
     */
    private generateHistoryId(): string {
        return `reconfig_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 활성화/비활성화
     */
    public setEnabled(enabled: boolean): void {
        this.isEnabled = enabled;
        this.logger.info(`동적 재구성 ${enabled ? '활성화' : '비활성화'}`);
        this.emit('enabled_changed', { enabled });
    }

    /**
     * 현재 상태 반환
     */
    public getStatus(): any {
        return {
            enabled: this.isEnabled,
            configurationsCount: this.configurations.size,
            targetsCount: this.targets.size,
            historyCount: this.history.length,
            scheduledTasksCount: this.scheduledTasks.size,
            rollbackQueueSize: this.rollbackQueue.length
        };
    }

    /**
     * 히스토리 조회
     */
    public getHistory(filter?: {
        target?: string;
        property?: string;
        success?: boolean;
        source?: string;
        limit?: number;
    }): ReconfigurationHistory[] {
        let filtered = this.history;

        if (filter) {
            if (filter.target) {
                filtered = filtered.filter(h => h.target === filter.target);
            }
            if (filter.property) {
                filtered = filtered.filter(h => h.property === filter.property);
            }
            if (filter.success !== undefined) {
                filtered = filtered.filter(h => h.success === filter.success);
            }
            if (filter.source) {
                filtered = filtered.filter(h => h.source === filter.source);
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
    public cleanup(): void {
        // 스케줄된 작업들 정리
        for (const [id, task] of this.scheduledTasks.entries()) {
            clearTimeout(task);
            this.scheduledTasks.delete(id);
        }

        this.configurations.clear();
        this.targets.clear();
        this.history.length = 0;
        this.rollbackQueue.length = 0;

        this.logger.info('DynamicReconfigurer 정리 완료');
        this.emit('cleanup');
    }
}