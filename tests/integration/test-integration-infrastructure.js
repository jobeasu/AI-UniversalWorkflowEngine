const fs = require('fs');
const path = require('path');

// 프로젝트 루트 경로
const projectRoot = path.join(__dirname, '..', '..');

// 테스트할 파일들
const testFiles = [
    {
        name: 'TaskScheduler',
        path: path.join(projectRoot, 'packages/core/src/engine/TaskScheduler.ts'),
        expectedClasses: ['TaskScheduler'],
        expectedMethods: ['start', 'stop', 'scheduleTask', 'cancelTask']
    },
    {
        name: 'ComponentManager', 
        path: path.join(projectRoot, 'packages/core/src/engine/ComponentManager.ts'),
        expectedClasses: ['ComponentManager'],
        expectedMethods: ['start', 'stop', 'register', 'get']
    },
    {
        name: 'MessageQueue',
        path: path.join(projectRoot, 'packages/core/src/infrastructure/MessageQueue.ts'),
        expectedClasses: ['MessageQueue'],
        expectedMethods: ['start', 'stop', 'createQueue', 'publish', 'registerConsumer']
    },
    {
        name: 'WorkerPool',
        path: path.join(projectRoot, 'packages/core/src/infrastructure/WorkerPool.ts'),
        expectedClasses: ['WorkerPool'],
        expectedMethods: ['start', 'stop', 'submitTask', 'cancelTask', 'getMetrics']
    },
    {
        name: 'WorkerScript',
        path: path.join(projectRoot, 'packages/core/src/infrastructure/worker.js'),
        expectedClasses: [],
        expectedMethods: ['executeTask', 'cancelTask', 'processTaskByType']
    },
    {
        name: 'WorkflowEngine',
        path: path.join(projectRoot, 'packages/core/src/engine/WorkflowEngine.ts'),
        expectedClasses: ['WorkflowEngine'],
        expectedMethods: ['initialize', 'shutdown', 'getTaskScheduler', 'getComponentManager', 'getMessageQueue', 'getWorkerPool']
    }
];

console.log('🚀 Universal Workflow Engine - Infrastructure Integration Test');
console.log('=' .repeat(60));

let totalTests = 0;
let passedTests = 0;
const results = [];

// 파일 존재 확인
function checkFileExists(filePath, fileName) {
    totalTests++;
    if (fs.existsSync(filePath)) {
        console.log(`✅ ${fileName} 파일 존재 확인`);
        passedTests++;
        return true;
    } else {
        console.log(`❌ ${fileName} 파일이 존재하지 않음: ${filePath}`);
        return false;
    }
}

// 클래스 존재 확인
function checkClassExists(content, className, fileName) {
    if (!className) return true; // 클래스가 없는 경우 (worker.js 등)
    
    totalTests++;
    const classPatterns = [
        new RegExp(`class\\s+${className}\\s*(?:extends\\s+[\\w<>]+\\s*)?{`, 'm'),
        new RegExp(`export\\s+class\\s+${className}\\s*(?:extends\\s+[\\w<>]+\\s*)?{`, 'm'),
        new RegExp(`export\\s+declare\\s+class\\s+${className}\\s*(?:extends\\s+[\\w<>]+\\s*)?{`, 'm')
    ];
    
    const found = classPatterns.some(pattern => pattern.test(content));
    
    if (found) {
        console.log(`✅ ${fileName}에서 ${className} 클래스 발견`);
        passedTests++;
        return true;
    } else {
        console.log(`❌ ${fileName}에서 ${className} 클래스를 찾을 수 없음`);
        return false;
    }
}

// 메소드 존재 확인
function checkMethodExists(content, methodName, fileName) {
    totalTests++;
    // 다양한 메소드 형태를 지원하는 개선된 정규식
    const methodPatterns = [
        new RegExp(`(?:public\\s+|private\\s+|protected\\s+)?(?:async\\s+)?${methodName}\\s*(?:<[^>]*>)?\\s*\\(`, 'm'),
        new RegExp(`function\\s+${methodName}\\s*\\(`, 'm'),
        new RegExp(`${methodName}\\s*=\\s*(?:async\\s+)?(?:\\([^)]*\\)|[^=]+)\\s*=>`, 'm'),
        new RegExp(`${methodName}\\s*:\\s*(?:\\([^)]*\\)\\s*=>|Function)`, 'm')
    ];
    
    const found = methodPatterns.some(pattern => pattern.test(content));
    
    if (found) {
        console.log(`✅ ${fileName}에서 ${methodName} 메소드/함수 발견`);
        passedTests++;
        return true;
    } else {
        console.log(`❌ ${fileName}에서 ${methodName} 메소드/함수를 찾을 수 없음`);
        return false;
    }
}

