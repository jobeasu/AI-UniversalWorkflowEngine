/**
 * @fileoverview Data type definitions for workflow data management
 * @module @universal-workflow-engine/types/data
 */

import { BaseEntity, ID, Serializable } from './common';

/**
 * Data definition for process data objects
 */
export interface DataDefinition extends BaseEntity {
  itemSubjectRef?: ItemDefinition;
  isCollection?: boolean;
  dataState?: DataState;
}

/**
 * Item definition for data types
 */
export interface ItemDefinition extends BaseEntity {
  structureRef?: string;
  isCollection?: boolean;
  itemKind?: ItemKind;
}

/**
 * Item kinds
 */
export enum ItemKind {
  INFORMATION = 'information',
  PHYSICAL = 'physical'
}

/**
 * Data state definition
 */
export interface DataState {
  id: ID;
  name: string;
}

/**
 * Data object definition
 */
export interface DataObject extends DataDefinition {
  dataObjectRef?: DataObjectReference;
}

/**
 * Data object reference
 */
export interface DataObjectReference extends BaseEntity {
  dataObjectRef: ID;
}

/**
 * Data input association
 */
export interface DataInputAssociation {
  id: ID;
  sourceRef: ID[];
  targetRef: ID;
  transformation?: Expression;
  assignment?: Assignment[];
}

/**
 * Data output association
 */
export interface DataOutputAssociation {
  id: ID;
  sourceRef: ID[];
  targetRef: ID;
  transformation?: Expression;
  assignment?: Assignment[];
}

/**
 * Expression for data transformation
 */
export interface Expression {
  language?: string;
  body: string;
}

/**
 * Assignment for data mapping
 */
export interface Assignment {
  from: Expression;
  to: Expression;
}

/**
 * Data store definition
 */
export interface DataStore extends BaseEntity {
  capacity?: number;
  isUnlimited?: boolean;
  dataState?: DataState;
  itemSubjectRef?: ItemDefinition;
}

/**
 * Data store reference
 */
export interface DataStoreReference extends BaseEntity {
  dataStoreRef: ID;
}

/**
 * Property definition
 */
export interface Property extends ItemDefinition {
  name: string;
}

/**
 * Data association
 */
export interface DataAssociation extends BaseEntity {
  sourceRef: ID;
  targetRef: ID;
  transformation?: Expression;
}

/**
 * Runtime data instance
 */
export interface DataInstance {
  id: ID;
  definitionRef: ID;
  value: Serializable;
  state?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Data validation result
 */
export interface DataValidationResult {
  isValid: boolean;
  errors?: DataValidationError[];
}

/**
 * Data validation error
 */
export interface DataValidationError {
  field: string;
  value: unknown;
  message: string;
  code?: string;
}