

## 📋 사용법 안내
각 프롬프트의 `[INPUT_REQUIRED]` 섹션에 사용자 입력을 채워넣어 사용하세요.
`[PREVIOUS_RESULT]` 섹션에는 이전 단계의 결과물을 참조하세요.


## 7단계: 통합 검증 및 최종 점검

### 7-1. 전체 시스템 통합 검증 프롬프트
```
[PREVIOUS_RESULT - 1-6단계 모든 결과]
다음 완성된 시스템을 종합적으로 검증해주세요:

완성된 시스템:
- 설계 문서: {1단계 최종 결과}
- 구현된 코드: {2단계 최종 결과}  
- 테스트 코드: {3단계 최종 결과}
- 문서화: {4단계 최종 결과}
- 개발 환경: {5단계 최종 결과}
- CI/CD 파이프라인: {6단계 최종 결과}

[INPUT_REQUIRED - 검증 기준]
- 비즈니스 목표: {실제 비즈니스 요구사항과 성공 기준}
- 품질 기준: {성능/보안/안정성/사용성 기준}
- 운영 환경: {실제 운영 환경 제약사항}
- 사용자 시나리오: {실제 사용자 워크플로우}

다음 통합 검증을 수행하세요:

**1. 비즈니스 요구사항 충족도 검증**
```
Business Requirements Validation:

Core Functional Requirements:
| 요구사항 | 설계 반영 | 구현 완료 | 테스트 검증 | 문서화 | 충족도(%) |
|----------|-----------|-----------|-------------|--------|-----------|
| [핵심기능1] | ✅/❌ | ✅/❌ | ✅/❌ | ✅/❌ | {%} |
| [핵심기능2] | ✅/❌ | ✅/❌ | ✅/❌ | ✅/❌ | {%} |
| [핵심기능3] | ✅/❌ | ✅/❌ | ✅/❌ | ✅/❌ | {%} |

Non-Functional Requirements:
| NFR 유형 | 목표 값 | 실제 값 | 달성률(%) | 상태 |
|----------|---------|---------|-----------|------|
| 성능 (응답시간) | <500ms | {실측값} | {%} | ✅/❌ |
| 처리량 (TPS) | >{목표값} | {실측값} | {%} | ✅/❌ |
| 가용성 | 99.9% | {실측값} | {%} | ✅/❌ |
| 보안 등급 | Level {X} | Level {Y} | {%} | ✅/❌ |
| 확장성 | {목표 사용자} | {지원 가능} | {%} | ✅/❌ |

Business Value Assessment:
□ 비즈니스 프로세스 자동화 달성
□ 사용자 경험 개선 목표 달성
□ 운영 효율성 향상 달성
□ 비용 절감 목표 달성
□ 매출 증대 기여 가능성
```

**2. 기술적 품질 종합 평가**
```
Technical Quality Assessment:

Code Quality Metrics:
- 전체 코드 커버리지: {%} (목표: 80%+)
- 정적 분석 점수: {점수}/10 (목표: 8+)
- 복잡도 평균: {값} (목표: <10)
- 기술 부채 지수: {점수}/10 (목표: 7+)
- 보안 취약점: {개수} (목표: 0개 Critical/High)

Architecture Quality:
□ SOLID 원칙 준수
□ 모듈화 및 응집도 적절
□ 의존성 관리 체계적
□ 확장 가능한 구조
□ 성능 최적화 적용

Testing Quality:
- 단위 테스트 비율: {%}
- 통합 테스트 커버리지: {%}
- E2E 테스트 시나리오: {개수}
- 테스트 실행 시간: {분}
- 테스트 안정성: {%}

Documentation Quality:
□ 설계 문서 완전성
□ API 문서 정확성
□ 사용자 가이드 명확성
□ 운영 절차 실용성
□ 개발자 온보딩 효율성
```

**3. 엔드투엔드 사용자 시나리오 검증**
```
End-to-End User Journey Testing:

Primary User Scenarios:
1. [주요 사용자 워크플로우 1]
   - 시나리오: {구체적 사용자 여정}
   - 실행 결과: ✅/❌
   - 소요 시간: {분:초}
   - 사용자 만족도: {점수}/10
   - 발견된 이슈: [목록]

