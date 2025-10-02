/**
 * Cache.ts
 * 워크플로우 캐싱 시스템
 * 다층 캐시, TTL, 무효화 전략 및 분산 캐시 지원
 */

export type CacheEvictionPolicy = 'lru' | 'lfu' | 'fifo' | 'ttl' | 'random';
export type CacheStorage = 'memory' | 'redis' | 'file' | 'hybrid';
export type CacheLevel = 'L1' | 'L2' | 'L3';

export interface CacheEntry<T = any> {
    /** 캐시 기본 정보 */
    key: string;
    value: T;
    
    /** 시간 정보 */
    createdAt: number;
    accessedAt: number;
    updatedAt: number;
    expiresAt?: number;
    
    /** 메타데이터 */
    size: number; // 바이트 단위
    hitCount: number;
    tags: Set<string>;
    metadata: { [key: string]: any };
    
    /** 계층 정보 */
    level: CacheLevel;
    version: number;
    
    /** 압축 정보 */
    compressed: boolean;
    originalSize?: number;
}

export interface CacheConfig {
    /** 기본 설정 */
    name: string;
    storage: CacheStorage;
    maxSize: number; // 바이트 단위
    maxEntries: number;
    
    /** TTL 설정 */
    defaultTtl: number; // 밀리초
    maxTtl: number;
    
    /** 제거 정책 */
    evictionPolicy: CacheEvictionPolicy;
    evictionBatchSize: number; // 한번에 제거할 항목 수
    
    /** 압축 설정 */
    compression: {
        enabled: boolean;
        threshold: number; // 압축 임계값 (바이트)
        algorithm: 'gzip' | 'lz4' | 'snappy';
    };
    
    /** 분산 설정 */
    distributed: {
        enabled: boolean;
        nodes?: string[];
        replicationFactor: number;
        consistencyLevel: 'eventual' | 'strong';
    };
    
    /** 모니터링 */
    monitoring: {
        enabled: boolean;
        metricsInterval: number;
        hitRateThreshold: number; // 히트율 임계값
    };
    
    /** 백그라운드 작업 */
    background: {
        cleanupInterval: number; // 정리 간격
        preloadEnabled: boolean; // 프리로드 기능
        writeBackEnabled: boolean; // 지연 쓰기
        writeBackInterval: number;
    };
}

export interface CachePattern {
    /** 패턴 정보 */
    name: string;
    pattern: string; // 키 패턴 (glob 또는 regex)
    isRegex: boolean;
    
    /** 캐시 설정 */
    ttl?: number;
    tags?: string[];
    level?: CacheLevel;
    
    /** 동작 */
    preload?: boolean;
    refreshAhead?: boolean; // 만료 전 갱신
    refreshThreshold?: number; // 갱신 임계값 (남은 TTL %)
    
    /** 메타데이터 */
    description?: string;
    createdAt: number;
}

export interface CacheStats {
    /** 기본 통계 */
    hitCount: number;
    missCount: number;
    hitRate: number;
    
    /** 크기 통계 */
    currentSize: number;
    maxSize: number;
    entryCount: number;
    maxEntries: number;
    utilizationRate: number;
    
    /** 성능 통계 */
    avgAccessTime: number;
    avgWriteTime: number;
    avgEvictionTime: number;
    
    /** 제거 통계 */
    evictionCount: number;
    expiredCount: number;
    
    /** 압축 통계 */
    compressedEntries: number;
    compressionRatio: number;
    compressionSavings: number;
    
    /** 시간대별 통계 */
    hourlyStats: {
        timestamp: number;
        hits: number;
        misses: number;
        evictions: number;
        size: number;
    }[];
    
    /** 레벨별 통계 */
    levelStats: {
        [level in CacheLevel]: {
            hitCount: number;
            missCount: number;
            size: number;
            entryCount: number;
        };
    };
}

export class WorkflowCache {
    private l1Cache = new Map<string, CacheEntry>(); // 메모리 캐시
    private l2Cache?: Map<string, CacheEntry>; // SSD/빠른 저장소
    private l3Cache?: Map<string, CacheEntry>; // HDD/느린 저장소
    
    private patterns: CachePattern[] = [];
    private stats: CacheStats;
    private accessTimes = new Map<string, number[]>();
    
    private cleanupTimer?: NodeJS.Timeout;
    private writeBackTimer?: NodeJS.Timeout;
    private writeBackQueue = new Set<string>();
    private compressionUtils?: CompressionUtils;

