/**
 * FileSystem.ts
 * 파일 시스템 통합 컴포넌트
 * 파일 및 디렉토리 조작 기능 제공
 */

import { EventEmitter } from 'events';
import * as path from 'path';

export interface FileSystemConfig {
    basePath?: string;
    encoding?: 'utf8' | 'ascii' | 'binary' | 'base64' | 'hex';
    createDirectories?: boolean;
    permissions?: {
        read: boolean;
        write: boolean;
        execute: boolean;
    };
    maxFileSize?: number; // bytes
    allowedExtensions?: string[];
    restrictedPaths?: string[];
}

export interface FileOperation {
    operation: 'read' | 'write' | 'append' | 'delete' | 'list' | 'exists' | 'mkdir' | 'rmdir' | 'copy' | 'move' | 'stat';
    path: string;
    content?: string | Buffer;
    options?: any;
    targetPath?: string; // for copy/move operations
}

export interface FileSystemResult {
    success: boolean;
    data?: any;
    path?: string;
    size?: number;
    error?: string;
    metadata?: FileStats;
}

export interface FileStats {
    path: string;
    size: number;
    isFile: boolean;
    isDirectory: boolean;
    created: Date;
    modified: Date;
    accessed: Date;
    permissions: {
        readable: boolean;
        writable: boolean;
        executable: boolean;
    };
    extension?: string;
    mimeType?: string;
}

export interface DirectoryEntry {
    name: string;
    path: string;
    isFile: boolean;
    isDirectory: boolean;
    size: number;
    modified: Date;
    extension?: string;
}

export class FileSystem extends EventEmitter {
    private config: FileSystemConfig;
    private operationStats = {
        totalOperations: 0,
        successfulOperations: 0,
        failedOperations: 0,
        totalBytesRead: 0,
        totalBytesWritten: 0
    };

    constructor(config: FileSystemConfig = {}) {
        super();
        this.config = {
            basePath: config.basePath || process.cwd(),
            encoding: config.encoding || 'utf8',
            createDirectories: config.createDirectories ?? true,
            permissions: config.permissions || { read: true, write: true, execute: false },
            maxFileSize: config.maxFileSize || 100 * 1024 * 1024, // 100MB
            allowedExtensions: config.allowedExtensions || [],
            restrictedPaths: config.restrictedPaths || []
        };
    }

    /**
     * 파일 시스템 작업 실행
     */
    async execute(operation: FileOperation): Promise<FileSystemResult> {
        const startTime = performance.now();
        this.operationStats.totalOperations++;

        try {
            // 경로 검증
            const resolvedPath = this.resolvePath(operation.path);
            this.validatePath(resolvedPath);

            let result: FileSystemResult;

            switch (operation.operation) {
                case 'read':
                    result = await this.readFile(resolvedPath, operation.options);
                    break;
                case 'write':
                    result = await this.writeFile(resolvedPath, operation.content, operation.options);
                    break;
                case 'append':
                    result = await this.appendFile(resolvedPath, operation.content, operation.options);
                    break;
                case 'delete':
                    result = await this.deleteFile(resolvedPath);
                    break;
                case 'list':
                    result = await this.listDirectory(resolvedPath, operation.options);
                    break;
                case 'exists':
                    result = await this.fileExists(resolvedPath);
                    break;
                case 'mkdir':
                    result = await this.createDirectory(resolvedPath, operation.options);
                    break;
                case 'rmdir':
                    result = await this.removeDirectory(resolvedPath, operation.options);
                    break;
                case 'copy':
                    if (!operation.targetPath) throw new Error('복사 작업에는 targetPath가 필요합니다');
                    result = await this.copyFile(resolvedPath, this.resolvePath(operation.targetPath));
                    break;
                case 'move':
                    if (!operation.targetPath) throw new Error('이동 작업에는 targetPath가 필요합니다');
                    result = await this.moveFile(resolvedPath, this.resolvePath(operation.targetPath));
                    break;
                case 'stat':
                    result = await this.getFileStats(resolvedPath);
                    break;
                default:
                    throw new Error(`지원하지 않는 파일 시스템 작업: ${operation.operation}`);
            }

            const executionTime = performance.now() - startTime;
            this.operationStats.successfulOperations++;

            this.emit('operationCompleted', {
                operation: operation.operation,
                path: resolvedPath,
                success: result.success,
                executionTime,
                timestamp: new Date()
            });

            return result;

        } catch (error) {
            const executionTime = performance.now() - startTime;
            this.operationStats.failedOperations++;

            const errorResult: FileSystemResult = {
                success: false,
                path: operation.path,
                error: error instanceof Error ? error.message : String(error)
            };

            this.emit('operationError', {
                operation: operation.operation,
                path: operation.path,
                error: errorResult.error,
                executionTime,
                timestamp: new Date()
            });

            return errorResult;
        }
    }

