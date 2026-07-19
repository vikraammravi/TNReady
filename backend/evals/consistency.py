"""
Consistency + provider eval.

Two modes:
  1. Consistency: run the primary Groq model N times on the same input, measure variance.
  2. Providers:   run the SAME input through primary AND fallback Groq tiers side-by-side.

Run from backend/:
    python -m evals.consistency              # consistency mode (default)
    python -m evals.consistency --providers  # tier comparison mode
"""

import argparse
import json
import os
import statistics
from collections import Counter

from dotenv import load_dotenv
from langchain_groq import ChatGroq

from app.chains import (
    FALLBACK_MODEL,
    PRIMARY_MODEL,
    get_fallback_chain,
    get_primary_chain,
)
from app.schemas import AnalysisRequest

load_dotenv()

N_RUNS = 5

SAMPLE = AnalysisRequest(
    resume_text=(
        "B.Eng Computer Engineering, University of Waterloo. 3 years experience "
        "with Python, AWS, PostgreSQL, system design, distributed systems."
    ),
    job_description=(
        "Senior Software Engineer at Stripe. Design distributed systems, analyze "
        "architecture trade-offs, evaluate scaling requirements, consult with "
        "product teams. Required: Python, AWS, Kubernetes, PostgreSQL."
    ),
)


def _clear_cache():
    # Drop the cached backend so evals never hit a warm analyze cache.
    from app import cache as cache_mod

    cache_mod.reset_backend_for_tests()


def _payload():
    return {
        "resume_text": SAMPLE.resume_text,
        "job_description": SAMPLE.job_description,
    }


# ─── Mode 1: consistency ───

def run_n_times(n: int):
    _clear_cache()
    chain = get_primary_chain()
    results = []
    for i in range(n):
        out = chain.invoke(_payload())
        results.append(out)
        # LLMOutput has no keyword score — report keyword list sizes instead.
        print(
            f"  run {i+1}/{n}: status={out.status} category={out.tn_category} "
            f"jd_kw={len(out.jd_required_keywords)} resume_skills={len(out.resume_skills)}"
        )
    return results


def summarize_consistency(results):
    print("\n=== Consistency summary ===")
    statuses = Counter(r.status for r in results)
    categories = Counter(r.tn_category for r in results)
    jd_counts = [len(r.jd_required_keywords) for r in results]

    print(f"status agreement   : {dict(statuses)}")
    print(f"category agreement : {dict(categories)}")
    if len(jd_counts) > 1:
        stdev = statistics.stdev(jd_counts)
        print(f"jd_keyword count   : {min(jd_counts)} - {max(jd_counts)} (stdev {stdev:.1f})")

    stable = len(statuses) == 1 and len(categories) == 1
    print(
        f"verdict            : {'STABLE' if stable else 'UNSTABLE — consider lowering temperature or tightening prompt'}"
    )


def llm_judge(results):
    """Ask a separate Groq call to judge whether outputs are consistent."""
    print("\n=== LLM-as-judge (Groq) ===")
    judge = ChatGroq(
        model=PRIMARY_MODEL,
        groq_api_key=os.getenv("GROQ_API_KEY"),
        temperature=0.0,
    )
    payload = json.dumps([r.model_dump() for r in results], indent=2)
    prompt = (
        "You are a strict QA reviewer. Below are multiple JSON outputs from a TN "
        "visa eligibility analyzer, all generated from the SAME input. Judge whether "
        "they are materially consistent (same verdict, same TN category, "
        "similar risk flags and keyword lists). Reply with a single JSON object: "
        '{"consistent": true|false, "reasoning": "<one sentence>"}\n\n'
        f"Outputs:\n{payload}"
    )
    verdict = judge.invoke(prompt)
    print(verdict.content)


# ─── Mode 2: provider (tier) comparison ───

def _brief(out):
    return {
        "status": out.status,
        "tn_category": out.tn_category,
        "confidence": out.confidence_label,
        "degree_match": out.degree_match,
        "risk_flags": out.risk_flags,
        "jd_keywords": out.jd_required_keywords,
        "resume_skills": out.resume_skills,
    }


def compare_tiers():
    _clear_cache()
    print(f"Comparing tiers on the same input:\n  primary  = {PRIMARY_MODEL}\n  fallback = {FALLBACK_MODEL}\n")

    print(f"[{PRIMARY_MODEL}] invoking...")
    primary_out = get_primary_chain().invoke(_payload())
    print(json.dumps(_brief(primary_out), indent=2))

    print(f"\n[{FALLBACK_MODEL}] invoking...")
    fallback_out = get_fallback_chain().invoke(_payload())
    print(json.dumps(_brief(fallback_out), indent=2))

    print("\n=== Tier agreement ===")
    agrees_status = primary_out.status == fallback_out.status
    agrees_cat = primary_out.tn_category == fallback_out.tn_category
    print(f"status agreement    : {agrees_status} ({primary_out.status} vs {fallback_out.status})")
    print(f"category agreement  : {agrees_cat} ({primary_out.tn_category!r} vs {fallback_out.tn_category!r})")
    print(f"degree_match match  : {primary_out.degree_match == fallback_out.degree_match}")
    print(f"verdict             : {'CONVERGENT' if (agrees_status and agrees_cat) else 'DIVERGENT — inspect above'}")


# ─── Entry ───

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--providers", action="store_true", help="Compare primary vs fallback tier outputs")
    parser.add_argument("--runs", type=int, default=N_RUNS)
    args = parser.parse_args()

    if args.providers:
        compare_tiers()
    else:
        print(f"Running {args.runs} analyses on the same input via {PRIMARY_MODEL}...\n")
        results = run_n_times(args.runs)
        summarize_consistency(results)
        llm_judge(results)
