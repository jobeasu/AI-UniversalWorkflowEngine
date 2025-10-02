import { EventEmitter } from 'events';
import * as path from 'path';
import * as fs from 'fs';

/**
 * 모듈 메타데이터
 */
export interface ModuleMetadata {
  id: string;
  name: string;
  version: string;
  path: string;
  type: 'esm' | 'cjs' | 'native';
  dependencies: string[];
  exports: string[];
  size: number;
  checksum: string;
  loadedAt?: Date;
  lastUsed?: Date;
}

/**
 * 가져오기 옵션
 */
export interface ImportOptions {
  cache?: boolean;
  timeout?: number;
  retry?: number;
  validate?: boolean;
  sandbox?: boolean;
  context?: Record<string, any>;
}

/**
 * 가져오기 결과
 */
export interface ImportResult<T = any> {
  module: T;
  metadata: ModuleMetadata;
  loadTime: number;
  fromCache: boolean;
}

/**
 * 모듈 캐시 엔트리
 */
interface ModuleCacheEntry {
  module: any;
  metadata: ModuleMetadata;
  refs: number;
  lastAccess: Date;
}

/**
 * 동적 모듈 가져오기 관리자
 */
export class DynamicImporter extends EventEmitter {
  private readonly logger = new SimpleLogger('DynamicImporter');
  private readonly moduleCache: Map<string, ModuleCacheEntry> = new Map();
  private readonly loadingPromises: Map<string, Promise<any>> = new Map();
  private readonly watchedPaths: Set<string> = new Set();
  
  // 기본 설정
  private readonly config = {
    cacheEnabled: true,
    maxCacheSize: 100,
    cacheTimeout: 5 * 60 * 1000, // 5분
    defaultTimeout: 30000, // 30초
    defaultRetry: 3,
    enableWatching: true,
    sandboxEnabled: false
  };

  constructor(config?: Partial<typeof DynamicImporter.prototype.config>) {
    super();
    
    if (config) {
      Object.assign(this.config, config);
    }

    // 캐시 정리 타이머
    this.startCacheCleanup();
    
    this.logger.info('DynamicImporter initialized');
  }

  /**
   * 모듈 동적 가져오기
   */
  public async importModule<T = any>(
    modulePath: string,
    options: ImportOptions = {}
  ): Promise<ImportResult<T>> {
    const resolvedPath = this.resolvePath(modulePath);
    const moduleId = this.generateModuleId(resolvedPath);
    
    this.logger.debug(`Importing module: ${moduleId}`);

    const startTime = Date.now();

    try {
      // 캐시 확인
      if (options.cache !== false && this.config.cacheEnabled) {
        const cached = this.getCachedModule(moduleId);
        if (cached) {
          this.logger.debug(`Module loaded from cache: ${moduleId}`);
          return {
            module: cached.module,
            metadata: cached.metadata,
            loadTime: Date.now() - startTime,
            fromCache: true
          };
        }
      }

      // 중복 로딩 방지
      const existingPromise = this.loadingPromises.get(moduleId);
      if (existingPromise) {
        this.logger.debug(`Waiting for existing load: ${moduleId}`);
        await existingPromise;
        
        const cached = this.getCachedModule(moduleId);
        if (cached) {
          return {
            module: cached.module,
            metadata: cached.metadata,
            loadTime: Date.now() - startTime,
            fromCache: false
          };
        }
      }

      // 새로운 모듈 로딩
      const loadPromise = this.loadModule(resolvedPath, options);
      this.loadingPromises.set(moduleId, loadPromise);

      try {
        const result = await loadPromise;
        
        // 캐시에 저장
        if (options.cache !== false && this.config.cacheEnabled) {
          this.cacheModule(moduleId, result.module, result.metadata);
        }

        // 파일 감시 설정
        if (this.config.enableWatching && !this.watchedPaths.has(resolvedPath)) {
          this.watchModule(resolvedPath, moduleId);
        }

        this.emit('moduleLoaded', { moduleId, metadata: result.metadata });
        
        return {
          module: result.module,
          metadata: result.metadata,
          loadTime: Date.now() - startTime,
          fromCache: false
        };

      } finally {
        this.loadingPromises.delete(moduleId);
      }

    } catch (error) {
      this.logger.error(`Failed to import module ${moduleId}`, error as Error);
      this.emit('moduleLoadError', { moduleId, error });
      throw error;
    }
  }

