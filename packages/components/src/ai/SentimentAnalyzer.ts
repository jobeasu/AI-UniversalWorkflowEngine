/**
 * SentimentAnalyzer.ts
 * 감정 분석 및 텍스트 분석 컴포넌트
 * 자연어 처리를 통한 감정, 주제, 의도 분석
 */

import { EventEmitter } from 'events';

export type SentimentType = 'positive' | 'negative' | 'neutral' | 'mixed';
export type EmotionType = 'joy' | 'sadness' | 'anger' | 'fear' | 'surprise' | 'disgust' | 'trust' | 'anticipation';
export type IntentType = 'question' | 'request' | 'complaint' | 'compliment' | 'information' | 'support' | 'purchase' | 'cancel';

export interface TextAnalysisConfig {
    language: 'ko' | 'en' | 'ja' | 'zh' | 'auto';
    enableSentiment: boolean;
    enableEmotion: boolean;
    enableIntent: boolean;
    enableTopics: boolean;
    enableKeywords: boolean;
    enableEntities: boolean;
    sentimentThreshold: {
        positive: number;
        negative: number;
    };
    confidenceThreshold: number;
    maxTextLength: number;
    cacheResults: boolean;
    cacheTTL: number;
}

export interface SentimentResult {
    sentiment: SentimentType;
    confidence: number;
    scores: {
        positive: number;
        negative: number;
        neutral: number;
    };
    phrases: Array<{
        text: string;
        sentiment: SentimentType;
        confidence: number;
        startIndex: number;
        endIndex: number;
    }>;
}

export interface EmotionResult {
    primaryEmotion: EmotionType;
    confidence: number;
    emotions: Record<EmotionType, number>;
    emotionalIntensity: number;
    emotionalStability: number;
}

export interface IntentResult {
    intent: IntentType;
    confidence: number;
    subIntent?: string;
    entities: Array<{
        entity: string;
        value: string;
        confidence: number;
        startIndex: number;
        endIndex: number;
    }>;
    actions: string[];
}

export interface TopicResult {
    topics: Array<{
        topic: string;
        confidence: number;
        keywords: string[];
        category: string;
    }>;
    mainTopic: string;
    topicDistribution: Record<string, number>;
}

export interface KeywordResult {
    keywords: Array<{
        keyword: string;
        frequency: number;
        importance: number;
        type: 'noun' | 'verb' | 'adjective' | 'adverb' | 'other';
        sentiment?: SentimentType;
    }>;
    keyPhrases: Array<{
        phrase: string;
        frequency: number;
        importance: number;
        sentiment?: SentimentType;
    }>;
}

export interface EntityResult {
    entities: Array<{
        text: string;
        type: 'person' | 'organization' | 'location' | 'product' | 'date' | 'number' | 'email' | 'phone' | 'url';
        confidence: number;
        startIndex: number;
        endIndex: number;
        metadata?: Record<string, any>;
    }>;
    namedEntities: Record<string, string[]>;
}

export interface ComprehensiveAnalysisResult {
    text: string;
    language: string;
    timestamp: Date;
    sentiment?: SentimentResult;
    emotion?: EmotionResult;
    intent?: IntentResult;
    topics?: TopicResult;
    keywords?: KeywordResult;
    entities?: EntityResult;
    metadata: {
        processingTime: number;
        confidence: number;
        modelVersion: string;
        features: string[];
    };
}

export interface AnalysisStatistics {
    totalAnalyses: number;
    averageProcessingTime: number;
    sentimentDistribution: Record<SentimentType, number>;
    emotionDistribution: Record<EmotionType, number>;
    intentDistribution: Record<IntentType, number>;
    languageDistribution: Record<string, number>;
    cacheHitRate: number;
    errorRate: number;
}

export class SentimentAnalyzer extends EventEmitter {
    private config: TextAnalysisConfig;
    private cache: Map<string, ComprehensiveAnalysisResult> = new Map();
    private statistics: AnalysisStatistics;
    private models: Map<string, any> = new Map();
    private languageDetector?: any;
    private isInitialized = false;

