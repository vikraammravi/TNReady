import { API_BASE } from "../utils/config";
import type { AnalyzeMessage } from "../utils/types";
import {
  setPendingAnalysis,
  setCachedAnalysis,
} from "./popup/storage";

const REQUEST_TIMEOUT_MS = 30_000;

export default defineBackground(() => {
  browser.runtime.onMessage.addListener(
    (message: AnalyzeMessage, _sender, sendResponse) => {
      if (message.type !== "ANALYZE") return;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      fetch(`${API_BASE}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
          const msg =
            err?.name === "AbortError"
              ? "Analysis timed out after 30 seconds. Please retry."
              : String(err);
          await setPendingAnalysis({ status: "error", error: msg });
          sendResponse({ ok: false, error: msg });
        })
        .finally(() => clearTimeout(timeout));

      return true;
    },
  );
});
