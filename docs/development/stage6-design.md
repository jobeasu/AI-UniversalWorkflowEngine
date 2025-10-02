## 📋 사용법 안내
각 프롬프트의 `[INPUT_REQUIRED]` 섹션에 사용자 입력을 채워넣어 사용하세요.
`[PREVIOUS_RESULT]` 섹션에는 이전 단계의 결과물을 참조하세요.



## 6단계: 빌드 및 배포

### 6-1. CI/CD 파이프라인 설계 프롬프트
```
[PREVIOUS_RESULT - 1-5단계 결과]
다음 프로젝트 정보를 기반으로 완전 자동화된 CI/CD 파이프라인을 설계해주세요:

프로젝트 아키텍처: {1단계 설계 문서 요약}
코드 구조: {2단계 구현 현황}
테스트 전략: {3단계 테스트 현황}
개발 환경: {5단계 환경 구성}

[INPUT_REQUIRED - 배포 요구사항]
- 배포 환경: {개발/스테이징/운영 환경 구성}
- 배포 전략: {블루-그린/롤링/카나리/A-B 테스트}
- CI/CD 플랫폼: {GitHub Actions/GitLab CI/Jenkins/Azure DevOps}
- 인프라: {Kubernetes/Docker Swarm/AWS ECS/VM 기반}
- 보안 요구사항: {SAST/DAST/컨테이너 스캔/의존성 스캔}
- 승인 프로세스: {자동/수동 승인 단계}

다음 구조로 CI/CD 파이프라인을 설계하세요:

**1. 파이프라인 아키텍처 설계**
```
CI/CD Pipeline Architecture:

┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Source Code   │───▶│   CI Pipeline   │───▶│   CD Pipeline   │
│   Repository    │    │                 │    │                 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   - main        │    │   - Build       │    │   - Dev Auto    │
│   - develop     │    │   - Test        │    │   - Stg Manual  │
│   - feature/*   │    │   - Security    │    │   - Prod Manual │
│   - hotfix/*    │    │   - Package     │    │   - Rollback    │
└─────────────────┘    └─────────────────┘    └─────────────────┘

Environments:
Development ←─ Feature Branches (Auto Deploy)
    ↓
Staging ←───── Develop Branch (Auto Deploy + Approval)
    ↓
Production ←── Main Branch (Manual Approval + Blue-Green)
```

**2. CI 파이프라인 상세 설계**
```
Continuous Integration Stages:

Stage 1: Code Quality & Security
├── Checkout Source Code
├── Dependency Vulnerability Scan
├── Static Code Analysis (SonarQube/CodeQL)
├── License Compliance Check
├── Secret Detection
└── Code Coverage Analysis

Stage 2: Build & Package
├── Environment Setup ({Java 17/Node 18/Python 3.11})
├── Dependency Installation
├── Compile/Transpile
├── Unit Tests Execution
├── Integration Tests
├── Package Creation
└── Artifact Signing

Stage 3: Container & Security
├── Docker Image Build
├── Container Security Scan
├── Image Vulnerability Assessment  
├── Container Best Practices Check
├── Multi-architecture Build (ARM64/AMD64)
└── Registry Push with Tags

Stage 4: Acceptance Testing
├── Deploy to Test Environment
├── Smoke Tests
├── API Contract Tests
├── E2E Tests
├── Performance Tests
└── Security Penetration Tests

Quality Gates:
- Code Coverage > 80%
- Security Issues = 0 (Critical/High)
- Performance Regression < 5%
- All Tests Pass Rate = 100%
```

**3. CD 파이프라인 배포 전략**
```
Continuous Deployment Strategies:

Development Environment:
- Trigger: Feature branch push
- Strategy: Direct deployment
- Rollback: Automatic on failure
- Approval: None required

Staging Environment:
- Trigger: Develop branch merge
- Strategy: Blue-Green deployment
- Testing: Full regression suite
- Approval: QA team approval
- Data: Production-like dataset

Production Environment:
- Trigger: Main branch merge
- Strategy: Blue-Green with Canary
- Phases:
  1. Deploy to Green environment
  2. Health checks & smoke tests
  3. Canary release (5% traffic)
  4. Gradual traffic increase (25% → 50% → 100%)
  5. Blue environment cleanup
- Approval: DevOps + Product Owner
- Monitoring: Real-time metrics
- Rollback: Instant traffic switch

Deployment Configuration:
- Zero-downtime deployment
- Database migration handling
- Feature flag integration
- A/B testing support
```

**4. 인프라 as 코드 설계**
```
Infrastructure Components:

Kubernetes Manifests:
├── Namespace configurations
├── Deployment specifications
├── Service definitions
├── Ingress controllers
├── ConfigMaps & Secrets
├── Persistent Volume Claims
├── Network Policies
├── Resource Quotas
└── RBAC configurations

Helm Charts:
├── Application chart
├── Database chart
├── Monitoring stack
├── Logging stack
└── Environment-specific values

Terraform/CloudFormation:
├── VPC & Networking
├── EKS/AKS/GKE cluster
├── RDS/Cloud SQL
├── Load balancers
├── DNS configurations
├── IAM roles & policies
└── Monitoring & alerting
```

**5. 모니터링 및 관측성**
```
Observability Stack:

Metrics (Prometheus):
- Application performance metrics
- Infrastructure resource usage
- Business KPIs
- Custom application metrics

Logging (ELK/Fluent):
- Application logs
- Access logs
- Error logs
- Audit logs

Tracing (Jaeger/Zipkin):
- Request tracing
- Service dependencies
- Performance bottlenecks
- Error propagation

Alerting (AlertManager):
- SLA violations
- Error rate spikes
- Resource exhaustion
- Security incidents

Dashboards (Grafana):
- Real-time system status
- Deployment success rate
- Performance trends
- Business metrics
```

**6. 보안 통합 설계**
```
Security Pipeline Integration:

SAST (Static Analysis):
- SonarQube security rules
- CodeQL analysis
- Custom security linters
- License compliance

DAST (Dynamic Analysis):
- OWASP ZAP scanning
- API security testing
- Authentication/authorization tests
- SQL injection detection

Container Security:
- Base image vulnerability scan
- Runtime security monitoring
- Network policy enforcement
- Secret management

Compliance:
- SOC 2 requirements
- GDPR compliance checks
- PCI DSS validation (if applicable)
- Industry-specific regulations
```

**7. 환경별 구성 관리**
```
Configuration Strategy:

Environment Variables:
- Database connections
- External service URLs
- Feature flags
- Resource limits

Secrets Management:
- API keys (HashiCorp Vault/AWS Secrets)
- Database credentials
- SSL certificates
- OAuth tokens

Configuration Files:
- Application properties
- Logging configurations
- Monitoring settings
- Security policies

GitOps Approach:
- Environment-specific Git repositories
- ArgoCD/Flux for deployment
- Configuration drift detection
- Automated synchronization
```

이 설계를 바탕으로 실제 구현 가능한 CI/CD 파이프라인을 구성할 수 있도록 상세히 설계해주세요.
```

### 6-2. 배포 실행 프롬프트
```
[PREVIOUS_RESULT - 6-1단계 결과]
다음 파이프라인 설계에 따라 실제 CI/CD 시스템을 구현하고 배포를 실행해주세요:

파이프라인 설계: {6-1단계에서 설계된 전체 파이프라인}

[INPUT_REQUIRED - 실행 조건]
- 배포 대상 환경: {개발/스테이징/운영}
- 배포 버전: {v1.0.0 또는 커밋 해시}
- 승인자: {실제 승인자 정보}
- 특별 요구사항: {핫픽스/롤백/카나리 배포/A-B 테스트}
- 모니터링 기간: {배포 후 모니터링 시간}

다음 단계로 CI/CD를 구현하고 실행하세요:

**1. GitHub Actions 워크플로우 구현**
```yaml
# .github/workflows/ci-cd.yml
name: CI/CD Pipeline

on:
  push:
    branches: [main, develop]
    tags: ['v*']
  pull_request:
    branches: [main, develop]

env:
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}
  
jobs:
  # ============================================================================
  # CI Pipeline - Code Quality & Security
  # ============================================================================
  code-quality:
    name: Code Quality & Security
    runs-on: ubuntu-latest
    outputs:
      code-quality-passed: ${{ steps.quality-gate.outputs.passed }}
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v4
        with:
          fetch-depth: 0  # SonarQube requires full history
          
      - name: Setup Java
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'
          cache: maven
          
      - name: Cache SonarQube packages
        uses: actions/cache@v3
        with:
          path: ~/.sonar/cache
          key: ${{ runner.os }}-sonar
          
      - name: Run dependency vulnerability scan
        run: |
          ./mvnw org.owasp:dependency-check-maven:check
          
      - name: Run tests with coverage
        run: |
          ./mvnw clean verify
          
      - name: SonarQube analysis
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
        run: |
          ./mvnw sonar:sonar \
            -Dsonar.projectKey=${{ github.repository_owner }}_${{ github.event.repository.name }} \
            -Dsonar.organization=${{ github.repository_owner }} \
            -Dsonar.host.url=https://sonarcloud.io
            
      - name: Quality Gate Check
        id: quality-gate
        run: |
          # SonarQube Quality Gate 결과 확인
          QUALITY_GATE_STATUS=$(curl -s -u ${{ secrets.SONAR_TOKEN }}: \
            "https://sonarcloud.io/api/qualitygates/project_status?projectKey=${{ github.repository_owner }}_${{ github.event.repository.name }}" \
            | jq -r .projectStatus.status)
            
          if [ "$QUALITY_GATE_STATUS" != "OK" ]; then
            echo "Quality Gate failed: $QUALITY_GATE_STATUS"
            exit 1
          fi
          echo "passed=true" >> $GITHUB_OUTPUT
          
      - name: Upload coverage reports
        uses: codecov/codecov-action@v3
        with:
          file: ./target/site/jacoco/jacoco.xml

  # ============================================================================
  # CI Pipeline - Build & Package
  # ============================================================================
  build:
    name: Build & Package
    runs-on: ubuntu-latest
    needs: code-quality
    if: needs.code-quality.outputs.code-quality-passed == 'true'
    outputs:
      image-tag: ${{ steps.meta.outputs.tags }}
      image-digest: ${{ steps.build.outputs.digest }}
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v4
        
      - name: Setup Java
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'
          cache: maven
          
      - name: Build application
        run: |
          ./mvnw clean package -DskipTests
          
      - name: Setup Docker Buildx
        uses: docker/setup-buildx-action@v3
        
      - name: Login to Container Registry
        uses: docker/login-action@v3
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
          
      - name: Extract metadata
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=ref,event=branch
            type=ref,event=pr
            type=semver,pattern={{version}}
            type=semver,pattern={{major}}.{{minor}}
            type=sha,prefix={{branch}}-
            
      - name: Build and push Docker image
        id: build
        uses: docker/build-push-action@v5
        with:
          context: .
          platforms: linux/amd64,linux/arm64
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
          
      - name: Container security scan
        uses: aquasecurity/trivy-action@master
        with:
          image-ref: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }}
          format: 'sarif'
          output: 'trivy-results.sarif'
          
      - name: Upload security scan results
        uses: github/codeql-action/upload-sarif@v2
        with:
          sarif_file: 'trivy-results.sarif'

  # ============================================================================
  # CI Pipeline - Acceptance Testing
  # ============================================================================
  acceptance-tests:
    name: Acceptance Tests
    runs-on: ubuntu-latest
    needs: build
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: test
          POSTGRES_DB: testdb
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
        ports:
          - 5432:5432
          
    steps:
      - name: Checkout code
        uses: actions/checkout@v4
        
      - name: Setup test environment
        run: |
          docker run -d --name test-app \
            --network host \
            -e SPRING_PROFILES_ACTIVE=test \
            -e DATABASE_URL=jdbc:postgresql://localhost:5432/testdb \
            ${{ needs.build.outputs.image-tag }}
            
      - name: Wait for application startup
        run: |
          timeout 60 bash -c 'until curl -f http://localhost:8080/actuator/health; do sleep 2; done'
          
      - name: Run smoke tests
        run: |
          curl -f http://localhost:8080/actuator/health
          curl -f http://localhost:8080/api/users
          
      - name: Run API contract tests
        run: |
          npm install -g newman
          newman run tests/postman/api-tests.json \
            --environment tests/postman/test-env.json \
            --reporters cli,junit \
            --reporter-junit-export test-results.xml
            
      - name: Run E2E tests
        run: |
          npm ci
          npm run test:e2e
          
      - name: Performance tests
        run: |
          docker run --rm -i \
            --network host \
            grafana/k6 run - < tests/performance/load-test.js

  # ============================================================================
  # CD Pipeline - Deployment
  # ============================================================================
  deploy-dev:
    name: Deploy to Development
    runs-on: ubuntu-latest
    needs: [build, acceptance-tests]
    if: github.ref == 'refs/heads/develop'
    environment:
      name: development
      url: https://dev.myapp.com
      
    steps:
      - name: Deploy to development
        run: |
          kubectl set image deployment/myapp \
            myapp=${{ needs.build.outputs.image-tag }} \
            --namespace=development
            
      - name: Wait for rollout
        run: |
          kubectl rollout status deployment/myapp \
            --namespace=development \
            --timeout=300s
            
      - name: Smoke test deployment
        run: |
          curl -f https://dev.myapp.com/actuator/health

  deploy-staging:
    name: Deploy to Staging
    runs-on: ubuntu-latest
    needs: [build, acceptance-tests]
    if: github.ref == 'refs/heads/develop'
    environment:
      name: staging
      url: https://staging.myapp.com
      
    steps:
      - name: Deploy to staging
        run: |
          # Blue-Green deployment logic
          CURRENT_COLOR=$(kubectl get service myapp-service \
            --namespace=staging \
            -o jsonpath='{.spec.selector.color}')
          NEW_COLOR=$([ "$CURRENT_COLOR" = "blue" ] && echo "green" || echo "blue")
          
          # Deploy to new color
          kubectl set image deployment/myapp-$NEW_COLOR \
            myapp=${{ needs.build.outputs.image-tag }} \
            --namespace=staging
            
          # Wait for deployment
          kubectl rollout status deployment/myapp-$NEW_COLOR \
            --namespace=staging \
            --timeout=300s
            
          # Switch traffic
          kubectl patch service myapp-service \
            --namespace=staging \
            -p '{"spec":{"selector":{"color":"'$NEW_COLOR'"}}}'
            
      - name: Post-deployment verification
        run: |
          sleep 30  # Allow traffic to stabilize
          curl -f https://staging.myapp.com/actuator/health
          curl -f https://staging.myapp.com/api/users

  deploy-production:
    name: Deploy to Production
    runs-on: ubuntu-latest
    needs: [build, acceptance-tests]
    if: github.ref == 'refs/heads/main'
    environment:
      name: production
      url: https://myapp.com
      
    steps:
      - name: Production deployment with canary
        run: |
          # Canary deployment script
          ./scripts/canary-deploy.sh ${{ needs.build.outputs.image-tag }}
          
      - name: Monitor canary metrics
        run: |
          ./scripts/monitor-canary.sh 300  # 5 minutes monitoring
          
      - name: Complete production rollout
        run: |
          ./scripts/complete-rollout.sh

  # ============================================================================
  # Rollback capability
  # ============================================================================
  rollback:
    name: Emergency Rollback
    runs-on: ubuntu-latest
    if: failure() && github.ref == 'refs/heads/main'
    environment:
      name: production
      
    steps:
      - name: Rollback production deployment
        run: |
          kubectl rollout undo deployment/myapp \
            --namespace=production
            
      - name: Verify rollback
        run: |
          kubectl rollout status deployment/myapp \
            --namespace=production \
            --timeout=300s
          curl -f https://myapp.com/actuator/health
```

**2. 배포 스크립트 구현**
```bash
#!/bin/bash
# scripts/canary-deploy.sh

set -e

IMAGE_TAG=$1
NAMESPACE="production"
CANARY_PERCENTAGE=5

echo "🚀 Starting canary deployment for $IMAGE_TAG"

# Deploy canary version
echo "📦 Deploying canary version..."
kubectl set image deployment/myapp-canary \
  myapp=$IMAGE_TAG \
  --namespace=$NAMESPACE

kubectl rollout status deployment/myapp-canary \
  --namespace=$NAMESPACE \
  --timeout=300s

# Configure traffic split
echo "🔀 Configuring traffic split ($CANARY_PERCENTAGE% to canary)..."
kubectl apply -f - <<EOF
apiVersion: networking.istio.io/v1beta1
kind: VirtualService
metadata:
  name: myapp-vs
  namespace: $NAMESPACE
spec:
  hosts:
  - myapp.com
  http:
  - match:
    - headers:
        canary:
          exact: "true"
    route:
    - destination:
        host: myapp-canary-service
  - route:
    - destination:
        host: myapp-service
      weight: $((100 - CANARY_PERCENTAGE))
    - destination:
        host: myapp-canary-service
      weight: $CANARY_PERCENTAGE
EOF

echo "✅ Canary deployment completed"

# Monitor for 5 minutes
echo "📊 Monitoring canary metrics..."
for i in {1..10}; do
  ERROR_RATE=$(curl -s http://prometheus:9090/api/v1/query \
    --data-urlencode 'query=rate(http_requests_total{job="myapp-canary",status=~"5.."}[1m])' \
    | jq -r '.data.result[0].value[1] // "0"')
    
  RESPONSE_TIME=$(curl -s http://prometheus:9090/api/v1/query \
    --data-urlencode 'query=histogram_quantile(0.95, rate(http_request_duration_seconds_bucket{job="myapp-canary"}[1m]))' \
    | jq -r '.data.result[0].value[1] // "0"')
    
  echo "📈 Iteration $i: Error Rate: ${ERROR_RATE}, P95 Response Time: ${RESPONSE_TIME}s"
  
  # Check thresholds
  if (( $(echo "$ERROR_RATE > 0.01" | bc -l) )); then
    echo "❌ Error rate too high: $ERROR_RATE > 0.01"
    exit 1
  fi
  
  if (( $(echo "$RESPONSE_TIME > 2.0" | bc -l) )); then
    echo "❌ Response time too high: $RESPONSE_TIME > 2.0s"
    exit 1
  fi
  
  sleep 30
done

echo "✅ Canary metrics within acceptable range"
```

**3. Kubernetes 배포 매니페스트**
```yaml
# k8s/production/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: myapp
  namespace: production
  labels:
    app: myapp
    version: stable
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  selector:
    matchLabels:
      app: myapp
      version: stable
  template:
    metadata:
      labels:
        app: myapp
        version: stable
        color: blue
    spec:
      containers:
      - name: myapp
        image: ghcr.io/myorg/myapp:latest
        ports:
        - containerPort: 8080
          name: http
        - containerPort: 8081
          name: management
        env:
        - name: SPRING_PROFILES_ACTIVE
          value: "production"
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: myapp-secrets
              key: database-url
        resources:
          requests:
            memory: "512Mi"
            cpu: "250m"
          limits:
            memory: "1Gi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /actuator/health/liveness
            port: 8081
          initialDelaySeconds: 30
          periodSeconds: 10
          timeoutSeconds: 5
          failureThreshold: 3
        readinessProbe:
          httpGet:
            path: /actuator/health/readiness
            port: 8081
          initialDelaySeconds: 10
          periodSeconds: 5
          timeoutSeconds: 3
          failureThreshold: 3
        securityContext:
          runAsNonRoot: true
          runAsUser: 1000
          allowPrivilegeEscalation: false
          readOnlyRootFilesystem: true
          capabilities:
            drop:
              - ALL
        volumeMounts:
        - name: tmp-volume
          mountPath: /tmp
        - name: cache-volume
          mountPath: /app/cache
      volumes:
      - name: tmp-volume
        emptyDir: {}
      - name: cache-volume
        emptyDir: {}
      nodeSelector:
        kubernetes.io/arch: amd64
      tolerations:
      - key: "app"
        operator: "Equal"
        value: "myapp"
        effect: "NoSchedule"

---
# Canary Deployment
apiVersion: apps/v1
kind: Deployment
metadata:
  name: myapp-canary
  namespace: production
  labels:
    app: myapp
    version: canary
spec:
  replicas: 1
  selector:
    matchLabels:
      app: myapp
      version: canary
  template:
    metadata:
      labels:
        app: myapp
        version: canary
        color: green
    spec:
      containers:
      - name: myapp
        image: ghcr.io/myorg/myapp:canary
        ports:
        - containerPort: 8080
        env:
        - name: SPRING_PROFILES_ACTIVE
          value: "production,canary"
        resources:
          requests:
            memory: "512Mi"
            cpu: "250m"
          limits:
            memory: "1Gi"
            cpu: "500m"
```

**4. 모니터링 및 알림 설정**
```yaml
# monitoring/alerts.yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: myapp-alerts
  namespace: production
spec:
  groups:
  - name: myapp.deployment
    rules:
    - alert: DeploymentFailed
      expr: |
        kube_deployment_status_replicas_available{deployment="myapp",namespace="production"} 
        < kube_deployment_spec_replicas{deployment="myapp",namespace="production"}
      for: 5m
      labels:
        severity: critical
        team: platform
      annotations:
        summary: "MyApp deployment has failed"
        description: "Deployment {{ $labels.deployment }} in {{ $labels.namespace }} has {{ $value }} available replicas out of {{ $labels.replicas }} desired."
        
    - alert: HighErrorRate
      expr: |
        rate(http_requests_total{job="myapp",status=~"5.."}[5m]) > 0.01
      for: 2m
      labels:
        severity: warning
        team: platform
      annotations:
        summary: "High error rate detected"
        description: "Error rate is {{ $value | humanizePercentage }} for the last 5 minutes."
        
    - alert: HighResponseTime
      expr: |
        histogram_quantile(0.95, rate(http_request_duration_seconds_bucket{job="myapp"}[5m])) > 2
      for: 3m
      labels:
        severity: warning
        team: platform
      annotations:
        summary: "High response time detected"
        description: "95th percentile response time is {{ $value }}s for the last 5 minutes."

    - alert: CanaryMetricsAnomaly
      expr: |
        (
          rate(http_requests_total{job="myapp-canary",status=~"5.."}[5m]) -
          rate(http_requests_total{job="myapp",status=~"5.."}[5m])
        ) > 0.005
      for: 1m
      labels:
        severity: critical
        team: platform
      annotations:
        summary: "Canary deployment showing higher error rate"
        description: "Canary error rate is {{ $value | humanizePercentage }} higher than stable version."
```

**5. 배포 검증 스크립트**
```bash
#!/bin/bash
# scripts/verify-deployment.sh

set -e

ENVIRONMENT=$1
VERSION=$2
NAMESPACE=$ENVIRONMENT

echo "🔍 Verifying deployment in $ENVIRONMENT environment"

# Health check
echo "📋 Performing health checks..."
HEALTH_ENDPOINT="https://$ENVIRONMENT.myapp.com/actuator/health"
if [ "$ENVIRONMENT" = "production" ]; then
    HEALTH_ENDPOINT="https://myapp.com/actuator/health"
fi

MAX_RETRIES=30
RETRY_COUNT=0

while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
    if curl -f -s $HEALTH_ENDPOINT > /dev/null; then
        echo "✅ Health check passed"
        break
    fi
    
    RETRY_COUNT=$((RETRY_COUNT + 1))
    echo "⏳ Health check failed, retrying ($RETRY_COUNT/$MAX_RETRIES)..."
    sleep 10
done

if [ $RETRY_COUNT -eq $MAX_RETRIES ]; then
    echo "❌ Health check failed after $MAX_RETRIES attempts"
    exit 1
fi

# Verify deployment version
echo "🏷️  Verifying deployment version..."
DEPLOYED_VERSION=$(kubectl get deployment myapp \
    --namespace=$NAMESPACE \
    -o jsonpath='{.spec.template.spec.containers[0].image}' \
    | cut -d':' -f2)

if [ "$DEPLOYED_VERSION" != "$VERSION" ]; then
    echo "❌ Version mismatch: expected $VERSION, got $DEPLOYED_VERSION"
    exit 1
fi

echo "✅ Version verification passed: $DEPLOYED_VERSION"

# Check pod status
echo "🚀 Checking pod status..."
READY_PODS=$(kubectl get deployment myapp \
    --namespace=$NAMESPACE \
    -o jsonpath='{.status.readyReplicas}')
DESIRED_PODS=$(kubectl get deployment myapp \
    --namespace=$NAMESPACE \
    -o jsonpath='{.spec.replicas}')

if [ "$READY_PODS" != "$DESIRED_PODS" ]; then
    echo "❌ Pod readiness check failed: $READY_PODS/$DESIRED_PODS ready"
    exit 1
fi

echo "✅ All pods are ready: $READY_PODS/$DESIRED_PODS"

# API functionality test
echo "🧪 Testing API functionality..."
API_ENDPOINT="https://$ENVIRONMENT.myapp.com/api/users"
if [ "$ENVIRONMENT" = "production" ]; then
    API_ENDPOINT="https://myapp.com/api/users"
fi

if ! curl -f -s -H "Accept: application/json" $API_ENDPOINT > /dev/null; then
    echo "❌ API functionality test failed"
    exit 1
fi

echo "✅ API functionality test passed"

# Performance baseline check
echo "📊 Running performance baseline check..."
RESPONSE_TIME=$(curl -w "%{time_total}" -s -o /dev/null $HEALTH_ENDPOINT)
if (( $(echo "$RESPONSE_TIME > 2.0" | bc -l) )); then
    echo "⚠️  Warning: Response time is high: ${RESPONSE_TIME}s"
else
    echo "✅ Response time is acceptable: ${RESPONSE_TIME}s"
fi

echo "🎉 Deployment verification completed successfully!"
```

**6. 롤백 스크립트**
```bash
#!/bin/bash
# scripts/emergency-rollback.sh

set -e

ENVIRONMENT=$1
NAMESPACE=$ENVIRONMENT

echo "🚨 Initiating emergency rollback for $ENVIRONMENT environment"

# Get current and previous revision
CURRENT_REVISION=$(kubectl rollout history deployment/myapp \
    --namespace=$NAMESPACE \
    --no-headers | tail -1 | awk '{print $1}')
PREVIOUS_REVISION=$((CURRENT_REVISION - 1))

echo "📋 Current revision: $CURRENT_REVISION"
echo "📋 Rolling back to revision: $PREVIOUS_REVISION"

# Perform rollback
echo "🔄 Executing rollback..."
kubectl rollout undo deployment/myapp \
    --namespace=$NAMESPACE \
    --to-revision=$PREVIOUS_REVISION

# Wait for rollback to complete
echo "⏳ Waiting for rollback to complete..."
kubectl rollout status deployment/myapp \
    --namespace=$NAMESPACE \
    --timeout=300s

# Verify rollback
echo "🔍 Verifying rollback..."
NEW_REVISION=$(kubectl rollout history deployment/myapp \
    --namespace=$NAMESPACE \
    --no-headers | tail -1 | awk '{print $1}')

if [ "$NEW_REVISION" -eq "$((CURRENT_REVISION + 1))" ]; then
    echo "✅ Rollback completed successfully to revision $PREVIOUS_REVISION"
else
    echo "❌ Rollback verification failed"
    exit 1
fi

# Health check after rollback
echo "🏥 Performing post-rollback health check..."
HEALTH_ENDPOINT="https://$ENVIRONMENT.myapp.com/actuator/health"
if [ "$ENVIRONMENT" = "production" ]; then
    HEALTH_ENDPOINT="https://myapp.com/actuator/health"
fi

sleep 30  # Allow pods to stabilize

if curl -f -s $HEALTH_ENDPOINT > /dev/null; then
    echo "✅ Post-rollback health check passed"
else
    echo "❌ Post-rollback health check failed"
    exit 1
fi

# Send notification
curl -X POST $SLACK_WEBHOOK_URL \
    -H 'Content-type: application/json' \
    --data "{
        \"text\": \"🚨 Emergency rollback completed for $ENVIRONMENT environment\",
        \"attachments\": [
            {
                \"color\": \"warning\",
                \"fields\": [
                    {
                        \"title\": \"Environment\",
                        \"value\": \"$ENVIRONMENT\",
                        \"short\": true
                    },
                    {
                        \"title\": \"Rolled back from\",
                        \"value\": \"Revision $CURRENT_REVISION\",
                        \"short\": true
                    },
                    {
                        \"title\": \"Rolled back to\",
                        \"value\": \"Revision $PREVIOUS_REVISION\",
                        \"short\": true
                    }
                ]
            }
        ]
    }"

echo "🎉 Emergency rollback completed and verified!"
```

실제 배포를 실행할 때는 다음 명령어들을 사용하세요:

```bash
# 개발 환경 배포
git push origin develop

# 스테이징 환경 배포 (develop → staging)
git checkout develop
git pull origin develop
git push origin develop

# 운영 환경 배포 (main branch)
git checkout main
git merge develop
git push origin main

# 긴급 롤백
./scripts/emergency-rollback.sh production

# 배포 상태 확인
kubectl get deployments -n production
kubectl get pods -n production
./scripts/verify-deployment.sh production v1.2.3
```

이 구현을 통해 완전히 자동화된 CI/CD 파이프라인이 구축되어 안전하고 신뢰할 수 있는 배포가 가능합니다.
```

### 6-3. 배포 검증 및 최종 확인 프롬프트
```
[PREVIOUS_RESULT - 6-2단계 결과]
다음 구현된 CI/CD 시스템을 검증하고 최종 확인을 수행해주세요:

구현된 CI/CD 시스템: {6-2단계에서 구현된 모든 파이프라인과 스크립트}

[INPUT_REQUIRED - 검증 조건]
- 검증 환경: {개발/스테이징/운영/전체}
- 테스트 시나리오: {정상 배포/실패 시나리오/롤백 테스트/성능 테스트}
- 검증 기준: {배포 시간/성공률/복구 시간/품질 게이트}
- 모니터링 기간: {실시간/24시간/1주일}

다음 검증을 종합적으로 수행하세요:

**1. CI/CD 파이프라인 기능 검증**
```
Pipeline Component Verification:

Source Control Integration:
□ Git webhook 트리거 정상 동작
□ 브랜치별 파이프라인 실행 확인
□ Pull Request 자동 빌드 검증
□ 태그 기반 릴리스 파이프라인 확인

CI Pipeline Stages:
| Stage | 실행 시간 | 성공률(%) | 오류 감지율 | 상태 |
|-------|-----------|-----------|-------------|------|
| Code Quality | {시간} | {%} | {%} | ✅/❌ |
| Security Scan | {시간} | {%} | {%} | ✅/❌ |
| Unit Tests | {시간} | {%} | {%} | ✅/❌ |
| Integration Tests | {시간} | {%} | {%} | ✅/❌ |
| Container Build | {시간} | {%} | {%} | ✅/❌ |
| E2E Tests | {시간} | {%} | {%} | ✅/❌ |

CD Pipeline Verification:
□ 환경별 자동 배포 성공
□ Blue-Green 배포 정상 동작
□ Canary 배포 트래픽 분산 확인
□ 롤백 메커니즘 정상 동작
□ 승인 워크플로우 정상 처리
```

**2. 배포 프로세스 품질 검증**
```
Deployment Quality Metrics:

배포 성공률:
- 개발 환경: {%} (목표: 95%+)
- 스테이징 환경: {%} (목표: 98%+)
- 운영 환경: {%} (목표: 99%+)

배포 시간 분석:
- 전체 파이프라인: {분} (목표: 30분 이내)
- CI 단계: {분} (목표: 15분 이내)
- CD 단계: {분} (목표: 15분 이내)
- 운영 배포: {분} (목표: 10분 이내)

Zero-Downtime 검증:
□ 배포 중 서비스 가용성 100% 유지
□ 사용자 세션 유지 확인
□ 데이터베이스 마이그레이션 무중단 처리
□ 로드밸런서 헬스체크 정상 동작

Canary 배포 검증:
- 트래픽 분산 정확도: {%}
- 메트릭 기반 자동 판단: ✅/❌
- 자동 롤백 트리거: ✅/❌
- 점진적 트래픽 증가: ✅/❌
```

**3. 보안 및 컴플라이언스 검증**
```
Security Pipeline Integration:

SAST (Static Analysis):
□ 코드 보안 취약점 0개 (Critical/High)
□ 의존성 취약점 검사 통과
□ 라이선스 컴플라이언스 확인
□ 시크릿 노출 검사 통과

DAST (Dynamic Analysis):
□ 실행 시간 보안 테스트 통과
□ API 보안 검증 완료
□ 인증/인가 테스트 성공
□ OWASP Top 10 취약점 검사 통과

Container Security:
□ 기본 이미지 취약점 검사 통과
□ 컨테이너 설정 보안 검증
□ 네트워크 정책 적용 확인
□ 런타임 보안 모니터링 활성화

Compliance Verification:
□ SOC 2 요구사항 충족
□ 감사 로그 수집 및 보관
□ 데이터 암호화 적용 확인
□ 접근 권한 관리 검증
```

**4. 모니터링 및 관측성 검증**
```
Observability Stack Verification:

Metrics Collection:
□ 애플리케이션 메트릭 수집 정상
□ 인프라 메트릭 수집 정상
□ 비즈니스 메트릭 수집 정상
□ SLA/SLO 메트릭 추적 활성화

Logging System:
□ 모든 환경 로그 수집 정상
□ 로그 검색 및 분석 가능
□ 에러 로그 자동 알림 설정
□ 로그 보관 정책 적용

Distributed Tracing:
□ 서비스 간 트레이싱 정상
□ 성능 병목 지점 식별 가능
□ 에러 전파 경로 추적 가능
□ 대시보드 시각화 완료

Alert Management:
| Alert Type | 설정 완료 | 테스트 결과 | 응답 시간 | 상태 |
|------------|-----------|-------------|-----------|------|
| Deployment Failed | ✅ | 정상 트리거 | {분} | ✅ |
| High Error Rate | ✅ | 정상 트리거 | {분} | ✅ |
| High Response Time | ✅ | 정상 트리거 | {분} | ✅ |
| Canary Anomaly | ✅ | 정상 트리거 | {분} | ✅ |
| Resource Exhaustion | ✅ | 정상 트리거 | {분} | ✅ |
```

**5. 장애 복구 및 복원력 테스트**
```
Disaster Recovery Testing:

Rollback Scenarios:
1. 자동 롤백 (헬스체크 실패)
   - 감지 시간: {분}
   - 롤백 완료 시간: {분}
   - 서비스 복구 시간: {분}
   - 결과: ✅/❌

2. 수동 롤백 (비즈니스 이슈)
   - 의사결정 시간: {분}
   - 롤백 실행 시간: {분}
   - 완전 복구 시간: {분}
   - 결과: ✅/❌

3. 응급 핫픽스 배포
   - 핫픽스 파이프라인 시간: {분}
   - 우선순위 처리: ✅/❌
   - 검증 프로세스 간소화: ✅/❌
   - 결과: ✅/❌

Infrastructure Resilience:
□ 노드 장애 시 자동 복구
□ 데이터베이스 장애 조치
□ 네트워크 분할 대응
□ 스토리지 장애 복구

Data Consistency:
□ 롤백 시 데이터 일관성 유지
□ 트랜잭션 무결성 보장
□ 백업 및 복원 프로세스 검증
□ 마이그레이션 롤백 테스트
```

**6. 성능 및 확장성 검증**
```
Performance Analysis:

Load Testing Results:
- 동시 사용자: {명} (목표: {목표값})
- 응답 시간 (P95): {ms} (목표: <500ms)
- 처리량 (RPS): {요청/초} (목표: >{목표값})
- 에러율: {%} (목표: <0.1%)

Scalability Testing:
□ 수평 확장 자동 동작 확인
□ 로드밸런싱 정상 분산
□ 데이터베이스 연결 풀 최적화
□ 캐시 효율성 검증

Resource Optimization:
- CPU 사용률: {%} (권장: 60-80%)
- 메모리 사용률: {%} (권장: 70-85%)
- 네트워크 대역폭: {%} (권장: <80%)
- 스토리지 I/O: {IOPS} (임계값: {값})

Deployment Performance:
- 배포 중 성능 영향: {%} (목표: <5%)
- 신규 인스턴스 준비 시간: {초}
- 트래픽 전환 완료 시간: {초}
- 전체 배포 영향도: {점수}/10
```

**7. 사용자 경험 및 비즈니스 영향 분석**
```
User Experience Metrics:

서비스 품질:
- 가용성 (Uptime): {%} (SLA: 99.9%)
- 평균 응답 시간: {ms}
- 에러율: {%}
- 사용자 만족도: {점수}/10

Business Continuity:
□ 배포 중 비즈니스 중단 없음
□ 데이터 손실 방지 확인
□ 매출 영향 최소화
□ 고객 서비스 연속성 유지

Feature Delivery:
- 기능 배포 빈도: {회/주}
- 배포 후 버그 발견율: {%}
- 피드백 반영 시간: {일}
- 개발 생산성 향상: {%}
```

**8. 팀 및 프로세스 효율성 평가**
```
Development Team Efficiency:

Deployment Confidence:
- 개발자 배포 신뢰도: {점수}/10
- 운영팀 만족도: {점수}/10
- 장애 대응 시간 단축: {%}
- 수동 작업 감소: {%}

Process Improvement:
□ 배포 프로세스 표준화 완료
□ 문서화 및 지식 공유 활성화
□ 자동화를 통한 휴먼 에러 감소
□ 지속적 개선 프로세스 확립

Knowledge Transfer:
□ 팀 온보딩 시간 단축
□ 배포 관련 교육 완료
□ 장애 대응 플레이북 활용
□ 모범 사례 공유 활성화
```

**9. 종합 평가 및 개선 계획**
```
Overall Assessment:

품질 점수:
- CI/CD 파이프라인 품질: {점수}/10
- 배포 안정성: {점수}/10
- 보안 및 컴플라이언스: {점수}/10
- 모니터링 및 관측성: {점수}/10
- 장애 복구 능력: {점수}/10
- 성능 및 확장성: {점수}/10

Production Readiness Checklist:
□ 모든 환경에서 안정적 동작
□ 보안 요구사항 완전 충족
□ 모니터링 및 알림 완벽 구성
□ 롤백 및 복구 프로세스 검증
□ 팀 교육 및 문서화 완료
□ 비즈니스 연속성 보장

Improvement Roadmap:
**즉시 개선 (Critical):**
- [구체적 개선사항과 일정]

**단기 개선 (1-3개월):**
- [개선사항과 우선순위]

**중장기 개선 (3-6개월):**
- [전략적 개선사항]

Success Criteria Met:
□ 배포 시간 목표 달성
□ 안정성 목표 달성  
□ 보안 기준 충족
□ 팀 생산성 향상
□ 비즈니스 가치 창출
```

**10. 최종 승인 및 Go-Live 결정**
```
Go-Live Decision Matrix:

Technical Readiness: ✅/❌
- All systems operational
- Performance targets met
- Security validated
- Monitoring active

Process Readiness: ✅/❌
- Team trained
- Documentation complete
- Support processes ready
- Escalation procedures defined

Business Readiness: ✅/❌
- Stakeholder approval
- Risk assessment complete
- Communication plan ready
- Success metrics defined

Final Recommendation:
□ GO - 운영 환경 배포 승인
□ NO-GO - 추가 개선 후 재검토

승인자 사인오프:
- 개발팀 리드: ___________
- DevOps 팀 리드: ___________  
- 보안팀: ___________
- 운영팀: ___________
- 제품 책임자: ___________

Go-Live Date: {YYYY-MM-DD}
```

이 종합적인 검증을 통해 CI/CD 시스템이 운영 환경에서 안전하고 효율적으로 동작할 수 있는지 최종 확인하고, 필요한 개선사항을 식별하여 완성도 높은 배포 파이프라인을 구축할 수 있습니다.
```

---
