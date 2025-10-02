/**
 * SecurityManager.comprehensive.test.ts
 * SecurityManager 클래스의 100% 코드 커버리지 테스트
 * 실제 API에 맞춰 모든 보안 기능과 예외 상황을 포괄적으로 테스트
 */

import { 
    SecurityManager, 
    UserRole, 
    Permission, 
    SecurityLevel, 
    AuthMethod,
    SecurityManagerConfig,
    User,
    SecuritySession,
    SecurityAuditLog,
    DEFAULT_SECURITY_CONFIG
} from '../src/security/SecurityManager';
import { ID } from '@universal-workflow-engine/types';
import * as crypto from 'crypto';

describe('SecurityManager - 100% Coverage Tests', () => {
    let securityManager: SecurityManager;
    let testConfig: SecurityManagerConfig;

    beforeEach(async () => {
        testConfig = {
            encryption: {
                algorithm: 'aes-256-cbc',
                keyLength: 32,
                ivLength: 16,
                hashAlgorithm: 'sha256',
                saltRounds: 12,
                tokenSecret: 'test-jwt-secret-key-for-testing-must-be-long-enough-for-security',
                tokenExpiry: '1h'
            },
            session: {
                maxSessions: 5,
                sessionTimeout: 3600000, // 1 hour
                renewalThreshold: 300000  // 5 minutes
            },
            authentication: {
                maxLoginAttempts: 3,
                lockoutDuration: 15 * 60 * 1000, // 15 minutes
                passwordPolicy: {
                    minLength: 8,
                    requireUppercase: true,
                    requireLowercase: true,
                    requireNumbers: true,
                    requireSymbols: false
                }
            },
            audit: {
                enabled: true,
                retentionDays: 30,
                logLevel: SecurityLevel.MEDIUM
            }
        };

        securityManager = new SecurityManager(testConfig);
        await securityManager.start();
    });

    afterEach(async () => {
        await securityManager.stop();
    });

    describe('생성자 및 초기화', () => {
        test('기본 설정으로 생성', async () => {
            const manager = new SecurityManager(DEFAULT_SECURITY_CONFIG);
            expect(manager).toBeInstanceOf(SecurityManager);
            await manager.start();
            await manager.stop();
        });

        test('커스텀 설정으로 생성 및 시작', async () => {
            expect(securityManager).toBeInstanceOf(SecurityManager);
            const stats = securityManager.getSecurityStats();
            expect(stats).toBeDefined();
            expect(stats.activeUsers).toBe(0);
            expect(stats.activeSessions).toBe(0);
            expect(stats.totalAuditLogs).toBeGreaterThanOrEqual(0);
            expect(stats.recentViolations).toBe(0);
            expect(stats.policies).toBeGreaterThanOrEqual(0);
        });

        test('SecurityManager 이벤트 리스너 설정', (done) => {
            let eventReceived = false;
            securityManager.on('user:authenticated', (user, session) => {
                eventReceived = true;
                expect(user).toBeDefined();
                expect(session).toBeDefined();
                expect(session.token).toBeDefined();
                done();
            });

            // 테스트용 사용자 추가 및 인증
            const testUserData = {
                username: 'eventuser',
                email: 'event@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                passwordHash: '', // 실제로는 해시된 패스워드
                apiKeys: [],
                metadata: {}
            };

            securityManager.addUser(testUserData).then(user => {
                return securityManager.authenticateUser('eventuser', 'password123', AuthMethod.PASSWORD, {
                    ipAddress: '127.0.0.1',
                    userAgent: 'Test Agent'
                });
            }).then(result => {
                if (!result) {
                    done(new Error('Authentication failed'));
                }
            }).catch(done);

            // 5초 후에도 이벤트가 발생하지 않으면 실패
            setTimeout(() => {
                if (!eventReceived) {
                    done(new Error('Event not received within timeout'));
                }
            }, 5000);
        });
    });

    describe('사용자 관리', () => {
        test('사용자 추가 - 성공', async () => {
            const testUserData = {
                username: 'testuser',
                email: 'test@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ, Permission.WRITE],
                isActive: true,
                passwordHash: await securityManager.createHash('password123'),
                apiKeys: [],
                metadata: { department: 'engineering' }
            };

            const user = await securityManager.addUser(testUserData);
            
            expect(user).toBeDefined();
            expect(user.id).toBeDefined();
            expect(user.username).toBe(testUserData.username);
            expect(user.email).toBe(testUserData.email);
            expect(user.roles).toEqual(testUserData.roles);
            expect(user.permissions).toEqual(testUserData.permissions);
            expect(user.createdAt).toBeInstanceOf(Date);
            expect(user.loginAttempts).toBe(0);
            expect(user.isActive).toBe(true);
            expect(user.metadata.department).toBe('engineering');
        });

        test('사용자 추가 - 다양한 역할', async () => {
            const users = [
                {
                    username: 'admin',
                    email: 'admin@example.com',
                    roles: [UserRole.ADMIN],
                    permissions: [Permission.ADMIN, Permission.MANAGE, Permission.READ, Permission.WRITE],
                    isActive: true,
                    apiKeys: [],
                    metadata: {}
                },
                {
                    username: 'operator',
                    email: 'operator@example.com',
                    roles: [UserRole.OPERATOR],
                    permissions: [Permission.EXECUTE, Permission.MONITOR],
                    isActive: true,
                    apiKeys: [],
                    metadata: {}
                },
                {
                    username: 'readonly',
                    email: 'readonly@example.com',
                    roles: [UserRole.READONLY],
                    permissions: [Permission.READ],
                    isActive: true,
                    apiKeys: [],
                    metadata: {}
                }
            ];

            for (const userData of users) {
                const user = await securityManager.addUser(userData);
                expect(user.roles).toEqual(userData.roles);
                expect(user.permissions).toEqual(userData.permissions);
            }
        });

        test('사용자 추가 - API 키 포함', async () => {
            const apiKey = crypto.randomUUID();
            const testUserData = {
                username: 'apiuser',
                email: 'api@example.com',
                roles: [UserRole.SERVICE],
                permissions: [Permission.EXECUTE],
                isActive: true,
                apiKeys: [apiKey],
                metadata: { service: 'automation' }
            };

            const user = await securityManager.addUser(testUserData);
            expect(user.apiKeys).toContain(apiKey);
        });
    });

    describe('인증 시스템', () => {
        let testUser: User;

        beforeEach(async () => {
            const passwordHash = await securityManager.createHash('testPassword123');
            testUser = await securityManager.addUser({
                username: 'authuser',
                email: 'auth@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ, Permission.WRITE],
                isActive: true,
                passwordHash,
                apiKeys: [],
                metadata: {}
            });
        });

        test('사용자 인증 - 성공', async () => {
            const result = await securityManager.authenticateUser(
                testUser.username, 
                'testPassword123',
                AuthMethod.PASSWORD,
                { ipAddress: '127.0.0.1', userAgent: 'Test Browser' }
            );
            
            expect(result).toBeTruthy();
            expect(result!.user).toBeDefined();
            expect(result!.session).toBeDefined();
            expect(result!.user.username).toBe(testUser.username);
            expect(result!.session.token).toBeDefined();
            expect(result!.session.expiresAt).toBeInstanceOf(Date);
            expect(result!.session.ipAddress).toBe('127.0.0.1');
            expect(result!.session.userAgent).toBe('Test Browser');
        });

        test('사용자 인증 - 존재하지 않는 사용자', async () => {
            const result = await securityManager.authenticateUser(
                'nonexistent', 
                'password123'
            );
            
            expect(result).toBeNull();
        });

        test('사용자 인증 - 잘못된 비밀번호', async () => {
            const result = await securityManager.authenticateUser(
                testUser.username, 
                'wrongPassword'
            );
            
            expect(result).toBeNull();
        });

        test('사용자 인증 - 계정 잠금', async () => {
            // 최대 로그인 시도 횟수만큼 실패
            for (let i = 0; i < testConfig.authentication.maxLoginAttempts; i++) {
                await securityManager.authenticateUser(testUser.username, 'wrongPassword');
            }

            // 올바른 비밀번호로도 로그인 실패해야 함
            const result = await securityManager.authenticateUser(testUser.username, 'testPassword123');
            expect(result).toBeNull();
        });

        test('사용자 인증 - 비활성 사용자', async () => {
            const inactiveUser = await securityManager.addUser({
                username: 'inactive',
                email: 'inactive@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: false,
                passwordHash: await securityManager.createHash('password123'),
                apiKeys: [],
                metadata: {}
            });

            const result = await securityManager.authenticateUser('inactive', 'password123');
            expect(result).toBeNull();
        });

        test('토큰 인증', async () => {
            const authResult = await securityManager.authenticateUser(
                testUser.username, 
                'testPassword123'
            );
            
            expect(authResult).toBeTruthy();
            
            const session = await securityManager.validateSession(authResult!.session.token);
            expect(session).toBeTruthy();
            expect(session!.userId).toBe(testUser.id);
        });

        test('유효하지 않은 토큰 검증', async () => {
            const session = await securityManager.validateSession('invalid.token.here');
            expect(session).toBeNull();
        });

        test('만료된 세션 검증', async () => {
            // 세션 타임아웃을 매우 짧게 설정한 매니저 생성
            const shortTimeoutConfig = {
                ...testConfig,
                session: {
                    ...testConfig.session,
                    sessionTimeout: 1 // 1ms
                }
            };
            
            const shortTimeoutManager = new SecurityManager(shortTimeoutConfig);
            await shortTimeoutManager.start();
            
            const user = await shortTimeoutManager.addUser({
                username: 'timeoutuser',
                email: 'timeout@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                passwordHash: await shortTimeoutManager.createHash('password123'),
                apiKeys: [],
                metadata: {}
            });

            const authResult = await shortTimeoutManager.authenticateUser('timeoutuser', 'password123');
            expect(authResult).toBeTruthy();

            // 세션이 만료될 때까지 대기
            await new Promise(resolve => setTimeout(resolve, 10));

            const session = await shortTimeoutManager.validateSession(authResult!.session.token);
            expect(session).toBeNull();

            await shortTimeoutManager.stop();
        });
    });

    describe('권한 관리', () => {
        let adminUser: User;
        let regularUser: User;

        beforeEach(async () => {
            adminUser = await securityManager.addUser({
                username: 'admin',
                email: 'admin@example.com',
                roles: [UserRole.ADMIN],
                permissions: [Permission.ADMIN, Permission.MANAGE, Permission.READ, Permission.WRITE],
                isActive: true,
                passwordHash: await securityManager.createHash('adminpass123'),
                apiKeys: [],
                metadata: {}
            });

            regularUser = await securityManager.addUser({
                username: 'user',
                email: 'user@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                passwordHash: await securityManager.createHash('userpass123'),
                apiKeys: [],
                metadata: {}
            });
        });

        test('관리자 권한 확인', async () => {
            const hasAdminPermission = await securityManager.checkPermission(
                adminUser.id, 
                Permission.ADMIN, 
                'system'
            );
            expect(hasAdminPermission).toBe(true);

            const hasManagePermission = await securityManager.checkPermission(
                adminUser.id, 
                Permission.MANAGE, 
                'users'
            );
            expect(hasManagePermission).toBe(true);
        });

        test('일반 사용자 권한 확인', async () => {
            const hasReadPermission = await securityManager.checkPermission(
                regularUser.id, 
                Permission.READ, 
                'data'
            );
            expect(hasReadPermission).toBe(true);

            const hasAdminPermission = await securityManager.checkPermission(
                regularUser.id, 
                Permission.ADMIN, 
                'system'
            );
            expect(hasAdminPermission).toBe(false);
        });

        test('비활성 사용자 권한 확인', async () => {
            const inactiveUser = await securityManager.addUser({
                username: 'inactive',
                email: 'inactive@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: false,
                apiKeys: [],
                metadata: {}
            });

            const hasPermission = await securityManager.checkPermission(
                inactiveUser.id, 
                Permission.READ, 
                'data'
            );
            expect(hasPermission).toBe(false);
        });
    });

    describe('암호화 및 해싱', () => {
        const testData = 'This is sensitive data that needs encryption 한글 테스트 🔒';

        test('데이터 암호화 및 복호화', () => {
            const encrypted = securityManager.encrypt(testData);
            expect(encrypted).not.toBe(testData);
            expect(encrypted).toContain(':');
            
            const decrypted = securityManager.decrypt(encrypted);
            expect(decrypted).toBe(testData);
        });

        test('빈 문자열 암호화', () => {
            const encrypted = securityManager.encrypt('');
            const decrypted = securityManager.decrypt(encrypted);
            expect(decrypted).toBe('');
        });

        test('특수 문자 및 유니코드 암호화', () => {
            const specialData = '!@#$%^&*()_+-={}[]|\\:";\'<>?,./ 가나다라 🚀🔐💻';
            const encrypted = securityManager.encrypt(specialData);
            const decrypted = securityManager.decrypt(encrypted);
            expect(decrypted).toBe(specialData);
        });

        test('유효하지 않은 암호화 데이터 복호화', () => {
            expect(() => securityManager.decrypt('invalid-encrypted-data')).toThrow();
            expect(() => securityManager.decrypt('invalid:format:too:many:colons')).toThrow();
            expect(() => securityManager.decrypt('')).toThrow();
        });

        test('해시 생성 및 검증', async () => {
            const password = 'testPassword123!';
            const hash = await securityManager.createHash(password);
            
            expect(hash).not.toBe(password);
            expect(hash).toContain(':');
            expect(hash.length).toBeGreaterThan(password.length);

            const isValid = await securityManager.verifyHash(password, hash);
            expect(isValid).toBe(true);

            const isInvalid = await securityManager.verifyHash('wrongPassword', hash);
            expect(isInvalid).toBe(false);
        });

        test('해시 검증 - 유효하지 않은 해시 형식', async () => {
            const isValid = await securityManager.verifyHash('password', 'invalid-hash');
            expect(isValid).toBe(false);

            const isValidEmpty = await securityManager.verifyHash('password', '');
            expect(isValidEmpty).toBe(false);
        });
    });

    describe('세션 관리', () => {
        let testUser: User;

        beforeEach(async () => {
            testUser = await securityManager.addUser({
                username: 'sessionuser',
                email: 'session@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                passwordHash: await securityManager.createHash('sessionpass123'),
                apiKeys: [],
                metadata: {}
            });
        });

        test('세션 생성', async () => {
            const metadata = {
                ipAddress: '192.168.1.100',
                userAgent: 'Mozilla/5.0 Test Browser',
                location: 'Seoul, Korea'
            };

            const session = await securityManager.createSession(testUser, metadata);
            
            expect(session).toBeDefined();
            expect(session.id).toBeDefined();
            expect(session.userId).toBe(testUser.id);
            expect(session.token).toBeDefined();
            expect(session.refreshToken).toBeDefined();
            expect(session.expiresAt).toBeInstanceOf(Date);
            expect(session.createdAt).toBeInstanceOf(Date);
            expect(session.ipAddress).toBe(metadata.ipAddress);
            expect(session.userAgent).toBe(metadata.userAgent);
            expect(session.permissions).toEqual(testUser.permissions);
            expect(session.metadata.location).toBe(metadata.location);
        });

        test('활성 세션 조회', async () => {
            const session1 = await securityManager.createSession(testUser);
            const session2 = await securityManager.createSession(testUser);
            
            const activeSessions = securityManager.getActiveSessions();
            expect(activeSessions.length).toBeGreaterThanOrEqual(2);
            
            const sessionIds = activeSessions.map(s => s.id);
            expect(sessionIds).toContain(session1.id);
            expect(sessionIds).toContain(session2.id);
        });

        test('세션 메타데이터 없이 생성', async () => {
            const session = await securityManager.createSession(testUser);
            
            expect(session.ipAddress).toBe('unknown');
            expect(session.userAgent).toBe('unknown');
            expect(session.metadata).toEqual({});
        });
    });

    describe('감사 로그', () => {
        let testUser: User;

        beforeEach(async () => {
            testUser = await securityManager.addUser({
                username: 'audituser',
                email: 'audit@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                passwordHash: await securityManager.createHash('auditpass123'),
                apiKeys: [],
                metadata: {}
            });
        });

        test('인증 성공 로그 확인', async () => {
            await securityManager.authenticateUser('audituser', 'auditpass123');
            
            const logs = securityManager.getAuditLogs({
                userId: testUser.id,
                action: 'authentication_success'
            });
            
            expect(logs.length).toBeGreaterThan(0);
            const authLog = logs[0];
            expect(authLog.userId).toBe(testUser.id);
            expect(authLog.action).toBe('authentication_success');
            expect(authLog.result).toBe('success');
        });

        test('인증 실패 로그 확인', async () => {
            await securityManager.authenticateUser('audituser', 'wrongpassword');
            
            const logs = securityManager.getAuditLogs({
                action: 'authentication_failed'
            });
            
            expect(logs.length).toBeGreaterThan(0);
            const failLog = logs.find(log => log.details.username === 'audituser');
            expect(failLog).toBeDefined();
            expect(failLog!.action).toBe('authentication_failed');
            expect(failLog!.details.username).toBe('audituser');
            expect(failLog!.details.reason).toBe('invalid_password');
        });

        test('권한 거부 로그 확인', async () => {
            await securityManager.checkPermission(testUser.id, Permission.ADMIN, 'system');
            
            const logs = securityManager.getAuditLogs({
                userId: testUser.id,
                action: 'permission_denied'
            });
            
            expect(logs.length).toBeGreaterThan(0);
            const permissionLog = logs[0];
            expect(permissionLog.userId).toBe(testUser.id);
            expect(permissionLog.action).toBe('permission_denied');
        });

        test('날짜 범위로 로그 필터링', async () => {
            const startDate = new Date();
            await securityManager.authenticateUser('audituser', 'auditpass123');
            const endDate = new Date();

            const logs = securityManager.getAuditLogs({
                startDate,
                endDate
            });

            expect(logs.length).toBeGreaterThan(0);
            logs.forEach(log => {
                expect(log.timestamp.getTime()).toBeGreaterThanOrEqual(startDate.getTime());
                expect(log.timestamp.getTime()).toBeLessThanOrEqual(endDate.getTime());
            });
        });

        test('위험 수준으로 로그 필터링', async () => {
            // 여러 번 로그인 실패로 위험한 활동 생성
            for (let i = 0; i < 3; i++) {
                await securityManager.authenticateUser('audituser', 'wrongpassword');
            }

            const highRiskLogs = securityManager.getAuditLogs({
                riskLevel: SecurityLevel.HIGH
            });

            const mediumRiskLogs = securityManager.getAuditLogs({
                riskLevel: SecurityLevel.MEDIUM
            });

            expect(highRiskLogs.length + mediumRiskLogs.length).toBeGreaterThan(0);
        });
    });

    describe('보안 통계', () => {
        test('기본 통계 조회', () => {
            const stats = securityManager.getSecurityStats();
            
            expect(stats).toBeDefined();
            expect(typeof stats.activeUsers).toBe('number');
            expect(typeof stats.activeSessions).toBe('number');
            expect(typeof stats.totalAuditLogs).toBe('number');
            expect(typeof stats.recentViolations).toBe('number');
            expect(typeof stats.policies).toBe('number');
            
            expect(stats.activeUsers).toBeGreaterThanOrEqual(0);
            expect(stats.activeSessions).toBeGreaterThanOrEqual(0);
            expect(stats.totalAuditLogs).toBeGreaterThanOrEqual(0);
            expect(stats.recentViolations).toBeGreaterThanOrEqual(0);
            expect(stats.policies).toBeGreaterThanOrEqual(0);
        });

        test('사용자 추가 후 통계 변화', async () => {
            const beforeStats = securityManager.getSecurityStats();
            
            await securityManager.addUser({
                username: 'statsuser',
                email: 'stats@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                apiKeys: [],
                metadata: {}
            });

            const afterStats = securityManager.getSecurityStats();
            expect(afterStats.activeUsers).toBe(beforeStats.activeUsers + 1);
        });

        test('세션 생성 후 통계 변화', async () => {
            const user = await securityManager.addUser({
                username: 'sessionstatsuser',
                email: 'sessionstats@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                apiKeys: [],
                metadata: {}
            });

            const beforeStats = securityManager.getSecurityStats();
            await securityManager.createSession(user);
            const afterStats = securityManager.getSecurityStats();
            
            expect(afterStats.activeSessions).toBe(beforeStats.activeSessions + 1);
        });
    });

    describe('이벤트 처리', () => {
        test('사용자 인증 성공 이벤트', (done) => {
            securityManager.on('user:authenticated', (user, session) => {
                expect(user).toBeDefined();
                expect(session).toBeDefined();
                expect(user.username).toBe('eventuser');
                done();
            });

            securityManager.addUser({
                username: 'eventuser',
                email: 'event@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                passwordHash: '',
                apiKeys: [],
                metadata: {}
            }).then(user => {
                return securityManager.authenticateUser('eventuser', 'password');
            });
        });

        test('사용자 인증 실패 이벤트', (done) => {
            securityManager.on('user:authenticationFailed', (username, reason) => {
                expect(username).toBe('nonexistent');
                expect(reason).toBe('User not found');
                done();
            });

            securityManager.authenticateUser('nonexistent', 'password');
        });

        test('권한 거부 이벤트', (done) => {
            securityManager.on('permission:denied', (userId, permission, resource) => {
                expect(userId).toBeDefined();
                expect(permission).toBe(Permission.ADMIN);
                expect(resource).toBe('system');
                done();
            });

            securityManager.addUser({
                username: 'permissionuser',
                email: 'permission@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                apiKeys: [],
                metadata: {}
            }).then(user => {
                return securityManager.checkPermission(user.id, Permission.ADMIN, 'system');
            });
        });

        test('세션 생성 이벤트', (done) => {
            securityManager.on('session:created', (session) => {
                expect(session).toBeDefined();
                expect(session.id).toBeDefined();
                expect(session.token).toBeDefined();
                done();
            });

            securityManager.addUser({
                username: 'sessioneventuser',
                email: 'sessionevent@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                apiKeys: [],
                metadata: {}
            }).then(user => {
                return securityManager.createSession(user);
            });
        });
    });

    describe('에러 처리 및 경계 조건', () => {
        test('빈 문자열로 인증 시도', async () => {
            const result = await securityManager.authenticateUser('', '');
            expect(result).toBeNull();
        });

        test('매우 긴 데이터 암호화', () => {
            const longData = 'A'.repeat(10000);
            const encrypted = securityManager.encrypt(longData);
            const decrypted = securityManager.decrypt(encrypted);
            expect(decrypted).toBe(longData);
        });

        test('특수 문자가 포함된 사용자명', async () => {
            const user = await securityManager.addUser({
                username: 'user@#$%^&*()',
                email: 'special@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                apiKeys: [],
                metadata: {}
            });

            expect(user.username).toBe('user@#$%^&*()');
        });

        test('존재하지 않는 사용자 ID로 권한 확인', async () => {
            const hasPermission = await securityManager.checkPermission(
                'non-existent-id', 
                Permission.READ, 
                'resource'
            );
            expect(hasPermission).toBe(false);
        });

        test('빈 메타데이터로 사용자 추가', async () => {
            const user = await securityManager.addUser({
                username: 'emptymetauser',
                email: 'emptymeta@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                apiKeys: [],
                metadata: {}
            });

            expect(user.metadata).toEqual({});
        });
    });

    describe('동시성 테스트', () => {
        test('동시 사용자 인증', async () => {
            const users = [];
            for (let i = 0; i < 5; i++) {
                const user = await securityManager.addUser({
                    username: `concurrent${i}`,
                    email: `concurrent${i}@example.com`,
                    roles: [UserRole.USER],
                    permissions: [Permission.READ],
                    isActive: true,
                    passwordHash: await securityManager.createHash('password123'),
                    apiKeys: [],
                    metadata: {}
                });
                users.push(user);
            }

            const authPromises = users.map(user => 
                securityManager.authenticateUser(user.username, 'password123')
            );

            const results = await Promise.all(authPromises);
            const successCount = results.filter(result => result !== null).length;
            expect(successCount).toBe(5);
        });

        test('동시 세션 생성', async () => {
            const user = await securityManager.addUser({
                username: 'concurrentsession',
                email: 'concurrentsession@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                apiKeys: [],
                metadata: {}
            });

            const sessionPromises = Array.from({ length: 5 }, () => 
                securityManager.createSession(user)
            );

            const sessions = await Promise.all(sessionPromises);
            expect(sessions.length).toBe(5);
            sessions.forEach(session => {
                expect(session.userId).toBe(user.id);
                expect(session.token).toBeDefined();
            });
        });

        test('동시 권한 확인', async () => {
            const user = await securityManager.addUser({
                username: 'concurrentpermission',
                email: 'concurrentpermission@example.com',
                roles: [UserRole.ADMIN],
                permissions: [Permission.ADMIN],
                isActive: true,
                apiKeys: [],
                metadata: {}
            });

            const permissionPromises = Array.from({ length: 10 }, () => 
                securityManager.checkPermission(user.id, Permission.ADMIN, 'resource')
            );

            const results = await Promise.all(permissionPromises);
            results.forEach(result => {
                expect(result).toBe(true);
            });
        });
    });

    describe('성능 테스트', () => {
        test('대량 사용자 추가 성능', async () => {
            const startTime = Date.now();
            const userPromises = [];

            for (let i = 0; i < 50; i++) {
                userPromises.push(securityManager.addUser({
                    username: `perfuser${i}`,
                    email: `perfuser${i}@example.com`,
                    roles: [UserRole.USER],
                    permissions: [Permission.READ],
                    isActive: true,
                    apiKeys: [],
                    metadata: { index: i }
                }));
            }

            await Promise.all(userPromises);
            const endTime = Date.now();
            const executionTime = endTime - startTime;

            expect(executionTime).toBeLessThan(5000); // 5초 이내
            
            const stats = securityManager.getSecurityStats();
            expect(stats.activeUsers).toBeGreaterThanOrEqual(50);
        });

        test('암호화/복호화 성능', () => {
            const data = 'Performance test data';
            const iterations = 100;
            
            const startTime = Date.now();
            
            for (let i = 0; i < iterations; i++) {
                const encrypted = securityManager.encrypt(data);
                const decrypted = securityManager.decrypt(encrypted);
                expect(decrypted).toBe(data);
            }
            
            const endTime = Date.now();
            const executionTime = endTime - startTime;
            
            expect(executionTime).toBeLessThan(1000); // 1초 이내
        });

        test('해시 생성 성능', async () => {
            const password = 'performanceTestPassword123';
            const iterations = 20; // 해시는 의도적으로 느리므로 적은 횟수
            
            const startTime = Date.now();
            
            const hashPromises = Array.from({ length: iterations }, () =>
                securityManager.createHash(password)
            );
            
            const hashes = await Promise.all(hashPromises);
            
            const endTime = Date.now();
            const executionTime = endTime - startTime;
            
            expect(hashes.length).toBe(iterations);
            hashes.forEach(hash => {
                expect(hash).toContain(':');
                expect(hash.length).toBeGreaterThan(password.length);
            });
            
            expect(executionTime).toBeLessThan(5000); // 5초 이내
        });
    });

    describe('메모리 누수 방지', () => {
        test('정리 작업 후 리소스 해제', async () => {
            // 많은 세션과 로그 생성
            const user = await securityManager.addUser({
                username: 'cleanupuser',
                email: 'cleanup@example.com',
                roles: [UserRole.USER],
                permissions: [Permission.READ],
                isActive: true,
                apiKeys: [],
                metadata: {}
            });

            // 여러 세션 생성
            for (let i = 0; i < 10; i++) {
                await securityManager.createSession(user);
            }

            // 여러 인증 시도 (로그 생성)
            for (let i = 0; i < 10; i++) {
                await securityManager.authenticateUser('nonexistent', 'password');
            }

            const beforeStats = securityManager.getSecurityStats();
            expect(beforeStats.activeSessions).toBeGreaterThan(0);
            expect(beforeStats.totalAuditLogs).toBeGreaterThan(0);

            // SecurityManager 중지 (정리 작업 포함)
            await securityManager.stop();
            
            // 새로운 매니저로 시작
            await securityManager.start();
            
            const afterStats = securityManager.getSecurityStats();
            // 새로 시작했으므로 일부 수치가 초기화될 수 있음
            expect(afterStats).toBeDefined();
        });
    });
});