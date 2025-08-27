"""
Advanced data validation and preprocessing for marketing performance data.
Handles data quality issues, outlier detection, and data enrichment.
"""
import pandas as pd
import numpy as np
from typing import Dict, List, Optional, Tuple, Any
from datetime import datetime, timedelta
import logging
from benchbot_exceptions import CSVValidationError, DataProcessingError

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class DataQualityChecker:
    """Comprehensive data quality validation for marketing data."""
    
    def __init__(self):
        self.required_columns = ["Date", "Spend", "Impressions", "Clicks", "Leads", "Conversions"]
        self.optional_columns = ["Channel", "Campaign", "Ad_Group", "Device", "Geography"]
        self.numeric_columns = ["Spend", "Impressions", "Clicks", "Leads", "Conversions"]
    
    def validate_and_clean(self, df: pd.DataFrame) -> Tuple[pd.DataFrame, Dict[str, Any]]:
        """
        Comprehensive validation and cleaning of marketing data.
        Returns cleaned DataFrame and quality report.
        """
        quality_report = {
            "original_rows": len(df),
            "issues_found": [],
            "fixes_applied": [],
            "data_quality_score": 0.0
        }
        
        # 1. Validate structure
        df_clean = self._validate_structure(df, quality_report)
        
        # 2. Clean and validate dates
        df_clean = self._clean_dates(df_clean, quality_report)
        
        # 3. Clean numeric data
        df_clean = self._clean_numeric_data(df_clean, quality_report)
        
        # 4. Add default channel if missing
        df_clean = self._ensure_channel_column(df_clean, quality_report)
        
        # 5. Calculate derived metrics
        df_clean = self._calculate_derived_metrics(df_clean, quality_report)
        
        # 6. Detect and handle outliers
        df_clean = self._handle_outliers(df_clean, quality_report)
        
        # 7. Validate business logic
        df_clean = self._validate_business_logic(df_clean, quality_report)
        
        # 8. Calculate quality score
        quality_report["cleaned_rows"] = len(df_clean)
        quality_report["data_quality_score"] = self._calculate_quality_score(quality_report)
        
        logger.info(f"Data validation complete. Quality score: {quality_report['data_quality_score']:.1f}%")
        
        return df_clean, quality_report
    
    def _validate_structure(self, df: pd.DataFrame, report: Dict) -> pd.DataFrame:
        """Validate required columns are present."""
        missing_columns = [col for col in self.required_columns if col not in df.columns]
        
        if missing_columns:
            raise CSVValidationError(
                f"Missing required columns: {', '.join(missing_columns)}",
                missing_columns=missing_columns
            )
        
        # Check for completely empty columns
        empty_columns = [col for col in df.columns if df[col].isna().all()]
        if empty_columns:
            report["issues_found"].append(f"Empty columns: {', '.join(empty_columns)}")
            df = df.drop(columns=empty_columns)
            report["fixes_applied"].append(f"Removed empty columns: {', '.join(empty_columns)}")
        
        return df
    
    def _clean_dates(self, df: pd.DataFrame, report: Dict) -> pd.DataFrame:
        """Clean and validate date column."""
        try:
            df["Date"] = pd.to_datetime(df["Date"], errors='coerce')
            
            # Check for invalid dates
            invalid_dates = df["Date"].isna().sum()
            if invalid_dates > 0:
                report["issues_found"].append(f"{invalid_dates} rows with invalid dates")
                # Remove rows with invalid dates
                df = df.dropna(subset=["Date"])
                report["fixes_applied"].append(f"Removed {invalid_dates} rows with invalid dates")
            
            # Check date range (should be within last 2 years)
            two_years_ago = datetime.now() - timedelta(days=730)
            old_dates = df[df["Date"] < two_years_ago]
            if len(old_dates) > 0:
                report["issues_found"].append(f"{len(old_dates)} rows with dates older than 2 years")
            
            # Sort by date
            df = df.sort_values("Date")
            
        except Exception as e:
            raise DataProcessingError(f"Date validation failed: {str(e)}", "date_cleaning")
        
        return df
    
    def _clean_numeric_data(self, df: pd.DataFrame, report: Dict) -> pd.DataFrame:
        """Clean and validate numeric columns."""
        for col in self.numeric_columns:
            if col not in df.columns:
                continue
            
            original_values = len(df)
            
            # Convert to numeric, coerce errors to NaN
            df[col] = pd.to_numeric(df[col], errors='coerce')
            
            # Count NaN values after conversion
            nan_values = df[col].isna().sum()
            if nan_values > 0:
                report["issues_found"].append(f"{col}: {nan_values} non-numeric values")
                # Fill NaN with 0 for spend/impression metrics
                df[col] = df[col].fillna(0)
                report["fixes_applied"].append(f"{col}: Replaced {nan_values} invalid values with 0")
            
            # Check for negative values (should not be negative in most cases)
            negative_values = (df[col] < 0).sum()
            if negative_values > 0:
                report["issues_found"].append(f"{col}: {negative_values} negative values")
                df.loc[df[col] < 0, col] = 0
                report["fixes_applied"].append(f"{col}: Set {negative_values} negative values to 0")
        
        return df
    
    def _ensure_channel_column(self, df: pd.DataFrame, report: Dict) -> pd.DataFrame:
        """Ensure Channel column exists, add default if missing."""
        if "Channel" not in df.columns:
            df["Channel"] = "All"
            report["fixes_applied"].append("Added default 'Channel' column")
        else:
            # Fill empty channel values
            empty_channels = df["Channel"].isna().sum()
            if empty_channels > 0:
                df["Channel"] = df["Channel"].fillna("Unknown")
                report["fixes_applied"].append(f"Filled {empty_channels} empty channel values with 'Unknown'")
        
        return df
    
    def _calculate_derived_metrics(self, df: pd.DataFrame, report: Dict) -> pd.DataFrame:
        """Calculate CTR, CVR, CPL, CPA if not present."""
        # Calculate CTR (Click-Through Rate)
        df["CTR"] = np.where(df["Impressions"] > 0, df["Clicks"] / df["Impressions"], 0)
        
        # Calculate CVR (Conversion Rate)
        df["CVR"] = np.where(df["Clicks"] > 0, df["Conversions"] / df["Clicks"], 0)
        
        # Calculate CPL (Cost Per Lead)
        df["CPL"] = np.where(df["Leads"] > 0, df["Spend"] / df["Leads"], 0)
        
        # Calculate CPA (Cost Per Acquisition)
        df["CPA"] = np.where(df["Conversions"] > 0, df["Spend"] / df["Conversions"], 0)
        
        # Add week and month for time-based analysis
        df["Week"] = df["Date"].dt.isocalendar().week
        df["Month"] = df["Date"].dt.month
        df["Weekday"] = df["Date"].dt.day_name()
        
        report["fixes_applied"].append("Calculated derived metrics: CTR, CVR, CPL, CPA, Week, Month")
        
        return df
    
    def _handle_outliers(self, df: pd.DataFrame, report: Dict) -> pd.DataFrame:
        """Detect and handle statistical outliers."""
        outliers_found = []
        
        for col in ["Spend", "CPL", "CPA"]:  # Focus on cost metrics
            if col not in df.columns or df[col].sum() == 0:
                continue
            
            # Use IQR method to detect outliers
            Q1 = df[col].quantile(0.25)
            Q3 = df[col].quantile(0.75)
            IQR = Q3 - Q1
            
            # Define outlier bounds (more conservative for marketing data)
            lower_bound = Q1 - 2 * IQR  # Usually not applicable for cost metrics
            upper_bound = Q3 + 3 * IQR  # 3x IQR for cost metrics
            
            outliers = df[(df[col] < lower_bound) | (df[col] > upper_bound)]
            
            if len(outliers) > 0:
                outliers_found.append(f"{col}: {len(outliers)} outliers detected")
                
                # Cap outliers instead of removing (preserve data)
                df.loc[df[col] > upper_bound, col] = upper_bound
                report["fixes_applied"].append(f"{col}: Capped {len(outliers)} outliers to {upper_bound:.2f}")
        
        if outliers_found:
            report["issues_found"].extend(outliers_found)
        
        return df
    
    def _validate_business_logic(self, df: pd.DataFrame, report: Dict) -> pd.DataFrame:
        """Validate business logic constraints."""
        logic_issues = []
        
        # Clicks cannot exceed Impressions
        invalid_ctr = df[df["Clicks"] > df["Impressions"]]
        if len(invalid_ctr) > 0:
            logic_issues.append(f"{len(invalid_ctr)} rows where Clicks > Impressions")
            # Fix: Set clicks to impressions
            df.loc[df["Clicks"] > df["Impressions"], "Clicks"] = df["Impressions"]
            report["fixes_applied"].append(f"Fixed {len(invalid_ctr)} rows where Clicks > Impressions")
        
        # Conversions cannot exceed Clicks
        invalid_cvr = df[df["Conversions"] > df["Clicks"]]
        if len(invalid_cvr) > 0:
            logic_issues.append(f"{len(invalid_cvr)} rows where Conversions > Clicks")
            # Fix: Set conversions to clicks
            df.loc[df["Conversions"] > df["Clicks"], "Conversions"] = df["Clicks"]
            report["fixes_applied"].append(f"Fixed {len(invalid_cvr)} rows where Conversions > Clicks")
        
        # Leads typically shouldn't exceed Clicks (though possible in some attribution models)
        high_lead_ratio = df[df["Leads"] > df["Clicks"] * 1.5]  # Allow 50% tolerance
        if len(high_lead_ratio) > 0:
            logic_issues.append(f"{len(high_lead_ratio)} rows where Leads > 1.5x Clicks (review attribution)")
        
        if logic_issues:
            report["issues_found"].extend(logic_issues)
        
        return df
    
    def _calculate_quality_score(self, report: Dict) -> float:
        """Calculate overall data quality score (0-100)."""
        base_score = 100.0
        
        # Deduct points for issues
        issues_penalty = min(len(report["issues_found"]) * 5, 30)  # Max 30 points for issues
        
        # Deduct points for data loss
        if report["original_rows"] > 0:
            data_loss_penalty = ((report["original_rows"] - report["cleaned_rows"]) / report["original_rows"]) * 20
        else:
            data_loss_penalty = 0
        
        # Bonus for successful fixes
        fixes_bonus = min(len(report["fixes_applied"]) * 2, 10)  # Max 10 bonus points
        
        quality_score = max(base_score - issues_penalty - data_loss_penalty + fixes_bonus, 0)
        
        return round(quality_score, 1)


def validate_and_enrich_data(df: pd.DataFrame) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    """Main function to validate and enrich marketing data."""
    validator = DataQualityChecker()
    return validator.validate_and_clean(df)


def get_data_summary(df: pd.DataFrame) -> Dict[str, Any]:
    """Generate summary statistics for validated data."""
    summary = {
        "date_range": {
            "start": df["Date"].min().strftime("%Y-%m-%d") if not df.empty else None,
            "end": df["Date"].max().strftime("%Y-%m-%d") if not df.empty else None,
            "days": int((df["Date"].max() - df["Date"].min()).days) if not df.empty else 0
        },
        "channels": int(df["Channel"].nunique()) if "Channel" in df.columns else 0,
        "total_rows": int(len(df)),
        "metrics": {
            "total_spend": float(df["Spend"].sum()),
            "total_impressions": int(df["Impressions"].sum()),
            "total_clicks": int(df["Clicks"].sum()),
            "total_leads": int(df["Leads"].sum()),
            "total_conversions": int(df["Conversions"].sum()),
            "avg_ctr": float(df["CTR"].mean()) if "CTR" in df.columns else 0.0,
            "avg_cvr": float(df["CVR"].mean()) if "CVR" in df.columns else 0.0,
        }
    }
    
    return summary