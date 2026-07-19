import type { SiteAdapter } from "../types";
import { scrapeGeneric, trySelectors } from "../generic";

export const glassdoorAdapter: SiteAdapter = {
  id: "glassdoor",
  scrape() {
    const hit = trySelectors(
      [
        "[data-test='description']",
        "[data-test='jobDescriptionContent']",
        ".jobDescriptionContent",
        ".desc",
        "#JobDescriptionContainer",
        "[class*='JobDetails_jobDescription']",
      ],
      "glassdoor",
    );
    return hit ?? scrapeGeneric();
  },
};
