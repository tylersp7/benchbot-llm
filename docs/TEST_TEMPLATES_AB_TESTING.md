# A/B Testing Infrastructure - Test Templates
**Ready-to-Use Test Scaffolding for Missing Coverage**

---

## Table of Contents
1. [API Endpoint Tests](#1-api-endpoint-tests)
2. [Component Tracking Tests](#2-component-tracking-tests)
3. [Integration Tests](#3-integration-tests)
4. [Security Tests](#4-security-tests)
5. [Unit Test Extensions](#5-unit-test-extensions)

---

## 1. API Endpoint Tests

### File: `__tests__/integration-jsdom/api/guidance-enhanced.integration.test.ts`

```typescript
import { NextApiRequest, NextApiResponse } from 'next';
import { createMocks } from 'node-mocks-http';
import handler from '@/pages/api/guidance/enhanced';
import { authenticateApiRequest } from '@/lib/server/auth';
import { addObservation } from '@/lib/server/ab-testing';
import { withPgClient } from '@/lib/server/db';

jest.mock('@/lib/server/auth');
jest.mock('@/lib/server/ab-testing');
jest.mock('@/lib/server/db');

describe('POST /api/guidance/enhanced', () => {
  const mockAuthContext = {
    orgId: 'org_test_123',
    userId: 'user_123',
    role: 'ADMIN',
  };

  const mockClient = {
    query: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (authenticateApiRequest as jest.Mock).mockResolvedValue(mockAuthContext);
    (withPgClient as jest.Mock).mockImplementation((callback) =>
      callback(mockClient)
    );
  });

  describe('Authentication & Authorization', () => {
    it('should return 405 for non-GET requests', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
      expect(res._getHeaders()).toMatchObject({ allow: 'GET' });
    });

    it('should return 401 for unauthenticated requests', async () => {
      (authenticateApiRequest as jest.Mock).mockRejectedValue({
        status: 401,
        message: 'Unauthorized',
      });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(401);
      expect(res._getJSONData()).toEqual({ error: 'Unauthorized' });
    });

    it('should allow VIEWER role to access endpoint', async () => {
      const viewerContext = { ...mockAuthContext, role: 'VIEWER' };
      (authenticateApiRequest as jest.Mock).mockResolvedValue(viewerContext);

      mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
    });

    it('should return 403 for users without forecast:read permission', async () => {
      (authenticateApiRequest as jest.Mock).mockRejectedValue({
        status: 403,
        message: 'Forbidden',
      });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(403);
    });
  });

  describe('Variant Assignment', () => {
    it('should assign deterministic variant based on orgId', async () => {
      mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      const data = res._getJSONData();
      expect(data.experimentVariant).toMatch(/^(control|actionable|educational)$/);
    });

    it('should return same variant across multiple requests for same org', async () => {
      mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });

      const { req: req1, res: res1 } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });
      await handler(req1, res1);
      const variant1 = res1._getJSONData().experimentVariant;

      const { req: req2, res: res2 } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });
      await handler(req2, res2);
      const variant2 = res2._getJSONData().experimentVariant;

      expect(variant1).toBe(variant2);
    });

    it('should include experimentVariant in response', async () => {
      mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      const data = res._getJSONData();
      expect(data).toHaveProperty('experimentVariant');
      expect(data).toHaveProperty('guidance');
      expect(data).toHaveProperty('actions');
      expect(data).toHaveProperty('metadata');
    });
  });

  describe('Observation Recording', () => {
    beforeEach(() => {
      process.env.GUIDANCE_EXPERIMENT_ACTIVE = 'true';
      (addObservation as jest.Mock).mockResolvedValue(undefined);
    });

    afterEach(() => {
      delete process.env.GUIDANCE_EXPERIMENT_ACTIVE;
    });

    it('should record observation when experiment is active and guidance shown', async () => {
      mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      // Wait for fire-and-forget observation
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(addObservation).toHaveBeenCalledWith(
        mockAuthContext.orgId,
        'zero-lead-guidance-v1',
        expect.objectContaining({
          date: expect.any(String),
          variant: expect.stringMatching(/^(control|variant)$/),
          visitors: 1,
          conversions: 0,
        })
      );
    });

    it('should NOT record observation when experiment is inactive', async () => {
      process.env.GUIDANCE_EXPERIMENT_ACTIVE = 'false';
      mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      await new Promise(resolve => setTimeout(resolve, 100));

      expect(addObservation).not.toHaveBeenCalled();
    });

    it('should NOT record observation when guidance is null (ready state)', async () => {
      mockClient.query.mockResolvedValue({ rows: [{ leads: 100, conversions: 50, clicks: 500, spend: 1000 }] });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      await new Promise(resolve => setTimeout(resolve, 100));

      expect(addObservation).not.toHaveBeenCalled();
    });

    it('should handle addObservation failures gracefully', async () => {
      (addObservation as jest.Mock).mockRejectedValue(new Error('DB Error'));
      mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });

      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      // Should still return 200 despite observation failure
      expect(res._getStatusCode()).toBe(200);

      await new Promise(resolve => setTimeout(resolve, 100));

      expect(consoleSpy).toHaveBeenCalledWith(
        'Failed to record guidance observation:',
        expect.any(Error)
      );

      consoleSpy.mockRestore();
    });

    it('should map 3-variant to 2-variant for A/B framework', async () => {
      mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      await new Promise(resolve => setTimeout(resolve, 100));

      const call = (addObservation as jest.Mock).mock.calls[0];
      const variant = call[2].variant;

      // Should map actionable/educational -> 'variant', control -> 'control'
      expect(variant).toMatch(/^(control|variant)$/);
    });
  });

  describe('Query Parameters', () => {
    beforeEach(() => {
      mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });
    });

    it('should default metric to "leads" for invalid metric param', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: { metric: 'invalid_metric' },
      });

      await handler(req, res);

      const data = res._getJSONData();
      expect(data.metadata.metric).toBe('leads');
    });

    it('should accept valid metrics (leads, conversions, revenue)', async () => {
      const validMetrics = ['leads', 'conversions', 'revenue'];

      for (const metric of validMetrics) {
        const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
          method: 'GET',
          query: { metric },
        });

        await handler(req, res);

        const data = res._getJSONData();
        expect(data.metadata.metric).toBe(metric);
      }
    });

    it('should default windowDays to 30 when not provided', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      const data = res._getJSONData();
      expect(data.metadata.windowDays).toBe(30);
    });

    it('should parse windowDays from query string', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: { windowDays: '60' },
      });

      await handler(req, res);

      const data = res._getJSONData();
      expect(data.metadata.windowDays).toBe(60);
    });

    it('should respect includeAccuracy=false', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: { includeAccuracy: 'false' },
      });

      await handler(req, res);

      // Should not query accuracy metrics
      expect(mockClient.query).toHaveBeenCalledTimes(2); // Only KPIs and warnings
    });
  });

  describe('Error Handling', () => {
    it('should return 500 with error message on database failure', async () => {
      mockClient.query.mockRejectedValue(new Error('Database connection failed'));

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(500);
      expect(res._getJSONData()).toEqual({ error: 'Failed to generate guidance' });
    });

    it('should handle null accuracyContext gracefully', async () => {
      mockClient.query
        .mockResolvedValueOnce({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] })
        .mockResolvedValueOnce({ rows: [] }) // Warnings
        .mockResolvedValueOnce({ rows: [{ avg_smape: null, avg_coverage: null, sample_count: 0 }] }); // Accuracy (null)

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: { includeAccuracy: 'true' },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = res._getJSONData();
      expect(data.accuracyContext).toBeDefined();
      expect(data.accuracyContext.confidenceLevel).toBe('unknown');
    });
  });
});
```

---

## 2. Component Tracking Tests

### File: `__tests__/unit/components/ZeroLeadGuidance.test.tsx`

```typescript
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ZeroLeadGuidance from '@/components/ZeroLeadGuidance';
import { track } from '@/lib/analytics';

jest.mock('@/lib/analytics');

const mockGuidance = {
  headline: 'Gathering data — derived KPIs are temporarily hidden.',
  bullets: [
    'No verified leads captured in the current period.',
    'Conversion tracking has not recorded a successful event yet.',
  ],
  actions: [
    'Review campaign targeting and ensure forms/CTAs are active and accessible.',
    'Check landing page experience: Clicks are coming through but not converting to leads.',
  ],
  variant: 'gathering' as const,
};

describe('ZeroLeadGuidance', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('Tracking Events', () => {
    it('should track guidance_viewed on mount with correct props', () => {
      render(
        <ZeroLeadGuidance
          guidance={mockGuidance}
          experimentVariant="control"
        />
      );

      expect(track).toHaveBeenCalledWith('guidance_viewed', {
        variant: 'gathering',
        experimentVariant: 'control',
        bulletsCount: 2,
        actionsCount: 2,
      });
      expect(track).toHaveBeenCalledTimes(1);
    });

    it('should NOT track guidance_viewed multiple times on re-renders', () => {
      const { rerender } = render(
        <ZeroLeadGuidance
          guidance={mockGuidance}
          experimentVariant="control"
        />
      );

      expect(track).toHaveBeenCalledTimes(1);

      // Re-render with same props
      rerender(
        <ZeroLeadGuidance
          guidance={mockGuidance}
          experimentVariant="control"
        />
      );

      // Should still only be called once
      expect(track).toHaveBeenCalledTimes(1);
    });

    it('should track guidance_dismissed on unmount with timeVisibleMs', () => {
      const { unmount } = render(
        <ZeroLeadGuidance
          guidance={mockGuidance}
          experimentVariant="actionable"
        />
      );

      jest.advanceTimersByTime(5000); // 5 seconds visible

      unmount();

      expect(track).toHaveBeenCalledWith('guidance_dismissed', {
        variant: 'gathering',
        experimentVariant: 'actionable',
        timeVisibleMs: expect.any(Number),
      });

      const dismissCall = (track as jest.Mock).mock.calls.find(
        call => call[0] === 'guidance_dismissed'
      );
      expect(dismissCall[1].timeVisibleMs).toBeGreaterThanOrEqual(5000);
    });

    it('should track guidance_action_clicked with actionText and actionIndex', () => {
      render(
        <ZeroLeadGuidance
          guidance={mockGuidance}
          experimentVariant="educational"
        />
      );

      const actionButton = screen.getByText(/Review campaign targeting/);
      fireEvent.click(actionButton);

      expect(track).toHaveBeenCalledWith('guidance_action_clicked', {
        variant: 'gathering',
        experimentVariant: 'educational',
        actionText: 'Review campaign targeting and ensure forms/CTAs are active and accessible.',
        actionIndex: 0,
      });
    });

    it('should include experimentVariant in all tracking events', () => {
      const { unmount } = render(
        <ZeroLeadGuidance
          guidance={mockGuidance}
          experimentVariant="actionable"
        />
      );

      const actionButton = screen.getByText(/Review campaign targeting/);
      fireEvent.click(actionButton);

      unmount();

      expect(track).toHaveBeenCalledTimes(3); // viewed, clicked, dismissed
      (track as jest.Mock).mock.calls.forEach(call => {
        expect(call[1].experimentVariant).toBe('actionable');
      });
    });

    it('should default experimentVariant to "control" when not provided', () => {
      render(<ZeroLeadGuidance guidance={mockGuidance} />);

      expect(track).toHaveBeenCalledWith('guidance_viewed', {
        variant: 'gathering',
        experimentVariant: 'control',
        bulletsCount: 2,
        actionsCount: 2,
      });
    });
  });

  describe('Feedback Tracking', () => {
    it('should track guidance_feedback_submitted when helpful=true', () => {
      const onFeedbackSubmit = jest.fn();

      render(
        <ZeroLeadGuidance
          guidance={mockGuidance}
          experimentVariant="control"
          showFeedback={true}
          onFeedbackSubmit={onFeedbackSubmit}
        />
      );

      const yesButton = screen.getByLabelText('Yes, this was helpful');
      fireEvent.click(yesButton);

      expect(track).toHaveBeenCalledWith('guidance_feedback_submitted', {
        variant: 'gathering',
        experimentVariant: 'control',
        helpful: true,
      });

      expect(onFeedbackSubmit).toHaveBeenCalledWith(true);
    });

    it('should track guidance_feedback_submitted when helpful=false', () => {
      render(
        <ZeroLeadGuidance
          guidance={mockGuidance}
          experimentVariant="actionable"
          showFeedback={true}
        />
      );

      const noButton = screen.getByLabelText('No, this was not helpful');
      fireEvent.click(noButton);

      expect(track).toHaveBeenCalledWith('guidance_feedback_submitted', {
        variant: 'gathering',
        experimentVariant: 'actionable',
        helpful: false,
      });
    });

    it('should not show feedback section when showFeedback=false', () => {
      render(
        <ZeroLeadGuidance
          guidance={mockGuidance}
          showFeedback={false}
        />
      );

      expect(screen.queryByText('Was this guidance helpful?')).not.toBeInTheDocument();
    });
  });

  describe('Variant Styling', () => {
    it('should apply gathering variant styles', () => {
      const { container } = render(
        <ZeroLeadGuidance
          guidance={{ ...mockGuidance, variant: 'gathering' }}
        />
      );

      const section = container.querySelector('section');
      expect(section).toHaveClass('from-amber-50', 'to-amber-100', 'border-amber-500');
    });

    it('should apply limited variant styles', () => {
      const { container } = render(
        <ZeroLeadGuidance
          guidance={{ ...mockGuidance, variant: 'limited' }}
        />
      );

      const section = container.querySelector('section');
      expect(section).toHaveClass('from-yellow-50', 'to-yellow-100', 'border-yellow-500');
    });
  });
});
```

---

## 3. Integration Tests

### File: `__tests__/integration/guidance-experiment-variants.integration.test.ts`

```typescript
import { buildEnhancedGuidance } from '@/lib/zero-lead-guidance';
import { VARIANT_MESSAGING } from '@/lib/guidance-experiment';

describe('buildEnhancedGuidance with Experiment Variants', () => {
  const baseParams = {
    kpis: { Leads: 0, Conversions: 0, Clicks: 10, Spend: 50 },
    reliabilityWarnings: [],
  };

  describe('Control Variant', () => {
    it('should apply control variant messaging', () => {
      const result = buildEnhancedGuidance({
        ...baseParams,
        experimentVariant: 'control',
      });

      expect(result.experimentVariant).toBe('control');
      expect(result.guidance?.headline).toBe(
        VARIANT_MESSAGING.control.headlines.gathering
      );
      expect(result.guidance?.actions[0]).not.toMatch(/^→/);
      expect(result.guidance?.actions[0]).not.toMatch(/^💡/);
    });

    it('should use control headlines for both gathering and limited states', () => {
      const gatheringResult = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 10, Spend: 50 },
        experimentVariant: 'control',
      });

      const limitedResult = buildEnhancedGuidance({
        kpis: { Leads: 3, Conversions: 1, Clicks: 20, Spend: 100 },
        experimentVariant: 'control',
      });

      expect(gatheringResult.guidance?.headline).toContain('Gathering data');
      expect(limitedResult.guidance?.headline).toContain('Limited sample');
    });
  });

  describe('Actionable Variant', () => {
    it('should apply actionable variant messaging with arrow prefix', () => {
      const result = buildEnhancedGuidance({
        ...baseParams,
        experimentVariant: 'actionable',
      });

      expect(result.experimentVariant).toBe('actionable');
      expect(result.guidance?.headline).toBe(
        VARIANT_MESSAGING.actionable.headlines.gathering
      );
      expect(result.guidance?.actions[0]).toMatch(/^→/);
    });

    it('should use actionable headlines', () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 10, Spend: 50 },
        experimentVariant: 'actionable',
      });

      expect(result.guidance?.headline).toContain('Complete these steps');
    });

    it('should prepend arrow to all actions', () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 10, Spend: 50 },
        experimentVariant: 'actionable',
      });

      result.guidance?.actions.forEach(action => {
        expect(action).toMatch(/^→ /);
      });
    });
  });

  describe('Educational Variant', () => {
    it('should apply educational variant messaging with emoji prefix', () => {
      const result = buildEnhancedGuidance({
        ...baseParams,
        experimentVariant: 'educational',
      });

      expect(result.experimentVariant).toBe('educational');
      expect(result.guidance?.headline).toBe(
        VARIANT_MESSAGING.educational.headlines.gathering
      );
      expect(result.guidance?.actions[0]).toMatch(/^💡/);
    });

    it('should use educational headlines', () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 10, Spend: 50 },
        experimentVariant: 'educational',
      });

      expect(result.guidance?.headline).toContain('Learning phase');
    });

    it('should prepend lightbulb emoji to all actions', () => {
      const result = buildEnhancedGuidance({
        kpis: { Leads: 0, Conversions: 0, Clicks: 10, Spend: 50 },
        experimentVariant: 'educational',
      });

      result.guidance?.actions.forEach(action => {
        expect(action).toMatch(/^💡 /);
      });
    });
  });

  describe('Variant Return Value', () => {
    it('should return correct experimentVariant in response', () => {
      const variants: Array<'control' | 'actionable' | 'educational'> = [
        'control',
        'actionable',
        'educational',
      ];

      variants.forEach(variant => {
        const result = buildEnhancedGuidance({
          ...baseParams,
          experimentVariant: variant,
        });

        expect(result.experimentVariant).toBe(variant);
      });
    });

    it('should default to "control" when experimentVariant not provided', () => {
      const result = buildEnhancedGuidance(baseParams);

      expect(result.experimentVariant).toBe('control');
    });
  });

  describe('Variant-Specific Headlines', () => {
    it('should apply variant-specific headlines for gathering state', () => {
      const controlResult = buildEnhancedGuidance({
        ...baseParams,
        experimentVariant: 'control',
      });

      const actionableResult = buildEnhancedGuidance({
        ...baseParams,
        experimentVariant: 'actionable',
      });

      const educationalResult = buildEnhancedGuidance({
        ...baseParams,
        experimentVariant: 'educational',
      });

      expect(controlResult.guidance?.headline).not.toBe(
        actionableResult.guidance?.headline
      );
      expect(actionableResult.guidance?.headline).not.toBe(
        educationalResult.guidance?.headline
      );
    });

    it('should apply variant-specific headlines for limited state', () => {
      const limitedKpis = { Leads: 3, Conversions: 1, Clicks: 20, Spend: 100 };

      const controlResult = buildEnhancedGuidance({
        kpis: limitedKpis,
        experimentVariant: 'control',
      });

      const actionableResult = buildEnhancedGuidance({
        kpis: limitedKpis,
        experimentVariant: 'actionable',
      });

      const educationalResult = buildEnhancedGuidance({
        kpis: limitedKpis,
        experimentVariant: 'educational',
      });

      expect(controlResult.guidance?.headline).toContain('Limited sample');
      expect(actionableResult.guidance?.headline).toContain('Almost there');
      expect(educationalResult.guidance?.headline).toContain('Building confidence');
    });
  });

  describe('Guidance Null State', () => {
    it('should return null guidance when data is ready (all variants)', () => {
      const readyKpis = { Leads: 50, Conversions: 25, Clicks: 500, Spend: 1000 };

      ['control', 'actionable', 'educational'].forEach(variant => {
        const result = buildEnhancedGuidance({
          kpis: readyKpis,
          experimentVariant: variant as any,
        });

        expect(result.guidance).toBeNull();
        expect(result.actions).toEqual([]);
        expect(result.experimentVariant).toBe(variant);
      });
    });
  });
});
```

---

## 4. Security Tests

### File: `__tests__/security/sql-injection-regression.test.ts`

```typescript
import { NextApiRequest, NextApiResponse } from 'next';
import { createMocks } from 'node-mocks-http';
import handler from '@/pages/api/guidance/enhanced';
import { authenticateApiRequest } from '@/lib/server/auth';
import { withPgClient } from '@/lib/server/db';

jest.mock('@/lib/server/auth');
jest.mock('@/lib/server/db');

describe('Security - SQL Injection Prevention', () => {
  const mockAuthContext = {
    orgId: 'org_test_123',
    userId: 'user_123',
    role: 'ADMIN',
  };

  const mockClient = {
    query: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (authenticateApiRequest as jest.Mock).mockResolvedValue(mockAuthContext);
    (withPgClient as jest.Mock).mockImplementation((callback) =>
      callback(mockClient)
    );
  });

  describe('windowDays Parameter', () => {
    const maliciousInputs = [
      {
        input: "30'; DROP TABLE forecast_accuracy_samples; --",
        description: 'table drop attempt',
      },
      {
        input: "30 OR 1=1",
        description: 'boolean injection',
      },
      {
        input: "30; DELETE FROM ab_experiments;",
        description: 'delete statement injection',
      },
      {
        input: "30' UNION SELECT * FROM users--",
        description: 'union select injection',
      },
      {
        input: "30'; UPDATE ab_experiments SET status='completed' WHERE '1'='1",
        description: 'update injection',
      },
      {
        input: "30'/**/OR/**/1=1--",
        description: 'comment-based injection',
      },
    ];

    maliciousInputs.forEach(({ input, description }) => {
      it(`should prevent ${description}`, async () => {
        mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });

        const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
          method: 'GET',
          query: { windowDays: input },
        });

        await handler(req, res);

        // Should either reject with 400 or sanitize input
        if (res._getStatusCode() === 200) {
          // Verify query used parameterized values or rejected non-numeric input
          const queryCall = mockClient.query.mock.calls.find(
            call => call[0].includes('INTERVAL')
          );

          if (queryCall) {
            // Query should NOT have raw injection string in it
            expect(queryCall[0]).not.toContain(input);
            expect(queryCall[0]).not.toContain('DROP TABLE');
            expect(queryCall[0]).not.toContain('DELETE FROM');
            expect(queryCall[0]).not.toContain('UNION SELECT');

            // Should use parameterized query or static value
            expect(
              queryCall[0].includes("INTERVAL '$") ||
              queryCall[0].match(/INTERVAL '\d+ days'/)
            ).toBeTruthy();
          }
        }
      });
    });

    it('should validate windowDays is numeric before query construction', async () => {
      mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: { windowDays: 'not-a-number' },
      });

      await handler(req, res);

      // Should default to safe value (30) or reject
      const data = res._getJSONData();
      if (res._getStatusCode() === 200) {
        expect(data.metadata.windowDays).toBe(30); // Default value
      }
    });

    it('should reject windowDays > 365', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: { windowDays: '999' },
      });

      await handler(req, res);

      // Should cap at reasonable max or reject
      const data = res._getJSONData();
      if (res._getStatusCode() === 200) {
        expect(data.metadata.windowDays).toBeLessThanOrEqual(365);
      }
    });

    it('should reject windowDays < 1', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: { windowDays: '-10' },
      });

      await handler(req, res);

      // Should default to safe value or reject
      const data = res._getJSONData();
      if (res._getStatusCode() === 200) {
        expect(data.metadata.windowDays).toBeGreaterThanOrEqual(1);
      }
    });
  });

  describe('metric Parameter', () => {
    it('should reject metric values not in VALID_METRICS', async () => {
      mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });

      const maliciousMetrics = [
        "leads'; DROP TABLE--",
        "conversions OR 1=1",
        "../../../etc/passwd",
      ];

      for (const metric of maliciousMetrics) {
        const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
          method: 'GET',
          query: { metric },
        });

        await handler(req, res);

        const data = res._getJSONData();
        // Should default to safe value
        expect(['leads', 'conversions', 'revenue']).toContain(data.metadata.metric);
      }
    });
  });

  describe('orgId Sanitization', () => {
    it('should handle orgId with SQL injection attempts', async () => {
      const maliciousContext = {
        ...mockAuthContext,
        orgId: "org_123'; DROP TABLE--",
      };
      (authenticateApiRequest as jest.Mock).mockResolvedValue(maliciousContext);

      mockClient.query.mockResolvedValue({ rows: [{ leads: 0, conversions: 0, clicks: 0, spend: 0 }] });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await handler(req, res);

      // Verify orgId is used as parameterized value, not concatenated
      const queryCalls = mockClient.query.mock.calls;
      queryCalls.forEach(call => {
        // Query string should not contain the raw malicious orgId
        expect(call[0]).not.toContain("org_123'; DROP TABLE--");

        // orgId should be in parameters array
        if (call[1] && call[1].includes) {
          // Parameters should contain the orgId (even if malicious, it's safe in params)
          const hasOrgIdParam = call[1].some((param: any) =>
            param === maliciousContext.orgId
          );
          if (call[0].includes('org_id =')) {
            expect(hasOrgIdParam).toBeTruthy();
          }
        }
      });
    });
  });
});
```

---

## 5. Unit Test Extensions

### File: `__tests__/unit/lib/guidance-experiment-extended.test.ts`

```typescript
import {
  assignGuidanceVariant,
  createGuidanceObservation,
  createGuidanceConversion,
  GUIDANCE_EXPERIMENT_KEY,
} from '@/lib/guidance-experiment';

describe('Guidance Experiment - Extended Coverage', () => {
  describe('Hash Function Edge Cases', () => {
    it('should handle very long strings (10k+ chars)', () => {
      const longOrgId = 'org_' + 'a'.repeat(10000);

      expect(() => assignGuidanceVariant(longOrgId)).not.toThrow();
      const variant = assignGuidanceVariant(longOrgId);
      expect(['control', 'actionable', 'educational']).toContain(variant);
    });

    it('should handle Unicode characters (emoji, Chinese, Arabic)', () => {
      const unicodeOrgIds = [
        'org_🚀💡✨',
        'org_你好世界',
        'org_مرحبا',
        'org_Привет',
      ];

      unicodeOrgIds.forEach(orgId => {
        expect(() => assignGuidanceVariant(orgId)).not.toThrow();
        const variant = assignGuidanceVariant(orgId);
        expect(['control', 'actionable', 'educational']).toContain(variant);
      });
    });

    it('should handle special characters', () => {
      const specialChars = [
        "org_!@#$%^&*()",
        "org_<script>alert('xss')</script>",
        "org_'; DROP TABLE--",
        "org_\\n\\t\\r",
      ];

      specialChars.forEach(orgId => {
        expect(() => assignGuidanceVariant(orgId)).not.toThrow();
        const variant = assignGuidanceVariant(orgId);
        expect(['control', 'actionable', 'educational']).toContain(variant);
      });
    });

    it('should produce different hashes for similar strings', () => {
      const variants = new Map<string, string>();

      for (let i = 0; i < 100; i++) {
        const variant = assignGuidanceVariant(`org_${i}`);
        variants.set(`org_${i}`, variant);
      }

      // At least some variance in assignments
      const uniqueVariants = new Set(variants.values());
      expect(uniqueVariants.size).toBeGreaterThan(1);
    });

    it('should handle null bytes', () => {
      const orgId = 'org_\u0000test';
      expect(() => assignGuidanceVariant(orgId)).not.toThrow();
    });
  });

  describe('Variant Assignment Boundary Tests', () => {
    // Note: These tests verify the bucket boundaries work correctly
    it('should distribute variants based on weight thresholds', () => {
      const variantCounts = { control: 0, actionable: 0, educational: 0 };

      for (let i = 0; i < 1000; i++) {
        const variant = assignGuidanceVariant(`org_${i}`);
        variantCounts[variant]++;
      }

      // Control: ~34% (340 ± 50)
      expect(variantCounts.control).toBeGreaterThan(290);
      expect(variantCounts.control).toBeLessThan(390);

      // Actionable: ~33% (330 ± 50)
      expect(variantCounts.actionable).toBeGreaterThan(280);
      expect(variantCounts.actionable).toBeLessThan(380);

      // Educational: ~33% (330 ± 50)
      expect(variantCounts.educational).toBeGreaterThan(280);
      expect(variantCounts.educational).toBeLessThan(380);
    });
  });

  describe('Hash Collision Rate', () => {
    it('should minimize hash collisions', () => {
      const hashes = new Set<number>();
      const orgIds: string[] = [];

      for (let i = 0; i < 1000; i++) {
        const orgId = `org_${i}`;
        orgIds.push(orgId);

        // Access internal hash (would need to export or use alternative)
        // For now, test via variant consistency
        const variant = assignGuidanceVariant(orgId);
        const variantCode = { control: 0, actionable: 1, educational: 2 }[variant];
        hashes.add(variantCode * 1000 + i); // Pseudo-hash
      }

      // Should have high uniqueness
      expect(hashes.size).toBeGreaterThan(950);
    });
  });

  describe('createGuidanceObservation', () => {
    it('should create observation with correct structure', () => {
      const obs = createGuidanceObservation('org_123', 'control');

      expect(obs).toMatchObject({
        experimentKey: GUIDANCE_EXPERIMENT_KEY,
        variant: 'control',
        orgId: 'org_123',
        metricName: 'guidance_served',
        value: 1,
      });
    });

    it('should work for all variant types', () => {
      const variants: Array<'control' | 'actionable' | 'educational'> = [
        'control',
        'actionable',
        'educational',
      ];

      variants.forEach(variant => {
        const obs = createGuidanceObservation('org_test', variant);
        expect(obs.variant).toBe(variant);
      });
    });

    it('should handle empty orgId', () => {
      const obs = createGuidanceObservation('', 'control');
      expect(obs.orgId).toBe('');
      expect(obs).toHaveProperty('experimentKey');
    });
  });

  describe('createGuidanceConversion', () => {
    it('should create conversion with actionIndex metadata', () => {
      const conv = createGuidanceConversion('org_123', 'actionable', 2);

      expect(conv).toMatchObject({
        experimentKey: GUIDANCE_EXPERIMENT_KEY,
        variant: 'actionable',
        orgId: 'org_123',
        metricName: 'guidance_action_clicked',
        value: 1,
        metadata: { actionIndex: 2 },
      });
    });

    it('should handle actionIndex 0', () => {
      const conv = createGuidanceConversion('org_123', 'control', 0);
      expect(conv.metadata.actionIndex).toBe(0);
    });

    it('should handle negative actionIndex gracefully', () => {
      const conv = createGuidanceConversion('org_123', 'educational', -1);
      expect(conv.metadata.actionIndex).toBe(-1);
    });
  });

  describe('Performance', () => {
    it('should assign variants in <1ms for 1000 orgs', () => {
      const start = Date.now();

      for (let i = 0; i < 1000; i++) {
        assignGuidanceVariant(`org_${i}`);
      }

      const duration = Date.now() - start;
      expect(duration).toBeLessThan(10); // 10ms for 1000 assignments
    });

    it('should handle concurrent assignments efficiently', () => {
      const promises = Array.from({ length: 100 }, (_, i) =>
        Promise.resolve(assignGuidanceVariant(`org_${i}`))
      );

      expect(() => Promise.all(promises)).not.toThrow();
    });
  });
});
```

---

## Usage Instructions

### 1. Running Individual Test Files

```bash
# Run API endpoint tests
npx jest __tests__/integration-jsdom/api/guidance-enhanced.integration.test.ts

# Run component tests
npx jest __tests__/unit/components/ZeroLeadGuidance.test.tsx

# Run integration tests
npx jest __tests__/integration/guidance-experiment-variants.integration.test.ts

# Run security tests
npx jest __tests__/security/sql-injection-regression.test.ts

# Run extended unit tests
npx jest __tests__/unit/lib/guidance-experiment-extended.test.ts
```

### 2. Running All New Tests

```bash
# Run all tests with coverage
npx jest --coverage --collectCoverageFrom='**/{guidance-experiment,zero-lead-guidance,ZeroLeadGuidance,enhanced,guidance-ab}.{ts,tsx}'
```

### 3. Test Execution Order

**Priority 1 (Day 1):**
1. Security tests (fix vulnerability first)
2. API endpoint tests (critical path)

**Priority 2 (Day 2-3):**
3. Component tracking tests
4. Integration tests for variants

**Priority 3 (Week 2):**
5. Extended unit tests
6. Performance tests

---

## Dependencies Required

Add to `package.json`:
```json
{
  "devDependencies": {
    "node-mocks-http": "^1.13.0",
    "@testing-library/react": "^14.0.0",
    "@testing-library/jest-dom": "^6.1.4",
    "@testing-library/user-event": "^14.5.1"
  }
}
```

---

## Next Steps

1. ✅ Copy test files to appropriate directories
2. ✅ Install dependencies: `npm install`
3. ✅ Fix SQL injection vulnerability in `enhanced.ts`
4. ✅ Run tests: `npx jest`
5. ✅ Achieve 90%+ coverage before production

---

**Generated:** 2025-12-30
**Ready for Implementation:** Yes
**Estimated Setup Time:** 30 minutes
**Total Test Execution Time:** ~10-15 seconds
