# constants.py - Centralized constants for BenchBot

# Column requirements
REQUIRED_COLUMNS = ["Date", "Channel", "Spend", "Impressions", "Clicks", "Leads", "Conversions"]
METRIC_ORDER = ["Spend", "Impressions", "Clicks", "Leads", "Conversions", "CPL", "CVR", "CPA", "CTR"]

# Metric categorization
CURRENCY_METRICS = {"Spend", "CPL", "CPA", "Cost", "Cost per Lead", "Cost per Acquisition"}
PERCENTAGE_METRICS = {"CTR", "CVR", "Conversion Rate", "Click-Through Rate"}
VOLUME_METRICS = {"Impressions", "Clicks", "Leads", "Conversions"}

# File upload limits
MAX_FILE_SIZE = 50 * 1024 * 1024  # 50MB
ALLOWED_MIME_TYPES = ["text/csv", "application/csv", "text/plain"]
MAX_ROWS = 100000  # Maximum rows to process

# Chart configuration
CHART_TIMEOUT_SECONDS = 5
CHART_DPI_WEB = 80
CHART_DPI_PDF = 150
CHART_FIGSIZE_WEB = (6, 3)
CHART_FIGSIZE_PDF = (6, 2.4)

# Cache configuration
CACHE_TTL_SECONDS = 300  # 5 minutes
MAX_CACHE_ENTRIES = 100

# OpenAI configuration
DEFAULT_MODEL = "gpt-4o-mini"
MAX_TOKENS = 4000
TEMPERATURE = 0.7

# PDF configuration
PDF_MARGIN = 15
PDF_FONT_SIZE_TITLE = 20
PDF_FONT_SIZE_HEADING = 16
PDF_FONT_SIZE_BODY = 11

# API response codes
SUCCESS = "success"
ERROR = "error"
TIMEOUT = "timeout"