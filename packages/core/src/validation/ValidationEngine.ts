/**
 * @fileoverview Comprehensive validation engine with schema support
 * @module @universal-workflow-engine/core/validation
 */

import { Logger } from '@universal-workflow-engine/types';
import { createLogger } from '../utils/Logger';

/**
 * Validation result interface
 */
export interface ValidationResult {
  readonly isValid: boolean;
  readonly errors: ValidationError[];
  readonly warnings: ValidationWarning[];
  readonly value?: any;
}

/**
 * Validation error interface
 */
export interface ValidationError {
  readonly field: string;
  readonly code: string;
  readonly message: string;
  readonly value?: any;
  readonly metadata?: Record<string, any>;
}

/**
 * Validation warning interface
 */
export interface ValidationWarning {
  readonly field: string;
  readonly code: string;
  readonly message: string;
  readonly value?: any;
}

/**
 * Validation rule interface
 */
export interface ValidationRule<T = any> {
  readonly name: string;
  readonly message?: string;
  validate(value: T, context: ValidationContext): Promise<boolean> | boolean;
  transform?(value: T, context: ValidationContext): Promise<T> | T;
}

/**
 * Validation context interface
 */
export interface ValidationContext {
  readonly field: string;
  readonly parent?: any;
  readonly root?: any;
  readonly path: string[];
  readonly schema?: ValidationSchema;
  readonly options?: ValidationOptions;
}

/**
 * Validation schema interface
 */
export interface ValidationSchema {
  type?: string;
  required?: boolean;
  nullable?: boolean;
  default?: any;
  rules?: ValidationRule[];
  properties?: Record<string, ValidationSchema>;
  items?: ValidationSchema;
  oneOf?: ValidationSchema[];
  anyOf?: ValidationSchema[];
  allOf?: ValidationSchema[];
  transform?: (value: any, context: ValidationContext) => any;
  custom?: (value: any, context: ValidationContext) => ValidationResult | Promise<ValidationResult>;
}

/**
 * Validation options interface
 */
export interface ValidationOptions {
  readonly strict?: boolean;
  readonly allowUnknownProperties?: boolean;
  readonly stripUnknownProperties?: boolean;
  readonly coerceTypes?: boolean;
  readonly abortEarly?: boolean;
  readonly maxErrors?: number;
}

/**
 * Built-in validation rules
 */
export class ValidationRules {
  /**
   * Required field validation
   */
  static required(): ValidationRule {
    return {
      name: 'required',
      message: 'This field is required',
      validate: (value: any) => {
        return value !== null && value !== undefined && value !== '';
      }
    };
  }

  /**
   * String type validation
   */
  static string(): ValidationRule<string> {
    return {
      name: 'string',
      message: 'Value must be a string',
      validate: (value: any) => typeof value === 'string'
    };
  }

  /**
   * Number type validation
   */
  static number(): ValidationRule<number> {
    return {
      name: 'number',
      message: 'Value must be a number',
      validate: (value: any) => typeof value === 'number' && !isNaN(value)
    };
  }

  /**
   * Boolean type validation
   */
  static boolean(): ValidationRule<boolean> {
    return {
      name: 'boolean',
      message: 'Value must be a boolean',
      validate: (value: any) => typeof value === 'boolean'
    };
  }

  /**
   * Array type validation
   */
  static array(): ValidationRule<any[]> {
    return {
      name: 'array',
      message: 'Value must be an array',
      validate: (value: any) => Array.isArray(value)
    };
  }

  /**
   * Object type validation
   */
  static object(): ValidationRule<object> {
    return {
      name: 'object',
      message: 'Value must be an object',
      validate: (value: any) => value !== null && typeof value === 'object' && !Array.isArray(value)
    };
  }

