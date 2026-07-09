from typing import Literal
from pydantic import BaseModel, Field


class AnalysisRequest(BaseModel):
    """Payload sent from the Chrome extension to /analyze."""

    resume_text: str = Field(
        ..., min_length=100, max_length=30_000,
        description="Plain text extracted from the user's resume PDF.",
    )
    job_description: str = Field(
        ..., min_length=200, max_length=20_000,
        description="Raw job description scraped from the active job board.",
    )


class DutyMatch(BaseModel):
    text: str = Field(..., description="The duty phrase as written in the job description.")
    matched: bool = Field(..., description="True if this duty aligns with the TN category's official duties.")


class LLMOutput(BaseModel):
    """Raw structured output Gemini fills.

    Note: keyword_match_score / matched_keywords / missing_keywords are computed
    in Python from jd_required_keywords ∩ resume_skills — NOT eyeballed by the LLM.
    """

    status: Literal["eligible", "needs_work", "not_eligible"]
    tn_category: str
    confidence_label: Literal["high", "medium", "low"]
    degree_match: bool
    duty_matches: list[DutyMatch] = Field(..., max_length=5)
    risk_flags: list[str] = Field(..., max_length=5)
    sponsorship_status: Literal["sponsors", "does_not_sponsor", "unstated"]
    visa_types_mentioned: list[str] = Field(..., max_length=10)
    sponsorship_evidence: str = Field(..., max_length=150)

    jd_required_keywords: list[str] = Field(
        ..., max_length=20,
        description="Concrete technical nouns extracted ONLY from JD's Requirements/Qualifications/Must-Have sections."
    )
    resume_skills: list[str] = Field(
        ..., max_length=25,
        description="Concrete technical nouns extracted from the entire resume."
    )


class AnalysisResponse(BaseModel):
    """Final response sent to the extension. Includes deterministic keyword score."""

    status: Literal["eligible", "needs_work", "not_eligible"]
    tn_category: str
    confidence_label: Literal["high", "medium", "low"]
    degree_match: bool
    duty_matches: list[DutyMatch]
    risk_flags: list[str]
    sponsorship_status: Literal["sponsors", "does_not_sponsor", "unstated"]
    visa_types_mentioned: list[str]
    sponsorship_evidence: str

    keyword_match_score: int = Field(..., ge=0, le=100)
    matched_keywords: list[str]
    missing_keywords: list[str]
