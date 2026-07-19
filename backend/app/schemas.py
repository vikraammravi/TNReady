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
    """Structured fields filled by the LLM (tool/JSON schema).

    Keyword score fields live on AnalysisResponse and are computed in Python
    (see scoring.py) — never ask the model for them.

    List fields intentionally have no maxItems in the schema: Groq rejects the
    whole tool call if the model exceeds maxItems. Truncate in chains.py after.
    """

    status: Literal["eligible", "needs_work", "not_eligible"]
    tn_category: str
    confidence_label: Literal["high", "medium", "low"]
    degree_match: bool
    duty_matches: list[DutyMatch]
    risk_flags: list[str]
    sponsorship_status: Literal["sponsors", "does_not_sponsor", "unstated"]
    visa_types_mentioned: list[str]
    sponsorship_evidence: str

    jd_required_keywords: list[str] = Field(
        ...,
        description="Concrete technical nouns extracted ONLY from JD's Requirements/Qualifications/Must-Have sections. Aim for the 20 most important.",
    )
    resume_skills: list[str] = Field(
        ...,
        description="Concrete technical nouns extracted from the entire resume. Aim for the 25 most senior/relevant.",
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
