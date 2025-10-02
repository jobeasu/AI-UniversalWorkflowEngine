/**
 * SecurityScanner.ts
 * 컴포넌트 보안 검사 시스템
 * 안전한 컴포넌트 실행을 보장
 */

import { EventEmitter } from 'events';

export interface SecurityPolicy {
    id: string;
    name: string;
    description: string;
    level: 'critical' | 'high' | 'medium' | 'low';
    rules: SecurityRule[];
    enabled: boolean;
}

export interface SecurityRule {
    id: string;
    type: 'code' | 'permission' | 'resource' | 'network' | 'data';
    pattern: string | RegExp;
    action: 'block' | 'warn' | 'log' | 'quarantine';
    message: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    metadata?: any;
}

export interface SecurityContext {
    componentId: string;
    componentType: string;
    version?: string;
    source: 'local' | 'remote' | 'unknown';
    permissions: Set<string>;
    environment: 'development' | 'staging' | 'production';
    userId?: string;
    sessionId?: string;
}

export interface ScanResult {
    componentId: string;
    safe: boolean;
    score: number; // 0-100
    issues: SecurityIssue[];
    warnings: SecurityWarning[];
    recommendations: string[];
    scanTime: number;
    timestamp: Date;
}

export interface SecurityIssue {
    id: string;
    type: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    title: string;
    description: string;
    location?: string;
    evidence?: any;
    remediation?: string;
    cveId?: string;
}

export interface SecurityWarning {
    type: string;
    message: string;
    suggestion?: string;
}

export interface ThreatIntelligence {
    signatures: Map<string, ThreatSignature>;
    vulnerabilities: Map<string, VulnerabilityInfo>;
    blacklist: Set<string>;
    whitelist: Set<string>;
    lastUpdate: Date;
}

export interface ThreatSignature {
    id: string;
    pattern: string | RegExp;
    type: 'malware' | 'backdoor' | 'injection' | 'xss' | 'csrf';
    severity: 'critical' | 'high' | 'medium' | 'low';
    description: string;
}

export interface VulnerabilityInfo {
    cveId: string;
    description: string;
    severity: number; // CVSS score
    affectedVersions: string[];
    fixedInVersions: string[];
    publishedDate: Date;
}

export class SecurityScanner extends EventEmitter {
    private policies = new Map<string, SecurityPolicy>();
    private threatIntel: ThreatIntelligence;
    private scanCache = new Map<string, ScanResult>();
    private quarantineList = new Set<string>();
    