    /**
     * 파일 읽기
     */
    private async readFile(filePath: string, options?: any): Promise<FileSystemResult> {
        await this.simulateDelay(10, 50);

        // 파일 존재 확인
        const exists = await this.checkFileExists(filePath);
        if (!exists) {
            throw new Error(`파일을 찾을 수 없습니다: ${filePath}`);
        }

        // 권한 확인
        if (!this.config.permissions?.read) {
            throw new Error('파일 읽기 권한이 없습니다');
        }

        // 시뮬레이션된 파일 내용
        const content = this.generateSampleContent(filePath);
        const size = Buffer.byteLength(content, this.config.encoding);
        
        this.operationStats.totalBytesRead += size;

        return {
            success: true,
            data: content,
            path: filePath,
            size,
            metadata: await this.generateFileStats(filePath)
        };
    }

    /**
     * 파일 쓰기
     */
    private async writeFile(filePath: string, content?: string | Buffer, options?: any): Promise<FileSystemResult> {
        await this.simulateDelay(15, 80);

        if (!content) {
            throw new Error('쓸 내용이 필요합니다');
        }

        // 권한 확인
        if (!this.config.permissions?.write) {
            throw new Error('파일 쓰기 권한이 없습니다');
        }

        // 파일 크기 확인
        const size = typeof content === 'string' 
            ? Buffer.byteLength(content, this.config.encoding)
            : content.length;

        if (size > this.config.maxFileSize!) {
            throw new Error(`파일 크기가 최대 허용 크기(${this.config.maxFileSize} bytes)를 초과합니다`);
        }

        // 확장자 확인
        if (this.config.allowedExtensions?.length) {
            const ext = path.extname(filePath).toLowerCase();
            if (!this.config.allowedExtensions.includes(ext)) {
                throw new Error(`허용되지 않는 파일 확장자: ${ext}`);
            }
        }

        // 디렉토리 생성
        if (this.config.createDirectories) {
            const dir = path.dirname(filePath);
            await this.ensureDirectory(dir);
        }

        this.operationStats.totalBytesWritten += size;

        return {
            success: true,
            path: filePath,
            size,
            metadata: await this.generateFileStats(filePath)
        };
    }

    /**
     * 파일에 내용 추가
     */
    private async appendFile(filePath: string, content?: string | Buffer, options?: any): Promise<FileSystemResult> {
        await this.simulateDelay(12, 60);

        if (!content) {
            throw new Error('추가할 내용이 필요합니다');
        }

        // 권한 확인
        if (!this.config.permissions?.write) {
            throw new Error('파일 쓰기 권한이 없습니다');
        }

        const size = typeof content === 'string' 
            ? Buffer.byteLength(content, this.config.encoding)
            : content.length;

        this.operationStats.totalBytesWritten += size;

        return {
            success: true,
            path: filePath,
            size,
            metadata: await this.generateFileStats(filePath)
        };
    }

    /**
     * 파일 삭제
     */
    private async deleteFile(filePath: string): Promise<FileSystemResult> {
        await this.simulateDelay(8, 40);

        // 권한 확인
        if (!this.config.permissions?.write) {
            throw new Error('파일 삭제 권한이 없습니다');
        }

        // 파일 존재 확인
        const exists = await this.checkFileExists(filePath);
        if (!exists) {
            throw new Error(`파일을 찾을 수 없습니다: ${filePath}`);
        }

        return {
            success: true,
            path: filePath
        };
    }

    /**
     * 디렉토리 목록 조회
     */
    private async listDirectory(dirPath: string, options?: any): Promise<FileSystemResult> {
        await this.simulateDelay(20, 100);

        // 권한 확인
        if (!this.config.permissions?.read) {
            throw new Error('디렉토리 읽기 권한이 없습니다');
        }

        // 디렉토리 존재 확인
        const exists = await this.checkDirectoryExists(dirPath);
        if (!exists) {
            throw new Error(`디렉토리를 찾을 수 없습니다: ${dirPath}`);
        }

        // 시뮬레이션된 디렉토리 목록
        const entries = await this.generateDirectoryEntries(dirPath);

        // 필터링 옵션 적용
        let filteredEntries = entries;
        if (options?.pattern) {
            const regex = new RegExp(options.pattern, 'i');
            filteredEntries = entries.filter(entry => regex.test(entry.name));
        }

        if (options?.fileType) {
            if (options.fileType === 'file') {
                filteredEntries = filteredEntries.filter(entry => entry.isFile);
            } else if (options.fileType === 'directory') {
                filteredEntries = filteredEntries.filter(entry => entry.isDirectory);
            }
        }

        // 정렬
        if (options?.sortBy) {
            filteredEntries.sort((a, b) => {
                switch (options.sortBy) {
                    case 'name':
                        return a.name.localeCompare(b.name);
                    case 'size':
                        return b.size - a.size;
                    case 'modified':
                        return b.modified.getTime() - a.modified.getTime();
                    default:
                        return 0;
                }
            });
        }

        return {
            success: true,
            data: filteredEntries,
            path: dirPath
        };
    }