    constructor(private config: CacheConfig) {
        this.initializeStats();
        this.initializeStorage();
        this.startBackgroundTasks();
        
        if (config.compression.enabled) {
            this.compressionUtils = new CompressionUtils(config.compression.algorithm);
        }
    }

    /**
     * 기본 캐시 연산
     */
    async get<T = any>(key: string, level?: CacheLevel): Promise<T | null> {
        const startTime = Date.now();
        
        try {
            // 레벨별 순차 검색
            const searchLevels = level ? [level] : ['L1', 'L2', 'L3'] as CacheLevel[];
            
            for (const searchLevel of searchLevels) {
                const entry = await this.getFromLevel(key, searchLevel);
                
                if (entry) {
                    // 히트 통계 업데이트
                    this.stats.hitCount++;
                    this.stats.levelStats[searchLevel].hitCount++;
                    
                    // 액세스 시간 업데이트
                    entry.accessedAt = Date.now();
                    entry.hitCount++;
                    
                    // 상위 레벨로 승격 (캐시 워밍)
                    if (searchLevel !== 'L1') {
                        await this.promoteToHigherLevel(entry, searchLevel);
                    }
                    
                    // 만료 체크
                    if (this.isExpired(entry)) {
                        await this.delete(key);
                        break;
                    }
                    
                    // Refresh-ahead 체크
                    if (this.shouldRefreshAhead(entry)) {
                        this.scheduleRefresh(key);
                    }
                    
                    this.recordAccessTime(key, Date.now() - startTime);
                    return entry.value;
                }
            }
            
            // 미스 통계 업데이트
            this.stats.missCount++;
            this.recordAccessTime(key, Date.now() - startTime);
            
            return null;
            
        } catch (error) {
            console.error(`캐시 get 오류: ${key}`, error);
            return null;
        }
    }

    async set<T = any>(
        key: string, 
        value: T, 
        options: {
            ttl?: number;
            tags?: string[];
            level?: CacheLevel;
            metadata?: { [key: string]: any };
        } = {}
    ): Promise<boolean> {
        const startTime = Date.now();
        
        try {
            // 패턴 매칭으로 기본값 적용
            const pattern = this.findMatchingPattern(key);
            const finalOptions = {
                ttl: options.ttl || pattern?.ttl || this.config.defaultTtl,
                tags: new Set([...(options.tags || []), ...(pattern?.tags || [])]),
                level: options.level || pattern?.level || 'L1',
                metadata: options.metadata || {}
            };
            
            // 직렬화 및 크기 계산
            const serializedValue = this.serialize(value);
            const size = this.calculateSize(serializedValue);
            
            // 압축 검토
            let finalValue = serializedValue;
            let compressed = false;
            let originalSize = size;
            
            if (this.compressionUtils && size > this.config.compression.threshold) {
                const compressedData = await this.compressionUtils.compress(serializedValue);
                if (compressedData.length < size * 0.9) { // 10% 이상 압축시에만 적용
                    finalValue = compressedData;
                    compressed = true;
                }
            }
            
            // 캐시 엔트리 생성
            const entry: CacheEntry<T> = {
                key,
                value: finalValue,
                createdAt: Date.now(),
                accessedAt: Date.now(),
                updatedAt: Date.now(),
                expiresAt: finalOptions.ttl > 0 ? Date.now() + finalOptions.ttl : undefined,
                size: compressed ? finalValue.length : size,
                hitCount: 0,
                tags: finalOptions.tags,
                metadata: finalOptions.metadata,
                level: finalOptions.level,
                version: 1,
                compressed,
                originalSize: compressed ? originalSize : undefined
            };
            
            // 용량 체크 및 제거
            await this.ensureCapacity(entry.size);
            
            // 레벨별 저장
            await this.setToLevel(entry);
            
            // 통계 업데이트
            this.updateSetStats(entry);
            this.recordWriteTime(key, Date.now() - startTime);
            
            // 지연 쓰기 큐에 추가
            if (this.config.background.writeBackEnabled) {
                this.writeBackQueue.add(key);
            }
            
            return true;
            
        } catch (error) {
            console.error(`캐시 set 오류: ${key}`, error);
            return false;
        }
    }

