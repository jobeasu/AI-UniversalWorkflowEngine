/**
 * WorkflowRegistry.ts
 * 워크플로우 레지스트리 및 버전 관리
 * 워크플로우 등록, 버전 관리, 검색 기능
 */

export interface WorkflowRegistryEntry {
    id: string;
    name: string;
    category: string;
    description?: string;
    
    /** 버전 정보 */
    versions: WorkflowVersion[];
    latestVersion: string;
    defaultVersion: string;
    
    /** 상태 정보 */
    status: 'draft' | 'active' | 'deprecated' | 'archived';
    visibility: 'public' | 'private' | 'internal';
    
    /** 소유자 정보 */
    ownership: {
        owner: string;
        team: string;
        maintainers: string[];
        created: Date;
        lastModified: Date;
    };
    
    /** 통계 */
    stats: {
        totalExecutions: number;
        successfulExecutions: number;
        failedExecutions: number;
        averageExecutionTime: number;
        lastExecuted?: Date;
        popularityScore: number;
    };
    
    /** 메타데이터 */
    metadata: {
        tags: string[];
        labels: { [key: string]: string };
        documentation: string;
        changelog: string;
        dependencies: string[];
        compatibleVersions: string[];
    };
    
    /** 검색 인덱스 */
    searchIndex: {
        keywords: string[];
        fullTextIndex: string;
        semanticVector?: number[];
    };
}

export interface WorkflowVersion {
    version: string;
    definition: any; // WorkflowDefinition
    status: 'draft' | 'active' | 'deprecated' | 'archived';
    
    /** 버전 정보 */
    versionInfo: {
        major: number;
        minor: number;
        patch: number;
        prerelease?: string;
        build?: string;
        releaseDate: Date;
        deprecationDate?: Date;
        archiveDate?: Date;
    };
    
    /** 호환성 정보 */
    compatibility: {
        platformVersion: string;
        minPlatformVersion: string;
        breakingChanges: string[];
        migrationGuide?: string;
        backwardCompatible: boolean;
        forwardCompatible: boolean;
    };
    
    /** 승인 정보 */
    approval: {
        status: 'pending' | 'approved' | 'rejected';
        approver?: string;
        approvalDate?: Date;
        reviewComments?: string;
        testResults?: TestResult[];
    };
    
    /** 배포 정보 */
    deployment: {
        environments: string[];
        rolloutStrategy: 'immediate' | 'canary' | 'blue_green' | 'rolling';
        rolloutPercentage: number;
        autoRollback: boolean;
        healthChecks: string[];
    };
}

export interface TestResult {
    id: string;
    testSuite: string;
    testCase: string;
    status: 'passed' | 'failed' | 'skipped';
    duration: number;
    error?: string;
    timestamp: Date;
}

export interface WorkflowTemplate {
    id: string;
    name: string;
    category: string;
    description: string;
    
    /** 템플릿 정의 */
    template: {
        parameters: TemplateParameter[];
        variables: TemplateVariable[];
        skeleton: any; // 기본 워크플로우 구조
        examples: TemplateExample[];
    };
    
    /** 사용 정보 */
    usage: {
        timesUsed: number;
        rating: number;
        reviews: TemplateReview[];
        difficulty: 'beginner' | 'intermediate' | 'advanced' | 'expert';
    };
    
    /** 메타데이터 */
    metadata: {
        author: string;
        version: string;
        tags: string[];
        lastUpdated: Date;
        license: string;
    };
}

export interface TemplateParameter {
    name: string;
    type: 'string' | 'number' | 'boolean' | 'object' | 'array';
    description: string;
    required: boolean;
    defaultValue?: any;
    validation?: {
        pattern?: string;
        min?: number;
        max?: number;
        enum?: any[];
    };
}

export interface TemplateVariable {
    name: string;
    expression: string;
    description: string;
    type: string;
}

export interface TemplateExample {
    name: string;
    description: string;
    parameters: { [key: string]: any };
    expectedOutput: any;
}

export interface TemplateReview {
    user: string;
    rating: number;
    comment: string;
    date: Date;
    helpful: number;
}

export interface WorkflowSearchQuery {
    /** 기본 검색 */
    keywords?: string[];
    fullText?: string;
    
    /** 필터 */
    categories?: string[];
    tags?: string[];
    owners?: string[];
    status?: WorkflowRegistryEntry['status'][];
    visibility?: WorkflowRegistryEntry['visibility'][];
    