    // 감정 키워드 사전
    private sentimentDictionary = {
        positive: {
            ko: ['좋다', '훌륭하다', '멋지다', '최고', '완벽', '사랑', '기쁘다', '행복', '만족', '감사', '우수', '뛰어나다'],
            en: ['good', 'excellent', 'amazing', 'perfect', 'love', 'happy', 'great', 'wonderful', 'fantastic', 'awesome'],
            ja: ['良い', '素晴らしい', '完璧', '最高', '愛', '嬉しい', '幸せ', '満足'],
            zh: ['好', '棒', '完美', '优秀', '爱', '开心', '满意', '感谢']
        },
        negative: {
            ko: ['나쁘다', '싫다', '최악', '화나다', '실망', '짜증', '불만', '문제', '오류', '실패', '끔찍', '불편'],
            en: ['bad', 'terrible', 'awful', 'hate', 'angry', 'disappointed', 'frustrated', 'problem', 'error', 'failed'],
            ja: ['悪い', '嫌い', '最悪', '怒り', '失望', 'イライラ', '問題', 'エラー'],
            zh: ['坏', '糟糕', '讨厌', '生气', '失望', '问题', '错误', '失败']
        }
    };

    // 감정 키워드 사전
    private emotionDictionary = {
        joy: {
            ko: ['기쁘다', '행복', '즐겁다', '웃다', '신나다', '좋아하다'],
            en: ['joy', 'happy', 'cheerful', 'delighted', 'excited', 'pleased'],
            ja: ['嬉しい', '楽しい', '喜び', '幸せ'],
            zh: ['开心', '高兴', '快乐', '兴奋']
        },
        sadness: {
            ko: ['슬프다', '우울', '눈물', '아프다', '그리워하다'],
            en: ['sad', 'depressed', 'crying', 'hurt', 'missing'],
            ja: ['悲しい', '憂鬱', '涙', '痛い'],
            zh: ['伤心', '难过', '哭', '痛苦']
        },
        anger: {
            ko: ['화나다', '분노', '짜증', '억울', '답답'],
            en: ['angry', 'furious', 'annoyed', 'frustrated', 'mad'],
            ja: ['怒り', 'イライラ', '腹立つ'],
            zh: ['生气', '愤怒', '烦躁']
        },
        fear: {
            ko: ['무섭다', '두렵다', '불안', '걱정', '염려'],
            en: ['afraid', 'scared', 'anxious', 'worried', 'nervous'],
            ja: ['怖い', '不安', '心配'],
            zh: ['害怕', '担心', '紧张']
        }
    };

    constructor(config: Partial<TextAnalysisConfig> = {}) {
        super();
        
        this.config = {
            language: 'auto',
            enableSentiment: true,
            enableEmotion: true,
            enableIntent: true,
            enableTopics: true,
            enableKeywords: true,
            enableEntities: true,
            sentimentThreshold: {
                positive: 0.6,
                negative: 0.4
            },
            confidenceThreshold: 0.5,
            maxTextLength: 10000,
            cacheResults: true,
            cacheTTL: 3600000, // 1시간
            ...config
        };

        this.statistics = {
            totalAnalyses: 0,
            averageProcessingTime: 0,
            sentimentDistribution: {
                positive: 0,
                negative: 0,
                neutral: 0,
                mixed: 0
            },
            emotionDistribution: {
                joy: 0,
                sadness: 0,
                anger: 0,
                fear: 0,
                surprise: 0,
                disgust: 0,
                trust: 0,
                anticipation: 0
            },
            intentDistribution: {
                question: 0,
                request: 0,
                complaint: 0,
                compliment: 0,
                information: 0,
                support: 0,
                purchase: 0,
                cancel: 0
            },
            languageDistribution: {},
            cacheHitRate: 0,
            errorRate: 0
        };
    }

