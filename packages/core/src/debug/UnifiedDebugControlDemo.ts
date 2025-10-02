import { UnifiedDebugControlCenter, UnifiedDebugControlConfig } from './UnifiedDebugControlCenter';
import { BreakpointLocation } from '../../../types/src/advanced-breakpoint';

/**
 * 통합 디버깅 제어 센터 데모
 * 실제 워크플로우 디버깅 시나리오를 시연합니다.
 */
export class UnifiedDebugControlDemo {
  private controlCenter: UnifiedDebugControlCenter;

  constructor() {
    const config: UnifiedDebugControlConfig = {
      maxSessions: 20,
      defaultRemotePort: 9000,
      enableRealtimeMonitoring: true,
      enableAdvancedBreakpoints: true,
      enableRemoteDebug: true,
      sessionTimeout: 60, // 60분
      autoCleanup: true,
      logLevel: 'info',
      breakpointConfig: {
        maxBreakpoints: 100,
        enableConditionalBreakpoints: true,
        enableLogpoints: true,
        enableDataBreakpoints: true,
        enableExceptionBreakpoints: true,
        conditionTimeout: 5000,
        logpointTimeout: 3000
      }
    };

    this.controlCenter = new UnifiedDebugControlCenter(config);
    this.setupEventListeners();
  }

  /**
   * 이벤트 리스너 설정
   */
  private setupEventListeners(): void {
    this.controlCenter.on('debugEvent', (event) => {
      console.log(`🔧 [${event.type.toUpperCase()}] 세션: ${event.sessionId}`);
      console.log(`   시간: ${event.timestamp.toISOString()}`);
      if (event.data) {
        console.log(`   데이터:`, event.data);
      }
      console.log('');
    });
  }

  /**
   * 주문 처리 워크플로우 디버깅 시나리오
   */
  async demoOrderProcessingDebug(): Promise<any> {
    console.log('🛒 주문 처리 워크플로우 디버깅 시나리오 시작\n');

    // 주문 처리 세션 생성
    const orderSession = await this.controlCenter.createDebugSession(
      '주문 처리 디버깅',
      'order-processing-workflow',
      'order-12345',
      {
        enableRemoteDebug: true,
        enableMonitoring: true
      }
    );

    console.log(`✨ 주문 처리 세션 생성: ${orderSession.id}`);
    console.log(`   워크플로우: ${orderSession.workflowId}`);
    console.log(`   프로세스: ${orderSession.processId}`);
    console.log(`   원격 포트: ${orderSession.remotePort || 'N/A'}`);
    console.log('');

    // 고액 주문 조건부 브레이크포인트 추가
    const highValueLocation: BreakpointLocation = {
      workflowId: 'order-processing-workflow',
      processId: 'order-12345',
      stepId: 'price-validation',
      lineNumber: 42
    };

    const highValueBreakpoint = await this.controlCenter.addSessionBreakpoint(
      orderSession.id,
      'conditional',
      highValueLocation,
      {
        condition: {
          expression: 'order.totalAmount > 1000000', // 100만원 이상
          language: 'javascript',
          hitCount: 1
        },
        name: '고액 주문 검증 브레이크포인트',
        description: '100만원 이상 주문에 대한 특별 검증',
        tags: ['high-value', 'validation', 'security']
      }
    );

    console.log(`🎯 조건부 브레이크포인트 추가: ${highValueBreakpoint?.id}`);
    console.log(`   조건: order.totalAmount > 1000000`);
    console.log('');

    // 결제 처리 로그포인트 추가
    const paymentLocation: BreakpointLocation = {
      workflowId: 'order-processing-workflow',
      processId: 'order-12345',
      stepId: 'payment-processing',
      functionName: 'processPayment'
    };

    const paymentLogpoint = await this.controlCenter.addSessionBreakpoint(
      orderSession.id,
      'logpoint',
      paymentLocation,
      {
        logpoint: {
          message: '결제 처리 시작 - 주문번호: {orderId}, 금액: {amount}원, 결제수단: {paymentMethod}',
          interpolations: ['orderId', 'amount', 'paymentMethod'],
          level: 'info',
          includeCallStack: false,
          includeVariables: true
        },
        name: '결제 처리 모니터링',
        tags: ['payment', 'logging', 'audit']
      }
    );

    console.log(`📋 로그포인트 추가: ${paymentLogpoint?.id}`);
    console.log(`   메시지: 결제 처리 시작 - 주문번호: {orderId}, 금액: {amount}원`);
    console.log('');

    // 재고 수량 데이터 브레이크포인트 추가
    const inventoryLocation: BreakpointLocation = {
      workflowId: 'order-processing-workflow',
      processId: 'order-12345',
      stepId: 'inventory-check'
    };

    const inventoryBreakpoint = await this.controlCenter.addSessionBreakpoint(
      orderSession.id,
      'data',
      inventoryLocation,
      {
        dataBreakpoint: {
          variablePath: 'inventory.availableQuantity',
          accessType: 'write'
        },
        name: '재고 수량 변경 모니터링',
        tags: ['inventory', 'data-watch']
      }
    );

    console.log(`💾 데이터 브레이크포인트 추가: ${inventoryBreakpoint?.id}`);
    console.log(`   변수: inventory.availableQuantity`);
    console.log('');

    return orderSession;
  }

