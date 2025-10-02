import { RemoteDebugClient, BreakpointLocation } from '../src/remote/RemoteDebugClient';

describe('RemoteDebugClient', () => {
    it('should construct and register event handlers', () => {
        const client = new RemoteDebugClient();
        const handler = jest.fn();
        client.on('testEvent', handler);
        // private emit을 강제로 호출 (실제 테스트에서는 public API로 대체)
        // @ts-ignore
        client.emit('testEvent', { foo: 'bar' });
        expect(handler).toHaveBeenCalledWith({ foo: 'bar' });
    });

    it('should timeout if no response', async () => {
        const client = new RemoteDebugClient();
        // @ts-ignore
        client.socket = { send: jest.fn() };
        const promise = client['sendRequest']('testMethod', { foo: 1 }, 100); // 100ms로 단축
        await expect(promise).rejects.toThrow('Request timeout');
    });
});