2. [주요 사용자 워크플로우 2]
   - 시나리오: {구체적 사용자 여정}
   - 실행 결과: ✅/❌
   - 소요 시간: {분:초}
   - 사용자 만족도: {점수}/10
   - 발견된 이슈: [목록]

Cross-Platform Compatibility:
□ 웹 브라우저 호환성 (Chrome, Firefox, Safari, Edge)
□ 모바일 반응형 디자인
□ 다양한 화면 해상도 지원
□ 접근성 (WCAG 2.1 AA 준수)
□ 다국어 지원 (필요시)

Performance Under Load:
- 동시 사용자 {명}에서 정상 동작: ✅/❌
- 피크 시간 성능 유지: ✅/❌
- 점진적 부하 증가 대응: ✅/❌
- 장애 복구 시간: {분}
```

**4. 운영 준비도 종합 평가**
```
Production Readiness Assessment:

Infrastructure Readiness:
□ 운영 환경 구성 완료
□ 모니터링 시스템 활성화
□ 로깅 및 분석 도구 준비
□ 백업 및 복구 시스템 구축
□ 보안 정책 적용 완료

Operational Procedures:
□ 배포 절차 표준화
□ 장애 대응 플레이북 준비
□ 에스컬레이션 절차 정의
□ 변경 관리 프로세스 확립
□ 정기 점검 일정 수립

Team Readiness:
□ 운영팀 교육 완료
□ 개발팀 온콜 체계 구축
□ 고객 지원팀 준비 완료
□ 관리자 대시보드 접근 권한 설정
□ 비상 연락망 구축

Compliance & Security:
□ 법적 규정 준수 확인
□ 데이터 보호 정책 적용
□ 보안 감사 통과
□ 개인정보 처리 방침 적용
□ 라이선스 compliance 확인
```

**5. 통합 환경에서의 시스템 안정성 검증**
```
System Stability Testing:

Stress Testing:
- 최대 부하에서 시스템 안정성: ✅/❌
- 메모리 누수 없음: ✅/❌
- CPU 사용률 임계값 내 유지: ✅/❌
- 데이터베이스 연결 풀 안정성: ✅/❌

Reliability Testing:
- 24시간 연속 운영 테스트: ✅/❌
- 네트워크 장애 복구 테스트: ✅/❌
- 데이터베이스 장애 시나리오: ✅/❌
- 외부 서비스 장애 대응: ✅/❌

Security Testing:
- 침투 테스트 통과: ✅/❌
- 인증/인가 시스템 견고성: ✅/❌
- 데이터 암호화 적용: ✅/❌
- API 보안 검증: ✅/❌

Data Integrity:
□ 트랜잭션 무결성 보장
□ 동시성 제어 정상 동작
□ 백업/복원 프로세스 검증
□ 데이터 마이그레이션 안전성
□ 데이터 일관성 유지
```

**6. 개발 및 운영 프로세스 효율성 검증**
```
Process Efficiency Validation:

Development Workflow:
- 개발 환경 설정 시간: {분} (목표: <30분)
- 새 기능 개발부터 배포까지: {일} (목표: <1주)
- 코드 리뷰 및 승인 시간: {시간} (목표: <24시간)
- 빌드 및 테스트 시간: {분} (목표: <20분)

Deployment Efficiency:
- 배포 파이프라인 실행 시간: {분}
- 배포 성공률: {%} (목표: 95%+)
- 롤백 소요 시간: {분} (목표: <5분)
- 배포 후 안정화 시간: {분}

Incident Response:
- 장애 감지 시간: {분} (목표: <5분)
- 초기 대응 시간: {분} (목표: <15분)
- 복구 완료 시간: {분} (목표: <30분)
- 사후 분석 및 개선: {일} (목표: <3일)

Knowledge Management:
□ 문서 접근성 및 검색 효율성
□ 팀 간 지식 공유 활성화
□ 온보딩 프로세스 효율성
□ 학습 곡선 최소화
□ 모범 사례 전파
```

**7. 비즈니스 연속성 및 확장성 검증**
```
Business Continuity & Scalability:

Disaster Recovery:
- RTO (Recovery Time Objective): {시간} (목표: <4시간)
- RPO (Recovery Point Objective): {분} (목표: <1시간)
- 백업 복원 테스트: ✅/❌
- 다중 지역 장애 시나리오: ✅/❌

