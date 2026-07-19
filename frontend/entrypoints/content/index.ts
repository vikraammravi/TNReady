import { CONTENT_SCRIPT_MATCHES } from "../../utils/sites";
import type { ScrapeMessage } from "../../utils/types";
import { findAdapter } from "./adapters";
import { scrapeGeneric } from "./generic";

export default defineContentScript({
  matches: [...CONTENT_SCRIPT_MATCHES],
  main() {
    browser.runtime.onMessage.addListener(
      (message: ScrapeMessage, _sender, sendResponse) => {
        if (message.type !== "SCRAPE_JD") return;

        const hostname = location.hostname;
        const adapter = findAdapter(hostname);
        const result = adapter ? adapter.scrape() : scrapeGeneric();
        const site = adapter?.id ?? "generic";

        // Length + layer only — avoid logging JD text (PII / job content).
        console.debug(
          `[TNReady] site=${site} layer=${result.layer} chars=${result.text.length}`,
        );

        sendResponse({
          jobDescription: result.text,
          layer: result.layer,
          length: result.text.length,
          site,
        });
        return true;
      },
    );
  },
});
