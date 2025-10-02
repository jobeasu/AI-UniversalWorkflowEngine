/**
 * Environment.ts
 * 환경 관리 시스템
 * 다중 환경 설정, 환경 변수 관리, 환경별 격리, 동적 환경 프로비저닝
 */

export type EnvironmentType = 'development' | 'staging' | 'production' | 'testing' | 'preview' | 'demo' | 'sandbox';
export type EnvironmentStatus = 'active' | 'inactive' | 'provisioning' | 'deprovisioning' | 'maintenance' | 'error';
export type ResourceType = 'compute' | 'storage' | 'network' | 'database' | 'cache' | 'queue' | 'monitoring';
export type ProvisioningStrategy = 'on_demand' | 'pre_provisioned' | 'auto_scaling' | 'scheduled';

export interface EnvironmentConfig {
    /** 기본 정보 */
    id: string;
    name: string;
    displayName: string;
    description?: string;
    type: EnvironmentType;
    
    /** 상태 */
    status: EnvironmentStatus;
    region: string;
    zone?: string;
    
    /** 리소스 구성 */
    resources: {
        compute: {
            type: 'container' | 'vm' | 'serverless' | 'kubernetes';
            instances: number;
            cpu: string; // e.g., "2vCPU", "4 cores"
            memory: string; // e.g., "8GB", "16Gi"
            scaling: {
                enabled: boolean;
                minInstances: number;
                maxInstances: number;
                targetCpu: number; // percentage
                targetMemory: number; // percentage
                metrics?: Array<{
                    name: string;
                    targetValue: number;
                }>;
            };
        };
        
        storage: {
            type: 'ssd' | 'hdd' | 'network' | 'object';
            size: string; // e.g., "100GB", "1TB"
            persistent: boolean;
            backup: {
                enabled: boolean;
                schedule: string; // cron
                retention: number; // days
            };
            encryption: {
                enabled: boolean;
                keyId?: string;
            };
        };
        
        network: {
            type: 'public' | 'private' | 'hybrid';
            vpc?: string;
            subnets: string[];
            loadBalancer: {
                enabled: boolean;
                type: 'application' | 'network' | 'gateway';
                ssl: boolean;
                sslCertificate?: string;
            };
            cdn: {
                enabled: boolean;
                provider?: string;
                caching: {
                    enabled: boolean;
                    ttl: number; // seconds
                };
            };
        };
        
        database: {
            type: 'sql' | 'nosql' | 'cache' | 'search';
            engine: string; // e.g., "postgresql", "mongodb", "redis"
            version: string;
            instances: number;
            storage: string;
            backup: {
                enabled: boolean;
                schedule: string;
                retention: number;
            };
            monitoring: {
                enabled: boolean;
                metrics: string[];
            };
        }[];
        
        monitoring: {
            metrics: {
                enabled: boolean;
                provider: string;
                retention: number; // days
            };
            logs: {
                enabled: boolean;
                provider: string;
                retention: number; // days
                level: 'debug' | 'info' | 'warn' | 'error';
            };
            tracing: {
                enabled: boolean;
                provider: string;
                sampling: number; // percentage
            };
            alerts: {
                enabled: boolean;
                channels: string[];
            };
        };
    };
    
    /** 환경 변수 */
    variables: {
        system: { [key: string]: string };
        application: { [key: string]: string };
        secrets: { [key: string]: string }; // 암호화된 값들
        configMaps: { [key: string]: { [subkey: string]: string } };
    };
    
    /** 보안 설정 */
    security: {
        networkPolicies: Array<{
            name: string;
            rules: Array<{
                from: string;
                to: string;
                ports: number[];
                protocol: 'tcp' | 'udp' | 'http' | 'https';
            }>;
        }>;
        
        accessControl: {
            enabled: boolean;
            roles: Array<{
                name: string;
                permissions: string[];
                users: string[];
                groups: string[];
            }>;
        };
        
        compliance: {
            standards: string[]; // e.g., ["PCI-DSS", "GDPR", "SOC2"]
            auditing: {
                enabled: boolean;
                retention: number; // days
            };
        };
    };
    
    /** 프로비저닝 설정 */
    provisioning: {
        strategy: ProvisioningStrategy;
        
        /** 자동 프로비저닝 */
        automatic: {
            enabled: boolean;
            triggers: Array<{
                type: 'schedule' | 'webhook' | 'git_push' | 'pr_created';
                config: any;
            }>;
        };
        
        /** 스케줄링 */
        schedule: {
            enabled: boolean;
            startup: string; // cron
            shutdown: string; // cron
            timezone: string;
        };
        
        /** 리소스 제한 */
        limits: {
            maxInstances: number;
            maxCpu: string;
            maxMemory: string;
            maxStorage: string;
            budgetLimit?: number; // in currency units
        };
    };
    
