"""LangChain wiring: Gemini 2.5 Flash → structured LLMOutput → Python-scored AnalysisResponse."""

import logging
import os
import time
from functools import lru_cache

from dotenv import load_dotenv
from langchain_core.prompts import ChatPromptTemplate
from langchain_google_genai import ChatGoogleGenerativeAI

from app import cache
from app.prompts import build_system_prompt, build_user_prompt
from app.schemas import AnalysisRequest, AnalysisResponse, LLMOutput
from app.scoring import compute_keyword_score

load_dotenv()

logger = logging.getLogger("tnready.chains")

PRIMARY_MODEL = "gemini-2.5-flash"
FALLBACK_MODEL = "gemini-2.5-flash-lite"


def _build_chain_for(model: str):
    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise RuntimeError("GOOGLE_API_KEY missing. Set it in backend/.env")

    is_primary = (model == PRIMARY_MODEL)
    llm = ChatGoogleGenerativeAI(
        model=model,
        google_api_key=api_key,
        temperature=0.1,
        timeout=15 if is_primary else 30,
        max_retries=1 if is_primary else 2,
        thinking_config={"thinking_budget": 0},
    )
    structured_llm = llm.with_structured_output(LLMOutput)

    prompt = ChatPromptTemplate.from_messages([
        ("system", build_system_prompt()),
        ("human", "{user_prompt}"),
    ])

    return (
        {"user_prompt": lambda x: build_user_prompt(x["resume_text"], x["job_description"])}
        | prompt
        | structured_llm
    )


@lru_cache(maxsize=1)
def get_primary_chain():
    return _build_chain_for(PRIMARY_MODEL)


@lru_cache(maxsize=1)
def get_fallback_chain():
    return _build_chain_for(FALLBACK_MODEL)


async def _invoke_with_fallback_async(payload: dict) -> LLMOutput:
    """Try primary model; on repeated 503/504/overload, transparently retry on fallback."""
    try:
        return await get_primary_chain().ainvoke(payload)
    except Exception as e:
        msg = str(e).lower()
        transient = any(
            token in msg
            for token in (
                "503", "504", "timeout", "unavailable",
                "resource_exhausted", "overloaded", "rate limit",
                "deadline_exceeded", "deadline"
            )
        )
        if not transient:
            raise
        logger.warning("primary model failed (%s) — retrying on %s. Error: %s", PRIMARY_MODEL, FALLBACK_MODEL, msg)
        return await get_fallback_chain().ainvoke(payload)


async def analyze(request: AnalysisRequest) -> AnalysisResponse:
    hit = cache.get(request.resume_text, request.job_description)
    if hit is not None:
        return hit

    t0 = time.perf_counter()
    llm_out: LLMOutput = await _invoke_with_fallback_async({
        "resume_text": request.resume_text,
        "job_description": request.job_description,
    })
    logger.info("gemini call: %.2fs", time.perf_counter() - t0)

    score, matched, missing = compute_keyword_score(
        jd_required_keywords=llm_out.jd_required_keywords,
        resume_skills=llm_out.resume_skills,
        resume_text=request.resume_text,
    )

    result = AnalysisResponse(
        status=llm_out.status,
        tn_category=llm_out.tn_category,
        confidence_label=llm_out.confidence_label,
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
