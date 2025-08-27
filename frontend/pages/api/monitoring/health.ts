/**
 * BenchBot Health Check API Endpoint
 * 
 * REASONING:
 * Enhanced health check endpoint that provides comprehensive system health
 * information including external service monitoring, performance metrics,
 * and detailed diagnostic information for troubleshooting.
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { withBenchBotMonitoring } from '../../../lib/monitoring/middleware';
import { healthMonitor, checkSystemHealth } from '../../../lib/monitoring/health';
import { BenchBotLogger } from '../../../lib/monitoring/logger';

async function handler(req: NextApiRequest, res: NextApiResponse, requestLogger: BenchBotLogger) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  
  const { detailed = 'false', force = 'false' } = req.query;
  const includeDetails = detailed === 'true';
  const forceCheck = force === 'true';
  
  try {
    requestLogger.info('Health check requested', { detailed: includeDetails, force: forceCheck });
    
    let healthResult;
    if (forceCheck) {
      // Force a new health check
      healthResult = await healthMonitor.performHealthCheck();
    } else {
      // Use cached result if recent enough
      healthResult = await healthMonitor.getCurrentStatus();
    }
    
    if (includeDetails) {
      // Return full health details
      return res.status(200).json({
        status: 'ok',
        health: healthResult,
        timestamp: new Date().toISOString()
      });
    } else {
      // Return simple status
      const isHealthy = healthResult.overall === 'healthy';
      return res.status(isHealthy ? 200 : 503).json({
        status: isHealthy ? 'ok' : 'error',
        overall: healthResult.overall,
        timestamp: healthResult.timestamp,
        checks: healthResult.summary
      });
    }
    
  } catch (error) {
    requestLogger.error('Health check failed', error as Error);
    
    return res.status(503).json({
      status: 'error',
      message: 'Health check failed',
      error: process.env.NODE_ENV === 'development' ? (error as Error).message : 'Service unavailable',
      timestamp: new Date().toISOString()
    });
  }
}

export default withBenchBotMonitoring(handler, '/api/monitoring/health');