    /** 환경 격리 */
    isolation: {
        level: 'namespace' | 'cluster' | 'vpc' | 'account';
        
        /** 네임스페이스 격리 */
        namespace?: {
            name: string;
            labels: { [key: string]: string };
            annotations: { [key: string]: string };
        };
        
        /** 데이터 격리 */
        data: {
            separateDatabase: boolean;
            separateStorage: boolean;
            encryption: boolean;
        };
        
        /** 네트워크 격리 */
        network: {
            separateVpc: boolean;
            firewallRules: Array<{
                name: string;
                action: 'allow' | 'deny';
                source: string;
                destination: string;
                ports?: number[];
            }>;
        };
    };
    
    /** 메타데이터 */
    tags: { [key: string]: string };
    owner: string;
    team: string;
    costCenter?: string;
    createdBy: string;
    createdAt: number;
    updatedAt: number;
    expiresAt?: number; // 임시 환경의 경우
}

export interface EnvironmentTemplate {
    /** 템플릿 정보 */
    id: string;
    name: string;
    description?: string;
    category: 'development' | 'testing' | 'staging' | 'production' | 'demo';
    
    /** 기본 설정 */
    defaults: Omit<EnvironmentConfig, 'id' | 'name' | 'status' | 'createdAt' | 'updatedAt' | 'createdBy'>;
    
    /** 가변 매개변수 */
    parameters: Array<{
        name: string;
        type: 'string' | 'number' | 'boolean' | 'select';
        description: string;
        required: boolean;
        defaultValue?: any;
        
        /** 선택형 옵션 */
        options?: Array<{
            value: string;
            label: string;
            description?: string;
        }>;
        
        /** 검증 규칙 */
        validation?: {
            pattern?: string; // regex
            min?: number;
            max?: number;
            minLength?: number;
            maxLength?: number;
        };
    }>;
    
    /** 종속성 */
    dependencies: Array<{
        name: string;
        type: 'service' | 'database' | 'external_api';
        required: boolean;
        config: any;
    }>;
    
    /** 버전 관리 */
    version: string;
    compatibility: string[]; // 호환 가능한 버전들
    
    /** 메타데이터 */
    tags: string[];
    isPublic: boolean;
    createdBy: string;
    createdAt: number;
    updatedAt: number;
}

export interface EnvironmentInstance {
    /** 인스턴스 정보 */
    id: string;
    environmentId: string;
    templateId?: string;
    
    /** 현재 상태 */
    status: EnvironmentStatus;
    health: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
    
    /** 배포 정보 */
    currentDeployment?: {
        deploymentId: string;
        version: string;
        deployedAt: number;
        deployedBy: string;
    };
    
    /** 리소스 사용률 */
    resourceUsage: {
        cpu: {
            used: number; // percentage
            available: number;
            limit: number;
        };
        memory: {
            used: string; // e.g., "4GB"
            available: string;
            limit: string;
        };
        storage: {
            used: string;
            available: string;
            limit: string;
        };
        network: {
            inbound: string; // e.g., "100Mbps"
            outbound: string;
            connections: number;
        };
    };
    
    /** 실행 중인 서비스 */
    services: Array<{
        name: string;
        type: string;
        status: 'running' | 'stopped' | 'error' | 'starting' | 'stopping';
        version: string;
        replicas: {
            desired: number;
            ready: number;
            available: number;
        };
        endpoints: Array<{
            name: string;
            url: string;
            type: 'http' | 'https' | 'tcp' | 'grpc';
            health: 'healthy' | 'unhealthy';
        }>;
    }>;
    
    /** 메트릭 */
    metrics: {
        uptime: number; // seconds
        requests: {
            total: number;
            rate: number; // per second
            errorRate: number; // percentage
        };
        latency: {
            p50: number;
            p95: number;
            p99: number;
        };
        availability: number; // percentage
    };
    
    /** 이벤트 히스토리 */
    events: Array<{
        timestamp: number;
        type: 'created' | 'started' | 'stopped' | 'deployed' | 'scaled' | 'error';
        message: string;
        details?: any;
    }>;
    
    /** 비용 정보 */
    costs: {
        current: {
            hourly: number;
            daily: number;
            monthly: number;
        };
        accumulated: {
            thisMonth: number;
            lastMonth: number;
            total: number;
        };
        breakdown: Array<{
            resource: string;
            cost: number;
            percentage: number;
        }>;
    };
    
    /** 메타데이터 */
    startedAt: number;
    lastHealthCheck: number;
    updatedAt: number;
}

export interface EnvironmentManager {
    /** 환경 관리 */
    createEnvironment(config: Omit<EnvironmentConfig, 'id' | 'status' | 'createdAt' | 'updatedAt'>): Promise<string>;
    updateEnvironment(id: string, updates: Partial<EnvironmentConfig>): Promise<boolean>;
    deleteEnvironment(id: string, force?: boolean): Promise<boolean>;
    
    /** 환경 제어 */
    startEnvironment(id: string): Promise<boolean>;
    stopEnvironment(id: string, graceful?: boolean): Promise<boolean>;
    restartEnvironment(id: string): Promise<boolean>;
    
