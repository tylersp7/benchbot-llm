# benchbot_analytics.py - Enhanced analytics engine for BenchBot
"""
Module: benchbot_analytics
Purpose: Advanced analytics functions for campaign performance analysis
Dependencies: pandas, numpy, datetime, logging
Author: Claude Code
Last Modified: 2025-01-25

IMPLEMENTATION NOTES:
- Implements trend analysis with moving averages from new_benchbot
- Adds issue diagnosis for underperforming campaigns
- Provides platform comparison and competitive benchmarking
- Uses vectorized operations for performance

DESIGN DECISIONS:
- Separate module to keep benchbot_format.py focused on formatting
- Configurable thresholds for performance classification
- Returns structured data for easy integration with existing reports
- Graceful handling of missing data

PERFORMANCE CONSIDERATIONS:
- Vectorized pandas operations for efficiency
- Caches computed metrics in DataFrames
- Early filtering of irrelevant data
"""

import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from typing import Dict, List, Any, Tuple, Optional
import logging

logger = logging.getLogger(__name__)

class CampaignAnalyzer:
    """
    Advanced analytics for campaign performance with trend analysis and diagnostics.
    
    Integrates best practices from new_benchbot while maintaining compatibility
    with existing BenchBot architecture.
    """
    
    def __init__(self, df: pd.DataFrame):
        """
        Initialize analyzer with campaign data.
        
        Args:
            df: DataFrame with columns like Spend, Clicks, Conversions, Date, Channel
        """
        if df is None or df.empty:
            logger.warning("CampaignAnalyzer initialized with empty or None DataFrame.")
            self.data = pd.DataFrame() # Initialize with an empty DataFrame
        else:
            self.data = df.copy()
        self._prepare_data()
    
    def _prepare_data(self):
        """Prepare and clean data, calculate derived metrics"""
        # Ensure numeric columns
        numeric_cols = ['Spend', 'Impressions', 'Clicks', 'Leads', 'Conversions']
        for col in numeric_cols:
            if col in self.data.columns:
                self.data[col] = pd.to_numeric(self.data[col], errors='coerce').fillna(0)
        
        # Calculate derived metrics (avoid division by zero)
        self.data['CTR'] = np.where(
            self.data['Impressions'] > 0,
            (self.data['Clicks'] / self.data['Impressions']) * 100,
            0
        )
        self.data['CVR'] = np.where(
            self.data['Clicks'] > 0,
            (self.data['Conversions'] / self.data['Clicks']) * 100,
            0
        )
        self.data['CPL'] = np.where(
            self.data['Leads'] > 0,
            self.data['Spend'] / self.data['Leads'],
            0
        )
        self.data['CPA'] = np.where(
            self.data['Conversions'] > 0,
            self.data['Spend'] / self.data['Conversions'],
            0
        )
        
        # Calculate ROAS if Revenue exists
        if 'Revenue' in self.data.columns:
            self.data['Revenue'] = pd.to_numeric(self.data['Revenue'], errors='coerce').fillna(0)
            self.data['ROAS'] = np.where(
                self.data['Spend'] > 0,
                self.data['Revenue'] / self.data['Spend'],
                0
            )
        
        # Parse dates if present
        if 'Date' in self.data.columns:
            self.data['Date'] = pd.to_datetime(self.data['Date'], errors='coerce')
    
    def calculate_trends(self, window_days: int = 7) -> Dict[str, Any]:
        """
        Calculate performance trends using moving averages.
        
        Args:
            window_days: Number of days for moving average (default 7)
            
        Returns:
            Dict with trend direction, percentage change, and current metrics
        """
        if 'Date' not in self.data.columns:
            logger.warning("No Date column found for trend analysis")
            return {}
        
        # Group by date for trend analysis
        daily = self.data.groupby('Date').agg({
            'Spend': 'sum',
            'Clicks': 'sum',
            'Conversions': 'sum',
            'Impressions': 'sum',
            'Leads': 'sum'
        }).sort_index()
        
        if 'Revenue' in self.data.columns:
            daily['Revenue'] = self.data.groupby('Date')['Revenue'].sum()
            # Calculate daily ROAS
            daily['ROAS'] = np.where(
                daily['Spend'] > 0,
                daily['Revenue'] / daily['Spend'],
                0
            )
        
        # Calculate moving averages
        for col in daily.columns:
            daily[f'MA{window_days}_{col}'] = daily[col].rolling(window=window_days, min_periods=1).mean()
        
        # Determine trend direction (compare last week to previous week)
        if len(daily) >= window_days * 2:
            recent_period = daily.iloc[-window_days:]
            previous_period = daily.iloc[-window_days*2:-window_days]
            
            trends = {}
            for metric in ['Spend', 'Conversions', 'CTR', 'ROAS'] if 'ROAS' in daily.columns else ['Spend', 'Conversions']:
                if metric == 'CTR':
                    recent_val = (recent_period['Clicks'].sum() / max(recent_period['Impressions'].sum(), 1)) * 100
                    prev_val = (previous_period['Clicks'].sum() / max(previous_period['Impressions'].sum(), 1)) * 100
                elif metric in ['Spend', 'Conversions']:
                    recent_val = recent_period[metric].sum()
                    prev_val = previous_period[metric].sum()
                elif metric == 'ROAS':
                    recent_val = recent_period['Revenue'].sum() / max(recent_period['Spend'].sum(), 1)
                    prev_val = previous_period['Revenue'].sum() / max(previous_period['Spend'].sum(), 1)
                else:
                    continue
                
                change_pct = ((recent_val - prev_val) / max(prev_val, 0.01)) * 100 if prev_val > 0 else 0
                
                trends[metric] = {
                    'current': float(recent_val),
                    'previous': float(prev_val),
                    'change_pct': float(change_pct),
                    'direction': 'improving' if change_pct > 0 else 'declining' if change_pct < 0 else 'stable',
                    'trend_indicator': '↑' if change_pct > 5 else '↓' if change_pct < -5 else '→'
                }
            
            return {
                'period_days': window_days,
                'metrics': trends,
                'summary': self._generate_trend_summary(trends)
            }
        
        return {'message': 'Insufficient data for trend analysis'}
    
    def _generate_trend_summary(self, trends: Dict) -> str:
        """Generate human-readable trend summary"""
        summaries = []
        
        for metric, data in trends.items():
            if data['change_pct'] > 10:
                summaries.append(f"{metric} up {data['change_pct']:.1f}% {data['trend_indicator']}")
            elif data['change_pct'] < -10:
                summaries.append(f"{metric} down {abs(data['change_pct']):.1f}% {data['trend_indicator']}")
        
        if not summaries:
            return "Performance stable across all metrics →"
        
        return " | ".join(summaries[:3])  # Top 3 changes
    
    def diagnose_campaign_issues(self, threshold_ctr: float = 1.0, threshold_cvr: float = 2.0) -> List[Dict[str, Any]]:
        """
        Identify specific issues with underperforming campaigns.
        
        Args:
            threshold_ctr: Minimum acceptable CTR percentage
            threshold_cvr: Minimum acceptable conversion rate percentage
            
        Returns:
            List of campaigns with diagnosed issues
        """
        issues = []
        
        # Group by campaign if Campaign column exists, otherwise analyze overall
        if 'Campaign' in self.data.columns:
            grouped = self.data.groupby('Campaign').agg({
                'Spend': 'sum',
                'Clicks': 'sum',
                'Impressions': 'sum',
                'Conversions': 'sum',
                'Leads': 'sum'
            })
        else:
            # Analyze by Channel if no Campaign column
            if 'Channel' in self.data.columns:
                grouped = self.data.groupby('Channel').agg({
                    'Spend': 'sum',
                    'Clicks': 'sum',
                    'Impressions': 'sum',
                    'Conversions': 'sum',
                    'Leads': 'sum'
                })
            else:
                return []
        
        # Calculate metrics for each group
        grouped['CTR'] = (grouped['Clicks'] / grouped['Impressions'].replace(0, 1)) * 100
        grouped['CVR'] = (grouped['Conversions'] / grouped['Clicks'].replace(0, 1)) * 100
        grouped['CPA'] = grouped['Spend'] / grouped['Conversions'].replace(0, 1)
        
        # Diagnose issues
        for name, row in grouped.iterrows():
            if row['Spend'] < grouped['Spend'].quantile(0.1):
                continue  # Skip low-spend campaigns
            
            campaign_issues = []
            severity = 'low'
            
            # CTR issues
            if row['CTR'] < threshold_ctr:
                campaign_issues.append({
                    'type': 'Low CTR',
                    'value': f"{row['CTR']:.2f}%",
                    'recommendation': 'Review ad creative and targeting'
                })
                severity = 'high'
            
            # Conversion rate issues
            if row['CVR'] < threshold_cvr and row['Clicks'] > 10:
                campaign_issues.append({
                    'type': 'Low Conversion Rate',
                    'value': f"{row['CVR']:.2f}%",
                    'recommendation': 'Optimize landing page and offer'
                })
                severity = 'high' if severity != 'high' else 'critical'
            
            # High CPA issues
            avg_cpa = grouped['CPA'].replace([np.inf, -np.inf], np.nan).median()
            if pd.notna(avg_cpa) and row['CPA'] > avg_cpa * 1.5:
                campaign_issues.append({
                    'type': 'High CPA',
                    'value': f"${row['CPA']:.2f}",
                    'recommendation': 'Refine targeting or pause campaign'
                })
                severity = 'medium' if severity == 'low' else severity
            
            if campaign_issues:
                issues.append({
                    'name': str(name),
                    'spend': float(row['Spend']),
                    'issues': campaign_issues,
                    'severity': severity,
                    'priority_score': self._calculate_priority_score(row, severity)
                })
        
        # Sort by priority score (highest priority first)
        issues.sort(key=lambda x: x['priority_score'], reverse=True)
        
        return issues[:10]  # Return top 10 issues
    
    def _calculate_priority_score(self, row: pd.Series, severity: str) -> float:
        """Calculate priority score for issue resolution"""
        severity_weight = {'critical': 3, 'high': 2, 'medium': 1, 'low': 0.5}
        spend_weight = min(row['Spend'] / 1000, 10)  # Normalize spend impact
        return severity_weight.get(severity, 1) * spend_weight
    
    def get_platform_comparison(self) -> Dict[str, Any]:
        """
        Compare performance across different platforms/channels.
        
        Returns:
            Dict with platform performance metrics and best performer
        """
        if 'Channel' not in self.data.columns:
            return {}
        
        platform_metrics = self.data.groupby('Channel').agg({
            'Spend': 'sum',
            'Clicks': 'sum',
            'Impressions': 'sum',
            'Conversions': 'sum',
            'Leads': 'sum'
        })
        
        # Calculate derived metrics
        platform_metrics['CTR'] = (platform_metrics['Clicks'] / platform_metrics['Impressions'].replace(0, 1)) * 100
        platform_metrics['CVR'] = (platform_metrics['Conversions'] / platform_metrics['Clicks'].replace(0, 1)) * 100
        platform_metrics['CPA'] = platform_metrics['Spend'] / platform_metrics['Conversions'].replace(0, 1)
        
        if 'Revenue' in self.data.columns:
            revenue_by_channel = self.data.groupby('Channel')['Revenue'].sum()
            platform_metrics['ROAS'] = revenue_by_channel / platform_metrics['Spend'].replace(0, 1)
            best_metric = 'ROAS'
            best_platform = platform_metrics['ROAS'].idxmax()
        else:
            best_metric = 'Conversions'
            best_platform = platform_metrics['Conversions'].idxmax()
        
        # Convert to dict format
        comparison = {
            'platforms': {},
            'best_performer': {
                'platform': best_platform,
                'metric': best_metric,
                'value': float(platform_metrics.loc[best_platform, best_metric])
            }
        }
        
        for platform in platform_metrics.index:
            comparison['platforms'][platform] = {
                'spend': float(platform_metrics.loc[platform, 'Spend']),
                'conversions': int(platform_metrics.loc[platform, 'Conversions']),
                'ctr': float(platform_metrics.loc[platform, 'CTR']),
                'cpa': float(platform_metrics.loc[platform, 'CPA'])
            }
            if 'ROAS' in platform_metrics.columns:
                comparison['platforms'][platform]['roas'] = float(platform_metrics.loc[platform, 'ROAS'])
        
        return comparison
    
    def generate_optimization_recommendations(self) -> List[str]:
        """
        Generate specific, actionable optimization recommendations.
        
        Returns:
            List of prioritized recommendations
        """
        recommendations = []
        
        # Analyze overall metrics
        total_spend = self.data['Spend'].sum()
        total_conversions = self.data['Conversions'].sum()
        avg_ctr = self.data['CTR'].mean()
        avg_cvr = self.data['CVR'].mean()
        
        # CTR recommendations
        if avg_ctr < 1.0:
            recommendations.append("🎯 CTR below 1% - Test new ad creatives and refine audience targeting")
        elif avg_ctr > 3.0:
            recommendations.append("✅ Excellent CTR - Consider increasing budget for high-performing ads")
        
        # Conversion rate recommendations
        if avg_cvr < 2.0:
            recommendations.append("🔄 Low conversion rate - A/B test landing pages and optimize user flow")
        
        # Platform-specific recommendations
        platform_comp = self.get_platform_comparison()
        if platform_comp and 'platforms' in platform_comp:
            best = platform_comp['best_performer']['platform']
            recommendations.append(f"📈 Scale {best} campaigns - showing best {platform_comp['best_performer']['metric']}")
            
            # Find underperformers
            for platform, metrics in platform_comp['platforms'].items():
                if 'roas' in metrics and metrics['roas'] < 2.0 and metrics['spend'] > total_spend * 0.1:
                    recommendations.append(f"⚠️ Review {platform} campaigns - ROAS below 2x with significant spend")
        
        # Budget reallocation
        issues = self.diagnose_campaign_issues()
        if issues:
            high_priority_issues = [i for i in issues if i['severity'] in ['critical', 'high']]
            if high_priority_issues:
                wasted_spend = sum(i['spend'] for i in high_priority_issues[:3])
                recommendations.append(f"💰 Reallocate ${wasted_spend:,.0f} from underperforming campaigns")
        
        # Trend-based recommendations
        trends = self.calculate_trends()
        if trends and 'metrics' in trends:
            for metric, data in trends['metrics'].items():
                if metric == 'ROAS' and data['direction'] == 'declining' and data['change_pct'] < -10:
                    recommendations.append("📉 ROAS declining - Immediate campaign review needed")
                elif metric == 'Conversions' and data['direction'] == 'improving' and data['change_pct'] > 20:
                    recommendations.append("🚀 Conversions trending up - Capitalize on momentum with budget increase")
        
        return recommendations[:5]  # Return top 5 recommendations

