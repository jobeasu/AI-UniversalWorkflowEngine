/**
 * Configuration.ts
 * 동적 구성 관리 시스템
 * 설정 값 관리, 환경별 구성, 실시간 설정 변경, 구성 검증 및 스키마 관리
 */

export type ConfigurationScope = 'global' | 'environment' | 'application' | 'service' | 'user';
export type ConfigurationType = 'string' | 'number' | 'boolean' | 'object' | 'array' | 'secret';
export type ChangeSource = 'api' | 'ui' | 'file' | 'environment' | 'default' | 'override';

export interface ConfigurationValue {
    /** 값 정보 */
    key: string;
    value: any;
    type: ConfigurationType;
    scope: ConfigurationScope;
    
    /** 스키마 및 검증 */
    schema?: {
        /** 기본 제약 */
        required: boolean;
        nullable: boolean;
        default?: any;
        
        /** 타입별 제약 */
        string?: {
            minLength?: number;
            maxLength?: number;
            pattern?: string; // regex
            enum?: string[];
        };
        
        number?: {
            min?: number;
            max?: number;
            integer?: boolean;
        };
        
        array?: {
            minItems?: number;
            maxItems?: number;
            uniqueItems?: boolean;
            itemType?: ConfigurationType;
            itemSchema?: any;
        };
        
        object?: {
            properties?: { [key: string]: any };
            required?: string[];
            additionalProperties?: boolean;
        };
    };
    
    /** 접근 제어 */
    access: {
        read: string[]; // roles or users
        write: string[];
        admin: string[];
    };
    
    /** 설정 속성 */
    properties: {
        encrypted: boolean;
        sensitive: boolean; // 로그에 기록하지 않음
        cacheable: boolean;
        hotReloadable: boolean; // 런타임 변경 가능
        description?: string;
        category?: string;
        tags?: string[];
    };
    
    /** 변경 이력 */
    history: Array<{
        timestamp: number;
        previousValue: any;
        newValue: any;
        source: ChangeSource;
        changedBy: string;
        reason?: string;
    }>;
    
    /** 메타데이터 */
    version: number;
    environment?: string;
    namespace?: string;
    createdBy: string;
    createdAt: number;
    updatedAt: number;
    expiresAt?: number; // 임시 오버라이드용
}

export interface ConfigurationTemplate {
    /** 템플릿 정보 */
    id: string;
    name: string;
    description?: string;
    category: string;
    
    /** 설정 정의 */
    configurations: Array<{
        key: string;
        defaultValue: any;
        type: ConfigurationType;
        schema: ConfigurationValue['schema'];
        properties: Partial<ConfigurationValue['properties']>;
        access: ConfigurationValue['access'];
    }>;
    
    /** 템플릿 매개변수 */
    parameters: Array<{
        name: string;
        type: ConfigurationType;
        description: string;
        required: boolean;
        defaultValue?: any;
    }>;
    
    /** 검증 규칙 */
    validation: Array<{
        name: string;
        expression: string; // JavaScript expression
        message: string;
    }>;
    
    /** 메타데이터 */
    version: string;
    isPublic: boolean;
    createdBy: string;
    createdAt: number;
    updatedAt: number;
}

export interface ConfigurationProfile {
    /** 프로필 정보 */
    id: string;
    name: string;
    description?: string;
    environment: string;
    
    /** 프로필 설정 */
    configurations: { [key: string]: any };
    
    /** 상속 설정 */
    inheritance: {
        enabled: boolean;
        parent?: string; // 부모 프로필 ID
        overrides: string[]; // 오버라이드되는 키들
    };
    
    /** 활성화 조건 */
    conditions: Array<{
        type: 'environment' | 'time' | 'feature_flag' | 'user_group' | 'custom';
        config: any;
    }>;
    
    /** 우선순위 */
    priority: number; // 낮을수록 높은 우선순위
    
    /** 상태 */
    enabled: boolean;
    version: number;
    
    /** 메타데이터 */
    createdBy: string;
    createdAt: number;
    updatedAt: number;
}

export interface ConfigurationWatch {
    /** 감시 설정 */
    id: string;
    keys: string[]; // 감시할 키들 (wildcard 지원)
    callback: (changes: ConfigurationChange[]) => void;
    
    /** 필터 */
    filters: {
        scopes?: ConfigurationScope[];
        environments?: string[];
        sources?: ChangeSource[];
        minPriority?: 'low' | 'normal' | 'high' | 'critical';
    };
    
    /** 옵션 */
    options: {
        immediate: boolean; // 등록 즉시 현재 값 전달
        debounce: number; // 변경 사항 지연 시간 (ms)
        batch: boolean; // 변경 사항 배치 처리
    };
    
