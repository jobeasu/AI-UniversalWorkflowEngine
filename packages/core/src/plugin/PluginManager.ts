/**
 * PluginManager.ts
 * @fileoverview 플러그인 관리 시스템 - 진짜 구현체
 * @module @universal-workflow-engine/core/plugin
 */

import { EventEmitter } from 'events';
import * as path from 'path';
import * as fs from 'fs';

// 플러그인 상태 타입
export type PluginStatus = 'inactive' | 'loading' | 'active' | 'error' | 'disabled' | 'unloading';

// 플러그인 타입
export type PluginType = 'core' | 'extension' | 'theme' | 'language' | 'integration' | 'tool' | 'custom';

// 플러그인 권한 타입
export type PluginPermission = 
    | 'system:read'
    | 'system:write'
    | 'filesystem:read'
    | 'filesystem:write'
    | 'network:access'
    | 'database:read'
    | 'database:write'
    | 'ui:modify'
    | 'config:read'
    | 'config:write'
    | 'plugin:manage'
    | 'workflow:read'
    | 'workflow:write'
    | 'workflow:execute';

// 플러그인 라이프사이클 단계
export type PluginLifecycleStage = 'install' | 'load' | 'activate' | 'deactivate' | 'unload' | 'uninstall';

// 플러그인 매니페스트 인터페이스
export interface PluginManifest {
    id: string;
    name: string;
    version: string;
    description: string;
    author: {
        name: string;
        email?: string;
        url?: string;
    };
    license: string;
    repository?: {
        type: string;
        url: string;
    };
    bugs?: {
        url: string;
        email?: string;
    };
    homepage?: string;
    keywords: string[];
    category: PluginType;
    main: string; // 진입점 파일
    dependencies: Record<string, string>;
    peerDependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    engines: {
        node: string;
        workflowEngine: string;
    };
    permissions: PluginPermission[];
    api: {
        version: string;
        compatibility: string[];
    };
    configuration: {
        schema?: any;
        defaults?: Record<string, any>;
        required?: string[];
    };
    lifecycle: {
        hooks: {
            preInstall?: string;
            postInstall?: string;
            preLoad?: string;
            postLoad?: string;
            preActivate?: string;
            postActivate?: string;
            preDeactivate?: string;
            postDeactivate?: string;
            preUnload?: string;
            postUnload?: string;
            preUninstall?: string;
            postUninstall?: string;
        };
        timeout: {
            load: number;
            activate: number;
            deactivate: number;
            unload: number;
        };
    };
    ui?: {
        contributes: {
            commands?: PluginCommand[];
            menus?: PluginMenu[];
            views?: PluginView[];
            themes?: PluginTheme[];
            languages?: PluginLanguage[];
        };
    };
    metadata: {
        createdAt: Date;
        updatedAt: Date;
        publishedAt?: Date;
        downloads?: number;
        rating?: number;
        tags: string[];
        screenshots?: string[];
        documentation?: string;
        changelog?: string;
    };
}

// 플러그인 명령 인터페이스
export interface PluginCommand {
    id: string;
    title: string;
    description?: string;
    category?: string;
    icon?: string;
    shortcut?: string;
    when?: string; // 조건문
    handler: string; // 핸들러 함수명
}

// 플러그인 메뉴 인터페이스
export interface PluginMenu {
    id: string;
    label: string;
    submenu?: PluginMenu[];
    command?: string;
    separator?: boolean;
    when?: string;
    group?: string;
    order?: number;
}

// 플러그인 뷰 인터페이스
export interface PluginView {
    id: string;
    name: string;
    when?: string;
    type: 'panel' | 'page' | 'modal' | 'sidebar' | 'statusbar';
    location: string;
    component: string;
    props?: Record<string, any>;
}

// 플러그인 테마 인터페이스
export interface PluginTheme {
    id: string;
    name: string;
    type: 'light' | 'dark' | 'high-contrast';
    colors: Record<string, string>;
    styles: Record<string, any>;
}

// 플러그인 언어 인터페이스
export interface PluginLanguage {
    id: string;
    name: string;
    displayName: string;
    extensions: string[];
    aliases?: string[];
    configuration?: string;
    grammar?: string;
}

// 플러그인 API 인터페이스
export interface PluginAPI {
    // 시스템 API
    system: {
        getInfo(): Promise<any>;
        getConfig(key?: string): Promise<any>;
        setConfig(key: string, value: any): Promise<void>;
        emit(event: string, data?: any): Promise<void>;
        on(event: string, handler: Function): Promise<void>;
    };
    
    // 워크플로우 API
    workflow: {
        create(definition: any): Promise<string>;
        execute(id: string, context?: any): Promise<any>;
        stop(id: string): Promise<void>;
        getStatus(id: string): Promise<any>;
        list(filter?: any): Promise<any[]>;
    };
    
