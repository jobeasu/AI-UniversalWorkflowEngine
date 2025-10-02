## 📋 사용법 안내
각 프롬프트의 `[INPUT_REQUIRED]` 섹션에 사용자 입력을 채워넣어 사용하세요.
`[PREVIOUS_RESULT]` 섹션에는 이전 단계의 결과물을 참조하세요.


## 5단계: 개발 환경 구성

### 5-1. 개발 환경 설계 및 계획 프롬프트
```
[PREVIOUS_RESULT - 1-4단계 결과]
다음 프로젝트 정보를 기반으로 통합 개발 환경 구성 계획을 수립해주세요:

프로젝트 아키텍처: {1단계 설계 문서에서 기술 스택 및 아키텍처}
구현된 코드 구조: {2단계에서 구현된 프로젝트 구조}
테스트 환경: {3단계에서 구성된 테스트 구조}

[INPUT_REQUIRED - 환경 요구사항]
- 개발팀 규모: {개발자 수와 역할}
- 개발 OS 환경: {Windows/macOS/Linux/혼재}
- 성능 요구사항: {로컬 환경 성능 기준}
- 보안 요구사항: {네트워크 보안/데이터 보안 수준}
- 협업 도구: {현재 사용 중인 협업 도구}
- AI 에이전트 디버깅: {필요/불필요, 특정 요구사항}

다음 구조로 환경 구성 계획을 수립하세요:

**1. 개발 환경 아키텍처 설계**
```
Development Environment Architecture:

Local Development:
├── IDE: VS Code + Extensions
├── Containerization: Docker Desktop
├── Database: {실제 DB} (Containerized)
├── Cache: {Redis/Memcached} (Containerized)  
├── Message Queue: {RabbitMQ/Kafka} (Containerized)
├── Monitoring: Prometheus + Grafana
├── Logging: ELK Stack (Optional)
└── AI Debugging Agent: Custom Integration

CI/CD Integration:
├── Version Control: Git + {GitHub/GitLab}
├── Automated Testing: {테스트 도구}
├── Code Quality: SonarQube/ESLint
└── Deployment Pipeline: {실제 CI/CD 도구}
```

**2. 필수 구성 요소 정의**
```
Core Components:
1. 애플리케이션 컨테이너
   - Runtime: {Java 17/Node.js 18/Python 3.11}
   - Framework: {Spring Boot/Express/Django}
   - Debug Port: 5005 (Java) / 9229 (Node.js)
   - Hot Reload: 활성화

2. 데이터베이스 컨테이너
   - Engine: {PostgreSQL/MySQL/MongoDB}
   - Version: {실제 버전}
   - Port: {실제 포트}
   - Data Volume: 영속성 보장

3. 캐시 서버
   - Redis: {버전}
   - Configuration: 개발용 설정

4. 모니터링 스택
   - Prometheus: 메트릭 수집
   - Grafana: 시각화 대시보드
   - Jaeger: 분산 트레이싱 (필요시)
```

**3. VS Code 통합 개발 환경**
```
Required Extensions:
- Language Support: {Java Extension Pack/ESLint/Python}
- Docker: Docker Extension
- Database: {PostgreSQL/MySQL} Extension
- Git: GitLens
- Debugging: Debugger for {언어}
- AI: GitHub Copilot
- Code Quality: SonarLint

Workspace Configuration:
- Launch Configuration: 모든 서비스 디버깅
- Tasks: 빌드, 테스트, 배포 자동화
- Settings: 팀 공통 설정
- Snippets: 자주 사용하는 코드 패턴
```

**4. AI 에이전트 디버깅 시스템**
```
AI Debugging Agent Architecture:
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   VS Code       │────│  Debug Bridge   │────│ AI Agent Core   │
│   Extension     │    │                 │    │                 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│ Breakpoint      │    │ Log Analyzer    │    │ Solution        │
│ Context         │    │                 │    │ Generator       │
└─────────────────┘    └─────────────────┘    └─────────────────┘

Capabilities:
- Real-time error detection and analysis
- Intelligent breakpoint suggestions
- Performance bottleneck identification
- Code quality recommendations
- Automated test generation
- Smart refactoring suggestions
```

**5. 컨테이너 오케스트레이션 전략**
```
Docker Compose Services:
- app: 메인 애플리케이션
- db: 데이터베이스
- cache: 캐시 서버
- monitoring: 모니터링 스택
- ai-debugger: AI 디버깅 에이전트