    async delete(key: string): Promise<boolean> {
        try {
            let deleted = false;
            
            // 모든 레벨에서 삭제
            for (const level of ['L1', 'L2', 'L3'] as CacheLevel[]) {
                const cache = this.getCacheForLevel(level);
                if (cache?.has(key)) {
                    const entry = cache.get(key)!;
                    cache.delete(key);
                    
                    // 통계 업데이트
                    this.stats.currentSize -= entry.size;
                    this.stats.entryCount--;
                    this.stats.levelStats[level].size -= entry.size;
                    this.stats.levelStats[level].entryCount--;
                    
                    deleted = true;
                }
            }
            
            // 액세스 시간 기록 정리
            this.accessTimes.delete(key);
            
            // 지연 쓰기 큐에서 제거
            this.writeBackQueue.delete(key);
            
            return deleted;
            
        } catch (error) {
            console.error(`캐시 delete 오류: ${key}`, error);
            return false;
        }
    }

    async has(key: string): Promise<boolean> {
        // 모든 레벨 확인
        for (const level of ['L1', 'L2', 'L3'] as CacheLevel[]) {
            const cache = this.getCacheForLevel(level);
            if (cache?.has(key)) {
                const entry = cache.get(key)!;
                
                // 만료 체크
                if (this.isExpired(entry)) {
                    await this.delete(key);
                    return false;
                }
                
                return true;
            }
        }
        
        return false;
    }

    async clear(pattern?: string): Promise<number> {
        let deletedCount = 0;
        
        try {
            if (pattern) {
                // 패턴 매칭으로 선택적 삭제
                const regex = new RegExp(pattern);
                const keysToDelete: string[] = [];
                
                for (const level of ['L1', 'L2', 'L3'] as CacheLevel[]) {
                    const cache = this.getCacheForLevel(level);
                    if (cache) {
                        for (const key of cache.keys()) {
                            if (regex.test(key)) {
                                keysToDelete.push(key);
                            }
                        }
                    }
                }
                
                for (const key of keysToDelete) {
                    if (await this.delete(key)) {
                        deletedCount++;
                    }
                }
            } else {
                // 전체 삭제
                for (const level of ['L1', 'L2', 'L3'] as CacheLevel[]) {
                    const cache = this.getCacheForLevel(level);
                    if (cache) {
                        deletedCount += cache.size;
                        cache.clear();
                    }
                }
                
                this.accessTimes.clear();
                this.writeBackQueue.clear();
                this.initializeStats();
            }
            
            return deletedCount;
            
        } catch (error) {
            console.error(`캐시 clear 오류:`, error);
            return 0;
        }
    }

    /**
     * 고급 연산
     */
    async mget<T = any>(keys: string[]): Promise<Map<string, T | null>> {
        const result = new Map<string, T | null>();
        
        // 병렬로 가져오기
        const promises = keys.map(async key => {
            const value = await this.get<T>(key);
            return { key, value };
        });
        
        const results = await Promise.allSettled(promises);
        
        results.forEach((result, index) => {
            if (result.status === 'fulfilled') {
                result.value && result.value.key !== undefined && 
                result.value.value !== undefined && 
                this.result.set(result.value.key, result.value.value);
            } else {
                this.result.set(keys[index], null);
            }
        });
        
        return result;
    }

    async mset<T = any>(entries: Array<{ key: string; value: T; options?: any }>): Promise<boolean[]> {
        // 병렬로 설정하기
        const promises = entries.map(entry => 
            this.set(entry.key, entry.value, entry.options)
        );
        
        const results = await Promise.allSettled(promises);
        
        return results.map(result => result.status === 'fulfilled' ? result.value : false);
    }

    async keys(pattern?: string): Promise<string[]> {
        const allKeys = new Set<string>();
        
        // 모든 레벨에서 키 수집
        for (const level of ['L1', 'L2', 'L3'] as CacheLevel[]) {
            const cache = this.getCacheForLevel(level);
            if (cache) {
                for (const key of cache.keys()) {
                    allKeys.add(key);
                }
            }
        }
        
        let keys = Array.from(allKeys);
        
        // 패턴 필터링
        if (pattern) {
            const regex = new RegExp(pattern);
            keys = keys.filter(key => regex.test(key));
        }
        
        return keys;
    }

    async expire(key: string, ttl: number): Promise<boolean> {
        try {
            // 모든 레벨에서 찾아서 TTL 설정
            for (const level of ['L1', 'L2', 'L3'] as CacheLevel[]) {
                const cache = this.getCacheForLevel(level);
                const entry = cache?.get(key);
                
                if (entry) {
                    entry.expiresAt = Date.now() + ttl;
                    entry.updatedAt = Date.now();
                    return true;
                }
            }
            
            return false;
            
        } catch (error) {
            console.error(`캐시 expire 오류: ${key}`, error);
            return false;
        }
    }

