"""
In-memory TTL cache for /analyze responses.

Key  : SHA256(resume_text || job_description)
Value: AnalysisResponse
TTL  : 1 hour (resumes/JDs rarely change within a session)
Size : 500 entries (evict least-recently-used when full)

For multi-instance deployments, swap TTLCache for Redis. Single-instance on
Render free tier doesn't need it yet.
"""

import hashlib
from cachetools import TTLCache

from app.schemas import AnalysisResponse

_cache: TTLCache = TTLCache(maxsize=500, ttl=3600)


def _key(resume_text: str, job_description: str) -> str:
    h = hashlib.sha256()
    h.update(resume_text.encode("utf-8"))
    h.update(b"||")
    h.update(job_description.encode("utf-8"))
    return h.hexdigest()


def get(resume_text: str, job_description: str) -> AnalysisResponse | None:
    return _cache.get(_key(resume_text, job_description))


def set_(resume_text: str, job_description: str, response: AnalysisResponse) -> None:
    _cache[_key(resume_text, job_description)] = response


def stats() -> dict:
    return {"size": len(_cache), "maxsize": _cache.maxsize, "ttl_seconds": _cache.ttl}