Network Configuration:
- 개발 전용 네트워크
- 서비스 간 통신 최적화
- 외부 접근 포트 매핑
```

**6. 성능 및 리소스 최적화**
```
Resource Allocation:
- 애플리케이션: CPU 2코어, RAM 2GB
- 데이터베이스: CPU 1코어, RAM 1GB  
- 캐시: CPU 0.5코어, RAM 512MB
- 모니터링: CPU 1코어, RAM 1GB

Optimization Strategies:
- 컨테이너 이미지 최적화
- 볼륨 마운트 최적화
- 네트워크 설정 튜닝
- 개발용 설정 분리
```

**7. 보안 및 접근 제어**
```
Security Measures:
- 컨테이너 네트워크 격리
- 환경 변수를 통한 시크릿 관리
- 로컬 개발용 인증서
- 데이터베이스 접근 제어
- AI 에이전트 권한 제한
```

**8. 개발 워크플로우 통합**
```
Development Workflow:
1. 코드 작성 (VS Code)
2. 실시간 디버깅 (AI 지원)
3. 자동 테스트 실행
4. 코드 품질 검사
5. 로컬 배포 테스트
6. Git 커밋 및 푸시
7. CI/CD 파이프라인 트리거
```

이 계획을 바탕으로 개발팀이 효율적으로 협업할 수 있는 통합 환경을 구성할 수 있도록 구체적으로 설계해주세요.
```

### 5-2. 개발 환경 구축 프롬프트
```
[PREVIOUS_RESULT - 5-1단계 결과]
다음 환경 구성 계획에 따라 실제 개발 환경을 구축해주세요:

환경 구성 계획: {5-1단계에서 수립된 전체 계획}

[INPUT_REQUIRED - 구축 조건]
- 현재 개발 환경: {OS 정보, 설치된 도구}
- 특정 버전 요구사항: {특정 도구나 라이브러리 버전}
- 네트워크 제약사항: {방화벽, 프록시 설정}
- 리소스 제약사항: {사용 가능한 CPU/메모리}

다음 순서로 환경을 구축하세요:

**1. Docker Compose 설정**
```yaml
# docker-compose.dev.yml
version: '3.8'

services:
  # 메인 애플리케이션
  app:
    build:
      context: .
      dockerfile: Dockerfile.dev
    container_name: ${PROJECT_NAME:-myapp}_app
    ports:
      - "${APP_PORT:-8080}:8080"
      - "${DEBUG_PORT:-5005}:5005"  # 디버깅 포트
    volumes:
      - ./src:/app/src:cached
      - ./target:/app/target:delegated
      - app_cache:/app/.cache
    environment:
      - SPRING_PROFILES_ACTIVE=dev
      - DATABASE_URL=jdbc:postgresql://db:5432/${DB_NAME:-myapp_dev}
      - REDIS_URL=redis://cache:6379
      - JAVA_TOOL_OPTIONS=-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=*:5005
    depends_on:
      db:
        condition: service_healthy
      cache:
        condition: service_healthy
    networks:
      - dev-network

  # 데이터베이스
  db:
    image: postgres:15-alpine
    container_name: ${PROJECT_NAME:-myapp}_db
    ports:
      - "${DB_PORT:-5432}:5432"
    environment:
      - POSTGRES_DB=${DB_NAME:-myapp_dev}
      - POSTGRES_USER=${DB_USER:-dev_user}
      - POSTGRES_PASSWORD=${DB_PASSWORD:-dev_pass}
      - POSTGRES_INITDB_ARGS=--encoding=UTF-8 --locale=C
    volumes:
      - db_data:/var/lib/postgresql/data
      - ./scripts/init-db.sql:/docker-entrypoint-initdb.d/init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER:-dev_user} -d ${DB_NAME:-myapp_dev}"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - dev-network

  # 캐시 서버
  cache:
    image: redis:7-alpine
    container_name: ${PROJECT_NAME:-myapp}_cache
    ports:
      - "${CACHE_PORT:-6379}:6379"
    command: redis-server --appendonly yes --maxmemory 256mb --maxmemory-policy allkeys-lru
    volumes:
      - cache_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5
    networks:
      - dev-network

  # 모니터링 - Prometheus
  prometheus:
    image: prom/prometheus:latest
    container_name: ${PROJECT_NAME:-myapp}_prometheus
    ports:
      - "${PROMETHEUS_PORT:-9090}:9090"
    volumes:
      - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - prometheus_data:/prometheus
    command:
      - '--config.file=/etc/prometheus/prometheus.yml'
      - '--storage.tsdb.path=/prometheus'
      - '--web.console.libraries=/etc/prometheus/console_libraries'
      - '--web.console.templates=/etc/prometheus/consoles'
      - '--web.enable-lifecycle'
    networks:
      - dev-network

  # 모니터링 - Grafana
  grafana:
    image: grafana/grafana:latest
    container_name: ${PROJECT_NAME:-myapp}_grafana
    ports:
      - "${GRAFANA_PORT:-3000}:3000"
    environment:
      - GF_SECURITY_ADMIN_USER=${GRAFANA_USER:-admin}
      - GF_SECURITY_ADMIN_PASSWORD=${GRAFANA_PASSWORD:-admin}
      - GF_INSTALL_PLUGINS=grafana-clock-panel,grafana-simple-json-datasource
    volumes:
      - grafana_data:/var/lib/grafana
      - ./monitoring/grafana/dashboards:/etc/grafana/provisioning/dashboards:ro
      - ./monitoring/grafana/datasources:/etc/grafana/provisioning/datasources:ro
    depends_on:
      - prometheus
    networks:
      - dev-network

  # AI 디버깅 에이전트
  ai-debugger:
    build:
      context: ./ai-debugger
      dockerfile: Dockerfile
    container_name: ${PROJECT_NAME:-myapp}_ai_debugger
    ports:
      - "${AI_DEBUGGER_PORT:-8888}:8888"
    volumes:
      - ./logs:/app/logs:ro
      - ./src:/app/src:ro
      - ai_debugger_data:/app/data
    environment:
      - LOG_LEVEL=DEBUG
      - OPENAI_API_KEY=${OPENAI_API_KEY}
      - APP_CONTAINER=app
    depends_on:
      - app
    networks:
      - dev-network

