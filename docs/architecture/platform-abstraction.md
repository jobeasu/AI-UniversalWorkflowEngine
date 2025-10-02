# Universal Workflow Engine - 플랫폼 추상화 레이어 설계

## 1. 개요

### 1.1 목적
플랫폼 추상화 레이어는 다양한 JavaScript 실행 환경(Node.js, 브라우저, React Native, Electron 등)의 차이점을 추상화하여, 워크플로우 엔진이 어떤 환경에서도 동일하게 동작할 수 있도록 합니다.

### 1.2 설계 원칙
- **투명성**: 상위 레이어는 플랫폼 차이를 인식하지 않음
- **최적화**: 각 플랫폼의 고유 기능을 최대한 활용
- **확장성**: 새로운 플랫폼 추가가 용이
- **성능**: 추상화로 인한 오버헤드 최소화
- **안정성**: 플랫폼별 제약사항 고려

## 2. 플랫폼 감지 시스템

### 2.1 환경 감지 엔진

```typescript
/**
 * 플랫폼 감지 엔진
 */
export class PlatformDetector {
    private static cache: Platform | null = null;
    
    /**
     * 현재 실행 플랫폼 감지
     */
    static detect(): Platform {
        if (this.cache) {
            return this.cache;
        }
        
        const platform = this.performDetection();
        this.cache = platform;
        return platform;
    }
    
    private static performDetection(): Platform {
        // React Native 감지
        if (typeof global !== 'undefined' && 
            (global as any).__fbGenNativeModule) {
            return Platform.REACT_NATIVE;
        }
        
        // Electron 감지
        if (typeof process !== 'undefined' && 
            process.versions && 
            process.versions.electron) {
            return Platform.ELECTRON_RENDERER;
        }
        
        // Node.js 감지
        if (typeof process !== 'undefined' && 
            process.versions && 
            process.versions.node &&
            typeof window === 'undefined') {
            return Platform.NODE;
        }
        
        // Web Worker 감지
        if (typeof self !== 'undefined' && 
            typeof importScripts === 'function') {
            return Platform.WEB_WORKER;
        }
        
        // 브라우저 감지
        if (typeof window !== 'undefined' && 
            typeof document !== 'undefined') {
            return Platform.BROWSER;
        }
        
        // Deno 감지
        if (typeof Deno !== 'undefined') {
            return Platform.DENO;
        }
        
        throw new Error('Unknown platform');
    }
    
    /**
     * 상세 환경 정보 수집
     */
    static getEnvironmentInfo(): EnvironmentInfo {
        const platform = this.detect();
        
        return {
            platform,
            version: this.getPlatformVersion(platform),
            capabilities: this.detectCapabilities(platform),
            limitations: this.detectLimitations(platform),
            resources: this.detectResources(platform)
        };
    }
    
    private static detectCapabilities(platform: Platform): Capabilities {
        const capabilities: Capabilities = {
            fileSystem: false,
            networking: true,
            workers: false,
            crypto: false,
            gpu: false,
            notifications: false,
            persistence: false
        };
        
        switch (platform) {
            case Platform.NODE:
                return {
                    ...capabilities,
                    fileSystem: true,
                    workers: true,
                    crypto: true,
                    persistence: true
                };
                
            case Platform.BROWSER:
                return {
                    ...capabilities,
                    workers: typeof Worker !== 'undefined',
                    crypto: typeof crypto !== 'undefined',
                    gpu: typeof WebGLRenderingContext !== 'undefined',
                    notifications: 'Notification' in window,
                    persistence: typeof indexedDB !== 'undefined'
                };
                
            case Platform.REACT_NATIVE:
                return {
                    ...capabilities,
                    fileSystem: true,
                    persistence: true,
                    notifications: true
                };
                
            default:
                return capabilities;
        }
    }
}
```

### 2.2 플랫폼 타입 정의

