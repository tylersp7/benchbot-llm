/**
 * Test Data and Fixtures
 * 
 * CRITICAL: Comprehensive test data to cover all edge cases and scenarios
 * Used across unit, integration, and production tests
 * 
 * REASONING:
 * Centralized test data ensures:
 * - Consistent testing across all test suites
 * - Easy maintenance and updates
 * - Coverage of real-world data patterns
 * - Edge case and error scenario testing
 */

export interface CSVRow {
  Date: string;
  Channel?: string;
  Spend: number | string;
  Clicks?: number | string;
  Impressions?: number | string;
  Leads?: number | string;
  Conversions?: number | string;
}

export interface TestReport {
  client_name: string;
  period?: string;
  generated_at?: string;
  report_id?: string;
  metrics: any;
  insights: string | string[];
  recommendations: string | string[];
  executive_summary?: string;
}

// =====================================================
// STANDARD TEST DATA
// =====================================================

export const STANDARD_CSV_DATA: CSVRow[] = [
  { Date: '2024-01-15', Channel: 'Google', Spend: 1000, Clicks: 100, Impressions: 10000, Leads: 20, Conversions: 5 },
  { Date: '2024-01-16', Channel: 'Facebook', Spend: 500, Clicks: 75, Impressions: 8000, Leads: 15, Conversions: 3 },
  { Date: '2024-01-08', Channel: 'Google', Spend: 800, Clicks: 90, Impressions: 9000, Leads: 18, Conversions: 4 },
  { Date: '2024-01-09', Channel: 'Facebook', Spend: 400, Clicks: 60, Impressions: 6000, Leads: 12, Conversions: 2 },
];

export const HIGH_PERFORMANCE_DATA: CSVRow[] = [
  { Date: '2024-01-15', Channel: 'Google', Spend: 2000, Clicks: 400, Impressions: 20000, Leads: 80, Conversions: 20 },
  { Date: '2024-01-16', Channel: 'Facebook', Spend: 1500, Clicks: 300, Impressions: 15000, Leads: 60, Conversions: 15 },
  { Date: '2024-01-08', Channel: 'Google', Spend: 1000, Clicks: 200, Impressions: 10000, Leads: 40, Conversions: 10 },
  { Date: '2024-01-09', Channel: 'Facebook', Spend: 800, Clicks: 160, Impressions: 8000, Leads: 32, Conversions: 8 },
];

export const LOW_PERFORMANCE_DATA: CSVRow[] = [
  { Date: '2024-01-15', Channel: 'Google', Spend: 200, Clicks: 10, Impressions: 2000, Leads: 2, Conversions: 0 },
  { Date: '2024-01-16', Channel: 'Facebook', Spend: 150, Clicks: 8, Impressions: 1500, Leads: 1, Conversions: 0 },
  { Date: '2024-01-08', Channel: 'Google', Spend: 1000, Clicks: 100, Impressions: 10000, Leads: 20, Conversions: 5 },
  { Date: '2024-01-09', Channel: 'Facebook', Spend: 800, Clicks: 80, Impressions: 8000, Leads: 16, Conversions: 4 },
];

// =====================================================
// EDGE CASE DATA
// =====================================================

export const ZERO_VALUES_DATA: CSVRow[] = [
  { Date: '2024-01-15', Channel: 'Test', Spend: 100, Clicks: 0, Impressions: 0, Leads: 0, Conversions: 0 },
  { Date: '2024-01-08', Channel: 'Test', Spend: 100, Clicks: 0, Impressions: 0, Leads: 0, Conversions: 0 },
];

export const EXTREME_VALUES_DATA: CSVRow[] = [
  { Date: '2024-01-15', Channel: 'High', Spend: 999999.99, Clicks: 100000, Impressions: 10000000, Leads: 50000, Conversions: 25000 },
  { Date: '2024-01-16', Channel: 'Low', Spend: 0.01, Clicks: 1, Impressions: 1, Leads: 1, Conversions: 1 },
  { Date: '2024-01-08', Channel: 'Medium', Spend: 1000, Clicks: 100, Impressions: 10000, Leads: 20, Conversions: 5 },
  { Date: '2024-01-09', Channel: 'Medium', Spend: 1000, Clicks: 100, Impressions: 10000, Leads: 20, Conversions: 5 },
];

export const INCOMPLETE_DATA: CSVRow[] = [
  { Date: '2024-01-15', Spend: '1000' }, // Missing other fields
  { Date: '2024-01-16', Channel: 'Facebook' }, // Missing spend and other fields
  { Date: '2024-01-08', Channel: 'Google', Spend: 800, Clicks: 90 }, // Partial data
];

export const INVALID_DATA: CSVRow[] = [
  { Date: '2024-01-15', Channel: 'Google', Spend: 'not-a-number', Clicks: 'invalid', Impressions: null as any },
  { Date: 'invalid-date', Channel: 'Facebook', Spend: 500, Clicks: 75 },
];