    /** 템플릿 관리 */
    createTemplate(template: Omit<EnvironmentTemplate, 'id' | 'createdAt' | 'updatedAt'>): Promise<string>;
    instantiateFromTemplate(templateId: string, parameters: { [key: string]: any }): Promise<string>;
    
    /** 조회 */
    getEnvironment(id: string): EnvironmentConfig | null;
    getEnvironments(filter?: { type?: EnvironmentType; status?: EnvironmentStatus }): EnvironmentConfig[];
    getEnvironmentInstance(id: string): EnvironmentInstance | null;
}

export class EnvironmentSystem implements EnvironmentManager {
    private environments = new Map<string, EnvironmentConfig>();
    private templates = new Map<string, EnvironmentTemplate>();
    private instances = new Map<string, EnvironmentInstance>();
    
    private provisioners = new Map<string, EnvironmentProvisioner>();
    private monitors = new Map<string, EnvironmentMonitor>();
    
    private metricsTimer?: NodeJS.Timeout;
    private healthCheckTimer?: NodeJS.Timeout;
    private cleanupTimer?: NodeJS.Timeout;
    
    private eventListeners: { [event: string]: Function[] } = {};

    constructor(
        private config: {
            defaultRegion: string;
            maxEnvironments: number;
            healthCheckInterval: number;
            metricsUpdateInterval: number;
            cleanupInterval: number;
            costTrackingEnabled: boolean;
            securityScanningEnabled: boolean;
            logLevel: 'debug' | 'info' | 'warn' | 'error';
        }
    ) {
        this.startBackgroundTasks();
    }

    /**
     * 환경 생성 및 관리
     */
    async createEnvironment(config: Omit<EnvironmentConfig, 'id' | 'status' | 'createdAt' | 'updatedAt'>): Promise<string> {
        // 환경 수 제한 확인
        if (this.environments.size >= this.config.maxEnvironments) {
            throw new Error('최대 환경 수에 도달했습니다');
        }
        
        const environmentId = this.generateId('env');
        const now = Date.now();
        
        const environment: EnvironmentConfig = {
            id: environmentId,
            status: 'provisioning',
            createdAt: now,
            updatedAt: now,
            ...config
        };
        
        // 환경 설정 검증
        await this.validateEnvironmentConfig(environment);
        
        this.environments.set(environmentId, environment);
        
        // 환경 인스턴스 생성
        const instance: EnvironmentInstance = {
            id: this.generateId('inst'),
            environmentId,
            status: 'provisioning',
            health: 'unknown',
            resourceUsage: {
                cpu: { used: 0, available: 100, limit: 100 },
                memory: { used: '0GB', available: environment.resources.compute.memory, limit: environment.resources.compute.memory },
                storage: { used: '0GB', available: environment.resources.storage.size, limit: environment.resources.storage.size },
                network: { inbound: '0Mbps', outbound: '0Mbps', connections: 0 }
            },
            services: [],
            metrics: {
                uptime: 0,
                requests: { total: 0, rate: 0, errorRate: 0 },
                latency: { p50: 0, p95: 0, p99: 0 },
                availability: 0
            },
            events: [{
                timestamp: now,
                type: 'created',
                message: '환경 생성됨'
            }],
            costs: {
                current: { hourly: 0, daily: 0, monthly: 0 },
                accumulated: { thisMonth: 0, lastMonth: 0, total: 0 },
                breakdown: []
            },
            startedAt: now,
            lastHealthCheck: 0,
            updatedAt: now
        };
        
        this.instances.set(environmentId, instance);
        
        // 프로비저너 시작
        const provisioner = new EnvironmentProvisioner(environment, {
            onProgress: (progress) => this.updateProvisioningProgress(environmentId, progress),
            onComplete: () => this.completeProvisioning(environmentId),
            onError: (error) => this.failProvisioning(environmentId, error)
        });
        
        this.provisioners.set(environmentId, provisioner);
        
        // 프로비저닝 시작
        provisioner.provision().catch(error => {
            this.log('error', `프로비저닝 실패: ${environmentId} - ${error.message}`);
        });
        
        this.emit('environment_created', { environmentId, environment });
        
        this.log('info', `환경 생성됨: ${environment.name} (${environmentId})`);
        
        return environmentId;
    }

    async updateEnvironment(id: string, updates: Partial<EnvironmentConfig>): Promise<boolean> {
        const environment = this.environments.get(id);
        if (!environment) {
            return false;
        }
        
        const updatedEnvironment = {
            ...environment,
            ...updates,
            updatedAt: Date.now()
        };
        
        await this.validateEnvironmentConfig(updatedEnvironment);
        
        this.environments.set(id, updatedEnvironment);
        
        // 변경사항이 리소스에 영향을 주는 경우 재프로비저닝
        if (this.requiresReprovisioning(environment, updatedEnvironment)) {
            await this.reprovisionEnvironment(id);
        }
        
        this.emit('environment_updated', { environmentId: id, environment: updatedEnvironment, updates });
        
        this.log('info', `환경 업데이트됨: ${environment.name}`);
        
        return true;
    }