  /**
   * Email format validation
   */
  static email(): ValidationRule<string> {
    return {
      name: 'email',
      message: 'Value must be a valid email address',
      validate: (value: string) => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(value);
      }
    };
  }

  /**
   * URL format validation
   */
  static url(): ValidationRule<string> {
    return {
      name: 'url',
      message: 'Value must be a valid URL',
      validate: (value: string) => {
        try {
          new URL(value);
          return true;
        } catch {
          return false;
        }
      }
    };
  }

  /**
   * Minimum length validation
   */
  static minLength(min: number): ValidationRule<string | any[]> {
    return {
      name: 'minLength',
      message: `Value must have at least ${min} characters/items`,
      validate: (value: string | any[]) => {
        return value.length >= min;
      }
    };
  }

  /**
   * Maximum length validation
   */
  static maxLength(max: number): ValidationRule<string | any[]> {
    return {
      name: 'maxLength',
      message: `Value must have at most ${max} characters/items`,
      validate: (value: string | any[]) => {
        return value.length <= max;
      }
    };
  }

  /**
   * Minimum value validation
   */
  static min(min: number): ValidationRule<number> {
    return {
      name: 'min',
      message: `Value must be at least ${min}`,
      validate: (value: number) => value >= min
    };
  }

  /**
   * Maximum value validation
   */
  static max(max: number): ValidationRule<number> {
    return {
      name: 'max',
      message: `Value must be at most ${max}`,
      validate: (value: number) => value <= max
    };
  }

  /**
   * Pattern validation
   */
  static pattern(regex: RegExp, message?: string): ValidationRule<string> {
    return {
      name: 'pattern',
      message: message || `Value must match the pattern ${regex.source}`,
      validate: (value: string) => regex.test(value)
    };
  }

  /**
   * Enum validation
   */
  static oneOf<T>(values: T[], message?: string): ValidationRule<T> {
    return {
      name: 'oneOf',
      message: message || `Value must be one of: ${values.join(', ')}`,
      validate: (value: T) => values.includes(value)
    };
  }

  /**
   * Custom validation rule
   */
  static custom<T>(
    validator: (value: T, context: ValidationContext) => boolean | Promise<boolean>,
    message: string = 'Custom validation failed'
  ): ValidationRule<T> {
    return {
      name: 'custom',
      message,
      validate: validator
    };
  }
}

/**
 * Comprehensive validation engine
 */
export class ValidationEngine {
  private readonly logger: Logger;
  private readonly schemas = new Map<string, ValidationSchema>();
  private readonly customRules = new Map<string, ValidationRule>();

  constructor() {
    this.logger = createLogger('ValidationEngine');
  }

  /**
   * Register a validation schema
   */
  public registerSchema(name: string, schema: ValidationSchema): void {
    this.schemas.set(name, schema);
    this.logger.debug(`Registered validation schema: ${name}`);
  }

  /**
   * Register a custom validation rule
   */
  public registerRule(rule: ValidationRule): void {
    this.customRules.set(rule.name, rule);
    this.logger.debug(`Registered validation rule: ${rule.name}`);
  }

  /**
   * Get registered schema
   */
  public getSchema(name: string): ValidationSchema | undefined {
    return this.schemas.get(name);
  }

  /**
   * Get registered rule
   */
  public getRule(name: string): ValidationRule | undefined {
    return this.customRules.get(name);
  }

  /**
   * Validate value against schema
   */
  public async validate(
    value: any,
    schema: ValidationSchema | string,
    options: ValidationOptions = {}
  ): Promise<ValidationResult> {
    try {
      const validationSchema = typeof schema === 'string' ? this.getSchema(schema) : schema;
      
      if (!validationSchema) {
        throw new Error(`Schema not found: ${schema}`);
      }

      const context: ValidationContext = {
        field: 'root',
        root: value,
        path: [],
        schema: validationSchema,
        options
      };

      return await this.validateValue(value, validationSchema, context);

    } catch (error) {
      this.logger.error('Validation error:', error as Error);
      return {
        isValid: false,
        errors: [{
          field: 'root',
          code: 'VALIDATION_ERROR',
          message: (error as Error).message
        }],
        warnings: []
      };
    }
  }