    async ttl(key: string): Promise<number> {
        try {
            // 모든 레벨에서 찾기
            for (const level of ['L1', 'L2', 'L3'] as CacheLevel[]) {
                const cache = this.getCacheForLevel(level);
                const entry = cache?.get(key);
                
                if (entry) {
                    if (!entry.expiresAt) {
                        return -1; // 영구
                    }
                    
                    const remaining = entry.expiresAt - Date.now();
                    return remaining > 0 ? remaining : 0;
                }
            }
            
            return -2; // 키 없음
            
        } catch (error) {
            console.error(`캐시 ttl 오류: ${key}`, error);
            return -2;
        }
    }

    /**
     * 태그 기반 무효화
     */
    async invalidateByTags(tags: string[]): Promise<number> {
        let invalidatedCount = 0;
        const keysToDelete: string[] = [];
        
        try {
            // 모든 레벨에서 태그 매칭 엔트리 찾기
            for (const level of ['L1', 'L2', 'L3'] as CacheLevel[]) {
                const cache = this.getCacheForLevel(level);
                if (cache) {
                    for (const [key, entry] of cache.entries()) {
                        const hasMatchingTag = tags.some(tag => entry.tags.has(tag));
                        if (hasMatchingTag) {
                            keysToDelete.push(key);
                        }
                    }
                }
            }
            
            // 찾은 키들 삭제
            for (const key of keysToDelete) {
                if (await this.delete(key)) {
                    invalidatedCount++;
                }
            }
            
            return invalidatedCount;
            
        } catch (error) {
            console.error(`태그 기반 무효화 오류:`, error);
            return 0;
        }
    }

    async touchByTags(tags: string[]): Promise<number> {
        let touchedCount = 0;
        
        try {
            // 모든 레벨에서 태그 매칭 엔트리 찾기
            for (const level of ['L1', 'L2', 'L3'] as CacheLevel[]) {
                const cache = this.getCacheForLevel(level);
                if (cache) {
                    for (const entry of cache.values()) {
                        const hasMatchingTag = tags.some(tag => entry.tags.has(tag));
                        if (hasMatchingTag) {
                            entry.accessedAt = Date.now();
                            touchedCount++;
                        }
                    }
                }
            }
            
            return touchedCount;
            
        } catch (error) {
            console.error(`태그 기반 터치 오류:`, error);
            return 0;
        }
    }

    /**
     * 패턴 관리
     */
    addPattern(pattern: CachePattern): void {
        this.patterns.push({
            ...pattern,
            createdAt: Date.now()
        });
        
        // 우선순위순 정렬 (패턴 길이 기준)
        this.patterns.sort((a, b) => b.pattern.length - a.pattern.length);
    }

    removePattern(name: string): boolean {
        const index = this.patterns.findIndex(p => p.name === name);
        if (index === -1) {
            return false;
        }
        
        this.patterns.splice(index, 1);
        return true;
    }

    getPatterns(): CachePattern[] {
        return [...this.patterns];
    }

    /**
     * 통계 및 모니터링
     */
    getStats(): CacheStats {
        this.updateRuntimeStats();
        return { ...this.stats };
    }

    getHealthStatus(): {
        status: 'healthy' | 'degraded' | 'unhealthy';
        issues: string[];
        recommendations: string[];
    } {
        const stats = this.getStats();
        const issues: string[] = [];
        const recommendations: string[] = [];
        
        // 히트율 체크
        if (stats.hitRate < this.config.monitoring.hitRateThreshold) {
            issues.push(`낮은 히트율: ${(stats.hitRate * 100).toFixed(1)}%`);
            recommendations.push('캐시 패턴 또는 TTL 설정 검토 필요');
        }
        
        // 용량 체크
        if (stats.utilizationRate > 0.9) {
            issues.push(`높은 메모리 사용률: ${(stats.utilizationRate * 100).toFixed(1)}%`);
            recommendations.push('캐시 크기 증설 또는 제거 정책 조정 필요');
        }
        
        // 평균 응답시간 체크
        if (stats.avgAccessTime > 10) {
            issues.push(`높은 평균 응답시간: ${stats.avgAccessTime.toFixed(2)}ms`);
            recommendations.push('캐시 구조 또는 저장소 최적화 필요');
        }
        
        const status = issues.length === 0 ? 'healthy' : 
                      issues.length <= 2 ? 'degraded' : 'unhealthy';
        
        return { status, issues, recommendations };
    }

