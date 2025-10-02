/**
 * @fileoverview Configuration type definitions
 * @module @universal-workflow-engine/types/config
 */

import { Platform } from './platform';
import { PersistenceMode, TraceLevel } from './workflow';
import { LogLevel } from './common';

/**
 * Engine configuration
 */
export interface EngineConfig {
  general?: GeneralConfig;
  runtime?: RuntimeConfig;
  components?: ComponentsConfig;
  debugging?: DebuggingConfig;
  persistence?: PersistenceConfig;
  security?: SecurityConfig;
  performance?: PerformanceConfig;
  platform?: PlatformConfig;
}

/**
 * General configuration
 */
export interface GeneralConfig {
  name?: string;
  version?: string;
  description?: string;
  environment?: 'development' | 'staging' | 'production';
  locale?: string;
  timezone?: string;
}

/**
 * Runtime configuration
 */
export interface RuntimeConfig {
  maxConcurrentProcesses?: number;
  maxConcurrentActivities?: number;
  defaultTimeout?: number;
  shutdownTimeout?: number;
  threadPoolSize?: number;
  asyncOperationTimeout?: number;
  enableMetrics?: boolean;
  enableTracing?: boolean;
}

/**
 * Components configuration
 */
export interface ComponentsConfig {
  registryPath?: string;
  autoLoad?: boolean;
  scanPaths?: string[];
  allowDynamicLoading?: boolean;
  trustedSources?: string[];
  componentTimeout?: number;
  sandboxing?: SandboxConfig;
}

/**
 * Sandbox configuration
 */
export interface SandboxConfig {
  enabled: boolean;
  memoryLimit?: number;
  cpuLimit?: number;
  networkAccess?: boolean;
  fileSystemAccess?: FileSystemAccessConfig;
  allowedModules?: string[];
  deniedModules?: string[];
}

/**
 * File system access configuration
 */
export interface FileSystemAccessConfig {
  enabled: boolean;
  readPaths?: string[];
  writePaths?: string[];
  maxFileSize?: number;
}

/**
 * Debugging configuration
 */
export interface DebuggingConfig {
  enabled: boolean;
  port?: number;
  host?: string;
  protocol?: 'dap' | 'chrome' | 'custom';
  sourceMapSupport?: boolean;
  breakOnStart?: boolean;
  breakOnException?: boolean;
  traceLevel?: TraceLevel;
  logLevel?: LogLevel;
  outputCapture?: boolean;
}



/**
 * Persistence configuration
 */
export interface PersistenceConfig {
  mode: PersistenceMode;
  provider?: PersistenceProvider;
  connectionString?: string;
  options?: PersistenceOptions;
  encryption?: EncryptionConfig;
  compression?: CompressionConfig;
}

/**
 * Persistence providers
 */
export enum PersistenceProvider {
  MEMORY = 'memory',
  FILE = 'file',
  SQLITE = 'sqlite',
  POSTGRESQL = 'postgresql',
  MYSQL = 'mysql',
  MONGODB = 'mongodb',
  REDIS = 'redis',
  CUSTOM = 'custom'
}

/**
 * Persistence options
 */
export interface PersistenceOptions {
  autoSave?: boolean;
  saveInterval?: number;
  maxRetries?: number;
  retryDelay?: number;
  poolSize?: number;
  idleTimeout?: number;
  ssl?: boolean;
  [key: string]: unknown;
}

/**
 * Encryption configuration
 */
export interface EncryptionConfig {
  enabled: boolean;
  algorithm: string;
  keyDerivation?: string;
  saltRounds?: number;
  keyPath?: string;
}

/**
 * Compression configuration
 */
export interface CompressionConfig {
  enabled: boolean;
  algorithm: 'gzip' | 'brotli' | 'zstd';
  level?: number;
}

/**
 * Security configuration
 */
export interface SecurityConfig {
  authentication?: AuthenticationConfig;
  authorization?: AuthorizationConfig;
  encryption?: EncryptionConfig;
  audit?: AuditConfig;
  cors?: CorsConfig;
  csp?: ContentSecurityPolicyConfig;
}

/**
 * Authentication configuration
 */
export interface AuthenticationConfig {
  enabled: boolean;
  providers?: AuthProvider[];
  sessionTimeout?: number;
  tokenExpiry?: number;
  requireHttps?: boolean;
}

/**
 * Auth provider
 */