    /** 상태 */
    active: boolean;
    lastTriggered?: number;
    
    /** 메타데이터 */
    createdAt: number;
}

export interface ConfigurationChange {
    /** 변경 정보 */
    key: string;
    previousValue: any;
    newValue: any;
    type: ConfigurationType;
    scope: ConfigurationScope;
    
    /** 변경 컨텍스트 */
    source: ChangeSource;
    changedBy: string;
    reason?: string;
    timestamp: number;
    
    /** 영향 범위 */
    environment?: string;
    namespace?: string;
    affectedServices?: string[];
    
    /** 우선순위 */
    priority: 'low' | 'normal' | 'high' | 'critical';
}

export interface ConfigurationManager {
    /** 값 관리 */
    get<T = any>(key: string, scope?: ConfigurationScope, environment?: string): Promise<T>;
    set(key: string, value: any, options?: Partial<ConfigurationValue>): Promise<boolean>;
    delete(key: string, scope?: ConfigurationScope, environment?: string): Promise<boolean>;
    
    /** 배치 관리 */
    getMultiple(keys: string[], scope?: ConfigurationScope, environment?: string): Promise<{ [key: string]: any }>;
    setMultiple(values: { [key: string]: any }, options?: Partial<ConfigurationValue>): Promise<boolean>;
    
    /** 템플릿 관리 */
    createTemplate(template: Omit<ConfigurationTemplate, 'id' | 'createdAt' | 'updatedAt'>): Promise<string>;
    applyTemplate(templateId: string, parameters: { [key: string]: any }, targetEnvironment: string): Promise<boolean>;
    
    /** 프로필 관리 */
    createProfile(profile: Omit<ConfigurationProfile, 'id' | 'version' | 'createdAt' | 'updatedAt'>): Promise<string>;
    activateProfile(profileId: string): Promise<boolean>;
    deactivateProfile(profileId: string): Promise<boolean>;
    
    /** 감시 */
    watch(keys: string[], callback: ConfigurationWatch['callback'], options?: Partial<ConfigurationWatch>): string;
    unwatch(watchId: string): boolean;
    
    /** 검증 */
    validate(key: string, value: any): Promise<{ valid: boolean; errors: string[] }>;
    validateAll(): Promise<{ valid: boolean; errors: Array<{ key: string; errors: string[] }> }>;
}

export class ConfigurationSystem implements ConfigurationManager {
    private configurations = new Map<string, ConfigurationValue>();
    private templates = new Map<string, ConfigurationTemplate>();
    private profiles = new Map<string, ConfigurationProfile>();
    private watches = new Map<string, ConfigurationWatch>();
    
    private cache = new Map<string, { value: any; timestamp: number; ttl: number }>();
    private encryptionService: EncryptionService;
    
    private watchers: { [key: string]: ConfigurationWatch } = {};
    private debounceTimers = new Map<string, NodeJS.Timeout>();
    
    private eventListeners: { [event: string]: Function[] } = {};

    constructor(
        private config: {
            cacheEnabled: boolean;
            cacheTtl: number; // seconds
            encryptionEnabled: boolean;
            encryptionKey: string;
            auditEnabled: boolean;
            validateOnSet: boolean;
            hotReloadEnabled: boolean;
            maxHistorySize: number;
            logLevel: 'debug' | 'info' | 'warn' | 'error';
        }
    ) {
        this.encryptionService = new EncryptionService(config.encryptionKey);
    }

    /**
     * 값 관리
     */
    async get<T = any>(key: string, scope: ConfigurationScope = 'global', environment?: string): Promise<T> {
        // 캐시 확인
        if (this.config.cacheEnabled) {
            const cacheKey = this.buildCacheKey(key, scope, environment);
            const cached = this.cache.get(cacheKey);
            
            if (cached && Date.now() - cached.timestamp < cached.ttl * 1000) {
                this.log('debug', `캐시에서 설정 반환: ${key}`);
                return cached.value as T;
            }
        }
        
        // 활성 프로필에서 우선 확인
        const profileValue = await this.getFromActiveProfiles(key, scope, environment);
        if (profileValue !== undefined) {
            this.cacheValue(key, profileValue, scope, environment);
            return profileValue as T;
        }
        
        // 직접 설정에서 확인
        const configKey = this.buildConfigKey(key, scope, environment);
        const config = this.configurations.get(configKey);
        
        if (!config) {
            // 기본값 반환
            return this.getDefaultValue(key, scope) as T;
        }
        
        // 접근 권한 확인
        if (!this.hasReadAccess(config, this.getCurrentUser())) {
            throw new Error(`설정 읽기 권한 없음: ${key}`);
        }
        
        let value = config.value;
        
        // 암호화된 값 복호화
        if (config.properties.encrypted && this.config.encryptionEnabled) {
            try {
                value = await this.encryptionService.decrypt(value);
            } catch (error) {
                this.log('error', `설정 복호화 실패: ${key} - ${(error as Error).message}`);
                throw new Error('설정 값을 읽을 수 없습니다');
            }
        }
        
        // 타입 변환
        value = this.convertValue(value, config.type);
        
        // 캐시 저장
        if (config.properties.cacheable) {
            this.cacheValue(key, value, scope, environment);
        }
        
        this.log('debug', `설정 반환: ${key} = ${config.properties.sensitive ? '[SENSITIVE]' : value}`);
        
        return value as T;
    }

