/**
 * Documentation.ts
 * 자동 문서 생성 및 관리 시스템
 * 코드 분석, API 문서화, 가이드 생성, 문서 검증
 */

export type DocumentationType = 'api' | 'guide' | 'tutorial' | 'reference' | 'changelog' | 'readme' | 'architecture';
export type DocumentFormat = 'markdown' | 'html' | 'pdf' | 'json' | 'yaml' | 'openapi' | 'swagger';
export type SourceType = 'typescript' | 'javascript' | 'json' | 'yaml' | 'comment' | 'jsdoc' | 'annotation';
export type ValidationStatus = 'valid' | 'warning' | 'error' | 'outdated';

export interface DocumentationProject {
    /** 기본 정보 */
    id: string;
    name: string;
    description: string;
    version: string;
    
    /** 설정 */
    config: {
        /** 소스 설정 */
        sources: {
            /** 소스 경로 */
            paths: string[];
            
            /** 포함/제외 패턴 */
            include: string[];
            exclude: string[];
            
            /** 파일 타입별 파서 설정 */
            parsers: {
                [key: string]: {
                    enabled: boolean;
                    options: any;
                };
            };
        };
        
        /** 출력 설정 */
        output: {
            /** 출력 디렉터리 */
            directory: string;
            
            /** 생성할 문서 타입 */
            types: DocumentationType[];
            
            /** 출력 형식 */
            formats: DocumentFormat[];
            
            /** 테마 설정 */
            theme: {
                name: string;
                customCss?: string;
                logo?: string;
                colors?: { [key: string]: string };
            };
        };
        
        /** API 문서 설정 */
        api: {
            /** 자동 생성 활성화 */
            autoGenerate: boolean;
            
            /** 그룹화 규칙 */
            grouping: {
                byNamespace: boolean;
                byModule: boolean;
                byTag: boolean;
                custom: { [key: string]: string[] };
            };
            
            /** 예제 포함 */
            includeExamples: boolean;
            
            /** 타입 정보 포함 */
            includeTypes: boolean;
        };
        
        /** 가이드 설정 */
        guides: {
            /** 자동 생성 */
            autoGenerate: boolean;
            
            /** 템플릿 경로 */
            templates: string;
            
            /** 순서 */
            order: string[];
        };
        
        /** 검증 설정 */
        validation: {
            enabled: boolean;
            
            /** 링크 검증 */
            checkLinks: boolean;
            
            /** 코드 예제 실행 */
            runExamples: boolean;
            
            /** 타입 검증 */
            checkTypes: boolean;
        };
    };
    
    /** 문서 목록 */
    documents: DocumentEntry[];
    
    /** 생성 정보 */
    createdAt: number;
    updatedAt: number;
    createdBy: string;
}

export interface DocumentEntry {
    /** 기본 정보 */
    id: string;
    title: string;
    description: string;
    type: DocumentationType;
    format: DocumentFormat;
    
    /** 경로 정보 */
    sourcePath?: string;
    outputPath: string;
    
    /** 메타데이터 */
    metadata: {
        author: string;
        version: string;
        lastModified: number;
        tags: string[];
        
        /** 의존성 */
        dependencies: string[];
        
        /** 관련 문서 */
        relatedDocuments: string[];
    };
    
    /** 내용 */
    content: {
        /** 원본 내용 */
        source: string;
        
        /** 처리된 내용 */
        processed?: string;
        
        /** 섹션 구조 */
        sections: DocumentSection[];
        
        /** 목차 */
        toc: TableOfContents;
    };
    
    /** 검증 결과 */
    validation?: DocumentValidation;
    
    /** 통계 */
    stats: {
        wordCount: number;
        readingTime: number; // minutes
        complexity: number; // 1-10
        completeness: number; // percentage
    };
}

export interface DocumentSection {
    /** 기본 정보 */
    id: string;
    title: string;
    level: number; // 1-6 (H1-H6)
    
    /** 위치 */
    startLine: number;
    endLine: number;
    
    /** 내용 */
    content: string;
    
    /** 메타데이터 */
    metadata: {
        type: 'text' | 'code' | 'example' | 'api' | 'note' | 'warning';
        language?: string;
        tags: string[];
    };
    
    /** 하위 섹션 */
    subsections: DocumentSection[];
}

export interface TableOfContents {
    /** 목차 항목 */
    items: Array<{
        id: string;
        title: string;
        level: number;
        anchor: string;
        children: Array<{
            id: string;
            title: string;
            level: number;
            anchor: string;
        }>;
    }>;
    
    /** 생성 설정 */
    config: {
        maxDepth: number;
        includeNumbers: boolean;
        includeBacklinks: boolean;
    };
}

export interface DocumentValidation {
    /** 전체 상태 */
    status: ValidationStatus;
    
