/**
 * Known ATS hostnames get a specialized content-script adapter.
 * Everything else uses the generic company-career scraper.
 */

export const KNOWN_ATS = [
  { id: "linkedin", label: "LinkedIn", hosts: ["linkedin.com"] },
  { id: "indeed", label: "Indeed", hosts: ["indeed.com"] },
  { id: "glassdoor", label: "Glassdoor", hosts: ["glassdoor.com"] },
  { id: "wellfound", label: "Wellfound", hosts: ["wellfound.com"] },
  {
    id: "greenhouse",
    label: "Greenhouse",
    // Include parent so embedded boards.greenhouse.io and *.greenhouse.io match.
    hosts: ["boards.greenhouse.io", "job-boards.greenhouse.io", "greenhouse.io"],
  },
  { id: "lever", label: "Lever", hosts: ["jobs.lever.co", "lever.co"] },
  { id: "ashby", label: "Ashby", hosts: ["jobs.ashbyhq.com", "ashbyhq.com"] },
  { id: "workday", label: "Workday", hosts: ["myworkdayjobs.com"] },
] as const;

export type SiteId = (typeof KNOWN_ATS)[number]["id"];

/** Inject on all http(s) pages; specialized adapters refine when hostname matches. */
export const CONTENT_SCRIPT_MATCHES = ["https://*/*", "http://*/*"] as const;

export function hostMatches(hostname: string, pattern: string): boolean {
  return hostname === pattern || hostname.endsWith(`.${pattern}`);
}

/** Resolve a known ATS id from hostname alone (used by the content-script dispatcher). */
export function matchSiteIdFromHostname(hostname: string): SiteId | null {
  for (const site of KNOWN_ATS) {
    if (site.hosts.some((h) => hostMatches(hostname, h))) return site.id;
  }
  return null;
}

export function matchSiteId(url: string | undefined): SiteId | null {
  if (!url) return null;
  try {
    return matchSiteIdFromHostname(new URL(url).hostname);
  } catch {
    return null;
  }
}

/** True for normal web pages we can attempt to scrape (not chrome://, etc.). */
export function isScrapableTab(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const { protocol } = new URL(url);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

export function siteLabel(id: SiteId | null): string {
  if (!id) return "company";
  return KNOWN_ATS.find((s) => s.id === id)?.label ?? id;
}
