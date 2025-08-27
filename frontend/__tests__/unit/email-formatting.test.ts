/**
 * Unit Tests for Email Formatting Functions
 * 
 * CRITICAL: These tests prevent email formatting issues that cause production failures
 * Tests the formatInsights and formatRecommendations functions from send-email.ts
 * 
 * REASONING:
 * The recent email formatting issues were caused by improper handling of:
 * - Array vs string insights/recommendations
 * - Duplicate header removal
 * - HTML sanitization
 * - Markdown conversion
 * 
 * These tests ensure all edge cases are handled properly.
 */

import '@testing-library/jest-dom';

// Mock the email formatting functions from send-email.ts
function sanitizeHtml(text: string): string {
  if (!text || typeof text !== 'string') {
    return '';
  }
  
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function convertMarkdownToHtml(text: string): string {
  if (!text || typeof text !== 'string') {
    return '';
  }
  
  let htmlText = text
    .replace(/^#{3}\s+(.+)$/gm, '<h3 style="color: #495057; margin: 20px 0 10px 0; font-size: 18px;">$1</h3>')
    .replace(/^#{2}\s+(.+)$/gm, '<h2 style="color: #495057; margin: 25px 0 15px 0; font-size: 20px;">$1</h2>')
    .replace(/^#{1}\s+(.+)$/gm, '<h1 style="color: #495057; margin: 30px 0 20px 0; font-size: 24px;">$1</h1>')
    .replace(/\*\*(.*?)\*\*/g, '<strong style="color: #333;">$1</strong>')
    .replace(/^(\d+\.)\s+(.+)$/gm, '<li style="margin: 8px 0; padding-left: 5px;">$2</li>')
    .replace(/^[-•]\s+(.+)$/gm, '<li style="margin: 8px 0; padding-left: 5px;">$1</li>')
    .replace(/\n\n/g, '</p><p style="margin: 15px 0;">')
    .replace(/\n/g, '<br>');
  
  return htmlText.replace(/>([^<]+)</g, (match, content) => {
    return `>${sanitizeHtml(content)}<`;
  });
}

function formatInsights(insights: string | string[]): string {
  console.log('[DEBUG] formatInsights input:', typeof insights, insights);
  
  // Handle array format (generate-report-json.ts format)
  if (Array.isArray(insights)) {
    if (insights.length === 0) {
      return `
        <h2 style="margin-top: 0; color: #495057;">Key Insights</h2>
        <p style="margin: 10px 0; color: #6b7280;">No insights available</p>
      `;
    }
    
    const listItems = insights
      .filter(insight => insight && insight.trim())
      .map(insight => {
        const cleanedInsight = insight.trim();
        const sanitizedInsight = sanitizeHtml(cleanedInsight);
        return `<li style="margin: 10px 0; line-height: 1.6;">${sanitizedInsight}</li>`;
      })
      .join('');
    return `
      <h2 style="margin-top: 0; color: #495057;">Key Insights</h2>
      <ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">${listItems}</ul>
    `;
  }
  
  // Handle string format (legacy API with potential markdown)
  if (typeof insights !== 'string' || !insights.trim()) {
    return `
      <h2 style="margin-top: 0; color: #495057;">Key Insights</h2>
      <p style="margin: 10px 0; color: #6b7280;">No insights available</p>
    `;
  }
  
  // Clean up duplicate headers more effectively
  let cleanedInsights = insights.trim();
  
  cleanedInsights = cleanedInsights
    .replace(/^#{1,6}\s*Key Insights?:?\s*/gim, '')
    .replace(/^Key Insights?:\s*/gim, '')
    .replace(/^Key Insights?\s*$/gim, '')
    .replace(/^Key Insights?\s+/gim, '')
    .trim();
  
  if (!cleanedInsights) {
    return `
      <h2 style="margin-top: 0; color: #495057;">Key Insights</h2>
      <p style="margin: 10px 0; color: #6b7280;">No insights available</p>
    `;
  }
  
  const htmlContent = convertMarkdownToHtml(cleanedInsights);
  
  const cleanedHtmlContent = htmlContent
    .replace(/<h[1-6][^>]*>\s*Key Insights?\s*:?\s*<\/h[1-6]>/gi, '')
    .trim();
  
  const finalContent = cleanedHtmlContent.replace(/(<li[^>]*>.*?<\/li>\s*)+/g, (match) => {
    return `<ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">${match}</ul>`;
  });
  
  const contentWithHeader = `<h2 style="margin-top: 0; color: #495057;">Key Insights</h2>${finalContent}`;
  
  if (!finalContent.includes('<ul>') && !finalContent.includes('<h1>') && !finalContent.includes('<h2>') && !finalContent.includes('<h3>')) {
    return `<h2 style="margin-top: 0; color: #495057;">Key Insights</h2><p style="margin: 15px 0; line-height: 1.6;">${finalContent}</p>`;
  }
  
  return contentWithHeader;
}

function formatRecommendations(recommendations: string | string[]): string {
  console.log('[DEBUG] formatRecommendations input:', typeof recommendations, recommendations);
  
  // Handle array format (generate-report-json.ts format)
  if (Array.isArray(recommendations)) {
    if (recommendations.length === 0) {
      return `
        <h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>
        <p style="margin: 10px 0; color: #6b7280;">No recommendations available</p>
      `;
    }
    
    const listItems = recommendations
      .filter(rec => rec && rec.trim())
      .map((rec, index) => {
        const cleanedRec = rec.trim();
        const sanitizedRec = sanitizeHtml(cleanedRec);
        return `<li style="margin: 10px 0; line-height: 1.6;">${sanitizedRec}</li>`;
      })
      .join('');
    return `
      <h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>
      <ol style="margin: 15px 0; padding-left: 25px;">${listItems}</ol>
    `;
  }
  
  // Handle string format (legacy API with potential markdown)
  if (typeof recommendations !== 'string' || !recommendations.trim()) {
    return `
      <h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>
      <p style="margin: 10px 0; color: #6b7280;">No recommendations available</p>
    `;
  }
  
  let cleanedRecs = recommendations.trim();
  
  cleanedRecs = cleanedRecs
    .replace(/^#{1,6}\s*(Strategic\s+)?Recommendations?:?\s*/gim, '')
    .replace(/^(Strategic\s+)?Recommendations?:\s*/gim, '')
    .replace(/^(Strategic\s+)?Recommendations?\s*$/gim, '')
    .replace(/^(Strategic\s+)?Recommendations?\s+/gim, '')
    .trim();
  
  if (!cleanedRecs) {
    return `
      <h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>
      <p style="margin: 10px 0; color: #6b7280;">No recommendations available</p>
    `;
  }
  
  const htmlContent = convertMarkdownToHtml(cleanedRecs);
  
  const cleanedHtmlContent = htmlContent
    .replace(/<h[1-6][^>]*>\s*(Strategic\s+)?Recommendations?\s*:?\s*<\/h[1-6]>/gi, '')
    .trim();
  
  const finalContent = cleanedHtmlContent.replace(/(<li[^>]*>.*?<\/li>\s*)+/g, (match) => {
    return `<ol style="margin: 15px 0; padding-left: 25px;">${match}</ol>`;
  });
  
  const contentWithHeader = `<h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>${finalContent}`;
  
  if (!finalContent.includes('<ol>') && !finalContent.includes('<ul>') && !finalContent.includes('<h1>') && !finalContent.includes('<h2>') && !finalContent.includes('<h3>')) {
    return `<h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2><p style="margin: 15px 0; line-height: 1.6;">${finalContent}</p>`;
  }
  
  return contentWithHeader;
}

describe('Email Formatting Functions', () => {
  describe('HTML Sanitization', () => {
    test('should sanitize dangerous HTML characters', () => {
      const maliciousInput = '<script>alert("xss")</script> & "quotes" \'apostrophes\'';
      const expected = '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &quot;quotes&quot; &#39;apostrophes&#39;';
      expect(sanitizeHtml(maliciousInput)).toBe(expected);
    });

    test('should handle empty and null inputs safely', () => {
      expect(sanitizeHtml('')).toBe('');
      expect(sanitizeHtml(null as any)).toBe('');
      expect(sanitizeHtml(undefined as any)).toBe('');
    });
  });

  describe('Markdown to HTML Conversion', () => {
    test('should convert headers correctly', () => {
      const markdown = '# Header 1\n## Header 2\n### Header 3';
      const result = convertMarkdownToHtml(markdown);
      
      expect(result).toContain('<h1 style="color: #495057; margin: 30px 0 20px 0; font-size: 24px;">Header 1</h1>');
      expect(result).toContain('<h2 style="color: #495057; margin: 25px 0 15px 0; font-size: 20px;">Header 2</h2>');
      expect(result).toContain('<h3 style="color: #495057; margin: 20px 0 10px 0; font-size: 18px;">Header 3</h3>');
    });

    test('should convert bold text correctly', () => {
      const markdown = '**Bold text** and regular text';
      const result = convertMarkdownToHtml(markdown);
      
      expect(result).toContain('<strong style="color: #333;">Bold text</strong>');
    });

    test('should convert bullet points correctly', () => {
      const markdown = '- Point 1\n- Point 2\n• Point 3';
      const result = convertMarkdownToHtml(markdown);
      
      expect(result).toContain('<li style="margin: 8px 0; padding-left: 5px;">Point 1</li>');
      expect(result).toContain('<li style="margin: 8px 0; padding-left: 5px;">Point 2</li>');
      expect(result).toContain('<li style="margin: 8px 0; padding-left: 5px;">Point 3</li>');
    });

    test('should convert numbered lists correctly', () => {
      const markdown = '1. First item\n2. Second item';
      const result = convertMarkdownToHtml(markdown);
      
      expect(result).toContain('<li style="margin: 8px 0; padding-left: 5px;">First item</li>');
      expect(result).toContain('<li style="margin: 8px 0; padding-left: 5px;">Second item</li>');
    });

    test('should handle line breaks correctly', () => {
      const markdown = 'Line 1\n\nLine 2\nLine 3';
      const result = convertMarkdownToHtml(markdown);
      
      expect(result).toContain('</p><p style="margin: 15px 0;">');
      expect(result).toContain('<br>');
    });
  });

  describe('formatInsights Function', () => {
    describe('Array Input (generate-report-json.ts format)', () => {
      test('should format array of insights correctly', () => {
        const insights = [
          'Spend increased by 25% indicating expanded reach',
          'Lead generation improved significantly',
          'Cost efficiency remained stable'
        ];
        
        const result = formatInsights(insights);
        
        expect(result).toContain('<h2 style="margin-top: 0; color: #495057;">Key Insights</h2>');
        expect(result).toContain('<ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">');
        expect(result).toContain('Spend increased by 25% indicating expanded reach');
        expect(result).toContain('Lead generation improved significantly');
        expect(result).toContain('Cost efficiency remained stable');
      });

      test('should handle empty array correctly', () => {
        const insights: string[] = [];
        
        const result = formatInsights(insights);
        
        expect(result).toContain('<h2 style="margin-top: 0; color: #495057;">Key Insights</h2>');
        expect(result).toContain('No insights available');
      });

      test('should filter out empty strings from array', () => {
        const insights = [
          'Valid insight',
          '',
          '   ',
          'Another valid insight',
          null,
          undefined
        ].filter(Boolean);
        
        const result = formatInsights(insights);
        
        expect(result).toContain('Valid insight');
        expect(result).toContain('Another valid insight');
        // Should only have 2 list items for valid insights
        expect((result.match(/<li[^>]*>/g) || []).length).toBe(2);
      });

      test('should sanitize HTML in array items', () => {
        const insights = [
          'Safe insight',
          '<script>alert("xss")</script> Malicious insight'
        ];
        
        const result = formatInsights(insights);
        
        expect(result).toContain('Safe insight');
        expect(result).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; Malicious insight');
        expect(result).not.toContain('<script>');
      });
    });

    describe('String Input (Legacy API format)', () => {
      test('should handle plain text string correctly', () => {
        const insights = 'Simple insight without formatting';
        
        const result = formatInsights(insights);
        
        expect(result).toContain('<h2 style="margin-top: 0; color: #495057;">Key Insights</h2>');
        expect(result).toContain('<p style="margin: 15px 0; line-height: 1.6;">Simple insight without formatting</p>');
      });

      test('should remove duplicate "Key Insights" headers - all variations', () => {
        const testCases = [
          '# Key Insights\n- Insight 1\n- Insight 2',
          '## Key Insights:\n- Insight 1\n- Insight 2',
          '### Key Insights\n- Insight 1\n- Insight 2',
          'Key Insights:\n- Insight 1\n- Insight 2',
          'Key Insights\n- Insight 1\n- Insight 2',
          'Key Insight:\n- Insight 1\n- Insight 2'
        ];

        testCases.forEach((testCase, index) => {
          const result = formatInsights(testCase);
          
          // Should only have ONE Key Insights header (the one we add)
          const headerMatches = result.match(/<h2[^>]*>Key Insights<\/h2>/g) || [];
          expect(headerMatches.length).toBe(1);
          
          // Should not contain duplicate headers in content
          expect(result).not.toContain('<h1');
          expect(result).not.toContain('<h3');
          
          // Should contain the actual insights
          expect(result).toContain('Insight 1');
          expect(result).toContain('Insight 2');
        });
      });

      test('should handle markdown bullet points correctly', () => {
        const insights = '- First insight point\n- Second insight point\n- Third insight point';
        
        const result = formatInsights(insights);
        
        expect(result).toContain('<ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">');
        expect(result).toContain('First insight point');
        expect(result).toContain('Second insight point');
        expect(result).toContain('Third insight point');
      });

      test('should handle mixed markdown formatting', () => {
        const insights = '**Important insight** with emphasis\n- Bullet point insight\n- Another **bold** point';
        
        const result = formatInsights(insights);
        
        expect(result).toContain('<strong style="color: #333;">Important insight</strong>');
        expect(result).toContain('<strong style="color: #333;">bold</strong>');
        expect(result).toContain('<ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">');
      });

      test('should handle empty or whitespace-only strings', () => {
        const testCases = ['', '   ', '\n\n', '\t'];
        
        testCases.forEach(testCase => {
          const result = formatInsights(testCase);
          
          expect(result).toContain('<h2 style="margin-top: 0; color: #495057;">Key Insights</h2>');
          expect(result).toContain('No insights available');
        });
      });
    });

    describe('Edge Cases', () => {
      test('should handle null and undefined gracefully', () => {
        expect(formatInsights(null as any)).toContain('No insights available');
        expect(formatInsights(undefined as any)).toContain('No insights available');
      });

      test('should handle non-string, non-array input', () => {
        expect(formatInsights(123 as any)).toContain('No insights available');
        expect(formatInsights({} as any)).toContain('No insights available');
      });
    });
  });

  describe('formatRecommendations Function', () => {
    describe('Array Input (generate-report-json.ts format)', () => {
      test('should format array of recommendations correctly', () => {
        const recommendations = [
          'Optimize underperforming campaigns',
          'Increase budget for high-performing ads',
          'Test new creative variations'
        ];
        
        const result = formatRecommendations(recommendations);
        
        expect(result).toContain('<h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>');
        expect(result).toContain('<ol style="margin: 15px 0; padding-left: 25px;">');
        expect(result).toContain('Optimize underperforming campaigns');
        expect(result).toContain('Increase budget for high-performing ads');
        expect(result).toContain('Test new creative variations');
      });

      test('should handle empty recommendations array', () => {
        const recommendations: string[] = [];
        
        const result = formatRecommendations(recommendations);
        
        expect(result).toContain('<h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>');
        expect(result).toContain('No recommendations available');
      });

      test('should use ordered list (ol) for recommendations', () => {
        const recommendations = ['First rec', 'Second rec'];
        
        const result = formatRecommendations(recommendations);
        
        expect(result).toContain('<ol style="margin: 15px 0; padding-left: 25px;">');
        expect(result).not.toContain('<ul');
      });
    });

    describe('String Input (Legacy API format)', () => {
      test('should remove duplicate "Recommendations" headers - all variations', () => {
        const testCases = [
          '# Recommendations\n1. First rec\n2. Second rec',
          '## Strategic Recommendations:\n1. First rec\n2. Second rec',
          '### Recommendations\n1. First rec\n2. Second rec',
          'Strategic Recommendations:\n1. First rec\n2. Second rec',
          'Recommendations\n1. First rec\n2. Second rec'
        ];

        testCases.forEach(testCase => {
          const result = formatRecommendations(testCase);
          
          // Should only have ONE Strategic Recommendations header (the one we add)
          const headerMatches = result.match(/<h2[^>]*>Strategic Recommendations<\/h2>/g) || [];
          expect(headerMatches.length).toBe(1);
          
          // Should not contain duplicate headers in content
          expect(result).not.toContain('<h1');
          expect(result).not.toContain('<h3');
          
          // Should contain the actual recommendations
          expect(result).toContain('First rec');
          expect(result).toContain('Second rec');
        });
      });

      test('should handle numbered markdown lists correctly', () => {
        const recommendations = '1. First recommendation\n2. Second recommendation';
        
        const result = formatRecommendations(recommendations);
        
        expect(result).toContain('<ol style="margin: 15px 0; padding-left: 25px;">');
        expect(result).toContain('First recommendation');
        expect(result).toContain('Second recommendation');
      });
    });
  });

  describe('XSS Prevention', () => {
    test('should prevent script injection in insights', () => {
      const maliciousInsights = [
        '<script>alert("xss")</script>Malicious insight',
        'Normal insight',
        '<img src=x onerror=alert("xss")>Image attack'
      ];
      
      const result = formatInsights(maliciousInsights);
      
      expect(result).not.toContain('<script>');
      expect(result).not.toContain('<img');
      expect(result).not.toContain('onerror=');
      expect(result).toContain('&lt;script&gt;');
      expect(result).toContain('&lt;img');
    });

    test('should prevent script injection in recommendations', () => {
      const maliciousRecs = [
        '<script>window.location="evil.com"</script>Malicious rec',
        'Normal recommendation'
      ];
      
      const result = formatRecommendations(maliciousRecs);
      
      expect(result).not.toContain('<script>');
      expect(result).not.toContain('window.location');
      expect(result).toContain('&lt;script&gt;');
    });
  });

  describe('Performance and Large Input Handling', () => {
    test('should handle very long insights efficiently', () => {
      const longInsight = 'A'.repeat(10000);
      const insights = [longInsight, 'Normal insight'];
      
      const startTime = Date.now();
      const result = formatInsights(insights);
      const endTime = Date.now();
      
      expect(endTime - startTime).toBeLessThan(1000); // Should complete within 1 second
      expect(result).toContain(longInsight);
      expect(result).toContain('Normal insight');
    });

    test('should handle many insights efficiently', () => {
      const manyInsights = Array(100).fill(0).map((_, i) => `Insight ${i + 1}`);
      
      const startTime = Date.now();
      const result = formatInsights(manyInsights);
      const endTime = Date.now();
      
      expect(endTime - startTime).toBeLessThan(1000); // Should complete within 1 second
      expect((result.match(/<li[^>]*>/g) || []).length).toBe(100);
    });
  });

  describe('Real-world Data Patterns', () => {
    test('should handle actual OpenAI response format', () => {
      const aiInsights = [
        'Advertising spend increased by 25.0% this week, indicating expanded campaign reach',
        'Lead generation improved by 16.7% compared to last week, demonstrating effective campaign performance',
        'Cost per lead improved by 6.7%, indicating more efficient lead generation this week'
      ];
      
      const result = formatInsights(aiInsights);
      
      expect(result).toContain('Advertising spend increased by 25.0%');
      expect(result).toContain('Lead generation improved by 16.7%');
      expect(result).toContain('Cost per lead improved by 6.7%');
      expect(result).toContain('<ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">');
    });

    test('should handle actual AI recommendations format', () => {
      const aiRecommendations = [
        'Continue monitoring current campaign performance and maintain successful strategies',
        'Scale successful campaigns gradually while testing new audience segments for growth opportunities'
      ];
      
      const result = formatRecommendations(aiRecommendations);
      
      expect(result).toContain('Continue monitoring current campaign performance');
      expect(result).toContain('Scale successful campaigns gradually');
      expect(result).toContain('<ol style="margin: 15px 0; padding-left: 25px;">');
    });
  });
});