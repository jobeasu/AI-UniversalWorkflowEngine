import { ValidationResult } from './common';
/**
 * @fileoverview Environment detection and management type definitions
 * @module @universal-workflow-engine/types/environment
 */

import { Platform, PlatformInfo } from './platform';

/**
 * Environment configuration
 */
export interface EnvironmentConfig {
  platform?: Platform;
  debug?: boolean;
  production?: boolean;
  features?: FeatureFlags;
  variables?: EnvironmentVariables;
  constraints?: EnvironmentConstraints;
}

/**
 * Feature flags
 */
export interface FeatureFlags {
  [key: string]: boolean | string | number;
}

/**
 * Environment variables
 */
export interface EnvironmentVariables {
  [key: string]: string | undefined;
}

/**
 * Environment constraints
 */
export interface EnvironmentConstraints {
  minNodeVersion?: string;
  minBrowserVersions?: BrowserVersions;
  requiredFeatures?: string[];
  optionalFeatures?: string[];
}

/**
 * Browser version requirements
 */
export interface BrowserVersions {
  chrome?: string;
  firefox?: string;
  safari?: string;
  edge?: string;
  opera?: string;
}

/**
 * Environment detector interface
 */
export interface IEnvironmentDetector {
  /**
   * Detect current environment
   */
  detect(): EnvironmentInfo;

  /**
   * Check if running in specific environment
   */
  is(platform: Platform): boolean;

  /**
   * Get platform-specific info
   */
  getPlatformInfo(): PlatformInfo;

  /**
   * Check feature availability
   */
  hasFeature(feature: string): boolean;

  /**
   * Get environment variable
   */
  getEnvVar(name: string): string | undefined;

  /**
   * Validate environment constraints
   */
  validate(constraints: EnvironmentConstraints): ValidationResult;
}

/**
 * Environment info
 */
export interface EnvironmentInfo {
  platform: Platform;
  version: string;
  runtime: RuntimeInfo;
  features: DetectedFeatures;
  variables: EnvironmentVariables;
}

/**
 * Runtime information
 */
export interface RuntimeInfo {
  name: string;
  version: string;
  vendor?: string;
  architecture?: string;
  os?: OSInfo;
}

/**
 * Operating system info
 */
export interface OSInfo {
  type: string;
  platform: string;
  release: string;
  architecture: string;
}

/**
 * Detected features
 */
export interface DetectedFeatures {
  es2015: boolean;
  es2017: boolean;
  es2019: boolean;
  es2020: boolean;
  webAssembly: boolean;
  sharedArrayBuffer: boolean;
  bigInt: boolean;
  intl: boolean;
  crypto: boolean;
  customElements: boolean;
  shadowDom: boolean;
  serviceWorker: boolean;
  webWorker: boolean;
  indexedDB: boolean;
  webGL: boolean;
  webRTC: boolean;
  [feature: string]: boolean;
}