    /** 검증 결과 */
    results: Array<{
        type: 'link' | 'code' | 'type' | 'format' | 'structure' | 'content';
        severity: 'info' | 'warning' | 'error';
        message: string;
        location: {
            line?: number;
            column?: number;
            section?: string;
        };
        suggestion?: string;
    }>;
    
    /** 통계 */
    summary: {
        totalChecks: number;
        passed: number;
        warnings: number;
        errors: number;
        score: number; // 0-100
    };
    
    /** 검증 시간 */
    validatedAt: number;
}

export interface APIDocumentation {
    /** API 정보 */
    info: {
        name: string;
        version: string;
        description: string;
        contact?: {
            name: string;
            email: string;
            url: string;
        };
        license?: {
            name: string;
            url: string;
        };
    };
    
    /** 서버 정보 */
    servers?: Array<{
        url: string;
        description: string;
        variables?: { [key: string]: any };
    }>;
    
    /** 경로별 엔드포인트 */
    paths: {
        [path: string]: {
            [method: string]: APIEndpoint;
        };
    };
    
    /** 컴포넌트 정의 */
    components: {
        schemas: { [name: string]: APISchema };
        parameters: { [name: string]: APIParameter };
        responses: { [name: string]: APIResponse };
        examples: { [name: string]: any };
    };
    
    /** 태그 그룹 */
    tags: Array<{
        name: string;
        description: string;
        externalDocs?: {
            url: string;
            description: string;
        };
    }>;
}

export interface APIEndpoint {
    /** 기본 정보 */
    summary: string;
    description: string;
    operationId: string;
    tags: string[];
    
    /** 매개변수 */
    parameters?: APIParameter[];
    
    /** 요청 본문 */
    requestBody?: {
        description: string;
        required: boolean;
        content: {
            [mediaType: string]: {
                schema: APISchema;
                example?: any;
            };
        };
    };
    
    /** 응답 */
    responses: {
        [statusCode: string]: APIResponse;
    };
    
    /** 보안 요구사항 */
    security?: Array<{ [key: string]: string[] }>;
    
    /** 예제 */
    examples?: {
        request?: any;
        response?: any;
    };
    
    /** 사용 중단 여부 */
    deprecated?: boolean;
}

export interface APIParameter {
    /** 기본 정보 */
    name: string;
    in: 'query' | 'header' | 'path' | 'cookie';
    description: string;
    required: boolean;
    
    /** 스키마 */
    schema: APISchema;
    
    /** 예제 */
    example?: any;
    examples?: { [name: string]: any };
    
    /** 스타일 */
    style?: string;
    explode?: boolean;
}

export interface APIResponse {
    /** 설명 */
    description: string;
    
    /** 헤더 */
    headers?: {
        [name: string]: {
            description: string;
            schema: APISchema;
        };
    };
    
    /** 내용 */
    content?: {
        [mediaType: string]: {
            schema: APISchema;
            example?: any;
            examples?: { [name: string]: any };
        };
    };
    
    /** 링크 */
    links?: { [name: string]: any };
}

export interface APISchema {
    /** 타입 정보 */
    type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object' | 'null';
    format?: string;
    
    /** 제약 조건 */
    minimum?: number;
    maximum?: number;
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    
    /** 배열 정보 */
    items?: APISchema;
    minItems?: number;
    maxItems?: number;
    
    /** 객체 정보 */
    properties?: { [name: string]: APISchema };
    required?: string[];
    additionalProperties?: boolean | APISchema;
    
    /** 참조 */
    $ref?: string;
    
    /** 조합 */
    allOf?: APISchema[];
    anyOf?: APISchema[];
    oneOf?: APISchema[];
    not?: APISchema;
    
    /** 설명 */
    title?: string;
    description?: string;
    example?: any;
    default?: any;
    
    /** 사용 중단 */
    deprecated?: boolean;
}

export interface DocumentationGenerator {
    /** 프로젝트 생성 */
    createProject(name: string, config: Partial<DocumentationProject['config']>): DocumentationProject;
    
    /** 문서 생성 */
    generateDocumentation(projectId: string): Promise<DocumentEntry[]>;
    generateAPIDoc(sources: string[]): Promise<APIDocumentation>;
    
    /** 문서 검증 */
    validateDocumentation(documentId: string): Promise<DocumentValidation>;
}

export class DocumentationSystem implements DocumentationGenerator {
    private projects = new Map<string, DocumentationProject>();
    private documents = new Map<string, DocumentEntry>();
    
    private parser: SourceParser;
    private generator: ContentGenerator;
    private validator: DocumentValidator;
    private renderer: DocumentRenderer;
    
    private eventListeners: { [event: string]: Function[] } = {};
    
    constructor(private config: DocumentationConfig) {
        this.parser = new SourceParser();
        this.generator = new ContentGenerator();
        this.validator = new DocumentValidator(config.validation);
        this.renderer = new DocumentRenderer(config.rendering);
    }

