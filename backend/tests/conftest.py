import os

# Must be set before app.config / app.main import.
os.environ.setdefault("GROQ_API_KEY", "test-groq-key-not-real")
os.environ.setdefault("SHARED_SECRET", "")
os.environ.setdefault("CORS_ORIGINS", "*")
os.environ.setdefault("REDIS_URL", "")
os.environ.setdefault("SENTRY_DSN", "")
os.environ.setdefault("LANGSMITH_TRACING", "false")

import pytest
from fastapi.testclient import TestClient

from app import cache
from app.config import get_settings


@pytest.fixture(autouse=True)
def _reset_singletons():
    get_settings.cache_clear()
    cache.reset_backend_for_tests()
    yield
    get_settings.cache_clear()
    cache.reset_backend_for_tests()


@pytest.fixture
def client():
    from app.main import app

    with TestClient(app) as c:
        yield c
