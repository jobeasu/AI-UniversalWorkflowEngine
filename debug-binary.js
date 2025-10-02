const { EnterpriseFileSystem } = require('./packages/components/src/integration/FileSystem-enterprise.ts');
const { promises: fs } = require('fs');
const { join } = require('path');
const { tmpdir } = require('os');

async function test() {
    const testDir = join(tmpdir(), 'enterprise-fs-debug');
    await fs.mkdir(testDir, { recursive: true });
    
    // 바이너리 파일 생성
    await fs.writeFile(join(testDir, 'binary.dat'), Buffer.from([0x48, 0x65, 0x6c, 0x6c, 0x6f]));
    
    const fileSystem = new EnterpriseFileSystem({
        basePath: testDir,
        encryption: { enabled: true, algorithm: 'aes-256-cbc', key: 'test-encryption-key-32-chars-long!' }
    });
    
    try {
        const result = await fileSystem.execute({
            operation: 'read',
            source: 'binary.dat',
            options: { encoding: 'binary' }
        });
        
        console.log('Result:', result);
    } catch (error) {
        console.error('Error:', error);
    }
    
    // 정리
    await fs.rm(testDir, { recursive: true, force: true });
}

test();