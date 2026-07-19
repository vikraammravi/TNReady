import { API_BASE, SHARED_SECRET } from "../utils/config";
import { captureException, initSentry } from "../utils/sentry";
import type { AnalyzeMessage } from "../utils/types";
import {
  setPendingAnalysis,
  setCachedAnalysis,
} from "./popup/storage";

const REQUEST_TIMEOUT_MS = 60_000;

export default defineBackground(() => {
  void initSentry("background");

  browser.runtime.onMessage.addListener(
    (message: AnalyzeMessage, _sender, sendResponse) => {
      if (message.type !== "ANALYZE") return;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (SHARED_SECRET) {
        headers["X-TNReady-Client"] = SHARED_SECRET;
      }

      fetch(`${API_BASE}/analyze`, {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          resume_text: message.resumeText,
          job_description: message.jobDescription,
        }),
      })
        .then(async (res) => {
          if (!res.ok)
            throw new Error(`API ${res.status}: ${await res.text()}`);
          return res.json();
        })
        .then(async (data) => {
          await setPendingAnalysis({
            status: "done",
            result: data,
            cacheKey: message.cacheKey,
            resumeText: message.resumeText,
            jobDescription: message.jobDescription,
          });
          if (message.cacheKey) {
            await setCachedAnalysis(message.cacheKey, {
              resumeText: message.resumeText,
              jobDescription: message.jobDescription,
              result: data,
            });
          }
          sendResponse({ ok: true, data });
        })
        .catch(async (err) => {
          captureException(err);
          const msg =
            err?.name === "AbortError"
              ? "Analysis timed out after 60 seconds. Please retry."
              : String(err);
          await setPendingAnalysis({ status: "error", error: msg });
          sendResponse({ ok: false, error: msg });
        })
        .finally(() => clearTimeout(timeout));

      return true;
    },
  );
});
