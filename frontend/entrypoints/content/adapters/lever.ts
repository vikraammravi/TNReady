import type { SiteAdapter } from "../types";
import { scrapeGeneric, trySelectors } from "../generic";

export const leverAdapter: SiteAdapter = {
  id: "lever",
  scrape() {
    const hit = trySelectors(
      [
        "[data-qa='job-description']",
        ".section-wrapper.page-full-width .content",
        ".posting-page .content",
        ".section.page-centered",
        ".content",
      ],
      "lever",
    );
    return hit ?? scrapeGeneric();
  },
};
