/**
 * @fileoverview Platform Infrastructure Module
 * @module @universal-workflow-engine/core/platform
 */

// Core Platform Infrastructure
export { 
  ServerInfrastructure, 
  type ServerInfrastructureConfig 
} from './ServerInfrastructure';

export { 
  PCInfrastructure, 
  type PCInfrastructureConfig 
} from './PCInfrastructure';

export { 
  BrowserInfrastructure, 
  type BrowserInfrastructureConfig 
} from './BrowserInfrastructure';

export { 
  MobileInfrastructure, 
  type MobileInfrastructureConfig 
} from './MobileInfrastructure';

// Platform Factory
export { 
  PlatformInfrastructureFactory,
  type PlatformType,
  type EnvironmentDetection,
  type PlatformInfrastructureConfig,
  type InfrastructureInstance
} from './PlatformInfrastructureFactory';

// Worker Pools
export { 
  BaseWorkerPool,
  ThreadPoolWorker,
  WebWorkerPool,
  type WorkerTask,
  type WorkerPoolConfig,
  type WorkerStats
} from './workers/WorkerPool';

// Message Queues
export { 
  BaseMessageQueue,
  MemoryMessageQueue,
  EventMessageQueue,
  KafkaMessageQueue,
  type QueueMessage,
  type QueueConfig,
  type QueueStats,
  type MessageHandler
} from './queues/MessageQueue';

// Storage Systems
export { 
  BaseStorage,
  MemoryStorage,
  LocalStorage,
  type StorageQuery,
  type StorageConfig,
  type StorageStats
} from './storage/Storage';

// Re-export common types
export type { AsyncResult, LogLevel } from '@universal-workflow-engine/types';