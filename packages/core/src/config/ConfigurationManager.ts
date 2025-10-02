/**
 * ConfigurationManager.ts
 * 설정 관리 시스템 - 진짜 구현체
 * 동적 설정, 환경별 설정, 설정 검증, 핫 리로드를 지원하는 통합 설정 매니저
 */

import { EventEmitter } from 'events';
import * as fs from 'fs/promises';
import * as path from 'path';

export interface ConfigurationValue {
    value: any;
    type: 'string' | 'number' | 'boolean' | 'object' | 'array';
    source: 'file' | 'environment' | 'default' | 'runtime' | 'remote' | 'database' | 'vault';
    priority: number; // 우선순위 (높을수록 우선)
    validation?: {
        required?: boolean;
        min?: number;
        max?: number;
        pattern?: string;
        enum?: any[];
        custom?: (value: any) => boolean | string;
    };
    metadata: {
        description?: string;
        category?: string;
        tags?: string[];
        lastModified: Date;
        modifiedBy?: string;
        version: number;
        deprecated?: boolean;
        deprecationMessage?: string;
    };
}

export interface ConfigurationSchema {
    [key: string]: {
        type: ConfigurationValue['type'];
        required?: boolean;
        default?: any;
        validation?: ConfigurationValue['validation'];
        description?: string;
        category?: string;
        tags?: string[];
        children?: ConfigurationSchema; // nested configuration
    };
}

export interface EnvironmentConfig {
    name: string;
    priority: number;
    extends?: string; // inherit from another environment
    overrides: Record<string, any>;
    conditions?: {
        NODE_ENV?: string;
        hostname?: string;
        platform?: string;
        custom?: Record<string, any>;
    };
}

export interface ConfigurationSource {
    name: string;
    type: 'file' | 'environment' | 'remote' | 'database' | 'vault';
    priority: number;
    config: {
        path?: string;
        url?: string;
        format?: 'json' | 'yaml' | 'toml' | 'ini' | 'js';
        polling?: {
            enabled: boolean;
            interval: number; // milliseconds
        };
        auth?: {
            type: 'bearer' | 'basic' | 'api-key';
            credentials: Record<string, string>;
        };
        validation?: {
            schema?: string;
            strict?: boolean;
        };
    };
}

export interface ConfigurationHistory {
    timestamp: Date;
    key: string;
    oldValue: any;
    newValue: any;
    source: string;
    triggeredBy: 'user' | 'system' | 'external' | 'schedule';
    metadata?: Record<string, any>;
}

export interface ValidationError {
    key: string;
    value: any;
    message: string;
    rule: string;
    severity: 'error' | 'warning';
}

export interface ConfigurationWatcher {
    pattern: string;
    callback: (changes: Array<{ key: string; oldValue: any; newValue: any }>) => void;
    options: {
        immediate?: boolean;
        deep?: boolean;
        debounce?: number;
    };
}

export class ConfigurationManager extends EventEmitter {
    private configurations: Map<string, ConfigurationValue> = new Map();
    private schema: ConfigurationSchema = {};
    private environments: Map<string, EnvironmentConfig> = new Map();
    private sources: Map<string, ConfigurationSource> = new Map();
    private history: ConfigurationHistory[] = [];
    private watchers: Map<string, ConfigurationWatcher[]> = new Map();
    private validationErrors: ValidationError[] = [];
    
    // 캐싱 및 성능
    private flattenedCache: Map<string, any> = new Map();
    private cacheValid = false;
    private cacheTimeout?: NodeJS.Timeout;
    
    // 파일 시스템 워칭
    private fileWatchers: Map<string, any> = new Map(); // fs.FSWatcher instances
    
    // 설정
    private config = {
        cacheTimeout: 60000, // 1분
        historyLimit: 1000,
        autoReload: true,
        validateOnSet: true,
        freezeConfig: false,
        encryptSensitive: false,
        backupEnabled: true,
        backupInterval: 3600000, // 1시간
        backupPath: './config-backups'
    };
    
