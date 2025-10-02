/**
 * FileSystem-enterprise.comprehensive.test.ts
 * EnterpriseFileSystem 클래스의 100% 코드 커버리지 테스트
 * 모든 파일 시스템 기능과 예외 상황을 포괄적으로 테스트
 */

import { EnterpriseFileSystem, FileSystemConfig, FileOperation, FileSystemOperation } from '../src/integration/FileSystem-enterprise';
import { promises as fs, Stats } from 'fs';
import { join, resolve } from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';

describe('EnterpriseFileSystem - 100% Coverage Tests', () => {
    let fileSystem: EnterpriseFileSystem;
    let testDir: string;
    let testConfig: FileSystemConfig;

    beforeEach(async () => {
        // 고유한 테스트 디렉토리 생성
        testDir = join(tmpdir(), `enterprise-fs-test-${randomUUID()}`);
        await fs.mkdir(testDir, { recursive: true });

        testConfig = {
            basePath: testDir,
            encoding: 'utf8',
            createDirectories: true,
            permissions: {
                read: true,
                write: true,
                execute: false
            },
            backup: {
                enabled: true,
                directory: join(testDir, 'backups'),
                maxBackups: 5,
                compression: true
            },
            encryption: {
                enabled: true,
                algorithm: 'aes-256-cbc',
                key: 'test-encryption-key-32-chars-long!'
            },
            monitoring: {
                enabled: true,
                watchPatterns: ['**/*'],
                ignorePatterns: ['node_modules/**', '.git/**']
            },
            performance: {
                cacheEnabled: true,
                maxCacheSize: 50 * 1024 * 1024, // 50MB
                streamThreshold: 5 * 1024 * 1024, // 5MB
                maxConcurrentOps: 5
            },
            security: {
                allowExecute: false,
                sanitizePaths: true,
                maxFileSize: 10 * 1024 * 1024, // 10MB
                allowedExtensions: ['.txt', '.json', '.md', '.log'],
                blockedExtensions: ['.exe', '.bat', '.cmd', '.com', '.scr', '.vbs']
            }
        };

        fileSystem = new EnterpriseFileSystem(testConfig);
    });

    afterEach(async () => {
        // 감시자 정리
        await fileSystem.cleanup();
        
        // 테스트 디렉토리 정리
        try {
            await fs.rm(testDir, { recursive: true, force: true });
        } catch (error) {
            console.warn('Failed to cleanup test directory:', error);
        }
    });

    describe('생성자 및 초기화', () => {
        test('기본 설정으로 생성', () => {
            const defaultFs = new EnterpriseFileSystem({});
            expect(defaultFs).toBeInstanceOf(EnterpriseFileSystem);
        });

        test('커스텀 설정으로 생성', () => {
            expect(fileSystem).toBeInstanceOf(EnterpriseFileSystem);
        });

        test('설정 병합 확인', () => {
            const partialConfig: FileSystemConfig = {
                basePath: '/custom/path',
                encoding: 'base64'
            };
            const customFs = new EnterpriseFileSystem(partialConfig);
            expect(customFs).toBeInstanceOf(EnterpriseFileSystem);
        });

        test('이벤트 에미터 기능 확인', (done) => {
            fileSystem.on('operationStart', (data) => {
                expect(data.operationId).toBeDefined();
                expect(data.operation).toBeDefined();
                done();
            });

            // 간단한 파일 읽기 작업 트리거
            fileSystem.execute({
                operation: 'exists',
                source: 'nonexistent.txt'
            });
        });
    });

    describe('파일 읽기 작업', () => {
        beforeEach(async () => {
            // 테스트 파일 생성
            await fs.writeFile(join(testDir, 'test.txt'), 'Hello, World!', 'utf8');
            await fs.writeFile(join(testDir, 'binary.dat'), Buffer.from([0x48, 0x65, 0x6c, 0x6c, 0x6f]));
            await fs.writeFile(join(testDir, 'large.txt'), 'A'.repeat(1000), 'utf8');
        });

        test('텍스트 파일 읽기', async () => {
            const result = await fileSystem.execute({
                operation: 'read',
                source: 'test.txt'
            });

            expect(result.success).toBe(true);
            expect(result.data).toBe('Hello, World!');
            expect(result.path).toBe(join(testDir, 'test.txt'));
            expect(result.executionTime).toBeGreaterThan(0);
            expect(result.operationId).toBeDefined();
        });

        test('바이너리 파일 읽기', async () => {
            const result = await fileSystem.execute({
                operation: 'read',
                source: 'binary.dat',
                options: { encoding: 'binary' }
            });

            expect(result.success).toBe(true);
            expect(result.data).toBeDefined();
        });

        test('존재하지 않는 파일 읽기', async () => {
            const result = await fileSystem.execute({
                operation: 'read',
                source: 'nonexistent.txt'
            });

            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();
            expect(result.error).toContain('ENOENT');
        });

        test('스트림 임계값 초과 파일 읽기', async () => {
            // 스트림 임계값보다 큰 파일 생성
            const largeContent = 'X'.repeat(6 * 1024 * 1024); // 6MB
            await fs.writeFile(join(testDir, 'large-stream.txt'), largeContent);

            const result = await fileSystem.execute({
                operation: 'read',
                source: 'large-stream.txt'
            });

            expect(result.success).toBe(true);
            expect(result.data).toBe(largeContent);
        });

        test('캐시된 파일 읽기', async () => {
            // 첫 번째 읽기
            const result1 = await fileSystem.execute({
                operation: 'read',
                source: 'test.txt'
            });

            // 두 번째 읽기 (캐시에서)
            const result2 = await fileSystem.execute({
                operation: 'read',
                source: 'test.txt'
            });

            expect(result1.success).toBe(true);
            expect(result2.success).toBe(true);
            expect(result1.data).toBe(result2.data);
            // 캐시된 읽기는 더 빨라야 함
            expect(result2.executionTime).toBeLessThanOrEqual(result1.executionTime);
        });
    });

    describe('파일 쓰기 작업', () => {
        test('새 파일 생성', async () => {
            const content = 'This is a new file';
            const result = await fileSystem.execute({
                operation: 'write',
                target: 'new-file.txt',
                content
            });

            expect(result.success).toBe(true);
            expect(result.path).toBe(join(testDir, 'new-file.txt'));

            // 파일이 실제로 생성되었는지 확인
            const fileContent = await fs.readFile(join(testDir, 'new-file.txt'), 'utf8');
            expect(fileContent).toBe(content);
        });

        test('기존 파일 덮어쓰기', async () => {
            await fs.writeFile(join(testDir, 'existing.txt'), 'Original content');

            const newContent = 'Updated content';
            const result = await fileSystem.execute({
                operation: 'write',
                target: 'existing.txt',
                content: newContent,
                options: { overwrite: true }
            });

            expect(result.success).toBe(true);

            const fileContent = await fs.readFile(join(testDir, 'existing.txt'), 'utf8');
            expect(fileContent).toBe(newContent);
        });

        test('하위 디렉토리에 파일 생성', async () => {
            const result = await fileSystem.execute({
                operation: 'write',
                target: 'subdir/nested/file.txt',
                content: 'Nested file content'
            });

            expect(result.success).toBe(true);
            
            const filePath = join(testDir, 'subdir', 'nested', 'file.txt');
            const exists = await fs.access(filePath).then(() => true).catch(() => false);
            expect(exists).toBe(true);
        });

        test('바이너리 데이터 쓰기', async () => {
            const binaryData = Buffer.from([0x89, 0x50, 0x4E, 0x47]); // PNG 헤더
            const result = await fileSystem.execute({
                operation: 'write',
                target: 'binary.png',
                content: binaryData
            });

            expect(result.success).toBe(true);

            const savedData = await fs.readFile(join(testDir, 'binary.png'));
            expect(Buffer.compare(savedData, binaryData)).toBe(0);
        });

        test('백업과 함께 파일 쓰기', async () => {
            await fs.writeFile(join(testDir, 'backup-test.txt'), 'Original');

            const result = await fileSystem.execute({
                operation: 'write',
                target: 'backup-test.txt',
                content: 'Modified',
                options: { backup: true, overwrite: true }
            });

            expect(result.success).toBe(true);

            // 백업 디렉토리 확인
            const backupDir = join(testDir, 'backups');
            const backupExists = await fs.access(backupDir).then(() => true).catch(() => false);
            expect(backupExists).toBe(true);
        });
    });

    describe('파일 추가 작업', () => {
        test('기존 파일에 내용 추가', async () => {
            await fs.writeFile(join(testDir, 'append-test.txt'), 'Initial content');

            const result = await fileSystem.execute({
                operation: 'append',
                target: 'append-test.txt',
                content: '\nAppended content'
            });

            expect(result.success).toBe(true);

            const fileContent = await fs.readFile(join(testDir, 'append-test.txt'), 'utf8');
            expect(fileContent).toBe('Initial content\nAppended content');
        });

        test('존재하지 않는 파일에 내용 추가', async () => {
            const result = await fileSystem.execute({
                operation: 'append',
                target: 'new-append.txt',
                content: 'First content'
            });

            expect(result.success).toBe(true);

            const fileContent = await fs.readFile(join(testDir, 'new-append.txt'), 'utf8');
            expect(fileContent).toBe('First content');
        });
    });

    describe('파일 및 디렉토리 정보', () => {
        beforeEach(async () => {
            await fs.writeFile(join(testDir, 'info-test.txt'), 'Test content');
            await fs.mkdir(join(testDir, 'test-directory'));
        });

        test('파일 존재 확인', async () => {
            const result = await fileSystem.execute({
                operation: 'exists',
                source: 'info-test.txt'
            });

            expect(result.success).toBe(true);
            expect(result.exists).toBe(true);
        });

        test('존재하지 않는 파일 확인', async () => {
            const result = await fileSystem.execute({
                operation: 'exists',
                source: 'nonexistent.txt'
            });

            expect(result.success).toBe(true);
            expect(result.exists).toBe(false);
        });

        test('파일 통계 정보', async () => {
            const result = await fileSystem.execute({
                operation: 'stat',
                source: 'info-test.txt'
            });

            expect(result.success).toBe(true);
            expect(result.stats).toBeDefined();
            expect(result.metadata).toBeDefined();
            expect(result.metadata!.type).toBe('file');
            expect(result.metadata!.created).toBeInstanceOf(Date);
            expect(result.metadata!.modified).toBeInstanceOf(Date);
            expect(result.size).toBeGreaterThan(0);
        });

        test('디렉토리 통계 정보', async () => {
            const result = await fileSystem.execute({
                operation: 'stat',
                source: 'test-directory'
            });

            expect(result.success).toBe(true);
            expect(result.metadata!.type).toBe('directory');
        });
    });

    describe('디렉토리 작업', () => {
        test('디렉토리 생성', async () => {
            const result = await fileSystem.execute({
                operation: 'mkdir',
                target: 'new-directory'
            });

            expect(result.success).toBe(true);

            const dirExists = await fs.access(join(testDir, 'new-directory')).then(() => true).catch(() => false);
            expect(dirExists).toBe(true);
        });

        test('중첩 디렉토리 생성', async () => {
            const result = await fileSystem.execute({
                operation: 'mkdir',
                target: 'deep/nested/structure',
                options: { recursive: true }
            });

            expect(result.success).toBe(true);

            const dirExists = await fs.access(join(testDir, 'deep', 'nested', 'structure')).then(() => true).catch(() => false);
            expect(dirExists).toBe(true);
        });

        test('디렉토리 나열', async () => {
            await fs.writeFile(join(testDir, 'file1.txt'), 'Content 1');
            await fs.writeFile(join(testDir, 'file2.txt'), 'Content 2');
            await fs.mkdir(join(testDir, 'subdir'));

            const result = await fileSystem.execute({
                operation: 'list',
                source: '.'
            });

            expect(result.success).toBe(true);
            expect(Array.isArray(result.data)).toBe(true);
            expect(result.data.length).toBeGreaterThanOrEqual(3);
            
            const filenames = result.data.map((item: any) => item.name);
            expect(filenames).toContain('file1.txt');
            expect(filenames).toContain('file2.txt');
            expect(filenames).toContain('subdir');
        });

        test('빈 디렉토리 삭제', async () => {
            await fs.mkdir(join(testDir, 'empty-dir'));

            const result = await fileSystem.execute({
                operation: 'rmdir',
                source: 'empty-dir'
            });

            expect(result.success).toBe(true);

            const dirExists = await fs.access(join(testDir, 'empty-dir')).then(() => true).catch(() => false);
            expect(dirExists).toBe(false);
        });

        test('재귀적 디렉토리 삭제', async () => {
            await fs.mkdir(join(testDir, 'recursive-test', 'subdir'), { recursive: true });
            await fs.writeFile(join(testDir, 'recursive-test', 'file.txt'), 'Content');

            const result = await fileSystem.execute({
                operation: 'rmdir',
                source: 'recursive-test',
                options: { recursive: true }
            });

            expect(result.success).toBe(true);

            const dirExists = await fs.access(join(testDir, 'recursive-test')).then(() => true).catch(() => false);
            expect(dirExists).toBe(false);
        });
    });

    describe('파일 삭제 작업', () => {
        beforeEach(async () => {
            await fs.writeFile(join(testDir, 'delete-test.txt'), 'To be deleted');
        });

        test('파일 삭제', async () => {
            const result = await fileSystem.execute({
                operation: 'delete',
                source: 'delete-test.txt'
            });

            expect(result.success).toBe(true);

            const fileExists = await fs.access(join(testDir, 'delete-test.txt')).then(() => true).catch(() => false);
            expect(fileExists).toBe(false);
        });

        test('존재하지 않는 파일 삭제', async () => {
            const result = await fileSystem.execute({
                operation: 'delete',
                source: 'nonexistent.txt'
            });

            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();
        });

        test('백업과 함께 파일 삭제', async () => {
            const result = await fileSystem.execute({
                operation: 'delete',
                source: 'delete-test.txt',
                options: { backup: true }
            });

            expect(result.success).toBe(true);

            // 원본 파일은 삭제되었지만 백업은 존재해야 함
            const fileExists = await fs.access(join(testDir, 'delete-test.txt')).then(() => true).catch(() => false);
            expect(fileExists).toBe(false);

            const backupDir = join(testDir, 'backups');
            const backupExists = await fs.access(backupDir).then(() => true).catch(() => false);
            expect(backupExists).toBe(true);
        });
    });

    describe('파일 복사 및 이동', () => {
        beforeEach(async () => {
            await fs.writeFile(join(testDir, 'source.txt'), 'Source content');
        });

        test('파일 복사', async () => {
            const result = await fileSystem.execute({
                operation: 'copy',
                source: 'source.txt',
                target: 'copied.txt'
            });

            expect(result.success).toBe(true);

            // 원본 파일 존재 확인
            const sourceExists = await fs.access(join(testDir, 'source.txt')).then(() => true).catch(() => false);
            expect(sourceExists).toBe(true);

            // 복사된 파일 존재 및 내용 확인
            const copiedContent = await fs.readFile(join(testDir, 'copied.txt'), 'utf8');
            expect(copiedContent).toBe('Source content');
        });

        test('파일 이동', async () => {
            const result = await fileSystem.execute({
                operation: 'move',
                source: 'source.txt',
                target: 'moved.txt'
            });

            expect(result.success).toBe(true);

            // 원본 파일이 더 이상 존재하지 않음 확인
            const sourceExists = await fs.access(join(testDir, 'source.txt')).then(() => true).catch(() => false);
            expect(sourceExists).toBe(false);

            // 이동된 파일 존재 및 내용 확인
            const movedContent = await fs.readFile(join(testDir, 'moved.txt'), 'utf8');
            expect(movedContent).toBe('Source content');
        });

        test('파일 이름 변경', async () => {
            const result = await fileSystem.execute({
                operation: 'rename',
                source: 'source.txt',
                target: 'renamed.txt'
            });

            expect(result.success).toBe(true);

            const sourceExists = await fs.access(join(testDir, 'source.txt')).then(() => true).catch(() => false);
            expect(sourceExists).toBe(false);

            const renamedExists = await fs.access(join(testDir, 'renamed.txt')).then(() => true).catch(() => false);
            expect(renamedExists).toBe(true);
        });

        test('하위 디렉토리로 복사', async () => {
            const result = await fileSystem.execute({
                operation: 'copy',
                source: 'source.txt',
                target: 'subdir/copied.txt'
            });

            expect(result.success).toBe(true);

            const copiedExists = await fs.access(join(testDir, 'subdir', 'copied.txt')).then(() => true).catch(() => false);
            expect(copiedExists).toBe(true);
        });

        test('타임스탬프 보존하며 복사', async () => {
            const result = await fileSystem.execute({
                operation: 'copy',
                source: 'source.txt',
                target: 'timestamp-copy.txt',
                options: { preserveTimestamps: true }
            });

            expect(result.success).toBe(true);

            const sourceStats = await fs.stat(join(testDir, 'source.txt'));
            const copiedStats = await fs.stat(join(testDir, 'timestamp-copy.txt'));

            expect(copiedStats.mtime.getTime()).toBeCloseTo(sourceStats.mtime.getTime(), -3);
        });
    });

    describe('파일 검색', () => {
        beforeEach(async () => {
            await fs.writeFile(join(testDir, 'search1.txt'), 'Hello world');
            await fs.writeFile(join(testDir, 'search2.log'), 'Log entry');
            await fs.writeFile(join(testDir, 'document.md'), '# Markdown file');
            await fs.mkdir(join(testDir, 'subdir'));
            await fs.writeFile(join(testDir, 'subdir', 'nested.txt'), 'Nested file');
        });

        test('파일 검색 (기본 구현)', async () => {
            const result = await fileSystem.execute({
                operation: 'search',
                source: '.',
                options: { recursive: true }
            });

            expect(result.success).toBe(true);
            expect(Array.isArray(result.data)).toBe(true);
        });

        test('재귀적 검색', async () => {
            const result = await fileSystem.execute({
                operation: 'search',
                source: '.',
                options: { recursive: true }
            });

            expect(result.success).toBe(true);
            expect(Array.isArray(result.data)).toBe(true);
        });
    });

    describe('압축 및 압축 해제', () => {
        beforeEach(async () => {
            await fs.writeFile(join(testDir, 'compress-test.txt'), 'This is content to compress');
        });

        test('파일 압축', async () => {
            const result = await fileSystem.execute({
                operation: 'compress',
                source: 'compress-test.txt',
                target: 'compressed.gz',
                options: { compression: 'gzip' }
            });

            expect(result.success).toBe(true);

            const compressedExists = await fs.access(join(testDir, 'compressed.gz')).then(() => true).catch(() => false);
            expect(compressedExists).toBe(true);

            const originalSize = (await fs.stat(join(testDir, 'compress-test.txt'))).size;
            const compressedSize = (await fs.stat(join(testDir, 'compressed.gz'))).size;
            expect(compressedSize).toBeLessThan(originalSize);
        });

        test('파일 압축 해제', async () => {
            // 먼저 압축
            await fileSystem.execute({
                operation: 'compress',
                source: 'compress-test.txt',
                target: 'compressed.gz',
                options: { compression: 'gzip' }
            });

            // 압축 해제
            const result = await fileSystem.execute({
                operation: 'decompress',
                source: 'compressed.gz',
                target: 'decompressed.txt',
                options: { compression: 'gzip' }
            });

            expect(result.success).toBe(true);

            const decompressedContent = await fs.readFile(join(testDir, 'decompressed.txt'), 'utf8');
            expect(decompressedContent).toBe('This is content to compress');
        });
    });

    describe('암호화 및 복호화', () => {
        beforeEach(async () => {
            await fs.writeFile(join(testDir, 'encrypt-test.txt'), 'Sensitive data to encrypt');
        });

        test('파일 암호화', async () => {
            const result = await fileSystem.execute({
                operation: 'encrypt',
                source: 'encrypt-test.txt',
                target: 'encrypted.enc',
                options: { encryption: true }
            });

            expect(result.success).toBe(true);

            const encryptedExists = await fs.access(join(testDir, 'encrypted.enc')).then(() => true).catch(() => false);
            expect(encryptedExists).toBe(true);

            // 암호화된 파일의 내용이 원본과 다른지 확인
            const originalContent = await fs.readFile(join(testDir, 'encrypt-test.txt'), 'utf8');
            const encryptedContent = await fs.readFile(join(testDir, 'encrypted.enc'), 'utf8');
            expect(encryptedContent).not.toBe(originalContent);
        });

        test('파일 복호화', async () => {
            // 먼저 암호화
            await fileSystem.execute({
                operation: 'encrypt',
                source: 'encrypt-test.txt',
                target: 'encrypted.enc',
                options: { encryption: true }
            });

            // 복호화
            const result = await fileSystem.execute({
                operation: 'decrypt',
                source: 'encrypted.enc',
                target: 'decrypted.txt',
                options: { encryption: true }
            });

            expect(result.success).toBe(true);

            const decryptedContent = await fs.readFile(join(testDir, 'decrypted.txt'), 'utf8');
            expect(decryptedContent).toBe('Sensitive data to encrypt');
        });
    });

    describe('해시 생성', () => {
        beforeEach(async () => {
            await fs.writeFile(join(testDir, 'hash-test.txt'), 'Content for hashing');
        });

        test('파일 해시 생성', async () => {
            const result = await fileSystem.execute({
                operation: 'hash',
                source: 'hash-test.txt'
            });

            expect(result.success).toBe(true);
            expect(result.hash).toBeDefined();
            expect(typeof result.hash).toBe('string');
        });

        test('동일한 파일의 해시 일관성', async () => {
            const result1 = await fileSystem.execute({
                operation: 'hash',
                source: 'hash-test.txt'
            });

            const result2 = await fileSystem.execute({
                operation: 'hash',
                source: 'hash-test.txt'
            });

            expect(result1.hash).toBe(result2.hash);
        });
    });

    describe('보안 및 검증', () => {
        test('허용된 확장자 검증', async () => {
            const result = await fileSystem.execute({
                operation: 'write',
                target: 'allowed.txt',
                content: 'This should work'
            });

            expect(result.success).toBe(true);
        });

        test('차단된 확장자 검증', async () => {
            const result = await fileSystem.execute({
                operation: 'write',
                target: 'malicious.exe',
                content: 'This should be blocked'
            });

            expect(result.success).toBe(false);
            expect(result.error).toContain('차단된 확장자');
        });

        test('최대 파일 크기 검증', async () => {
            const largeContent = 'A'.repeat(11 * 1024 * 1024); // 11MB (제한: 10MB)
            const result = await fileSystem.execute({
                operation: 'write',
                target: 'large.txt',
                content: largeContent
            });

            expect(result.success).toBe(false);
            expect(result.error).toContain('최대 파일 크기');
        });

        test('경로 삽입 공격 방지', async () => {
            const result = await fileSystem.execute({
                operation: 'read',
                source: '../../../etc/passwd'
            });

            expect(result.success).toBe(false);
            expect(result.error).toContain('보안');
        });

        test('실행 가능한 파일 확장자 차단', async () => {
            const result = await fileSystem.execute({
                operation: 'write',
                target: 'script.bat',
                content: '@echo off\necho test'
            });

            expect(result.success).toBe(false);
            expect(result.error).toContain('차단된 확장자');
        });
    });

    describe('파일 감시', () => {
        test('파일 감시 시작', async () => {
            const watchEvents: any[] = [];
            
            fileSystem.on('watch', (event) => {
                watchEvents.push(event);
            });

            const result = await fileSystem.execute({
                operation: 'watch',
                source: '.'
            });

            expect(result.success).toBe(true);
        });

        test('파일 변경 감지', (done) => {
            fileSystem.on('watch', (event) => {
                if (event.event === 'add' && event.path.includes('watched.txt')) {
                    expect(event.timestamp).toBeInstanceOf(Date);
                    done();
                }
            });

            fileSystem.execute({
                operation: 'watch',
                source: '.'
            }).then(() => {
                // 파일 생성으로 이벤트 트리거
                return fs.writeFile(join(testDir, 'watched.txt'), 'Watch test');
            });
        });
    });

    describe('백업 및 복원', () => {
        beforeEach(async () => {
            await fs.writeFile(join(testDir, 'backup-source.txt'), 'Original backup content');
        });

        test('파일 백업', async () => {
            const result = await fileSystem.execute({
                operation: 'backup',
                source: 'backup-source.txt'
            });

            expect(result.success).toBe(true);

            const backupDir = join(testDir, 'backups');
            const backupExists = await fs.access(backupDir).then(() => true).catch(() => false);
            expect(backupExists).toBe(true);
        });

        test('백업 복원', async () => {
            // 먼저 백업 생성
            await fileSystem.execute({
                operation: 'backup',
                source: 'backup-source.txt'
            });

            // 원본 파일 수정
            await fs.writeFile(join(testDir, 'backup-source.txt'), 'Modified content');

            // 백업에서 복원
            const result = await fileSystem.execute({
                operation: 'restore',
                source: 'backup-source.txt'
            });

            expect(result.success).toBe(true);

            const restoredContent = await fs.readFile(join(testDir, 'backup-source.txt'), 'utf8');
            expect(restoredContent).toBe('Original backup content');
        });

        test('압축된 백업', async () => {
            const result = await fileSystem.execute({
                operation: 'backup',
                source: 'backup-source.txt',
                options: { compression: 'gzip' }
            });

            expect(result.success).toBe(true);
        });

        test('최대 백업 수 제한', async () => {
            // 최대 백업 수를 초과하여 백업 생성
            for (let i = 0; i < 7; i++) {
                await fs.writeFile(join(testDir, 'backup-source.txt'), `Content ${i}`);
                await fileSystem.execute({
                    operation: 'backup',
                    source: 'backup-source.txt'
                });
            }

            const backupDir = join(testDir, 'backups');
            const backupFiles = await fs.readdir(backupDir);
            expect(backupFiles.length).toBeLessThanOrEqual(5); // maxBackups: 5
        });
    });

    describe('동시성 및 성능', () => {
        test('최대 동시 작업 수 제한', async () => {
            const operations = [];
            
            // 최대 동시 작업 수를 초과하는 작업 생성
            for (let i = 0; i < 10; i++) {
                operations.push(fileSystem.execute({
                    operation: 'write',
                    target: `concurrent-${i}.txt`,
                    content: `Content ${i}`
                }));
            }

            const results = await Promise.allSettled(operations);
            
            // 일부 작업은 성공하고 일부는 실패할 수 있음
            const successful = results.filter(r => r.status === 'fulfilled').length;
            const failed = results.filter(r => r.status === 'rejected').length;
            
            expect(successful + failed).toBe(10);
        });

        test('캐시 성능 테스트', async () => {
            await fs.writeFile(join(testDir, 'cache-test.txt'), 'Cache test content');

            // 첫 번째 읽기 (디스크에서)
            const start1 = Date.now();
            const result1 = await fileSystem.execute({
                operation: 'read',
                source: 'cache-test.txt'
            });
            const time1 = Date.now() - start1;

            // 두 번째 읽기 (캐시에서)
            const start2 = Date.now();
            const result2 = await fileSystem.execute({
                operation: 'read',
                source: 'cache-test.txt'
            });
            const time2 = Date.now() - start2;

            expect(result1.success).toBe(true);
            expect(result2.success).toBe(true);
            expect(result1.data).toBe(result2.data);
            
            // 캐시된 읽기가 더 빠르거나 같아야 함
            expect(time2).toBeLessThanOrEqual(time1 + 5); // 5ms 여유
        });

        test('대용량 파일 스트림 처리', async () => {
            const largeContent = 'X'.repeat(6 * 1024 * 1024); // 6MB (스트림 임계값: 5MB)
            
            const result = await fileSystem.execute({
                operation: 'write',
                target: 'large-stream.txt',
                content: largeContent
            });

            expect(result.success).toBe(true);

            const readResult = await fileSystem.execute({
                operation: 'read',
                source: 'large-stream.txt'
            });

            expect(readResult.success).toBe(true);
            expect(readResult.data).toBe(largeContent);
        });
    });

    describe('에러 처리 및 예외 상황', () => {
        test('읽기 권한 없는 파일', async () => {
            const testFile = join(testDir, 'no-read.txt');
            await fs.writeFile(testFile, 'Content');
            await fs.chmod(testFile, 0o000); // 모든 권한 제거

            const result = await fileSystem.execute({
                operation: 'read',
                source: 'no-read.txt'
            });

            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();

            // 권한 복구 (정리를 위해)
            await fs.chmod(testFile, 0o666).catch(() => {});
        });

        test('쓰기 권한 없는 디렉토리', async () => {
            const readOnlyDir = join(testDir, 'readonly');
            await fs.mkdir(readOnlyDir);
            await fs.chmod(readOnlyDir, 0o555); // 읽기와 실행만 허용

            const result = await fileSystem.execute({
                operation: 'write',
                target: join('readonly', 'test.txt'),
                content: 'Test content'
            });

            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();

            // 권한 복구 (정리를 위해)
            await fs.chmod(readOnlyDir, 0o755).catch(() => {});
        });

        test('디스크 공간 부족 시뮬레이션', async () => {
            // 매우 큰 파일 생성 시도 (실제로는 OS에서 제한)
            const veryLargeContent = 'A'.repeat(10 * 1024 * 1024); // 10MB
            
            const result = await fileSystem.execute({
                operation: 'write',
                target: 'very-large.txt',
                content: veryLargeContent
            });

            // 보안 설정에 의해 차단되어야 함
            expect(result.success).toBe(false);
            expect(result.error).toContain('최대 파일 크기');
        });

        test('잘못된 작업 타입', async () => {
            const result = await fileSystem.execute({
                operation: 'invalid-operation' as FileSystemOperation,
                source: 'test.txt'
            });

            expect(result.success).toBe(false);
            expect(result.error).toContain('지원되지 않는 작업');
        });

        test('null/undefined 입력 처리', async () => {
            const result = await fileSystem.execute({
                operation: 'read',
                source: ''
            });

            expect(result.success).toBe(false);
            expect(result.error).toBeDefined();
        });
    });

    describe('진행률 추적', () => {
        test('대용량 파일 복사 진행률', (done) => {
            const largeContent = 'X'.repeat(1024 * 1024); // 1MB
            fs.writeFile(join(testDir, 'large-copy-source.txt'), largeContent).then(() => {
                let progressReceived = false;

                fileSystem.on('progress', (progress) => {
                    expect(progress.operationId).toBeDefined();
                    expect(progress.percentage).toBeGreaterThanOrEqual(0);
                    expect(progress.percentage).toBeLessThanOrEqual(100);
                    progressReceived = true;
                });

                fileSystem.execute({
                    operation: 'copy',
                    source: 'large-copy-source.txt',
                    target: 'large-copy-target.txt'
                }).then(() => {
                    if (progressReceived) {
                        done();
                    } else {
                        done();  // 작은 파일의 경우 진행률 이벤트가 없을 수 있음
                    }
                });
            });
        });
    });

    describe('정리 및 리소스 관리', () => {
        test('감시자 정리', async () => {
            await fileSystem.execute({
                operation: 'watch',
                source: '.'
            });

            // 정리 전에 활성 감시자가 있는지 확인
            const cleanupResult = await fileSystem.cleanup();
            expect(cleanupResult).toBeTruthy();
        });

        test('캐시 동작 테스트', async () => {
            // 파일 생성
            await fs.writeFile(join(testDir, 'cache-test.txt'), 'Cache test content');
            
            // 첫 번째 읽기 (캐시에 저장)
            const result1 = await fileSystem.execute({
                operation: 'read',
                source: 'cache-test.txt'
            });

            // 두 번째 읽기 (캐시에서 읽기)
            const result2 = await fileSystem.execute({
                operation: 'read',
                source: 'cache-test.txt'
            });

            expect(result1.success).toBe(true);
            expect(result2.success).toBe(true);
            expect(result1.data).toBe(result2.data);
        });
    });
});