    /**
     * 파일/디렉토리 존재 확인
     */
    private async fileExists(filePath: string): Promise<FileSystemResult> {
        await this.simulateDelay(3, 15);

        const exists = await this.checkFileExists(filePath) || await this.checkDirectoryExists(filePath);

        return {
            success: true,
            data: exists,
            path: filePath
        };
    }

    /**
     * 디렉토리 생성
     */
    private async createDirectory(dirPath: string, options?: any): Promise<FileSystemResult> {
        await this.simulateDelay(10, 50);

        // 권한 확인
        if (!this.config.permissions?.write) {
            throw new Error('디렉토리 생성 권한이 없습니다');
        }

        // 재귀적 생성 지원
        if (options?.recursive !== false) {
            await this.ensureDirectoryRecursive(dirPath);
        }

        return {
            success: true,
            path: dirPath,
            metadata: await this.generateDirectoryStats(dirPath)
        };
    }

    /**
     * 디렉토리 삭제
     */
    private async removeDirectory(dirPath: string, options?: any): Promise<FileSystemResult> {
        await this.simulateDelay(15, 75);

        // 권한 확인
        if (!this.config.permissions?.write) {
            throw new Error('디렉토리 삭제 권한이 없습니다');
        }

        // 디렉토리 존재 확인
        const exists = await this.checkDirectoryExists(dirPath);
        if (!exists) {
            throw new Error(`디렉토리를 찾을 수 없습니다: ${dirPath}`);
        }

        // 비어있지 않은 디렉토리 처리
        if (options?.force) {
            // 강제 삭제 (내용 포함)
            await this.simulateDelay(50, 200);
        } else {
            // 빈 디렉토리만 삭제
            const isEmpty = await this.isDirectoryEmpty(dirPath);
            if (!isEmpty) {
                throw new Error('디렉토리가 비어있지 않습니다. force 옵션을 사용하세요.');
            }
        }

        return {
            success: true,
            path: dirPath
        };
    }

    /**
     * 파일 복사
     */
    private async copyFile(sourcePath: string, targetPath: string): Promise<FileSystemResult> {
        await this.simulateDelay(20, 150);

        // 권한 확인
        if (!this.config.permissions?.read || !this.config.permissions?.write) {
            throw new Error('파일 복사에 필요한 권한이 없습니다');
        }

        // 원본 파일 존재 확인
        const sourceExists = await this.checkFileExists(sourcePath);
        if (!sourceExists) {
            throw new Error(`원본 파일을 찾을 수 없습니다: ${sourcePath}`);
        }

        // 대상 디렉토리 생성
        if (this.config.createDirectories) {
            const targetDir = path.dirname(targetPath);
            await this.ensureDirectory(targetDir);
        }

        // 시뮬레이션된 파일 크기
        const size = Math.floor(Math.random() * 1024 * 1024) + 1024; // 1KB ~ 1MB

        this.operationStats.totalBytesRead += size;
        this.operationStats.totalBytesWritten += size;

        return {
            success: true,
            path: targetPath,
            size,
            metadata: await this.generateFileStats(targetPath)
        };
    }

    /**
     * 파일 이동
     */
    private async moveFile(sourcePath: string, targetPath: string): Promise<FileSystemResult> {
        await this.simulateDelay(25, 120);

        // 권한 확인
        if (!this.config.permissions?.write) {
            throw new Error('파일 이동 권한이 없습니다');
        }

        // 원본 파일 존재 확인
        const sourceExists = await this.checkFileExists(sourcePath);
        if (!sourceExists) {
            throw new Error(`원본 파일을 찾을 수 없습니다: ${sourcePath}`);
        }

        // 대상 디렉토리 생성
        if (this.config.createDirectories) {
            const targetDir = path.dirname(targetPath);
            await this.ensureDirectory(targetDir);
        }

        return {
            success: true,
            path: targetPath,
            metadata: await this.generateFileStats(targetPath)
        };
    }