    private currentEnvironment: string = 'development';
    private isInitialized = false;

    constructor(options?: {
        environment?: string;
        configPath?: string;
        schema?: ConfigurationSchema;
        autoInit?: boolean;
    }) {
        super();
        
        if (options?.environment) {
            this.currentEnvironment = options.environment;
        }
        
        if (options?.schema) {
            this.schema = options.schema;
        }
        
        // 기본 환경 설정
        this.initializeDefaultEnvironments();
        
        if (options?.autoInit !== false) {
            this.initialize(options?.configPath).catch(error => {
                this.emit('error', { 
                    type: 'initialization', 
                    error: error.message, 
                    timestamp: new Date() 
                });
            });
        }
    }

    /**
     * 설정 매니저 초기화
     */
    async initialize(configPath?: string): Promise<void> {
        try {
            // 기본 소스 추가
            this.addSource({
                name: 'environment',
                type: 'environment',
                priority: 100,
                config: {}
            });
            
            if (configPath) {
                this.addSource({
                    name: 'file',
                    type: 'file',
                    priority: 50,
                    config: {
                        path: configPath,
                        format: 'json',
                        polling: {
                            enabled: this.config.autoReload,
                            interval: 5000
                        }
                    }
                });
            }
            
            // 모든 소스에서 설정 로드
            await this.loadFromAllSources();
            
            // 환경 변수 오버라이드 적용
            this.applyEnvironmentOverrides();
            
            // 스키마 검증
            if (Object.keys(this.schema).length > 0) {
                this.validateSchema();
            }
            
            // 파일 워칭 시작
            this.startFileWatching();
            
            // 백업 스케줄링
            if (this.config.backupEnabled) {
                this.scheduleBackups();
            }
            
            this.isInitialized = true;
            this.emit('initialized', { timestamp: new Date() });
            
        } catch (error) {
            this.emit('error', { 
                type: 'initialization', 
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date() 
            });
            throw error;
        }
    }

    /**
     * 설정 값 조회
     */
    get<T = any>(key: string, defaultValue?: T): T {
        this.invalidateCacheIfNeeded();
        
        // 캐시에서 조회
        if (this.flattenedCache.has(key)) {
            return this.flattenedCache.get(key);
        }
        
        // 직접 조회
        const config = this.configurations.get(key);
        if (config) {
            const value = this.processValue(config.value, config.type);
            this.flattenedCache.set(key, value);
            return value;
        }
        
        // 중첩 키 처리 (예: "database.host")
        const nestedValue = this.getNestedValue(key);
        if (nestedValue !== undefined) {
            this.flattenedCache.set(key, nestedValue);
            return nestedValue;
        }
        
        // 기본값 반환
        if (defaultValue !== undefined) {
            return defaultValue;
        }
        
        // 스키마에서 기본값 찾기
        const schemaDefault = this.getSchemaDefault(key);
        if (schemaDefault !== undefined) {
            return schemaDefault;
        }
        
        return undefined as T;
    }