```typescript
export enum Platform {
    NODE = 'node',
    BROWSER = 'browser',
    REACT_NATIVE = 'react-native',
    ELECTRON_MAIN = 'electron-main',
    ELECTRON_RENDERER = 'electron-renderer',
    WEB_WORKER = 'web-worker',
    DENO = 'deno'
}

export interface EnvironmentInfo {
    platform: Platform;
    version: string;
    capabilities: Capabilities;
    limitations: Limitations;
    resources: ResourceInfo;
}

export interface Capabilities {
    fileSystem: boolean;
    networking: boolean;
    workers: boolean;
    crypto: boolean;
    gpu: boolean;
    notifications: boolean;
    persistence: boolean;
}

export interface Limitations {
    maxMemory?: number;
    maxCPU?: number;
    maxStorage?: number;
    maxNetworkConnections?: number;
    sandboxed: boolean;
}

export interface ResourceInfo {
    availableMemory: number;
    totalMemory: number;
    cpuCores: number;
    storageQuota?: number;
}
```

## 3. 추상화 인터페이스

### 3.1 핵심 추상화 계층

```typescript
/**
 * 플랫폼 어댑터 인터페이스
 */
export interface IPlatformAdapter {
    // 파일 시스템
    readonly fileSystem: IFileSystem;
    
    // 네트워크
    readonly network: INetworkAdapter;
    
    // 저장소
    readonly storage: IStorageAdapter;
    
    // 암호화
    readonly crypto: ICryptoAdapter;
    
    // 워커/스레드
    readonly concurrency: IConcurrencyAdapter;
    
    // 프로세스/환경
    readonly process: IProcessAdapter;
    
    // 성능 모니터링
    readonly performance: IPerformanceAdapter;
    
    // 시스템 정보
    readonly system: ISystemAdapter;
}

/**
 * 플랫폼 어댑터 팩토리
 */
export class PlatformAdapterFactory {
    private static adapters = new Map<Platform, IPlatformAdapter>();
    
    static {
        // 플랫폼별 어댑터 등록
        this.registerAdapter(Platform.NODE, new NodePlatformAdapter());
        this.registerAdapter(Platform.BROWSER, new BrowserPlatformAdapter());
        this.registerAdapter(Platform.REACT_NATIVE, new ReactNativePlatformAdapter());
        this.registerAdapter(Platform.ELECTRON_RENDERER, new ElectronRendererAdapter());
    }
    
    /**
     * 현재 플랫폼에 맞는 어댑터 반환
     */
    static getAdapter(): IPlatformAdapter {
        const platform = PlatformDetector.detect();
        const adapter = this.adapters.get(platform);
        
        if (!adapter) {
            throw new Error(`No adapter registered for platform: ${platform}`);
        }
        
        return adapter;
    }
    
    /**
     * 커스텀 어댑터 등록
     */
    static registerAdapter(platform: Platform, adapter: IPlatformAdapter): void {
        this.adapters.set(platform, adapter);
    }
}
```

## 4. 파일 시스템 추상화

### 4.1 파일 시스템 인터페이스