    /** 날짜 범위 */
    createdAfter?: Date;
    createdBefore?: Date;
    modifiedAfter?: Date;
    modifiedBefore?: Date;
    
    /** 통계 기반 */
    minExecutions?: number;
    maxExecutions?: number;
    minSuccessRate?: number;
    maxSuccessRate?: number;
    
    /** 정렬 */
    sortBy?: 'name' | 'created' | 'modified' | 'popularity' | 'executions' | 'success_rate';
    sortOrder?: 'asc' | 'desc';
    
    /** 페이징 */
    offset?: number;
    limit?: number;
}

export interface WorkflowSearchResult {
    entries: WorkflowRegistryEntry[];
    total: number;
    facets: {
        categories: { [category: string]: number };
        tags: { [tag: string]: number };
        owners: { [owner: string]: number };
    };
    suggestions: string[];
}

export interface RegistryConfig {
    /** 저장소 설정 */
    storage: {
        type: 'memory' | 'file' | 'database' | 'git';
        connectionString?: string;
        gitRepository?: string;
        branch?: string;
        indexing: boolean;
        caching: boolean;
    };
    
    /** 버전 관리 */
    versioning: {
        scheme: 'semantic' | 'sequential' | 'timestamp';
        autoIncrement: boolean;
        maxVersions: number;
        retentionPolicy: {
            keepLatest: number;
            keepActive: boolean;
            archiveAfterDays: number;
        };
    };
    
    /** 검색 설정 */
    search: {
        enableFullText: boolean;
        enableSemantic: boolean;
        indexingStrategy: 'immediate' | 'batch' | 'lazy';
        searchEngine: 'native' | 'elasticsearch' | 'solr';
        maxResults: number;
    };
    
    /** 승인 워크플로우 */
    approval: {
        required: boolean;
        approvers: string[];
        autoApprove: boolean;
        testingRequired: boolean;
        reviewTimeout: number; // days
    };
    
    /** 알림 설정 */
    notifications: {
        enabled: boolean;
        events: ('registered' | 'updated' | 'deprecated' | 'approved' | 'rejected')[];
        channels: ('email' | 'slack' | 'webhook')[];
        webhookUrl?: string;
    };
}

export class WorkflowRegistry {
    private config: RegistryConfig;
    private entries = new Map<string, WorkflowRegistryEntry>();
    private templates = new Map<string, WorkflowTemplate>();
    private searchIndex = new Map<string, Set<string>>();
    private storage?: RegistryStorage;
    private versionManager: VersionManager;

    constructor(config: RegistryConfig) {
        this.config = config;
        this.versionManager = new VersionManager(config.versioning);
        
        if (config.storage.type !== 'memory') {
            this.storage = new RegistryStorage(config.storage);
        }
        
        this.initializeRegistry();
    }

    /**
     * 워크플로우 등록
     */
    async registerWorkflow(
        workflowDefinition: any,
        metadata: Partial<WorkflowRegistryEntry['metadata']> = {},
        options: {
            owner?: string;
            team?: string;
            version?: string;
            autoApprove?: boolean;
        } = {}
    ): Promise<string> {
        const workflowId = workflowDefinition.id || this.generateWorkflowId();
        const version = options.version || this.versionManager.generateVersion(workflowId);
        
        const existingEntry = this.entries.get(workflowId);
        
        if (existingEntry) {
            // 새 버전 추가
            return await this.addVersion(workflowId, workflowDefinition, version, options);
        } else {
            // 새 워크플로우 등록
            return await this.createNewWorkflow(workflowId, workflowDefinition, metadata, options, version);
        }
    }

    /**
     * 워크플로우 조회
     */
    async getWorkflow(workflowId: string, version?: string): Promise<any | null> {
        const entry = this.entries.get(workflowId);
        if (!entry) {
            return null;
        }

        const targetVersion = version || entry.defaultVersion;
        const versionInfo = entry.versions.find(v => v.version === targetVersion);
        
        return versionInfo ? versionInfo.definition : null;
    }