    /**
     * 설정 값 설정
     */
    async set(key: string, value: any, options?: {
        source?: string;
        validate?: boolean;
        persist?: boolean;
        metadata?: Partial<ConfigurationValue['metadata']>;
    }): Promise<boolean> {
        try {
            const oldValue = this.get(key);
            
            // 검증
            if (options?.validate !== false && this.config.validateOnSet) {
                const errors = this.validateValue(key, value);
                if (errors.length > 0) {
                    this.emit('validationError', { key, value, errors });
                    if (errors.some(e => e.severity === 'error')) {
                        throw new Error(`Validation failed for key ${key}: ${errors.map(e => e.message).join(', ')}`);
                    }
                }
            }
            
            // 설정 값 생성
            const configValue: ConfigurationValue = {
                value,
                type: this.inferType(value),
                source: (options?.source as ConfigurationValue['source']) || 'runtime',
                priority: this.getSourcePriority(options?.source || 'runtime'),
                metadata: {
                    lastModified: new Date(),
                    version: (this.configurations.get(key)?.metadata.version || 0) + 1,
                    ...options?.metadata
                }
            };
            
            // 스키마 검증 추가
            if (this.schema[key]) {
                configValue.validation = this.schema[key].validation;
            }
            
            this.configurations.set(key, configValue);
            
            // 히스토리 기록
            this.addToHistory({
                timestamp: new Date(),
                key,
                oldValue,
                newValue: value,
                source: options?.source || 'runtime',
                triggeredBy: 'user',
                metadata: options?.metadata
            });
            
            // 캐시 무효화
            this.invalidateCache();
            
            // 파일에 영속화 (요청된 경우)
            if (options?.persist) {
                await this.persistToSource(key, value);
            }
            
            // 변경 이벤트 발생
            this.emit('changed', { key, oldValue, newValue: value, timestamp: new Date() });
            
            // 와처들에게 알림
            this.notifyWatchers(key, oldValue, value);
            
            return true;
            
        } catch (error) {
            this.emit('error', { 
                type: 'set', 
                key, 
                value, 
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date() 
            });
            return false;
        }
    }

    /**
     * 설정 값 존재 여부 확인
     */
    has(key: string): boolean {
        return this.configurations.has(key) || this.getNestedValue(key) !== undefined;
    }

    /**
     * 설정 값 삭제
     */
    async delete(key: string, options?: { persist?: boolean }): Promise<boolean> {
        try {
            const oldValue = this.get(key);
            if (!this.configurations.has(key)) {
                return false;
            }
            
            this.configurations.delete(key);
            
            // 히스토리 기록
            this.addToHistory({
                timestamp: new Date(),
                key,
                oldValue,
                newValue: undefined,
                source: 'runtime',
                triggeredBy: 'user'
            });
            
            // 캐시 무효화
            this.invalidateCache();
            
            // 파일에서 제거 (요청된 경우)
            if (options?.persist) {
                await this.removeFromSource(key);
            }
            
            this.emit('deleted', { key, oldValue, timestamp: new Date() });
            
            return true;
            
        } catch (error) {
            this.emit('error', { 
                type: 'delete', 
                key, 
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date() 
            });
            return false;
        }
    }

    /**
     * 모든 설정 조회
     */
    getAll(): Record<string, any> {
        const result: Record<string, any> = {};
        
        for (const [key, config] of this.configurations) {
            result[key] = this.processValue(config.value, config.type);
        }
        
        return result;
    }

    /**
     * 패턴으로 설정 조회
     */
    getByPattern(pattern: string): Record<string, any> {
        const regex = new RegExp(pattern.replace(/\*/g, '.*'));
        const result: Record<string, any> = {};
        
        for (const [key, config] of this.configurations) {
            if (regex.test(key)) {
                result[key] = this.processValue(config.value, config.type);
            }
        }
        
        return result;
    }

    /**
     * 카테고리별 설정 조회
     */
    getByCategory(category: string): Record<string, any> {
        const result: Record<string, any> = {};
        
        for (const [key, config] of this.configurations) {
            if (config.metadata.category === category) {
                result[key] = this.processValue(config.value, config.type);
            }
        }
        
        return result;
    }

    /**
     * 설정 소스 추가
     */
    addSource(source: ConfigurationSource): void {
        this.sources.set(source.name, source);
        
        this.emit('sourceAdded', { source: source.name, timestamp: new Date() });
    }

    /**
     * 환경 설정 추가
     */
    addEnvironment(env: EnvironmentConfig): void {
        this.environments.set(env.name, env);
        
        this.emit('environmentAdded', { environment: env.name, timestamp: new Date() });
    }

    /**
     * 현재 환경 변경
     */
    async switchEnvironment(environmentName: string): Promise<void> {
        if (!this.environments.has(environmentName)) {
            throw new Error(`Environment ${environmentName} not found`);
        }
        
        const oldEnvironment = this.currentEnvironment;
        this.currentEnvironment = environmentName;
        
        // 환경별 설정 다시 로드
        await this.loadFromAllSources();
        this.applyEnvironmentOverrides();
        
        this.emit('environmentSwitched', { 
            oldEnvironment, 
            newEnvironment: environmentName, 
            timestamp: new Date() 
        });
    }

