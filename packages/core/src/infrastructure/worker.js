/**
 * worker.js
 * 기본 워커 스크립트
 * 워커 풀에서 사용하는 기본 워커 구현
 */

const { parentPort, workerData } = require('worker_threads');
const { performance } = require('perf_hooks');

// 워커 상태
let isTerminating = false;
let currentTask = null;
let taskTimeouts = new Map();

// 리소스 모니터링
const resourceMonitoring = {
    startTime: performance.now(),
    taskCount: 0,
    totalCpuTime: 0,
    lastCpuUsage: process.cpuUsage(),
    lastMemoryUsage: process.memoryUsage()
};

/**
 * 메시지 처리
 */
parentPort?.on('message', async (message) => {
    if (isTerminating) {
        return;
    }

    try {
        switch (message.type) {
            case 'executeTask':
                await executeTask(message.task);
                break;
                
            case 'cancelTask':
                cancelTask(message.taskId);
                break;
                
            case 'getResourceUsage':
                reportResourceUsage();
                break;
                
            default:
                console.warn(`[Worker] Unknown message type: ${message.type}`);
        }
    } catch (error) {
        console.error('[Worker] Message handling error:', error);
        parentPort?.postMessage({
            type: 'error',
            error: error.message
        });
    }
});

/**
 * 작업 실행
 */
async function executeTask(task) {
    const startTime = performance.now();
    currentTask = task;
    
    console.log(`[Worker] Executing task: ${task.id} (type: ${task.type})`);
    
    // 타임아웃 설정
    let timeoutId;
    if (task.timeout) {
        timeoutId = setTimeout(() => {
            if (currentTask && currentTask.id === task.id) {
                console.warn(`[Worker] Task timeout: ${task.id}`);
                parentPort?.postMessage({
                    type: 'taskFailed',
                    taskId: task.id,
                    error: 'Task execution timeout'
                });
                currentTask = null;
            }
        }, task.timeout);
        
        taskTimeouts.set(task.id, timeoutId);
    }

    try {
        // 작업 타입별 처리
        const result = await processTaskByType(task);
        
        // 타임아웃 정리
        if (timeoutId) {
            clearTimeout(timeoutId);
            taskTimeouts.delete(task.id);
        }
        
        const processingTime = performance.now() - startTime;
        resourceMonitoring.taskCount++;
        resourceMonitoring.totalCpuTime += processingTime;
        
        console.log(`[Worker] Task completed: ${task.id} (${processingTime.toFixed(2)}ms)`);
        
        parentPort?.postMessage({
            type: 'taskCompleted',
            taskId: task.id,
            result: result,
            processingTime: processingTime
        });
        
    } catch (error) {
        // 타임아웃 정리
        if (timeoutId) {
            clearTimeout(timeoutId);
            taskTimeouts.delete(task.id);
        }
        
        console.error(`[Worker] Task failed: ${task.id} -`, error);
        
        parentPort?.postMessage({
            type: 'taskFailed',
            taskId: task.id,
            error: error.message
        });
    } finally {
        currentTask = null;
    }
}

/**
 * 작업 타입별 처리
 */
async function processTaskByType(task) {
    switch (task.type) {
        case 'compute':
            return await computeTask(task);
            
        case 'io':
            return await ioTask(task);
            
        case 'transform':
            return await transformTask(task);
            
        case 'analyze':
            return await analyzeTask(task);
            
        case 'custom':
            return await customTask(task);
            
        default:
            throw new Error(`Unknown task type: ${task.type}`);
    }
}

/**
 * 계산 작업
 */
async function computeTask(task) {
    const { operation, data } = task.data;
    
    switch (operation) {
        case 'fibonacci':
            return calculateFibonacci(data.n);
            
        case 'prime':
            return findPrimes(data.limit);
            
        case 'sort':
            return data.array.sort((a, b) => a - b);
            
        case 'hash':
            return await hashData(data.input);
            
        case 'encrypt':
            return await encryptData(data.input, data.key);
            
        default:
            throw new Error(`Unknown compute operation: ${operation}`);
    }
}

/**
 * I/O 작업
 */
async function ioTask(task) {
    const { operation, data } = task.data;
    const fs = require('fs').promises;
    const path = require('path');
    
    switch (operation) {
        case 'readFile':
            return await fs.readFile(data.filePath, 'utf8');
            
        case 'writeFile':
            await fs.writeFile(data.filePath, data.content, 'utf8');
            return { success: true, bytesWritten: data.content.length };
            
        case 'readDirectory':
            return await fs.readdir(data.dirPath);
            
        case 'deleteFile':
            await fs.unlink(data.filePath);
            return { success: true };
            
        case 'copyFile':
            await fs.copyFile(data.source, data.destination);
            return { success: true };
            
        default:
            throw new Error(`Unknown IO operation: ${operation}`);
    }
}

