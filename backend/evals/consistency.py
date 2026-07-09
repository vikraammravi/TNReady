"""
Consistency eval: run /analyze N times on the same input, measure variance,
and have a second Gemini call judge whether outputs agree.

Run from backend/:
    python -m evals.consistency

This is NOT in the request path. It's a one-off test you run before launch and
whenever you change the prompt.
"""

import json
import os
import statistics
from collections import Counter

from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI

from app.chains import get_chain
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


def run_n_times(n: int):
    # bypass production cache so we get fresh LLM calls
    from app import cache as cache_mod
    cache_mod._cache.clear()

    chain = get_chain()
    results = []
    for i in range(n):
        # bypass the analyze() cache wrapper by invoking chain directly
        out = chain.invoke({
            "resume_text": SAMPLE.resume_text,
            "job_description": SAMPLE.job_description,
        })
        results.append(out)
        print(f"  run {i+1}/{n}: status={out.status} category={out.tn_category} score={out.keyword_match_score}")
    return results


def summarize(results):
    print("\n=== Consistency summary ===")
    statuses = Counter(r.status for r in results)
    categories = Counter(r.tn_category for r in results)
    scores = [r.keyword_match_score for r in results]

    print(f"status agreement   : {dict(statuses)}")
    print(f"category agreement : {dict(categories)}")
    print(f"score range        : {min(scores)} - {max(scores)} (stdev {statistics.stdev(scores) if len(scores) > 1 else 0:.1f})")

    deterministic = (
        len(statuses) == 1
        and len(categories) == 1
        and (max(scores) - min(scores)) <= 10
    )
    print(f"verdict            : {'STABLE' if deterministic else 'UNSTABLE — consider lowering temperature or tightening prompt'}")


def llm_judge(results):
    """Ask a separate Gemini call to judge whether outputs are consistent."""
    print("\n=== LLM-as-judge ===")
    judge = ChatGoogleGenerativeAI(
        model="gemini-2.5-flash",
        google_api_key=os.getenv("GOOGLE_API_KEY"),
        temperature=0.0,
    )
    payload = json.dumps([r.model_dump() for r in results], indent=2)
    prompt = (
        "You are a strict QA reviewer. Below are multiple JSON outputs from a TN "
        "visa eligibility analyzer, all generated from the SAME input. Judge whether "
        "they are materially consistent (same verdict, same TN category, scores "
        "within 10 points, similar risk flags). Reply with a single JSON object: "
        '{"consistent": true|false, "reasoning": "<one sentence>"}\n\n'
        f"Outputs:\n{payload}"
    )
    verdict = judge.invoke(prompt)
    print(verdict.content)


if __name__ == "__main__":
    print(f"Running {N_RUNS} analyses on the same input...\n")
    results = run_n_times(N_RUNS)
    summarize(results)
    llm_judge(results)