    /**
     * 관리 연산
     */
    async warmup(loader: (key: string) => Promise<any>, keys: string[]): Promise<number> {
        let warmedCount = 0;
        
        const promises = keys.map(async key => {
            try {
                if (!(await this.has(key))) {
                    const value = await loader(key);
                    if (value !== null && value !== undefined) {
                        await this.set(key, value);
                        warmedCount++;
                    }
                }
            } catch (error) {
                console.error(`워밍업 실패: ${key}`, error);
            }
        });
        
        await Promise.allSettled(promises);
        return warmedCount;
    }

    async preload(pattern: string, loader: (key: string) => Promise<any>): Promise<number> {
        const keys = await this.keys(pattern);
        return this.warmup(loader, keys);
    }

    async cleanup(): Promise<{
        expired: number;
        evicted: number;
        compressed: number;
    }> {
        const result = {
            expired: 0,
            evicted: 0,
            compressed: 0
        };
        
        try {
            // 만료된 항목 제거
            result.expired = await this.cleanupExpired();
            
            // 용량 초과시 제거
            result.evicted = await this.evictIfNeeded();
            
            // 압축 최적화
            result.compressed = await this.optimizeCompression();
            
        } catch (error) {
            console.error('캐시 정리 오류:', error);
        }
        
        return result;
    }

    /**
     * 정리
     */
    dispose(): void {
        if (this.cleanupTimer) {
            clearInterval(this.cleanupTimer);
        }
        
        if (this.writeBackTimer) {
            clearInterval(this.writeBackTimer);
        }
        
        this.l1Cache.clear();
        this.l2Cache?.clear();
        this.l3Cache?.clear();
        this.accessTimes.clear();
        this.writeBackQueue.clear();
    }

    /**
     * 프라이빗 메소드들
     */

    private initializeStats(): void {
        this.stats = {
            hitCount: 0,
            missCount: 0,
            hitRate: 0,
            currentSize: 0,
            maxSize: this.config.maxSize,
            entryCount: 0,
            maxEntries: this.config.maxEntries,
            utilizationRate: 0,
            avgAccessTime: 0,
            avgWriteTime: 0,
            avgEvictionTime: 0,
            evictionCount: 0,
            expiredCount: 0,
            compressedEntries: 0,
            compressionRatio: 0,
            compressionSavings: 0,
            hourlyStats: [],
            levelStats: {
                'L1': { hitCount: 0, missCount: 0, size: 0, entryCount: 0 },
                'L2': { hitCount: 0, missCount: 0, size: 0, entryCount: 0 },
                'L3': { hitCount: 0, missCount: 0, size: 0, entryCount: 0 }
            }
        };
    }

    private initializeStorage(): void {
        // L2, L3 캐시 초기화 (설정에 따라)
        if (this.config.storage === 'hybrid') {
            this.l2Cache = new Map();
            this.l3Cache = new Map();
        }
    }

    private startBackgroundTasks(): void {
        // 정리 작업
        this.cleanupTimer = setInterval(() => {
            this.cleanup();
        }, this.config.background.cleanupInterval);
        
        // 지연 쓰기 작업
        if (this.config.background.writeBackEnabled) {
            this.writeBackTimer = setInterval(() => {
                this.processWriteBackQueue();
            }, this.config.background.writeBackInterval);
        }
    }

    private getCacheForLevel(level: CacheLevel): Map<string, CacheEntry> | undefined {
        switch (level) {
            case 'L1': return this.l1Cache;
            case 'L2': return this.l2Cache;
            case 'L3': return this.l3Cache;
        }
    }

    private async getFromLevel(key: string, level: CacheLevel): Promise<CacheEntry | null> {
        const cache = this.getCacheForLevel(level);
        return cache?.get(key) || null;
    }

    private async setToLevel(entry: CacheEntry): Promise<void> {
        const cache = this.getCacheForLevel(entry.level);
        
        if (cache) {
            cache.set(entry.key, entry);
        }
    }

    private async promoteToHigherLevel(entry: CacheEntry, currentLevel: CacheLevel): Promise<void> {
        // L2 → L1, L3 → L2 승격
        if (currentLevel === 'L2') {
            entry.level = 'L1';
            this.l1Cache.set(entry.key, entry);
            
            // 용량 체크 후 필요시 제거
            await this.ensureCapacity(entry.size);
        } else if (currentLevel === 'L3') {
            entry.level = 'L2';
            this.l2Cache?.set(entry.key, entry);
        }
    }

    private isExpired(entry: CacheEntry): boolean {
        return entry.expiresAt ? Date.now() > entry.expiresAt : false;
    }