```typescript
/**
 * 파일 시스템 추상화 인터페이스
 */
export interface IFileSystem {
    /**
     * 파일 읽기
     */
    readFile(path: string, encoding?: string): Promise<string | Buffer>;
    
    /**
     * 파일 쓰기
     */
    writeFile(path: string, data: string | Buffer): Promise<void>;
    
    /**
     * 파일 존재 확인
     */
    exists(path: string): Promise<boolean>;
    
    /**
     * 디렉토리 생성
     */
    mkdir(path: string, options?: MkdirOptions): Promise<void>;
    
    /**
     * 파일/디렉토리 삭제
     */
    remove(path: string): Promise<void>;
    
    /**
     * 디렉토리 내용 읽기
     */
    readdir(path: string): Promise<string[]>;
    
    /**
     * 파일 정보 조회
     */
    stat(path: string): Promise<FileStats>;
}

/**
 * Node.js 파일 시스템 어댑터
 */
export class NodeFileSystemAdapter implements IFileSystem {
    private fs: any;
    
    constructor() {
        this.fs = require('fs').promises;
    }
    
    async readFile(path: string, encoding?: string): Promise<string | Buffer> {
        return this.fs.readFile(path, encoding);
    }
    
    async writeFile(path: string, data: string | Buffer): Promise<void> {
        return this.fs.writeFile(path, data);
    }
    
    async exists(path: string): Promise<boolean> {
        try {
            await this.fs.access(path);
            return true;
        } catch {
            return false;
        }
    }
    
    // ... 기타 메서드 구현
}

/**
 * 브라우저 파일 시스템 어댑터 (File System Access API)
 */
export class BrowserFileSystemAdapter implements IFileSystem {
    async readFile(path: string): Promise<string | Buffer> {
        // File System Access API 사용
        const fileHandle = await this.getFileHandle(path);
        const file = await fileHandle.getFile();
        const text = await file.text();
        return text;
    }
    
    async writeFile(path: string, data: string | Buffer): Promise<void> {
        const fileHandle = await this.getFileHandle(path, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(data);
        await writable.close();
    }
    
    private async getFileHandle(path: string, options?: any): Promise<any> {
        // 브라우저 환경에서는 사용자 인터랙션이 필요할 수 있음
        if ('showOpenFilePicker' in window) {
            const [handle] = await (window as any).showOpenFilePicker();
            return handle;
        }
        throw new Error('File System Access API not supported');
    }
    
    // ... 기타 메서드 구현
}
```

## 5. 네트워크 추상화

### 5.1 네트워크 어댑터

```typescript
/**
 * 네트워크 추상화 인터페이스
 */
export interface INetworkAdapter {
    /**
     * HTTP 요청
     */
    request(options: RequestOptions): Promise<Response>;
    
    /**
     * WebSocket 연결
     */
    createWebSocket(url: string, protocols?: string[]): IWebSocket;
    
    /**
     * 네트워크 상태 확인
     */
    isOnline(): boolean;
    
    /**
     * 네트워크 타입 (wifi, cellular, etc.)
     */
    getNetworkType(): NetworkType;
}

export interface RequestOptions {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    body?: any;
    timeout?: number;
    signal?: AbortSignal;
}

/**
 * Node.js 네트워크 어댑터
 */
export class NodeNetworkAdapter implements INetworkAdapter {
    private http: any;
    private https: any;
    
    constructor() {
        this.http = require('http');
        this.https = require('https');
    }
    
    async request(options: RequestOptions): Promise<Response> {
        const url = new URL(options.url);
        const isHttps = url.protocol === 'https:';
        const client = isHttps ? this.https : this.http;
        
        return new Promise((resolve, reject) => {
            const req = client.request({
                hostname: url.hostname,
                port: url.port,
                path: url.pathname + url.search,
                method: options.method || 'GET',
                headers: options.headers
            }, (res: any) => {
                let data = '';
                res.on('data', (chunk: any) => data += chunk);
                res.on('end', () => {
                    resolve({
                        ok: res.statusCode >= 200 && res.statusCode < 300,
                        status: res.statusCode,
                        statusText: res.statusMessage,
                        headers: res.headers,
                        text: async () => data,
                        json: async () => JSON.parse(data)
                    });
                });
            });
            
            req.on('error', reject);
            
            if (options.body) {
                req.write(options.body);
            }
            
            req.end();
        });
    }
    
    createWebSocket(url: string, protocols?: string[]): IWebSocket {
        const WebSocket = require('ws');
        return new WebSocket(url, protocols);
    }
    
    isOnline(): boolean {
        // Node.js는 항상 온라인으로 간주
        return true;
    }
    
    getNetworkType(): NetworkType {
        return NetworkType.UNKNOWN;
    }
}

/**
 * 브라우저 네트워크 어댑터
 */
export class BrowserNetworkAdapter implements INetworkAdapter {
    async request(options: RequestOptions): Promise<Response> {
        return fetch(options.url, {
            method: options.method,
            headers: options.headers,
            body: options.body,
            signal: options.signal
        });
    }
    
    createWebSocket(url: string, protocols?: string[]): IWebSocket {
        return new WebSocket(url, protocols) as any;
    }
    
    isOnline(): boolean {
        return navigator.onLine;
    }
    
    getNetworkType(): NetworkType {
        const connection = (navigator as any).connection;
        if (!connection) return NetworkType.UNKNOWN;
        
        switch (connection.effectiveType) {
            case '4g': return NetworkType.CELLULAR_4G;
            case '3g': return NetworkType.CELLULAR_3G;
            case '2g': return NetworkType.CELLULAR_2G;
            case 'slow-2g': return NetworkType.CELLULAR_2G;
            default: return NetworkType.WIFI;
        }
    }
}
```

