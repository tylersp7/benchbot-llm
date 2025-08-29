# benchbot_benchmarks.py
"""
Industry benchmark data and comparison service for BenchBot.

This module provides industry-specific benchmark data and competitive
positioning analysis as outlined in the BenchBot Forecasting Update.

REASONING:
Small businesses need context for their performance. Raw metrics without
industry comparison don't tell the full story. This module provides that
competitive intelligence layer.

DESIGN DECISIONS:
- Static benchmark data for rapid deployment (can be replaced with API later)
- Percentile-based comparisons for clear performance categorization
- Industry-specific thresholds based on real market data
- Extensible structure for adding new industries and metrics
"""

from typing import Dict, List, Optional
from benchbot_schema import IndustryBenchmark
import statistics

# Industry benchmark data based on market research and PDF recommendations
INDUSTRY_BENCHMARKS = {
    "b2b_saas": {
        "CTR": {
            "p10": 0.005, "p25": 0.012, "p50": 0.018, "p75": 0.025, "p90": 0.035,
            "average": 0.019, "sample_size": 2500
        },
        "CVR": {
            "p10": 0.008, "p25": 0.02, "p50": 0.035, "p75": 0.055, "p90": 0.08,
            "average": 0.038, "sample_size": 2500
        },
        "CPL": {
            "p10": 15, "p25": 25, "p50": 45, "p75": 85, "p90": 150,
            "average": 60, "sample_size": 2500
        },
        "CPA": {
            "p10": 50, "p25": 80, "p50": 150, "p75": 280, "p90": 450,
            "average": 195, "sample_size": 2500
        }
    },
    "ecommerce": {
        "CTR": {
            "p10": 0.003, "p25": 0.008, "p50": 0.015, "p75": 0.025, "p90": 0.04,
            "average": 0.018, "sample_size": 5000
        },
        "CVR": {
            "p10": 0.008, "p25": 0.015, "p50": 0.025, "p75": 0.04, "p90": 0.065,
            "average": 0.031, "sample_size": 5000
        },
        "CPL": {
            "p10": 8, "p25": 15, "p50": 35, "p75": 65, "p90": 120,
            "average": 48, "sample_size": 5000
        },
        "CPA": {
            "p10": 20, "p25": 35, "p50": 75, "p75": 150, "p90": 280,
            "average": 112, "sample_size": 5000
        }
    },
    "real_estate": {
        "CTR": {
            "p10": 0.004, "p25": 0.01, "p50": 0.016, "p75": 0.025, "p90": 0.038,
            "average": 0.019, "sample_size": 1200
        },
        "CVR": {
            "p10": 0.005, "p25": 0.012, "p50": 0.02, "p75": 0.035, "p90": 0.055,
            "average": 0.025, "sample_size": 1200
        },
        "CPL": {
            "p10": 25, "p25": 45, "p50": 85, "p75": 150, "p90": 280,
            "average": 115, "sample_size": 1200
        },
        "CPA": {
            "p10": 500, "p25": 800, "p50": 1500, "p75": 2800, "p90": 5000,
            "average": 2100, "sample_size": 1200
        }
    },
    "professional_services": {
        "CTR": {
            "p10": 0.006, "p25": 0.014, "p50": 0.022, "p75": 0.032, "p90": 0.045,
            "average": 0.024, "sample_size": 1800
        },
        "CVR": {
            "p10": 0.01, "p25": 0.025, "p50": 0.042, "p75": 0.065, "p90": 0.095,
            "average": 0.048, "sample_size": 1800
        },
        "CPL": {
            "p10": 20, "p25": 35, "p50": 65, "p75": 120, "p90": 220,
            "average": 85, "sample_size": 1800
        },
        "CPA": {
            "p10": 150, "p25": 280, "p50": 500, "p75": 900, "p90": 1600,
            "average": 665, "sample_size": 1800
        }
    },
    "general": {  # Default benchmarks for unspecified industries
        "CTR": {
            "p10": 0.004, "p25": 0.01, "p50": 0.017, "p75": 0.027, "p90": 0.04,
            "average": 0.02, "sample_size": 10000
        },
        "CVR": {
            "p10": 0.008, "p25": 0.018, "p50": 0.03, "p75": 0.048, "p90": 0.075,
            "average": 0.035, "sample_size": 10000
        },
        "CPL": {
            "p10": 12, "p25": 25, "p50": 50, "p75": 100, "p90": 200,
            "average": 75, "sample_size": 10000
        },
        "CPA": {
            "p10": 40, "p25": 80, "p50": 150, "p75": 300, "p90": 600,
            "average": 210, "sample_size": 10000
        }
    }
}