    /**
     * 파일 정보 조회
     */
    private async getFileStats(filePath: string): Promise<FileSystemResult> {
        await this.simulateDelay(5, 25);

        // 파일 존재 확인
        const exists = await this.checkFileExists(filePath) || await this.checkDirectoryExists(filePath);
        if (!exists) {
            throw new Error(`파일 또는 디렉토리를 찾을 수 없습니다: ${filePath}`);
        }

        const stats = await this.generateFileStats(filePath);

        return {
            success: true,
            data: stats,
            path: filePath,
            metadata: stats
        };
    }

    /**
     * 경로 해석
     */
    private resolvePath(filePath: string): string {
        if (path.isAbsolute(filePath)) {
            return path.normalize(filePath);
        }
        return path.resolve(this.config.basePath!, filePath);
    }

    /**
     * 경로 검증
     */
    private validatePath(filePath: string): void {
        // 제한된 경로 확인
        for (const restrictedPath of this.config.restrictedPaths || []) {
            if (filePath.startsWith(restrictedPath)) {
                throw new Error(`제한된 경로에 액세스할 수 없습니다: ${filePath}`);
            }
        }

        // 위험한 경로 패턴 확인
        if (filePath.includes('..') || filePath.includes('~')) {
            throw new Error(`안전하지 않은 경로입니다: ${filePath}`);
        }
    }

    /**
     * 파일 존재 확인 (시뮬레이션)
     */
    private async checkFileExists(filePath: string): Promise<boolean> {
        await this.simulateDelay(1, 5);
        
        // 시뮬레이션: 80% 확률로 존재
        if (filePath.includes('sample') || filePath.includes('test')) {
            return Math.random() > 0.2;
        }
        
        // 일반적인 파일 확장자들은 존재한다고 가정
        const ext = path.extname(filePath).toLowerCase();
        const commonExts = ['.txt', '.json', '.js', '.ts', '.md', '.log'];
        if (commonExts.includes(ext)) {
            return Math.random() > 0.3;
        }
        
        return Math.random() > 0.5;
    }

    /**
     * 디렉토리 존재 확인 (시뮬레이션)
     */
    private async checkDirectoryExists(dirPath: string): Promise<boolean> {
        await this.simulateDelay(1, 5);
        
        // 시뮬레이션: 일반적인 디렉토리들은 존재
        const commonDirs = ['src', 'dist', 'node_modules', 'test', 'docs', 'lib'];
        const dirName = path.basename(dirPath);
        
        if (commonDirs.includes(dirName)) {
            return true;
        }
        
        return Math.random() > 0.4;
    }

    /**
     * 디렉토리 생성 보장
     */
    private async ensureDirectory(dirPath: string): Promise<void> {
        await this.simulateDelay(5, 25);
        // 시뮬레이션: 디렉토리 생성 완료
    }

    /**
     * 재귀적 디렉토리 생성
     */
    private async ensureDirectoryRecursive(dirPath: string): Promise<void> {
        await this.simulateDelay(10, 50);
        // 시뮬레이션: 재귀적 디렉토리 생성 완료
    }

    /**
     * 디렉토리 비어있는지 확인
     */
    private async isDirectoryEmpty(dirPath: string): Promise<boolean> {
        await this.simulateDelay(3, 15);
        return Math.random() > 0.6; // 60% 확률로 비어있음
    }

    /**
     * 샘플 파일 내용 생성
     */
    private generateSampleContent(filePath: string): string {
        const ext = path.extname(filePath).toLowerCase();
        const filename = path.basename(filePath, ext);
        
        switch (ext) {
            case '.json':
                return JSON.stringify({
                    name: filename,
                    created: new Date().toISOString(),
                    data: "Sample JSON data",
                    version: "1.0.0"
                }, null, 2);
                
            case '.txt':
            case '.log':
                return `Sample text file: ${filename}\nCreated: ${new Date().toISOString()}\nContent: This is a sample text file with some content.`;
                
            case '.js':
                return `// ${filename}.js\n// Generated sample file\n\nconst ${filename} = {\n    name: '${filename}',\n    created: '${new Date().toISOString()}'\n};\n\nmodule.exports = ${filename};`;
                
            case '.ts':
                return `// ${filename}.ts\n// Generated sample TypeScript file\n\nexport interface ${filename}Config {\n    name: string;\n    created: string;\n}\n\nexport const ${filename}: ${filename}Config = {\n    name: '${filename}',\n    created: '${new Date().toISOString()}'\n};`;
                
            case '.md':
                return `# ${filename}\n\nGenerated sample markdown file.\n\n## Description\n\nThis is a sample markdown file created for demonstration purposes.\n\n- Created: ${new Date().toISOString()}\n- Type: Documentation\n- Status: Sample`;
                
            default:
                return `Sample file content for ${filename}${ext}\nGenerated: ${new Date().toISOString()}`;
        }
    }