    /**
     * 분석기 초기화
     */
    async initialize(): Promise<void> {
        if (this.isInitialized) return;

        try {
            // 모델 로딩 시뮬레이션
            await this.loadModels();
            
            // 언어 감지기 초기화
            await this.initializeLanguageDetector();
            
            this.isInitialized = true;
            
            this.emit('initialized', {
                timestamp: new Date(),
                config: this.config
            });
        } catch (error) {
            this.emit('initializationError', {
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date()
            });
            throw error;
        }
    }

    /**
     * 모델 로딩
     */
    private async loadModels(): Promise<void> {
        // 실제 환경에서는 ML 모델 로딩
        // 여기서는 시뮬레이션
        const modelTypes = ['sentiment', 'emotion', 'intent', 'topic', 'entity'];
        
        for (const modelType of modelTypes) {
            await new Promise(resolve => setTimeout(resolve, 500)); // 로딩 시뮬레이션
            this.models.set(modelType, {
                type: modelType,
                version: '1.0.0',
                loaded: true,
                accuracy: 0.85 + Math.random() * 0.1 // 85-95% 정확도
            });
        }
    }

    /**
     * 언어 감지기 초기화
     */
    private async initializeLanguageDetector(): Promise<void> {
        // 실제 환경에서는 언어 감지 모델 로딩
        this.languageDetector = {
            detect: (text: string) => this.detectLanguage(text)
        };
    }

    /**
     * 종합 텍스트 분석
     */
    async analyzeText(text: string, options?: {
        language?: string;
        features?: string[];
        useCache?: boolean;
    }): Promise<ComprehensiveAnalysisResult> {
        if (!this.isInitialized) {
            await this.initialize();
        }

        const startTime = Date.now();
        
        // 텍스트 길이 제한
        if (text.length > this.config.maxTextLength) {
            text = text.substring(0, this.config.maxTextLength);
        }

        // 캐시 확인
        const cacheKey = this.generateCacheKey(text, options);
        if (options?.useCache !== false && this.config.cacheResults && this.cache.has(cacheKey)) {
            const cached = this.cache.get(cacheKey)!;
            this.updateStatistics('cache_hit');
            return cached;
        }

        try {
            // 언어 감지
            const detectedLanguage = options?.language || this.config.language === 'auto' 
                ? this.detectLanguage(text) 
                : this.config.language;

            const result: ComprehensiveAnalysisResult = {
                text,
                language: detectedLanguage,
                timestamp: new Date(),
                metadata: {
                    processingTime: 0,
                    confidence: 0,
                    modelVersion: '1.0.0',
                    features: []
                }
            };

            const features = options?.features || this.getEnabledFeatures();
            
            // 감정 분석
            if (features.includes('sentiment') && this.config.enableSentiment) {
                result.sentiment = await this.analyzeSentiment(text, detectedLanguage);
                result.metadata.features.push('sentiment');
            }

            // 감정 분석
            if (features.includes('emotion') && this.config.enableEmotion) {
                result.emotion = await this.analyzeEmotion(text, detectedLanguage);
                result.metadata.features.push('emotion');
            }

            // 의도 분석
            if (features.includes('intent') && this.config.enableIntent) {
                result.intent = await this.analyzeIntent(text, detectedLanguage);
                result.metadata.features.push('intent');
            }

            // 주제 분석
            if (features.includes('topics') && this.config.enableTopics) {
                result.topics = await this.analyzeTopics(text, detectedLanguage);
                result.metadata.features.push('topics');
            }

            // 키워드 분석
            if (features.includes('keywords') && this.config.enableKeywords) {
                result.keywords = await this.analyzeKeywords(text, detectedLanguage);
                result.metadata.features.push('keywords');
            }

            // 개체명 인식
            if (features.includes('entities') && this.config.enableEntities) {
                result.entities = await this.analyzeEntities(text, detectedLanguage);
                result.metadata.features.push('entities');
            }

            const processingTime = Date.now() - startTime;
            result.metadata.processingTime = processingTime;
            result.metadata.confidence = this.calculateOverallConfidence(result);

            // 캐시 저장
            if (this.config.cacheResults) {
                this.cache.set(cacheKey, result);
                
                // 캐시 만료 설정
                setTimeout(() => {
                    this.cache.delete(cacheKey);
                }, this.config.cacheTTL);
            }

            // 통계 업데이트
            this.updateAnalysisStatistics(result, processingTime);

            this.emit('analysisCompleted', {
                result,
                processingTime,
                timestamp: new Date()
            });

            return result;

        } catch (error) {
            this.updateStatistics('error');
            this.emit('analysisError', {
                text,
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date()
            });
            throw error;
        }
    }

