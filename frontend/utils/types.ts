// Mirrors backend/app/schemas.py — keep these in sync.

export interface DutyMatch {
  text: string;
  matched: boolean;
}

export interface AnalysisResponse {
  status: "eligible" | "needs_work" | "not_eligible";
  tn_category: string;
  confidence_label: "high" | "medium" | "low";
  degree_match: boolean;
  duty_matches: DutyMatch[];
  risk_flags: string[];
  keyword_match_score: number;
  matched_keywords: string[];
  missing_keywords: string[];
  sponsorship_status: "sponsors" | "does_not_sponsor" | "unstated";
  visa_types_mentioned: string[];
  sponsorship_evidence: string;
}

export interface AnalyzeMessage {
  type: "ANALYZE";
  resumeText: string;
  jobDescription: string;
  cacheKey?: string;
}

export interface ScrapeMessage {
  type: "SCRAPE_JD";
}

export interface ScrapeResponse {
  jobDescription: string;
  layer: string;
  length: number;
  site?: string;
}
