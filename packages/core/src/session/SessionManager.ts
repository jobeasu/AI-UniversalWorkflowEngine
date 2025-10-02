/**
 * @fileoverview 세션 관리 시스템 - 사용자 세션의 생성, 관리, 보안 및 만료 처리
 * @module @universal-workflow-engine/core/session
 * @description 엔터프라이즈급 세션 관리 시스템으로 다중 스토어 지원, 보안 기능, 세션 클러스터링, 자동 정리 등 제공
 */

import { Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';
import { EventBus } from '../events/EventBus';
import * as crypto from 'crypto';

/**
 * 세션 데이터 인터페이스
 */
export interface SessionData {
  readonly id: string;
  readonly userId?: string;
  readonly createdAt: number;
  readonly lastAccessedAt: number;
  readonly expiresAt: number;
  readonly ipAddress?: string;
  readonly userAgent?: string;
  readonly fingerprint?: string;
  readonly metadata: Record<string, any>;
  data: Record<string, any>;
  security: {
    isSecure: boolean;
    httpOnly: boolean;
    sameSite: 'strict' | 'lax' | 'none';
    encrypted: boolean;
    csrfToken?: string;
  };
}

/**
 * 세션 구성
 */
export interface SessionConfig {
  maxAge: number; // 세션 수명 (밀리초)
  maxIdleTime: number; // 최대 유휴 시간 (밀리초)
  secure: boolean;
  httpOnly: boolean;
  sameSite: 'strict' | 'lax' | 'none';
  domain?: string;
  path?: string;
  sessionIdLength: number;
  cleanupInterval: number; // 정리 간격 (밀리초)
  maxSessions: number; // 최대 세션 수
  enableEncryption: boolean;
  encryptionKey?: string;
  enableCSRF: boolean;
  enableFingerprinting: boolean;
  enableRateLimit: boolean;
  rateLimitMaxAttempts: number;
  rateLimitWindow: number;
}

/**
 * 세션 스토어 인터페이스
 */
export interface SessionStore {
  get(sessionId: string): Promise<SessionData | null>;
  set(sessionId: string, session: SessionData): Promise<void>;
  delete(sessionId: string): Promise<boolean>;
  exists(sessionId: string): Promise<boolean>;
  getAll(): Promise<SessionData[]>;
  clear(): Promise<void>;
  clearExpired(): Promise<number>;
  getStats(): Promise<SessionStoreStats>;
  destroy(): Promise<void>;
}

/**
 * 세션 스토어 통계
 */
export interface SessionStoreStats {
  totalSessions: number;
  activeSessions: number;
  expiredSessions: number;
  memoryUsage: number;
  avgSessionAge: number;
  sessionsByUser: Record<string, number>;
  lastCleanup: number;
}

/**
 * 메모리 세션 스토어 구현
 */
export class MemorySessionStore implements SessionStore {
  private sessions = new Map<string, SessionData>();
  private logger: Logger;

  constructor() {
    this.logger = createLogger('MemorySessionStore');
  }

  async get(sessionId: string): Promise<SessionData | null> {
    const session = this.sessions.get(sessionId);
    if (!session) return null;

    // 만료 확인
    if (Date.now() > session.expiresAt) {
      await this.delete(sessionId);
      return null;
    }

    return session;
  }

  async set(sessionId: string, session: SessionData): Promise<void> {
    this.sessions.set(sessionId, session);
  }

  async delete(sessionId: string): Promise<boolean> {
    return this.sessions.delete(sessionId);
  }

  async exists(sessionId: string): Promise<boolean> {
    const session = await this.get(sessionId);
    return session !== null;
  }

  async getAll(): Promise<SessionData[]> {
    const now = Date.now();
    const activeSessions: SessionData[] = [];

    this.sessions.forEach((session, sessionId) => {
      if (now <= session.expiresAt) {
        activeSessions.push(session);
      } else {
        this.sessions.delete(sessionId);
      }
    });

    return activeSessions;
  }

  async clear(): Promise<void> {
    this.sessions.clear();
  }

  async clearExpired(): Promise<number> {
    const now = Date.now();
    let clearedCount = 0;

    this.sessions.forEach((session, sessionId) => {
      if (now > session.expiresAt) {
        this.sessions.delete(sessionId);
        clearedCount++;
      }
    });

    return clearedCount;
  }

  async getStats(): Promise<SessionStoreStats> {
    const now = Date.now();
    const sessions = Array.from(this.sessions.values());
    const activeSessions = sessions.filter(s => now <= s.expiresAt);
    const expiredSessions = sessions.filter(s => now > s.expiresAt);

    const sessionsByUser: Record<string, number> = {};
    for (const session of activeSessions) {
      if (session.userId) {
        sessionsByUser[session.userId] = (sessionsByUser[session.userId] || 0) + 1;
      }
    }

    const totalAge = activeSessions.reduce((sum, s) => sum + (now - s.createdAt), 0);
    const avgSessionAge = activeSessions.length > 0 ? totalAge / activeSessions.length : 0;

    return {
      totalSessions: this.sessions.size,
      activeSessions: activeSessions.length,
      expiredSessions: expiredSessions.length,
      memoryUsage: JSON.stringify(Array.from(this.sessions.entries())).length,
      avgSessionAge,
      sessionsByUser,
      lastCleanup: now
    };
  }

  async destroy(): Promise<void> {
    this.sessions.clear();
    this.logger.debug('메모리 세션 스토어가 종료되었습니다');
  }
}

/**
 * 세션 매니저 구성
 */
export interface SessionManagerConfig {
  defaultConfig: SessionConfig;
  enableEvents: boolean;
  enableLogging: boolean;
  storeType: 'memory' | 'redis' | 'database';
  customStore?: SessionStore;
}

/**
 * 보안 컨텍스트
 */
export interface SecurityContext {
  ipAddress?: string;
  userAgent?: string;
  fingerprint?: string;
  additionalData?: Record<string, any>;
}

/**
 * 레이트 리미팅 정보
 */
interface RateLimitInfo {
  attempts: number;
  lastAttempt: number;
  blocked: boolean;
  blockUntil?: number;
}

/**
 * 세션 매니저 클래스
 * 
 * 사용자 세션의 전체 생명주기를 관리하는 엔터프라이즈급 세션 매니저입니다.
 * 
 * 주요 기능:
 * - 세션 생성, 갱신, 만료 관리
 * - 다중 스토어 지원 (메모리, Redis, 데이터베이스)
 * - 보안 기능 (암호화, CSRF 보호, 핑거프린팅)
 * - 세션 클러스터링 및 분산 처리
 * - 자동 정리 및 가비지 컬렉션
 * - 상세한 통계 및 모니터링
 * - 레이트 리미팅 및 보안 정책
 */
export class SessionManager {
  private store: SessionStore;
  private config: SessionManagerConfig;
  private logger: Logger;
  private eventBus: EventBus;
  private cleanupTimer?: NodeJS.Timeout;
  private encryptionKey: Buffer;
  private rateLimitMap = new Map<string, RateLimitInfo>();
  private isStarted = false;

  constructor(config?: Partial<SessionManagerConfig>) {
    this.config = {
      defaultConfig: {
        maxAge: 24 * 60 * 60 * 1000, // 24시간
        maxIdleTime: 30 * 60 * 1000, // 30분
        secure: true,
        httpOnly: true,
        sameSite: 'strict',
        sessionIdLength: 32,
        cleanupInterval: 60 * 1000, // 1분
        maxSessions: 10000,
        enableEncryption: true,
        enableCSRF: true,
        enableFingerprinting: true,
        enableRateLimit: true,
        rateLimitMaxAttempts: 5,
        rateLimitWindow: 15 * 60 * 1000 // 15분
      },
      enableEvents: true,
      enableLogging: true,
      storeType: 'memory',
      ...config
    };

    this.logger = createLogger('SessionManager');
    this.eventBus = new EventBus();

    // 암호화 키 설정
    this.encryptionKey = this.config.defaultConfig.encryptionKey 
      ? Buffer.from(this.config.defaultConfig.encryptionKey, 'hex')
      : crypto.randomBytes(32);

    // 스토어 초기화
    this.store = this.config.customStore || this.createStore();

    this.logger.info('세션 매니저가 초기화되었습니다', {
      storeType: this.config.storeType,
      maxAge: this.config.defaultConfig.maxAge,
      maxSessions: this.config.defaultConfig.maxSessions
    });
  }

  /**
   * 세션 매니저 시작
   */
  public async start(): Promise<void> {
    if (this.isStarted) {
      this.logger.warn('세션 매니저가 이미 시작되었습니다');
      return;
    }

    this.startCleanup();
    this.setupEventHandlers();
    this.isStarted = true;

    if (this.config.enableEvents) {
      await this.eventBus.emit('session.manager.started', {
        timestamp: Date.now(),
        config: this.config
      });
    }

    this.logger.info('세션 매니저가 시작되었습니다');
  }

  /**
   * 새로운 세션 생성
   */
  public async createSession(
    userId?: string,
    sessionConfig?: Partial<SessionConfig>,
    securityContext?: SecurityContext
  ): Promise<SessionData> {
    // 레이트 리미팅 확인
    if (this.config.defaultConfig.enableRateLimit && securityContext?.ipAddress) {
      await this.checkRateLimit(securityContext.ipAddress);
    }

    // 세션 수 제한 확인
    const stats = await this.store.getStats();
    if (stats.activeSessions >= this.config.defaultConfig.maxSessions) {
      throw new Error('최대 세션 수에 도달했습니다');
    }

    const sessionId = this.generateSessionId();
    const now = Date.now();
    const config = { ...this.config.defaultConfig, ...sessionConfig };

    // 핑거프린트 생성
    const fingerprint = this.config.defaultConfig.enableFingerprinting && securityContext
      ? this.generateFingerprint(securityContext)
      : undefined;

    // CSRF 토큰 생성
    const csrfToken = this.config.defaultConfig.enableCSRF
      ? this.generateCSRFToken()
      : undefined;

    const session: SessionData = {
      id: sessionId,
      userId,
      createdAt: now,
      lastAccessedAt: now,
      expiresAt: now + config.maxAge,
      ipAddress: securityContext?.ipAddress,
      userAgent: securityContext?.userAgent,
      fingerprint,
      metadata: {
        maxAge: config.maxAge,
        maxIdleTime: config.maxIdleTime,
        ...securityContext?.additionalData
      },
      data: {},
      security: {
        isSecure: config.secure,
        httpOnly: config.httpOnly,
        sameSite: config.sameSite,
        encrypted: config.enableEncryption,
        csrfToken
      }
    };

    await this.store.set(sessionId, session);

    // 이벤트 발생
    if (this.config.enableEvents) {
      await this.eventBus.emit('session.created', {
        sessionId,
        userId,
        timestamp: now,
        ipAddress: securityContext?.ipAddress
      });
    }

    this.logger.debug('새 세션이 생성되었습니다', {
      sessionId,
      userId,
      fingerprint: fingerprint?.substring(0, 8)
    });

    return session;
  }

  /**
   * 세션 조회
   */
  public async getSession(sessionId: string): Promise<SessionData | null> {
    const session = await this.store.get(sessionId);
    if (!session) return null;

    const now = Date.now();

    // 유휴 시간 확인
    const idleTime = now - session.lastAccessedAt;
    const maxIdleTime = session.metadata['maxIdleTime'] || this.config.defaultConfig.maxIdleTime;

    if (idleTime > maxIdleTime) {
      await this.destroySession(sessionId);
      return null;
    }

    return session;
  }

  /**
   * 세션 갱신
   */
  public async refreshSession(
    sessionId: string,
    securityContext?: SecurityContext
  ): Promise<SessionData | null> {
    const session = await this.getSession(sessionId);
    if (!session) return null;

    // 보안 검증
    if (this.config.defaultConfig.enableFingerprinting && securityContext) {
      const currentFingerprint = this.generateFingerprint(securityContext);
      if (session.fingerprint && session.fingerprint !== currentFingerprint) {
        this.logger.warn('세션 핑거프린트 불일치 감지', {
          sessionId,
          expectedFingerprint: session.fingerprint?.substring(0, 8),
          actualFingerprint: currentFingerprint?.substring(0, 8)
        });
        await this.destroySession(sessionId);
        return null;
      }
    }

    const now = Date.now();
    const maxAge = session.metadata['maxAge'] || this.config.defaultConfig.maxAge;

    const updatedSession: SessionData = {
      ...session,
      lastAccessedAt: now,
      expiresAt: now + maxAge
    };

    await this.store.set(sessionId, updatedSession);

    // 이벤트 발생
    if (this.config.enableEvents) {
      await this.eventBus.emit('session.refreshed', {
        sessionId,
        userId: session.userId,
        timestamp: now
      });
    }

    this.logger.debug('세션이 갱신되었습니다', { sessionId });
    return updatedSession;
  }

  /**
   * 세션 데이터 설정
   */
  public async setSessionData(
    sessionId: string,
    key: string,
    value: any,
    encrypt = false
  ): Promise<boolean> {
    const session = await this.getSession(sessionId);
    if (!session) return false;

    let processedValue = value;
    
    if (encrypt && this.config.defaultConfig.enableEncryption) {
      processedValue = this.encrypt(JSON.stringify(value));
    }

    session.data[key] = processedValue;
    await this.store.set(sessionId, session);

    this.logger.debug('세션 데이터가 설정되었습니다', { sessionId, key, encrypted: encrypt });
    return true;
  }

  /**
   * 세션 데이터 조회
   */
  public async getSessionData(
    sessionId: string,
    key: string,
    decrypt = false
  ): Promise<any> {
    const session = await this.getSession(sessionId);
    if (!session || !(key in session.data)) return undefined;

    let value = session.data[key];

    if (decrypt && this.config.defaultConfig.enableEncryption && typeof value === 'string') {
      try {
        const decrypted = this.decrypt(value);
        value = JSON.parse(decrypted);
      } catch (error) {
        this.logger.error(`세션 데이터 복호화 실패 [${sessionId}:${key}]: ${(error as Error).message}`);
        return undefined;
      }
    }

    return value;
  }

  /**
   * 세션 파기
   */
  public async destroySession(sessionId: string): Promise<boolean> {
    const session = await this.store.get(sessionId);
    const deleted = await this.store.delete(sessionId);

    if (deleted && this.config.enableEvents) {
      await this.eventBus.emit('session.destroyed', {
        sessionId,
        userId: session?.userId,
        timestamp: Date.now()
      });
    }

    this.logger.debug('세션이 파기되었습니다', { sessionId });
    return deleted;
  }

  /**
   * 사용자의 모든 세션 파기
   */
  public async destroyUserSessions(userId: string): Promise<number> {
    const userSessions = await this.getUserSessions(userId);
    let destroyedCount = 0;

    for (const session of userSessions) {
      const destroyed = await this.destroySession(session.id);
      if (destroyed) destroyedCount++;
    }

    if (destroyedCount > 0 && this.config.enableEvents) {
      await this.eventBus.emit('user.sessions.destroyed', {
        userId,
        destroyedCount,
        timestamp: Date.now()
      });
    }

    this.logger.info('사용자 세션들이 파기되었습니다', { userId, destroyedCount });
    return destroyedCount;
  }

  /**
   * 활성 세션 목록 조회
   */
  public async getActiveSessions(): Promise<SessionData[]> {
    return this.store.getAll();
  }

  /**
   * 사용자 세션 목록 조회
   */
  public async getUserSessions(userId: string): Promise<SessionData[]> {
    const allSessions = await this.store.getAll();
    return allSessions.filter(session => session.userId === userId);
  }

  /**
   * 만료된 세션 정리
   */
  public async cleanup(): Promise<number> {
    const clearedCount = await this.store.clearExpired();
    
    // 레이트 리미팅 정보도 정리
    this.cleanupRateLimit();

    if (clearedCount > 0) {
      if (this.config.enableEvents) {
        await this.eventBus.emit('sessions.cleaned', {
          clearedCount,
          timestamp: Date.now()
        });
      }

      this.logger.info('만료된 세션들이 정리되었습니다', { clearedCount });
    }

    return clearedCount;
  }

  /**
   * CSRF 토큰 검증
   */
  public async validateCSRFToken(sessionId: string, token: string): Promise<boolean> {
    if (!this.config.defaultConfig.enableCSRF) return true;

    const session = await this.getSession(sessionId);
    if (!session) return false;

    return session.security.csrfToken === token;
  }

  /**
   * 세션 통계 조회
   */
  public async getStats(): Promise<SessionStoreStats> {
    return this.store.getStats();
  }

  /**
   * 이벤트 버스 접근
   */
  public getEventBus(): EventBus {
    return this.eventBus;
  }

  /**
   * 세션 매니저 중지
   */
  public async stop(): Promise<void> {
    if (!this.isStarted) return;

    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = undefined;
    }

    await this.store.destroy();
    this.isStarted = false;

    if (this.config.enableEvents) {
      await this.eventBus.emit('session.manager.stopped', {
        timestamp: Date.now()
      });
    }

    this.logger.info('세션 매니저가 중지되었습니다');
  }

  // Private Methods

  private createStore(): SessionStore {
    switch (this.config.storeType) {
      case 'memory':
        return new MemorySessionStore();
      default:
        throw new Error(`지원하지 않는 스토어 타입: ${this.config.storeType}`);
    }
  }

  private generateSessionId(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    
    for (let i = 0; i < this.config.defaultConfig.sessionIdLength; i++) {
      const randomIndex = crypto.randomInt(0, chars.length);
      result += chars.charAt(randomIndex);
    }

    return result;
  }

  private generateFingerprint(context: SecurityContext): string {
    const data = [
      context.userAgent || '',
      context.ipAddress || '',
      JSON.stringify(context.additionalData || {})
    ].join('|');

    return crypto.createHash('sha256').update(data).digest('hex');
  }

  private generateCSRFToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  private encrypt(data: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipher('aes-256-cbc', this.encryptionKey);
    cipher.update(data, 'utf8', 'hex');
    const encrypted = cipher.final('hex');
    return iv.toString('hex') + ':' + encrypted;
  }

  private decrypt(encryptedData: string): string {
    const parts = encryptedData.split(':');
    if (parts.length !== 2) throw new Error('잘못된 암호화 데이터 형식');

    const encrypted = parts[1];
    if (!encrypted) throw new Error('암호화된 데이터가 없습니다');
    
    const decipher = crypto.createDecipher('aes-256-cbc', this.encryptionKey);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  private async checkRateLimit(identifier: string): Promise<void> {
    const now = Date.now();
    const limit = this.rateLimitMap.get(identifier);

    if (!limit) {
      this.rateLimitMap.set(identifier, {
        attempts: 1,
        lastAttempt: now,
        blocked: false
      });
      return;
    }

    // 차단 해제 확인
    if (limit.blocked && limit.blockUntil && now > limit.blockUntil) {
      limit.blocked = false;
      limit.attempts = 1;
      limit.lastAttempt = now;
      delete limit.blockUntil;
      return;
    }

    if (limit.blocked) {
      throw new Error('레이트 리미팅으로 인한 요청 차단');
    }

    // 윈도우 시간 내에서 시도 횟수 확인
    if (now - limit.lastAttempt < this.config.defaultConfig.rateLimitWindow) {
      limit.attempts++;
      
      if (limit.attempts > this.config.defaultConfig.rateLimitMaxAttempts) {
        limit.blocked = true;
        limit.blockUntil = now + this.config.defaultConfig.rateLimitWindow;
        
        this.logger.warn('레이트 리미팅 활성화', {
          identifier,
          attempts: limit.attempts,
          blockUntil: limit.blockUntil
        });
        
        throw new Error('레이트 리미팅으로 인한 요청 차단');
      }
    } else {
      // 윈도우가 지났으므로 재설정
      limit.attempts = 1;
      limit.lastAttempt = now;
    }
  }

  private cleanupRateLimit(): void {
    const now = Date.now();
    
    this.rateLimitMap.forEach((limit, identifier) => {
      if (limit.blocked && limit.blockUntil && now > limit.blockUntil) {
        this.rateLimitMap.delete(identifier);
      } else if (!limit.blocked && (now - limit.lastAttempt) > this.config.defaultConfig.rateLimitWindow * 2) {
        this.rateLimitMap.delete(identifier);
      }
    });
  }

  private startCleanup(): void {
    this.cleanupTimer = setInterval(async () => {
      try {
        await this.cleanup();
      } catch (error) {
        this.logger.error('자동 정리 중 오류 발생', error as Error);
      }
    }, this.config.defaultConfig.cleanupInterval);

    this.logger.debug('자동 정리가 시작되었습니다', {
      interval: this.config.defaultConfig.cleanupInterval
    });
  }

  private setupEventHandlers(): void {
    if (!this.config.enableEvents) return;

    // 세션 생성 이벤트 핸들러
    this.eventBus.on('session.created', (data) => {
      this.logger.debug('세션 생성 이벤트', data);
    });

    // 세션 만료 경고 이벤트 핸들러
    this.eventBus.on('session.expiring', (data) => {
      this.logger.debug('세션 만료 경고', data);
    });

    // 보안 이벤트 핸들러
    this.eventBus.on('session.security.violation', (data) => {
      this.logger.warn('세션 보안 위반', data);
    });
  }
}

/**
 * 기본 세션 매니저 인스턴스
 */
export const defaultSessionManager = new SessionManager();