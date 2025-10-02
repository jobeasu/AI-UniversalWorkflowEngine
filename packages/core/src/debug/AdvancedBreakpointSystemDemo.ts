import { AdvancedBreakpointManager } from './AdvancedBreakpointManager';
import { 
  BreakpointLocation, 
  BreakpointCondition, 
  LogpointConfiguration,
  DataBreakpointConfiguration,
  ExceptionBreakpointConfiguration,
  BreakpointManagerConfig 
} from '../../../types/src/advanced-breakpoint';

/**
 * 고급 브레이크포인트 시스템 데모
 * 실제 워크플로우 엔진에서 사용할 수 있는 고급 디버깅 기능을 시연합니다.
 */
export class AdvancedBreakpointSystemDemo {
  private manager: AdvancedBreakpointManager;

  constructor() {
    const config: BreakpointManagerConfig = {
      maxBreakpoints: 50,
      enableConditionalBreakpoints: true,
      enableLogpoints: true,
      enableDataBreakpoints: true,
      enableExceptionBreakpoints: true,
      conditionTimeout: 3000,
      logpointTimeout: 2000
    };

    this.manager = new AdvancedBreakpointManager(config);
    this.setupEventListeners();
  }

  /**
   * 이벤트 리스너 설정
   */
  private setupEventListeners(): void {
    this.manager.on('breakpointAdded', (event) => {
      console.log(`✅ 브레이크포인트 추가됨: ${event.breakpoint.id} (${event.breakpoint.type})`);
    });

    this.manager.on('breakpointRemoved', (event) => {
      console.log(`❌ 브레이크포인트 제거됨: ${event.breakpoint.id}`);
    });

    this.manager.on('breakpointHit', (event) => {
      console.log(`🎯 브레이크포인트 히트: ${event.breakpoint.id}`, event.hitInfo);
    });

    this.manager.on('breakpointError', (event) => {
      console.error(`🚨 브레이크포인트 에러: ${event.breakpoint.id}`, event.error);
    });
  }

  /**
   * 조건부 브레이크포인트 데모
   */
  async demoConditionalBreakpoints(): Promise<void> {
    console.log('\n🔧 조건부 브레이크포인트 데모 시작');

    const location: BreakpointLocation = {
      workflowId: 'order-processing-workflow',
      processId: 'order-validation',
      stepId: 'price-check',
      lineNumber: 42
    };

    const condition: BreakpointCondition = {
      expression: 'order.totalAmount > 1000',
      language: 'javascript',
      hitCount: 3,
      hitCondition: 'greater'
    };

    const breakpoint = await this.manager.addBreakpoint('conditional', location, {
      condition,
      name: '고액 주문 조건부 브레이크포인트',
      description: '주문 금액이 1000원을 초과할 때 중단',
      tags: ['order', 'validation', 'high-value']
    });

    console.log(`조건부 브레이크포인트 생성: ${breakpoint.id}`);
    console.log(`조건: ${condition.expression}`);
    console.log(`히트 조건: ${condition.hitCount}번 이상`);
  }

  /**
   * 로그포인트 데모
   */
  async demoLogPoints(): Promise<void> {
    console.log('\n📝 로그포인트 데모 시작');

    const location: BreakpointLocation = {
      workflowId: 'user-registration-workflow',
      processId: 'email-validation',
      stepId: 'send-email',
      functionName: 'sendWelcomeEmail'
    };

    const logpoint: LogpointConfiguration = {
      message: '사용자 {userId}에게 환영 이메일 발송 시도 - 이메일: {email}, 상태: {status}',
      interpolations: ['userId', 'email', 'status'],
      level: 'info',
      includeCallStack: true,
      includeVariables: true
    };

    const breakpoint = await this.manager.addBreakpoint('logpoint', location, {
      logpoint,
      name: '이메일 발송 로그포인트',
      description: '이메일 발송 시점에 상세 정보 로깅',
      tags: ['email', 'logging', 'user-registration']
    });

    console.log(`로그포인트 생성: ${breakpoint.id}`);
    console.log(`로그 메시지: ${logpoint.message}`);
    console.log(`로그 레벨: ${logpoint.level}`);
  }

  /**
   * 데이터 브레이크포인트 데모
   */
  async demoDataBreakpoints(): Promise<void> {
    console.log('\n💾 데이터 브레이크포인트 데모 시작');

    const location: BreakpointLocation = {
      workflowId: 'inventory-management-workflow',
      processId: 'stock-update',
      stepId: 'quantity-modification'
    };

    const dataBreakpoint: DataBreakpointConfiguration = {
      variablePath: 'inventory.products.stockQuantity',
      accessType: 'write',
      oldValue: null,
      newValue: null
    };

    const breakpoint = await this.manager.addBreakpoint('data', location, {
      dataBreakpoint,
      name: '재고 수량 변경 모니터링',
      description: '재고 수량이 변경될 때마다 중단',
      tags: ['inventory', 'stock', 'data-monitoring']
    });

    console.log(`데이터 브레이크포인트 생성: ${breakpoint.id}`);
    console.log(`모니터링 변수: ${dataBreakpoint.variablePath}`);
    console.log(`액세스 타입: ${dataBreakpoint.accessType}`);
  }

