import { MIN_JD_CHARS } from "../../utils/scrapeLimits";
import type { ScrapeResult } from "./types";

/** Same floor as the popup — avoid returning text the UI will reject as incomplete. */
const MIN_CHARS = MIN_JD_CHARS;
const MAX_CHARS = 4000;

const SIGNAL_TERMS = [
  "responsibilit",
  "qualification",
  "requirement",
  "you'll",
  "you will",
  "you have",
  "we're looking",
  "we are looking",
  "must have",
  "what you",
  "about the job",
  "about the role",
  "job description",
  "the role",
  "preferred qualification",
  "minimum qualification",
  "years of experience",
  "benefits",
  "what you'll do",
  "what you will do",
  "who you are",
];

/** Common career-page / ATS markup that shows up on company sites. */
const GENERIC_SELECTORS = [
  "[itemprop='description']",
  "[data-testid*='job-description' i]",
  "[data-testid*='JobDescription' i]",
  "[data-automation-id='jobPostingDescription']",
  "[data-qa='job-description']",
  "#jobDescriptionText",
  "#job-description",
  "#jobDescription",
  ".job-description",
  ".jobDescription",
  ".job_description",
  ".jobdescription",
  "[class*='job-description' i]",
  "[class*='JobDescription' i]",
  "[class*='job_description' i]",
  "[id*='job-description' i]",
  "[id*='jobDescription' i]",
  "[class*='posting-description' i]",
  "[class*='careers-description' i]",
  "article.posting",
  "section.job",
  "main article",
];

export function cleanText(root: HTMLElement): string {
  const clone = root.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll(
      'button, [role="button"], [aria-hidden="true"], nav, footer, header, script, style, noscript',
    )
    .forEach((n) => n.remove());
  let text = clone.innerText ?? "";
  text = text.replace(
    /\b(Show more|Show less|See more|See less|…\s*more|Read more|Apply now|Apply for this job)\b/gi,
    "",
  );
  text = text.replace(/\n{3,}/g, "\n\n").replace(/[ \t]+/g, " ").trim();
  return text;
}

export function tryContainer(el: HTMLElement | null): string {
  if (!el) return "";
  const text = cleanText(el);
  return text.length >= MIN_CHARS ? text.slice(0, MAX_CHARS) : "";
}

export function trySelectors(
  selectors: string[],
  layerPrefix: string,
): ScrapeResult | null {
  for (const sel of selectors) {
    try {
      const el = document.querySelector<HTMLElement>(sel);
      const t = tryContainer(el);
      if (t) return { text: t, layer: `${layerPrefix}:${sel}` };
    } catch {
      // Invalid selector (e.g. browser doesn't support `i` flag) — skip
    }
  }
  return null;
}

export function signalCount(text: string): number {
  const lower = text.toLowerCase();
  let n = 0;
  for (const s of SIGNAL_TERMS) if (lower.includes(s)) n++;
  return n;
}

export function hasJDSignal(text: string): boolean {
  return signalCount(text) >= 1;
}

export function findHeading(pattern: RegExp): HTMLElement | null {
  const headings = document.querySelectorAll<HTMLElement>(
    "h1, h2, h3, h4, [role='heading']",
  );
  for (const h of headings) {
    if (pattern.test((h.textContent ?? "").trim())) return h;
  }
  return null;
}

/**
 * Site-agnostic extractor for arbitrary company career pages.
 * Order: common markup → JD headings → density scoring → main/body fallback.
 */
export function scrapeGeneric(): ScrapeResult {
  const common = trySelectors(GENERIC_SELECTORS, "generic:sel");
  if (common) return common;

  {
    const heading = findHeading(
      /^\s*(about (the|this) (job|role|position)|job description|role description|overview|responsibilities|what you.?ll do|the role)\s*$/i,
    );
    if (heading) {
      const container = heading.closest("section, article, div, main");
      const t = tryContainer(container as HTMLElement | null);
      if (t) return { text: t, layer: "generic:heading" };

      // Sibling / following content when heading isn't wrapped with the body
      let sibling = heading.nextElementSibling as HTMLElement | null;
      const chunks: string[] = [];
      while (sibling && chunks.join("\n").length < MAX_CHARS) {
        const piece = cleanText(sibling);
        if (piece.length > 40) chunks.push(piece);
        sibling = sibling.nextElementSibling as HTMLElement | null;
        if (chunks.length >= 8) break;
      }
      const joined = chunks.join("\n\n").trim();
      if (joined.length >= MIN_CHARS) {
        return {
          text: joined.slice(0, MAX_CHARS),
          layer: "generic:heading-siblings",
        };
      }
    }
  }

  const dense = densityScrape();
  if (dense) return { text: dense, layer: "generic:density" };

  // Last resort: largest main/article with any JD signal
  for (const sel of ["main", "article", "[role='main']"]) {
    const el = document.querySelector<HTMLElement>(sel);
    const t = tryContainer(el);
    if (t && hasJDSignal(t)) return { text: t, layer: `generic:${sel}` };
  }

  return { text: "", layer: "NONE" };
}

function densityScrape(): string {
  const root = document.querySelector<HTMLElement>("main") ?? document.body;
  const candidates = root.querySelectorAll<HTMLElement>(
    "section, article, div, main",
  );
  let bestEl: HTMLElement | null = null;
  let bestScore = 0;
  for (const el of candidates) {
    const raw = el.textContent ?? "";
    const len = raw.length;
    if (len < 250 || len > 20000) continue;
    const sig = signalCount(raw);
    if (sig < 1) continue;
    // Prefer denser JD-like blocks over huge page shells
    const score = (sig * 120) / Math.sqrt(len);
    if (score > bestScore) {
      bestScore = score;
      bestEl = el;
    }
  }
  return tryContainer(bestEl);
}
