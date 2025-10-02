/**
 * Security.ts
 * 워크플로우 보안 시스템
 * 인증, 권한, 암호화, 감사 및 보안 정책 관리
 */

export type SecurityRole = 'admin' | 'developer' | 'operator' | 'viewer' | 'custom';
export type Permission = 'read' | 'write' | 'execute' | 'delete' | 'admin' | 'deploy';
export type EncryptionAlgorithm = 'AES-256-GCM' | 'AES-256-CBC' | 'ChaCha20-Poly1305';
export type HashAlgorithm = 'SHA-256' | 'SHA-512' | 'bcrypt' | 'scrypt';
export type SecurityEventType = 
    | 'authentication' 
    | 'authorization' 
    | 'access_denied' 
    | 'privilege_escalation' 
    | 'suspicious_activity' 
    | 'security_violation' 
    | 'audit_log_access'
    | 'encryption_key_rotation'
    | 'password_change'
    | 'account_lockout';

export interface SecurityUser {
    /** 사용자 기본 정보 */
    id: string;
    username: string;
    email: string;
    displayName?: string;
    
    /** 인증 정보 */
    passwordHash: string;
    passwordSalt: string;
    hashAlgorithm: HashAlgorithm;
    
    /** 계정 상태 */
    active: boolean;
    locked: boolean;
    lockoutReason?: string;
    lockedUntil?: number;
    
    /** 역할 및 권한 */
    roles: SecurityRole[];
    permissions: Permission[];
    groups: string[];
    
    /** 보안 설정 */
    mfaEnabled: boolean;
    mfaSecret?: string;
    apiKeys: string[];
    sessionTimeout: number; // 밀리초
    
    /** 감사 정보 */
    createdAt: number;
    createdBy: string;
    lastLogin?: number;
    lastPasswordChange: number;
    loginAttempts: number;
    maxLoginAttempts: number;
    
    /** 메타데이터 */
    metadata: { [key: string]: any };
}

export interface SecurityGroup {
    /** 그룹 정보 */
    id: string;
    name: string;
    description?: string;
    
    /** 권한 */
    permissions: Permission[];
    roles: SecurityRole[];
    
    /** 상속 */
    parentGroups: string[];
    childGroups: string[];
    
    /** 멤버 */
    members: string[]; // 사용자 ID들
    
    /** 메타데이터 */
    createdAt: number;
    createdBy: string;
    updatedAt: number;
    metadata: { [key: string]: any };
}

export interface SecurityPolicy {
    /** 정책 정보 */
    id: string;
    name: string;
    description?: string;
    version: string;
    enabled: boolean;
    
    /** 적용 범위 */
    scope: {
        users?: string[];
        groups?: string[];
        roles?: SecurityRole[];
        resources?: string[]; // 워크플로우 ID, 노드 ID 등
        operations?: string[];
    };
    
    /** 정책 규칙 */
    rules: SecurityRule[];
    
    /** 시간 제한 */
    effectiveFrom?: number;
    effectiveUntil?: number;
    
    /** 위반 처리 */
    violationAction: 'log' | 'warn' | 'deny' | 'lockout' | 'notify';
    notificationChannels?: string[];
    
    /** 우선순위 */
    priority: number; // 높을수록 우선
    
    /** 메타데이터 */
    createdAt: number;
    createdBy: string;
    updatedAt: number;
    tags: string[];
}

export interface SecurityRule {
    /** 규칙 정보 */
    id: string;
    name: string;
    condition: string; // JSON 조건 또는 스크립트
    action: 'allow' | 'deny';
    
    /** 제한 조건 */
    timeRestrictions?: {
        allowedHours: number[]; // 0-23
        allowedDaysOfWeek: number[]; // 0-6 (일-토)
        timezone: string;
    };
    
    ipRestrictions?: {
        allowedIps: string[];
        blockedIps: string[];
        allowedCidrs: string[];
        blockedCidrs: string[];
    };
    
    rateLimit?: {
        requestsPerMinute: number;
        requestsPerHour: number;
        burstLimit: number;
    };
    
    /** 메타데이터 */
    enabled: boolean;
    priority: number;
    metadata: { [key: string]: any };
}

export interface SecurityToken {
    /** 토큰 정보 */
    token: string;
    type: 'access' | 'refresh' | 'api' | 'temporary';
    
    /** 사용자 정보 */
    userId: string;
    username: string;
    
    /** 권한 */
    permissions: Permission[];
    roles: SecurityRole[];
    scope: string[];
    