    // 기본 보안 정책
    private readonly defaultPolicies: SecurityPolicy[] = [
        {
            id: 'code-injection',
            name: 'Code Injection Prevention',
            description: 'Prevents code injection attacks',
            level: 'critical',
            enabled: true,
            rules: [
                {
                    id: 'eval-usage',
                    type: 'code',
                    pattern: /eval\s*\(/gi,
                    action: 'block',
                    message: 'eval() 사용이 감지됨',
                    severity: 'critical'
                },
                {
                    id: 'function-constructor',
                    type: 'code',
                    pattern: /new\s+Function\s*\(/gi,
                    action: 'block',
                    message: 'Function 생성자 사용이 감지됨',
                    severity: 'high'
                }
            ]
        },
        {
            id: 'network-security',
            name: 'Network Security',
            description: 'Controls network access',
            level: 'high',
            enabled: true,
            rules: [
                {
                    id: 'http-request',
                    type: 'network',
                    pattern: /fetch\s*\(|XMLHttpRequest|axios\./gi,
                    action: 'warn',
                    message: 'Network 요청 감지됨',
                    severity: 'medium'
                },
                {
                    id: 'websocket',
                    type: 'network',
                    pattern: /WebSocket|socket\.io/gi,
                    action: 'warn',
                    message: 'WebSocket 연결 감지됨',
                    severity: 'medium'
                }
            ]
        }
    ];

    constructor() {
        super();
        this.initializeThreatIntelligence();
        this.loadDefaultPolicies();
    }

    /**
     * 위협 인텔리전스 초기화
     */
    private initializeThreatIntelligence(): void {
        this.threatIntel = {
            signatures: new Map(),
            vulnerabilities: new Map(),
            blacklist: new Set([
                'eval',
                'innerHTML',
                'document.write',
                'execScript'
            ]),
            whitelist: new Set([
                'console.log',
                'JSON.parse',
                'JSON.stringify'
            ]),
            lastUpdate: new Date()
        };

        // 기본 위협 시그니처 추가
        this.addThreatSignatures();
    }

    /**
     * 기본 위협 시그니처 추가
     */
    private addThreatSignatures(): void {
        const signatures: ThreatSignature[] = [
            {
                id: 'xss-script',
                pattern: /<script[^>]*>.*?<\/script>/gi,
                type: 'xss',
                severity: 'high',
                description: 'Script tag detected'
            },
            {
                id: 'sql-injection',
                pattern: /('|(\\')|(;)|(\\;)|(--)|(\s+(SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER)\s+))/gi,
                type: 'injection',
                severity: 'high',
                description: 'SQL injection pattern detected'
            },
            {
                id: 'command-injection',
                pattern: /(;|\||&|`|\$\(|\${)/g,
                type: 'injection',
                severity: 'critical',
                description: 'Command injection pattern detected'
            }
        ];

        for (const sig of signatures) {
            this.threatIntel.signatures.set(sig.id, sig);
        }
    }

    /**
     * 기본 정책 로드
     */
    private loadDefaultPolicies(): void {
        for (const policy of this.defaultPolicies) {
            this.policies.set(policy.id, policy);
        }
    }

    /**
     * 컴포넌트 보안 스캔
     */
    async scanComponent(
        componentCode: string,
        context: SecurityContext
    ): Promise<ScanResult> {
        const startTime = Date.now();
        const cacheKey = this.getCacheKey(componentCode, context);

        // 캐시 확인
        if (this.scanCache.has(cacheKey)) {
            const cached = this.scanCache.get(cacheKey)!;
            this.emit('scanCacheHit', { componentId: context.componentId, cached });
            return cached;
        }

        // 검역소 확인
        if (this.quarantineList.has(context.componentId)) {
            return this.createQuarantineResult(context.componentId, startTime);
        }

        this.emit('scanStart', { context });

        try {
            const issues: SecurityIssue[] = [];
            const warnings: SecurityWarning[] = [];
            const recommendations: string[] = [];

            // 정적 분석
            await this.performStaticAnalysis(componentCode, context, issues, warnings);

            // 위협 시그니처 매칭
            await this.performThreatAnalysis(componentCode, context, issues);

            // 권한 검사
            await this.performPermissionAnalysis(context, issues, warnings);

            // 의존성 취약점 검사
            await this.performVulnerabilityAnalysis(context, issues, warnings);

            // 권장사항 생성
            this.generateRecommendations(issues, warnings, recommendations);

            // 보안 점수 계산
            const score = this.calculateSecurityScore(issues, warnings);
            const safe = score >= 70 && !issues.some(i => i.severity === 'critical');

            const result: ScanResult = {
                componentId: context.componentId,
                safe,
                score,
                issues,
                warnings,
                recommendations,
                scanTime: Date.now() - startTime,
                timestamp: new Date()
            };

            // 결과 캐싱
            this.scanCache.set(cacheKey, result);

            // 검역 처리
            if (!safe && this.shouldQuarantine(issues)) {
                this.quarantineList.add(context.componentId);
                this.emit('componentQuarantined', { componentId: context.componentId, issues });
            }

            this.emit('scanComplete', { result });
            return result;

        } catch (error) {
            this.emit('scanError', { context, error });
            throw error;
        }
    }

    /**
     * 정적 분석 수행
     */
    private async performStaticAnalysis(
        code: string,
        context: SecurityContext,
        issues: SecurityIssue[],
        warnings: SecurityWarning[]
    ): Promise<void> {
        
        // 활성화된 정책에 대해 룰 검사
        for (const policy of this.policies.values()) {
            if (!policy.enabled) continue;

            for (const rule of policy.rules) {
                if (rule.type !== 'code') continue;

                const matches = this.findMatches(code, rule.pattern);
                for (const match of matches) {
                    if (rule.action === 'block') {
                        issues.push({
                            id: `${policy.id}-${rule.id}`,
                            type: rule.type,
                            severity: rule.severity,
                            title: rule.message,
                            description: `Policy: ${policy.name} - ${policy.description}`,
                            location: match.location,
                            evidence: match.text,
                            remediation: this.getRemediation(rule.id)
                        });
                    } else if (rule.action === 'warn') {
                        warnings.push({
                            type: rule.type,
                            message: rule.message,
                            suggestion: this.getSuggestion(rule.id)
                        });
                    }
                }
            }
        }

        // 추가 정적 분석
        await this.analyzeCodeStructure(code, context, issues, warnings);
    }

    /**
     * 코드 구조 분석
     */
    private async analyzeCodeStructure(
        code: string,
        context: SecurityContext,
        issues: SecurityIssue[],
        warnings: SecurityWarning[]
    ): Promise<void> {
        
        // 의심스러운 패턴 검사
        const suspiciousPatterns = [
            {
                pattern: /document\.cookie/gi,
                message: '쿠키 접근 감지됨',
                severity: 'medium' as const
            },
            {
                pattern: /localStorage|sessionStorage/gi,
                message: '로컬 스토리지 접근 감지됨',
                severity: 'low' as const
            },
            {
                pattern: /window\.location/gi,
                message: '페이지 리디렉션 감지됨',
                severity: 'medium' as const
            },
            {
                pattern: /btoa|atob/gi,
                message: 'Base64 인코딩/디코딩 감지됨',
                severity: 'low' as const
            }
        ];

        for (const pattern of suspiciousPatterns) {
            const matches = this.findMatches(code, pattern.pattern);
            if (matches.length > 0) {
                warnings.push({
                    type: 'suspicious-pattern',
                    message: pattern.message,
                    suggestion: '코드 검토가 권장됩니다'
                });
            }
        }

        // 복잡도 분석
        const complexity = this.calculateComplexity(code);
        if (complexity > 50) {
            warnings.push({
                type: 'complexity',
                message: `높은 코드 복잡도 감지됨: ${complexity}`,
                suggestion: '코드 리팩토링을 고려하세요'
            });
        }
    }

    /**
     * 위협 분석 수행
     */
    private async performThreatAnalysis(
        code: string,
        context: SecurityContext,
        issues: SecurityIssue[]
    ): Promise<void> {
        
        for (const [sigId, signature] of this.threatIntel.signatures) {
            const matches = this.findMatches(code, signature.pattern);
            
            if (matches.length > 0) {
                issues.push({
                    id: `threat-${sigId}`,
                    type: signature.type,
                    severity: signature.severity,
                    title: `위협 탐지: ${signature.type}`,
                    description: signature.description,
                    evidence: matches.map(m => m.text).join(', '),
                    remediation: `${signature.type} 패턴을 제거하거나 안전한 대안을 사용하세요`
                });
            }
        }

        // 블랙리스트 검사
        for (const blacklisted of this.threatIntel.blacklist) {
            if (code.includes(blacklisted)) {
                issues.push({
                    id: `blacklist-${blacklisted}`,
                    type: 'blacklist',
                    severity: 'high',
                    title: '블랙리스트 항목 감지',
                    description: `금지된 항목 사용: ${blacklisted}`,
                    evidence: blacklisted,
                    remediation: '안전한 대안을 사용하세요'
                });
            }
        }
    }

    /**
     * 권한 분석 수행
     */
    private async performPermissionAnalysis(
        context: SecurityContext,
        issues: SecurityIssue[],
        warnings: SecurityWarning[]
    ): Promise<void> {
        
        const requiredPermissions = this.extractRequiredPermissions(context);
        const grantedPermissions = context.permissions;

        for (const permission of requiredPermissions) {
            if (!grantedPermissions.has(permission)) {
                issues.push({
                    id: `permission-${permission}`,
                    type: 'permission',
                    severity: 'medium',
                    title: '권한 부족',
                    description: `필요한 권한이 부여되지 않음: ${permission}`,
                    remediation: `${permission} 권한을 부여하세요`
                });
            }
        }

        // 과도한 권한 검사
        const unnecessaryPermissions = this.findUnnecessaryPermissions(context, requiredPermissions);
        if (unnecessaryPermissions.length > 0) {
            warnings.push({
                type: 'excessive-permissions',
                message: `불필요한 권한: ${unnecessaryPermissions.join(', ')}`,
                suggestion: '최소 권한 원칙에 따라 권한을 조정하세요'
            });
        }
    }

    /**
     * 취약점 분석 수행
     */
    private async performVulnerabilityAnalysis(
        context: SecurityContext,
        issues: SecurityIssue[],
        warnings: SecurityWarning[]
    ): Promise<void> {
        
        // 알려진 취약점 검사
        for (const [cveId, vuln] of this.threatIntel.vulnerabilities) {
            if (context.version && vuln.affectedVersions.includes(context.version)) {
                const severity = vuln.severity >= 9.0 ? 'critical' : 
                               vuln.severity >= 7.0 ? 'high' :
                               vuln.severity >= 4.0 ? 'medium' : 'low';

                issues.push({
                    id: `vuln-${cveId}`,
                    type: 'vulnerability',
                    severity,
                    title: `알려진 취약점: ${cveId}`,
                    description: vuln.description,
                    cveId,
                    remediation: vuln.fixedInVersions.length > 0 
                        ? `다음 버전으로 업그레이드하세요: ${vuln.fixedInVersions.join(', ')}`
                        : '공급업체의 보안 업데이트를 확인하세요'
                });
            }
        }
    }

    /**
     * 패턴 매칭
     */
    private findMatches(
        text: string, 
        pattern: string | RegExp
    ): Array<{ text: string; location: string }> {
        const matches: Array<{ text: string; location: string }> = [];
        const regex = pattern instanceof RegExp ? pattern : new RegExp(pattern, 'gi');
        
        let match;
        while ((match = regex.exec(text)) !== null) {
            const lineNumber = text.substring(0, match.index).split('\n').length;
            matches.push({
                text: match[0],
                location: `Line ${lineNumber}`
            });
        }
        
        return matches;
    }

    /**
     * 코드 복잡도 계산 (간단한 사이클로매틱 복잡도)
     */
    private calculateComplexity(code: string): number {
        // 제어 구조 카운트
        const patterns = [
            /\bif\s*\(/gi,
            /\bfor\s*\(/gi,
            /\bwhile\s*\(/gi,
            /\bswitch\s*\(/gi,
            /\bcatch\s*\(/gi,
            /\?[^:]*:/g  // 삼항 연산자
        ];

        let complexity = 1; // 기본 복잡도
        
        for (const pattern of patterns) {
            const matches = code.match(pattern);
            if (matches) {
                complexity += matches.length;
            }
        }

        return complexity;
    }

    /**
     * 보안 점수 계산
     */
    private calculateSecurityScore(
        issues: SecurityIssue[], 
        warnings: SecurityWarning[]
    ): number {
        let score = 100;

        for (const issue of issues) {
            switch (issue.severity) {
                case 'critical':
                    score -= 25;
                    break;
                case 'high':
                    score -= 15;
                    break;
                case 'medium':
                    score -= 10;
                    break;
                case 'low':
                    score -= 5;
                    break;
            }
        }

        // 경고는 더 작은 영향
        score -= warnings.length * 2;

        return Math.max(0, Math.min(100, score));
    }

    /**
     * 검역 여부 판단
     */
    private shouldQuarantine(issues: SecurityIssue[]): boolean {
        return issues.some(issue => 
            issue.severity === 'critical' || 
            (issue.severity === 'high' && issues.filter(i => i.severity === 'high').length >= 3)
        );
    }

    /**
     * 필요한 권한 추출
     */
    private extractRequiredPermissions(context: SecurityContext): Set<string> {
        const permissions = new Set<string>();
        
        // 컴포넌트 타입별 기본 권한
        switch (context.componentType) {
            case 'HttpClient':
                permissions.add('network.http');
                break;
            case 'DatabaseClient':
                permissions.add('database.read');
                permissions.add('database.write');
                break;
            case 'FileSystem':
                permissions.add('filesystem.read');
                permissions.add('filesystem.write');
                break;
        }

        return permissions;
    }

    /**
     * 불필요한 권한 찾기
     */
    private findUnnecessaryPermissions(
        context: SecurityContext, 
        required: Set<string>
    ): string[] {
        const unnecessary: string[] = [];
        
        for (const granted of context.permissions) {
            if (!required.has(granted)) {
                unnecessary.push(granted);
            }
        }

        return unnecessary;
    }

    /**
     * 권장사항 생성
     */
    private generateRecommendations(
        issues: SecurityIssue[],
        warnings: SecurityWarning[],
        recommendations: string[]
    ): void {
        
        if (issues.length === 0 && warnings.length === 0) {
            recommendations.push('보안 검사를 통과했습니다.');
            return;
        }

        // 심각도별 권장사항
        const criticalIssues = issues.filter(i => i.severity === 'critical');
        const highIssues = issues.filter(i => i.severity === 'high');

        if (criticalIssues.length > 0) {
            recommendations.push('치명적 보안 이슈를 즉시 수정하세요.');
        }

        if (highIssues.length > 0) {
            recommendations.push('높은 우선순위 보안 이슈를 수정하세요.');
        }

        if (warnings.length > 5) {
            recommendations.push('코드 품질 향상을 위해 경고사항들을 검토하세요.');
        }

        // 일반적인 권장사항
        recommendations.push('정기적인 보안 스캔을 실시하세요.');
        recommendations.push('최신 보안 패치를 적용하세요.');
    }

    /**
     * 수정 방법 제공
     */
    private getRemediation(ruleId: string): string {
        const remediations: Record<string, string> = {
            'eval-usage': 'eval() 대신 JSON.parse() 또는 다른 안전한 파싱 방법을 사용하세요',
            'function-constructor': 'Function 생성자 대신 일반적인 함수 선언을 사용하세요',
            'http-request': '요청 데이터를 검증하고 HTTPS를 사용하세요',
            'websocket': 'WebSocket 연결 시 적절한 인증과 검증을 구현하세요'
        };

        return remediations[ruleId] || '안전한 코딩 관행을 따르세요';
    }

    /**
     * 제안사항 제공
     */
    private getSuggestion(ruleId: string): string {
        const suggestions: Record<string, string> = {
            'http-request': '요청 헤더와 데이터를 검증하는 것을 고려하세요',
            'websocket': '연결 인증 및 메시지 검증을 구현하세요'
        };

        return suggestions[ruleId] || '보안 모범 사례를 확인하세요';
    }

    /**
     * 검역 결과 생성
     */
    private createQuarantineResult(componentId: string, startTime: number): ScanResult {
        return {
            componentId,
            safe: false,
            score: 0,
            issues: [{
                id: 'quarantine',
                type: 'quarantine',
                severity: 'critical',
                title: '검역 상태',
                description: '이 컴포넌트는 보안 위험으로 인해 검역되었습니다',
                remediation: '보안 이슈를 수정한 후 검역을 해제하세요'
            }],
            warnings: [],
            recommendations: ['검역 해제를 위해 보안 팀에 문의하세요'],
            scanTime: Date.now() - startTime,
            timestamp: new Date()
        };
    }

    /**
     * 캐시 키 생성
     */
    private getCacheKey(code: string, context: SecurityContext): string {
        const hash = this.simpleHash(code + JSON.stringify(context));
        return `${context.componentId}:${hash}`;
    }

    /**
     * 간단한 해시 함수
     */
    private simpleHash(str: string): string {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // 32bit 정수로 변환
        }
        return Math.abs(hash).toString(36);
    }

    /**
     * 보안 정책 추가
     */
    addPolicy(policy: SecurityPolicy): void {
        this.policies.set(policy.id, policy);
        this.emit('policyAdded', policy);
    }

    /**
     * 검역 해제
     */
    releaseFromQuarantine(componentId: string): boolean {
        const released = this.quarantineList.delete(componentId);
        if (released) {
            this.emit('quarantineReleased', { componentId });
        }
        return released;
    }

    /**
     * 스캔 캐시 클리어
     */
    clearCache(): void {
        this.scanCache.clear();
    }

    /**
     * 보안 통계
     */
    getSecurityStats(): {
        totalScans: number;
        quarantinedComponents: number;
        activePolicies: number;
        threatSignatures: number;
    } {
        return {
            totalScans: this.scanCache.size,
            quarantinedComponents: this.quarantineList.size,
            activePolicies: Array.from(this.policies.values()).filter(p => p.enabled).length,
            threatSignatures: this.threatIntel.signatures.size
        };
    }
}