    async set(key: string, value: any, options: Partial<ConfigurationValue> = {}): Promise<boolean> {
        const scope = options.scope || 'global';
        const environment = options.environment;
        
        // 기존 설정 확인
        const configKey = this.buildConfigKey(key, scope, environment);
        const existingConfig = this.configurations.get(configKey);
        
        // 접근 권한 확인
        if (existingConfig && !this.hasWriteAccess(existingConfig, this.getCurrentUser())) {
            throw new Error(`설정 쓰기 권한 없음: ${key}`);
        }
        
        // 값 검증
        if (this.config.validateOnSet) {
            const validation = await this.validate(key, value);
            if (!validation.valid) {
                throw new Error(`설정 검증 실패: ${key} - ${validation.errors.join(', ')}`);
            }
        }
        
        const now = Date.now();
        const currentUser = this.getCurrentUser();
        
        // 값 암호화 (필요한 경우)
        let processedValue = value;
        if (options.properties?.encrypted && this.config.encryptionEnabled) {
            processedValue = await this.encryptionService.encrypt(value);
        }
        
        // 새 설정 생성 또는 업데이트
        const newConfig: ConfigurationValue = {
            key,
            value: processedValue,
            type: options.type || this.inferType(value),
            scope,
            schema: options.schema || existingConfig?.schema,
            access: options.access || existingConfig?.access || {
                read: ['*'],
                write: ['admin'],
                admin: ['admin']
            },
            properties: {
                encrypted: false,
                sensitive: false,
                cacheable: true,
                hotReloadable: true,
                ...existingConfig?.properties,
                ...options.properties
            },
            history: existingConfig?.history || [],
            version: (existingConfig?.version || 0) + 1,
            environment,
            namespace: options.namespace,
            createdBy: existingConfig?.createdBy || currentUser,
            createdAt: existingConfig?.createdAt || now,
            updatedAt: now,
            expiresAt: options.expiresAt
        };
        
        // 이력 추가
        if (existingConfig) {
            newConfig.history.push({
                timestamp: now,
                previousValue: existingConfig.value,
                newValue: value,
                source: 'api',
                changedBy: currentUser,
                reason: options.properties?.description
            });
            
            // 이력 크기 제한
            if (newConfig.history.length > this.config.maxHistorySize) {
                newConfig.history.splice(0, newConfig.history.length - this.config.maxHistorySize);
            }
        }
        
        // 설정 저장
        this.configurations.set(configKey, newConfig);
        
        // 캐시 무효화
        this.invalidateCache(key, scope, environment);
        
        // 변경 이벤트 발생
        const change: ConfigurationChange = {
            key,
            previousValue: existingConfig?.value,
            newValue: value,
            type: newConfig.type,
            scope,
            source: 'api',
            changedBy: currentUser,
            timestamp: now,
            environment,
            namespace: options.namespace,
            priority: 'normal'
        };
        
        this.notifyWatchers(change);
        this.emit('configuration_changed', change);
        
        this.log('info', `설정 업데이트: ${key} = ${newConfig.properties.sensitive ? '[SENSITIVE]' : value}`);
        
        return true;
    }

    async delete(key: string, scope: ConfigurationScope = 'global', environment?: string): Promise<boolean> {
        const configKey = this.buildConfigKey(key, scope, environment);
        const config = this.configurations.get(configKey);
        
        if (!config) {
            return false;
        }
        
        // 접근 권한 확인
        if (!this.hasWriteAccess(config, this.getCurrentUser())) {
            throw new Error(`설정 삭제 권한 없음: ${key}`);
        }
        
        this.configurations.delete(configKey);
        
        // 캐시 무효화
        this.invalidateCache(key, scope, environment);
        
        // 변경 이벤트 발생
        const change: ConfigurationChange = {
            key,
            previousValue: config.value,
            newValue: undefined,
            type: config.type,
            scope,
            source: 'api',
            changedBy: this.getCurrentUser(),
            timestamp: Date.now(),
            environment,
            priority: 'normal'
        };
        
        this.notifyWatchers(change);
        this.emit('configuration_deleted', change);
        
        this.log('info', `설정 삭제: ${key}`);
        
        return true;
    }

