import type { SiteAdapter } from "../types";
import { scrapeGeneric, trySelectors } from "../generic";

export const indeedAdapter: SiteAdapter = {
  id: "indeed",
  scrape() {
    const hit = trySelectors(
      [
        "#jobDescriptionText",
        "[data-testid='jobDescriptionText']",
        ".jobsearch-JobComponent-description",
        "#job-description",
        ".jobsearch-jobDescriptionText",
      ],
      "indeed",
    );
    return hit ?? scrapeGeneric();
  },
};
