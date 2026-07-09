import type { AnalysisResponse } from "../../utils/types";

// ─── Resume ───

const RESUME_KEY = "tnready_resume_text";

export async function getStoredResume(): Promise<string | null> {
  const result = await browser.storage.local.get(RESUME_KEY);
  return (result[RESUME_KEY] as string) ?? null;
}

export async function setStoredResume(text: string): Promise<void> {
  await browser.storage.local.set({ [RESUME_KEY]: text });
}

export async function clearStoredResume(): Promise<void> {
  await browser.storage.local.remove(RESUME_KEY);
}

// ─── Analysis cache ───

const CACHE_KEY = "tnready_analysis_cache_map";

export interface CachedAnalysis {
  resumeText: string;
  jobDescription: string;
  result: AnalysisResponse;
  timestamp: number;
}

export async function getCachedAnalysisMap(): Promise<Record<string, CachedAnalysis>> {
  const result = await browser.storage.local.get(CACHE_KEY);
  return (result[CACHE_KEY] as Record<string, CachedAnalysis>) ?? {};
}

export async function getCachedAnalysis(key: string): Promise<CachedAnalysis | null> {
  const cache = await getCachedAnalysisMap();
  return cache[key] ?? null;
}

export async function setCachedAnalysis(key: string, analysis: Omit<CachedAnalysis, "timestamp">): Promise<void> {
  const cache = await getCachedAnalysisMap();
  
  const keys = Object.keys(cache);
  if (keys.length >= 20) {
    const sorted = keys.sort((a, b) => cache[a].timestamp - cache[b].timestamp);
    delete cache[sorted[0]];
  }

  cache[key] = {
    ...analysis,
    timestamp: Date.now(),
  };
  await browser.storage.local.set({ [CACHE_KEY]: cache });
}

export async function clearCachedAnalysis(): Promise<void> {
  await browser.storage.local.remove(CACHE_KEY);
}

// ─── Pending analysis (survives popup close) ───

const PENDING_KEY = "tnready_pending_analysis";

export type PendingStatus = "analyzing" | "done" | "error";

export interface PendingAnalysis {
  status: PendingStatus;
  result?: AnalysisResponse;
  error?: string;
  cacheKey?: string;
  resumeText?: string;
  jobDescription?: string;
}

export async function getPendingAnalysis(): Promise<PendingAnalysis | null> {
  const result = await browser.storage.local.get(PENDING_KEY);
  return (result[PENDING_KEY] as PendingAnalysis) ?? null;
}

export async function setPendingAnalysis(pending: PendingAnalysis): Promise<void> {
  await browser.storage.local.set({ [PENDING_KEY]: pending });
}

export async function clearPendingAnalysis(): Promise<void> {
  await browser.storage.local.remove(PENDING_KEY);
}