    private shouldRefreshAhead(entry: CacheEntry): boolean {
        if (!entry.expiresAt) return false;
        
        const pattern = this.findMatchingPattern(entry.key);
        if (!pattern?.refreshAhead) return false;
        
        const remaining = entry.expiresAt - Date.now();
        const total = entry.expiresAt - entry.createdAt;
        const remainingPercent = (remaining / total) * 100;
        
        return remainingPercent <= (pattern.refreshThreshold || 20);
    }

    private scheduleRefresh(key: string): void {
        // 비동기로 새로 고침 스케줄링
        setTimeout(async () => {
            // 실제 구현에서는 원본 데이터 소스에서 다시 로드
            console.log(`Refresh ahead triggered for key: ${key}`);
        }, 0);
    }

    private findMatchingPattern(key: string): CachePattern | null {
        for (const pattern of this.patterns) {
            if (pattern.isRegex) {
                const regex = new RegExp(pattern.pattern);
                if (regex.test(key)) {
                    return pattern;
                }
            } else {
                // Glob 패턴 매칭 (간단한 구현)
                const regexPattern = pattern.pattern
                    .replace(/\*/g, '.*')
                    .replace(/\?/g, '.');
                const regex = new RegExp(`^${regexPattern}$`);
                
                if (regex.test(key)) {
                    return pattern;
                }
            }
        }
        
        return null;
    }

    private serialize<T>(value: T): string {
        return JSON.stringify(value);
    }

    private deserialize<T>(data: string): T {
        return JSON.parse(data);
    }

    private calculateSize(data: string): number {
        return Buffer.byteLength(data, 'utf8');
    }

    private async ensureCapacity(requiredSize: number): Promise<void> {
        while (this.stats.currentSize + requiredSize > this.config.maxSize ||
               this.stats.entryCount >= this.config.maxEntries) {
            
            const evicted = await this.evictOne();
            if (!evicted) {
                break; // 더 이상 제거할 항목이 없음
            }
        }
    }

    private async evictOne(): Promise<boolean> {
        const startTime = Date.now();
        
        try {
            let evictedEntry: CacheEntry | null = null;
            let evictedCache: Map<string, CacheEntry> | null = null;
            
            // 정책에 따른 제거 후보 선택
            switch (this.config.evictionPolicy) {
                case 'lru':
                    ({ entry: evictedEntry, cache: evictedCache } = this.findLRUEntry());
                    break;
                case 'lfu':
                    ({ entry: evictedEntry, cache: evictedCache } = this.findLFUEntry());
                    break;
                case 'fifo':
                    ({ entry: evictedEntry, cache: evictedCache } = this.findFIFOEntry());
                    break;
                case 'ttl':
                    ({ entry: evictedEntry, cache: evictedCache } = this.findTTLEntry());
                    break;
                case 'random':
                    ({ entry: evictedEntry, cache: evictedCache } = this.findRandomEntry());
                    break;
            }
            
            if (evictedEntry && evictedCache) {
                evictedCache.delete(evictedEntry.key);
                
                // 통계 업데이트
                this.stats.currentSize -= evictedEntry.size;
                this.stats.entryCount--;
                this.stats.evictionCount++;
                this.stats.levelStats[evictedEntry.level].size -= evictedEntry.size;
                this.stats.levelStats[evictedEntry.level].entryCount--;
                
                // 액세스 시간 기록 정리
                this.accessTimes.delete(evictedEntry.key);
                
                const evictionTime = Date.now() - startTime;
                this.stats.avgEvictionTime = (this.stats.avgEvictionTime + evictionTime) / 2;
                
                return true;
            }
            
            return false;
            
        } catch (error) {
            console.error('캐시 제거 오류:', error);
            return false;
        }
    }

    private findLRUEntry(): { entry: CacheEntry | null; cache: Map<string, CacheEntry> | null } {
        let oldestEntry: CacheEntry | null = null;
        let oldestCache: Map<string, CacheEntry> | null = null;
        
        for (const level of ['L3', 'L2', 'L1'] as CacheLevel[]) {
            const cache = this.getCacheForLevel(level);
            if (!cache) continue;
            
            for (const entry of cache.values()) {
                if (!oldestEntry || entry.accessedAt < oldestEntry.accessedAt) {
                    oldestEntry = entry;
                    oldestCache = cache;
                }
            }
        }
        
        return { entry: oldestEntry, cache: oldestCache };
    }

    private findLFUEntry(): { entry: CacheEntry | null; cache: Map<string, CacheEntry> | null } {
        let leastUsedEntry: CacheEntry | null = null;
        let leastUsedCache: Map<string, CacheEntry> | null = null;
        
        for (const level of ['L3', 'L2', 'L1'] as CacheLevel[]) {
            const cache = this.getCacheForLevel(level);
            if (!cache) continue;
            
            for (const entry of cache.values()) {
                if (!leastUsedEntry || entry.hitCount < leastUsedEntry.hitCount) {
                    leastUsedEntry = entry;
                    leastUsedCache = cache;
                }
            }
        }
        
        return { entry: leastUsedEntry, cache: leastUsedCache };
    }