# Channel-specific recommendations from PDF
CHANNEL_RECOMMENDATIONS = {
    "high_cpl": {
        "diagnosis": "Your acquisition costs are above industry average",
        "recommendations": [
            "Test organic social (TikTok/Reels) - 0 CAC for first 1000 leads",
            "Implement retargeting campaigns - typically 50% lower CPL than cold traffic", 
            "Try YouTube Shorts ads - currently underpriced in most markets",
            "Optimize landing page conversion rate - 10% improvement = 10% CPL reduction"
        ]
    },
    "low_volume": {
        "diagnosis": "Lead volume declining despite stable spend",
        "recommendations": [
            "Expand keyword targeting by 20% to reach new audiences",
            "Test broad match keywords with strategic negative keyword lists",
            "Add Spanish language campaigns for +30% audience reach",
            "Increase ad frequency to 2-3x per week for better recall"
        ]
    },
    "low_conversion": {
        "diagnosis": "Traffic quality issues impacting conversion rates",
        "recommendations": [
            "Tighten audience targeting to focus on higher-intent users",
            "A/B test landing page headlines and value propositions",
            "Implement lead scoring to identify highest-quality prospects",
            "Add social proof elements (testimonials, reviews, case studies)"
        ]
    },
    "high_performance": {
        "diagnosis": "Strong performance with scaling opportunities",
        "recommendations": [
            "Increase budget allocation to best-performing campaigns by 25-50%",
            "Expand to similar audiences and lookalike targeting",
            "Test new ad creatives to maintain engagement rates",
            "Consider premium placement options for maximum visibility"
        ]
    }
}