volumes:
  db_data:
    driver: local
  cache_data:
    driver: local
  prometheus_data:
    driver: local
  grafana_data:
    driver: local
  ai_debugger_data:
    driver: local
  app_cache:
    driver: local

networks:
  dev-network:
    driver: bridge
    ipam:
      config:
        - subnet: 172.20.0.0/16
```

**2. 환경 변수 설정**
```bash
# .env.dev
PROJECT_NAME=myapp
APP_PORT=8080
DEBUG_PORT=5005
DB_PORT=5432
DB_NAME=myapp_dev
DB_USER=dev_user
DB_PASSWORD=dev_pass
CACHE_PORT=6379
PROMETHEUS_PORT=9090
GRAFANA_PORT=3000
GRAFANA_USER=admin
GRAFANA_PASSWORD=admin
AI_DEBUGGER_PORT=8888

# Optional: OpenAI API Key for AI Debugger
OPENAI_API_KEY=your_openai_api_key_here
```

**3. VS Code 워크스페이스 설정**
```json
// .vscode/settings.json
{
    "java.configuration.updateBuildConfiguration": "automatic",
    "java.debug.settings.hotCodeReplace": "auto",
    "java.debug.settings.enableRunDebugCodeLens": true,
    "files.watcherExclude": {
        "**/target/**": true,
        "**/node_modules/**": true
    },
    "docker.containers.groupBy": "Compose Project Name",
    "docker.commands.build": "docker-compose -f docker-compose.dev.yml build",
    "docker.commands.up": "docker-compose -f docker-compose.dev.yml up -d",
    "git.autofetch": true,
    "editor.formatOnSave": true,
    "editor.codeActionsOnSave": {
        "source.organizeImports": true
    }
}

// .vscode/launch.json
{
    "version": "0.2.0",
    "configurations": [
        {
            "type": "java",
            "name": "Debug Spring Boot App",
            "request": "attach",
            "hostName": "localhost",
            "port": 5005,
            "projectName": "myapp"
        },
        {
            "type": "node",
            "name": "Debug Node.js App",
            "request": "attach",
            "port": 9229,
            "localRoot": "${workspaceFolder}/src",
            "remoteRoot": "/app/src",
            "skipFiles": ["<node_internals>/**"]
        }
    ]
}