    async deleteEnvironment(id: string, force = false): Promise<boolean> {
        const environment = this.environments.get(id);
        const instance = this.instances.get(id);
        
        if (!environment) {
            return false;
        }
        
        // 활성 상태인 경우 강제 삭제가 아니면 거부
        if (!force && environment.status === 'active') {
            throw new Error('활성 환경은 강제 삭제만 가능합니다');
        }
        
        // 환경 중지
        if (instance && ['active', 'provisioning'].includes(instance.status)) {
            await this.stopEnvironment(id, true);
        }
        
        // 리소스 정리
        const provisioner = this.provisioners.get(id);
        if (provisioner) {
            await provisioner.cleanup();
            this.provisioners.delete(id);
        }
        
        const monitor = this.monitors.get(id);
        if (monitor) {
            monitor.stop();
            this.monitors.delete(id);
        }
        
        // 데이터 삭제
        this.environments.delete(id);
        this.instances.delete(id);
        
        this.emit('environment_deleted', { environmentId: id, environment });
        
        this.log('info', `환경 삭제됨: ${environment.name}`);
        
        return true;
    }

    /**
     * 환경 제어
     */
    async startEnvironment(id: string): Promise<boolean> {
        const environment = this.environments.get(id);
        const instance = this.instances.get(id);
        
        if (!environment || !instance) {
            return false;
        }
        
        if (instance.status === 'active') {
            return true; // 이미 실행 중
        }
        
        environment.status = 'provisioning';
        instance.status = 'provisioning';
        instance.updatedAt = Date.now();
        
        const provisioner = this.provisioners.get(id) || new EnvironmentProvisioner(environment, {
            onProgress: (progress) => this.updateProvisioningProgress(id, progress),
            onComplete: () => this.completeProvisioning(id),
            onError: (error) => this.failProvisioning(id, error)
        });
        
        this.provisioners.set(id, provisioner);
        
        await provisioner.start();
        
        this.addEnvironmentEvent(id, 'started', '환경 시작됨');
        this.emit('environment_started', { environmentId: id, environment });
        
        this.log('info', `환경 시작됨: ${environment.name}`);
        
        return true;
    }

    async stopEnvironment(id: string, graceful = true): Promise<boolean> {
        const environment = this.environments.get(id);
        const instance = this.instances.get(id);
        
        if (!environment || !instance) {
            return false;
        }
        
        if (instance.status === 'inactive') {
            return true; // 이미 중지됨
        }
        
        environment.status = 'maintenance';
        instance.status = 'deprovisioning';
        instance.updatedAt = Date.now();
        
        const provisioner = this.provisioners.get(id);
        if (provisioner) {
            await provisioner.stop(graceful);
        }
        
        environment.status = 'inactive';
        instance.status = 'inactive';
        instance.updatedAt = Date.now();
        
        this.addEnvironmentEvent(id, 'stopped', graceful ? '환경 정상 중지됨' : '환경 강제 중지됨');
        this.emit('environment_stopped', { environmentId: id, environment, graceful });
        
        this.log('info', `환경 중지됨: ${environment.name}`);
        
        return true;
    }

    async restartEnvironment(id: string): Promise<boolean> {
        await this.stopEnvironment(id, true);
        await new Promise(resolve => setTimeout(resolve, 2000)); // 잠시 대기
        return await this.startEnvironment(id);
    }

    /**
     * 템플릿 관리
     */
    async createTemplate(template: Omit<EnvironmentTemplate, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
        const templateId = this.generateId('tpl');
        
        const environmentTemplate: EnvironmentTemplate = {
            id: templateId,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            ...template
        };
        
        this.templates.set(templateId, environmentTemplate);
        
        this.emit('template_created', { templateId, template: environmentTemplate });
        
        this.log('info', `템플릿 생성됨: ${template.name} (${templateId})`);
        
        return templateId;
    }

    async instantiateFromTemplate(templateId: string, parameters: { [key: string]: any }): Promise<string> {
        const template = this.templates.get(templateId);
        if (!template) {
            throw new Error(`템플릿을 찾을 수 없습니다: ${templateId}`);
        }
        
        // 매개변수 검증
        await this.validateTemplateParameters(template, parameters);
        
        // 템플릿 기본값에 매개변수 적용
        const environmentConfig = await this.applyTemplateParameters(template, parameters);
        
        // 환경 생성
        const environmentId = await this.createEnvironment({
            ...environmentConfig,
            name: parameters.name || `${template.name}-${Date.now()}`,
            description: parameters.description || template.description
        });
        
        // 인스턴스에 템플릿 ID 설정
        const instance = this.instances.get(environmentId);
        if (instance) {
            instance.templateId = templateId;
        }
        
        this.emit('environment_instantiated', { templateId, environmentId, parameters });
        
        this.log('info', `템플릿에서 환경 생성됨: ${template.name} -> ${environmentId}`);
        
        return environmentId;
    }