    /** 시간 정보 */
    issuedAt: number;
    expiresAt: number;
    lastUsed?: number;
    
    /** 메타데이터 */
    issuer: string;
    audience: string;
    jti: string; // JWT ID
    metadata: { [key: string]: any };
}

export interface SecurityEvent {
    /** 이벤트 정보 */
    id: string;
    type: SecurityEventType;
    severity: 'low' | 'medium' | 'high' | 'critical';
    
    /** 대상 */
    userId?: string;
    username?: string;
    resource?: string;
    action?: string;
    
    /** 위치/환경 */
    ipAddress: string;
    userAgent?: string;
    location?: string;
    
    /** 결과 */
    success: boolean;
    errorMessage?: string;
    responseTime?: number;
    
    /** 시간 정보 */
    timestamp: number;
    
    /** 추가 정보 */
    details: { [key: string]: any };
    tags: string[];
}

export interface AuditLog {
    /** 로그 정보 */
    id: string;
    eventType: string;
    
    /** 주체 */
    userId: string;
    username: string;
    
    /** 대상 */
    resource: string;
    resourceId: string;
    action: string;
    
    /** 변경사항 */
    before?: any;
    after?: any;
    changes?: { [field: string]: { from: any; to: any } };
    
    /** 결과 */
    success: boolean;
    statusCode?: number;
    errorMessage?: string;
    
    /** 환경 정보 */
    ipAddress: string;
    userAgent?: string;
    sessionId?: string;
    
    /** 시간 정보 */
    timestamp: number;
    duration?: number;
    
    /** 메타데이터 */
    metadata: { [key: string]: any };
}

export interface EncryptionKey {
    /** 키 정보 */
    id: string;
    alias: string;
    algorithm: EncryptionAlgorithm;
    
    /** 키 데이터 */
    keyData: string; // 암호화된 키
    keySize: number; // 비트
    
    /** 사용 목적 */
    purpose: 'encryption' | 'signing' | 'authentication';
    
    /** 상태 */
    active: boolean;
    compromised: boolean;
    
    /** 순환 정보 */
    createdAt: number;
    expiresAt?: number;
    rotationInterval?: number; // 밀리초
    lastRotation?: number;
    
    /** 사용 통계 */
    usageCount: number;
    maxUsageCount?: number;
    
    /** 메타데이터 */
    version: number;
    metadata: { [key: string]: any };
}

export class WorkflowSecurity {
    private users = new Map<string, SecurityUser>();
    private groups = new Map<string, SecurityGroup>();
    private policies = new Map<string, SecurityPolicy>();
    private tokens = new Map<string, SecurityToken>();
    private encryptionKeys = new Map<string, EncryptionKey>();
    private securityEvents: SecurityEvent[] = [];
    private auditLogs: AuditLog[] = [];
    
    private rateLimitTracker = new Map<string, { count: number; resetTime: number }>();
    private activeTokens = new Set<string>();

    constructor(
        private config: {
            tokenExpirationTime: number;
            maxLoginAttempts: number;
            lockoutDuration: number;
            auditLogRetention: number;
            securityEventRetention: number;
            encryptionKeyRotationInterval: number;
            requireMFA: boolean;
            passwordMinLength: number;
            passwordComplexity: boolean;
            sessionTimeout: number;
        }
    ) {
        this.initializeDefaultRoles();
        this.startBackgroundTasks();
    }

    /**
     * 사용자 관리
     */
    async createUser(userData: {
        username: string;
        email: string;
        password: string;
        displayName?: string;
        roles?: SecurityRole[];
        permissions?: Permission[];
        groups?: string[];
        metadata?: { [key: string]: any };
    }): Promise<string> {
        // 비밀번호 검증
        if (!this.validatePassword(userData.password)) {
            throw new SecurityError('Password does not meet complexity requirements');
        }
        
        // 중복 확인
        if (this.findUserByUsername(userData.username)) {
            throw new SecurityError('Username already exists');
        }
        
        if (this.findUserByEmail(userData.email)) {
            throw new SecurityError('Email already exists');
        }
        
        const userId = this.generateUserId();
        const salt = this.generateSalt();
        const passwordHash = await this.hashPassword(userData.password, salt);
        
        const user: SecurityUser = {
            id: userId,
            username: userData.username,
            email: userData.email,
            displayName: userData.displayName,
            passwordHash,
            passwordSalt: salt,
            hashAlgorithm: 'bcrypt',
            active: true,
            locked: false,
            roles: userData.roles || ['viewer'],
            permissions: userData.permissions || [],
            groups: userData.groups || [],
            mfaEnabled: this.config.requireMFA,
            apiKeys: [],
            sessionTimeout: this.config.sessionTimeout,
            createdAt: Date.now(),
            createdBy: 'system',
            lastPasswordChange: Date.now(),
            loginAttempts: 0,
            maxLoginAttempts: this.config.maxLoginAttempts,
            metadata: userData.metadata || {}
        };
        
        this.users.set(userId, user);
        
        // 감사 로그
        await this.logAudit({
            eventType: 'user_created',
            userId: 'system',
            username: 'system',
            resource: 'user',
            resourceId: userId,
            action: 'create',
            after: { username: user.username, email: user.email },
            ipAddress: '127.0.0.1'
        });
        
        return userId;
    }

