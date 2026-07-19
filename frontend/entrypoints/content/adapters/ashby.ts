import type { SiteAdapter } from "../types";
import { scrapeGeneric, trySelectors } from "../generic";

export const ashbyAdapter: SiteAdapter = {
  id: "ashby",
  scrape() {
    const hit = trySelectors(
      [
        "[class*='_descriptionText']",
        "[class*='descriptionText']",
        "main [class*='description']",
        "[data-testid='job-description']",
        "article",
      ],
      "ashby",
    );
    return hit ?? scrapeGeneric();
  },
};
