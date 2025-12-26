/**
 * LLM Orchestrator Tests
 *
 * Tests for the Multi-LLM orchestration system.
 */

import {
  LlmOrchestrator,
  getLlmOrchestrator,
  resetLlmOrchestrator,
  type BusinessContext,
  type ConnectionInventory,
  type DeterministicForecast,
  type DeterministicRecommendation,
  MockLlmClient,
  COST_LIMITS,
} from '../../../../lib/llm';

import {
  stableHash,
  makeCacheKey,
  cacheClear,
  getCacheStats,
} from '../../../../lib/llm/cache';

describe('LLM Orchestrator', () => {
  beforeEach(() => {
    resetLlmOrchestrator();
    cacheClear();
  });

  describe('Cost Control', () => {
    it('should limit calls per action', () => {
      const orchestrator = new LlmOrchestrator({ enableCaching: false });

      expect(orchestrator.getCallCount()).toBe(0);

      // The max is defined in COST_LIMITS
      expect(COST_LIMITS.maxCallsPerAction).toBe(2);
    });

    it('should reset call counter between actions', () => {
      const orchestrator = new LlmOrchestrator({ enableCaching: false });

      orchestrator.resetCallCounter();
      expect(orchestrator.getCallCount()).toBe(0);
    });
  });

  describe('Fallback Behavior', () => {
    it('should return fallback on missing API key', async () => {
      // Without API key, should use fallbacks
      const orchestrator = new LlmOrchestrator({
        enableCaching: false,
        appVersion: 'test',
      });

      const business: BusinessContext = {
        industryTags: ['home_services'],
        goals: ['lead_generation'],
      };

      const result = await orchestrator.getOnboardingStrategy({
        org: { orgId: 'test_org', tier: 'simplified' },
        business,
      });

      // Should return fallback defaults
      expect(result).toBeDefined();
      expect(result.widgets).toBeDefined();
      expect(Array.isArray(result.widgets)).toBe(true);
    });
  });

  describe('getOnboardingStrategy', () => {
    it('should return valid widget recommendations', async () => {
      const orchestrator = new LlmOrchestrator({
        enableCaching: false,
        appVersion: 'test',
      });

      const business: BusinessContext = {
        industryTags: ['ecommerce'],
        goals: ['ecommerce_sales', 'higher_roas'],
      };

      const result = await orchestrator.getOnboardingStrategy({
        org: { orgId: 'test_org', tier: 'pro' },
        business,
      });

      expect(result.layoutTemplateId).toBeDefined();
      expect(result.uiTone).toBeDefined();
      expect(['plain', 'balanced', 'analyst']).toContain(result.uiTone);
    });
  });

  describe('getDataPriorityPlan', () => {
    it('should return data source priorities', async () => {
      const orchestrator = new LlmOrchestrator({
        enableCaching: false,
        appVersion: 'test',
      });

      const connections: ConnectionInventory = {
        connectedSources: [
          { source: 'google_ads', connected: true, status: 'connected' },
          { source: 'meta_ads', connected: false, status: 'not_connected' },
        ],
      };

      const result = await orchestrator.getDataPriorityPlan({
        org: { orgId: 'test_org', tier: 'simplified' },
        business: { goals: ['lead_generation'] },
        connections,
      });

      expect(result.priorities).toBeDefined();
      expect(Array.isArray(result.priorities)).toBe(true);
      expect(result.notesForUser).toBeDefined();
    });
  });

  describe('getForecastNarrative', () => {
    it('should generate narrative for forecasts', async () => {
      const orchestrator = new LlmOrchestrator({
        enableCaching: false,
        appVersion: 'test',
      });

      const forecasts: DeterministicForecast[] = [
        {
          platform: 'Google Ads',
          horizonDays: 30,
          kpis: { spend: 5000, conversions: 50, cpa: 100 },
          confidence: 0.8,
        },
      ];

      const recommendations: DeterministicRecommendation[] = [
        {
          platform: 'Google Ads',
          rank: 1,
          score: 0.85,
          confidence: 0.8,
          basis: 'user_data',
        },
      ];

      const result = await orchestrator.getForecastNarrative({
        org: { orgId: 'test_org', tier: 'simplified' },
        business: { goals: ['lead_generation'] },
        forecasts,
        recommendations,
      });

      expect(result.intro).toBeDefined();
      expect(result.closing).toBeDefined();
    });
  });
});

