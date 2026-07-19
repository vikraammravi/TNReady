import type { AnalysisResponse } from "../../../utils/types";
import type { ScoreColor } from "../../../utils/helpers";
import { getScoreColor } from "../../../utils/helpers";

const HERO_MAP = {
  eligible: {
    cls: "green",
    label: "TN ELIGIBLE",
    title: "You likely qualify under TN status.",
  },
  needs_work: {
    cls: "amber",
    label: "NEEDS WORK",
    title: "Recoverable with employer letter changes.",
  },
  not_eligible: {
    cls: "red",
    label: "NOT ELIGIBLE",
    title: "No clean TN category fit.",
  },
} as const;

const SPONSORSHIP_MAP = {
  sponsors: {
    cls: "green",
    label: "Sponsors visas",
    hint: "Employer explicitly sponsors.",
  },
  does_not_sponsor: {
    cls: "red",
    label: "Does not sponsor",
    hint: "JD excludes sponsorship — TN may still work if you self-file at the border.",
  },
  unstated: {
    cls: "amber",
    label: "Sponsorship unstated",
    hint: "JD doesn't address sponsorship. Ask the recruiter.",
  },
} as const;

export function ResultScreen({
  result,
  onAnalyze,
  onBack,
}: {
  result: AnalysisResponse;
  onAnalyze: () => void;
  onBack?: () => void;
}) {
  const hero = HERO_MAP[result.status];
  const scoreColor = getScoreColor(result.keyword_match_score);

  return (
    <>
      <div className={`hero ${hero.cls}`}>
        <div className="hero-status">{hero.label}</div>
        <div className="hero-title">{hero.title}</div>
        <div className="hero-meta">
          {result.tn_category} · {result.confidence_label} confidence
        </div>
      </div>

      <div className="meta-grid">
        <div className="meta-item">
          <div className="meta-label">Degree</div>
          <div className="meta-value">
            {result.degree_match ? "✓ Match" : "✗ No match"}
          </div>
        </div>
        <div className="meta-item">
          <div className="meta-label">Confidence</div>
          <div className="meta-value" style={{ textTransform: "capitalize" }}>
            {result.confidence_label}
          </div>
        </div>
      </div>

      <h2>Sponsorship</h2>
      <SponsorshipCard
        status={result.sponsorship_status}
        visas={result.visa_types_mentioned}
        evidence={result.sponsorship_evidence}
      />

      <h2>Keyword match</h2>
      <div className="card">
        <div className="score-wrap">
          <ScoreRing value={result.keyword_match_score} color={scoreColor} />
          <div className="score-detail">
            <strong>
              {result.matched_keywords.length} matched ·{" "}
              {result.missing_keywords.length} missing
            </strong>
            ATS-style overlap of skills, tools, and frameworks.
          </div>
        </div>
        {result.matched_keywords.length > 0 && (
          <div className="tags">
            {result.matched_keywords.map((k) => (
              <span key={k} className="tag">
                {k}
              </span>
            ))}
          </div>
        )}
        {result.missing_keywords.length > 0 && (
          <>
            <div className="dim" style={{ marginTop: 12 }}>
              Missing from your resume
            </div>
            <div className="tags">
              {result.missing_keywords.map((k) => (
                <span key={k} className="tag missing">
                  {k}
                </span>
              ))}
            </div>
          </>
        )}
      </div>

      <h2>Duty alignment</h2>
      <div className="card">
        <ul className="list">
          {result.duty_matches.map((d, i) => (
            <li key={i}>
              <span className={`icon ${d.matched ? "green" : "red"}`}>
                {d.matched ? "✓" : "✕"}
              </span>
              <span>{d.text}</span>
            </li>
          ))}
        </ul>
      </div>

      {result.risk_flags.length > 0 && (
        <>
          <h2>Risk flags</h2>
          <div>
            {result.risk_flags.map((r, i) => (
              <div key={i} className="flag">
                <span className="flag-icon">⚠</span>
                <span>{r}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <h2>Next steps</h2>
      <NextSteps result={result} />

      <div className="result-actions">
        <button className="btn secondary" onClick={onAnalyze}>
          Re-analyze
        </button>
        {onBack && (
          <button className="btn secondary" onClick={onBack}>
            Back
          </button>
        )}
      </div>

      <p className="disclaimer">
        Estimate only — not legal advice. CBP officers decide TN admission at
        the port of entry. Confirm with an immigration attorney for your case.
      </p>
    </>
  );
}

/* ── Private subcomponents (only used within ResultScreen) ── */

function SponsorshipCard({
  status,
  visas,
  evidence,
}: {
  status: "sponsors" | "does_not_sponsor" | "unstated";
  visas: string[];
  evidence: string;
}) {
  const m = SPONSORSHIP_MAP[status];

  return (
    <div className={`hero ${m.cls}`} style={{ marginTop: 0, marginBottom: 0 }}>
      <div className="hero-status">{m.label}</div>
      <div className="hero-meta" style={{ marginTop: 4 }}>
        {m.hint}
      </div>
      {visas.length > 0 && (
        <div className="tags" style={{ marginTop: 10 }}>
          {visas.map((v) => (
            <span key={v} className="tag">
              {v}
            </span>
          ))}
        </div>
      )}
      {evidence && (
        <div className="dim" style={{ marginTop: 10, fontStyle: "italic" }}>
          "{evidence}"
        </div>
      )}
    </div>
  );
}

function ScoreRing({ value, color }: { value: number; color: ScoreColor }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;

  return (
    <div className="ring-container">
      <svg className="ring-svg" viewBox="0 0 64 64">
        <circle
          className="ring-bg"
          cx="32"
          cy="32"
          r={radius}
          strokeWidth="5"
          fill="none"
        />
        <circle
          className={`ring-fg ${color}`}
          cx="32"
          cy="32"
          r={radius}
          strokeWidth="5"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="score-text">{value}</div>
    </div>
  );
}

function NextSteps({ result }: { result: AnalysisResponse }) {
  if (result.status === "eligible") {
    return (
      <div className="next-steps green">
        <Step n="1">
          Ask the employer for a <strong>TN support letter</strong> emphasizing
          duties that align with "{result.tn_category}"
        </Step>
        <Step n="2">
          Bring your <strong>degree credentials</strong>{" "}
          {result.degree_match
            ? "(your degree matches)"
            : "(consider a credential evaluation)"}
        </Step>
        <Step n="3">
          Prepare at the <strong>port of entry</strong> — print the job offer,
          support letter, and degree documents
        </Step>
        {result.missing_keywords.length > 0 && (
          <Step n="4">
            Consider adding{" "}
            <strong>{result.missing_keywords.slice(0, 3).join(", ")}</strong> to
            your resume if you have that experience
          </Step>
        )}
      </div>
    );
  }

  if (result.status === "needs_work") {
    return (
      <div className="next-steps amber">
        <Step n="1">
          Work with the employer to <strong>reframe the job title</strong> and
          duties to align with "{result.tn_category}"
        </Step>
        <Step n="2">
          The support letter should{" "}
          <strong>emphasize analysis/design duties</strong> and avoid mentioning
          pure coding or management
        </Step>
        {result.risk_flags.length > 0 && (
          <Step n="3">
            Address the <strong>{result.risk_flags.length} risk flag(s)</strong>{" "}
            above — these are the main denial risks
          </Step>
        )}
        {!result.degree_match && (
          <Step n="!">
            Your degree may not match — consider a{" "}
            <strong>credential evaluation</strong> or the 3-year experience
            alternative if your category allows it
          </Step>
        )}
      </div>
    );
  }

  return (
    <div className="next-steps red">
      <Step n="1">
        This role likely <strong>doesn't qualify</strong> for TN status under
        any category
      </Step>
      <Step n="2">
        Consider roles with titles like{" "}
        <strong>Computer Systems Analyst</strong>,{" "}
        <strong>Engineer</strong>, or <strong>Management Consultant</strong>{" "}
        that map to TN categories
      </Step>
      <Step n="3">
        Explore other visa options (<strong>H-1B</strong>,{" "}
        <strong>O-1</strong>, <strong>L-1</strong>) with an immigration lawyer
      </Step>
    </div>
  );
}

function Step({ n, children }: { n: string; children: React.ReactNode }) {
  return (
    <div className="next-step">
      <span className="next-icon">{n}</span>
      <span>{children}</span>
    </div>
  );
}
