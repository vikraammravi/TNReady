"""
FastAPI entry point for TNReady.

Exposes:
  GET  /health    — uptime ping (used to warm Render free-tier dynos)
  POST /analyze   — main inference endpoint called by the Chrome extension
"""

import logging
import os
import time

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from app.chains import analyze
from app import cache
from app.schemas import AnalysisRequest, AnalysisResponse

logger = logging.getLogger("tnready")
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(name)s %(levelname)s %(message)s",
)

app = FastAPI(
    title="TNReady API",
    description="TN visa eligibility + keyword match analysis.",
    version="0.1.0",
)

app.add_middleware(GZipMiddleware, minimum_size=500)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # tighten to chrome-extension://<id> after publishing
    allow_credentials=False,
    allow_methods=["POST", "GET", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def log_request_timing(request: Request, call_next):
    t0 = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - t0) * 1000
    logger.info("%s %s %.0fms status=%d", request.method, request.url.path, elapsed_ms, response.status_code)
    return response


@app.get("/health")
def health():
    return {"status": "ok", "cache": cache.stats()}


@app.post("/analyze", response_model=AnalysisResponse)
async def analyze_endpoint(request: AnalysisRequest) -> AnalysisResponse:
    try:
        return await analyze(request)
    except Exception:
        logger.exception("analyze failed")
        raise HTTPException(
            status_code=500,
            detail="Analysis failed. Please retry in a moment.",
        )
