// Integration test setup
const { jest } = require('@jest/globals');

// More realistic mocks for integration testing
let mockEmailSendCount = 0;
let mockPdfGenerationCount = 0;

// Mock Resend with more realistic behavior
jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: {
      send: jest.fn().mockImplementation(async (emailData) => {
        mockEmailSendCount++;
        
        // Simulate occasional failures for testing
        if (emailData.to.includes('fail')) {
          throw new Error('Email delivery failed');
        }
        
        // Simulate rate limiting
        if (mockEmailSendCount > 10) {
          throw new Error('Rate limit exceeded');
        }
        
        return { 
          id: `email_${mockEmailSendCount}`,
          to: emailData.to,
          from: emailData.from
        };
      })
    }
  }))
}));

// Mock jsPDF with more realistic behavior
jest.mock('jspdf', () => {
  return jest.fn().mockImplementation(() => {
    mockPdfGenerationCount++;
    
    const mockDoc = {
      setFontSize: jest.fn(),
      setFont: jest.fn(),
      text: jest.fn(),
      setFillColor: jest.fn(),
      rect: jest.fn(),
      setTextColor: jest.fn(),
      setDrawColor: jest.fn(),
      addPage: jest.fn(),
      splitTextToSize: jest.fn().mockReturnValue(['Line 1', 'Line 2']),
      output: jest.fn().mockImplementation(() => {
        // Simulate larger PDF for performance testing
        const size = Math.random() * 100000 + 10000; // 10-110KB
        return Buffer.alloc(size, 'mock-pdf-data');
      })
    };
    
    return mockDoc;
  });
});

// Helper functions for integration tests
global.createMockRequest = (data = {}) => ({
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'x-forwarded-for': '127.0.0.1'
  },
  body: {
    to: 'test@example.com',
    clientName: 'Test Client',
    report: {
      client_name: 'Test Client',
      executive_summary: 'Test summary',
      insights: ['Insight 1', 'Insight 2'],
      recommendations: ['Recommendation 1'],
      metrics: {
        Spend: { current: 1000, previous: 800, change: 25 },
        Clicks: { current: 500, previous: 400, change: 25 },
        CTR: { current: 2.5, previous: 2.0, change: 25 }
      }
    },
    ...data
  }
});

global.createMockResponse = () => {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    end: jest.fn()
  };
  return res;
};

// Performance testing helpers
global.measurePerformance = async (operation) => {
  const start = process.hrtime.bigint();
  const result = await operation();
  const end = process.hrtime.bigint();
  const duration = Number(end - start) / 1000000; // Convert to milliseconds
  
  return {
    result,
    duration,
    memoryUsage: process.memoryUsage()
  };
};

beforeEach(() => {
  // Reset counters
  mockEmailSendCount = 0;
  mockPdfGenerationCount = 0;
  
  // Reset mocks
  jest.clearAllMocks();
});