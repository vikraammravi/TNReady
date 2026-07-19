from app.config import get_settings
from app.schemas import AnalysisResponse, DutyMatch

RESUME = ("Software engineer with Python FastAPI AWS experience. " * 5).strip()
JD = (
    "We are hiring a Computer Systems Analyst. Responsibilities include "
    "requirements analysis, system design, and stakeholder collaboration. "
    "Requirements: Python, AWS, SQL. " * 3
).strip()


def _sample_response() -> AnalysisResponse:
    return AnalysisResponse(
        status="eligible",
        tn_category="Computer Systems Analyst",
        confidence_label="high",
        degree_match=True,
        duty_matches=[DutyMatch(text="system design", matched=True)],
        risk_flags=[],
        sponsorship_status="unstated",
        visa_types_mentioned=[],
        sponsorship_evidence="",
        keyword_match_score=80,
        matched_keywords=["Python", "AWS"],
        missing_keywords=["SQL"],
    )


def test_health(client):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "cache" in body


def test_analyze_success(client, monkeypatch):
    async def fake_analyze(request):
        return _sample_response()

    monkeypatch.setattr("app.main.analyze", fake_analyze)

    res = client.post(
        "/analyze",
        json={"resume_text": RESUME, "job_description": JD},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "eligible"
    assert data["keyword_match_score"] == 80
    assert "X-Request-ID" in res.headers


def test_analyze_validation_rejects_short_payload(client):
    res = client.post(
        "/analyze",
        json={"resume_text": "too short", "job_description": "also short"},
    )
    assert res.status_code == 422


def test_analyze_maps_rate_limit_error(client, monkeypatch):
    async def boom(request):
        raise RuntimeError("Error code: 429 - rate limit exceeded")

    monkeypatch.setattr("app.main.analyze", boom)

    res = client.post(
        "/analyze",
        json={"resume_text": RESUME, "job_description": JD},
    )
    assert res.status_code == 429
    assert "rate" in res.json()["detail"].lower()


def test_shared_secret_required_when_configured(client, monkeypatch):
    monkeypatch.setenv("SHARED_SECRET", "s3cret")
    get_settings.cache_clear()

    async def fake_analyze(request):
        return _sample_response()

    monkeypatch.setattr("app.main.analyze", fake_analyze)

    denied = client.post(
        "/analyze",
        json={"resume_text": RESUME, "job_description": JD},
    )
    assert denied.status_code == 401

    ok = client.post(
        "/analyze",
        headers={"X-TNReady-Client": "s3cret"},
        json={"resume_text": RESUME, "job_description": JD},
    )
    assert ok.status_code == 200