    /**
     * 배치 관리
     */
    async getMultiple(keys: string[], scope: ConfigurationScope = 'global', environment?: string): Promise<{ [key: string]: any }> {
        const result: { [key: string]: any } = {};
        
        await Promise.all(keys.map(async key => {
            try {
                result[key] = await this.get(key, scope, environment);
            } catch (error) {
                this.log('warn', `설정 읽기 실패: ${key} - ${(error as Error).message}`);
            }
        }));
        
        return result;
    }

    async setMultiple(values: { [key: string]: any }, options: Partial<ConfigurationValue> = {}): Promise<boolean> {
        try {
            await Promise.all(Object.entries(values).map(async ([key, value]) => {
                await this.set(key, value, options);
            }));
            
            return true;
        } catch (error) {
            this.log('error', `배치 설정 실패: ${(error as Error).message}`);
            return false;
        }
    }

    /**
     * 템플릿 관리
     */
    async createTemplate(template: Omit<ConfigurationTemplate, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
        const templateId = this.generateId('tpl');
        
        const configTemplate: ConfigurationTemplate = {
            id: templateId,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ...template
        };
        
        this.templates.set(templateId, configTemplate);
        
        this.emit('template_created', { templateId, template: configTemplate });
        
        this.log('info', `설정 템플릿 생성: ${template.name} (${templateId})`);
        
        return templateId;
    }

    async applyTemplate(templateId: string, parameters: { [key: string]: any }, targetEnvironment: string): Promise<boolean> {
        const template = this.templates.get(templateId);
        if (!template) {
            throw new Error(`템플릿을 찾을 수 없습니다: ${templateId}`);
        }
        
        // 매개변수 검증
        await this.validateTemplateParameters(template, parameters);
        
        try {
            // 템플릿의 모든 설정 적용
            for (const config of template.configurations) {
                let value = config.defaultValue;
                
                // 매개변수 치환
                if (typeof value === 'string') {
                    for (const [paramKey, paramValue] of Object.entries(parameters)) {
                        value = value.replace(new RegExp(`{{${paramKey}}}`, 'g'), paramValue);
                    }
                }
                
                await this.set(config.key, value, {
                    type: config.type,
                    schema: config.schema,
                    properties: config.properties,
                    access: config.access,
                    environment: targetEnvironment
                });
            }
            
            // 검증 규칙 실행
            for (const validation of template.validation) {
                const isValid = this.evaluateExpression(validation.expression, parameters);
                if (!isValid) {
                    throw new Error(`템플릿 검증 실패: ${validation.message}`);
                }
            }
            
            this.emit('template_applied', { templateId, parameters, targetEnvironment });
            
            this.log('info', `템플릿 적용 완료: ${template.name} -> ${targetEnvironment}`);
            
            return true;
        } catch (error) {
            this.log('error', `템플릿 적용 실패: ${templateId} - ${(error as Error).message}`);
            return false;
        }
    }

    /**
     * 프로필 관리
     */
    async createProfile(profile: Omit<ConfigurationProfile, 'id' | 'version' | 'createdAt' | 'updatedAt'>): Promise<string> {
        const profileId = this.generateId('profile');
        
        const configProfile: ConfigurationProfile = {
            id: profileId,
            version: 1,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ...profile
        };
        
        this.profiles.set(profileId, configProfile);
        
        this.emit('profile_created', { profileId, profile: configProfile });
        
        this.log('info', `설정 프로필 생성: ${profile.name} (${profileId})`);
        
        return profileId;
    }

    async activateProfile(profileId: string): Promise<boolean> {
        const profile = this.profiles.get(profileId);
        if (!profile) {
            return false;
        }
        
        profile.enabled = true;
        profile.updatedAt = Date.now();
        
        // 프로필 설정들을 활성 설정으로 적용
        for (const [key, value] of Object.entries(profile.configurations)) {
            await this.set(key, value, {
                scope: 'environment',
                environment: profile.environment,
                properties: {
                    description: `프로필 '${profile.name}'에서 적용됨`
                }
            });
        }
        
        this.emit('profile_activated', { profileId, profile });
        
        this.log('info', `프로필 활성화: ${profile.name}`);
        
        return true;
    }

    async deactivateProfile(profileId: string): Promise<boolean> {
        const profile = this.profiles.get(profileId);
        if (!profile) {
            return false;
        }
        
        profile.enabled = false;
        profile.updatedAt = Date.now();
        
        this.emit('profile_deactivated', { profileId, profile });
        
        this.log('info', `프로필 비활성화: ${profile.name}`);
        
        return true;
    }

