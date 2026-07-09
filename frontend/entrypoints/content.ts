import { ScrapeMessage } from "../utils/types";

export default defineContentScript({
  matches: ["https://www.linkedin.com/*"],
  main() {
    browser.runtime.onMessage.addListener(
      (message: ScrapeMessage, _sender, sendResponse) => {
        if (message.type !== "SCRAPE_JD") return;
        const { text, layer } = scrapeJD();
        console.log(
          `[TNReady] scraped via ${layer}: ${text.length} chars — preview:`,
          text.slice(0, 140),
        );
        sendResponse({ jobDescription: text });
        return true;
      },
    );
  },
});

/**
 * LinkedIn job description scraper.
 *
 * LinkedIn ships hashed CSS-module classes that change every build, so we
 * anchor on framework-level attributes that stay stable across deploys:
 *
 *   Layer 1: componentkey attribute (LinkedIn's own SDUI key)
 *   Layer 2: data-sdui-component attribute (server-driven UI component name)
 *   Layer 3: data-testid="expandable-text-box" (LinkedIn's internal QA hook)
 *   Layer 4: heading anchor — find "About the job" h2 and walk up
 *   Layer 5: legacy class waterfall (older LinkedIn layouts / logged-out pages)
 *   Layer 6: text-density scoring — last-resort content extraction
 *
 * Returns {text, layer} so we can log which strategy won.
 */
function scrapeJD(): { text: string; layer: string } {
  // ── Layer 1: componentkey prefix (most reliable — ties to LinkedIn's SDUI backend)
  {
    const el = document.querySelector<HTMLElement>(
      '[componentkey^="JobDetails_AboutTheJob"]',
    );
    const t = tryContainer(el);
    if (t) return { text: t, layer: "L1:componentkey" };
  }

  // ── Layer 2: data-sdui-component attribute
  {
    const el = document.querySelector<HTMLElement>(
      '[data-sdui-component*="aboutTheJob"]',
    );
    const t = tryContainer(el);
    if (t) return { text: t, layer: "L2:sdui" };
  }

  // ── Layer 3: data-testid on the actual JD text container
  //    (LinkedIn's internal test hook; stable because their own tests depend on it)
  {
    const boxes = document.querySelectorAll<HTMLElement>(
      '[data-testid="expandable-text-box"]',
    );
    // Multiple can exist (About the company, etc.) — pick the longest that has JD signal
    let best: HTMLElement | null = null;
    let bestLen = 0;
    for (const b of boxes) {
      const text = b.textContent ?? "";
      const len = text.length;
      if (len > bestLen && hasJDSignal(text)) {
        best = b;
        bestLen = len;
      }
    }
    const t = tryContainer(best);
    if (t) return { text: t, layer: "L3:testid" };
  }

  // ── Layer 4: heading anchor — find "About the job / role / position" and walk up
  {
    const heading = findHeading(
      /^\s*about (the|this) (job|role|position)\s*$/i,
    );
    if (heading) {
      const container = heading.closest("section, article, div");
      const t = tryContainer(container as HTMLElement | null);
      if (t) return { text: t, layer: "L4:heading" };
    }
  }

  // ── Layer 5: legacy class waterfall (older LinkedIn layouts, public job pages)
  {
    const SELECTORS = [
      ".jobs-description",
      ".jobs-description-content__text",
      ".jobs-box__html-content",
      ".jobs-description__container",
      ".jobs-description__content",
      "#job-details",
    ];
    for (const sel of SELECTORS) {
      const el = document.querySelector<HTMLElement>(sel);
      const t = tryContainer(el);
      if (t) return { text: t, layer: `L5:${sel}` };
    }
  }

  // ── Layer 6: density scoring — pick the highest signal-per-char container
  {
    const t = densityScrape();
    if (t) return { text: t, layer: "L6:density" };
  }

  return { text: "", layer: "NONE" };
}

/* ─────────── Helpers ─────────── */

function tryContainer(el: HTMLElement | null): string {
  if (!el) return "";
  const text = cleanText(el);
  return text.length >= 200 ? text.slice(0, 4000) : "";
}

function findHeading(pattern: RegExp): HTMLElement | null {
  const headings = document.querySelectorAll<HTMLElement>(
    "h1, h2, h3, h4, [role='heading']",
  );
  for (const h of headings) {
    if (pattern.test((h.textContent ?? "").trim())) return h;
  }
  return null;
}

const SIGNAL_TERMS = [
  "responsibilit",
  "qualification",
  "requirement",
  "you'll",
  "you have",
  "we're looking",
  "must have",
  "what you",
];

function signalCount(text: string): number {
  const lower = text.toLowerCase();
  let n = 0;
  for (const s of SIGNAL_TERMS) if (lower.includes(s)) n++;
  return n;
}

function hasJDSignal(text: string): boolean {
  return signalCount(text) >= 1;
}

function densityScrape(): string {
  const root = document.querySelector<HTMLElement>("main") ?? document.body;
  const candidates = root.querySelectorAll<HTMLElement>(
    "section, article, div",
  );
  let bestEl: HTMLElement | null = null;
  let bestScore = 0;
  for (const el of candidates) {
    const len = el.textContent?.length ?? 0;
    if (len < 500 || len > 8000) continue;
    const sig = signalCount(el.textContent!);
    if (sig < 2) continue;
    const score = (sig * 100) / Math.sqrt(len);
    if (score > bestScore) {
      bestScore = score;
      bestEl = el;
    }
  }
  return tryContainer(bestEl);
}

function cleanText(root: HTMLElement): string {
  const clone = root.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll('button, [role="button"], [aria-hidden="true"]')
    .forEach((n) => n.remove());
  let text = clone.innerText ?? "";
  text = text.replace(/\b(Show more|Show less|See more|See less|…\s*more)\b/gi, "");
  text = text.replace(/\n{3,}/g, "\n\n").replace(/[ \t]+/g, " ").trim();
  return text;
}