    /**
     * 프로젝트 관리
     */
    createProject(name: string, config: Partial<DocumentationProject['config']> = {}): DocumentationProject {
        const projectId = this.generateId('project');
        
        const defaultConfig: DocumentationProject['config'] = {
            sources: {
                paths: ['./src'],
                include: ['**/*.ts', '**/*.js', '**/*.md'],
                exclude: ['node_modules/**', '**/*.test.*', '**/*.spec.*'],
                parsers: {
                    typescript: { enabled: true, options: {} },
                    javascript: { enabled: true, options: {} },
                    markdown: { enabled: true, options: {} },
                    jsdoc: { enabled: true, options: {} }
                }
            },
            output: {
                directory: './docs',
                types: ['api', 'guide', 'reference'],
                formats: ['markdown', 'html'],
                theme: {
                    name: 'default',
                    colors: {
                        primary: '#007acc',
                        secondary: '#666666',
                        background: '#ffffff'
                    }
                }
            },
            api: {
                autoGenerate: true,
                grouping: {
                    byNamespace: true,
                    byModule: true,
                    byTag: false,
                    custom: {}
                },
                includeExamples: true,
                includeTypes: true
            },
            guides: {
                autoGenerate: false,
                templates: './templates',
                order: ['getting-started', 'api-reference', 'examples']
            },
            validation: {
                enabled: true,
                checkLinks: true,
                runExamples: false,
                checkTypes: true
            }
        };
        
        const project: DocumentationProject = {
            id: projectId,
            name,
            description: '',
            version: '1.0.0',
            config: { ...defaultConfig, ...config },
            documents: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
            createdBy: 'system'
        };
        
        this.projects.set(projectId, project);
        
        this.emit('project_created', { project });
        
        this.log('info', `문서화 프로젝트 생성: ${name} (${projectId})`);
        
        return project;
    }

    /**
     * 문서 생성
     */
    async generateDocumentation(projectId: string): Promise<DocumentEntry[]> {
        const project = this.projects.get(projectId);
        if (!project) {
            throw new Error(`프로젝트를 찾을 수 없습니다: ${projectId}`);
        }
        
        this.log('info', `문서 생성 시작: ${project.name}`);
        
        const documents: DocumentEntry[] = [];
        
        try {
            // 소스 파일 분석
            const sources = await this.parser.parseProject(project);
            
            // 타입별 문서 생성
            for (const type of project.config.output.types) {
                const docs = await this.generateDocumentsByType(type, sources, project);
                documents.push(...docs);
            }
            
            // 프로젝트 업데이트
            project.documents = documents;
            project.updatedAt = Date.now();
            
            // 문서 저장
            for (const doc of documents) {
                this.documents.set(doc.id, doc);
            }
            
            this.emit('documentation_generated', { project, documents });
            
            this.log('info', `문서 생성 완료: ${documents.length}개 문서 생성`);
            
            return documents;
            
        } catch (error) {
            this.log('error', `문서 생성 실패: ${(error as Error).message}`);
            throw error;
        }
    }

    async generateAPIDoc(sources: string[]): Promise<APIDocumentation> {
        this.log('info', 'API 문서 생성 시작');
        
        try {
            // 소스 파일 분석
            const parsedSources = await this.parser.parseSources(sources);
            
            // API 정보 추출
            const apiInfo = this.extractAPIInfo(parsedSources);
            
            // OpenAPI 스키마 생성
            const apiDoc = await this.generator.generateAPIDocumentation(apiInfo);
            
            this.log('info', 'API 문서 생성 완료');
            
            return apiDoc;
            
        } catch (error) {
            this.log('error', `API 문서 생성 실패: ${(error as Error).message}`);
            throw error;
        }
    }

    /**
     * 문서 검증
     */
    async validateDocumentation(documentId: string): Promise<DocumentValidation> {
        const document = this.documents.get(documentId);
        if (!document) {
            throw new Error(`문서를 찾을 수 없습니다: ${documentId}`);
        }
        
        const validation = await this.validator.validate(document);
        
        // 검증 결과 저장
        document.validation = validation;
        
        this.emit('document_validated', { document, validation });
        
        return validation;
    }

    /**
     * 문서 렌더링
     */
    async renderDocument(documentId: string, format: DocumentFormat): Promise<string> {
        const document = this.documents.get(documentId);
        if (!document) {
            throw new Error(`문서를 찾을 수 없습니다: ${documentId}`);
        }
        
        return this.renderer.render(document, format);
    }

    async renderProject(projectId: string, format: DocumentFormat): Promise<{ [documentId: string]: string }> {
        const project = this.projects.get(projectId);
        if (!project) {
            throw new Error(`프로젝트를 찾을 수 없습니다: ${projectId}`);
        }
        
        const results: { [documentId: string]: string } = {};
        
        for (const document of project.documents) {
            try {
                results[document.id] = await this.renderer.render(document, format);
            } catch (error) {
                this.log('warn', `문서 렌더링 실패: ${document.id} - ${(error as Error).message}`);
            }
        }
        
        return results;
    }

