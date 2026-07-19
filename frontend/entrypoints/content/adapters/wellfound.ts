import type { SiteAdapter } from "../types";
import { scrapeGeneric, trySelectors } from "../generic";

export const wellfoundAdapter: SiteAdapter = {
  id: "wellfound",
  scrape() {
    const hit = trySelectors(
      [
        "[data-test='JobDescription']",
        "[data-test='job-description']",
        ".job-description",
        "article [class*='description']",
        "main article",
      ],
      "wellfound",
    );
    return hit ?? scrapeGeneric();
  },
};
