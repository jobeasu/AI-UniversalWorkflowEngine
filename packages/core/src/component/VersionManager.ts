/**
 * VersionManager.ts
 * 컴포넌트 버전 관리 시스템
 * 호환성 보장 및 버전 충돌 해결
 */

import { EventEmitter } from 'events';

export interface VersionInfo {
    major: number;
    minor: number;
    patch: number;
    prerelease?: string;
    build?: string;
    raw: string;
}

export interface ComponentVersion {
    id: string;
    type: string;
    version: VersionInfo;
    dependencies: Map<string, string>;
    compatibilities: string[];
    deprecated?: boolean;
    deprecatedSince?: string;
    replacedBy?: string;
    releaseDate?: Date;
    metadata?: any;
}

export interface VersionConstraint {
    operator: '>=' | '>' | '<=' | '<' | '=' | '~' | '^' | '*';
    version: VersionInfo;
    raw: string;
}

export interface VersionConflict {
    type: string;
    requested: string[];
    resolved?: string;
    reason: string;
    severity: 'error' | 'warning' | 'info';
}

export interface CompatibilityMatrix {
    [componentType: string]: {
        [version: string]: {
            compatible: string[];
            incompatible: string[];
            deprecated?: boolean;
            notes?: string;
        }
    };
}

export class VersionManager extends EventEmitter {
    private versions = new Map<string, ComponentVersion[]>();
    private compatibilityMatrix: CompatibilityMatrix = {};
    private versionCache = new Map<string, VersionInfo>();
    private resolutionCache = new Map<string, string>();

    constructor() {
        super();
    }

    /**
     * 컴포넌트 버전 등록
     */
    registerVersion(componentVersion: ComponentVersion): void {
        const { type } = componentVersion;
        
        if (!this.versions.has(type)) {
            this.versions.set(type, []);
        }

        const versions = this.versions.get(type)!;
        
        // 중복 체크
        const existing = versions.find(v => v.version.raw === componentVersion.version.raw);
        if (existing) {
            throw new Error(`버전이 이미 등록됨: ${type}@${componentVersion.version.raw}`);
        }

        // 버전 추가 및 정렬
        versions.push(componentVersion);
        versions.sort((a, b) => this.compareVersions(b.version, a.version)); // 내림차순

        // 호환성 매트릭스 업데이트
        this.updateCompatibilityMatrix(componentVersion);

        this.emit('versionRegistered', componentVersion);
    }

    /**
     * 최적 버전 해결
     */
    resolveVersion(type: string, constraint?: string): string | null {
        const cacheKey = `${type}:${constraint || 'latest'}`;
        
        // 캐시 확인
        if (this.resolutionCache.has(cacheKey)) {
            return this.resolutionCache.get(cacheKey)!;
        }

        const versions = this.versions.get(type);
        if (!versions || versions.length === 0) {
            return null;
        }

        let resolvedVersion: string | null = null;

        if (!constraint || constraint === 'latest') {
            // 최신 버전 (deprecated 제외)
            const nonDeprecated = versions.find(v => !v.deprecated);
            resolvedVersion = nonDeprecated ? nonDeprecated.version.raw : versions[0].version.raw;
        } else {
            // 제약조건에 맞는 최적 버전 찾기
            const constraints = this.parseConstraint(constraint);
            
            for (const version of versions) {
                if (this.satisfiesConstraints(version.version, constraints)) {
                    if (!version.deprecated) {
                        resolvedVersion = version.version.raw;
                        break;
                    }
                }
            }

            // deprecated 버전도 고려 (다른 선택이 없을 때)
            if (!resolvedVersion) {
                for (const version of versions) {
                    if (this.satisfiesConstraints(version.version, constraints)) {
                        resolvedVersion = version.version.raw;
                        this.emit('deprecatedVersionUsed', {
                            type,
                            version: resolvedVersion,
                            constraint
                        });
                        break;
                    }
                }
            }
        }

        // 캐시 저장
        if (resolvedVersion) {
            this.resolutionCache.set(cacheKey, resolvedVersion);
        }

        return resolvedVersion;
    }

