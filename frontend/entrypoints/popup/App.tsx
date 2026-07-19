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
import { getCacheKey } from "../../utils/helpers";
import { MIN_JD_CHARS } from "../../utils/scrapeLimits";
import { captureException } from "../../utils/sentry";
import { isScrapableTab, matchSiteId, siteLabel } from "../../utils/sites";
import type { ScrapeResponse } from "../../utils/types";
import {
  UploadScreen,
  ReadyScreen,
  AnalyzingScreen,
  ResultScreen,
  HistoryScreen,
  ErrorScreen,
} from "./components";

type Screen = "upload" | "ready" | "analyzing" | "result" | "error" | "history";

async function tryScrapeMessage(tabId: number): Promise<ScrapeResponse> {
  return await browser.tabs.sendMessage(tabId, { type: "SCRAPE_JD" });
}

/** Inject content script if the page was opened before the extension loaded. */
async function scrapeJobDescription(tabId: number): Promise<ScrapeResponse> {
  try {
    return await tryScrapeMessage(tabId);
  } catch (e: any) {
    const message = e?.message ?? String(e);
    if (!message.includes("Receiving end does not exist")) throw e;

    try {
      // WXT emits the content entrypoint as content-scripts/content.js in .output/
      await browser.scripting.executeScript({
        target: { tabId },
        files: ["/content-scripts/content.js"],
      });
      return await tryScrapeMessage(tabId);
    } catch {
      throw new Error(
        "TNReady could not read this page. Refresh the job posting, reload the extension on chrome://extensions, then try again.",
      );
    }
  }
}

function scrapeFailureMessage(
  url: string | undefined,
  scrape: ScrapeResponse | null | undefined,
): string {
  const site = matchSiteId(url);
  const layer = scrape?.layer ?? "NONE";
  const length = scrape?.length ?? 0;
  const adapter = scrape?.site ?? (site ? siteLabel(site) : "generic");
  const diag = `scraper: ${layer}, adapter: ${adapter}`;

  if (length > 0 && length < MIN_JD_CHARS) {
    return (
      `Job description looks incomplete (only ${length} characters found). ` +
      `Expand "Show more" / "See more" on the posting and try again. (${diag})`
    );
  }

  return (
    `Couldn't find a job description on this page. ` +
    `Open the full job posting (not a search list or careers homepage), ` +
    `make sure the description is visible, and try again. (${diag})`
  );
}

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
        if (tab?.id && isScrapableTab(tab.url)) {
          const scrape = await scrapeJobDescription(tab.id);
          const jd = scrape?.jobDescription;
          if (jd && jd.length >= MIN_JD_CHARS) {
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
        // Content script not ready — ignore on popup open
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

      if (!isScrapableTab(tab.url)) {
        throw new Error(
          "Open a company job posting in your browser (https page), then try again. Chrome settings pages and the extension store can't be scanned.",
        );
      }

      setAnalyzeStage(1);
      const scrape = await scrapeJobDescription(tab.id);
      const jobDescription = scrape?.jobDescription;
      if (!jobDescription || jobDescription.length < MIN_JD_CHARS) {
        throw new Error(scrapeFailureMessage(tab.url, scrape));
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
      captureException(e);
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
          <div className="brand-mark">TN</div>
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
          onRetry={handleAnalyze}
          onBack={() => setScreen(resumeText ? "ready" : "upload")}
        />
      )}
    </div>
  );
}
