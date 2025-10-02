import { WorkflowEngine } from '../src/engine/WorkflowEngine';
import { RemoteDebugServer, IAuthenticationProvider } from '../src/remote/RemoteDebugServer';
import { RemoteDebugClient } from '../src/remote/RemoteDebugClient';
import { DebugSession } from '../src/debug/DebugSession';

describe('Remote Debug Integration', () => {
    let workflowEngine: WorkflowEngine;
    let debugServer: RemoteDebugServer;
    let port = 18080;

    beforeAll(async () => {
        workflowEngine = new WorkflowEngine();
        await workflowEngine.initialize();
        // 워크플로우 인스턴스 생성
        const wf = { id: 'wf1', name: '테스트WF', processes: [{ id: 'proc1', name: 'P1', isExecutable: true, elements: [{}] }] };
        await workflowEngine.deployWorkflow(wf as any);
        await workflowEngine.startProcess('wf1');
        // 인증 목업
        const auth: IAuthenticationProvider = { verify: async () => ({ userId: 'u1' }) };
        debugServer = new RemoteDebugServer({ port, host: '127.0.0.1', authentication: auth, workflowEngine });
    });

    afterAll(async () => {
        try {
            if (debugServer) {
                debugServer.close();
                // WebSocket 서버가 완전히 종료될 때까지 잠시 대기
                await new Promise(resolve => setTimeout(resolve, 100));
            }
            if (workflowEngine) {
                await workflowEngine.shutdown();
            }
            // 모든 타이머 정리
            jest.useRealTimers();
        } catch (error) {
            console.error('Cleanup error:', error);
        }
    });

    it('should attach, set breakpoint, and receive debug event', (done) => {
        let client: RemoteDebugClient;
        let timeout: NodeJS.Timeout;

        const cleanup = () => {
            if (timeout) {
                clearTimeout(timeout);
            }
            if (client) {
                (client as any).socket?.close();
            }
            done();
        };

        (async () => {
            try {
                console.log(`[Test] Creating RemoteDebugClient`);
                client = new RemoteDebugClient();
                console.log(`[Test] Connecting to ws://127.0.0.1:${port}`);
                await client.connect(`ws://127.0.0.1:${port}`, 'token');
                console.log(`[Test] Connected successfully`);
            // 워크플로우 인스턴스 ID 조회
            const procListResult = await workflowEngine.listProcessInstances();
            if (!procListResult.success) throw new Error('No process list');
            const procList = procListResult.value;
            const procId = procList[0].id;
            console.log(`[Test] Process ID: ${procId}`);
            // attach
            console.log(`[Test] Attaching to workflow...`);
            await client.attachToWorkflow(procId);
            console.log(`[Test] Attached successfully`);
            // 브레이크포인트 이벤트 수신 대기 (타임아웃 보장)
            timeout = setTimeout(() => {
                (client as any).socket?.close();
                done(new Error('No debug event received'));
            }, 3000);

            client.on('debugEvent', (evt: any) => {
                try {
                    expect(evt.type).toBe('breakpointHit');
                    expect(evt.data.breakpointId).toBe('step1');
                    cleanup();
                } catch (e) {
                    cleanup();
                    done(e);
                }
            });
            // 브레이크포인트 등록 후 hitBreakpoint를 반드시 순차적으로 실행
            console.log(`[Test] Setting breakpoint...`);
            await client.setBreakpoint('step1');
            console.log(`[Test] Breakpoint set`);
            const session = Array.from((debugServer as any).sessions.values())[0] as any;
            if (session && session.hitBreakpoint) {
                session.hitBreakpoint('step1');
            }
            } catch (error) {
                console.error('[Test] Error:', error);
                cleanup();
                done(error);
            }
        })();
    }, 7000);
});