    /**
     * 환경 변수 관리
     */
    async setEnvironmentVariable(environmentId: string, category: keyof EnvironmentConfig['variables'], key: string, value: string, encrypted = false): Promise<boolean> {
        const environment = this.environments.get(environmentId);
        if (!environment) {
            return false;
        }
        
        if (encrypted && category === 'secrets') {
            value = await this.encryptValue(value);
        }
        
        environment.variables[category][key] = value;
        environment.updatedAt = Date.now();
        
        // 실행 중인 환경에 변수 적용
        const provisioner = this.provisioners.get(environmentId);
        if (provisioner) {
            await provisioner.updateEnvironmentVariable(category, key, value);
        }
        
        this.emit('environment_variable_set', { environmentId, category, key, encrypted });
        
        this.log('info', `환경 변수 설정: ${environment.name} - ${category}.${key}`);
        
        return true;
    }

    async deleteEnvironmentVariable(environmentId: string, category: keyof EnvironmentConfig['variables'], key: string): Promise<boolean> {
        const environment = this.environments.get(environmentId);
        if (!environment) {
            return false;
        }
        
        delete environment.variables[category][key];
        environment.updatedAt = Date.now();
        
        // 실행 중인 환경에서 변수 제거
        const provisioner = this.provisioners.get(environmentId);
        if (provisioner) {
            await provisioner.removeEnvironmentVariable(category, key);
        }
        
        this.emit('environment_variable_deleted', { environmentId, category, key });
        
        this.log('info', `환경 변수 삭제: ${environment.name} - ${category}.${key}`);
        
        return true;
    }

    async getEnvironmentVariable(environmentId: string, category: keyof EnvironmentConfig['variables'], key: string, decrypt = false): Promise<string | undefined> {
        const environment = this.environments.get(environmentId);
        if (!environment) {
            return undefined;
        }
        
        let value = environment.variables[category][key];
        
        if (value && decrypt && category === 'secrets') {
            value = await this.decryptValue(value);
        }
        
        return value;
    }

    /**
     * 모니터링 및 상태 확인
     */
    private async performHealthCheck(): Promise<void> {
        for (const [id, instance] of this.instances.entries()) {
            if (instance.status !== 'active') {
                continue;
            }
            
            try {
                const health = await this.checkEnvironmentHealth(id);
                instance.health = health.overall;
                instance.metrics = health.metrics;
                instance.lastHealthCheck = Date.now();
                instance.updatedAt = Date.now();
                
                // 서비스 상태 업데이트
                instance.services = health.services;
                
                this.emit('health_check_completed', { environmentId: id, health });
                
            } catch (error) {
                instance.health = 'unhealthy';
                instance.lastHealthCheck = Date.now();
                
                this.addEnvironmentEvent(id, 'error', `헬스 체크 실패: ${(error as Error).message}`);
                
                this.log('error', `헬스 체크 실패: ${id} - ${(error as Error).message}`);
            }
        }
    }

    private async checkEnvironmentHealth(environmentId: string): Promise<{
        overall: EnvironmentInstance['health'];
        metrics: EnvironmentInstance['metrics'];
        services: EnvironmentInstance['services'];
    }> {
        const monitor = this.monitors.get(environmentId);
        if (!monitor) {
            throw new Error('모니터가 없습니다');
        }
        
        const healthData = await monitor.checkHealth();
        
        return {
            overall: healthData.healthy ? 'healthy' : 'degraded',
            metrics: healthData.metrics,
            services: healthData.services
        };
    }

    /**
     * 비용 추적
     */
    private async updateCosts(): Promise<void> {
        if (!this.config.costTrackingEnabled) {
            return;
        }
        
        for (const [id, instance] of this.instances.entries()) {
            if (instance.status !== 'active') {
                continue;
            }
            
            try {
                const costs = await this.calculateEnvironmentCosts(id);
                instance.costs = costs;
                instance.updatedAt = Date.now();
                
                this.emit('costs_updated', { environmentId: id, costs });
                
            } catch (error) {
                this.log('error', `비용 계산 실패: ${id} - ${(error as Error).message}`);
            }
        }
    }

