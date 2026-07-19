"""
Deterministic scoring helpers.

The LLM extracts keyword lists and duty matches. This module computes keyword
overlap and confidence labels in Python — no LLM eyeballing.
"""

from __future__ import annotations

import re
from functools import lru_cache
from typing import TYPE_CHECKING, Literal

if TYPE_CHECKING:
    from app.schemas import DutyMatch

# Canonical-name map. Keys are normalized variants → value is canonical form.
# Extend this as we see misses in production.
SYNONYMS: dict[str, str] = {
    "postgres": "postgresql",
    "postgressql": "postgresql",
    "psql": "postgresql",
    "k8s": "kubernetes",
    "kube": "kubernetes",
    "js": "javascript",
    "ts": "typescript",
    "node": "node.js",
    "nodejs": "node.js",
    "gcp": "google cloud",
    "google cloud platform": "google cloud",
    "aws lambda": "lambda",
    "amazon web services": "aws",
    "ms azure": "azure",
    "microsoft azure": "azure",
    "rest api": "rest",
    "restful": "rest",
    "graphql api": "graphql",
    "ci cd": "ci/cd",
    "cicd": "ci/cd",
    "continuous integration": "ci/cd",
    "continuous deployment": "ci/cd",
    "py": "python",
    "golang": "go",
    "react.js": "react",
    "reactjs": "react",
    "vue.js": "vue",
    "vuejs": "vue",
    "next.js": "nextjs",
    "tf": "terraform",
    "nlp": "natural language processing",
    # Deliberately NOT mapping "ai" or "ml" — too many false positives
    # from short substring matches ("email", "detail", "html").
}


def _normalize(term: str) -> str:
    """Lowercase, strip punctuation, collapse whitespace, then apply synonym map."""
    t = term.lower().strip()
    t = re.sub(r"[^\w\s./+#-]", " ", t)  # keep tech-y chars
    t = re.sub(r"\s+", " ", t).strip()
    return SYNONYMS.get(t, t)


# Cap missing list for UI; matched stays uncapped so the score stays accurate.
MAX_MISSING_KEYWORDS = 10


@lru_cache(maxsize=256)
def _keyword_pattern(keyword_norm: str) -> re.Pattern[str]:
    """Compile and cache word-boundary regex for a normalized keyword."""
    return re.compile(r"(?<![a-z0-9])" + re.escape(keyword_norm) + r"(?![a-z0-9])")


def _resume_contains(resume_skills_normalized: set[str], resume_text_lower: str, keyword_norm: str) -> bool:
    """A keyword counts as present if:
       - exact normalized match in the resume_skills list, OR
       - appears as a substring in the raw resume text (catches skills LLM missed).
    """
    if keyword_norm in resume_skills_normalized:
        return True
    return _keyword_pattern(keyword_norm).search(resume_text_lower) is not None


def compute_keyword_score(
    jd_required_keywords: list[str],
    resume_skills: list[str],
    resume_text: str,
) -> tuple[int, list[str], list[str]]:
    """Returns (score_0_100, matched_keywords, missing_keywords).

    matched/missing preserve the JD's original casing for display.
    """
    if not jd_required_keywords:
        return 50, [], []

    resume_skills_norm = {_normalize(s) for s in resume_skills}
    resume_text_lower = resume_text.lower()

    matched: list[str] = []
    missing: list[str] = []
    for kw in jd_required_keywords:
        kw_norm = _normalize(kw)
        if not kw_norm:
            continue
        if _resume_contains(resume_skills_norm, resume_text_lower, kw_norm):
            matched.append(kw)
        else:
            missing.append(kw)

    total = len(matched) + len(missing)
    score = round(100 * len(matched) / total) if total else 50
    return score, matched, missing[:MAX_MISSING_KEYWORDS]


def compute_confidence_label(
    duty_matches: list[DutyMatch],
    status: Literal["eligible", "needs_work", "not_eligible"],
) -> Literal["high", "medium", "low"]:
    """Derive confidence from duty-match rate + eligibility status.

    Mirrors the prompt rubric, but deterministically:
    - not_eligible / no duties → low
    - ≥80% duties matched → high (capped at medium when status is needs_work)
    - 50–79% → medium
    - <50% → low
    """
    if status == "not_eligible" or not duty_matches:
        return "low"

    matched_n = sum(1 for d in duty_matches if d.matched)
    pct = 100 * matched_n / len(duty_matches)

    if pct >= 80:
        # Title/letter rewrite still needed — don't claim high confidence.
        return "medium" if status == "needs_work" else "high"
    if pct >= 50:
        return "medium"
    return "low"
