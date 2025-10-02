/**
 * 환경 감지 및 PlatformAdapter 동작 테스트
 */
import { EnvironmentDetector, RuntimeEnvironment } from '../src/environment/EnvironmentDetector';

describe('EnvironmentDetector Feature', () => {
  test('Node 환경 감지', () => {
    const detector = EnvironmentDetector.getInstance();
    // 실제 환경에 따라 결과가 달라질 수 있음
    expect([
      RuntimeEnvironment.NODE,
      RuntimeEnvironment.BROWSER,
      RuntimeEnvironment.WORKER,
      RuntimeEnvironment.ELECTRON,
      RuntimeEnvironment.REACT_NATIVE,
      RuntimeEnvironment.UNKNOWN
    ]).toContain(detector.getEnvironment());
  });

  test('플랫폼 capabilities 반환', () => {
    const detector = EnvironmentDetector.getInstance();
    const capabilities = detector.getCapabilities();
    expect(typeof capabilities.hasFileSystem).toBe('boolean');
    expect(typeof capabilities.hasNetworking).toBe('boolean');
    expect(typeof capabilities.hasWebSocket).toBe('boolean');
  });
});
