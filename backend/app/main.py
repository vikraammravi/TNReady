"""
FastAPI entry point for TNReady.

Exposes:
  GET  /health    — uptime ping (used to warm Render free-tier dynos)
  POST /analyze   — main inference endpoint called by the Chrome extension
"""

from __future__ import annotations

import logging
import time
import uuid
from contextvars import ContextVar

from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from pythonjsonlogger.json import JsonFormatter
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app import cache
from app.chains import analyze
from app.config import get_settings
from app.errors import http_status_for_analyze_error
from app.schemas import AnalysisRequest, AnalysisResponse

request_id_var: ContextVar[str] = ContextVar("request_id", default="-")

settings = get_settings()

# ── Logging (JSON for PaaS log drains; request_id injected per request) ──


class _RequestIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id_var.get()  # type: ignore[attr-defined]
        return True


def _configure_logging() -> None:
    root = logging.getLogger()
    root.handlers.clear()
    handler = logging.StreamHandler()
    handler.setFormatter(
        JsonFormatter(
            "%(asctime)s %(name)s %(levelname)s %(message)s %(request_id)s",
            rename_fields={"asctime": "timestamp", "levelname": "level"},
        )
    )
    handler.addFilter(_RequestIdFilter())
    root.addHandler(handler)
    root.setLevel(logging.INFO)


_configure_logging()
logger = logging.getLogger("tnready")

# ── Sentry (no-op when DSN unset) ──
if settings.sentry_dsn:
    import sentry_sdk
    from sentry_sdk.integrations.fastapi import FastApiIntegration

    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        integrations=[FastApiIntegration()],
        traces_sample_rate=0.1,
        send_default_pii=False,
    )

# ── App + rate limiter ──
limiter = Limiter(key_func=get_remote_address)

app = FastAPI(
    title="TNReady API",
    description="TN visa eligibility + keyword match analysis.",
    version="0.1.0",
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(GZipMiddleware, minimum_size=500)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["POST", "GET", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_id_and_timing(request: Request, call_next):
    rid = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
    token = request_id_var.set(rid)
    t0 = time.perf_counter()
    try:
        response: Response = await call_next(request)
        # Log while request_id_var is still set so JSON logs include rid.
        elapsed_ms = (time.perf_counter() - t0) * 1000
        response.headers["X-Request-ID"] = rid
        logger.info(
            "%s %s %.0fms status=%d",
            request.method,
            request.url.path,
            elapsed_ms,
            response.status_code,
        )
        return response
    finally:
        request_id_var.reset(token)


async def require_client_secret(
    x_tnready_client: str | None = Header(default=None, alias="X-TNReady-Client"),
) -> None:
    """If SHARED_SECRET is configured, require a matching client header."""
    expected = get_settings().shared_secret
    if not expected:
        return
    if not x_tnready_client or x_tnready_client != expected:
        raise HTTPException(status_code=401, detail="Invalid or missing client credential.")


@app.on_event("startup")
def on_startup() -> None:
    # Validates GROQ_API_KEY via settings load at import; log runtime knobs once.
    logger.info(
        "TNReady started cors=%s rate_limit=%s secret=%s sentry=%s",
        settings.cors_origin_list,
        settings.analyze_rate_limit,
        bool(settings.shared_secret),
        bool(settings.sentry_dsn),
    )


@app.get("/health")
def health():
    return {"status": "ok", "cache": cache.stats()}


@app.post("/analyze", response_model=AnalysisResponse)
@limiter.limit(settings.analyze_rate_limit)
async def analyze_endpoint(
    request: Request,
    body: AnalysisRequest,
    _: None = Depends(require_client_secret),
) -> AnalysisResponse:
    try:
        return await analyze(body)
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("analyze failed")
        status, detail = http_status_for_analyze_error(exc)
        raise HTTPException(status_code=status, detail=detail) from exc
