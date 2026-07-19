import { matchSiteId } from "./sites";

export type ScoreColor = "green" | "amber" | "red";

export function getJobId(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const site = matchSiteId(url);

    if (site === "linkedin") {
      const pathParts = u.pathname.split("/");
      const viewIndex = pathParts.indexOf("view");
      if (viewIndex !== -1 && pathParts[viewIndex + 1]) {
        return `linkedin_${pathParts[viewIndex + 1]}`;
      }
      const jobId = u.searchParams.get("currentJobId");
      if (jobId) return `linkedin_${jobId}`;
    }

    if (site === "indeed") {
      const jk = u.searchParams.get("jk") || u.searchParams.get("vjk");
      if (jk) return `indeed_${jk}`;
    }

    if (site === "greenhouse" || site === "lever" || site === "ashby") {
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts.length >= 2) return `${site}_${parts.join("_")}`;
    }

    if (site === "workday") {
      const parts = u.pathname.split("/").filter(Boolean);
      const last = parts[parts.length - 1];
      if (last) return `workday_${last}`;
    }
  } catch {}
  return null;
}

export function getCacheKey(url: string | undefined, jdText: string): string {
  const jobId = getJobId(url);
  if (jobId) return jobId;

  // Glassdoor/Wellfound/etc. have no stable URL id parser — hash JD text instead.
  let hash = 5381;
  for (let i = 0; i < jdText.length; i++) {
    hash = (hash * 33) ^ jdText.charCodeAt(i);
  }
  const site = matchSiteId(url) ?? "job";
  return `${site}_hash_${(hash >>> 0).toString(16)}`;
}

export function getScoreColor(score: number): ScoreColor {
  if (score >= 75) return "green";
  if (score >= 50) return "amber";
  return "red";
}
