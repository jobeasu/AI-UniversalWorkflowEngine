/**
 * Database.ts
 * 데이터베이스 통합 컴포넌트
 * 다양한 데이터베이스 연동 및 쿼리 실행
 */

import { EventEmitter } from 'events';

export interface DatabaseConfig {
    type: 'mysql' | 'postgresql' | 'mongodb' | 'sqlite' | 'mssql';
    connection: {
        host?: string;
        port?: number;
        database: string;
        username?: string;
        password?: string;
        connectionString?: string;
        ssl?: boolean;
    };
    pool?: {
        min: number;
        max: number;
        idleTimeoutMillis?: number;
    };
    timeout?: number;
}

export interface QueryRequest {
    sql?: string;
    operation?: 'select' | 'insert' | 'update' | 'delete' | 'aggregate' | 'find' | 'insertOne' | 'updateOne' | 'deleteOne';
    collection?: string;
    parameters?: any[];
    filter?: any;
    document?: any;
    update?: any;
    collection?: string;
    operation: 'select' | 'insert' | 'update' | 'delete' | 'aggregate';
    data?: any;
    where?: any;
    options?: any;
}

export interface DatabaseResult extends ComponentResult {
    data?: any[];
    affectedRows?: number;
    insertId?: any;
}

export class Database extends BaseComponent<DatabaseConfig> {
    protected readonly componentType = 'Database';
    protected readonly version = '1.0.0';

    async execute(context: ComponentContext): Promise<DatabaseResult> {
        const query: QueryRequest = context.data;
        
        try {
            const result = await this.executeQuery(query);
            return result;
        } catch (error) {
            return {
                error: error instanceof Error ? error.message : '데이터베이스 오류'
            };
        }
    }

    private async executeQuery(query: QueryRequest): Promise<DatabaseResult> {
        const startTime = performance.now();
        
        try {
            // 연결 상태 확인
            if (!this.connection) {
                await this.connect();
            }

            let result: DatabaseResult;

            switch (this.config.type) {
                case 'mysql':
                    result = await this.executeMySQLQuery(query);
                    break;
                case 'postgresql':
                    result = await this.executePostgreSQLQuery(query);
                    break;
                case 'mongodb':
                    result = await this.executeMongoQuery(query);
                    break;
                case 'sqlite':
                    result = await this.executeSQLiteQuery(query);
                    break;
                case 'mssql':
                    result = await this.executeMSSQLQuery(query);
                    break;
                default:
                    throw new Error(`지원하지 않는 데이터베이스 타입: ${this.config.type}`);
            }

            const executionTime = performance.now() - startTime;
            this.emit('queryExecuted', {
                query: query.sql || query.operation,
                executionTime,
                affectedRows: result.affectedRows
            });

            return result;

        } catch (error) {
            const executionTime = performance.now() - startTime;
            this.emit('queryError', {
                query: query.sql || query.operation,
                error: error instanceof Error ? error.message : String(error),
                executionTime
            });
            throw error;
        }
    }

    private connection: any = null;
    private connectionPool: any = null;

    private async connect(): Promise<void> {
        if (this.connection) return;

        const { connection } = this.config;
        
        switch (this.config.type) {
            case 'mysql':
                this.connection = await this.createMySQLConnection(connection);
                break;
            case 'postgresql':
                this.connection = await this.createPostgreSQLConnection(connection);
                break;
            case 'mongodb':
                this.connection = await this.createMongoConnection(connection);
                break;
            case 'sqlite':
                this.connection = await this.createSQLiteConnection(connection);
                break;
            case 'mssql':
                this.connection = await this.createMSSQLConnection(connection);
                break;
        }

        this.emit('connected', { type: this.config.type });
    }

    private async createMySQLConnection(config: any): Promise<any> {
        // MySQL 연결 시뮬레이션
        const connectionInfo = {
            host: config.host || 'localhost',
            port: config.port || 3306,
            database: config.database,
            user: config.username,
            password: config.password,
            ssl: config.ssl
        };

        // 실제 구현에서는 mysql2 라이브러리 사용
        return {
            type: 'mysql',
            config: connectionInfo,
            connected: true,
            query: async (sql: string, params?: any[]) => {
                // 시뮬레이션된 쿼리 실행
                await this.simulateDelay(10, 50);
                return this.simulateQueryResult(sql, params);
            }
        };
    }

