import type { SiteId } from "../../utils/sites";

export interface ScrapeResult {
  text: string;
  layer: string;
}

/** Site-specific extractor. Matching is done via KNOWN_ATS in sites.ts. */
export interface SiteAdapter {
  id: SiteId;
  scrape(): ScrapeResult;
}
