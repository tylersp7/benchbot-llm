"""
Custom exceptions and error handling for BenchBot API.
Provides structured error responses for better debugging and user experience.
"""
from typing import Any, Dict, Optional
from fastapi import HTTPException
from pydantic import BaseModel


class BenchBotError(Exception):
    """Base exception for BenchBot-specific errors."""
    
    def __init__(self, message: str, error_code: str = "BENCHBOT_ERROR", details: Optional[Dict[str, Any]] = None):
        self.message = message
        self.error_code = error_code
        self.details = details or {}
        super().__init__(self.message)


class CSVValidationError(BenchBotError):
    """Raised when CSV data validation fails."""
    
    def __init__(self, message: str, missing_columns: Optional[list] = None, invalid_rows: Optional[list] = None):
        details = {}
        if missing_columns:
            details["missing_columns"] = missing_columns
        if invalid_rows:
            details["invalid_rows"] = invalid_rows[:10]  # Limit to first 10 invalid rows
        super().__init__(message, "CSV_VALIDATION_ERROR", details)


class DataProcessingError(BenchBotError):
    """Raised when data processing fails."""
    
    def __init__(self, message: str, processing_step: str):
        super().__init__(message, "DATA_PROCESSING_ERROR", {"step": processing_step})


class AIGenerationError(BenchBotError):
    """Raised when OpenAI report generation fails."""
    
    def __init__(self, message: str, model_response: Optional[str] = None):
        details = {"model_response": model_response} if model_response else {}
        super().__init__(message, "AI_GENERATION_ERROR", details)


class DataQualityError(BenchBotError):
    """Raised when data doesn't meet quality thresholds."""
    
    def __init__(self, message: str, quality_issues: Optional[list] = None):
        details = {"quality_issues": quality_issues} if quality_issues else {}
        super().__init__(message, "DATA_QUALITY_ERROR", details)


class InsufficientDataError(BenchBotError):
    """Raised when there's not enough data for analysis."""
    
    def __init__(self, message: str, data_count: int = 0, required_count: int = 0):
        details = {"data_count": data_count, "required_count": required_count}
        super().__init__(message, "INSUFFICIENT_DATA_ERROR", details)


class AIProviderError(BenchBotError):
    """Raised when a specific AI provider fails."""
    
    def __init__(self, message: str, provider: str, original_error: Optional[str] = None):
        details = {"provider": provider, "original_error": original_error}
        super().__init__(message, "AI_PROVIDER_ERROR", details)


class ChartGenerationError(BenchBotError):
    """Raised when chart generation fails."""
    
    def __init__(self, message: str, chart_type: Optional[str] = None):
        details = {"chart_type": chart_type} if chart_type else {}
        super().__init__(message, "CHART_GENERATION_ERROR", details)


class CacheError(BenchBotError):
    """Raised when cache operations fail."""
    
    def __init__(self, message: str, operation: Optional[str] = None):
        details = {"operation": operation} if operation else {}
        super().__init__(message, "CACHE_ERROR", details)


class PDFGenerationError(BenchBotError):
    """Raised when PDF generation fails."""
    
    def __init__(self, message: str, pdf_section: Optional[str] = None):
        details = {"section": pdf_section} if pdf_section else {}
        super().__init__(message, "PDF_GENERATION_ERROR", details)


class ErrorResponse(BaseModel):
    """Structured error response model."""
    error: bool = True
    error_code: str
    message: str
    details: Dict[str, Any] = {}
    suggestions: list[str] = []