## 6. 저장소 추상화

### 6.1 저장소 어댑터

```typescript
/**
 * 저장소 추상화 인터페이스
 */
export interface IStorageAdapter {
    /**
     * 값 저장
     */
    set(key: string, value: any): Promise<void>;
    
    /**
     * 값 조회
     */
    get(key: string): Promise<any>;
    
    /**
     * 값 삭제
     */
    delete(key: string): Promise<void>;
    
    /**
     * 모든 키 조회
     */
    keys(): Promise<string[]>;
    
    /**
     * 전체 삭제
     */
    clear(): Promise<void>;
    
    /**
     * 트랜잭션
     */
    transaction<T>(fn: (tx: ITransaction) => Promise<T>): Promise<T>;
}

/**
 * Node.js 저장소 어댑터 (LevelDB)
 */
export class NodeStorageAdapter implements IStorageAdapter {
    private db: any;
    
    constructor(dbPath: string) {
        const level = require('level');
        this.db = level(dbPath);
    }
    
    async set(key: string, value: any): Promise<void> {
        const serialized = JSON.stringify(value);
        await this.db.put(key, serialized);
    }
    
    async get(key: string): Promise<any> {
        try {
            const serialized = await this.db.get(key);
            return JSON.parse(serialized);
        } catch (error) {
            if (error.notFound) {
                return undefined;
            }
            throw error;
        }
    }
    
    // ... 기타 메서드 구현
}

/**
 * 브라우저 저장소 어댑터 (IndexedDB)
 */
export class BrowserStorageAdapter implements IStorageAdapter {
    private dbName = 'WorkflowEngine';
    private storeName = 'KeyValueStore';
    private db: IDBDatabase | null = null;
    
    private async getDB(): Promise<IDBDatabase> {
        if (this.db) return this.db;
        
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, 1);
            
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                this.db = request.result;
                resolve(this.db);
            };
            
            request.onupgradeneeded = (event) => {
                const db = (event.target as any).result;
                if (!db.objectStoreNames.contains(this.storeName)) {
                    db.createObjectStore(this.storeName);
                }
            };
        });
    }
    
    async set(key: string, value: any): Promise<void> {
        const db = await this.getDB();
        const transaction = db.transaction([this.storeName], 'readwrite');
        const store = transaction.objectStore(this.storeName);
        
        return new Promise((resolve, reject) => {
            const request = store.put(value, key);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }
    
    async get(key: string): Promise<any> {
        const db = await this.getDB();
        const transaction = db.transaction([this.storeName], 'readonly');
        const store = transaction.objectStore(this.storeName);
        
        return new Promise((resolve, reject) => {
            const request = store.get(key);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }
    
    // ... 기타 메서드 구현
}

/**
 * React Native 저장소 어댑터 (AsyncStorage)
 */
export class ReactNativeStorageAdapter implements IStorageAdapter {
    private AsyncStorage: any;
    
    constructor() {
        this.AsyncStorage = require('@react-native-async-storage/async-storage').default;
    }
    
    async set(key: string, value: any): Promise<void> {
        const serialized = JSON.stringify(value);
        await this.AsyncStorage.setItem(key, serialized);
    }
    
    async get(key: string): Promise<any> {
        const serialized = await this.AsyncStorage.getItem(key);
        return serialized ? JSON.parse(serialized) : undefined;
    }
    
    // ... 기타 메서드 구현
}
```

