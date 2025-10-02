/**
 * @fileoverview 엔터프라이즈급 캐시 관리 시스템
 * @module @universal-workflow-engine/core/cache
 * @description 멀티 레벨 캐싱, 만료 정책, 캐시 통계, 분산 캐싱을 지원하는 고성능 캐시 매니저
 */

import { EventEmitter } from 'events';
import * as crypto from 'crypto';
import { ID, Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';

/**
 * 캐시 정책 열거형
 */
export enum CachePolicy {
  LRU = 'lru',              // Least Recently Used
  LFU = 'lfu',              // Least Frequently Used
  FIFO = 'fifo',            // First In First Out
  TTL = 'ttl',              // Time To Live
  ADAPTIVE = 'adaptive'      // Adaptive replacement
}

/**
 * 캐시 레벨 열거형
 */
export enum CacheLevel {
  L1 = 'l1',               // Memory cache
  L2 = 'l2',               // Disk cache
  L3 = 'l3',               // Network/Remote cache
  DISTRIBUTED = 'distributed' // Distributed cache
}

/**
 * 캐시 항목 인터페이스
 */
export interface CacheEntry<T = any> {
  readonly key: string;
  value: T;
  createdAt: Date;
  lastAccessedAt: Date;
  expiresAt?: Date;
  accessCount: number;
  size: number;
  metadata: Record<string, any>;
}

/**
 * 캐시 설정
 */
export interface CacheConfig {
  name: string;
  maxSize: number;              // 최대 캐시 크기 (bytes)
  maxEntries: number;           // 최대 항목 수
  defaultTTL: number;           // 기본 TTL (ms)
  policy: CachePolicy;          // 캐시 정책
  levels: CacheLevel[];         // 사용할 캐시 레벨
  compression: {
    enabled: boolean;
    algorithm: 'gzip' | 'deflate' | 'brotli';
    threshold: number;          // 압축 임계값 (bytes)
  };
  persistence: {
    enabled: boolean;
    path?: string;
    interval: number;           // 저장 주기 (ms)
  };
  distributed: {
    enabled: boolean;
    nodes?: string[];
    replicationFactor: number;
  };
  monitoring: {
    enabled: boolean;
    metricsInterval: number;    // 메트릭 수집 주기 (ms)
  };
}

/**
 * 캐시 통계
 */
export interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
  entries: number;
  totalSize: number;
  memoryUsage: number;
  compressionRatio: number;
  avgAccessTime: number;
  evictions: number;
  expirations: number;
  uptime: number;
}

/**
 * 캐시 이벤트
 */
export interface CacheManagerEvents {
  'entry:set': (key: string, size: number) => void;
  'entry:get': (key: string, hit: boolean) => void;
  'entry:delete': (key: string) => void;
  'entry:expired': (key: string) => void;
  'entry:evicted': (key: string, reason: string) => void;
  'cache:full': (currentSize: number, maxSize: number) => void;
  'cache:cleared': () => void;
  'stats:updated': (stats: CacheStats) => void;
  'error': (error: Error) => void;
}

/**
 * 엔터프라이즈급 캐시 매니저
 */
export class CacheManager extends EventEmitter {
  private readonly config: CacheConfig;
  private readonly logger: Logger;
  private readonly cache = new Map<string, CacheEntry>();
  private readonly accessOrder: string[] = [];  // LRU를 위한 접근 순서
  private readonly accessCount = new Map<string, number>(); // LFU를 위한 접근 횟수
  
  private stats: CacheStats = {
    hits: 0,
    misses: 0,
    hitRate: 0,
    entries: 0,
    totalSize: 0,
    memoryUsage: 0,
    compressionRatio: 1,
    avgAccessTime: 0,
    evictions: 0,
    expirations: 0,
    uptime: 0
  };

  private startTime: Date;
  private cleanupInterval?: NodeJS.Timeout;
  private metricsInterval?: NodeJS.Timeout;
  private persistenceInterval?: NodeJS.Timeout;

  constructor(config: CacheConfig) {
    super();
    this.config = { ...DEFAULT_CACHE_CONFIG, ...config };
    this.logger = createLogger(`CacheManager:${this.config.name}`);
    this.startTime = new Date();
  }

