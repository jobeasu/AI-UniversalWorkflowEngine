/**
 * SimpleLogger.ts
 * 간단한 로거 구현 (디버거 패키지용)
 */

export class Logger {
    private context: string;

    constructor(context: string) {
        this.context = context;
    }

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
        console.log(`[DEBUG] [${this.context}] ${message}`, ...args);
    }
}