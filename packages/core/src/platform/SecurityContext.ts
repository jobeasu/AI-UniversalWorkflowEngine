import { EventEmitter } from 'events';

/**
 * 사용자 정보 인터페이스
 */
export interface UserInfo {
  id: string;
  username: string;
  email?: string;
  roles: string[];
  permissions: string[];
  groups: string[];
}

/**
 * 인증 토큰 인터페이스
 */
export interface AuthToken {
  token: string;
  type: 'bearer' | 'api-key' | 'session';
  expiresAt?: Date;
  refreshToken?: string;
}

/**
 * 보안 컨텍스트 인터페이스
 */
export interface SecurityContextData {
  user: UserInfo;
  token: AuthToken;
  sessionId: string;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
  lastAccessed: Date;
}

/**
 * 권한 규칙 인터페이스
 */
export interface PermissionRule {
  resource: string;
  action: string;
  effect: 'allow' | 'deny';
  conditions?: Record<string, any>;
}

/**
 * 보안 컨텍스트 - 인증/인가 및 보안 정보 관리
 */
export class SecurityContext extends EventEmitter {
  private readonly contexts: Map<string, SecurityContextData> = new Map();
  private readonly permissionRules: Map<string, PermissionRule[]> = new Map();
  private readonly logger = new SimpleLogger('SecurityContext');
  private cleanupTimer?: NodeJS.Timeout;
  private isRunning = false;
  private readonly config: {
    sessionTimeout: number;
    maxSessions: number;
    enforceIpCheck: boolean;
  };

  constructor(options: {
    sessionTimeout?: number;
    maxSessions?: number;
    enforceIpCheck?: boolean;
  } = {}) {
    super();
    this.config = {
      sessionTimeout: options.sessionTimeout || 3600000, // 1시간
      maxSessions: options.maxSessions || 1000,
      enforceIpCheck: options.enforceIpCheck || false
    };
  }

  /**
   * 보안 컨텍스트 시작
   */
  public async start(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('SecurityContext is already running');
      return;
    }

    this.logger.info('Starting security context...');
    this.isRunning = true;

    // 세션 정리 타이머 설정
    this.cleanupTimer = setInterval(() => {
      this.cleanupExpiredSessions();
    }, 60000); // 1분마다

