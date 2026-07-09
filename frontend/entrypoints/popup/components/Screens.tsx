const ANALYZE_STAGES = [
  "Preparing analysis…",
  "Scraping job description…",
  "Analyzing against USMCA rules…",
  "Computing keyword match…",
];

export function UploadScreen({
  drag,
  setDrag,
  onFile,
}: {
  drag: boolean;
  setDrag: (v: boolean) => void;
  onFile: (f: File) => void;
}) {
  return (
    <>
      <p className="muted">
        Upload your resume once. Stays on this device — never sent anywhere
        except for analysis.
      </p>
      <label
        className={`dropzone ${drag ? "drag" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files[0];
          if (f) onFile(f);
        }}
      >
        <div className="dropzone-icon">📄</div>
        <div className="dropzone-title">Drop your resume PDF here</div>
        <div className="dim">or click to browse</div>
        <input
          type="file"
          accept="application/pdf"
          onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
        />
      </label>
    </>
  );
}

export function ReadyScreen({
  onAnalyze,
  resumeChars,
}: {
  onAnalyze: () => void;
  resumeChars: number;
}) {
  return (
    <>
      <div className="card">
        <div className="meta-label">Resume loaded</div>
        <div className="meta-value">
          {resumeChars.toLocaleString()} characters
        </div>
      </div>
      <p className="muted" style={{ marginTop: 14, marginBottom: 14 }}>
        Open a LinkedIn job posting in the active tab, then run the analysis.
      </p>
      <button className="btn" onClick={onAnalyze}>
        Check TN Eligibility
      </button>
    </>
  );
}

export function AnalyzingScreen({ stage }: { stage: number }) {
  return (
    <div className="spinner-wrap">
      <div className="spinner" />
      <div className="muted">{ANALYZE_STAGES[stage] ?? ANALYZE_STAGES[0]}</div>
      <div className="stage-dots">
        {ANALYZE_STAGES.map((_, i) => (
          <div
            key={i}
            className={`stage-dot ${i <= stage ? "active" : ""}`}
          />
        ))}
      </div>
      <div className="dim">Usually takes 3–5 seconds</div>
    </div>
  );
}

export function ErrorScreen({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <>
      <div className="error">{message}</div>
      <button
        className="btn secondary"
        onClick={onRetry}
        style={{ marginTop: 14 }}
      >
        Back
      </button>
    </>
  );
}
