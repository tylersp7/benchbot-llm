import { NextApiRequest, NextApiResponse } from 'next';
import { authenticateApiRequest } from '@/lib/server/auth';
import { withPgClient } from '@/lib/server/db';
import { createLogger } from '@/lib/logger';

const logger = createLogger('dashboard-auto-generate');

interface AutoGenerateRequestBody {
  // In the future, this might take more explicit hints from the frontend
  // For now, it relies on org_id to fetch onboarding answers and connections
}

interface DashboardConfig {
  mode: 'essentials' | 'pro';
  widgets: Array<{ id: string; position: number; config?: Record<string, any> }>;
  kpis: string[];
  industry: string;
  geo: string;
  data_sources: string[];
}

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const { orgId, userId } = await authenticateApiRequest(req);

    logger.info(`Auto-generating dashboard for org: ${orgId}`);

    // 1. Fetch onboarding answers from user_onboarding_answers table
    const { rows: onboardingRows } = await withPgClient(async (client) => {
      return client.query(
        `SELECT industry, geography, goals, experience_level
         FROM user_onboarding_answers
         WHERE org_id = $1
         LIMIT 1`,
        [orgId]
      );
    });

    // Use onboarding data if available, otherwise use defaults
    const onboardingAnswers = onboardingRows[0] || {};
    // Default to essentials tier for now (plan_tier could be added to orgs table later)
    const planTier: 'essentials' | 'pro' = 'essentials';

    // 2. Fetch connected data sources
    const { rows: connectionRows } = await withPgClient(async (client) => {
      return client.query(
        `SELECT p.code as provider_code
         FROM org_provider_connections opc
         JOIN providers p ON opc.provider_id = p.id
         WHERE opc.org_id = $1 AND opc.status = 'active'`,
        [orgId]
      );
    });

    const connectedProviders = connectionRows.map(row => row.provider_code);

    // 3. Implement dynamic logic for widget and KPI selection
    const selectedWidgets: DashboardConfig['widgets'] = [];
    const selectedKpis: string[] = [];
    let widgetPosition = 1;

    // Always include a core performance overview
    selectedWidgets.push({ id: 'ad_performance_overview', position: widgetPosition++ });
    selectedKpis.push('Spend', 'Clicks');

    // Goals-based KPI refinement
    const goals = (onboardingAnswers?.goals || []) as string[];
    const goalLower = goals.map(g => g.toLowerCase());
    
    if (goalLower.some(g => g.includes('revenue') || g.includes('roas'))) {
      selectedKpis.push('Revenue', 'ROAS');
    } else if (goalLower.some(g => g.includes('lead') || g.includes('cost'))) {
      selectedKpis.push('Leads', 'CPL', 'Conversions');
    } else {
      // Default fallback
      selectedKpis.push('Conversions', 'CPA');
    }

    if (planTier === 'essentials') {
      // Essentials: Simplified forecast and recommendations
      selectedWidgets.push({ id: 'simplified_forecast', position: widgetPosition++ });
      selectedWidgets.push({ id: 'simplified_recommendations', position: widgetPosition++ });
    } else { // Pro tier
      // Pro: Detailed forecast, geo map, and potentially more
      selectedWidgets.push({ id: 'detailed_forecast', position: widgetPosition++ });
      selectedWidgets.push({ id: 'geo_map', position: widgetPosition++ });
      selectedKpis.push('CTR', 'CPC'); // Add secondary metrics for Pro
    }

    // Add widgets based on connected data providers
    if (connectedProviders.includes('google_ads') || connectedProviders.includes('meta_ads')) {
      if (!selectedWidgets.some(w => w.id === 'ad_performance_by_channel')) {
        selectedWidgets.push({ id: 'ad_performance_by_channel', position: widgetPosition++ });
      }
    }
    if (connectedProviders.includes('ga4') || connectedProviders.includes('gsc')) {
      if (!selectedWidgets.some(w => w.id === 'website_traffic_summary')) {
        selectedWidgets.push({ id: 'website_traffic_summary', position: widgetPosition++ });
        if (!selectedKpis.includes('Sessions')) selectedKpis.push('Sessions', 'Bounce Rate');
      }
    }
    if (connectedProviders.includes('shopify')) {
      if (!selectedWidgets.some(w => w.id === 'ecommerce_sales_trend')) {
        selectedWidgets.push({ id: 'ecommerce_sales_trend', position: widgetPosition++ });
        if (!selectedKpis.includes('Orders')) selectedKpis.push('Orders');
      }
    }

    // Industry-specific logic
    const industry = (onboardingAnswers?.industry || 'general').toLowerCase();
    
    if (industry.includes('ecom') || industry.includes('retail')) {
      if (!selectedWidgets.some(w => w.id === 'product_performance')) {
        selectedWidgets.push({ id: 'product_performance', position: widgetPosition++ });
      }
      if (!selectedKpis.includes('Revenue')) selectedKpis.push('Revenue');
    } else if (industry.includes('service') || industry.includes('b2b') || industry.includes('consulting')) {
      // For service businesses, ensure Leads/CPL are top of mind
      if (!selectedKpis.includes('Leads')) selectedKpis.push('Leads', 'CPL');
    }

    const generatedConfig: DashboardConfig = {
      mode: planTier,
      widgets: selectedWidgets,
      kpis: [...new Set(selectedKpis)], // Remove duplicates
      industry: onboardingAnswers?.industry || 'general',
      geo: onboardingAnswers?.geography || 'national',
      data_sources: connectedProviders,
    };

    // Save the generated configuration to the database
    await withPgClient(async (client) => {
      await client.query(
        `INSERT INTO public.dashboard_configs (org_id, config)
         VALUES ($1, $2)
         ON CONFLICT (org_id) DO UPDATE SET
           config = EXCLUDED.config,
           updated_at = NOW()
         RETURNING id`,
        [orgId, generatedConfig]
      );
    });

    logger.info('Dashboard auto-generation complete and configuration saved', { context: { generatedConfig } });

    res.status(200).json({ ok: true, data: generatedConfig });
  } catch (error) {
    logger.error('Error during dashboard auto-generation:', error instanceof Error ? error : undefined, { context: req.body });
    const message = error instanceof Error ? error.message : 'An unexpected error occurred';
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
