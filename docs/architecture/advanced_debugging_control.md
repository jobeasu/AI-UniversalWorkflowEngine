# 고급 디버깅 및 실시간 제어 시스템

## 1. 통합 디버깅 아키텍처

### 1.1 다층 디버깅 시스템

```mermaid
graph TB
    %% 디버깅 제어 센터
    subgraph "Debug Control Center"
        DEBUG_ORCHESTRATOR[Debug Orchestrator<br/>디버깅 총괄 제어]
        DEBUG_SESSION_MGR[Debug Session Manager<br/>세션 관리]
        BREAKPOINT_CONTROLLER[Breakpoint Controller<br/>브레이크포인트 제어]
        WATCH_MANAGER[Watch Manager<br/>감시 변수 관리]
        
        DEBUG_ORCHESTRATOR --> DEBUG_SESSION_MGR
        DEBUG_ORCHESTRATOR --> BREAKPOINT_CONTROLLER
        DEBUG_ORCHESTRATOR --> WATCH_MANAGER
    end
    
    %% 워크플로우 레벨 디버깅
    subgraph "Workflow-Level Debugging"
        WF_DEBUGGER[Workflow Debugger<br/>워크플로우 디버거]
        FLOW_TRACER[Flow Tracer<br/>플로우 추적기]
        STATE_INSPECTOR[State Inspector<br/>상태 검사기]
        DEPENDENCY_ANALYZER[Dependency Analyzer<br/>의존성 분석기]
        EXECUTION_TIMELINE[Execution Timeline<br/>실행 타임라인]
        
        WF_DEBUGGER --> FLOW_TRACER
        WF_DEBUGGER --> STATE_INSPECTOR
        WF_DEBUGGER --> DEPENDENCY_ANALYZER
        WF_DEBUGGER --> EXECUTION_TIMELINE
    end
    
    %% 태스크 레벨 디버깅
    subgraph "Task-Level Debugging"
        TASK_DEBUGGER[Task Debugger<br/>태스크 디버거]
        COMPONENT_INSPECTOR[Component Inspector<br/>컴포넌트 검사기]
        INPUT_OUTPUT_TRACER[I/O Tracer<br/>입출력 추적기]
        PERFORMANCE_PROFILER[Performance Profiler<br/>성능 프로파일러]
        RESOURCE_MONITOR[Resource Monitor<br/>리소스 모니터]
        
        TASK_DEBUGGER --> COMPONENT_INSPECTOR
        TASK_DEBUGGER --> INPUT_OUTPUT_TRACER
        TASK_DEBUGGER --> PERFORMANCE_PROFILER
        TASK_DEBUGGER --> RESOURCE_MONITOR
    end
    
    %% 실시간 제어 시스템
    subgraph "Real-time Control System"
        RT_CONTROLLER[Real-time Controller<br/>실시간 제어기]
        EXECUTION_CONTROLLER[Execution Controller<br/>실행 제어]
        PARAMETER_INJECTOR[Parameter Injector<br/>매개변수 주입기]
        DYNAMIC_RECONFIGURER[Dynamic Reconfigurer<br/>동적 재구성기]
        HOT_SWAPPER[Hot Swapper<br/>핫 스와핑]
        
        RT_CONTROLLER --> EXECUTION_CONTROLLER
        RT_CONTROLLER --> PARAMETER_INJECTOR
        RT_CONTROLLER --> DYNAMIC_RECONFIGURER
        RT_CONTROLLER --> HOT_SWAPPER
    end
    
    %% 시각화 및 인터랙션
    subgraph "Visualization & Interaction"
        VISUAL_DEBUGGER[Visual Debugger<br/>시각적 디버거]
        INTERACTIVE_CANVAS[Interactive Canvas<br/>상호작용 캔버스]
        REAL_TIME_DASHBOARD[Real-time Dashboard<br/>실시간 대시보드]
        CONTROL_PANEL[Control Panel<br/>제어 패널]
        
        VISUAL_DEBUGGER --> INTERACTIVE_CANVAS
        VISUAL_DEBUGGER --> REAL_TIME_DASHBOARD
        VISUAL_DEBUGGER --> CONTROL_PANEL
    end
    
    %% 연결 관계
    DEBUG_ORCHESTRATOR --> WF_DEBUGGER
    DEBUG_ORCHESTRATOR --> TASK_DEBUGGER
    DEBUG_ORCHESTRATOR --> RT_CONTROLLER
    DEBUG_ORCHESTRATOR --> VISUAL_DEBUGGER
    
    WF_DEBUGGER --> TASK_DEBUGGER
    RT_CONTROLLER --> WF_DEBUGGER
    RT_CONTROLLER --> TASK_DEBUGGER
    
    classDef control fill:#d32f2f,color:#fff,stroke:#f44336,stroke-width:3px
    classDef workflow fill:#1976d2,color:#fff,stroke:#2196f3,stroke-width:2px
    classDef task fill:#388e3c,color:#fff,stroke:#4caf50,stroke-width:2px
    classDef realtime fill:#7b1fa2,color:#fff,stroke:#9c27b0,stroke-width:2px
    classDef visual fill:#f57c00,color:#fff,stroke:#ff9800,stroke-width:2px
    
    class DEBUG_ORCHESTRATOR,DEBUG_SESSION_MGR,BREAKPOINT_CONTROLLER,WATCH_MANAGER control
    class WF_DEBUGGER,FLOW_TRACER,STATE_INSPECTOR,DEPENDENCY_ANALYZER,EXECUTION_TIMELINE workflow
    class TASK_DEBUGGER,COMPONENT_INSPECTOR,INPUT_OUTPUT_TRACER,PERFORMANCE_PROFILER,RESOURCE_MONITOR task
    class RT_CONTROLLER,EXECUTION_CONTROLLER,PARAMETER_INJECTOR,DYNAMIC_RECONFIGURER,HOT_SWAPPER realtime
    class VISUAL_DEBUGGER,INTERACTIVE_CANVAS,REAL_TIME_DASHBOARD,CONTROL_PANEL visual
```

