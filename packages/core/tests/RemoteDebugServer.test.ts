import { RemoteDebugServer, RemoteDebugSession, RemoteDebugConfig, IAuthenticationProvider } from '../src/remote/RemoteDebugServer';

describe('RemoteDebugServer', () => {
    it('should construct and setup server', () => {
        // WebSocketServer, IAuthenticationProvider를 목업
        const mockWSS = jest.fn();
        jest.mock('ws', () => ({ WebSocketServer: mockWSS }));
        const mockAuth: IAuthenticationProvider = { verify: jest.fn(async () => ({})) };
        const config: RemoteDebugConfig = { port: 1234, host: 'localhost', authentication: mockAuth };
        // 생성만 테스트 (실제 네트워크 연결 없음)
        const server = new RemoteDebugServer(config);
        expect(server).toBeDefined();
    });
});
