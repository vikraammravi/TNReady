"""Centralized settings. Fail fast at startup if GROQ_API_KEY is missing."""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    groq_api_key: str = Field(..., min_length=1, alias="GROQ_API_KEY")

    # Comma-separated origins. Default * for local/dev; set to
    # chrome-extension://<id> after CWS publish.
    cors_origins: str = Field(default="*", alias="CORS_ORIGINS")

    # If non-empty, /analyze requires header X-TNReady-Client to match.
    shared_secret: str = Field(default="", alias="SHARED_SECRET")

    # Per-IP rate limit for /analyze (slowapi syntax, e.g. "10/minute")
    analyze_rate_limit: str = Field(default="10/minute", alias="ANALYZE_RATE_LIMIT")

    sentry_dsn: str = Field(default="", alias="SENTRY_DSN")

    langsmith_tracing: bool = Field(default=False, alias="LANGSMITH_TRACING")
    langsmith_api_key: str = Field(default="", alias="LANGSMITH_API_KEY")
    langsmith_project: str = Field(default="tnready", alias="LANGSMITH_PROJECT")

    redis_url: str = Field(default="", alias="REDIS_URL")

    @property
    def cors_origin_list(self) -> list[str]:
        raw = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        return raw or ["*"]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