### 2. 상세 디버깅 기능

- **데이터 정확도**: 모든 디버깅 세션에서 상태 추적이 정확해야 하며, 각 연산 이후 데이터 무결성을 검증하는 절차를 수행한다. 자동화된 검증 스크립트와 체크섬 기반 검증을 통해 데이터 오류를 조기에 탐지한다.
- **사용자 경험**: UI는 직관적인 제어와 명확한 피드백을 제공해야 하며, 색상 대비, 키보드 네비게이션 등 접근성 지침을 준수한다. 사용자는 브레이크포인트 설정, 변수 감시, 로그 탐색을 최소 클릭으로 수행할 수 있어야 한다.
- **운영 효율성**: 모니터링과 로깅 파이프라인은 시스템 부하를 최소화하면서도 분석에 필요한 정보를 제공해야 한다. 반복적인 진단 작업은 자동화하고, 메트릭 수집은 샘플링 기반으로 조정하여 성능을 유지한다.

```python
from datetime import datetime

class BreakpointType(Enum):
    STEP_ENTRY = "step_entry"          # 태스크 시작 시점
    STEP_EXIT = "step_exit"            # 태스크 완료 시점
    CONDITIONAL = "conditional"        # 조건부 브레이크포인트
    DATA_CHANGE = "data_change"        # 데이터 변경 시점
    ERROR_OCCURRENCE = "error"         # 오류 발생 시점
    PERFORMANCE_THRESHOLD = "perf"     # 성능 임계값 도달
    RESOURCE_LIMIT = "resource"        # 리소스 한계 도달
    CUSTOM_EVENT = "custom"            # 사용자 정의 이벤트

class AdvancedBreakpoint:
    """고급 브레이크포인트 클래스"""
    
    def __init__(
        self,
        breakpoint_id: str,
        breakpoint_type: BreakpointType,
        target_step: str = None,
        condition: str = None,
        action: Callable = None,
        enabled: bool = True
    ):
        self.id = breakpoint_id
        self.type = breakpoint_type
        self.target_step = target_step
        self.condition = condition
        self.action = action
        self.enabled = enabled
        self.hit_count = 0
        self.created_at = datetime.now()
        
    def should_break(self, execution_context: 'ExecutionContext') -> bool:
        """브레이크포인트 조건 검사"""
        
        if not self.enabled:
            return False
            
        if self.type == BreakpointType.STEP_ENTRY:
            return execution_context.current_step.id == self.target_step
            
        elif self.type == BreakpointType.CONDITIONAL:
            # 조건식 평가
            try:
                return eval(self.condition, {
                    'context': execution_context,
                    'variables': execution_context.variables,
                    'step': execution_context.current_step,
                    'results': execution_context.step_results
                })
            except Exception:
                return False
                
        elif self.type == BreakpointType.DATA_CHANGE:
            # 특정 변수나 데이터의 변경 감지
            return self._detect_data_change(execution_context)
            
        elif self.type == BreakpointType.PERFORMANCE_THRESHOLD:
            # 성능 임계값 검사
            return self._check_performance_threshold(execution_context)
            
        return False
    
    def _detect_data_change(self, context: 'ExecutionContext') -> bool:
        """데이터 변경 감지"""
        # 이전 상태와 현재 상태 비교
        current_hash = context.get_variable_hash(self.target_variable)
        previous_hash = context.get_previous_variable_hash(self.target_variable)
        return current_hash != previous_hash
    
    def _check_performance_threshold(self, context: 'ExecutionContext') -> bool:
        """성능 임계값 검사"""
        current_metrics = context.get_performance_metrics()
        
        # 실행 시간 임계값
        if hasattr(self, 'max_execution_time'):
            if current_metrics.execution_time > self.max_execution_time:
                return True
                
        # 메모리 사용량 임계값
        if hasattr(self, 'max_memory_usage'):
            if current_metrics.memory_usage > self.max_memory_usage:
                return True
                
        return False

class InteractiveDebugSession:
    """상호작용 디버깅 세션"""
    
    def __init__(self, workflow_execution: 'WorkflowExecution'):
        self.execution = workflow_execution
        self.breakpoints: Dict[str, AdvancedBreakpoint] = {}
        self.watch_variables: List[str] = []
        self.step_mode = False
        self.current_step = None
        self.execution_stack = []
        self.variable_history = {}
        
    async def start_debug_session(self):
        """디버깅 세션 시작"""
        self.execution.register_debug_handler(self.handle_debug_event)
        
        # 초기 브레이크포인트 설정
        await self.setup_initial_breakpoints()
        
        # 디버깅 UI 초기화
        await self.initialize_debug_ui()
        
    async def handle_debug_event(self, event: 'DebugEvent'):
        """디버깅 이벤트 처리"""
        
        # 브레이크포인트 검사
        for bp_id, breakpoint in self.breakpoints.items():
            if breakpoint.should_break(event.context):
                await self.trigger_breakpoint(breakpoint, event)
                return
        
        # 스텝 모드 처리
        if self.step_mode:
            await self.handle_step_mode(event)
            
        # 감시 변수 업데이트
        await self.update_watch_variables(event.context)
        
    async def trigger_breakpoint(self, breakpoint: AdvancedBreakpoint, event: 'DebugEvent'):
        """브레이크포인트 트리거"""
        
        breakpoint.hit_count += 1
        
        # 실행 일시 정지
        await self.execution.pause()
        
        # 현재 상태 캡처
        debug_state = self.capture_debug_state(event.context)
        
        # 디버깅 UI 업데이트
        await self.update_debug_ui(debug_state, breakpoint)
        
        # 사용자 상호작용 대기
        await self.wait_for_user_action()
        
    def capture_debug_state(self, context: 'ExecutionContext') -> 'DebugState':
        """현재 디버깅 상태 캡처"""
        
        return DebugState(
            current_step=context.current_step,
            variables=dict(context.variables),
            step_results=dict(context.step_results),
            execution_stack=list(self.execution_stack),
            performance_metrics=context.get_performance_metrics(),
            resource_usage=context.get_resource_usage(),
            timestamp=datetime.now()
        )
    
    # 실시간 제어 명령어들
    async def step_into(self):
        """단계 진입 (Step Into)"""
        self.step_mode = True
        await self.execution.resume()
        
    async def step_over(self):
        """단계 건너뛰기 (Step Over)"""
        current_depth = len(self.execution_stack)
        
        # 현재 깊이에서만 정지하도록 설정
        temp_bp = AdvancedBreakpoint(
            breakpoint_id="temp_step_over",
            breakpoint_type=BreakpointType.CONDITIONAL,
            condition=f"len(context.execution_stack) <= {current_depth}"
        )
        
        self.add_breakpoint(temp_bp)
        await self.execution.resume()
        
    async def step_out(self):
        """함수/스텝에서 나가기 (Step Out)"""
        current_depth = len(self.execution_stack)
        
        if current_depth > 0:
            # 상위 레벨에서 정지
            temp_bp = AdvancedBreakpoint(
                breakpoint_id="temp_step_out",
                breakpoint_type=BreakpointType.CONDITIONAL,
                condition=f"len(context.execution_stack) < {current_depth}"
            )
            
            self.add_breakpoint(temp_bp)
            await self.execution.resume()
        
    async def continue_execution(self):
        """실행 계속"""
        self.step_mode = False
        await self.execution.resume()
        
    async def restart_execution(self):
        """실행 재시작"""
        await self.execution.restart()
        
    async def abort_execution(self):
        """실행 중단"""
    await self.execution.abort()

```