    async updateUser(userId: string, updates: Partial<SecurityUser>, actorId: string): Promise<boolean> {
        const user = this.users.get(userId);
        if (!user) {
            return false;
        }
        
        const before = { ...user };
        
        // 권한 검증
        if (!(await this.hasPermission(actorId, 'admin', 'user'))) {
            throw new SecurityError('Insufficient permissions to update user');
        }
        
        Object.assign(user, updates);
        user.updatedAt = Date.now();
        
        // 감사 로그
        await this.logAudit({
            eventType: 'user_updated',
            userId: actorId,
            username: (await this.getUser(actorId))?.username || 'unknown',
            resource: 'user',
            resourceId: userId,
            action: 'update',
            before,
            after: user,
            ipAddress: '127.0.0.1'
        });
        
        return true;
    }

    async deleteUser(userId: string, actorId: string): Promise<boolean> {
        const user = this.users.get(userId);
        if (!user) {
            return false;
        }
        
        // 권한 검증
        if (!(await this.hasPermission(actorId, 'admin', 'user'))) {
            throw new SecurityError('Insufficient permissions to delete user');
        }
        
        // 관련 토큰 무효화
        await this.revokeAllUserTokens(userId);
        
        this.users.delete(userId);
        
        // 감사 로그
        await this.logAudit({
            eventType: 'user_deleted',
            userId: actorId,
            username: (await this.getUser(actorId))?.username || 'unknown',
            resource: 'user',
            resourceId: userId,
            action: 'delete',
            before: user,
            ipAddress: '127.0.0.1'
        });
        
        return true;
    }

    async getUser(userId: string): Promise<SecurityUser | null> {
        return this.users.get(userId) || null;
    }

    private findUserByUsername(username: string): SecurityUser | null {
        for (const user of this.users.values()) {
            if (user.username === username) {
                return user;
            }
        }
        return null;
    }

    private findUserByEmail(email: string): SecurityUser | null {
        for (const user of this.users.values()) {
            if (user.email === email) {
                return user;
            }
        }
        return null;
    }

    /**
     * 인증
     */
    async authenticate(username: string, password: string, ipAddress: string): Promise<{ success: boolean; token?: SecurityToken; error?: string }> {
        const user = this.findUserByUsername(username);
        
        // 보안 이벤트 로깅
        const logEvent = (success: boolean, error?: string) => {
            this.logSecurityEvent({
                type: 'authentication',
                severity: success ? 'low' : 'medium',
                userId: user?.id,
                username,
                ipAddress,
                success,
                errorMessage: error,
                details: {
                    attempt: user ? user.loginAttempts + 1 : 1,
                    userAgent: 'workflow-engine'
                }
            });
        };
        
        // 사용자 존재 확인
        if (!user) {
            logEvent(false, 'User not found');
            return { success: false, error: 'Invalid credentials' };
        }
        
        // 계정 상태 확인
        if (!user.active) {
            logEvent(false, 'Account inactive');
            return { success: false, error: 'Account is inactive' };
        }
        
        if (user.locked) {
            if (user.lockedUntil && Date.now() < user.lockedUntil) {
                logEvent(false, 'Account locked');
                return { success: false, error: 'Account is locked' };
            } else if (user.lockedUntil && Date.now() >= user.lockedUntil) {
                // 잠금 해제
                user.locked = false;
                user.lockedUntil = undefined;
                user.loginAttempts = 0;
            }
        }
        
        // 속도 제한 확인
        if (!this.checkRateLimit(ipAddress)) {
            logEvent(false, 'Rate limit exceeded');
            return { success: false, error: 'Too many attempts, please try again later' };
        }
        
        // 비밀번호 검증
        const isValidPassword = await this.verifyPassword(password, user.passwordHash, user.passwordSalt);
        
        if (!isValidPassword) {
            // 로그인 시도 횟수 증가
            user.loginAttempts++;
            
            // 최대 시도 횟수 초과시 계정 잠금
            if (user.loginAttempts >= user.maxLoginAttempts) {
                user.locked = true;
                user.lockedUntil = Date.now() + this.config.lockoutDuration;
                user.lockoutReason = 'Too many failed login attempts';
                
                this.logSecurityEvent({
                    type: 'account_lockout',
                    severity: 'high',
                    userId: user.id,
                    username: user.username,
                    ipAddress,
                    success: true,
                    details: {
                        reason: 'Failed login attempts',
                        attempts: user.loginAttempts
                    }
                });
            }
            
            logEvent(false, 'Invalid password');
            return { success: false, error: 'Invalid credentials' };
        }
        
        // 성공시 로그인 정보 업데이트
        user.loginAttempts = 0;
        user.lastLogin = Date.now();
        
        // 토큰 생성
        const token = this.generateAccessToken(user);
        this.tokens.set(token.token, token);
        this.activeTokens.add(token.token);
        
        logEvent(true);
        
        return { success: true, token };
    }