// .vscode/tasks.json
{
    "version": "2.0.0",
    "tasks": [
        {
            "label": "Start Dev Environment",
            "type": "shell",
            "command": "docker-compose",
            "args": ["-f", "docker-compose.dev.yml", "up", "-d"],
            "group": "build",
            "presentation": {
                "echo": true,
                "reveal": "always",
                "focus": false,
                "panel": "shared"
            }
        },
        {
            "label": "Stop Dev Environment",
            "type": "shell",
            "command": "docker-compose",
            "args": ["-f", "docker-compose.dev.yml", "down"],
            "group": "build"
        },
        {
            "label": "Run Tests",
            "type": "shell",
            "command": "./mvnw",
            "args": ["test"],
            "group": "test",
            "presentation": {
                "echo": true,
                "reveal": "always",
                "focus": false,
                "panel": "shared"
            }
        },
        {
            "label": "Build and Restart App",
            "type": "shell",
            "command": "docker-compose",
            "args": ["-f", "docker-compose.dev.yml", "restart", "app"],
            "group": "build",
            "dependsOn": "Run Tests"
        }
    ]
}
```

**4. AI 디버깅 에이전트 구현**
```python
# ai-debugger/app.py
import asyncio
import json
import logging
from datetime import datetime
from typing import Dict, List, Optional
from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
import docker
import openai
from pydantic import BaseModel

app = FastAPI(title="AI Debugging Agent")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class DebugContext(BaseModel):
    timestamp: datetime
    level: str
    message: str
    stack_trace: Optional[str] = None
    variables: Optional[Dict] = None
    breakpoint_location: Optional[str] = None

class AIDebugger:
    def __init__(self):
        self.docker_client = docker.from_env()
        self.active_sessions = {}
        
    async def analyze_error(self, context: DebugContext) -> Dict:
        """AI 기반 오류 분석"""
        prompt = f"""
        다음 오류를 분석하고 해결 방안을 제시해주세요:
        
        시간: {context.timestamp}
        레벨: {context.level}
        메시지: {context.message}
        스택 트레이스: {context.stack_trace}
        변수 상태: {context.variables}
        
        다음 형식으로 응답해주세요:
        1. 문제 분석
        2. 원인 추정
        3. 해결 방안
        4. 예방 조치
        """
        
        try:
            response = await openai.ChatCompletion.acreate(
                model="gpt-4",
                messages=[{"role": "user", "content": prompt}],
                max_tokens=1000
            )
            
            return {
                "analysis": response.choices[0].message.content,
                "confidence": 0.85,
                "suggestions": [
                    "코드 수정 제안",
                    "디버깅 포인트 추천",
                    "테스트 케이스 추가"
                ]
            }
        except Exception as e:
            return {
                "analysis": f"AI 분석 중 오류 발생: {str(e)}",
                "confidence": 0.0,
                "suggestions": ["수동 디버깅 권장"]
            }
    
    async def monitor_logs(self):
        """실시간 로그 모니터링"""
        try:
            app_container = self.docker_client.containers.get("myapp_app")
            
            for log_line in app_container.logs(stream=True, follow=True):
                log_data = log_line.decode('utf-8').strip()
                
                # 오류 패턴 감지
                if any(keyword in log_data.lower() for keyword in ['error', 'exception', 'failed']):
                    context = DebugContext(
                        timestamp=datetime.now(),
                        level='ERROR',
                        message=log_data
                    )
                    
                    analysis = await self.analyze_error(context)
                    
                    # VS Code로 결과 전송
                    await self.send_to_vscode(analysis)
                    
        except Exception as e:
            logging.error(f"로그 모니터링 오류: {e}")
    
    async def send_to_vscode(self, analysis: Dict):
        """VS Code 확장으로 분석 결과 전송"""
        # WebSocket을 통해 VS Code 확장과 통신
        pass

debugger = AIDebugger()

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_text()
            message = json.loads(data)
            
            if message["type"] == "debug_request":
                context = DebugContext(**message["data"])
                analysis = await debugger.analyze_error(context)
                
                await websocket.send_text(json.dumps({
                    "type": "debug_response",
                    "data": analysis
                }))
    except Exception as e:
        logging.error(f"WebSocket 오류: {e}")

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(debugger.monitor_logs())

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8888)
```

**5. 모니터링 설정**
```yaml
# monitoring/prometheus.yml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'spring-boot-app'
    static_configs:
      - targets: ['app:8080']
    metrics_path: '/actuator/prometheus'
    scrape_interval: 10s

  - job_name: 'redis'
    static_configs:
      - targets: ['cache:6379']

  - job_name: 'postgres'
    static_configs:
      - targets: ['db:5432']
```

**6. 초기화 스크립트**
```bash
#!/bin/bash
# scripts/setup-dev-env.sh

echo "🚀 개발 환경 설정을 시작합니다..."