    /**
     * 버전 호환성 체크
     */
    checkCompatibility(
        dependencies: Map<string, string>
    ): { 
        compatible: boolean; 
        conflicts: VersionConflict[];
        warnings: string[];
    } {
        const conflicts: VersionConflict[] = [];
        const warnings: string[] = [];
        
        // 각 의존성에 대해 호환성 검사
        for (const [type, constraint] of dependencies) {
            const resolvedVersion = this.resolveVersion(type, constraint);
            
            if (!resolvedVersion) {
                conflicts.push({
                    type,
                    requested: [constraint],
                    reason: `버전을 찾을 수 없음: ${type}@${constraint}`,
                    severity: 'error'
                });
                continue;
            }

            // 상호 호환성 검사
            const compatibilityIssues = this.checkCrossCompatibility(
                new Map([[type, resolvedVersion], ...dependencies])
            );

            conflicts.push(...compatibilityIssues);

            // deprecated 버전 경고
            const versionInfo = this.getVersionInfo(type, resolvedVersion);
            if (versionInfo?.deprecated) {
                warnings.push(
                    `Deprecated 버전 사용: ${type}@${resolvedVersion}` +
                    (versionInfo.replacedBy ? ` -> ${versionInfo.replacedBy} 사용 권장` : '')
                );
            }
        }

        return {
            compatible: conflicts.filter(c => c.severity === 'error').length === 0,
            conflicts,
            warnings
        };
    }

    /**
     * 상호 호환성 검사
     */
    private checkCrossCompatibility(versions: Map<string, string>): VersionConflict[] {
        const conflicts: VersionConflict[] = [];
        const versionArray = Array.from(versions.entries());

        for (let i = 0; i < versionArray.length; i++) {
            for (let j = i + 1; j < versionArray.length; j++) {
                const [type1, version1] = versionArray[i];
                const [type2, version2] = versionArray[j];

                if (!this.areVersionsCompatible(type1, version1, type2, version2)) {
                    conflicts.push({
                        type: 'compatibility',
                        requested: [`${type1}@${version1}`, `${type2}@${version2}`],
                        reason: `${type1}@${version1}과 ${type2}@${version2}는 호환되지 않음`,
                        severity: 'error'
                    });
                }
            }
        }

        return conflicts;
    }

    /**
     * 두 버전의 호환성 확인
     */
    private areVersionsCompatible(
        type1: string, version1: string, 
        type2: string, version2: string
    ): boolean {
        const matrix1 = this.compatibilityMatrix[type1]?.[version1];
        const matrix2 = this.compatibilityMatrix[type2]?.[version2];

        if (!matrix1 && !matrix2) {
            // 호환성 정보가 없으면 기본적으로 호환 가능으로 간주
            return true;
        }

        const key2 = `${type2}@${version2}`;
        const key1 = `${type1}@${version1}`;

        // type1에서 type2로의 호환성 체크
        if (matrix1) {
            if (matrix1.incompatible.includes(key2)) {
                return false;
            }
            if (matrix1.compatible.includes(key2)) {
                return true;
            }
        }

        // type2에서 type1으로의 호환성 체크
        if (matrix2) {
            if (matrix2.incompatible.includes(key1)) {
                return false;
            }
            if (matrix2.compatible.includes(key1)) {
                return true;
            }
        }

        // 명시적 정보가 없으면 SemVer 규칙 적용
        return this.checkSemVerCompatibility(type1, version1, type2, version2);
    }

    /**
     * SemVer 호환성 체크
     */
    private checkSemVerCompatibility(
        type1: string, version1: string,
        type2: string, version2: string
    ): boolean {
        const v1 = this.parseVersion(version1);
        const v2 = this.parseVersion(version2);

        // 같은 타입이 아니면 기본 호환
        if (type1 !== type2) {
            return true;
        }

        // Major 버전이 다르면 비호환
        if (v1.major !== v2.major) {
            return false;
        }

        // Major가 같으면 호환 가능
        return true;
    }