    /**
     * 감시
     */
    watch(keys: string[], callback: ConfigurationWatch['callback'], options: Partial<ConfigurationWatch> = {}): string {
        const watchId = this.generateId('watch');
        
        const watch: ConfigurationWatch = {
            id: watchId,
            keys,
            callback,
            filters: options.filters || {},
            options: {
                immediate: false,
                debounce: 0,
                batch: false,
                ...options.options
            },
            active: true,
            createdAt: Date.now()
        };
        
        this.watches.set(watchId, watch);
        
        // 즉시 현재 값 전달
        if (watch.options.immediate) {
            this.deliverImmediateValues(watch);
        }
        
        this.log('debug', `설정 감시 시작: ${keys.join(', ')}`);
        
        return watchId;
    }

    unwatch(watchId: string): boolean {
        const watch = this.watches.get(watchId);
        if (!watch) {
            return false;
        }
        
        watch.active = false;
        this.watches.delete(watchId);
        
        // 디바운스 타이머 정리
        const timer = this.debounceTimers.get(watchId);
        if (timer) {
            clearTimeout(timer);
            this.debounceTimers.delete(watchId);
        }
        
        this.log('debug', `설정 감시 중지: ${watchId}`);
        
        return true;
    }

    /**
     * 검증
     */
    async validate(key: string, value: any): Promise<{ valid: boolean; errors: string[] }> {
        const configKey = this.findConfigKey(key);
        const config = configKey ? this.configurations.get(configKey) : null;
        const errors: string[] = [];
        
        // 스키마 검증
        if (config?.schema) {
            const schema = config.schema;
            
            // 필수 값 확인
            if (schema.required && (value === undefined || value === null)) {
                errors.push('필수 값입니다');
            }
            
            // null 허용 확인
            if (!schema.nullable && value === null) {
                errors.push('null 값은 허용되지 않습니다');
            }
            
            // 타입별 검증
            if (value !== undefined && value !== null) {
                switch (config.type) {
                    case 'string':
                        errors.push(...this.validateString(value, schema.string));
                        break;
                    case 'number':
                        errors.push(...this.validateNumber(value, schema.number));
                        break;
                    case 'boolean':
                        errors.push(...this.validateBoolean(value));
                        break;
                    case 'array':
                        errors.push(...this.validateArray(value, schema.array));
                        break;
                    case 'object':
                        errors.push(...this.validateObject(value, schema.object));
                        break;
                }
            }
        }
        
        return {
            valid: errors.length === 0,
            errors
        };
    }

    async validateAll(): Promise<{ valid: boolean; errors: Array<{ key: string; errors: string[] }> }> {
        const allErrors: Array<{ key: string; errors: string[] }> = [];
        
        for (const [_configKey, config] of this.configurations.entries()) {
            const validation = await this.validate(config.key, config.value);
            if (!validation.valid) {
                allErrors.push({
                    key: config.key,
                    errors: validation.errors
                });
            }
        }
        
        return {
            valid: allErrors.length === 0,
            errors: allErrors
        };
    }

    /**
     * 프라이빗 메소드들
     */
    private async getFromActiveProfiles(key: string, scope: ConfigurationScope, environment?: string): Promise<any> {
        const activeProfiles = Array.from(this.profiles.values())
            .filter(p => p.enabled && (!environment || p.environment === environment))
            .sort((a, b) => a.priority - b.priority);
        
        for (const profile of activeProfiles) {
            if (profile.configurations[key] !== undefined) {
                return profile.configurations[key];
            }
        }
        
        return undefined;
    }

    private getDefaultValue(key: string, scope: ConfigurationScope): any {
        // 기본값 로직 (실제로는 스키마에서 가져오거나 시스템 기본값 사용)
        return undefined;
    }

    private buildConfigKey(key: string, scope: ConfigurationScope, environment?: string): string {
        const parts = [scope, key];
        if (environment) {
            parts.push(environment);
        }
        return parts.join(':');
    }

    private buildCacheKey(key: string, scope: ConfigurationScope, environment?: string): string {
        return this.buildConfigKey(key, scope, environment);
    }

    private findConfigKey(key: string): string | null {
        for (const configKey of this.configurations.keys()) {
            if (configKey.includes(key)) {
                return configKey;
            }
        }
        return null;
    }

    private cacheValue(key: string, value: any, scope: ConfigurationScope, environment?: string): void {
        if (!this.config.cacheEnabled) {
            return;
        }
        
        const cacheKey = this.buildCacheKey(key, scope, environment);
        this.cache.set(cacheKey, {
            value,
            timestamp: Date.now(),
            ttl: this.config.cacheTtl
        });
    }

