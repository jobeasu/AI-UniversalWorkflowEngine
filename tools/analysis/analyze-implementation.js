const fs = require('fs');
const path = require('path');

console.log('📊 Universal Workflow Engine - 설계/구현 일치성 분석 시작...\n');

const basePath = process.cwd();

// 실제 구현된 파일들 검색
function findFiles(pattern) {
    const files = [];
    const searchDir = path.join(basePath, 'packages/core/src');
    
    function searchRecursive(dir) {
        if (!fs.existsSync(dir)) return;
        
        const items = fs.readdirSync(dir);
        for (const item of items) {
            const fullPath = path.join(dir, item);
            const stat = fs.statSync(fullPath);
            
            if (stat.isDirectory()) {
                searchRecursive(fullPath);
            } else if (item.endsWith('.ts')) {
                const relativePath = path.relative(searchDir, fullPath).replace(/\\/g, '/');
                files.push(relativePath);
            }
        }
    }
    
    searchRecursive(searchDir);
    return files;
}

// 분석 함수
function analyzePhase(phaseName, expectedComponents, actualFiles) {
    console.log(`\n🔍 ${phaseName} 분석:`);
    
    const found = [];
    const missing = [];
    
    for (const component of expectedComponents) {
        const matches = actualFiles.filter(file => 
            file.toLowerCase().includes(component.toLowerCase()) ||
            path.basename(file, '.ts').toLowerCase().includes(component.toLowerCase())
        );
        
        if (matches.length > 0) {
            found.push({ component, files: matches });
        } else {
            missing.push(component);
        }
    }
    
    const coverage = Math.round((found.length / expectedComponents.length) * 100);
    
    console.log(`   📈 커버리지: ${coverage}% (${found.length}/${expectedComponents.length})`);
    
    if (coverage >= 90) {
        console.log('   🟢 상태: 우수');
    } else if (coverage >= 70) {
        console.log('   🟡 상태: 양호');
    } else {
        console.log('   🔴 상태: 개선 필요');
    }
    
    console.log(`   ✅ 구현완료: ${found.map(f => f.component).join(', ')}`);
    
    if (missing.length > 0) {
        console.log(`   ❌ 누락: ${missing.join(', ')}`);
    }
    
    return { coverage, found: found.length, total: expectedComponents.length };
}

// 모든 파일 검색
const allFiles = findFiles();
console.log(`📁 전체 구현 파일 수: ${allFiles.length}개\n`);

const results = [];

// Phase 1: Core Foundation
results.push(analyzePhase(
    'Phase 1: Core Foundation',
    ['WorkflowEngine', 'ProcessEngine', 'TaskScheduler', 'EventBus', 'ComponentManager', 
     'StateManager', 'EventManager', 'ValidationEngine', 'SecurityManager', 'ResourceManager',
     'SessionManager', 'Logger', 'IdGenerator', 'ConfigurationManager', 'ServiceRegistry', 'PlatformAbstraction'],
    allFiles
));

// Phase 2: Platform Infrastructure  
results.push(analyzePhase(
    'Phase 2: Platform Infrastructure',
    ['PlatformAdapter', 'EnvironmentDetector', 'InfrastructureFactory', 'WorkerPool', 
     'MessageQueue', 'DataStore', 'CacheManager', 'MonitoringSystem', 'SecurityContext', 'ResourceLimiter'],
    allFiles
));

// Phase 3: Component System Enhancement
results.push(analyzePhase(
    'Phase 3: Component System Enhancement',
    ['ComponentRegistry', 'ComponentLoader', 'ComponentValidator', 'ComponentCache', 'ComponentSecurity',
     'DependencyResolver', 'VersionManager', 'ComponentMetadata', 'ComponentLifecycle', 'ComponentInterface',
     'ComponentFactory', 'AIRecommender', 'ComponentSearch', 'ComponentAnalytics', 'ComponentOptimizer',
     'ComponentMigration', 'ComponentBackup', 'ComponentGovernance', 'ComponentMonitor', 'ComponentTesting'],
    allFiles
));

// Phase 4: Advanced Orchestration
results.push(analyzePhase(
    'Phase 4: Advanced Orchestration', 
    ['DebugEngine', 'BreakpointManager', 'VariableInspector', 'HotSwapper', 'DistributedCoordinator',
     'LoadBalancer', 'FailoverManager', 'PerformanceAnalyzer', 'CacheOptimizer', 'ParallelExecutor',
     'CircuitBreaker', 'Bulkhead', 'Coordination', 'QueueManager', 'MonitorService'],
    allFiles
));

// Phase 5: Production & Performance
results.push(analyzePhase(
    'Phase 5: Production & Performance',
    ['MetricsCollector', 'PerformanceMonitor', 'AlertManager', 'DashboardService', 'ReportGenerator',
     'DeploymentManager', 'EnvironmentConfig', 'ScalingManager', 'BackupService', 'ProductionSecurityManager',
     'ProductionLogging', 'Profiling', 'Testing', 'Documentation', 'Integration'],
    allFiles
));

// 전체 요약
console.log('\n' + '='.repeat(80));
console.log('📊 전체 요약');
console.log('='.repeat(80));

const totalCoverage = Math.round(results.reduce((sum, r) => sum + r.coverage, 0) / results.length);
const totalFound = results.reduce((sum, r) => sum + r.found, 0);
const totalExpected = results.reduce((sum, r) => sum + r.total, 0);

console.log(`🎯 전체 완성도: ${totalCoverage}%`);
console.log(`📦 총 설계 컴포넌트: ${totalExpected}개`);
console.log(`✅ 구현 완료: ${totalFound}개`);
console.log(`⏳ 미구현: ${totalExpected - totalFound}개`);
console.log(`📁 실제 구현 파일: ${allFiles.length}개`);

if (totalCoverage >= 90) {
    console.log('\n🎉 축하합니다! 설계 대비 구현 완성도가 매우 높습니다.');
    console.log('🚀 프로덕션 배포 준비가 거의 완료되었습니다.');
} else if (totalCoverage >= 70) {
    console.log('\n👍 좋습니다! 핵심 기능이 대부분 구현되었습니다.');
    console.log('🔧 남은 컴포넌트들을 마저 구현하면 완성됩니다.');
} else {
    console.log('\n⚠️  더 많은 구현이 필요합니다.');
    console.log('🎯 핵심 컴포넌트부터 우선순위를 정해 구현하세요.');
}

console.log('\n='.repeat(80));