  /**
   * 모듈 언로드
   */
  public unloadModule(modulePath: string): boolean {
    const resolvedPath = this.resolvePath(modulePath);
    const moduleId = this.generateModuleId(resolvedPath);

    const cached = this.moduleCache.get(moduleId);
    if (!cached) {
      return false;
    }

    cached.refs--;
    
    if (cached.refs <= 0) {
      // 모듈 정리
      this.cleanupModule(cached.module);
      this.moduleCache.delete(moduleId);
      
      // 파일 감시 중지
      this.unwatchModule(resolvedPath);
      
      this.logger.info(`Module unloaded: ${moduleId}`);
      this.emit('moduleUnloaded', { moduleId });
      
      return true;
    }

    return false;
  }

  /**
   * 모듈 재로드
   */
  public async reloadModule<T = any>(
    modulePath: string,
    options: ImportOptions = {}
  ): Promise<ImportResult<T>> {
    const resolvedPath = this.resolvePath(modulePath);
    const moduleId = this.generateModuleId(resolvedPath);

    // 캐시 제거
    this.moduleCache.delete(moduleId);
    
    // require 캐시 제거 (Node.js)
    delete require.cache[resolvedPath];

    this.logger.info(`Reloading module: ${moduleId}`);
    
    return this.importModule<T>(modulePath, options);
  }

  /**
   * 캐시된 모듈 목록
   */
  public getCachedModules(): ModuleMetadata[] {
    return Array.from(this.moduleCache.values()).map(entry => ({
      ...entry.metadata,
      lastUsed: entry.lastAccess
    }));
  }

  /**
   * 캐시 통계
   */
  public getCacheStats(): {
    totalModules: number;
    cacheSize: number;
    hitRate: number;
    memoryUsage: number;
  } {
    const totalModules = this.moduleCache.size;
    const cacheSize = Array.from(this.moduleCache.values())
      .reduce((sum, entry) => sum + entry.metadata.size, 0);

    return {
      totalModules,
      cacheSize,
      hitRate: 0, // 실제로는 히트율 계산 로직 필요
      memoryUsage: process.memoryUsage().heapUsed
    };
  }

  /**
   * 캐시 정리
   */
  public clearCache(): void {
    for (const [, entry] of this.moduleCache.entries()) {
      this.cleanupModule(entry.module);
      this.unwatchModule(entry.metadata.path);
    }
    
    this.moduleCache.clear();
    this.logger.info('Module cache cleared');
    this.emit('cacheCleared');
  }

  /**
   * 모듈 존재 확인
   */
  public async moduleExists(modulePath: string): Promise<boolean> {
    try {
      const resolvedPath = this.resolvePath(modulePath);
      return fs.existsSync(resolvedPath);
    } catch {
      return false;
    }
  }

  /**
   * 모듈 메타데이터 조회
   */
  public async getModuleMetadata(modulePath: string): Promise<ModuleMetadata | null> {
    try {
      const resolvedPath = this.resolvePath(modulePath);
      const moduleId = this.generateModuleId(resolvedPath);

      // 캐시에서 먼저 확인
      const cached = this.moduleCache.get(moduleId);
      if (cached) {
        return cached.metadata;
      }

      // 파일 정보로 메타데이터 생성
      const stats = fs.statSync(resolvedPath);
      const content = fs.readFileSync(resolvedPath, 'utf8');
      
      return {
        id: moduleId,
        name: path.basename(resolvedPath, path.extname(resolvedPath)),
        version: '1.0.0', // 실제로는 package.json에서 읽어야 함
        path: resolvedPath,
        type: this.detectModuleType(resolvedPath, content),
        dependencies: this.extractDependencies(content),
        exports: this.extractExports(content),
        size: stats.size,
        checksum: this.calculateChecksum(content)
      };

    } catch (error) {
      this.logger.error(`Failed to get metadata for ${modulePath}`, error as Error);
      return null;
    }
  }