    /**
     * 워크플로우 검색
     */
    async searchWorkflows(query: WorkflowSearchQuery): Promise<WorkflowSearchResult> {
        let candidates = Array.from(this.entries.values());

        // 기본 필터 적용
        candidates = this.applyBasicFilters(candidates, query);

        // 검색어 필터
        if (query.keywords || query.fullText) {
            candidates = await this.applySearchFilters(candidates, query);
        }

        // 통계 기반 필터
        candidates = this.applyStatisticsFilters(candidates, query);

        // 정렬
        candidates = this.sortResults(candidates, query.sortBy, query.sortOrder);

        // 페이징
        const offset = query.offset || 0;
        const limit = query.limit || this.config.search.maxResults;
        const paginatedResults = candidates.slice(offset, offset + limit);

        // 패싯 계산
        const facets = this.calculateFacets(candidates);

        // 검색 제안
        const suggestions = await this.generateSuggestions(query);

        return {
            entries: paginatedResults,
            total: candidates.length,
            facets,
            suggestions
        };
    }

    /**
     * 워크플로우 업데이트
     */
    async updateWorkflow(
        workflowId: string,
        updates: Partial<WorkflowRegistryEntry>,
        version?: string
    ): Promise<boolean> {
        const entry = this.entries.get(workflowId);
        if (!entry) {
            return false;
        }

        if (version) {
            // 특정 버전 업데이트
            const versionInfo = entry.versions.find(v => v.version === version);
            if (!versionInfo) {
                return false;
            }
            
            if (updates.metadata) {
                Object.assign(entry.metadata, updates.metadata);
            }
        } else {
            // 엔트리 정보 업데이트
            Object.assign(entry, updates);
        }

        entry.ownership.lastModified = new Date();
        
        if (this.storage) {
            await this.storage.saveEntry(entry);
        }

        // 검색 인덱스 업데이트
        this.updateSearchIndex(entry);

        return true;
    }

    /**
     * 워크플로우 버전 관리
     */
    async promoteVersion(workflowId: string, version: string): Promise<boolean> {
        const entry = this.entries.get(workflowId);
        if (!entry) {
            return false;
        }

        const versionInfo = entry.versions.find(v => v.version === version);
        if (!versionInfo || versionInfo.status !== 'draft') {
            return false;
        }

        // 승인 프로세스
        if (this.config.approval.required && !this.config.approval.autoApprove) {
            versionInfo.approval = {
                status: 'pending',
                approvalDate: new Date()
            };
            
            // 승인자에게 알림 전송
            await this.notifyApprovers(workflowId, version);
            return true;
        }

        // 자동 승인
        await this.approveVersion(workflowId, version);
        return true;
    }

    /**
     * 버전 승인
     */
    async approveVersion(workflowId: string, version: string, approver?: string): Promise<boolean> {
        const entry = this.entries.get(workflowId);
        if (!entry) {
            return false;
        }

        const versionInfo = entry.versions.find(v => v.version === version);
        if (!versionInfo) {
            return false;
        }

        versionInfo.status = 'active';
        versionInfo.approval = {
            status: 'approved',
            approver: approver || 'system',
            approvalDate: new Date()
        };

        // 기본 버전으로 설정
        entry.defaultVersion = version;
        entry.latestVersion = version;
        entry.status = 'active';

        if (this.storage) {
            await this.storage.saveEntry(entry);
        }

        await this.notifyVersionApproved(workflowId, version);
        return true;
    }

    /**
     * 워크플로우 폐기
     */
    async deprecateWorkflow(
        workflowId: string, 
        version?: string,
        reason?: string
    ): Promise<boolean> {
        const entry = this.entries.get(workflowId);
        if (!entry) {
            return false;
        }

        if (version) {
            // 특정 버전 폐기
            const versionInfo = entry.versions.find(v => v.version === version);
            if (!versionInfo) {
                return false;
            }
            
            versionInfo.status = 'deprecated';
            versionInfo.versionInfo.deprecationDate = new Date();
            
        } else {
            // 전체 워크플로우 폐기
            entry.status = 'deprecated';
            entry.versions.forEach(v => {
                v.status = 'deprecated';
                v.versionInfo.deprecationDate = new Date();
            });
        }

        if (this.storage) {
            await this.storage.saveEntry(entry);
        }

        await this.notifyWorkflowDeprecated(workflowId, version, reason);
        return true;
    }