## 7. 동시성 추상화

### 7.1 워커/스레드 어댑터

```typescript
/**
 * 동시성 추상화 인터페이스
 */
export interface IConcurrencyAdapter {
    /**
     * 워커 생성
     */
    createWorker(script: string | WorkerOptions): IWorker;
    
    /**
     * 워커 풀 생성
     */
    createWorkerPool(options: WorkerPoolOptions): IWorkerPool;
    
    /**
     * 태스크 큐
     */
    createTaskQueue(options: TaskQueueOptions): ITaskQueue;
    
    /**
     * 뮤텍스
     */
    createMutex(): IMutex;
    
    /**
     * 세마포어
     */
    createSemaphore(permits: number): ISemaphore;
}

export interface IWorker {
    postMessage(data: any): void;
    on(event: string, handler: Function): void;
    terminate(): void;
}

export interface IWorkerPool {
    exec<T>(fn: Function, args?: any[]): Promise<T>;
    terminate(): void;
}

/**
 * Node.js 동시성 어댑터 (Worker Threads)
 */
export class NodeConcurrencyAdapter implements IConcurrencyAdapter {
    private workerThreads: any;
    
    constructor() {
        this.workerThreads = require('worker_threads');
    }
    
    createWorker(script: string | WorkerOptions): IWorker {
        const { Worker } = this.workerThreads;
        
        const worker = new Worker(
            typeof script === 'string' ? script : script.filename,
            typeof script === 'object' ? script : undefined
        );
        
        return {
            postMessage: (data: any) => worker.postMessage(data),
            on: (event: string, handler: Function) => worker.on(event, handler),
            terminate: () => worker.terminate()
        };
    }
    
    createWorkerPool(options: WorkerPoolOptions): IWorkerPool {
        const workerpool = require('workerpool');
        const pool = workerpool.pool(options.script, {
            minWorkers: options.minWorkers,
            maxWorkers: options.maxWorkers
        });
        
        return {
            exec: async <T>(fn: Function, args?: any[]): Promise<T> => {
                return pool.exec(fn, args);
            },
            terminate: () => pool.terminate()
        };
    }
    
    // ... 기타 메서드 구현
}

/**
 * 브라우저 동시성 어댑터 (Web Workers)
 */
export class BrowserConcurrencyAdapter implements IConcurrencyAdapter {
    createWorker(script: string | WorkerOptions): IWorker {
        const worker = new Worker(
            typeof script === 'string' ? script : script.filename
        );
        
        return {
            postMessage: (data: any) => worker.postMessage(data),
            on: (event: string, handler: Function) => {
                worker.addEventListener(event, handler as any);
            },
            terminate: () => worker.terminate()
        };
    }
    
    createWorkerPool(options: WorkerPoolOptions): IWorkerPool {
        // 간단한 워커 풀 구현
        const workers: Worker[] = [];
        const taskQueue: Array<{
            resolve: Function;
            reject: Function;
            fn: Function;
            args: any[];
        }> = [];
        
        // 워커 생성
        for (let i = 0; i < options.maxWorkers; i++) {
            const worker = new Worker(options.script);
            workers.push(worker);
            
            worker.onmessage = (event) => {
                const { id, result, error } = event.data;
                const task = taskQueue.find(t => t.id === id);
                
                if (task) {
                    if (error) {
                        task.reject(error);
                    } else {
                        task.resolve(result);
                    }
                    taskQueue.splice(taskQueue.indexOf(task), 1);
                }
            };
        }
        
        return {
            exec: async <T>(fn: Function, args?: any[]): Promise<T> => {
                return new Promise((resolve, reject) => {
                    const id = Math.random().toString(36);
                    taskQueue.push({ id, resolve, reject, fn, args: args || [] });
                    
                    // 가용한 워커에 태스크 할당
                    const worker = workers[Math.floor(Math.random() * workers.length)];
                    worker.postMessage({ id, fn: fn.toString(), args });
                });
            },
            terminate: () => {
                workers.forEach(w => w.terminate());
            }
        };
    }
    
    // ... 기타 메서드 구현
}
```