    async refreshToken(refreshToken: string): Promise<{ success: boolean; token?: SecurityToken; error?: string }> {
        const token = this.tokens.get(refreshToken);
        
        if (!token || token.type !== 'refresh' || Date.now() > token.expiresAt) {
            return { success: false, error: 'Invalid or expired refresh token' };
        }
        
        const user = this.users.get(token.userId);
        if (!user || !user.active) {
            return { success: false, error: 'User not found or inactive' };
        }
        
        // 새 액세스 토큰 생성
        const newToken = this.generateAccessToken(user);
        this.tokens.set(newToken.token, newToken);
        this.activeTokens.add(newToken.token);
        
        return { success: true, token: newToken };
    }

    async validateToken(tokenString: string): Promise<{ valid: boolean; user?: SecurityUser; permissions?: Permission[]; error?: string }> {
        const token = this.tokens.get(tokenString);
        
        if (!token) {
            return { valid: false, error: 'Token not found' };
        }
        
        if (Date.now() > token.expiresAt) {
            this.tokens.delete(tokenString);
            this.activeTokens.delete(tokenString);
            return { valid: false, error: 'Token expired' };
        }
        
        const user = this.users.get(token.userId);
        if (!user || !user.active) {
            return { valid: false, error: 'User not found or inactive' };
        }
        
        // 사용 시간 업데이트
        token.lastUsed = Date.now();
        
        return { 
            valid: true, 
            user, 
            permissions: [...token.permissions, ...user.permissions] 
        };
    }

    async revokeToken(tokenString: string, actorId: string): Promise<boolean> {
        const token = this.tokens.get(tokenString);
        if (!token) {
            return false;
        }
        
        this.tokens.delete(tokenString);
        this.activeTokens.delete(tokenString);
        
        // 감사 로그
        await this.logAudit({
            eventType: 'token_revoked',
            userId: actorId,
            username: (await this.getUser(actorId))?.username || 'unknown',
            resource: 'token',
            resourceId: tokenString.substring(0, 10) + '...',
            action: 'revoke',
            before: { userId: token.userId, type: token.type },
            ipAddress: '127.0.0.1'
        });
        
        return true;
    }

    async revokeAllUserTokens(userId: string): Promise<number> {
        let revokedCount = 0;
        const tokensToRevoke: string[] = [];
        
        // 해당 사용자의 모든 토큰 찾기
        for (const [tokenString, token] of this.tokens.entries()) {
            if (token.userId === userId) {
                tokensToRevoke.push(tokenString);
            }
        }
        
        // 토큰 무효화
        for (const tokenString of tokensToRevoke) {
            this.tokens.delete(tokenString);
            this.activeTokens.delete(tokenString);
            revokedCount++;
        }
        
        return revokedCount;
    }

    /**
     * 권한 관리
     */
    async hasPermission(userId: string, permission: Permission, resource?: string): Promise<boolean> {
        const user = this.users.get(userId);
        if (!user || !user.active) {
            return false;
        }
        
        // 직접 권한 확인
        if (user.permissions.includes(permission)) {
            return true;
        }
        
        // 역할별 권한 확인
        if (user.roles.includes('admin')) {
            return true; // 관리자는 모든 권한
        }
        
        // 그룹 권한 확인
        for (const groupId of user.groups) {
            const group = this.groups.get(groupId);
            if (group && group.permissions.includes(permission)) {
                return true;
            }
        }
        
        // 정책 기반 권한 확인
        return await this.checkPolicyPermission(user, permission, resource);
    }