    /**
     * 템플릿 관리
     */
    async registerTemplate(template: Omit<WorkflowTemplate, 'usage'>): Promise<string> {
        const templateId = template.id || `template_${Date.now()}`;
        
        const fullTemplate: WorkflowTemplate = {
            ...template,
            id: templateId,
            usage: {
                timesUsed: 0,
                rating: 0,
                reviews: [],
                difficulty: 'beginner'
            }
        };

        this.templates.set(templateId, fullTemplate);
        
        if (this.storage) {
            await this.storage.saveTemplate(fullTemplate);
        }

        return templateId;
    }

    /**
     * 템플릿으로부터 워크플로우 생성
     */
    async createFromTemplate(
        templateId: string,
        parameters: { [key: string]: any },
        workflowName: string
    ): Promise<string | null> {
        const template = this.templates.get(templateId);
        if (!template) {
            return null;
        }

        // 템플릿 사용 횟수 증가
        template.usage.timesUsed++;

        // 파라미터 검증
        const validation = this.validateTemplateParameters(template, parameters);
        if (!validation.valid) {
            throw new Error(`템플릿 파라미터 오류: ${validation.errors.join(', ')}`);
        }

        // 워크플로우 생성
        const workflowDefinition = this.generateWorkflowFromTemplate(
            template,
            parameters,
            workflowName
        );

        // 워크플로우 등록
        const workflowId = await this.registerWorkflow(workflowDefinition);

        if (this.storage) {
            await this.storage.saveTemplate(template);
        }

        return workflowId;
    }

    /**
     * 통계 업데이트
     */
    async updateExecutionStats(
        workflowId: string,
        success: boolean,
        executionTime: number
    ): Promise<void> {
        const entry = this.entries.get(workflowId);
        if (!entry) {
            return;
        }

        entry.stats.totalExecutions++;
        
        if (success) {
            entry.stats.successfulExecutions++;
        } else {
            entry.stats.failedExecutions++;
        }

        // 평균 실행 시간 업데이트
        const currentAvg = entry.stats.averageExecutionTime;
        const totalExec = entry.stats.totalExecutions;
        entry.stats.averageExecutionTime = 
            (currentAvg * (totalExec - 1) + executionTime) / totalExec;

        entry.stats.lastExecuted = new Date();

        // 인기도 점수 계산
        entry.stats.popularityScore = this.calculatePopularityScore(entry.stats);

        if (this.storage) {
            await this.storage.saveEntry(entry);
        }
    }

    /**
     * 전체 통계 조회
     */
    getRegistryStats(): {
        totalWorkflows: number;
        activeWorkflows: number;
        totalVersions: number;
        totalExecutions: number;
        averageSuccessRate: number;
        topCategories: { [category: string]: number };
        recentActivity: { date: Date; action: string; workflowId: string }[];
    } {
        const entries = Array.from(this.entries.values());
        
        const totalVersions = entries.reduce((sum, entry) => sum + entry.versions.length, 0);
        const totalExecutions = entries.reduce((sum, entry) => sum + entry.stats.totalExecutions, 0);
        const totalSuccessful = entries.reduce((sum, entry) => sum + entry.stats.successfulExecutions, 0);
        
        const topCategories: { [category: string]: number } = {};
        entries.forEach(entry => {
            topCategories[entry.category] = (topCategories[entry.category] || 0) + 1;
        });

        return {
            totalWorkflows: entries.length,
            activeWorkflows: entries.filter(e => e.status === 'active').length,
            totalVersions,
            totalExecutions,
            averageSuccessRate: totalExecutions > 0 ? totalSuccessful / totalExecutions : 0,
            topCategories,
            recentActivity: [] // 실제 구현에서는 활동 로그 관리
        };
    }

    /**
     * 프라이빗 메소드들
     */

    private async initializeRegistry(): Promise<void> {
        if (this.storage) {
            const entries = await this.storage.loadAllEntries();
            entries.forEach(entry => {
                this.entries.set(entry.id, entry);
                this.updateSearchIndex(entry);
            });

            const templates = await this.storage.loadAllTemplates();
            templates.forEach(template => {
                this.templates.set(template.id, template);
            });
        }
    }

