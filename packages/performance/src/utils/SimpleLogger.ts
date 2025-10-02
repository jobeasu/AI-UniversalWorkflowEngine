/**
 * SimpleLogger.ts
 * 간단한 로깅 유틸리티
 */

export class Logger {
    constructor(private context: string) {}

    info(message: string, ...args: any[]): void {
        console.log(`[INFO] [${this.context}] ${message}`, ...args);
    }

    warn(message: string, ...args: any[]): void {
        console.warn(`[WARN] [${this.context}] ${message}`, ...args);
    }

    error(message: string, ...args: any[]): void {
        console.error(`[ERROR] [${this.context}] ${message}`, ...args);
    }

    debug(message: string, ...args: any[]): void {
        console.debug(`[DEBUG] [${this.context}] ${message}`, ...args);
    }
}