import { matchSiteIdFromHostname } from "../../../utils/sites";
import type { SiteAdapter } from "../types";
import { ashbyAdapter } from "./ashby";
import { glassdoorAdapter } from "./glassdoor";
import { greenhouseAdapter } from "./greenhouse";
import { indeedAdapter } from "./indeed";
import { leverAdapter } from "./lever";
import { linkedinAdapter } from "./linkedin";
import { wellfoundAdapter } from "./wellfound";
import { workdayAdapter } from "./workday";

const BY_ID: Record<string, SiteAdapter> = {
  [linkedinAdapter.id]: linkedinAdapter,
  [indeedAdapter.id]: indeedAdapter,
  [glassdoorAdapter.id]: glassdoorAdapter,
  [wellfoundAdapter.id]: wellfoundAdapter,
  [greenhouseAdapter.id]: greenhouseAdapter,
  [leverAdapter.id]: leverAdapter,
  [ashbyAdapter.id]: ashbyAdapter,
  [workdayAdapter.id]: workdayAdapter,
};

/** Pick a specialized adapter from hostname; null → use generic scraper. */
export function findAdapter(hostname: string): SiteAdapter | null {
  const id = matchSiteIdFromHostname(hostname);
  return id ? (BY_ID[id] ?? null) : null;
}