# Helper functions for integration with existing BenchBot code
def analyze_campaign_performance(df: pd.DataFrame) -> Dict[str, Any]:
    """
    Main entry point for campaign analysis.
    
    Args:
        df: DataFrame with campaign data
        
    Returns:
        Dict with trends, issues, platform comparison, and recommendations
    """
    try:
        analyzer = CampaignAnalyzer(df)
        
        return {
            'trends': analyzer.calculate_trends(),
            'issues': analyzer.diagnose_campaign_issues(),
            'platform_comparison': analyzer.get_platform_comparison(),
            'recommendations': analyzer.generate_optimization_recommendations()
        }
    except Exception as e:
        logger.error(f"Campaign analysis failed: {e}")
        return {
            'error': str(e),
            'trends': {},
            'issues': [],
            'platform_comparison': {},
            'recommendations': ['Unable to generate recommendations due to data issues']
        }

def get_trend_indicators(df: pd.DataFrame) -> Dict[str, str]:
    """
    Quick helper to get trend indicators for main metrics.
    
    Returns dict like {'Spend': '↑', 'Conversions': '↓', 'CTR': '→'}
    """
    try:
        analyzer = CampaignAnalyzer(df)
        trends = analyzer.calculate_trends()
        
        if trends and 'metrics' in trends:
            return {
                metric: data['trend_indicator'] 
                for metric, data in trends['metrics'].items()
            }
    except Exception:
        pass
    
    return {}