  /**
   * 사용자 인증 워크플로우 디버깅 시나리오
   */
  async demoUserAuthDebug(): Promise<any> {
    console.log('🔐 사용자 인증 워크플로우 디버깅 시나리오 시작\n');

    // 사용자 인증 세션 생성
    const authSession = await this.controlCenter.createDebugSession(
      '사용자 인증 디버깅',
      'user-authentication-workflow',
      'auth-session-789'
    );

    console.log(`🔑 인증 세션 생성: ${authSession.id}`);
    console.log('');

    // 로그인 실패 예외 브레이크포인트 추가
    const loginLocation: BreakpointLocation = {
      workflowId: 'user-authentication-workflow',
      stepId: 'login-validation',
      functionName: 'validateCredentials'
    };

    const authExceptionBreakpoint = await this.controlCenter.addSessionBreakpoint(
      authSession.id,
      'exception',
      loginLocation,
      {
        exceptionBreakpoint: {
          exceptionTypes: ['AuthenticationError', 'InvalidCredentialsError', 'AccountLockedError'],
          caught: true,
          uncaught: true
        },
        name: '인증 실패 예외 처리',
        description: '로그인 관련 예외 발생 시 중단',
        tags: ['authentication', 'security', 'exception']
      }
    );

    console.log(`⚠️ 예외 브레이크포인트 추가: ${authExceptionBreakpoint?.id}`);
    console.log(`   예외 타입: AuthenticationError, InvalidCredentialsError, AccountLockedError`);
    console.log('');

    // 로그인 시도 로그포인트
    const loginAttemptLogpoint = await this.controlCenter.addSessionBreakpoint(
      authSession.id,
      'logpoint',
      {
        workflowId: 'user-authentication-workflow',
        stepId: 'login-attempt'
      },
      {
        logpoint: {
          message: '로그인 시도 - 사용자: {username}, IP: {clientIP}, 시도횟수: {attemptCount}',
          interpolations: ['username', 'clientIP', 'attemptCount'],
          level: 'warn',
          includeCallStack: false
        },
        name: '로그인 시도 추적',
        tags: ['security', 'audit', 'login']
      }
    );

    console.log(`🔍 로그인 시도 로그포인트 추가: ${loginAttemptLogpoint?.id}`);
    console.log('');

    return authSession;
  }

  /**
   * 데이터 처리 파이프라인 디버깅 시나리오
   */
  async demoDataPipelineDebug(): Promise<any> {
    console.log('📊 데이터 처리 파이프라인 디버깅 시나리오 시작\n');

    const pipelineSession = await this.controlCenter.createDebugSession(
      '데이터 파이프라인 디버깅',
      'data-processing-pipeline',
      'batch-20241127'
    );

    console.log(`📈 파이프라인 세션 생성: ${pipelineSession.id}`);
    console.log('');

    // 대용량 데이터 처리 조건부 브레이크포인트
    const largeDataBreakpoint = await this.controlCenter.addSessionBreakpoint(
      pipelineSession.id,
      'conditional',
      {
        workflowId: 'data-processing-pipeline',
        stepId: 'data-validation',
        functionName: 'validateDataBatch'
      },
      {
        condition: {
          expression: 'batch.recordCount > 1000000', // 100만건 이상
          language: 'javascript'
        },
        name: '대용량 데이터 배치 검증',
        tags: ['performance', 'big-data']
      }
    );

    console.log(`🏋️ 대용량 데이터 브레이크포인트: ${largeDataBreakpoint?.id}`);
    console.log(`   조건: batch.recordCount > 1000000`);
    console.log('');

    // 처리 진행률 로그포인트
    const progressLogpoint = await this.controlCenter.addSessionBreakpoint(
      pipelineSession.id,
      'logpoint',
      {
        workflowId: 'data-processing-pipeline',
        stepId: 'batch-processing'
      },
      {
        logpoint: {
          message: '배치 처리 진행률: {processedCount}/{totalCount} ({progressPercent}%)',
          interpolations: ['processedCount', 'totalCount', 'progressPercent'],
          level: 'info'
        },
        name: '처리 진행률 모니터링',
        tags: ['progress', 'monitoring']
      }
    );

    console.log(`📊 진행률 로그포인트: ${progressLogpoint?.id}`);
    console.log('');

    return pipelineSession;
  }

  /**
   * 디버깅 세션 제어 시연
   */
  async demoSessionControl(sessions: any[]): Promise<void> {
    console.log('🎮 디버깅 세션 제어 시연\n');

    const [orderSession, authSession, pipelineSession] = sessions;

    // 주문 처리 세션 일시정지
    console.log(`⏸️ 주문 처리 세션 일시정지: ${orderSession.id}`);
    await this.controlCenter.executeDebugCommand({
      type: 'pause',
      sessionId: orderSession.id
    });

    await this.delay(1000);

    // 주문 처리 세션 재개
    console.log(`▶️ 주문 처리 세션 재개: ${orderSession.id}`);
    await this.controlCenter.executeDebugCommand({
      type: 'resume',
      sessionId: orderSession.id
    });

    await this.delay(1000);

    // 단계별 실행 시연
    console.log(`👆 인증 세션 단계별 실행: ${authSession.id}`);
    await this.controlCenter.executeDebugCommand({
      type: 'step',
      sessionId: authSession.id
    });

    // 파이프라인 세션 사용 (컴파일러 경고 방지)
    console.log(`📋 파이프라인 세션 ID: ${pipelineSession.id}`);

    await this.delay(1000);

    console.log('');
  }

