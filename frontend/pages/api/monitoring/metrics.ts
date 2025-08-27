/**
 * BenchBot Metrics API Endpoint
 * 
 * REASONING:
 * Provides access to collected metrics in various formats for external
 * monitoring systems, dashboards, and analysis tools.
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { withBenchBotMonitoring } from '../../../lib/monitoring/middleware';
import { metricsCollector, generateBusinessMetrics } from '../../../lib/monitoring/metrics';
import { BenchBotLogger } from '../../../lib/monitoring/logger';

async function handler(req: NextApiRequest, res: NextApiResponse, requestLogger: BenchBotLogger) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  
  const { format = 'json', metric, period = '1h' } = req.query;
  
  try {
    requestLogger.info('Metrics requested', { format, metric, period });
    
    if (metric && typeof metric === 'string') {
      // Get specific metric
      const value = metricsCollector.getMetricValue(metric, undefined, period as string);
      return res.status(200).json({
        metric: metric,
        value: value || 0,
        period,
        timestamp: new Date().toISOString()
      });
    }
    
    switch (format) {
      case 'prometheus':
        const prometheusData = metricsCollector.exportMetrics('prometheus');
        res.setHeader('Content-Type', 'text/plain');
        return res.status(200).send(prometheusData);
      
      case 'business':
        const businessMetrics = generateBusinessMetrics(period as string);
        return res.status(200).json(businessMetrics);
      
      case 'performance':
        const performanceProfiles = metricsCollector.getAllPerformanceProfiles();
        return res.status(200).json({
          profiles: performanceProfiles,
          timestamp: new Date().toISOString()
        });
      
      case 'system':
        const systemMetrics = metricsCollector.getSystemMetrics(50);
        return res.status(200).json({
          metrics: systemMetrics,
          timestamp: new Date().toISOString()
        });
      
      case 'json':
      default:
        const allMetrics = metricsCollector.exportMetrics('json');
        res.setHeader('Content-Type', 'application/json');
        return res.status(200).send(allMetrics);
    }
    
  } catch (error) {
    requestLogger.error('Failed to retrieve metrics', error as Error, { format, metric });
    
    return res.status(500).json({
      error: 'Failed to retrieve metrics',
      message: process.env.NODE_ENV === 'development' ? (error as Error).message : 'Internal server error',
      timestamp: new Date().toISOString()
    });
  }
}

export default withBenchBotMonitoring(handler, '/api/monitoring/metrics');