describe('Cache Helper', () => {
  beforeEach(() => {
    cacheClear();
  });

  describe('stableHash', () => {
    it('should produce consistent hashes for same input', () => {
      const obj1 = { a: 1, b: 2, c: 3 };
      const obj2 = { c: 3, b: 2, a: 1 }; // Same values, different order

      expect(stableHash(obj1)).toBe(stableHash(obj2));
    });

    it('should produce different hashes for different inputs', () => {
      const obj1 = { a: 1, b: 2 };
      const obj2 = { a: 1, b: 3 };

      expect(stableHash(obj1)).not.toBe(stableHash(obj2));
    });

    it('should handle nested objects', () => {
      const obj1 = { outer: { inner: { value: 42 } } };
      const obj2 = { outer: { inner: { value: 42 } } };

      expect(stableHash(obj1)).toBe(stableHash(obj2));
    });

    it('should handle arrays', () => {
      const arr1 = [1, 2, 3];
      const arr2 = [1, 2, 3];

      expect(stableHash(arr1)).toBe(stableHash(arr2));
    });
  });

  describe('makeCacheKey', () => {
    it('should create consistent cache keys', () => {
      const key1 = makeCacheKey({
        org: { orgId: 'org_123', tier: 'simplified', appVersion: '1.0' },
        callType: 'onboarding.strategy',
        promptVersion: 'v1',
        payload: { test: true },
      });

      const key2 = makeCacheKey({
        org: { orgId: 'org_123', tier: 'simplified', appVersion: '1.0' },
        callType: 'onboarding.strategy',
        promptVersion: 'v1',
        payload: { test: true },
      });

      expect(key1).toBe(key2);
    });

    it('should include org context in key', () => {
      const key = makeCacheKey({
        org: { orgId: 'org_123', tier: 'pro', appVersion: '1.0' },
        callType: 'forecast.narrative',
        promptVersion: 'v1',
        payload: {},
      });

      expect(key).toContain('org_123');
      expect(key).toContain('pro');
      expect(key).toContain('forecast');
    });
  });

  describe('getCacheStats', () => {
    it('should track cache stats', () => {
      const stats = getCacheStats();

      expect(stats.hits).toBeDefined();
      expect(stats.misses).toBeDefined();
      expect(stats.size).toBeDefined();
    });
  });
});

describe('Mock LLM Client', () => {
  it('should return mock responses', async () => {
    const mockClient = new MockLlmClient();

    mockClient.setMockResponse('onboarding.strategy', {
      layoutTemplateId: 'mock_layout',
      widgets: [],
      uiTone: 'plain',
      initialKpis: [],
      recommendedDataSources: [],
    });

    const result = await mockClient.generateJson({
      callType: 'onboarding.strategy',
      promptVersion: 'v1',
      systemPrompt: 'test',
      userPrompt: 'test',
    });

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      layoutTemplateId: 'mock_layout',
      widgets: [],
      uiTone: 'plain',
      initialKpis: [],
      recommendedDataSources: [],
    });
  });

  it('should return error for unmocked calls', async () => {
    const mockClient = new MockLlmClient();

    const result = await mockClient.generateJson({
      callType: 'forecast.narrative',
      promptVersion: 'v1',
      systemPrompt: 'test',
      userPrompt: 'test',
    });

    expect(result.success).toBe(false);
    expect(result.error).toContain('No mock response');
  });
});