    /**
     * 템플릿 관리
     */
    createTemplate(name: string, content: string, type: DocumentationType): void {
        // 템플릿 저장
        this.generator.registerTemplate(name, content, type);
        
        this.log('info', `템플릿 생성: ${name} (${type})`);
    }

    listTemplates(): Array<{ name: string; type: DocumentationType; description: string }> {
        return this.generator.listTemplates();
    }

    /**
     * 라이브 프리뷰
     */
    async startLivePreview(projectId: string, port = 3000): Promise<void> {
        const project = this.projects.get(projectId);
        if (!project) {
            throw new Error(`프로젝트를 찾을 수 없습니다: ${projectId}`);
        }
        
        // 개발 서버 시작
        const server = new PreviewServer(project, port);
        await server.start();
        
        // 파일 변경 감시
        const watcher = new FileWatcher(project.config.sources.paths);
        watcher.on('change', async (filePath: string) => {
            this.log('debug', `파일 변경 감지: ${filePath}`);
            
            try {
                // 관련 문서 재생성
                await this.regenerateAffectedDocuments(project, filePath);
                
                // 클라이언트에 변경 알림
                server.notifyChange();
                
            } catch (error) {
                this.log('error', `문서 재생성 실패: ${(error as Error).message}`);
            }
        });
        
        this.log('info', `라이브 프리뷰 시작: http://localhost:${port}`);
    }

    /**
     * 검색
     */
    searchDocuments(projectId: string, query: string): Array<{
        document: DocumentEntry;
        matches: Array<{
            section: DocumentSection;
            snippet: string;
            relevance: number;
        }>;
    }> {
        const project = this.projects.get(projectId);
        if (!project) {
            throw new Error(`프로젝트를 찾을 수 없습니다: ${projectId}`);
        }
        
        const results: Array<{
            document: DocumentEntry;
            matches: Array<{
                section: DocumentSection;
                snippet: string;
                relevance: number;
            }>;
        }> = [];
        
        const searchTerms = query.toLowerCase().split(' ').filter(term => term.length > 0);
        
        for (const document of project.documents) {
            const matches: Array<{
                section: DocumentSection;
                snippet: string;
                relevance: number;
            }> = [];
            
            // 제목 검색
            const titleMatches = this.calculateRelevance(document.title, searchTerms);
            if (titleMatches > 0) {
                matches.push({
                    section: { id: 'title', title: document.title, level: 1, startLine: 0, endLine: 0, content: document.title, metadata: { type: 'text', tags: [] }, subsections: [] },
                    snippet: document.title,
                    relevance: titleMatches * 2 // 제목은 가중치 2배
                });
            }
            
            // 내용 검색
            for (const section of document.content.sections) {
                const contentMatches = this.calculateRelevance(section.content, searchTerms);
                if (contentMatches > 0) {
                    matches.push({
                        section,
                        snippet: this.extractSnippet(section.content, searchTerms),
                        relevance: contentMatches
                    });
                }
            }
            
            if (matches.length > 0) {
                // 관련도 순으로 정렬
                matches.sort((a, b) => b.relevance - a.relevance);
                results.push({ document, matches });
            }
        }
        
        // 전체 관련도 순으로 정렬
        results.sort((a, b) => {
            const aMaxRelevance = Math.max(...a.matches.map(m => m.relevance));
            const bMaxRelevance = Math.max(...b.matches.map(m => m.relevance));
            return bMaxRelevance - aMaxRelevance;
        });
        
        return results;
    }

    /**
     * 통계
     */
    getProjectStatistics(projectId: string): {
        documents: {
            total: number;
            byType: { [type: string]: number };
            byFormat: { [format: string]: number };
        };
        content: {
            totalWords: number;
            totalSections: number;
            avgReadingTime: number;
            avgComplexity: number;
        };
        validation: {
            totalValidated: number;
            passedValidation: number;
            avgScore: number;
        };
    } {
        const project = this.projects.get(projectId);
        if (!project) {
            throw new Error(`프로젝트를 찾을 수 없습니다: ${projectId}`);
        }
        
        const documents = project.documents;
        const typeCount: { [type: string]: number } = {};
        const formatCount: { [format: string]: number } = {};
        
        let totalWords = 0;
        let totalSections = 0;
        let totalReadingTime = 0;
        let totalComplexity = 0;
        
        let totalValidated = 0;
        let passedValidation = 0;
        let totalScore = 0;
        
        for (const doc of documents) {
            // 타입별 카운트
            typeCount[doc.type] = (typeCount[doc.type] || 0) + 1;
            formatCount[doc.format] = (formatCount[doc.format] || 0) + 1;
            
            // 내용 통계
            totalWords += doc.stats.wordCount;
            totalSections += doc.content.sections.length;
            totalReadingTime += doc.stats.readingTime;
            totalComplexity += doc.stats.complexity;
            
            // 검증 통계
            if (doc.validation) {
                totalValidated++;
                if (doc.validation.status === 'valid') {
                    passedValidation++;
                }
                totalScore += doc.validation.summary.score;
            }
        }
        
        const docCount = documents.length;
        
        return {
            documents: {
                total: docCount,
                byType: typeCount,
                byFormat: formatCount
            },
            content: {
                totalWords,
                totalSections,
                avgReadingTime: docCount > 0 ? totalReadingTime / docCount : 0,
                avgComplexity: docCount > 0 ? totalComplexity / docCount : 0
            },
            validation: {
                totalValidated,
                passedValidation,
                avgScore: totalValidated > 0 ? totalScore / totalValidated : 0
            }
        };
    }