### 2.2 실시간 변수 조작 및 매개변수 주입

```python
class RuntimeParameterInjector:
    """실행 중 매개변수 주입 시스템"""
    
    def __init__(self, execution_context: 'ExecutionContext'):
        self.context = execution_context
        self.injection_queue = asyncio.Queue()
        self.variable_watchers = {}
        
    async def inject_parameter(
        self, 
        target_step: str, 
        parameter_name: str, 
        new_value: Any,
        injection_timing: str = "before_execution"
    ):
        """실행 중 매개변수 주입"""
        
        injection = ParameterInjection(
            target_step=target_step,
            parameter_name=parameter_name,
            new_value=new_value,
            timing=injection_timing,
            timestamp=datetime.now()
        )
        
        await self.injection_queue.put(injection)
        
        # 즉시 주입 (현재 실행 중인 스텝이면)
        if self.context.current_step.id == target_step:
            await self._apply_injection_immediately(injection)
    
    async def _apply_injection_immediately(self, injection: 'ParameterInjection'):
        """즉시 매개변수 주입 적용"""
        
        if injection.timing == "before_execution":
            # 실행 전 주입
            self.context.current_step.inputs[injection.parameter_name] = injection.new_value
            
        elif injection.timing == "during_execution":
            # 실행 중 주입 (컴포넌트가 지원하는 경우)
            component = self.context.current_step.component
            if hasattr(component, 'update_parameter'):
                await component.update_parameter(
                    injection.parameter_name, 
                    injection.new_value
                )
    
    async def modify_variable(self, variable_name: str, new_value: Any):
        """실행 중 변수 수정"""
        
        old_value = self.context.variables.get(variable_name)
        self.context.variables[variable_name] = new_value
        
        # 변경 이력 저장
        self.context.variable_changes.append(VariableChange(
            name=variable_name,
            old_value=old_value,
            new_value=new_value,
            timestamp=datetime.now(),
            changed_by="user_debug_session"
        ))
        
        # 감시자들에게 알림
        if variable_name in self.variable_watchers:
            for watcher in self.variable_watchers[variable_name]:
                await watcher.on_variable_changed(variable_name, old_value, new_value)
    
    async def add_variable_watcher(
        self, 
        variable_name: str, 
        callback: Callable[[str, Any, Any], None]
    ):
        """변수 감시자 추가"""
        
        if variable_name not in self.variable_watchers:
            self.variable_watchers[variable_name] = []
            
        self.variable_watchers[variable_name].append(callback)

class HotSwapManager:
    """실행 중 컴포넌트 교체 관리자"""
    
    def __init__(self, execution_context: 'ExecutionContext'):
        self.context = execution_context
        self.component_registry = ComponentRegistry()
        
    async def swap_component(
        self, 
        step_id: str, 
        new_component_id: str,
        preserve_state: bool = True
    ):
        """실행 중 컴포넌트 교체"""
        
        step = self.context.get_step(step_id)
        old_component = step.component
        
        # 새 컴포넌트 로드
        new_component = await self.component_registry.load_component(new_component_id)
        
        # 인터페이스 호환성 검증
        if not self._verify_interface_compatibility(old_component, new_component):
            raise IncompatibleComponentError(
                f"Component {new_component_id} is not compatible with {old_component.id}"
            )
        
        # 상태 보존 (요청된 경우)
        if preserve_state and hasattr(old_component, 'get_state'):
            component_state = await old_component.get_state()
            
            if hasattr(new_component, 'set_state'):
                await new_component.set_state(component_state)
        
        # 컴포넌트 교체
        step.component = new_component
        
        # 교체 이력 저장
        self.context.component_swaps.append(ComponentSwap(
            step_id=step_id,
            old_component_id=old_component.id,
            new_component_id=new_component_id,
            timestamp=datetime.now(),
            preserve_state=preserve_state
        ))
        
    def _verify_interface_compatibility(
        self, 
        old_component: 'Component', 
        new_component: 'Component'
    ) -> bool:
        """인터페이스 호환성 검증"""
        
        # 입력 스키마 호환성
        old_input_schema = old_component.get_input_schema()
        new_input_schema = new_component.get_input_schema()
        
        if not self._schemas_compatible(old_input_schema, new_input_schema):
            return False
        
        # 출력 스키마 호환성
        old_output_schema = old_component.get_output_schema()
        new_output_schema = new_component.get_output_schema()
        
        if not self._schemas_compatible(old_output_schema, new_output_schema):
            return False
            
        return True
    
    def _schemas_compatible(self, schema1: dict, schema2: dict) -> bool:
        """스키마 호환성 검사"""
        # 간단한 호환성 검사 구현
        # 실제로는 더 정교한 스키마 검증 필요
        
        required_fields1 = set(schema1.get('required', []))
        required_fields2 = set(schema2.get('required', []))
        
        # 새 컴포넌트가 기존 필수 필드를 모두 지원해야 함
        return required_fields1.issubset(required_fields2)
```