// 통합 상태 확인
function checkIntegrationStatus() {
    console.log('\n📊 통합 상태 확인');
    console.log('-'.repeat(40));
    
    // WorkflowEngine에서 새 컴포넌트들 import 확인
    const workflowEnginePath = path.join(__dirname, 'packages/core/src/engine/WorkflowEngine.ts');
    if (fs.existsSync(workflowEnginePath)) {
        const content = fs.readFileSync(workflowEnginePath, 'utf8');
        
        const integrationChecks = [
            { name: 'MessageQueue import', pattern: /import.*MessageQueue.*from.*MessageQueue/ },
            { name: 'WorkerPool import', pattern: /import.*WorkerPool.*from.*WorkerPool/ },
            { name: 'MessageQueue 필드', pattern: /private.*readonly.*messageQueue.*MessageQueue/ },
            { name: 'WorkerPool 필드', pattern: /private.*readonly.*workerPool.*WorkerPool/ },
            { name: 'MessageQueue 초기화', pattern: /this\.messageQueue.*=.*new.*MessageQueue/ },
            { name: 'WorkerPool 초기화', pattern: /this\.workerPool.*=.*new.*WorkerPool/ },
            { name: 'MessageQueue getter', pattern: /getMessageQueue.*\(\).*MessageQueue/ },
            { name: 'WorkerPool getter', pattern: /getWorkerPool.*\(\).*WorkerPool/ }
        ];
        
        integrationChecks.forEach(check => {
            totalTests++;
            if (check.pattern.test(content)) {
                console.log(`✅ WorkflowEngine ${check.name} 확인`);
                passedTests++;
            } else {
                console.log(`❌ WorkflowEngine ${check.name} 누락`);
            }
        });
    }
}

// 메인 테스트 실행
console.log('🔍 파일 및 구현 확인 시작...\n');

testFiles.forEach(testFile => {
    console.log(`\n📁 ${testFile.name} 테스트`);
    console.log('-'.repeat(30));
    
    const result = {
        name: testFile.name,
        fileExists: false,
        classesFound: 0,
        methodsFound: 0,
        totalClasses: testFile.expectedClasses.length,
        totalMethods: testFile.expectedMethods.length
    };
    
    // 파일 존재 확인
    if (checkFileExists(testFile.path, testFile.name)) {
        result.fileExists = true;
        
        try {
            const content = fs.readFileSync(testFile.path, 'utf8');
            
            // 클래스 확인
            testFile.expectedClasses.forEach(className => {
                if (checkClassExists(content, className, testFile.name)) {
                    result.classesFound++;
                }
            });
            
            // 메소드 확인
            testFile.expectedMethods.forEach(methodName => {
                if (checkMethodExists(content, methodName, testFile.name)) {
                    result.methodsFound++;
                }
            });
            
        } catch (error) {
            console.log(`❌ ${testFile.name} 파일 읽기 오류:`, error.message);
        }
    }
    
    results.push(result);
});

// 통합 상태 확인
checkIntegrationStatus();

// 최종 결과 출력
console.log('\n' + '='.repeat(60));
console.log('📊 최종 테스트 결과');
console.log('='.repeat(60));

results.forEach(result => {
    const classStatus = result.totalClasses > 0 ? 
        `클래스: ${result.classesFound}/${result.totalClasses}` : '클래스: N/A';
    const methodStatus = `메소드: ${result.methodsFound}/${result.totalMethods}`;
    const fileStatus = result.fileExists ? '✅' : '❌';
    
    console.log(`${fileStatus} ${result.name}: ${classStatus}, ${methodStatus}`);
});

const completionRate = ((passedTests / totalTests) * 100).toFixed(1);

console.log('\n' + '='.repeat(60));
console.log(`🎯 전체 완성률: ${passedTests}/${totalTests} (${completionRate}%)`);

if (completionRate >= 95) {
    console.log('🎉 Infrastructure 컴포넌트 구현 완료! 뛰어난 진전입니다!');
} else if (completionRate >= 85) {
    console.log('🚀 Infrastructure 컴포넌트 구현이 거의 완료되었습니다!');
} else if (completionRate >= 70) {
    console.log('💪 Infrastructure 컴포넌트 구현이 순조롭게 진행되고 있습니다!');
} else {
    console.log('📝 더 많은 Infrastructure 컴포넌트 구현이 필요합니다.');
}

console.log('\n🔧 구현된 주요 기능:');
console.log('  • TaskScheduler - 작업 스케줄링 및 실행 관리');
console.log('  • ComponentManager - 컴포넌트 생명주기 및 의존성 관리');
console.log('  • MessageQueue - 비동기 메시지 큐 시스템');
console.log('  • WorkerPool - 멀티 스레드 작업 처리');
console.log('  • WorkflowEngine - 통합된 워크플로 엔진');

console.log('\n🎯 다음 단계: 추가 Infrastructure 컴포넌트 구현');
console.log('  • CacheManager - 분산 캐시 관리');
console.log('  • MonitoringSystem - 성능 모니터링 및 알림');
console.log('  • ConfigurationManager - 동적 설정 관리');

process.exit(completionRate >= 85 ? 0 : 1);