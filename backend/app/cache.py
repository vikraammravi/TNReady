"""
Analysis response cache.

Default: in-process TTLCache (1h, 500 entries).
When REDIS_URL is set: Redis with the same TTL (shared across workers).
"""

from __future__ import annotations

import hashlib
import logging
from typing import Protocol

from cachetools import TTLCache

from app.schemas import AnalysisResponse

logger = logging.getLogger("tnready.cache")

TTL_SECONDS = 3600
MAX_ENTRIES = 500
# Bump when prompt/scoring semantics change so stale entries are not reused.
CACHE_VERSION = "v3"


def _key(resume_text: str, job_description: str) -> str:
    h = hashlib.sha256()
    h.update(resume_text.encode("utf-8"))
    h.update(b"||")
    h.update(job_description.encode("utf-8"))
    return f"{CACHE_VERSION}:{h.hexdigest()}"


class _CacheBackend(Protocol):
    def get(self, key: str) -> AnalysisResponse | None: ...
    def set(self, key: str, response: AnalysisResponse) -> None: ...
    def stats(self) -> dict: ...


class _MemoryBackend:
    def __init__(self) -> None:
        self._cache: TTLCache = TTLCache(maxsize=MAX_ENTRIES, ttl=TTL_SECONDS)

    def get(self, key: str) -> AnalysisResponse | None:
        return self._cache.get(key)

    def set(self, key: str, response: AnalysisResponse) -> None:
        self._cache[key] = response

    def stats(self) -> dict:
        return {
            "backend": "memory",
            "size": len(self._cache),
            "maxsize": self._cache.maxsize,
            "ttl_seconds": self._cache.ttl,
        }


class _RedisBackend:
    def __init__(self, url: str) -> None:
        import redis

        self._client = redis.Redis.from_url(url, decode_responses=True)
        self._prefix = "tnready:analyze:"

    def get(self, key: str) -> AnalysisResponse | None:
        raw = self._client.get(self._prefix + key)
        if not raw:
            return None
        try:
            return AnalysisResponse.model_validate_json(raw)
        except Exception:
            logger.warning("corrupt cache entry key=%s", key[:12])
            return None

    def set(self, key: str, response: AnalysisResponse) -> None:
        self._client.setex(
            self._prefix + key,
            TTL_SECONDS,
            response.model_dump_json(),
        )

    def stats(self) -> dict:
        try:
            # Approximate: keys matching prefix (SCAN not needed for health).
            return {
                "backend": "redis",
                "ttl_seconds": TTL_SECONDS,
                "ping": bool(self._client.ping()),
            }
        except Exception as exc:
            return {"backend": "redis", "error": str(exc)}


_backend: _CacheBackend | None = None


def _get_backend() -> _CacheBackend:
    global _backend
    if _backend is not None:
        return _backend

    from app.config import get_settings

    url = get_settings().redis_url.strip()
    if url:
        try:
            _backend = _RedisBackend(url)
            logger.info("cache backend=redis")
            return _backend
        except Exception:
            logger.exception("redis unavailable; falling back to memory cache")

    _backend = _MemoryBackend()
    logger.info("cache backend=memory")
    return _backend


def get(resume_text: str, job_description: str) -> AnalysisResponse | None:
    return _get_backend().get(_key(resume_text, job_description))


def set_(resume_text: str, job_description: str, response: AnalysisResponse) -> None:
    _get_backend().set(_key(resume_text, job_description), response)


def stats() -> dict:
    return _get_backend().stats()


def reset_backend_for_tests() -> None:
    """Clear cached backend instance (tests only)."""
    global _backend
    _backend = None