Scalability Testing:
- 수평 확장 자동화: ✅/❌
- 데이터베이스 샤딩 준비: ✅/❌
- CDN 및 캐싱 전략: ✅/❌
- 마이크로서비스 분리 가능성: ✅/❌

Future Growth Support:
□ 10배 사용자 증가 지원 가능
□ 새로운 기능 추가 용이성
□ 기술 스택 업그레이드 가능성
□ 다른 시스템과의 통합 용이성
□ 글로벌 확장 준비도
```

**8. 최종 품질 점수 및 개선 권고**
```
Final Quality Score:

품질 영역별 점수:
- 기능 완성도: {점수}/10
- 기술적 품질: {점수}/10
- 사용자 경험: {점수}/10
- 운영 준비도: {점수}/10
- 보안 및 안정성: {점수}/10
- 확장성 및 유지보수성: {점수}/10

종합 점수: {점수}/10

품질 등급:
□ Excellent (9-10): 즉시 운영 가능
□ Good (7-8): 소수 개선 후 운영 가능
□ Fair (5-6): 주요 개선 필요
□ Poor (3-4): 대폭 수정 필요
□ Critical (1-2): 재개발 권장

Critical Issues (즉시 해결 필요):
- [구체적 이슈와 해결 방안]

Major Issues (배포 전 해결 권장):
- [구체적 이슈와 해결 방안]

Minor Issues (향후 개선):
- [구체적 이슈와 개선 방향]

Optimization Opportunities:
- [성능/비용/사용성 최적화 기회]
```

이 종합 검증을 통해 전체 시스템이 비즈니스 요구사항을 충족하고 운영 환경에서 안정적으로 동작할 수 있는지 최종 판단하고, 필요한 개선사항을 명확히 식별할 수 있습니다.
```

### 7-2. 최종 승인 및 Go-Live 준비 프롬프트
```
[PREVIOUS_RESULT - 7-1단계 결과]
다음 통합 검증 결과를 바탕으로 최종 승인 및 Go-Live 준비를 수행해주세요:

통합 검증 결과: {7-1단계 전체 검증 결과}

[INPUT_REQUIRED - Go-Live 조건]
- 출시 일정: {목표 출시일}
- 사업적 우선순위: {핵심 기능/전체 기능}
- 위험 허용도: {보수적/중간/적극적}
- 사용자 규모: {초기 사용자 수 예상}
- 비즈니스 영향도: {높음/중간/낮음}

다음 최종 점검을 수행하세요:

**1. Go/No-Go 결정 매트릭스**
```
Go-Live Decision Matrix:

Technical Readiness Score: {점수}/10
□ Core functionality complete (Required: 8+)
□ Performance targets met (Required: 7+)
□ Security requirements satisfied (Required: 9+)
□ Stability verified (Required: 8+)
□ Monitoring/alerting active (Required: 9+)

Process Readiness Score: {점수}/10
□ Deployment pipeline validated (Required: 8+)
□ Team training completed (Required: 7+)
□ Documentation complete (Required: 7+)
□ Support processes ready (Required: 8+)
□ Rollback procedures tested (Required: 9+)

Business Readiness Score: {점수}/10
□ Stakeholder sign-off obtained (Required: 8+)
□ User acceptance testing passed (Required: 8+)
□ Legal/compliance cleared (Required: 9+)
□ Marketing/communication ready (Required: 7+)
□ Success metrics defined (Required: 8+)

Risk Assessment Score: {점수}/10 (Risk Level: High/Medium/Low)
□ Technical risks mitigated (Required: 7+)
□ Business continuity ensured (Required: 8+)
□ Financial impact acceptable (Required: 7+)
□ Operational risks managed (Required: 8+)
□ Contingency plans prepared (Required: 9+)

Overall Go-Live Readiness: {%}
Recommendation: GO / CONDITIONAL GO / NO-GO
```

**2. 위험 분석 및 완화 계획**
```
Risk Analysis & Mitigation:

High Risk Items:
| 위험 요소 | 발생 확률 | 영향도 | 위험 점수 | 완화 방안 | 책임자 | 상태 |
|----------|-----------|--------|-----------|-----------|--------|------|
| [위험1] | High/Med/Low | High/Med/Low | {점수} | [구체적 완화 방안] | [담당자] | ✅/🔄/❌ |
| [위험2] | High/Med/Low | High/Med/Low | {점수} | [구체적 완화 방안] | [담당자] | ✅/🔄/❌ |