    /**
     * 감정 분석
     */
    private async analyzeSentiment(text: string, language: string): Promise<SentimentResult> {
        await new Promise(resolve => setTimeout(resolve, 100)); // 처리 시뮬레이션

        const words = this.tokenizeText(text, language);
        let positiveScore = 0;
        let negativeScore = 0;
        let neutralScore = 0;

        const phrases: SentimentResult['phrases'] = [];

        // 키워드 기반 감정 분석
        const positiveWords = this.sentimentDictionary.positive[language as keyof typeof this.sentimentDictionary.positive] || [];
        const negativeWords = this.sentimentDictionary.negative[language as keyof typeof this.sentimentDictionary.negative] || [];

        for (const word of words) {
            if (positiveWords.some(pw => word.includes(pw))) {
                positiveScore += 1;
            } else if (negativeWords.some(nw => word.includes(nw))) {
                negativeScore += 1;
            } else {
                neutralScore += 0.1;
            }
        }

        // 정규화
        const total = positiveScore + negativeScore + neutralScore;
        if (total > 0) {
            positiveScore = positiveScore / total;
            negativeScore = negativeScore / total;
            neutralScore = neutralScore / total;
        }

        // 감정 결정
        let sentiment: SentimentType = 'neutral';
        let confidence = 0.5;

        if (positiveScore > this.config.sentimentThreshold.positive) {
            sentiment = 'positive';
            confidence = positiveScore;
        } else if (negativeScore > this.config.sentimentThreshold.negative) {
            sentiment = 'negative';
            confidence = negativeScore;
        } else if (positiveScore > 0.3 && negativeScore > 0.3) {
            sentiment = 'mixed';
            confidence = Math.min(positiveScore, negativeScore);
        }

        return {
            sentiment,
            confidence,
            scores: {
                positive: positiveScore,
                negative: negativeScore,
                neutral: neutralScore
            },
            phrases
        };
    }

    /**
     * 감정 분석
     */
    private async analyzeEmotion(text: string, language: string): Promise<EmotionResult> {
        await new Promise(resolve => setTimeout(resolve, 150)); // 처리 시뮬레이션

        const words = this.tokenizeText(text, language);
        const emotions: Record<EmotionType, number> = {
            joy: 0,
            sadness: 0,
            anger: 0,
            fear: 0,
            surprise: 0,
            disgust: 0,
            trust: 0,
            anticipation: 0
        };

        // 키워드 기반 감정 분석
        for (const emotionType of Object.keys(this.emotionDictionary) as Array<keyof typeof this.emotionDictionary>) {
            const emotionWords = this.emotionDictionary[emotionType][language as keyof typeof this.emotionDictionary[typeof emotionType]] || [];
            
            for (const word of words) {
                if (emotionWords.some(ew => word.includes(ew))) {
                    emotions[emotionType] += 1;
                }
            }
        }

        // 정규화
        const totalEmotions = Object.values(emotions).reduce((sum, val) => sum + val, 0);
        if (totalEmotions > 0) {
            for (const emotionType of Object.keys(emotions) as EmotionType[]) {
                emotions[emotionType] = emotions[emotionType] / totalEmotions;
            }
        }

        // 주요 감정 결정
        const primaryEmotion = Object.entries(emotions).reduce((a, b) => 
            emotions[a[0] as EmotionType] > emotions[b[0] as EmotionType] ? a : b
        )[0] as EmotionType;

        const confidence = emotions[primaryEmotion];
        const emotionalIntensity = Math.max(...Object.values(emotions));
        const emotionalStability = 1 - Math.sqrt(Object.values(emotions).reduce((sum, val) => sum + val * val, 0));

        return {
            primaryEmotion,
            confidence,
            emotions,
            emotionalIntensity,
            emotionalStability
        };
    }