  /**
   * 예외 브레이크포인트 데모
   */
  async demoExceptionBreakpoints(): Promise<void> {
    console.log('\n⚠️ 예외 브레이크포인트 데모 시작');

    const location: BreakpointLocation = {
      workflowId: 'payment-processing-workflow',
      processId: 'transaction-handling',
      stepId: 'payment-gateway'
    };

    const exceptionBreakpoint: ExceptionBreakpointConfiguration = {
      exceptionTypes: ['PaymentError', 'NetworkTimeoutError', 'InvalidCardError'],
      caught: true,
      uncaught: true
    };

    const breakpoint = await this.manager.addBreakpoint('exception', location, {
      exceptionBreakpoint,
      name: '결제 예외 처리 브레이크포인트',
      description: '결제 관련 예외 발생 시 중단',
      tags: ['payment', 'exception', 'error-handling']
    });

    console.log(`예외 브레이크포인트 생성: ${breakpoint.id}`);
    console.log(`모니터링 예외 타입: ${exceptionBreakpoint.exceptionTypes.join(', ')}`);
    console.log(`캐치된 예외 처리: ${exceptionBreakpoint.caught}`);
    console.log(`캐치되지 않은 예외 처리: ${exceptionBreakpoint.uncaught}`);
  }

  /**
   * 브레이크포인트 관리 데모
   */
  async demoBreakpointManagement(): Promise<void> {
    console.log('\n🔧 브레이크포인트 관리 데모 시작');

    // 현재 활성 브레이크포인트 조회
    const allBreakpoints = this.manager.getAllBreakpoints();
    console.log(`현재 활성 브레이크포인트 수: ${allBreakpoints.length}`);

    // 타입별 브레이크포인트 조회
    const conditionalBreakpoints = this.manager.getBreakpointsByType('conditional');
    const logPoints = this.manager.getBreakpointsByType('logpoint');
    const dataBreakpoints = this.manager.getBreakpointsByType('data');
    const exceptionBreakpoints = this.manager.getBreakpointsByType('exception');

    console.log(`\n브레이크포인트 타입별 분류:`);
    console.log(`- 조건부: ${conditionalBreakpoints.length}개`);
    console.log(`- 로그포인트: ${logPoints.length}개`);
    console.log(`- 데이터: ${dataBreakpoints.length}개`);
    console.log(`- 예외: ${exceptionBreakpoints.length}개`);

    // 브레이크포인트 상세 정보 출력
    console.log(`\n활성 브레이크포인트 상세:`);
    allBreakpoints.forEach((bp, index) => {
      console.log(`${index + 1}. ${bp.name || bp.id}`);
      console.log(`   타입: ${bp.type}`);
      console.log(`   위치: ${bp.location.workflowId}/${bp.location.stepId}`);
      console.log(`   상태: ${bp.state}`);
      console.log(`   히트 횟수: ${bp.hitCount}`);
      if (bp.tags && bp.tags.length > 0) {
        console.log(`   태그: ${bp.tags.join(', ')}`);
      }
      console.log('');
    });
  }

  /**
   * 전체 데모 실행
   */
  async runFullDemo(): Promise<void> {
    console.log('🚀 고급 브레이크포인트 시스템 데모 시작\n');
    console.log('=' .repeat(60));

    try {
      await this.demoConditionalBreakpoints();
      await this.demoLogPoints();
      await this.demoDataBreakpoints();
      await this.demoExceptionBreakpoints();
      await this.demoBreakpointManagement();

      console.log('=' .repeat(60));
      console.log('✅ 고급 브레이크포인트 시스템 데모 완료!');
      console.log('\n주요 기능:');
      console.log('- 조건부 브레이크포인트: 특정 조건 만족 시에만 중단');
      console.log('- 로그포인트: 코드 실행을 중단하지 않고 로그 출력');
      console.log('- 데이터 브레이크포인트: 변수 값 변경 시 중단');
      console.log('- 예외 브레이크포인트: 특정 예외 발생 시 중단');
      console.log('- 이벤트 기반 알림: 브레이크포인트 상태 변경 시 실시간 알림');
      console.log('- 태그 기반 분류: 브레이크포인트를 태그로 그룹화 및 관리');

    } catch (error) {
      console.error('❌ 데모 실행 중 에러 발생:', error);
    }
  }

  /**
   * 브레이크포인트 정리
   */
  async cleanup(): Promise<void> {
    const removedCount = this.manager.clearAllBreakpoints();
    console.log(`🧹 ${removedCount}개의 브레이크포인트가 정리되었습니다.`);
  }
}

// 데모 실행 함수
export async function runAdvancedBreakpointDemo(): Promise<void> {
  const demo = new AdvancedBreakpointSystemDemo();
  
  try {
    await demo.runFullDemo();
  } finally {
    await demo.cleanup();
  }
}

// 이 파일이 직접 실행될 때 데모 실행
if (require.main === module) {
  runAdvancedBreakpointDemo().catch(console.error);
}