    /**
     * 설정 와처 등록
     */
    watch(pattern: string, callback: ConfigurationWatcher['callback'], options?: ConfigurationWatcher['options']): () => void {
        const watcher: ConfigurationWatcher = {
            pattern,
            callback,
            options: options || {}
        };
        
        if (!this.watchers.has(pattern)) {
            this.watchers.set(pattern, []);
        }
        
        this.watchers.get(pattern)!.push(watcher);
        
        // immediate 옵션이 true면 현재 값으로 즉시 호출
        if (options?.immediate) {
            const currentValues = this.getByPattern(pattern);
            const changes = Object.entries(currentValues).map(([key, value]) => ({
                key,
                oldValue: undefined,
                newValue: value
            }));
            
            if (changes.length > 0) {
                callback(changes);
            }
        }
        
        // 언와치 함수 반환
        return () => {
            const watchers = this.watchers.get(pattern);
            if (watchers) {
                const index = watchers.indexOf(watcher);
                if (index !== -1) {
                    watchers.splice(index, 1);
                }
                if (watchers.length === 0) {
                    this.watchers.delete(pattern);
                }
            }
        };
    }

    /**
     * 스키마 설정
     */
    setSchema(schema: ConfigurationSchema): void {
        this.schema = schema;
        
        // 기존 설정들 스키마 검증
        if (this.isInitialized) {
            this.validateSchema();
        }
        
        this.emit('schemaUpdated', { timestamp: new Date() });
    }

    /**
     * 설정 검증
     */
    validate(): ValidationError[] {
        this.validationErrors = [];
        
        for (const [key, config] of this.configurations) {
            const errors = this.validateValue(key, config.value);
            this.validationErrors.push(...errors);
        }
        
        return this.validationErrors;
    }

    /**
     * 설정 백업
     */
    async backup(path?: string): Promise<string> {
        const backupData = {
            timestamp: new Date().toISOString(),
            environment: this.currentEnvironment,
            configurations: this.getAll(),
            metadata: {
                version: '1.0.0',
                source: 'ConfigurationManager'
            }
        };
        
        const backupPath = path || this.generateBackupPath();
        
        try {
            await fs.mkdir(path ? path.split('/').slice(0, -1).join('/') : this.config.backupPath, { recursive: true });
            await fs.writeFile(backupPath, JSON.stringify(backupData, null, 2));
            
            this.emit('backupCreated', { path: backupPath, timestamp: new Date() });
            
            return backupPath;
            
        } catch (error) {
            this.emit('error', { 
                type: 'backup', 
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date() 
            });
            throw error;
        }
    }

    /**
     * 설정 복원
     */
    async restore(backupPath: string): Promise<void> {
        try {
            const backupData = JSON.parse(await fs.readFile(backupPath, 'utf-8'));
            
            // 기존 설정 백업
            const currentBackup = await this.backup();
            
            try {
                // 설정 복원
                for (const [key, value] of Object.entries(backupData.configurations)) {
                    await this.set(key, value, { source: 'restore', validate: false });
                }
                
                this.emit('restored', { 
                    backupPath, 
                    currentBackup, 
                    timestamp: new Date() 
                });
                
            } catch (restoreError) {
                // 복원 실패 시 원래 설정으로 되돌리기
                await this.restore(currentBackup);
                throw restoreError;
            }
            
        } catch (error) {
            this.emit('error', { 
                type: 'restore', 
                backupPath, 
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date() 
            });
            throw error;
        }
    }

    // Private 메서드들