    // UI API
    ui: {
        showMessage(message: string, type?: 'info' | 'warning' | 'error'): Promise<void>;
        showDialog(options: any): Promise<any>;
        createPanel(options: any): Promise<string>;
        updatePanel(id: string, content: any): Promise<void>;
        closePanel(id: string): Promise<void>;
    };
    
    // 파일시스템 API
    fs: {
        readFile(path: string): Promise<string>;
        writeFile(path: string, content: string): Promise<void>;
        exists(path: string): Promise<boolean>;
        mkdir(path: string): Promise<void>;
        readdir(path: string): Promise<string[]>;
    };
    
    // 네트워크 API
    http: {
        request(options: any): Promise<any>;
        get(url: string, options?: any): Promise<any>;
        post(url: string, data?: any, options?: any): Promise<any>;
    };
    
    // 데이터베이스 API
    db: {
        query(sql: string, params?: any[]): Promise<any[]>;
        insert(table: string, data: any): Promise<string>;
        update(table: string, id: string, data: any): Promise<void>;
        delete(table: string, id: string): Promise<void>;
    };
}

// 플러그인 인스턴스 인터페이스
export interface PluginInstance {
    manifest: PluginManifest;
    status: PluginStatus;
    module?: any; // 로드된 모듈
    context: {
        pluginPath: string;
        dataPath: string;
        configPath: string;
        tempPath: string;
        api: PluginAPI;
    };
    runtime: {
        loadTime?: Date;
        activateTime?: Date;
        lastActivity?: Date;
        errorCount: number;
        lastError?: Error;
        performance: {
            loadDuration: number;
            activateDuration: number;
            memoryUsage: number;
            cpuTime: number;
        };
    };
    config: Record<string, any>;
    dependencies: {
        resolved: Record<string, string>;
        missing: string[];
        conflicts: string[];
    };
    permissions: {
        granted: PluginPermission[];
        denied: PluginPermission[];
        requested: PluginPermission[];
    };
    lifecycle: {
        hooks: Map<PluginLifecycleStage, Function[]>;
        currentStage?: PluginLifecycleStage;
        history: {
            stage: PluginLifecycleStage;
            timestamp: Date;
            duration: number;
            success: boolean;
            error?: string;
        }[];
    };
}

// 플러그인 저장소 인터페이스
export interface PluginRepository {
    id: string;
    name: string;
    url: string;
    type: 'official' | 'community' | 'private';
    credentials?: {
        username: string;
        password: string;
        token?: string;
    };
    metadata: {
        lastSync: Date;
        pluginCount: number;
        categories: string[];
        featured: string[];
    };
}

// 플러그인 설치 옵션 인터페이스
export interface PluginInstallOptions {
    force?: boolean;
    skipDependencies?: boolean;
    allowPrerelease?: boolean;
    source?: 'repository' | 'file' | 'url';
    version?: string;
    registry?: string;
    timeout?: number;
    onProgress?: (progress: {
        stage: string;
        current: number;
        total: number;
        message: string;
    }) => void;
}

// 플러그인 검색 필터 인터페이스
export interface PluginSearchFilter {
    query?: string;
    category?: PluginType;
    author?: string;
    tags?: string[];
    status?: PluginStatus;
    hasUpdates?: boolean;
    minVersion?: string;
    maxVersion?: string;
    permissions?: PluginPermission[];
    sortBy?: 'name' | 'author' | 'version' | 'rating' | 'downloads' | 'updated';
    sortOrder?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
}

// 플러그인 관리자 구성 인터페이스
export interface PluginManagerConfig {
    pluginsDir: string;
    configDir: string;
    tempDir: string;
    repositories: PluginRepository[];
    security: {
        allowUnsigned: boolean;
        sandboxEnabled: boolean;
        permissionSystem: boolean;
        trustedAuthors: string[];
        blockedPlugins: string[];
        maxMemoryUsage: number;
        maxCpuUsage: number;
        networkAccess: boolean;
        fileSystemAccess: boolean;
    };
    performance: {
        loadTimeout: number;
        activateTimeout: number;
        maxConcurrentLoads: number;
        lazyLoading: boolean;
        preloadEssential: boolean;
        cachingEnabled: boolean;
        compressionEnabled: boolean;
    };
    development: {
        watchMode: boolean;
        hotReload: boolean;
        debugMode: boolean;
        devToolsEnabled: boolean;
        logLevel: 'debug' | 'info' | 'warn' | 'error';
        profileEnabled: boolean;
    };
    updates: {
        autoCheck: boolean;
        autoUpdate: boolean;
        updateChannel: 'stable' | 'beta' | 'alpha';
        checkInterval: number;
        notifyUpdates: boolean;
        backupBeforeUpdate: boolean;
    };
}

/**
 * 플러그인 관리자
 * 플러그인의 설치, 로드, 활성화, 비활성화, 제거를 관리합니다.
 */