  /**
   * Validate multiple values
   */
  public async validateMany(
    values: Array<{ value: any; schema: ValidationSchema | string; options?: ValidationOptions }>
  ): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];

    for (const item of values) {
      const result = await this.validate(item.value, item.schema, item.options);
      results.push(result);
    }

    return results;
  }

  /**
   * Create a validation schema builder
   */
  public schema(): SchemaBuilder {
    return new SchemaBuilder(this);
  }

  /**
   * Quick validation methods
   */
  public async validateRequired(value: any, _field: string = 'value'): Promise<ValidationResult> {
    const schema: ValidationSchema = {
      rules: [ValidationRules.required()]
    };

    return this.validate(value, schema);
  }

  public async validateString(
    value: any,
    options: { minLength?: number; maxLength?: number; pattern?: RegExp } = {}
  ): Promise<ValidationResult> {
    const rules: ValidationRule[] = [ValidationRules.string()];

    if (options.minLength !== undefined) {
      rules.push(ValidationRules.minLength(options.minLength));
    }

    if (options.maxLength !== undefined) {
      rules.push(ValidationRules.maxLength(options.maxLength));
    }

    if (options.pattern) {
      rules.push(ValidationRules.pattern(options.pattern));
    }

    const schema: ValidationSchema = { rules };
    return this.validate(value, schema);
  }

  public async validateNumber(
    value: any,
    options: { min?: number; max?: number } = {}
  ): Promise<ValidationResult> {
    const rules: ValidationRule[] = [ValidationRules.number()];

    if (options.min !== undefined) {
      rules.push(ValidationRules.min(options.min));
    }

    if (options.max !== undefined) {
      rules.push(ValidationRules.max(options.max));
    }

    const schema: ValidationSchema = { rules };
    return this.validate(value, schema);
  }

  /**
   * Get validation statistics
   */
  public getStats(): {
    schemasCount: number;
    customRulesCount: number;
    schemas: string[];
    rules: string[];
  } {
    return {
      schemasCount: this.schemas.size,
      customRulesCount: this.customRules.size,
      schemas: Array.from(this.schemas.keys()),
      rules: Array.from(this.customRules.keys())
    };
  }

  // Private methods

  private async validateValue(
    value: any,
    schema: ValidationSchema,
    context: ValidationContext
  ): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    let transformedValue = value;

    // Handle null/undefined values
    if (value === null || value === undefined) {
      if (schema.nullable) {
        return { isValid: true, errors: [], warnings: [], value };
      }

      if (schema.required) {
        errors.push({
          field: context.field,
          code: 'REQUIRED',
          message: 'This field is required',
          value
        });
      } else if (schema.default !== undefined) {
        transformedValue = schema.default;
      }

      if (errors.length > 0) {
        return { isValid: false, errors, warnings };
      }
    }

    // Type coercion
    if (context.options?.coerceTypes) {
      transformedValue = this.coerceType(transformedValue, schema);
    }

    // Type validation
    if (schema.type) {
      const typeValid = this.validateType(transformedValue, schema.type);
      if (!typeValid) {
        errors.push({
          field: context.field,
          code: 'INVALID_TYPE',
          message: `Expected ${schema.type}, got ${typeof transformedValue}`,
          value: transformedValue
        });
      }
    }

    // Custom validation
    if (schema.custom) {
      try {
        const customResult = await schema.custom(transformedValue, context);
        errors.push(...customResult.errors);
        warnings.push(...customResult.warnings);
        if (customResult.value !== undefined) {
          transformedValue = customResult.value;
        }
      } catch (error) {
        errors.push({
          field: context.field,
          code: 'CUSTOM_VALIDATION_ERROR',
          message: (error as Error).message,
          value: transformedValue
        });
      }
    }

    // Rules validation
    if (schema.rules) {
      for (const rule of schema.rules) {
        try {
          const isValid = await rule.validate(transformedValue, context);
          if (!isValid) {
            errors.push({
              field: context.field,
              code: rule.name.toUpperCase(),
              message: rule.message || `Validation rule '${rule.name}' failed`,
              value: transformedValue
            });

            if (context.options?.abortEarly) {
              break;
            }
          }

          // Transform value if rule provides transformation
          if (rule.transform && isValid) {
            transformedValue = await rule.transform(transformedValue, context);
          }
        } catch (error) {
          errors.push({
            field: context.field,
            code: 'RULE_ERROR',
            message: `Rule '${rule.name}' failed: ${(error as Error).message}`,
            value: transformedValue
          });
        }
      }
    }

    // Object properties validation
    if (schema.properties && typeof transformedValue === 'object' && transformedValue !== null) {
      const objectErrors = await this.validateObject(transformedValue, schema, context);
      errors.push(...objectErrors);
    }

    // Array items validation
    if (schema.items && Array.isArray(transformedValue)) {
      const arrayErrors = await this.validateArray(transformedValue, schema, context);
      errors.push(...arrayErrors);
    }

    // Schema transformation
    if (schema.transform) {
      try {
        transformedValue = await schema.transform(transformedValue, context);
      } catch (error) {
        errors.push({
          field: context.field,
          code: 'TRANSFORM_ERROR',
          message: (error as Error).message,
          value: transformedValue
        });
      }
    }

    // Check max errors limit
    if (context.options?.maxErrors && errors.length >= context.options.maxErrors) {
      errors.splice(context.options.maxErrors);
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      value: transformedValue
    };
  }

  private validateType(value: any, type: string): boolean {
    switch (type) {
      case 'string': return typeof value === 'string';
      case 'number': return typeof value === 'number' && !isNaN(value);
      case 'boolean': return typeof value === 'boolean';
      case 'array': return Array.isArray(value);
      case 'object': return value !== null && typeof value === 'object' && !Array.isArray(value);
      case 'null': return value === null;
      case 'undefined': return value === undefined;
      default: return true;
    }
  }

  private coerceType(value: any, schema: ValidationSchema): any {
    if (!schema.type) return value;

    switch (schema.type) {
      case 'string':
        return String(value);
      case 'number':
        const num = Number(value);
        return isNaN(num) ? value : num;
      case 'boolean':
        return Boolean(value);
      default:
        return value;
    }
  }

  private async validateObject(
    value: object,
    schema: ValidationSchema,
    parentContext: ValidationContext
  ): Promise<ValidationError[]> {
    const errors: ValidationError[] = [];
    const obj = value as Record<string, any>;

    if (!schema.properties) {
      return errors;
    }

    // Validate known properties
    for (const [propName, propSchema] of Object.entries(schema.properties)) {
      const propValue = obj[propName];
      const propContext: ValidationContext = {
        field: propName,
        parent: value,
        root: parentContext.root,
        path: [...parentContext.path, propName],
        schema: propSchema,
        options: parentContext.options
      };

      const result = await this.validateValue(propValue, propSchema, propContext);
      errors.push(...result.errors);

      // Update transformed value
      if (result.value !== propValue) {
        obj[propName] = result.value;
      }
    }

    // Handle unknown properties
    if (!parentContext.options?.allowUnknownProperties) {
      for (const key of Object.keys(obj)) {
        if (!schema.properties[key]) {
          if (parentContext.options?.stripUnknownProperties) {
            delete obj[key];
          } else {
            errors.push({
              field: key,
              code: 'UNKNOWN_PROPERTY',
              message: `Unknown property: ${key}`,
              value: obj[key]
            });
          }
        }
      }
    }

    return errors;
  }

  private async validateArray(
    value: any[],
    schema: ValidationSchema,
    parentContext: ValidationContext
  ): Promise<ValidationError[]> {
    const errors: ValidationError[] = [];

    if (!schema.items) {
      return errors;
    }

    for (let i = 0; i < value.length; i++) {
      const itemContext: ValidationContext = {
        field: `[${i}]`,
        parent: value,
        root: parentContext.root,
        path: [...parentContext.path, i.toString()],
        schema: schema.items,
        options: parentContext.options
      };

      const result = await this.validateValue(value[i], schema.items, itemContext);
      errors.push(...result.errors);

      // Update transformed value
      if (result.value !== value[i]) {
        value[i] = result.value;
      }
    }

    return errors;
  }
}

