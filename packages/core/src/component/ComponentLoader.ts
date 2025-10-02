/**
 * ComponentLoader.ts
 * 컴포넌트 동적 로딩 시스템
 * 런타임에서 컴포넌트를 동적으로 로드하고 인스턴스화
 */

import { EventEmitter } from 'events';
import { IComponent, ComponentMetadata, ComponentConfig } from '../interfaces/IComponent';
import { Logger } from '../utils/Logger';
import { ComponentRegistry } from './ComponentRegistry';
import { DependencyInjector } from '../platform/DependencyInjector';

export interface ComponentLoaderOptions {
    basePath?: string;
    cacheEnabled?: boolean;
    hotReload?: boolean;
    timeout?: number;
}

export interface ComponentLoadContext {
    type: string;
    version?: string;
    config?: ComponentConfig;
    dependencies?: string[];
    priority?: number;
}

export interface ComponentLoadResult {
    success: boolean;
    component?: IComponent;
    metadata?: ComponentMetadata;
    error?: Error;
    loadTime: number;
}

export class ComponentLoader extends EventEmitter {
    private logger: Logger;
    private registry: ComponentRegistry;
    private dependencyInjector: DependencyInjector;
    private componentCache = new Map<string, IComponent>();
    private loadingPromises = new Map<string, Promise<ComponentLoadResult>>();
    private options: Required<ComponentLoaderOptions>;

    constructor(
        registry: ComponentRegistry,
        dependencyInjector: DependencyInjector,
        options: ComponentLoaderOptions = {}
    ) {
        super();
        this.registry = registry;
        this.dependencyInjector = dependencyInjector;
        this.logger = new Logger('ComponentLoader');
        this.options = {
            basePath: process.cwd(),
            cacheEnabled: true,
            hotReload: false,
            timeout: 30000,
            ...options
        };
    }

    /**
     * 컴포넌트 동적 로딩
     */
    async loadComponent(context: ComponentLoadContext): Promise<ComponentLoadResult> {
        const startTime = Date.now();
        const cacheKey = this.getCacheKey(context);

        try {
            // 캐시 확인
            if (this.options.cacheEnabled && this.componentCache.has(cacheKey)) {
                this.logger.debug(`컴포넌트 캐시 히트: ${context.type}`);
                return {
                    success: true,
                    component: this.componentCache.get(cacheKey)!,
                    loadTime: Date.now() - startTime
                };
            }

            // 중복 로딩 방지
            if (this.loadingPromises.has(cacheKey)) {
                this.logger.debug(`컴포넌트 로딩 중 대기: ${context.type}`);
                return await this.loadingPromises.get(cacheKey)!;
            }

            // 로딩 프로미스 생성
            const loadPromise = this.performComponentLoad(context, startTime);
            this.loadingPromises.set(cacheKey, loadPromise);

            try {
                const result = await loadPromise;
                return result;
            } finally {
                this.loadingPromises.delete(cacheKey);
            }

        } catch (error) {
            this.logger.error(`컴포넌트 로딩 실패: ${context.type}`, error);
            this.emit('loadError', { context, error });
            
            return {
                success: false,
                error: error as Error,
                loadTime: Date.now() - startTime
            };
        }
    }

    /**
     * 실제 컴포넌트 로딩 수행
     */
    private async performComponentLoad(
        context: ComponentLoadContext, 
        startTime: number
    ): Promise<ComponentLoadResult> {
        
        // 타임아웃 설정
        const timeoutPromise = new Promise<ComponentLoadResult>((_, reject) => {
            setTimeout(() => reject(new Error(`컴포넌트 로딩 타임아웃: ${context.type}`)), 
                      this.options.timeout);
        });

        const loadPromise = this.doLoad(context, startTime);

        return Promise.race([loadPromise, timeoutPromise]);
    }

