# config.py - Configuration management for BenchBot
import os
from typing import Optional
from pydantic import Field, validator
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    """Application settings with environment variable support."""
    
    # OpenAI Configuration
    openai_api_key: Optional[str] = Field(None, env="OPENAI_API_KEY")
    openai_model: str = Field("gpt-4o-mini", env="OPENAI_MODEL")
    dry_run: bool = Field(False, env="BENCHBOT_DRY_RUN")
    
    # Server Configuration
    host: str = Field("0.0.0.0", env="HOST")
    port: int = Field(8000, env="PORT")
    cors_origins: list = Field(["http://localhost:3000"], env="CORS_ORIGINS")
    
    # Performance Settings
    chart_timeout: int = Field(5, env="CHART_TIMEOUT")
    cache_ttl: int = Field(300, env="CACHE_TTL")
    max_file_size: int = Field(52428800, env="MAX_FILE_SIZE")  # 50MB
    max_workers: int = Field(4, env="MAX_WORKERS")
    
    # Feature Flags
    charts_enabled: bool = Field(True, env="CHARTS_ENABLED")
    ai_generation_enabled: bool = Field(True, env="AI_GENERATION_ENABLED")
    cache_enabled: bool = Field(True, env="CACHE_ENABLED")
    
    # Monitoring
    log_level: str = Field("INFO", env="LOG_LEVEL")
    enable_metrics: bool = Field(True, env="ENABLE_METRICS")
    
    @validator("openai_api_key", pre=False, always=True)
    def validate_api_key(cls, v, values):
        """Validate OpenAI API key if not in dry run mode."""
        # Check if dry_run is explicitly set to True (from env or defaults)
        dry_run = values.get("dry_run", False) or os.environ.get("BENCHBOT_DRY_RUN", "").lower() in ("true", "1", "yes")
        if not dry_run and not v:
            raise ValueError("OPENAI_API_KEY is required when not in dry run mode")
        return v
    
    @validator("cors_origins", pre=True)
    def parse_cors_origins(cls, v):
        """Parse CORS origins from environment variable."""
        if isinstance(v, str):
            return [origin.strip() for origin in v.split(",")]
        return v
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        case_sensitive = False

# Singleton instance
settings = Settings()