/**
 * Schema builder for fluent API
 */
export class SchemaBuilder {
  private schema: ValidationSchema = {};

  constructor(private engine: ValidationEngine) {}

  public type(type: string): SchemaBuilder {
    this.schema.type = type;
    return this;
  }

  public required(required: boolean = true): SchemaBuilder {
    this.schema.required = required;
    return this;
  }

  public nullable(nullable: boolean = true): SchemaBuilder {
    this.schema.nullable = nullable;
    return this;
  }

  public default(defaultValue: any): SchemaBuilder {
    this.schema.default = defaultValue;
    return this;
  }

  public rule(rule: ValidationRule): SchemaBuilder {
    if (!this.schema.rules) {
      this.schema.rules = [];
    }
    this.schema.rules.push(rule);
    return this;
  }

  public string(): SchemaBuilder {
    return this.type('string').rule(ValidationRules.string());
  }

  public number(): SchemaBuilder {
    return this.type('number').rule(ValidationRules.number());
  }

  public boolean(): SchemaBuilder {
    return this.type('boolean').rule(ValidationRules.boolean());
  }

  public array(): SchemaBuilder {
    return this.type('array').rule(ValidationRules.array());
  }

  public object(): SchemaBuilder {
    return this.type('object').rule(ValidationRules.object());
  }

  public email(): SchemaBuilder {
    return this.string().rule(ValidationRules.email());
  }

  public url(): SchemaBuilder {
    return this.string().rule(ValidationRules.url());
  }

  public minLength(min: number): SchemaBuilder {
    return this.rule(ValidationRules.minLength(min));
  }

  public maxLength(max: number): SchemaBuilder {
    return this.rule(ValidationRules.maxLength(max));
  }

  public min(min: number): SchemaBuilder {
    return this.rule(ValidationRules.min(min));
  }

  public max(max: number): SchemaBuilder {
    return this.rule(ValidationRules.max(max));
  }

  public pattern(regex: RegExp, message?: string): SchemaBuilder {
    return this.rule(ValidationRules.pattern(regex, message));
  }

  public oneOf<T>(values: T[], message?: string): SchemaBuilder {
    return this.rule(ValidationRules.oneOf(values, message));
  }

  public custom(
    validator: (value: any, context: ValidationContext) => boolean | Promise<boolean>,
    message?: string
  ): SchemaBuilder {
    return this.rule(ValidationRules.custom(validator, message));
  }

  public properties(props: Record<string, ValidationSchema>): SchemaBuilder {
    this.schema.properties = props;
    return this;
  }

  public items(itemSchema: ValidationSchema): SchemaBuilder {
    this.schema.items = itemSchema;
    return this;
  }

  public transform(transformer: (value: any, context: ValidationContext) => any): SchemaBuilder {
    this.schema.transform = transformer;
    return this;
  }

  public build(): ValidationSchema {
    return { ...this.schema };
  }

  public register(name: string): ValidationSchema {
    const schema = this.build();
    this.engine.registerSchema(name, schema);
    return schema;
  }
}

/**
 * Default validation engine instance
 */
export const defaultValidationEngine = new ValidationEngine();