    /**
     * 컴포넌트 로딩 실행
     */
    private async doLoad(context: ComponentLoadContext, startTime: number): Promise<ComponentLoadResult> {
        // 메타데이터 조회
        const metadata = await this.registry.getMetadata(context.type, context.version);
        if (!metadata) {
            throw new Error(`컴포넌트 메타데이터를 찾을 수 없음: ${context.type}`);
        }

        this.emit('loadStart', { context, metadata });

        // 의존성 해결
        await this.resolveDependencies(metadata, context);

        // 컴포넌트 클래스 로딩
        const ComponentClass = await this.loadComponentClass(metadata);

        // 컴포넌트 인스턴스 생성
        const component = await this.createComponentInstance(ComponentClass, context, metadata);

        // 컴포넌트 초기화
        await this.initializeComponent(component, context, metadata);

        // 캐시 저장
        const cacheKey = this.getCacheKey(context);
        if (this.options.cacheEnabled) {
            this.componentCache.set(cacheKey, component);
        }

        const result: ComponentLoadResult = {
            success: true,
            component,
            metadata,
            loadTime: Date.now() - startTime
        };

        this.emit('loadComplete', { context, result });
        this.logger.info(`컴포넌트 로딩 완료: ${context.type} (${result.loadTime}ms)`);

        return result;
    }

    /**
     * 의존성 해결
     */
    private async resolveDependencies(
        metadata: ComponentMetadata, 
        context: ComponentLoadContext
    ): Promise<void> {
        const dependencies = metadata.dependencies || [];
        const contextDeps = context.dependencies || [];
        const allDeps = [...new Set([...dependencies, ...contextDeps])];

        for (const dep of allDeps) {
            if (!this.dependencyInjector.has(dep)) {
                // 의존성 컴포넌트 로딩
                const depContext: ComponentLoadContext = {
                    type: dep,
                    priority: (context.priority || 0) + 1
                };
                
                const depResult = await this.loadComponent(depContext);
                if (!depResult.success) {
                    throw new Error(`의존성 로딩 실패: ${dep}`);
                }

                // 의존성 주입 컨테이너에 등록
                this.dependencyInjector.register(dep, () => depResult.component!, 'singleton');
            }
        }
    }

    /**
     * 컴포넌트 클래스 로딩
     */
    private async loadComponentClass(metadata: ComponentMetadata): Promise<new (...args: any[]) => IComponent> {
        const modulePath = metadata.path || this.resolveComponentPath(metadata);

        try {
            let componentModule: any;

            if (typeof window !== 'undefined') {
                // 브라우저 환경
                componentModule = await this.loadBrowserModule(modulePath);
            } else {
                // Node.js 환경
                componentModule = await import(modulePath);
            }

            const ComponentClass = componentModule.default || componentModule[metadata.className || metadata.type];
            
            if (!ComponentClass) {
                throw new Error(`컴포넌트 클래스를 찾을 수 없음: ${metadata.type}`);
            }

            return ComponentClass;

        } catch (error) {
            this.logger.error(`컴포넌트 클래스 로딩 실패: ${modulePath}`, error);
            throw error;
        }
    }

    /**
     * 브라우저용 모듈 로딩
     */
    private async loadBrowserModule(path: string): Promise<any> {
        if (path.startsWith('http')) {
            // 원격 모듈 로딩
            return this.loadRemoteModule(path);
        } else {
            // 로컬 모듈 로딩
            return import(path);
        }
    }

    /**
     * 원격 모듈 로딩 (브라우저)
     */
    private async loadRemoteModule(url: string): Promise<any> {
        const response = await fetch(url);
        const moduleCode = await response.text();
        
        // 동적 모듈 실행
        const moduleFunction = new Function('exports', 'require', 'module', '__filename', '__dirname', moduleCode);
        const moduleExports = {};
        const module = { exports: moduleExports };
        
        moduleFunction(moduleExports, this.createRequireShim(), module, url, '');
        
        return module.exports;
    }

    /**
     * require 셤 생성 (브라우저용)
     */
    private createRequireShim() {
        return (id: string) => {
            // 브라우저에서 사용 가능한 모듈들만 제공
            const browserModules: Record<string, any> = {
                'events': EventEmitter
            };
            
            return browserModules[id] || {};
        };
    }

    /**
     * 컴포넌트 인스턴스 생성
     */
    private async createComponentInstance(
        ComponentClass: new (...args: any[]) => IComponent,
        context: ComponentLoadContext,
        metadata: ComponentMetadata
    ): Promise<IComponent> {
        
        // 생성자 인자 준비
        const constructorArgs = this.prepareConstructorArgs(context, metadata);

        // 인스턴스 생성
        const instance = new ComponentClass(...constructorArgs);

        // 기본 속성 설정
        if (instance.setMetadata) {
            instance.setMetadata(metadata);
        }

        return instance;
    }