/**
 * 변환 작업
 */
async function transformTask(task) {
    const { operation, data } = task.data;
    
    switch (operation) {
        case 'jsonParse':
            return JSON.parse(data.input);
            
        case 'jsonStringify':
            return JSON.stringify(data.input, null, data.indent || 0);
            
        case 'csvParse':
            return parseCsv(data.input);
            
        case 'xmlParse':
            return parseXml(data.input);
            
        case 'imageResize':
            return await resizeImage(data.input, data.width, data.height);
            
        case 'textTransform':
            return transformText(data.input, data.transformType);
            
        default:
            throw new Error(`Unknown transform operation: ${operation}`);
    }
}

/**
 * 분석 작업
 */
async function analyzeTask(task) {
    const { operation, data } = task.data;
    
    switch (operation) {
        case 'statistics':
            return calculateStatistics(data.numbers);
            
        case 'textAnalysis':
            return analyzeText(data.text);
            
        case 'dataValidation':
            return validateData(data.input, data.schema);
            
        case 'sentiment':
            return analyzeSentiment(data.text);
            
        default:
            throw new Error(`Unknown analyze operation: ${operation}`);
    }
}

/**
 * 커스텀 작업
 */
async function customTask(task) {
    const { handler, data } = task.data;
    
    if (typeof handler === 'function') {
        return await handler(data);
    } else if (typeof handler === 'string') {
        // 동적 함수 실행 (주의: 보안 위험)
        const func = new Function('data', handler);
        return await func(data);
    } else {
        throw new Error('Invalid custom task handler');
    }
}

/**
 * 작업 취소
 */
function cancelTask(taskId) {
    if (currentTask && currentTask.id === taskId) {
        console.log(`[Worker] Cancelling task: ${taskId}`);
        
        // 타임아웃 정리
        const timeoutId = taskTimeouts.get(taskId);
        if (timeoutId) {
            clearTimeout(timeoutId);
            taskTimeouts.delete(taskId);
        }
        
        currentTask = null;
        
        parentPort?.postMessage({
            type: 'taskCancelled',
            taskId: taskId
        });
    }
}

/**
 * 리소스 사용량 보고
 */
function reportResourceUsage() {
    const currentCpuUsage = process.cpuUsage();
    const currentMemoryUsage = process.memoryUsage();
    
    // CPU 사용률 계산 (간단한 구현)
    const cpuUsage = calculateCpuUsage(resourceMonitoring.lastCpuUsage, currentCpuUsage);
    
    resourceMonitoring.lastCpuUsage = currentCpuUsage;
    resourceMonitoring.lastMemoryUsage = currentMemoryUsage;
    
    parentPort?.postMessage({
        type: 'resourceUsage',
        cpuUsage: cpuUsage,
        memoryUsage: currentMemoryUsage.heapUsed,
        taskCount: resourceMonitoring.taskCount,
        averageTaskTime: resourceMonitoring.taskCount > 0 ? 
            resourceMonitoring.totalCpuTime / resourceMonitoring.taskCount : 0
    });
}

/**
 * CPU 사용률 계산
 */
function calculateCpuUsage(previousUsage, currentUsage) {
    const userDiff = currentUsage.user - previousUsage.user;
    const systemDiff = currentUsage.system - previousUsage.system;
    const totalDiff = userDiff + systemDiff;
    
    // 마이크로초를 밀리초로 변환하고 백분율로 계산
    return (totalDiff / 1000) / 10; // 간단한 근사치
}

/**
 * 유틸리티 함수들
 */

// 피보나치 수열
function calculateFibonacci(n) {
    if (n <= 1) return n;
    let a = 0, b = 1;
    for (let i = 2; i <= n; i++) {
        const temp = a + b;
        a = b;
        b = temp;
        
        // 진행률 보고
        if (i % 1000 === 0) {
            reportProgress(i, n);
        }
    }
    return b;
}

// 소수 찾기
function findPrimes(limit) {
    const primes = [];
    const sieve = new Array(limit + 1).fill(true);
    sieve[0] = sieve[1] = false;
    
    for (let i = 2; i <= Math.sqrt(limit); i++) {
        if (sieve[i]) {
            for (let j = i * i; j <= limit; j += i) {
                sieve[j] = false;
            }
        }
        
        // 진행률 보고
        if (i % 100 === 0) {
            reportProgress(i, Math.sqrt(limit));
        }
    }
    
    for (let i = 2; i <= limit; i++) {
        if (sieve[i]) primes.push(i);
    }
    
    return primes;
}

// 데이터 해싱
async function hashData(input) {
    const crypto = require('crypto');
    const hash = crypto.createHash('sha256');
    hash.update(JSON.stringify(input));
    return hash.digest('hex');
}