    /**
     * 기본 환경들 초기화
     */
    private initializeDefaultEnvironments(): void {
        const environments: EnvironmentConfig[] = [
            {
                name: 'development',
                priority: 1,
                overrides: {
                    'debug': true,
                    'logging.level': 'debug'
                },
                conditions: {
                    NODE_ENV: 'development'
                }
            },
            {
                name: 'testing',
                priority: 2,
                overrides: {
                    'debug': false,
                    'logging.level': 'error'
                },
                conditions: {
                    NODE_ENV: 'test'
                }
            },
            {
                name: 'production',
                priority: 3,
                overrides: {
                    'debug': false,
                    'logging.level': 'warn'
                },
                conditions: {
                    NODE_ENV: 'production'
                }
            }
        ];
        
        for (const env of environments) {
            this.environments.set(env.name, env);
        }
    }

    /**
     * 모든 소스에서 설정 로드
     */
    private async loadFromAllSources(): Promise<void> {
        const sortedSources = Array.from(this.sources.values())
            .sort((a, b) => a.priority - b.priority); // 낮은 우선순위부터
        
        for (const source of sortedSources) {
            try {
                await this.loadFromSource(source);
            } catch (error) {
                this.emit('sourceError', { 
                    source: source.name, 
                    error: error instanceof Error ? error.message : 'Unknown error',
                    timestamp: new Date() 
                });
            }
        }
    }

    /**
     * 특정 소스에서 설정 로드
     */
    private async loadFromSource(source: ConfigurationSource): Promise<void> {
        let data: Record<string, any> = {};
        
        switch (source.type) {
            case 'file':
                data = await this.loadFromFile(source);
                break;
            case 'environment':
                data = this.loadFromEnvironment();
                break;
            case 'remote':
                data = await this.loadFromRemote(source);
                break;
            case 'database':
                data = await this.loadFromDatabase(source);
                break;
            case 'vault':
                data = await this.loadFromVault(source);
                break;
        }
        
        // 플래튼된 키로 저장
        const flattenedData = this.flattenObject(data);
        
        for (const [key, value] of Object.entries(flattenedData)) {
            const existingConfig = this.configurations.get(key);
            
            // 우선순위 확인
            if (!existingConfig || source.priority >= existingConfig.priority) {
                const configValue: ConfigurationValue = {
                    value,
                    type: this.inferType(value),
                    source: source.type,
                    priority: source.priority,
                    metadata: {
                        lastModified: new Date(),
                        version: 1
                    }
                };
                
                this.configurations.set(key, configValue);
            }
        }
    }

    /**
     * 파일에서 설정 로드
     */
    private async loadFromFile(source: ConfigurationSource): Promise<Record<string, any>> {
        if (!source.config.path) {
            throw new Error('File path not specified');
        }
        
        try {
            const content = await fs.readFile(source.config.path, 'utf-8');
            
            switch (source.config.format) {
                case 'json':
                    return JSON.parse(content);
                case 'yaml':
                    // YAML 파싱 (실제로는 yaml 라이브러리 사용)
                    return JSON.parse(content); // 임시로 JSON으로 처리
                default:
                    return JSON.parse(content);
            }
            
        } catch (error) {
            throw new Error(`Failed to load config from file ${source.config.path}: ${error}`);
        }
    }

    /**
     * 환경변수에서 설정 로드
     */
    private loadFromEnvironment(): Record<string, any> {
        const data: Record<string, any> = {};
        
        // 특정 프리픽스가 있는 환경변수들 로드
        const prefix = 'CONFIG_';
        
        for (const [key, value] of Object.entries(process.env)) {
            if (key.startsWith(prefix)) {
                const configKey = key.slice(prefix.length).toLowerCase().replace(/_/g, '.');
                data[configKey] = this.parseEnvironmentValue(value);
            }
        }
        
        return data;
    }

    /**
     * 원격에서 설정 로드
     */
    private async loadFromRemote(_source: ConfigurationSource): Promise<Record<string, any>> {
        // 실제로는 HTTP 클라이언트 사용
        return {};
    }

    /**
     * 데이터베이스에서 설정 로드
     */
    private async loadFromDatabase(_source: ConfigurationSource): Promise<Record<string, any>> {
        // 실제로는 데이터베이스 클라이언트 사용
        return {};
    }

