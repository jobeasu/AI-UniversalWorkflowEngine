/**
 * @fileoverview 리소스 관리 시스템 - 시스템 리소스의 할당, 관리, 모니터링 및 최적화
 * @module @universal-workflow-engine/core/resource
 * @description 엔터프라이즈급 리소스 관리 시스템으로 CPU, 메모리 등 다양한 리소스 관리
 */

import { ID, Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';
import { EventBus } from '../events/EventBus';

/**
 * 리소스 타입 열거형
 */
export enum ResourceType {
  CPU = 'cpu',
  MEMORY = 'memory',
  DISK = 'disk',
  NETWORK = 'network',
  FILE = 'file',
  DATABASE_CONNECTION = 'database_connection'
}

/**
 * 리소스 상태 열거형
 */
export enum ResourceStatus {
  AVAILABLE = 'available',
  ALLOCATED = 'allocated',
  BUSY = 'busy',
  MAINTENANCE = 'maintenance',
  ERROR = 'error'
}

/**
 * 리소스 접근 모드
 */
export enum ResourceAccessMode {
  SHARED = 'shared',
  EXCLUSIVE = 'exclusive',
  READ_ONLY = 'read_only',
  READ_WRITE = 'read_write'
}

/**
 * 리소스 인터페이스
 */
export interface Resource {
  readonly id: ID;
  readonly name: string;
  readonly type: ResourceType;
  readonly capacity: number;
  readonly unit: string;
  status: ResourceStatus;
  currentUsage: number;
  reservedUsage: number;
  createdAt: number;
  lastAccessedAt: number;
  metadata: Record<string, any>;
}

/**
 * 리소스 할당 정보
 */
export interface ResourceAllocation {
  readonly id: ID;
  readonly resourceId: ID;
  readonly requesterId: ID;
  readonly amount: number;
  readonly accessMode: ResourceAccessMode;
  readonly allocatedAt: number;
  expiresAt?: number;
  metadata: Record<string, any>;
}

/**
 * 리소스 요청
 */
export interface ResourceRequest {
  id: ID;
  requesterId: ID;
  resourceType: ResourceType;
  resourceId?: ID;
  amount: number;
  accessMode: ResourceAccessMode;
  timeout: number;
  metadata: Record<string, any>;
  createdAt: number;
}

/**
 * 리소스 제공자 인터페이스
 */
export interface ResourceProvider {
  name: string;
  type: ResourceType;
  initialize(): Promise<void>;
  getResources(): Promise<Resource[]>;
  destroy(): Promise<void>;
}

/**
 * 시스템 리소스 제공자
 */
export class SystemResourceProvider implements ResourceProvider {
  public readonly name = 'SystemResourceProvider';
  public readonly type = ResourceType.CPU;
  private logger: Logger;

  constructor() {
    this.logger = createLogger('SystemResourceProvider');
  }

  async initialize(): Promise<void> {
    this.logger.debug('시스템 리소스 제공자 초기화');
  }

  async getResources(): Promise<Resource[]> {
    const resources: Resource[] = [];
    const now = Date.now();
    
    // CPU 리소스
    resources.push({
      id: 'system-cpu',
      name: 'System CPU',
      type: ResourceType.CPU,
      capacity: 4,
      unit: 'cores',
      status: ResourceStatus.AVAILABLE,
      currentUsage: 0,
      reservedUsage: 0,
      createdAt: now,
      lastAccessedAt: now,
      metadata: {
        platform: process.platform,
        arch: process.arch
      }
    });

    // 메모리 리소스
    resources.push({
      id: 'system-memory',
      name: 'System Memory',
      type: ResourceType.MEMORY,
      capacity: 1024 * 1024 * 1024, // 1GB
      unit: 'bytes',
      status: ResourceStatus.AVAILABLE,
      currentUsage: 0,
      reservedUsage: 0,
      createdAt: now,
      lastAccessedAt: now,
      metadata: {
        platform: process.platform
      }
    });

    return resources;
  }

  async destroy(): Promise<void> {
    this.logger.debug('시스템 리소스 제공자 종료');
  }
}

/**
 * 리소스 관리 구성
 */
export interface ResourceManagerConfig {
  maxConcurrentRequests: number;
  defaultTimeout: number;
  cleanupInterval: number;
  enableMetrics: boolean;
  enableEvents: boolean;
  providers: ResourceProvider[];
}

/**
 * 리소스 관리 통계
 */
export interface ResourceManagerStats {
  totalResources: number;
  availableResources: number;
  allocatedResources: number;
  totalAllocations: number;
  pendingRequests: number;
  failedAllocations: number;
}

/**
 * 리소스 매니저 클래스
 * 
 * 시스템 리소스의 전체 생명주기를 관리하는 엔터프라이즈급 리소스 매니저입니다.
 */
export class ResourceManager {
  private config: ResourceManagerConfig;
  private logger: Logger;
  private eventBus: EventBus;
  private resources = new Map<ID, Resource>();
  private allocations = new Map<ID, ResourceAllocation>();
  private pendingRequests = new Map<ID, ResourceRequest>();
  private providers = new Map<string, ResourceProvider>();
  private cleanupTimer?: NodeJS.Timeout;
  private stats: ResourceManagerStats;
  private isStarted = false;

  constructor(config?: Partial<ResourceManagerConfig>) {
    this.config = {
      maxConcurrentRequests: 1000,
      defaultTimeout: 30000,
      cleanupInterval: 300000,
      enableMetrics: true,
      enableEvents: true,
      providers: [new SystemResourceProvider()],
      ...config
    };

    this.logger = createLogger('ResourceManager');
    this.eventBus = new EventBus();
    this.stats = this.initializeStats();

    this.logger.info('리소스 매니저가 초기화되었습니다');
  }

  /**
   * 리소스 매니저 시작
   */
  public async start(): Promise<void> {
    if (this.isStarted) {
      this.logger.warn('리소스 매니저가 이미 시작되었습니다');
      return;
    }

    // 제공자 초기화
    for (const provider of this.config.providers) {
      await provider.initialize();
      this.providers.set(provider.name, provider);
      
      // 리소스 로드
      const resources = await provider.getResources();
      for (const resource of resources) {
        this.resources.set(resource.id, resource);
      }
    }

    this.startCleanupTasks();
    this.isStarted = true;

    if (this.config.enableEvents) {
      await this.eventBus.emit('resource.manager.started', {
        timestamp: Date.now(),
        resourceCount: this.resources.size
      });
    }

    this.logger.info('리소스 매니저가 시작되었습니다');
  }

  /**
   * 리소스 할당 요청
   */
  public async allocateResource(request: ResourceRequest): Promise<ResourceAllocation | null> {
    if (this.pendingRequests.size >= this.config.maxConcurrentRequests) {
      throw new Error('최대 동시 요청 수에 도달했습니다');
    }

    this.pendingRequests.set(request.id, request);

    try {
      const resource = await this.findBestResource(request);
      if (!resource) {
        return null;
      }

      const allocation = await this.createAllocation(resource, request);
      await this.updateResourceUsage(resource.id, request.amount, true);
      
      this.stats.totalAllocations++;

      if (this.config.enableEvents) {
        await this.eventBus.emit('resource.allocated', {
          allocationId: allocation.id,
          resourceId: resource.id,
          requesterId: request.requesterId,
          timestamp: Date.now()
        });
      }

      return allocation;

    } finally {
      this.pendingRequests.delete(request.id);
    }
  }

  /**
   * 리소스 해제
   */
  public async releaseResource(allocationId: ID): Promise<boolean> {
    const allocation = this.allocations.get(allocationId);
    if (!allocation) {
      return false;
    }

    await this.updateResourceUsage(allocation.resourceId, allocation.amount, false);
    this.allocations.delete(allocationId);

    if (this.config.enableEvents) {
      await this.eventBus.emit('resource.released', {
        allocationId,
        resourceId: allocation.resourceId,
        timestamp: Date.now()
      });
    }

    return true;
  }

  /**
   * 리소스 목록 조회
   */
  public getResources(type?: ResourceType, status?: ResourceStatus): Resource[] {
    let resources = Array.from(this.resources.values());

    if (type) {
      resources = resources.filter(r => r.type === type);
    }

    if (status) {
      resources = resources.filter(r => r.status === status);
    }

    return resources;
  }

  /**
   * 통계 조회
   */
  public getStats(): ResourceManagerStats {
    this.updateStats();
    return { ...this.stats };
  }

  /**
   * 리소스 매니저 중지
   */
  public async stop(): Promise<void> {
    if (!this.isStarted) return;

    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = undefined;
    }

    // 모든 할당 해제
    const allocationIds = Array.from(this.allocations.keys());
    for (const allocationId of allocationIds) {
      await this.releaseResource(allocationId);
    }

    // 제공자 종료
    this.providers.forEach(async (provider) => {
      await provider.destroy();
    });

    this.providers.clear();
    this.resources.clear();
    this.isStarted = false;

    this.logger.info('리소스 매니저가 중지되었습니다');
  }

  // Private Methods

  private async findBestResource(request: ResourceRequest): Promise<Resource | null> {
    const candidates = Array.from(this.resources.values());
    
    for (const resource of candidates) {
      if (this.isResourceSuitable(resource, request)) {
        return resource;
      }
    }

    return null;
  }

  private isResourceSuitable(resource: Resource, request: ResourceRequest): boolean {
    if (resource.type !== request.resourceType) return false;
    if (resource.status !== ResourceStatus.AVAILABLE) return false;
    
    const availableCapacity = resource.capacity - resource.currentUsage - resource.reservedUsage;
    if (availableCapacity < request.amount) return false;

    return true;
  }

  private async createAllocation(
    resource: Resource,
    request: ResourceRequest
  ): Promise<ResourceAllocation> {
    const allocation: ResourceAllocation = {
      id: this.generateAllocationId(),
      resourceId: resource.id,
      requesterId: request.requesterId,
      amount: request.amount,
      accessMode: request.accessMode,
      allocatedAt: Date.now(),
      metadata: { ...request.metadata }
    };

    this.allocations.set(allocation.id, allocation);
    return allocation;
  }

  private async updateResourceUsage(
    resourceId: ID,
    amount: number,
    allocate: boolean
  ): Promise<void> {
    const resource = this.resources.get(resourceId);
    if (!resource) return;

    const updatedResource: Resource = {
      ...resource,
      currentUsage: allocate 
        ? resource.currentUsage + amount
        : Math.max(0, resource.currentUsage - amount),
      lastAccessedAt: Date.now()
    };

    // 상태 업데이트
    const usageRatio = updatedResource.currentUsage / updatedResource.capacity;
    if (usageRatio >= 1) {
      updatedResource.status = ResourceStatus.BUSY;
    } else if (usageRatio > 0.8) {
      updatedResource.status = ResourceStatus.ALLOCATED;
    } else {
      updatedResource.status = ResourceStatus.AVAILABLE;
    }

    this.resources.set(resourceId, updatedResource);
  }

  private updateStats(): void {
    const resources = Array.from(this.resources.values());
    
    this.stats.totalResources = resources.length;
    this.stats.availableResources = resources.filter(r => r.status === ResourceStatus.AVAILABLE).length;
    this.stats.allocatedResources = resources.filter(r => r.status === ResourceStatus.ALLOCATED).length;
    this.stats.pendingRequests = this.pendingRequests.size;
  }

  private initializeStats(): ResourceManagerStats {
    return {
      totalResources: 0,
      availableResources: 0,
      allocatedResources: 0,
      totalAllocations: 0,
      pendingRequests: 0,
      failedAllocations: 0
    };
  }

  private generateAllocationId(): ID {
    return `alloc-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private startCleanupTasks(): void {
    this.cleanupTimer = setInterval(async () => {
      await this.cleanupExpiredAllocations();
    }, this.config.cleanupInterval);
  }

  private async cleanupExpiredAllocations(): Promise<void> {
    const now = Date.now();
    const expiredAllocations: ID[] = [];

    this.allocations.forEach((allocation, id) => {
      if (allocation.expiresAt && now > allocation.expiresAt) {
        expiredAllocations.push(id);
      }
    });

    for (const allocationId of expiredAllocations) {
      await this.releaseResource(allocationId);
    }
  }
}

/**
 * 기본 리소스 매니저 인스턴스
 */
export const defaultResourceManager = new ResourceManager();