    /**
     * 데이터 접근
     */
    getProject(projectId: string): DocumentationProject | null {
        return this.projects.get(projectId) || null;
    }

    getDocument(documentId: string): DocumentEntry | null {
        return this.documents.get(documentId) || null;
    }

    listProjects(): DocumentationProject[] {
        return Array.from(this.projects.values()).sort((a, b) => b.updatedAt - a.updatedAt);
    }

    listDocuments(projectId?: string): DocumentEntry[] {
        if (projectId) {
            const project = this.projects.get(projectId);
            return project ? project.documents : [];
        }
        
        return Array.from(this.documents.values()).sort((a, b) => b.metadata.lastModified - a.metadata.lastModified);
    }

    /**
     * 프라이빗 메소드들
     */
    private async generateDocumentsByType(type: DocumentationType, sources: ParsedSource[], project: DocumentationProject): Promise<DocumentEntry[]> {
        const documents: DocumentEntry[] = [];
        
        switch (type) {
            case 'api':
                const apiDocs = await this.generator.generateAPIDocuments(sources, project.config.api);
                documents.push(...apiDocs);
                break;
                
            case 'guide':
                const guideDocs = await this.generator.generateGuideDocuments(sources, project.config.guides);
                documents.push(...guideDocs);
                break;
                
            case 'reference':
                const refDocs = await this.generator.generateReferenceDocuments(sources);
                documents.push(...refDocs);
                break;
                
            case 'readme':
                const readmeDocs = await this.generator.generateReadmeDocuments(sources);
                documents.push(...readmeDocs);
                break;
                
            case 'changelog':
                const changelogDocs = await this.generator.generateChangelogDocuments(sources);
                documents.push(...changelogDocs);
                break;
        }
        
        return documents;
    }

    private extractAPIInfo(sources: ParsedSource[]): any {
        const apiInfo = {
            endpoints: [],
            schemas: [],
            parameters: [],
            responses: []
        };
        
        for (const source of sources) {
            // API 엔드포인트 추출
            if (source.type === 'typescript' || source.type === 'javascript') {
                const endpoints = this.parser.extractEndpoints(source);
                apiInfo.endpoints.push(...endpoints);
                
                const schemas = this.parser.extractSchemas(source);
                apiInfo.schemas.push(...schemas);
            }
        }
        
        return apiInfo;
    }

    private calculateRelevance(text: string, terms: string[]): number {
        const lowerText = text.toLowerCase();
        let relevance = 0;
        
        for (const term of terms) {
            const count = (lowerText.match(new RegExp(term, 'g')) || []).length;
            relevance += count;
        }
        
        return relevance;
    }

    private extractSnippet(content: string, terms: string[], maxLength = 200): string {
        const lowerContent = content.toLowerCase();
        let bestMatch = { index: 0, score: 0 };
        
        // 검색어가 가장 많이 포함된 부분 찾기
        for (let i = 0; i < content.length - maxLength; i += 50) {
            const snippet = content.substr(i, maxLength).toLowerCase();
            let score = 0;
            
            for (const term of terms) {
                score += (snippet.match(new RegExp(term, 'g')) || []).length;
            }
            
            if (score > bestMatch.score) {
                bestMatch = { index: i, score };
            }
        }
        
        let snippet = content.substr(bestMatch.index, maxLength);
        
        // 단어 경계에서 자르기
        const lastSpace = snippet.lastIndexOf(' ');
        if (lastSpace > maxLength * 0.8) {
            snippet = snippet.substr(0, lastSpace);
        }
        
        return snippet + (bestMatch.index + snippet.length < content.length ? '...' : '');
    }