    private async createPostgreSQLConnection(config: any): Promise<any> {
        const connectionInfo = {
            host: config.host || 'localhost',
            port: config.port || 5432,
            database: config.database,
            user: config.username,
            password: config.password,
            ssl: config.ssl
        };

        return {
            type: 'postgresql',
            config: connectionInfo,
            connected: true,
            query: async (text: string, values?: any[]) => {
                await this.simulateDelay(15, 60);
                return this.simulateQueryResult(text, values);
            }
        };
    }

    private async createMongoConnection(config: any): Promise<any> {
        const connectionString = config.connectionString || 
            `mongodb://${config.host || 'localhost'}:${config.port || 27017}/${config.database}`;

        return {
            type: 'mongodb',
            connectionString,
            connected: true,
            collection: (name: string) => ({
                find: async (filter: any) => {
                    await this.simulateDelay(5, 30);
                    return this.simulateMongoResult('find', filter);
                },
                insertOne: async (doc: any) => {
                    await this.simulateDelay(10, 40);
                    return this.simulateMongoResult('insertOne', doc);
                },
                updateOne: async (filter: any, update: any) => {
                    await this.simulateDelay(12, 45);
                    return this.simulateMongoResult('updateOne', { filter, update });
                },
                deleteOne: async (filter: any) => {
                    await this.simulateDelay(8, 35);
                    return this.simulateMongoResult('deleteOne', filter);
                }
            })
        };
    }

    private async createSQLiteConnection(config: any): Promise<any> {
        return {
            type: 'sqlite',
            database: config.database,
            connected: true,
            run: async (sql: string, params?: any[]) => {
                await this.simulateDelay(5, 25);
                return this.simulateQueryResult(sql, params);
            },
            all: async (sql: string, params?: any[]) => {
                await this.simulateDelay(8, 35);
                return this.simulateQueryResult(sql, params);
            }
        };
    }

    private async createMSSQLConnection(config: any): Promise<any> {
        const connectionInfo = {
            server: config.host || 'localhost',
            port: config.port || 1433,
            database: config.database,
            user: config.username,
            password: config.password,
            options: {
                encrypt: config.ssl || false,
                trustServerCertificate: true
            }
        };

        return {
            type: 'mssql',
            config: connectionInfo,
            connected: true,
            request: () => ({
                query: async (sql: string) => {
                    await this.simulateDelay(12, 55);
                    return this.simulateQueryResult(sql);
                }
            })
        };
    }

    private async executeMySQLQuery(query: QueryRequest): Promise<DatabaseResult> {
        if (!query.sql) throw new Error('SQL 쿼리가 필요합니다');
        
        const result = await this.connection.query(query.sql, query.parameters);
        
        return {
            data: Array.isArray(result) ? result : [result],
            affectedRows: result.affectedRows || 0,
            insertId: result.insertId,
            metadata: {
                fieldCount: result.fieldCount || 0,
                warningCount: result.warningCount || 0
            }
        };
    }

    private async executePostgreSQLQuery(query: QueryRequest): Promise<DatabaseResult> {
        if (!query.sql) throw new Error('SQL 쿼리가 필요합니다');
        
        const result = await this.connection.query(query.sql, query.parameters);
        
        return {
            data: result.rows || [],
            affectedRows: result.rowCount || 0,
            metadata: {
                command: result.command,
                fields: result.fields?.map((f: any) => ({
                    name: f.name,
                    dataTypeID: f.dataTypeID
                }))
            }
        };
    }