## 8. 암호화 추상화

### 8.1 암호화 어댑터

```typescript
/**
 * 암호화 추상화 인터페이스
 */
export interface ICryptoAdapter {
    /**
     * 해시 생성
     */
    hash(algorithm: string, data: string | Buffer): Promise<string>;
    
    /**
     * HMAC 생성
     */
    hmac(algorithm: string, key: string, data: string | Buffer): Promise<string>;
    
    /**
     * 암호화
     */
    encrypt(algorithm: string, key: Buffer, data: Buffer): Promise<Buffer>;
    
    /**
     * 복호화
     */
    decrypt(algorithm: string, key: Buffer, data: Buffer): Promise<Buffer>;
    
    /**
     * 키 생성
     */
    generateKey(algorithm: string, options?: any): Promise<Buffer>;
    
    /**
     * 랜덤 바이트 생성
     */
    randomBytes(size: number): Promise<Buffer>;
}

/**
 * Node.js 암호화 어댑터
 */
export class NodeCryptoAdapter implements ICryptoAdapter {
    private crypto: any;
    
    constructor() {
        this.crypto = require('crypto');
    }
    
    async hash(algorithm: string, data: string | Buffer): Promise<string> {
        return this.crypto.createHash(algorithm).update(data).digest('hex');
    }
    
    async hmac(algorithm: string, key: string, data: string | Buffer): Promise<string> {
        return this.crypto.createHmac(algorithm, key).update(data).digest('hex');
    }
    
    async encrypt(algorithm: string, key: Buffer, data: Buffer): Promise<Buffer> {
        const iv = await this.randomBytes(16);
        const cipher = this.crypto.createCipheriv(algorithm, key, iv);
        
        return Buffer.concat([
            iv,
            cipher.update(data),
            cipher.final()
        ]);
    }
    
    async decrypt(algorithm: string, key: Buffer, data: Buffer): Promise<Buffer> {
        const iv = data.slice(0, 16);
        const encrypted = data.slice(16);
        
        const decipher = this.crypto.createDecipheriv(algorithm, key, iv);
        
        return Buffer.concat([
            decipher.update(encrypted),
            decipher.final()
        ]);
    }
    
    async generateKey(algorithm: string, options?: any): Promise<Buffer> {
        return new Promise((resolve, reject) => {
            this.crypto.generateKey(algorithm, options, (err: any, key: any) => {
                if (err) reject(err);
                else resolve(key);
            });
        });
    }
    
    async randomBytes(size: number): Promise<Buffer> {
        return new Promise((resolve, reject) => {
            this.crypto.randomBytes(size, (err: any, buf: Buffer) => {
                if (err) reject(err);
                else resolve(buf);
            });
        });
    }
}

/**
 * 브라우저 암호화 어댑터 (Web Crypto API)
 */
export class BrowserCryptoAdapter implements ICryptoAdapter {
    private crypto: SubtleCrypto;
    
    constructor() {
        this.crypto = window.crypto.subtle;
    }
    
    async hash(algorithm: string, data: string | Buffer): Promise<string> {
        const buffer = typeof data === 'string' 
            ? new TextEncoder().encode(data) 
            : data;
            
        const hashBuffer = await this.crypto.digest(algorithm, buffer);
        return this.bufferToHex(hashBuffer);
    }
    
    async hmac(algorithm: string, key: string, data: string | Buffer): Promise<string> {
        const keyBuffer = new TextEncoder().encode(key);
        const dataBuffer = typeof data === 'string' 
            ? new TextEncoder().encode(data) 
            : data;
            
        const cryptoKey = await this.crypto.importKey(
            'raw',
            keyBuffer,
            {
                name: 'HMAC',
                hash: algorithm
            },
            false,
            ['sign']
        );
        
        const signature = await this.crypto.sign('HMAC', cryptoKey, dataBuffer);
        return this.bufferToHex(signature);
    }
    
    async encrypt(algorithm: string, key: Buffer, data: Buffer): Promise<Buffer> {
        const iv = await this.randomBytes(16);
        
        const cryptoKey = await this.crypto.importKey(
            'raw',
            key,
            {
                name: 'AES-GCM',
                length: key.length * 8
            },
            false,
            ['encrypt']
        );
        
        const encrypted = await this.crypto.encrypt(
            {
                name: 'AES-GCM',
                iv: iv
            },
            cryptoKey,
            data
        );
        
        // IV와 암호화된 데이터 결합
        const result = new Uint8Array(iv.length + encrypted.byteLength);
        result.set(iv, 0);
        result.set(new Uint8Array(encrypted), iv.length);
        
        return Buffer.from(result);
    }
    
    // ... 기타 메서드 구현
    
    private bufferToHex(buffer: ArrayBuffer): string {
        return Array.from(new Uint8Array(buffer))
            .map(b => b.toString(16).padStart(2, '0'))
            .join('');
    }
}
```

