import { SimplifyReportContent, MetricsData, RecommendationContext } from '@/lib/server/simplify-content';

// Mock OpenAI
jest.mock('openai', () => {
  return jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: jest.fn(),
      },
    },
  }));
});

describe('SimplifyReportContent', () => {
  let service: SimplifyReportContent;

  beforeEach(() => {
    service = new SimplifyReportContent();
    jest.clearAllMocks();
  });

  describe('generateRecommendationsWithExplainability', () => {
    describe('fallback recommendations', () => {
      it('generates high CPA recommendation when CPA exceeds threshold', async () => {
        const metrics: MetricsData = {
          spend: 1000,
          conversions: 10,
          cpa: 100, // High CPA
          clicks: 500,
          impressions: 10000,
        };

        // Force fallback by making OpenAI return empty
        const openaiMock = require('openai');
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: null } }],
              }),
            },
          },
        }));

        const recommendations = await service.generateRecommendationsWithExplainability(metrics);

        expect(recommendations.length).toBeGreaterThan(0);
        const cpaRec = recommendations.find(r => r.title.toLowerCase().includes('cost per acquisition'));
        expect(cpaRec).toBeDefined();
        expect(cpaRec?.category).toBe('budget');
        expect(cpaRec?.priority).toBe(1);
        expect(cpaRec?.explainability).toBeDefined();
        expect(cpaRec?.explainability?.dataSignal).toContain('$100.00');
        expect(cpaRec?.explainability?.confidence).toBeGreaterThan(0);
      });

      it('generates low CTR recommendation when CTR is below 1%', async () => {
        const metrics: MetricsData = {
          spend: 500,
          clicks: 50,
          impressions: 10000,
          ctr: 0.5, // Low CTR
        };

        const openaiMock = require('openai');
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: null } }],
              }),
            },
          },
        }));

        const recommendations = await service.generateRecommendationsWithExplainability(metrics);

        const ctrRec = recommendations.find(r => r.title.toLowerCase().includes('click-through rate'));
        expect(ctrRec).toBeDefined();
        expect(ctrRec?.category).toBe('creative');
        expect(ctrRec?.explainability?.dataSignal).toContain('0.50%');
      });

      it('generates scaling recommendation when ROAS is high', async () => {
        const metrics: MetricsData = {
          spend: 1000,
          revenue: 5000,
          roas: 5, // High ROAS
        };

        const openaiMock = require('openai');
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: null } }],
              }),
            },
          },
        }));

        const recommendations = await service.generateRecommendationsWithExplainability(metrics);

        const roasRec = recommendations.find(r => r.title.toLowerCase().includes('scale'));
        expect(roasRec).toBeDefined();
        expect(roasRec?.category).toBe('budget');
        expect(roasRec?.explainability?.confidence).toBeGreaterThanOrEqual(85);
      });

      it('generates default monitoring recommendation when no issues detected', async () => {
        const metrics: MetricsData = {
          spend: 500,
          clicks: 100,
          impressions: 5000,
          ctr: 2, // Good CTR
          cpa: 25, // Reasonable CPA
          roas: 2, // OK ROAS
        };

        const openaiMock = require('openai');
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: null } }],
              }),
            },
          },
        }));

        const recommendations = await service.generateRecommendationsWithExplainability(metrics);

        expect(recommendations.length).toBe(1);
        expect(recommendations[0].title.toLowerCase()).toContain('monitor');
        expect(recommendations[0].category).toBe('general');
      });
    });

    describe('AI-generated recommendations', () => {
      it('parses valid AI response with explainability', async () => {
        const mockResponse = JSON.stringify([
          {
            id: 1,
            title: 'Increase Meta budget by 15%',
            reason: 'Your Meta campaigns are outperforming Google Ads',
            estimatedImpact: 'High',
            priority: 1,
            category: 'budget',
            explainability: {
              dataSignal: 'Meta ROAS is 4.2x vs Google Ads at 2.1x',
              methodology: 'Compared ROAS across platforms over 14 days',
              confidence: 88,
              supportingMetrics: [
                { name: 'Meta ROAS', value: '4.2x', trend: 'up' },
                { name: 'Google ROAS', value: '2.1x', trend: 'stable' },
              ],
            },
          },
        ]);

        const openaiMock = require('openai');
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: mockResponse } }],
              }),
            },
          },
        }));

        // Create new instance to pick up the mock
        const testService = new SimplifyReportContent();
        const recommendations = await testService.generateRecommendationsWithExplainability({
          spend: 1000,
          roas: 3.5,
        });

        expect(recommendations.length).toBe(1);
        expect(recommendations[0].title).toBe('Increase Meta budget by 15%');
        expect(recommendations[0].explainability?.confidence).toBe(88);
        expect(recommendations[0].explainability?.supportingMetrics).toHaveLength(2);
      });

      it('handles markdown code blocks in AI response', async () => {
        const mockResponse = '```json\n[{"id": 1, "title": "Test recommendation", "reason": "Test reason", "estimatedImpact": "Medium", "priority": 1, "category": "general"}]\n```';

        const openaiMock = require('openai');
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: mockResponse } }],
              }),
            },
          },
        }));

        const testService = new SimplifyReportContent();
        const recommendations = await testService.generateRecommendationsWithExplainability({
          spend: 500,
        });

        expect(recommendations.length).toBe(1);
        expect(recommendations[0].title).toBe('Test recommendation');
      });

      it('includes industry context from onboarding', async () => {
        const mockResponse = JSON.stringify([
          {
            id: 1,
            title: 'Focus on local service area ads',
            reason: 'Home services businesses benefit from local targeting',
            estimatedImpact: 'High',
            priority: 1,
            category: 'targeting',
          },
        ]);

        const openaiMock = require('openai');
        const createMock = jest.fn().mockResolvedValue({
          choices: [{ message: { content: mockResponse } }],
        });
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: createMock,
            },
          },
        }));

        const context: RecommendationContext = {
          industry: 'home_services',
          goal: 'leads',
          userExperienceLevel: 'beginner',
        };

        const testService = new SimplifyReportContent();
        await testService.generateRecommendationsWithExplainability({ spend: 500 }, context);

        // Verify context was passed to the prompt
        const callArgs = createMock.mock.calls[0][0];
        const userMessage = callArgs.messages.find((m: { role: string }) => m.role === 'user');
        expect(userMessage.content).toContain('home_services');
        expect(userMessage.content).toContain('leads');
      });
    });

    describe('validation helpers', () => {
      it('validates category values', async () => {
        const mockResponse = JSON.stringify([
          { id: 1, title: 'Test', reason: 'Test', estimatedImpact: 'Medium', priority: 1, category: 'invalid_category' },
          { id: 2, title: 'Test2', reason: 'Test2', estimatedImpact: 'High', priority: 2, category: 'budget' },
        ]);

        const openaiMock = require('openai');
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: mockResponse } }],
              }),
            },
          },
        }));

        const testService = new SimplifyReportContent();
        const recommendations = await testService.generateRecommendationsWithExplainability({ spend: 500 });

        expect(recommendations[0].category).toBe('general'); // Invalid category defaults to 'general'
        expect(recommendations[1].category).toBe('budget'); // Valid category preserved
      });

      it('validates trend values in supporting metrics', async () => {
        const mockResponse = JSON.stringify([
          {
            id: 1,
            title: 'Test',
            reason: 'Test',
            estimatedImpact: 'Medium',
            priority: 1,
            category: 'budget',
            explainability: {
              dataSignal: 'Test signal',
              methodology: 'Test method',
              confidence: 80,
              supportingMetrics: [
                { name: 'Metric1', value: '100', trend: 'invalid' },
                { name: 'Metric2', value: '200', trend: 'up' },
              ],
            },
          },
        ]);

        const openaiMock = require('openai');
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: mockResponse } }],
              }),
            },
          },
        }));

        const testService = new SimplifyReportContent();
        const recommendations = await testService.generateRecommendationsWithExplainability({ spend: 500 });

        const metrics = recommendations[0].explainability?.supportingMetrics;
        expect(metrics?.[0].trend).toBe('stable'); // Invalid trend defaults to 'stable'
        expect(metrics?.[1].trend).toBe('up'); // Valid trend preserved
      });

      it('clamps confidence to 0-100 range', async () => {
        const mockResponse = JSON.stringify([
          {
            id: 1,
            title: 'Test',
            reason: 'Test',
            estimatedImpact: 'Medium',
            priority: 1,
            category: 'budget',
            explainability: {
              dataSignal: 'Test',
              methodology: 'Test',
              confidence: 150, // Over 100
            },
          },
          {
            id: 2,
            title: 'Test2',
            reason: 'Test2',
            estimatedImpact: 'Medium',
            priority: 2,
            category: 'budget',
            explainability: {
              dataSignal: 'Test',
              methodology: 'Test',
              confidence: -20, // Below 0
            },
          },
        ]);

        const openaiMock = require('openai');
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: mockResponse } }],
              }),
            },
          },
        }));

        const testService = new SimplifyReportContent();
        const recommendations = await testService.generateRecommendationsWithExplainability({ spend: 500 });

        expect(recommendations[0].explainability?.confidence).toBe(100); // Clamped to 100
        expect(recommendations[1].explainability?.confidence).toBe(0); // Clamped to 0
      });
    });

    describe('error handling', () => {
      it('falls back to rule-based recommendations on API error', async () => {
        const openaiMock = require('openai');
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockRejectedValue(new Error('API Error')),
            },
          },
        }));

        const testService = new SimplifyReportContent();
        const recommendations = await testService.generateRecommendationsWithExplainability({
          spend: 1000,
          cpa: 75, // High CPA to trigger fallback rec
        });

        expect(recommendations.length).toBeGreaterThan(0);
        // Should get the fallback CPA recommendation
        expect(recommendations.some(r => r.title.toLowerCase().includes('cost per acquisition'))).toBe(true);
      });

      it('falls back on invalid JSON response', async () => {
        const openaiMock = require('openai');
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: 'This is not valid JSON' } }],
              }),
            },
          },
        }));

        const testService = new SimplifyReportContent();
        const recommendations = await testService.generateRecommendationsWithExplainability({
          spend: 500,
          roas: 4, // High ROAS to trigger fallback rec
        });

        expect(recommendations.length).toBeGreaterThan(0);
      });
    });
  });
});
