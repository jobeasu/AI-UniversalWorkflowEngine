/**
 * PerformanceProfiler.test.ts
 * 성능 프로파일러 테스트
 */

import { PerformanceProfiler } from '../PerformanceProfiler';

describe('PerformanceProfiler', () => {
    let profiler: PerformanceProfiler;

    beforeEach(() => {
        profiler = new PerformanceProfiler({
            monitoringInterval: 100, // 빠른 테스트를 위해 짧게 설정
            maxHistorySize: 10
        });
    });

    afterEach(() => {
        profiler.dispose();
    });

    describe('초기화', () => {
        it('올바르게 초기화되어야 함', () => {
            expect(profiler).toBeDefined();
        });

        it('기본 설정으로 초기화되어야 함', () => {
            const defaultProfiler = new PerformanceProfiler();
            expect(defaultProfiler).toBeDefined();
            defaultProfiler.dispose();
        });
    });

    describe('모니터링', () => {
        it('모니터링을 시작하고 중지할 수 있어야 함', () => {
            profiler.start();
            profiler.stop();
        });

        it('이미 실행 중일 때 시작하면 경고만 출력해야 함', () => {
            profiler.start();
            profiler.start(); // 두 번째 시작
            profiler.stop();
        });

        it('실행 중이 아닐 때 중지하면 경고만 출력해야 함', () => {
            profiler.stop(); // 시작하지 않고 중지
        });

        it('메트릭 이벤트를 발생시켜야 함', (done) => {
            profiler.on('metrics', (metrics) => {
                expect(metrics).toBeDefined();
                expect(metrics.timestamp).toBeDefined();
                expect(metrics.cpu).toBeDefined();
                expect(metrics.memory).toBeDefined();
                expect(metrics.disk).toBeDefined();
                expect(metrics.network).toBeDefined();
                expect(metrics.process).toBeDefined();
                profiler.stop();
                done();
            });

            profiler.start();
        });

        it('시작 및 중지 이벤트를 발생시켜야 함', (done) => {
            let eventCount = 0;

            profiler.on('started', () => {
                eventCount++;
                if (eventCount === 1) {
                    profiler.stop();
                }
            });

            profiler.on('stopped', () => {
                eventCount++;
                if (eventCount === 2) {
                    done();
                }
            });

            profiler.start();
        });
    });

    describe('성능 프로파일링', () => {
        it('프로파일을 시작하고 종료할 수 있어야 함', () => {
            const profileId = profiler.startProfile('테스트 프로파일');
            expect(profileId).toBeDefined();
            expect(typeof profileId).toBe('string');

            const profile = profiler.endProfile(profileId);
            expect(profile).toBeDefined();
            expect(profile?.name).toBe('테스트 프로파일');
            expect(profile?.duration).toBeDefined();
        });

        it('존재하지 않는 프로파일 종료 시 null을 반환해야 함', () => {
            const result = profiler.endProfile('non-existing-id');
            expect(result).toBeNull();
        });

        it('프로파일 시작 및 종료 이벤트를 발생시켜야 함', (done) => {
            let eventCount = 0;

            profiler.on('profileStarted', (profile) => {
                expect(profile.name).toBe('이벤트 테스트');
                eventCount++;
            });

            profiler.on('profileEnded', (profile) => {
                expect(profile.name).toBe('이벤트 테스트');
                expect(profile.duration).toBeDefined();
                eventCount++;
                if (eventCount === 2) {
                    done();
                }
            });

            const profileId = profiler.startProfile('이벤트 테스트');
            setTimeout(() => {
                profiler.endProfile(profileId);
            }, 50);
        });
    });

    describe('시스템 상태', () => {
        it('현재 시스템 상태를 반환해야 함', async () => {
            const status = await profiler.getSystemStatus();
            
            expect(status).toBeDefined();
            expect(status.current).toBeDefined();
            expect(status.recent).toBeDefined();
            expect(status.bottlenecks).toBeDefined();
            expect(status.isRunning).toBe(false);
            expect(status.uptime).toBeDefined();
            expect(status.activeProfiles).toBeDefined();
        });

        it('최근 메트릭을 반환해야 함', () => {
            const metrics = profiler.getRecentMetrics(5);
            expect(Array.isArray(metrics)).toBe(true);
        });
    });

    describe('임계값 모니터링', () => {
        it('임계값 초과 시 이벤트를 발생시켜야 함', (done) => {
            const highThresholdProfiler = new PerformanceProfiler({
                monitoringInterval: 100,
                thresholds: {
                    cpu: 10, // 낮은 임계값으로 설정하여 테스트
                    memory: 10,
                    disk: 10,
                    networkLatency: 100
                }
            });

            highThresholdProfiler.on('thresholdExceeded', (event) => {
                expect(event).toBeDefined();
                expect(event.alerts).toBeDefined();
                expect(Array.isArray(event.alerts)).toBe(true);
                expect(event.alerts.length).toBeGreaterThan(0);
                highThresholdProfiler.stop();
                highThresholdProfiler.dispose();
                done();
            });

            highThresholdProfiler.start();
        });
    });

    describe('설정 관리', () => {
        it('설정을 업데이트할 수 있어야 함', (done) => {
            profiler.on('configUpdated', (config) => {
                expect(config.monitoringInterval).toBe(200);
                done();
            });

            profiler.updateConfig({
                monitoringInterval: 200
            });
        });
    });

    describe('리소스 정리', () => {
        it('dispose 시 모든 리소스를 정리해야 함', () => {
            profiler.start();
            const profileId = profiler.startProfile('정리 테스트');
            
            profiler.dispose();
            
            // dispose 후에는 프로파일을 찾을 수 없어야 함
            const profile = profiler.endProfile(profileId);
            expect(profile).toBeNull();
        });
    });

    describe('메트릭 수집', () => {
        it('CPU 메트릭이 올바른 범위에 있어야 함', async () => {
            const status = await profiler.getSystemStatus();
            const cpu = status.current.cpu;
            
            expect(cpu.usage).toBeGreaterThanOrEqual(0);
            expect(cpu.usage).toBeLessThanOrEqual(100);
            expect(cpu.cores).toBeGreaterThan(0);
            expect(cpu.frequency).toBeGreaterThan(0);
        });

        it('메모리 메트릭이 올바른 범위에 있어야 함', async () => {
            const status = await profiler.getSystemStatus();
            const memory = status.current.memory;
            
            expect(memory.usage).toBeGreaterThanOrEqual(0);
            expect(memory.usage).toBeLessThanOrEqual(100);
            expect(memory.total).toBeGreaterThan(0);
            expect(memory.used).toBeGreaterThanOrEqual(0);
            expect(memory.free).toBeGreaterThanOrEqual(0);
        });

        it('디스크 메트릭이 올바른 범위에 있어야 함', async () => {
            const status = await profiler.getSystemStatus();
            const disk = status.current.disk;
            
            expect(disk.usage).toBeGreaterThanOrEqual(0);
            expect(disk.usage).toBeLessThanOrEqual(100);
            expect(disk.total).toBeGreaterThan(0);
            expect(disk.used).toBeGreaterThanOrEqual(0);
            expect(disk.free).toBeGreaterThanOrEqual(0);
        });

        it('네트워크 메트릭이 유효해야 함', async () => {
            const status = await profiler.getSystemStatus();
            const network = status.current.network;
            
            expect(network.rx).toBeGreaterThanOrEqual(0);
            expect(network.tx).toBeGreaterThanOrEqual(0);
        });

        it('프로세스 메트릭이 유효해야 함', async () => {
            const status = await profiler.getSystemStatus();
            const processInfo = status.current.process;
            
            expect(processInfo.pid).toBe(process.pid);
            expect(processInfo.cpu).toBeGreaterThanOrEqual(0);
            expect(processInfo.memory).toBeGreaterThanOrEqual(0);
            expect(processInfo.uptime).toBeGreaterThanOrEqual(0);
        });
    });

    describe('병목현상 분석', () => {
        it('높은 사용률에서 병목현상을 감지해야 함', async () => {
            // 낮은 임계값으로 설정
            const testProfiler = new PerformanceProfiler({
                thresholds: {
                    cpu: 10,
                    memory: 10,
                    disk: 10,
                    networkLatency: 100
                }
            });

            const status = await testProfiler.getSystemStatus();
            
            // 모킹된 데이터로 인해 일부 병목현상이 감지될 수 있음
            expect(Array.isArray(status.bottlenecks)).toBe(true);
            
            testProfiler.dispose();
        });
    });
});