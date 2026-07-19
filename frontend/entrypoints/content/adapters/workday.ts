import type { SiteAdapter } from "../types";
import { scrapeGeneric, trySelectors } from "../generic";

export const workdayAdapter: SiteAdapter = {
  id: "workday",
  scrape() {
    const hit = trySelectors(
      [
        "[data-automation-id='jobPostingDescription']",
        "[data-automation-id='jobPostingDetails']",
        "[data-automation-id='richTextArea']",
        "div[role='main'] [class*='description']",
      ],
      "workday",
    );
    return hit ?? scrapeGeneric();
  },
};