### 2.3 실시간 시각적 디버깅 인터페이스

```python
class VisualDebugInterface:
    """시각적 디버깅 인터페이스"""
    
    def __init__(self):
        self.canvas = InteractiveCanvas()
        self.timeline = ExecutionTimeline()
        self.variable_inspector = VariableInspector()
        self.control_panel = DebugControlPanel()
        self.performance_monitor = PerformanceMonitor()
        
    async def initialize_debug_view(self, workflow: 'Workflow'):
        """디버깅 뷰 초기화"""
        
        # 워크플로우 그래프 렌더링
        workflow_graph = self.create_workflow_graph(workflow)
        await self.canvas.render_graph(workflow_graph)
        
        # 실행 상태 표시 초기화
        await self.initialize_execution_state_display()
        
        # 제어 패널 설정
        await self.setup_control_panel()
        
    def create_workflow_graph(self, workflow: 'Workflow') -> 'WorkflowGraph':
        """워크플로우 시각적 그래프 생성"""
        
        graph = WorkflowGraph()
        
        # 노드 생성 (각 스텝)
        for step in workflow.steps:
            node = GraphNode(
                id=step.id,
                label=step.name,
                type=step.component.type,
                position=self.calculate_node_position(step),
                style=self.get_node_style(step)
            )
            
            # 실행 상태에 따른 색상
            node.add_state_indicator(ExecutionState.PENDING, color="#gray")
            node.add_state_indicator(ExecutionState.RUNNING, color="#blue")
            node.add_state_indicator(ExecutionState.COMPLETED, color="#green")
            node.add_state_indicator(ExecutionState.FAILED, color="#red")
            node.add_state_indicator(ExecutionState.PAUSED, color="#orange")
            
            graph.add_node(node)
        
        # 엣지 생성 (의존성)
        for step in workflow.steps:
            for dependency in step.dependencies:
                edge = GraphEdge(
                    source=dependency,
                    target=step.id,
                    type="dependency",
                    style=self.get_edge_style("dependency")
                )
                
                # 데이터 플로우 표시
                if step.has_data_dependency(dependency):
                    edge.add_data_flow_indicator()
                
                graph.add_edge(edge)
        
        return graph
    
    async def update_execution_state(self, step_id: str, state: 'ExecutionState'):
        """실행 상태 업데이트"""
        
        # 노드 상태 업데이트
        node = self.canvas.get_node(step_id)
        node.set_state(state)
        
        # 애니메이션 효과
        if state == ExecutionState.RUNNING:
            await node.start_pulse_animation()
        elif state == ExecutionState.COMPLETED:
            await node.flash_success()
        elif state == ExecutionState.FAILED:
            await node.flash_error()
        
        # 타임라인 업데이트
        await self.timeline.add_event(ExecutionEvent(
            step_id=step_id,
            state=state,
            timestamp=datetime.now()
        ))
    
    async def show_breakpoint_hit(
        self, 
        step_id: str, 
        breakpoint: 'AdvancedBreakpoint',
        debug_state: 'DebugState'
    ):
        """브레이크포인트 적중 시각화"""
        
        # 현재 실행 위치 강조
        node = self.canvas.get_node(step_id)
        await node.highlight_as_current()
        
        # 브레이크포인트 표시
        await node.show_breakpoint_indicator(breakpoint.type)
        
        # 변수 상태 표시
        await self.variable_inspector.update_variables(debug_state.variables)
        
        # 호출 스택 표시
        await self.show_execution_stack(debug_state.execution_stack)
        
        # 성능 메트릭 표시
        await self.performance_monitor.update_metrics(debug_state.performance_metrics)
    
    async def show_data_flow(self, from_step: str, to_step: str, data: Any):
        """데이터 플로우 시각화"""
        
        # 엣지 애니메이션
        edge = self.canvas.get_edge(from_step, to_step)
        await edge.animate_data_flow()
        
        # 데이터 내용 표시 (작은 팝업)
        data_preview = self.create_data_preview(data)
        await edge.show_data_preview(data_preview)
    
    def create_interactive_controls(self) -> 'ControlPanel':
        """상호작용 제어 패널 생성"""
        
        panel = DebugControlPanel()
        
        # 실행 제어 버튼들
        panel.add_button("play", "Continue", self.on_continue)
        panel.add_button("pause", "Pause", self.on_pause)
        panel.add_button("step_into", "Step Into", self.on_step_into)
        panel.add_button("step_over", "Step Over", self.on_step_over)
        panel.add_button("step_out", "Step Out", self.on_step_out)
        panel.add_button("restart", "Restart", self.on_restart)
        panel.add_button("stop", "Stop", self.on_stop)
        
        # 브레이크포인트 관리
        panel.add_breakpoint_manager()
        
        # 변수 편집기
        panel.add_variable_editor()
        
        # 성능 조정 슬라이더
        panel.add_performance_controls()
        
        return panel
    
    # 이벤트 핸들러들
    async def on_continue(self):
        await self.debug_session.continue_execution()
    
    async def on_pause(self):
        await self.debug_session.pause_execution()
    
    async def on_step_into(self):
        await self.debug_session.step_into()
    
    # ... 기타 제어 핸들러들
```

