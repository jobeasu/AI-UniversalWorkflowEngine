/**
 * @fileoverview ID generation utilities
 * @module @universal-workflow-engine/core/utils
 */

import { nanoid } from 'nanoid';
import { ID } from '@universal-workflow-engine/types';

/**
 * ID generator interface
 */
export interface IIdGenerator {
  generate(prefix?: string): ID;
  isValid(id: ID): boolean;
}

/**
 * Default ID generator using nanoid
 */
export class NanoIdGenerator implements IIdGenerator {
  private readonly alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  private readonly size = 21;

  generate(prefix?: string): ID {
    const id = nanoid(this.size);
    return prefix ? `${prefix}_${id}` : id;
  }

  isValid(id: ID): boolean {
    if (!id || typeof id !== 'string') {
      return false;
    }

    // Check if it has a prefix
    const parts = id.split('_');
    const mainId = parts.length > 1 ? parts[1] : parts[0];

    if (!mainId) {
      return false;
    }

    // Check length
    if (mainId.length !== this.size) {
      return false;
    }

    // Check characters
    for (const char of mainId) {
      if (!this.alphabet.includes(char)) {
        return false;
      }
    }

    return true;
  }
}

/**
 * Sequential ID generator for testing
 */
export class SequentialIdGenerator implements IIdGenerator {
  private counter = 0;

  generate(prefix?: string): ID {
    const id = String(++this.counter).padStart(6, '0');
    return prefix ? `${prefix}_${id}` : id;
  }

  isValid(id: ID): boolean {
    if (!id || typeof id !== 'string') {
      return false;
    }

    const parts = id.split('_');
    const mainId = parts.length > 1 ? parts[1] : parts[0];

    if (!mainId) {
      return false;
    }

    return /^\d{6}$/.test(mainId);
  }

  reset(): void {
    this.counter = 0;
  }
}

/**
 * UUID v4 generator
 */
export class UuidGenerator implements IIdGenerator {
  generate(prefix?: string): ID {
    const uuid = crypto.randomUUID();
    return prefix ? `${prefix}_${uuid}` : uuid;
  }

  isValid(id: ID): boolean {
    if (!id || typeof id !== 'string') {
      return false;
    }

    const parts = id.split('_');
    const mainId = parts.length > 1 ? parts[1] : parts[0];

    if (!mainId) {
      return false;
    }

    // UUID v4 pattern
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidPattern.test(mainId);
  }
}

/**
 * Default ID generator instance
 */
export const defaultIdGenerator = new NanoIdGenerator();

/**
 * Generate a new ID
 */
export function generateId(prefix?: string): ID {
  return defaultIdGenerator.generate(prefix);
}

/**
 * Check if an ID is valid
 */
export function isValidId(id: ID): boolean {
  return defaultIdGenerator.isValid(id);
}