    /**
     * 의도 분석
     */
    private async analyzeIntent(text: string, language: string): Promise<IntentResult> {
        await new Promise(resolve => setTimeout(resolve, 120)); // 처리 시뮬레이션

        const lowerText = text.toLowerCase();
        let intent: IntentType = 'information';
        let confidence = 0.5;

        // 간단한 패턴 매칭으로 의도 분석
        if (lowerText.includes('?') || lowerText.includes('어떻게') || lowerText.includes('무엇') || 
            lowerText.includes('how') || lowerText.includes('what') || lowerText.includes('why')) {
            intent = 'question';
            confidence = 0.8;
        } else if (lowerText.includes('요청') || lowerText.includes('부탁') || lowerText.includes('해주세요') ||
                   lowerText.includes('please') || lowerText.includes('request')) {
            intent = 'request';
            confidence = 0.7;
        } else if (lowerText.includes('불만') || lowerText.includes('문제') || lowerText.includes('complaint') ||
                   lowerText.includes('problem') || lowerText.includes('issue')) {
            intent = 'complaint';
            confidence = 0.75;
        } else if (lowerText.includes('감사') || lowerText.includes('고마워') || lowerText.includes('thank') ||
                   lowerText.includes('appreciate')) {
            intent = 'compliment';
            confidence = 0.8;
        } else if (lowerText.includes('도움') || lowerText.includes('지원') || lowerText.includes('help') ||
                   lowerText.includes('support')) {
            intent = 'support';
            confidence = 0.7;
        } else if (lowerText.includes('구매') || lowerText.includes('주문') || lowerText.includes('buy') ||
                   lowerText.includes('purchase') || lowerText.includes('order')) {
            intent = 'purchase';
            confidence = 0.85;
        } else if (lowerText.includes('취소') || lowerText.includes('환불') || lowerText.includes('cancel') ||
                   lowerText.includes('refund')) {
            intent = 'cancel';
            confidence = 0.8;
        }

        return {
            intent,
            confidence,
            entities: [],
            actions: [intent]
        };
    }

    /**
     * 주제 분석
     */
    private async analyzeTopics(text: string, language: string): Promise<TopicResult> {
        await new Promise(resolve => setTimeout(resolve, 200)); // 처리 시뮬레이션

        const words = this.tokenizeText(text, language);
        const topicKeywords = {
            technology: ['기술', '컴퓨터', '소프트웨어', '앱', 'technology', 'computer', 'software', 'app'],
            business: ['비즈니스', '회사', '사업', '경영', 'business', 'company', 'management'],
            health: ['건강', '의료', '병원', '치료', 'health', 'medical', 'hospital', 'treatment'],
            education: ['교육', '학습', '학교', '공부', 'education', 'learning', 'school', 'study'],
            entertainment: ['엔터테인먼트', '게임', '영화', '음악', 'entertainment', 'game', 'movie', 'music']
        };

        const topicScores: Record<string, number> = {};
        
        for (const [topic, keywords] of Object.entries(topicKeywords)) {
            let score = 0;
            for (const word of words) {
                if (keywords.some(keyword => word.includes(keyword))) {
                    score += 1;
                }
            }
            topicScores[topic] = score / words.length;
        }

        const topics = Object.entries(topicScores)
            .filter(([_, score]) => score > 0)
            .sort(([_, scoreA], [__, scoreB]) => scoreB - scoreA)
            .map(([topic, score]) => ({
                topic,
                confidence: score,
                keywords: topicKeywords[topic as keyof typeof topicKeywords].filter(keyword => 
                    words.some(word => word.includes(keyword))
                ),
                category: topic
            }));

        const mainTopic = topics.length > 0 ? topics[0].topic : 'general';
        const topicDistribution = Object.fromEntries(
            Object.entries(topicScores).filter(([_, score]) => score > 0)
        );

        return {
            topics,
            mainTopic,
            topicDistribution
        };
    }