## 3. 환경별 디버깅 구현

### 3.1 웹 브라우저 디버깅

```javascript
// 브라우저 환경의 시각적 디버거
class BrowserVisualDebugger {
    constructor(workflowEngine) {
        this.engine = workflowEngine;
        this.canvas = new InteractiveCanvas('debug-canvas');
        this.debugPanel = new DebugPanel('debug-panel');
        this.variableInspector = new VariableInspector('variable-inspector');
        
        this.setupWebSocketConnection();
        this.initializeUI();
    }
    
    setupWebSocketConnection() {
        // 실시간 디버깅 정보 수신을 위한 WebSocket
        this.ws = new WebSocket('ws://localhost:8080/debug');
        
        this.ws.onmessage = (event) => {
            const debugEvent = JSON.parse(event.data);
            this.handleDebugEvent(debugEvent);
        };
    }
    
    async handleDebugEvent(event) {
        switch (event.type) {
            case 'breakpoint_hit':
                await this.showBreakpointHit(event.data);
                break;
                
            case 'step_completed':
                await this.updateStepStatus(event.data.stepId, 'completed');
                break;
                
            case 'variable_changed':
                await this.updateVariable(event.data.name, event.data.value);
                break;
                
            case 'execution_paused':
                this.enableDebugControls();
                break;
        }
    }
    
    async showBreakpointHit(data) {
        // 현재 실행 위치 강조
        const node = this.canvas.getNode(data.stepId);
        node.highlight();
        
        // 브레이크포인트 정보 표시
        this.debugPanel.showBreakpointInfo(data.breakpoint);
        
        // 변수 상태 업데이트
        this.variableInspector.updateVariables(data.variables);
        
        // 디버그 제어 활성화
        this.enableDebugControls();
    }
    
    enableDebugControls() {
        // 실행 제어 버튼 활성화
        document.getElementById('continue-btn').disabled = false;
        document.getElementById('step-into-btn').disabled = false;
        document.getElementById('step-over-btn').disabled = false;
        document.getElementById('step-out-btn').disabled = false;
    }
    
    // 실시간 변수 편집
    async editVariable(variableName, newValue) {
        const editRequest = {
            type: 'edit_variable',
            name: variableName,
            value: newValue
        };
        
        this.ws.send(JSON.stringify(editRequest));
    }
    
    // 브레이크포인트 동적 추가
    async addBreakpoint(stepId, condition = null) {
        const breakpoint = {
            type: 'add_breakpoint',
            stepId: stepId,
            condition: condition,
            id: this.generateBreakpointId()
        };
        
        this.ws.send(JSON.stringify(breakpoint));
        
        // UI에 브레이크포인트 표시
        const node = this.canvas.getNode(stepId);
        node.addBreakpointIndicator();
    }
}

// 인터랙티브 캔버스 구현
class InteractiveCanvas {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.nodes = new Map();
        this.edges = new Map();
        
        this.setupEventListeners();
    }
    
    setupEventListeners() {
        this.canvas.addEventListener('click', this.onCanvasClick.bind(this));
        this.canvas.addEventListener('contextmenu', this.onContextMenu.bind(this));
    }
    
    onCanvasClick(event) {
        const rect = this.canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        
        // 클릭된 노드 찾기
        const clickedNode = this.findNodeAt(x, y);
        if (clickedNode) {
            this.onNodeClick(clickedNode, event);
        }
    }
    
    onNodeClick(node, event) {
        if (event.ctrlKey) {
            // Ctrl+클릭: 브레이크포인트 토글
            this.toggleBreakpoint(node.id);
        } else {
            // 일반 클릭: 노드 정보 표시
            this.showNodeInfo(node);
        }
    }
    
    onContextMenu(event) {
        event.preventDefault();
        
        const rect = this.canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        
        const node = this.findNodeAt(x, y);
        if (node) {
            this.showContextMenu(node, x, y);
        }
    }
    
    showContextMenu(node, x, y) {
        const menu = document.createElement('div');
        menu.className = 'context-menu';
        menu.style.left = x + 'px';
        menu.style.top = y + 'px';
        
        const menuItems = [
            { label: 'Add Breakpoint', action: () => this.addBreakpoint(node.id) },
            { label: 'Run to Here', action: () => this.runToHere(node.id) },
            { label: 'Inspect Variables', action: () => this.inspectVariables(node.id) },
            { label: 'View Performance', action: () => this.showPerformanceMetrics(node.id) }
        ];
        
        menuItems.forEach(item => {
            const menuItem = document.createElement('div');
            menuItem.className = 'context-menu-item';
            menuItem.textContent = item.label;
            menuItem.onclick = item.action;
            menu.appendChild(menuItem);
        });
        
        document.body.appendChild(menu);
        
        // 클릭 외부 시 메뉴 제거
        setTimeout(() => {
            document.addEventListener('click', () => {
                document.body.removeChild(menu);
            }, { once: true });
        }, 0);
    }
}
```

### 3.2 VSCode 플러그인 디버깅