    private async regenerateAffectedDocuments(project: DocumentationProject, changedFile: string): Promise<void> {
        // 변경된 파일과 관련된 문서들 찾기
        const affectedDocuments = project.documents.filter(doc => 
            doc.sourcePath === changedFile ||
            doc.metadata.dependencies.some(dep => changedFile.includes(dep))
        );
        
        for (const document of affectedDocuments) {
            try {
                // 문서 재생성
                const updatedDoc = await this.regenerateDocument(document, project);
                
                // 문서 업데이트
                const index = project.documents.findIndex(d => d.id === document.id);
                if (index >= 0) {
                    project.documents[index] = updatedDoc;
                    this.documents.set(document.id, updatedDoc);
                }
                
            } catch (error) {
                this.log('error', `문서 재생성 실패: ${document.id} - ${(error as Error).message}`);
            }
        }
    }

    private async regenerateDocument(document: DocumentEntry, project: DocumentationProject): Promise<DocumentEntry> {
        if (!document.sourcePath) {
            return document;
        }
        
        // 소스 파일 재분석
        const sources = await this.parser.parseFiles([document.sourcePath]);
        
        // 문서 재생성
        const newDocs = await this.generateDocumentsByType(document.type, sources, project);
        
        if (newDocs.length > 0) {
            const newDoc = newDocs[0];
            newDoc.id = document.id; // ID 유지
            newDoc.metadata.lastModified = Date.now();
            return newDoc;
        }
        
        return document;
    }