    private findFIFOEntry(): { entry: CacheEntry | null; cache: Map<string, CacheEntry> | null } {
        let oldestEntry: CacheEntry | null = null;
        let oldestCache: Map<string, CacheEntry> | null = null;
        
        for (const level of ['L3', 'L2', 'L1'] as CacheLevel[]) {
            const cache = this.getCacheForLevel(level);
            if (!cache) continue;
            
            for (const entry of cache.values()) {
                if (!oldestEntry || entry.createdAt < oldestEntry.createdAt) {
                    oldestEntry = entry;
                    oldestCache = cache;
                }
            }
        }
        
        return { entry: oldestEntry, cache: oldestCache };
    }

    private findTTLEntry(): { entry: CacheEntry | null; cache: Map<string, CacheEntry> | null } {
        let soonestExpiry: CacheEntry | null = null;
        let soonestCache: Map<string, CacheEntry> | null = null;
        
        for (const level of ['L3', 'L2', 'L1'] as CacheLevel[]) {
            const cache = this.getCacheForLevel(level);
            if (!cache) continue;
            
            for (const entry of cache.values()) {
                if (entry.expiresAt && (!soonestExpiry || entry.expiresAt < (soonestExpiry.expiresAt || Infinity))) {
                    soonestExpiry = entry;
                    soonestCache = cache;
                }
            }
        }
        
        return { entry: soonestExpiry, cache: soonestCache };
    }

    private findRandomEntry(): { entry: CacheEntry | null; cache: Map<string, CacheEntry> | null } {
        const allEntries: { entry: CacheEntry; cache: Map<string, CacheEntry> }[] = [];
        
        for (const level of ['L3', 'L2', 'L1'] as CacheLevel[]) {
            const cache = this.getCacheForLevel(level);
            if (!cache) continue;
            
            for (const entry of cache.values()) {
                allEntries.push({ entry, cache });
            }
        }
        
        if (allEntries.length === 0) {
            return { entry: null, cache: null };
        }
        
        const randomIndex = Math.floor(Math.random() * allEntries.length);
        const selected = allEntries[randomIndex];
        
        return { entry: selected.entry, cache: selected.cache };
    }

    private async cleanupExpired(): Promise<number> {
        let expiredCount = 0;
        const now = Date.now();
        const keysToDelete: string[] = [];
        
        // 만료된 항목 찾기
        for (const level of ['L1', 'L2', 'L3'] as CacheLevel[]) {
            const cache = this.getCacheForLevel(level);
            if (!cache) continue;
            
            for (const [key, entry] of cache.entries()) {
                if (entry.expiresAt && now > entry.expiresAt) {
                    keysToDelete.push(key);
                }
            }
        }
        
        // 만료된 항목 삭제
        for (const key of keysToDelete) {
            if (await this.delete(key)) {
                expiredCount++;
            }
        }
        
        this.stats.expiredCount += expiredCount;
        return expiredCount;
    }

    private async evictIfNeeded(): Promise<number> {
        let evictedCount = 0;
        
        // 용량 초과 또는 항목 수 초과시 제거
        while ((this.stats.currentSize > this.config.maxSize || 
                this.stats.entryCount > this.config.maxEntries) &&
               evictedCount < this.config.evictionBatchSize) {
            
            if (await this.evictOne()) {
                evictedCount++;
            } else {
                break;
            }
        }
        
        return evictedCount;
    }

    private async optimizeCompression(): Promise<number> {
        if (!this.compressionUtils) {
            return 0;
        }
        
        let compressedCount = 0;
        
        // 압축 가능한 큰 항목들 찾기
        for (const level of ['L1', 'L2', 'L3'] as CacheLevel[]) {
            const cache = this.getCacheForLevel(level);
            if (!cache) continue;
            
            for (const entry of cache.values()) {
                if (!entry.compressed && 
                    entry.size > this.config.compression.threshold) {
                    
                    try {
                        const compressedData = await this.compressionUtils.compress(entry.value);
                        
                        if (compressedData.length < entry.size * 0.9) {
                            entry.originalSize = entry.size;
                            entry.value = compressedData;
                            entry.size = compressedData.length;
                            entry.compressed = true;
                            
                            compressedCount++;
                        }
                    } catch (error) {
                        console.error(`압축 실패: ${entry.key}`, error);
                    }
                }
            }
        }
        
        this.stats.compressedEntries += compressedCount;
        return compressedCount;
    }