  /**
   * 통계 및 모니터링 정보 출력
   */
  displayStatistics(): void {
    console.log('📈 디버깅 통계 및 현황\n');

    const stats = this.controlCenter.getDebugStatistics();
    console.log(`총 생성된 세션: ${stats.totalSessions}개`);
    console.log(`현재 활성 세션: ${stats.activeSessions}개`);
    console.log(`총 브레이크포인트: ${stats.totalBreakpoints}개`);
    console.log(`브레이크포인트 히트 수: ${stats.breakpointHits}회`);
    console.log(`원격 연결 수: ${stats.remoteConnections}개`);
    console.log(`모니터링 클라이언트: ${stats.monitoringClients}개`);
    console.log(`시스템 가동 시간: ${stats.uptime}초`);
    console.log(`메모리 사용량: ${stats.memoryUsage}MB`);
    console.log(`CPU 사용률: ${stats.cpuUsage.toFixed(1)}%`);
    console.log('');

    // 활성 세션 상세 정보
    const activeSessions = this.controlCenter.getActiveSessions();
    console.log('🔧 활성 세션 상세:');
    activeSessions.forEach((session, index) => {
      console.log(`${index + 1}. ${session.name} (${session.id})`);
      console.log(`   워크플로우: ${session.workflowId}`);
      console.log(`   상태: ${session.status}`);
      console.log(`   브레이크포인트: ${session.breakpointCount}개`);
      console.log(`   마지막 활동: ${session.lastActivity.toISOString()}`);
      if (session.remotePort) {
        console.log(`   원격 포트: ${session.remotePort}`);
      }
      console.log('');
    });

    // 모든 브레이크포인트 정보
    const allBreakpoints = this.controlCenter.getAllSessionBreakpoints();
    console.log('🎯 활성 브레이크포인트:');
    allBreakpoints.forEach((bp, index) => {
      console.log(`${index + 1}. ${bp.name || bp.id}`);
      console.log(`   타입: ${bp.type}`);
      console.log(`   위치: ${bp.location.workflowId}/${bp.location.stepId}`);
      console.log(`   상태: ${bp.state} (활성화: ${bp.enabled})`);
      console.log(`   히트 수: ${bp.hitCount}회`);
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
    console.log('🚀 통합 디버깅 제어 센터 데모 시작\n');
    console.log('='.repeat(80));
    console.log('');

    try {
      // 모니터링 대시보드 시작
      const monitoringStarted = await this.controlCenter.startMonitoringDashboard();
      if (monitoringStarted) {
        console.log('📊 실시간 모니터링 대시보드 시작됨\n');
      }

      // 각 워크플로우 디버깅 시나리오 실행
      const orderSession = await this.demoOrderProcessingDebug();
      await this.delay(2000);

      const authSession = await this.demoUserAuthDebug();
      await this.delay(2000);

      const pipelineSession = await this.demoDataPipelineDebug();
      await this.delay(2000);

      // 세션 제어 시연
      await this.demoSessionControl([orderSession, authSession, pipelineSession]);

      // 통계 정보 출력
      this.displayStatistics();

      console.log('='.repeat(80));
      console.log('✅ 통합 디버깅 제어 센터 데모 완료!\n');

      console.log('주요 기능 시연:');
      console.log('- 🎯 다중 디버깅 세션 동시 관리');
      console.log('- 🔧 고급 브레이크포인트 통합 제어');
      console.log('- 📊 실시간 모니터링 대시보드');
      console.log('- 🌐 원격 디버깅 지원');
      console.log('- 📈 통계 및 성능 모니터링');
      console.log('- 🔔 실시간 이벤트 알림');
      console.log('- 🏷️ 태그 기반 브레이크포인트 분류');
      console.log('- ⚡ 자동 세션 정리 및 리소스 관리');

    } catch (error) {
      console.error('❌ 데모 실행 중 오류 발생:', error);
    }
  }

  /**
   * 정리 및 종료
   */
  async cleanup(): Promise<void> {
    console.log('\n🧹 통합 디버깅 제어 센터 정리 중...');
    await this.controlCenter.shutdown();
    console.log('✨ 정리 완료!');
  }

  /**
   * 지연 함수
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 데모 실행 함수
export async function runUnifiedDebugControlDemo(): Promise<void> {
  const demo = new UnifiedDebugControlDemo();
  
  try {
    await demo.runFullDemo();
  } finally {
    await demo.cleanup();
  }
}

// 이 파일이 직접 실행될 때 데모 실행
if (require.main === module) {
  runUnifiedDebugControlDemo().catch(console.error);
}