    /**
     * 버전 제약조건 파싱
     */
    private parseConstraint(constraint: string): VersionConstraint {
        const operators = ['^', '~', '>=', '<=', '>', '<', '='];
        let operator = '=' as VersionConstraint['operator'];
        let versionStr = constraint;

        for (const op of operators) {
            if (constraint.startsWith(op)) {
                operator = op as VersionConstraint['operator'];
                versionStr = constraint.substring(op.length).trim();
                break;
            }
        }

        if (versionStr === '*') {
            operator = '*';
        }

        return {
            operator,
            version: this.parseVersion(versionStr),
            raw: constraint
        };
    }

    /**
     * 버전 제약조건 만족 여부 체크
     */
    private satisfiesConstraints(version: VersionInfo, constraint: VersionConstraint): boolean {
        const { operator, version: constraintVersion } = constraint;

        switch (operator) {
            case '=':
                return this.compareVersions(version, constraintVersion) === 0;
            
            case '>':
                return this.compareVersions(version, constraintVersion) > 0;
            
            case '>=':
                return this.compareVersions(version, constraintVersion) >= 0;
            
            case '<':
                return this.compareVersions(version, constraintVersion) < 0;
            
            case '<=':
                return this.compareVersions(version, constraintVersion) <= 0;
            
            case '^':
                // Compatible within same major version
                return version.major === constraintVersion.major &&
                       this.compareVersions(version, constraintVersion) >= 0;
            
            case '~':
                // Compatible within same major.minor version
                return version.major === constraintVersion.major &&
                       version.minor === constraintVersion.minor &&
                       this.compareVersions(version, constraintVersion) >= 0;
            
            case '*':
                return true;
            
            default:
                return false;
        }
    }

    /**
     * 버전 비교 (-1, 0, 1)
     */
    private compareVersions(v1: VersionInfo, v2: VersionInfo): number {
        // Major 버전 비교
        if (v1.major !== v2.major) {
            return v1.major - v2.major;
        }

        // Minor 버전 비교
        if (v1.minor !== v2.minor) {
            return v1.minor - v2.minor;
        }

        // Patch 버전 비교
        if (v1.patch !== v2.patch) {
            return v1.patch - v2.patch;
        }

        // Prerelease 비교
        if (v1.prerelease && v2.prerelease) {
            return v1.prerelease.localeCompare(v2.prerelease);
        } else if (v1.prerelease) {
            return -1; // prerelease가 있으면 낮은 버전
        } else if (v2.prerelease) {
            return 1;
        }

        return 0;
    }

    /**
     * 버전 문자열 파싱
     */
    parseVersion(versionStr: string): VersionInfo {
        if (this.versionCache.has(versionStr)) {
            return this.versionCache.get(versionStr)!;
        }

        const regex = /^(\d+)\.(\d+)\.(\d+)(?:-([a-zA-Z0-9.-]+))?(?:\+([a-zA-Z0-9.-]+))?$/;
        const match = versionStr.match(regex);

        if (!match) {
            throw new Error(`Invalid version format: ${versionStr}`);
        }

        const version: VersionInfo = {
            major: parseInt(match[1], 10),
            minor: parseInt(match[2], 10),
            patch: parseInt(match[3], 10),
            prerelease: match[4],
            build: match[5],
            raw: versionStr
        };

        this.versionCache.set(versionStr, version);
        return version;
    }

    /**
     * 버전 정보 조회
     */
    getVersionInfo(type: string, version: string): ComponentVersion | null {
        const versions = this.versions.get(type);
        if (!versions) return null;

        return versions.find(v => v.version.raw === version) || null;
    }

    /**
     * 사용 가능한 버전 목록 조회
     */
    getAvailableVersions(type: string): string[] {
        const versions = this.versions.get(type);
        if (!versions) return [];

        return versions.map(v => v.version.raw);
    }

    /**
     * 호환성 매트릭스 업데이트
     */
    private updateCompatibilityMatrix(componentVersion: ComponentVersion): void {
        const { type, version, compatibilities } = componentVersion;
        
        if (!this.compatibilityMatrix[type]) {
            this.compatibilityMatrix[type] = {};
        }

        this.compatibilityMatrix[type][version.raw] = {
            compatible: [...compatibilities],
            incompatible: [],
            deprecated: componentVersion.deprecated,
            notes: componentVersion.metadata?.notes
        };
    }

