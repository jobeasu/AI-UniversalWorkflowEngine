
/**
 * 컴포넌트 동적 로딩/언로딩, 버전 관리, 캐싱 테스트
 */
import { ComponentManager, ComponentDefinition, ComponentFactory } from '../src/engine/ComponentManager';

describe('ComponentManager Feature', () => {
  let manager: ComponentManager;

  beforeEach(() => {
    manager = new ComponentManager({ autoStart: true, allowCircularDependencies: false, maxInitializationTime: 1000, dependencyResolutionTimeout: 1000 });
  });

  test('동적 로딩 및 언로딩', async () => {
    const factory: ComponentFactory = () => ({ value: 42 });
    manager.register('test-component', factory, { name: 'TestComponent', scope: 'singleton', priority: 1, lazy: false, dependencies: [] });
    expect(manager.has('test-component')).toBe(true);
    await manager.start();
    const instance = await manager.get('test-component');
    expect(instance.value).toBe(42);
    manager.unregister('test-component');
    expect(manager.has('test-component')).toBe(false);
  });

  test('버전 관리', async () => {
    const factoryV1: ComponentFactory = () => ({ version: '1.0.0' });
    const factoryV2: ComponentFactory = () => ({ version: '2.0.0' });
    manager.register('test-component-v1', factoryV1, { name: 'TestComponentV1', scope: 'singleton', priority: 1, lazy: false });
    manager.register('test-component-v2', factoryV2, { name: 'TestComponentV2', scope: 'singleton', priority: 2, lazy: false });
    await manager.start();
    const v1 = await manager.get('test-component-v1');
    const v2 = await manager.get('test-component-v2');
    expect(v1.version).toBe('1.0.0');
    expect(v2.version).toBe('2.0.0');
  });

  test('캐싱 동작', async () => {
    const factory: ComponentFactory = () => ({ cache: Math.random() });
    manager.register('cache-component', factory, { name: 'CacheComponent', scope: 'singleton', priority: 1, lazy: false });
    await manager.start();
    const first = await manager.get('cache-component');
    const second = await manager.get('cache-component');
    expect(first).toBe(second); // singleton 캐싱 확인
  });
});
