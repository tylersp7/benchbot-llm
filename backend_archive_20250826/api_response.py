# api_response.py - Standardized API response models
from typing import Optional, Any, Dict
from pydantic import BaseModel
from datetime import datetime

class APIResponse(BaseModel):
    """Standardized API response structure."""
    success: bool
    data: Optional[Any] = None
    error: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None
    timestamp: datetime = datetime.now()
    
    @classmethod
    def success_response(cls, data: Any, metadata: Optional[Dict] = None):
        """Create a success response."""
        return cls(
            success=True,
            data=data,
            error=None,
            metadata=metadata
        )
    
    @classmethod
    def error_response(cls, error: str, metadata: Optional[Dict] = None):
        """Create an error response."""
        return cls(
            success=False,
            data=None,
            error=error,
            metadata=metadata
        )

class PaginatedResponse(BaseModel):
    """Response with pagination support."""
    items: list
    total: int
    page: int
    page_size: int
    has_next: bool
    has_prev: bool
    
    @classmethod
    def from_list(cls, items: list, page: int = 1, page_size: int = 10):
        """Create paginated response from list."""
        total = len(items)
        start = (page - 1) * page_size
        end = start + page_size
        
        return cls(
            items=items[start:end],
            total=total,
            page=page,
            page_size=page_size,
            has_next=end < total,
            has_prev=page > 1
        )