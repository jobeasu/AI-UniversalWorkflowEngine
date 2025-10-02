/**
 * @fileoverview 보안 관리 시스템 - 엔터프라이즈급 보안 매니저
 * @module @universal-workflow-engine/core/security
 * @description 인증, 인가, 암호화, 보안 감사를 제공하는 통합 보안 매니저
 */

import { EventEmitter } from 'events';
import * as crypto from 'crypto';
import { ID, Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';

/**
 * 사용자 역할 열거형
 */
export enum UserRole {
  ADMIN = 'admin',
  USER = 'user',
  GUEST = 'guest',
  SERVICE = 'service',
  READONLY = 'readonly',
  OPERATOR = 'operator',
  DEVELOPER = 'developer'
}

/**
 * 권한 열거형
 */
export enum Permission {
  READ = 'read',
  WRITE = 'write',
  DELETE = 'delete',
  EXECUTE = 'execute',
  ADMIN = 'admin',
  MANAGE = 'manage',
  CONFIGURE = 'configure',
  MONITOR = 'monitor',
  AUDIT = 'audit'
}

/**
 * 보안 정책 수준
 */
export enum SecurityLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

/**
 * 인증 방법
 */
export enum AuthMethod {
  PASSWORD = 'password',
  TOKEN = 'token',
  API_KEY = 'api_key',
  OAUTH = 'oauth',
  LDAP = 'ldap',
  SAML = 'saml',
  CERTIFICATE = 'certificate',
  BIOMETRIC = 'biometric'
}

/**
 * 사용자 인터페이스
 */
export interface User {
  readonly id: ID;
  username: string;
  email: string;
  roles: UserRole[];
  permissions: Permission[];
  isActive: boolean;
  createdAt: Date;
  lastLoginAt?: Date;
  loginAttempts: number;
  lockedUntil?: Date;
  passwordHash?: string;
  apiKeys: string[];
  metadata: Record<string, any>;
}

/**
 * 보안 세션
 */
export interface SecuritySession {
  readonly id: ID;
  userId: ID;
  token: string;
  refreshToken?: string;
  expiresAt: Date;
  createdAt: Date;
  ipAddress: string;
  userAgent: string;
  permissions: Permission[];
  metadata: Record<string, any>;
}

/**
 * 보안 정책
 */
export interface SecurityPolicy {
  readonly id: ID;
  name: string;
  level: SecurityLevel;
  rules: SecurityRule[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  metadata: Record<string, any>;
}

/**
 * 보안 규칙
 */
export interface SecurityRule {
  readonly id: ID;
  name: string;
  condition: string;
  action: 'allow' | 'deny' | 'log' | 'alert';
  priority: number;
  isActive: boolean;
  metadata: Record<string, any>;
}

/**
 * 보안 감사 로그
 */
export interface SecurityAuditLog {
  readonly id: ID;
  userId?: ID;
  sessionId?: ID;
  action: string;
  resource: string;
  result: 'success' | 'failure' | 'blocked';
  timestamp: Date;
  ipAddress: string;
  userAgent?: string;
  details: Record<string, any>;
  riskLevel: SecurityLevel;
}

/**
 * 암호화 설정
 */
export interface EncryptionConfig {
  algorithm: string;
  keyLength: number;
  ivLength: number;
  hashAlgorithm: string;
  saltRounds: number;
  tokenSecret: string;
  tokenExpiry: string;
}

/**
 * 보안 매니저 설정
 */
export interface SecurityManagerConfig {
  encryption: EncryptionConfig;
  session: {
    maxSessions: number;
    sessionTimeout: number;
    renewalThreshold: number;
  };
  authentication: {
    maxLoginAttempts: number;
    lockoutDuration: number;
    passwordPolicy: {
      minLength: number;
      requireUppercase: boolean;
      requireLowercase: boolean;
      requireNumbers: boolean;
      requireSymbols: boolean;
    };
  };
  audit: {
    enabled: boolean;
    retentionDays: number;
    logLevel: SecurityLevel;
  };
}

/**
 * 보안 매니저 이벤트
 */
export interface SecurityManagerEvents {
  'user:authenticated': (user: User, session: SecuritySession) => void;
  'user:authenticationFailed': (username: string, reason: string) => void;
  'user:logout': (userId: ID, sessionId: ID) => void;
  'session:created': (session: SecuritySession) => void;
  'session:expired': (sessionId: ID) => void;
  'permission:denied': (userId: ID, permission: Permission, resource: string) => void;
  'security:violation': (violation: SecurityAuditLog) => void;
  'policy:applied': (policyId: ID, userId: ID, result: boolean) => void;
}

/**
 * 엔터프라이즈급 보안 매니저
 */
export class SecurityManager extends EventEmitter {
  private readonly config: SecurityManagerConfig;
  private readonly logger: Logger;
  private readonly users = new Map<ID, User>();
  private readonly sessions = new Map<ID, SecuritySession>();
  private readonly policies = new Map<ID, SecurityPolicy>();
  private readonly auditLogs: SecurityAuditLog[] = [];
  private readonly encryptionKey: Buffer;
  private cleanupInterval?: NodeJS.Timeout;

  constructor(config: SecurityManagerConfig) {
    super();
    this.config = config;
    this.logger = createLogger('SecurityManager');
    this.encryptionKey = crypto.scryptSync(config.encryption.tokenSecret, 'salt', 32);
    this.startCleanupTimer();
  }

  /**
   * 보안 매니저 시작
   */
  async start(): Promise<void> {
    try {
      await this.loadDefaultPolicies();
      this.logger.info('Security manager started successfully');
    } catch (error) {
      this.logger.error('Failed to start security manager:', error as Error);
      throw error;
    }
  }

  /**
   * 보안 매니저 중지
   */
  async stop(): Promise<void> {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = undefined;
    }
    this.logger.info('Security manager stopped');
  }

  /**
   * 사용자 인증
   */
  async authenticateUser(
    username: string,
    password: string,
    method: AuthMethod = AuthMethod.PASSWORD,
    metadata: Record<string, any> = {}
  ): Promise<{ user: User; session: SecuritySession } | null> {
    try {
      const user = Array.from(this.users.values()).find(u => u.username === username);
      if (!user) {
        await this.logSecurityEvent('authentication_failed', { username, reason: 'user_not_found' });
        this.emit('user:authenticationFailed', username, 'User not found');
        return null;
      }

      // 활성 사용자 확인
      if (!user.isActive) {
        await this.logSecurityEvent('authentication_failed', { username, reason: 'user_inactive' });
        this.emit('user:authenticationFailed', username, 'User inactive');
        return null;
      }

      // 계정 잠금 확인
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        await this.logSecurityEvent('authentication_blocked', { username, reason: 'account_locked' });
        this.emit('user:authenticationFailed', username, 'Account locked');
        return null;
      }

      // 비밀번호 검증
      if (method === AuthMethod.PASSWORD && user.passwordHash) {
        const isValid = await this.verifyHash(password, user.passwordHash);
        if (!isValid) {
          user.loginAttempts++;
          if (user.loginAttempts >= this.config.authentication.maxLoginAttempts) {
            user.lockedUntil = new Date(Date.now() + this.config.authentication.lockoutDuration);
          }
          await this.logSecurityEvent('authentication_failed', { username, reason: 'invalid_password', result: 'failure' });
          this.emit('user:authenticationFailed', username, 'Invalid password');
          return null;
        }
      }

      // 세션 생성
      const session = await this.createSession(user, metadata);
      
      // 로그인 성공 처리
      user.loginAttempts = 0;
      user.lockedUntil = undefined;
      user.lastLoginAt = new Date();

      await this.logSecurityEvent('authentication_success', { userId: user.id, sessionId: session.id, result: 'success' });
      this.emit('user:authenticated', user, session);

      return { user, session };
    } catch (error) {
      this.logger.error('Authentication error:', error as Error);
      return null;
    }
  }

  /**
   * 세션 생성
   */
  async createSession(user: User, metadata: Record<string, any> = {}): Promise<SecuritySession> {
    const sessionId = crypto.randomUUID();
    const token = this.generateToken(user.id);
    const refreshToken = this.generateRefreshToken(user.id);

    const session: SecuritySession = {
      id: sessionId,
      userId: user.id,
      token,
      refreshToken,
      expiresAt: new Date(Date.now() + this.config.session.sessionTimeout),
      createdAt: new Date(),
      ipAddress: metadata['ipAddress'] || 'unknown',
      userAgent: metadata['userAgent'] || 'unknown',
      permissions: user.permissions,
      metadata
    };

    this.sessions.set(sessionId, session);
    this.emit('session:created', session);

    return session;
  }

  /**
   * 세션 검증
   */
  async validateSession(token: string): Promise<SecuritySession | null> {
    try {
      const payload = this.verifyToken(token);
      if (!payload) return null;
      
      // 토큰으로 세션 찾기
      const session = Array.from(this.sessions.values()).find(s => s.token === token);
      
      if (!session || session.expiresAt < new Date()) {
        if (session) {
          this.sessions.delete(session.id);
          this.emit('session:expired', session.id);
        }
        return null;
      }

      return session;
    } catch (error) {
      return null;
    }
  }

  /**
   * 권한 확인
   */
  async checkPermission(
    userId: ID,
    permission: Permission,
    resource: string = '*'
  ): Promise<boolean> {
    try {
      const user = this.users.get(userId);
      if (!user || !user.isActive) {
        return false;
      }

      // 관리자는 모든 권한 허용
      if (user.roles.includes(UserRole.ADMIN)) {
        return true;
      }

      // 권한 확인
      const hasPermission = user.permissions.includes(permission) || 
                           user.permissions.includes(Permission.ADMIN);

      if (!hasPermission) {
        this.emit('permission:denied', userId, permission, resource);
        await this.logSecurityEvent('permission_denied', { userId, permission, resource });
      }

      return hasPermission;
    } catch (error) {
      this.logger.error('Permission check error:', error as Error);
      return false;
    }
  }

  /**
   * 데이터 암호화
   */
  encrypt(data: string): string {
    const iv = crypto.randomBytes(this.config.encryption.ivLength);
    const cipher = crypto.createCipheriv(this.config.encryption.algorithm, this.encryptionKey, iv);
    
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    return iv.toString('hex') + ':' + encrypted;
  }

  /**
   * 데이터 복호화
   */
  decrypt(encryptedData: string): string {
    try {
      const parts = encryptedData.split(':');
      if (parts.length !== 2) throw new Error('Invalid encrypted data format');
      
      const ivHex = parts[0];
      const encrypted = parts[1];
      if (!ivHex || !encrypted) throw new Error('Invalid encrypted data');
      
      const iv = Buffer.from(ivHex, 'hex');
      const decipher = crypto.createDecipheriv(this.config.encryption.algorithm, this.encryptionKey, iv);
      
      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      
      return decrypted;
    } catch {
      throw new Error('Decryption failed');
    }
  }

  /**
   * 해시 생성
   */
  async createHash(data: string): Promise<string> {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(data, salt, 64).toString('hex');
    return `${salt}:${hash}`;
  }

  /**
   * 해시 검증
   */
  async verifyHash(data: string, hash: string): Promise<boolean> {
    try {
      const [salt, storedHash] = hash.split(':');
      if (!salt || !storedHash) return false;
      
      const derivedHash = crypto.scryptSync(data, salt, 64).toString('hex');
      return derivedHash === storedHash;
    } catch {
      return false;
    }
  }

  /**
   * JWT 토큰 생성
   */
  private generateToken(userId: ID): string {
    const payload = {
      userId,
      type: 'access',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor((Date.now() + 3600000) / 1000) // 1시간
    };
    
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = crypto.createHmac('sha256', this.config.encryption.tokenSecret)
      .update(`${header}.${body}`)
      .digest('base64url');
    
    return `${header}.${body}.${signature}`;
  }

  /**
   * 리프레시 토큰 생성
   */
  private generateRefreshToken(userId: ID): string {
    const payload = {
      userId,
      type: 'refresh',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor((Date.now() + 7 * 24 * 3600000) / 1000) // 7일
    };
    
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = crypto.createHmac('sha256', this.config.encryption.tokenSecret)
      .update(`${header}.${body}`)
      .digest('base64url');
    
    return `${header}.${body}.${signature}`;
  }

  /**
   * 토큰 검증
   */
  private verifyToken(token: string): any | null {
    try {
      const [header, payload, signature] = token.split('.');
      if (!header || !payload || !signature) return null;
      
      // 서명 검증
      const expectedSignature = crypto.createHmac('sha256', this.config.encryption.tokenSecret)
        .update(`${header}.${payload}`)
        .digest('base64url');
      
      if (signature !== expectedSignature) return null;
      
      // 페이로드 디코딩 및 만료 시간 확인
      const decodedPayload = JSON.parse(Buffer.from(payload, 'base64url').toString());
      if (decodedPayload.exp && decodedPayload.exp < Math.floor(Date.now() / 1000)) {
        return null; // 토큰 만료
      }
      
      return decodedPayload;
    } catch {
      return null;
    }
  }

  /**
   * 보안 이벤트 로깅
   */
  private async logSecurityEvent(
    action: string,
    details: Record<string, any>,
    riskLevel: SecurityLevel = SecurityLevel.MEDIUM
  ): Promise<void> {
    if (!this.config.audit.enabled) return;

    const auditLog: SecurityAuditLog = {
      id: crypto.randomUUID(),
      userId: details['userId'],
      sessionId: details['sessionId'],
      action,
      resource: details['resource'] || 'system',
      result: details['result'] || 'unknown',
      timestamp: new Date(),
      ipAddress: details['ipAddress'] || 'unknown',
      userAgent: details['userAgent'],
      details,
      riskLevel
    };

    this.auditLogs.push(auditLog);

    if (riskLevel === SecurityLevel.HIGH || riskLevel === SecurityLevel.CRITICAL) {
      this.emit('security:violation', auditLog);
    }
  }

  /**
   * 기본 보안 정책 로드
   */
  private async loadDefaultPolicies(): Promise<void> {
    const defaultPolicy: SecurityPolicy = {
      id: 'default',
      name: 'Default Security Policy',
      level: SecurityLevel.MEDIUM,
      rules: [
        {
          id: 'require-auth',
          name: 'Require Authentication',
          condition: 'user.isAuthenticated === false',
          action: 'deny',
          priority: 100,
          isActive: true,
          metadata: {}
        }
      ],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      metadata: {}
    };

    this.policies.set(defaultPolicy.id, defaultPolicy);
  }

  /**
   * 정리 타이머 시작
   */
  private startCleanupTimer(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanupExpiredSessions();
      this.cleanupOldAuditLogs();
    }, 60000); // 1분마다 정리
  }

  /**
   * 만료된 세션 정리
   */
  private cleanupExpiredSessions(): void {
    const now = new Date();
    const expiredSessions: ID[] = [];

    this.sessions.forEach((session, id) => {
      if (session.expiresAt < now) {
        expiredSessions.push(id);
      }
    });

    expiredSessions.forEach(id => {
      this.sessions.delete(id);
      this.emit('session:expired', id);
    });

    if (expiredSessions.length > 0) {
      this.logger.debug(`Cleaned up ${expiredSessions.length} expired sessions`);
    }
  }

  /**
   * 오래된 감사 로그 정리
   */
  private cleanupOldAuditLogs(): void {
    if (!this.config.audit.enabled) return;

    const cutoffDate = new Date(Date.now() - (this.config.audit.retentionDays * 24 * 60 * 60 * 1000));
    const initialCount = this.auditLogs.length;

    // 오래된 로그 제거
    this.auditLogs.splice(0, this.auditLogs.findIndex(log => log.timestamp > cutoffDate));

    const removedCount = initialCount - this.auditLogs.length;
    if (removedCount > 0) {
      this.logger.debug(`Cleaned up ${removedCount} old audit logs`);
    }
  }

  /**
   * 사용자 추가
   */
  async addUser(userData: Omit<User, 'id' | 'createdAt' | 'loginAttempts'>): Promise<User> {
    const user: User = {
      id: crypto.randomUUID(),
      createdAt: new Date(),
      loginAttempts: 0,
      ...userData
    };

    this.users.set(user.id, user);
    await this.logSecurityEvent('user_created', { userId: user.id, username: user.username });

    return user;
  }

  /**
   * 감사 로그 조회
   */
  getAuditLogs(filter?: {
    userId?: ID;
    action?: string;
    startDate?: Date;
    endDate?: Date;
    riskLevel?: SecurityLevel;
  }): SecurityAuditLog[] {
    let logs = [...this.auditLogs];

    if (filter) {
      logs = logs.filter(log => {
        if (filter.userId && log.userId !== filter.userId) return false;
        if (filter.action && log.action !== filter.action) return false;
        if (filter.startDate && log.timestamp < filter.startDate) return false;
        if (filter.endDate && log.timestamp > filter.endDate) return false;
        if (filter.riskLevel && log.riskLevel !== filter.riskLevel) return false;
        return true;
      });
    }

    return logs.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  /**
   * 활성 세션 조회
   */
  getActiveSessions(): SecuritySession[] {
    const now = new Date();
    return Array.from(this.sessions.values()).filter(session => session.expiresAt > now);
  }

  /**
   * 보안 통계 조회
   */
  getSecurityStats(): {
    activeUsers: number;
    activeSessions: number;
    totalAuditLogs: number;
    recentViolations: number;
    policies: number;
  } {
    const now = new Date();
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    return {
      activeUsers: Array.from(this.users.values()).filter(u => u.isActive).length,
      activeSessions: this.getActiveSessions().length,
      totalAuditLogs: this.auditLogs.length,
      recentViolations: this.auditLogs.filter(log => 
        log.timestamp > last24Hours && 
        (log.riskLevel === SecurityLevel.HIGH || log.riskLevel === SecurityLevel.CRITICAL)
      ).length,
      policies: this.policies.size
    };
  }
}

/**
 * 기본 보안 매니저 설정
 */
export const DEFAULT_SECURITY_CONFIG: SecurityManagerConfig = {
  encryption: {
    algorithm: 'aes-256-cbc',
    keyLength: 32,
    ivLength: 16,
    hashAlgorithm: 'sha256',
    saltRounds: 12,
    tokenSecret: process.env['JWT_SECRET'] || 'default-secret-key',
    tokenExpiry: '1h'
  },
  session: {
    maxSessions: 10,
    sessionTimeout: 60 * 60 * 1000, // 1시간
    renewalThreshold: 15 * 60 * 1000 // 15분
  },
  authentication: {
    maxLoginAttempts: 5,
    lockoutDuration: 15 * 60 * 1000, // 15분
    passwordPolicy: {
      minLength: 8,
      requireUppercase: true,
      requireLowercase: true,
      requireNumbers: true,
      requireSymbols: true
    }
  },
  audit: {
    enabled: true,
    retentionDays: 90,
    logLevel: SecurityLevel.MEDIUM
  }
};