```typescript
// VSCode 확장에서의 디버깅 지원
import * as vscode from 'vscode';

export class WorkflowDebugProvider implements vscode.DebugConfigurationProvider {
    
    resolveDebugConfiguration(
        folder: vscode.WorkspaceFolder | undefined,
        config: vscode.DebugConfiguration,
        token?: vscode.CancellationToken
    ): vscode.ProviderResult<vscode.DebugConfiguration> {
        
        // 워크플로우 디버깅 설정
        if (!config.type) {
            config.type = 'workflow';
        }
        
        if (!config.name) {
            config.name = 'Debug Workflow';
        }
        
        if (!config.request) {
            config.request = 'launch';
        }
        
        // 워크플로우 파일 경로 설정
        if (!config.workflowFile) {
            const activeEditor = vscode.window.activeTextEditor;
            if (activeEditor && activeEditor.document.fileName.endsWith('.wf.yaml')) {
                config.workflowFile = activeEditor.document.fileName;
            }
        }
        
        return config;
    }
}

export class WorkflowDebugAdapterFactory implements vscode.DebugAdapterDescriptorFactory {
    
    createDebugAdapterDescriptor(
        session: vscode.DebugSession,
        executable: vscode.DebugAdapterExecutable | undefined
    ): vscode.ProviderResult<vscode.DebugAdapterDescriptor> {
        
        // 인라인 디버그 어댑터 실행
        return new vscode.DebugAdapterInlineImplementation(
            new WorkflowDebugSession()
        );
    }
}

class WorkflowDebugSession extends vscode.DebugSession {
    
    protected initializeRequest(
        response: vscode.DebugProtocol.InitializeResponse,
        args: vscode.DebugProtocol.InitializeRequestArguments
    ): void {
        
        // 지원하는 기능 설정
        response.body = response.body || {};
        response.body.supportsConfigurationDoneRequest = true;
        response.body.supportsEvaluateForHovers = true;
        response.body.supportsStepBack = false;
        response.body.supportsSetVariable = true;
        response.body.supportsRestartFrame = true;
        response.body.supportsConditionalBreakpoints = true;
        response.body.supportsHitConditionalBreakpoints = true;
        response.body.supportsFunctionBreakpoints = false;
        response.body.supportsDataBreakpoints = true;
        
        this.sendResponse(response);
    }
    
    protected launchRequest(
        response: vscode.DebugProtocol.LaunchResponse,
        args: any
    ): void {
        
        // 워크플로우 실행 시작
        this.startWorkflowExecution(args.workflowFile, args);
        
        this.sendResponse(response);
    }
    
    private async startWorkflowExecution(workflowFile: string, args: any) {
        try {
            // 워크플로우 엔진 초기화
            this.workflowEngine = new VSCodeWorkflowEngine({
                debugMode: true,
                breakOnStart: args.stopOnEntry || false
            });
            
            // 디버그 이벤트 핸들러 등록
            this.workflowEngine.on('stepStarted', this.onStepStarted.bind(this));
            this.workflowEngine.on('stepCompleted', this.onStepCompleted.bind(this));
            this.workflowEngine.on('breakpointHit', this.onBreakpointHit.bind(this));
            this.workflowEngine.on('variableChanged', this.onVariableChanged.bind(this));
            
            // 워크플로우 로드 및 실행
            const workflow = await this.loadWorkflow(workflowFile);
            await this.workflowEngine.execute(workflow);
            
        } catch (error) {
            this.sendEvent(new vscode.DebugProtocol.OutputEvent(
                `Error: ${error.message}\n`,
                'stderr'
            ));
        }
    }
    
    protected setBreakPointsRequest(
        response: vscode.DebugProtocol.SetBreakpointsResponse,
        args: vscode.DebugProtocol.SetBreakpointsArguments
    ): void {
        
        const breakpoints = args.breakpoints || [];
        const actualBreakpoints: vscode.DebugProtocol.Breakpoint[] = [];
        
        // VSCode 브레이크포인트를 워크플로우 브레이크포인트로 변환
        breakpoints.forEach((bp, index) => {
            const workflowBP = this.convertToWorkflowBreakpoint(bp, args.source);
            
            if (workflowBP) {
                this.workflowEngine.addBreakpoint(workflowBP);
                
                actualBreakpoints.push({
                    id: index,
                    verified: true,
                    line: bp.line,
                    source: args.source
                });
            }
        });
        
        response.body = {
            breakpoints: actualBreakpoints
        };
        
        this.sendResponse(response);
    }
    
    protected threadsRequest(response: vscode.DebugProtocol.ThreadsResponse): void {
        response.body = {
            threads: [
                {
                    id: 1,
                    name: "Workflow Execution Thread"
                }
            ]
        };
        
        this.sendResponse(response);
    }
    
    protected stackTraceRequest(
        response: vscode.DebugProtocol.StackTraceResponse,
        args: vscode.DebugProtocol.StackTraceArguments
    ): void {
        
        const stackFrames = this.workflowEngine.getExecutionStack().map((frame, index) => ({
            id: index,
            name: frame.stepName,
            source: {
                path: frame.workflowFile
            },
            line: frame.line || 1,
            column: 1
        }));
        
        response.body = {
            stackFrames: stackFrames,
            totalFrames: stackFrames.length
        };
        
        this.sendResponse(response);
    }
    
    protected scopesRequest(
        response: vscode.DebugProtocol.ScopesResponse,
        args: vscode.DebugProtocol.ScopesArguments
    ): void {
        
        response.body = {
            scopes: [
                {
                    name: "Workflow Variables",
                    variablesReference: 1,
                    expensive: false
                },
                {
                    name: "Step Results",
                    variablesReference: 2,
                    expensive: false
                },
                {
                    name: "System Info",
                    variablesReference: 3,
                    expensive: true
                }
            ]
        };
        
        this.sendResponse(response);
    }
    
    protected variablesRequest(
        response: vscode.DebugProtocol.VariablesResponse,
        args: vscode.DebugProtocol.VariablesArguments
    ): void {
        
        let variables: vscode.DebugProtocol.Variable[] = [];
        
        if (args.variablesReference === 1) {
            // 워크플로우 변수들
            const workflowVars = this.workflowEngine.getVariables();
            variables = Object.entries(workflowVars).map(([name, value]) => ({
                name: name,
                value: this.formatValue(value),
                variablesReference: 0
            }));
            
        } else if (args.variablesReference === 2) {
            // 스텝 결과들
            const stepResults = this.workflowEngine.getStepResults();
            variables = Object.entries(stepResults).map(([stepId, result]) => ({
                name: stepId,
                value: this.formatValue(result),
                variablesReference: 0
            }));
        }
        
        response.body = {
            variables: variables
        };
        
        this.sendResponse(response);
    }
    
    private onStepStarted(stepInfo: any) {
        this.sendEvent(new vscode.DebugProtocol.OutputEvent(
            `Starting step: ${stepInfo.name}\n`,
            'stdout'
        ));
    }
    
    private onBreakpointHit(breakpointInfo: any) {
        this.sendEvent(new vscode.DebugProtocol.StoppedEvent(
            'breakpoint',
            1  // thread id
        ));
    }
}

// VSCode 확장 활성화
export function activate(context: vscode.ExtensionContext) {
    
    // 디버그 설정 제공자 등록
    context.subscriptions.push(
        vscode.debug.registerDebugConfigurationProvider(
            'workflow', 
            new WorkflowDebugProvider()
        )
    );
    
    // 디버그 어댑터 팩토리 등록
    context.subscriptions.push(
        vscode.debug.registerDebugAdapterDescriptorFactory(
            'workflow',
            new WorkflowDebugAdapterFactory()
        )
    );
    
    // 워크플로우 디버깅 시작 명령어
    context.subscriptions.push(
        vscode.commands.registerCommand('workflow.debug', () => {
            vscode.debug.startDebugging(undefined, {
                type: 'workflow',
                name: 'Debug Current Workflow',
                request: 'launch'
            });
        })
    );
}
```