    /**
     * 파일 통계 생성
     */
    private async generateFileStats(filePath: string): Promise<FileStats> {
        const ext = path.extname(filePath).toLowerCase();
        const now = new Date();
        const created = new Date(now.getTime() - Math.random() * 30 * 24 * 60 * 60 * 1000); // 최근 30일 내
        const modified = new Date(created.getTime() + Math.random() * (now.getTime() - created.getTime()));
        
        return {
            path: filePath,
            size: Math.floor(Math.random() * 1024 * 1024) + 1024, // 1KB ~ 1MB
            isFile: true,
            isDirectory: false,
            created,
            modified,
            accessed: now,
            permissions: {
                readable: this.config.permissions?.read ?? true,
                writable: this.config.permissions?.write ?? true,
                executable: this.config.permissions?.execute ?? false
            },
            extension: ext,
            mimeType: this.getMimeType(ext)
        };
    }

    /**
     * 디렉토리 통계 생성
     */
    private async generateDirectoryStats(dirPath: string): Promise<FileStats> {
        const now = new Date();
        const created = new Date(now.getTime() - Math.random() * 60 * 24 * 60 * 60 * 1000); // 최근 60일 내
        const modified = new Date(created.getTime() + Math.random() * (now.getTime() - created.getTime()));
        
        return {
            path: dirPath,
            size: 0, // 디렉토리 크기는 0
            isFile: false,
            isDirectory: true,
            created,
            modified,
            accessed: now,
            permissions: {
                readable: this.config.permissions?.read ?? true,
                writable: this.config.permissions?.write ?? true,
                executable: true // 디렉토리는 실행 권한 필요
            }
        };
    }

    /**
     * 디렉토리 엔트리 생성
     */
    private async generateDirectoryEntries(dirPath: string): Promise<DirectoryEntry[]> {
        const entries: DirectoryEntry[] = [];
        const numEntries = Math.floor(Math.random() * 10) + 1; // 1-10개 항목
        
        for (let i = 0; i < numEntries; i++) {
            const isFile = Math.random() > 0.3; // 70% 확률로 파일
            const name = isFile 
                ? `file${i + 1}.${this.getRandomExtension()}`
                : `directory${i + 1}`;
            
            entries.push({
                name,
                path: path.join(dirPath, name),
                isFile,
                isDirectory: !isFile,
                size: isFile ? Math.floor(Math.random() * 1024 * 100) + 100 : 0,
                modified: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000),
                extension: isFile ? path.extname(name).toLowerCase() : undefined
            });
        }
        
        return entries;
    }

    /**
     * MIME 타입 반환
     */
    private getMimeType(extension: string): string {
        const mimeTypes: Record<string, string> = {
            '.txt': 'text/plain',
            '.json': 'application/json',
            '.js': 'application/javascript',
            '.ts': 'application/typescript',
            '.html': 'text/html',
            '.css': 'text/css',
            '.md': 'text/markdown',
            '.xml': 'application/xml',
            '.pdf': 'application/pdf',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
            '.gif': 'image/gif',
            '.svg': 'image/svg+xml',
            '.mp4': 'video/mp4',
            '.mp3': 'audio/mpeg',
            '.zip': 'application/zip'
        };
        
        return mimeTypes[extension] || 'application/octet-stream';
    }

    /**
     * 랜덤 파일 확장자 반환
     */
    private getRandomExtension(): string {
        const extensions = ['txt', 'json', 'js', 'ts', 'md', 'log', 'csv', 'xml'];
        return extensions[Math.floor(Math.random() * extensions.length)];
    }

    /**
     * 지연 시뮬레이션
     */
    private async simulateDelay(min: number, max: number): Promise<void> {
        const delay = Math.random() * (max - min) + min;
        return new Promise(resolve => setTimeout(resolve, delay));
    }

    /**
     * 통계 정보 반환
     */
    getStats() {
        return { ...this.operationStats };
    }

    /**
     * 설정 정보 반환
     */
    getConfig(): FileSystemConfig {
        return { ...this.config };
    }

    /**
     * 설정 업데이트
     */
    updateConfig(newConfig: Partial<FileSystemConfig>): void {
        this.config = { ...this.config, ...newConfig };
        this.emit('configUpdated', { config: this.config, timestamp: new Date() });
    }
}