export const MIXED_FORMAT_DATA: CSVRow[] = [
  { Date: '2024-01-15', Channel: 'Google', Spend: '1000.50', Clicks: 100, Impressions: '10000' },
  { Date: '2024-01-16', Channel: 'Facebook', Spend: 500, Clicks: '75', Impressions: 8000 },
  { Date: '2024-01-08', Channel: 'Google', Spend: 800.75, Clicks: 90, Impressions: 9000 },
];

// =====================================================
// MALICIOUS DATA (for security testing)
// =====================================================

export const MALICIOUS_DATA: CSVRow[] = [
  { 
    Date: '2024-01-15', 
    Channel: '<script>alert("xss")</script>', 
    Spend: '1000<script>', 
    Clicks: 'javascript:alert(1)' as any, 
    Impressions: 10000, 
    Leads: 20, 
    Conversions: 5 
  },
  { 
    Date: '2024-01-08', 
    Channel: "'; DROP TABLE users; --", 
    Spend: 800, 
    Clicks: 90, 
    Impressions: 9000, 
    Leads: 18, 
    Conversions: 4 
  },
];

export const XSS_TEST_DATA = {
  clientName: '<script>alert("client xss")</script>',
  insights: [
    '<script>alert("insight xss")</script>Normal insight',
    'Another <img src=x onerror=alert("img xss")> insight'
  ],
  recommendations: [
    '<iframe src="javascript:alert(1)">Malicious recommendation',
    'Normal recommendation'
  ]
};

// =====================================================
// REPORT DATA FIXTURES
// =====================================================

export const STANDARD_REPORT: TestReport = {
  client_name: 'Test Client',
  period: 'This Week vs Last Week',
  generated_at: new Date().toISOString(),
  report_id: 'test_report_123',
  metrics: {
    Spend: { current: '$1500.00', previous: '$1200.00', change_percent: 25 },
    Leads: { current: '35', previous: '30', change_percent: 16.7 },
    CPL: { current: '$42.86', previous: '$40.00', change_percent: 7.1 },
    CTR: { current: '0.97%', previous: '1.00%', change_percent: -3.0 },
    CVR: { current: '4.57%', previous: '4.00%', change_percent: 14.3 }
  },
  insights: [
    'Spend increased by 25% indicating expanded campaign reach',
    'Lead generation improved significantly with 16.7% growth',
    'Cost efficiency remained stable with slight CPL increase'
  ],
  recommendations: [
    'Continue current optimization strategy for lead generation',
    'Consider scaling successful campaigns to maintain growth'
  ]
};

export const ARRAY_FORMAT_REPORT: TestReport = {
  ...STANDARD_REPORT,
  client_name: 'Array Format Test Client',
  insights: [
    'First insight from array',
    'Second insight from array',
    'Third insight from array'
  ],
  recommendations: [
    'First recommendation from array',
    'Second recommendation from array'
  ]
};

export const STRING_FORMAT_REPORT: TestReport = {
  ...STANDARD_REPORT,
  client_name: 'String Format Test Client',
  insights: '### Key Insights:\n- Single string insight\n- Another string insight',
  recommendations: '### Recommendations:\n1. First recommendation\n2. Second recommendation'
};

export const DUPLICATE_HEADERS_REPORT: TestReport = {
  ...STANDARD_REPORT,
  client_name: 'Duplicate Headers Test Client',
  insights: 'Key Insights:\n\n### Key Insights\n- Insight with duplicate header\n- Another insight',
  recommendations: 'Strategic Recommendations:\n\n## Strategic Recommendations:\n1. Recommendation with duplicate header'
};

export const EMPTY_REPORT: TestReport = {
  client_name: 'Empty Content Test Client',
  metrics: {},
  insights: [],
  recommendations: []
};

export const LARGE_CONTENT_REPORT: TestReport = {
  client_name: 'Large Content Test Client',
  metrics: STANDARD_REPORT.metrics,
  insights: Array(50).fill('Very long insight text that repeats many times to test size limits and performance.').map((text, i) => `${text} Insight ${i + 1}`),
  recommendations: Array(25).fill('Very long recommendation text that repeats many times to test email size limits.').map((text, i) => `${text} Recommendation ${i + 1}`)
};

// =====================================================
// TEST SCENARIOS
// =====================================================