## 4. 성능 및 리소스 모니터링

### 4.1 실시간 성능 분석

```python
class RealTimePerformanceAnalyzer:
    """실시간 성능 분석기"""
    
    def __init__(self):
        self.metrics_collector = MetricsCollector()
        self.performance_thresholds = PerformanceThresholds()
        self.alert_manager = AlertManager()
        self.historical_data = HistoricalPerformanceData()
        
    async def start_monitoring(self, execution_context: 'ExecutionContext'):
        """성능 모니터링 시작"""
        
        # 메트릭 수집 시작
        await self.metrics_collector.start_collection(execution_context)
        
        # 실시간 분석 루프
        asyncio.create_task(self.performance_analysis_loop(execution_context))
        
    async def performance_analysis_loop(self, context: 'ExecutionContext'):
        """성능 분석 루프"""
        
        while context.is_running():
            try:
                # 현재 메트릭 수집
                current_metrics = await self.metrics_collector.get_current_metrics()
                
                # 성능 분석
                analysis_result = await self.analyze_performance(current_metrics, context)
                
                # 임계값 검사
                violations = self.check_thresholds(analysis_result)
                
                if violations:
                    await self.handle_performance_violations(violations, context)
                
                # 히스토리 저장
                await self.historical_data.store_metrics(current_metrics)
                
                # 대시보드 업데이트
                await self.update_performance_dashboard(analysis_result)
                
                # 1초마다 분석
                await asyncio.sleep(1)
                
            except Exception as e:
                logger.error(f"Performance analysis error: {e}")
    
    async def analyze_performance(
        self, 
        metrics: 'PerformanceMetrics', 
        context: 'ExecutionContext'
    ) -> 'PerformanceAnalysis':
        """성능 메트릭 분석"""
        
        analysis = PerformanceAnalysis()
        
        # CPU 사용률 분석
        analysis.cpu_analysis = self.analyze_cpu_usage(
            metrics.cpu_usage, 
            context.get_expected_cpu_usage()
        )
        
        # 메모리 사용량 분석
        analysis.memory_analysis = self.analyze_memory_usage(
            metrics.memory_usage,
            context.get_memory_limits()
        )
        
        # 실행 시간 분석
        analysis.timing_analysis = self.analyze_execution_timing(
            metrics.execution_times,
            context.get_expected_timing()
        )
        
        # 병목 지점 식별
        analysis.bottlenecks = await self.identify_bottlenecks(metrics, context)
        
        # 리소스 효율성 분석
        analysis.efficiency_score = self.calculate_efficiency_score(metrics, context)
        
        return analysis
    
    def identify_bottlenecks(
        self, 
        metrics: 'PerformanceMetrics', 
        context: 'ExecutionContext'
    ) -> List['Bottleneck']:
        """병목 지점 식별"""
        
        bottlenecks = []
        
        # 가장 느린 스텝들 식별
        slow_steps = [
            step for step in metrics.step_timings 
            if step.execution_time > step.expected_time * 1.5
        ]
        
        for step in slow_steps:
            bottleneck = Bottleneck(
                type=BottleneckType.SLOW_STEP,
                step_id=step.id,
                severity=self.calculate_severity(step.execution_time, step.expected_time),
                description=f"Step {step.id} is taking {step.execution_time:.2f}s "
                           f"(expected: {step.expected_time:.2f}s)",
                suggestions=self.get_optimization_suggestions(step)
            )
            bottlenecks.append(bottleneck)
        
        # 메모리 부족 확인
        if metrics.memory_usage > context.memory_limit * 0.9:
            bottlenecks.append(Bottleneck(
                type=BottleneckType.MEMORY_PRESSURE,
                severity=BottleneckSeverity.HIGH,
                description=f"Memory usage is at {metrics.memory_usage/1024/1024:.1f}MB "
                           f"({metrics.memory_usage/context.memory_limit*100:.1f}%)",
                suggestions=[
                    "Consider reducing batch size",
                    "Enable streaming processing",
                    "Add more memory to the environment"
                ]
            ))
        
        return bottlenecks
    
    async def handle_performance_violations(
        self, 
        violations: List['PerformanceViolation'], 
        context: 'ExecutionContext'
    ):
        """성능 위반 처리"""
        
        for violation in violations:
            if violation.severity == ViolationSeverity.CRITICAL:
                # 치명적 성능 문제 - 즉시 조치
                await self.take_emergency_action(violation, context)
                
            elif violation.severity == ViolationSeverity.HIGH:
                # 심각한 성능 문제 - 알림 및 최적화 시도
                await self.alert_manager.send_alert(violation)
                await self.attempt_optimization(violation, context)
                
            else:
                # 경미한 성능 문제 - 로깅만
                logger.warning(f"Performance violation: {violation.description}")
    
    async def take_emergency_action(
        self, 
        violation: 'PerformanceViolation', 
        context: 'ExecutionContext'
    ):
        """응급 조치"""
        
        if violation.type == ViolationType.MEMORY_EXHAUSTION:
            # 메모리 부족 - 가비지 컬렉션 강제 실행
            await self.force_garbage_collection()
            
            # 캐시 정리
            await context.clear_caches()
            
            # 임시로 배치 크기 줄이기
            await context.reduce_batch_sizes()
            
        elif violation.type == ViolationType.CPU_OVERLOAD:
            # CPU 과부하 - 병렬 처리 줄이기
            await context.reduce_parallelism()
            
            # 우선순위 낮은 태스크 일시 정지
            await context.pause_low_priority_tasks()
    
    def create_performance_dashboard(self) -> 'PerformanceDashboard':
        """성능 대시보드 생성"""
        
        dashboard = PerformanceDashboard()
        
        # 실시간 메트릭 차트
        dashboard.add_chart(RealTimeChart(
            title="CPU Usage",
            metric="cpu_usage",
            chart_type="line",
            time_window="5m"
        ))
        
        dashboard.add_chart(RealTimeChart(
            title="Memory Usage", 
            metric="memory_usage",
            chart_type="area",
            time_window="5m"
        ))
        
        dashboard.add_chart(RealTimeChart(
            title="Step Execution Times",
            metric="step_execution_time",
            chart_type="bar",
            time_window="1h"
        ))
        
        # 병목 지점 표시
        dashboard.add_widget(BottleneckWidget())
        
        # 성능 추천 사항
        dashboard.add_widget(OptimizationSuggestionsWidget())
        
        # 히스토리 비교
        dashboard.add_widget(HistoricalComparisonWidget())
        
        return dashboard

class LiveResourceMonitor:
    """라이브 리소스 모니터"""
    
    def __init__(self):
        self.resource_trackers = {}
        self.resource_limits = {}
        self.alert_thresholds = {}
        
    async def track_resource_usage(
        self, 
        resource_type: str, 
        context: 'ExecutionContext'
    ):
        """리소스 사용량 추적"""
        
        tracker = ResourceTracker(resource_type)
        self.resource_trackers[resource_type] = tracker
        
        while context.is_running():
            try:
                # 현재 리소스 사용량 측정
                current_usage = await tracker.measure_usage()
                
                # 사용량 히스토리에 추가
                tracker.add_measurement(current_usage)
                
                # 임계값 검사
                if self.is_threshold_exceeded(resource_type, current_usage):
                    await self.handle_resource_alert(resource_type, current_usage)
                
                # 예측 분석
                predicted_usage = tracker.predict_future_usage()
                if predicted_usage.will_exceed_limit:
                    await self.handle_predicted_resource_exhaustion(
                        resource_type, predicted_usage
                    )
                
                await asyncio.sleep(1)  # 1초마다 체크
                
            except Exception as e:
                logger.error(f"Resource monitoring error for {resource_type}: {e}")
    
    async def create_resource_visualization(self) -> 'ResourceVisualization':
        """리소스 시각화 생성"""
        
        viz = ResourceVisualization()
        
        # 각 리소스에 대한 게이지 차트
        for resource_type, tracker in self.resource_trackers.items():
            gauge = ResourceGauge(
                title=f"{resource_type.title()} Usage",
                current_value=tracker.get_current_usage(),
                max_value=self.resource_limits.get(resource_type, 100),
                warning_threshold=self.alert_thresholds.get(resource_type, {}).get('warning', 70),
                critical_threshold=self.alert_thresholds.get(resource_type, {}).get('critical', 90)
            )
            
            viz.add_gauge(gauge)
        
        # 리소스 사용량 히스토리 차트
        history_chart = ResourceHistoryChart(
            time_window="10m",
            resources=list(self.resource_trackers.keys())
        )
        
        viz.add_chart(history_chart)
        
        # 예측 차트
        prediction_chart = ResourcePredictionChart(
            prediction_horizon="5m",
            resources=list(self.resource_trackers.keys())
        )
        
        viz.add_chart(prediction_chart)
        
        return viz
```