    private invalidateCache(key: string, scope: ConfigurationScope, environment?: string): void {
        const cacheKey = this.buildCacheKey(key, scope, environment);
        this.cache.delete(cacheKey);
        
        // 패턴 매칭으로 관련 캐시 항목들도 제거
        for (const [cachedKey] of this.cache.entries()) {
            if (cachedKey.includes(key)) {
                this.cache.delete(cachedKey);
            }
        }
    }

    private convertValue(value: any, type: ConfigurationType): any {
        if (value === null || value === undefined) {
            return value;
        }
        
        switch (type) {
            case 'string':
                return String(value);
            case 'number':
                return Number(value);
            case 'boolean':
                return Boolean(value);
            case 'object':
            case 'array':
                return typeof value === 'string' ? JSON.parse(value) : value;
            default:
                return value;
        }
    }

    private inferType(value: any): ConfigurationType {
        if (Array.isArray(value)) {
            return 'array';
        }
        
        switch (typeof value) {
            case 'string':
                return 'string';
            case 'number':
                return 'number';
            case 'boolean':
                return 'boolean';
            case 'object':
                return 'object';
            default:
                return 'string';
        }
    }

    private hasReadAccess(config: ConfigurationValue, user: string): boolean {
        return config.access.read.includes('*') || 
               config.access.read.includes(user) ||
               this.hasRole(user, config.access.read);
    }

    private hasWriteAccess(config: ConfigurationValue, user: string): boolean {
        return config.access.write.includes('*') || 
               config.access.write.includes(user) ||
               this.hasRole(user, config.access.write);
    }

    private hasRole(user: string, roles: string[]): boolean {
        // 실제로는 사용자 역할 시스템과 연동
        const userRoles = this.getUserRoles(user);
        return roles.some(role => userRoles.includes(role));
    }

    private getUserRoles(_user: string): string[] {
        // 사용자 역할 반환 (간단화된 구현)
        return ['user'];
    }

    private getCurrentUser(): string {
        // 현재 사용자 반환 (간단화된 구현)
        return 'system';
    }

    private notifyWatchers(change: ConfigurationChange): void {
        for (const [watchId, watch] of this.watches.entries()) {
            if (!watch.active) {
                continue;
            }
            
            // 키 매칭 확인
            const matchesKey = watch.keys.some(watchKey => 
                this.matchesPattern(change.key, watchKey)
            );
            
            if (!matchesKey) {
                continue;
            }
            
            // 필터 확인
            if (!this.passesFilters(change, watch.filters)) {
                continue;
            }
            
            // 디바운스 처리
            if (watch.options.debounce > 0) {
                this.debounceWatch(watchId, watch, change);
            } else {
                this.deliverChange(watch, [change]);
            }
        }
    }

    private debounceWatch(watchId: string, watch: ConfigurationWatch, change: ConfigurationChange): void {
        const existingTimer = this.debounceTimers.get(watchId);
        if (existingTimer) {
            clearTimeout(existingTimer);
        }
        
        const timer = setTimeout(() => {
            this.deliverChange(watch, [change]);
            this.debounceTimers.delete(watchId);
        }, watch.options.debounce);
        
        this.debounceTimers.set(watchId, timer);
    }

    private deliverChange(watch: ConfigurationWatch, changes: ConfigurationChange[]): void {
        try {
            watch.callback(changes);
            watch.lastTriggered = Date.now();
        } catch (error) {
            this.log('error', `설정 감시 콜백 오류: ${watch.id} - ${(error as Error).message}`);
        }
    }

    private async deliverImmediateValues(watch: ConfigurationWatch): Promise<void> {
        const changes: ConfigurationChange[] = [];
        
        for (const key of watch.keys) {
            try {
                const value = await this.get(key);
                changes.push({
                    key,
                    previousValue: undefined,
                    newValue: value,
                    type: this.inferType(value),
                    scope: 'global',
                    source: 'default',
                    changedBy: 'system',
                    timestamp: Date.now(),
                    priority: 'normal'
                });
            } catch (error) {
                this.log('warn', `즉시 값 전달 실패: ${key} - ${(error as Error).message}`);
            }
        }
        
        if (changes.length > 0) {
            this.deliverChange(watch, changes);
        }
    }

    private matchesPattern(text: string, pattern: string): boolean {
        // 간단한 와일드카드 매칭
        const regex = new RegExp(pattern.replace(/\*/g, '.*').replace(/\?/g, '.'));
        return regex.test(text);
    }

    private passesFilters(change: ConfigurationChange, filters: ConfigurationWatch['filters']): boolean {
        if (filters.scopes && !filters.scopes.includes(change.scope)) {
            return false;
        }
        
        if (filters.environments && change.environment && !filters.environments.includes(change.environment)) {
            return false;
        }
        
        if (filters.sources && !filters.sources.includes(change.source)) {
            return false;
        }
        
        if (filters.minPriority) {
            const priorities = { low: 0, normal: 1, high: 2, critical: 3 };
            const changePriority = priorities[change.priority];
            const minPriority = priorities[filters.minPriority];
            
            if (changePriority < minPriority) {
                return false;
            }
        }
        
        return true;
    }