def benchbot_exception_handler(error: BenchBotError) -> HTTPException:
    """Convert BenchBot exceptions to HTTP exceptions with structured responses."""
    
    status_code_map = {
        "CSV_VALIDATION_ERROR": 422,  # Unprocessable Entity
        "DATA_PROCESSING_ERROR": 500,  # Internal Server Error
        "DATA_QUALITY_ERROR": 422,    # Unprocessable Entity
        "INSUFFICIENT_DATA_ERROR": 422, # Unprocessable Entity
        "AI_GENERATION_ERROR": 503,   # Service Unavailable
        "AI_PROVIDER_ERROR": 503,     # Service Unavailable
        "PDF_GENERATION_ERROR": 500,  # Internal Server Error
        "CHART_GENERATION_ERROR": 500, # Internal Server Error
        "CACHE_ERROR": 500,           # Internal Server Error
        "BENCHBOT_ERROR": 500,        # Internal Server Error
    }
    
    suggestions_map = {
        "CSV_VALIDATION_ERROR": [
            "Ensure CSV has required columns: Date, Channel, Spend, Impressions, Clicks, Leads, Conversions",
            "Check that Date column uses YYYY-MM-DD format",
            "Verify numeric columns contain valid numbers"
        ],
        "DATA_PROCESSING_ERROR": [
            "Check if CSV contains sufficient data for analysis",
            "Ensure data spans at least 2 time periods for comparison"
        ],
        "DATA_QUALITY_ERROR": [
            "Review data for outliers or anomalies",
            "Ensure all metrics are within expected ranges",
            "Check for data completeness"
        ],
        "INSUFFICIENT_DATA_ERROR": [
            "Provide more data points for analysis",
            "Ensure data covers the required time period",
            "Check if filters are too restrictive"
        ],
        "AI_GENERATION_ERROR": [
            "Verify OPENAI_API_KEY is configured correctly",
            "Check if OpenAI service is available",
            "Try again in a few moments"
        ],
        "AI_PROVIDER_ERROR": [
            "Check API key configuration",
            "Verify provider service status",
            "Fallback to alternative provider"
        ],
        "PDF_GENERATION_ERROR": [
            "Ensure DejaVu fonts are available in backend/fonts/",
            "Check if matplotlib is properly configured"
        ],
        "CHART_GENERATION_ERROR": [
            "Verify matplotlib backend configuration",
            "Check data format for chart generation",
            "Ensure sufficient data for visualization"
        ],
        "CACHE_ERROR": [
            "Clear cache and retry",
            "Check cache service availability",
            "Verify cache configuration"
        ]
    }
    
    status_code = status_code_map.get(error.error_code, 500)
    suggestions = suggestions_map.get(error.error_code, [])
    
    error_response = ErrorResponse(
        error_code=error.error_code,
        message=error.message,
        details=error.details,
        suggestions=suggestions
    )
    
    raise HTTPException(
        status_code=status_code,
        detail=error_response.model_dump()
    )


def validate_csv_structure(df) -> None:
    """Validate CSV structure and content."""
    required_columns = ["Date", "Spend", "Impressions", "Clicks", "Leads", "Conversions"]
    missing_columns = [col for col in required_columns if col not in df.columns]
    
    if missing_columns:
        raise CSVValidationError(
            f"Missing required columns: {', '.join(missing_columns)}",
            missing_columns=missing_columns
        )
    
    # Validate data types and ranges
    invalid_rows = []
    numeric_columns = ["Spend", "Impressions", "Clicks", "Leads", "Conversions"]
    
    for idx, row in df.iterrows():
        issues = []
        
        # Check date format
        try:
            pd.to_datetime(row["Date"])
        except:
            issues.append("invalid_date")
        
        # Check numeric columns
        for col in numeric_columns:
            try:
                val = float(row[col])
                if val < 0:
                    issues.append(f"negative_{col.lower()}")
            except (ValueError, TypeError):
                issues.append(f"non_numeric_{col.lower()}")
        
        if issues:
            invalid_rows.append({"row": idx + 1, "issues": issues})
        
        if len(invalid_rows) >= 10:  # Stop after 10 invalid rows
            break
    
    if invalid_rows:
        raise CSVValidationError(
            f"Found {len(invalid_rows)} rows with data issues",
            invalid_rows=invalid_rows
        )