## 5. 결론

이렇게 **고급 디버깅 및 실시간 제어 시스템**을 통해:

### ✅ 완전한 디버깅 기능

- **다층 브레이크포인트**: 조건부, 데이터 변경, 성능 임계값 등
- **실시간 변수 조작**: 실행 중 매개변수 주입 및 변수 수정
- **단계별 실행 제어**: Step Into, Step Over, Step Out
- **핫 스와핑**: 실행 중 컴포넌트 교체

### ✅ 시각적 디버깅 인터페이스

- **인터랙티브 워크플로우 그래프**: 실시간 상태 표시
- **실행 타임라인**: 시간별 실행 흐름 추적
- **성능 대시보드**: 실시간 메트릭 모니터링
- **제어 패널**: 직관적인 디버깅 제어

### ✅ 환경별 최적화

- **웹 브라우저**: WebSocket + Canvas 기반 시각적 디버거
- **VSCode**: 네이티브 디버깅 프로토콜 지원
- **데스크톱**: 완전한 GUI 디버깅 환경

### ✅ 실시간 성능 분석

- **병목 지점 자동 식별**: AI 기반 성능 분석
- **리소스 모니터링**: 메모리, CPU, I/O 실시간 추적
- **예측적 최적화**: 문제 발생 전 사전 조치

이제 개발자는 **복잡한 워크플로우도 쉽게 디버깅**하고, **실행 중에도 자유롭게 제어**할 수 있는 강력한 도구를 갖게 됩니다! 🚀
