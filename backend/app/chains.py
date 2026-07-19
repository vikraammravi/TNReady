"""LangChain wiring: Groq (Llama) primary + fallback → structured LLMOutput → Python-scored AnalysisResponse."""

import logging
import os
import time
from dataclasses import dataclass
from functools import lru_cache
from typing import Callable

from langchain_core.prompts import ChatPromptTemplate
from langchain_groq import ChatGroq

from app import cache
from app.config import get_settings
from app.prompts import build_system_prompt, build_user_prompt
from app.schemas import AnalysisRequest, AnalysisResponse, LLMOutput
from app.scoring import compute_confidence_label, compute_keyword_score

logger = logging.getLogger("tnready.chains")


def _configure_langsmith() -> None:
    """Enable LangSmith when LANGSMITH_TRACING=true and API key is present."""
    s = get_settings()
    if not s.langsmith_tracing or not s.langsmith_api_key:
        return
    os.environ.setdefault("LANGCHAIN_TRACING_V2", "true")
    os.environ.setdefault("LANGCHAIN_API_KEY", s.langsmith_api_key)
    os.environ.setdefault("LANGCHAIN_PROJECT", s.langsmith_project)
    logger.info("langsmith tracing enabled project=%s", s.langsmith_project)

# ── Model roster (both open-source Llama on Groq) ──
PRIMARY_MODEL = "llama-3.3-70b-versatile"
FALLBACK_MODEL = "llama-3.1-8b-instant"

# Display caps applied to LLM output after receipt. See schemas.LLMOutput for why
# we don't enforce these in the JSON schema.
MAX_JD_KEYWORDS = 20
MAX_RESUME_SKILLS = 25
MAX_DUTY_MATCHES = 5
MAX_RISK_FLAGS = 5
MAX_VISA_TYPES = 10
MAX_EVIDENCE_CHARS = 150

_TRANSIENT_TOKENS = (
    "503", "504", "timeout", "unavailable",
    "resource_exhausted", "overloaded", "rate limit",
    "deadline_exceeded", "deadline", "connection", "unreachable",
    "server_error", "internal_server_error",
)


def _is_transient(err: Exception) -> bool:
    return any(t in str(err).lower() for t in _TRANSIENT_TOKENS)


# ── Chain builder ──

def _build_chain_for(model: str):
    _configure_langsmith()
    api_key = get_settings().groq_api_key

    is_primary = (model == PRIMARY_MODEL)
    llm = ChatGroq(
        model=model,
        groq_api_key=api_key,
        temperature=0.1,
        timeout=20 if is_primary else 15,
        # Skip Groq SDK's internal retries; on 429/503 we fall through to the
        # next TIER immediately rather than sleeping on Retry-After (~40s).
        max_retries=0,
    )
    structured_llm = llm.with_structured_output(LLMOutput)

    prompt = ChatPromptTemplate.from_messages([
        ("system", build_system_prompt()),
        ("human", "{user_prompt}"),
    ])

    chain = (
        {"user_prompt": lambda x: build_user_prompt(x["resume_text"], x["job_description"])}
        | prompt
        | structured_llm
    )
    return chain.with_config({"run_name": f"tnready-{model}"})


@lru_cache(maxsize=1)
def get_primary_chain():
    return _build_chain_for(PRIMARY_MODEL)


@lru_cache(maxsize=1)
def get_fallback_chain():
    return _build_chain_for(FALLBACK_MODEL)


@dataclass(frozen=True)
class Tier:
    name: str
    build: Callable[[], object]


TIERS: tuple[Tier, ...] = (
    Tier(PRIMARY_MODEL, get_primary_chain),
    Tier(FALLBACK_MODEL, get_fallback_chain),
)


async def _run_with_fallback(payload: dict) -> tuple[LLMOutput, str]:
    """Try each model tier in order until one succeeds.

    Non-transient errors on the primary tier still fall through to fallback
    (e.g. tool-schema quirks); only after every tier fails do we raise.
    Returns (output, winning_model_name).
    """
    last_err: Exception | None = None
    for i, tier in enumerate(TIERS):
        try:
            chain = tier.build()
            out = await chain.ainvoke(payload)
            if i > 0:
                logger.warning("recovered on fallback tier=%s (skipped %d prior tiers)", tier.name, i)
            return out, tier.name
        except Exception as e:
            last_err = e
            transient = _is_transient(e)
            if not transient and i == 0:
                logger.exception("non-transient error on primary tier=%s; continuing to fallback", tier.name)
            else:
                logger.warning("tier=%s failed (%s); trying next", tier.name, e)

    raise RuntimeError(f"All {len(TIERS)} model tiers failed. Last error: {last_err}")


def _truncate_llm_output(out: LLMOutput) -> LLMOutput:
    """Apply display caps. Kept out of the LLMOutput schema so tool-call
    validation on Groq doesn't reject over-cap responses outright."""
    out.jd_required_keywords = out.jd_required_keywords[:MAX_JD_KEYWORDS]
    out.resume_skills = out.resume_skills[:MAX_RESUME_SKILLS]
    out.duty_matches = out.duty_matches[:MAX_DUTY_MATCHES]
    out.risk_flags = out.risk_flags[:MAX_RISK_FLAGS]
    out.visa_types_mentioned = out.visa_types_mentioned[:MAX_VISA_TYPES]
    out.sponsorship_evidence = out.sponsorship_evidence[:MAX_EVIDENCE_CHARS]
    return out


async def analyze(request: AnalysisRequest) -> AnalysisResponse:
    hit = cache.get(request.resume_text, request.job_description)
    if hit is not None:
        return hit

    t0 = time.perf_counter()
    llm_out, model_used = await _run_with_fallback({
        "resume_text": request.resume_text,
        "job_description": request.job_description,
    })
    logger.info("llm call: model=%s elapsed=%.2fs", model_used, time.perf_counter() - t0)

    llm_out = _truncate_llm_output(llm_out)

    score, matched, missing = compute_keyword_score(
        jd_required_keywords=llm_out.jd_required_keywords,
        resume_skills=llm_out.resume_skills,
        resume_text=request.resume_text,
    )

    result = AnalysisResponse(
        status=llm_out.status,
        tn_category=llm_out.tn_category,
        confidence_label=compute_confidence_label(
            llm_out.duty_matches, llm_out.status
        ),
        degree_match=llm_out.degree_match,
        duty_matches=llm_out.duty_matches,
        risk_flags=llm_out.risk_flags,
        sponsorship_status=llm_out.sponsorship_status,
        visa_types_mentioned=llm_out.visa_types_mentioned,
        sponsorship_evidence=llm_out.sponsorship_evidence,
        keyword_match_score=score,
        matched_keywords=matched,
        missing_keywords=missing,
    )

    cache.set_(request.resume_text, request.job_description, result)
    return result