    private async checkPolicyPermission(user: SecurityUser, permission: Permission, resource?: string): Promise<boolean> {
        const applicablePolicies = this.getApplicablePolicies(user, resource);
        
        // 우선순위순 정렬
        applicablePolicies.sort((a, b) => b.priority - a.priority);
        
        for (const policy of applicablePolicies) {
            if (!policy.enabled) continue;
            
            // 시간 제한 확인
            if (policy.effectiveFrom && Date.now() < policy.effectiveFrom) continue;
            if (policy.effectiveUntil && Date.now() > policy.effectiveUntil) continue;
            
            for (const rule of policy.rules) {
                if (!rule.enabled) continue;
                
                // 조건 평가
                if (await this.evaluateRuleCondition(rule, user, permission, resource)) {
                    return rule.action === 'allow';
                }
            }
        }
        
        return false; // 기본적으로 거부
    }

    private getApplicablePolicies(user: SecurityUser, resource?: string): SecurityPolicy[] {
        const policies: SecurityPolicy[] = [];
        
        for (const policy of this.policies.values()) {
            let applicable = false;
            
            // 사용자 스코프
            if (policy.scope.users?.includes(user.id)) {
                applicable = true;
            }
            
            // 역할 스코프
            if (policy.scope.roles && user.roles.some(role => policy.scope.roles!.includes(role))) {
                applicable = true;
            }
            
            // 그룹 스코프
            if (policy.scope.groups && user.groups.some(group => policy.scope.groups!.includes(group))) {
                applicable = true;
            }
            
            // 리소스 스코프
            if (resource && policy.scope.resources && !policy.scope.resources.includes(resource)) {
                applicable = false;
            }
            
            if (applicable) {
                policies.push(policy);
            }
        }
        
        return policies;
    }

    private async evaluateRuleCondition(rule: SecurityRule, user: SecurityUser, permission: Permission, resource?: string): Promise<boolean> {
        try {
            // 시간 제한 확인
            if (rule.timeRestrictions) {
                const now = new Date();
                const currentHour = now.getHours();
                const currentDay = now.getDay();
                
                if (!rule.timeRestrictions.allowedHours.includes(currentHour) ||
                    !rule.timeRestrictions.allowedDaysOfWeek.includes(currentDay)) {
                    return false;
                }
            }
            
            // 조건 평가 (간단한 JSON 조건)
            const condition = JSON.parse(rule.condition);
            
            // 예시 조건 평가
            if (condition.permission && condition.permission !== permission) {
                return false;
            }
            
            if (condition.role && !user.roles.includes(condition.role)) {
                return false;
            }
            
            if (condition.resource && condition.resource !== resource) {
                return false;
            }
            
            return true;
            
        } catch (error) {
            console.error('규칙 조건 평가 오류:', error);
            return false;
        }
    }

    /**
     * 암호화
     */
    async createEncryptionKey(alias: string, algorithm: EncryptionAlgorithm = 'AES-256-GCM'): Promise<string> {
        const keyId = this.generateKeyId();
        const keyData = this.generateKey(algorithm);
        
        const encryptionKey: EncryptionKey = {
            id: keyId,
            alias,
            algorithm,
            keyData: await this.encryptKey(keyData), // 마스터 키로 암호화
            keySize: this.getKeySize(algorithm),
            purpose: 'encryption',
            active: true,
            compromised: false,
            createdAt: Date.now(),
            rotationInterval: this.config.encryptionKeyRotationInterval,
            usageCount: 0,
            version: 1,
            metadata: {}
        };
        
        this.encryptionKeys.set(keyId, encryptionKey);
        
        // 감사 로그
        await this.logAudit({
            eventType: 'encryption_key_created',
            userId: 'system',
            username: 'system',
            resource: 'encryption_key',
            resourceId: keyId,
            action: 'create',
            after: { alias, algorithm },
            ipAddress: '127.0.0.1'
        });
        
        return keyId;
    }