    private async executeMongoQuery(query: QueryRequest): Promise<DatabaseResult> {
        if (!query.collection || !query.operation) {
            throw new Error('MongoDB 쿼리에는 collection과 operation이 필요합니다');
        }

        const collection = this.connection.collection(query.collection);
        let result: any;

        switch (query.operation) {
            case 'find':
                const cursor = await collection.find(query.filter || {});
                result = { data: await cursor.toArray(), affectedRows: 0 };
                break;
            case 'insertOne':
                const insertResult = await collection.insertOne(query.document);
                result = { 
                    data: [{ insertedId: insertResult.insertedId }], 
                    affectedRows: 1,
                    insertId: insertResult.insertedId
                };
                break;
            case 'updateOne':
                const updateResult = await collection.updateOne(query.filter, query.update);
                result = {
                    data: [],
                    affectedRows: updateResult.modifiedCount,
                    metadata: {
                        matchedCount: updateResult.matchedCount,
                        modifiedCount: updateResult.modifiedCount
                    }
                };
                break;
            case 'deleteOne':
                const deleteResult = await collection.deleteOne(query.filter);
                result = {
                    data: [],
                    affectedRows: deleteResult.deletedCount
                };
                break;
            default:
                throw new Error(`지원하지 않는 MongoDB 작업: ${query.operation}`);
        }

        return result;
    }

    private async executeSQLiteQuery(query: QueryRequest): Promise<DatabaseResult> {
        if (!query.sql) throw new Error('SQL 쿼리가 필요합니다');
        
        const isSelect = query.sql.trim().toLowerCase().startsWith('select');
        
        if (isSelect) {
            const rows = await this.connection.all(query.sql, query.parameters);
            return {
                data: rows,
                affectedRows: 0
            };
        } else {
            const result = await this.connection.run(query.sql, query.parameters);
            return {
                data: [],
                affectedRows: result.changes || 0,
                insertId: result.lastID
            };
        }
    }

    private async executeMSSQLQuery(query: QueryRequest): Promise<DatabaseResult> {
        if (!query.sql) throw new Error('SQL 쿼리가 필요합니다');
        
        const request = this.connection.request();
        const result = await request.query(query.sql);
        
        return {
            data: result.recordset || [],
            affectedRows: result.rowsAffected?.[0] || 0,
            metadata: {
                columns: result.recordset?.columns
            }
        };
    }

    private async simulateDelay(min: number, max: number): Promise<void> {
        const delay = Math.random() * (max - min) + min;
        return new Promise(resolve => setTimeout(resolve, delay));
    }

    private simulateQueryResult(sql: string, params?: any[]): any {
        const sqlLower = sql.toLowerCase().trim();
        
        if (sqlLower.startsWith('select')) {
            return {
                rows: [
                    { id: 1, name: 'Sample Data 1', created_at: new Date() },
                    { id: 2, name: 'Sample Data 2', created_at: new Date() }
                ],
                rowCount: 2,
                affectedRows: 0
            };
        } else if (sqlLower.startsWith('insert')) {
            return {
                insertId: Math.floor(Math.random() * 1000) + 1,
                affectedRows: 1,
                rowsAffected: [1]
            };
        } else if (sqlLower.startsWith('update')) {
            return {
                affectedRows: Math.floor(Math.random() * 5) + 1,
                rowsAffected: [Math.floor(Math.random() * 5) + 1]
            };
        } else if (sqlLower.startsWith('delete')) {
            return {
                affectedRows: Math.floor(Math.random() * 3) + 1,
                rowsAffected: [Math.floor(Math.random() * 3) + 1]
            };
        }
        
        return { affectedRows: 0, rowsAffected: [0] };
    }

    private simulateMongoResult(operation: string, data?: any): any {
        switch (operation) {
            case 'find':
                return [
                    { _id: '507f1f77bcf86cd799439011', name: 'Sample Doc 1', data: 'value1' },
                    { _id: '507f1f77bcf86cd799439012', name: 'Sample Doc 2', data: 'value2' }
                ];
            case 'insertOne':
                return {
                    insertedId: '507f1f77bcf86cd799439' + Math.random().toString(36).substr(2, 3)
                };
            case 'updateOne':
                return {
                    matchedCount: 1,
                    modifiedCount: Math.random() > 0.2 ? 1 : 0
                };
            case 'deleteOne':
                return {
                    deletedCount: Math.random() > 0.1 ? 1 : 0
                };
            default:
                return {};
        }
    }

    protected cleanup(): Promise<void> {
        return Promise.resolve();
    }

    protected getComponentInfo() {
        return {
            type: this.componentType,
            version: this.version,
            description: '데이터베이스 통합 컴포넌트'
        };
    }
}