    private async validateTemplateParameters(template: ConfigurationTemplate, parameters: { [key: string]: any }): Promise<void> {
        for (const param of template.parameters) {
            const value = parameters[param.name];
            
            if (param.required && (value === undefined || value === null)) {
                throw new Error(`필수 매개변수 누락: ${param.name}`);
            }
            
            if (value !== undefined && value !== null) {
                const validation = await this.validate(`template.${param.name}`, value);
                if (!validation.valid) {
                    throw new Error(`매개변수 검증 실패 ${param.name}: ${validation.errors.join(', ')}`);
                }
            }
        }
    }

    private evaluateExpression(expression: string, context: { [key: string]: any }): boolean {
        try {
            // 안전한 표현식 평가 (실제로는 더 안전한 파서 사용)
            const func = new Function('context', `with(context) { return ${expression}; }`);
            return Boolean(func(context));
        } catch (error) {
            this.log('warn', `표현식 평가 실패: ${expression} - ${(error as Error).message}`);
            return false;
        }
    }

    private validateString(value: any, constraints?: ConfigurationValue['schema']['string']): string[] {
        const errors: string[] = [];
        
        if (typeof value !== 'string') {
            errors.push('문자열 타입이 아닙니다');
            return errors;
        }
        
        if (constraints) {
            if (constraints.minLength !== undefined && value.length < constraints.minLength) {
                errors.push(`최소 길이: ${constraints.minLength}`);
            }
            
            if (constraints.maxLength !== undefined && value.length > constraints.maxLength) {
                errors.push(`최대 길이: ${constraints.maxLength}`);
            }
            
            if (constraints.pattern) {
                const regex = new RegExp(constraints.pattern);
                if (!regex.test(value)) {
                    errors.push('패턴과 일치하지 않습니다');
                }
            }
            
            if (constraints.enum && !constraints.enum.includes(value)) {
                errors.push(`허용된 값: ${constraints.enum.join(', ')}`);
            }
        }
        
        return errors;
    }

    private validateNumber(value: any, constraints?: ConfigurationValue['schema']['number']): string[] {
        const errors: string[] = [];
        
        if (typeof value !== 'number' || isNaN(value)) {
            errors.push('숫자 타입이 아닙니다');
            return errors;
        }
        
        if (constraints) {
            if (constraints.min !== undefined && value < constraints.min) {
                errors.push(`최솟값: ${constraints.min}`);
            }
            
            if (constraints.max !== undefined && value > constraints.max) {
                errors.push(`최댓값: ${constraints.max}`);
            }
            
            if (constraints.integer && !Number.isInteger(value)) {
                errors.push('정수여야 합니다');
            }
        }
        
        return errors;
    }

    private validateBoolean(value: any): string[] {
        const errors: string[] = [];
        
        if (typeof value !== 'boolean') {
            errors.push('불린 타입이 아닙니다');
        }
        
        return errors;
    }

    private validateArray(value: any, constraints?: ConfigurationValue['schema']['array']): string[] {
        const errors: string[] = [];
        
        if (!Array.isArray(value)) {
            errors.push('배열 타입이 아닙니다');
            return errors;
        }
        
        if (constraints) {
            if (constraints.minItems !== undefined && value.length < constraints.minItems) {
                errors.push(`최소 항목 수: ${constraints.minItems}`);
            }
            
            if (constraints.maxItems !== undefined && value.length > constraints.maxItems) {
                errors.push(`최대 항목 수: ${constraints.maxItems}`);
            }
            
            if (constraints.uniqueItems) {
                const unique = new Set(value.map(item => JSON.stringify(item)));
                if (unique.size !== value.length) {
                    errors.push('중복된 항목이 있습니다');
                }
            }
            
            if (constraints.itemType) {
                for (let i = 0; i < value.length; i++) {
                    const itemType = this.inferType(value[i]);
                    if (itemType !== constraints.itemType) {
                        errors.push(`항목 ${i}의 타입이 올바르지 않습니다`);
                    }
                }
            }
        }
        
        return errors;
    }

    private validateObject(value: any, constraints?: ConfigurationValue['schema']['object']): string[] {
        const errors: string[] = [];
        
        if (typeof value !== 'object' || value === null || Array.isArray(value)) {
            errors.push('객체 타입이 아닙니다');
            return errors;
        }
        
        if (constraints) {
            if (constraints.required) {
                for (const requiredKey of constraints.required) {
                    if (!(requiredKey in value)) {
                        errors.push(`필수 속성 누락: ${requiredKey}`);
                    }
                }
            }
            
            if (constraints.additionalProperties === false) {
                const allowedKeys = Object.keys(constraints.properties || {});
                for (const key of Object.keys(value)) {
                    if (!allowedKeys.includes(key)) {
                        errors.push(`허용되지 않은 속성: ${key}`);
                    }
                }
            }
        }
        
        return errors;
    }