    private updateSetStats(entry: CacheEntry): void {
        this.stats.currentSize += entry.size;
        this.stats.entryCount++;
        this.stats.levelStats[entry.level].size += entry.size;
        this.stats.levelStats[entry.level].entryCount++;
        
        if (entry.compressed) {
            this.stats.compressedEntries++;
        }
    }

    private updateRuntimeStats(): void {
        // 히트율 계산
        const totalRequests = this.stats.hitCount + this.stats.missCount;
        this.stats.hitRate = totalRequests > 0 ? this.stats.hitCount / totalRequests : 0;
        
        // 사용률 계산
        this.stats.utilizationRate = this.stats.currentSize / this.config.maxSize;
        
        // 압축률 계산
        let totalOriginalSize = 0;
        let totalCompressedSize = 0;
        
        for (const level of ['L1', 'L2', 'L3'] as CacheLevel[]) {
            const cache = this.getCacheForLevel(level);
            if (!cache) continue;
            
            for (const entry of cache.values()) {
                if (entry.compressed && entry.originalSize) {
                    totalOriginalSize += entry.originalSize;
                    totalCompressedSize += entry.size;
                }
            }
        }
        
        if (totalOriginalSize > 0) {
            this.stats.compressionRatio = totalCompressedSize / totalOriginalSize;
            this.stats.compressionSavings = totalOriginalSize - totalCompressedSize;
        }
    }

    private recordAccessTime(key: string, accessTime: number): void {
        if (!this.accessTimes.has(key)) {
            this.accessTimes.set(key, []);
        }
        
        const times = this.accessTimes.get(key)!;
        times.push(accessTime);
        
        // 최근 100개만 유지
        if (times.length > 100) {
            times.shift();
        }
        
        // 평균 계산
        const avgTime = times.reduce((sum, time) => sum + time, 0) / times.length;
        this.stats.avgAccessTime = (this.stats.avgAccessTime + avgTime) / 2;
    }

    private recordWriteTime(key: string, writeTime: number): void {
        this.stats.avgWriteTime = (this.stats.avgWriteTime + writeTime) / 2;
    }

    private async processWriteBackQueue(): Promise<void> {
        const batchSize = Math.min(this.writeBackQueue.size, 10);
        const batch = Array.from(this.writeBackQueue).slice(0, batchSize);
        
        for (const key of batch) {
            try {
                // 실제 구현에서는 영구 저장소에 쓰기
                console.log(`Writing back to storage: ${key}`);
                this.writeBackQueue.delete(key);
            } catch (error) {
                console.error(`Write back failed: ${key}`, error);
            }
        }
    }
}

/**
 * 압축 유틸리티
 */
class CompressionUtils {
    constructor(private algorithm: 'gzip' | 'lz4' | 'snappy') {}
    
    async compress(data: string): Promise<string> {
        // 실제 구현에서는 선택된 알고리즘으로 압축
        switch (this.algorithm) {
            case 'gzip':
                return this.gzipCompress(data);
            case 'lz4':
                return this.lz4Compress(data);
            case 'snappy':
                return this.snappyCompress(data);
            default:
                return data;
        }
    }
    
    async decompress(data: string): Promise<string> {
        // 실제 구현에서는 선택된 알고리즘으로 압축 해제
        switch (this.algorithm) {
            case 'gzip':
                return this.gzipDecompress(data);
            case 'lz4':
                return this.lz4Decompress(data);
            case 'snappy':
                return this.snappyDecompress(data);
            default:
                return data;
        }
    }
    
    private gzipCompress(data: string): string {
        // GZIP 압축 구현 (모의)
        return `gzip:${data}`;
    }
    
    private gzipDecompress(data: string): string {
        // GZIP 압축 해제 구현 (모의)
        return data.replace('gzip:', '');
    }
    
    private lz4Compress(data: string): string {
        // LZ4 압축 구현 (모의)
        return `lz4:${data}`;
    }
    
    private lz4Decompress(data: string): string {
        // LZ4 압축 해제 구현 (모의)
        return data.replace('lz4:', '');
    }
    
    private snappyCompress(data: string): string {
        // Snappy 압축 구현 (모의)
        return `snappy:${data}`;
    }
    
    private snappyDecompress(data: string): string {
        // Snappy 압축 해제 구현 (모의)
        return data.replace('snappy:', '');
    }
}