    /**
     * 키워드 분석
     */
    private async analyzeKeywords(text: string, language: string): Promise<KeywordResult> {
        await new Promise(resolve => setTimeout(resolve, 100)); // 처리 시뮬레이션

        const words = this.tokenizeText(text, language);
        const wordFreq: Record<string, number> = {};
        
        // 불용어 제거 및 빈도 계산
        const stopWords = this.getStopWords(language);
        for (const word of words) {
            if (word.length > 2 && !stopWords.includes(word)) {
                wordFreq[word] = (wordFreq[word] || 0) + 1;
            }
        }

        // 키워드 추출
        const keywords = Object.entries(wordFreq)
            .sort(([_, freqA], [__, freqB]) => freqB - freqA)
            .slice(0, 20)
            .map(([keyword, frequency]) => ({
                keyword,
                frequency,
                importance: frequency / words.length,
                type: this.getWordType(keyword) as 'noun' | 'verb' | 'adjective' | 'adverb' | 'other',
                sentiment: this.getWordSentiment(keyword, language)
            }));

        // 키 구문 추출 (간단한 구현)
        const keyPhrases = this.extractKeyPhrases(text, language)
            .map(phrase => ({
                phrase,
                frequency: 1,
                importance: phrase.split(' ').length / 10, // 길이 기반 중요도
                sentiment: this.getPhraseSentiment(phrase, language)
            }));

        return {
            keywords,
            keyPhrases
        };
    }

    /**
     * 개체명 인식
     */
    private async analyzeEntities(text: string, language: string): Promise<EntityResult> {
        await new Promise(resolve => setTimeout(resolve, 150)); // 처리 시뮬레이션

        const entities: EntityResult['entities'] = [];
        const namedEntities: Record<string, string[]> = {};

        // 간단한 정규식 기반 개체명 인식
        const patterns = {
            email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
            phone: /(\d{2,3}-\d{3,4}-\d{4}|\d{10,11})/g,
            url: /https?:\/\/[^\s]+/g,
            number: /\b\d+\b/g,
            date: /\d{4}-\d{2}-\d{2}|\d{4}년\s*\d{1,2}월\s*\d{1,2}일/g
        };

        for (const [type, pattern] of Object.entries(patterns)) {
            let match;
            while ((match = pattern.exec(text)) !== null) {
                entities.push({
                    text: match[0],
                    type: type as EntityResult['entities'][0]['type'],
                    confidence: 0.9,
                    startIndex: match.index,
                    endIndex: match.index + match[0].length
                });

                if (!namedEntities[type]) {
                    namedEntities[type] = [];
                }
                namedEntities[type].push(match[0]);
            }
        }

        return {
            entities,
            namedEntities
        };
    }

    /**
     * 배치 분석
     */
    async analyzeBatch(texts: string[], options?: {
        language?: string;
        features?: string[];
        useCache?: boolean;
        maxConcurrency?: number;
    }): Promise<ComprehensiveAnalysisResult[]> {
        const maxConcurrency = options?.maxConcurrency || 5;
        const results: ComprehensiveAnalysisResult[] = [];
        
        // 배치를 동시성 제한에 따라 처리
        for (let i = 0; i < texts.length; i += maxConcurrency) {
            const batch = texts.slice(i, i + maxConcurrency);
            const batchPromises = batch.map(text => this.analyzeText(text, options));
            const batchResults = await Promise.allSettled(batchPromises);
            
            for (const result of batchResults) {
                if (result.status === 'fulfilled') {
                    results.push(result.value);
                } else {
                    // 실패한 분석에 대한 기본값
                    results.push({
                        text: '',
                        language: 'unknown',
                        timestamp: new Date(),
                        metadata: {
                            processingTime: 0,
                            confidence: 0,
                            modelVersion: '1.0.0',
                            features: []
                        }
                    });
                }
            }
        }

        this.emit('batchAnalysisCompleted', {
            totalTexts: texts.length,
            successfulAnalyses: results.filter(r => r.metadata.confidence > 0).length,
            timestamp: new Date()
        });

        return results;
    }