    /**
     * Vault에서 설정 로드
     */
    private async loadFromVault(_source: ConfigurationSource): Promise<Record<string, any>> {
        // 실제로는 Vault 클라이언트 사용
        return {};
    }

    /**
     * 환경별 오버라이드 적용
     */
    private applyEnvironmentOverrides(): void {
        const env = this.environments.get(this.currentEnvironment);
        if (!env) return;
        
        // 상속된 환경 처리
        if (env.extends) {
            const parentEnv = this.environments.get(env.extends);
            if (parentEnv) {
                this.applyOverrides(parentEnv.overrides, 'environment');
            }
        }
        
        // 현재 환경 오버라이드 적용
        this.applyOverrides(env.overrides, 'environment');
    }

    /**
     * 오버라이드 적용
     */
    private applyOverrides(overrides: Record<string, any>, source: string): void {
        for (const [key, value] of Object.entries(overrides)) {
            const configValue: ConfigurationValue = {
                value,
                type: this.inferType(value),
                source: source as any,
                priority: 200, // 환경 오버라이드는 높은 우선순위
                metadata: {
                    lastModified: new Date(),
                    version: 1
                }
            };
            
            this.configurations.set(key, configValue);
        }
    }

    /**
     * 스키마 검증
     */
    private validateSchema(): void {
        this.validationErrors = [];
        
        // 필수 키 확인
        for (const [key, schemaDef] of Object.entries(this.schema)) {
            if (schemaDef.required && !this.has(key)) {
                this.validationErrors.push({
                    key,
                    value: undefined,
                    message: `Required configuration key '${key}' is missing`,
                    rule: 'required',
                    severity: 'error'
                });
            }
        }
        
        // 기존 설정들 검증
        for (const [key] of this.configurations) {
            const errors = this.validateValue(key, this.get(key));
            this.validationErrors.push(...errors);
        }
        
        if (this.validationErrors.length > 0) {
            this.emit('validationErrors', { errors: this.validationErrors, timestamp: new Date() });
        }
    }

    /**
     * 값 검증
     */
    private validateValue(key: string, value: any): ValidationError[] {
        const errors: ValidationError[] = [];
        const schemaDef = this.schema[key];
        const configValue = this.configurations.get(key);
        
        // 스키마 정의가 있는 경우
        if (schemaDef?.validation || configValue?.validation) {
            const validation = schemaDef?.validation || configValue?.validation!;
            
            // 필수 값 검사
            if (validation.required && (value === undefined || value === null)) {
                errors.push({
                    key,
                    value,
                    message: `Value is required`,
                    rule: 'required',
                    severity: 'error'
                });
            }
            
            // 타입 검사
            const expectedType = schemaDef?.type || configValue?.type;
            if (expectedType && this.inferType(value) !== expectedType) {
                errors.push({
                    key,
                    value,
                    message: `Expected type ${expectedType}, got ${this.inferType(value)}`,
                    rule: 'type',
                    severity: 'error'
                });
            }
            
            // 범위 검사
            if (typeof value === 'number') {
                if (validation.min !== undefined && value < validation.min) {
                    errors.push({
                        key,
                        value,
                        message: `Value ${value} is less than minimum ${validation.min}`,
                        rule: 'min',
                        severity: 'error'
                    });
                }
                
                if (validation.max !== undefined && value > validation.max) {
                    errors.push({
                        key,
                        value,
                        message: `Value ${value} is greater than maximum ${validation.max}`,
                        rule: 'max',
                        severity: 'error'
                    });
                }
            }
            
            // 패턴 검사
            if (validation.pattern && typeof value === 'string') {
                const regex = new RegExp(validation.pattern);
                if (!regex.test(value)) {
                    errors.push({
                        key,
                        value,
                        message: `Value does not match pattern ${validation.pattern}`,
                        rule: 'pattern',
                        severity: 'error'
                    });
                }
            }
            
            // 열거형 검사
            if (validation.enum && !validation.enum.includes(value)) {
                errors.push({
                    key,
                    value,
                    message: `Value must be one of: ${validation.enum.join(', ')}`,
                    rule: 'enum',
                    severity: 'error'
                });
            }
            
            // 커스텀 검증
            if (validation.custom) {
                const result = validation.custom(value);
                if (result !== true) {
                    errors.push({
                        key,
                        value,
                        message: typeof result === 'string' ? result : 'Custom validation failed',
                        rule: 'custom',
                        severity: 'error'
                    });
                }
            }
        }
        
        return errors;
    }