    /**
     * 호환성 매트릭스 수동 설정
     */
    setCompatibility(
        type: string,
        version: string,
        compatibleWith: string[],
        incompatibleWith: string[] = []
    ): void {
        if (!this.compatibilityMatrix[type]) {
            this.compatibilityMatrix[type] = {};
        }

        if (!this.compatibilityMatrix[type][version]) {
            this.compatibilityMatrix[type][version] = {
                compatible: [],
                incompatible: []
            };
        }

        const matrix = this.compatibilityMatrix[type][version];
        matrix.compatible.push(...compatibleWith);
        matrix.incompatible.push(...incompatibleWith);

        // 중복 제거
        matrix.compatible = [...new Set(matrix.compatible)];
        matrix.incompatible = [...new Set(matrix.incompatible)];
    }

    /**
     * 버전 폐기 설정
     */
    deprecateVersion(
        type: string,
        version: string,
        reason?: string,
        replacedBy?: string
    ): boolean {
        const versionInfo = this.getVersionInfo(type, version);
        if (!versionInfo) return false;

        versionInfo.deprecated = true;
        versionInfo.deprecatedSince = new Date().toISOString();
        if (replacedBy) {
            versionInfo.replacedBy = replacedBy;
        }

        if (!versionInfo.metadata) {
            versionInfo.metadata = {};
        }
        versionInfo.metadata.deprecationReason = reason;

        this.emit('versionDeprecated', {
            type,
            version,
            reason,
            replacedBy
        });

        return true;
    }

    /**
     * 최적 업그레이드 경로 계산
     */
    calculateUpgradePath(
        currentVersions: Map<string, string>,
        targetConstraints?: Map<string, string>
    ): {
        upgrades: Array<{ type: string; from: string; to: string; reason: string }>;
        conflicts: VersionConflict[];
        cost: number;
    } {
        const upgrades: Array<{ type: string; from: string; to: string; reason: string }> = [];
        const conflicts: VersionConflict[] = [];
        let cost = 0;

        for (const [type, currentVersion] of currentVersions) {
            const constraint = targetConstraints?.get(type);
            const targetVersion = this.resolveVersion(type, constraint);

            if (!targetVersion) continue;

            if (currentVersion !== targetVersion) {
                const currentInfo = this.parseVersion(currentVersion);
                const targetInfo = this.parseVersion(targetVersion);
                
                let reason = '';
                let upgradeCost = 0;

                // Major 버전 업그레이드
                if (targetInfo.major > currentInfo.major) {
                    reason = `Major 버전 업그레이드 (Breaking Changes 가능성)`;
                    upgradeCost = 10;
                }
                // Minor 버전 업그레이드
                else if (targetInfo.minor > currentInfo.minor) {
                    reason = `Minor 버전 업그레이드 (새 기능)`;
                    upgradeCost = 5;
                }
                // Patch 버전 업그레이드
                else if (targetInfo.patch > currentInfo.patch) {
                    reason = `Patch 버전 업그레이드 (버그 수정)`;
                    upgradeCost = 1;
                }

                upgrades.push({
                    type,
                    from: currentVersion,
                    to: targetVersion,
                    reason
                });

                cost += upgradeCost;
            }
        }

        return { upgrades, conflicts, cost };
    }

    /**
     * 캐시 클리어
     */
    clearCache(): void {
        this.versionCache.clear();
        this.resolutionCache.clear();
    }

    /**
     * 버전 통계
     */
    getVersionStats(): {
        totalTypes: number;
        totalVersions: number;
        deprecatedCount: number;
        compatibilityEntries: number;
    } {
        let totalVersions = 0;
        let deprecatedCount = 0;

        for (const versions of this.versions.values()) {
            totalVersions += versions.length;
            deprecatedCount += versions.filter(v => v.deprecated).length;
        }

        const compatibilityEntries = Object.keys(this.compatibilityMatrix)
            .reduce((sum, type) => sum + Object.keys(this.compatibilityMatrix[type]).length, 0);

        return {
            totalTypes: this.versions.size,
            totalVersions,
            deprecatedCount,
            compatibilityEntries
        };
    }
}