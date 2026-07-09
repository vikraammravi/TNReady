import { useEffect, useState } from "react";
import type { AnalysisResponse } from "../../utils/types";
import { extractPdfText } from "./pdf";
import {
  clearStoredResume,
  getStoredResume,
  setStoredResume,
  getCachedAnalysis,
  getCachedAnalysisMap,
  clearCachedAnalysis,
  getPendingAnalysis,
  setPendingAnalysis,
  clearPendingAnalysis,
  CachedAnalysis,
  PendingAnalysis,
} from "./storage";
import { isLinkedInTab, getCacheKey } from "../../utils/helpers";
import {
  UploadScreen,
  ReadyScreen,
  AnalyzingScreen,
  ResultScreen,
  HistoryScreen,
  ErrorScreen,
} from "./components";

type Screen = "upload" | "ready" | "analyzing" | "result" | "error" | "history";

export default function App() {
  const [screen, setScreen] = useState<Screen>("upload");
  const [resumeText, setResumeText] = useState("");
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const [historyItems, setHistoryItems] = useState<
    { key: string; entry: CachedAnalysis }[]
  >([]);
  const [analyzeStage, setAnalyzeStage] = useState(0);

  // ── Init: restore resume + pending analysis on popup open ──
  useEffect(() => {
    async function init() {
      const text = await getStoredResume();
      if (!text) {
        setScreen("upload");
        return;
      }
      setResumeText(text);

      const pending = await getPendingAnalysis();
      if (pending) {
        if (pending.status === "analyzing") {
          setScreen("analyzing");
          setAnalyzeStage(2);
          return;
        }
        if (pending.status === "done" && pending.result) {
          setResult(pending.result);
          setScreen("result");
          await clearPendingAnalysis();
          return;
        }
        if (pending.status === "error" && pending.error) {
          setError(pending.error);
          setScreen("error");
          await clearPendingAnalysis();
          return;
        }
        await clearPendingAnalysis();
      }

      setScreen("ready");

      try {
        const [tab] = await browser.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (tab?.id && isLinkedInTab(tab.url)) {
          const scrape = await browser.tabs.sendMessage(tab.id, {
            type: "SCRAPE_JD",
          });
          const jd = scrape?.jobDescription;
          if (jd && jd.length >= 200) {
            const key = getCacheKey(tab.url, jd);
            const cached = await getCachedAnalysis(key);
            if (
              cached &&
              cached.resumeText === text &&
              cached.jobDescription === jd
            ) {
              setResult(cached.result);
              setScreen("result");
            }
          }
        }
      } catch {
        // Not on LinkedIn or content script not loaded
      }
    }
    init();
  }, []);

  // ── React to background writing pending results while popup is open ──
  useEffect(() => {
    function onStorageChanged(
      changes: Record<string, { oldValue?: any; newValue?: any }>,
      area: string,
    ) {
      if (area !== "local") return;
      const change = changes["tnready_pending_analysis"];
      if (!change?.newValue) return;

      const pending = change.newValue as PendingAnalysis;
      if (pending.status === "done" && pending.result) {
        setResult(pending.result);
        setScreen("result");
        clearPendingAnalysis();
      } else if (pending.status === "error" && pending.error) {
        setError(pending.error);
        setScreen("error");
        clearPendingAnalysis();
      }
    }

    browser.storage.onChanged.addListener(onStorageChanged);
    return () => browser.storage.onChanged.removeListener(onStorageChanged);
  }, []);

  // ── Handlers ──

  async function handleFile(file: File) {
    if (file.type !== "application/pdf") {
      setError("Please upload a PDF file.");
      setScreen("error");
      return;
    }
    try {
      const text = await extractPdfText(file);
      await setStoredResume(text);
      setResumeText(text);
      setScreen("ready");
    } catch (e) {
      setError(`Failed to parse PDF: ${e}`);
      setScreen("error");
    }
  }

  async function handleAnalyze() {
    setScreen("analyzing");
    setAnalyzeStage(0);
    setError("");
    try {
      const [tab] = await browser.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab?.id) throw new Error("No active tab.");

      if (!isLinkedInTab(tab.url)) {
        throw new Error(
          "TNReady works on LinkedIn job postings. Open a job at linkedin.com/jobs and try again.",
        );
      }

      setAnalyzeStage(1);
      const scrape = await browser.tabs.sendMessage(tab.id, {
        type: "SCRAPE_JD",
      });
      const jobDescription = scrape?.jobDescription;
      if (!jobDescription || jobDescription.length < 200) {
        throw new Error(
          "Couldn't find a job description on this tab. Open the full job posting (click a job from the list) and try again.",
        );
      }

      const cacheKey = getCacheKey(tab.url, jobDescription);
      await setPendingAnalysis({ status: "analyzing" });

      setAnalyzeStage(2);
      const resp = await browser.runtime.sendMessage({
        type: "ANALYZE",
        resumeText,
        jobDescription,
        cacheKey,
      });

      if (!resp?.ok) throw new Error(resp?.error ?? "Unknown analysis error");
      setAnalyzeStage(3);
      await clearPendingAnalysis();
      setResult(resp.data as AnalysisResponse);
      setScreen("result");
    } catch (e: any) {
      await clearPendingAnalysis();
      setError(e?.message ?? String(e));
      setScreen("error");
    }
  }

  async function handleShowHistory() {
    const map = await getCachedAnalysisMap();
    const items = Object.entries(map)
      .map(([key, entry]) => ({ key, entry }))
      .sort((a, b) => b.entry.timestamp - a.entry.timestamp);
    setHistoryItems(items);
    setScreen("history");
  }

  function handleViewHistoryItem(entry: CachedAnalysis) {
    setResult(entry.result);
    setScreen("result");
  }

  async function handleReset() {
    await clearStoredResume();
    await clearCachedAnalysis();
    await clearPendingAnalysis();
    setResumeText("");
    setResult(null);
    setScreen("upload");
  }

  // ── Render ──

  const showHeaderActions = screen !== "upload" && screen !== "analyzing";

  return (
    <div className="app" key={screen}>
      <header className="header">
        <div className="brand">
          <div className="brand-mark">🍁</div>
          <h1>TNReady</h1>
        </div>
        {showHeaderActions && (
          <div className="header-actions">
            <button className="link-btn" onClick={handleShowHistory}>
              History
            </button>
            <button className="link-btn" onClick={handleReset}>
              New resume
            </button>
          </div>
        )}
      </header>

      {screen === "upload" && (
        <UploadScreen drag={drag} setDrag={setDrag} onFile={handleFile} />
      )}
      {screen === "ready" && (
        <ReadyScreen
          onAnalyze={handleAnalyze}
          resumeChars={resumeText.length}
        />
      )}
      {screen === "analyzing" && <AnalyzingScreen stage={analyzeStage} />}
      {screen === "result" && result && (
        <ResultScreen
          result={result}
          onAnalyze={handleAnalyze}
          onBack={resumeText ? () => setScreen("ready") : undefined}
        />
      )}
      {screen === "history" && (
        <HistoryScreen
          items={historyItems}
          onSelect={handleViewHistoryItem}
          onBack={() => setScreen(resumeText ? "ready" : "upload")}
        />
      )}
      {screen === "error" && (
        <ErrorScreen
          message={error}
          onRetry={() => setScreen(resumeText ? "ready" : "upload")}
        />
      )}
    </div>
  );
}
