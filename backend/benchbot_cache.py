"""
Caching layer for BenchBot to improve performance and reduce API costs.
Implements memory-based caching with TTL for OpenAI responses and processed data.
"""
import hashlib
import json
import time
from typing import Any, Dict, Optional, Tuple
from functools import wraps
import logging

logger = logging.getLogger(__name__)

class MemoryCache:
    """Simple in-memory cache with TTL (Time To Live) support."""
    
    def __init__(self):
        self._cache: Dict[str, Tuple[Any, float]] = {}
        self._default_ttl = 300  # 5 minutes default
    
    def get(self, key: str) -> Optional[Any]:
        """Get value from cache if not expired."""
        if key in self._cache:
            value, expiry = self._cache[key]
            if time.time() < expiry:
                logger.debug(f"Cache hit for key: {key[:20]}...")
                return value
            else:
                # Remove expired entry
                del self._cache[key]
                logger.debug(f"Cache expired for key: {key[:20]}...")
        return None
    
    def set(self, key: str, value: Any, ttl: Optional[int] = None) -> None:
        """Set value in cache with TTL."""
        ttl = ttl or self._default_ttl
        expiry = time.time() + ttl
        self._cache[key] = (value, expiry)
        logger.debug(f"Cache set for key: {key[:20]}... (TTL: {ttl}s)")
    
    def clear(self) -> None:
        """Clear all cached entries."""
        self._cache.clear()
        logger.info("Cache cleared")
    
    def cleanup_expired(self) -> int:
        """Remove expired entries and return count removed."""
        current_time = time.time()
        expired_keys = [
            key for key, (_, expiry) in self._cache.items()
            if current_time >= expiry
        ]
        for key in expired_keys:
            del self._cache[key]
        if expired_keys:
            logger.info(f"Cleaned up {len(expired_keys)} expired cache entries")
        return len(expired_keys)
    
    def stats(self) -> Dict[str, Any]:
        """Get cache statistics."""
        current_time = time.time()
        active_entries = sum(1 for _, expiry in self._cache.values() if current_time < expiry)
        expired_entries = len(self._cache) - active_entries
        
        return {
            "total_entries": len(self._cache),
            "active_entries": active_entries,
            "expired_entries": expired_entries,
            "cache_size_kb": len(str(self._cache)) / 1024
        }


# Global cache instance
cache = MemoryCache()


def generate_cache_key(prefix: str, *args, **kwargs) -> str:
    """Generate a consistent cache key from function arguments."""
    # Create a stable representation of arguments
    key_data = {
        "args": args,
        "kwargs": sorted(kwargs.items())  # Sort for consistency
    }
    
    # Hash the data for a consistent key
    key_string = json.dumps(key_data, sort_keys=True, default=str)
    key_hash = hashlib.md5(key_string.encode()).hexdigest()
    
    return f"{prefix}:{key_hash}"


def cached(prefix: str, ttl: int = 300):
    """Decorator to cache function results."""
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            # Generate cache key
            cache_key = generate_cache_key(prefix, *args, **kwargs)
            
            # Try to get from cache
            cached_result = cache.get(cache_key)
            if cached_result is not None:
                return cached_result
            
            # Execute function and cache result
            try:
                result = func(*args, **kwargs)
                cache.set(cache_key, result, ttl)
                return result
            except Exception as e:
                # Don't cache errors, but let them propagate
                logger.warning(f"Function {func.__name__} failed, not caching: {str(e)}")
                raise
        
        return wrapper
    return decorator


def cache_csv_processing(client_name: str, file_content_hash: str, processing_params: Dict[str, Any]):
    """Generate cache key for CSV processing results."""
    return generate_cache_key("csv_processing", client_name, file_content_hash, processing_params)


def cache_ai_response(prompt_hash: str, model: str = "gpt-4o-mini"):
    """Generate cache key for AI responses."""
    return generate_cache_key("ai_response", prompt_hash, model)


def hash_file_content(content: bytes) -> str:
    """Generate hash of file content for cache keys."""
    return hashlib.sha256(content).hexdigest()


def hash_prompt(prompt: str) -> str:
    """Generate hash of AI prompt for cache keys."""
    return hashlib.sha256(prompt.encode()).hexdigest()


# Automatic cleanup - called periodically
def periodic_cleanup():
    """Clean up expired cache entries."""
    return cache.cleanup_expired()