    private async calculateEnvironmentCosts(environmentId: string): Promise<EnvironmentInstance['costs']> {
        const environment = this.environments.get(environmentId);
        const instance = this.instances.get(environmentId);
        
        if (!environment || !instance) {
            throw new Error('환경 또는 인스턴스를 찾을 수 없습니다');
        }
        
        // 간단한 비용 계산 (실제로는 클라우드 제공업체 API 사용)
        const computeCost = this.calculateComputeCost(environment.resources.compute);
        const storageCost = this.calculateStorageCost(environment.resources.storage);
        const networkCost = this.calculateNetworkCost(environment.resources.network);
        const databaseCost = environment.resources.database.reduce((sum, db) => sum + this.calculateDatabaseCost(db), 0);
        
        const hourly = computeCost + storageCost + networkCost + databaseCost;
        const daily = hourly * 24;
        const monthly = daily * 30;
        
        return {
            current: { hourly, daily, monthly },
            accumulated: {
                thisMonth: instance.costs.accumulated.thisMonth + hourly,
                lastMonth: instance.costs.accumulated.lastMonth,
                total: instance.costs.accumulated.total + hourly
            },
            breakdown: [
                { resource: 'compute', cost: computeCost, percentage: (computeCost / hourly) * 100 },
                { resource: 'storage', cost: storageCost, percentage: (storageCost / hourly) * 100 },
                { resource: 'network', cost: networkCost, percentage: (networkCost / hourly) * 100 },
                { resource: 'database', cost: databaseCost, percentage: (databaseCost / hourly) * 100 }
            ]
        };
    }

    private calculateComputeCost(compute: EnvironmentConfig['resources']['compute']): number {
        // 간단한 컴퓨트 비용 계산
        const baseCost = 0.05; // $0.05 per hour per instance
        const cpuMultiplier = parseFloat(compute.cpu.replace(/[^0-9.]/g, '')) * 0.01;
        const memoryMultiplier = parseFloat(compute.memory.replace(/[^0-9.]/g, '')) * 0.002;
        
        return (baseCost + cpuMultiplier + memoryMultiplier) * compute.instances;
    }

    private calculateStorageCost(storage: EnvironmentConfig['resources']['storage']): number {
        const sizeGB = parseFloat(storage.size.replace(/[^0-9.]/g, ''));
        const costPerGB = storage.type === 'ssd' ? 0.001 : 0.0005; // per hour
        
        return sizeGB * costPerGB;
    }

    private calculateNetworkCost(network: EnvironmentConfig['resources']['network']): number {
        let cost = 0;
        
        if (network.loadBalancer.enabled) {
            cost += 0.025; // $0.025 per hour
        }
        
        if (network.cdn.enabled) {
            cost += 0.01; // $0.01 per hour
        }
        
        return cost;
    }

    private calculateDatabaseCost(database: EnvironmentConfig['resources']['database'][0]): number {
        const baseCost = 0.1; // $0.1 per hour per instance
        const storageGB = parseFloat(database.storage.replace(/[^0-9.]/g, ''));
        const storageCost = storageGB * 0.0005;
        
        return (baseCost + storageCost) * database.instances;
    }

    /**
     * 프로비저닝 콜백
     */
    private updateProvisioningProgress(environmentId: string, progress: { percentage: number; message: string }): void {
        const instance = this.instances.get(environmentId);
        if (!instance) {
            return;
        }
        
        this.addEnvironmentEvent(environmentId, 'created', progress.message);
        
        this.emit('provisioning_progress', { environmentId, progress });
    }

    private completeProvisioning(environmentId: string): void {
        const environment = this.environments.get(environmentId);
        const instance = this.instances.get(environmentId);
        
        if (!environment || !instance) {
            return;
        }
        
        environment.status = 'active';
        instance.status = 'active';
        instance.health = 'healthy';
        instance.updatedAt = Date.now();
        
        // 모니터 시작
        const monitor = new EnvironmentMonitor(environment);
        this.monitors.set(environmentId, monitor);
        monitor.start();
        
        this.addEnvironmentEvent(environmentId, 'started', '환경 프로비저닝 완료');
        
        this.emit('environment_ready', { environmentId, environment });
        
        this.log('info', `환경 준비 완료: ${environment.name}`);
    }

    private failProvisioning(environmentId: string, error: Error): void {
        const environment = this.environments.get(environmentId);
        const instance = this.instances.get(environmentId);
        
        if (!environment || !instance) {
            return;
        }
        
        environment.status = 'error';
        instance.status = 'error';
        instance.health = 'unhealthy';
        instance.updatedAt = Date.now();
        
        this.addEnvironmentEvent(environmentId, 'error', `프로비저닝 실패: ${error.message}`);
        
        this.emit('provisioning_failed', { environmentId, environment, error });
        
        this.log('error', `환경 프로비저닝 실패: ${environment.name} - ${error.message}`);
    }

    /**
     * 유틸리티 메소드들
     */
    private async validateEnvironmentConfig(config: EnvironmentConfig): Promise<void> {
        if (!config.name || !config.type || !config.region) {
            throw new Error('필수 필드가 누락되었습니다');
        }
        
        // 리소스 검증
        if (!config.resources.compute || !config.resources.storage) {
            throw new Error('컴퓨트 및 스토리지 설정이 필요합니다');
        }
        
        this.log('debug', `환경 설정 검증 완료: ${config.name}`);
    }

    private requiresReprovisioning(old: EnvironmentConfig, updated: EnvironmentConfig): boolean {
        return JSON.stringify(old.resources) !== JSON.stringify(updated.resources);
    }

