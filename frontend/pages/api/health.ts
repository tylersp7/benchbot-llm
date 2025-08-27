import type { NextApiRequest, NextApiResponse } from "next";
import { withBenchBotMonitoring } from '../../lib/monitoring/middleware';
import { healthMonitor } from '../../lib/monitoring/health';
import { productionMonitor } from '../../lib/monitoring/production';
import { BenchBotLogger } from '../../lib/monitoring/logger';

async function handler(req: NextApiRequest, res: NextApiResponse, requestLogger: BenchBotLogger) {
  try {
    // Get basic system status
    const uptime = Math.floor(process.uptime());
    const memUsage = process.memoryUsage();
    const memoryPercent = Math.round((memUsage.heapUsed / memUsage.heapTotal) * 100);
    
    // Get current metrics
    const currentMetrics = productionMonitor.getCurrentMetrics();
    const activeAlerts = productionMonitor.getActiveAlerts();
    
    // Quick health indicators
    const errorRate = currentMetrics?.system?.errorRate || 0;
    const isHealthy = errorRate < 5 && memoryPercent < 90 && activeAlerts.length === 0;
    
    const healthData = {
      ok: true,
      status: isHealthy ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      uptime,
      memory: {
        used: Math.round(memUsage.heapUsed / 1024 / 1024),
        total: Math.round(memUsage.heapTotal / 1024 / 1024),
        percent: memoryPercent
      },
      metrics: {
        errorRate: Math.round(errorRate * 100) / 100,
        avgResponseTime: currentMetrics?.requests?.avgResponseTime || 0,
        totalRequests: currentMetrics?.requests?.total || 0
      },
      alerts: {
        active: activeAlerts.length,
        critical: activeAlerts.filter(a => a.severity === 'critical').length
      },
      services: {
        openai: currentMetrics?.apis?.openai?.failures === 0 ? 'healthy' : 'degraded',
        resend: currentMetrics?.apis?.resend?.deliveryRate > 90 ? 'healthy' : 'degraded'
      }
    };
    
    requestLogger.info('Health check completed', {
      status: healthData.status,
      errorRate: healthData.metrics.errorRate,
      memoryPercent,
      activeAlerts: activeAlerts.length
    });
    
    // Return appropriate status code
    const statusCode = isHealthy ? 200 : 503;
    res.status(statusCode).json(healthData);
    
  } catch (error) {
    requestLogger.error('Health check failed', error as Error);
    
    res.status(503).json({
      ok: false,
      status: 'unhealthy',
      error: 'Health check failed',
      timestamp: new Date().toISOString()
    });
  }
}

export default withBenchBotMonitoring(handler, '/api/health');