    /**
     * 조회 메소드들
     */
    getConfiguration(key: string, scope: ConfigurationScope = 'global', environment?: string): ConfigurationValue | null {
        const configKey = this.buildConfigKey(key, scope, environment);
        return this.configurations.get(configKey) || null;
    }

    getConfigurations(filter?: {
        scope?: ConfigurationScope;
        environment?: string;
        category?: string;
        tags?: string[];
    }): ConfigurationValue[] {
        let configs = Array.from(this.configurations.values());
        
        if (filter) {
            if (filter.scope) {
                configs = configs.filter(c => c.scope === filter.scope);
            }
            
            if (filter.environment) {
                configs = configs.filter(c => c.environment === filter.environment);
            }
            
            if (filter.category) {
                configs = configs.filter(c => c.properties.category === filter.category);
            }
            
            if (filter.tags && filter.tags.length > 0) {
                configs = configs.filter(c => 
                    c.properties.tags?.some(tag => filter.tags!.includes(tag))
                );
            }
        }
        
        return configs.sort((a, b) => b.updatedAt - a.updatedAt);
    }

    getTemplate(id: string): ConfigurationTemplate | null {
        return this.templates.get(id) || null;
    }

    getTemplates(filter?: { category?: string; isPublic?: boolean }): ConfigurationTemplate[] {
        let templates = Array.from(this.templates.values());
        
        if (filter) {
            if (filter.category) {
                templates = templates.filter(t => t.category === filter.category);
            }
            
            if (filter.isPublic !== undefined) {
                templates = templates.filter(t => t.isPublic === filter.isPublic);
            }
        }
        
        return templates.sort((a, b) => b.updatedAt - a.updatedAt);
    }

    getProfile(id: string): ConfigurationProfile | null {
        return this.profiles.get(id) || null;
    }

    getProfiles(filter?: { environment?: string; enabled?: boolean }): ConfigurationProfile[] {
        let profiles = Array.from(this.profiles.values());
        
        if (filter) {
            if (filter.environment) {
                profiles = profiles.filter(p => p.environment === filter.environment);
            }
            
            if (filter.enabled !== undefined) {
                profiles = profiles.filter(p => p.enabled === filter.enabled);
            }
        }
        
        return profiles.sort((a, b) => a.priority - b.priority);
    }

    /**
     * 이벤트 시스템
     */
    on(event: string, listener: Function): void {
        if (!this.eventListeners[event]) {
            this.eventListeners[event] = [];
        }
        this.eventListeners[event].push(listener);
    }

    private emit(event: string, data: any): void {
        const listeners = this.eventListeners[event] || [];
        for (const listener of listeners) {
            try {
                listener(data);
            } catch (error) {
                this.log('error', `이벤트 리스너 오류: ${event} - ${(error as Error).message}`);
            }
        }
    }

    /**
     * 정리
     */
    dispose(): void {
        // 모든 감시 중지
        for (const watchId of this.watches.keys()) {
            this.unwatch(watchId);
        }
        
        // 캐시 정리
        this.cache.clear();
        
        // 데이터 정리
        this.configurations.clear();
        this.templates.clear();
        this.profiles.clear();
        this.eventListeners = {};
    }

    /**
     * 유틸리티 메소드들
     */
    private generateId(prefix: string): string {
        return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private log(level: 'debug' | 'info' | 'warn' | 'error', message: string): void {
        if (this.shouldLog(level)) {
            console.log(`[${level.toUpperCase()}] ${new Date().toISOString()} - ${message}`);
        }
    }

    private shouldLog(level: 'debug' | 'info' | 'warn' | 'error'): boolean {
        const levels = { debug: 0, info: 1, warn: 2, error: 3 };
        return levels[level] >= levels[this.config.logLevel];
    }
}

/**
 * 암호화 서비스
 */
class EncryptionService {
    constructor(private key: string) {}
    
    async encrypt(value: string): Promise<string> {
        // 간단한 Base64 인코딩 (실제로는 AES 등 강력한 암호화 사용)
        return Buffer.from(value, 'utf8').toString('base64');
    }
    
    async decrypt(value: string): Promise<string> {
        // Base64 디코딩
        return Buffer.from(value, 'base64').toString('utf8');
    }
}

/**
 * 설정 예외 클래스
 */
export class ConfigurationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ConfigurationError';
    }
}