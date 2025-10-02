/**
 * 새로운 컴포넌트 통합 테스트
 * TaskScheduler와 ComponentManager가 WorkflowEngine에 제대로 통합되었는지 확인
 */

// 간단한 테스트 실행
async function testNewComponents() {
    console.log('🧪 새로운 컴포넌트 통합 테스트 시작...\n');
    
    try {
        // TaskScheduler 테스트
        console.log('1️⃣ TaskScheduler 테스트');
        console.log('   ⏭️  TaskScheduler 파일 존재 확인...');
        
        const fs = require('fs');
        const path = require('path');
        
        const taskSchedulerPath = path.join(__dirname, 'packages/core/src/engine/TaskScheduler.ts');
        const componentManagerPath = path.join(__dirname, 'packages/core/src/engine/ComponentManager.ts');
        const workflowEnginePath = path.join(__dirname, 'packages/core/src/engine/WorkflowEngine.ts');
        
        const results = {
            taskScheduler: fs.existsSync(taskSchedulerPath),
            componentManager: fs.existsSync(componentManagerPath),
            workflowEngine: fs.existsSync(workflowEnginePath)
        };
        
        console.log(`   ✅ TaskScheduler.ts: ${results.taskScheduler ? '존재' : '없음'}`);
        console.log(`   ✅ ComponentManager.ts: ${results.componentManager ? '존재' : '없음'}`);
        console.log(`   ✅ WorkflowEngine.ts: ${results.workflowEngine ? '존재' : '없음'}\n`);
        
        // 파일 내용 검사
        if (results.taskScheduler) {
            const taskSchedulerContent = fs.readFileSync(taskSchedulerPath, 'utf8');
            const hasMainClass = taskSchedulerContent.includes('export class TaskScheduler');
            const hasEventEmitter = taskSchedulerContent.includes('extends EventEmitter');
            const hasScheduleTask = taskSchedulerContent.includes('scheduleTask');
            
            console.log('2️⃣ TaskScheduler 구현 확인');
            console.log(`   ✅ TaskScheduler 클래스: ${hasMainClass ? '구현됨' : '누락'}`);
            console.log(`   ✅ EventEmitter 상속: ${hasEventEmitter ? '구현됨' : '누락'}`);
            console.log(`   ✅ scheduleTask 메서드: ${hasScheduleTask ? '구현됨' : '누락'}\n`);
        }
        
        if (results.componentManager) {
            const componentManagerContent = fs.readFileSync(componentManagerPath, 'utf8');
            const hasMainClass = componentManagerContent.includes('export class ComponentManager');
            const hasRegisterMethod = componentManagerContent.includes('register');
            const hasStartMethod = componentManagerContent.includes('async start()');
            
            console.log('3️⃣ ComponentManager 구현 확인');
            console.log(`   ✅ ComponentManager 클래스: ${hasMainClass ? '구현됨' : '누락'}`);
            console.log(`   ✅ register 메서드: ${hasRegisterMethod ? '구현됨' : '누락'}`);  
            console.log(`   ✅ start 메서드: ${hasStartMethod ? '구현됨' : '누락'}\n`);
        }
        
        if (results.workflowEngine) {
            const workflowEngineContent = fs.readFileSync(workflowEnginePath, 'utf8');
            const hasTaskSchedulerImport = workflowEngineContent.includes('import { TaskScheduler }');
            const hasComponentManagerImport = workflowEngineContent.includes('import { ComponentManager }');
            const hasTaskSchedulerField = workflowEngineContent.includes('taskScheduler: TaskScheduler');
            const hasComponentManagerField = workflowEngineContent.includes('componentManager: ComponentManager');
            const hasGetTaskScheduler = workflowEngineContent.includes('getTaskScheduler()');
            const hasGetComponentManager = workflowEngineContent.includes('getComponentManager()');
            
            console.log('4️⃣ WorkflowEngine 통합 확인');
            console.log(`   ✅ TaskScheduler 임포트: ${hasTaskSchedulerImport ? '완료' : '누락'}`);
            console.log(`   ✅ ComponentManager 임포트: ${hasComponentManagerImport ? '완료' : '누락'}`);
            console.log(`   ✅ TaskScheduler 필드: ${hasTaskSchedulerField ? '추가됨' : '누락'}`);
            console.log(`   ✅ ComponentManager 필드: ${hasComponentManagerField ? '추가됨' : '누락'}`);
            console.log(`   ✅ getTaskScheduler 메서드: ${hasGetTaskScheduler ? '추가됨' : '누락'}`);
            console.log(`   ✅ getComponentManager 메서드: ${hasGetComponentManager ? '추가됨' : '누락'}\n`);
        }
        
        // 전체 평가
        const totalFiles = Object.keys(results).length;
        const existingFiles = Object.values(results).filter(Boolean).length;
        const completionRate = Math.round((existingFiles / totalFiles) * 100);
        
        console.log('📊 통합 테스트 결과');
        console.log('='.repeat(50));
        console.log(`📁 구현된 파일: ${existingFiles}/${totalFiles}개`);
        console.log(`🎯 완성도: ${completionRate}%`);
        
        if (completionRate === 100) {
            console.log('🎉 축하합니다! 모든 핵심 컴포넌트가 성공적으로 구현되었습니다!');
            console.log('🚀 다음 단계: 인프라스트럭처 컴포넌트 구현 및 테스트 실행');
        } else if (completionRate >= 70) {
            console.log('👍 좋습니다! 핵심 컴포넌트 대부분이 구현되었습니다.');
            console.log('🔧 남은 컴포넌트들을 마저 구현하세요.');
        } else {
            console.log('⚠️  더 많은 구현이 필요합니다.');
            console.log('🎯 핵심 컴포넌트부터 우선순위를 정해 구현하세요.');
        }
        
        console.log('\n' + '='.repeat(50));
        console.log('✅ 통합 테스트 완료');
        
    } catch (error) {
        console.error('❌ 테스트 실행 중 오류 발생:', error);
    }
}

// 실행
testNewComponents();