    /**
     * 텍스트 토큰화
     */
    private tokenizeText(text: string, language: string): string[] {
        // 간단한 토큰화 (실제로는 언어별 고급 토크나이저 사용)
        return text.toLowerCase()
            .replace(/[^\w\s가-힣]/g, ' ')
            .split(/\s+/)
            .filter(word => word.length > 0);
    }

    /**
     * 언어 감지
     */
    private detectLanguage(text: string): string {
        // 간단한 언어 감지 (실제로는 고급 언어 감지 모델 사용)
        const koreanPattern = /[가-힣]/;
        const englishPattern = /[a-zA-Z]/;
        const japanesePattern = /[ひらがなカタカナ]/;
        const chinesePattern = /[一-龯]/;

        if (koreanPattern.test(text)) return 'ko';
        if (japanesePattern.test(text)) return 'ja';
        if (chinesePattern.test(text)) return 'zh';
        if (englishPattern.test(text)) return 'en';
        
        return 'en'; // 기본값
    }

    /**
     * 불용어 조회
     */
    private getStopWords(language: string): string[] {
        const stopWords = {
            ko: ['이', '그', '저', '것', '들', '는', '은', '이', '가', '을', '를', '에', '의', '로', '으로', '에서', '와', '과', '하다', '있다', '되다'],
            en: ['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had'],
            ja: ['の', 'に', 'は', 'を', 'た', 'が', 'で', 'て', 'と', 'し', 'れ', 'さ', 'ある', 'いる', 'する', 'です', 'ます'],
            zh: ['的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一', '个', '上', '也', '很', '到', '说', '要', '去']
        };

        return stopWords[language as keyof typeof stopWords] || stopWords.en;
    }

    /**
     * 단어 타입 결정
     */
    private getWordType(word: string): string {
        // 간단한 품사 태깅 (실제로는 고급 POS 태거 사용)
        if (word.endsWith('다') || word.endsWith('ing') || word.endsWith('ed')) {
            return 'verb';
        }
        if (word.endsWith('적') || word.endsWith('ly') || word.endsWith('ful')) {
            return 'adjective';
        }
        return 'noun';
    }

    /**
     * 단어 감정 분석
     */
    private getWordSentiment(word: string, language: string): SentimentType | undefined {
        const positiveWords = this.sentimentDictionary.positive[language as keyof typeof this.sentimentDictionary.positive] || [];
        const negativeWords = this.sentimentDictionary.negative[language as keyof typeof this.sentimentDictionary.negative] || [];

        if (positiveWords.some(pw => word.includes(pw))) return 'positive';
        if (negativeWords.some(nw => word.includes(nw))) return 'negative';
        return undefined;
    }

    /**
     * 키 구문 추출
     */
    private extractKeyPhrases(text: string, language: string): string[] {
        // 간단한 구문 추출 (실제로는 고급 NLP 라이브러리 사용)
        const sentences = text.split(/[.!?]+/);
        const phrases: string[] = [];

        for (const sentence of sentences) {
            const words = sentence.trim().split(' ');
            if (words.length >= 2 && words.length <= 5) {
                phrases.push(sentence.trim());
            }
        }

        return phrases.slice(0, 10); // 상위 10개
    }

    /**
     * 구문 감정 분석
     */
    private getPhraseSentiment(phrase: string, language: string): SentimentType | undefined {
        const words = this.tokenizeText(phrase, language);
        let positiveCount = 0;
        let negativeCount = 0;

        const positiveWords = this.sentimentDictionary.positive[language as keyof typeof this.sentimentDictionary.positive] || [];
        const negativeWords = this.sentimentDictionary.negative[language as keyof typeof this.sentimentDictionary.negative] || [];

        for (const word of words) {
            if (positiveWords.some(pw => word.includes(pw))) positiveCount++;
            if (negativeWords.some(nw => word.includes(nw))) negativeCount++;
        }

        if (positiveCount > negativeCount) return 'positive';
        if (negativeCount > positiveCount) return 'negative';
        return 'neutral';
    }