export interface AuthProvider {
  type: 'basic' | 'jwt' | 'oauth2' | 'saml' | 'custom';
  name: string;
  config: Record<string, unknown>;
}

/**
 * Authorization configuration
 */
export interface AuthorizationConfig {
  enabled: boolean;
  defaultRole?: string;
  rbac?: RbacConfig;
  abac?: AbacConfig;
}

/**
 * RBAC configuration
 */
export interface RbacConfig {
  roles: Role[];
  permissions: Permission[];
}

/**
 * Role definition
 */
export interface Role {
  name: string;
  permissions: string[];
  inherits?: string[];
}

/**
 * Permission definition
 */
export interface Permission {
  name: string;
  resource: string;
  actions: string[];
}

/**
 * ABAC configuration
 */
export interface AbacConfig {
  policies: Policy[];
}

/**
 * Policy definition
 */
export interface Policy {
  name: string;
  effect: 'allow' | 'deny';
  subjects: string[];
  resources: string[];
  actions: string[];
  conditions?: Condition[];
}

/**
 * Condition definition
 */
export interface Condition {
  type: string;
  operator: string;
  value: unknown;
}

/**
 * Audit configuration
 */
export interface AuditConfig {
  enabled: boolean;
  events: string[];
  storage: AuditStorage;
  retention?: number;
}

/**
 * Audit storage
 */
export interface AuditStorage {
  type: 'file' | 'database' | 'syslog' | 'custom';
  config: Record<string, unknown>;
}

/**
 * CORS configuration
 */
export interface CorsConfig {
  enabled: boolean;
  origins: string[];
  methods: string[];
  headers: string[];
  credentials: boolean;
  maxAge?: number;
}

/**
 * Content Security Policy configuration
 */
export interface ContentSecurityPolicyConfig {
  enabled: boolean;
  directives: Record<string, string[]>;
  reportUri?: string;
}

/**
 * Performance configuration
 */
export interface PerformanceConfig {
  monitoring?: MonitoringConfig;
  optimization?: OptimizationConfig;
  caching?: CachingConfig;
  limits?: ResourceLimitsConfig;
}

/**
 * Monitoring configuration
 */
export interface MonitoringConfig {
  enabled: boolean;
  metricsInterval?: number;
  profiling?: boolean;
  sampling?: number;
  exporters?: MetricsExporter[];
}

/**
 * Metrics exporter
 */
export interface MetricsExporter {
  type: 'console' | 'file' | 'prometheus' | 'statsd' | 'custom';
  config: Record<string, unknown>;
}

/**
 * Optimization configuration
 */
export interface OptimizationConfig {
  enableJIT?: boolean;
  enableCaching?: boolean;
  enableParallelization?: boolean;
  maxParallelTasks?: number;
  enableLazyLoading?: boolean;
}

/**
 * Caching configuration
 */
export interface CachingConfig {
  enabled: boolean;
  provider: 'memory' | 'redis' | 'custom';
  ttl?: number;
  maxSize?: number;
  evictionPolicy?: 'lru' | 'lfu' | 'fifo';
}

/**
 * Resource limits configuration
 */
export interface ResourceLimitsConfig {
  maxMemory?: number;
  maxCpu?: number;
  maxProcesses?: number;
  maxActivities?: number;
  maxVariables?: number;
  maxDepth?: number;
}

/**
 * Platform-specific configuration
 */
export interface PlatformConfig {
  target?: Platform;
  node?: NodePlatformConfig;
  browser?: BrowserPlatformConfig;
  electron?: ElectronPlatformConfig;
  reactNative?: ReactNativePlatformConfig;
}

/**
 * Node.js platform configuration
 */
export interface NodePlatformConfig {
  version?: string;
  flags?: string[];
  env?: Record<string, string>;
  modules?: string[];
}

/**
 * Browser platform configuration
 */
export interface BrowserPlatformConfig {
  target?: string[];
  polyfills?: boolean;
  workers?: boolean;
  storage?: 'localStorage' | 'indexedDB' | 'none';
}

/**
 * Electron platform configuration
 */
export interface ElectronPlatformConfig {
  nodeIntegration?: boolean;
  contextIsolation?: boolean;
  webSecurity?: boolean;
  allowRunningInsecureContent?: boolean;
}

/**
 * React Native platform configuration
 */
export interface ReactNativePlatformConfig {
  hermes?: boolean;
  flipper?: boolean;
  asyncStorage?: boolean;
}