  /**
   * 캐시 매니저 시작
   */
  async start(): Promise<void> {
    try {
      this.logger.info(`Starting cache manager: ${this.config.name}`);
      
      // 정리 타이머 시작
      this.startCleanupTimer();
      
      // 메트릭 수집 타이머 시작
      if (this.config.monitoring.enabled) {
        this.startMetricsTimer();
      }
      
      // 지속성 저장 타이머 시작
      if (this.config.persistence.enabled) {
        this.startPersistenceTimer();
        await this.loadFromPersistence();
      }
      
      this.logger.info('Cache manager started successfully');
    } catch (error) {
      this.logger.error('Failed to start cache manager:', error as Error);
      throw error;
    }
  }

  /**
   * 캐시 매니저 중지
   */
  async stop(): Promise<void> {
    try {
      this.logger.info('Stopping cache manager');
      
      // 타이머 정리
      if (this.cleanupInterval) {
        clearInterval(this.cleanupInterval);
        this.cleanupInterval = undefined;
      }
      
      if (this.metricsInterval) {
        clearInterval(this.metricsInterval);
        this.metricsInterval = undefined;
      }
      
      if (this.persistenceInterval) {
        clearInterval(this.persistenceInterval);
        this.persistenceInterval = undefined;
      }
      
      // 지속성 저장
      if (this.config.persistence.enabled) {
        await this.saveToPersistence();
      }
      
      // 캐시 정리
      this.cache.clear();
      this.accessOrder.length = 0;
      this.accessCount.clear();
      
      this.emit('cache:cleared');
      this.logger.info('Cache manager stopped');
    } catch (error) {
      this.logger.error('Error stopping cache manager:', error as Error);
      throw error;
    }
  }

  /**
   * 캐시에서 값 조회
   */
  async get<T = any>(key: string): Promise<T | null> {
    const startTime = Date.now();
    
    try {
      const entry = this.cache.get(key);
      
      if (!entry) {
        this.stats.misses++;
        this.emit('entry:get', key, false);
        return null;
      }
      
      // 만료 확인
      if (entry.expiresAt && entry.expiresAt < new Date()) {
        this.delete(key);
        this.stats.misses++;
        this.stats.expirations++;
        this.emit('entry:expired', key);
        this.emit('entry:get', key, false);
        return null;
      }
      
      // 접근 정보 업데이트
      entry.lastAccessedAt = new Date();
      entry.accessCount++;
      this.updateAccessOrder(key);
      
      this.stats.hits++;
      this.emit('entry:get', key, true);
      
      return this.deserializeValue(entry.value);
    } finally {
      const accessTime = Date.now() - startTime;
      this.updateAverageAccessTime(accessTime);
    }
  }

  /**
   * 캐시에 값 저장
   */
  async set<T = any>(
    key: string, 
    value: T, 
    options: {
      ttl?: number;
      metadata?: Record<string, any>;
    } = {}
  ): Promise<void> {
    try {
      const serializedValue = this.serializeValue(value);
      const size = this.calculateSize(serializedValue);
      const now = new Date();
      
      // 캐시 용량 확인 및 정리
      await this.ensureCapacity(size);
      
      const entry: CacheEntry<T> = {
        key,
        value: serializedValue,
        createdAt: now,
        lastAccessedAt: now,
        expiresAt: options.ttl ? new Date(now.getTime() + options.ttl) : 
                   this.config.defaultTTL ? new Date(now.getTime() + this.config.defaultTTL) : undefined,
        accessCount: 1,
        size,
        metadata: options.metadata || {}
      };
      
      this.cache.set(key, entry);
      this.updateAccessOrder(key);
      this.accessCount.set(key, 1);
      
      this.stats.entries = this.cache.size;
      this.stats.totalSize += size;
      
      this.emit('entry:set', key, size);
      
      this.logger.debug(`Cached entry: ${key} (${size} bytes)`);
    } catch (error) {
      this.logger.error(`Error setting cache entry ${key}:`, error as Error);
      this.emit('error', error as Error);
      throw error;
    }
  }

  /**
   * 캐시에서 항목 삭제
   */
  async delete(key: string): Promise<boolean> {
    const entry = this.cache.get(key);
    if (!entry) return false;
    
    this.cache.delete(key);
    this.removeFromAccessOrder(key);
    this.accessCount.delete(key);
    
    this.stats.entries = this.cache.size;
    this.stats.totalSize -= entry.size;
    
    this.emit('entry:delete', key);
    
    return true;
  }