# 환경 변수 파일 확인
if [ ! -f .env.dev ]; then
    echo "❌ .env.dev 파일이 없습니다. 생성해주세요."
    exit 1
fi

# Docker Desktop 실행 확인
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker Desktop이 실행되지 않았습니다."
    exit 1
fi

# 개발 환경 시작
echo "📦 컨테이너를 시작합니다..."
docker-compose -f docker-compose.dev.yml up -d

# 서비스 헬스체크
echo "🔍 서비스 상태를 확인합니다..."
sleep 30

services=("app:8080" "db:5432" "cache:6379" "prometheus:9090" "grafana:3000")
for service in "${services[@]}"; do
    IFS=':' read -r name port <<< "$service"
    if curl -f http://localhost:$port/health > /dev/null 2>&1 || nc -z localhost $port; then
        echo "✅ $name 서비스가 정상 실행 중입니다 (포트: $port)"
    else
        echo "❌ $name 서비스에 문제가 있습니다 (포트: $port)"
    fi
done

echo "🎉 개발 환경 설정이 완료되었습니다!"
echo "📖 다음 URL에서 서비스에 접근할 수 있습니다:"
echo "   - 애플리케이션: http://localhost:8080"
echo "   - 데이터베이스: localhost:5432"
echo "   - Grafana: http://localhost:3000 (admin/admin)"
echo "   - Prometheus: http://localhost:9090"
echo "   - AI 디버거: http://localhost:8888"
echo ""
echo "🔧 VS Code에서 F5를 눌러 디버깅을 시작하세요!"
```

각 설정 파일과 스크립트를 실제 프로젝트 구조와 기술 스택에 맞게 조정하여 제공해주세요.
```

### 5-3. 개발 환경 검증 및 최적화 프롬프트
```
[PREVIOUS_RESULT - 5-2단계 결과]
다음 구축된 개발 환경을 검증하고 최적화해주세요:

구축된 환경: {5-2단계에서 구축된 모든 설정과 스크립트}

[INPUT_REQUIRED - 검증 조건]
- 테스트 시나리오: {전체 기능 테스트/핵심 기능만/특정 시나리오}
- 성능 기준: {응답시간/메모리사용량/CPU사용률 기준}
- 팀 규모: {실제 개발팀 규모와 역할}
- 사용 패턴: {동시 개발자 수/개발 시간}

다음 검증을 수행하세요:

**1. 환경 구성 완전성 검증**
```
Infrastructure Components Check:
□ Docker Desktop 정상 실행
□ 모든 컨테이너 서비스 실행 상태
□ 네트워크 연결성 확인
□ 볼륨 마운트 정상 동작
□ 포트 포워딩 설정 확인

Service Health Check:
| 서비스 | 상태 | 포트 | 응답시간 | 메모리 사용량 | 이슈 |
|--------|------|------|----------|---------------|------|
| App | ✅/❌ | 8080 | {ms} | {MB} | |
| Database | ✅/❌ | 5432 | {ms} | {MB} | |
| Cache | ✅/❌ | 6379 | {ms} | {MB} | |
| Prometheus | ✅/❌ | 9090 | {ms} | {MB} | |
| Grafana | ✅/❌ | 3000 | {ms} | {MB} | |
| AI Debugger | ✅/❌ | 8888 | {ms} | {MB} | |
```

**2. VS Code 통합 기능 검증**
```
Development Workflow Test:
□ 프로젝트 로드 및 인덱싱 완료
□ 디버거 연결 성공 (포트 5005/9229)
□ 브레이크포인트 설정 및 히트
□ 변수 검사 및 수정 가능
□ 핫 리로드 동작 확인
□ 작업(Tasks) 실행 성공
□ Git 통합 기능 정상
□ 확장 프로그램 로드 완료

Debug Configuration Test:
- Java/Spring Boot 디버깅: {성공/실패}
- Node.js 디버깅: {성공/실패}
- 멀티 서비스 디버깅: {성공/실패}
- AI 에이전트 연동: {성공/실패}
```

**3. AI 디버깅 에이전트 검증**
```
AI Debugger Functionality:
□ 실시간 로그 모니터링 활성화
□ 오류 패턴 감지 정상 동작
□ AI 분석 응답 수신
□ VS Code 통합 메시지 전달
□ 성능 이슈 감지 기능
□ 코드 개선 제안 기능

Test Scenarios:
1. 의도적 예외 발생 → AI 분석 확인
2. 성능 병목 시뮬레이션 → 감지 확인
3. 논리적 오류 삽입 → 제안 확인