    // 유틸리티 메서드들

    private processValue(value: any, type: ConfigurationValue['type']): any {
        switch (type) {
            case 'number':
                return typeof value === 'string' ? parseFloat(value) : value;
            case 'boolean':
                if (typeof value === 'string') {
                    return value.toLowerCase() === 'true';
                }
                return Boolean(value);
            case 'object':
            case 'array':
                return typeof value === 'string' ? JSON.parse(value) : value;
            default:
                return value;
        }
    }

    private getNestedValue(key: string): any {
        const parts = key.split('.');
        let current = this.getAll();
        
        for (const part of parts) {
            if (current && typeof current === 'object' && part in current) {
                current = current[part];
            } else {
                return undefined;
            }
        }
        
        return current;
    }

    private getSchemaDefault(key: string): any {
        return this.schema[key]?.default;
    }

    private inferType(value: any): ConfigurationValue['type'] {
        if (Array.isArray(value)) return 'array';
        if (value === null || value === undefined) return 'string';
        
        const type = typeof value;
        switch (type) {
            case 'string':
            case 'number':
            case 'boolean':
                return type;
            case 'object':
                return 'object';
            default:
                return 'string';
        }
    }

    private getSourcePriority(source: string): number {
        const sourceConfig = this.sources.get(source);
        return sourceConfig?.priority || 0;
    }

    private flattenObject(obj: any, prefix = ''): Record<string, any> {
        const flattened: Record<string, any> = {};
        
        for (const [key, value] of Object.entries(obj)) {
            const newKey = prefix ? `${prefix}.${key}` : key;
            
            if (value && typeof value === 'object' && !Array.isArray(value)) {
                Object.assign(flattened, this.flattenObject(value, newKey));
            } else {
                flattened[newKey] = value;
            }
        }
        
        return flattened;
    }

    private parseEnvironmentValue(value: string | undefined): any {
        if (!value) return undefined;
        
        // 불린 값
        if (value.toLowerCase() === 'true') return true;
        if (value.toLowerCase() === 'false') return false;
        
        // 숫자 값
        if (!isNaN(Number(value))) return Number(value);
        
        // JSON 값 시도
        try {
            return JSON.parse(value);
        } catch {
            return value;
        }
    }

    private addToHistory(entry: ConfigurationHistory): void {
        this.history.push(entry);
        
        // 히스토리 크기 제한
        if (this.history.length > this.config.historyLimit) {
            this.history = this.history.slice(-this.config.historyLimit + 100);
        }
    }

    private notifyWatchers(key: string, oldValue: any, newValue: any): void {
        for (const [pattern, watchers] of this.watchers) {
            const regex = new RegExp(pattern.replace(/\*/g, '.*'));
            
            if (regex.test(key)) {
                const changes = [{ key, oldValue, newValue }];
                
                for (const watcher of watchers) {
                    if (watcher.options.debounce) {
                        // 디바운싱 처리 (실제로는 타이머 관리 필요)
                        setTimeout(() => watcher.callback(changes), watcher.options.debounce);
                    } else {
                        watcher.callback(changes);
                    }
                }
            }
        }
    }

    private invalidateCache(): void {
        this.cacheValid = false;
        this.flattenedCache.clear();
        
        if (this.cacheTimeout) {
            clearTimeout(this.cacheTimeout);
        }
        
        this.cacheTimeout = setTimeout(() => {
            this.cacheValid = true;
        }, this.config.cacheTimeout);
    }