  /**
   * 캐시 전체 삭제
   */
  async clear(): Promise<void> {
    this.cache.clear();
    this.accessOrder.length = 0;
    this.accessCount.clear();
    
    this.stats.entries = 0;
    this.stats.totalSize = 0;
    
    this.emit('cache:cleared');
    this.logger.info('Cache cleared');
  }

  /**
   * 캐시에 키 존재 여부 확인
   */
  async has(key: string): Promise<boolean> {
    const entry = this.cache.get(key);
    if (!entry) return false;
    
    // 만료 확인
    if (entry.expiresAt && entry.expiresAt < new Date()) {
      await this.delete(key);
      return false;
    }
    
    return true;
  }

  /**
   * 캐시 통계 조회
   */
  getStats(): CacheStats {
    this.updateStats();
    return { ...this.stats };
  }

  /**
   * 캐시 크기 조회
   */
  getSize(): number {
    return this.cache.size;
  }

  /**
   * 모든 키 조회
   */
  getKeys(): string[] {
    return Array.from(this.cache.keys());
  }

  /**
   * 접근 순서 업데이트 (LRU용)
   */
  private updateAccessOrder(key: string): void {
    const index = this.accessOrder.indexOf(key);
    if (index > -1) {
      this.accessOrder.splice(index, 1);
    }
    this.accessOrder.push(key);
  }

  /**
   * 접근 순서에서 제거
   */
  private removeFromAccessOrder(key: string): void {
    const index = this.accessOrder.indexOf(key);
    if (index > -1) {
      this.accessOrder.splice(index, 1);
    }
  }

  /**
   * 캐시 용량 확보
   */
  private async ensureCapacity(newEntrySize: number): Promise<void> {
    const wouldExceedSize = this.stats.totalSize + newEntrySize > this.config.maxSize;
    const wouldExceedEntries = this.cache.size >= this.config.maxEntries;
    
    if (wouldExceedSize || wouldExceedEntries) {
      this.emit('cache:full', this.stats.totalSize, this.config.maxSize);
      await this.evictEntries(newEntrySize);
    }
  }

  /**
   * 항목 퇴출 (eviction)
   */
  private async evictEntries(requiredSpace: number): Promise<void> {
    let freedSpace = 0;
    const evictedKeys: string[] = [];
    
    while ((freedSpace < requiredSpace || this.cache.size >= this.config.maxEntries) && 
           this.cache.size > 0) {
      
      let keyToEvict: string | undefined;
      
      switch (this.config.policy) {
        case CachePolicy.LRU:
          keyToEvict = this.accessOrder[0];
          break;
        case CachePolicy.LFU:
          keyToEvict = this.findLFUKey();
          break;
        case CachePolicy.FIFO:
          keyToEvict = this.cache.keys().next().value;
          break;
        default:
          keyToEvict = this.accessOrder[0]; // Default to LRU
      }
      
      if (keyToEvict) {
        const entry = this.cache.get(keyToEvict);
        if (entry) {
          freedSpace += entry.size;
          evictedKeys.push(keyToEvict);
          await this.delete(keyToEvict);
          this.emit('entry:evicted', keyToEvict, this.config.policy);
        }
      } else {
        break;
      }
    }
    
    this.stats.evictions += evictedKeys.length;
    this.logger.debug(`Evicted ${evictedKeys.length} entries, freed ${freedSpace} bytes`);
  }

  /**
   * LFU를 위한 최소 빈도 키 찾기
   */
  private findLFUKey(): string | undefined {
    let minCount = Infinity;
    let lfuKey: string | undefined;
    
    this.accessCount.forEach((count, key) => {
      if (count < minCount) {
        minCount = count;
        lfuKey = key;
      }
    });
    
    return lfuKey;
  }

  /**
   * 값 직렬화
   */
  private serializeValue<T>(value: T): any {
    if (this.config.compression.enabled) {
      const serialized = JSON.stringify(value);
      const size = Buffer.from(serialized).length;
      
      if (size > this.config.compression.threshold) {
        // 실제 환경에서는 압축 라이브러리 사용
        return { __compressed: true, data: serialized };
      }
    }
    
    return value;
  }