Medium Risk Items:
| 위험 요소 | 완화 방안 | 모니터링 계획 | 대응 절차 |
|----------|-----------|---------------|-----------|
| [위험3] | [방안] | [모니터링 방법] | [대응 절차] |
| [위험4] | [방안] | [모니터링 방법] | [대응 절차] |

Contingency Plans:
1. Technical Failure Response:
   - Immediate rollback procedure
   - Emergency hotfix process
   - Escalation contact tree
   - Communication templates

2. Performance Issues:
   - Load balancer configuration
   - Database optimization scripts
   - Cache warming procedures
   - Auto-scaling triggers

3. Security Incidents:
   - Incident response team activation
   - Security isolation procedures
   - Forensic analysis protocol
   - Customer communication plan
```

**3. 출시 전 최종 체크리스트**
```
Pre-Launch Final Checklist:

Technical Verification:
□ All critical bugs resolved
□ Performance benchmarks achieved
□ Security scan passed (0 Critical/High issues)
□ Load testing completed successfully
□ Disaster recovery tested
□ Monitoring dashboards configured
□ Alert rules activated and tested
□ SSL certificates valid and configured
□ DNS settings configured correctly
□ CDN/Load balancer configured

Operational Verification:
□ Production environment provisioned
□ Database migrations tested
□ Data backup procedures verified
□ Monitoring and logging active
□ On-call schedules established
□ Incident response procedures documented
□ Change management process active
□ Service level agreements defined

Business Verification:
□ User acceptance testing signed off
□ Legal and compliance approval
□ Privacy policy and terms updated
□ Customer support team trained
□ Marketing materials reviewed
□ Communication plan activated
□ Success metrics and KPIs defined
□ Rollback criteria established

Team Readiness:
□ All team members trained
□ Runbooks and documentation complete
□ Emergency contact list updated
□ Go-live communication sent
□ Post-launch support schedule confirmed
```

**4. 출시 계획 및 일정**
```
Launch Plan & Timeline:

Launch Strategy: [Big Bang / Phased Rollout / Blue-Green / Canary]

Pre-Launch Phase (D-7 to D-1):
Day -7: Final security scan and penetration testing
Day -5: Load testing and performance validation  
Day -3: Stakeholder final review and sign-off
Day -2: Production environment final setup
Day -1: Go/No-Go meeting and final preparation

Launch Day (D-Day):
Time 00:00: Final system health check
Time 06:00: Database migration (if required)
Time 08:00: Application deployment start
Time 09:00: Health checks and smoke tests
Time 10:00: Traffic switch to new version
Time 11:00: Full system verification
Time 12:00: Go-live announcement
Time 18:00: End-of-day status review

Post-Launch Phase (D+1 to D+7):
Day +1: 24-hour stability monitoring
Day +2: Performance metrics analysis
Day +3: User feedback collection
Day +7: One-week post-launch review

Rollback Triggers:
- Error rate > 1% for 5+ minutes
- Response time > 2 seconds (P95) for 10+ minutes
- Critical functionality failure
- Security incident detected
- Database corruption or data loss
- User complaints exceed threshold
```

**5. 모니터링 및 성공 기준**
```
Launch Monitoring & Success Criteria:

Real-time Monitoring (First 24 hours):
- System availability: Target 99.9%+
- Response time (P95): Target <500ms
- Error rate: Target <0.1%
- Transaction success rate: Target >99.5%
- User satisfaction score: Target >8/10

Week 1 Monitoring:
- Daily active users: Target {목표 수치}
- Feature adoption rate: Target {%}
- Customer support tickets: Target <{수치}/day
- Performance stability: Target maintaining SLA
- Security incidents: Target 0

Success Metrics:
□ Technical KPIs achieved
□ Business objectives met
□ User satisfaction goals reached
□ No critical incidents
□ Team confidence maintained

Escalation Thresholds:
Level 1 (Alert): Minor deviation from targets
Level 2 (Warning): 20% deviation from targets
Level 3 (Critical): SLA breach or system failure
Level 4 (Emergency): Business-critical failure

Communication Channels:
- Real-time: Slack #launch-monitoring
- Hourly: Status email to stakeholders
- Daily: Executive dashboard update
- Weekly: Comprehensive launch report
```

**6. 팀 역할 및 책임**
```
Launch Team Roles & Responsibilities:

