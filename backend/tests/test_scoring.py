from app.schemas import DutyMatch
from app.scoring import compute_confidence_label, compute_keyword_score


def test_exact_skill_overlap():
    score, matched, missing = compute_keyword_score(
        jd_required_keywords=["Python", "AWS", "Terraform"],
        resume_skills=["Python", "AWS"],
        resume_text="Engineer with Python and AWS experience.",
    )
    assert score == 67
    assert matched == ["Python", "AWS"]
    assert missing == ["Terraform"]


def test_synonym_normalization():
    score, matched, missing = compute_keyword_score(
        jd_required_keywords=["PostgreSQL", "Kubernetes"],
        resume_skills=["Postgres", "K8s"],
        resume_text="",
    )
    assert score == 100
    assert matched == ["PostgreSQL", "Kubernetes"]
    assert missing == []


def test_resume_text_fallback_match():
    score, matched, missing = compute_keyword_score(
        jd_required_keywords=["TypeScript"],
        resume_skills=[],
        resume_text="Built UIs in TypeScript and React.",
    )
    assert score == 100
    assert matched == ["TypeScript"]
    assert missing == []


def test_empty_jd_keywords_returns_neutral():
    score, matched, missing = compute_keyword_score(
        jd_required_keywords=[],
        resume_skills=["Python"],
        resume_text="Python developer",
    )
    assert score == 50
    assert matched == []
    assert missing == []


def test_missing_capped_at_ten():
    jd = [f"Skill{i}" for i in range(15)]
    _, _, missing = compute_keyword_score(
        jd_required_keywords=jd,
        resume_skills=[],
        resume_text="unrelated",
    )
    assert len(missing) == 10


def test_confidence_high_when_most_duties_match():
    duties = [
        DutyMatch(text="a", matched=True),
        DutyMatch(text="b", matched=True),
        DutyMatch(text="c", matched=True),
        DutyMatch(text="d", matched=True),
        DutyMatch(text="e", matched=False),
    ]
    assert compute_confidence_label(duties, "eligible") == "high"


def test_confidence_capped_medium_for_needs_work():
    duties = [
        DutyMatch(text="a", matched=True),
        DutyMatch(text="b", matched=True),
        DutyMatch(text="c", matched=True),
        DutyMatch(text="d", matched=True),
        DutyMatch(text="e", matched=True),
    ]
    assert compute_confidence_label(duties, "needs_work") == "medium"


def test_confidence_low_for_not_eligible_or_empty():
    assert compute_confidence_label([], "eligible") == "low"
    assert (
        compute_confidence_label(
            [DutyMatch(text="a", matched=True)], "not_eligible"
        )
        == "low"
    )


def test_confidence_medium_mid_band():
    duties = [
        DutyMatch(text="a", matched=True),
        DutyMatch(text="b", matched=True),
        DutyMatch(text="c", matched=False),
        DutyMatch(text="d", matched=False),
    ]
    assert compute_confidence_label(duties, "eligible") == "medium"