    /**
     * 활성화된 기능 조회
     */
    private getEnabledFeatures(): string[] {
        const features: string[] = [];
        if (this.config.enableSentiment) features.push('sentiment');
        if (this.config.enableEmotion) features.push('emotion');
        if (this.config.enableIntent) features.push('intent');
        if (this.config.enableTopics) features.push('topics');
        if (this.config.enableKeywords) features.push('keywords');
        if (this.config.enableEntities) features.push('entities');
        return features;
    }

    /**
     * 캐시 키 생성
     */
    private generateCacheKey(text: string, options?: any): string {
        const optionsStr = options ? JSON.stringify(options) : '';
        return `${text.length}-${text.substring(0, 50)}-${optionsStr}`;
    }

    /**
     * 전체 신뢰도 계산
     */
    private calculateOverallConfidence(result: ComprehensiveAnalysisResult): number {
        const confidences: number[] = [];
        
        if (result.sentiment) confidences.push(result.sentiment.confidence);
        if (result.emotion) confidences.push(result.emotion.confidence);
        if (result.intent) confidences.push(result.intent.confidence);
        if (result.topics && result.topics.topics.length > 0) confidences.push(result.topics.topics[0].confidence);

        return confidences.length > 0 
            ? confidences.reduce((sum, conf) => sum + conf, 0) / confidences.length 
            : 0.5;
    }

    /**
     * 분석 통계 업데이트
     */
    private updateAnalysisStatistics(result: ComprehensiveAnalysisResult, processingTime: number): void {
        this.statistics.totalAnalyses++;
        
        // 평균 처리 시간 업데이트
        this.statistics.averageProcessingTime = (
            (this.statistics.averageProcessingTime * (this.statistics.totalAnalyses - 1) + processingTime) /
            this.statistics.totalAnalyses
        );

        // 감정 분포 업데이트
        if (result.sentiment) {
            this.statistics.sentimentDistribution[result.sentiment.sentiment]++;
        }

        // 감정 분포 업데이트
        if (result.emotion) {
            this.statistics.emotionDistribution[result.emotion.primaryEmotion]++;
        }

        // 의도 분포 업데이트
        if (result.intent) {
            this.statistics.intentDistribution[result.intent.intent]++;
        }

        // 언어 분포 업데이트
        this.statistics.languageDistribution[result.language] = 
            (this.statistics.languageDistribution[result.language] || 0) + 1;
    }

    /**
     * 통계 업데이트 (간단한 카운터)
     */
    private updateStatistics(type: 'cache_hit' | 'error'): void {
        switch (type) {
            case 'cache_hit':
                // 캐시 히트율 계산은 별도 로직 필요
                break;
            case 'error':
                this.statistics.errorRate = (this.statistics.errorRate * this.statistics.totalAnalyses + 1) / 
                    (this.statistics.totalAnalyses + 1);
                break;
        }
    }

    /**
     * 통계 조회
     */
    getStatistics(): AnalysisStatistics {
        return { ...this.statistics };
    }

    /**
     * 설정 업데이트
     */
    updateConfig(newConfig: Partial<TextAnalysisConfig>): void {
        this.config = { ...this.config, ...newConfig };
        
        this.emit('configUpdated', {
            config: this.config,
            timestamp: new Date()
        });
    }

    /**
     * 캐시 정리
     */
    clearCache(): void {
        this.cache.clear();
        this.emit('cacheCleared', { timestamp: new Date() });
    }

    /**
     * 리소스 정리
     */
    destroy(): void {
        this.removeAllListeners();
        this.cache.clear();
        this.models.clear();
        this.isInitialized = false;
    }
}