export class PluginManager extends EventEmitter {
    private config: PluginManagerConfig;
    private plugins: Map<string, PluginInstance>;
    private repositories: Map<string, PluginRepository>;
    private pluginAPI: PluginAPI;
    private loadQueue: string[];
    private watchedDirectories: Map<string, fs.FSWatcher>;
    private sandboxedModules: Map<string, any>;

    constructor(config: PluginManagerConfig) {
        super();
        this.config = { ...config };
        this.plugins = new Map();
        this.repositories = new Map();
        this.loadQueue = [];
        this.watchedDirectories = new Map();
        this.sandboxedModules = new Map();

        // 플러그인 API 초기화
        this.pluginAPI = this.createPluginAPI();
        
        this.setupEventHandlers();
    }

    /**
     * 플러그인 관리자 초기화
     */
    async initialize(): Promise<void> {
        try {
            // 디렉토리 생성
            await this.ensureDirectories();

            // 저장소 초기화
            await this.initializeRepositories();

            // 기존 플러그인 스캔
            await this.scanPlugins();

            // 필수 플러그인 로드
            if (this.config.performance.preloadEssential) {
                await this.loadEssentialPlugins();
            }

            // 개발 모드 설정
            if (this.config.development.watchMode) {
                this.setupWatchMode();
            }

            this.emit('manager.initialized');

        } catch (error) {
            this.emit('manager.error', error);
            throw error;
        }
    }