    /**
     * 생성자 인자 준비
     */
    private prepareConstructorArgs(context: ComponentLoadContext, metadata: ComponentMetadata): any[] {
        const args: any[] = [];

        // 설정 주입
        if (context.config) {
            args.push(context.config);
        }

        // 의존성 주입
        const dependencies = metadata.dependencies || [];
        for (const dep of dependencies) {
            const depInstance = this.dependencyInjector.resolve(dep);
            args.push(depInstance);
        }

        return args;
    }

    /**
     * 컴포넌트 초기화
     */
    private async initializeComponent(
        component: IComponent,
        context: ComponentLoadContext,
        metadata: ComponentMetadata
    ): Promise<void> {
        
        if (component.initialize) {
            await component.initialize(context.config || {});
        }

        // 컴포넌트 등록
        await this.registry.register(component, metadata);

        this.logger.debug(`컴포넌트 초기화 완료: ${metadata.type}`);
    }

    /**
     * 컴포넌트 언로드
     */
    async unloadComponent(type: string, version?: string): Promise<boolean> {
        const cacheKey = this.getCacheKey({ type, version });
        const component = this.componentCache.get(cacheKey);

        if (component) {
            try {
                // 컴포넌트 정리
                if (component.destroy) {
                    await component.destroy();
                }

                // 캐시에서 제거
                this.componentCache.delete(cacheKey);

                // 레지스트리에서 제거
                await this.registry.unregister(type, version);

                this.emit('unload', { type, version });
                this.logger.info(`컴포넌트 언로드 완료: ${type}`);
                
                return true;

            } catch (error) {
                this.logger.error(`컴포넌트 언로드 실패: ${type}`, error);
                this.emit('unloadError', { type, version, error });
                return false;
            }
        }

        return false;
    }

    /**
     * 핫 리로드 (개발환경)
     */
    async reloadComponent(type: string, version?: string): Promise<ComponentLoadResult> {
        if (!this.options.hotReload) {
            throw new Error('핫 리로드가 비활성화됨');
        }

        // 기존 컴포넌트 언로드
        await this.unloadComponent(type, version);

        // 새로 로드
        return this.loadComponent({ type, version });
    }

    /**
     * 모든 컴포넌트 언로드
     */
    async unloadAll(): Promise<void> {
        const unloadPromises: Promise<boolean>[] = [];

        for (const [cacheKey] of this.componentCache) {
            const { type, version } = this.parseCacheKey(cacheKey);
            unloadPromises.push(this.unloadComponent(type, version));
        }

        await Promise.all(unloadPromises);
        this.logger.info('모든 컴포넌트 언로드 완료');
    }

    /**
     * 캐시 키 생성
     */
    private getCacheKey(context: { type: string; version?: string }): string {
        return `${context.type}@${context.version || 'latest'}`;
    }

    /**
     * 캐시 키 파싱
     */
    private parseCacheKey(key: string): { type: string; version?: string } {
        const [type, version] = key.split('@');
        return { type, version: version !== 'latest' ? version : undefined };
    }

    /**
     * 컴포넌트 경로 해결
     */
    private resolveComponentPath(metadata: ComponentMetadata): string {
        if (metadata.path) {
            return metadata.path;
        }

        // 기본 경로 규칙
        const basePath = this.options.basePath;
        const componentPath = `${basePath}/components/${metadata.type}/${metadata.type}.js`;
        
        return componentPath;
    }

    /**
     * 로드된 컴포넌트 목록 조회
     */
    getLoadedComponents(): Array<{ type: string; version?: string; instance: IComponent }> {
        const components: Array<{ type: string; version?: string; instance: IComponent }> = [];

        for (const [cacheKey, instance] of this.componentCache) {
            const { type, version } = this.parseCacheKey(cacheKey);
            components.push({ type, version, instance });
        }

        return components;
    }

    /**
     * 캐시 상태 조회
     */
    getCacheStats(): { size: number; hitRate: number; loadingCount: number } {
        return {
            size: this.componentCache.size,
            hitRate: 0, // TODO: 히트율 계산 로직 구현
            loadingCount: this.loadingPromises.size
        };
    }
}