    private async reprovisionEnvironment(environmentId: string): Promise<void> {
        this.log('info', `환경 재프로비저닝 시작: ${environmentId}`);
        
        await this.stopEnvironment(environmentId, true);
        await this.startEnvironment(environmentId);
        
        this.log('info', `환경 재프로비저닝 완료: ${environmentId}`);
    }

    private async validateTemplateParameters(template: EnvironmentTemplate, parameters: { [key: string]: any }): Promise<void> {
        for (const param of template.parameters) {
            const value = parameters[param.name];
            
            if (param.required && (value === undefined || value === null)) {
                throw new Error(`필수 매개변수가 누락됨: ${param.name}`);
            }
            
            if (value !== undefined && param.validation) {
                const validation = param.validation;
                
                if (validation.pattern && typeof value === 'string') {
                    const regex = new RegExp(validation.pattern);
                    if (!regex.test(value)) {
                        throw new Error(`매개변수 패턴 불일치: ${param.name}`);
                    }
                }
                
                if (typeof value === 'number') {
                    if (validation.min !== undefined && value < validation.min) {
                        throw new Error(`매개변수 최솟값 위반: ${param.name}`);
                    }
                    if (validation.max !== undefined && value > validation.max) {
                        throw new Error(`매개변수 최댓값 위반: ${param.name}`);
                    }
                }
                
                if (typeof value === 'string') {
                    if (validation.minLength !== undefined && value.length < validation.minLength) {
                        throw new Error(`매개변수 최소 길이 위반: ${param.name}`);
                    }
                    if (validation.maxLength !== undefined && value.length > validation.maxLength) {
                        throw new Error(`매개변수 최대 길이 위반: ${param.name}`);
                    }
                }
            }
        }
    }

    private async applyTemplateParameters(template: EnvironmentTemplate, parameters: { [key: string]: any }): Promise<Omit<EnvironmentConfig, 'id' | 'status' | 'createdAt' | 'updatedAt'>> {
        let configStr = JSON.stringify(template.defaults);
        
        // 매개변수 치환
        for (const [key, value] of Object.entries(parameters)) {
            const placeholder = `{{${key}}}`;
            configStr = configStr.replace(new RegExp(placeholder, 'g'), JSON.stringify(value));
        }
        
        return JSON.parse(configStr);
    }

    private addEnvironmentEvent(environmentId: string, type: EnvironmentInstance['events'][0]['type'], message: string, details?: any): void {
        const instance = this.instances.get(environmentId);
        if (!instance) {
            return;
        }
        
        instance.events.push({
            timestamp: Date.now(),
            type,
            message,
            details
        });
        
        // 이벤트 수 제한 (최대 100개)
        if (instance.events.length > 100) {
            instance.events.splice(0, instance.events.length - 100);
        }
        
        instance.updatedAt = Date.now();
    }

    private async encryptValue(value: string): Promise<string> {
        // 간단한 Base64 인코딩 (실제로는 적절한 암호화 사용)
        return Buffer.from(value, 'utf8').toString('base64');
    }

    private async decryptValue(value: string): Promise<string> {
        // Base64 디코딩
        return Buffer.from(value, 'base64').toString('utf8');
    }

    /**
     * 백그라운드 작업
     */
    private startBackgroundTasks(): void {
        // 헬스 체크
        this.healthCheckTimer = setInterval(() => {
            this.performHealthCheck();
        }, this.config.healthCheckInterval);
        
        // 메트릭 및 비용 업데이트
        this.metricsTimer = setInterval(() => {
            this.updateCosts();
        }, this.config.metricsUpdateInterval);
        
        // 정리 작업
        this.cleanupTimer = setInterval(() => {
            this.cleanup();
        }, this.config.cleanupInterval);
    }

    private async cleanup(): Promise<void> {
        const now = Date.now();
        let cleanedCount = 0;
        
        // 만료된 환경 정리
        for (const [id, environment] of this.environments.entries()) {
            if (environment.expiresAt && now > environment.expiresAt) {
                await this.deleteEnvironment(id, true);
                cleanedCount++;
            }
        }
        
        if (cleanedCount > 0) {
            this.log('info', `정리 완료: ${cleanedCount}개 환경 삭제`);
        }
    }

    /**
     * 조회 메소드들
     */
    getEnvironment(id: string): EnvironmentConfig | null {
        return this.environments.get(id) || null;
    }

    getEnvironments(filter?: { type?: EnvironmentType; status?: EnvironmentStatus }): EnvironmentConfig[] {
        let environments = Array.from(this.environments.values());
        
        if (filter) {
            if (filter.type) {
                environments = environments.filter(e => e.type === filter.type);
            }
            
            if (filter.status) {
                environments = environments.filter(e => e.status === filter.status);
            }
        }
        
        return environments.sort((a, b) => b.updatedAt - a.updatedAt);
    }

    getEnvironmentInstance(id: string): EnvironmentInstance | null {
        return this.instances.get(id) || null;
    }

    getTemplate(id: string): EnvironmentTemplate | null {
        return this.templates.get(id) || null;
    }