## 9. 성능 모니터링 추상화

### 9.1 성능 어댑터

```typescript
/**
 * 성능 모니터링 추상화 인터페이스
 */
export interface IPerformanceAdapter {
    /**
     * 현재 타임스탬프 (밀리초)
     */
    now(): number;
    
    /**
     * 마크 생성
     */
    mark(name: string): void;
    
    /**
     * 측정 생성
     */
    measure(name: string, startMark?: string, endMark?: string): PerformanceMeasure;
    
    /**
     * 메모리 사용량
     */
    getMemoryUsage(): MemoryUsage;
    
    /**
     * CPU 사용률
     */
    getCPUUsage(): CPUUsage;
    
    /**
     * 리소스 타이밍
     */
    getResourceTiming(): ResourceTiming[];
}

/**
 * Node.js 성능 어댑터
 */
export class NodePerformanceAdapter implements IPerformanceAdapter {
    private perfHooks: any;
    
    constructor() {
        this.perfHooks = require('perf_hooks');
    }
    
    now(): number {
        return this.perfHooks.performance.now();
    }
    
    mark(name: string): void {
        this.perfHooks.performance.mark(name);
    }
    
    measure(name: string, startMark?: string, endMark?: string): PerformanceMeasure {
        return this.perfHooks.performance.measure(name, startMark, endMark);
    }
    
    getMemoryUsage(): MemoryUsage {
        const usage = process.memoryUsage();
        return {
            heapUsed: usage.heapUsed,
            heapTotal: usage.heapTotal,
            external: usage.external,
            rss: usage.rss
        };
    }
    
    getCPUUsage(): CPUUsage {
        const usage = process.cpuUsage();
        return {
            user: usage.user,
            system: usage.system,
            total: usage.user + usage.system
        };
    }
    
    getResourceTiming(): ResourceTiming[] {
        // Node.js에서는 해당 없음
        return [];
    }
}

/**
 * 브라우저 성능 어댑터
 */
export class BrowserPerformanceAdapter implements IPerformanceAdapter {
    now(): number {
        return performance.now();
    }
    
    mark(name: string): void {
        performance.mark(name);
    }
    
    measure(name: string, startMark?: string, endMark?: string): PerformanceMeasure {
        return performance.measure(name, startMark, endMark);
    }
    
    getMemoryUsage(): MemoryUsage {
        const memory = (performance as any).memory;
        if (!memory) {
            return {
                heapUsed: 0,
                heapTotal: 0,
                external: 0,
                rss: 0
            };
        }
        
        return {
            heapUsed: memory.usedJSHeapSize,
            heapTotal: memory.totalJSHeapSize,
            external: memory.jsHeapSizeLimit - memory.totalJSHeapSize,
            rss: memory.jsHeapSizeLimit
        };
    }
    
    getCPUUsage(): CPUUsage {
        // 브라우저에서는 직접적인 CPU 사용률 측정 불가
        return {
            user: 0,
            system: 0,
            total: 0
        };
    }
    
    getResourceTiming(): ResourceTiming[] {
        return performance.getEntriesByType('resource').map(entry => ({
            name: entry.name,
            duration: entry.duration,
            startTime: entry.startTime,
            transferSize: (entry as any).transferSize || 0
        }));
    }
}
```