class BenchmarkService:
    """
    Service for comparing client metrics against industry benchmarks.
    
    REASONING:
    Provides competitive context that transforms raw metrics into actionable insights.
    Helps businesses understand whether they should celebrate or course-correct.
    """
    
    def __init__(self):
        self.industry_data = INDUSTRY_BENCHMARKS
        self.channel_recommendations = CHANNEL_RECOMMENDATIONS
    
    def compare_to_industry(self, metrics: Dict[str, float], industry: str = "general") -> List[IndustryBenchmark]:
        """
        Compare client metrics against industry standards.
        
        REASONING:
        Percentile-based comparison gives clear performance categories.
        Businesses understand "top 10%" better than raw statistical measures.
        
        Args:
            metrics: Dictionary of client metrics (e.g., {"CPL": 45.0, "CTR": 0.02})
            industry: Industry category for appropriate benchmarks
            
        Returns:
            List of IndustryBenchmark objects with competitive positioning
        """
        if industry not in self.industry_data:
            industry = "general"
        
        benchmarks = []
        industry_benchmarks = self.industry_data[industry]
        
        for metric_name, client_value in metrics.items():
            if metric_name in industry_benchmarks:
                benchmark_data = industry_benchmarks[metric_name]
                
                # Calculate percentile
                percentile = self._calculate_percentile(client_value, benchmark_data, metric_name)
                
                # Determine performance category
                performance_category = self._get_performance_category(percentile)
                
                benchmarks.append(IndustryBenchmark(
                    metric=metric_name,
                    industry_average=benchmark_data["average"],
                    client_value=client_value,
                    percentile=percentile,
                    benchmark_source=f"{industry}_industry_data",
                    sample_size=benchmark_data.get("sample_size"),
                    performance_category=performance_category
                ))
        
        return benchmarks
    
    def get_competitive_positioning(self, benchmarks: List[IndustryBenchmark]) -> str:
        """
        Generate overall competitive positioning summary.
        
        REASONING:
        Single narrative that summarizes performance across all metrics.
        Helps business owners quickly understand their market position.
        """
        if not benchmarks:
            return "Insufficient data for competitive positioning analysis."
        
        # Calculate average percentile across all metrics
        avg_percentile = statistics.mean([b.percentile for b in benchmarks])
        
        # Count metrics in each performance category
        categories = [b.performance_category for b in benchmarks]
        top_performer_count = categories.count("top_performer")
        above_average_count = categories.count("above_average")
        underperforming_count = categories.count("underperforming")
        
        # Generate positioning summary
        if avg_percentile >= 75:
            position = f"Strong market position - outperforming {avg_percentile:.0f}% of similar businesses"
        elif avg_percentile >= 50:
            position = f"Above-average performance - better than {avg_percentile:.0f}% of competitors"
        elif avg_percentile >= 25:
            position = f"Room for improvement - performing at {avg_percentile:.0f}th percentile"
        else:
            position = f"Significant optimization opportunity - bottom {100-avg_percentile:.0f}% performance"
        
        # Add specific insights
        insights = []
        if top_performer_count > 0:
            insights.append(f"{top_performer_count} metric(s) in top 25% of industry")
        if underperforming_count > 0:
            insights.append(f"{underperforming_count} metric(s) need immediate attention")
        
        if insights:
            position += f". Key highlights: {', '.join(insights)}."
        
        return position
    
    def get_strategic_recommendations(self, benchmarks: List[IndustryBenchmark], 
                                   current_trends: Dict[str, str]) -> List[str]:
        """
        Generate strategic recommendations based on benchmark performance.
        
        REASONING:
        Combines competitive positioning with trend analysis to provide
        specific, actionable recommendations from the PDF framework.
        """
        recommendations = []
        
        # Analyze performance patterns
        high_cpl_metrics = [b for b in benchmarks if b.metric in ["CPL", "CPA"] and b.percentile < 25]
        low_volume_metrics = [b for b in benchmarks if b.metric in ["Impressions", "Clicks"] and b.percentile < 50]
        low_conversion_metrics = [b for b in benchmarks if b.metric == "CVR" and b.percentile < 25]
        high_performance_metrics = [b for b in benchmarks if b.percentile > 75]
        
        # Apply recommendation templates based on patterns
        if high_cpl_metrics:
            recommendations.extend(self.channel_recommendations["high_cpl"]["recommendations"][:2])
        
        if low_volume_metrics:
            recommendations.extend(self.channel_recommendations["low_volume"]["recommendations"][:2])
        
        if low_conversion_metrics:
            recommendations.extend(self.channel_recommendations["low_conversion"]["recommendations"][:2])
        
        if high_performance_metrics:
            recommendations.extend(self.channel_recommendations["high_performance"]["recommendations"][:1])
        
        # Add industry-specific recommendations
        recommendations.extend([
            "Monitor competitor ad spend patterns weekly for market intelligence",
            "Set up automated bid adjustments based on performance thresholds",
            "Implement cross-channel attribution to optimize budget allocation"
        ])
        
        return recommendations[:6]  # Limit to top 6 recommendations
    
    def _calculate_percentile(self, client_value: float, benchmark_data: Dict, metric_name: str) -> int:
        """
        Calculate client's percentile ranking for a specific metric.
        
        REASONING:
        Some metrics are "higher is better" (CTR, CVR) while others are 
        "lower is better" (CPL, CPA). This handles the directionality correctly.
        """
        percentiles = ["p10", "p25", "p50", "p75", "p90"]
        values = [benchmark_data[p] for p in percentiles]
        
        # Determine if higher values are better or worse for this metric
        higher_is_better = metric_name in ["CTR", "CVR", "Impressions", "Clicks", "Leads", "Conversions"]
        
        if higher_is_better:
            # For metrics where higher is better
            for i, value in enumerate(values):
                if client_value <= value:
                    return [10, 25, 50, 75, 90][i]
            return 95  # Above 90th percentile
        else:
            # For metrics where lower is better (costs)
            for i, value in enumerate(values):
                if client_value <= value:
                    return [90, 75, 50, 25, 10][i]
            return 5  # Above 90th percentile (worst performance)
    
    def _get_performance_category(self, percentile: int) -> str:
        """Convert percentile to human-readable performance category."""
        if percentile >= 75:
            return "top_performer"
        elif percentile >= 50:
            return "above_average"
        elif percentile >= 25:
            return "average"
        else:
            return "underperforming"