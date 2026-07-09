export type ScoreColor = "green" | "amber" | "red";

export function isLinkedInTab(url: string | undefined): boolean {
  return !!url && url.includes("linkedin.com");
}

export function getLinkedInJobId(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes("linkedin.com")) {
      const pathParts = u.pathname.split("/");
      const viewIndex = pathParts.indexOf("view");
      if (viewIndex !== -1 && pathParts[viewIndex + 1]) {
        return pathParts[viewIndex + 1];
      }
      const jobId = u.searchParams.get("currentJobId");
      if (jobId) return jobId;
    }
  } catch {}
  return null;
}

export function getCacheKey(url: string | undefined, jdText: string): string {
  const jobId = getLinkedInJobId(url);
  if (jobId) return jobId;

  let hash = 5381;
  for (let i = 0; i < jdText.length; i++) {
    hash = (hash * 33) ^ jdText.charCodeAt(i);
  }
  return "hash_" + (hash >>> 0).toString(16);
}

export function getScoreColor(score: number): ScoreColor {
  if (score >= 75) return "green";
  if (score >= 50) return "amber";
  return "red";
}