  /**
   * 실제 모듈 로딩
   */
  private async loadModule(
    modulePath: string,
    options: ImportOptions
  ): Promise<{ module: any; metadata: ModuleMetadata }> {
    const timeout = options.timeout || this.config.defaultTimeout;
    const retry = options.retry || this.config.defaultRetry;

    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= retry; attempt++) {
      try {
        const result = await Promise.race([
          this.doLoadModule(modulePath, options),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Module load timeout')), timeout)
          )
        ]) as { module: any; metadata: ModuleMetadata };

        // 검증
        if (options.validate && !this.validateModule(result.module)) {
          throw new Error('Module validation failed');
        }

        return result;

      } catch (error) {
        lastError = error as Error;
        
        if (attempt < retry) {
          this.logger.warn(`Module load attempt ${attempt} failed, retrying...`);
          await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
        }
      }
    }

    throw lastError || new Error('Module load failed after retries');
  }

  /**
   * 모듈 로딩 실행
   */
  private async doLoadModule(
    modulePath: string,
    options: ImportOptions
  ): Promise<{ module: any; metadata: ModuleMetadata }> {
    let module: any;
    
    // 샌드박스 모드
    if (options.sandbox || this.config.sandboxEnabled) {
      module = await this.loadInSandbox(modulePath, options.context);
    } else {
      // 일반 import/require
      if (modulePath.endsWith('.mjs') || this.isESModule(modulePath)) {
        module = await import(modulePath);
      } else {
        // CommonJS 모듈 로딩 시 캐시 삭제
        delete require.cache[require.resolve(modulePath)];
        module = require(modulePath);
      }
    }

    const metadata = await this.getModuleMetadata(modulePath);
    if (!metadata) {
      throw new Error(`Failed to get metadata for ${modulePath}`);
    }

    return { module, metadata };
  }

  /**
   * 샌드박스에서 모듈 로딩
   */
  private async loadInSandbox(
    modulePath: string,
    context?: Record<string, any>
  ): Promise<any> {
    // VM을 사용한 샌드박스 실행 (보안이 중요한 경우)
    const vm = require('vm');
    const content = fs.readFileSync(modulePath, 'utf8');
    
    const sandbox = {
      module: { exports: {} },
      exports: {},
      require: require,
      console: console,
      __filename: modulePath,
      __dirname: path.dirname(modulePath),
      ...context
    };

    vm.createContext(sandbox);
    vm.runInContext(content, sandbox, { filename: modulePath });
    
    return sandbox.module.exports || sandbox.exports;
  }

  /**
   * 경로 해결
   */
  private resolvePath(modulePath: string): string {
    if (path.isAbsolute(modulePath)) {
      return modulePath;
    }

    // Node.js require.resolve와 유사한 로직
    try {
      return require.resolve(modulePath);
    } catch {
      return path.resolve(process.cwd(), modulePath);
    }
  }

  /**
   * 모듈 ID 생성
   */
  private generateModuleId(resolvedPath: string): string {
    return resolvedPath.replace(/[^a-zA-Z0-9]/g, '_');
  }

  /**
   * 캐시에서 모듈 조회
   */
  private getCachedModule(moduleId: string): ModuleCacheEntry | null {
    const cached = this.moduleCache.get(moduleId);
    if (!cached) {
      return null;
    }

    // 만료 확인
    const now = new Date();
    if (now.getTime() - cached.lastAccess.getTime() > this.config.cacheTimeout) {
      this.moduleCache.delete(moduleId);
      return null;
    }

    // 접근 시간 업데이트
    cached.lastAccess = now;
    cached.refs++;

    return cached;
  }

  /**
   * 모듈 캐시
   */
  private cacheModule(moduleId: string, module: any, metadata: ModuleMetadata): void {
    // 캐시 크기 제한
    if (this.moduleCache.size >= this.config.maxCacheSize) {
      this.evictOldestEntry();
    }

    this.moduleCache.set(moduleId, {
      module,
      metadata,
      refs: 1,
      lastAccess: new Date()
    });
  }

  /**
   * 가장 오래된 캐시 엔트리 제거
   */
  private evictOldestEntry(): void {
    let oldestId = '';
    let oldestTime = new Date();

    for (const [id, entry] of this.moduleCache.entries()) {
      if (entry.lastAccess < oldestTime) {
        oldestTime = entry.lastAccess;
        oldestId = id;
      }
    }

    if (oldestId) {
      const entry = this.moduleCache.get(oldestId);
      if (entry) {
        this.cleanupModule(entry.module);
        this.moduleCache.delete(oldestId);
      }
    }
  }

  /**
   * 파일 감시
   */
  private watchModule(filePath: string, moduleId: string): void {
    if (!fs.existsSync(filePath)) {
      return;
    }

    try {
      fs.watchFile(filePath, (curr, prev) => {
        if (curr.mtime !== prev.mtime) {
          this.logger.info(`Module file changed: ${filePath}`);
          this.moduleCache.delete(moduleId);
          this.emit('moduleChanged', { moduleId, filePath });
        }
      });

      this.watchedPaths.add(filePath);
    } catch (error) {
      this.logger.warn(`Failed to watch file: ${filePath}`, error as Error);
    }
  }

  /**
   * 파일 감시 중지
   */
  private unwatchModule(filePath: string): void {
    if (this.watchedPaths.has(filePath)) {
      fs.unwatchFile(filePath);
      this.watchedPaths.delete(filePath);
    }
  }

  /**
   * 모듈 타입 감지
   */
  private detectModuleType(filePath: string, content: string): 'esm' | 'cjs' | 'native' {
    if (filePath.endsWith('.mjs')) {
      return 'esm';
    }
    
    if (filePath.endsWith('.node')) {
      return 'native';
    }

    // ESM 키워드 검사
    if (/\b(import|export)\s/.test(content)) {
      return 'esm';
    }

    return 'cjs';
  }

  /**
   * ES 모듈 여부 확인
   */
  private isESModule(filePath: string): boolean {
    if (filePath.endsWith('.mjs')) {
      return true;
    }

    // package.json의 type 확인 (실제로는 구현 필요)
    return false;
  }

  /**
   * 의존성 추출
   */
  private extractDependencies(content: string): string[] {
    const dependencies: string[] = [];
    
    // require() 패턴
    const requireMatches = content.match(/require\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g);
    if (requireMatches) {
      for (const match of requireMatches) {
        const dep = match.match(/['"`]([^'"`]+)['"`]/)?.[1];
        if (dep) {
          dependencies.push(dep);
        }
      }
    }

    // import 패턴
    const importMatches = content.match(/import\s+.*?\s+from\s+['"`]([^'"`]+)['"`]/g);
    if (importMatches) {
      for (const match of importMatches) {
        const dep = match.match(/from\s+['"`]([^'"`]+)['"`]/)?.[1];
        if (dep) {
          dependencies.push(dep);
        }
      }
    }

    return [...new Set(dependencies)];
  }

  /**
   * exports 추출
   */
  private extractExports(content: string): string[] {
    const exports: string[] = [];

    // module.exports 패턴
    if (content.includes('module.exports')) {
      exports.push('default');
    }

    // exports.name 패턴
    const exportsMatches = content.match(/exports\.(\w+)/g);
    if (exportsMatches) {
      for (const match of exportsMatches) {
        const name = match.replace('exports.', '');
        exports.push(name);
      }
    }

    // export 패턴
    const exportMatches = content.match(/export\s+(const|let|var|function|class)\s+(\w+)/g);
    if (exportMatches) {
      for (const match of exportMatches) {
        const name = match.match(/\s+(\w+)$/)?.[1];
        if (name) {
          exports.push(name);
        }
      }
    }

    return [...new Set(exports)];
  }

  /**
   * 체크섬 계산
   */
  private calculateChecksum(content: string): string {
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  /**
   * 모듈 검증
   */
  private validateModule(module: any): boolean {
    // 기본적인 모듈 검증
    return module != null && typeof module === 'object';
  }

  /**
   * 모듈 정리
   */
  private cleanupModule(module: any): void {
    // 모듈에 cleanup 메서드가 있으면 호출
    if (module && typeof module.cleanup === 'function') {
      try {
        module.cleanup();
      } catch (error) {
        this.logger.warn('Error during module cleanup', error as Error);
      }
    }
  }

  /**
   * 캐시 정리 타이머 시작
   */
  private startCacheCleanup(): void {
    setInterval(() => {
      const now = new Date();
      const toDelete: string[] = [];

      for (const [id, entry] of this.moduleCache.entries()) {
        if (now.getTime() - entry.lastAccess.getTime() > this.config.cacheTimeout) {
          toDelete.push(id);
        }
      }

      for (const id of toDelete) {
        const entry = this.moduleCache.get(id);
        if (entry) {
          this.cleanupModule(entry.module);
          this.unwatchModule(entry.metadata.path);
          this.moduleCache.delete(id);
        }
      }

      if (toDelete.length > 0) {
        this.logger.debug(`Cleaned up ${toDelete.length} cached modules`);
      }
    }, 60000); // 1분마다
  }
}

/**
 * 기본 로거 구현
 */
class SimpleLogger {
  constructor(private context: string) {}
  
  info(message: string): void {
    console.log(`[${this.context}] INFO: ${message}`);
  }
  
  warn(message: string, error?: Error): void {
    console.log(`[${this.context}] WARN: ${message}`, error ? error.message : '');
  }
  
  error(message: string, error?: Error): void {
    console.log(`[${this.context}] ERROR: ${message}`, error ? error.message : '');
  }
  
  debug(message: string): void {
    console.log(`[${this.context}] DEBUG: ${message}`);
  }
}