    getTemplates(filter?: { category?: EnvironmentTemplate['category']; isPublic?: boolean }): EnvironmentTemplate[] {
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
        // 모든 프로비저너 정리
        for (const [_id, provisioner] of this.provisioners.entries()) {
            provisioner.cleanup().catch(() => {});
        }
        this.provisioners.clear();
        
        // 모든 모니터 정리
        for (const [_id, monitor] of this.monitors.entries()) {
            monitor.stop();
        }
        this.monitors.clear();
        
        // 타이머 정리
        if (this.metricsTimer) {
            clearInterval(this.metricsTimer);
        }
        
        if (this.healthCheckTimer) {
            clearInterval(this.healthCheckTimer);
        }
        
        if (this.cleanupTimer) {
            clearInterval(this.cleanupTimer);
        }
        
        // 데이터 정리
        this.environments.clear();
        this.templates.clear();
        this.instances.clear();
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
 * 환경 프로비저너
 */
class EnvironmentProvisioner {
    constructor(
        private environment: EnvironmentConfig,
        private callbacks: {
            onProgress: (progress: { percentage: number; message: string }) => void;
            onComplete: () => void;
            onError: (error: Error) => void;
        }
    ) {}
    
    async provision(): Promise<void> {
        try {
            this.callbacks.onProgress({ percentage: 10, message: '리소스 계획 수립 중...' });
            await this.planResources();
            
            this.callbacks.onProgress({ percentage: 30, message: '컴퓨트 리소스 프로비저닝 중...' });
            await this.provisionCompute();
            
            this.callbacks.onProgress({ percentage: 50, message: '스토리지 프로비저닝 중...' });
            await this.provisionStorage();
            
            this.callbacks.onProgress({ percentage: 70, message: '네트워크 설정 중...' });
            await this.provisionNetwork();
            
            this.callbacks.onProgress({ percentage: 90, message: '데이터베이스 설정 중...' });
            await this.provisionDatabase();
            
            this.callbacks.onProgress({ percentage: 100, message: '프로비저닝 완료' });
            this.callbacks.onComplete();
            
        } catch (error) {
            this.callbacks.onError(error as Error);
        }
    }
    
    async start(): Promise<void> {
        // 환경 시작 로직
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    async stop(graceful: boolean): Promise<void> {
        // 환경 중지 로직
        await new Promise(resolve => setTimeout(resolve, graceful ? 2000 : 500));
    }
    
    async cleanup(): Promise<void> {
        // 리소스 정리 로직
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    async updateEnvironmentVariable(category: string, key: string, value: string): Promise<void> {
        // 환경 변수 업데이트 로직
        console.log(`Updating ${category}.${key} = ${value}`);
    }
    
    async removeEnvironmentVariable(category: string, key: string): Promise<void> {
        // 환경 변수 제거 로직
        console.log(`Removing ${category}.${key}`);
    }
    
    private async planResources(): Promise<void> {
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    private async provisionCompute(): Promise<void> {
        await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    private async provisionStorage(): Promise<void> {
        await new Promise(resolve => setTimeout(resolve, 1500));
    }
    
    private async provisionNetwork(): Promise<void> {
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    private async provisionDatabase(): Promise<void> {
        await new Promise(resolve => setTimeout(resolve, 2000));
    }
}

/**
 * 환경 모니터
 */
class EnvironmentMonitor {
    private timer?: NodeJS.Timeout;
    
    constructor(private environment: EnvironmentConfig) {}
    
    start(): void {
        this.timer = setInterval(() => {
            this.collectMetrics();
        }, 30000); // 30초마다
    }
    
    stop(): void {
        if (this.timer) {
            clearInterval(this.timer);
        }
    }
    
    async checkHealth(): Promise<{
        healthy: boolean;
        metrics: EnvironmentInstance['metrics'];
        services: EnvironmentInstance['services'];
    }> {
        // 헬스 체크 로직
        return {
            healthy: true,
            metrics: {
                uptime: Math.random() * 1000000,
                requests: {
                    total: Math.floor(Math.random() * 10000),
                    rate: Math.random() * 100,
                    errorRate: Math.random() * 5
                },
                latency: {
                    p50: Math.random() * 100,
                    p95: Math.random() * 500,
                    p99: Math.random() * 1000
                },
                availability: 95 + Math.random() * 5
            },
            services: [{
                name: 'web-service',
                type: 'http',
                status: 'running',
                version: '1.0.0',
                replicas: { desired: 3, ready: 3, available: 3 },
                endpoints: [{
                    name: 'http',
                    url: 'http://example.com',
                    type: 'http',
                    health: 'healthy'
                }]
            }]
        };
    }
    
    private collectMetrics(): void {
        // 메트릭 수집 로직
        console.log(`Collecting metrics for ${this.environment.name}`);
    }
}

/**
 * 환경 예외 클래스
 */
export class EnvironmentError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'EnvironmentError';
    }
}