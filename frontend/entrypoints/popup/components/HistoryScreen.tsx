import type { CachedAnalysis } from "../storage";
import { getScoreColor } from "../../../utils/helpers";

const STATUS_BADGE = {
  eligible: { cls: "green", label: "Eligible" },
  needs_work: { cls: "amber", label: "Needs work" },
  not_eligible: { cls: "red", label: "Not eligible" },
} as const;

export function HistoryScreen({
  items,
  onSelect,
  onBack,
}: {
  items: { key: string; entry: CachedAnalysis }[];
  onSelect: (entry: CachedAnalysis) => void;
  onBack: () => void;
}) {
  if (items.length === 0) {
    return (
      <>
        <div className="empty-state">
          <div className="empty-icon">📋</div>
          <div className="muted">No analyses yet</div>
          <div className="dim">
            Check a LinkedIn job posting to see results here
          </div>
        </div>
        <button className="btn secondary" onClick={onBack}>
          Back
        </button>
      </>
    );
  }

  return (
    <>
      <div className="dim" style={{ marginBottom: 10 }}>
        {items.length} job{items.length !== 1 ? "s" : ""} analyzed
      </div>
      <div className="history-list">
        {items.map(({ key, entry }) => {
          const s = STATUS_BADGE[entry.result.status];
          const date = new Date(entry.timestamp);
          const preview = entry.jobDescription?.slice(0, 60) ?? "";
          const dotColor = getScoreColor(entry.result.keyword_match_score);
          return (
            <button
              key={key}
              className="history-item"
              onClick={() => onSelect(entry)}
            >
              <div className="history-top">
                <span className={`history-badge ${s.cls}`}>{s.label}</span>
                <span className="dim">
                  {date.toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              </div>
              <div className="history-category">
                {entry.result.tn_category}
              </div>
              <div className="history-preview dim">{preview}…</div>
              <div className="history-score">
                <span className={`history-dot ${dotColor}`} />
                {entry.result.keyword_match_score}% keyword match
              </div>
            </button>
          );
        })}
      </div>
      <button
        className="btn secondary"
        onClick={onBack}
        style={{ marginTop: 14 }}
      >
        Back
      </button>
    </>
  );
}