    private generateWorkflowId(): string {
        return `workflow_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private async createNewWorkflow(
        workflowId: string,
        workflowDefinition: any,
        metadata: Partial<WorkflowRegistryEntry['metadata']>,
        options: any,
        version: string
    ): Promise<string> {
        const workflowVersion: WorkflowVersion = {
            version,
            definition: workflowDefinition,
            status: this.config.approval.required ? 'draft' : 'active',
            versionInfo: {
                ...this.parseVersion(version),
                releaseDate: new Date()
            },
            compatibility: {
                platformVersion: '1.0.0',
                minPlatformVersion: '1.0.0',
                breakingChanges: [],
                backwardCompatible: true,
                forwardCompatible: true
            },
            approval: {
                status: this.config.approval.autoApprove ? 'approved' : 'pending'
            },
            deployment: {
                environments: ['development'],
                rolloutStrategy: 'immediate',
                rolloutPercentage: 100,
                autoRollback: false,
                healthChecks: []
            }
        };

        const entry: WorkflowRegistryEntry = {
            id: workflowId,
            name: workflowDefinition.name || workflowId,
            category: workflowDefinition.category || 'general',
            description: workflowDefinition.description,
            versions: [workflowVersion],
            latestVersion: version,
            defaultVersion: version,
            status: this.config.approval.required ? 'draft' : 'active',
            visibility: 'private',
            ownership: {
                owner: options.owner || 'unknown',
                team: options.team || 'default',
                maintainers: [],
                created: new Date(),
                lastModified: new Date()
            },
            stats: {
                totalExecutions: 0,
                successfulExecutions: 0,
                failedExecutions: 0,
                averageExecutionTime: 0,
                popularityScore: 0
            },
            metadata: {
                tags: [],
                labels: {},
                documentation: '',
                changelog: '',
                dependencies: [],
                compatibleVersions: [],
                ...metadata
            },
            searchIndex: {
                keywords: [],
                fullTextIndex: ''
            }
        };

        // 검색 인덱스 생성
        this.updateSearchIndex(entry);

        this.entries.set(workflowId, entry);
        
        if (this.storage) {
            await this.storage.saveEntry(entry);
        }

        return workflowId;
    }

    private async addVersion(
        workflowId: string,
        workflowDefinition: any,
        version: string,
        options: any
    ): Promise<string> {
        const entry = this.entries.get(workflowId)!;
        
        // 버전 중복 확인
        if (entry.versions.some(v => v.version === version)) {
            throw new Error(`버전이 이미 존재함: ${version}`);
        }

        const workflowVersion: WorkflowVersion = {
            version,
            definition: workflowDefinition,
            status: this.config.approval.required ? 'draft' : 'active',
            versionInfo: {
                ...this.parseVersion(version),
                releaseDate: new Date()
            },
            compatibility: {
                platformVersion: '1.0.0',
                minPlatformVersion: '1.0.0',
                breakingChanges: [],
                backwardCompatible: true,
                forwardCompatible: true
            },
            approval: {
                status: this.config.approval.autoApprove ? 'approved' : 'pending'
            },
            deployment: {
                environments: ['development'],
                rolloutStrategy: 'immediate',
                rolloutPercentage: 100,
                autoRollback: false,
                healthChecks: []
            }
        };

        entry.versions.push(workflowVersion);
        entry.latestVersion = version;
        
        if (!this.config.approval.required || this.config.approval.autoApprove) {
            entry.defaultVersion = version;
        }

        entry.ownership.lastModified = new Date();
        
        if (this.storage) {
            await this.storage.saveEntry(entry);
        }

        return workflowId;
    }

    private parseVersion(version: string): {
        major: number;
        minor: number;
        patch: number;
        prerelease?: string;
        build?: string;
    } {
        // 간단한 시맨틱 버전 파싱
        const parts = version.split('.');
        return {
            major: parseInt(parts[0] || '1', 10),
            minor: parseInt(parts[1] || '0', 10),
            patch: parseInt(parts[2] || '0', 10)
        };
    }

    private applyBasicFilters(
        candidates: WorkflowRegistryEntry[], 
        query: WorkflowSearchQuery
    ): WorkflowRegistryEntry[] {
        let filtered = candidates;

        if (query.categories && query.categories.length > 0) {
            filtered = filtered.filter(entry => 
                query.categories!.includes(entry.category)
            );
        }

        if (query.tags && query.tags.length > 0) {
            filtered = filtered.filter(entry =>
                query.tags!.some(tag => entry.metadata.tags.includes(tag))
            );
        }

        if (query.owners && query.owners.length > 0) {
            filtered = filtered.filter(entry =>
                query.owners!.includes(entry.ownership.owner)
            );
        }

        if (query.status && query.status.length > 0) {
            filtered = filtered.filter(entry =>
                query.status!.includes(entry.status)
            );
        }

        if (query.visibility && query.visibility.length > 0) {
            filtered = filtered.filter(entry =>
                query.visibility!.includes(entry.visibility)
            );
        }

        // 날짜 필터
        if (query.createdAfter) {
            filtered = filtered.filter(entry =>
                entry.ownership.created >= query.createdAfter!
            );
        }

        if (query.createdBefore) {
            filtered = filtered.filter(entry =>
                entry.ownership.created <= query.createdBefore!
            );
        }

        return filtered;
    }

    private async applySearchFilters(
        candidates: WorkflowRegistryEntry[],
        query: WorkflowSearchQuery
    ): Promise<WorkflowRegistryEntry[]> {
        if (!query.keywords && !query.fullText) {
            return candidates;
        }

        const searchTerms = [
            ...(query.keywords || []),
            ...(query.fullText ? query.fullText.split(/\s+/) : [])
        ];

        return candidates.filter(entry => {
            const searchableText = [
                entry.name,
                entry.description || '',
                entry.category,
                ...entry.metadata.tags,
                entry.searchIndex.fullTextIndex
            ].join(' ').toLowerCase();

            return searchTerms.some(term => 
                searchableText.includes(term.toLowerCase())
            );
        });
    }

    private applyStatisticsFilters(
        candidates: WorkflowRegistryEntry[],
        query: WorkflowSearchQuery
    ): WorkflowRegistryEntry[] {
        let filtered = candidates;

        if (query.minExecutions !== undefined) {
            filtered = filtered.filter(entry =>
                entry.stats.totalExecutions >= query.minExecutions!
            );
        }

        if (query.maxExecutions !== undefined) {
            filtered = filtered.filter(entry =>
                entry.stats.totalExecutions <= query.maxExecutions!
            );
        }

        if (query.minSuccessRate !== undefined) {
            filtered = filtered.filter(entry => {
                const successRate = entry.stats.totalExecutions > 0
                    ? entry.stats.successfulExecutions / entry.stats.totalExecutions
                    : 0;
                return successRate >= query.minSuccessRate!;
            });
        }

        if (query.maxSuccessRate !== undefined) {
            filtered = filtered.filter(entry => {
                const successRate = entry.stats.totalExecutions > 0
                    ? entry.stats.successfulExecutions / entry.stats.totalExecutions
                    : 0;
                return successRate <= query.maxSuccessRate!;
            });
        }

        return filtered;
    }

    private sortResults(
        results: WorkflowRegistryEntry[],
        sortBy: WorkflowSearchQuery['sortBy'] = 'popularity',
        sortOrder: WorkflowSearchQuery['sortOrder'] = 'desc'
    ): WorkflowRegistryEntry[] {
        const multiplier = sortOrder === 'desc' ? -1 : 1;

        return results.sort((a, b) => {
            let comparison = 0;

            switch (sortBy) {
                case 'name':
                    comparison = a.name.localeCompare(b.name);
                    break;
                case 'created':
                    comparison = a.ownership.created.getTime() - b.ownership.created.getTime();
                    break;
                case 'modified':
                    comparison = a.ownership.lastModified.getTime() - b.ownership.lastModified.getTime();
                    break;
                case 'popularity':
                    comparison = a.stats.popularityScore - b.stats.popularityScore;
                    break;
                case 'executions':
                    comparison = a.stats.totalExecutions - b.stats.totalExecutions;
                    break;
                case 'success_rate':
                    const aRate = a.stats.totalExecutions > 0
                        ? a.stats.successfulExecutions / a.stats.totalExecutions
                        : 0;
                    const bRate = b.stats.totalExecutions > 0
                        ? b.stats.successfulExecutions / b.stats.totalExecutions
                        : 0;
                    comparison = aRate - bRate;
                    break;
            }

            return comparison * multiplier;
        });
    }

    private calculateFacets(results: WorkflowRegistryEntry[]): {
        categories: { [category: string]: number };
        tags: { [tag: string]: number };
        owners: { [owner: string]: number };
    } {
        const facets = {
            categories: {} as { [category: string]: number },
            tags: {} as { [tag: string]: number },
            owners: {} as { [owner: string]: number }
        };

        results.forEach(entry => {
            // 카테고리 패싯
            facets.categories[entry.category] = 
                (facets.categories[entry.category] || 0) + 1;

            // 태그 패싯
            entry.metadata.tags.forEach(tag => {
                facets.tags[tag] = (facets.tags[tag] || 0) + 1;
            });

            // 소유자 패싯
            facets.owners[entry.ownership.owner] = 
                (facets.owners[entry.ownership.owner] || 0) + 1;
        });

        return facets;
    }

    private async generateSuggestions(query: WorkflowSearchQuery): Promise<string[]> {
        // 간단한 제안 생성 (실제로는 더 정교한 알고리즘 필요)
        const allEntries = Array.from(this.entries.values());
        const suggestions = new Set<string>();

        if (query.fullText) {
            const searchTerm = query.fullText.toLowerCase();
            allEntries.forEach(entry => {
                if (entry.name.toLowerCase().includes(searchTerm)) {
                    suggestions.add(entry.name);
                }
                entry.metadata.tags.forEach(tag => {
                    if (tag.toLowerCase().includes(searchTerm)) {
                        suggestions.add(tag);
                    }
                });
            });
        }

        return Array.from(suggestions).slice(0, 10);
    }

    private updateSearchIndex(entry: WorkflowRegistryEntry): void {
        // 키워드 추출
        const keywords = [
            entry.name,
            entry.category,
            ...entry.metadata.tags,
            entry.ownership.owner,
            entry.ownership.team
        ].filter(Boolean);

        // 전체 텍스트 인덱스
        const fullTextIndex = [
            entry.name,
            entry.description || '',
            entry.category,
            ...entry.metadata.tags,
            entry.metadata.documentation
        ].join(' ');

        entry.searchIndex = {
            keywords,
            fullTextIndex
        };

        // 역방향 인덱스 업데이트
        keywords.forEach(keyword => {
            if (!this.searchIndex.has(keyword)) {
                this.searchIndex.set(keyword, new Set());
            }
            this.searchIndex.get(keyword)!.add(entry.id);
        });
    }

    private validateTemplateParameters(
        template: WorkflowTemplate,
        parameters: { [key: string]: any }
    ): { valid: boolean; errors: string[] } {
        const errors: string[] = [];

        template.template.parameters.forEach(param => {
            const value = parameters[param.name];

            if (param.required && (value === undefined || value === null)) {
                errors.push(`필수 파라미터 누락: ${param.name}`);
                return;
            }

            if (value !== undefined && param.validation) {
                // 타입 검증
                if (param.type === 'number' && typeof value !== 'number') {
                    errors.push(`파라미터 타입 오류: ${param.name}는 숫자여야 합니다`);
                }
                if (param.type === 'string' && typeof value !== 'string') {
                    errors.push(`파라미터 타입 오류: ${param.name}는 문자열이어야 합니다`);
                }
                if (param.type === 'boolean' && typeof value !== 'boolean') {
                    errors.push(`파라미터 타입 오류: ${param.name}는 불린값이어야 합니다`);
                }

                // 값 범위 검증
                if (param.validation.min !== undefined && value < param.validation.min) {
                    errors.push(`파라미터 값 오류: ${param.name}는 ${param.validation.min} 이상이어야 합니다`);
                }
                if (param.validation.max !== undefined && value > param.validation.max) {
                    errors.push(`파라미터 값 오류: ${param.name}는 ${param.validation.max} 이하여야 합니다`);
                }

                // 정규식 검증
                if (param.validation.pattern && typeof value === 'string') {
                    const regex = new RegExp(param.validation.pattern);
                    if (!regex.test(value)) {
                        errors.push(`파라미터 형식 오류: ${param.name}는 패턴 ${param.validation.pattern}와 일치해야 합니다`);
                    }
                }

                // 열거값 검증
                if (param.validation.enum && !param.validation.enum.includes(value)) {
                    errors.push(`파라미터 값 오류: ${param.name}는 [${param.validation.enum.join(', ')}] 중 하나여야 합니다`);
                }
            }
        });

        return {
            valid: errors.length === 0,
            errors
        };
    }

    private generateWorkflowFromTemplate(
        template: WorkflowTemplate,
        parameters: { [key: string]: any },
        workflowName: string
    ): any {
        let workflowDefinition = JSON.parse(JSON.stringify(template.template.skeleton));

        // 파라미터 치환
        const parameterMap = { ...parameters, workflowName };
        workflowDefinition = this.replaceTemplateVariables(workflowDefinition, parameterMap);

        // 변수 계산
        template.template.variables.forEach(variable => {
            parameterMap[variable.name] = this.evaluateExpression(variable.expression, parameterMap);
        });

        // 최종 치환
        workflowDefinition = this.replaceTemplateVariables(workflowDefinition, parameterMap);

        // 기본 정보 설정
        workflowDefinition.name = workflowName;
        workflowDefinition.id = this.generateWorkflowId();

        return workflowDefinition;
    }

    private replaceTemplateVariables(obj: any, variables: { [key: string]: any }): any {
        if (typeof obj === 'string') {
            return obj.replace(/\{\{(\w+)\}\}/g, (match, varName) => {
                return variables[varName] !== undefined ? variables[varName] : match;
            });
        }

        if (Array.isArray(obj)) {
            return obj.map(item => this.replaceTemplateVariables(item, variables));
        }

        if (obj && typeof obj === 'object') {
            const result: any = {};
            for (const [key, value] of Object.entries(obj)) {
                result[key] = this.replaceTemplateVariables(value, variables);
            }
            return result;
        }

        return obj;
    }

    private evaluateExpression(expression: string, context: { [key: string]: any }): any {
        try {
            // 간단한 표현식 평가 (실제로는 안전한 평가기 필요)
            const func = new Function(...Object.keys(context), `return ${expression}`);
            return func(...Object.values(context));
        } catch (error) {
            console.error('표현식 평가 오류:', expression, error);
            return undefined;
        }
    }

    private calculatePopularityScore(stats: WorkflowRegistryEntry['stats']): number {
        const executionWeight = Math.min(stats.totalExecutions / 100, 1); // 최대 1점
        const successRateWeight = stats.totalExecutions > 0 
            ? stats.successfulExecutions / stats.totalExecutions 
            : 0; // 최대 1점
        const recentWeight = stats.lastExecuted 
            ? Math.max(0, 1 - (Date.now() - stats.lastExecuted.getTime()) / (30 * 24 * 60 * 60 * 1000))
            : 0; // 30일 기준, 최대 1점

        return (executionWeight + successRateWeight + recentWeight) / 3 * 100;
    }

    private async notifyApprovers(workflowId: string, version: string): Promise<void> {
        if (this.config.notifications.enabled) {
            console.log(`승인 요청: ${workflowId}:${version}`);
        }
    }

    private async notifyVersionApproved(workflowId: string, version: string): Promise<void> {
        if (this.config.notifications.enabled) {
            console.log(`버전 승인: ${workflowId}:${version}`);
        }
    }

    private async notifyWorkflowDeprecated(workflowId: string, version?: string, reason?: string): Promise<void> {
        if (this.config.notifications.enabled) {
            console.log(`워크플로우 폐기: ${workflowId}${version ? ':' + version : ''} - ${reason}`);
        }
    }
}

/**
 * 버전 관리자
 */
class VersionManager {
    private config: RegistryConfig['versioning'];
    private versionCounters = new Map<string, number>();

    constructor(config: RegistryConfig['versioning']) {
        this.config = config;
    }

    generateVersion(workflowId: string): string {
        switch (this.config.scheme) {
            case 'sequential':
                const counter = this.versionCounters.get(workflowId) || 0;
                const newCounter = counter + 1;
                this.versionCounters.set(workflowId, newCounter);
                return newCounter.toString();

            case 'timestamp':
                return Date.now().toString();

            case 'semantic':
            default:
                return '1.0.0';
        }
    }
}

/**
 * 레지스트리 저장소
 */
class RegistryStorage {
    private config: RegistryConfig['storage'];

    constructor(config: RegistryConfig['storage']) {
        this.config = config;
    }

    async saveEntry(entry: WorkflowRegistryEntry): Promise<void> {
        // 엔트리 저장 구현
        console.log(`엔트리 저장: ${entry.id}`);
    }

    async loadAllEntries(): Promise<WorkflowRegistryEntry[]> {
        // 모든 엔트리 로드 구현
        return [];
    }

    async saveTemplate(template: WorkflowTemplate): Promise<void> {
        // 템플릿 저장 구현
        console.log(`템플릿 저장: ${template.id}`);
    }

    async loadAllTemplates(): Promise<WorkflowTemplate[]> {
        // 모든 템플릿 로드 구현
        return [];
    }
}