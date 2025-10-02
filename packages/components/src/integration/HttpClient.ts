/**
 * HttpClient.ts
 * HTTP 클라이언트 통합 컴포넌트
 * RESTful API 통신 및 HTTP 요청 처리
 */

import { BaseComponent } from '../core/BaseComponent';
import { ComponentContext, ComponentResult } from '../types/component';

export interface HttpClientConfig {
    /** 기본 URL */
    baseURL?: string;
    
    /** 기본 헤더 */
    defaultHeaders?: { [key: string]: string };
    
    /** 요청 시간 제한 (ms) */
    timeout?: number;
    
    /** 재시도 설정 */
    retry?: {
        attempts: number;
        delay: number;
        backoff: 'linear' | 'exponential';
    };
    
    /** 인증 설정 */
    auth?: {
        type: 'bearer' | 'basic' | 'apikey' | 'custom';
        token?: string;
        username?: string;
        password?: string;
        apiKey?: string;
        headerName?: string;
        customHandler?: string;
    };
    
    /** 요청/응답 인터셉터 */
    interceptors?: {
        request?: string;
        response?: string;
    };
    
    /** SSL 검증 무시 */
    insecure?: boolean;
    
    /** 프록시 설정 */
    proxy?: {
        host: string;
        port: number;
        auth?: { username: string; password: string };
    };
}

export interface HttpRequest {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD' | 'OPTIONS';
    url: string;
    headers?: { [key: string]: string };
    data?: any;
    params?: { [key: string]: string };
    timeout?: number;
}

export interface HttpResponse {
    status: number;
    statusText: string;
    headers: { [key: string]: string };
    data: any;
    size: number;
    duration: number;
}

export interface HttpClientResult extends ComponentResult {
    response?: HttpResponse;
    request: HttpRequest;
    fromCache?: boolean;
}

export class HttpClient extends BaseComponent<HttpClientConfig> {
    protected readonly componentType = 'HttpClient';
    protected readonly version = '1.0.0';

    protected validateConfig(config: HttpClientConfig): HttpClientConfig {
        if (config.timeout && config.timeout <= 0) {
            throw new Error('timeout은 양수여야 합니다');
        }

        if (config.retry?.attempts && config.retry.attempts < 0) {
            throw new Error('retry attempts는 0 이상이어야 합니다');
        }

        return {
            timeout: 30000,
            defaultHeaders: { 'Content-Type': 'application/json' },
            insecure: false,
            ...config
        };
    }

    async execute(context: ComponentContext): Promise<HttpClientResult> {
        const request = this.prepareRequest(context.data);
        const startTime = Date.now();

        try {
            const response = await this.makeRequest(request);
            const duration = Date.now() - startTime;

            return {
                response: { ...response, duration },
                request
            };

        } catch (error) {
            return {
                request,
                error: error instanceof Error ? error.message : 'HTTP 요청 실패'
            };
        }
    }

    private prepareRequest(data: any): HttpRequest {
        if (typeof data === 'string') {
            return {
                method: 'GET',
                url: data
            };
        }

        const request: HttpRequest = {
            method: data.method || 'GET',
            url: this.buildURL(data.url || data.endpoint),
            headers: { ...this.config.defaultHeaders, ...(data.headers || {}) },
            data: data.body || data.data,
            params: data.params || data.query,
            timeout: data.timeout || this.config.timeout
        };

        // 인증 헤더 추가
        this.addAuthHeaders(request);

        return request;
    }

    private buildURL(url: string): string {
        if (url.startsWith('http://') || url.startsWith('https://')) {
            return url;
        }

        if (this.config.baseURL) {
            const baseURL = this.config.baseURL.endsWith('/') 
                ? this.config.baseURL.slice(0, -1) 
                : this.config.baseURL;
            const path = url.startsWith('/') ? url : `/${url}`;
            return `${baseURL}${path}`;
        }

        return url;
    }

    private addAuthHeaders(request: HttpRequest): void {
        if (!this.config.auth) return;

        const auth = this.config.auth;
        request.headers = request.headers || {};

        switch (auth.type) {
            case 'bearer':
                if (auth.token) {
                    request.headers['Authorization'] = `Bearer ${auth.token}`;
                }
                break;

            case 'basic':
                if (auth.username && auth.password) {
                    const credentials = btoa(`${auth.username}:${auth.password}`);
                    request.headers['Authorization'] = `Basic ${credentials}`;
                }
                break;

            case 'apikey':
                if (auth.apiKey) {
                    const headerName = auth.headerName || 'X-API-Key';
                    request.headers[headerName] = auth.apiKey;
                }
                break;

            case 'custom':
                if (auth.customHandler) {
                    try {
                        const customAuth = new Function('request', 'config', auth.customHandler);
                        customAuth(request, this.config);
                    } catch (error) {
                        throw new Error(`커스텀 인증 처리 실패: ${error.message}`);
                    }
                }
                break;
        }
    }

