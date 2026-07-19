import type { SiteAdapter } from "../types";
import { scrapeGeneric, trySelectors } from "../generic";

export const greenhouseAdapter: SiteAdapter = {
  id: "greenhouse",
  scrape() {
    const hit = trySelectors(
      [
        "#content .content",
        "#app_body",
        "#main",
        ".job__description",
        "[class*='job-description']",
        "div#content",
      ],
      "greenhouse",
    );
    return hit ?? scrapeGeneric();
  },
};