    private generateId(prefix: string): string {
        return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private log(level: 'debug' | 'info' | 'warn' | 'error', message: string): void {
        console.log(`[${level.toUpperCase()}] ${new Date().toISOString()} - ${message}`);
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
}

/**
 * 문서화 설정 인터페이스
 */
export interface DocumentationConfig {
    validation: {
        enabled: boolean;
        strictMode: boolean;
    };
    
    rendering: {
        theme: string;
        customCSS?: string;
    };
    
    cache: {
        enabled: boolean;
        ttl: number; // seconds
    };
}

/**
 * 파싱된 소스 인터페이스
 */
interface ParsedSource {
    filePath: string;
    type: SourceType;
    content: string;
    ast: any;
    metadata: {
        exports: any[];
        imports: any[];
        comments: any[];
        annotations: any[];
    };
}

/**
 * 소스 파서 클래스
 */
class SourceParser {
    async parseProject(project: DocumentationProject): Promise<ParsedSource[]> {
        const allFiles: string[] = [];
        
        // 소스 경로에서 파일 수집
        for (const sourcePath of project.config.sources.paths) {
            const files = await this.collectFiles(sourcePath, project.config.sources.include, project.config.sources.exclude);
            allFiles.push(...files);
        }
        
        return this.parseSources(allFiles);
    }
    
    async parseSources(filePaths: string[]): Promise<ParsedSource[]> {
        const sources: ParsedSource[] = [];
        
        for (const filePath of filePaths) {
            try {
                const source = await this.parseFile(filePath);
                sources.push(source);
            } catch (error) {
                console.warn(`파일 파싱 실패: ${filePath} - ${(error as Error).message}`);
            }
        }
        
        return sources;
    }
    
    async parseFiles(filePaths: string[]): Promise<ParsedSource[]> {
        return this.parseSources(filePaths);
    }
    
    private async parseFile(filePath: string): Promise<ParsedSource> {
        // 실제로는 fs.readFileSync 사용
        const content = `// File: ${filePath}`;
        
        // 파일 타입 결정
        const type = this.determineSourceType(filePath);
        
        // AST 파싱 (실제로는 TypeScript Compiler API 또는 babel 사용)
        const ast = {}; // 파싱된 AST
        
        // 메타데이터 추출
        const metadata = {
            exports: [],
            imports: [],
            comments: [],
            annotations: []
        };
        
        return {
            filePath,
            type,
            content,
            ast,
            metadata
        };
    }
    
    private determineSourceType(filePath: string): SourceType {
        if (filePath.endsWith('.ts') || filePath.endsWith('.tsx')) {
            return 'typescript';
        } else if (filePath.endsWith('.js') || filePath.endsWith('.jsx')) {
            return 'javascript';
        } else if (filePath.endsWith('.json')) {
            return 'json';
        } else if (filePath.endsWith('.yaml') || filePath.endsWith('.yml')) {
            return 'yaml';
        } else if (filePath.endsWith('.md')) {
            return 'comment';
        }
        
        return 'comment';
    }
    
    private async collectFiles(basePath: string, include: string[], exclude: string[]): Promise<string[]> {
        // 실제로는 glob 패턴을 사용하여 파일 수집
        // 여기서는 간단한 예시
        return [`${basePath}/example.ts`];
    }
    
    extractEndpoints(source: ParsedSource): any[] {
        // API 엔드포인트 추출 로직
        return [];
    }
    
    extractSchemas(source: ParsedSource): any[] {
        // 스키마 추출 로직
        return [];
    }
}

/**
 * 콘텐츠 생성기 클래스
 */
class ContentGenerator {
    private templates = new Map<string, { content: string; type: DocumentationType }>();
    
    async generateAPIDocuments(sources: ParsedSource[], config: any): Promise<DocumentEntry[]> {
        const documents: DocumentEntry[] = [];
        
        // API 문서 생성 로직
        const apiDoc = this.createDocumentEntry(
            'API Reference',
            'api',
            'markdown',
            'Generated API documentation'
        );
        
        documents.push(apiDoc);
        
        return documents;
    }
    
    async generateGuideDocuments(sources: ParsedSource[], config: any): Promise<DocumentEntry[]> {
        const documents: DocumentEntry[] = [];
        
        // 가이드 문서 생성 로직
        for (const guideName of config.order) {
            const guideDoc = this.createDocumentEntry(
                guideName,
                'guide',
                'markdown',
                `Guide: ${guideName}`
            );
            
            documents.push(guideDoc);
        }
        
        return documents;
    }
    
    async generateReferenceDocuments(sources: ParsedSource[]): Promise<DocumentEntry[]> {
        const documents: DocumentEntry[] = [];
        
        // 레퍼런스 문서 생성 로직
        const refDoc = this.createDocumentEntry(
            'Reference',
            'reference',
            'markdown',
            'API reference documentation'
        );
        
        documents.push(refDoc);
        
        return documents;
    }
    
    async generateReadmeDocuments(sources: ParsedSource[]): Promise<DocumentEntry[]> {
        const documents: DocumentEntry[] = [];
        
        // README 문서 생성 로직
        const readmeDoc = this.createDocumentEntry(
            'README',
            'readme',
            'markdown',
            'Project README'
        );
        
        documents.push(readmeDoc);
        
        return documents;
    }
    
    async generateChangelogDocuments(sources: ParsedSource[]): Promise<DocumentEntry[]> {
        const documents: DocumentEntry[] = [];
        
        // CHANGELOG 문서 생성 로직
        const changelogDoc = this.createDocumentEntry(
            'CHANGELOG',
            'changelog',
            'markdown',
            'Project changelog'
        );
        
        documents.push(changelogDoc);
        
        return documents;
    }
    
    async generateAPIDocumentation(apiInfo: any): Promise<APIDocumentation> {
        // OpenAPI 스키마 생성
        return {
            info: {
                name: 'API Documentation',
                version: '1.0.0',
                description: 'Generated API documentation'
            },
            paths: {},
            components: {
                schemas: {},
                parameters: {},
                responses: {},
                examples: {}
            },
            tags: []
        };
    }
    
    registerTemplate(name: string, content: string, type: DocumentationType): void {
        this.templates.set(name, { content, type });
    }
    
    listTemplates(): Array<{ name: string; type: DocumentationType; description: string }> {
        return Array.from(this.templates.entries()).map(([name, template]) => ({
            name,
            type: template.type,
            description: `Template for ${template.type} documents`
        }));
    }
    
    private createDocumentEntry(title: string, type: DocumentationType, format: DocumentFormat, description: string): DocumentEntry {
        const docId = `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        return {
            id: docId,
            title,
            description,
            type,
            format,
            outputPath: `./${title.toLowerCase().replace(/\s+/g, '-')}.${format}`,
            metadata: {
                author: 'system',
                version: '1.0.0',
                lastModified: Date.now(),
                tags: [],
                dependencies: [],
                relatedDocuments: []
            },
            content: {
                source: `# ${title}\n\n${description}`,
                sections: [
                    {
                        id: 'header',
                        title,
                        level: 1,
                        startLine: 1,
                        endLine: 3,
                        content: `# ${title}\n\n${description}`,
                        metadata: {
                            type: 'text',
                            tags: []
                        },
                        subsections: []
                    }
                ],
                toc: {
                    items: [
                        {
                            id: 'header',
                            title,
                            level: 1,
                            anchor: '#header',
                            children: []
                        }
                    ],
                    config: {
                        maxDepth: 3,
                        includeNumbers: false,
                        includeBacklinks: true
                    }
                }
            },
            stats: {
                wordCount: description.split(' ').length,
                readingTime: 1,
                complexity: 1,
                completeness: 100
            }
        };
    }
}

/**
 * 문서 검증기 클래스
 */
class DocumentValidator {
    constructor(private config: any) {}
    