// 데이터 암호화
async function encryptData(input, key) {
    const crypto = require('crypto');
    const cipher = crypto.createCipher('aes192', key);
    let encrypted = cipher.update(JSON.stringify(input), 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return encrypted;
}

// CSV 파싱
function parseCsv(csvText) {
    const lines = csvText.split('\n');
    const headers = lines[0].split(',');
    const data = [];
    
    for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim()) {
            const values = lines[i].split(',');
            const row = {};
            headers.forEach((header, index) => {
                row[header.trim()] = values[index]?.trim() || '';
            });
            data.push(row);
        }
    }
    
    return { headers, data };
}

// XML 파싱 (간단한 구현)
function parseXml(xmlText) {
    // 실제 구현에서는 xml2js 등의 라이브러리 사용
    return { parsed: true, xml: xmlText };
}

// 이미지 리사이즈 (더미 구현)
async function resizeImage(imageData, width, height) {
    // 실제 구현에서는 sharp, jimp 등의 라이브러리 사용
    return {
        resized: true,
        originalSize: imageData.length,
        newDimensions: { width, height }
    };
}

// 텍스트 변환
function transformText(text, transformType) {
    switch (transformType) {
        case 'uppercase':
            return text.toUpperCase();
        case 'lowercase':
            return text.toLowerCase();
        case 'reverse':
            return text.split('').reverse().join('');
        case 'wordCount':
            return text.split(/\s+/).length;
        default:
            return text;
    }
}

// 통계 계산
function calculateStatistics(numbers) {
    if (numbers.length === 0) return null;
    
    const sorted = [...numbers].sort((a, b) => a - b);
    const sum = numbers.reduce((acc, val) => acc + val, 0);
    const mean = sum / numbers.length;
    
    return {
        count: numbers.length,
        sum: sum,
        mean: mean,
        median: sorted[Math.floor(sorted.length / 2)],
        min: Math.min(...numbers),
        max: Math.max(...numbers),
        variance: numbers.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / numbers.length
    };
}

// 텍스트 분석
function analyzeText(text) {
    const words = text.toLowerCase().split(/\s+/);
    const wordFreq = {};
    
    words.forEach(word => {
        const cleaned = word.replace(/[^\w]/g, '');
        if (cleaned) {
            wordFreq[cleaned] = (wordFreq[cleaned] || 0) + 1;
        }
    });
    
    return {
        wordCount: words.length,
        uniqueWords: Object.keys(wordFreq).length,
        characterCount: text.length,
        wordFrequency: wordFreq
    };
}

// 데이터 검증
function validateData(data, schema) {
    const errors = [];
    
    for (const field in schema) {
        const rule = schema[field];
        const value = data[field];
        
        if (rule.required && (value === undefined || value === null)) {
            errors.push(`Field '${field}' is required`);
        }
        
        if (value !== undefined && rule.type && typeof value !== rule.type) {
            errors.push(`Field '${field}' must be of type ${rule.type}`);
        }
        
        if (rule.minLength && typeof value === 'string' && value.length < rule.minLength) {
            errors.push(`Field '${field}' must be at least ${rule.minLength} characters`);
        }
    }
    
    return {
        valid: errors.length === 0,
        errors: errors
    };
}

// 감정 분석 (더미 구현)
function analyzeSentiment(text) {
    const positiveWords = ['good', 'great', 'excellent', 'amazing', 'wonderful'];
    const negativeWords = ['bad', 'terrible', 'awful', 'horrible', 'worst'];
    
    const words = text.toLowerCase().split(/\s+/);
    let positiveScore = 0;
    let negativeScore = 0;
    
    words.forEach(word => {
        if (positiveWords.includes(word)) positiveScore++;
        if (negativeWords.includes(word)) negativeScore++;
    });
    
    const score = positiveScore - negativeScore;
    let sentiment = 'neutral';
    
    if (score > 0) sentiment = 'positive';
    else if (score < 0) sentiment = 'negative';
    
    return {
        sentiment: sentiment,
        score: score,
        positiveWords: positiveScore,
        negativeWords: negativeScore,
        confidence: Math.abs(score) / words.length
    };
}

// 진행률 보고
function reportProgress(current, total) {
    if (currentTask) {
        const progress = Math.round((current / total) * 100);
        parentPort?.postMessage({
            type: 'taskProgress',
            taskId: currentTask.id,
            progress: progress
        });
    }
}

// 정리 작업
process.on('beforeExit', () => {
    isTerminating = true;
    
    // 모든 타임아웃 정리
    for (const timeoutId of taskTimeouts.values()) {
        clearTimeout(timeoutId);
    }
    taskTimeouts.clear();
    
    console.log('[Worker] Worker shutting down');
});

// 주기적 리소스 모니터링 (5초마다)
setInterval(() => {
    if (!isTerminating) {
        reportResourceUsage();
    }
}, 5000);

console.log('[Worker] Worker initialized and ready');