    async encrypt(data: string, keyId: string): Promise<{ encrypted: string; iv: string }> {
        const key = this.encryptionKeys.get(keyId);
        if (!key || !key.active || key.compromised) {
            throw new SecurityError('Encryption key not available');
        }
        
        // 사용 횟수 증가
        key.usageCount++;
        
        // 최대 사용 횟수 확인
        if (key.maxUsageCount && key.usageCount >= key.maxUsageCount) {
            key.active = false;
            console.warn(`Encryption key ${keyId} deactivated due to usage limit`);
        }
        
        const iv = this.generateIV();
        const encrypted = await this.performEncryption(data, key.keyData, iv, key.algorithm);
        
        return { encrypted, iv };
    }

    async decrypt(encryptedData: string, iv: string, keyId: string): Promise<string> {
        const key = this.encryptionKeys.get(keyId);
        if (!key) {
            throw new SecurityError('Encryption key not found');
        }
        
        if (key.compromised) {
            throw new SecurityError('Encryption key compromised');
        }
        
        return await this.performDecryption(encryptedData, key.keyData, iv, key.algorithm);
    }

    async rotateEncryptionKey(keyId: string): Promise<string> {
        const oldKey = this.encryptionKeys.get(keyId);
        if (!oldKey) {
            throw new SecurityError('Encryption key not found');
        }
        
        // 새 키 생성
        const newKeyId = await this.createEncryptionKey(oldKey.alias, oldKey.algorithm);
        
        // 이전 키 비활성화
        oldKey.active = false;
        oldKey.lastRotation = Date.now();
        
        // 보안 이벤트 로그
        this.logSecurityEvent({
            type: 'encryption_key_rotation',
            severity: 'medium',
            userId: 'system',
            username: 'system',
            ipAddress: '127.0.0.1',
            success: true,
            details: {
                oldKeyId: keyId,
                newKeyId,
                alias: oldKey.alias
            }
        });
        
        return newKeyId;
    }

    /**
     * 감사 로깅
     */
    async logAudit(auditData: Omit<AuditLog, 'id' | 'timestamp'>): Promise<void> {
        const auditLog: AuditLog = {
            id: this.generateAuditId(),
            timestamp: Date.now(),
            success: true,
            metadata: {},
            ...auditData
        };
        
        this.auditLogs.push(auditLog);
        
        // 로그 보관 기간 관리
        const cutoff = Date.now() - this.config.auditLogRetention;
        this.auditLogs = this.auditLogs.filter(log => log.timestamp > cutoff);
    }

    logSecurityEvent(eventData: Omit<SecurityEvent, 'id' | 'timestamp'>): void {
        const event: SecurityEvent = {
            id: this.generateEventId(),
            timestamp: Date.now(),
            tags: [],
            ...eventData
        };
        
        this.securityEvents.push(event);
        
        // 중요도 높은 이벤트는 즉시 알림
        if (event.severity === 'critical' || event.severity === 'high') {
            this.sendSecurityAlert(event);
        }
        
        // 이벤트 보관 기간 관리
        const cutoff = Date.now() - this.config.securityEventRetention;
        this.securityEvents = this.securityEvents.filter(event => event.timestamp > cutoff);
    }

    /**
     * 조회 메소드들
     */
    getAuditLogs(filter?: {
        userId?: string;
        resource?: string;
        action?: string;
        from?: number;
        to?: number;
        limit?: number;
    }): AuditLog[] {
        let logs = [...this.auditLogs];
        
        if (filter) {
            if (filter.userId) {
                logs = logs.filter(log => log.userId === filter.userId);
            }
            
            if (filter.resource) {
                logs = logs.filter(log => log.resource === filter.resource);
            }
            
            if (filter.action) {
                logs = logs.filter(log => log.action === filter.action);
            }
            
            if (filter.from) {
                logs = logs.filter(log => log.timestamp >= filter.from!);
            }
            
            if (filter.to) {
                logs = logs.filter(log => log.timestamp <= filter.to!);
            }
        }
        
        // 최신순 정렬
        logs.sort((a, b) => b.timestamp - a.timestamp);
        
        if (filter?.limit) {
            logs = logs.slice(0, filter.limit);
        }
        
        return logs;
    }