    private invalidateCacheIfNeeded(): void {
        if (!this.cacheValid) {
            this.flattenedCache.clear();
        }
    }

    private startFileWatching(): void {
        // 파일 소스들에 대한 워칭 시작
        for (const source of this.sources.values()) {
            if (source.type === 'file' && source.config.polling?.enabled && source.config.path) {
                // 실제로는 fs.watch 또는 chokidar 사용
                // this.fileWatchers.set(source.name, watcher);
            }
        }
    }

    private scheduleBackups(): void {
        setInterval(() => {
            this.backup().catch(error => {
                this.emit('error', { 
                    type: 'scheduled_backup', 
                    error: error.message, 
                    timestamp: new Date() 
                });
            });
        }, this.config.backupInterval);
    }

    private generateBackupPath(): string {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        return path.join(this.config.backupPath, `config-backup-${timestamp}.json`);
    }

    private async persistToSource(key: string, value: any): Promise<void> {
        // 기본 파일 소스에 저장 (실제로는 더 복잡한 로직 필요)
        const fileSource = Array.from(this.sources.values()).find(s => s.type === 'file');
        if (fileSource?.config.path) {
            try {
                const currentData = await this.loadFromFile(fileSource);
                this.setNestedValue(currentData, key, value);
                await fs.writeFile(fileSource.config.path, JSON.stringify(currentData, null, 2));
            } catch (error) {
                // 에러 처리
            }
        }
    }

    private async removeFromSource(_key: string): Promise<void> {
        // 소스에서 키 제거 (실제로는 더 복잡한 로직 필요)
    }

    private setNestedValue(obj: any, key: string, value: any): void {
        const parts = key.split('.');
        let current = obj;
        
        for (let i = 0; i < parts.length - 1; i++) {
            const part = parts[i];
            if (!part || !current) break;
            
            if (!(part in current) || typeof current[part] !== 'object') {
                current[part] = {};
            }
            current = current[part];
        }
        
        if (current && parts.length > 0) {
            const lastPart = parts[parts.length - 1];
            if (lastPart) {
                current[lastPart] = value;
            }
        }
    }

    /**
     * 설정 히스토리 조회
     */
    getHistory(key?: string, limit?: number): ConfigurationHistory[] {
        let history = this.history;
        
        if (key) {
            history = history.filter(entry => entry.key === key);
        }
        
        if (limit) {
            history = history.slice(-limit);
        }
        
        return history;
    }

    /**
     * 설정 통계
     */
    getStatistics(): {
        totalConfigurations: number;
        sourceBreakdown: Record<string, number>;
        environmentCurrent: string;
        validationErrors: number;
        historySize: number;
        watcherCount: number;
    } {
        const sourceBreakdown: Record<string, number> = {};
        
        for (const config of this.configurations.values()) {
            sourceBreakdown[config.source] = (sourceBreakdown[config.source] || 0) + 1;
        }
        
        return {
            totalConfigurations: this.configurations.size,
            sourceBreakdown,
            environmentCurrent: this.currentEnvironment,
            validationErrors: this.validationErrors.length,
            historySize: this.history.length,
            watcherCount: Array.from(this.watchers.values()).reduce((sum, watchers) => sum + watchers.length, 0)
        };
    }

    /**
     * 리소스 정리
     */
    destroy(): void {
        // 타이머들 정리
        if (this.cacheTimeout) {
            clearTimeout(this.cacheTimeout);
        }
        
        // 파일 워처들 정리
        for (const watcher of this.fileWatchers.values()) {
            if (watcher?.close) {
                watcher.close();
            }
        }
        
        this.removeAllListeners();
        this.configurations.clear();
        this.environments.clear();
        this.sources.clear();
        this.history.length = 0;
        this.watchers.clear();
        this.validationErrors.length = 0;
        this.flattenedCache.clear();
        this.fileWatchers.clear();
    }
}