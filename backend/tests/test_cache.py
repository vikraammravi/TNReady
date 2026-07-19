from app import cache
from app.schemas import AnalysisResponse, DutyMatch


def _resp() -> AnalysisResponse:
    return AnalysisResponse(
        status="needs_work",
        tn_category="Computer Systems Analyst",
        confidence_label="medium",
        degree_match=True,
        duty_matches=[DutyMatch(text="analysis", matched=True)],
        risk_flags=[],
        sponsorship_status="unstated",
        visa_types_mentioned=[],
        sponsorship_evidence="",
        keyword_match_score=50,
        matched_keywords=[],
        missing_keywords=["Go"],
    )


def test_memory_cache_roundtrip():
    resume = "r" * 120
    jd = "j" * 220
    assert cache.get(resume, jd) is None
    cache.set_(resume, jd, _resp())
    hit = cache.get(resume, jd)
    assert hit is not None
    assert hit.status == "needs_work"
    stats = cache.stats()
    assert stats["backend"] == "memory"
    assert stats["size"] >= 1