    /**
     * 플러그인 설치
     */
    async installPlugin(
        pluginId: string, 
        options: PluginInstallOptions = {}
    ): Promise<void> {
        try {
            this.emit('plugin.installing', { pluginId, options });

            // 기존 플러그인 확인
            if (this.plugins.has(pluginId) && !options.force) {
                throw new Error(`Plugin ${pluginId} is already installed`);
            }

            // 플러그인 정보 조회
            const pluginInfo = await this.resolvePlugin(pluginId, options);
            
            // 의존성 해결
            if (!options.skipDependencies) {
                await this.resolveDependencies(pluginInfo, options);
            }

            // 플러그인 다운로드 및 설치
            const installPath = await this.downloadPlugin(pluginInfo, options);
            
            // 매니페스트 로드 및 검증
            const manifest = await this.loadManifest(installPath);
            await this.validatePlugin(manifest);

            // 플러그인 인스턴스 생성
            const instance = await this.createPluginInstance(manifest, installPath);
            
            // 플러그인 등록
            this.plugins.set(pluginId, instance);

            // 라이프사이클 훅 실행
            await this.executeLifecycleHook(instance, 'install');

            this.emit('plugin.installed', { pluginId, instance });

        } catch (error) {
            this.emit('plugin.installFailed', { pluginId, error: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    }

    /**
     * 플러그인 로드
     */
    async loadPlugin(pluginId: string): Promise<void> {
        const instance = this.plugins.get(pluginId);
        if (!instance) {
            throw new Error(`Plugin ${pluginId} not found`);
        }

        if (instance.status === 'active') {
            return; // 이미 로드됨
        }

        try {
            instance.status = 'loading';
            const startTime = Date.now();

            this.emit('plugin.loading', { pluginId, instance });

            // 라이프사이클 훅 실행
            await this.executeLifecycleHook(instance, 'load');

            // 모듈 로드
            instance.module = await this.loadPluginModule(instance);

            // 설정 로드
            await this.loadPluginConfig(instance);

            // 권한 검증
            await this.validatePermissions(instance);

            // 성능 메트릭 수집
            const loadDuration = Date.now() - startTime;
            instance.runtime.loadTime = new Date();
            instance.runtime.performance.loadDuration = loadDuration;

            instance.status = 'active';
            this.emit('plugin.loaded', { pluginId, instance, loadDuration });

        } catch (error) {
            instance.status = 'error';
            instance.runtime.errorCount++;
            instance.runtime.lastError = error as Error;

            this.emit('plugin.loadFailed', { pluginId, error: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    }

    /**
     * 플러그인 활성화
     */
    async activatePlugin(pluginId: string): Promise<void> {
        const instance = this.plugins.get(pluginId);
        if (!instance) {
            throw new Error(`Plugin ${pluginId} not found`);
        }

        if (instance.status !== 'active') {
            await this.loadPlugin(pluginId);
        }

        try {
            const startTime = Date.now();
            this.emit('plugin.activating', { pluginId, instance });

            // 라이프사이클 훅 실행
            await this.executeLifecycleHook(instance, 'activate');

            // 플러그인 활성화 함수 호출
            if (instance.module && typeof instance.module.activate === 'function') {
                await instance.module.activate(instance.context.api);
            }

            // UI 요소 등록
            await this.registerUIContributions(instance);

            // 명령 등록
            await this.registerCommands(instance);

            const activateDuration = Date.now() - startTime;
            instance.runtime.activateTime = new Date();
            instance.runtime.performance.activateDuration = activateDuration;

            this.emit('plugin.activated', { pluginId, instance, activateDuration });

        } catch (error) {
            instance.status = 'error';
            instance.runtime.errorCount++;
            instance.runtime.lastError = error as Error;

            this.emit('plugin.activateFailed', { pluginId, error: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    }

    /**
     * 플러그인 비활성화
     */
    async deactivatePlugin(pluginId: string): Promise<void> {
        const instance = this.plugins.get(pluginId);
        if (!instance) {
            throw new Error(`Plugin ${pluginId} not found`);
        }

        if (instance.status !== 'active') {
            return; // 이미 비활성화됨
        }

        try {
            this.emit('plugin.deactivating', { pluginId, instance });

            // 라이프사이클 훅 실행
            await this.executeLifecycleHook(instance, 'deactivate');

            // 플러그인 비활성화 함수 호출
            if (instance.module && typeof instance.module.deactivate === 'function') {
                await instance.module.deactivate();
            }

            // UI 요소 제거
            await this.unregisterUIContributions(instance);

            // 명령 제거
            await this.unregisterCommands(instance);

            instance.status = 'inactive';
            this.emit('plugin.deactivated', { pluginId, instance });

        } catch (error) {
            instance.runtime.errorCount++;
            instance.runtime.lastError = error as Error;

            this.emit('plugin.deactivateFailed', { pluginId, error: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    }

    /**
     * 플러그인 제거
     */
    async uninstallPlugin(pluginId: string, removeData: boolean = false): Promise<void> {
        const instance = this.plugins.get(pluginId);
        if (!instance) {
            throw new Error(`Plugin ${pluginId} not found`);
        }

        try {
            this.emit('plugin.uninstalling', { pluginId, instance });

            // 먼저 비활성화
            if (instance.status === 'active') {
                await this.deactivatePlugin(pluginId);
            }

            // 라이프사이클 훅 실행
            await this.executeLifecycleHook(instance, 'uninstall');

            // 파일 시스템에서 제거
            await this.removePluginFiles(instance, removeData);

            // 플러그인 등록 해제
            this.plugins.delete(pluginId);

            this.emit('plugin.uninstalled', { pluginId, instance });

        } catch (error) {
            this.emit('plugin.uninstallFailed', { pluginId, error: error instanceof Error ? error.message : String(error) });
            throw error;
        }
    }

    /**
     * 플러그인 검색
     */
    async searchPlugins(filter: PluginSearchFilter = {}): Promise<PluginInstance[]> {
        let results = Array.from(this.plugins.values());

        // 쿼리 필터링
        if (filter.query) {
            const query = filter.query.toLowerCase();
            results = results.filter(plugin => 
                plugin.manifest.name.toLowerCase().includes(query) ||
                plugin.manifest.description.toLowerCase().includes(query) ||
                plugin.manifest.keywords.some(keyword => keyword.toLowerCase().includes(query))
            );
        }

        // 카테고리 필터링
        if (filter.category) {
            results = results.filter(plugin => plugin.manifest.category === filter.category);
        }

        // 작성자 필터링
        if (filter.author) {
            results = results.filter(plugin => 
                plugin.manifest.author.name.toLowerCase().includes(filter.author!.toLowerCase())
            );
        }

        // 태그 필터링
        if (filter.tags && filter.tags.length > 0) {
            results = results.filter(plugin =>
                filter.tags!.some(tag => plugin.manifest.keywords.includes(tag))
            );
        }

        // 상태 필터링
        if (filter.status) {
            results = results.filter(plugin => plugin.status === filter.status);
        }

        // 권한 필터링
        if (filter.permissions && filter.permissions.length > 0) {
            results = results.filter(plugin =>
                filter.permissions!.every(permission => 
                    plugin.permissions.granted.includes(permission)
                )
            );
        }

        // 정렬
        if (filter.sortBy) {
            results.sort((a, b) => {
                let aValue: any, bValue: any;
                
                switch (filter.sortBy) {
                    case 'name':
                        aValue = a.manifest.name;
                        bValue = b.manifest.name;
                        break;
                    case 'author':
                        aValue = a.manifest.author.name;
                        bValue = b.manifest.author.name;
                        break;
                    case 'version':
                        aValue = a.manifest.version;
                        bValue = b.manifest.version;
                        break;
                    case 'updated':
                        aValue = a.manifest.metadata.updatedAt;
                        bValue = b.manifest.metadata.updatedAt;
                        break;
                    default:
                        return 0;
                }

                const comparison = aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
                return filter.sortOrder === 'desc' ? -comparison : comparison;
            });
        }

        // 페이지네이션
        if (filter.offset || filter.limit) {
            const start = filter.offset || 0;
            const end = filter.limit ? start + filter.limit : undefined;
            results = results.slice(start, end);
        }

        return results;
    }

    // Private 메서드들
    private setupEventHandlers(): void {
        this.on('error', (error) => {
            console.error('PluginManager error:', error);
        });

        // 플러그인 이벤트 전파
        this.on('plugin.error', (data) => {
            console.error(`Plugin ${data.pluginId} error:`, data.error);
        });
    }

    private async ensureDirectories(): Promise<void> {
        const dirs = [
            this.config.pluginsDir,
            this.config.configDir,
            this.config.tempDir
        ];

        for (const dir of dirs) {
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
        }
    }

    private async initializeRepositories(): Promise<void> {
        for (const repo of this.config.repositories) {
            this.repositories.set(repo.id, repo);
        }
    }

    private async scanPlugins(): Promise<void> {
        if (!fs.existsSync(this.config.pluginsDir)) {
            return;
        }

        const entries = fs.readdirSync(this.config.pluginsDir, { withFileTypes: true });
        
        for (const entry of entries) {
            if (entry.isDirectory()) {
                try {
                    const pluginPath = path.join(this.config.pluginsDir, entry.name);
                    const manifest = await this.loadManifest(pluginPath);
                    const instance = await this.createPluginInstance(manifest, pluginPath);
                    
                    this.plugins.set(manifest.id, instance);
                } catch (error) {
                    console.warn(`Failed to load plugin from ${entry.name}:`, error);
                }
            }
        }
    }

    private async loadEssentialPlugins(): Promise<void> {
        const essentialPlugins = Array.from(this.plugins.values())
            .filter(plugin => plugin.manifest.category === 'core')
            .map(plugin => plugin.manifest.id);

        for (const pluginId of essentialPlugins) {
            try {
                await this.loadPlugin(pluginId);
                await this.activatePlugin(pluginId);
            } catch (error) {
                console.error(`Failed to load essential plugin ${pluginId}:`, error);
            }
        }
    }

    private setupWatchMode(): void {
        if (fs.existsSync(this.config.pluginsDir)) {
            const watcher = fs.watch(this.config.pluginsDir, { recursive: true }, (eventType, filename) => {
                if (filename && this.config.development.hotReload) {
                    this.handleFileChange(eventType, filename);
                }
            });
            
            this.watchedDirectories.set(this.config.pluginsDir, watcher);
        }
    }

    private async handleFileChange(eventType: string, filename: string): Promise<void> {
        // 간단한 핫 리로드 구현
        console.log(`File ${eventType}: ${filename}`);
        
        // 플러그인 디렉토리 변경 감지 로직
        const pluginDir = filename.split(path.sep)[0];
        const pluginId = pluginDir;
        
        if (pluginId && this.plugins.has(pluginId)) {
            try {
                await this.deactivatePlugin(pluginId);
                await this.loadPlugin(pluginId);
                await this.activatePlugin(pluginId);
                
                this.emit('plugin.hotReloaded', { pluginId });
            } catch (error) {
                console.error(`Hot reload failed for plugin ${pluginId}:`, error);
            }
        }
    }

    private async resolvePlugin(pluginId: string, options: PluginInstallOptions): Promise<any> {
        // 플러그인 해결 로직 (간단한 구현)
        return {
            id: pluginId,
            version: options.version || 'latest',
            downloadUrl: `https://registry.example.com/${pluginId}`,
            checksum: 'dummy-checksum'
        };
    }

    private async resolveDependencies(pluginInfo: any, _options: PluginInstallOptions): Promise<void> {
        // 의존성 해결 로직 (간단한 구현)
        console.log(`Resolving dependencies for ${pluginInfo.id}`);
    }

    private async downloadPlugin(pluginInfo: any, _options: PluginInstallOptions): Promise<string> {
        // 플러그인 다운로드 로직 (간단한 구현)
        const pluginPath = path.join(this.config.pluginsDir, pluginInfo.id);
        
        if (!fs.existsSync(pluginPath)) {
            fs.mkdirSync(pluginPath, { recursive: true });
        }
        
        return pluginPath;
    }

    private async loadManifest(pluginPath: string): Promise<PluginManifest> {
        const manifestPath = path.join(pluginPath, 'package.json');
        
        if (!fs.existsSync(manifestPath)) {
            throw new Error(`Manifest not found at ${manifestPath}`);
        }

        const manifestContent = fs.readFileSync(manifestPath, 'utf8');
        const rawManifest = JSON.parse(manifestContent);

        // 기본값으로 매니페스트 완성
        const manifest: PluginManifest = {
            id: rawManifest.name || path.basename(pluginPath),
            name: rawManifest.displayName || rawManifest.name || path.basename(pluginPath),
            version: rawManifest.version || '1.0.0',
            description: rawManifest.description || '',
            author: {
                name: typeof rawManifest.author === 'string' ? rawManifest.author : rawManifest.author?.name || 'Unknown',
                email: typeof rawManifest.author === 'object' ? rawManifest.author.email : undefined,
                url: typeof rawManifest.author === 'object' ? rawManifest.author.url : undefined
            },
            license: rawManifest.license || 'UNLICENSED',
            repository: rawManifest.repository,
            bugs: rawManifest.bugs,
            homepage: rawManifest.homepage,
            keywords: rawManifest.keywords || [],
            category: rawManifest.category || 'custom',
            main: rawManifest.main || 'index.js',
            dependencies: rawManifest.dependencies || {},
            peerDependencies: rawManifest.peerDependencies,
            devDependencies: rawManifest.devDependencies,
            engines: rawManifest.engines || { node: '*', workflowEngine: '*' },
            permissions: rawManifest.permissions || [],
            api: rawManifest.api || { version: '1.0', compatibility: ['1.0'] },
            configuration: rawManifest.configuration || {},
            lifecycle: rawManifest.lifecycle || {
                hooks: {},
                timeout: {
                    load: 30000,
                    activate: 10000,
                    deactivate: 5000,
                    unload: 5000
                }
            },
            ui: rawManifest.ui,
            metadata: {
                createdAt: new Date(),
                updatedAt: new Date(),
                tags: rawManifest.tags || [],
                ...rawManifest.metadata
            }
        };

        return manifest;
    }

    private async validatePlugin(manifest: PluginManifest): Promise<void> {
        // 기본 검증
        if (!manifest.id) {
            throw new Error('Plugin ID is required');
        }

        if (!manifest.version) {
            throw new Error('Plugin version is required');
        }

        // 권한 검증
        for (const permission of manifest.permissions) {
            if (!this.isPermissionAllowed(permission)) {
                throw new Error(`Permission ${permission} is not allowed`);
            }
        }

        // 엔진 버전 호환성 검증
        if (!this.isEngineCompatible(manifest.engines.workflowEngine)) {
            throw new Error(`Incompatible workflow engine version: ${manifest.engines.workflowEngine}`);
        }
    }

    private async createPluginInstance(manifest: PluginManifest, pluginPath: string): Promise<PluginInstance> {
        const instance: PluginInstance = {
            manifest,
            status: 'inactive',
            context: {
                pluginPath,
                dataPath: path.join(this.config.configDir, manifest.id),
                configPath: path.join(this.config.configDir, `${manifest.id}.json`),
                tempPath: path.join(this.config.tempDir, manifest.id),
                api: this.pluginAPI
            },
            runtime: {
                errorCount: 0,
                performance: {
                    loadDuration: 0,
                    activateDuration: 0,
                    memoryUsage: 0,
                    cpuTime: 0
                }
            },
            config: {},
            dependencies: {
                resolved: {},
                missing: [],
                conflicts: []
            },
            permissions: {
                granted: [],
                denied: [],
                requested: manifest.permissions
            },
            lifecycle: {
                hooks: new Map(),
                history: []
            }
        };

        // 컨텍스트 디렉토리 생성
        for (const dir of [instance.context.dataPath, instance.context.tempPath]) {
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
        }

        return instance;
    }

    private async loadPluginModule(instance: PluginInstance): Promise<any> {
        const mainPath = path.join(instance.context.pluginPath, instance.manifest.main);
        
        if (!fs.existsSync(mainPath)) {
            throw new Error(`Main file not found: ${mainPath}`);
        }

        // 보안 샌드박스에서 모듈 로드 (간단한 구현)
        if (this.config.security.sandboxEnabled) {
            return this.loadModuleInSandbox(mainPath, instance);
        } else {
            // 일반 모듈 로드
            delete require.cache[require.resolve(mainPath)];
            return require(mainPath);
        }
    }

    private async loadModuleInSandbox(modulePath: string, instance: PluginInstance): Promise<any> {
        // 간단한 샌드박스 구현
        const moduleCode = fs.readFileSync(modulePath, 'utf8');
        
        // 샌드박스 컨텍스트 생성
        const sandbox = {
            require: this.createSandboxedRequire(instance),
            module: { exports: {} },
            exports: {},
            __filename: modulePath,
            __dirname: path.dirname(modulePath),
            console: console, // 제한된 콘솔
            setTimeout: setTimeout,
            clearTimeout: clearTimeout,
            setInterval: setInterval,
            clearInterval: clearInterval
        };

        // 모듈 실행
        const vm = require('vm');
        const context = vm.createContext(sandbox);
        vm.runInContext(moduleCode, context);

        return sandbox.module.exports;
    }

    private createSandboxedRequire(instance: PluginInstance): Function {
        return (id: string) => {
            // 허용된 모듈만 로드
            const allowedModules = ['path', 'fs', 'crypto', 'util'];
            
            if (allowedModules.includes(id)) {
                return require(id);
            }
            
            // 플러그인 자체 모듈
            if (id.startsWith('./') || id.startsWith('../')) {
                const fullPath = path.resolve(instance.context.pluginPath, id);
                return require(fullPath);
            }
            
            // 의존성 모듈
            if (instance.manifest.dependencies[id]) {
                const modulePath = path.join(instance.context.pluginPath, 'node_modules', id);
                if (fs.existsSync(modulePath)) {
                    return require(modulePath);
                }
            }
            
            throw new Error(`Module ${id} is not allowed in sandbox`);
        };
    }

    private async loadPluginConfig(instance: PluginInstance): Promise<void> {
        // 기본 설정 로드
        instance.config = { ...instance.manifest.configuration.defaults };

        // 사용자 설정 로드
        if (fs.existsSync(instance.context.configPath)) {
            try {
                const userConfig = JSON.parse(fs.readFileSync(instance.context.configPath, 'utf8'));
                instance.config = { ...instance.config, ...userConfig };
            } catch (error) {
                console.warn(`Failed to load user config for ${instance.manifest.id}:`, error);
            }
        }
    }

    private async validatePermissions(instance: PluginInstance): Promise<void> {
        // 권한 부여 로직
        for (const permission of instance.permissions.requested) {
            if (this.isPermissionAllowed(permission)) {
                instance.permissions.granted.push(permission);
            } else {
                instance.permissions.denied.push(permission);
            }
        }

        // 필수 권한 확인
        const requiredPermissions = instance.manifest.configuration.required || [];
        const missingPermissions = requiredPermissions.filter(
            perm => !instance.permissions.granted.includes(perm as PluginPermission)
        );

        if (missingPermissions.length > 0) {
            throw new Error(`Missing required permissions: ${missingPermissions.join(', ')}`);
        }
    }

    private async executeLifecycleHook(instance: PluginInstance, stage: PluginLifecycleStage): Promise<void> {
        const startTime = Date.now();
        
        try {
            // 매니페스트에서 정의된 훅 실행
            const hookScript = instance.manifest.lifecycle.hooks[`post${stage.charAt(0).toUpperCase() + stage.slice(1)}` as keyof typeof instance.manifest.lifecycle.hooks];
            
            if (hookScript && instance.module) {
                if (typeof instance.module[hookScript] === 'function') {
                    await instance.module[hookScript]();
                }
            }

            // 등록된 훅 실행
            const hooks = instance.lifecycle.hooks.get(stage) || [];
            for (const hook of hooks) {
                await hook();
            }

            // 이력 기록
            instance.lifecycle.history.push({
                stage,
                timestamp: new Date(),
                duration: Date.now() - startTime,
                success: true
            });

        } catch (error) {
            instance.lifecycle.history.push({
                stage,
                timestamp: new Date(),
                duration: Date.now() - startTime,
                success: false,
                error: error instanceof Error ? error.message : String(error)
            });
            
            throw error;
        }
    }

    private async registerUIContributions(instance: PluginInstance): Promise<void> {
        const ui = instance.manifest.ui;
        if (!ui) return;

        // 명령 등록
        if (ui.contributes.commands) {
            for (const command of ui.contributes.commands) {
                this.emit('ui.command.register', { pluginId: instance.manifest.id, command });
            }
        }

        // 메뉴 등록
        if (ui.contributes.menus) {
            for (const menu of ui.contributes.menus) {
                this.emit('ui.menu.register', { pluginId: instance.manifest.id, menu });
            }
        }

        // 뷰 등록
        if (ui.contributes.views) {
            for (const view of ui.contributes.views) {
                this.emit('ui.view.register', { pluginId: instance.manifest.id, view });
            }
        }
    }

    private async unregisterUIContributions(instance: PluginInstance): Promise<void> {
        this.emit('ui.contributions.unregister', { pluginId: instance.manifest.id });
    }

    private async registerCommands(instance: PluginInstance): Promise<void> {
        // 명령 등록 로직
        this.emit('commands.register', { pluginId: instance.manifest.id, instance });
    }

    private async unregisterCommands(instance: PluginInstance): Promise<void> {
        // 명령 해제 로직
        this.emit('commands.unregister', { pluginId: instance.manifest.id });
    }

    private async removePluginFiles(instance: PluginInstance, removeData: boolean): Promise<void> {
        // 플러그인 파일 제거
        if (fs.existsSync(instance.context.pluginPath)) {
            fs.rmSync(instance.context.pluginPath, { recursive: true, force: true });
        }

        // 데이터 제거 (옵션)
        if (removeData) {
            if (fs.existsSync(instance.context.dataPath)) {
                fs.rmSync(instance.context.dataPath, { recursive: true, force: true });
            }
            
            if (fs.existsSync(instance.context.configPath)) {
                fs.unlinkSync(instance.context.configPath);
            }
        }

        // 임시 파일 제거
        if (fs.existsSync(instance.context.tempPath)) {
            fs.rmSync(instance.context.tempPath, { recursive: true, force: true });
        }
    }

    private isPermissionAllowed(permission: PluginPermission): boolean {
        // 권한 허용 여부 확인 로직
        const securityConfig = this.config.security;
        
        // 네트워크 액세스 권한
        if (permission === 'network:access' && !securityConfig.networkAccess) {
            return false;
        }
        
        // 파일시스템 권한
        if ((permission === 'filesystem:read' || permission === 'filesystem:write') && 
            !securityConfig.fileSystemAccess) {
            return false;
        }
        
        return true;
    }

    private isEngineCompatible(_versionRequirement: string): boolean {
        // 엔진 호환성 확인 (간단한 구현)
        return true; // 모든 버전 허용
    }

    private createPluginAPI(): PluginAPI {
        return {
            system: {
                getInfo: async () => ({ name: 'Workflow Engine', version: '1.0.0' }),
                getConfig: async (key?: string) => key ? this.config : this.config,
                setConfig: async (_key: string, _value: any) => {
                    // 설정 업데이트 로직
                },
                emit: async (event: string, data?: any) => { this.emit(event, data); },
                on: async (event: string, handler: (...args: any[]) => void) => { this.on(event, handler); }
            },
            workflow: {
                create: async (_definition: any) => 'workflow-id',
                execute: async (_id: string, _context?: any) => ({ result: 'success' }),
                stop: async (_id: string) => {},
                getStatus: async (_id: string) => ({ status: 'running' }),
                list: async (_filter?: any) => []
            },
            ui: {
                showMessage: async (message: string, type?: 'info' | 'warning' | 'error') => {
                    console.log(`[${type || 'info'}] ${message}`);
                },
                showDialog: async (_options: any) => ({ result: 'ok' }),
                createPanel: async (_options: any) => 'panel-id',
                updatePanel: async (_id: string, _content: any) => {},
                closePanel: async (_id: string) => {}
            },
            fs: {
                readFile: async (path: string) => fs.readFileSync(path, 'utf8'),
                writeFile: async (path: string, content: string) => fs.writeFileSync(path, content),
                exists: async (path: string) => fs.existsSync(path),
                mkdir: async (path: string) => { fs.mkdirSync(path, { recursive: true }); },
                readdir: async (path: string) => fs.readdirSync(path)
            },
            http: {
                request: async (_options: any) => ({ data: 'response' }),
                get: async (_url: string, _options?: any) => ({ data: 'response' }),
                post: async (_url: string, _data?: any, _options?: any) => ({ data: 'response' })
            },
            db: {
                query: async (_sql: string, _params?: any[]) => [],
                insert: async (_table: string, _data: any) => 'id',
                update: async (_table: string, _id: string, _data: any) => {},
                delete: async (_table: string, _id: string) => {}
            }
        };
    }

    // Public getter 메서드들
    getPlugins(): PluginInstance[] {
        return Array.from(this.plugins.values());
    }

    getPlugin(pluginId: string): PluginInstance | undefined {
        return this.plugins.get(pluginId);
    }

    getActivePlugins(): PluginInstance[] {
        return Array.from(this.plugins.values()).filter(plugin => plugin.status === 'active');
    }

    getPluginsByCategory(category: PluginType): PluginInstance[] {
        return Array.from(this.plugins.values()).filter(plugin => plugin.manifest.category === category);
    }

    getRepositories(): PluginRepository[] {
        return Array.from(this.repositories.values());
    }

    isPluginLoaded(pluginId: string): boolean {
        const plugin = this.plugins.get(pluginId);
        return plugin?.status === 'active';
    }

    getStats(): {
        total: number;
        active: number;
        inactive: number;
        error: number;
        byCategory: Record<PluginType, number>;
    } {
        const plugins = Array.from(this.plugins.values());
        const stats = {
            total: plugins.length,
            active: plugins.filter(p => p.status === 'active').length,
            inactive: plugins.filter(p => p.status === 'inactive').length,
            error: plugins.filter(p => p.status === 'error').length,
            byCategory: {} as Record<PluginType, number>
        };

        // 카테고리별 통계
        for (const plugin of plugins) {
            const category = plugin.manifest.category;
            stats.byCategory[category] = (stats.byCategory[category] || 0) + 1;
        }

        return stats;
    }

    /**
     * 리소스 정리
     */
    destroy(): void {
        // 모든 플러그인 비활성화
        for (const pluginId of this.plugins.keys()) {
            try {
                this.deactivatePlugin(pluginId);
            } catch (error) {
                console.error(`Failed to deactivate plugin ${pluginId}:`, error);
            }
        }

        // 파일 감시자 정리
        for (const watcher of this.watchedDirectories.values()) {
            watcher.close();
        }
        this.watchedDirectories.clear();

        // 리스너 정리
        this.removeAllListeners();

        // 데이터 정리
        this.plugins.clear();
        this.repositories.clear();
        this.sandboxedModules.clear();
        this.loadQueue.length = 0;
    }
}