Launch Command Center:
- Launch Commander: [이름] - Overall coordination
- Technical Lead: [이름] - System health monitoring
- DevOps Lead: [이름] - Infrastructure and deployment
- Product Manager: [이름] - Business metrics and user experience
- Security Lead: [이름] - Security monitoring
- Communications Lead: [이름] - Stakeholder updates

On-Call Schedule:
시간대별 담당자 및 연락처 정보

Primary On-Call: [이름, 연락처]
Secondary On-Call: [이름, 연락처]
Escalation Manager: [이름, 연락처]

Support Teams:
- Customer Support: Available 24/7 for user issues
- Marketing: Ready for announcements and PR
- Legal: On standby for compliance issues
- Executive: Available for critical decisions

Communication Protocols:
- Green Status: Hourly updates via dashboard
- Yellow Status: 30-minute email updates
- Red Status: Immediate phone/text alerts
- Emergency: Executive escalation within 15 minutes
```

**7. 최종 승인 서명**
```
Final Approval Sign-off:

Technical Approval:
□ Software Architect: _________________ Date: _______
   System design and implementation approved

□ Lead Developer: _________________ Date: _______
   Code quality and functionality verified

□ DevOps Engineer: _________________ Date: _______
   Infrastructure and deployment ready

□ QA Lead: _________________ Date: _______
   Testing complete and quality assured

□ Security Officer: _________________ Date: _______
   Security requirements satisfied

Business Approval:
□ Product Owner: _________________ Date: _______
   Business requirements met

□ Engineering Manager: _________________ Date: _______
   Technical delivery approved

□ Operations Manager: _________________ Date: _______
   Operational readiness confirmed

□ Chief Technology Officer: _________________ Date: _______
   Technology strategy alignment

□ Chief Executive Officer: _________________ Date: _______
   Final business approval

Conditions for Launch:
□ All critical issues resolved
□ Risk mitigation plans activated
□ Emergency procedures tested
□ Communication plan executed
□ Success criteria defined and agreed

Launch Authorization:
Project: [프로젝트명]
Version: [버전]
Target Go-Live Date: [날짜]
Launch Commander: [이름]

Final Decision: GO / NO-GO
Authorized by: _________________ Date: _______
```

**8. 출시 후 계획**
```
Post-Launch Plan:

Week 1: Stabilization
- 24/7 monitoring and support
- Daily performance reviews
- User feedback collection
- Issue triage and resolution
- Metrics analysis and reporting

Week 2-4: Optimization
- Performance tuning based on real usage
- User experience improvements
- Feature usage analysis
- Process optimization
- Knowledge base updates

Month 2-3: Enhancement
- Feature roadmap planning
- Scalability planning
- Team process improvements
- User onboarding optimization
- Success story documentation

Success Review (30 days post-launch):
□ Objectives achieved assessment
□ Lessons learned documentation
□ Process improvement recommendations
□ Team performance recognition
□ Next iteration planning
```


---

## 🎯 프롬프트 사용 가이드

### GitHub Copilot에서의 효과적인 사용법

1. **단계별 순차 실행**: 각 단계를 순서대로 진행하며, 이전 단계의 결과를 다음 단계의 `[PREVIOUS_RESULT]`에 입력

2. **프로젝트 정보 정확 입력**: `[INPUT_REQUIRED]` 섹션에 실제 프로젝트 정보를 구체적으로 입력

3. **결과 검증 및 피드백**: 각 단계 완료 후 검증 단계를 통해 품질 확인 및 개선

4. **반복적 개선**: 검증 결과에 따라 필요시 이전 단계로 돌아가 수정 및 보완

5. **팀 협업**: 각 단계별 결과물을 팀과 공유하여 피드백 수집 및 반영

### 프롬프트 커스터마이징 가이드

- **기술 스택별 조정**: 사용하는 프로그래밍 언어, 프레임워크, 도구에 맞게 프롬프트 내용 수정
- **도메인별 특화**: 비즈니스 도메인 특성에 맞는 요구사항 및 제약사항 반영  
- **조직 표준 적용**: 회사의 개발 표준, 보안 정책, 컴플라이언스 요구사항 통합
- **규모별 조정**: 프로젝트 규모와 팀 크기에 맞는 프로세스 및 도구 선택