    getSecurityEvents(filter?: {
        type?: SecurityEventType;
        severity?: SecurityEvent['severity'];
        userId?: string;
        from?: number;
        to?: number;
        limit?: number;
    }): SecurityEvent[] {
        let events = [...this.securityEvents];
        
        if (filter) {
            if (filter.type) {
                events = events.filter(event => event.type === filter.type);
            }
            
            if (filter.severity) {
                events = events.filter(event => event.severity === filter.severity);
            }
            
            if (filter.userId) {
                events = events.filter(event => event.userId === filter.userId);
            }
            
            if (filter.from) {
                events = events.filter(event => event.timestamp >= filter.from!);
            }
            
            if (filter.to) {
                events = events.filter(event => event.timestamp <= filter.to!);
            }
        }
        
        // 최신순 정렬
        events.sort((a, b) => b.timestamp - a.timestamp);
        
        if (filter?.limit) {
            events = events.slice(0, filter.limit);
        }
        
        return events;
    }

    getSecurityStats(): {
        totalUsers: number;
        activeUsers: number;
        lockedUsers: number;
        totalTokens: number;
        activeTokens: number;
        totalPolicies: number;
        activePolicies: number;
        securityEvents: {
            total: number;
            byType: { [type: string]: number };
            bySeverity: { [severity: string]: number };
            last24h: number;
        };
        auditLogs: {
            total: number;
            last24h: number;
            topActions: Array<{ action: string; count: number }>;
        };
    } {
        const now = Date.now();
        const last24h = now - 24 * 60 * 60 * 1000;
        
        const users = Array.from(this.users.values());
        const activeUsers = users.filter(u => u.active && !u.locked);
        const lockedUsers = users.filter(u => u.locked);
        
        const policies = Array.from(this.policies.values());
        const activePolicies = policies.filter(p => p.enabled);
        
        // 보안 이벤트 통계
        const securityEventsLast24h = this.securityEvents.filter(e => e.timestamp > last24h);
        const eventsByType: { [type: string]: number } = {};
        const eventsBySeverity: { [severity: string]: number } = {};
        
        this.securityEvents.forEach(event => {
            eventsByType[event.type] = (eventsByType[event.type] || 0) + 1;
            eventsBySeverity[event.severity] = (eventsBySeverity[event.severity] || 0) + 1;
        });
        
        // 감사 로그 통계
        const auditLogsLast24h = this.auditLogs.filter(l => l.timestamp > last24h);
        const actionCounts: { [action: string]: number } = {};
        
        this.auditLogs.forEach(log => {
            actionCounts[log.action] = (actionCounts[log.action] || 0) + 1;
        });
        
        const topActions = Object.entries(actionCounts)
            .map(([action, count]) => ({ action, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 10);
        
        return {
            totalUsers: users.length,
            activeUsers: activeUsers.length,
            lockedUsers: lockedUsers.length,
            totalTokens: this.tokens.size,
            activeTokens: this.activeTokens.size,
            totalPolicies: policies.length,
            activePolicies: activePolicies.length,
            securityEvents: {
                total: this.securityEvents.length,
                byType: eventsByType,
                bySeverity: eventsBySeverity,
                last24h: securityEventsLast24h.length
            },
            auditLogs: {
                total: this.auditLogs.length,
                last24h: auditLogsLast24h.length,
                topActions
            }
        };
    }

    /**
     * 정리
     */
    dispose(): void {
        this.users.clear();
        this.groups.clear();
        this.policies.clear();
        this.tokens.clear();
        this.activeTokens.clear();
        this.encryptionKeys.clear();
        this.securityEvents = [];
        this.auditLogs = [];
        this.rateLimitTracker.clear();
    }

    /**
     * 프라이빗 메소드들
     */

    private initializeDefaultRoles(): void {
        // 기본 역할별 권한 설정은 실제 구현에서 정의
    }

    private startBackgroundTasks(): void {
        // 토큰 만료 정리
        setInterval(() => {
            this.cleanupExpiredTokens();
        }, 60000); // 1분마다
        
        // 암호화 키 순환
        setInterval(() => {
            this.rotateExpiredKeys();
        }, 3600000); // 1시간마다
        
        // 속도 제한 재설정
        setInterval(() => {
            this.resetRateLimits();
        }, 60000); // 1분마다
    }

    private cleanupExpiredTokens(): void {
        const now = Date.now();
        const expiredTokens: string[] = [];
        
        for (const [tokenString, token] of this.tokens.entries()) {
            if (now > token.expiresAt) {
                expiredTokens.push(tokenString);
            }
        }
        
        expiredTokens.forEach(tokenString => {
            this.tokens.delete(tokenString);
            this.activeTokens.delete(tokenString);
        });
    }

    private rotateExpiredKeys(): void {
        const now = Date.now();
        
        for (const key of this.encryptionKeys.values()) {
            if (key.active && 
                key.rotationInterval && 
                now - key.createdAt > key.rotationInterval) {
                
                this.rotateEncryptionKey(key.id).catch(error => {
                    console.error(`키 순환 실패: ${key.id}`, error);
                });
            }
        }
    }

    private resetRateLimits(): void {
        const now = Date.now();
        
        for (const [ip, limit] of this.rateLimitTracker.entries()) {
            if (now > limit.resetTime) {
                this.rateLimitTracker.delete(ip);
            }
        }
    }

    private checkRateLimit(ipAddress: string): boolean {
        const now = Date.now();
        const limit = this.rateLimitTracker.get(ipAddress);
        
        if (!limit) {
            this.rateLimitTracker.set(ipAddress, { count: 1, resetTime: now + 60000 });
            return true;
        }
        
        if (now > limit.resetTime) {
            this.rateLimitTracker.set(ipAddress, { count: 1, resetTime: now + 60000 });
            return true;
        }
        
        if (limit.count >= 10) { // 분당 10회 제한
            return false;
        }
        
        limit.count++;
        return true;
    }

    private validatePassword(password: string): boolean {
        if (password.length < this.config.passwordMinLength) {
            return false;
        }
        
        if (this.config.passwordComplexity) {
            const hasLower = /[a-z]/.test(password);
            const hasUpper = /[A-Z]/.test(password);
            const hasNumber = /\d/.test(password);
            const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);
            
            return hasLower && hasUpper && hasNumber && hasSpecial;
        }
        
        return true;
    }

    private generateAccessToken(user: SecurityUser): SecurityToken {
        const tokenString = this.generateTokenString();
        const now = Date.now();
        
        return {
            token: tokenString,
            type: 'access',
            userId: user.id,
            username: user.username,
            permissions: [...user.permissions],
            roles: [...user.roles],
            scope: ['api'],
            issuedAt: now,
            expiresAt: now + this.config.tokenExpirationTime,
            issuer: 'workflow-security',
            audience: 'workflow-api',
            jti: this.generateJTI(),
            metadata: {}
        };
    }

    private sendSecurityAlert(event: SecurityEvent): void {
        // 실제 구현에서는 알림 채널로 전송
        console.warn(`🚨 보안 경고: ${event.type} - ${event.severity}`, event);
    }

    // 유틸리티 메소드들
    private generateUserId(): string {
        return `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateSalt(): string {
        return Math.random().toString(36).substr(2, 16);
    }

    private async hashPassword(password: string, salt: string): Promise<string> {
        // 실제 구현에서는 bcrypt 또는 scrypt 사용
        return `hashed_${password}_${salt}`;
    }

    private async verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
        const expectedHash = await this.hashPassword(password, salt);
        return expectedHash === hash;
    }

    private generateTokenString(): string {
        return `tok_${Date.now()}_${Math.random().toString(36).substr(2, 32)}`;
    }

    private generateJTI(): string {
        return Math.random().toString(36).substr(2, 16);
    }

    private generateKeyId(): string {
        return `key_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateKey(algorithm: EncryptionAlgorithm): string {
        // 실제 구현에서는 암호학적으로 안전한 키 생성
        const keySize = this.getKeySize(algorithm);
        return Math.random().toString(36).repeat(Math.ceil(keySize / 36));
    }

    private getKeySize(algorithm: EncryptionAlgorithm): number {
        switch (algorithm) {
            case 'AES-256-GCM':
            case 'AES-256-CBC':
                return 256;
            case 'ChaCha20-Poly1305':
                return 256;
            default:
                return 256;
        }
    }

    private async encryptKey(keyData: string): Promise<string> {
        // 마스터 키로 암호화 (실제 구현에서는 HSM 또는 KMS 사용)
        return `encrypted_${keyData}`;
    }

    private generateIV(): string {
        return Math.random().toString(36).substr(2, 16);
    }

    private async performEncryption(data: string, key: string, iv: string, algorithm: EncryptionAlgorithm): Promise<string> {
        // 실제 암호화 구현
        return `encrypted_${data}_${key}_${iv}_${algorithm}`;
    }

    private async performDecryption(encryptedData: string, key: string, iv: string, algorithm: EncryptionAlgorithm): Promise<string> {
        // 실제 복호화 구현
        return encryptedData.replace(`encrypted_`, '').split('_')[0];
    }

    private generateAuditId(): string {
        return `audit_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    private generateEventId(): string {
        return `event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
}

/**
 * 보안 예외 클래스
 */
export class SecurityError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'SecurityError';
    }
}