/**
 * Ad Performance by Channel API
 *
 * GET /api/data/ad-performance-by-channel
 *
 * Returns aggregated ad metrics grouped by channel (Google Ads, Meta Ads, etc.)
 * from normalized_metrics_unified.
 */
import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

const logger = createLogger("ad-performance-by-channel-api");

interface ChannelPerformance {
  channel: string;
  spend: string;
  clicks: string;
  conversions: string;
  cpa: string;
  roas: string;
  ctr: string;
  spendPercent: number;
}

interface ChannelPerformanceResponse {
  channels: ChannelPerformance[];
  totalSpend: string;
  topChannel: string | null;
}

// Map database channel names to display names
const CHANNEL_DISPLAY_NAMES: Record<string, string> = {
  google_ads: "Google Ads",
  meta_ads: "Meta Ads",
  facebook_ads: "Meta Ads",
  instagram_ads: "Meta Ads",
  linkedin_ads: "LinkedIn Ads",
  tiktok_ads: "TikTok Ads",
  bing_ads: "Bing Ads",
  pinterest_ads: "Pinterest Ads",
  snapchat_ads: "Snapchat Ads",
  reddit_ads: "Reddit Ads",
  amazon_ads: "Amazon Ads",
  twitter_ads: "Twitter Ads",
};

const getDisplayName = (channel: string): string => {
  const normalized = channel.toLowerCase().replace(/\s+/g, "_");
  return CHANNEL_DISPLAY_NAMES[normalized] || channel;
};

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { orgId } = await authenticateApiRequest(req);

    // Query last 30 days of metrics grouped by channel
    const channelData = await withPgClient(async client => {
      const result = await client.query<{
        channel: string;
        spend: string;
        impressions: string;
        clicks: string;
        conversions: string;
        revenue: string;
      }>(
        `SELECT
           COALESCE(channel, 'Unknown') AS channel,
           COALESCE(SUM(spend), 0) AS spend,
           COALESCE(SUM(impressions), 0) AS impressions,
           COALESCE(SUM(clicks), 0) AS clicks,
           COALESCE(SUM(conversions), 0) AS conversions,
           COALESCE(SUM(revenue), 0) AS revenue
         FROM normalized_metrics_unified
         WHERE org_id = $1
           AND day >= CURRENT_DATE - INTERVAL '30 days'
         GROUP BY channel
         ORDER BY SUM(spend) DESC NULLS LAST`,
        [orgId]
      );
      return result.rows;
    });

    // Calculate totals for percentage calculation
    const totalSpend = channelData.reduce(
      (sum, row) => sum + Number(row.spend),
      0
    );

    // Transform data for response
    const channels: ChannelPerformance[] = channelData
      .filter(row => Number(row.spend) > 0) // Only include channels with spend
      .map(row => {
        const spend = Number(row.spend) || 0;
        const impressions = Number(row.impressions) || 0;
        const clicks = Number(row.clicks) || 0;
        const conversions = Number(row.conversions) || 0;
        const revenue = Number(row.revenue) || 0;

        const cpa = conversions > 0 ? spend / conversions : 0;
        const roas = spend > 0 ? revenue / spend : 0;
        const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
        const spendPercent = totalSpend > 0 ? (spend / totalSpend) * 100 : 0;

        return {
          channel: getDisplayName(row.channel),
          spend: `$${spend.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`,
          clicks: clicks.toLocaleString(),
          conversions: conversions.toLocaleString(),
          cpa: `$${cpa.toFixed(2)}`,
          roas: `${roas.toFixed(2)}x`,
          ctr: `${ctr.toFixed(2)}%`,
          spendPercent: Math.round(spendPercent),
        };
      });

    // Merge channels with same display name (e.g., facebook_ads + instagram_ads → Meta Ads)
    const mergedChannels = channels.reduce((acc, channel) => {
      const existing = acc.find(c => c.channel === channel.channel);
      if (existing) {
        // Re-aggregate - this is a simple case, in production you'd want to track raw numbers
        const existingSpend = parseFloat(existing.spend.replace(/[$,]/g, ""));
        const newSpend = parseFloat(channel.spend.replace(/[$,]/g, ""));
        existing.spend = `$${(existingSpend + newSpend).toLocaleString()}`;
        existing.spendPercent += channel.spendPercent;
      } else {
        acc.push({ ...channel });
      }
      return acc;
    }, [] as ChannelPerformance[]);

    const responseData: ChannelPerformanceResponse = {
      channels: mergedChannels,
      totalSpend: `$${totalSpend.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`,
      topChannel: mergedChannels.length > 0 ? mergedChannels[0].channel : null,
    };

    logger.info("Ad performance by channel returned", {
      context: {
        orgId,
        channelCount: mergedChannels.length,
        totalSpend,
      },
    });

    res.status(200).json({ ok: true, data: responseData });
  } catch (error) {
    logger.error(
      "Error fetching ad performance by channel:",
      error instanceof Error ? error : undefined
    );
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