    async validate(document: DocumentEntry): Promise<DocumentValidation> {
        const results: DocumentValidation['results'] = [];
        
        // 링크 검증
        if (this.config.checkLinks) {
            const linkResults = await this.validateLinks(document);
            results.push(...linkResults);
        }
        
        // 내용 검증
        const contentResults = await this.validateContent(document);
        results.push(...contentResults);
        
        // 구조 검증
        const structureResults = await this.validateStructure(document);
        results.push(...structureResults);
        
        // 통계 계산
        const totalChecks = results.length;
        const errors = results.filter(r => r.severity === 'error').length;
        const warnings = results.filter(r => r.severity === 'warning').length;
        const passed = totalChecks - errors - warnings;
        
        const score = totalChecks > 0 ? Math.round((passed / totalChecks) * 100) : 100;
        const status: ValidationStatus = errors > 0 ? 'error' : warnings > 0 ? 'warning' : 'valid';
        
        return {
            status,
            results,
            summary: {
                totalChecks,
                passed,
                warnings,
                errors,
                score
            },
            validatedAt: Date.now()
        };
    }
    
    private async validateLinks(document: DocumentEntry): Promise<DocumentValidation['results']> {
        const results: DocumentValidation['results'] = [];
        
        // 링크 추출 및 검증
        const content = document.content.source;
        const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
        let match;
        
        while ((match = linkRegex.exec(content)) !== null) {
            const linkUrl = match[2];
            
            if (linkUrl.startsWith('http')) {
                // 외부 링크는 실제로는 HTTP 요청으로 검증
                results.push({
                    type: 'link',
                    severity: 'info',
                    message: `External link found: ${linkUrl}`,
                    location: { line: 1 }
                });
            } else {
                // 내부 링크 검증
                results.push({
                    type: 'link',
                    severity: 'info',
                    message: `Internal link found: ${linkUrl}`,
                    location: { line: 1 }
                });
            }
        }
        
        return results;
    }
    
    private async validateContent(document: DocumentEntry): Promise<DocumentValidation['results']> {
        const results: DocumentValidation['results'] = [];
        
        // 내용 검증 로직
        if (document.content.source.length < 100) {
            results.push({
                type: 'content',
                severity: 'warning',
                message: 'Document content is very short',
                location: { line: 1 },
                suggestion: 'Consider adding more detailed content'
            });
        }
        
        return results;
    }
    
    private async validateStructure(document: DocumentEntry): Promise<DocumentValidation['results']> {
        const results: DocumentValidation['results'] = [];
        
        // 구조 검증 로직
        if (document.content.sections.length === 0) {
            results.push({
                type: 'structure',
                severity: 'error',
                message: 'Document has no sections',
                location: { line: 1 },
                suggestion: 'Add at least one section to the document'
            });
        }
        
        return results;
    }
}

/**
 * 문서 렌더러 클래스
 */
class DocumentRenderer {
    constructor(private config: any) {}
    
    async render(document: DocumentEntry, format: DocumentFormat): Promise<string> {
        switch (format) {
            case 'markdown':
                return this.renderMarkdown(document);
            case 'html':
                return this.renderHTML(document);
            case 'pdf':
                return this.renderPDF(document);
            case 'json':
                return this.renderJSON(document);
            default:
                return document.content.source;
        }
    }
    
    private renderMarkdown(document: DocumentEntry): string {
        return document.content.source;
    }
    
    private renderHTML(document: DocumentEntry): string {
        // Markdown to HTML 변환
        const html = `
<!DOCTYPE html>
<html>
<head>
    <title>${document.title}</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 40px; }
        h1 { color: #333; }
        code { background: #f4f4f4; padding: 2px 4px; }
    </style>
</head>
<body>
    <h1>${document.title}</h1>
    <p>${document.description}</p>
    <div>${document.content.source.replace(/\n/g, '<br>')}</div>
</body>
</html>`;
        
        return html;
    }
    
    private renderPDF(document: DocumentEntry): string {
        // PDF 생성 (실제로는 puppeteer 등 사용)
        return `PDF content for: ${document.title}`;
    }
    
    private renderJSON(document: DocumentEntry): string {
        return JSON.stringify(document, null, 2);
    }
}

/**
 * 프리뷰 서버 클래스
 */
class PreviewServer {
    constructor(
        private project: DocumentationProject,
        private port: number
    ) {}
    
    async start(): Promise<void> {
        // HTTP 서버 시작
        console.log(`Preview server started on port ${this.port}`);
    }
    
    notifyChange(): void {
        // WebSocket으로 클라이언트에 변경 알림
        console.log('Notifying clients of changes...');
    }
}

/**
 * 파일 감시자 클래스
 */
class FileWatcher {
    private eventListeners: { [event: string]: Function[] } = {};
    
    constructor(private paths: string[]) {}
    
    on(event: string, listener: Function): void {
        if (!this.eventListeners[event]) {
            this.eventListeners[event] = [];
        }
        this.eventListeners[event].push(listener);
    }
    
    private emit(event: string, data: any): void {
        const listeners = this.eventListeners[event] || [];
        for (const listener of listeners) {
            listener(data);
        }
    }
}

/**
 * 팩토리 함수
 */
export function createDocumentationSystem(config: DocumentationConfig): DocumentationSystem {
    return new DocumentationSystem(config);
}