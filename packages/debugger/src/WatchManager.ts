/**
 * WatchManager.ts
 * 감시 변수 관리자
 * 실시간 변수 추적 및 감시
 */

import { EventEmitter } from 'events';

export interface WatchVariable {
    id: string;
    sessionId: string;
    name: string;
    path: string;
    currentValue: any;
    previousValue: any;
    type: string;
    changeCount: number;
    createdAt: Date;
    lastChanged: Date;
}

export interface WatchStatistics {
    totalWatches: number;
    activeWatches: number;
    totalChanges: number;
    averageChangesPerWatch: number;
}

export class WatchManager extends EventEmitter {
    private watches = new Map<string, WatchVariable>();

    async initialize(): Promise<void> {
        // 초기화 로직
    }

    async addWatch(sessionId: string, name: string, path: string): Promise<string> {
        const id = this.generateWatchId();
        const watch: WatchVariable = {
            id,
            sessionId,
            name,
            path,
            currentValue: undefined,
            previousValue: undefined,
            type: 'unknown',
            changeCount: 0,
            createdAt: new Date(),
            lastChanged: new Date()
        };

        this.watches.set(id, watch);
        this.emit('watchAdded', { watch });
        return id;
    }

    async removeWatch(id: string): Promise<void> {
        const watch = this.watches.get(id);
        if (watch) {
            this.watches.delete(id);
            this.emit('watchRemoved', { watch });
        }
    }

    async clearSessionWatches(sessionId: string): Promise<void> {
        for (const [id, watch] of this.watches) {
            if (watch.sessionId === sessionId) {
                await this.removeWatch(id);
            }
        }
    }

    updateWatchValue(id: string, newValue: any): void {
        const watch = this.watches.get(id);
        if (watch) {
            watch.previousValue = watch.currentValue;
            watch.currentValue = newValue;
            watch.changeCount++;
            watch.lastChanged = new Date();
            this.emit('variableChanged', { watch, oldValue: watch.previousValue, newValue });
        }
    }

    getStatistics(): WatchStatistics {
        const totalChanges = Array.from(this.watches.values())
            .reduce((sum, watch) => sum + watch.changeCount, 0);

        return {
            totalWatches: this.watches.size,
            activeWatches: this.watches.size,
            totalChanges,
            averageChangesPerWatch: this.watches.size > 0 ? totalChanges / this.watches.size : 0
        };
    }

    private generateWatchId(): string {
        return `watch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    async shutdown(): Promise<void> {
        this.watches.clear();
    }
}