## 10. 플랫폼별 최적화 전략

### 10.1 최적화 매니저

```typescript
/**
 * 플랫폼별 최적화 전략
 */
export class PlatformOptimizer {
    private static strategies = new Map<Platform, OptimizationStrategy>();
    
    static {
        this.registerStrategy(Platform.NODE, new NodeOptimizationStrategy());
        this.registerStrategy(Platform.BROWSER, new BrowserOptimizationStrategy());
        this.registerStrategy(Platform.REACT_NATIVE, new ReactNativeOptimizationStrategy());
    }
    
    /**
     * 플랫폼별 최적화 적용
     */
    static optimize(context: OptimizationContext): OptimizationResult {
        const platform = PlatformDetector.detect();
        const strategy = this.strategies.get(platform);
        
        if (!strategy) {
            console.warn(`No optimization strategy for platform: ${platform}`);
            return { optimized: false };
        }
        
        return strategy.optimize(context);
    }
}

/**
 * Node.js 최적화 전략
 */
export class NodeOptimizationStrategy implements OptimizationStrategy {
    optimize(context: OptimizationContext): OptimizationResult {
        const optimizations: Optimization[] = [];
        
        // 클러스터링 활용
        if (context.workloadType === 'cpu-intensive') {
            optimizations.push({
                type: 'clustering',
                config: {
                    workers: require('os').cpus().length
                }
            });
        }
        
        // 스트림 처리 최적화
        if (context.dataSize > 1024 * 1024 * 10) { // 10MB 이상
            optimizations.push({
                type: 'streaming',
                config: {
                    highWaterMark: 64 * 1024
                }
            });
        }
        
        // V8 최적화
        optimizations.push({
            type: 'v8-optimization',
            config: {
                maxOldSpaceSize: Math.floor(context.availableMemory * 0.8),
                optimizeForSize: context.constrainedMemory
            }
        });
        
        return {
            optimized: true,
            optimizations
        };
    }
}

/**
 * 브라우저 최적화 전략
 */
export class BrowserOptimizationStrategy implements OptimizationStrategy {
    optimize(context: OptimizationContext): OptimizationResult {
        const optimizations: Optimization[] = [];
        
        // Web Worker 활용
        if (context.workloadType === 'cpu-intensive' && 
            typeof Worker !== 'undefined') {
            optimizations.push({
                type: 'web-workers',
                config: {
                    workers: navigator.hardwareConcurrency || 4
                }
            });
        }
        
        // 청크 처리
        if (context.dataSize > 1024 * 1024) { // 1MB 이상
            optimizations.push({
                type: 'chunking',
                config: {
                    chunkSize: 64 * 1024,
                    processAsync: true
                }
            });
        }
        
        // 메모리 관리
        optimizations.push({
            type: 'memory-management',
            config: {
                gcThreshold: 50 * 1024 * 1024, // 50MB
                reuseBuffers: true
            }
        });
        
        return {
            optimized: true,
            optimizations
        };
    }
}
```

---

이 플랫폼 추상화 레이어는 Universal Workflow Engine이 다양한 JavaScript 실행 환경에서 일관되게 동작할 수 있도록 하는 핵심 구조입니다. 각 플랫폼의 특성을 최대한 활용하면서도 상위 레이어에는 통일된 인터페이스를 제공합니다.