export const TEST_SCENARIOS = {
  normal: {
    name: 'Normal Performance',
    csvData: STANDARD_CSV_DATA,
    report: STANDARD_REPORT
  },
  highPerformance: {
    name: 'High Performance',
    csvData: HIGH_PERFORMANCE_DATA,
    report: { ...STANDARD_REPORT, client_name: 'High Performance Client' }
  },
  lowPerformance: {
    name: 'Low Performance',
    csvData: LOW_PERFORMANCE_DATA,
    report: { ...STANDARD_REPORT, client_name: 'Low Performance Client' }
  },
  edgeCase: {
    name: 'Edge Cases',
    csvData: EXTREME_VALUES_DATA,
    report: { ...STANDARD_REPORT, client_name: 'Edge Case Client' }
  },
  security: {
    name: 'Security Testing',
    csvData: MALICIOUS_DATA,
    report: { ...STANDARD_REPORT, client_name: 'Security Test Client', ...XSS_TEST_DATA }
  }
};

// =====================================================
// AI RESPONSE MOCKS
// =====================================================

export const MOCK_AI_RESPONSES = {
  standard: {
    content: 'Advertising spend increased by 25.0% this week, indicating expanded campaign reach\nLead generation improved by 16.7% compared to last week, demonstrating effective campaign performance\nCost per lead improved by 6.7%, indicating more efficient lead generation this week\nContinue monitoring current campaign performance and maintain successful strategies\nScale successful campaigns gradually while testing new audience segments for growth opportunities'
  },
  fallback: {
    content: 'Unable to generate AI insights\nFallback analysis shows stable performance\nRecommend continued monitoring\nOptimize based on current data\nMaintain current strategy'
  },
  empty: {
    content: ''
  },
  malformed: {
    content: 'This is not properly formatted content without proper structure'
  }
};

// =====================================================
// EMAIL TEST DATA
// =====================================================

export const EMAIL_TEST_ADDRESSES = {
  valid: [
    'test@example.com',
    'user@domain.co.uk',
    'test.email+tag@subdomain.domain.com'
  ],
  invalid: [
    'invalid-email',
    '@domain.com',
    'test@',
    'test@@domain.com',
    ''
  ]
};

// =====================================================
// PERFORMANCE TEST DATA
// =====================================================

export const LARGE_DATASET = Array(1000).fill(0).map((_, i) => ({
  Date: `2024-01-${String((i % 30) + 1).padStart(2, '0')}`,
  Channel: `Channel ${i % 5}`,
  Spend: Math.random() * 10000,
  Clicks: Math.random() * 1000,
  Impressions: Math.random() * 100000,
  Leads: Math.random() * 500,
  Conversions: Math.random() * 200
}));

export const CONCURRENT_TEST_DATA = Array(10).fill(0).map((_, i) => ({
  csvData: STANDARD_CSV_DATA,
  clientName: `Concurrent Test Client ${i + 1}`,
  email: `test${i + 1}@example.com`
}));

// =====================================================
// UTILITY FUNCTIONS
// =====================================================

export function generateTestData(options: {
  rows?: number;
  startDate?: string;
  channels?: string[];
  spendRange?: [number, number];
}): CSVRow[] {
  const {
    rows = 10,
    startDate = '2024-01-01',
    channels = ['Google', 'Facebook', 'LinkedIn'],
    spendRange = [100, 2000]
  } = options;

  const data: CSVRow[] = [];
  const start = new Date(startDate);

  for (let i = 0; i < rows; i++) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    
    const spend = Math.random() * (spendRange[1] - spendRange[0]) + spendRange[0];
    const impressions = Math.floor(spend * (50 + Math.random() * 100)); // 50-150 impressions per dollar
    const clicks = Math.floor(impressions * (0.005 + Math.random() * 0.015)); // 0.5-2% CTR
    const leads = Math.floor(clicks * (0.1 + Math.random() * 0.2)); // 10-30% lead rate
    const conversions = Math.floor(leads * (0.1 + Math.random() * 0.4)); // 10-50% conversion rate

    data.push({
      Date: date.toISOString().split('T')[0],
      Channel: channels[i % channels.length],
      Spend: Math.round(spend * 100) / 100, // Round to 2 decimal places
      Clicks: clicks,
      Impressions: impressions,
      Leads: leads,
      Conversions: conversions
    });
  }

  return data;
}

export function createTestReport(overrides: Partial<TestReport> = {}): TestReport {
  return {
    ...STANDARD_REPORT,
    ...overrides,
    generated_at: new Date().toISOString(),
    report_id: `test_${Date.now()}_${Math.random().toString(36).slice(2)}`
  };
}

export function sanitizeForTest(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// =====================================================
// MOCK FUNCTIONS
// =====================================================

export const mockOpenAIResponse = (content: string = MOCK_AI_RESPONSES.standard.content) => ({
  choices: [{
    message: { content }
  }],
  usage: { total_tokens: 150 }
});

export const mockResendResponse = (emailId: string = 'test_email_123') => ({
  id: emailId,
  from: 'test@benchbot.ai',
  to: ['recipient@example.com']
});

export const mockErrorResponse = (status: number, message: string) => ({
  status,
  message,
  error: message
});