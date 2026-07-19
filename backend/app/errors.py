"""Map analysis failures to HTTP status codes the extension can surface clearly."""

from __future__ import annotations


def http_status_for_analyze_error(exc: Exception) -> tuple[int, str]:
    """Return (status_code, client-safe detail) for a failed /analyze call."""
    msg = str(exc).lower()

    if any(t in msg for t in ("429", "rate limit", "rate_limit", "too many requests")):
        return 429, "The AI provider is rate-limiting us. Please wait a minute and retry."

    if any(t in msg for t in ("timeout", "deadline", "timed out")):
        return 504, "Analysis timed out. Please retry in a moment."

    if any(
        t in msg
        for t in (
            "503",
            "unavailable",
            "overloaded",
            "model tiers failed",  # matches chains.py RuntimeError text
        )
    ):
        return 503, "Analysis service is temporarily unavailable. Please retry shortly."

    return 500, "Analysis failed. Please retry in a moment."