    this.logger.info('Security context started');
  }

  /**
   * 보안 컨텍스트 중지
   */
  public async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.logger.info('Stopping security context...');
    this.isRunning = false;

    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = undefined;
    }

    // 모든 세션 정리
    this.contexts.clear();
    
    this.logger.info('Security context stopped');
  }

  /**
   * 보안 컨텍스트 생성
   */
  public createContext(
    user: UserInfo,
    token: AuthToken,
    metadata?: {
      ipAddress?: string;
      userAgent?: string;
    }
  ): string {
    const sessionId = this.generateSessionId();
    
    const contextData: SecurityContextData = {
      user,
      token,
      sessionId,
      ipAddress: metadata?.ipAddress,
      userAgent: metadata?.userAgent,
      createdAt: new Date(),
      lastAccessed: new Date()
    };

    // 최대 세션 수 체크
    if (this.contexts.size >= this.config.maxSessions) {
      this.cleanupOldestSession();
    }

    this.contexts.set(sessionId, contextData);
    
    this.logger.info(`Security context created for user: ${user.username} (${sessionId})`);
    this.emit('contextCreated', contextData);
    
    return sessionId;
  }

  /**
   * 보안 컨텍스트 조회
   */
  public getContext(sessionId: string): SecurityContextData | null {
    const context = this.contexts.get(sessionId);
    if (!context) {
      return null;
    }

    // 세션 만료 체크
    if (this.isSessionExpired(context)) {
      this.removeContext(sessionId);
      return null;
    }

    // 마지막 접근 시간 업데이트
    context.lastAccessed = new Date();
    
    return context;
  }

  /**
   * 보안 컨텍스트 제거
   */
  public removeContext(sessionId: string): void {
    const context = this.contexts.get(sessionId);
    if (context) {
      this.contexts.delete(sessionId);
      this.logger.info(`Security context removed: ${sessionId}`);
      this.emit('contextRemoved', context);
    }
  }

  /**
   * 사용자 인증
   */
  public authenticate(username: string, password: string): AuthToken | null {
    // 실제 구현에서는 데이터베이스나 외부 인증 서비스와 연동
    // 여기서는 간단한 하드코딩된 사용자로 테스트
    const validUsers = {
      'admin': 'password123',
      'user': 'userpass',
      'guest': 'guest123'
    };

    if (validUsers[username as keyof typeof validUsers] === password) {
      const token: AuthToken = {
        token: this.generateToken(),
        type: 'bearer',
        expiresAt: new Date(Date.now() + this.config.sessionTimeout)
      };

      this.logger.info(`User authenticated: ${username}`);
      this.emit('authenticated', { username, token });
      
      return token;
    }

    this.logger.warn(`Authentication failed for user: ${username}`);
    this.emit('authenticationFailed', { username });
    
    return null;
  }

  /**
   * 토큰 검증
   */
  public validateToken(token: string): boolean {
    // 실제 구현에서는 JWT 검증, 데이터베이스 조회 등 수행
    // 여기서는 간단한 형식 체크만 수행
    if (token.startsWith('tok_') && token.length > 20) {
      return true;
    }
    
    this.logger.warn(`Invalid token format: ${token.substring(0, 10)}...`);
    return false;
  }

  /**
   * 권한 체크
   */
  public hasPermission(
    sessionId: string, 
    resource: string, 
    action: string
  ): boolean {
    const context = this.getContext(sessionId);
    if (!context) {
      return false;
    }

    const user = context.user;
    
    // 직접 권한 체크
    const hasDirectPermission = user.permissions.includes(`${resource}:${action}`) ||
                               user.permissions.includes(`${resource}:*`) ||
                               user.permissions.includes('*:*');
    
    if (hasDirectPermission) {
      return true;
    }

    // 역할 기반 권한 체크
    for (const role of user.roles) {
      const rules = this.permissionRules.get(role) || [];
      for (const rule of rules) {
        if (this.matchesRule(rule, resource, action)) {
          const allowed = rule.effect === 'allow';
          this.logger.debug(`Permission ${allowed ? 'granted' : 'denied'} for ${user.username}: ${resource}:${action} via role ${role}`);
          return allowed;
        }
      }
    }

    this.logger.debug(`Permission denied for ${user.username}: ${resource}:${action}`);
    return false;
  }

  /**
   * 역할에 권한 규칙 추가
   */
  public addPermissionRule(role: string, rule: PermissionRule): void {
    if (!this.permissionRules.has(role)) {
      this.permissionRules.set(role, []);
    }
    
    this.permissionRules.get(role)!.push(rule);
    this.logger.info(`Permission rule added for role ${role}: ${rule.resource}:${rule.action} -> ${rule.effect}`);
  }

  /**
   * 사용자 정보 업데이트
   */
  public updateUserInfo(sessionId: string, updates: Partial<UserInfo>): void {
    const context = this.contexts.get(sessionId);
    if (context) {
      context.user = { ...context.user, ...updates };
      this.logger.info(`User info updated for session: ${sessionId}`);
      this.emit('userUpdated', context.user);
    }
  }

  /**
   * 활성 세션 조회
   */
  public getActiveSessions(): SecurityContextData[] {
    const activeSessions: SecurityContextData[] = [];
    
    for (const context of this.contexts.values()) {
      if (!this.isSessionExpired(context)) {
        activeSessions.push(context);
      }
    }
    
    return activeSessions;
  }

  /**
   * 사용자의 모든 세션 종료
   */
  public terminateUserSessions(userId: string): void {
    const sessionsToTerminate: string[] = [];
    
    for (const [sessionId, context] of this.contexts) {
      if (context.user.id === userId) {
        sessionsToTerminate.push(sessionId);
      }
    }
    
    for (const sessionId of sessionsToTerminate) {
      this.removeContext(sessionId);
    }
    
    this.logger.info(`Terminated ${sessionsToTerminate.length} sessions for user: ${userId}`);
    this.emit('userSessionsTerminated', { userId, count: sessionsToTerminate.length });
  }

  /**
   * 규칙 매칭 체크
   */
  private matchesRule(rule: PermissionRule, resource: string, action: string): boolean {
    const resourceMatch = rule.resource === '*' || rule.resource === resource;
    const actionMatch = rule.action === '*' || rule.action === action;
    
    return resourceMatch && actionMatch;
  }

  /**
   * 세션 만료 체크
   */
  private isSessionExpired(context: SecurityContextData): boolean {
    const now = new Date();
    const sessionAge = now.getTime() - context.lastAccessed.getTime();
    return sessionAge > this.config.sessionTimeout;
  }

  /**
   * 만료된 세션 정리
   */
  private cleanupExpiredSessions(): void {
    const expiredSessions: string[] = [];
    
    for (const [sessionId, context] of this.contexts) {
      if (this.isSessionExpired(context)) {
        expiredSessions.push(sessionId);
      }
    }
    
    for (const sessionId of expiredSessions) {
      this.removeContext(sessionId);
    }
    
    if (expiredSessions.length > 0) {
      this.logger.info(`Cleaned up ${expiredSessions.length} expired sessions`);
    }
  }

  /**
   * 가장 오래된 세션 정리
   */
  private cleanupOldestSession(): void {
    let oldestSession: string | null = null;
    let oldestTime = Date.now();
    
    for (const [sessionId, context] of this.contexts) {
      if (context.createdAt.getTime() < oldestTime) {
        oldestTime = context.createdAt.getTime();
        oldestSession = sessionId;
      }
    }
    
    if (oldestSession) {
      this.removeContext(oldestSession);
      this.logger.info(`Cleaned up oldest session due to max sessions limit`);
    }
  }

  /**
   * 세션 ID 생성
   */
  private generateSessionId(): string {
    return `sess_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 토큰 생성
   */
  private generateToken(): string {
    return `tok_${Date.now()}_${Math.random().toString(36).substr(2, 16)}`;
  }

  /**
   * 활성 세션 수 조회
   */
  public get activeSessionCount(): number {
    return this.getActiveSessions().length;
  }

  /**
   * 전체 세션 수 조회
   */
  public get totalSessionCount(): number {
    return this.contexts.size;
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
  
  warn(message: string): void {
    console.log(`[${this.context}] WARN: ${message}`);
  }
  
  error(message: string, error?: Error): void {
    console.log(`[${this.context}] ERROR: ${message}`, error ? error.message : '');
  }
  
  debug(message: string): void {
    console.log(`[${this.context}] DEBUG: ${message}`);
  }
}