    private async makeRequest(request: HttpRequest): Promise<HttpResponse> {
        let lastError: Error | null = null;
        const maxAttempts = this.config.retry?.attempts ? this.config.retry.attempts + 1 : 1;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                // 요청 인터셉터 실행
                if (this.config.interceptors?.request) {
                    await this.runInterceptor(this.config.interceptors.request, request);
                }

                const response = await this.performRequest(request);

                // 응답 인터셉터 실행
                if (this.config.interceptors?.response) {
                    await this.runInterceptor(this.config.interceptors.response, response);
                }

                return response;

            } catch (error) {
                lastError = error instanceof Error ? error : new Error('요청 실패');

                if (attempt < maxAttempts && this.shouldRetry(lastError)) {
                    const delay = this.calculateDelay(attempt);
                    await new Promise(resolve => setTimeout(resolve, delay));
                    continue;
                }

                throw lastError;
            }
        }

        throw lastError || new Error('모든 재시도 실패');
    }

    private async performRequest(request: HttpRequest): Promise<HttpResponse> {
        const url = new URL(request.url);
        
        // 쿼리 파라미터 추가
        if (request.params) {
            for (const [key, value] of Object.entries(request.params)) {
                url.searchParams.set(key, value);
            }
        }

        const fetchOptions: RequestInit = {
            method: request.method,
            headers: request.headers,
            signal: request.timeout ? AbortSignal.timeout(request.timeout) : undefined
        };

        // 요청 본문 추가
        if (request.data && ['POST', 'PUT', 'PATCH'].includes(request.method)) {
            if (typeof request.data === 'object') {
                fetchOptions.body = JSON.stringify(request.data);
            } else {
                fetchOptions.body = request.data;
            }
        }

        const response = await fetch(url.toString(), fetchOptions);

        // 응답 데이터 파싱
        let data: any;
        const contentType = response.headers.get('content-type') || '';
        const contentLength = parseInt(response.headers.get('content-length') || '0', 10);

        try {
            if (contentType.includes('application/json')) {
                data = await response.json();
            } else if (contentType.includes('text/')) {
                data = await response.text();
            } else {
                data = await response.arrayBuffer();
            }
        } catch (error) {
            data = null;
        }

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        // 응답 헤더를 객체로 변환
        const headers: { [key: string]: string } = {};
        response.headers.forEach((value, key) => {
            headers[key] = value;
        });

        return {
            status: response.status,
            statusText: response.statusText,
            headers,
            data,
            size: contentLength,
            duration: 0 // 상위에서 계산됨
        };
    }

    private shouldRetry(error: Error): boolean {
        // 네트워크 오류나 5xx 서버 오류의 경우 재시도
        const retryableErrors = [
            'TypeError', // 네트워크 오류
            'TimeoutError', // 타임아웃
            'AbortError' // 취소된 요청
        ];

        return retryableErrors.some(type => error.name === type) ||
               error.message.includes('HTTP 5'); // 5xx 오류
    }

    private calculateDelay(attempt: number): number {
        const baseDelay = this.config.retry?.delay || 1000;
        
        if (this.config.retry?.backoff === 'exponential') {
            return baseDelay * Math.pow(2, attempt - 1);
        } else {
            return baseDelay * attempt; // linear
        }
    }

    private async runInterceptor(interceptorCode: string, data: any): Promise<void> {
        try {
            const interceptor = new Function('data', 'config', interceptorCode);
            await interceptor(data, this.config);
        } catch (error) {
            throw new Error(`인터셉터 실행 실패: ${error.message}`);
        }
    }

    /**
     * GET 요청 편의 메소드
     */
    async get(url: string, config?: Partial<HttpRequest>): Promise<HttpResponse> {
        const request: HttpRequest = {
            method: 'GET',
            url,
            ...config
        };
        
        const result = await this.execute({ data: request } as ComponentContext);
        
        if (result.error) {
            throw new Error(result.error);
        }
        
        return result.response!;
    }

    /**
     * POST 요청 편의 메소드
     */
    async post(url: string, data?: any, config?: Partial<HttpRequest>): Promise<HttpResponse> {
        const request: HttpRequest = {
            method: 'POST',
            url,
            data,
            ...config
        };
        
        const result = await this.execute({ data: request } as ComponentContext);
        
        if (result.error) {
            throw new Error(result.error);
        }
        
        return result.response!;
    }

    /**
     * PUT 요청 편의 메소드
     */
    async put(url: string, data?: any, config?: Partial<HttpRequest>): Promise<HttpResponse> {
        const request: HttpRequest = {
            method: 'PUT',
            url,
            data,
            ...config
        };
        
        const result = await this.execute({ data: request } as ComponentContext);
        
        if (result.error) {
            throw new Error(result.error);
        }
        
        return result.response!;
    }

    /**
     * DELETE 요청 편의 메소드
     */
    async delete(url: string, config?: Partial<HttpRequest>): Promise<HttpResponse> {
        const request: HttpRequest = {
            method: 'DELETE',
            url,
            ...config
        };
        
        const result = await this.execute({ data: request } as ComponentContext);
        
        if (result.error) {
            throw new Error(result.error);
        }
        
        return result.response!;
    }

    protected cleanup(): Promise<void> {
        return Promise.resolve();
    }

    protected getComponentInfo() {
        return {
            type: this.componentType,
            version: this.version,
            description: 'HTTP 클라이언트 통합 컴포넌트',
            capabilities: [
                'RESTful API 지원',
                '다양한 인증 방식',
                '자동 재시도',
                '요청/응답 인터셉터',
                '프록시 지원',
                '타임아웃 제어'
            ]
        };
    }
}