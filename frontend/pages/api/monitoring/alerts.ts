/**
 * BenchBot Alerts API Endpoint
 * 
 * REASONING:
 * Provides access to alert management including viewing active alerts,
 * acknowledging alerts, and configuring alert rules.
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { withBenchBotMonitoring } from '../../../lib/monitoring/middleware';
import { productionMonitor } from '../../../lib/monitoring/production';
import { BenchBotLogger } from '../../../lib/monitoring/logger';

async function handler(req: NextApiRequest, res: NextApiResponse, requestLogger: BenchBotLogger) {
  const { action = 'list', alertId } = req.query;
  
  try {
    switch (req.method) {
      case 'GET':
        return handleGetAlerts(req, res, requestLogger, action as string);
      
      case 'POST':
        return handlePostAlert(req, res, requestLogger, action as string, alertId as string);
      
      default:
        return res.status(405).json({ error: 'Method not allowed' });
    }
    
  } catch (error) {
    requestLogger.error('Alert API error', error as Error, { action, alertId });
    
    return res.status(500).json({
      error: 'Alert API error',
      message: process.env.NODE_ENV === 'development' ? (error as Error).message : 'Internal server error',
      timestamp: new Date().toISOString()
    });
  }
}

async function handleGetAlerts(req: NextApiRequest, res: NextApiResponse, requestLogger: BenchBotLogger, action: string) {
  const { limit = '50' } = req.query;
  
  switch (action) {
    case 'active':
      const activeAlerts = productionMonitor.getActiveAlerts();
      return res.status(200).json({
        alerts: activeAlerts,
        count: activeAlerts.length,
        timestamp: new Date().toISOString()
      });
    
    case 'list':
    default:
      const allAlerts = productionMonitor.getAllAlerts(parseInt(limit as string));
      return res.status(200).json({
        alerts: allAlerts,
        count: allAlerts.length,
        timestamp: new Date().toISOString()
      });
  }
}

async function handlePostAlert(req: NextApiRequest, res: NextApiResponse, requestLogger: BenchBotLogger, action: string, alertId: string) {
  switch (action) {
    case 'acknowledge':
      if (!alertId) {
        return res.status(400).json({ error: 'Alert ID required for acknowledgment' });
      }
      
      const { userId } = req.body;
      const acknowledged = productionMonitor.acknowledgeAlert(alertId, userId);
      
      if (acknowledged) {
        requestLogger.info('Alert acknowledged', { alertId, userId });
        return res.status(200).json({
          success: true,
          message: 'Alert acknowledged',
          alertId,
          timestamp: new Date().toISOString()
        });
      } else {
        return res.status(404).json({
          error: 'Alert not found or already acknowledged',
          alertId
        });
      }
    
    default:
      return res.status(400).json({ error: 'Invalid action' });
  }
}

export default withBenchBotMonitoring(handler, '/api/monitoring/alerts');