AI Analysis Quality:
- 정확성: {점수}/10
- 유용성: {점수}/10
- 응답 속도: {초}
- 개선 제안 품질: {점수}/10
```

**4. 개발 워크플로우 성능 분석**
```
Performance Metrics:
- 환경 시작 시간: {초}
- IDE 로딩 시간: {초}
- 첫 디버그 연결 시간: {초}
- 핫 리로드 응답 시간: {초}
- 테스트 실행 시간: {초}
- 전체 빌드 시간: {초}

Resource Usage Analysis:
- 총 메모리 사용량: {GB}
- CPU 사용률 (평균): {%}
- 디스크 I/O: {MB/s}
- 네트워크 트래픽: {MB/s}

Bottleneck Identification:
- 느린 컴포넌트: [목록]
- 리소스 경합 지점: [목록]
- 최적화 후보: [목록]
```

**5. 다중 개발자 환경 테스트**
```
Concurrent Development Test:
- 동시 개발자 수: {실제 테스트한 수}
- 동시 디버깅 세션: {성공/실패}
- 데이터베이스 동시 접근: {성공/실패}
- 포트 충돌 발생: {있음/없음}
- 컨테이너 리소스 경합: {있음/없음}

Collaboration Features:
□ 공유 데이터베이스 접근
□ 실시간 로그 공유
□ 설정 파일 동기화
□ 환경 변수 관리
□ 버전 호환성 유지
```

**6. 장애 복구 테스트**
```
Failure Scenarios:
1. 컨테이너 크래시 → 자동 재시작 확인
2. 데이터베이스 연결 끊김 → 재연결 확인
3. 메모리 부족 → 그레이스풀 처리 확인
4. 네트워크 장애 → 복구 절차 확인

Recovery Time Analysis:
- 자동 복구 시간: {초}
- 수동 개입 필요 여부: {예/아니오}
- 데이터 손실 여부: {예/아니오}
- 개발 중단 시간: {분}
```

**7. 보안 및 접근 제어 검증**
```
Security Validation:
□ 컨테이너 네트워크 격리 확인
□ 데이터베이스 접근 권한 제한
□ 환경 변수 보안 관리
□ AI 에이전트 권한 제한
□ 로그 민감정보 마스킹
□ 개발 인증서 유효성

Compliance Check:
- 개발 환경 보안 정책 준수
- 데이터 보호 규정 준수
- 접근 로그 기록 여부
```

**8. 최적화 권고사항**
```
Performance Optimization:
| 항목 | 현재 상태 | 개선 방안 | 예상 효과 | 우선순위 |
|------|-----------|-----------|-----------|----------|
| 메모리 사용량 | {현재값} | 컨테이너 메모리 제한 조정 | 30% 감소 | High |
| 시작 시간 | {현재값} | 이미지 크기 최적화 | 50% 단축 | Medium |
| 디버깅 속도 | {현재값} | 디버그 포트 최적화 | 20% 향상 | Low |

Resource Optimization:
- Docker 볼륨 캐시 전략 개선
- 불필요한 서비스 제거
- 리소스 할당 재조정
- 네트워크 설정 튜닝

Development Experience:
- VS Code 설정 최적화
- 자주 사용하는 작업 자동화
- 개발자 온보딩 스크립트 개선
- 문제 해결 가이드 보완
```

**9. 문제점 및 해결 방안**
```
Critical Issues (즉시 해결 필요):
- 문제: [구체적 문제]
- 영향: [개발에 미치는 영향]
- 해결책: [구체적 해결 방법]
- 예상 작업 시간: [시간]

Minor Issues (개선 권장):
- [개선사항 목록과 우선순위]

Known Limitations:
- [환경의 한계점과 대응 방안]
```

**10. 종합 평가 및 승인**
```
Environment Quality Score:
- 안정성: {점수}/10
- 성능: {점수}/10
- 사용성: {점수}/10
- 확장성: {점수}/10
- 유지보수성: {점수}/10

Production Readiness:
□ 개발팀 온보딩 가능
□ 실제 개발 업무 수행 가능
□ 성능 요구사항 충족
□ 보안 기준 충족
□ 운영 환경과 일관성 유지

Next Steps:
1. 팀 온보딩 진행
2. 개발 가이드라인 배포
3. 정기 환경 점검 일정 수립
4. 피드백 수집 및 개선 계획
```

최종적으로 개발 환경이 팀의 생산성을 향상시키고 안정적인 개발을 지원할 수 있는지 종합 평가해주세요.
```

---
