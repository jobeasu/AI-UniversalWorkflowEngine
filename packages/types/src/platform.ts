/**
 * @fileoverview Platform abstraction type definitions
 * @module @universal-workflow-engine/types/platform
 */

import { AsyncResult } from './common';

// Platform-agnostic buffer type
export type PlatformBuffer = ArrayBuffer | Uint8Array;

/**
 * Supported platforms
 */
export enum Platform {
  NODE = 'node',
  BROWSER = 'browser',
  ELECTRON_MAIN = 'electron-main',
  ELECTRON_RENDERER = 'electron-renderer',
  REACT_NATIVE = 'react-native',
  UNKNOWN = 'unknown'
}

/**
 * Platform capabilities
 */
export interface PlatformCapabilities {
  fileSystem: boolean;
  networking: boolean;
  crypto: boolean;
  threading: boolean;
  nativeModules: boolean;
  dom: boolean;
  localStorage: boolean;
  indexedDB: boolean;
  webWorkers: boolean;
  serviceWorkers: boolean;
  notifications: boolean;
  clipboard: boolean;
  camera: boolean;
  microphone: boolean;
}

/**
 * Platform info
 */
export interface PlatformInfo {
  platform: Platform;
  version: string;
  arch?: string;
  os?: string;
  runtime?: string;
  capabilities: PlatformCapabilities;
}

/**
 * Platform adapter interface
 */
export interface IPlatformAdapter {
  readonly platform: Platform;
  readonly info: PlatformInfo;

  /**
   * File system operations
   */
  fs?: IFileSystemAdapter;

  /**
   * Network operations
   */
  network?: INetworkAdapter;

  /**
   * Crypto operations
   */
  crypto?: ICryptoAdapter;

  /**
   * Storage operations
   */
  storage?: IStorageAdapter;

  /**
   * Process operations
   */
  process?: IProcessAdapter;

  /**
   * Timer operations
   */
  timer: ITimerAdapter;

  /**
   * Console operations
   */
  console: IConsoleAdapter;

  /**
   * Check if capability is available
   */
  hasCapability(capability: keyof PlatformCapabilities): boolean;

  /**
   * Initialize adapter
   */
  initialize(): AsyncResult<void>;

  /**
   * Dispose adapter
   */
  dispose(): AsyncResult<void>;
}

/**
 * File system adapter
 */
export interface IFileSystemAdapter {
  readFile(path: string, encoding?: string): AsyncResult<string | PlatformBuffer>;
  writeFile(path: string, data: string | PlatformBuffer): AsyncResult<void>;
  deleteFile(path: string): AsyncResult<void>;
  exists(path: string): AsyncResult<boolean>;
  mkdir(path: string, recursive?: boolean): AsyncResult<void>;
  readdir(path: string): AsyncResult<string[]>;
  stat(path: string): AsyncResult<FileStats>;
}

/**
 * File statistics
 */
export interface FileStats {
  size: number;
  isFile: boolean;
  isDirectory: boolean;
  created: Date;
  modified: Date;
}

/**
 * Network adapter
 */
export interface INetworkAdapter {
  fetch(url: string, options?: RequestOptions): AsyncResult<Response>;
  websocket(url: string, protocols?: string[]): AsyncResult<IWebSocket>;
}

/**
 * Request options
 */
export interface RequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string | PlatformBuffer | FormData;
  timeout?: number;
  signal?: AbortSignal;
}

/**
 * Response interface
 */
export interface Response {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: ReadableStream | string | PlatformBuffer;
  json(): AsyncResult<unknown>;
  text(): AsyncResult<string>;
}

/**
 * WebSocket interface
 */
export interface IWebSocket {
  send(data: string | PlatformBuffer): void;
  close(code?: number, reason?: string): void;
  onMessage(handler: (data: string | PlatformBuffer) => void): void;
  onError(handler: (error: Error) => void): void;
  onClose(handler: (code: number, reason: string) => void): void;
}

/**
 * Crypto adapter
 */
export interface ICryptoAdapter {
  randomBytes(size: number): PlatformBuffer;
  hash(algorithm: string, data: string | PlatformBuffer): AsyncResult<string>;
  hmac(algorithm: string, key: string | PlatformBuffer, data: string | PlatformBuffer): AsyncResult<string>;
  encrypt(algorithm: string, key: string | PlatformBuffer, data: string | PlatformBuffer): AsyncResult<PlatformBuffer>;
  decrypt(algorithm: string, key: string | PlatformBuffer, data: PlatformBuffer): AsyncResult<PlatformBuffer>;
}

/**
 * Storage adapter
 */
export interface IStorageAdapter {
  get(key: string): AsyncResult<string | null>;
  set(key: string, value: string): AsyncResult<void>;
  delete(key: string): AsyncResult<void>;
  clear(): AsyncResult<void>;
  keys(): AsyncResult<string[]>;
}

/**
 * Process adapter
 */
export interface IProcessAdapter {
  env: Record<string, string | undefined>;
  args: string[];
  cwd(): string;
  exit(code?: number): void;
  nextTick(callback: () => void): void;
  spawn(command: string, args?: string[], options?: SpawnOptions): AsyncResult<ChildProcess>;
}

/**
 * Spawn options
 */
export interface SpawnOptions {
  cwd?: string;
  env?: Record<string, string>;
  shell?: boolean;
}

/**
 * Child process
 */
export interface ChildProcess {
  pid?: number;
  kill(signal?: string): void;
  onExit(handler: (code: number | null) => void): void;
  onError(handler: (error: Error) => void): void;
  stdin?: WritableStream;
  stdout?: ReadableStream;
  stderr?: ReadableStream;
}

/**
 * Timer adapter
 */
export interface ITimerAdapter {
  setTimeout(callback: () => void, delay: number): unknown;
  clearTimeout(id: unknown): void;
  setInterval(callback: () => void, interval: number): unknown;
  clearInterval(id: unknown): void;
  setImmediate(callback: () => void): unknown;
  clearImmediate(id: unknown): void;
}

/**
 * Console adapter
 */
export interface IConsoleAdapter {
  log(...args: unknown[]): void;
  error(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  info(...args: unknown[]): void;
  debug(...args: unknown[]): void;
  trace(...args: unknown[]): void;
  time(label: string): void;
  timeEnd(label: string): void;
}