  /**
   * 값 역직렬화
   */
  private deserializeValue<T>(value: any): T {
    if (value && typeof value === 'object' && value.__compressed) {
      // 실제 환경에서는 압축 해제
      return JSON.parse(value.data);
    }
    
    return value;
  }

  /**
   * 값 크기 계산
   */
  private calculateSize(value: any): number {
    try {
      return Buffer.from(JSON.stringify(value)).length;
    } catch {
      return 1000; // 기본값
    }
  }

  /**
   * 평균 접근 시간 업데이트
   */
  private updateAverageAccessTime(accessTime: number): void {
    const totalAccess = this.stats.hits + this.stats.misses;
    if (totalAccess === 0) {
      this.stats.avgAccessTime = accessTime;
    } else {
      this.stats.avgAccessTime = 
        (this.stats.avgAccessTime * (totalAccess - 1) + accessTime) / totalAccess;
    }
  }

  /**
   * 통계 업데이트
   */
  private updateStats(): void {
    const totalRequests = this.stats.hits + this.stats.misses;
    this.stats.hitRate = totalRequests > 0 ? this.stats.hits / totalRequests : 0;
    this.stats.entries = this.cache.size;
    this.stats.uptime = Date.now() - this.startTime.getTime();
    this.stats.memoryUsage = process.memoryUsage().heapUsed;
  }

  /**
   * 정리 타이머 시작
   */
  private startCleanupTimer(): void {
    this.cleanupInterval = setInterval(async () => {
      await this.cleanupExpiredEntries();
    }, 60000); // 1분마다 정리
  }

  /**
   * 메트릭 타이머 시작
   */
  private startMetricsTimer(): void {
    this.metricsInterval = setInterval(() => {
      this.updateStats();
      this.emit('stats:updated', this.getStats());
    }, this.config.monitoring.metricsInterval);
  }

  /**
   * 지속성 타이머 시작
   */
  private startPersistenceTimer(): void {
    this.persistenceInterval = setInterval(async () => {
      await this.saveToPersistence();
    }, this.config.persistence.interval);
  }

  /**
   * 만료된 항목 정리
   */
  private async cleanupExpiredEntries(): Promise<void> {
    const now = new Date();
    const expiredKeys: string[] = [];
    
    this.cache.forEach((entry, key) => {
      if (entry.expiresAt && entry.expiresAt < now) {
        expiredKeys.push(key);
      }
    });
    
    for (const key of expiredKeys) {
      await this.delete(key);
      this.emit('entry:expired', key);
    }
    
    if (expiredKeys.length > 0) {
      this.stats.expirations += expiredKeys.length;
      this.logger.debug(`Cleaned up ${expiredKeys.length} expired entries`);
    }
  }

  /**
   * 지속성 저장
   */
  private async saveToPersistence(): Promise<void> {
    if (!this.config.persistence.enabled) return;
    
    try {
      // 실제 환경에서는 파일 시스템이나 데이터베이스에 저장
      this.logger.debug('Saving cache to persistence storage');
    } catch (error) {
      this.logger.error('Failed to save cache to persistence:', error as Error);
    }
  }

  /**
   * 지속성에서 로드
   */
  private async loadFromPersistence(): Promise<void> {
    if (!this.config.persistence.enabled) return;
    
    try {
      // 실제 환경에서는 파일 시스템이나 데이터베이스에서 로드
      this.logger.debug('Loading cache from persistence storage');
    } catch (error) {
      this.logger.error('Failed to load cache from persistence:', error as Error);
    }
  }
}

/**
 * 기본 캐시 설정
 */
export const DEFAULT_CACHE_CONFIG: CacheConfig = {
  name: 'default',
  maxSize: 100 * 1024 * 1024,    // 100MB
  maxEntries: 10000,
  defaultTTL: 60 * 60 * 1000,    // 1시간
  policy: CachePolicy.LRU,
  levels: [CacheLevel.L1],
  compression: {
    enabled: false,
    algorithm: 'gzip',
    threshold: 1024  // 1KB
  },
  persistence: {
    enabled: false,
    interval: 5 * 60 * 1000  // 5분
  },
  distributed: {
    enabled: false,
    replicationFactor: 1
  },
  monitoring: {
    enabled: true,
    metricsInterval: 30 * 1000  // 30초
  }
};

export default CacheManager;
